import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AbstractPasskeyGuard, type IPasskeyLoginRequest } from '@blackcube/nestjs-webauthn';
import { PasskeyCeremonies } from './passkey-ceremonies';

/**
 * The passkey login of the application as a guard: its ceremonies, and one refusal whatever the cause. Put it before
 * the sign-in handler, which reads `request.passkey` and signs its owner in.
 */
@Injectable()
export class PasskeyGuard extends AbstractPasskeyGuard {
    constructor(passkeyCeremonies: PasskeyCeremonies) {
        super(passkeyCeremonies);
    }

    protected refuse(request: IPasskeyLoginRequest): never {
        throw new UnauthorizedException();
    }
}
