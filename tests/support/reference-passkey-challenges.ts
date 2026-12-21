import { PasskeyChallenges } from '../../src/passkey-challenges';
import type { ChallengePurpose } from '../../src/webauthn.enums';

/**
 * The challenges of the tests: the reference ceremonies were signed on fixed challenges, so the tests keep those in
 * the cache, where the package would have drawn them at random — the `ReferencePasskeyChallenges` of
 * blackcube/webauthn.
 */
export class ReferencePasskeyChallenges extends PasskeyChallenges {
    async keep(challenge: string, challengePurpose: ChallengePurpose, userId: number | string | null = null, userHandle: string | null = null): Promise<void> {
        await this.cache.set(this.buildCacheKey(challenge, challengePurpose), {
            userId,
            userHandle,
        }, this.webauthnConfig.getChallengeTtl() * 1000);
    }
}
