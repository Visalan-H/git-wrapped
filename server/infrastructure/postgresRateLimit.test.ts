import { EndpointRateLimiter } from './rateLimit.js';
import { PostgresRateLimitStore, type RateLimitQueries } from './postgresRateLimit.js';

/** Mirrors the SQL: reset when the stored window ended, otherwise increment. */
function fakeQueries() {
  const rows = new Map<string, { count: number; resetAt: Date }>();
  const queries: RateLimitQueries & { deleteExpired: ReturnType<typeof vi.fn> } = {
    hit: vi.fn(async ({ key, now, resetAt }) => {
      const row = rows.get(key);
      const next = !row || row.resetAt.getTime() <= now.getTime() ? { count: 1, resetAt } : { count: row.count + 1, resetAt: row.resetAt };
      rows.set(key, next);
      return next;
    }),
    deleteExpired: vi.fn(async (now: Date) => {
      for (const [key, row] of rows) if (row.resetAt.getTime() <= now.getTime()) rows.delete(key);
    }),
  };
  return { rows, queries };
}

const input = { key: 'k', limit: 2, windowMs: 1_000, algorithm: 'fixed-window' as const };

describe('PostgresRateLimitStore', () => {
  it('allows the first hit and reports the time to the window end', async () => {
    const { queries } = fakeQueries();
    const store = new PostgresRateLimitStore(queries, { random: () => 0.99 });
    await expect(store.consume({ ...input, now: 1_250 })).resolves.toEqual({ allowed: true, retryAfterMs: 750 });
  });

  it('blocks past the limit with the remaining window as retryAfterMs', async () => {
    const { queries } = fakeQueries();
    const store = new PostgresRateLimitStore(queries, { random: () => 0.99 });
    await store.consume({ ...input, now: 1_100 });
    await store.consume({ ...input, now: 1_200 });
    await expect(store.consume({ ...input, now: 1_300 })).resolves.toEqual({ allowed: false, retryAfterMs: 700 });
  });

  it('starts a new window once the old one ends', async () => {
    const { queries } = fakeQueries();
    const store = new PostgresRateLimitStore(queries, { random: () => 0.99 });
    await store.consume({ ...input, limit: 1, now: 1_100 });
    expect((await store.consume({ ...input, limit: 1, now: 1_900 })).allowed).toBe(false);
    await expect(store.consume({ ...input, limit: 1, now: 2_000 })).resolves.toEqual({ allowed: true, retryAfterMs: 1_000 });
  });

  it('rejects sliding-window instead of approximating it', async () => {
    const { queries } = fakeQueries();
    const store = new PostgresRateLimitStore(queries);
    await expect(store.consume({ ...input, algorithm: 'sliding-window', now: 0 })).rejects.toThrow(/fixed-window/);
    expect(queries.hit).not.toHaveBeenCalled();
  });

  it('sweeps expired rows on sampled writes without waiting for the sweep', async () => {
    const { rows, queries } = fakeQueries();
    const store = new PostgresRateLimitStore(queries, { random: () => 0, cleanupRate: 0.5 });
    await store.consume({ ...input, key: 'old', now: 100 });
    await store.consume({ ...input, key: 'new', now: 5_000 });
    await Promise.resolve();
    expect(queries.deleteExpired).toHaveBeenCalledTimes(2);
    expect([...rows.keys()]).toEqual(['new']);
  });

  it('skips the sweep when the random draw is above the cleanup rate', async () => {
    const { queries } = fakeQueries();
    const store = new PostgresRateLimitStore(queries, { random: () => 0.9, cleanupRate: 0.5 });
    await store.consume({ ...input, now: 0 });
    expect(queries.deleteExpired).not.toHaveBeenCalled();
  });

  it('swallows sweep failures and reports them', async () => {
    const { queries } = fakeQueries();
    queries.deleteExpired.mockRejectedValue(new Error('delete failed'));
    const onCleanupError = vi.fn();
    const store = new PostgresRateLimitStore(queries, { random: () => 0, onCleanupError });
    await expect(store.consume({ ...input, now: 0 })).resolves.toMatchObject({ allowed: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onCleanupError).toHaveBeenCalledTimes(1);
  });

  it('fails open through EndpointRateLimiter when the query layer rejects', async () => {
    const queries: RateLimitQueries = {
      hit: vi.fn().mockRejectedValue(new Error('neon unavailable')),
      deleteExpired: vi.fn(),
    };
    const limiter = new EndpointRateLimiter(new PostgresRateLimitStore(queries), { salt: 'test-salt' });
    await expect(limiter.check({ clientIp: '203.0.113.8', username: 'octocat' })).resolves.toEqual({
      allowed: true,
      degraded: true,
    });
  });

  it('fails open when sliding-window is configured', async () => {
    const { queries } = fakeQueries();
    const limiter = new EndpointRateLimiter(new PostgresRateLimitStore(queries), {
      salt: 'test-salt',
      algorithm: 'sliding-window',
    });
    await expect(limiter.check({ clientIp: '203.0.113.8', username: 'octocat' })).resolves.toEqual({
      allowed: true,
      degraded: true,
    });
  });

  it('enforces limits end to end through EndpointRateLimiter', async () => {
    const { queries } = fakeQueries();
    const limiter = new EndpointRateLimiter(
      new PostgresRateLimitStore(queries, { random: () => 0.99 }),
      { salt: 'test-salt', usernameLimit: 1 },
      () => 1_000,
    );
    const identity = { clientIp: '203.0.113.8', username: 'octocat' };
    expect((await limiter.check(identity)).allowed).toBe(true);
    expect(await limiter.check(identity)).toMatchObject({ allowed: false, degraded: false });
  });
});
