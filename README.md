# Git Wrapped 2026

Your 2026 in code, wrapped. Git Wrapped creates a shareable story from a developer's publicly visible GitHub activity. Private repositories and activity are never included.

## Requirements

- Node.js 22 or later
- npm
- A Neon Postgres database (free tier) — only required for the shared cache to persist across serverless cold starts. The app runs without it locally (falls back to an in-memory cache).

## Setup

```sh
npm install
cp .env.example .env.local
# fill in GITHUB_TOKEN (and DATABASE_URL if you want persistent caching locally)
npm run dev        # Vite client on :5173, proxies /api to :3001
npm run dev:api     # Express API on :3001
```

Run both in separate terminals. The Vite dev server proxies any `/api/*` request to the local Express server (see `vite.config.ts`).

If you set `DATABASE_URL`, create the cache table once:

```sh
npm run db:generate   # generates a migration from server/infrastructure/db/schema.ts
npm run db:migrate    # applies it to DATABASE_URL
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server (frontend only) |
| `npm run dev:api` | Start the Express API locally |
| `npm run build` | Type-check and create a production client build |
| `npm run lint` | Lint the codebase |
| `npm run typecheck` | Run strict TypeScript checks |
| `npm run test` | Run unit tests |
| `npm run test:e2e` | Run Playwright tests |
| `npm run check` | Run lint, types, unit tests, and build |
| `npm run db:generate` / `npm run db:migrate` | Drizzle migration workflow for the Postgres cache table |

## Architecture

- **Application:** Vite + React + strict TypeScript on the frontend.
- **API:** a single Express app (`server/app.ts`) with two routes, `GET /api/wrapped/:username` and `GET /api/card/:username`. It deploys to Vercel as **one** serverless function (`api/index.ts`) — `vercel.json` rewrites every `/api/*` request to it, so Express does its own routing instead of one Vercel function per endpoint. Locally it runs as a normal long-running process via `npm run dev:api`.
- **Routing:** React Router provides `/` and `/wrapped/:username`.
- **HTTP:** Axios is the browser and server HTTP client (for calling GitHub and for the browser calling our API).
- **Testing:** Vitest + React Testing Library + Supertest for the API, Playwright for e2e.
- **GitHub credentials:** a server-only fine-grained `GITHUB_TOKEN`, read only inside `server/github/client.ts`. Never sent to the browser or logged.
- **Cache:** normalized wrapped responses are cached for 6–24h (12h default) in a Postgres table (`wrapped_cache`) via Drizzle + Neon's serverless HTTP driver (`server/infrastructure/postgresCache.ts`). If `DATABASE_URL` isn't set, falls back to an in-memory `Map` (dev-only — doesn't survive restarts or serverless cold starts). Both `/wrapped` and `/card` read/write the **same** cache entry (`server/wrapped/cachedGenerator.ts`), so downloading a card for a username you already viewed doesn't trigger a second GitHub call.
- **Rate limiting:** 10 req/min per IP, 5 req/min per username, currently an in-memory store (documented dev-only limitation — see "Known limitations" below).
- **Analytics:** an allowlisted event interface (`src/lib/analytics.ts`) wired to real call sites; no concrete provider connected yet.
- **License:** MIT.
- **Reporting period:** 2026-01-01T00:00:00.000Z through the current UTC time before year end, or 2026-12-31T23:59:59.000Z afterwards. Pre-year-end copy says "2026 so far". Note: the cache key is based on this fixed window, not "today's date" — so re-checking a username the next day doesn't itself force a refresh, only the TTL does.
- **Archetypes and badges:** initial thresholds remain provisional, to be calibrated during beta. The default archetype is The Builder.
- **Brand:** `Git Wrapped` and the canonical URL are working configuration values until brand handoff.
- **Share card format:** the downloadable card at `/api/card/:username` is a hand-templated SVG, not a PNG. This avoids a headless-browser/WASM image renderer, which is a heavy dependency for a single static image. The browser finale and the SVG card both build from the same `FinaleCardModel` (`shared/finaleCardModel.ts`), so they never disagree.

No credentials, account identifiers, or production domains belong in this repository.

## Testing

- `npm run test` runs unit/component tests (Vitest + React Testing Library + Supertest) for pure metric functions, the Express app (via Supertest, with injected fakes — no real GitHub or database calls), and UI components.
- `npm run test:e2e` runs Playwright against a local Vite dev server with the `/api/wrapped/:username` response mocked via route interception, covering the golden path (landing → all 8 slides → finale), direct route navigation, keyboard-only navigation, the accessible summary, the no-activity state, and an unknown-account error state. It never calls the real GitHub API.
- `npm run check` runs lint, typecheck, unit tests, and the production build; this is the gate to run before considering a change done.

## Data flow and privacy boundary

The browser only ever talks to this app's own endpoints (`/api/wrapped/:username`, `/api/card/:username`). The GitHub GraphQL token lives in the `GITHUB_TOKEN` server environment variable and is read only inside `server/github/client.ts`; it is never sent to the browser, logged, or embedded in a `VITE_*` variable. Normalized wrapped data is cached server-side for 6–24 hours and is not persisted anywhere else.

## Deployment

Deploy the repository to Vercel. Vercel builds the Vite client and runs `api/index.ts` (the whole Express app) as one serverless function for every `/api/*` request. Configure server-only environment variables (`GITHUB_TOKEN`, `DATABASE_URL`, `RATE_LIMIT_SALT`) in the Vercel project; never use a `VITE_` prefix for credentials.

`DATABASE_URL` should point at a Neon Postgres database. Run `npm run db:migrate` (with `DATABASE_URL` set to the production database) once to create the `wrapped_cache` table before the first deploy.

### Known limitations (pre-beta)

- Archetype/badge thresholds (`src/config/thresholds.ts`) are provisional defaults, not yet calibrated against real usage.
- Rate limiting still uses an in-memory store, which — like the pre-Postgres cache — doesn't share state across cold starts. Low risk today (a single GitHub token has ample quota once responses are cached), but worth moving to a shared backend if traffic grows.
- Analytics has an allowlisted event interface and real call sites, but no concrete provider (e.g. Vercel Analytics) is connected yet — events currently go to a no-op provider.
- A single shared `GITHUB_TOKEN` is used for all visitors (~5000 GraphQL points/hour). Caching means this is normally only spent once per unique username per 12h, so it comfortably covers small/medium traffic; a GitHub App would be the next step if this needs to scale further.
