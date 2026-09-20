import { describe, expect, it } from 'vitest';
import { thresholds } from '../../src/config/thresholds';
import { selectPersonas, type PersonaSelectionInput } from './personas';

const unavailableActivity = {
  activityTime: {
    available: false as const,
    value: null,
    sampleSize: 0,
    isComplete: true,
    reason: 'INSUFFICIENT_DATA' as const,
  },
  distribution: {
    utcHourCounts: Array.from({ length: 24 }, () => 0),
    utcBandCounts: { NIGHT: 0, MORNING: 0, AFTERNOON: 0, EVENING: 0 },
  },
};

function input(overrides: Partial<PersonaSelectionInput> = {}): PersonaSelectionInput {
  return {
    calendar: [],
    longestStreak: { days: 0, from: null, to: null },
    timestampActivity: unavailableActivity,
    externalContributionActivity: { available: false, reason: 'NOT_FETCHED' },
    commits: { available: true, count: 0 },
    pullRequests: { available: true, count: 0 },
    pullRequestReviews: { available: true, count: 0 },
    repositoriesCreated: { available: true, count: 0 },
    languages: { available: true, values: [] },
    ...overrides,
  };
}

function timestampInput(hour: number, matching: number, total = 100): PersonaSelectionInput['timestampActivity'] {
  const utcHourCounts = Array.from({ length: 24 }, () => 0);
  utcHourCounts[hour] = matching;
  utcHourCounts[12] = total - matching;
  return {
    activityTime: {
      available: true,
      value: { kind: 'PEAK_HOUR', utcHour: hour },
      sampleSize: total,
      isComplete: true,
    },
    distribution: {
      utcHourCounts,
      utcBandCounts: { NIGHT: 0, MORNING: 0, AFTERNOON: 0, EVENING: 0 },
    },
  };
}

