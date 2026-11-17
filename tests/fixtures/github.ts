import { calendarEntry, pageInfo, rateLimit, timestamp } from './builders.js';

type ContributionDay = ReturnType<typeof calendarEntry>;

export interface GitHubFixtureOptions {
  login?: string;
  name?: string | null;
  calendar?: ContributionDay[];
  eventTimestamps?: string[];
  hasNextPage?: boolean;
  endCursor?: string | null;
  isBot?: boolean;
}

function eventNodes(timestamps: readonly string[], owner = 'atlas-coder') {
  return timestamps.map((occurredAt, index) => ({
    occurredAt,
    repository: {
      name: `fixture-repo-${index + 1}`,
      owner: { login: owner },
    },
  }));
}

/** A sanitized GitHub GraphQL response for an individual public account. */
export function buildGitHubUserResponse(options: GitHubFixtureOptions = {}) {
  const login = options.login ?? 'atlas-coder';
  const calendar = options.calendar ?? [calendarEntry('2026-01-05', 8), calendarEntry('2026-01-06', 4)];
  const eventTimestamps = options.eventTimestamps ?? [timestamp('2026-01-05', 22), timestamp('2026-01-06', 22)];
  const hasNextPage = options.hasNextPage ?? false;
  const endCursor = options.endCursor ?? (hasNextPage ? 'fixture-cursor-1' : null);

  return {
    data: {
      repositoryOwner: {
        __typename: 'User' as const,
        login,
        name: options.name ?? 'Atlas Coder',
        avatarUrl: `https://avatars.example.test/${login}.png`,
        url: `https://github.com/${login}`,
        isBot: options.isBot ?? false,
        contributionsCollection: {
          contributionCalendar: {
            totalContributions: calendar.reduce((total, day) => total + day.count, 0),
            weeks: [{ contributionDays: calendar.map(({ date, count }) => ({ date, contributionCount: count })) }],
          },
          totalCommitContributions: 28,
          totalIssueContributions: 4,
          totalPullRequestContributions: 6,
          totalPullRequestReviewContributions: 4,
          commitContributionsByRepository: [
            {
              contributions: { totalCount: 16 },
              repository: { name: 'signal-lantern', url: `https://github.com/${login}/signal-lantern`, owner: { login } },
            },
          ],
        },
        issueContributions: { nodes: eventNodes(eventTimestamps), pageInfo: pageInfo(hasNextPage, endCursor) },
        pullRequestContributions: { nodes: eventNodes(eventTimestamps), pageInfo: pageInfo(hasNextPage, endCursor) },
        pullRequestReviewContributions: { nodes: eventNodes(eventTimestamps), pageInfo: pageInfo(hasNextPage, endCursor) },
        repositories: {
          nodes: [
            {
              name: 'signal-lantern',
              url: `https://github.com/${login}/signal-lantern`,
              createdAt: '2026-01-05T12:00:00Z',
              pushedAt: '2026-05-01T12:00:00Z',
              isFork: false,
              isPrivate: false,
              visibility: 'PUBLIC',
              languages: {
                edges: [
                  { size: 12_000, node: { name: 'TypeScript', color: '#3178c6' } },
                  { size: 4_000, node: { name: 'CSS', color: '#663399' } },
                ],
                pageInfo: pageInfo(),
              },
            },
          ],
          pageInfo: pageInfo(),
        },
      },
      rateLimit: rateLimit(),
    },
  };
}

