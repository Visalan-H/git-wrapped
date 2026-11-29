import { describe, expect, it } from 'vitest';

import { buildFinaleCardModel } from '../../shared/finaleCardModel.js';
import { buildWrappedFixture } from '../../tests/fixtures/index.js';
import { renderFinaleCardSvg } from './renderCard.js';

describe('renderFinaleCardSvg', () => {
  it('renders a well-formed SVG at the configured card dimensions', () => {
    const svg = renderFinaleCardSvg(buildFinaleCardModel(buildWrappedFixture()));

    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1080" height="1350"/);
    expect(svg.trim().endsWith('</svg>')).toBe(true);
  });

  it('includes the headline total and archetype as text content', () => {
    const svg = renderFinaleCardSvg(buildFinaleCardModel(buildWrappedFixture()));

    expect(svg).toContain('>42<');
    expect(svg).toContain('The Builder');
    expect(svg).toContain('Atlas Coder');
    expect(svg).toContain('public contributions in 2026');
  });

  it('shows an initials fallback instead of an <image> when the avatar URL is empty', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), avatarUrl: '' };
    const svg = renderFinaleCardSvg(model);

    expect(svg).not.toContain('<image');
    expect(svg).toContain('>A<');
  });

  it('renders with zero badges and with two badges', () => {
    const base = buildFinaleCardModel(buildWrappedFixture({ badges: [] }));
    expect(renderFinaleCardSvg(base)).not.toContain('Ship It');

    const withBadges = renderFinaleCardSvg({ ...base, badgeLabels: ['Ship It', 'Polyglot'] });
    expect(withBadges).toContain('Ship It');
    expect(withBadges).toContain('Polyglot');
  });

  it('draws the year as a column of cells per calendar week, with one lime peak', () => {
    const model = buildFinaleCardModel(buildWrappedFixture());
    const svg = renderFinaleCardSvg(model);

    expect(model.weeklyContributions.length).toBeGreaterThanOrEqual(53);
    // The headline block, the busiest column's top cell, the archetype label and the first language band.
    expect(svg.match(/#bdf03a/g)).toHaveLength(4);
    expect(svg).not.toContain('data-future');
  });

  it('pins display lines to a measure so a fallback font cannot overflow the card', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), headlineTotal: 1_234_567, displayName: 'A'.repeat(39) };
    const lengths = [...renderFinaleCardSvg(model).matchAll(/textLength="(\d+)"/g)].map((match) => Number(match[1]));

    expect(lengths.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(1080 - 64 * 2 + 8);
  });

  it('prints the language mix along the bottom edge and survives an account with none', () => {
    const model = buildFinaleCardModel(buildWrappedFixture());
    expect(renderFinaleCardSvg(model)).toContain('TypeScript 75%');
    expect(renderFinaleCardSvg({ ...model, languages: [] })).toContain('</svg>');
  });

  it('names the last covered day for a year in progress', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), isYearToDate: true, reportingLabel: 'Jan 1 to Dec 17' };
    expect(renderFinaleCardSvg(model)).toContain('public contributions Jan 1 to Dec 17');
  });

  it('escapes untrusted text so it cannot break out of the SVG markup', () => {
    const model = {
      ...buildFinaleCardModel(buildWrappedFixture()),
      displayName: '<script>alert(1)</script>',
    };

    expect(renderFinaleCardSvg(model)).not.toContain('<script>');
  });

  it('names the private share instead of calling every contribution public', () => {
    const fixture = buildWrappedFixture();
    const data = buildWrappedFixture({ totals: { ...fixture.totals, contributions: 2093, privateContributions: 1256 } });
    const svg = renderFinaleCardSvg(buildFinaleCardModel(data));

    expect(svg).toContain('contributions in 2026, 1,256 private');
    expect(svg).not.toContain('public contributions');
  });
});
