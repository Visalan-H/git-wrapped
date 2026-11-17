import type {
  GitHubContributionEvent,
  GitHubRepository,
  GitHubReportingWindow,
  GitHubUserData,
} from './types.js';
import type { LanguageRepositorySample } from '../metrics/languages.js';
import type { RepositoryContribution, RepositoryRecord } from '../metrics/repositories.js';

function isInWindow(value: string, window: GitHubReportingWindow): boolean {
  const timestamp = Date.parse(value);
  const from = Date.parse(window.from);
  const to = Date.parse(window.to);
  return Number.isFinite(timestamp) && timestamp >= from && timestamp <= to;
}

function calendarDateInWindow(date: string, window: GitHubReportingWindow): boolean {
  return isInWindow(`${date}T00:00:00.000Z`, window);
}

function isOwnedByViewer(ownerLogin: string, viewerLogin: string): boolean {
  return ownerLogin.localeCompare(viewerLogin, undefined, { sensitivity: 'accent' }) === 0;
}

/**
 * Applies the reporting window a second time after the GraphQL query boundary.
 * This keeps downstream metrics correct if an upstream response contains records
 * outside its requested range.
 */
export function filterGitHubDataToWindow(
  data: GitHubUserData,
  window: GitHubReportingWindow,
): GitHubUserData {
  return {
    ...data,
    contributionCalendar: {
      ...data.contributionCalendar,
      days: data.contributionCalendar.days.filter((day) => calendarDateInWindow(day.date, window)),
    },
    contributionEvents: data.contributionEvents.filter((event) => isInWindow(event.occurredAt, window)),
  };
}

function repositoryRecord(repository: GitHubRepository, viewerLogin: string): RepositoryRecord {
  return {
    owner: repository.ownerLogin,
    name: repository.name,
    githubUrl: repository.url,
    isPrivate: repository.visibility !== 'PUBLIC',
    isFork: repository.isFork,
    isOwnedByViewer: isOwnedByViewer(repository.ownerLogin, viewerLogin),
    createdAt: repository.createdAt,
  };
}

/** Converts public repository metadata to the existing language metric input. */
export function toLanguageRepositorySamples(
  repositories: readonly GitHubRepository[],
  viewerLogin: string,
): LanguageRepositorySample[] {
  return repositories.map((repository) => ({
    isPrivate: repository.visibility !== 'PUBLIC',
    isFork: repository.isFork,
    isOwnedByViewer: isOwnedByViewer(repository.ownerLogin, viewerLogin),
    languages: repository.languages,
  }));
}

/** Converts public repository metadata to the existing repository metric input. */
export function toRepositoryRecords(
  repositories: readonly GitHubRepository[],
  viewerLogin: string,
): RepositoryRecord[] {
  return repositories.map((repository) => repositoryRecord(repository, viewerLogin));
}

/**
 * Joins GitHub's reporting-window commit groups to the bounded repository sample.
 * Groups whose repository metadata was not fetched are deliberately omitted rather
 * than guessed at, since the response cannot safely render their public status.
 */
export function toRepositoryContributions(
  data: GitHubUserData,
): RepositoryContribution[] {
  const repositoriesByName = new Map(data.repositories.map((repository) => [repository.nameWithOwner, repository]));

  return data.commitContributionsByRepository.flatMap((contribution) => {
    const repository = repositoriesByName.get(contribution.repository.nameWithOwner);
    if (!repository || !Number.isSafeInteger(contribution.contributions) || contribution.contributions < 0) {
      return [];
    }

    return [{
      ...repositoryRecord(repository, data.profile.login),
      commitContributions: contribution.contributions,
    }];
  });
}

export function getExternalPullRequestOrReviewEvents(
  events: readonly GitHubContributionEvent[],
  viewerLogin: string,
): GitHubContributionEvent[] {
  return events.filter((event) => (
    (event.kind === 'PULL_REQUEST' || event.kind === 'PULL_REQUEST_REVIEW')
    && event.repository !== null
    && !isOwnedByViewer(event.repository.ownerLogin, viewerLogin)
  ));
}
