import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { PasskeyChallenges } from './passkey-challenges';
import { Webauthn } from './webauthn';
import { ChallengePurpose } from './webauthn.enums';
import type { IPasskey, IWebauthnRequest } from './webauthn.interfaces';

/** The request a login reaches the guard with: its JSON body, and the passkey the guard attaches. */
export interface IPasskeyLoginRequest extends IWebauthnRequest {
    body?: unknown;
    [attribute: string]: unknown;
}

/**
 * THE PASSKEY LOGIN, BEFORE THE HANDLER OF THE APPLICATION — the `AbstractPasskeyMiddleware` of blackcube/webauthn, as
 * a guard: NestJS authenticates in guards. It reads the request of HTTP (`switchToHttp()`). The body `{challenge, credential}` is
 * verified: the challenge is taken (it serves once), the passkey of the credential is read, its signature verified
 * against it, its counter saved. The verified passkey is attached to the request under `passkey`; the handler reads it
 * and signs its owner in — with a session, a token: that is the application's.
 *
 * The application extends it: it tells how to find a passkey (`getPasskey()`, its model) and how to refuse
 * (`refuse()`, which throws the exception it wants). What it injects in its constructor is its own choice.
 */
@Injectable()
export abstract class AbstractPasskeyGuard implements CanActivate {
    protected static readonly PASSKEY_ATTRIBUTE = 'passkey';

    protected readonly logger = new Logger(AbstractPasskeyGuard.name);

    constructor(
        protected readonly webauthn: Webauthn,
        protected readonly passkeyChallenges: PasskeyChallenges,
    ) {
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<IPasskeyLoginRequest>();
        const passkey = await this.verify(request);

        if (passkey === null) {
            this.refuse(request);
        } else {
            this.withPasskey(request, passkey);
        }

        return true;
    }

    /**
     * The passkey of a verified login, null when the login is refused: the reason goes to the log.
     */
    protected async verify(request: IPasskeyLoginRequest): Promise<IPasskey | null> {
        let verifiedPasskey: IPasskey | null = null;
        const body = request.body as { challenge?: unknown; credential?: { id?: unknown } } | undefined;
        const challenge = body?.challenge;
        const credential = body?.credential;

        if (typeof challenge !== 'string' || typeof credential !== 'object' || credential === null || typeof credential.id !== 'string') {
            this.logger.warn('Passkey login refused: the body carries no challenge and credential');
        } else {
            const pendingChallenge = await this.passkeyChallenges.take(challenge, ChallengePurpose.LOGIN);

            if (pendingChallenge === null) {
                this.logger.warn('Passkey login refused: no pending challenge');
            } else {
                const passkey = await this.getPasskey(credential.id);

                if (passkey === null || passkey.isActive() === false) {
                    this.logger.warn(`Passkey login refused: unknown or inactive passkey ${credential.id}`);
                } else {
                    const transports = passkey.getTransports() === '' ? [] : passkey.getTransports().split(',');
                    const credentialRecord = this.webauthn.createCredentialRecord(
                        passkey.getId(),
                        passkey.getCredentialPublicKey(),
                        passkey.getCounter(),
                        transports,
                    );
                    const authenticationInfo = await this.webauthn.verifyAuthentication(
                        credential as AuthenticationResponseJSON,
                        challenge,
                        credentialRecord,
                        request,
                    );

                    if (authenticationInfo !== null) {
                        passkey.setCounter(authenticationInfo.newCounter);
                        await passkey.save();
                        verifiedPasskey = passkey;
                    }
                }
            }
        }

        return verifiedPasskey;
    }

    /**
     * The request carries the verified passkey.
     */
    protected withPasskey(request: IPasskeyLoginRequest, passkey: IPasskey): void {
        const attributeName = (this.constructor as typeof AbstractPasskeyGuard).PASSKEY_ATTRIBUTE;

        request[attributeName] = passkey;
    }

    /**
     * The passkey of this credential identifier, from the model of the application; null refuses the login.
     */
    protected abstract getPasskey(credentialId: string): Promise<IPasskey | null>;

    /**
     * Refuses the login: one exception whatever the cause (an `UnauthorizedException` most often).
     */
    protected abstract refuse(request: IPasskeyLoginRequest): never;
}
