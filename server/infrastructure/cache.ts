export const CACHE_DEFAULT_TTL_MS = 12 * 60 * 60 * 1_000;
export const CACHE_MIN_TTL_MS = 6 * 60 * 60 * 1_000;
export const CACHE_MAX_TTL_MS = 24 * 60 * 60 * 1_000;
export const NOT_FOUND_CACHE_TTL_MS = 5 * 60 * 1_000;

export interface Cache<T = unknown> {
  get(key: string): Promise<T | undefined>;
  set(key: string, value: T, ttlMs: number): Promise<void>;
}

export interface Clock {
  now(): number;
}

const systemClock: Clock = { now: () => Date.now() };

export interface WrappedCacheKeyInput {
  schemaVersion: string;
  username: string;
  windowStart: string;
  windowEnd: string;
}

/** Creates an unambiguous key for normalized, public wrapped responses only. */
export function createWrappedCacheKey(input: WrappedCacheKeyInput): string {
  const username = input.username.trim().toLowerCase();
  if (!input.schemaVersion || !username || !input.windowStart || !input.windowEnd) {
    throw new Error('A wrapped cache key requires schema, username, and window bounds.');
  }

  return JSON.stringify(['wrapped', input.schemaVersion, username, input.windowStart, input.windowEnd]);
}

export function resolveCacheTtlMs(ttlMs = CACHE_DEFAULT_TTL_MS): number {
  if (!Number.isInteger(ttlMs) || ttlMs < CACHE_MIN_TTL_MS || ttlMs > CACHE_MAX_TTL_MS) {
    throw new Error('Cache TTL must be an integer between 6 and 24 hours.');
  }
  return ttlMs;
}

interface MemoryEntry<T> {
  value: T;
  expiresAt: number;
}

/** Development/test-only cache. It is process-local and must not be used in production. */
export class InMemoryCache<T = unknown> implements Cache<T> {
  private readonly entries = new Map<string, MemoryEntry<T>>();

  constructor(private readonly clock: Clock = systemClock) {}

  async get(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.clock.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  async set(key: string, value: T, ttlMs: number): Promise<void> {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('Cache TTL must be positive.');
    this.entries.set(key, { value, expiresAt: this.clock.now() + ttlMs });
  }

  size(): number {
    return this.entries.size;
  }
}

/** The subset of an Upstash Redis client used by this adapter. */
export interface RedisCacheClient {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, options: { px: number }): Promise<unknown>;
}

/**
 * Serverless-safe production cache adapter. Supply an @upstash/redis client at
 * application composition time, keeping this module independent of that package.
 */
export class RedisCache<T = unknown> implements Cache<T> {
  constructor(
    private readonly client: RedisCacheClient,
    private readonly keyPrefix = 'git-wrapped:cache:',
  ) {}

  async get(key: string): Promise<T | undefined> {
    const value = await this.client.get<T>(this.keyPrefix + key);
    return value ?? undefined;
  }

  async set(key: string, value: T, ttlMs: number): Promise<void> {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new Error('Cache TTL must be positive.');
    await this.client.set(this.keyPrefix + key, value, { px: ttlMs });
  }
}

export type CacheableWrappedResult<T> =
  | { kind: 'success'; value: T }
  | { kind: 'not-found' };

/**
 * Reads normalized success/not-found results from cache and stores only those
 * safe outcomes. Callers must let transient and unsanitized failures reject.
 */
export async function loadOrCacheWrapped<T>(
  cache: Cache<CacheableWrappedResult<T>>,
  key: string,
  load: () => Promise<CacheableWrappedResult<T>>,
  successTtlMs = CACHE_DEFAULT_TTL_MS,
): Promise<CacheableWrappedResult<T>> {
  const cached = await cache.get(key);
  if (cached) return cached;

  const result = await load();
  await cache.set(
    key,
    result,
    result.kind === 'not-found' ? NOT_FOUND_CACHE_TTL_MS : resolveCacheTtlMs(successTtlMs),
  );
  return result;
}
