import axios, { type AxiosError, type AxiosInstance } from 'axios';
import { z } from 'zod';
import { githubUsernameSchema } from '../../shared/contracts.js';
import {
  GITHUB_CONTRIBUTION_EVENTS_PAGE_QUERY,
  GITHUB_USER_QUERY,
  GITHUB_USER_QUERY_VARIABLES,
} from './queries.js';
import {
  GITHUB_EVENT_PAGE_CAP,
  GITHUB_GRAPHQL_URL,
  type GitHubAdapterErrorCode,
  GitHubAdapterError,
  type GitHubContributionEvent,
  type GitHubGraphqlAdapterOptions,
  type GitHubPaginationCompleteness,
  type GitHubRateLimit,
  type GitHubReportingWindow,
  type GitHubUserData,
} from './types.js';

const DEFAULT_TIMEOUT_MS = 8_000;
const pageInfoSchema = z.object({
  hasNextPage: z.boolean(),
  endCursor: z.string().nullable(),
});
const rateLimitSchema = z.object({
  cost: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  resetAt: z.string().datetime({ offset: true }),
});
const repositoryReferenceSchema = z.object({
  nameWithOwner: z.string(),
  url: z.string().url(),
  owner: z.object({ login: z.string() }),
});
const eventNodeSchema = z.object({
  occurredAt: z.string().datetime({ offset: true }),
  repository: repositoryReferenceSchema.nullable(),
});
// GitHub exposes the repository of an issue or pull request contribution on
// the nested issue or pull request, not on the contribution node itself.
const occurredAtSchema = z.string().datetime({ offset: true });
const issueEventNodeSchema = z
  .object({
    occurredAt: occurredAtSchema,
    issue: z.object({ repository: repositoryReferenceSchema }),
  })
  .transform(({ occurredAt, issue }) => ({ occurredAt, repository: issue.repository }));
const pullRequestEventNodeSchema = z
  .object({
    occurredAt: occurredAtSchema,
    pullRequest: z.object({ repository: repositoryReferenceSchema }),
  })
  .transform(({ occurredAt, pullRequest }) => ({ occurredAt, repository: pullRequest.repository }));

function connectionOf<T extends z.ZodTypeAny>(nodeSchema: T) {
  return z.object({
    pageInfo: pageInfoSchema,
    nodes: z.array(nodeSchema.nullable()),
  });
}
const eventConnectionSchema = connectionOf(eventNodeSchema);
const issueEventConnectionSchema = connectionOf(issueEventNodeSchema);
const pullRequestEventConnectionSchema = connectionOf(pullRequestEventNodeSchema);
const languageSchema = z.object({
  totalCount: z.number().int().nonnegative(),
  pageInfo: z.object({ hasNextPage: z.boolean() }),
  edges: z.array(
    z.object({
      size: z.number().int().nonnegative(),
      node: z.object({ name: z.string(), color: z.string().nullable() }),
    }),
  ),
});
const userOwnerSchema = z.object({
  __typename: z.literal('User'),
  login: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.string().url(),
  url: z.string().url(),
  contributionsCollection: z.object({
    contributionCalendar: z.object({
      totalContributions: z.number().int().nonnegative(),
      weeks: z.array(
        z.object({
          contributionDays: z.array(
            z.object({ date: z.string(), contributionCount: z.number().int().nonnegative() }),
          ),
        }),
      ),
    }),
    totalCommitContributions: z.number().int().nonnegative(),
    totalIssueContributions: z.number().int().nonnegative(),
    totalPullRequestContributions: z.number().int().nonnegative(),
    totalPullRequestReviewContributions: z.number().int().nonnegative(),
    commitContributionsByRepository: z.array(
      z.object({
        contributions: z.object({ totalCount: z.number().int().nonnegative() }),
        repository: repositoryReferenceSchema,
      }),
    ),
    issueContributions: issueEventConnectionSchema,
    pullRequestContributions: pullRequestEventConnectionSchema,
    pullRequestReviewContributions: eventConnectionSchema,
  }),
  repositories: z.object({
    totalCount: z.number().int().nonnegative(),
    pageInfo: z.object({ hasNextPage: z.boolean() }),
    nodes: z.array(
      z
        .object({
          name: z.string(),
          nameWithOwner: z.string(),
          url: z.string().url(),
          createdAt: z.string().datetime({ offset: true }),
          pushedAt: z.string().datetime({ offset: true }).nullable(),
          isFork: z.boolean(),
          visibility: z.string(),
          owner: z.object({ login: z.string() }),
          languages: languageSchema,
        })
        .nullable(),
    ),
  }),
});
const initialResponseSchema = z.object({
  data: z.object({
    repositoryOwner: z.object({ __typename: z.string() }).passthrough().nullable(),
    rateLimit: rateLimitSchema,
  }),
  errors: z.array(z.object({ message: z.string(), type: z.string().optional() })).optional(),
});
const eventPageResponseSchema = z.object({
  data: z.object({
    user: z.object({
      contributionsCollection: z.object({
        issueContributions: issueEventConnectionSchema,
        pullRequestContributions: pullRequestEventConnectionSchema,
        pullRequestReviewContributions: eventConnectionSchema,
      }),
    }),
    rateLimit: rateLimitSchema,
  }),
  errors: z.array(z.object({ message: z.string(), type: z.string().optional() })).optional(),
});

