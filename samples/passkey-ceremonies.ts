import { Injectable } from '@nestjs/common';
import { AbstractPasskeyCeremonies, type IPasskeyClass } from '@blackcube/nestjs-webauthn';
import { Passkey } from './passkey';

/**
 * The ceremonies of the application, on its passkey model: its routes call `enrolOptions()`, `enrol()`, `passkeys()`,
 * `remove()`, `loginOptions()` and `verify()`.
 */
@Injectable()
export class PasskeyCeremonies extends AbstractPasskeyCeremonies<Passkey> {
    protected getPasskeyClass(): IPasskeyClass<Passkey> {
        return Passkey;
    }
}
