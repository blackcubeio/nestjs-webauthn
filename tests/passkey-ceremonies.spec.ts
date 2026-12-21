import 'reflect-metadata';
import { ConnectionProvider } from '@blackcube/active-record';
import type { Connection } from '@blackcube/query';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { Passkey } from '../samples/passkey';
import { PasskeyCeremonies } from '../samples/passkey-ceremonies';
import { Webauthn } from '../src/webauthn';
import { WebauthnConfig } from '../src/webauthn-config';
import { ChallengePurpose } from '../src/webauthn.enums';
import type { IEnrolmentBody, ILoginBody, IWebauthnRequest } from '../src/webauthn.interfaces';
import { closeCaches, redisCache } from './support/cache-helper';
import { dbDescribe, testConnection } from './support/database-helper';
import { type IReferenceCeremony, ReferenceCeremonies } from './support/reference-ceremonies';
import { ReferencePasskeyChallenges } from './support/reference-passkey-challenges';
import { ReferencePasskeys } from './support/reference-passkeys';

/**
 * THE CEREMONIES OF THE ROUTES — the sample `PasskeyCeremonies`: the options of an enrolment, the enrolment of the
 * reference registrations, the list and the removal by owner, the options of a login, the login. A real database, the
 * cache of NestJS on the local Redis, no mock.
 */

const OTHER_CHALLENGE = 'b3RoZXItY2hhbGxlbmdl';

const request: IWebauthnRequest = {
    protocol: 'https',
    headers: {
        host: ReferenceCeremonies.RP_ID,
    },
};

function createPasskeyChallenges(): ReferencePasskeyChallenges {
    return new ReferencePasskeyChallenges(redisCache(), new WebauthnConfig({ rpId: ReferenceCeremonies.RP_ID, origin: ReferenceCeremonies.ORIGIN }));
}

function createPasskeyCeremonies(): PasskeyCeremonies {
    const webauthnConfig = new WebauthnConfig({ rpId: ReferenceCeremonies.RP_ID, origin: ReferenceCeremonies.ORIGIN });

    return new PasskeyCeremonies(new Webauthn(webauthnConfig), createPasskeyChallenges());
}

function enrolmentBody(challenge: string, ceremony: IReferenceCeremony): IEnrolmentBody {
    return {
        challenge,
        name: ceremony.algorithm,
        credential: ceremony.registration.response as RegistrationResponseJSON,
    };
}

function loginBody(challenge: string, ceremony: IReferenceCeremony): ILoginBody {
    return {
        challenge,
        credential: ceremony.authentication.response as AuthenticationResponseJSON,
    };
}

/** Keeps the enrolment challenge of a reference ceremony for this owner, as `enrolOptions()` would have. */
async function keepEnrolChallenge(ceremony: IReferenceCeremony, ownerId: number): Promise<void> {
    await createPasskeyChallenges().keep(ceremony.registration.options.challenge, ChallengePurpose.ENROL, ownerId, ceremony.registration.options.user.id);
}

