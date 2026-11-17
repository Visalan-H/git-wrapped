import axios, { type AxiosError, type AxiosInstance } from 'axios';
import { z } from 'zod';
import { githubUsernameSchema } from '../../shared/contracts.js';
import {
  buildDefaultBranchCommitsQuery,
  GITHUB_COMMIT_REPOSITORIES_QUERY,
  GITHUB_CONTRIBUTION_EVENTS_PAGE_QUERY,
  GITHUB_USER_QUERY,
  GITHUB_USER_QUERY_VARIABLES,
} from './queries.js';
import {
  GITHUB_DEFAULT_BRANCH_SAMPLE_SIZE,
  GITHUB_EVENT_PAGE_CAP,
  GITHUB_EVENT_PAGE_SIZE,
  GITHUB_GRAPHQL_URL,
  type GitHubAdapterErrorCode,
  GitHubAdapterError,
  type GitHubCommitContributionByRepository,
  type GitHubContributionEvent,
  type GitHubGraphqlAdapterOptions,
  type GitHubPaginationCompleteness,
  type GitHubRateLimit,
  type GitHubReportingWindow,
  type GitHubRepository,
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
    nodes: z
      .array(nodeSchema.nullable())
      .nullable()
      .transform((nodes) => nodes ?? []),
  });
}
const eventConnectionSchema = connectionOf(eventNodeSchema);
const issueEventConnectionSchema = connectionOf(issueEventNodeSchema);
const pullRequestEventConnectionSchema = connectionOf(pullRequestEventNodeSchema);
/** Only the first page asks for the total. It decides whether paging can finish. */
const firstPageTotal = { totalCount: z.number().int().nonnegative() };
const languageEdgeSchema = z.object({
  size: z.number().int().nonnegative(),
  node: z.object({ name: z.string(), color: z.string().nullable() }),
});
type LanguageEdge = z.infer<typeof languageEdgeSchema>;
// GitHub types the connection, its edges list and each edge as nullable.
// A null anywhere here reads as an empty, complete language sample.
const languageSchema = z
  .object({
    totalCount: z.number().int().nonnegative(),
    pageInfo: z.object({ hasNextPage: z.boolean() }),
    edges: z
      .array(languageEdgeSchema.nullable())
      .nullable()
      .transform((edges) => (edges ?? []).filter((edge): edge is LanguageEdge => edge !== null)),
  })
  .nullable()
  .transform((languages) => languages ?? { totalCount: 0, pageInfo: { hasNextPage: false }, edges: [] });
