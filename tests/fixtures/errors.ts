import type { PublicApiError } from '../../shared/contracts.js';

export const publicApiErrorFixtures = {
  invalidUsername: {
    code: 'INVALID_USERNAME',
    message: 'Enter a valid GitHub username.',
  },
  notFound: {
    code: 'NOT_FOUND',
    message: 'No public GitHub account was found for that username.',
  },
  unsupportedAccountType: {
    code: 'UNSUPPORTED_ACCOUNT_TYPE',
    message: 'Git Wrapped supports individual user accounts only.',
  },
  githubRateLimited: {
    code: 'GITHUB_RATE_LIMITED',
    message: 'GitHub is temporarily rate limited. Please try again shortly.',
    retryAfterSeconds: 60,
  },
  upstreamUnavailable: {
    code: 'UPSTREAM_UNAVAILABLE',
    message: 'GitHub is temporarily unavailable. Please try again shortly.',
  },
  requestRateLimited: {
    code: 'REQUEST_RATE_LIMITED',
    message: 'Too many requests. Please try again shortly.',
    retryAfterSeconds: 30,
  },
  configurationError: {
    code: 'CONFIGURATION_ERROR',
    message: 'Git Wrapped is temporarily unavailable.',
  },
  yearNotStarted: {
    code: 'YEAR_NOT_STARTED',
    message: 'The year has no complete day yet. Come back tomorrow.',
  },
  unknownError: {
    code: 'UNKNOWN_ERROR',
    message: 'Something went wrong. Please try again.',
  },
} as const satisfies Record<string, PublicApiError>;
