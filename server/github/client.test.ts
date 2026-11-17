import type { AxiosInstance } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { createGitHubGraphqlAdapter, isGitHubAdapterErrorCode } from './client.js';
import { GITHUB_EVENT_PAGE_CAP } from './types.js';

const window = {
  from: '2026-01-01T00:00:00.000Z',
  to: '2026-12-31T23:59:59.000Z',
};

const repository = {
  nameWithOwner: 'octo-user/wrapped',
  url: 'https://github.com/octo-user/wrapped',
  owner: { login: 'octo-user' },
};

/** Mirrors GitHub: only review contributions carry the repository on the node itself. */
function eventConnection(
  kind: 'issue' | 'pullRequest' | 'review',
  hasNextPage = false,
  endCursor: string | null = null,
) {
  const occurredAt = '2026-02-03T12:00:00.000Z';
  const node =
    kind === 'review' ? { occurredAt, repository } : { occurredAt, [kind]: { repository } };
  return { totalCount: hasNextPage ? 200 : 1, pageInfo: { hasNextPage, endCursor }, nodes: [node] };
}

function eventConnections(hasNextPage = false, endCursor: string | null = null) {
  return {
    issueContributions: eventConnection('issue', hasNextPage, endCursor),
    pullRequestContributions: eventConnection('pullRequest', hasNextPage, endCursor),
    pullRequestReviewContributions: eventConnection('review', hasNextPage, endCursor),
  };
}

function userOwner(options: { hasNextPage?: boolean } = {}) {
  const events = eventConnections(options.hasNextPage, options.hasNextPage ? 'cursor-1' : null);
  return {
    __typename: 'User',
    id: 'U_octo',
    login: 'octo-user',
    name: 'Octo User',
    avatarUrl: 'https://avatars.example/octo-user.png',
    url: 'https://github.com/octo-user',
    contributionsCollection: {
      contributionCalendar: {
        totalContributions: 4,
        weeks: [{ contributionDays: [{ date: '2026-02-03', contributionCount: 4 }] }],
      },
      totalCommitContributions: 1,
      totalIssueContributions: 1,
      totalPullRequestContributions: 1,
      totalPullRequestReviewContributions: 1,
      restrictedContributionsCount: 7,
      ...events,
    },
    repositories: {
      totalCount: 1,
      pageInfo: { hasNextPage: false },
      nodes: [
        {
          name: 'wrapped',
          nameWithOwner: 'octo-user/wrapped',
          url: 'https://github.com/octo-user/wrapped',
          createdAt: '2026-01-01T00:00:00.000Z',
          pushedAt: '2026-02-03T12:00:00.000Z',
          isFork: false,
          visibility: 'PUBLIC',
          owner: { login: 'octo-user' },
          languages: {
            totalCount: 1,
            pageInfo: { hasNextPage: false },
            edges: [{ size: 123, node: { name: 'TypeScript', color: '#3178c6' } }],
          },
        },
      ],
    },
  };
}

function initialResponse(owner: object | null = userOwner()) {
  return {
    data: {
      repositoryOwner: owner,
      rateLimit: { cost: 1, remaining: 4999, resetAt: '2026-02-03T13:00:00.000Z' },
    },
  };
}

function eventPage(hasNextPage: boolean) {
  const events = eventConnections(hasNextPage, hasNextPage ? 'another-cursor' : null);
  return {
    data: {
      user: {
        contributionsCollection: {
          ...events,
        },
      },
      rateLimit: { cost: 1, remaining: 4998, resetAt: '2026-02-03T13:00:00.000Z' },
    },
  };
}

function commitRepositoriesResponse() {
  return {
    data: {
      user: {
        contributionsCollection: {
          commitContributionsByRepository: [{ contributions: { totalCount: 1 }, repository }],
        },
      },
    },
  };
}

/**
 * Routes the commit-repositories query to its own mock so the main mock sees
 * the user query and event pages in order, as before the split.
 */
function mockClient(...responses: object[]): {
  client: AxiosInstance;
  post: ReturnType<typeof vi.fn>;
  commitPost: ReturnType<typeof vi.fn>;
  branchPost: ReturnType<typeof vi.fn>;
} {
  const post = vi.fn();
  for (const response of responses) post.mockResolvedValueOnce({ data: response });
  const commitPost = vi.fn().mockResolvedValue({ data: commitRepositoriesResponse() });
  const branchPost = vi.fn().mockResolvedValue({
    data: { data: { repository0: { defaultBranchRef: { target: { history: { totalCount: 5 } } } } } },
  });
  const route = (url: string, body: { query: string }, config: unknown) => {
    if (body.query.includes('GitWrappedCommitRepositories')) return commitPost(url, body, config);
    if (body.query.includes('GitWrappedDefaultBranchCommits')) return branchPost(url, body, config);
    return post(url, body, config);
  };
  return { client: { post: route } as unknown as AxiosInstance, post, commitPost, branchPost };
}

const withheldCommitRepositories = {
  data: {
    data: { user: null },
    errors: [
      {
        type: 'FORBIDDEN',
        message: 'private-repository-name must not reach the log',
        path: ['user', 'contributionsCollection', 'commitContributionsByRepository'],
      },
    ],
  },
};

