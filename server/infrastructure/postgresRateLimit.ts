import { lte, sql } from 'drizzle-orm';

import type { Database } from './db/client.js';
import { rateLimits } from './db/schema.js';
import type { RateLimitAlgorithm, RateLimitStore, RateLimitStoreResult } from './rateLimit.js';

/** The two statements this store needs; keeps PostgresRateLimitStore testable without a real database. */
export interface RateLimitQueries {
  /**
   * One atomic statement: insert the key at count 1, or on conflict reset the
   * counter when the stored window has ended (`reset_at <= now`) and
   * increment it otherwise. Returns the count and window end after the hit.
   */
  hit(input: { key: string; now: Date; resetAt: Date }): Promise<{ count: number; resetAt: Date }>;
  /** Deletes every row whose window ended at or before `now`. */
  deleteExpired(now: Date): Promise<void>;
}

/** Builds RateLimitQueries backed by the real `rate_limits` Postgres table via Drizzle. */
export function createDrizzleRateLimitQueries(db: Database): RateLimitQueries {
  return {
    async hit({ key, now, resetAt }) {
      const expired = sql`${rateLimits.resetAt} <= ${now.toISOString()}::timestamptz`;
      const [row] = await db
        .insert(rateLimits)
        .values({ key, count: 1, resetAt })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: {
            count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
            resetAt: sql`case when ${expired} then ${resetAt.toISOString()}::timestamptz else ${rateLimits.resetAt} end`,
          },
        })
        .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
      if (!row) throw new Error('Rate-limit upsert returned no row.');
      return row;
    },
    async deleteExpired(now) {
      await db.delete(rateLimits).where(lte(rateLimits.resetAt, now));
    },
  };
}

/** Roughly one write in this many also sweeps expired rows. */
export const RATE_LIMIT_CLEANUP_RATE = 0.02;

export interface PostgresRateLimitOptions {
  /** Returns a number in [0, 1). Inject a fixed value in tests. */
  random?: () => number;
  /** Probability that a write also starts the expired-row sweep. */
  cleanupRate?: number;
  onCleanupError?: (error: unknown) => void;
}

/**
 * Shared fixed-window limiter backed by Neon Postgres, so counts hold across
 * every serverless instance.
 *
 * Each check is one atomic INSERT ... ON CONFLICT DO UPDATE ... RETURNING
 * statement. Neon's HTTP driver runs one statement per request and has no
 * interactive transactions, so nothing else can be atomic with it.
 *
 * Cleanup: on a small sampled fraction of writes the store also starts a
 * separate DELETE of expired rows. The check does not wait for it and swallows
 * its errors. A function instance may freeze before the sweep finishes, which
 * is fine: a later sampled write retries it, and expired rows are harmless
 * because the upsert resets them.
 *
 * Sliding-window is not supported. It needs the event history or a weighted
 * two-window read, which one statement cannot do atomically here. The store
 * throws, and EndpointRateLimiter then applies its failure mode (fail open by
 * default). Use the default fixed-window algorithm.
 */
export class PostgresRateLimitStore implements RateLimitStore {
  private readonly random: () => number;
  private readonly cleanupRate: number;

  constructor(
    private readonly queries: RateLimitQueries,
    private readonly options: PostgresRateLimitOptions = {},
  ) {
    this.random = options.random ?? Math.random;
    this.cleanupRate = options.cleanupRate ?? RATE_LIMIT_CLEANUP_RATE;
  }

  async consume(input: {
    key: string;
    limit: number;
    windowMs: number;
    algorithm: RateLimitAlgorithm;
    now: number;
  }): Promise<RateLimitStoreResult> {
    if (input.algorithm !== 'fixed-window') {
      throw new Error(`PostgresRateLimitStore supports only the fixed-window algorithm, not ${input.algorithm}.`);
    }

    // Same bucket math as InMemoryRateLimitStore so both stores agree.
    const resetAt = Math.floor(input.now / input.windowMs) * input.windowMs + input.windowMs;
    const row = await this.queries.hit({ key: input.key, now: new Date(input.now), resetAt: new Date(resetAt) });

    if (this.random() < this.cleanupRate) this.sweep(input.now);

    return {
      allowed: row.count <= input.limit,
      retryAfterMs: Math.max(0, row.resetAt.getTime() - input.now),
    };
  }

  private sweep(now: number): void {
    this.queries.deleteExpired(new Date(now)).catch((error: unknown) => this.options.onCleanupError?.(error));
  }
}
