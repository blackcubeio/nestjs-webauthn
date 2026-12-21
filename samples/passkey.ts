import { AbstractPasskey } from '@blackcube/nestjs-webauthn';

/**
 * The passkey of the application: the owner is the user, in the `userId` column (`passkeys.sql`). Another
 * application maps its own column (administratorId, a uuid typed string…).
 */
export class Passkey extends AbstractPasskey {
    protected userId?: number;

    ownerIdColumn(): string {
        return 'userId';
    }

    getOwnerId(): number {
        return this.userId ?? 0;
    }

    setOwnerId(ownerId: number | string): void {
        this.userId = Number(ownerId);
    }
}
