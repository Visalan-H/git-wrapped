import { createGitHubGraphqlAdapter } from '../../server/github/client';
import { EndpointRateLimiter, InMemoryRateLimitStore } from '../../server/infrastructure/rateLimit';
import { createWrappedService } from '../../server/wrapped/service';
import { createCardHandler } from '../../server/card/handler';

/** See api/wrapped/[username].ts: this in-memory rate limiter is development-only. */
export default createCardHandler({
  service: createWrappedService({ adapter: createGitHubGraphqlAdapter() }),
  rateLimiter: new EndpointRateLimiter(new InMemoryRateLimitStore(), {
    salt: process.env.RATE_LIMIT_SALT ?? 'development-only-salt',
  }),
});
