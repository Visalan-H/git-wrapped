import { REPORTING_YEAR } from '../../shared/constants.js';
import { resolveCanonicalBaseUrl } from './baseUrl.js';

export const productConfig = {
  name: 'Git Wrapped',
  reportingYear: REPORTING_YEAR,
  // import.meta.env is undefined when the server loads this file outside Vite.
  canonicalBaseUrl: resolveCanonicalBaseUrl(
    import.meta.env?.VITE_PUBLIC_BASE_URL,
    typeof window === 'undefined' ? undefined : window.location.origin,
  ),
  publicDataDisclaimer:
    'Built from your GitHub profile. Private repository names never appear.',
  socialCard: {
    width: 1080,
    height: 1350,
  },
} as const;

export type ProductConfig = typeof productConfig;
