import { createHash, randomBytes } from 'node:crypto';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import type { Cache } from 'cache-manager';
import { PendingChallenge } from './pending-challenge';
import { WebauthnConfig } from './webauthn-config';
import { ChallengePurpose } from './webauthn.enums';

/** What is kept under the key of a challenge. */
interface IKeptChallenge {
    userId: number | string | null;
    userHandle?: string | null;
}

/**
 * THE CHALLENGES WAITING FOR THEIR CEREMONY — the `PasskeyChallenges` of blackcube/webauthn. A challenge is drawn by
 * the server, handed to the browser, and it is this copy the verification compares, never the one the browser sends
 * back. It is taken away at its first presentation, honoured or not: a challenge serves once.
 *
 * They are kept in the cache of NestJS (`CACHE_MANAGER` of `@nestjs/cache-manager`), whose store the application
 * chooses (Redis, a database…). That store must outlive the request and be shared by the instances of the
 * application: a challenge is issued by one request and taken by the next one, the memory of one process loses it as
 * soon as the next request reaches another.
 */
@Injectable()
export class PasskeyChallenges {
    protected static readonly CACHE_KEY_PREFIX = 'webauthn_challenge_';

    constructor(
        @Inject(CACHE_MANAGER) protected readonly cache: Cache,
        protected readonly webauthnConfig: WebauthnConfig,
    ) {
    }

    /**
     * Draws a challenge for this purpose and keeps it for challengeTtl seconds.
     *
     * @param userId the owner who enrols, as the application identifies it, null for a login
     * @param userHandle the user handle of the enrolment options, base64url, null for a login
     * @returns the challenge, base64url
     */
    async issue(challengePurpose: ChallengePurpose, userId: number | string | null = null, userHandle: string | null = null): Promise<string> {
        const challenge = randomBytes(this.webauthnConfig.getChallengeLength()).toString('base64url');
        const keptChallenge: IKeptChallenge = {
            userId,
            userHandle,
        };

        await this.cache.set(this.buildCacheKey(challenge, challengePurpose), keptChallenge, this.webauthnConfig.getChallengeTtl() * 1000);

        return challenge;
    }

    /**
     * Takes a challenge away: presented once, it is worth nothing any more. Null when it is unknown, expired, or
     * issued for another purpose.
     */
    async take(challenge: string, challengePurpose: ChallengePurpose): Promise<PendingChallenge | null> {
        let pendingChallenge: PendingChallenge | null = null;
        const cacheKey = this.buildCacheKey(challenge, challengePurpose);
        const keptChallenge = await this.cache.get<IKeptChallenge>(cacheKey);

        if (keptChallenge !== undefined && keptChallenge !== null && typeof keptChallenge === 'object') {
            await this.cache.del(cacheKey);
            pendingChallenge = new PendingChallenge(keptChallenge.userId, keptChallenge.userHandle ?? null);
        }

        return pendingChallenge;
    }

    /**
     * The key of a challenge: the purpose is part of it, a registration challenge is not found at a login.
     */
    protected buildCacheKey(challenge: string, challengePurpose: ChallengePurpose): string {
        const prefix = (this.constructor as typeof PasskeyChallenges).CACHE_KEY_PREFIX;

        return `${prefix}${challengePurpose}_${createHash('sha256').update(challenge).digest('hex')}`;
    }
}
