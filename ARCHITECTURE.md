# Architecture

Git Wrapped turns a GitHub username into an 11-slide story. This document covers how the app is built, why it is built that way, and how to run it.

## The shape in one picture

```mermaid
flowchart LR
  Browser["Browser<br/>React story"] -->|GET /api/wrapped/:user| API
  Bots["Link-preview bots"] -->|GET /wrapped/:user| API
  subgraph Vercel
    Static["Static client<br/>Vite build"]
    API["One Express function<br/>api/index.ts"]
  end
  API --> Cache[("Neon Postgres<br/>cache + rate limits")]
  API -->|GraphQL, server token| GitHub["GitHub GraphQL API"]
  Browser --> Static
```

The browser talks only to this app. The GitHub token never leaves the server.

## Stack

| Layer | Choice |
| --- | --- |
| Client | Vite, React 19, strict TypeScript, React Router, motion |
| API | Express 5, deployed as one Vercel serverless function |
| Data contract | zod schemas in `shared/contracts.ts`, shared by client and server |
| Storage | Neon Postgres through Drizzle, with in-memory fallbacks |
| Images | Hand-built SVG for the share card, Satori and resvg for link previews |
| Tests | Vitest, React Testing Library, Supertest, Playwright |
| Hosting | Vercel, with Vercel Analytics |

## Folder map

```text
api/index.ts        Vercel entry: builds the Express app once per cold start
server/
  app.ts            every route, in one Express app
  runtime.ts        picks Postgres or in-memory stores from the environment
  github/           GraphQL queries, the adapter, and normalization
  metrics/          pure functions: calendar, languages, repositories, personas
  wrapped/          the service that builds one report, plus its cache wrapper
  card/             GET /api/card/:user, the share card as SVG
  og/               GET /api/og/:user and the bot share page
  infrastructure/   cache, rate limit, de-duplication, avatar fetch, database
shared/             code that runs on both sides: contracts, year shape, card model
src/
  features/landing/ the home page and its looping story preview
  features/story/   the story player, its 11 slides, art, music and share actions
  styles/           tokens and page CSS
tests/              fixtures and the Playwright suite
```

## Request flow

### A visitor opens a story

1. The browser loads `/wrapped/:username`. Vercel serves `index.html`, and React Router renders the story route.
2. The client calls `GET /api/wrapped/:username`.
3. The handler checks the rate limit, then asks the cached generator for the report.
4. On a cache miss the service fetches GitHub, computes every metric, validates the result against the zod contract, and stores it.
5. The client parses the response with the same schema, then builds the slides.

```text
GET /api/wrapped/:username
  rate limit (IP and username)
  cachedGenerator.generate
    cache hit            -> return
    in-flight dedupe     -> share one GitHub fetch between concurrent callers
    wrappedService.generateWrapped
      githubAdapter.fetchUser
      filter to the reporting window
      metrics: calendar, streak, weekdays, languages, repositories, personas
      zod validate
    cache write (12h, or 5m for an unknown account)
```

### A link is pasted into a chat app

`/wrapped/:username` is a client-rendered page, so a crawler would see only the generic site tags. `vercel.json` sends known preview bots (LinkedIn, X, Slack, WhatsApp, Discord and others) to `/api/share/:username` instead. That route returns a small HTML page whose Open Graph tags point at `/api/og/:username`, a 1200x630 PNG of that person's year.

The image route reads the cache first and skips the rate limit on a hit, because preview bots share IP addresses. Any failure redirects to the site-wide `/og.png`. A generic preview is better than a broken one.

## Getting data from GitHub

All GitHub access goes through `server/github/client.ts`, behind the `GitHubUserAdapter` interface. Tests inject fakes, so no test calls GitHub.

- One main GraphQL query reads the profile, the contribution calendar, contribution totals, and a sample of public repositories with their languages.
- Issues, pull requests and reviews come in pages of 100, capped at 5 pages. When the cap cuts a list short, the report marks the dependent metric as incomplete instead of guessing.
- Commit counts per repository come from a separate query. GitHub drops the whole result when one nested field fails, so this query is isolated. A failure there means "unknown", never "zero commits".
- Every response is parsed with zod before use. A malformed answer becomes a typed error, not a crash later.
- GitHub errors map to stable codes: `NOT_FOUND`, `UNSUPPORTED_ACCOUNT_TYPE`, `GITHUB_RATE_LIMITED`, `UPSTREAM_UNAVAILABLE` and others. The client shows a specific message for each.

