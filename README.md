# Git Wrapped 2026

Your 2026 in code, wrapped. Git Wrapped creates a shareable story from a developer's publicly visible GitHub activity. Private repositories and activity are never included.

## Requirements

- Node.js 22 or later
- npm

## Setup

```sh
npm install
cp .env.example .env.local
npm run dev
```

The Vite client starts with `npm run dev`. Use `vercel dev` when you need to exercise local Vercel Functions.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create a production client build |
| `npm run lint` | Lint the codebase |
| `npm run typecheck` | Run strict TypeScript checks |
| `npm run test` | Run unit tests |
| `npm run test:e2e` | Run Playwright tests |
| `npm run check` | Run lint, types, unit tests, and build |

## Architecture decisions

The following provisional decisions can be revisited before the public beta without changing the browser API.

- **Application:** Vite, React, and strict TypeScript; Vercel Functions live under `api/`.
- **Routing:** React Router will provide `/` and `/wrapped/:username`.
- **HTTP:** Axios is the browser and server HTTP client.
- **Testing:** Vitest, React Testing Library, MSW, and Playwright.
- **Node and packages:** npm with Node.js 22+.
- **GitHub credentials:** A server-only fine-grained `GITHUB_TOKEN` is the prototype credential. A GitHub App is the planned production replacement.
- **Cache and rate limits:** Upstash Redis and Upstash Ratelimit are approved for production; local development may use an in-memory fallback.
- **Analytics:** Vercel Analytics is the default future adapter behind a small provider interface. Events must not include raw GitHub usernames.
- **License:** MIT.
- **Reporting period:** 2026-01-01T00:00:00.000Z through the current UTC time before year end, or 2026-12-31T23:59:59.000Z afterwards. Pre-year-end copy says “2026 so far”.
- **Archetypes and badges:** Initial thresholds remain provisional and will be centralized and calibrated during beta. The documented default archetype is The Builder.
- **Brand:** `Git Wrapped` and the canonical URL are working configuration values until brand handoff.
- **Share card format:** the downloadable card at `/api/card/:username` is a hand-templated SVG, not a PNG. This avoids a headless-browser/WASM image renderer, which is a heavy dependency for a single static image and has known incompatibilities running under a plain Node ESM environment. The browser finale and the SVG card both build from the same `FinaleCardModel` (`shared/finaleCardModel.ts`), so they never disagree.

No credentials, account identifiers, or production domains belong in this repository.

## Testing

- `npm run test` runs unit/component tests (Vitest + React Testing Library) for pure metric functions, the API handlers (with injected fakes, no real GitHub or Redis calls), and UI components.
- `npm run test:e2e` runs Playwright against a local Vite dev server with the `/api/wrapped/:username` response mocked via route interception, covering the golden path (landing → all 8 slides → finale), direct route navigation, keyboard-only navigation, the accessible summary, the no-activity state, and an unknown-account error state. It never calls the real GitHub API.
- `npm run check` runs lint, typecheck, unit tests, and the production build; this is the gate to run before considering a change done.

## Data flow and privacy boundary

The browser only ever talks to this app's own endpoints (`/api/wrapped/:username`, `/api/card/:username`). The GitHub GraphQL token lives in the `GITHUB_TOKEN` server environment variable and is read only inside `server/github/client.ts`; it is never sent to the browser, logged, or embedded in a `VITE_*` variable. Normalized wrapped data is cached server-side (in-memory in development; Redis in production) for 6–24 hours and is not persisted anywhere else.

## Deployment

Deploy the repository to Vercel. Vercel builds the Vite client and discovers serverless handlers in `api/`. Configure server-only environment variables in the Vercel project; never use a `VITE_` prefix for credentials.

Before a production deploy, swap the in-memory cache and rate-limit store in `api/wrapped/[username].ts` and `api/card/[username].ts` for `RedisCache`/`RedisRateLimitStore` (`server/infrastructure/cache.ts`, `server/infrastructure/rateLimit.ts`) backed by an `@upstash/redis` client — the in-memory versions are process-local and reset on every cold start, which is fine for local development but not for production.

### Known limitations (pre-beta)

- Archetype/badge thresholds (`src/config/thresholds.ts`) are provisional defaults, not yet calibrated against real usage.
- Production cache/rate-limit backends are documented but not wired to a live Upstash instance in this repository (no credentials are available in this environment).
- Analytics has an allowlisted event interface and real call sites, but no concrete provider (e.g. Vercel Analytics) is connected yet — events currently go to a no-op provider.
