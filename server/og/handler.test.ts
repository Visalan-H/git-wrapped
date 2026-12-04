// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import type { WrappedResponseV1 } from '../../shared/contracts.js';
import { typicalActiveUserFixture } from '../../tests/fixtures/index.js';
import { InMemoryCache, type Cache, type CacheableWrappedResult } from '../infrastructure/cache.js';
import { InFlightDeduper } from '../infrastructure/dedupe.js';
import { EndpointRateLimiter, InMemoryRateLimitStore } from '../infrastructure/rateLimit.js';
import { createCachedWrappedGenerator, type WrappedGenerator } from '../wrapped/cachedGenerator.js';
import { WrappedServiceError } from '../wrapped/errors.js';
import { createOgImageHandler, createSharePageHandler } from './handler.js';
import { headlineLines, ogDisplayName } from './renderOg.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const login = typicalActiveUserFixture.profile.login;

function makeApp(options: {
  generateWrapped?: WrappedGenerator['generateWrapped'];
  limited?: boolean;
  cache?: Cache<CacheableWrappedResult<WrappedResponseV1>>;
  publicBaseUrl?: string;
}) {
  const generateWrapped = vi.fn(options.generateWrapped ?? (async () => typicalActiveUserFixture));
  const generator = createCachedWrappedGenerator({
    service: { generateWrapped },
    cache: options.cache ?? new InMemoryCache(),
    deduper: new InFlightDeduper(),
  });
  const rateLimiter = options.limited
    ? ({ check: async () => ({ allowed: false, retryAfterMs: 30_000, degraded: false }) } as unknown as EndpointRateLimiter)
    : new EndpointRateLimiter(new InMemoryRateLimitStore(), { salt: 'test' });
  const fetchAvatar = vi.fn(async () => null);
  const dependencies = { generator, rateLimiter, fetchAvatar, publicBaseUrl: options.publicBaseUrl };

  const app = express();
  app.get('/api/og/:username', createOgImageHandler(dependencies));
  app.get('/api/share/:username', createSharePageHandler(dependencies));
  app.get('/wrapped/:username', createSharePageHandler(dependencies));
  return { app, generator, generateWrapped, fetchAvatar };
}

describe('GET /api/og/:username', () => {
  it('renders a PNG from a cached report without the rate limit or a second GitHub fetch', async () => {
    const { app, generator, generateWrapped, fetchAvatar } = makeApp({ limited: true });
    await generator.generate(login);

    const response = await request(app).get(`/api/og/${login}`).buffer();

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('image/png');
    expect(Buffer.from(response.body).subarray(0, 4)).toEqual(PNG_SIGNATURE);
    expect(generateWrapped).toHaveBeenCalledOnce();
    expect(fetchAvatar).toHaveBeenCalledWith(typicalActiveUserFixture.profile.avatarUrl);
  });

  it('generates the report on a cache miss when the rate limit allows it', async () => {
    const { app, generateWrapped } = makeApp({});

    const response = await request(app).get(`/api/og/${login}`).buffer();

    expect(response.status).toBe(200);
    expect(generateWrapped).toHaveBeenCalledOnce();
  });

  it('falls back to the site image on a cache miss over the rate limit', async () => {
    const { app, generateWrapped } = makeApp({ limited: true });

    const response = await request(app).get(`/api/og/${login}`);

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/og.png');
    expect(generateWrapped).not.toHaveBeenCalled();
  });

  it('falls back to the site image for an unknown account or a GitHub failure', async () => {
    const missing = makeApp({ generateWrapped: async () => Promise.reject(new WrappedServiceError('NOT_FOUND')) });
    const down = makeApp({ generateWrapped: async () => Promise.reject(new WrappedServiceError('UPSTREAM_UNAVAILABLE')) });

    expect((await request(missing.app).get('/api/og/ghost')).headers.location).toBe('/og.png');
    expect((await request(down.app).get('/api/og/ghost')).headers.location).toBe('/og.png');
  });

  it('falls back to the site image for an invalid username', async () => {
    const { app, generateWrapped } = makeApp({});

    const response = await request(app).get('/api/og/--nope--');

    expect(response.headers.location).toBe('/og.png');
    expect(generateWrapped).not.toHaveBeenCalled();
  });

  it('treats a failing cache read as a miss', async () => {
    const cache: Cache<CacheableWrappedResult<WrappedResponseV1>> = {
      get: vi.fn(async () => Promise.reject(new Error('database down'))),
      set: vi.fn(async () => undefined),
    };
    const { generator } = makeApp({ cache });

    await expect(generator.peek(login)).resolves.toBeUndefined();
  });
});

describe('share page for link-preview bots', () => {
  it('points the preview tags at the per-user image on both routed paths', async () => {
    const { app, generateWrapped } = makeApp({});

    for (const path of [`/wrapped/${login}`, `/api/share/${login}`]) {
      const response = await request(app).get(path).set('Host', 'wrapped.test').set('X-Forwarded-Proto', 'https');

      expect(response.status).toBe(200);
      expect(response.text).toContain(`<meta property="og:image" content="https://wrapped.test/api/og/${login}">`);
      expect(response.text).toContain(`<meta property="og:url" content="https://wrapped.test/wrapped/${login}">`);
      expect(response.text).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(response.headers['cache-control']).not.toContain('s-maxage');
    }
    expect(generateWrapped).not.toHaveBeenCalled();
  });

  it('prefers the configured public base URL', async () => {
    const { app } = makeApp({ publicBaseUrl: 'https://gitwrapped.dev/' });

    const response = await request(app).get(`/wrapped/${login}`);

    expect(response.text).toContain(`content="https://gitwrapped.dev/api/og/${login}"`);
  });

  it('serves the site-wide tags for an invalid username', async () => {
    const { app } = makeApp({});

    const response = await request(app).get('/wrapped/--nope--').set('Host', 'wrapped.test');

    expect(response.text).toContain('content="http://wrapped.test/og.png"');
  });
});

describe('ogDisplayName', () => {
  it('keeps a Latin name and falls back to the login for scripts the fonts cannot draw', () => {
    expect(ogDisplayName({ displayName: 'José Müller', login: 'jose' })).toBe('José Müller');
    expect(ogDisplayName({ displayName: '山田太郎', login: 'yamada' })).toBe('yamada');
    expect(ogDisplayName({ displayName: 'Ana 🚀', login: 'ana' })).toBe('ana');
  });
});

describe('headlineLines', () => {
  it('keeps a short headline on one line and splits a long one where the halves are closest', () => {
    expect(headlineLines('The Builder')).toEqual(['THE BUILDER']);
    expect(headlineLines('Open-Source Contributor')).toEqual(['OPEN-SOURCE', 'CONTRIBUTOR']);
    expect(headlineLines('Behind the Scenes')).toEqual(['BEHIND', 'THE SCENES']);
    expect(headlineLines('Sprinter')).toEqual(['SPRINTER']);
  });
});
