import type { FinaleCardModel } from '../../shared/finaleCardModel';
import { productConfig } from '../../src/config/product';

const { width, height } = productConfig.socialCard;
const INK = '#1c1a14';
const PAPER = '#fdfaf1';
const PADDING = 72;
const AVATAR_SIZE = 128;

/** Escapes text for safe interpolation into SVG/XML content and attributes. */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function initials(name: string): string {
  return escapeXml(name.slice(0, 1).toUpperCase());
}

function avatarMarkup(model: FinaleCardModel): string {
  const cx = PADDING + AVATAR_SIZE / 2;
  const cy = PADDING + 220 + AVATAR_SIZE / 2;

  if (!model.avatarUrl) {
    return `
      <circle cx="${cx}" cy="${cy}" r="${AVATAR_SIZE / 2}" fill="none" stroke="${INK}" stroke-width="4" />
      <text x="${cx}" y="${cy}" font-size="56" font-weight="700" text-anchor="middle" dominant-baseline="central">${initials(model.displayName)}</text>
    `;
  }

  const clipId = 'avatar-clip';
  return `
    <defs>
      <clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${AVATAR_SIZE / 2}" /></clipPath>
    </defs>
    <image
      href="${escapeXml(model.avatarUrl)}"
      x="${PADDING}" y="${PADDING + 220}" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}"
      clip-path="url(#${clipId})"
      preserveAspectRatio="xMidYMid slice"
    />
    <circle cx="${cx}" cy="${cy}" r="${AVATAR_SIZE / 2}" fill="none" stroke="${INK}" stroke-width="4" />
  `;
}

function badgeMarkup(label: string, index: number): string {
  const y = height - 220;
  const x = PADDING + index * 220;
  return `
    <rect x="${x}" y="${y}" width="200" height="56" rx="28" fill="none" stroke="${INK}" stroke-width="3" />
    <text x="${x + 100}" y="${y + 28}" font-size="24" font-weight="700" text-anchor="middle" dominant-baseline="central">${escapeXml(label)}</text>
  `;
}

/**
 * Builds the finale share card as a plain SVG string: no WASM font shaper or
 * headless renderer, just text templating. The browser (or an <img> tag)
 * rasterizes it, and a broken avatar URL degrades to the initials fallback
 * without failing the rest of the card.
 */
export function renderFinaleCardSvg(model: FinaleCardModel): string {
  const badges = model.badgeLabels.slice(0, 2).map(badgeMarkup).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif" color="${INK}">
    <rect width="${width}" height="${height}" fill="${PAPER}" />
    <text x="${PADDING}" y="${PADDING + 36}" font-size="36" font-weight="700" letter-spacing="-1">${escapeXml(model.productName)}</text>

    ${avatarMarkup(model)}
    <text x="${PADDING + AVATAR_SIZE + 24}" y="${PADDING + 220 + AVATAR_SIZE / 2}" font-size="44" font-weight="800" dominant-baseline="central">${escapeXml(model.displayName)}</text>

    <text x="${PADDING}" y="${PADDING + 470}" font-size="128" font-weight="900" letter-spacing="-4">${model.headlineTotal.toLocaleString('en-US')}</text>
    <text x="${PADDING}" y="${PADDING + 520}" font-size="32">${escapeXml(model.reportingLabel)}</text>
    <text x="${PADDING}" y="${PADDING + 575}" font-size="40" font-weight="700">${escapeXml(model.archetypeDisplayName)}</text>

    ${badges}
  </svg>`;
}
