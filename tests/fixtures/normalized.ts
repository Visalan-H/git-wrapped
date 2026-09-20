import type { WrappedResponseV1 } from '../../shared/contracts';
import { buildWrappedFixture, calendarEntry, monthlyActivity } from './builders';

const unavailable = (reason: 'INSUFFICIENT_DATA' | 'INCOMPLETE_DATA') => ({
  available: false as const,
  reason,
});

export const typicalActiveUserFixture = buildWrappedFixture();

export const noActivityUserFixture = buildWrappedFixture({
  profile: {
    login: 'quiet-orbit',
    displayName: null,
    avatarUrl: 'https://avatars.example.test/quiet-orbit.png',
    githubUrl: 'https://github.com/quiet-orbit',
  },
  totals: {
    contributions: 0,
    commits: { available: true, count: 0 },
    issues: { available: true, count: 0 },
    pullRequests: { available: true, count: 0 },
    pullRequestReviews: { available: true, count: 0 },
  },
  calendar: [],
  monthlyActivity: monthlyActivity(),
  biggestDays: { dates: ['2026-01-01'], count: 0, isTie: true },
  longestStreak: { days: 0, from: null, to: null },
  busiestWeekdays: { weekdays: [0, 1, 2, 3, 4, 5, 6], count: 0, isTie: true },
  activityTime: {
    available: false,
    value: null,
    sampleSize: 0,
    isComplete: true,
    reason: 'INSUFFICIENT_DATA',
  },
  languages: { available: true, values: [], repositorySample: { examined: 0, totalPublic: 0, isComplete: true } },
  repositories: { available: true, values: [] },
  repositoriesCreated: { available: true, count: 0 },
  availability: {
    commitTotal: { available: true },
    issueTotal: { available: true },
    pullRequestTotal: { available: true },
    pullRequestReviewTotal: { available: true },
    activityTime: unavailable('INSUFFICIENT_DATA'),
    languages: { available: true },
    repositories: { available: true },
    repositoriesCreated: { available: true },
  },
});

export const highVolumeTruncatedFixture = buildWrappedFixture({
  profile: { login: 'comet-forge', displayName: 'Comet Forge', avatarUrl: 'https://avatars.example.test/comet-forge.png', githubUrl: 'https://github.com/comet-forge' },
  totals: {
    contributions: 48_320,
    commits: { available: true, count: 41_200 },
    issues: { available: true, count: 2_100 },
    pullRequests: { available: true, count: 3_400 },
    pullRequestReviews: { available: true, count: 1_620 },
  },
  activityTime: { available: false, value: null, sampleSize: 500, isComplete: false, reason: 'INCOMPLETE_DATA' },
  availability: {
    commitTotal: { available: true }, issueTotal: { available: true }, pullRequestTotal: { available: true }, pullRequestReviewTotal: { available: true },
    activityTime: unavailable('INCOMPLETE_DATA'), languages: { available: true }, repositories: { available: true }, repositoriesCreated: { available: true },
  },
});

export const tiedActivityFixture = buildWrappedFixture({
  calendar: [calendarEntry('2026-02-02', 10), calendarEntry('2026-02-04', 10)],
  biggestDays: { dates: ['2026-02-02', '2026-02-04'], count: 10, isTie: true },
  busiestWeekdays: { weekdays: [1, 3], count: 10, isTie: true },
});

export const boundaryStreakFixture = buildWrappedFixture({
  calendar: [
    calendarEntry('2025-12-31', 3),
    calendarEntry('2026-01-01', 4),
    calendarEntry('2026-01-02', 5),
    calendarEntry('2026-02-28', 2),
    calendarEntry('2026-03-01', 2),
  ],
  longestStreak: { days: 2, from: '2026-01-01', to: '2026-01-02' },
});

function personaFixture(
  login: string,
  id: WrappedResponseV1['archetype']['id'],
  displayName: string,
  evidence: string,
): WrappedResponseV1 {
  return buildWrappedFixture({
    profile: { login, displayName, avatarUrl: `https://avatars.example.test/${login}.png`, githubUrl: `https://github.com/${login}` },
    archetype: { id, displayName, explanation: `${displayName} fixture evidence.`, evidence: [evidence] },
  });
}

export const nightOwlFixture = personaFixture('midnight-pixel', 'night-owl', 'Night Owl', '24 of 40 events occurred after 22:00 UTC');
export const earlyBirdFixture = personaFixture('dawn-compiler', 'early-bird', 'Early Bird', '24 of 40 events occurred before 10:00 UTC');
export const weekendWarriorFixture = personaFixture('saturday-sailor', 'weekend-warrior', 'Weekend Warrior', '40% of contributions landed on weekends');
export const consistencyChampionFixture = personaFixture('steady-signal', 'consistency-champion', 'Consistency Champion', 'A 30-day contribution streak');
export const openSourceContributorFixture = personaFixture('public-patch', 'open-source-contributor', 'Open-Source Contributor', '12 contributions to repositories owned by others');
export const defaultBuilderFixture = personaFixture('workshop-wren', 'the-builder', 'The Builder', 'Built across 4 public repositories');

export const polyglotFixture = buildWrappedFixture({
  profile: { login: 'spectrum-studio', displayName: 'Spectrum Studio', avatarUrl: 'https://avatars.example.test/spectrum-studio.png', githubUrl: 'https://github.com/spectrum-studio' },
  languages: {
    available: true,
    values: ['TypeScript', 'Python', 'Rust', 'Go', 'CSS'].map((name, index) => ({ rank: index + 1, name, bytes: 5_000, percentage: 20, color: `fixture-color-${index + 1}` })),
    repositorySample: { examined: 5, totalPublic: 5, isComplete: true },
  },
  badges: [{ id: 'polyglot', label: 'Polyglot', evidence: ['Five languages each contribute 5% or more of sampled bytes'] }],
});

export const missingLanguageMetadataFixture = buildWrappedFixture({
  languages: {
    available: true,
    values: [
      { rank: 1, name: 'MysteryLang', bytes: 9_000, percentage: 90, color: null },
      { rank: 2, name: 'Other', bytes: 1_000, percentage: 10, color: null },
    ],
    repositorySample: { examined: 2, totalPublic: 2, isComplete: true },
  },
});

export const fewRepositoriesFixture = buildWrappedFixture({
  repositories: {
    available: true,
    values: [
      { rank: 1, owner: 'atlas-coder', name: 'signal-lantern', githubUrl: 'https://github.com/atlas-coder/signal-lantern', commitContributions: 16 },
      { rank: 2, owner: 'atlas-coder', name: 'tiny-compass', githubUrl: 'https://github.com/atlas-coder/tiny-compass', commitContributions: 4 },
    ],
  },
});

export const normalizedFixtures = {
  typicalActiveUserFixture,
  noActivityUserFixture,
  highVolumeTruncatedFixture,
  tiedActivityFixture,
  boundaryStreakFixture,
  nightOwlFixture,
  earlyBirdFixture,
  weekendWarriorFixture,
  consistencyChampionFixture,
  openSourceContributorFixture,
  defaultBuilderFixture,
  polyglotFixture,
  missingLanguageMetadataFixture,
  fewRepositoriesFixture,
} as const;
