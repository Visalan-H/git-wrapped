import type { AxiosInstance } from 'axios';

export const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
export const GITHUB_EVENT_PAGE_SIZE = 100;
/** Includes the initial query page, limiting each event connection to 500 nodes. */
export const GITHUB_EVENT_PAGE_CAP = 5;
export const GITHUB_REPOSITORY_SAMPLE_SIZE = 50;
export const GITHUB_LANGUAGE_SAMPLE_SIZE = 20;
/** Repositories the default-branch fallback counts commits in, most recently pushed first. */
export const GITHUB_DEFAULT_BRANCH_SAMPLE_SIZE = 20;

export interface GitHubReportingWindow {
  from: string;
  to: string;
}

export interface GitHubRateLimit {
  cost: number;
  remaining: number;
  resetAt: string;
}

export interface GitHubContributionCalendarDay {
  date: string;
  contributionCount: number;
}

export interface GitHubRepositoryReference {
  nameWithOwner: string;
  url: string;
  ownerLogin: string;
}

export interface GitHubContributionEvent {
  occurredAt: string;
  repository: GitHubRepositoryReference | null;
  kind: 'ISSUE' | 'PULL_REQUEST' | 'PULL_REQUEST_REVIEW';
}

export interface GitHubLanguage {
  name: string;
  color: string | null;
  bytes: number;
}

export interface GitHubRepository {
  name: string;
  nameWithOwner: string;
  url: string;
  createdAt: string;
  pushedAt: string | null;
  isFork: boolean;
  visibility: string;
  ownerLogin: string;
  languages: GitHubLanguage[];
  languageSample: {
    totalCount: number;
    isComplete: boolean;
  };
}

export interface GitHubCommitContributionByRepository {
  repository: GitHubRepositoryReference;
  contributions: number;
}

export interface GitHubPaginationCompleteness {
  /** True only when every requested timestamp event connection was fully read. */
  isComplete: boolean;
  pagesFetched: number;
  connections: {
    issues: boolean;
    pullRequests: boolean;
    pullRequestReviews: boolean;
  };
}

/** Typed, server-only source data for normalization. Never send this shape to the browser. */
export interface GitHubUserData {
  profile: {
    login: string;
    name: string | null;
    avatarUrl: string;
    url: string;
  };
  contributionCalendar: {
    totalContributions: number;
    days: GitHubContributionCalendarDay[];
  };
  contributionTotals: {
    commits: number;
    issues: number;
    pullRequests: number;
    pullRequestReviews: number;
    /** Contributions to private repositories. GitHub counts them only when the user opts in on their profile. */
    restricted?: number;
  };
  commitContributionsByRepository: GitHubCommitContributionByRepository[];
  /**
   * False when GitHub withheld per-repository commit counts and the fallback
   * failed too, so an empty list means "unknown", not "none". Absent means true.
   */
  commitRepositoriesAvailable?: boolean;
  contributionEvents: GitHubContributionEvent[];
  contributionEventPagination: GitHubPaginationCompleteness;
  repositories: GitHubRepository[];
  repositorySample: {
    totalPublic: number;
    isComplete: boolean;
  };
  rateLimit: GitHubRateLimit;
}

export interface GitHubGraphqlAdapterOptions {
  /** Dependency injection boundary used by tests; it must be an Axios instance. */
  httpClient?: AxiosInstance;
  /** Read at request time. Defaults to the server-only GITHUB_TOKEN environment variable. */
  getToken?: () => string | undefined;
  timeoutMs?: number;
}

export type GitHubAdapterErrorCode =
  | 'INVALID_USERNAME'
  | 'NOT_FOUND'
  | 'UNSUPPORTED_ACCOUNT_TYPE'
  | 'RATE_LIMITED'
  | 'CONFIGURATION'
  | 'UNAVAILABLE'
  | 'UNKNOWN';

/**
 * A deliberately payload-free error boundary. Upstream responses, headers and
 * Axios configuration may contain credentials and must never be attached here.
 */
export class GitHubAdapterError extends Error {
  readonly name = 'GitHubAdapterError';

  constructor(readonly code: GitHubAdapterErrorCode) {
    super(code);
  }

  toJSON() {
    return { code: this.code };
  }
}