type EventConnection = z.infer<typeof eventConnectionSchema>;
type EventKind = GitHubContributionEvent['kind'];

function toContributionEvents(connection: EventConnection, kind: EventKind): GitHubContributionEvent[] {
  return connection.nodes.flatMap((node) => {
    if (node === null) return [];

    return [{
      occurredAt: node.occurredAt,
      repository: node.repository && {
        nameWithOwner: node.repository.nameWithOwner,
        url: node.repository.url,
        ownerLogin: node.repository.owner.login,
      },
      kind,
    }];
  });
}

function hasRateLimitError(errors: Array<{ message: string; type?: string }>): boolean {
  return errors.some(
    (error) => error.type === 'RATE_LIMITED' || /rate limit/i.test(error.message),
  );
}

function throwForGraphqlErrors(errors: Array<{ message: string; type?: string }> | undefined): void {
  if (!errors?.length) return;
  throw new GitHubAdapterError(hasRateLimitError(errors) ? 'RATE_LIMITED' : 'UNAVAILABLE');
}

function normalizeAxiosError(error: unknown): GitHubAdapterError {
  if (!axios.isAxiosError(error)) return new GitHubAdapterError('UNKNOWN');

  const axiosError = error as AxiosError;
  const status = axiosError.response?.status;
  const remaining = axiosError.response?.headers?.['x-ratelimit-remaining'];
  if (status === 429 || remaining === '0') return new GitHubAdapterError('RATE_LIMITED');
  if (status === 401) return new GitHubAdapterError('CONFIGURATION');
  if (status === undefined || status >= 500 || axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
    return new GitHubAdapterError('UNAVAILABLE');
  }
  return new GitHubAdapterError('UNKNOWN');
}

function makeAxiosClient(timeoutMs: number): AxiosInstance {
  return axios.create({
    baseURL: GITHUB_GRAPHQL_URL,
    timeout: timeoutMs,
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'git-wrapped-server',
    },
  });
}

function assertReportingWindow(window: GitHubReportingWindow): void {
  if (!Number.isFinite(Date.parse(window.from)) || !Number.isFinite(Date.parse(window.to))) {
    throw new GitHubAdapterError('UNKNOWN');
  }
}

