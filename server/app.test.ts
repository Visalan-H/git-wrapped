import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { typicalActiveUserFixture } from '../tests/fixtures/index.js';
import { createApp } from './app.js';
import { InMemoryCache, type CacheableWrappedResult } from './infrastructure/cache.js';
import { InFlightDeduper } from './infrastructure/dedupe.js';
import { EndpointRateLimiter, InMemoryRateLimitStore } from './infrastructure/rateLimit.js';
import { createCachedWrappedGenerator, type WrappedGenerator } from './wrapped/cachedGenerator.js';
import { WrappedServiceError } from './wrapped/errors.js';
import type { WrappedResponseV1 } from '../shared/contracts.js';

const AVATAR_DATA_URI = 'data:image/png;base64,iVBORw0KGgo=';

function makeApp(
  generateWrapped: WrappedGenerator['generateWrapped'],
  fetchAvatar: (url: string) => Promise<string | null> = async () => AVATAR_DATA_URI,
) {
  const generator = createCachedWrappedGenerator({
    service: { generateWrapped },
    cache: new InMemoryCache<CacheableWrappedResult<WrappedResponseV1>>(),
    deduper: new InFlightDeduper(),
  });
  const rateLimiter = new EndpointRateLimiter(new InMemoryRateLimitStore(), { salt: 'test-salt' });

  return { app: createApp({
      wrapped: { generator, rateLimiter },
      card: { generator, rateLimiter, fetchAvatar },
      og: { generator, rateLimiter, fetchAvatar: async () => null },
    }), generator };
}

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const { app } = makeApp(vi.fn());

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('GET /api/wrapped/:username', () => {
  it('passes the visitor date to the service and ignores a date far from the server clock', async () => {
    const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
    const { app } = makeApp(generateWrapped);

    await request(app).get('/api/wrapped/atlas-coder').query({ today: '1999-01-01' });

    const { through } = generateWrapped.mock.calls[0][1];
    const yesterday = Date.now() - 86_400_000;
    // Clamped to within one day of the server date, so never 1999.
    expect(Math.abs(Date.parse(`${through}T00:00:00Z`) - yesterday)).toBeLessThanOrEqual(2 * 86_400_000);
  });

  it('rejects an invalid username with 400 before calling the service', async () => {
    const generateWrapped = vi.fn();
    const { app } = makeApp(generateWrapped);

    const response = await request(app).get('/api/wrapped/--nope--');

    expect(response.status).toBe(400);
    expect(generateWrapped).not.toHaveBeenCalled();
  });

  it('returns the normalized response on success', async () => {
    const { app } = makeApp(vi.fn().mockResolvedValue(typicalActiveUserFixture));

    const response = await request(app).get(`/api/wrapped/${typicalActiveUserFixture.profile.login}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(typicalActiveUserFixture);
  });

  it('maps an unknown username to 404', async () => {
    const { app } = makeApp(vi.fn().mockRejectedValue(new WrappedServiceError('NOT_FOUND')));

    const response = await request(app).get('/api/wrapped/nobody-here');

    expect(response.status).toBe(404);
  });

  it('maps GitHub rate limiting to 503', async () => {
    const { app } = makeApp(vi.fn().mockRejectedValue(new WrappedServiceError('GITHUB_RATE_LIMITED')));

    const response = await request(app).get('/api/wrapped/atlas-coder');

    expect(response.status).toBe(503);
  });

  it('serves a second request from cache without calling the service again', async () => {
    const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
    const { app } = makeApp(generateWrapped);

    await request(app).get('/api/wrapped/atlas-coder');
    await request(app).get('/api/wrapped/atlas-coder');

    expect(generateWrapped).toHaveBeenCalledOnce();
  });

  it('rate limits repeated requests for the same username', async () => {
    const { app } = makeApp(vi.fn().mockResolvedValue(typicalActiveUserFixture));

    for (let index = 0; index < 5; index += 1) {
      await request(app).get('/api/wrapped/atlas-coder');
    }
    const response = await request(app).get('/api/wrapped/atlas-coder');

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBeDefined();
  });
});

describe('GET /api/card/:username', () => {
  it('returns an SVG card with the correct content type', async () => {
    const { app } = makeApp(vi.fn().mockResolvedValue(typicalActiveUserFixture));

    const response = await request(app).get(`/api/card/${typicalActiveUserFixture.profile.login}`).buffer();

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('image/svg+xml');
    expect(Buffer.from(response.body as Buffer).toString('utf-8')).toContain('<svg');
  });

  it('inlines the avatar so a canvas can draw it', async () => {
    const fetchAvatar = vi.fn(async () => AVATAR_DATA_URI);
    const { app } = makeApp(vi.fn().mockResolvedValue(typicalActiveUserFixture), fetchAvatar);

    const response = await request(app).get(`/api/card/${typicalActiveUserFixture.profile.login}`).buffer();
    const svg = Buffer.from(response.body as Buffer).toString('utf-8');

    expect(fetchAvatar).toHaveBeenCalledWith(typicalActiveUserFixture.profile.avatarUrl);
    expect(svg).toContain(`<image href="${AVATAR_DATA_URI}"`);
    expect(svg).not.toContain(typicalActiveUserFixture.profile.avatarUrl);
    expect(response.headers['cache-control']).toContain('s-maxage=43200');
  });

  it('falls back to the initial tile and a short cache when the avatar fetch fails', async () => {
    const { app } = makeApp(vi.fn().mockResolvedValue(typicalActiveUserFixture), async () => null);

    const response = await request(app).get(`/api/card/${typicalActiveUserFixture.profile.login}`).buffer();
    const svg = Buffer.from(response.body as Buffer).toString('utf-8');

    expect(response.status).toBe(200);
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain(typicalActiveUserFixture.profile.avatarUrl);
    expect(response.headers['cache-control']).toContain('s-maxage=300');
  });

  it('rejects an invalid username with 400', async () => {
    const { app } = makeApp(vi.fn());

    const response = await request(app).get('/api/card/--nope--');

    expect(response.status).toBe(400);
  });

  it('reuses the /wrapped cache entry instead of calling the service again', async () => {
    const generateWrapped = vi.fn().mockResolvedValue(typicalActiveUserFixture);
    const { app } = makeApp(generateWrapped);
    const login = typicalActiveUserFixture.profile.login;

    await request(app).get(`/api/wrapped/${login}`);
    await request(app).get(`/api/card/${login}`);

    expect(generateWrapped).toHaveBeenCalledOnce();
  });
});

describe('unknown API routes', () => {
  it('answers an unmatched /api path with a JSON 404', async () => {
    const { app } = makeApp(vi.fn());

    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toEqual({ code: 'NOT_FOUND', message: 'No API route matches this path.' });
  });

  it('answers a wrong method on a known API path with a JSON 404', async () => {
    const { app } = makeApp(vi.fn());

    const response = await request(app).post('/api/health');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('application/json');
  });
});