describe('GitHub GraphQL adapter', () => {
  it('fetches typed public data with username and date variables', async () => {
    const { client, post } = mockClient(initialResponse());
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.profile.login).toBe('octo-user');
    expect(result.contributionCalendar.days).toEqual([{ date: '2026-02-03', contributionCount: 4 }]);
    expect(result.contributionEventPagination.isComplete).toBe(true);
    expect(result.repositories[0]?.languages[0]?.bytes).toBe(123);
    expect(post).toHaveBeenCalledOnce();
    expect(post.mock.calls[0]?.[1]).toMatchObject({
      variables: { login: 'octo-user', from: window.from, to: window.to },
    });
    expect(post.mock.calls[0]?.[1].query).not.toContain('octo-user');
  });

  it('rejects malformed usernames before calling GitHub', async () => {
    const { client, post } = mockClient();
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    await expect(adapter.fetchUser('invalid username', window)).rejects.toMatchObject({
      code: 'INVALID_USERNAME',
    });
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown owner', null, 'NOT_FOUND'],
    ['organization', { __typename: 'Organization' }, 'UNSUPPORTED_ACCOUNT_TYPE'],
  ])('returns a typed error for %s', async (_label, owner, code) => {
    const { client } = mockClient(initialResponse(owner));
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    await expect(adapter.fetchUser('octo-user', window)).rejects.toMatchObject({ code });
  });

  it('normalizes HTTP 200 GraphQL errors without preserving upstream text', async () => {
    const { client } = mockClient({ errors: [{ message: 'token-sensitive upstream response' }] });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    await expect(adapter.fetchUser('octo-user', window)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('keeps the data when GitHub cannot resolve some contribution nodes', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const owner = userOwner();
    owner.contributionsCollection.pullRequestContributions.nodes.push(null as never);
    const { client } = mockClient({
      ...initialResponse(owner),
      errors: [
        {
          type: 'FORBIDDEN',
          message: 'private-repository-name must not reach the log',
          path: ['repositoryOwner', 'contributionsCollection', 'pullRequestContributions', 'nodes', 1],
        },
      ],
    });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.contributionEvents).toHaveLength(3);
    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('partial-data-kept');
    expect(logged).toContain('FORBIDDEN');
    expect(logged).not.toContain('private-repository-name');
    warn.mockRestore();
  });

  it('counts default-branch commits when GitHub withholds commit repositories', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client, commitPost, branchPost } = mockClient(initialResponse());
    commitPost.mockResolvedValueOnce(withheldCommitRepositories);
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.profile.login).toBe('octo-user');
    expect(result.commitRepositoriesAvailable).toBe(true);
    expect(result.commitContributionsByRepository).toEqual([
      {
        repository: {
          nameWithOwner: 'octo-user/wrapped',
          url: 'https://github.com/octo-user/wrapped',
          ownerLogin: 'octo-user',
        },
        contributions: 5,
      },
    ]);
    const [, body] = branchPost.mock.calls[0] as [string, { query: string; variables: Record<string, string> }];
    expect(body.variables).toMatchObject({ authorId: 'U_octo', owner0: 'octo-user', name0: 'wrapped', from: window.from });
    expect(body.query).not.toContain('octo-user');
    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('section-dropped');
    expect(logged).toContain('commitContributionsByRepository');
    expect(logged).not.toContain('private-repository-name');
    warn.mockRestore();
  });

  it('marks commit repositories unavailable when the fallback fails too', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client, commitPost, branchPost } = mockClient(initialResponse());
    commitPost.mockResolvedValueOnce(withheldCommitRepositories);
    branchPost.mockReset().mockRejectedValue({ isAxiosError: true, code: 'ECONNABORTED' });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.commitContributionsByRepository).toEqual([]);
    expect(result.commitRepositoriesAvailable).toBe(false);
    expect(result.contributionEvents).toHaveLength(3);
    warn.mockRestore();
  });

  it('reads the private contribution count', async () => {
    const { client } = mockClient(initialResponse());
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.contributionTotals.restricted).toBe(7);
  });

  it('keeps commit repositories when GitHub returns them', async () => {
    const { client } = mockClient(initialResponse());
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.commitContributionsByRepository).toEqual([
      {
        repository: {
          nameWithOwner: 'octo-user/wrapped',
          url: 'https://github.com/octo-user/wrapped',
          ownerLogin: 'octo-user',
        },
        contributions: 1,
      },
    ]);
  });

  it('reports the account as unavailable, not missing, when the owner is null beside errors', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client } = mockClient({
      ...initialResponse(null),
      errors: [{ type: 'FORBIDDEN', message: 'upstream text', path: ['repositoryOwner'] }],
    });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    await expect(adapter.fetchUser('octo-user', window)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    warn.mockRestore();
  });

  it('reports a GraphQL rate limit even when GitHub returns no data', async () => {
    const { client } = mockClient({ data: null, errors: [{ type: 'RATE_LIMITED', message: 'limit' }] });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    await expect(adapter.fetchUser('octo-user', window)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('maps HTTP rate limits and timeouts to safe errors', async () => {
    const ratePost = vi.fn().mockRejectedValue({
      isAxiosError: true,
      response: { status: 429, headers: {} },
    });
    const timeoutPost = vi.fn().mockRejectedValue({ isAxiosError: true, code: 'ECONNABORTED' });
    const rateLimited = createGitHubGraphqlAdapter({
      httpClient: { post: ratePost } as unknown as AxiosInstance,
      getToken: () => 'test-token',
    });
    const timedOut = createGitHubGraphqlAdapter({
      httpClient: { post: timeoutPost } as unknown as AxiosInstance,
      getToken: () => 'test-token',
    });

    await expect(rateLimited.fetchUser('octo-user', window)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    });
    await expect(timedOut.fetchUser('octo-user', window)).rejects.toMatchObject({
      code: 'UNAVAILABLE',
    });
  });

  it('marks timestamp events complete after bounded follow-up pagination', async () => {
    const { client, post } = mockClient(initialResponse(userOwner({ hasNextPage: true })), eventPage(false));
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.contributionEventPagination).toMatchObject({ isComplete: true, pagesFetched: 2 });
    expect(result.contributionEvents).toHaveLength(6);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('skips follow-up pages when a connection holds more events than the cap can fetch', async () => {
    const owner = userOwner({ hasNextPage: true });
    owner.contributionsCollection.pullRequestContributions.totalCount = GITHUB_EVENT_PAGE_CAP * 100 + 1;
    const { client, post } = mockClient(initialResponse(owner));
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(post).toHaveBeenCalledOnce();
    expect(result.contributionEventPagination).toMatchObject({ isComplete: false, pagesFetched: 1 });
  });

  it('reads null language data as an empty sample instead of failing the user', async () => {
    const owner = userOwner();
    const [first] = owner.repositories.nodes;
    owner.repositories.nodes = [
      { ...first, languages: null },
      { ...first, nameWithOwner: 'octo-user/other', languages: { ...first.languages, edges: [null] } },
    ] as never;
    const { client } = mockClient(initialResponse(owner));
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.repositories.map((repository) => repository.languages)).toEqual([[], []]);
  });

  it('keeps the report when the commit-repositories query times out', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client, commitPost } = mockClient(initialResponse());
    commitPost.mockReset().mockRejectedValue({ isAxiosError: true, code: 'ECONNABORTED' });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    // The default-branch fallback fills in the ranking.
    expect(result.commitContributionsByRepository.map((item) => item.contributions)).toEqual([5]);
    warn.mockRestore();
  });

  it('stops paging when a follow-up page returns no user', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client } = mockClient(initialResponse(userOwner({ hasNextPage: true })), {
      data: { user: null, rateLimit: { cost: 1, remaining: 4998, resetAt: '2026-02-03T13:00:00.000Z' } },
    });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.contributionEventPagination).toMatchObject({ isComplete: false, pagesFetched: 1 });
    warn.mockRestore();
  });

  it('keeps the report when a follow-up page times out', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { client, post } = mockClient(initialResponse(userOwner({ hasNextPage: true })));
    post.mockRejectedValueOnce({ isAxiosError: true, code: 'ECONNABORTED' });
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.profile.login).toBe('octo-user');
    expect(result.contributionEventPagination).toMatchObject({ isComplete: false, pagesFetched: 1 });
    expect(warn.mock.calls.flat().join(' ')).toContain('section-dropped');
    warn.mockRestore();
  });

  it('marks timestamp metrics incomplete when the pagination safety cap is reached', async () => {
    const pages = Array.from({ length: GITHUB_EVENT_PAGE_CAP }, () => eventPage(true));
    const { client, post } = mockClient(initialResponse(userOwner({ hasNextPage: true })), ...pages);
    const adapter = createGitHubGraphqlAdapter({ httpClient: client, getToken: () => 'test-token' });

    const result = await adapter.fetchUser('octo-user', window);

    expect(result.contributionEventPagination).toMatchObject({
      isComplete: false,
      pagesFetched: GITHUB_EVENT_PAGE_CAP,
      connections: { issues: false, pullRequests: false, pullRequestReviews: false },
    });
    expect(post).toHaveBeenCalledTimes(GITHUB_EVENT_PAGE_CAP);
  });

  it('never serializes authorization details in adapter errors', async () => {
    const token = 'test-token-that-must-not-leak';
    const post = vi.fn().mockRejectedValue({
      isAxiosError: true,
      code: 'ECONNABORTED',
      config: { headers: { Authorization: `Bearer ${token}` } },
    });
    const adapter = createGitHubGraphqlAdapter({
      httpClient: { post } as unknown as AxiosInstance,
      getToken: () => token,
    });

    try {
      await adapter.fetchUser('octo-user', window);
      throw new Error('Expected fetchUser to reject');
    } catch (error) {
      expect(isGitHubAdapterErrorCode(error, 'UNAVAILABLE')).toBe(true);
      expect(JSON.stringify(error)).not.toContain(token);
      expect(String(error)).not.toContain(token);
    }
  });
});
