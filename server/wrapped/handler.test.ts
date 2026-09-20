import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, expect, it, vi } from 'vitest';

import { typicalActiveUserFixture } from '../../tests/fixtures';
import { InMemoryCache, type CacheableWrappedResult } from '../infrastructure/cache';
import { InFlightDeduper } from '../infrastructure/dedupe';
import { EndpointRateLimiter, InMemoryRateLimitStore } from '../infrastructure/rateLimit';
import { WrappedServiceError } from './errors';
import { createWrappedHandler, type WrappedGenerator } from './handler';
import type { WrappedResponseV1 } from '../../shared/contracts';

function fakeRequest(overrides: Partial<VercelRequest> = {}): VercelRequest {
  return {
    method: 'GET',
    query: { username: 'octo-user' },
    headers: {},
    ...overrides,
  } as VercelRequest;
}

function fakeResponse(): VercelResponse & { statusCode?: number; body?: unknown; headers: Record<string, string> } {
  const headers: Record<string, string> = {};
  const response = {
    headers,
    setHeader(name: string, value: string) {
      headers[name] = value;
      return response;
    },
    status(code: number) {
      response.statusCode = code;
      return response;
    },
    json(payload: unknown) {
      response.body = payload;
      return response;
    },
  } as unknown as VercelResponse & { statusCode?: number; body?: unknown; headers: Record<string, string> };
  return response;
}

function makeDependencies(service: WrappedGenerator) {
  return {
    service,
    cache: new InMemoryCache<CacheableWrappedResult<WrappedResponseV1>>(),
    deduper: new InFlightDeduper(),
    rateLimiter: new EndpointRateLimiter(new InMemoryRateLimitStore(), { salt: 'test-salt' }),
  };
}

describe('wrapped API handler', () => {
  it('rejects non-GET methods with a 405 and Allow header', async () => {
    const handler = createWrappedHandler(makeDependencies({ generateWrapped: vi.fn() }));
    const response = fakeResponse();

    await handler(fakeRequest({ method: 'POST' }), response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe('GET');
  });

  it('rejects an invalid username with 400 before calling the service', async () => {
    const generateWrapped = vi.fn();
    const handler = createWrappedHandler(makeDependencies({ generateWrapped }));
    const response = fakeResponse();

    await handler(fakeRequest({ query: { username: '--nope--' } }), response);

    expect(response.statusCode).toBe(400);
    expect(generateWrapped).not.toHaveBeenCalled();
  });

  it('returns 200 with the normalized response on success', async () => {
    const handler = createWrappedHandler(
      makeDependencies({ generateWrapped: vi.fn().mockResolvedValue(typicalActiveUserFixture) }),
    );
    const response = fakeResponse();

    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual(typicalActiveUserFixture);
    expect(response.headers['Content-Type']).toBe('application/json');
  });

  it('maps an unknown username to 404', async () => {
    const handler = createWrappedHandler(
      makeDependencies({ generateWrapped: vi.fn().mockRejectedValue(new WrappedServiceError('NOT_FOUND')) }),
    );
    const response = fakeResponse();

    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(404);
  });

  it('maps an organization/bot account to 422', async () => {
    const handler = createWrappedHandler(
      makeDependencies({
        generateWrapped: vi.fn().mockRejectedValue(new WrappedServiceError('UNSUPPORTED_ACCOUNT_TYPE')),
      }),
    );
    const response = fakeResponse();

    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(422);
  });

  it('maps GitHub rate limiting to 503', async () => {
    const handler = createWrappedHandler(
      makeDependencies({ generateWrapped: vi.fn().mockRejectedValue(new WrappedServiceError('GITHUB_RATE_LIMITED')) }),
    );
    const response = fakeResponse();

    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(503);
  });

  it('returns 429 with Retry-After once the caller rate limit is exhausted', async () => {
    const dependencies = makeDependencies({ generateWrapped: vi.fn().mockResolvedValue(typicalActiveUserFixture) });
    const handler = createWrappedHandler(dependencies);

    for (let index = 0; index < 5; index += 1) {
      await handler(fakeRequest(), fakeResponse());
    }
    const response = fakeResponse();
    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(429);
    expect(response.headers['Retry-After']).toBeDefined();
  });

  it('serves a cache hit without calling the service again', async () => {
    const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
    const handler = createWrappedHandler(makeDependencies({ generateWrapped }));

    await handler(fakeRequest(), fakeResponse());
    await handler(fakeRequest(), fakeResponse());

    expect(generateWrapped).toHaveBeenCalledOnce();
  });

  it('deduplicates concurrent requests for the same username', async () => {
    let resolveGenerate!: (value: WrappedResponseV1) => void;
    const generateWrapped = vi.fn(
      () => new Promise<WrappedResponseV1>((resolve) => { resolveGenerate = resolve; }),
    );
    const handler = createWrappedHandler(makeDependencies({ generateWrapped }));

    const first = handler(fakeRequest(), fakeResponse());
    const second = handler(fakeRequest(), fakeResponse());
    await vi.waitFor(() => expect(generateWrapped).toHaveBeenCalled());
    resolveGenerate(typicalActiveUserFixture);
    await Promise.all([first, second]);

    expect(generateWrapped).toHaveBeenCalledOnce();
  });
});
