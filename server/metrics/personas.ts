import { thresholds } from '../../src/config/thresholds.js';
import type { CalendarEntry, LongestStreak } from './calendar.js';

export type ArchetypeId =
  | 'weekend-warrior'
  | 'consistency-champion'
  | 'open-source-contributor'
  | 'sprinter'
  | 'reviewer'
  | 'polyglot'
  | 'the-builder'
  | 'behind-the-scenes'
  | 'explorer';

export type BadgeId =
  | 'daily-driver'
  | 'ship-it'
  | 'community-reviewer'
  | 'project-starter';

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
  /** All contributions in the window, and how many of them were private. */
  contributions: { total: number; private: number };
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
];

/** A badge that repeats the archetype's own evidence is dropped. */
const BADGE_REPEATS_ARCHETYPE: Partial<Record<BadgeId, ArchetypeId>> = {
  'daily-driver': 'consistency-champion',
  'community-reviewer': 'reviewer',
  'ship-it': 'the-builder',
};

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

function busiestMonthShare(calendar: readonly CalendarEntry[]): { month: string; inMonth: number; total: number; share: number } | null {
  if (calendar.some((entry) => !isNonNegativeInteger(entry.count))) return null;
  const total = sum(calendar.map((entry) => entry.count));
  if (total === 0) return null;
  const byMonth = new Map<string, number>();
  for (const entry of calendar) {
    const month = entry.date.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + entry.count);
  }
  const [month, inMonth] = [...byMonth].reduce((best, next) => (next[1] > best[1] ? next : best));
  return { month, inMonth, total, share: inMonth / total };
}

function monthName(month: string): string {
  return new Date(`${month}-01T00:00:00.000Z`).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function availableCount(count: MetricCount): number | null {
  return count.available && isNonNegativeInteger(count.count) ? count.count : null;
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

  const sprint = busiestMonthShare(input.calendar);
  if (
    sprint
    && sprint.total >= thresholds.archetypes.sprinter.minimumCalendarContributions
    && sprint.share > thresholds.archetypes.sprinter.minimumMonthShare
  ) {
    return {
      id: 'sprinter',
      displayName: 'Sprinter',
      explanation: 'You did much of your public work in one big burst.',
      evidence: [`${sprint.inMonth} of ${sprint.total} calendar contributions (${formatPercent(sprint.share)}) landed in ${monthName(sprint.month)}.`],
    };
  }

  const reviews = availableCount(input.pullRequestReviews);
  const ownPullRequests = availableCount(input.pullRequests);
  if (
    reviews !== null
    && ownPullRequests !== null
    && reviews >= thresholds.archetypes.reviewer.minimumReviews
    && reviews > ownPullRequests
  ) {
    return {
      id: 'reviewer',
      displayName: 'The Reviewer',
      explanation: 'You reviewed more pull requests than you opened.',
      evidence: [`You completed ${reviews} public pull request reviews and opened ${ownPullRequests} pull requests.`],
    };
  }

  if (input.languages.available) {
    const minimumShare = thresholds.archetypes.polyglot.minimumLanguageShare;
    const qualifyingLanguages = input.languages.values.filter((language) => (
      Number.isFinite(language.percentage) && language.percentage >= minimumShare * 100
    )).length;
    if (qualifyingLanguages >= thresholds.archetypes.polyglot.minimumQualifyingLanguages) {
      return {
        id: 'polyglot',
        displayName: 'Polyglot',
        explanation: 'You spread your code across many languages.',
        evidence: [`${qualifyingLanguages} languages each represented at least ${minimumShare * 100}% of sampled public code.`],
      };
    }
  }

  const commits = availableCount(input.commits);
  const shipped = (commits ?? 0) + (ownPullRequests ?? 0);
  if ((commits !== null || ownPullRequests !== null) && shipped >= thresholds.archetypes.builder.minimumCommitsOrPullRequests) {
    return {
      id: 'the-builder',
      displayName: 'The Builder',
      explanation: 'You shipped a steady volume of public work.',
      evidence: [`${shipped} public commits and pull requests were available for this report.`],
    };
  }

  const { total, private: privateCount } = input.contributions;
  if (
    isNonNegativeInteger(total)
    && isNonNegativeInteger(privateCount)
    && privateCount <= total
    && total >= thresholds.archetypes.behindTheScenes.minimumTotalContributions
    && privateCount / total >= thresholds.archetypes.behindTheScenes.minimumPrivateShare
  ) {
    return {
      id: 'behind-the-scenes',
      displayName: 'Behind the Scenes',
      explanation: 'Most of your work happened in private repositories.',
      evidence: [`${privateCount} of ${total} contributions (${formatPercent(privateCount / total)}) were private.`],
    };
  }

  return {
    id: 'explorer',
    displayName: 'The Explorer',
    explanation: 'A lighter public year, with room to grow.',
    evidence: ['No strong public activity pattern stood out in this report.'],
  };
}

function selectBadges(input: PersonaSelectionInput, archetype: ArchetypeId): PersonaBadge[] {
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

  return BADGE_PRIORITY
    .filter((id) => BADGE_REPEATS_ARCHETYPE[id] !== archetype)
    .flatMap((id) => candidates.get(id) ?? [])
    .slice(0, 2);
}

/**
 * Selects exactly one archetype and at most two badges. Archetype priority is
 * Weekend Warrior, Consistency Champion, Open-Source Contributor, Sprinter,
 * Reviewer, Polyglot, Builder, Behind the Scenes, then the Explorer fallback. Badge priority is
 * Daily Driver, Ship It, Community Reviewer, then Project Starter; a badge that
 * repeats the archetype is skipped.
 */
export function selectPersonas(input: PersonaSelectionInput): PersonaSelection {
  const archetype = selectArchetype(input);
  return { archetype, badges: selectBadges(input, archetype.id) };
}
