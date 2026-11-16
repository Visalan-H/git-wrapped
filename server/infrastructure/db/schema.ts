import { index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * A plain key/value cache table. `key` is the wrapped-response cache key
 * (see createWrappedCacheKey); `value` is the normalized JSON response;
 * `expiresAt` is when the row stops being valid. A cheap cron/cleanup job
 * can delete rows where expiresAt < now() — Postgres has no built-in TTL.
 */
export const wrappedCache = pgTable('wrapped_cache', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

/**
 * One fixed-window counter per hashed rate-limit key. `resetAt` is the end of
 * the current window; once it passes, the next hit starts a new window at 1.
 * The index on `resetAt` keeps the expired-row cleanup cheap.
 */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('rate_limits_reset_at_idx').on(table.resetAt)],
);
