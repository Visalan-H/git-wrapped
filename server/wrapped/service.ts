import { githubUsernameSchema, wrappedResponseV1Schema, type WrappedResponseV1 } from '../../shared/contracts.js';
import { clampVisitorDate, windowForVisitorDate, type ReportingWindow } from '../../shared/reportingWindow.js';

import {
  calculateCalendarMetrics,
  calculateTimestampActivity,
  checkCalendarTotal,
} from '../metrics/calendar.js';
import { calculateLanguageComposition } from '../metrics/languages.js';
import { selectPersonas } from '../metrics/personas.js';
import { countRepositoriesCreated, rankTopRepositories } from '../metrics/repositories.js';
import {
  filterGitHubDataToWindow,
  getExternalPullRequestOrReviewEvents,
  toLanguageRepositorySamples,
  toRepositoryContributions,
  toRepositoryRecords,
} from '../github/normalize.js';
import { GitHubAdapterError, type GitHubReportingWindow, type GitHubUserData } from '../github/types.js';
import { WrappedServiceError } from './errors.js';

export interface GitHubUserAdapter {
  fetchUser(username: string, window: GitHubReportingWindow): Promise<GitHubUserData>;
}

export interface WrappedLogger {
  warn(diagnostic: string): void;
}

export interface WrappedServiceDependencies {
  adapter: GitHubUserAdapter;
  clock?: () => Date;
  logger?: WrappedLogger;
}

const available = { available: true } as const;

type UnavailableReason = 'INSUFFICIENT_DATA' | 'INCOMPLETE_DATA';

function unavailable(reason: UnavailableReason) {
  return { available: false as const, reason };
}

function toServiceError(error: unknown): WrappedServiceError {
  if (error instanceof WrappedServiceError) return error;
  if (!(error instanceof GitHubAdapterError)) return new WrappedServiceError('UNKNOWN_ERROR');

  const codeByAdapterCode = {
    INVALID_USERNAME: 'INVALID_USERNAME',
    NOT_FOUND: 'NOT_FOUND',
    UNSUPPORTED_ACCOUNT_TYPE: 'UNSUPPORTED_ACCOUNT_TYPE',
    RATE_LIMITED: 'GITHUB_RATE_LIMITED',
    CONFIGURATION: 'CONFIGURATION_ERROR',
    UNAVAILABLE: 'UPSTREAM_UNAVAILABLE',
    UNKNOWN: 'UNKNOWN_ERROR',
  } as const;
  return new WrappedServiceError(codeByAdapterCode[error.code]);
}

