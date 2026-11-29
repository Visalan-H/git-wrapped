export const REPORTING_YEAR = 2026;

export const REPORTING_WINDOW_START = `${REPORTING_YEAR}-01-01T00:00:00.000Z`;
export const REPORTING_WINDOW_END = `${REPORTING_YEAR}-12-31T23:59:59.000Z`;

/** GitHub login rules: 1–39 ASCII letters, digits, or single hyphens. */
export const GITHUB_USERNAME_PATTERN = /^(?!-)(?!.*--)[A-Za-z0-9-]{1,39}(?<!-)$/;

export const PUBLIC_API_ERROR_CODES = [
  'INVALID_USERNAME',
  'NOT_FOUND',
  'UNSUPPORTED_ACCOUNT_TYPE',
  'GITHUB_RATE_LIMITED',
  'UPSTREAM_UNAVAILABLE',
  'REQUEST_RATE_LIMITED',
  'CONFIGURATION_ERROR',
  'UNKNOWN_ERROR',
  'YEAR_NOT_STARTED',
] as const;

export type PublicApiErrorCode = (typeof PUBLIC_API_ERROR_CODES)[number];

/**
 * The only messages permitted in browser-facing API errors. Keeping these
 * code-bound prevents accidental disclosure of upstream response details.
 */
export const PUBLIC_API_ERROR_MESSAGES = {
  INVALID_USERNAME: 'Enter a valid GitHub username.',
  NOT_FOUND: 'No public GitHub account was found for that username.',
  UNSUPPORTED_ACCOUNT_TYPE: 'Git Wrapped supports individual user accounts only.',
  GITHUB_RATE_LIMITED: 'GitHub is temporarily rate limited. Please try again shortly.',
  UPSTREAM_UNAVAILABLE: 'GitHub is temporarily unavailable. Please try again shortly.',
  REQUEST_RATE_LIMITED: 'Too many requests. Please try again shortly.',
  CONFIGURATION_ERROR: 'Git Wrapped is temporarily unavailable.',
  UNKNOWN_ERROR: 'Something went wrong. Please try again.',
  YEAR_NOT_STARTED: 'The year has no complete day yet. Come back tomorrow.',
} as const satisfies Record<PublicApiErrorCode, string>;
