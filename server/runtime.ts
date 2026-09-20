import { createApp } from './app';
import { createDatabase } from './infrastructure/db/client';
import { createGitHubGraphqlAdapter } from './github/client';
import { InMemoryCache, type Cache, type CacheableWrappedResult } from './infrastructure/cache';
import { InFlightDeduper } from './infrastructure/dedupe';
import { createDrizzleCacheQueries, PostgresCache } from './infrastructure/postgresCache';
import { EndpointRateLimiter, InMemoryRateLimitStore } from './infrastructure/rateLimit';
import { createCachedWrappedGenerator } from './wrapped/cachedGenerator';
import { createWrappedService } from './wrapped/service';
import type { WrappedResponseV1 } from '../shared/contracts';

/**
 * DATABASE_URL present -> Neon Postgres, shared across every serverless
 * instance and surviving cold starts. Not set -> an in-memory Map, which
 * only helps within one warm process and is fine for local development.
 */
function createSharedCache(): Cache<CacheableWrappedResult<WrappedResponseV1>> {
  if (!process.env.DATABASE_URL) return new InMemoryCache();

  const db = createDatabase();
  return new PostgresCache(createDrizzleCacheQueries<CacheableWrappedResult<WrappedResponseV1>>(db));
}

/** Builds the real, production Express app. Call once per process and reuse it. */
export function createProductionApp() {
  const generator = createCachedWrappedGenerator({
    service: createWrappedService({ adapter: createGitHubGraphqlAdapter() }),
    cache: createSharedCache(),
    deduper: new InFlightDeduper(),
  });

  const rateLimiter = new EndpointRateLimiter(new InMemoryRateLimitStore(), {
    salt: process.env.RATE_LIMIT_SALT ?? 'development-only-salt',
  });

  return createApp({
    wrapped: { generator, rateLimiter },
    card: { generator, rateLimiter },
  });
}
