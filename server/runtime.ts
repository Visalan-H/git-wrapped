import { createApp } from './app.js';
import { createDatabase } from './infrastructure/db/client.js';
import { createGitHubGraphqlAdapter } from './github/client.js';
import { InMemoryCache, type Cache, type CacheableWrappedResult } from './infrastructure/cache.js';
import { InFlightDeduper } from './infrastructure/dedupe.js';
import { createDrizzleCacheQueries, PostgresCache } from './infrastructure/postgresCache.js';
import { createDrizzleRateLimitQueries, PostgresRateLimitStore } from './infrastructure/postgresRateLimit.js';
import {
  EndpointRateLimiter,
  InMemoryRateLimitStore,
  resolveRateLimitSalt,
  type RateLimitStore,
} from './infrastructure/rateLimit.js';
import { createCachedWrappedGenerator } from './wrapped/cachedGenerator.js';
import { createWrappedService } from './wrapped/service.js';
import type { WrappedResponseV1 } from '../shared/contracts.js';

export interface SharedInfrastructure {
  cache: Cache<CacheableWrappedResult<WrappedResponseV1>>;
  rateLimitStore: RateLimitStore;
}

/**
 * DATABASE_URL present -> Neon Postgres for both the cache and the rate
 * limiter, sharing one database client. Counts and cached results then hold
 * across every serverless instance and survive cold starts. Not set ->
 * in-memory stores, which only help within one warm process and are fine for
 * local development.
 */
export function createSharedInfrastructure(env: Record<string, string | undefined>): SharedInfrastructure {
  if (!env.DATABASE_URL) return { cache: new InMemoryCache(), rateLimitStore: new InMemoryRateLimitStore() };

  const db = createDatabase();
  return {
    cache: new PostgresCache(createDrizzleCacheQueries<CacheableWrappedResult<WrappedResponseV1>>(db)),
    rateLimitStore: new PostgresRateLimitStore(createDrizzleRateLimitQueries(db)),
  };
}

/** Builds the real, production Express app. Call once per process and reuse it. */
export function createProductionApp() {
  const { cache, rateLimitStore } = createSharedInfrastructure(process.env);
  const generator = createCachedWrappedGenerator({
    service: createWrappedService({ adapter: createGitHubGraphqlAdapter() }),
    cache,
    deduper: new InFlightDeduper(),
  });

  const rateLimiter = new EndpointRateLimiter(rateLimitStore, {
    salt: resolveRateLimitSalt(process.env),
  });

  return createApp({
    wrapped: { generator, rateLimiter },
    card: { generator, rateLimiter },
    og: { generator, rateLimiter, publicBaseUrl: process.env.VITE_PUBLIC_BASE_URL || undefined },
  });
}