const userOwnerSchema = z.object({
  __typename: z.literal('User'),
  id: z.string(),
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
    restrictedContributionsCount: z.number().int().nonnegative().optional(),
    issueContributions: issueEventConnectionSchema.extend(firstPageTotal),
    pullRequestContributions: pullRequestEventConnectionSchema.extend(firstPageTotal),
    pullRequestReviewContributions: eventConnectionSchema.extend(firstPageTotal),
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
const graphqlErrorsSchema = z.array(
  z.object({
    message: z.string(),
    type: z.string().optional(),
    path: z.array(z.union([z.string(), z.number()])).optional(),
  }),
);
type GraphqlError = z.infer<typeof graphqlErrorsSchema>[number];

const commitRepositorySchema = z.object({
  contributions: z.object({ totalCount: z.number().int().nonnegative() }),
  repository: repositoryReferenceSchema,
});
type CommitRepository = z.infer<typeof commitRepositorySchema>;
const commitRepositoriesResponseSchema = z.object({
  data: z
    .object({
      user: z
        .object({
          contributionsCollection: z.object({
            commitContributionsByRepository: z.array(commitRepositorySchema),
          }),
        })
        .nullable(),
    })
    .nullable(),
  errors: graphqlErrorsSchema.optional(),
});

/** Either the list, or why GitHub withheld it. Logged once the account is known to be a user. */
type CommitRepositoriesResult =
  | { items: CommitRepository[]; errors: GraphqlError[] }
  | { items: null; errors: GraphqlError[]; shapeIssues: z.ZodIssue[] };

const defaultBranchCommitsResponseSchema = z.object({
  data: z
    .record(
      z.string(),
      z
        .object({
          defaultBranchRef: z
            .object({
              target: z
                .object({ history: z.object({ totalCount: z.number().int().nonnegative() }).optional() })
                .nullable(),
            })
            .nullable(),
        })
        .nullable(),
    )
    .nullable(),
  errors: graphqlErrorsSchema.optional(),
});

const initialResponseSchema = z.object({
  data: z.object({
    repositoryOwner: z.object({ __typename: z.string() }).passthrough().nullable(),
    rateLimit: rateLimitSchema,
  }),
  errors: graphqlErrorsSchema.optional(),
});
const eventPageResponseSchema = z.object({
  data: z.object({
    user: z.object({
      contributionsCollection: z.object({
        issueContributions: issueEventConnectionSchema,
        pullRequestContributions: pullRequestEventConnectionSchema,
        pullRequestReviewContributions: eventConnectionSchema,
      }),
    }).nullable(),
    rateLimit: rateLimitSchema,
  }),
  errors: graphqlErrorsSchema.optional(),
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

function hasRateLimitError(errors: GraphqlError[]): boolean {
  return errors.some(
    (error) => error.type === 'RATE_LIMITED' || /rate limit/i.test(error.message),
  );
}

/** Reads the errors array from an unvalidated response body. */
function readGraphqlErrors(raw: unknown): GraphqlError[] {
  const parsed = graphqlErrorsSchema.safeParse((raw as { errors?: unknown } | null)?.errors);
  return parsed.success ? parsed.data : [];
}

type UpstreamStage = 'initial' | 'event-page' | 'commit-repositories' | 'default-branch-commits';
type UpstreamOutcome = 'partial-data-kept' | 'rejected' | 'section-dropped';

/**
 * Records why GitHub's response was rejected or trimmed. Logs the error type
 * and field path only. GitHub's message text can quote the request, so it
 * never reaches the log.
 */
function logUpstreamIssue(
  stage: UpstreamStage,
  outcome: UpstreamOutcome,
  errors: GraphqlError[],
  shapeIssues: z.ZodIssue[] = [],
): void {
  console.warn(
    JSON.stringify({
      source: 'github-graphql',
      stage,
      outcome,
      errorCount: errors.length,
      errors: errors.slice(0, 10).map((error) => ({
        type: error.type ?? 'UNTYPED',
        path: error.path?.join('.') ?? '',
      })),
      shapeIssues: shapeIssues.slice(0, 10).map((issue) => ({
        code: issue.code,
        path: issue.path.join('.'),
      })),
    }),
  );
}

/**
 * Validates a response body. GitHub answers HTTP 200 with both data and
 * errors when it resolves most of a query, for example when the token cannot
 * read a private repository behind one contribution. That response is usable:
 * the unreadable nodes arrive as null and the caller skips them. A response
 * whose data does not fit the schema is rejected.
 */
function parseResponse<T extends z.ZodTypeAny>(
  schema: T,
  raw: unknown,
  stage: UpstreamStage,
): z.infer<T> {
  const errors = readGraphqlErrors(raw);
  if (hasRateLimitError(errors)) throw new GitHubAdapterError('RATE_LIMITED');

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    logUpstreamIssue(stage, 'rejected', errors, parsed.error.issues);
    throw new GitHubAdapterError('UNAVAILABLE');
  }
  if (errors.length > 0) logUpstreamIssue(stage, 'partial-data-kept', errors);
  return parsed.data;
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

  /**
   * Runs beside the user query. A GraphQL-level failure returns null items so
   * the report still builds without per-repository commit counts. HTTP
   * failures and rate limits still fail the request, as they would for the
   * user query.
   */
  async function fetchCommitRepositories(
    username: string,
    window: GitHubReportingWindow,
  ): Promise<CommitRepositoriesResult> {
    let raw: unknown;
    try {
      raw = await execute<unknown>(GITHUB_COMMIT_REPOSITORIES_QUERY, {
        login: username,
        from: window.from,
        to: window.to,
      });
    } catch (error) {
      if (error instanceof GitHubAdapterError && error.code === 'UNAVAILABLE') {
        return { items: null, errors: [], shapeIssues: [] };
      }
      throw error;
    }
    const errors = readGraphqlErrors(raw);
    if (hasRateLimitError(errors)) throw new GitHubAdapterError('RATE_LIMITED');

    const parsed = commitRepositoriesResponseSchema.safeParse(raw);
    if (!parsed.success) return { items: null, errors, shapeIssues: parsed.error.issues };
    const items = parsed.data.data?.user?.contributionsCollection.commitContributionsByRepository;
    if (items === undefined) return { items: null, errors, shapeIssues: [] };
    return { items, errors };
  }

  /**
   * Counts the user's commits on the default branch of their most recently
   * pushed public repositories. Returns null when GitHub cannot answer, so
   * the report marks the ranking unavailable instead of showing it empty.
   */
  async function fetchDefaultBranchCommits(
    authorId: string,
    repositories: readonly GitHubRepository[],
    window: GitHubReportingWindow,
  ): Promise<GitHubCommitContributionByRepository[] | null> {
    const candidates = repositories
      .filter((repository) => !repository.isFork && repository.visibility === 'PUBLIC')
      .filter((repository) => repository.pushedAt === null || repository.pushedAt >= window.from)
      .slice(0, GITHUB_DEFAULT_BRANCH_SAMPLE_SIZE);
    if (candidates.length === 0) return [];

    const variables: Record<string, string> = { authorId, from: window.from, to: window.to };
    candidates.forEach((repository, index) => {
      variables[`owner${index}`] = repository.ownerLogin;
      variables[`name${index}`] = repository.name;
    });

    let raw: unknown;
    try {
      raw = await execute<unknown>(buildDefaultBranchCommitsQuery(candidates.length), variables);
    } catch (error) {
      if (error instanceof GitHubAdapterError && error.code === 'UNAVAILABLE') {
        logUpstreamIssue('default-branch-commits', 'section-dropped', []);
        return null;
      }
      throw error;
    }
    const errors = readGraphqlErrors(raw);
    if (hasRateLimitError(errors)) throw new GitHubAdapterError('RATE_LIMITED');
    const parsed = defaultBranchCommitsResponseSchema.safeParse(raw);
    if (!parsed.success || parsed.data.data === null) {
      logUpstreamIssue('default-branch-commits', 'section-dropped', errors, parsed.success ? [] : parsed.error.issues);
      return null;
    }
    if (errors.length > 0) logUpstreamIssue('default-branch-commits', 'partial-data-kept', errors);

    const data = parsed.data.data;
    return candidates.flatMap((repository, index) => {
      const count = data[`repository${index}`]?.defaultBranchRef?.target?.history?.totalCount ?? 0;
      if (count === 0) return [];
      return [{
        repository: { nameWithOwner: repository.nameWithOwner, url: repository.url, ownerLogin: repository.ownerLogin },
        contributions: count,
      }];
    });
  }

  return {
    async fetchUser(username: string, window: GitHubReportingWindow): Promise<GitHubUserData> {
      if (!githubUsernameSchema.safeParse(username).success) {
        throw new GitHubAdapterError('INVALID_USERNAME');
      }
      assertReportingWindow(window);

      let initialRaw: unknown;
      let commitRepositories: CommitRepositoriesResult;
      try {
        [initialRaw, commitRepositories] = await Promise.all([
          execute<unknown>(GITHUB_USER_QUERY, {
            login: username,
            from: window.from,
            to: window.to,
            ...GITHUB_USER_QUERY_VARIABLES,
          }),
          fetchCommitRepositories(username, window),
        ]);
      } catch (error) {
        if (error instanceof GitHubAdapterError) throw error;
        throw new GitHubAdapterError('UNKNOWN');
      }

      const initial = parseResponse(initialResponseSchema, initialRaw, 'initial');
      const initialErrors = initial.errors ?? [];

      const owner = initial.data.repositoryOwner;
      if (owner === null) {
        // A null owner next to errors means the lookup failed, not that the account is missing.
        if (initialErrors.length > 0) {
          logUpstreamIssue('initial', 'rejected', initialErrors);
          throw new GitHubAdapterError('UNAVAILABLE');
        }
        throw new GitHubAdapterError('NOT_FOUND');
      }
      if (owner.__typename !== 'User') throw new GitHubAdapterError('UNSUPPORTED_ACCOUNT_TYPE');

      const user = userOwnerSchema.safeParse(owner);
      if (!user.success) {
        logUpstreamIssue('initial', 'rejected', initialErrors, user.error.issues);
        throw new GitHubAdapterError('UNAVAILABLE');
      }

      const collection = user.data.contributionsCollection;
      if (commitRepositories.items === null) {
        logUpstreamIssue(
          'commit-repositories',
          'section-dropped',
          commitRepositories.errors,
          commitRepositories.shapeIssues,
        );
      } else if (commitRepositories.errors.length > 0) {
        logUpstreamIssue('commit-repositories', 'partial-data-kept', commitRepositories.errors);
      }
      const events = [
        ...toContributionEvents(collection.issueContributions, 'ISSUE'),
        ...toContributionEvents(collection.pullRequestContributions, 'PULL_REQUEST'),
        ...toContributionEvents(collection.pullRequestReviewContributions, 'PULL_REQUEST_REVIEW'),
      ];
      const connections: Record<
        'issues' | 'pullRequests' | 'pullRequestReviews',
        { pageInfo: { hasNextPage: boolean; endCursor: string | null } }
      > = {
        issues: collection.issueContributions,
        pullRequests: collection.pullRequestContributions,
        pullRequestReviews: collection.pullRequestReviewContributions,
      };
      let rateLimit: GitHubRateLimit = initial.data.rateLimit;
      let pagesFetched = 1;

      // The report discards event data unless every connection is complete.
      // When one connection holds more events than the page cap can fetch,
      // every follow-up page is wasted. For heavy accounts that was four
      // sequential round trips, about 11 of a 24 second request.
      const pageCapacity = GITHUB_EVENT_PAGE_CAP * GITHUB_EVENT_PAGE_SIZE;
      const canComplete =
        collection.issueContributions.totalCount <= pageCapacity &&
        collection.pullRequestContributions.totalCount <= pageCapacity &&
        collection.pullRequestReviewContributions.totalCount <= pageCapacity;

      while (
        canComplete &&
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
        let page: z.infer<typeof eventPageResponseSchema>;
        try {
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
          page = parseResponse(eventPageResponseSchema, pageRaw, 'event-page');
        } catch (error) {
          // A slow or failed follow-up page leaves the events incomplete,
          // which the report already handles. A rate limit still fails it.
          if (error instanceof GitHubAdapterError && error.code === 'UNAVAILABLE') {
            logUpstreamIssue('event-page', 'section-dropped', []);
            break;
          }
          throw error;
        }

        if (page.data.user === null) {
          // Paging stops here, so the events stay incomplete and the report still builds.
          logUpstreamIssue('event-page', 'section-dropped', page.errors ?? []);
          break;
        }
        const next = page.data.user.contributionsCollection;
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
        rateLimit = page.data.rateLimit;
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

      const repositories: GitHubRepository[] = user.data.repositories.nodes.flatMap((repository) => {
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
      });

      const commitContributionsByRepository: GitHubCommitContributionByRepository[] | null =
        commitRepositories.items === null
          ? await fetchDefaultBranchCommits(user.data.id, repositories, window)
          : commitRepositories.items.map((item) => ({
            repository: {
              nameWithOwner: item.repository.nameWithOwner,
              url: item.repository.url,
              ownerLogin: item.repository.owner.login,
            },
            contributions: item.contributions.totalCount,
          }));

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
          restricted: collection.restrictedContributionsCount ?? 0,
        },
        commitContributionsByRepository: commitContributionsByRepository ?? [],
        commitRepositoriesAvailable: commitContributionsByRepository !== null,
        contributionEvents: events,
        contributionEventPagination,
        repositories,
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
