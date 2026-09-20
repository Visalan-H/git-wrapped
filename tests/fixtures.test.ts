import { describe, expect, it } from 'vitest';

import { publicApiErrorSchema, wrappedResponseV1Schema } from '../shared/contracts';
import {
  buildGitHubUserResponse,
  buildWrappedFixture,
  calendarEntry,
  graphqlFixtures,
  monthlyActivity,
  normalizedFixtures,
  publicApiErrorFixtures,
  rateLimit,
  timestamp,
} from './fixtures';

describe('fixtures', () => {
  it('parses every normalized scenario with the public runtime schema', () => {
    for (const [name, fixture] of Object.entries(normalizedFixtures)) {
      expect(wrappedResponseV1Schema.safeParse(fixture), name).toMatchObject({ success: true });
    }
  });

  it('parses every sanitized public API error fixture', () => {
    for (const [name, fixture] of Object.entries(publicApiErrorFixtures)) {
      expect(publicApiErrorSchema.safeParse(fixture), name).toMatchObject({ success: true });
    }
  });

  it('builds deterministic UTC calendar entries and timestamps', () => {
    expect(calendarEntry('2026-01-04', 7)).toEqual({ date: '2026-01-04', count: 7, weekday: 0 });
    expect(timestamp('2026-01-04', 5, 6, 7)).toBe('2026-01-04T05:06:07Z');
    expect(monthlyActivity([3, 2])).toEqual([
      { month: 1, count: 3 },
      { month: 2, count: 2 },
      ...Array.from({ length: 10 }, (_, index) => ({ month: index + 3, count: 0 })),
    ]);
    expect(rateLimit()).toEqual(rateLimit());
  });

  it('allows focused fixture changes without mutating other builder results', () => {
    const custom = buildWrappedFixture({ calendar: [calendarEntry('2026-08-12', 99)] });
    const repeated = buildGitHubUserResponse({ login: 'invented-account' });

    expect(custom.calendar).toEqual([calendarEntry('2026-08-12', 99)]);
    expect(buildWrappedFixture().calendar).toEqual([
      calendarEntry('2026-01-05', 8),
      calendarEntry('2026-01-06', 4),
    ]);
    expect(repeated).toEqual(buildGitHubUserResponse({ login: 'invented-account' }));
  });

  it('covers account responses, pagination metadata, and GraphQL errors', () => {
    expect(graphqlFixtures.organizationGraphqlFixture.data.repositoryOwner.__typename).toBe('Organization');
    expect(graphqlFixtures.botUserGraphqlFixture.data.repositoryOwner.isBot).toBe(true);
    expect(graphqlFixtures.unknownAccountGraphqlFixture.data.repositoryOwner).toBeNull();
    expect(graphqlFixtures.highVolumePaginatedGraphqlFixture.data.repositoryOwner.issueContributions.pageInfo).toEqual({
      hasNextPage: true,
      endCursor: 'safety-cap-cursor',
    });
    expect(graphqlFixtures.highVolumePaginatedGraphqlFixture.data.rateLimit).toEqual(rateLimit());
    expect(graphqlFixtures.graphqlRateLimitErrorFixture.errors[0]?.type).toBe('RATE_LIMITED');
    expect(graphqlFixtures.graphqlGenericErrorFixture.errors[0]?.type).toBe('INTERNAL');
  });

  it('keeps fixture data invented and credential-free', () => {
    const serialized = JSON.stringify({ graphqlFixtures, normalizedFixtures, publicApiErrorFixtures });

    expect(serialized).not.toMatch(/(gh[opsu]_[A-Za-z0-9]+|authorization|bearer\s)/i);
    expect(serialized).toContain('example.test');
  });
});
