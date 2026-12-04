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

  it('sets the archetype as the headline, one word a line, with the figures beneath', () => {
    const svg = renderFinaleCardSvg(buildFinaleCardModel(buildWrappedFixture()));

    expect(svg).toContain('>THE<');
    expect(svg).toContain('>BUILDER<');
    expect(svg).toContain('>42<');
    expect(svg).toContain('>2<');
    expect(svg).toContain('DAY STREAK');
    expect(svg).toContain('>75%<');
    expect(svg).toContain('>TYPESCRIPT<');
    expect(svg).toContain('ATLAS CODER&apos;S 2026');
    expect(svg).toContain('PUBLIC CONTRIBUTIONS IN 2026');
  });

  it('writes the possessive of a name ending in s without a second s', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), displayName: 'Ada Ships' };

    expect(renderFinaleCardSvg(model)).toContain('ADA SHIPS&apos; 2026');
  });

  it('shows an initials fallback instead of an <image> when the avatar URL is empty', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), avatarUrl: '' };
    const svg = renderFinaleCardSvg(model);

    expect(svg).not.toContain('<image');
    expect(svg).toContain('>A<');
  });

  it('leaves out a missing streak and a missing language instead of showing zero', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), longestStreakDays: 0, languages: [] };
    const svg = renderFinaleCardSvg(model);

    expect(svg).not.toContain('DAY STREAK');
    expect(svg).not.toContain('%<');
    expect(svg).toContain('>42<');
  });

  it('keeps a long archetype to three lines', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), archetypeDisplayName: 'One Two Three Four Five' };
    const svg = renderFinaleCardSvg(model);

    expect(svg).toContain('>ONE TWO THREE<');
    expect(svg).toContain('>FOUR<');
    expect(svg).toContain('>FIVE<');
  });

  it('pins long lines to a measure so a fallback font cannot overflow the card', () => {
    const model = {
      ...buildFinaleCardModel(buildWrappedFixture()),
      headlineTotal: 1_234_567,
      displayName: 'A'.repeat(39),
      archetypeDisplayName: 'Open-Source Contributor',
    };
    const lengths = [...renderFinaleCardSvg(model).matchAll(/textLength="(\d+)"/g)].map((match) => Number(match[1]));

    expect(lengths.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(1080 - 64 * 2);
  });

  it('shrinks a long coding type to fit instead of squeezing its letters', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), archetypeDisplayName: 'Open-Source Contributor' };
    const headline = [...renderFinaleCardSvg(model).matchAll(/<text[^>]*>(OPEN-SOURCE|CONTRIBUTOR)<\/text>/g)];

    expect(headline).toHaveLength(2);
    for (const [line] of headline) expect(line).not.toContain('textLength');
  });

  it('labels a year in progress as so far', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), isYearToDate: true };
    expect(renderFinaleCardSvg(model)).toContain('PUBLIC CONTRIBUTIONS IN 2026 SO FAR');
  });

  it('escapes untrusted text so it cannot break out of the SVG markup', () => {
    const model = {
      ...buildFinaleCardModel(buildWrappedFixture()),
      displayName: '<script>alert(1)</script>',
      archetypeDisplayName: '<b>x</b>',
    };

    expect(renderFinaleCardSvg(model)).not.toMatch(/<script|<b>/i);
  });

  it('names the private share instead of calling every contribution public', () => {
    const fixture = buildWrappedFixture();
    const data = buildWrappedFixture({ totals: { ...fixture.totals, contributions: 2093, privateContributions: 1256 } });
    const svg = renderFinaleCardSvg(buildFinaleCardModel(data));

    expect(svg).toContain('CONTRIBUTIONS IN 2026, 1,256 PRIVATE');
    expect(svg).not.toContain('PUBLIC CONTRIBUTIONS');
  });
});
