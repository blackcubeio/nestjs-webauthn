import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { AbstractPasskey } from './abstract-passkey';
import { AbstractPasskeyCeremonies } from './abstract-passkey-ceremonies';
import type { ILoginBody, IWebauthnRequest } from './webauthn.interfaces';

/** The request a login reaches the guard with: its JSON body, and the passkey the guard attaches. */
export interface IPasskeyLoginRequest extends IWebauthnRequest {
    body?: unknown;
    [attribute: string]: unknown;
}

/**
 * THE PASSKEY LOGIN, BEFORE THE HANDLER OF THE APPLICATION — the `AbstractPasskeyMiddleware` of blackcube/webauthn, as
 * a guard: NestJS authenticates in guards. It reads the request of HTTP (`switchToHttp()`) and runs
 * `AbstractPasskeyCeremonies.verify()` on its body `{challenge, credential}`. The verified passkey is attached to the
 * request under `passkey`; the handler reads it and signs its owner in — with a session, a token: that is the
 * application's.
 *
 * The application extends it: it gives its ceremonies (its constructor) and tells how to refuse (`refuse()`, which
 * throws the exception it wants). A route can call `verify()` itself instead.
 */
@Injectable()
export abstract class AbstractPasskeyGuard implements CanActivate {
    protected static readonly PASSKEY_ATTRIBUTE = 'passkey';

    constructor(
        protected readonly passkeyCeremonies: AbstractPasskeyCeremonies,
    ) {
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest<IPasskeyLoginRequest>();
        const passkey = await this.passkeyCeremonies.verify(request.body as ILoginBody, request);

        if (passkey === null) {
            this.refuse(request);
        } else {
            this.withPasskey(request, passkey);
        }

        return true;
    }

    /**
     * The request carries the verified passkey.
     */
    protected withPasskey(request: IPasskeyLoginRequest, passkey: AbstractPasskey): void {
        const attributeName = (this.constructor as typeof AbstractPasskeyGuard).PASSKEY_ATTRIBUTE;

        request[attributeName] = passkey;
    }

    /**
     * Refuses the login: one exception whatever the cause (an `UnauthorizedException` most often).
     */
    protected abstract refuse(request: IPasskeyLoginRequest): never;
}
