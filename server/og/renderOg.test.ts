// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { buildFinaleCardModel } from '../../shared/finaleCardModel.js';
import { buildWrappedFixtureForToday } from '../../tests/fixtures/index.js';
import { renderUserOgPng } from './renderOg.js';

describe('renderUserOgPng', () => {
  it('renders a year in progress with its unstarted weeks and months', async () => {
    const model = buildFinaleCardModel(buildWrappedFixtureForToday('2026-11-30'));

    expect(model.reportingLabel).toBe('Jan 1 to Nov 29');
    expect(model.futureMonths.filter(Boolean)).toHaveLength(1);
    expect(model.futureWeeks.filter(Boolean)).toHaveLength(4);

    const png = await renderUserOgPng(model, null);

    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });
});
