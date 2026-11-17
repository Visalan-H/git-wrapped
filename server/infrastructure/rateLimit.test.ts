import {
  EndpointRateLimiter,
  InMemoryRateLimitStore,
  getVercelClientIp,
  resolveRateLimitSalt,
  type RateLimitStore,
} from './rateLimit.js';

describe('EndpointRateLimiter', () => {
  const identity = { clientIp: '203.0.113.8', username: 'OctoCat' };

  it('limits usernames independently of IPs', async () => {
    const limiter = new EndpointRateLimiter(new InMemoryRateLimitStore(), {
      salt: 'test-salt', ipLimit: 10, usernameLimit: 1,
    });
    expect((await limiter.check(identity)).allowed).toBe(true);
    const usernameLimited = await limiter.check(identity);
    expect(usernameLimited).toMatchObject({ allowed: false, degraded: false });
    expect(usernameLimited.retryAfterMs).toBeGreaterThan(0);
  });

  it('limits IPs independently of usernames', async () => {
    const limiter = new EndpointRateLimiter(new InMemoryRateLimitStore(), {
      salt: 'test-salt', ipLimit: 1, usernameLimit: 10,
    });
    expect((await limiter.check(identity)).allowed).toBe(true);
    const ipLimited = await limiter.check({ ...identity, username: 'another-user' });
    expect(ipLimited).toMatchObject({ allowed: false, degraded: false });
  });

  it('stores neither raw IPs nor raw usernames in rate-limit keys', async () => {
    const store = new InMemoryRateLimitStore();
    const limiter = new EndpointRateLimiter(store, { salt: 'test-salt' });
    await limiter.check(identity);

    expect(store.keys()).toHaveLength(2);
    for (const key of store.keys()) {
      expect(key).not.toContain(identity.clientIp);
      expect(key).not.toContain(identity.username);
      expect(key).not.toContain(identity.username.toLowerCase());
      expect(key).toMatch(/:[a-f0-9]{64}$/);
    }
  });

  it('supports sliding-window expiry', async () => {
    let now = 0;
    const limiter = new EndpointRateLimiter(new InMemoryRateLimitStore(), {
      salt: 'test-salt', algorithm: 'sliding-window', windowMs: 100, ipLimit: 1, usernameLimit: 1,
    }, () => now);

    expect((await limiter.check(identity)).allowed).toBe(true);
    now = 99;
    expect((await limiter.check(identity)).allowed).toBe(false);
    now = 100;
    expect((await limiter.check(identity)).allowed).toBe(true);
  });

  it('returns only retry metadata when a limit blocks a request', async () => {
    const limiter = new EndpointRateLimiter(new InMemoryRateLimitStore(), {
      salt: 'test-salt', ipLimit: 1, usernameLimit: 10,
    }, () => 1_000);

    await limiter.check(identity);
    const decision = await limiter.check({ ...identity, username: 'another-user' });

    expect(decision).toEqual({ allowed: false, retryAfterMs: 59_000, degraded: false });
    expect(decision).not.toHaveProperty('key');
  });

  it('fails open by default and can fail closed when its production store is unavailable', async () => {
    const unavailable: RateLimitStore = { consume: async () => { throw new Error('redis unavailable'); } };
    const onStoreError = vi.fn();
    const failOpen = new EndpointRateLimiter(unavailable, { salt: 'test-salt', onStoreError });
    await expect(failOpen.check(identity)).resolves.toEqual({ allowed: true, degraded: true });
    expect(onStoreError).toHaveBeenCalledTimes(1);

    const failClosed = new EndpointRateLimiter(unavailable, { salt: 'test-salt', failureMode: 'fail-closed', windowMs: 10 });
    await expect(failClosed.check(identity)).resolves.toEqual({ allowed: false, retryAfterMs: 10, degraded: true });
  });
});

describe('getVercelClientIp', () => {
  it('uses only the first address from Vercel forwarded-for headers', () => {
    expect(getVercelClientIp({ 'x-forwarded-for': '203.0.113.8, 198.51.100.10' })).toBe('203.0.113.8');
    expect(getVercelClientIp({ 'x-forwarded-for': ['2001:db8::1'] })).toBe('2001:db8::1');
  });

  it('does not derive an identity when the trusted proxy header is absent', () => {
    expect(getVercelClientIp({ 'x-real-ip': '203.0.113.8' })).toBeUndefined();
    expect(getVercelClientIp({})).toBeUndefined();
  });
});

describe('resolveRateLimitSalt', () => {
  it('falls back to the development salt outside production', () => {
    expect(resolveRateLimitSalt({})).toBe('development-only-salt');
    expect(resolveRateLimitSalt({ VERCEL_ENV: 'preview' })).toBe('development-only-salt');
    expect(resolveRateLimitSalt({ VERCEL_ENV: 'development', RATE_LIMIT_SALT: 'dev-salt' })).toBe('dev-salt');
  });

  it('requires a private salt in production', () => {
    expect(() => resolveRateLimitSalt({ VERCEL_ENV: 'production' })).toThrow(/RATE_LIMIT_SALT/);
    expect(() => resolveRateLimitSalt({ VERCEL_ENV: 'production', RATE_LIMIT_SALT: '  ' })).toThrow(/RATE_LIMIT_SALT/);
    expect(() =>
      resolveRateLimitSalt({ VERCEL_ENV: 'production', RATE_LIMIT_SALT: 'development-only-salt' }),
    ).toThrow(/RATE_LIMIT_SALT/);
    expect(resolveRateLimitSalt({ VERCEL_ENV: 'production', RATE_LIMIT_SALT: 'private-value' })).toBe('private-value');
  });
});
