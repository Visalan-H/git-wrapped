# Server infrastructure

These modules deliberately depend only on small local interfaces. The
production cache is composed in a Vercel function from a Neon Postgres
database via Drizzle (`server/infrastructure/db/`). The rate limiter uses the
same database and client. `server/runtime.ts` picks Postgres when
`DATABASE_URL` is set and in-memory stores otherwise.

## Migrations

`npm run db:generate` writes SQL migrations to
`server/infrastructure/db/migrations/` from `db/schema.ts` and needs no
database connection. `npm run db:migrate` applies them to `DATABASE_URL`. The
first migration creates `wrapped_cache` and `rate_limits`.

## Cache

`createWrappedCacheKey` separates schema versions, canonical usernames, and the
exact reporting-window bounds. `loadOrCacheWrapped` caches normalized success
results for a configurable 6–24 hour TTL (12 hours by default) and explicit
`not-found` results for five minutes. It never caches thrown failures, so raw
GraphQL bodies, credentials, headers, and unsanitized upstream errors must not
be passed to it. Public GitHub data can remain visible until the cache TTL
expires after an upstream profile change — so re-checking a username on a
different day does not itself invalidate the cache, only the TTL does.

`InMemoryCache` is for development and tests only. It is process-local and
reset on every cold start, so it barely caches anything across real requests
in production. `PostgresCache` (`server/infrastructure/postgresCache.ts`) is
the production adapter: it reads/writes the `wrapped_cache` table through
Drizzle over Neon's HTTP driver, which needs no connection pool and is safe to
call fresh on every serverless invocation. Postgres has no built-in TTL, so
expired rows are left in the table until a cleanup job or query prunes
`expires_at < now()`; `PostgresCache.get` already treats an expired row as a
miss, so stale rows are harmless, just wasted storage.

## Deduplication

`InFlightDeduper` deduplicates only concurrent work in one function instance
and always removes a promise in `finally`, including when generation rejects.
No Redis lock is used: the shared cache bounds cross-instance duplication;
adding distributed lock expiry/failure modes is not justified without observed
cache-stampede pressure.

## Rate limiting

`EndpointRateLimiter` applies separate fixed-window limits of 10 requests per
minute per IP and 5 per minute per normalized username by default. Both identity
values are HMAC-SHA-256 hashed with a required server-side salt before entering
any key. Use a high-entropy, server-only `RATE_LIMIT_SALT`; do not rotate it
without expecting limits to reset.

The in-memory store is development/test-only. In production
`PostgresRateLimitStore` (`server/infrastructure/postgresRateLimit.ts`) keeps
one row per hashed key in `rate_limits`. Each check is a single
`INSERT ... ON CONFLICT (key) DO UPDATE ... RETURNING` statement: it resets
the counter when the stored window has ended, increments it otherwise, and
returns the count and window end. Neon's HTTP driver runs one statement per
request and has no interactive transactions, so this one statement is the
atomic unit. The store supports only the default `fixed-window` algorithm. For
`sliding-window` it throws, and the limiter then applies its failure mode.

Expired rows are cleaned up by a separate `DELETE` that runs on about 2% of
writes. The check does not wait for it, and it swallows errors (pass
`onCleanupError` to observe them). A frozen function instance may drop a
sweep, which is harmless because the upsert already resets expired rows. To
sweep by hand or from a cron job:

```sql
DELETE FROM rate_limits WHERE reset_at <= now();
```

`RATE_LIMIT_SALT` is required when `VERCEL_ENV` is `production`. The server
refuses to start if it is missing or equals the development default. Outside
production a development fallback keeps local runs working with no variables.

The production-safe default is **fail open** if the store is unavailable so
valid public generation requests are not turned into an outage. Pass
`onStoreError` to send the failure to monitoring. Deployments
with a higher abuse risk can opt into `failureMode: 'fail-closed'`; this returns
retry metadata but never leaks identity or internal rate-limit keys.

Only call `getVercelClientIp` for requests that reached the Vercel proxy. It
reads Vercel's `x-forwarded-for` request path and does not accept application-
defined client identity headers. Local callers should pass a trusted test or
adapter-provided address directly rather than forwarding arbitrary headers.
