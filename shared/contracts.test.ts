import { describe, expect, it } from 'vitest';
import { PUBLIC_API_ERROR_MESSAGES } from './constants.js';
import {
  githubUsernameSchema,
  isGitHubUsername,
  publicApiErrorSchema,
  wrappedResponseV1Schema,
  type WrappedResponseV1,
} from './contracts.js';

const completeResponse: WrappedResponseV1 = {
  schemaVersion: 1,
  profile: {
    login: 'octo-user',
    displayName: 'Octo User',
    avatarUrl: 'https://avatars.example/octo-user.png',
    githubUrl: 'https://github.com/octo-user',
  },
  reporting: {
    year: 2026,
    from: '2026-01-01T00:00:00.000Z',
    to: '2026-12-31T23:59:59.000Z',
    through: '2026-12-31',
    elapsedDays: 365,
    isYearToDate: false,
    displayLabel: '2026',
  },
  totals: {
    contributions: 42,
    commits: { available: true, count: 30 },
    issues: { available: true, count: 4 },
    pullRequests: { available: true, count: 5 },
    pullRequestReviews: { available: true, count: 3 },
  },
  calendar: [{ date: '2026-01-01', count: 2, weekday: 4 }],
  monthlyActivity: Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    count: index === 0 ? 42 : 0,
  })),
  biggestDays: { dates: ['2026-01-01'], count: 2, isTie: false },
  longestStreak: { days: 1, from: '2026-01-01', to: '2026-01-01' },
  busiestWeekdays: { weekdays: [4], count: 2, isTie: false },
  activityTime: {
    available: true,
    value: { kind: 'PEAK_HOUR', utcHour: 22 },
    sampleSize: 42,
    isComplete: true,
  },
  languages: {
    available: true,
    values: [
      { rank: 1, name: 'TypeScript', bytes: 1000, percentage: 100, color: '#3178c6' },
    ],
    repositorySample: { examined: 1, totalPublic: 1, isComplete: true },
  },
  repositories: {
    available: true,
    values: [
      {
        rank: 1,
        owner: 'octo-user',
        name: 'wrapped',
        githubUrl: 'https://github.com/octo-user/wrapped',
        commitContributions: 30,
      },
    ],
  },
  repositoriesCreated: { available: true, count: 1 },
  archetype: {
    id: 'the-builder',
    displayName: 'The Builder',
    explanation: 'You built in public.',
    evidence: ['30 public commits'],
  },
  badges: [{ id: 'ship-it', label: 'Ship It', evidence: ['35 commits and pull requests'] }],
  availability: {
    commitTotal: { available: true },
    issueTotal: { available: true },
    pullRequestTotal: { available: true },
    pullRequestReviewTotal: { available: true },
    activityTime: { available: true },
    languages: { available: true },
    repositories: { available: true },
    repositoriesCreated: { available: true },
  },
};

describe('shared contracts', () => {
  it('accepts a complete normalized wrapped response', () => {
    expect(wrappedResponseV1Schema.parse(completeResponse)).toEqual(completeResponse);
  });

  it('rejects malformed response fields', () => {
    const malformed = structuredClone(completeResponse);
    malformed.calendar[0].count = -1;

    expect(wrappedResponseV1Schema.safeParse(malformed).success).toBe(false);
  });

  it('requires real calendar dates and UTC reporting instants', () => {
    const invalidDate = structuredClone(completeResponse);
    invalidDate.calendar[0].date = '2026-02-29';

    const nonUtcInstant = structuredClone(completeResponse);
    nonUtcInstant.reporting.from = '2026-01-01T01:00:00.000+01:00';

    expect(wrappedResponseV1Schema.safeParse(invalidDate).success).toBe(false);
    expect(wrappedResponseV1Schema.safeParse(nonUtcInstant).success).toBe(false);
  });

  it('makes unavailable totals distinct from an actual zero', () => {
    const unavailable = structuredClone(completeResponse);
    unavailable.totals.issues = {
      available: false,
      count: null,
      reason: 'NOT_SUPPORTED',
    };
    unavailable.availability.issueTotal = {
      available: false,
      reason: 'NOT_SUPPORTED',
    };

    expect(wrappedResponseV1Schema.safeParse(unavailable).success).toBe(true);
  });

  it('validates GitHub usernames without trimming invalid input', () => {
    expect(githubUsernameSchema.parse('octo-user')).toBe('octo-user');
    expect(isGitHubUsername('-octo')).toBe(false);
    expect(isGitHubUsername('octo--user')).toBe(false);
    expect(isGitHubUsername(' octo-user')).toBe(false);
  });

  it('accepts only sanitized, stable public API errors', () => {
    expect(
      publicApiErrorSchema.safeParse({
        code: 'REQUEST_RATE_LIMITED',
        message: PUBLIC_API_ERROR_MESSAGES.REQUEST_RATE_LIMITED,
        retryAfterSeconds: 60,
      }).success,
    ).toBe(true);
    expect(
      publicApiErrorSchema.safeParse({
        code: 'REQUEST_RATE_LIMITED',
        message: PUBLIC_API_ERROR_MESSAGES.REQUEST_RATE_LIMITED,
        upstreamBody: 'secret',
      }).success,
    ).toBe(false);
    expect(
      publicApiErrorSchema.safeParse({
        code: 'NOT_FOUND',
        message: 'Account was not found: upstream details',
      }).success,
    ).toBe(false);
  });
});
