import type { Request, Response } from 'express';

import { GITHUB_USERNAME_PATTERN, PUBLIC_API_ERROR_MESSAGES } from '../../shared/constants.js';
import type { PublicApiError } from '../../shared/contracts.js';
import { readVisitorDate } from '../infrastructure/visitorDate.js';
import { getVercelClientIp, type EndpointRateLimiter } from '../infrastructure/rateLimit.js';
import type { CachedWrappedGenerator } from './cachedGenerator.js';
import { WrappedServiceError } from './errors.js';
import { CACHE_DEFAULT_TTL_MS } from '../infrastructure/cache.js';

export interface WrappedHandlerDependencies {
  generator: CachedWrappedGenerator;
  rateLimiter: EndpointRateLimiter;
  cacheTtlMs?: number;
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
    case 'REQUEST_RATE_LIMITED':
      return 429;
    case 'GITHUB_RATE_LIMITED':
    case 'UPSTREAM_UNAVAILABLE':
      return 503;
    case 'CONFIGURATION_ERROR':
    default:
      return 500;
  }
}

/** GET /api/wrapped/:username — an Express handler over the shared cached generator. */
export function createWrappedHandler(dependencies: WrappedHandlerDependencies) {
  const cacheTtlMs = dependencies.cacheTtlMs ?? CACHE_DEFAULT_TTL_MS;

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
      // A report whose last day is still running in UTC must not sit in the CDN for hours.
      const sharedMaxAge = Date.parse(data.reporting.to) > Date.now() ? 300 : Math.floor(cacheTtlMs / 1000);
      response.setHeader('Cache-Control', `public, max-age=0, s-maxage=${sharedMaxAge}`);
      response.status(200).json(data);
    } catch (error) {
      const code = error instanceof WrappedServiceError ? error.code : 'UNKNOWN_ERROR';
      response.status(statusForCode(code)).json(errorBody(code));
    }
  };
}
