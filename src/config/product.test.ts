import { describe, expect, it } from 'vitest';
import { REPORTING_YEAR } from '../../shared/constants.js';
import { productConfig } from './product.js';
import { thresholds } from './thresholds.js';

describe('central product configuration', () => {
  it('centralizes the working product identity and reporting year', () => {
    expect(productConfig).toMatchObject({
      name: 'Git Wrapped',
      reportingYear: REPORTING_YEAR,
      socialCard: { width: 1080, height: 1350 },
    });
  });

  it('resolves the canonical base URL without a hardcoded domain', () => {
    expect(productConfig.canonicalBaseUrl).not.toMatch(/example/);
  });

  it('defines provisional thresholds in one typed configuration object', () => {
    expect(thresholds.archetypes.weekendWarrior.minimumShare).toBe(0.35);
    expect(thresholds.archetypes.polyglot.minimumLanguageShare).toBe(0.05);
  });
});
