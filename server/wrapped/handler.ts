import type { VercelRequest, VercelResponse } from '@vercel/node';

import { GITHUB_USERNAME_PATTERN, PUBLIC_API_ERROR_MESSAGES } from '../../shared/constants';
import type { PublicApiError, WrappedResponseV1 } from '../../shared/contracts';
import { REPORTING_WINDOW_END, REPORTING_WINDOW_START } from '../../shared/constants';
import {
  CACHE_DEFAULT_TTL_MS,
  createWrappedCacheKey,
  loadOrCacheWrapped,
  type Cache,
  type CacheableWrappedResult,
} from '../infrastructure/cache';
import type { InFlightDeduper } from '../infrastructure/dedupe';
import { getVercelClientIp, type EndpointRateLimiter } from '../infrastructure/rateLimit';
import { WrappedServiceError } from './errors';

export interface WrappedGenerator {
  generateWrapped(username: string): Promise<WrappedResponseV1>;
}

export interface WrappedHandlerDependencies {
  service: WrappedGenerator;
  cache: Cache<CacheableWrappedResult<WrappedResponseV1>>;
  deduper: InFlightDeduper;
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

function readUsername(request: VercelRequest): string | undefined {
  const raw = request.query.username;
  return Array.isArray(raw) ? raw[0] : raw;
}

/** Framework-thin handler; all collaborators are injected so tests never hit real infra. */
export function createWrappedHandler(dependencies: WrappedHandlerDependencies) {
  const cacheTtlMs = dependencies.cacheTtlMs ?? CACHE_DEFAULT_TTL_MS;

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

    const cacheKey = createWrappedCacheKey({
      schemaVersion: '1',
      username,
      windowStart: REPORTING_WINDOW_START,
      windowEnd: REPORTING_WINDOW_END,
    });

    try {
      const result = await loadOrCacheWrapped(
        dependencies.cache,
        cacheKey,
        () =>
          dependencies.deduper.run(cacheKey, async (): Promise<CacheableWrappedResult<WrappedResponseV1>> => {
            try {
              const value = await dependencies.service.generateWrapped(username);
              return { kind: 'success', value };
            } catch (error) {
              if (error instanceof WrappedServiceError && error.code === 'NOT_FOUND') {
                return { kind: 'not-found' };
              }
              throw error;
            }
          }),
        cacheTtlMs,
      );

      if (result.kind === 'not-found') {
        response.status(404).json(errorBody('NOT_FOUND'));
        return;
      }

      response.setHeader('Content-Type', 'application/json');
      response.setHeader('Cache-Control', `public, max-age=0, s-maxage=${Math.floor(cacheTtlMs / 1000)}`);
      response.status(200).json(result.value);
    } catch (error) {
      const code = error instanceof WrappedServiceError ? error.code : 'UNKNOWN_ERROR';
      response.status(statusForCode(code)).json(errorBody(code));
    }
  };
}
