import { describe, expect, it } from 'vitest';

import { buildWrappedFixture } from '../tests/fixtures/index.js';
import { buildFinaleCardModel } from './finaleCardModel.js';

describe('buildFinaleCardModel', () => {
  it('is deterministic from the normalized response', () => {
    const data = buildWrappedFixture();

    expect(buildFinaleCardModel(data)).toEqual(buildFinaleCardModel(data));
  });

  it('falls back to the login when display name is missing', () => {
    const data = buildWrappedFixture({ profile: { ...buildWrappedFixture().profile, displayName: null } });

    expect(buildFinaleCardModel(data).displayName).toBe('atlas-coder');
  });

  it('carries at most the earned badge labels', () => {
    const data = buildWrappedFixture({
      badges: [{ id: 'ship-it', label: 'Ship It', evidence: ['12 merged pull requests'] }],
    });

    expect(buildFinaleCardModel(data).badgeLabels).toEqual(['Ship It']);
  });

  it('carries the year shape, streak and language mix the card draws', () => {
    const model = buildFinaleCardModel(buildWrappedFixture());

    expect(model.weeklyContributions.reduce((sum, week) => sum + week, 0)).toBe(12);
    expect(model.longestStreakDays).toBe(2);
    expect(model.languages).toEqual([
      { name: 'TypeScript', percentage: 75, color: '#3178c6' },
      { name: 'CSS', percentage: 25, color: '#663399' },
    ]);
  });

  it('replaces an unusable language colour instead of passing it into the markup', () => {
    const fixture = buildWrappedFixture();
    const model = buildFinaleCardModel({
      ...fixture,
      languages: {
        available: true,
        values: [{ rank: 1, name: 'Zig', bytes: 1, percentage: 100, color: '"/><script>' }],
        repositorySample: { examined: 1, totalPublic: 1, isComplete: true },
      },
    });

    expect(model.languages[0].color).toMatch(/^#[0-9a-f]{6}$/);
  });
});
