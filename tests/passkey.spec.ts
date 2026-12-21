import 'reflect-metadata';
import { ConnectionProvider } from '@blackcube/active-record';
import type { Connection } from '@blackcube/query';
import { Passkey } from '../samples/passkey';
import { Webauthn } from '../src/webauthn';
import { WebauthnConfig } from '../src/webauthn-config';
import { dbDescribe, testConnection } from './support/database-helper';
import { ReferenceCeremonies } from './support/reference-ceremonies';
import { ReferencePasskeys } from './support/reference-passkeys';

/**
 * THE PASSKEYS of blackcube/webauthn — the tests of its `PasskeyCest`: the sample model on the sample table, the keys
 * of the reference ceremonies stored, read back, used for a login. A real database, no mock.
 */
dbDescribe('Passkey', () => {
    let connection: Connection;

    beforeAll(async () => {
        connection = testConnection();
        ConnectionProvider.set(connection);
        await ReferencePasskeys.migrate(connection);
    });

    afterAll(async () => {
        await connection.close();
    });

    it('stores the keys of the reference and reads them back', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            const credential = ceremony.registration.credential;
            await ReferencePasskeys.store(ceremony);

            const passkey = await Passkey.getById(credential.id);

            expect(passkey).toBeInstanceOf(Passkey);
            expect(passkey?.getOwnerId()).toBe(ReferencePasskeys.OWNER_ID);
            expect(passkey?.getCredentialPublicKey()).toBe(credential.publicKey);
            expect(passkey?.getUserHandle()).toBe(ceremony.registration.options.user.id);
            expect(passkey?.getCounter()).toBe(credential.counter);
            expect(passkey?.getAaguid()).toBe(credential.aaguid);
            expect(passkey?.getTransports()).toBe(credential.transports.join(','));
            expect(passkey?.isActive()).toBe(true);
            expect(passkey?.getDateCreate()).toBeInstanceOf(Date);
        }
    });

    it('logs the stored keys in and keeps their counter', async () => {
        const webauthn = new Webauthn(new WebauthnConfig({ rpId: ReferenceCeremonies.RP_ID, origin: ReferenceCeremonies.ORIGIN }));

        for (const ceremony of ReferenceCeremonies.ALL) {
            const authentication = ceremony.authentication;
            await ReferencePasskeys.store(ceremony);
            const passkey = await Passkey.getById(ceremony.registration.credential.id) as Passkey;
            const credentialRecord = webauthn.createCredentialRecord(
                passkey.getId(),
                passkey.getCredentialPublicKey(),
                passkey.getCounter(),
                passkey.getTransports().split(','),
            );

            const authenticationInfo = await webauthn.verifyAuthentication(authentication.response, authentication.options.challenge, credentialRecord);
            expect(authenticationInfo).not.toBeNull();
            passkey.setCounter(authenticationInfo?.newCounter ?? 0);
            await passkey.save();

            expect((await Passkey.getById(passkey.getId()))?.getCounter()).toBe(authentication.newCounter);
        }
    });

    it('lists the passkeys by owner', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            await ReferencePasskeys.store(ceremony);
        }

        expect(Number(await Passkey.queryByOwnerId(ReferencePasskeys.OWNER_ID).count())).toBe(3);
        expect(Number(await Passkey.queryByOwnerId(ReferencePasskeys.OWNER_ID + 1).count())).toBe(0);
    });

    it('answers null for an unknown passkey', async () => {
        expect(await Passkey.getById('unknown-credential')).toBeNull();
    });
});
