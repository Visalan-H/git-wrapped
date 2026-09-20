import type { VercelRequest, VercelResponse } from '@vercel/node';

import { GITHUB_USERNAME_PATTERN, PUBLIC_API_ERROR_MESSAGES } from '../../shared/constants';
import type { PublicApiError, WrappedResponseV1 } from '../../shared/contracts';
import { buildFinaleCardModel } from '../../shared/finaleCardModel';
import { productConfig } from '../../src/config/product';
import { getVercelClientIp, type EndpointRateLimiter } from '../infrastructure/rateLimit';
import { WrappedServiceError } from '../wrapped/errors';
import { renderFinaleCardSvg } from './renderCard';

export interface CardGenerator {
  generateWrapped(username: string): Promise<WrappedResponseV1>;
}

export interface CardHandlerDependencies {
  rateLimiter: EndpointRateLimiter;
  service: CardGenerator;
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
    case 'GITHUB_RATE_LIMITED':
    case 'UPSTREAM_UNAVAILABLE':
      return 503;
    case 'CONFIGURATION_ERROR':
    default:
      return 500;
  }
}

function readUsername(request: VercelRequest): string | undefined {
  const raw = request.query.username;
  return Array.isArray(raw) ? raw[0] : raw;
}

/** GET /api/card/:username — a 1080x1350 SVG share card built from the same model as the browser finale. */
export function createCardHandler(dependencies: CardHandlerDependencies) {
  return async function handler(request: VercelRequest, response: VercelResponse): Promise<void> {
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET');
      response.status(405).json(errorBody('UNKNOWN_ERROR'));
      return;
    }

    const username = readUsername(request);
    if (!username || !GITHUB_USERNAME_PATTERN.test(username)) {
      response.status(400).json(errorBody('INVALID_USERNAME'));
      return;
    }

    const clientIp = getVercelClientIp(request.headers) ?? '0.0.0.0';
    const limit = await dependencies.rateLimiter.check({ clientIp, username });
    if (!limit.allowed) {
      if (limit.retryAfterMs) response.setHeader('Retry-After', Math.ceil(limit.retryAfterMs / 1000).toString());
      response.status(429).json(errorBody('REQUEST_RATE_LIMITED'));
      return;
    }

    try {
      const data = await dependencies.service.generateWrapped(username);
      const model = buildFinaleCardModel(data);
      const svg = renderFinaleCardSvg(model);

      response.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      response.setHeader(
        'Content-Disposition',
        `inline; filename="${productConfig.name.toLowerCase().replace(/\s+/g, '-')}-${data.profile.login}.svg"`,
      );
      response.setHeader('Cache-Control', 'public, max-age=0, s-maxage=43200');
      response.status(200).send(svg);
    } catch (error) {
      const code = error instanceof WrappedServiceError ? error.code : 'UNKNOWN_ERROR';
      response.status(statusForCode(code)).json(errorBody(code));
    }
  };
}
