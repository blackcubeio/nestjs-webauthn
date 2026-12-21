import { Injectable, Logger } from '@nestjs/common';
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
    AuthenticationResponseJSON,
    PublicKeyCredentialCreationOptionsJSON,
    PublicKeyCredentialRequestOptionsJSON,
    RegistrationResponseJSON,
    VerifiedAuthenticationResponse,
    VerifiedRegistrationResponse,
    WebAuthnCredential,
} from '@simplewebauthn/server';
import { WebauthnConfig } from './webauthn-config';
import type { IEnrolledCredential, IWebauthnRequest } from './webauthn.interfaces';

/** What the library tells of a verified registration: the key to store. */
export type IRegistrationInfo = NonNullable<VerifiedRegistrationResponse['registrationInfo']>;

/** What the library tells of a verified login: the new counter of the key. */
export type IAuthenticationInfo = VerifiedAuthenticationResponse['authenticationInfo'];

/**
 * THE TWO WEBAUTHN CEREMONIES — the `Webauthn` of blackcube/webauthn, on `@simplewebauthn/server`: the options the
 * browser gives the authenticator, and the verification of what the authenticator returns. Everything crosses the
 * wire in the JSON forms of the browser API, bytes in base64url.
 *
 * User verification is required and the key is discoverable (resident), so that a login needs no user name. No
 * attestation is asked: the hardware is not judged, the key is recognised. A verification never trusts the challenge
 * the browser announces: the caller gives the one the server issued. The name of the relying party is its
 * identifier, as blackcube/webauthn answers it.
 */
@Injectable()
export class Webauthn {
    /** The COSE algorithms offered and verified, in order of preference (EdDSA, ES256, RS256). */
    static readonly ALGORITHMS = [-8, -7, -257];

    protected readonly logger = new Logger(Webauthn.name);

    constructor(
        protected readonly webauthnConfig: WebauthnConfig,
    ) {
    }

    /**
     * The registration options, in their JSON form. The keys already enrolled are excluded: the authenticator that
     * holds one refuses to create a second.
     *
     * @param challenge the challenge issued by the server, base64url
     * @param userHandle the identifier of the user as the authenticator keeps it, base64url
     */
    async getCreationOptions(
        challenge: string,
        userHandle: string,
        userName: string,
        userDisplayName: string,
        enrolledCredentials: IEnrolledCredential[] = [],
        request: IWebauthnRequest | null = null,
    ): Promise<PublicKeyCredentialCreationOptionsJSON> {
        const rpId = this.webauthnConfig.getRpId(request);

        return await generateRegistrationOptions({
            rpName: rpId,
            rpID: rpId,
            userName,
            userID: Buffer.from(userHandle, 'base64url'),
            userDisplayName,
            challenge: Buffer.from(challenge, 'base64url'),
            timeout: this.webauthnConfig.getTimeout(),
            attestationType: 'none',
            excludeCredentials: enrolledCredentials.map((enrolledCredential) => ({
                id: enrolledCredential.id,
                transports: enrolledCredential.transports ?? [],
            })),
            authenticatorSelection: {
                residentKey: 'required',
                userVerification: 'required',
            },
            extensions: {
                credProps: true,
            },
            supportedAlgorithmIDs: Webauthn.ALGORITHMS,
        });
    }

    /**
     * The login options, in their JSON form. No key is announced: the authenticator offers the ones it holds for this
     * domain, and naming them would tell a stranger which accounts exist.
     *
     * @param challenge the challenge issued by the server, base64url
     */
    async getRequestOptions(challenge: string, request: IWebauthnRequest | null = null): Promise<PublicKeyCredentialRequestOptionsJSON> {
        return await generateAuthenticationOptions({
            rpID: this.webauthnConfig.getRpId(request),
            challenge: Buffer.from(challenge, 'base64url'),
            timeout: this.webauthnConfig.getTimeout(),
            allowCredentials: [],
            userVerification: 'required',
        });
    }

    /**
     * Verifies a registration against the challenge the server issued. Null when it does not verify: the reason goes
     * to the log.
     *
     * @param credential the credential the browser returned, in its JSON form
     * @param challenge the challenge issued by the server, base64url
     */
    async verifyRegistration(
        credential: RegistrationResponseJSON,
        challenge: string,
        request: IWebauthnRequest | null = null,
    ): Promise<IRegistrationInfo | null> {
        let registrationInfo: IRegistrationInfo | null = null;

        try {
            const verification = await verifyRegistrationResponse({
                response: credential,
                expectedChallenge: challenge,
                expectedOrigin: this.webauthnConfig.getOrigin(request),
                expectedRPID: this.webauthnConfig.getRpId(request),
                requireUserVerification: true,
                supportedAlgorithmIDs: Webauthn.ALGORITHMS,
            });

            if (verification.verified === true && verification.registrationInfo !== undefined) {
                registrationInfo = verification.registrationInfo;
            } else {
                this.logger.warn('WebAuthn registration refused: not verified');
            }
        } catch (error: unknown) {
            this.logger.warn(`WebAuthn registration refused: ${error instanceof Error ? error.message : String(error)}`);
        }

        return registrationInfo;
    }

    /**
     * Verifies a login: the signature of the challenge the server issued, against the enrolled key. Returns what the
     * library tells, with the new counter, or null when it does not verify: the reason goes to the log.
     *
     * @param credential the credential the browser returned, in its JSON form
     * @param challenge the challenge issued by the server, base64url
     */
    async verifyAuthentication(
        credential: AuthenticationResponseJSON,
        challenge: string,
        credentialRecord: WebAuthnCredential,
        request: IWebauthnRequest | null = null,
    ): Promise<IAuthenticationInfo | null> {
        let authenticationInfo: IAuthenticationInfo | null = null;

        try {
            const verification = await verifyAuthenticationResponse({
                response: credential,
                expectedChallenge: challenge,
                expectedOrigin: this.webauthnConfig.getOrigin(request),
                expectedRPID: this.webauthnConfig.getRpId(request),
                credential: credentialRecord,
                requireUserVerification: true,
            });

            if (verification.verified === true) {
                authenticationInfo = verification.authenticationInfo;
            } else {
                this.logger.warn('WebAuthn login refused: not verified');
            }
        } catch (error: unknown) {
            this.logger.warn(`WebAuthn login refused: ${error instanceof Error ? error.message : String(error)}`);
        }

        return authenticationInfo;
    }

    /**
     * The record of an enrolled key, rebuilt from what is stored: the values in base64url, as the JSON contract
     * carries them.
     */
    createCredentialRecord(
        credentialId: string,
        credentialPublicKey: string,
        counter: number,
        transports: string[] = [],
    ): WebAuthnCredential {
        return {
            id: credentialId,
            publicKey: new Uint8Array(Buffer.from(credentialPublicKey, 'base64url')),
            counter,
            transports: transports as WebAuthnCredential['transports'],
        };
    }
}
