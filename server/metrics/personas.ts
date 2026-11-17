import { thresholds } from '../../src/config/thresholds.js';
import type { CalendarEntry, LongestStreak } from './calendar.js';

export type ArchetypeId =
  | 'weekend-warrior'
  | 'consistency-champion'
  | 'open-source-contributor'
  | 'the-builder';

export type BadgeId =
  | 'daily-driver'
  | 'ship-it'
  | 'community-reviewer'
  | 'project-starter'
  | 'polyglot';

export type PersonaArchetype = {
  id: ArchetypeId;
  displayName: string;
  explanation: string;
  evidence: string[];
};

export type PersonaBadge = {
  id: BadgeId;
  label: string;
  evidence: string[];
};

export type AvailableCount = { available: true; count: number };
export type UnavailableCount = { available: false; count: null; reason: string };
export type MetricCount = AvailableCount | UnavailableCount;

export type ExternalContributionActivity =
  | {
      available: true;
      pullRequests: number;
      reviews: number;
      repositoryCount: number;
    }
  | { available: false; reason: string };

export type LanguageMetric = {
  percentage: number;
};

export type LanguageMetrics =
  | { available: true; values: readonly LanguageMetric[] }
  | { available: false; values: null; reason: string };

/**
 * Inputs are the normalized outputs of the calendar, repository, language, and
 * contribution-total metric stages. Event timestamps are not an input: they
 * arrive in UTC without the author's offset, so they cannot support a claim
 * about the time of day someone works.
 */
export type PersonaSelectionInput = {
  calendar: readonly CalendarEntry[];
  longestStreak: LongestStreak;
  externalContributionActivity: ExternalContributionActivity;
  commits: MetricCount;
  pullRequests: MetricCount;
  pullRequestReviews: MetricCount;
  repositoriesCreated: MetricCount;
  languages: LanguageMetrics;
};

export type PersonaSelection = {
  archetype: PersonaArchetype;
  badges: PersonaBadge[];
};


const BADGE_PRIORITY: readonly BadgeId[] = [
  'daily-driver',
  'ship-it',
  'community-reviewer',
  'project-starter',
  'polyglot',
];

function isNonNegativeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function weekendShare(calendar: readonly CalendarEntry[]): { weekend: number; total: number; share: number } | null {
  if (calendar.some((entry) => !isNonNegativeInteger(entry.count) || entry.weekday < 0 || entry.weekday > 6)) {
    return null;
  }

  const total = sum(calendar.map((entry) => entry.count));
  if (total === 0) return null;
  const weekend = sum(calendar.filter((entry) => entry.weekday === 0 || entry.weekday === 6).map((entry) => entry.count));
  return { weekend, total, share: weekend / total };
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function selectArchetype(input: PersonaSelectionInput): PersonaArchetype {
  const weekend = weekendShare(input.calendar);
  if (
    weekend
    && weekend.total >= thresholds.archetypes.weekendWarrior.minimumCalendarContributions
    && weekend.share > thresholds.archetypes.weekendWarrior.minimumShare
  ) {
    return {
      id: 'weekend-warrior',
      displayName: 'Weekend Warrior',
      explanation: 'A large share of your public contributions landed on weekends.',
      evidence: [`${weekend.weekend} of ${weekend.total} calendar contributions (${formatPercent(weekend.share)}) were on Saturday or Sunday.`],
    };
  }

  if (input.longestStreak.days >= thresholds.archetypes.consistencyChampion.minimumLongestStreakDays) {
    return {
      id: 'consistency-champion',
      displayName: 'Consistency Champion',
      explanation: 'You kept a sustained public contribution streak.',
      evidence: [`Your longest contribution streak was ${input.longestStreak.days} days.`],
    };
  }

  const external = input.externalContributionActivity;
  if (
    external.available
    && external.pullRequests + external.reviews >= thresholds.archetypes.openSourceContributor.minimumExternalPullRequestsOrReviews
    && external.repositoryCount >= thresholds.archetypes.openSourceContributor.minimumExternalRepositoryCount
  ) {
    return {
      id: 'open-source-contributor',
      displayName: 'Open-Source Contributor',
      explanation: 'You contributed beyond repositories you own.',
      evidence: [`${external.pullRequests + external.reviews} pull requests and reviews across ${external.repositoryCount} repositories not owned by you.`],
    };
  }

  return {
    id: 'the-builder',
    displayName: 'The Builder',
    explanation: 'Your public work tells a story of building and growing your projects.',
    evidence: ['No stronger reliable activity pattern was available for this report.'],
  };
}

function availableCount(count: MetricCount): number | null {
  return count.available && isNonNegativeInteger(count.count) ? count.count : null;
}

function selectBadges(input: PersonaSelectionInput): PersonaBadge[] {
  const candidates = new Map<BadgeId, PersonaBadge>();
  const streak = input.longestStreak.days;

  if (streak >= thresholds.badges.dailyDriver.minimumLongestStreakDays) {
    candidates.set('daily-driver', {
      id: 'daily-driver',
      label: 'Daily Driver',
      evidence: [`Your longest contribution streak was ${streak} days.`],
    });
  }

  const commits = availableCount(input.commits);
  const pullRequests = availableCount(input.pullRequests);
  const shipped = (commits ?? 0) + (pullRequests ?? 0);
  if (
    (commits !== null || pullRequests !== null)
    && shipped >= thresholds.badges.shipIt.minimumCommitsOrPullRequests
  ) {
    candidates.set('ship-it', {
      id: 'ship-it',
      label: 'Ship It',
      evidence: [`${shipped} public commits and pull requests were available for this report.`],
    });
  }

  const reviews = availableCount(input.pullRequestReviews);
  if (reviews !== null && reviews >= thresholds.badges.communityReviewer.minimumReviews) {
    candidates.set('community-reviewer', {
      id: 'community-reviewer',
      label: 'Community Reviewer',
      evidence: [`You completed ${reviews} public pull request reviews.`],
    });
  }

  const repositoriesCreated = availableCount(input.repositoriesCreated);
  if (repositoriesCreated !== null && repositoriesCreated >= thresholds.badges.projectStarter.minimumRepositoriesCreated) {
    candidates.set('project-starter', {
      id: 'project-starter',
      label: 'Project Starter',
      evidence: [`You created ${repositoriesCreated} public repositories in the reporting period.`],
    });
  }

  if (input.languages.available) {
    const qualifyingLanguages = input.languages.values.filter((language) => (
      Number.isFinite(language.percentage)
      && language.percentage >= thresholds.badges.polyglot.minimumLanguageShare * 100
    )).length;
    if (qualifyingLanguages >= thresholds.badges.polyglot.minimumQualifyingLanguages) {
      candidates.set('polyglot', {
        id: 'polyglot',
        label: 'Polyglot',
        evidence: [`${qualifyingLanguages} languages each represented at least ${thresholds.badges.polyglot.minimumLanguageShare * 100}% of sampled public code.`],
      });
    }
  }

  return BADGE_PRIORITY.flatMap((id) => candidates.get(id) ?? []).slice(0, 2);
}

/**
 * Selects exactly one archetype and at most two badges. Priority is fixed as
 * Weekend Warrior, Consistency Champion, Open-Source Contributor, Builder; badges are Daily Driver, Ship It, Community Reviewer,
 * Project Starter, then Polyglot.
 */
export function selectPersonas(input: PersonaSelectionInput): PersonaSelection {
  return { archetype: selectArchetype(input), badges: selectBadges(input) };
}

export const selectArchetypeAndBadges = selectPersonas;