describe('persona selection', () => {
  it('uses strict timestamp-share boundaries for Night Owl and Early Bird', () => {
    for (const [hour, id] of [[22, 'night-owl'], [5, 'early-bird']] as const) {
      const select = (matching: number) => selectPersonas(input({ timestampActivity: timestampInput(hour, matching) })).archetype.id;
      expect(select(39)).toBe('the-builder');
      expect(select(40)).toBe('the-builder');
      expect(select(41)).toBe(id);
    }
  });

  it('requires available, sufficiently sampled timestamp activity', () => {
    const belowSample = timestampInput(22, 9, thresholds.archetypes.nightOwl.minimumTimestampedActivities - 1);
    expect(selectPersonas(input({ timestampActivity: belowSample })).archetype.id).toBe('the-builder');
    expect(selectPersonas(input({ timestampActivity: unavailableActivity })).archetype.id).toBe('the-builder');
  });

  it('uses strict weekend-share and minimum-calendar boundaries', () => {
    const calendar = (weekend: number, total = 100) => [
      { date: '2026-01-03', count: weekend, weekday: 6 },
      { date: '2026-01-05', count: total - weekend, weekday: 1 },
    ];
    expect(selectPersonas(input({ calendar: calendar(34) })).archetype.id).toBe('the-builder');
    expect(selectPersonas(input({ calendar: calendar(35) })).archetype.id).toBe('the-builder');
    expect(selectPersonas(input({ calendar: calendar(36) })).archetype.id).toBe('weekend-warrior');
    expect(selectPersonas(input({ calendar: calendar(19, 19) })).archetype.id).toBe('the-builder');
    expect(selectPersonas(input({ calendar: calendar(20, 20) })).archetype.id).toBe('weekend-warrior');
  });

  it('uses inclusive streak boundaries and applies documented archetype priority', () => {
    const archetype = (days: number) => selectPersonas(input({
      longestStreak: days === 0 ? { days: 0, from: null, to: null } : { days, from: '2026-01-01', to: '2026-01-30' },
    })).archetype.id;
    expect(archetype(29)).toBe('the-builder');
    expect(archetype(30)).toBe('consistency-champion');
    expect(archetype(31)).toBe('consistency-champion');
    expect(selectPersonas(input({
      timestampActivity: timestampInput(22, 41),
      calendar: [{ date: '2026-01-03', count: 100, weekday: 6 }],
      longestStreak: { days: 30, from: '2026-01-01', to: '2026-01-30' },
    })).archetype.id).toBe('night-owl');
  });

  it('requires both external-activity thresholds for Open-Source Contributor', () => {
    const minimumActivity = thresholds.archetypes.openSourceContributor.minimumExternalPullRequestsOrReviews;
    const minimumRepositories = thresholds.archetypes.openSourceContributor.minimumExternalRepositoryCount;
    const select = (activity: number, repositories: number) => selectPersonas(input({
      externalContributionActivity: { available: true, pullRequests: activity, reviews: 0, repositoryCount: repositories },
    })).archetype.id;
    expect(select(minimumActivity - 1, minimumRepositories)).toBe('the-builder');
    expect(select(minimumActivity, minimumRepositories - 1)).toBe('the-builder');
    expect(select(minimumActivity, minimumRepositories)).toBe('open-source-contributor');
    expect(select(minimumActivity + 1, minimumRepositories + 1)).toBe('open-source-contributor');
  });

  it('uses inclusive boundaries for every badge threshold', () => {
    const ids = (overrides: Partial<PersonaSelectionInput>) => selectPersonas(input(overrides)).badges.map((badge) => badge.id);
    const streak = thresholds.badges.dailyDriver.minimumLongestStreakDays;
    expect(ids({ longestStreak: { days: streak - 1, from: '2026-01-01', to: '2026-01-29' } })).not.toContain('daily-driver');
    expect(ids({ longestStreak: { days: streak, from: '2026-01-01', to: '2026-01-30' } })).toContain('daily-driver');
    expect(ids({ longestStreak: { days: streak + 1, from: '2026-01-01', to: '2026-01-31' } })).toContain('daily-driver');

    const shipped = thresholds.badges.shipIt.minimumCommitsOrPullRequests;
    expect(ids({ commits: { available: true, count: shipped - 1 } })).not.toContain('ship-it');
    expect(ids({ commits: { available: true, count: shipped } })).toContain('ship-it');
    expect(ids({ commits: { available: true, count: shipped + 1 } })).toContain('ship-it');

    const reviews = thresholds.badges.communityReviewer.minimumReviews;
    expect(ids({ pullRequestReviews: { available: true, count: reviews - 1 } })).not.toContain('community-reviewer');
    expect(ids({ pullRequestReviews: { available: true, count: reviews } })).toContain('community-reviewer');
    expect(ids({ pullRequestReviews: { available: true, count: reviews + 1 } })).toContain('community-reviewer');

    const created = thresholds.badges.projectStarter.minimumRepositoriesCreated;
    expect(ids({ repositoriesCreated: { available: true, count: created - 1 } })).not.toContain('project-starter');
    expect(ids({ repositoriesCreated: { available: true, count: created } })).toContain('project-starter');
    expect(ids({ repositoriesCreated: { available: true, count: created + 1 } })).toContain('project-starter');

    const languages = (percentage: number, count = 5) => Array.from({ length: count }, () => ({ percentage }));
    expect(ids({ languages: { available: true, values: languages(4) } })).not.toContain('polyglot');
    expect(ids({ languages: { available: true, values: languages(5) } })).toContain('polyglot');
    expect(ids({ languages: { available: true, values: languages(6) } })).toContain('polyglot');
    expect(ids({ languages: { available: true, values: languages(5, 4) } })).not.toContain('polyglot');
  });

  it('never awards unavailable metrics and caps candidates at two in priority order', () => {
    expect(selectPersonas(input({
      commits: { available: false, count: null, reason: 'NOT_FETCHED' },
      pullRequests: { available: false, count: null, reason: 'NOT_FETCHED' },
      pullRequestReviews: { available: false, count: null, reason: 'NOT_FETCHED' },
      repositoriesCreated: { available: false, count: null, reason: 'NOT_FETCHED' },
      languages: { available: false, values: null, reason: 'NOT_FETCHED' },
    })).badges).toEqual([]);

    const result = selectPersonas(input({
      longestStreak: { days: 30, from: '2026-01-01', to: '2026-01-30' },
      commits: { available: true, count: 100 },
      pullRequestReviews: { available: true, count: 25 },
      repositoriesCreated: { available: true, count: 3 },
      languages: { available: true, values: Array.from({ length: 5 }, () => ({ percentage: 5 })) },
    }));
    expect(result.badges.map((badge) => badge.id)).toEqual(['daily-driver', 'ship-it']);
    expect(result.archetype.evidence).not.toHaveLength(0);
    expect(result.badges.every((badge) => badge.evidence.length > 0)).toBe(true);
  });

  it('returns the neutral Builder and no badges for no activity', () => {
    expect(selectPersonas(input())).toEqual({
      archetype: expect.objectContaining({ id: 'the-builder', displayName: 'The Builder' }),
      badges: [],
    });
  });
});
