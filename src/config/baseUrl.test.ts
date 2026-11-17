import { describe, expect, it } from 'vitest';
import { resolveBuildBaseUrl, resolveCanonicalBaseUrl } from './baseUrl.js';

describe('resolveCanonicalBaseUrl', () => {
  it('trims the env value and strips trailing slashes', () => {
    expect(resolveCanonicalBaseUrl('  https://a.test// ', 'https://o.test')).toBe('https://a.test');
  });

  it('falls back to the origin when the env value is blank or missing', () => {
    expect(resolveCanonicalBaseUrl('   ', 'https://o.test/')).toBe('https://o.test');
    expect(resolveCanonicalBaseUrl(undefined, 'https://o.test')).toBe('https://o.test');
  });

  it('returns an empty string when nothing is known', () => {
    expect(resolveCanonicalBaseUrl(undefined, undefined)).toBe('');
  });
});

describe('resolveBuildBaseUrl', () => {
  it('prefers VITE_PUBLIC_BASE_URL', () => {
    expect(
      resolveBuildBaseUrl({
        VITE_PUBLIC_BASE_URL: 'https://a.test/',
        VERCEL_PROJECT_PRODUCTION_URL: 'prod.test',
        VERCEL_URL: 'dep.test',
      }),
    ).toBe('https://a.test');
  });

  it('then uses the production domain, then the deployment URL, with https', () => {
    expect(resolveBuildBaseUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'prod.test', VERCEL_URL: 'dep.test' })).toBe('https://prod.test');
    expect(resolveBuildBaseUrl({ VERCEL_URL: 'dep.test' })).toBe('https://dep.test');
  });

  it('returns an empty string with no configuration', () => {
    expect(resolveBuildBaseUrl({})).toBe('');
  });
});