dbDescribe('PasskeyCeremonies', () => {
    let connection: Connection;

    beforeAll(async () => {
        connection = testConnection();
        ConnectionProvider.set(connection);
    });

    beforeEach(async () => {
        await ReferencePasskeys.migrate(connection);
    });

    afterAll(async () => {
        await closeCaches();
        await connection.close();
    });

    it('gives the enrolment options with the passkeys of the owner, and keeps the challenge for the owner', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            await ReferencePasskeys.store(ceremony);
        }
        const passkeyCeremonies = createPasskeyCeremonies();

        const options = await passkeyCeremonies.enrolOptions(ReferencePasskeys.OWNER_ID, 'NDI', 'reference@webauthn.test', 'reference', request);
        const pendingChallenge = await createPasskeyChallenges().take(options.challenge, ChallengePurpose.ENROL);
        const otherOptions = await passkeyCeremonies.enrolOptions(ReferencePasskeys.OWNER_ID + 1, 'NDM', 'other', 'other', request);

        expect(options.excludeCredentials).toHaveLength(3);
        for (const ceremony of ReferenceCeremonies.ALL) {
            const credential = ceremony.registration.credential;
            expect(options.excludeCredentials).toContainEqual({ id: credential.id, type: 'public-key', transports: credential.transports });
        }
        expect(pendingChallenge?.getUserId()).toBe(ReferencePasskeys.OWNER_ID);
        expect(pendingChallenge?.getUserHandle()).toBe('NDI');
        expect(otherOptions.excludeCredentials).toEqual([]);
    });

    it('enrols the reference registrations for their owner: the row the reference stored', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            const credential = ceremony.registration.credential;
            await keepEnrolChallenge(ceremony, ReferencePasskeys.OWNER_ID);

            const passkey = await createPasskeyCeremonies().enrol(ReferencePasskeys.OWNER_ID, enrolmentBody(ceremony.registration.options.challenge, ceremony), request);
            const stored = await Passkey.getById(credential.id);

            expect(passkey).toBeInstanceOf(Passkey);
            expect(stored?.getOwnerId()).toBe(ReferencePasskeys.OWNER_ID);
            expect(stored?.getName()).toBe(ceremony.algorithm);
            expect(stored?.getType()).toBe(credential.credentialType);
            expect(stored?.getAttestationType()).toBe(credential.fmt);
            expect(stored?.getAaguid()).toBe(credential.aaguid);
            expect(stored?.getCredentialPublicKey()).toBe(credential.publicKey);
            expect(stored?.getUserHandle()).toBe(ceremony.registration.options.user.id);
            expect(stored?.getCounter()).toBe(credential.counter);
            expect(stored?.getTransports()).toBe(credential.transports.join(','));
            expect(stored?.isActive()).toBe(true);
        }
    });

    it('refuses an enrolment for another owner, and serves its challenge once', async () => {
        const ceremony = ReferenceCeremonies.ES256;
        const body = enrolmentBody(ceremony.registration.options.challenge, ceremony);
        await keepEnrolChallenge(ceremony, ReferencePasskeys.OWNER_ID);
        const passkeyCeremonies = createPasskeyCeremonies();

        expect(await passkeyCeremonies.enrol(ReferencePasskeys.OWNER_ID + 1, body, request)).toBeNull();
        expect(await passkeyCeremonies.enrol(ReferencePasskeys.OWNER_ID, body, request)).toBeNull();
        expect(await Passkey.getById(ceremony.registration.credential.id)).toBeNull();
    });

    it('refuses an enrolment whose challenge was never issued, and a body without credential', async () => {
        const ceremony = ReferenceCeremonies.ES256;
        const passkeyCeremonies = createPasskeyCeremonies();

        expect(await passkeyCeremonies.enrol(ReferencePasskeys.OWNER_ID, enrolmentBody(OTHER_CHALLENGE, ceremony), request)).toBeNull();
        expect(await passkeyCeremonies.enrol(ReferencePasskeys.OWNER_ID, { challenge: OTHER_CHALLENGE } as IEnrolmentBody, request)).toBeNull();
        expect(await Passkey.getById(ceremony.registration.credential.id)).toBeNull();
    });

    it('lists and removes only the passkeys of the owner', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            await ReferencePasskeys.store(ceremony);
        }
        const credentialId = ReferenceCeremonies.ES256.registration.credential.id;
        const passkeyCeremonies = createPasskeyCeremonies();

        expect(await passkeyCeremonies.passkeys(ReferencePasskeys.OWNER_ID)).toHaveLength(3);
        expect(await passkeyCeremonies.passkeys(ReferencePasskeys.OWNER_ID + 1)).toHaveLength(0);
        expect(await passkeyCeremonies.remove(ReferencePasskeys.OWNER_ID + 1, credentialId)).toBe(false);
        expect(await Passkey.getById(credentialId)).not.toBeNull();
        expect(await passkeyCeremonies.remove(ReferencePasskeys.OWNER_ID, credentialId)).toBe(true);
        expect(await Passkey.getById(credentialId)).toBeNull();
        expect(await passkeyCeremonies.remove(ReferencePasskeys.OWNER_ID, credentialId)).toBe(false);
        expect(await passkeyCeremonies.passkeys(ReferencePasskeys.OWNER_ID)).toHaveLength(2);
    });

    it('gives the login options and keeps their challenge without owner', async () => {
        const options = await createPasskeyCeremonies().loginOptions(request);
        const pendingChallenge = await createPasskeyChallenges().take(options.challenge, ChallengePurpose.LOGIN);

        expect(options.allowCredentials).toEqual([]);
        expect(options.rpId).toBe(ReferenceCeremonies.RP_ID);
        expect(pendingChallenge?.getUserId()).toBeNull();
    });

    it('verifies the reference logins, saves their counter, and serves their challenge once', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            const authentication = ceremony.authentication;
            const body = loginBody(authentication.options.challenge, ceremony);
            await ReferencePasskeys.store(ceremony);
            await createPasskeyChallenges().keep(authentication.options.challenge, ChallengePurpose.LOGIN);
            const passkeyCeremonies = createPasskeyCeremonies();

            const passkey = await passkeyCeremonies.verify(body, request);

            expect(passkey).toBeInstanceOf(Passkey);
            expect(passkey?.getOwnerId()).toBe(ReferencePasskeys.OWNER_ID);
            expect(passkey?.getCounter()).toBe(authentication.newCounter);
            expect((await Passkey.getById(ceremony.registration.credential.id))?.getCounter()).toBe(authentication.newCounter);
            expect(await passkeyCeremonies.verify(body, request)).toBeNull();
        }
    });
});