/** Creates an injectable generator for the complete browser-safe wrapped response. */
export function createWrappedService(dependencies: WrappedServiceDependencies) {
  const clock = dependencies.clock ?? (() => new Date());

  return {
    /** `reporting` defaults to the server's own UTC day; the cached generator passes the visitor's. */
    async generateWrapped(
      username: string,
      reporting: ReportingWindow | null = windowForVisitorDate(clampVisitorDate(undefined, clock())),
    ): Promise<WrappedResponseV1> {
      const normalizedUsername = username.trim();
      if (!githubUsernameSchema.safeParse(normalizedUsername).success) {
        throw new WrappedServiceError('INVALID_USERNAME');
      }

      try {
        if (!reporting) throw new WrappedServiceError('YEAR_NOT_STARTED');
        // The last day may not be over in UTC yet for a visitor ahead of it; never ask GitHub about the future.
        const upstreamTo = new Date(Math.min(Date.parse(reporting.to), clock().getTime())).toISOString();
        const source = filterGitHubDataToWindow(
          await dependencies.adapter.fetchUser(normalizedUsername, { from: reporting.from, to: upstreamTo }),
          reporting,
        );
        const calendar = calculateCalendarMetrics(
          source.contributionCalendar.days.map((day) => ({ date: day.date, count: day.contributionCount, weekday: 0 })),
          reporting,
        );
        const calendarTotal = checkCalendarTotal(calendar.calendar, source.contributionCalendar.totalContributions);
        if (!calendarTotal.isConsistent) dependencies.logger?.warn('wrapped_calendar_total_mismatch');

        const timestampMetrics = calculateTimestampActivity({
          timestamps: source.contributionEvents.map((event) => event.occurredAt),
          isComplete: source.contributionEventPagination.isComplete,
          isTrustworthy: calendarTotal.isConsistent,
        });
        const languageComposition = calculateLanguageComposition(
          toLanguageRepositorySamples(source.repositories, source.profile.login),
          { totalPublicRepositories: source.repositorySample.totalPublic, isComplete: source.repositorySample.isComplete },
        );
        const repositoriesCreatedAvailable = source.repositorySample.isComplete;
        // An empty list after GitHub withheld the counts means "unknown", never "no commits".
        const repositoriesAvailable = source.commitRepositoriesAvailable !== false;
        const repositoriesCreated = repositoriesCreatedAvailable
          ? countRepositoriesCreated(toRepositoryRecords(source.repositories, source.profile.login), reporting.from, reporting.to)
          : null;
        const externalEvents = getExternalPullRequestOrReviewEvents(source.contributionEvents, source.profile.login);
        const externalRepositoryCount = new Set(externalEvents.flatMap((event) => event.repository ? [event.repository.nameWithOwner] : [])).size;
        const personas = selectPersonas({
          calendar: calendar.calendar,
          longestStreak: calendar.longestStreak,
          externalContributionActivity: source.contributionEventPagination.isComplete
            ? {
              available: true,
              pullRequests: externalEvents.filter((event) => event.kind === 'PULL_REQUEST').length,
              reviews: externalEvents.filter((event) => event.kind === 'PULL_REQUEST_REVIEW').length,
              repositoryCount: externalRepositoryCount,
            }
            : { available: false, reason: 'INCOMPLETE_DATA' },
          commits: { available: true, count: source.contributionTotals.commits },
          pullRequests: { available: true, count: source.contributionTotals.pullRequests },
          pullRequestReviews: { available: true, count: source.contributionTotals.pullRequestReviews },
          repositoriesCreated: repositoriesCreatedAvailable
            ? { available: true, count: repositoriesCreated! }
            : { available: false, count: null, reason: 'INCOMPLETE_DATA' },
          languages: { available: true, values: languageComposition.values },
        });
        const activityAvailability = timestampMetrics.activityTime.available
          ? available
          : unavailable(timestampMetrics.activityTime.reason);
        const biggestDays = calendar.biggestDays.dates.length > 0
          ? calendar.biggestDays
          : { dates: [reporting.from.slice(0, 10)], count: 0, isTie: true };

        const response = {
          schemaVersion: 1,
          profile: {
            login: source.profile.login,
            displayName: source.profile.name,
            avatarUrl: source.profile.avatarUrl,
            githubUrl: source.profile.url,
          },
          reporting,
          totals: {
            contributions: source.contributionCalendar.totalContributions,
            commits: { available: true, count: source.contributionTotals.commits },
            issues: { available: true, count: source.contributionTotals.issues },
            pullRequests: { available: true, count: source.contributionTotals.pullRequests },
            pullRequestReviews: { available: true, count: source.contributionTotals.pullRequestReviews },
            privateContributions: source.contributionTotals.restricted ?? 0,
          },
          calendar: calendar.calendar,
          monthlyActivity: calendar.monthlyActivity,
          biggestDays,
          longestStreak: calendar.longestStreak,
          busiestWeekdays: calendar.busiestWeekdays,
          activityTime: timestampMetrics.activityTime,
          languages: { available: true, values: languageComposition.values, repositorySample: languageComposition.repositorySample },
          repositories: repositoriesAvailable
            ? { available: true, values: rankTopRepositories(toRepositoryContributions(source)) }
            : { available: false, values: null, reason: 'INCOMPLETE_DATA' as const },
          repositoriesCreated: repositoriesCreatedAvailable
            ? { available: true, count: repositoriesCreated }
            : { available: false, count: null, reason: 'INCOMPLETE_DATA' as const },
          archetype: personas.archetype,
          badges: personas.badges,
          availability: {
            commitTotal: available,
            issueTotal: available,
            pullRequestTotal: available,
            pullRequestReviewTotal: available,
            activityTime: activityAvailability,
            languages: available,
            repositories: repositoriesAvailable ? available : unavailable('INCOMPLETE_DATA'),
            repositoriesCreated: repositoriesCreatedAvailable ? available : unavailable('INCOMPLETE_DATA'),
          },
        } as const;
        const parsed = wrappedResponseV1Schema.safeParse(response);
        if (!parsed.success) {
          dependencies.logger?.warn('wrapped_response_validation_failed');
          throw new WrappedServiceError('UNKNOWN_ERROR');
        }
        return parsed.data;
      } catch (error) {
        const serviceError = toServiceError(error);
        if (serviceError.code === 'UNKNOWN_ERROR' && !(error instanceof WrappedServiceError)) {
          dependencies.logger?.warn('wrapped_generation_failed');
        }
        throw serviceError;
      }
    },
  };
}