/** Server-only adapter for the public GitHub GraphQL API. */
export function createGitHubGraphqlAdapter(options: GitHubGraphqlAdapterOptions = {}) {
  const httpClient = options.httpClient ?? makeAxiosClient(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const getToken = options.getToken ?? (() => process.env.GITHUB_TOKEN);

  async function execute<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const token = getToken();
    if (!token) throw new GitHubAdapterError('CONFIGURATION');

    try {
      const response = await httpClient.post<T>(
        '',
        { query, variables },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return response.data;
    } catch (error) {
      throw normalizeAxiosError(error);
    }
  }

  return {
    async fetchUser(username: string, window: GitHubReportingWindow): Promise<GitHubUserData> {
      if (!githubUsernameSchema.safeParse(username).success) {
        throw new GitHubAdapterError('INVALID_USERNAME');
      }
      assertReportingWindow(window);

      let initialRaw: unknown;
      try {
        initialRaw = await execute<unknown>(GITHUB_USER_QUERY, {
          login: username,
          from: window.from,
          to: window.to,
          ...GITHUB_USER_QUERY_VARIABLES,
        });
      } catch (error) {
        if (error instanceof GitHubAdapterError) throw error;
        throw new GitHubAdapterError('UNKNOWN');
      }

      const initial = initialResponseSchema.safeParse(initialRaw);
      if (!initial.success) throw new GitHubAdapterError('UNAVAILABLE');
      throwForGraphqlErrors(initial.data.errors);

      const owner = initial.data.data.repositoryOwner;
      if (owner === null) throw new GitHubAdapterError('NOT_FOUND');
      if (owner.__typename !== 'User') throw new GitHubAdapterError('UNSUPPORTED_ACCOUNT_TYPE');

      const user = userOwnerSchema.safeParse(owner);
      if (!user.success) throw new GitHubAdapterError('UNAVAILABLE');

      const collection = user.data.contributionsCollection;
      const events = [
        ...toContributionEvents(collection.issueContributions, 'ISSUE'),
        ...toContributionEvents(collection.pullRequestContributions, 'PULL_REQUEST'),
        ...toContributionEvents(collection.pullRequestReviewContributions, 'PULL_REQUEST_REVIEW'),
      ];
      const connections = {
        issues: collection.issueContributions,
        pullRequests: collection.pullRequestContributions,
        pullRequestReviews: collection.pullRequestReviewContributions,
      };
      let rateLimit: GitHubRateLimit = initial.data.data.rateLimit;
      let pagesFetched = 1;

      while (
        pagesFetched < GITHUB_EVENT_PAGE_CAP &&
        (connections.issues.pageInfo.hasNextPage ||
          connections.pullRequests.pageInfo.hasNextPage ||
          connections.pullRequestReviews.pageInfo.hasNextPage)
      ) {
        const active = {
          issues: connections.issues.pageInfo.hasNextPage,
          pullRequests: connections.pullRequests.pageInfo.hasNextPage,
          pullRequestReviews: connections.pullRequestReviews.pageInfo.hasNextPage,
        };
        const pageRaw = await execute<unknown>(GITHUB_CONTRIBUTION_EVENTS_PAGE_QUERY, {
          login: username,
          from: window.from,
          to: window.to,
          eventPageSize: GITHUB_USER_QUERY_VARIABLES.eventPageSize,
          issuesAfter: active.issues ? connections.issues.pageInfo.endCursor : null,
          pullRequestsAfter: active.pullRequests ? connections.pullRequests.pageInfo.endCursor : null,
          pullRequestReviewsAfter: active.pullRequestReviews
            ? connections.pullRequestReviews.pageInfo.endCursor
            : null,
        });
        const page = eventPageResponseSchema.safeParse(pageRaw);
        if (!page.success) throw new GitHubAdapterError('UNAVAILABLE');
        throwForGraphqlErrors(page.data.errors);

        const next = page.data.data.user.contributionsCollection;
        if (active.issues) {
          events.push(...toContributionEvents(next.issueContributions, 'ISSUE'));
          connections.issues = next.issueContributions;
        }
        if (active.pullRequests) {
          events.push(...toContributionEvents(next.pullRequestContributions, 'PULL_REQUEST'));
          connections.pullRequests = next.pullRequestContributions;
        }
        if (active.pullRequestReviews) {
          events.push(...toContributionEvents(next.pullRequestReviewContributions, 'PULL_REQUEST_REVIEW'));
          connections.pullRequestReviews = next.pullRequestReviewContributions;
        }
        rateLimit = page.data.data.rateLimit;
        pagesFetched += 1;
      }

      const contributionEventPagination: GitHubPaginationCompleteness = {
        isComplete:
          !connections.issues.pageInfo.hasNextPage &&
          !connections.pullRequests.pageInfo.hasNextPage &&
          !connections.pullRequestReviews.pageInfo.hasNextPage,
        pagesFetched,
        connections: {
          issues: !connections.issues.pageInfo.hasNextPage,
          pullRequests: !connections.pullRequests.pageInfo.hasNextPage,
          pullRequestReviews: !connections.pullRequestReviews.pageInfo.hasNextPage,
        },
      };

      return {
        profile: {
          login: user.data.login,
          name: user.data.name,
          avatarUrl: user.data.avatarUrl,
          url: user.data.url,
        },
        contributionCalendar: {
          totalContributions: collection.contributionCalendar.totalContributions,
          days: collection.contributionCalendar.weeks.flatMap((week) => week.contributionDays),
        },
        contributionTotals: {
          commits: collection.totalCommitContributions,
          issues: collection.totalIssueContributions,
          pullRequests: collection.totalPullRequestContributions,
          pullRequestReviews: collection.totalPullRequestReviewContributions,
        },
        commitContributionsByRepository: collection.commitContributionsByRepository.map((item) => ({
          repository: {
            nameWithOwner: item.repository.nameWithOwner,
            url: item.repository.url,
            ownerLogin: item.repository.owner.login,
          },
          contributions: item.contributions.totalCount,
        })),
        contributionEvents: events,
        contributionEventPagination,
        repositories: user.data.repositories.nodes.flatMap((repository) => {
          if (repository === null) return [];
          return [{
            name: repository.name,
            nameWithOwner: repository.nameWithOwner,
            url: repository.url,
            createdAt: repository.createdAt,
            pushedAt: repository.pushedAt,
            isFork: repository.isFork,
            visibility: repository.visibility,
            ownerLogin: repository.owner.login,
            languages: repository.languages.edges.map((edge) => ({
              name: edge.node.name,
              color: edge.node.color,
              bytes: edge.size,
            })),
            languageSample: {
              totalCount: repository.languages.totalCount,
              isComplete: !repository.languages.pageInfo.hasNextPage,
            },
          }];
        }),
        repositorySample: {
          totalPublic: user.data.repositories.totalCount,
          isComplete: !user.data.repositories.pageInfo.hasNextPage,
        },
        rateLimit,
      };
    },
  };
}

export function isGitHubAdapterErrorCode(
  error: unknown,
  code: GitHubAdapterErrorCode,
): error is GitHubAdapterError {
  return error instanceof GitHubAdapterError && error.code === code;
}
