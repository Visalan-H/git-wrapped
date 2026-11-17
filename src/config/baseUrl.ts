function clean(value: string | undefined): string {
  return (value ?? '').trim().replace(/\/+$/, '');
}

/**
 * Runtime base URL: the configured value wins, then the page origin.
 * Returns an empty string when neither is known (for example on the server).
 */
export function resolveCanonicalBaseUrl(
  envValue: string | undefined,
  origin: string | undefined,
): string {
  return clean(envValue) || clean(origin);
}

interface BuildEnv {
  VITE_PUBLIC_BASE_URL?: string;
  VERCEL_PROJECT_PRODUCTION_URL?: string;
  VERCEL_URL?: string;
}

function withHttps(host: string): string {
  const value = clean(host);
  if (!value) return '';
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

/**
 * Build-time base URL for absolute meta tags. Order: VITE_PUBLIC_BASE_URL,
 * the Vercel production domain, then the per-deployment Vercel URL.
 * Returns an empty string when none is set.
 */
export function resolveBuildBaseUrl(env: BuildEnv): string {
  return (
    clean(env.VITE_PUBLIC_BASE_URL) ||
    withHttps(env.VERCEL_PROJECT_PRODUCTION_URL ?? '') ||
    withHttps(env.VERCEL_URL ?? '')
  );
}
