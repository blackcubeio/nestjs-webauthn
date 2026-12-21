import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AbstractPasskeyGuard, type IPasskey, type IPasskeyLoginRequest } from '@blackcube/nestjs-webauthn';
import { Passkey } from './passkey';

/**
 * The passkey login of the application: its model, and one refusal whatever the cause. Put it before the sign-in
 * handler, which reads `request.passkey` and signs its owner in.
 */
@Injectable()
export class PasskeyGuard extends AbstractPasskeyGuard {
    protected async getPasskey(credentialId: string): Promise<IPasskey | null> {
        return await Passkey.getById(credentialId);
    }

    protected refuse(request: IPasskeyLoginRequest): never {
        throw new UnauthorizedException();
    }
}
