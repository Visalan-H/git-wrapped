import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, expect, it, vi } from 'vitest';

import { typicalActiveUserFixture } from '../../tests/fixtures';
import { EndpointRateLimiter, InMemoryRateLimitStore } from '../infrastructure/rateLimit';
import { WrappedServiceError } from '../wrapped/errors';
import { createCardHandler, type CardGenerator } from './handler';

function fakeRequest(overrides: Partial<VercelRequest> = {}): VercelRequest {
  return { method: 'GET', query: { username: 'octo-user' }, headers: {}, ...overrides } as VercelRequest;
}

function fakeResponse() {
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
    send(payload: unknown) {
      response.body = payload;
      return response;
    },
  } as unknown as VercelResponse & { statusCode?: number; body?: unknown; headers: Record<string, string> };
  return response;
}

function makeDependencies(service: CardGenerator) {
  return { service, rateLimiter: new EndpointRateLimiter(new InMemoryRateLimitStore(), { salt: 'test-salt' }) };
}

describe('card API handler', () => {
  it('rejects non-GET methods with 405', async () => {
    const handler = createCardHandler(makeDependencies({ generateWrapped: vi.fn() }));
    const response = fakeResponse();

    await handler(fakeRequest({ method: 'POST' }), response);

    expect(response.statusCode).toBe(405);
  });

  it('rejects an invalid username with 400 before calling the service', async () => {
    const generateWrapped = vi.fn();
    const handler = createCardHandler(makeDependencies({ generateWrapped }));
    const response = fakeResponse();

    await handler(fakeRequest({ query: { username: '--nope--' } }), response);

    expect(response.statusCode).toBe(400);
    expect(generateWrapped).not.toHaveBeenCalled();
  });

  it('returns an SVG card with the correct content type on success', async () => {
    const handler = createCardHandler(
      makeDependencies({ generateWrapped: vi.fn().mockResolvedValue(typicalActiveUserFixture) }),
    );
    const response = fakeResponse();

    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(200);
    expect(response.headers['Content-Type']).toBe('image/svg+xml; charset=utf-8');
    expect(String(response.body)).toContain('<svg');
  });

  it('maps a not-found account to 404', async () => {
    const handler = createCardHandler(
      makeDependencies({ generateWrapped: vi.fn().mockRejectedValue(new WrappedServiceError('NOT_FOUND')) }),
    );
    const response = fakeResponse();

    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(404);
  });

  it('rate limits repeated requests for the same username', async () => {
    const dependencies = makeDependencies({ generateWrapped: vi.fn().mockResolvedValue(typicalActiveUserFixture) });
    const handler = createCardHandler(dependencies);

    for (let index = 0; index < 5; index += 1) {
      await handler(fakeRequest(), fakeResponse());
    }
    const response = fakeResponse();
    await handler(fakeRequest(), response);

    expect(response.statusCode).toBe(429);
  });
});
