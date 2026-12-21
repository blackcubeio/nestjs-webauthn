import { Injectable, Logger } from '@nestjs/common';
import type { ActiveQuery } from '@blackcube/active-record';
import type {
    PublicKeyCredentialCreationOptionsJSON,
    PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server';
import type { AbstractPasskey } from './abstract-passkey';
import { PasskeyChallenges } from './passkey-challenges';
import { Webauthn } from './webauthn';
import { ChallengePurpose } from './webauthn.enums';
import type { IEnrolmentBody, ILoginBody, IWebauthnRequest } from './webauthn.interfaces';

/** The AAGUID of an authenticator that does not tell its model: stored as null. */
const EMPTY_AAGUID = '00000000-0000-0000-0000-000000000000';

/** The passkey class of the application, as the ceremonies use it: built empty, found by id, queried by owner. */
export interface IPasskeyClass<TPasskey extends AbstractPasskey> {
    new (): TPasskey;
    getById(id: string): Promise<TPasskey | null>;
    queryByOwnerId(ownerId: number | string): ActiveQuery<TPasskey>;
}

/**
 * THE ROUTES OF THE PASSKEYS, WRITTEN ONCE: one method for each route of the application — the options of an
 * enrolment, the enrolment, the list, the removal, the options of a login, the login. The application extends it with
 * its passkey class (`getPasskeyClass()`), calls the method that matches each of its routes, and answers what it
 * wants (status, token, session).
 */
@Injectable()
export abstract class AbstractPasskeyCeremonies<TPasskey extends AbstractPasskey = AbstractPasskey> {
    protected readonly logger = new Logger(AbstractPasskeyCeremonies.name);

    constructor(
        protected readonly webauthn: Webauthn,
        protected readonly passkeyChallenges: PasskeyChallenges,
    ) {
    }

    /**
     * The options of an enrolment for the signed-in user (`POST /account/passkeys/challenge`): the passkeys of the
     * user go in `excludeCredentials`, the challenge is kept for the user with the user handle.
     *
     * @param userHandle the identifier of the user as the authenticator keeps it, base64url
     */
    async enrolOptions(
        ownerId: number | string,
        userHandle: string,
        userName: string,
        userDisplayName: string,
        request: IWebauthnRequest | null = null,
    ): Promise<PublicKeyCredentialCreationOptionsJSON> {
        const enrolledCredentials = (await this.passkeys(ownerId)).map((passkey) => ({
            id: passkey.getId(),
            transports: this.transportsOf(passkey),
        }));
        const challenge = await this.passkeyChallenges.issue(ChallengePurpose.ENROL, ownerId, userHandle);

        return await this.webauthn.getCreationOptions(challenge, userHandle, userName, userDisplayName, enrolledCredentials, request);
    }

    /**
     * The enrolment of the signed-in user (`POST /account/passkeys`): the enrolment challenge taken (once), issued for
     * this owner, the answer verified, the passkey saved. The new passkey, or null when it is refused: the reason goes
     * to the log.
     */
    async enrol(ownerId: number | string, body: IEnrolmentBody, request: IWebauthnRequest | null = null): Promise<TPasskey | null> {
        let passkey: TPasskey | null = null;

        if (typeof body?.challenge !== 'string' || typeof body?.credential !== 'object' || body.credential === null) {
            this.logger.warn('Passkey enrolment refused: the body carries no challenge and credential');
        } else {
            const pendingChallenge = await this.passkeyChallenges.take(body.challenge, ChallengePurpose.ENROL);

            if (pendingChallenge === null) {
                this.logger.warn('Passkey enrolment refused: no pending challenge');
            } else if (pendingChallenge.getUserId() !== ownerId || pendingChallenge.getUserHandle() === null) {
                this.logger.warn('Passkey enrolment refused: the challenge was issued for another owner');
            } else {
                const registrationInfo = await this.webauthn.verifyRegistration(body.credential, body.challenge, request);

                if (registrationInfo !== null) {
                    const passkeyClass = this.getPasskeyClass();
                    const newPasskey = new passkeyClass();
                    const aaguid = registrationInfo.aaguid === EMPTY_AAGUID ? null : registrationInfo.aaguid;

                    newPasskey.setOwnerId(ownerId);
                    newPasskey.setId(registrationInfo.credential.id);
                    newPasskey.setName(typeof body.name === 'string' ? body.name : '');
                    newPasskey.setType(registrationInfo.credentialType);
                    newPasskey.setAttestationType(registrationInfo.fmt);
                    newPasskey.setAaguid(aaguid);
                    newPasskey.setCredentialPublicKey(Buffer.from(registrationInfo.credential.publicKey).toString('base64url'));
                    newPasskey.setUserHandle(pendingChallenge.getUserHandle() ?? '');
                    newPasskey.setCounter(registrationInfo.credential.counter);
                    newPasskey.setTransports((registrationInfo.credential.transports ?? []).join(','));
                    newPasskey.setActive(true);
                    try {
                        await newPasskey.save();
                        passkey = newPasskey;
                    } catch (error: unknown) {
                        this.logger.error(`Passkey enrolment refused: the passkey was not stored: ${error instanceof Error ? error.message : String(error)}`);
                    }
                }
            }
        }

        return passkey;
    }

    /**
     * The passkeys of the signed-in user (`GET /account/passkeys`).
     */
    async passkeys(ownerId: number | string): Promise<TPasskey[]> {
        const rows = await this.getPasskeyClass().queryByOwnerId(ownerId).all<TPasskey>();

        return Array.isArray(rows) === true ? rows as TPasskey[] : Object.values(rows);
    }

    /**
     * The removal of a passkey of the signed-in user (`DELETE /account/passkeys/:id`): the identifier is not a secret,
     * so the passkey is removed only when its owner is this user. False when it was not removed.
     */
    async remove(ownerId: number | string, credentialId: string): Promise<boolean> {
        let removed = false;
        const passkey = await this.getPasskeyClass().getById(credentialId);

        if (passkey === null || passkey.getOwnerId() !== ownerId) {
            this.logger.warn(`Passkey removal refused: ${credentialId} is not a passkey of this owner`);
        } else {
            removed = (await passkey.delete()) === 1;
        }

        return removed;
    }

    /**
     * The options of a login (`POST /auth/passkeys/challenge`): discoverable keys, the challenge kept without owner.
     */
    async loginOptions(request: IWebauthnRequest | null = null): Promise<PublicKeyCredentialRequestOptionsJSON> {
        const challenge = await this.passkeyChallenges.issue(ChallengePurpose.LOGIN);

        return await this.webauthn.getRequestOptions(challenge, request);
    }

    /**
     * The login (`POST /auth/passkeys/token`): the login challenge taken (once), the passkey found and active, its
     * signature verified, its new counter saved. The passkey, whose owner the application signs in, or null when the
     * login is refused: the reason goes to the log. The challenge is consumed before the passkey is read: a refused
     * login cannot be retried with the same challenge.
     */
    async verify(body: ILoginBody, request: IWebauthnRequest | null = null): Promise<TPasskey | null> {
        let verifiedPasskey: TPasskey | null = null;
        const credentialId = body?.credential?.id;

        if (typeof body?.challenge !== 'string' || typeof credentialId !== 'string') {
            this.logger.warn('Passkey login refused: the body carries no challenge and credential');
        } else {
            const pendingChallenge = await this.passkeyChallenges.take(body.challenge, ChallengePurpose.LOGIN);

            if (pendingChallenge === null) {
                this.logger.warn('Passkey login refused: no pending challenge');
            } else {
                const passkey = await this.getPasskeyClass().getById(credentialId);

                if (passkey === null || passkey.isActive() === false) {
                    this.logger.warn(`Passkey login refused: unknown or inactive passkey ${credentialId}`);
                } else {
                    const credentialRecord = this.webauthn.createCredentialRecord(
                        passkey.getId(),
                        passkey.getCredentialPublicKey(),
                        passkey.getCounter(),
                        this.transportsOf(passkey),
                    );
                    const authenticationInfo = await this.webauthn.verifyAuthentication(body.credential, body.challenge, credentialRecord, request);

                    if (authenticationInfo !== null) {
                        passkey.setCounter(authenticationInfo.newCounter);
                        try {
                            await passkey.save();
                            verifiedPasskey = passkey;
                        } catch (error: unknown) {
                            this.logger.error(`Passkey login refused: the counter of ${credentialId} was not saved: ${error instanceof Error ? error.message : String(error)}`);
                        }
                    }
                }
            }
        }

        return verifiedPasskey;
    }

    /**
     * The passkey class of the application: its model, with its owner column.
     */
    protected abstract getPasskeyClass(): IPasskeyClass<TPasskey>;

    /**
     * The transports of a passkey as a list, an empty column giving none.
     */
    protected transportsOf(passkey: TPasskey): string[] {
        return passkey.getTransports().split(',').filter((transport) => transport !== '');
    }
}
