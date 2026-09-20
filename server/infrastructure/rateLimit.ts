import { createHmac } from 'node:crypto';

export type RateLimitAlgorithm = 'fixed-window' | 'sliding-window';
export type RateLimitFailureMode = 'fail-open' | 'fail-closed';

export interface RateLimitConfig {
  algorithm: RateLimitAlgorithm;
  windowMs: number;
  ipLimit: number;
  usernameLimit: number;
  salt: string;
  failureMode: RateLimitFailureMode;
  onStoreError?: (error: unknown) => void;
}

export const DEFAULT_RATE_LIMITS = Object.freeze({
  algorithm: 'fixed-window' as const,
  windowMs: 60_000,
  ipLimit: 10,
  usernameLimit: 5,
  failureMode: 'fail-open' as const,
});

export function resolveRateLimitConfig(
  config: Partial<RateLimitConfig> & Pick<RateLimitConfig, 'salt'>,
): RateLimitConfig {
  const resolved: RateLimitConfig = { ...DEFAULT_RATE_LIMITS, ...config };
  if (!resolved.salt) throw new Error('A server-side rate-limit salt is required.');
  if (!Number.isInteger(resolved.windowMs) || resolved.windowMs <= 0) {
    throw new Error('Rate-limit windowMs must be a positive integer.');
  }
  if (!Number.isInteger(resolved.ipLimit) || resolved.ipLimit <= 0) {
    throw new Error('Rate-limit ipLimit must be a positive integer.');
  }
  if (!Number.isInteger(resolved.usernameLimit) || resolved.usernameLimit <= 0) {
    throw new Error('Rate-limit usernameLimit must be a positive integer.');
  }
  return resolved;
}

export interface RateLimitStoreResult {
  allowed: boolean;
  retryAfterMs: number;
}

/** Implementations must atomically consume and evaluate the supplied key. */
export interface RateLimitStore {
  consume(input: {
    key: string;
    limit: number;
    windowMs: number;
    algorithm: RateLimitAlgorithm;
    now: number;
  }): Promise<RateLimitStoreResult>;
}

interface FixedWindowCounter {
  count: number;
  resetAt: number;
}

/** Development/test-only process-local implementation; its keys are already HMAC hashes. */
export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly fixedCounters = new Map<string, FixedWindowCounter>();
  private readonly slidingEvents = new Map<string, number[]>();

  async consume(input: {
    key: string;
    limit: number;
    windowMs: number;
    algorithm: RateLimitAlgorithm;
    now: number;
  }): Promise<RateLimitStoreResult> {
    if (input.algorithm === 'fixed-window') return this.consumeFixed(input);
    return this.consumeSliding(input);
  }

  keys(): readonly string[] {
    return [...new Set([...this.fixedCounters.keys(), ...this.slidingEvents.keys()])];
  }

  private consumeFixed(input: {
    key: string;
    limit: number;
    windowMs: number;
    now: number;
  }): RateLimitStoreResult {
    const bucketStart = Math.floor(input.now / input.windowMs) * input.windowMs;
    const resetAt = bucketStart + input.windowMs;
    const current = this.fixedCounters.get(input.key);
    const counter = current && current.resetAt === resetAt ? current : { count: 0, resetAt };
    counter.count += 1;
    this.fixedCounters.set(input.key, counter);
    return { allowed: counter.count <= input.limit, retryAfterMs: Math.max(0, resetAt - input.now) };
  }

  private consumeSliding(input: {
    key: string;
    limit: number;
    windowMs: number;
    now: number;
  }): RateLimitStoreResult {
    const cutoff = input.now - input.windowMs;
    const events = (this.slidingEvents.get(input.key) ?? []).filter((event) => event > cutoff);
    const allowed = events.length < input.limit;
    if (allowed) events.push(input.now);
    this.slidingEvents.set(input.key, events);
    const oldest = events[0];
    return {
      allowed,
      retryAfterMs: allowed || oldest === undefined ? 0 : Math.max(0, oldest + input.windowMs - input.now),
    };
  }
}

/**
 * Production adapter for a Redis-backed atomic limiter supplied by the app.
 * An Upstash Ratelimit adapter can implement this tiny contract without making
 * the infrastructure layer depend on an optional package.
 */
export interface AtomicRateLimitBackend {
  consume(input: {
    key: string;
    limit: number;
    windowMs: number;
    algorithm: RateLimitAlgorithm;
    now: number;
  }): Promise<RateLimitStoreResult>;
}

export class RedisRateLimitStore implements RateLimitStore {
  constructor(private readonly backend: AtomicRateLimitBackend) {}

  consume(input: {
    key: string;
    limit: number;
    windowMs: number;
    algorithm: RateLimitAlgorithm;
    now: number;
  }): Promise<RateLimitStoreResult> {
    return this.backend.consume(input);
  }
}

export interface RateLimitIdentity {
  clientIp: string;
  username: string;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterMs?: number;
  degraded: boolean;
}

export class EndpointRateLimiter {
  private readonly config: RateLimitConfig;

  constructor(
    private readonly store: RateLimitStore,
    config: Partial<RateLimitConfig> & Pick<RateLimitConfig, 'salt'>,
    private readonly now: () => number = Date.now,
  ) {
    this.config = resolveRateLimitConfig(config);
  }

  async check(identity: RateLimitIdentity): Promise<RateLimitDecision> {
    try {
      return await this.evaluate(identity);
    } catch (error) {
      this.config.onStoreError?.(error);
      if (this.config.failureMode === 'fail-closed') {
        return { allowed: false, retryAfterMs: this.config.windowMs, degraded: true };
      }
      return { allowed: true, degraded: true };
    }
  }

  private async evaluate(identity: RateLimitIdentity): Promise<RateLimitDecision> {
    const now = this.now();
    const [ip, username] = await Promise.all([
      this.store.consume({
        key: this.keyFor('ip', identity.clientIp.trim()),
        limit: this.config.ipLimit,
        windowMs: this.config.windowMs,
        algorithm: this.config.algorithm,
        now,
      }),
      this.store.consume({
        key: this.keyFor('username', identity.username.trim().toLowerCase()),
        limit: this.config.usernameLimit,
        windowMs: this.config.windowMs,
        algorithm: this.config.algorithm,
        now,
      }),
    ]);

    const blocked = [ip, username].filter((result) => !result.allowed);
    return blocked.length === 0
      ? { allowed: true, degraded: false }
      : {
          allowed: false,
          retryAfterMs: Math.max(...blocked.map((result) => result.retryAfterMs)),
          degraded: false,
        };
  }

  private keyFor(scope: 'ip' | 'username', value: string): string {
    if (!value) throw new Error(`Rate-limit ${scope} cannot be empty.`);
    const digest = createHmac('sha256', this.config.salt).update(value).digest('hex');
    return `git-wrapped:rate-limit:v1:${scope}:${digest}`;
  }
}

/** Only trust this header when the request has arrived through Vercel's proxy. */
export function getVercelClientIp(headers: Record<string, string | string[] | undefined>): string | undefined {
  const forwarded = headers['x-forwarded-for'];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return value?.split(',')[0]?.trim() || undefined;
}
