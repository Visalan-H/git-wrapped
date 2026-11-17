import type { Request, Response } from 'express';

import { GITHUB_USERNAME_PATTERN, REPORTING_YEAR } from '../../shared/constants.js';
import type { WrappedResponseV1 } from '../../shared/contracts.js';
import { buildFinaleCardModel } from '../../shared/finaleCardModel.js';
import { escapeXml } from '../../shared/finaleCardSvg.js';
import { getVercelClientIp, type EndpointRateLimiter } from '../infrastructure/rateLimit.js';
import type { CachedWrappedGenerator } from '../wrapped/cachedGenerator.js';
import { OG_HEIGHT, OG_WIDTH, renderUserOgPng } from './renderOg.js';

/** The site-wide preview, served as a static file from public/. */
export const SITE_OG_PATH = '/og.png';
const AVATAR_TIMEOUT_MS = 2_500;

export interface OgHandlerDependencies {
  generator: CachedWrappedGenerator;
  rateLimiter: EndpointRateLimiter;
  /** Fetches the avatar. Injected so tests never touch the network. */
  fetchAvatar?: (url: string) => Promise<string | null>;
  /** Overrides the origin read from the request, for a custom domain. */
  publicBaseUrl?: string;
}

function readUsername(request: Request): string | null {
  const raw = request.params.username;
  const username = Array.isArray(raw) ? raw[0] : raw;
  return username && GITHUB_USERNAME_PATTERN.test(username) ? username : null;
}

async function fetchAvatarDataUri(url: string): Promise<string | null> {
  try {
    const sized = new URL(url);
    sized.searchParams.set('s', '352');
    const response = await fetch(sized, { signal: AbortSignal.timeout(AVATAR_TIMEOUT_MS) });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !/^image\/(png|jpeg|gif|webp)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
}

function fallbackToSiteImage(response: Response): void {
  // Short cache, so the real image replaces it once the report exists.
  response.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  response.redirect(302, SITE_OG_PATH);
}

/**
 * GET /api/og/:username — a 1200x630 PNG link preview for one user.
 *
 * Link-preview bots share IP addresses, so a cached report renders with no
 * rate limit. Usually the person sharing the link has just viewed their own
 * story, so the report is cached. A cache miss goes through the normal rate
 * limit before it may call GitHub. Any failure answers with the site-wide
 * image, because a broken preview is worse than a generic one.
 */
export function createOgImageHandler(dependencies: OgHandlerDependencies) {
  const fetchAvatar = dependencies.fetchAvatar ?? fetchAvatarDataUri;

  return async function handler(request: Request, response: Response): Promise<void> {
    const username = readUsername(request);
    if (!username) return fallbackToSiteImage(response);

    try {
      let data: WrappedResponseV1 | undefined = await dependencies.generator.peek(username);
      if (!data) {
        const clientIp = getVercelClientIp(request.headers) ?? request.ip ?? '0.0.0.0';
        const limit = await dependencies.rateLimiter.check({ clientIp, username });
        if (!limit.allowed) return fallbackToSiteImage(response);
        data = await dependencies.generator.generate(username);
      }

      const model = buildFinaleCardModel(data);
      const avatar = model.avatarUrl ? await fetchAvatar(model.avatarUrl) : null;
      const png = await renderUserOgPng(model, avatar);

      response.setHeader('Content-Type', 'image/png');
      response.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=43200');
      response.status(200).send(png);
    } catch {
      fallbackToSiteImage(response);
    }
  };
}

function originFor(request: Request, override: string | undefined): string {
  if (override) return override.replace(/\/+$/, '');
  const host = request.get('x-forwarded-host') ?? request.get('host') ?? 'localhost';
  const protocol = request.get('x-forwarded-proto')?.split(',')[0] ?? request.protocol;
  return `${protocol}://${host}`;
}

/**
 * GET /wrapped/:username for link-preview bots only (see the user-agent
 * rewrite in vercel.json). Bots do not run JavaScript, so the single-page app
 * cannot set per-user tags for them. This page carries the tags and a link.
 * It never calls GitHub: the image route does that work when the bot asks.
 */
export function createSharePageHandler(dependencies: Pick<OgHandlerDependencies, 'publicBaseUrl'>) {
  return function handler(request: Request, response: Response): void {
    const username = readUsername(request);
    const origin = originFor(request, dependencies.publicBaseUrl);
    const pageUrl = username ? `${origin}/wrapped/${username}` : `${origin}/`;
    const imageUrl = username ? `${origin}/api/og/${username}` : `${origin}${SITE_OG_PATH}`;
    const title = username ? `@${username}'s ${REPORTING_YEAR} on GitHub | Git Wrapped` : 'Git Wrapped';
    const description = username
      ? `@${username}'s year in code: contributions, streaks, languages and their developer archetype. Built from public GitHub data.`
      : `Turn your public GitHub activity into a shareable ${REPORTING_YEAR} story.`;
    const [t, d, u, i] = [title, description, pageUrl, imageUrl].map(escapeXml);

    response.setHeader('Content-Type', 'text/html; charset=utf-8');
    // No s-maxage: this route answers bots only, and the CDN must never hand it to a person.
    response.setHeader('Cache-Control', 'public, max-age=600');
    response.status(200).send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${t}</title>
<meta name="description" content="${d}">
<link rel="canonical" href="${u}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Git Wrapped">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${u}">
<meta property="og:image" content="${i}">
<meta property="og:image:width" content="${OG_WIDTH}">
<meta property="og:image:height" content="${OG_HEIGHT}">
<meta property="og:image:alt" content="${t}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${i}">
</head>
<body><a href="${u}">${t}</a></body>
</html>
`);
  };
}
