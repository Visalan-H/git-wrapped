import { eq } from 'drizzle-orm';

import type { Cache, Clock } from './cache.js';
import type { Database } from './db/client.js';
import { wrappedCache } from './db/schema.js';

/** The minimal read/write pair this cache needs; keeps PostgresCache testable without a real database. */
export interface CacheQueries<T> {
  find(key: string): Promise<{ value: T; expiresAt: Date } | undefined>;
  upsert(key: string, value: T, expiresAt: Date): Promise<void>;
}

/** Builds CacheQueries backed by the real `wrapped_cache` Postgres table via Drizzle. */
export function createDrizzleCacheQueries<T>(db: Database): CacheQueries<T> {
  return {
    async find(key) {
      const [row] = await db.select().from(wrappedCache).where(eq(wrappedCache.key, key)).limit(1);
      if (!row) return undefined;
      return { value: row.value as T, expiresAt: row.expiresAt };
    },
    async upsert(key, value, expiresAt) {
      await db
        .insert(wrappedCache)
        .values({ key, value: value as never, expiresAt })
        .onConflictDoUpdate({ target: wrappedCache.key, set: { value: value as never, expiresAt } });
    },
  };
}

const systemClock: Clock = { now: () => Date.now() };

/**
 * Shared, cross-instance cache for normalized wrapped responses, backed by
 * Neon Postgres. This is what makes caching actually work in production:
 * unlike InMemoryCache, this survives cold starts and is shared across every
 * serverless instance, so a second visitor within the TTL window never
 * triggers another GitHub call.
 */
export class PostgresCache<T = unknown> implements Cache<T> {
  constructor(
    private readonly queries: CacheQueries<T>,
    private readonly clock: Clock = systemClock,
  ) {}

  async get(key: string): Promise<T | undefined> {
    const row = await this.queries.find(key);
    if (!row) return undefined;
    if (row.expiresAt.getTime() <= this.clock.now()) return undefined;
    return row.value;
  }

  async set(key: string, value: T, ttlMs: number): Promise<void> {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('Cache TTL must be positive.');
    await this.queries.upsert(key, value, new Date(this.clock.now() + ttlMs));
  }
}
