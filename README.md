# Git Wrapped 2026

Your 2026 in code, wrapped. Git Wrapped creates a shareable story from a developer's publicly visible GitHub activity. Private repositories are never read. When a user shows private contributions on their GitHub profile, the story includes that one count, with no repository names.

## Requirements

- Node.js 22
- npm
- A Neon Postgres database (free tier). It is only needed to share the cache and rate limits across serverless cold starts. Without `DATABASE_URL` the app falls back to in-memory stores.

## Setup

```sh
npm install
cp .env.example .env.local
# fill in GITHUB_TOKEN (and DATABASE_URL if you want persistent caching locally)
npm run dev        # Vite client on :5173, proxies /api to :3001
npm run dev:api     # Express API on :3001
```

Run both in separate terminals. The Vite dev server proxies any `/api/*` request to the local Express server (see `vite.config.ts`).

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | server | Fine-grained token for the GitHub GraphQL API. Without it the API cannot fetch real data. |
| `DATABASE_URL` | server | Neon Postgres connection string for the shared cache and rate limits. Unset means in-memory fallbacks. |
| `RATE_LIMIT_SALT` | server | Secret salt for hashing client keys. Required in production: the function refuses to start without it when `VERCEL_ENV` is `production`. |
| `VITE_PUBLIC_BASE_URL` | build and browser | Public site URL, for example `https://your-domain`, without a trailing slash. Used for share links and `og:url`. Falls back to the page origin, and at build time to the Vercel domain. |

Never give a credential a `VITE_` prefix.

## Database migrations

Migrations are committed under `server/infrastructure/db/migrations` and cover `wrapped_cache` and the rate-limit table. With `DATABASE_URL` set, run `npm run db:migrate` once before the first deploy and again after every schema change. Run `npm run db:generate` only when `server/infrastructure/db/schema.ts` changes, and commit the new migration.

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
| `npm run db:generate` / `npm run db:migrate` | Drizzle migration workflow for the Postgres tables |

## Architecture

- **Application:** Vite + React + strict TypeScript on the frontend.
- **API:** a single Express app (`server/app.ts`) with two routes, `GET /api/wrapped/:username` and `GET /api/card/:username`. It deploys to Vercel as **one** serverless function (`api/index.ts`). `vercel.json` rewrites every `/api/*` request to it, so Express does its own routing instead of one Vercel function per endpoint. Locally it runs as a normal long-running process via `npm run dev:api`.
- **Routing:** React Router provides `/` and `/wrapped/:username`.
- **HTTP:** Axios is the browser and server HTTP client (for calling GitHub and for the browser calling our API).
- **Testing:** Vitest + React Testing Library + Supertest for the API, Playwright for e2e.
- **GitHub credentials:** a server-only fine-grained `GITHUB_TOKEN`, read only inside `server/github/client.ts`. Never sent to the browser or logged.
- **Cache:** normalized wrapped responses are cached for 6 to 24h (12h default) in a Postgres table (`wrapped_cache`) via Drizzle + Neon's serverless HTTP driver (`server/infrastructure/postgresCache.ts`). If `DATABASE_URL` isn't set, it falls back to an in-memory `Map` (dev-only, does not survive restarts or serverless cold starts). Both `/wrapped` and `/card` read/write the **same** cache entry (`server/wrapped/cachedGenerator.ts`), so downloading a card for a username you already viewed doesn't trigger a second GitHub call.
- **Rate limiting:** 10 req/min per IP, 5 req/min per username. The counters live in Postgres when `DATABASE_URL` is set and in memory otherwise (in-memory counters do not survive restarts or cold starts).
- **Analytics:** an allowlisted event interface (`src/lib/analytics.ts`) wired to real call sites, with Vercel Analytics as the provider.
- **License:** MIT.
- **Reporting period:** 2026-01-01T00:00:00.000Z through the current UTC time before year end, or 2026-12-31T23:59:59.000Z afterwards. Pre-year-end copy says "2026 so far". Note: the cache key is based on this fixed window, not "today's date". Re-checking a username the next day does not force a refresh; only the TTL does.
- **Archetypes and badges:** initial thresholds remain provisional, to be calibrated during beta. The default archetype is The Builder. There are no time-of-day archetypes: GitHub reports event times in UTC with no author offset.
- **Brand:** `Git Wrapped` is a working name until brand handoff. The canonical URL comes from `VITE_PUBLIC_BASE_URL` (`src/config/product.ts`).
- **Link previews:** `index.html` carries the site title, description, Open Graph and Twitter tags. `/wrapped/:username` is a client-rendered route, so its previews show the same generic card.
- **CI:** `.github/workflows/ci.yml` runs `npm run check` and the Playwright suite on every pull request and push to main.
- **Share card format:** `/api/card/:username` serves a hand-templated 1080x1350 SVG (`shared/finaleCardSvg.ts`), which avoids a headless-browser or WASM image renderer. The finale slide inlines the same SVG, and both build from the same `FinaleCardModel` (`shared/finaleCardModel.ts`), so they never disagree. "Download card" converts it to a PNG in the browser with the fonts and avatar embedded, and falls back to the SVG file when that fails.
- **Type and motion:** Archivo, Instrument Serif and Martian Mono, self-hosted through Fontsource. All animation and the story's auto-advance switch off under `prefers-reduced-motion`.

No credentials, account identifiers, or production domains belong in this repository.

## Testing

- `npm run test` runs unit/component tests (Vitest + React Testing Library + Supertest) for pure metric functions, the Express app (via Supertest, with injected fakes, so no real GitHub or database calls), and UI components.
- `npm run test:e2e` runs Playwright against a local Vite dev server with the `/api/wrapped/:username` response mocked via route interception, covering the golden path (landing → all 8 slides → finale), direct route navigation, keyboard-only navigation, the accessible summary, the no-activity state, and an unknown-account error state. It never calls the real GitHub API.
- `npm run check` runs lint, typecheck, unit tests, and the production build; this is the gate to run before considering a change done.

## Data flow and privacy boundary

The browser only ever talks to this app's own endpoints (`/api/wrapped/:username`, `/api/card/:username`). The GitHub GraphQL token lives in the `GITHUB_TOKEN` server environment variable and is read only inside `server/github/client.ts`; it is never sent to the browser, logged, or embedded in a `VITE_*` variable. Normalized wrapped data is cached server-side for 6 to 24 hours and is not persisted anywhere else.

## Deployment

Deploy the repository to Vercel. Vercel builds the Vite client and runs `api/index.ts` (the whole Express app) as one serverless function for every `/api/*` request. Set the variables from the table above in the Vercel project.

Point `DATABASE_URL` at a Neon Postgres database and run the migrations before the first deploy (see above).

### Known limitations (pre-beta)

- Archetype/badge thresholds (`src/config/thresholds.ts`) are provisional defaults, not yet calibrated against real usage.
- A single shared `GITHUB_TOKEN` is used for all visitors (~5000 GraphQL points/hour). Caching means this is normally only spent once per unique username per 12h, so it comfortably covers small/medium traffic; a GitHub App would be the next step if this needs to scale further.