## The report contract

`shared/contracts.ts` defines `WrappedResponseV1`. Both sides import it. The server validates its own output before it caches or sends it, and the client validates what it receives.

Every metric that can be missing carries an availability flag with a reason, for example `{ available: false, reason: 'INCOMPLETE_DATA' }`. Slides read the flag and change their copy. No slide shows a zero that really means "we could not tell".

## Metrics

All metrics are pure functions in `server/metrics/`, with unit tests.

- **Calendar.** Daily counts for the year, monthly totals, biggest days with ties, longest streak, and busiest weekdays. The calendar total is checked against GitHub's own total. A mismatch is logged and makes time-of-day data untrusted.
- **Activity time.** Issue, pull request and review timestamps fall into UTC bands. GitHub reports event times in UTC with no author offset, so the slide shows UTC and converts to the viewer's own zone in the browser.
- **Languages.** Bytes per language across public, non-fork repositories the user owns.
- **Repositories.** Top repositories by the user's commits, and the number of repositories created this year.
- **Personas.** One archetype and at most two badges, picked by a fixed priority list. Weekend Warrior, Consistency Champion, Open-Source Contributor, Sprinter, Reviewer, Polyglot, The Builder and Behind the Scenes come first, with The Explorer as the fallback. Thresholds live in `src/config/thresholds.ts` and are still provisional.

The calendar slides (biggest day, days showed up, longest break) compute from the daily calendar that the report already holds, in `src/features/story/calendarStats.ts`. They cost no extra GitHub call. A break only counts between two active days, so a late start or a quiet stretch right now is never a "break".

### The reporting window

The window runs from 2026-01-01 UTC to now, or to 2026-12-31 after the year ends. Before year end the copy says "2026 so far". The cache key uses the fixed window, not today's date, so only the TTL triggers a refresh.

## Caching, de-duplication and rate limits

The free GitHub token allows about 5,000 GraphQL points an hour, shared by every visitor. The design spends them once per username per 12 hours.

- **Cache.** One Postgres table, `wrapped_cache`, keyed by schema version, username and window. Success lives 12 hours, inside a 6 to 24 hour range. An unknown account lives 5 minutes, so a typo does not hit GitHub again and again. The schema version in the key changes when the report shape changes, so a deploy never serves stale shapes.
- **One cache for every route.** The story, the card and the preview image all read the same entry. Viewing a story and then downloading the card costs one GitHub fetch.
- **De-duplication.** Concurrent requests for the same username share one in-flight promise.
- **Rate limits.** 10 requests a minute per IP and 5 per username, in fixed windows. Client keys are hashed with `RATE_LIMIT_SALT`. The limiter fails open, because a database hiccup should not lock everyone out.
- **Fallbacks.** Without `DATABASE_URL`, both stores fall back to in-memory maps. That is fine for local work. In production, serverless cold starts would wipe them, so production uses Postgres.

## Why one Express function

Vercel can deploy one function per route. This app deploys the whole Express app as one function instead, and `vercel.json` rewrites every `/api/*` path to it.

- Every route shares one in-process de-duplication map and one database client.
- Locally it runs as a normal Node process with `npm run dev:api`, with no Vercel tooling.
- Routes are plain Express handlers with injected dependencies, so Supertest covers them without a network.

## The story player

`src/features/story/StoryController.tsx` runs the story. `storyModel.tsx` maps a report to the 11 slides, in order: opening, at a glance, momentum, biggest day, days showed up, consistency, longest break, rhythm, code DNA, projects, finale.

