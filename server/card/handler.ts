import type { Request, Response } from 'express';

import { GITHUB_USERNAME_PATTERN, PUBLIC_API_ERROR_MESSAGES } from '../../shared/constants.js';
import type { PublicApiError } from '../../shared/contracts.js';
import { buildFinaleCardModel } from '../../shared/finaleCardModel.js';
import { productConfig } from '../../src/config/product.js';
import { fetchAvatarDataUri } from '../infrastructure/avatar.js';
import { readVisitorDate } from '../infrastructure/visitorDate.js';
import { getVercelClientIp, type EndpointRateLimiter } from '../infrastructure/rateLimit.js';
import type { CachedWrappedGenerator } from '../wrapped/cachedGenerator.js';
import { WrappedServiceError } from '../wrapped/errors.js';
import { renderFinaleCardSvg } from './renderCard.js';

export interface CardHandlerDependencies {
  generator: CachedWrappedGenerator;
  rateLimiter: EndpointRateLimiter;
  /** Fetches the avatar as a data URI. Injected so tests never touch the network. */
  fetchAvatar?: (url: string) => Promise<string | null>;
}

function errorBody(code: PublicApiError['code']): PublicApiError {
  return { code, message: PUBLIC_API_ERROR_MESSAGES[code] } as PublicApiError;
}

function statusForCode(code: PublicApiError['code']): number {
  switch (code) {
    case 'INVALID_USERNAME':
      return 400;
    case 'NOT_FOUND':
      return 404;
    case 'UNSUPPORTED_ACCOUNT_TYPE':
      return 422;
    case 'YEAR_NOT_STARTED':
      return 409;
    case 'GITHUB_RATE_LIMITED':
    case 'UPSTREAM_UNAVAILABLE':
      return 503;
    case 'CONFIGURATION_ERROR':
    default:
      return 500;
  }
}

/**
 * GET /api/card/:username — a 1080x1350 SVG share card. Uses the same
 * cached generator as /wrapped, so it reads the same cache entry instead of
 * triggering a second GitHub fetch for a username someone already viewed.
 */
export function createCardHandler(dependencies: CardHandlerDependencies) {
  const fetchAvatar = dependencies.fetchAvatar ?? fetchAvatarDataUri;

  return async function handler(request: Request, response: Response): Promise<void> {
    const rawUsername = request.params.username;
    const username = Array.isArray(rawUsername) ? rawUsername[0] : rawUsername;
    if (!username || !GITHUB_USERNAME_PATTERN.test(username)) {
      response.status(400).json(errorBody('INVALID_USERNAME'));
      return;
    }

    const clientIp = getVercelClientIp(request.headers) ?? request.ip ?? '0.0.0.0';
    const limit = await dependencies.rateLimiter.check({ clientIp, username });
    if (!limit.allowed) {
      const retryAfterSeconds = limit.retryAfterMs ? Math.ceil(limit.retryAfterMs / 1000) : 0;
      if (retryAfterSeconds > 0) response.setHeader('Retry-After', retryAfterSeconds.toString());
      // The client's countdown reads the body, not the header.
      response.status(429).json({
        ...errorBody('REQUEST_RATE_LIMITED'),
        ...(retryAfterSeconds > 0 ? { retryAfterSeconds } : {}),
      });
      return;
    }

    try {
      const data = await dependencies.generator.generate(username, readVisitorDate(request));
      const model = buildFinaleCardModel(data);
      // Browsers drop external images when they draw an SVG onto a canvas, so the
      // avatar goes inline. Without it the card keeps the initial tile.
      const avatar = model.avatarUrl ? await fetchAvatar(model.avatarUrl) : null;
      const svg = renderFinaleCardSvg({ ...model, avatarUrl: avatar ?? '' });

      response.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      response.setHeader(
        'Content-Disposition',
        `inline; filename="${productConfig.name.toLowerCase().replace(/\s+/g, '-')}-${data.profile.login}.svg"`,
      );
      // A missed avatar caches briefly, so the photo returns on a later request.
      const sharedMaxAge = model.avatarUrl && !avatar ? 300 : 43200;
      response.setHeader('Cache-Control', `public, max-age=0, s-maxage=${sharedMaxAge}`);
      response.status(200).send(svg);
    } catch (error) {
      const code = error instanceof WrappedServiceError ? error.code : 'UNKNOWN_ERROR';
      response.status(statusForCode(code)).json(errorBody(code));
    }
  };
}
