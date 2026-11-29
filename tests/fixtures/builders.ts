import type { WrappedResponseV1 } from '../../shared/contracts.js';
import { windowForVisitorDate } from '../../shared/reportingWindow.js';

export const REPORTING_FROM = '2026-01-01T00:00:00.000Z';
export const REPORTING_TO = '2026-12-31T23:59:59.000Z';

export function calendarEntry(date: string, count: number) {
  return {
    date,
    count,
    weekday: new Date(`${date}T00:00:00.000Z`).getUTCDay(),
  };
}

export function monthlyActivity(counts: readonly number[] = []): WrappedResponseV1['monthlyActivity'] {
  return Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    count: counts[index] ?? 0,
  }));
}

export function pageInfo(hasNextPage = false, endCursor: string | null = null) {
  return { hasNextPage, endCursor };
}

export function rateLimit(remaining = 4_987, cost = 13) {
  return {
    cost,
    remaining,
    resetAt: '2026-06-01T00:00:00Z',
  };
}

export function timestamp(
  date: string,
  hour = 12,
  minute = 0,
  second = 0,
): string {
  return `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}Z`;
}

const available = { available: true } as const;

export function buildWrappedFixture(
  overrides: Partial<WrappedResponseV1> = {},
): WrappedResponseV1 {
  const fixture: WrappedResponseV1 = {
    schemaVersion: 1,
    profile: {
      login: 'atlas-coder',
      displayName: 'Atlas Coder',
      avatarUrl: 'https://avatars.example.test/atlas-coder.png',
      githubUrl: 'https://github.com/atlas-coder',
    },
    reporting: {
      year: 2026,
      from: REPORTING_FROM,
      to: REPORTING_TO,
      through: '2026-12-31',
      elapsedDays: 365,
      isYearToDate: false,
      displayLabel: 'Your 2026 Git Wrapped',
    },
    totals: {
      contributions: 42,
      commits: { available: true, count: 28 },
      issues: { available: true, count: 4 },
      pullRequests: { available: true, count: 6 },
      pullRequestReviews: { available: true, count: 4 },
    },
    calendar: [calendarEntry('2026-01-05', 8), calendarEntry('2026-01-06', 4)],
    monthlyActivity: monthlyActivity([12, 8, 10, 12]),
    biggestDays: { dates: ['2026-01-05'], count: 8, isTie: false },
    longestStreak: { days: 2, from: '2026-01-05', to: '2026-01-06' },
    busiestWeekdays: { weekdays: [1], count: 8, isTie: false },
    activityTime: {
      available: true,
      value: { kind: 'PEAK_HOUR', utcHour: 22 },
      sampleSize: 42,
      isComplete: true,
    },
    languages: {
      available: true,
      values: [
        { rank: 1, name: 'TypeScript', bytes: 12_000, percentage: 75, color: '#3178c6' },
        { rank: 2, name: 'CSS', bytes: 4_000, percentage: 25, color: '#663399' },
      ],
      repositorySample: { examined: 4, totalPublic: 4, isComplete: true },
    },
    repositories: {
      available: true,
      values: [
        {
          rank: 1,
          owner: 'atlas-coder',
          name: 'signal-lantern',
          githubUrl: 'https://github.com/atlas-coder/signal-lantern',
          commitContributions: 16,
        },
      ],
    },
    repositoriesCreated: { available: true, count: 2 },
    archetype: {
      id: 'the-builder',
      displayName: 'The Builder',
      explanation: 'You kept making useful things throughout the year.',
      evidence: ['42 total contributions'],
    },
    badges: [],
    availability: {
      commitTotal: available,
      issueTotal: available,
      pullRequestTotal: available,
      pullRequestReviewTotal: available,
      activityTime: available,
      languages: available,
      repositories: available,
      repositoriesCreated: available,
    },
  };

  return { ...fixture, ...overrides };
}

/** A report as the server builds it for a visitor whose local date is `today`. */
export function buildWrappedFixtureForToday(today: string): WrappedResponseV1 {
  const reporting = windowForVisitorDate(today);
  if (!reporting) throw new Error(`No complete day yet on ${today}`);
  return buildWrappedFixture({ reporting });
}
