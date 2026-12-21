import { WebauthnDefault } from './webauthn.enums';
import type { IWebauthnOptions, IWebauthnRequest } from './webauthn.interfaces';

/**
 * WHERE THE PASSKEYS BELONG — the `WebauthnConfig` of blackcube/webauthn: the relying party identifier and the
 * origin, from the options or from the request, the timeout of the authenticator, the length and the lifetime of a
 * challenge.
 */
export class WebauthnConfig {
    protected readonly rpId: string | null;
    protected readonly origin: string | null;
    protected readonly timeout: number;
    protected readonly challengeLength: number;
    protected readonly challengeTtl: number;

    constructor(options: IWebauthnOptions = {}) {
        this.rpId = options.rpId ?? null;
        this.origin = options.origin ?? null;
        this.timeout = options.timeout ?? WebauthnDefault.Timeout;
        this.challengeLength = options.challengeLength ?? WebauthnDefault.ChallengeLength;
        this.challengeTtl = options.challengeTtl ?? WebauthnDefault.ChallengeTtl;
    }

    /**
     * The relying party identifier: the configured one, else the host of the request, else localhost.
     */
    getRpId(request: IWebauthnRequest | null = null): string {
        let rpId = 'localhost';
        const host = this.hostOf(request);

        if (this.rpId !== null) {
            rpId = this.rpId;
        } else if (host !== null) {
            rpId = host.replace(/:\d+$/, '');
        }

        return rpId;
    }

    /**
     * The origin the browser signs and the verification compares: the configured one, else the scheme, host and port
     * of the request, else https on the relying party identifier.
     */
    getOrigin(request: IWebauthnRequest | null = null): string {
        let origin = `https://${this.getRpId(request)}`;
        const host = this.hostOf(request);

        if (this.origin !== null) {
            origin = this.origin.replace(/\/+$/, '');
        } else if (host !== null) {
            origin = `${request?.protocol ?? 'https'}://${host}`;
        }

        return origin;
    }

    /** The time left to the holder to use the authenticator, in milliseconds: the authenticator applies it. */
    getTimeout(): number {
        return this.timeout;
    }

    /** The number of random bytes of a challenge. */
    getChallengeLength(): number {
        return this.challengeLength;
    }

    /** How long an issued challenge stays valid, in seconds: the time of the ceremony and of the round trip. */
    getChallengeTtl(): number {
        return this.challengeTtl;
    }

    /** The `Host` header of the request, null without request or without host. */
    protected hostOf(request: IWebauthnRequest | null): string | null {
        let host: string | null = null;
        const header = request?.headers.host;

        if (typeof header === 'string' && header !== '') {
            host = header;
        }

        return host;
    }
}
