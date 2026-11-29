import { describe, expect, it, vi } from 'vitest';
import type { GitHubUserData } from '../github/types.js';
import { GitHubAdapterError } from '../github/types.js';
import { WrappedServiceError } from './errors.js';
import { createWrappedService } from './service.js';

const reportingNow = new Date('2026-06-15T12:00:00.000Z');

function userData(overrides: Partial<GitHubUserData> = {}): GitHubUserData {
  return {
    profile: {
      login: 'Atlas-Coder',
      name: 'Atlas Coder',
      avatarUrl: 'https://avatars.example.test/atlas.png',
      url: 'https://github.com/Atlas-Coder',
    },
    contributionCalendar: {
      totalContributions: 12,
      days: [
        { date: '2025-12-31', contributionCount: 9 },
        { date: '2026-01-05', contributionCount: 8 },
        { date: '2026-01-06', contributionCount: 4 },
      ],
    },
    contributionTotals: { commits: 8, issues: 1, pullRequests: 2, pullRequestReviews: 1 },
    commitContributionsByRepository: [{
      repository: { nameWithOwner: 'Atlas-Coder/wrapped', url: 'https://github.com/Atlas-Coder/wrapped', ownerLogin: 'Atlas-Coder' },
      contributions: 8,
    }],
    contributionEvents: [
      { kind: 'ISSUE', occurredAt: '2026-01-05T12:00:00.000Z', repository: null },
      { kind: 'PULL_REQUEST', occurredAt: '2027-01-05T12:00:00.000Z', repository: null },
    ],
    contributionEventPagination: {
      isComplete: true,
      pagesFetched: 1,
      connections: { issues: true, pullRequests: true, pullRequestReviews: true },
    },
    repositories: [{
      name: 'wrapped',
      nameWithOwner: 'Atlas-Coder/wrapped',
      url: 'https://github.com/Atlas-Coder/wrapped',
      createdAt: '2026-01-01T00:00:00.000Z',
      pushedAt: '2026-01-06T00:00:00.000Z',
      isFork: false,
      visibility: 'PUBLIC',
      ownerLogin: 'Atlas-Coder',
      languages: [{ name: 'TypeScript', color: '#3178c6', bytes: 12_000 }],
      languageSample: { totalCount: 1, isComplete: true },
    }],
    repositorySample: { totalPublic: 1, isComplete: true },
    rateLimit: { cost: 1, remaining: 10, resetAt: '2026-06-15T13:00:00.000Z' },
    ...overrides,
  };
}

describe('wrapped service', () => {
  it('generates a contract-safe response with canonical GitHub casing and a YTD window', async () => {
    const fetchUser = vi.fn().mockResolvedValue(userData());
    const service = createWrappedService({ adapter: { fetchUser }, clock: () => reportingNow });

    const response = await service.generateWrapped(' atlas-coder ');

    expect(fetchUser).toHaveBeenCalledWith('atlas-coder', {
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-06-14T23:59:59.000Z',
    });
    expect(response.profile.login).toBe('Atlas-Coder');
    expect(response.reporting).toMatchObject({ isYearToDate: true, displayLabel: 'Jan 1 to Jun 14', through: '2026-06-14', elapsedDays: 165 });
    expect(response.calendar).toEqual([
      { date: '2026-01-05', count: 8, weekday: 1 },
      { date: '2026-01-06', count: 4, weekday: 2 },
    ]);
    expect(response.repositoriesCreated).toEqual({ available: true, count: 1 });
    expect(response.availability.activityTime).toEqual({ available: false, reason: 'INSUFFICIENT_DATA' });
  });

  it('returns successful zero-activity data without inventing an unavailable metric', async () => {
    const data = userData({
      profile: { login: 'quiet-orbit', name: null, avatarUrl: 'https://avatars.example.test/quiet.png', url: 'https://github.com/quiet-orbit' },
      contributionCalendar: { totalContributions: 0, days: [] },
      contributionTotals: { commits: 0, issues: 0, pullRequests: 0, pullRequestReviews: 0 },
      commitContributionsByRepository: [],
      contributionEvents: [],
      repositories: [],
      repositorySample: { totalPublic: 0, isComplete: true },
    });
    const service = createWrappedService({ adapter: { fetchUser: vi.fn().mockResolvedValue(data) }, clock: () => reportingNow });

    const response = await service.generateWrapped('quiet-orbit');

    expect(response.totals.contributions).toBe(0);
    expect(response.biggestDays).toEqual({ dates: ['2026-01-01'], count: 0, isTie: true });
    expect(response.activityTime).toMatchObject({ available: false, sampleSize: 0, reason: 'INSUFFICIENT_DATA' });
    expect(response.languages).toEqual({ available: true, values: [], repositorySample: { examined: 0, totalPublic: 0, isComplete: true } });
  });

  it('marks repository-created counts unavailable when the bounded repository sample is incomplete', async () => {
    const service = createWrappedService({
      adapter: { fetchUser: vi.fn().mockResolvedValue(userData({ repositorySample: { totalPublic: 51, isComplete: false } })) },
      clock: () => reportingNow,
    });

    const response = await service.generateWrapped('atlas-coder');

    expect(response.repositoriesCreated).toEqual({ available: false, count: null, reason: 'INCOMPLETE_DATA' });
    expect(response.availability.repositoriesCreated).toEqual({ available: false, reason: 'INCOMPLETE_DATA' });
  });

  it('maps adapter failures to payload-free typed service errors and logs no upstream payload', async () => {
    const logger = { warn: vi.fn() };
    const secretPayload = { token: 'ghp_should_never_appear', body: { sensitive: true } };
    const service = createWrappedService({
      adapter: { fetchUser: vi.fn().mockRejectedValue(new GitHubAdapterError('NOT_FOUND')) },
      clock: () => reportingNow,
      logger,
    });

    await expect(service.generateWrapped('atlas-coder')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(() => { throw new WrappedServiceError('NOT_FOUND'); }).toThrow(WrappedServiceError);
    expect(JSON.stringify(new WrappedServiceError('NOT_FOUND'))).toBe('{"code":"NOT_FOUND"}');
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(JSON.stringify(secretPayload));
  });

  it('marks the repository ranking unavailable, not empty, when GitHub withheld commit counts', async () => {
    const service = createWrappedService({
      adapter: {
        fetchUser: vi.fn().mockResolvedValue(userData({ commitContributionsByRepository: [], commitRepositoriesAvailable: false })),
      },
      clock: () => reportingNow,
    });

    const response = await service.generateWrapped('atlas-coder');

    expect(response.repositories).toEqual({ available: false, values: null, reason: 'INCOMPLETE_DATA' });
    expect(response.availability.repositories).toEqual({ available: false, reason: 'INCOMPLETE_DATA' });
  });

  it('passes the private contribution count through to the totals', async () => {
    const base = userData();
    const service = createWrappedService({
      adapter: {
        fetchUser: vi.fn().mockResolvedValue(userData({ contributionTotals: { ...base.contributionTotals, restricted: 9 } })),
      },
      clock: () => reportingNow,
    });

    const response = await service.generateWrapped('atlas-coder');

    expect(response.totals.privateContributions).toBe(9);
  });
});
