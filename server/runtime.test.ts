import { InMemoryCache } from './infrastructure/cache.js';
import { PostgresCache } from './infrastructure/postgresCache.js';
import { PostgresRateLimitStore } from './infrastructure/postgresRateLimit.js';
import { InMemoryRateLimitStore } from './infrastructure/rateLimit.js';
import { createProductionApp, createSharedInfrastructure } from './runtime.js';

describe('createSharedInfrastructure', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses in-memory stores when DATABASE_URL is unset', () => {
    const { cache, rateLimitStore } = createSharedInfrastructure({});
    expect(cache).toBeInstanceOf(InMemoryCache);
    expect(rateLimitStore).toBeInstanceOf(InMemoryRateLimitStore);
  });

  it('uses Postgres stores when DATABASE_URL is set, without any network call at construction', () => {
    const env = { DATABASE_URL: 'postgres://user:pass@localhost.invalid/db' };
    vi.stubEnv('DATABASE_URL', env.DATABASE_URL);
    const { cache, rateLimitStore } = createSharedInfrastructure(env);
    expect(cache).toBeInstanceOf(PostgresCache);
    expect(rateLimitStore).toBeInstanceOf(PostgresRateLimitStore);
  });
});

describe('createProductionApp', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('refuses to start in production without a private rate-limit salt', () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('RATE_LIMIT_SALT', '');
    expect(() => createProductionApp()).toThrow(/RATE_LIMIT_SALT/);
  });

  it('starts outside production with no env variables', () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('VERCEL_ENV', '');
    vi.stubEnv('RATE_LIMIT_SALT', '');
    expect(() => createProductionApp()).not.toThrow();
  });
});