- **Navigation.** Tap, swipe, arrow keys, or the buttons. The tab remembers your slide in session storage, so a refresh keeps your place.
- **Motion.** Slides glide, words rise, numbers count up. Only opacity and position animate, which keeps phones smooth. Everything turns off under `prefers-reduced-motion`.
- **Art.** Each slide has a theme colour and a contour glow, drawn as SVG rings from `shared/contourRings.ts`. The year calendars are plain CSS grids.
- **Music.** An original synthwave loop at 112 BPM, made in the browser with the Web Audio API. Nothing is downloaded. Each slide's section renders ahead of time into a looping buffer with an `OfflineAudioContext`, so a busy main thread cannot make notes late. Browsers only allow sound after a tap, so music starts on "Tap to start". The mute choice is saved in local storage.
- **Accessibility.** Every slide has a heading and a text equivalent. "All stats" opens a plain summary of the whole report. The landing page preview is `inert` and hidden from screen readers.

## The share card

The finale card is one SVG template, `shared/finaleCardSvg.ts`, built from one model, `shared/finaleCardModel.ts`.

- The finale slide inlines it, and `GET /api/card/:username` serves the same SVG at 1080x1350. They cannot disagree.
- "Download card" turns the SVG into a PNG in the browser, with the fonts and avatar embedded. If that fails, it downloads the SVG.
- A hand-built SVG avoids a headless browser or a WASM renderer in the function. That keeps the function small and cold starts fast.

Link previews do need a PNG, because chat apps do not render SVG. `server/og/renderOg.ts` draws them with Satori and resvg, using static woff cuts of the story's fonts in `server/og/fonts/`.

## Privacy boundary

- The app reads only public GitHub data, plus the single private-contribution count that a user chooses to show on their own profile. It never shows private repository names.
- `GITHUB_TOKEN` is read only in `server/github/client.ts`. It never reaches the browser, a log, or a `VITE_` variable.
- Reports are cached for up to 24 hours and stored nowhere else.
- Analytics go through an allowlist of events in `src/lib/analytics.ts`. The schema cannot hold a username, repository, URL or count.

## Testing

- `npm run test` runs Vitest: pure metric functions, the Express app through Supertest with injected fakes, and React components.
- `npm run test:e2e` runs Playwright against the Vite dev server, with the API mocked by route interception. It covers all 11 slides, keyboard-only use, the summary, the no-activity state, an unknown account, a 320px fit check and 44px touch targets.
- `npm run check` runs lint, types, unit tests and the build. CI runs it and the Playwright suite on every pull request and every push to main.

## Run it yourself

You need Node.js 22 and a GitHub token. A Neon Postgres database is optional.

```sh
npm install
cp .env.example .env.local   # add GITHUB_TOKEN, and DATABASE_URL if you want it
npm run dev:api              # Express API on :3001
npm run dev                  # Vite on :5173, proxies /api to :3001
```

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | server | Fine-grained token for the GitHub GraphQL API. |
| `DATABASE_URL` | server | Neon Postgres connection string. Unset means in-memory stores. |
| `RATE_LIMIT_SALT` | server | Secret salt for hashed client keys. Production refuses to start without it. |
| `VITE_PUBLIC_BASE_URL` | build and browser | Public site URL without a trailing slash, for share links and `og:url`. |

Never give a secret a `VITE_` prefix. Vite ships those to the browser.

### Database migrations

Migrations live in `server/infrastructure/db/migrations`. With `DATABASE_URL` set, run `npm run db:migrate` before the first deploy and after each schema change. Run `npm run db:generate` only after editing `server/infrastructure/db/schema.ts`, and commit the new migration.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run dev:api` | Express API with reload |
| `npm run build` | Type-check and build the client |
| `npm run lint` | ESLint |
| `npm run typecheck` | Strict TypeScript for client and server |
| `npm run test` | Unit and component tests |
| `npm run test:e2e` | Playwright |
| `npm run check` | Lint, types, tests and build |
| `npm run db:generate`, `npm run db:migrate` | Drizzle migrations |
| `npm run og:site` | Render the site-wide `public/og.png` |

### Deploying

Import the repository into Vercel. Vercel builds the client and runs `api/index.ts` for every `/api/*` request. Set the environment variables above, point `DATABASE_URL` at Neon, and run the migrations once.

## Known limits

- One shared `GITHUB_TOKEN` serves every visitor. The cache covers small and medium traffic. A GitHub App with per-install tokens is the next step for more.
- Persona thresholds are provisional and not yet tuned against real users.
- Time-of-day data comes only from issues, pull requests and reviews, because those are the events with timestamps in the contributions query.
