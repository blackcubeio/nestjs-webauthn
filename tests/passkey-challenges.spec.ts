import 'reflect-metadata';
import { PasskeyChallenges } from '../src/passkey-challenges';
import { PendingChallenge } from '../src/pending-challenge';
import { WebauthnConfig } from '../src/webauthn-config';
import { ChallengePurpose } from '../src/webauthn.enums';
import { closeCaches, redisCache } from './support/cache-helper';

/**
 * THE CHALLENGES of blackcube/webauthn — the tests of its `PasskeyChallengesCest`, in the cache of NestJS on the local
 * Redis: each step builds its own PasskeyChallenges on a new cache, as two requests would, so a challenge is only
 * found if the store outlives the instance that issued it. No mock.
 */

function createPasskeyChallenges(challengeTtl: number): PasskeyChallenges {
    return new PasskeyChallenges(redisCache(), new WebauthnConfig({ rpId: 'webauthn.test', origin: 'https://webauthn.test', challengeTtl }));
}

afterAll(async () => {
    await closeCaches();
});

describe('PasskeyChallenges', () => {
    it('serves a challenge once, for its user', async () => {
        const challenge = await createPasskeyChallenges(120).issue(ChallengePurpose.ENROL, 42);
        const pendingChallenge = await createPasskeyChallenges(120).take(challenge, ChallengePurpose.ENROL);

        expect(challenge).toHaveLength(43);
        expect(pendingChallenge).toBeInstanceOf(PendingChallenge);
        expect(pendingChallenge?.getUserId()).toBe(42);
        expect(await createPasskeyChallenges(120).take(challenge, ChallengePurpose.ENROL)).toBeNull();
    });

    it('issues a login challenge without user', async () => {
        const challenge = await createPasskeyChallenges(120).issue(ChallengePurpose.LOGIN);
        const pendingChallenge = await createPasskeyChallenges(120).take(challenge, ChallengePurpose.LOGIN);

        expect(pendingChallenge).toBeInstanceOf(PendingChallenge);
        expect(pendingChallenge?.getUserId()).toBeNull();
    });

    it('binds a challenge to its purpose', async () => {
        const challenge = await createPasskeyChallenges(120).issue(ChallengePurpose.LOGIN);

        expect(await createPasskeyChallenges(120).take(challenge, ChallengePurpose.ENROL)).toBeNull();
        expect(await createPasskeyChallenges(120).take(challenge, ChallengePurpose.LOGIN)).toBeInstanceOf(PendingChallenge);
    });

    it('refuses an expired challenge', async () => {
        const challenge = await createPasskeyChallenges(1).issue(ChallengePurpose.LOGIN);

        await new Promise<void>((resolve) => {
            setTimeout(resolve, 2000);
        });

        expect(await createPasskeyChallenges(1).take(challenge, ChallengePurpose.LOGIN)).toBeNull();
    });

    it('refuses an unknown challenge', async () => {
        expect(await createPasskeyChallenges(120).take('unknown-challenge', ChallengePurpose.LOGIN)).toBeNull();
    });

    it('draws the challenges at random', async () => {
        const passkeyChallenges = createPasskeyChallenges(120);

        const firstChallenge = await passkeyChallenges.issue(ChallengePurpose.LOGIN);
        const secondChallenge = await passkeyChallenges.issue(ChallengePurpose.LOGIN);

        expect(firstChallenge).not.toBe(secondChallenge);
    });
});
