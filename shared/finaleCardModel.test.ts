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

  it('carries the streak and language mix the card prints', () => {
    const model = buildFinaleCardModel(buildWrappedFixture());

    expect(model.longestStreakDays).toBe(2);
    expect(model.languages).toEqual([
      { name: 'TypeScript', percentage: 75 },
      { name: 'CSS', percentage: 25 },
    ]);
  });
});