export const typicalUserGraphqlFixture = buildGitHubUserResponse();
export const noActivityGraphqlFixture = buildGitHubUserResponse({ login: 'quiet-orbit', name: null, calendar: [], eventTimestamps: [] });
export const highVolumePaginatedGraphqlFixture = buildGitHubUserResponse({ login: 'comet-forge', hasNextPage: true, endCursor: 'safety-cap-cursor' });
export const tiedActivityGraphqlFixture = buildGitHubUserResponse({
  login: 'tied-tide',
  calendar: [calendarEntry('2026-02-02', 10), calendarEntry('2026-02-04', 10)],
});
export const boundaryStreakGraphqlFixture = buildGitHubUserResponse({
  login: 'boundary-beacon',
  calendar: [calendarEntry('2025-12-31', 3), calendarEntry('2026-01-01', 4), calendarEntry('2026-01-02', 5)],
});
export const lateUtcEventsGraphqlFixture = buildGitHubUserResponse({
  login: 'midnight-pixel',
  eventTimestamps: Array.from({ length: 5 }, (_, index) => timestamp('2026-04-10', 22 + (index % 2))),
});
export const earlyUtcEventsGraphqlFixture = buildGitHubUserResponse({
  login: 'dawn-compiler',
  eventTimestamps: Array.from({ length: 5 }, (_, index) => timestamp('2026-04-10', 5 + (index % 2))),
});
export const weekendWarriorGraphqlFixture = buildGitHubUserResponse({
  login: 'saturday-sailor',
  calendar: [calendarEntry('2026-05-02', 24), calendarEntry('2026-05-03', 20), calendarEntry('2026-05-04', 8)],
});
export const consistencyChampionGraphqlFixture = buildGitHubUserResponse({
  login: 'steady-signal',
  calendar: Array.from({ length: 30 }, (_, index) => calendarEntry(`2026-06-${String(index + 1).padStart(2, '0')}`, 1)),
});
export const openSourceContributorGraphqlFixture = buildGitHubUserResponse({ login: 'public-patch' });
export const defaultBuilderGraphqlFixture = buildGitHubUserResponse({ login: 'workshop-wren' });
export const polyglotGraphqlFixture = buildGitHubUserResponse({ login: 'spectrum-studio' });
export const missingLanguageMetadataGraphqlFixture = {
  ...buildGitHubUserResponse({ login: 'unknown-ink' }),
  data: {
    ...buildGitHubUserResponse({ login: 'unknown-ink' }).data,
    repositoryOwner: {
      ...buildGitHubUserResponse({ login: 'unknown-ink' }).data.repositoryOwner,
      repositories: {
        ...buildGitHubUserResponse({ login: 'unknown-ink' }).data.repositoryOwner.repositories,
        nodes: [{
          ...buildGitHubUserResponse({ login: 'unknown-ink' }).data.repositoryOwner.repositories.nodes[0],
          languages: { edges: [{ size: 9_000, node: { name: 'MysteryLang', color: null } }], pageInfo: pageInfo() },
        }],
      },
    },
  },
};

export const fewRepositoriesGraphqlFixture = {
  ...buildGitHubUserResponse({ login: 'small-shelf' }),
  data: {
    ...buildGitHubUserResponse({ login: 'small-shelf' }).data,
    repositoryOwner: {
      ...buildGitHubUserResponse({ login: 'small-shelf' }).data.repositoryOwner,
      repositories: {
        ...buildGitHubUserResponse({ login: 'small-shelf' }).data.repositoryOwner.repositories,
        nodes: buildGitHubUserResponse({ login: 'small-shelf' }).data.repositoryOwner.repositories.nodes.slice(0, 1),
      },
    },
  },
};

export const organizationGraphqlFixture = { data: { repositoryOwner: { __typename: 'Organization' as const, login: 'fixture-foundry' }, rateLimit: rateLimit() } };
export const botUserGraphqlFixture = buildGitHubUserResponse({ login: 'fixture-bot', isBot: true });
export const unknownAccountGraphqlFixture = { data: { repositoryOwner: null, rateLimit: rateLimit() } };
export const graphqlRateLimitErrorFixture = {
  data: null,
  errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded for fixture request.' }],
};
export const graphqlGenericErrorFixture = {
  data: null,
  errors: [{ type: 'INTERNAL', message: 'Fixture GraphQL operation failed.' }],
};

export const graphqlFixtures = {
  typicalUserGraphqlFixture,
  noActivityGraphqlFixture,
  highVolumePaginatedGraphqlFixture,
  tiedActivityGraphqlFixture,
  boundaryStreakGraphqlFixture,
  lateUtcEventsGraphqlFixture,
  earlyUtcEventsGraphqlFixture,
  weekendWarriorGraphqlFixture,
  consistencyChampionGraphqlFixture,
  openSourceContributorGraphqlFixture,
  defaultBuilderGraphqlFixture,
  polyglotGraphqlFixture,
  missingLanguageMetadataGraphqlFixture,
  fewRepositoriesGraphqlFixture,
  organizationGraphqlFixture,
  botUserGraphqlFixture,
  unknownAccountGraphqlFixture,
  graphqlRateLimitErrorFixture,
  graphqlGenericErrorFixture,
} as const;
