import {
  CACHE_DEFAULT_TTL_MS,
  InMemoryCache,
  createWrappedCacheKey,
  loadOrCacheWrapped,
  type CacheableWrappedResult,
  type Clock,
} from './cache.js';

function fakeClock(initial = 0): Clock & { advance(ms: number): void } {
  let now = initial;
  return { now: () => now, advance: (ms) => { now += ms; } };
}

describe('wrapped cache', () => {
  it('returns a cached normalized result without loading again', async () => {
    const cache = new InMemoryCache<CacheableWrappedResult<unknown>>();
    const key = createWrappedCacheKey({
      schemaVersion: 'v1', username: 'OctoCat', windowStart: '2026-01-01', windowEnd: '2026-12-31',
    });
    const load = vi.fn().mockResolvedValue({ kind: 'success' as const, value: { login: 'OctoCat' } });

    await expect(loadOrCacheWrapped(cache, key, load)).resolves.toEqual({ kind: 'success', value: { login: 'OctoCat' } });
    await expect(loadOrCacheWrapped(cache, key, load)).resolves.toEqual({ kind: 'success', value: { login: 'OctoCat' } });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('separates schema and exact reporting-window keys while canonicalizing login casing', () => {
    const base = { schemaVersion: 'v1', username: 'OctoCat', windowStart: '2026-01-01', windowEnd: '2026-06-01' };
    expect(createWrappedCacheKey(base)).toBe(createWrappedCacheKey({ ...base, username: 'octocat' }));
    expect(createWrappedCacheKey(base)).not.toBe(createWrappedCacheKey({ ...base, schemaVersion: 'v2' }));
    expect(createWrappedCacheKey(base)).not.toBe(createWrappedCacheKey({ ...base, windowEnd: '2026-06-02' }));
  });

  it('expires success entries at their configured TTL', async () => {
    const clock = fakeClock();
    const cache = new InMemoryCache<string>(clock);
    await cache.set('key', 'value', CACHE_DEFAULT_TTL_MS);
    clock.advance(CACHE_DEFAULT_TTL_MS - 1);
    await expect(cache.get('key')).resolves.toBe('value');
    clock.advance(1);
    await expect(cache.get('key')).resolves.toBeUndefined();
  });

  it('caches not-found responses for a short TTL rather than failures', async () => {
    const clock = fakeClock();
    const cache = new InMemoryCache<CacheableWrappedResult<unknown>>(clock);
    const notFound = vi.fn().mockResolvedValue({ kind: 'not-found' as const });
    await loadOrCacheWrapped(cache, 'missing', notFound);
    await loadOrCacheWrapped(cache, 'missing', notFound);
    expect(notFound).toHaveBeenCalledTimes(1);

    const transientFailure = vi.fn().mockRejectedValue(new Error('upstream unavailable'));
    await expect(loadOrCacheWrapped(cache, 'failed', transientFailure)).rejects.toThrow('upstream unavailable');
    await expect(loadOrCacheWrapped(cache, 'failed', transientFailure)).rejects.toThrow('upstream unavailable');
    expect(transientFailure).toHaveBeenCalledTimes(2);
  });
});
