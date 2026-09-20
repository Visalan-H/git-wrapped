# Server infrastructure

These modules deliberately depend only on small local interfaces. Compose their
production adapters in a Vercel function with an `@upstash/redis` client and an
Upstash Ratelimit-backed `AtomicRateLimitBackend`; this keeps optional vendor
packages and credentials out of the infrastructure API.

## Cache

`createWrappedCacheKey` separates schema versions, canonical usernames, and the
exact reporting-window bounds. `loadOrCacheWrapped` caches normalized success
results for a configurable 6–24 hour TTL (12 hours by default) and explicit
`not-found` results for five minutes. It never caches thrown failures, so raw
GraphQL bodies, credentials, headers, and unsanitized upstream errors must not
be passed to it. Public GitHub data can remain visible until the cache TTL
expires after an upstream profile change.

`InMemoryCache` is for development and tests only. It is process-local and is
not an acceptable production/serverless fallback. `RedisCache` is safe for
serverless use when given an Upstash Redis client.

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

The in-memory store is development/test-only. Production must use an atomic
Redis/Upstash backend. The production-safe default is **fail open** if that
backend is unavailable so valid public generation requests are not turned into
an outage. Pass `onStoreError` to send the failure to monitoring. Deployments
with a higher abuse risk can opt into `failureMode: 'fail-closed'`; this returns
retry metadata but never leaks identity or internal rate-limit keys.

Only call `getVercelClientIp` for requests that reached the Vercel proxy. It
reads Vercel's `x-forwarded-for` request path and does not accept application-
defined client identity headers. Local callers should pass a trusted test or
adapter-provided address directly rather than forwarding arbitrary headers.
