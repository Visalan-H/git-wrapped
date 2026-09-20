import { createGitHubGraphqlAdapter } from '../../server/github/client';
import { InMemoryCache, type CacheableWrappedResult } from '../../server/infrastructure/cache';
import { InFlightDeduper } from '../../server/infrastructure/dedupe';
import { EndpointRateLimiter, InMemoryRateLimitStore } from '../../server/infrastructure/rateLimit';
import { createWrappedService } from '../../server/wrapped/service';
import { createWrappedHandler } from '../../server/wrapped/handler';
import type { WrappedResponseV1 } from '../../shared/contracts';

/**
 * The in-memory cache, deduper, and rate-limit store below are process-local
 * and reset on every cold start. They are the documented development-only
 * fallback; production must swap in RedisCache/RedisRateLimitStore backed by
 * an @upstash/redis client before deployment.
 */
export default createWrappedHandler({
  service: createWrappedService({ adapter: createGitHubGraphqlAdapter() }),
  cache: new InMemoryCache<CacheableWrappedResult<WrappedResponseV1>>(),
  deduper: new InFlightDeduper(),
  rateLimiter: new EndpointRateLimiter(new InMemoryRateLimitStore(), {
    salt: process.env.RATE_LIMIT_SALT ?? 'development-only-salt',
  }),
});
