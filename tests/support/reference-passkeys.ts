import { ConnectionProvider } from '@blackcube/active-record';
import type { Connection } from '@blackcube/query';
import { Passkey } from '../../samples/passkey';
import { createSampleTable } from './database-helper';
import type { IReferenceCeremony } from './reference-ceremonies';

/**
 * The sample passkeys table on the test base, and the keys enrolled by the reference library stored in it — the
 * `ReferencePasskeys` of blackcube/webauthn.
 */
export class ReferencePasskeys {
    static readonly OWNER_ID = 42;

    /**
     * Plays the sample statement again, from an empty table.
     */
    static async migrate(connection: Connection): Promise<void> {
        await createSampleTable(connection, 'passkeys.sql', 'passkeys');
    }

    /**
     * Stores the key of a reference ceremony as it was enrolled, in place of the one left by a previous test.
     */
    static async store(ceremony: IReferenceCeremony): Promise<Passkey> {
        const credential = ceremony.registration.credential;
        const passkey = new Passkey();
        const transaction = await ConnectionProvider.get().beginTransaction();

        passkey.setId(credential.id);
        passkey.setName(ceremony.algorithm);
        passkey.setOwnerId(ReferencePasskeys.OWNER_ID);
        passkey.setType(credential.credentialType);
        passkey.setAttestationType(credential.fmt);
        passkey.setAaguid(credential.aaguid);
        passkey.setCredentialPublicKey(credential.publicKey);
        passkey.setUserHandle(ceremony.registration.options.user.id);
        passkey.setCounter(credential.counter);
        passkey.setTransports(credential.transports.join(','));
        try {
            const previousPasskey = await Passkey.getById(credential.id);

            if (previousPasskey !== null) {
                await previousPasskey.delete();
            }
            await passkey.save();
            await transaction.commit();
        } catch (error: unknown) {
            await transaction.rollBack();
            throw error;
        }

        return passkey;
    }
}
