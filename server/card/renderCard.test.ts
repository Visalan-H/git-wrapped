import { describe, expect, it } from 'vitest';

import { buildFinaleCardModel } from '../../shared/finaleCardModel';
import { buildWrappedFixture } from '../../tests/fixtures';
import { renderFinaleCardSvg } from './renderCard';

describe('renderFinaleCardSvg', () => {
  it('renders a well-formed SVG at the configured card dimensions', () => {
    const svg = renderFinaleCardSvg(buildFinaleCardModel(buildWrappedFixture()));

    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1080" height="1350"/);
    expect(svg.trim().endsWith('</svg>')).toBe(true);
  });

  it('includes the headline total and archetype as text content', () => {
    const svg = renderFinaleCardSvg(buildFinaleCardModel(buildWrappedFixture()));

    expect(svg).toContain('The Builder');
    expect(svg).toContain('Atlas Coder');
  });

  it('shows an initials fallback instead of an <image> when the avatar URL is empty', () => {
    const model = { ...buildFinaleCardModel(buildWrappedFixture()), avatarUrl: '' };
    const svg = renderFinaleCardSvg(model);

    expect(svg).not.toContain('<image');
    expect(svg).toContain('>A<');
  });

  it('renders with zero badges and with two badges', () => {
    const base = buildFinaleCardModel(buildWrappedFixture({ badges: [] }));
    expect(renderFinaleCardSvg(base)).not.toContain('<rect x=');

    const withBadges = renderFinaleCardSvg({ ...base, badgeLabels: ['Ship It', 'Polyglot'] });
    expect(withBadges).toContain('Ship It');
    expect(withBadges).toContain('Polyglot');
  });

  it('escapes untrusted text so it cannot break out of the SVG markup', () => {
    const model = {
      ...buildFinaleCardModel(buildWrappedFixture()),
      displayName: '<script>alert(1)</script>',
    };

    expect(renderFinaleCardSvg(model)).not.toContain('<script>');
  });
});
