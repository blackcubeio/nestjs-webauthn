import { createKeyv } from '@keyv/redis';
import { type Cache, createCache } from 'cache-manager';

/** The caches opened by the suite: closed after it, or Jest waits for their connections. */
const openedCaches: Cache[] = [];

/**
 * A new cache on the local Redis (`REDIS_URL`), as a new request of the application would have: a challenge is only
 * found if the store outlives the instance that issued it.
 */
export function redisCache(): Cache {
    const cache = createCache({
        stores: [
            createKeyv(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379'),
        ],
    });

    openedCaches.push(cache);

    return cache;
}

export async function closeCaches(): Promise<void> {
    for (const cache of openedCaches.splice(0)) {
        await cache.disconnect();
    }
}
