import { describe, expect, it } from 'vitest';
import { filterGitHubDataToWindow, toRepositoryContributions } from './normalize.js';
import type { GitHubUserData } from './types.js';

const window = { from: '2026-01-01T00:00:00.000Z', to: '2026-12-31T23:59:59.000Z' };

const data: GitHubUserData = {
  profile: { login: 'octo', name: null, avatarUrl: 'https://avatars.example.test/octo.png', url: 'https://github.com/octo' },
  contributionCalendar: { totalContributions: 1, days: [{ date: '2025-12-31', contributionCount: 2 }, { date: '2026-01-01', contributionCount: 1 }] },
  contributionTotals: { commits: 1, issues: 0, pullRequests: 0, pullRequestReviews: 0 },
  commitContributionsByRepository: [{ repository: { nameWithOwner: 'octo/project', url: 'https://github.com/octo/project', ownerLogin: 'octo' }, contributions: 1 }],
  contributionEvents: [
    { kind: 'ISSUE', occurredAt: '2025-12-31T23:59:59.000Z', repository: null },
    { kind: 'ISSUE', occurredAt: '2026-01-01T00:00:00.000Z', repository: null },
  ],
  contributionEventPagination: { isComplete: true, pagesFetched: 1, connections: { issues: true, pullRequests: true, pullRequestReviews: true } },
  repositories: [{
    name: 'project', nameWithOwner: 'octo/project', url: 'https://github.com/octo/project', createdAt: '2026-01-01T00:00:00.000Z', pushedAt: null,
    isFork: false, visibility: 'PUBLIC', ownerLogin: 'octo', languages: [], languageSample: { totalCount: 0, isComplete: true },
  }],
  repositorySample: { totalPublic: 1, isComplete: true },
  rateLimit: { cost: 1, remaining: 1, resetAt: '2026-01-01T01:00:00.000Z' },
};

describe('GitHub normalization', () => {
  it('defensively filters calendar and timestamped contribution records to the reporting window', () => {
    const filtered = filterGitHubDataToWindow(data, window);

    expect(filtered.contributionCalendar.days).toEqual([{ date: '2026-01-01', contributionCount: 1 }]);
    expect(filtered.contributionEvents).toEqual([data.contributionEvents[1]]);
  });

  it('joins commit groups only to fetched public repository metadata', () => {
    expect(toRepositoryContributions(data)).toEqual([expect.objectContaining({ name: 'project', commitContributions: 1 })]);
    expect(toRepositoryContributions({ ...data, repositories: [] })).toEqual([]);
  });
});
