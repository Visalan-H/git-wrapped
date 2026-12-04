import { describe, expect, it } from 'vitest';
import { thresholds } from '../../src/config/thresholds.js';
import { selectPersonas, type PersonaSelectionInput } from './personas.js';

function input(overrides: Partial<PersonaSelectionInput> = {}): PersonaSelectionInput {
  return {
    calendar: [],
    longestStreak: { days: 0, from: null, to: null },
    externalContributionActivity: { available: false, reason: 'NOT_FETCHED' },
    commits: { available: true, count: 0 },
    pullRequests: { available: true, count: 0 },
    pullRequestReviews: { available: true, count: 0 },
    repositoriesCreated: { available: true, count: 0 },
    languages: { available: true, values: [] },
    contributions: { total: 0, private: 0 },
    ...overrides,
  };
}

/** Spreads a count evenly over twelve months, so no single month dominates. */
function spread(count: number, weekday: number, months = 12, firstMonth = 1): PersonaSelectionInput['calendar'] {
  return Array.from({ length: months }, (_, index) => ({
    date: `2026-${String(firstMonth + index).padStart(2, '0')}-10`,
    count: Math.floor(count / months) + (index < count % months ? 1 : 0),
    weekday,
  })).filter((entry) => entry.count > 0);
}

describe('persona selection', () => {
  it('never selects a time-of-day archetype, because event times carry no author offset', () => {
    const ids = new Set<string>();
    for (const streak of [0, 30]) {
      for (const weekend of [0, 100]) {
        ids.add(selectPersonas(input({
          calendar: [...spread(weekend, 6), ...spread(100 - weekend, 1)],
          longestStreak: streak === 0 ? { days: 0, from: null, to: null } : { days: streak, from: '2026-01-01', to: '2026-01-30' },
        })).archetype.id);
      }
    }
    expect([...ids].sort()).toEqual(['consistency-champion', 'explorer', 'weekend-warrior']);
    expect('nightOwl' in thresholds.archetypes).toBe(false);
    expect('earlyBird' in thresholds.archetypes).toBe(false);
  });

  it('uses strict weekend-share and minimum-calendar boundaries', () => {
    const calendar = (weekend: number, total = 100) => [...spread(weekend, 6), ...spread(total - weekend, 1)];
    expect(selectPersonas(input({ calendar: calendar(34) })).archetype.id).toBe('explorer');
    expect(selectPersonas(input({ calendar: calendar(35) })).archetype.id).toBe('explorer');
    expect(selectPersonas(input({ calendar: calendar(36) })).archetype.id).toBe('weekend-warrior');
    expect(selectPersonas(input({ calendar: calendar(19, 19) })).archetype.id).toBe('explorer');
    expect(selectPersonas(input({ calendar: calendar(20, 20) })).archetype.id).toBe('weekend-warrior');
  });

  it('uses inclusive streak boundaries and applies documented archetype priority', () => {
    const archetype = (days: number) => selectPersonas(input({
      longestStreak: days === 0 ? { days: 0, from: null, to: null } : { days, from: '2026-01-01', to: '2026-01-30' },
    })).archetype.id;
    expect(archetype(29)).toBe('explorer');
    expect(archetype(30)).toBe('consistency-champion');
    expect(archetype(31)).toBe('consistency-champion');
    expect(selectPersonas(input({
      calendar: [{ date: '2026-01-03', count: 100, weekday: 6 }],
      longestStreak: { days: 30, from: '2026-01-01', to: '2026-01-30' },
    })).archetype.id).toBe('weekend-warrior');
  });

  it('requires both external-activity thresholds for Open-Source Contributor', () => {
    const minimumActivity = thresholds.archetypes.openSourceContributor.minimumExternalPullRequestsOrReviews;
    const minimumRepositories = thresholds.archetypes.openSourceContributor.minimumExternalRepositoryCount;
    const select = (activity: number, repositories: number) => selectPersonas(input({
      externalContributionActivity: { available: true, pullRequests: activity, reviews: 0, repositoryCount: repositories },
    })).archetype.id;
    expect(select(minimumActivity - 1, minimumRepositories)).toBe('explorer');
    expect(select(minimumActivity, minimumRepositories - 1)).toBe('explorer');
    expect(select(minimumActivity, minimumRepositories)).toBe('open-source-contributor');
    expect(select(minimumActivity + 1, minimumRepositories + 1)).toBe('open-source-contributor');
  });

  it('uses inclusive boundaries for every badge threshold', () => {
    // A weekend-heavy calendar fixes the archetype, so no badge repeats it.
    const weekendCalendar = spread(100, 6);
    const ids = (overrides: Partial<PersonaSelectionInput>) => selectPersonas(input({ calendar: weekendCalendar, ...overrides })).badges.map((badge) => badge.id);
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
      calendar: [{ date: '2026-01-03', count: 100, weekday: 6 }],
    }));
    expect(result.archetype.id).toBe('weekend-warrior');
    expect(result.badges.map((badge) => badge.id)).toEqual(['daily-driver', 'ship-it']);
    expect(result.archetype.evidence).not.toHaveLength(0);
    expect(result.badges.every((badge) => badge.evidence.length > 0)).toBe(true);
  });

  it('returns the neutral Explorer and no badges for no activity', () => {
    expect(selectPersonas(input())).toEqual({
      archetype: expect.objectContaining({ id: 'explorer', displayName: 'The Explorer' }),
      badges: [],
    });
  });

  it('selects Sprinter when one month holds more than the minimum share', () => {
    const calendar = (inJanuary: number, total = 100) => [
      { date: '2026-01-05', count: inJanuary, weekday: 1 },
      ...spread(total - inJanuary, 1, 11, 2),
    ].filter((entry) => entry.count > 0);
    const select = (inJanuary: number, total?: number) => selectPersonas(input({ calendar: calendar(inJanuary, total) })).archetype;
    expect(select(40).id).toBe('explorer');
    expect(select(41).id).toBe('sprinter');
    expect(select(41).evidence[0]).toContain('January');
    expect(select(19, 19).id).toBe('explorer');
    expect(select(20, 20).id).toBe('sprinter');
  });

  it('selects Reviewer only with enough reviews and more reviews than pull requests', () => {
    const minimum = thresholds.archetypes.reviewer.minimumReviews;
    const select = (reviews: number, pullRequests: number) => selectPersonas(input({
      pullRequestReviews: { available: true, count: reviews },
      pullRequests: { available: true, count: pullRequests },
    })).archetype.id;
    expect(select(minimum - 1, 0)).toBe('explorer');
    expect(select(minimum, 0)).toBe('reviewer');
    expect(select(minimum, minimum)).toBe('explorer');
    expect(selectPersonas(input({
      pullRequestReviews: { available: true, count: minimum },
      pullRequests: { available: false, count: null, reason: 'NOT_FETCHED' },
    })).archetype.id).toBe('explorer');
  });

  it('uses inclusive language boundaries for Polyglot', () => {
    const select = (percentage: number, count = 5) => selectPersonas(input({
      languages: { available: true, values: Array.from({ length: count }, () => ({ percentage })) },
    })).archetype.id;
    expect(select(4)).toBe('explorer');
    expect(select(5)).toBe('polyglot');
    expect(select(6)).toBe('polyglot');
    expect(select(5, 4)).toBe('explorer');
  });

  it('earns Builder from shipped volume, not as a fallback', () => {
    const minimum = thresholds.archetypes.builder.minimumCommitsOrPullRequests;
    const select = (commits: number) => selectPersonas(input({ commits: { available: true, count: commits } })).archetype.id;
    expect(select(minimum - 1)).toBe('explorer');
    expect(select(minimum)).toBe('the-builder');
  });

  it('applies the full archetype priority order', () => {
    const all = input({
      calendar: [{ date: '2026-01-03', count: 100, weekday: 6 }],
      longestStreak: { days: 30, from: '2026-01-01', to: '2026-01-30' },
      externalContributionActivity: { available: true, pullRequests: 10, reviews: 0, repositoryCount: 3 },
      pullRequestReviews: { available: true, count: 50 },
      commits: { available: true, count: 200 },
      languages: { available: true, values: Array.from({ length: 5 }, () => ({ percentage: 20 })) },
    });
    const order: string[] = [];
    let current = all;
    const strip: Array<Partial<PersonaSelectionInput>> = [
      { calendar: [{ date: '2026-01-05', count: 50, weekday: 1 }, { date: '2026-02-04', count: 50, weekday: 3 }] },
      { longestStreak: { days: 0, from: null, to: null } },
      { externalContributionActivity: { available: false, reason: 'NOT_FETCHED' } },
      { calendar: [] },
      { pullRequestReviews: { available: true, count: 0 } },
      { languages: { available: true, values: [] } },
      { commits: { available: true, count: 0 }, contributions: { total: 200, private: 150 } },
      { contributions: { total: 200, private: 0 } },
    ];
    order.push(selectPersonas(current).archetype.id);
    for (const change of strip) {
      current = { ...current, ...change };
      order.push(selectPersonas(current).archetype.id);
    }
    expect(order).toEqual([
      'weekend-warrior',
      'consistency-champion',
      'open-source-contributor',
      'sprinter',
      'reviewer',
      'polyglot',
      'the-builder',
      'behind-the-scenes',
      'explorer',
    ]);
  });

  it('selects Behind the Scenes when at least half of enough contributions are private', () => {
    const minimumTotal = thresholds.archetypes.behindTheScenes.minimumTotalContributions;
    const select = (total: number, privateCount: number) => selectPersonas(input({
      contributions: { total, private: privateCount },
    })).archetype;
    expect(select(minimumTotal, minimumTotal / 2).id).toBe('behind-the-scenes');
    expect(select(minimumTotal, minimumTotal / 2 - 1).id).toBe('explorer');
    expect(select(minimumTotal - 1, minimumTotal - 1).id).toBe('explorer');
    expect(select(10, 20).id).toBe('explorer');
    expect(select(1700, 1687).evidence[0]).toBe('1687 of 1700 contributions (99%) were private.');
  });

  it('drops a badge that repeats the archetype', () => {
    const champion = selectPersonas(input({ longestStreak: { days: 30, from: '2026-01-01', to: '2026-01-30' } }));
    expect(champion.archetype.id).toBe('consistency-champion');
    expect(champion.badges.map((badge) => badge.id)).not.toContain('daily-driver');

    const builder = selectPersonas(input({ commits: { available: true, count: 100 } }));
    expect(builder.archetype.id).toBe('the-builder');
    expect(builder.badges.map((badge) => badge.id)).not.toContain('ship-it');

    const reviewer = selectPersonas(input({ pullRequestReviews: { available: true, count: 25 } }));
    expect(reviewer.archetype.id).toBe('reviewer');
    expect(reviewer.badges.map((badge) => badge.id)).not.toContain('community-reviewer');
  });
});
