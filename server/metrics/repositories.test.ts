import { describe, expect, it } from 'vitest';
import { countRepositoriesCreated, rankTopRepositories, type RepositoryContribution } from './repositories.js';

const repository = (overrides: Partial<RepositoryContribution> = {}): RepositoryContribution => ({
  owner: 'octo-user',
  name: 'project',
  githubUrl: 'https://github.com/octo-user/project',
  isPrivate: false,
  isFork: false,
  createdAt: '2026-06-01T00:00:00.000Z',
  commitContributions: 1,
  ...overrides,
});

describe('repository metrics', () => {
  it('ranks in-window commit contributions with stable display-only ties', () => {
    const ranked = rankTopRepositories([
      repository({ name: 'zeta', githubUrl: 'https://github.com/octo-user/zeta', commitContributions: 12 }),
      repository({ name: 'alpha', githubUrl: 'https://github.com/octo-user/alpha', commitContributions: 12 }),
      repository({ name: 'third', githubUrl: 'https://github.com/octo-user/third', commitContributions: 4 }),
      repository({ name: 'fourth', githubUrl: 'https://github.com/octo-user/fourth', commitContributions: 3 }),
    ]);

    expect(ranked).toEqual([
      expect.objectContaining({ rank: 1, name: 'alpha', commitContributions: 12 }),
      expect.objectContaining({ rank: 2, name: 'zeta', commitContributions: 12 }),
      expect.objectContaining({ rank: 3, name: 'third', commitContributions: 4 }),
    ]);
  });

  it('excludes private, forked, and unowned repositories', () => {
    expect(rankTopRepositories([
      repository({ name: 'public', commitContributions: 1 }),
      repository({ name: 'private', isPrivate: true, commitContributions: 100 }),
      repository({ name: 'fork', isFork: true, commitContributions: 100 }),
      repository({ name: 'external', isOwnedByViewer: false, commitContributions: 100 }),
    ])).toHaveLength(1);
  });

  it('counts only public owned non-forks created inside inclusive reporting bounds', () => {
    expect(countRepositoriesCreated([
      repository({ createdAt: '2025-12-31T23:59:59.999Z' }),
      repository({ createdAt: '2026-01-01T00:00:00.000Z' }),
      repository({ createdAt: '2026-12-31T23:59:59.000Z' }),
      repository({ createdAt: '2027-01-01T00:00:00.000Z' }),
      repository({ name: 'fork', isFork: true, createdAt: '2026-06-01T00:00:00.000Z' }),
      repository({ name: 'private', isPrivate: true, createdAt: '2026-06-01T00:00:00.000Z' }),
    ], '2026-01-01T00:00:00.000Z', '2026-12-31T23:59:59.000Z')).toBe(2);
  });
});
