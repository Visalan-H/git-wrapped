import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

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
