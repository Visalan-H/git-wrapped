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

No credentials, account identifiers, or production domains belong in this repository.

## Deployment

Deploy the repository to Vercel. Vercel builds the Vite client and discovers serverless handlers in `api/`. Configure server-only environment variables in the Vercel project; never use a `VITE_` prefix for credentials.
