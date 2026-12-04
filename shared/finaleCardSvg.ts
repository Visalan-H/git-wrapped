import { contourRings } from './contourRings.js';
import type { FinaleCardModel } from './finaleCardModel.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

/** A warm near-black ground, the coral heat-map glow, and type that is either pale peach or near-black on the glow. */
const GROUND = '#120f0d';
const INK = '#ffd9c9';
const DARK = '#1a0a08';
const MARGIN = 64;
const INNER = CARD_WIDTH - MARGIN * 2;
const CENTRE = CARD_WIDTH / 2;

/** Font stacks match the story. The fallbacks keep a standalone file legible. */
const DISPLAY = "'Archivo Variable', Archivo, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Martian Mono Variable', 'Martian Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";

/** Escapes text for safe interpolation into SVG/XML content and attributes. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Display lines carry a textLength when they would run past `maxWidth`, so they hold their measure in any font: a
 * wider fallback face gets squeezed to the same width instead of overflowing.
 */
function displayText(options: {
  text: string;
  y: number;
  size: number;
  maxWidth: number;
  emPerChar: number;
  fill: string;
  weight?: number;
}): string {
  const { text, y, size, maxWidth, emPerChar, fill, weight = 800 } = options;
  const natural = text.length * size * emPerChar;
  const fit = natural > maxWidth ? ` textLength="${Math.round(maxWidth)}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${CENTRE}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="${weight}" font-stretch="118%" style="font-stretch:118%" letter-spacing="${(-size * 0.04).toFixed(1)}" text-anchor="middle" fill="${fill}"${fit}>${escapeXml(text)}</text>`;
}

function mono(
  text: string,
  x: number,
  y: number,
  size: number,
  options: { fill?: string; anchor?: 'start' | 'middle' | 'end'; maxWidth?: number } = {},
): string {
  const { fill = INK, anchor = 'start', maxWidth } = options;
  const upper = text.toUpperCase();
  // About 0.7em a character once the letter spacing is added.
  const fit =
    maxWidth && upper.length * size * 0.7 > maxWidth
      ? ` textLength="${Math.round(maxWidth)}" lengthAdjust="spacingAndGlyphs"`
      : '';
  return `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" font-weight="500" letter-spacing="${(size * 0.08).toFixed(1)}" text-anchor="${anchor}" fill="${fill}"${fit}>${escapeXml(upper)}</text>`;
}

/** "Ada's", or "Ada Ships'" for a name that already ends in s. */
function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/**
 * The coral heat-map glow, filling most of the card. Each band is filled, then edged with a wide faint stroke of its
 * own colour, which softens the steps like a blur without an SVG filter that some renderers drop.
 */
function glowMarkup(): string {
  const bands = contourRings('opening', 14)
    .map((band) => `<path d="${band.d}" fill="${band.color}" stroke="${band.color}" stroke-width="10" stroke-opacity="0.5" />`)
    .join('');
  return `<g transform="translate(${CENTRE} 560) scale(4.6)">${bands}</g>`;
}

function avatarMarkup(model: FinaleCardModel, cx: number, cy: number, r: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  // The initial sits under the photo, so a missing or blocked image still leaves a finished disc.
  const disc = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#3a1d1a" />
    <text x="${cx}" y="${cy}" font-family="${DISPLAY}" font-size="${Math.round(r * 1.1)}" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="${INK}">${initial}</text>`;

  if (!model.avatarUrl) return disc;

  return `${disc}
    <image href="${escapeXml(model.avatarUrl)}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#card-avatar)" />`;
}

/** The archetype, one word a line and at most three lines, set big and dark in the hot core of the glow. */
function headlineMarkup(archetype: string): string {
  const words = archetype.toUpperCase().split(/\s+/).filter(Boolean);
  const lines = words.length > 3 ? [words.slice(0, -2).join(' '), ...words.slice(-2)] : words;
  // Long words like CONTRIBUTOR shrink to fit, so textLength squeezes the letters only when a fallback font runs wide.
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(lines.length > 2 ? 130 : 170, Math.floor((INNER - 40) / (longest * 0.74)));
  const leading = size * 0.88;
  const first = 600 - ((lines.length - 1) * leading) / 2;

  const kicker = displayText({
    text: 'Your coding type',
    y: Math.round(first - size * 1.3),
    size: 40,
    maxWidth: INNER,
    emPerChar: 0.55,
    fill: DARK,
    weight: 600,
  });
  return (
    kicker +
    lines
      .map((line, index) =>
        displayText({ text: line, y: Math.round(first + index * leading), size, maxWidth: INNER - 40, emPerChar: 0.74, fill: DARK }),
      )
      .join('')
  );
}

/** Up to three figures under the glow, spread evenly. Missing ones are left out rather than shown as zero. */
function statsMarkup(model: FinaleCardModel): string {
  const top = model.languages[0];
  const stats: [string, string][] = [
    [model.headlineTotal.toLocaleString('en-US'), 'contributions'],
    ...(model.longestStreakDays > 0 ? [[String(model.longestStreakDays), 'day streak'] as [string, string]] : []),
    ...(top ? [[`${Math.round(top.percentage)}%`, top.name] as [string, string]] : []),
  ];
  const column = INNER / stats.length;

  return stats
    .map(([value, label], index) => {
      const x = Math.round(MARGIN + column * index + column / 2);
      const valueFit = value.length * 76 * 0.7 > column - 24 ? ` textLength="${Math.round(column - 24)}" lengthAdjust="spacingAndGlyphs"` : '';
      return `<text x="${x}" y="1200" font-family="${DISPLAY}" font-size="76" font-weight="800" font-stretch="118%" style="font-stretch:118%" letter-spacing="-3" text-anchor="middle" fill="${INK}"${valueFit}>${escapeXml(value)}</text>
    ${mono(label, x, 1244, 18, { anchor: 'middle', maxWidth: column - 24 })}`;
    })
    .join('');
}

/**
 * Builds the finale share card as a plain SVG string: no WASM font shaper or
 * headless renderer, just text templating. The finale slide inlines this same
 * markup, and the card endpoint serves it as a file.
 */
export function renderFinaleCardSvg(model: FinaleCardModel): string {
  const period = model.isYearToDate ? `${model.year} so far` : String(model.year);
  const reach =
    model.privateContributions > 0
      ? `contributions in ${period}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions in ${period}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <defs>
      <clipPath id="card-avatar"><circle cx="${MARGIN + 26}" cy="76" r="26" /></clipPath>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${GROUND}" />
    ${glowMarkup()}

    ${avatarMarkup(model, MARGIN + 26, 76, 26)}
    ${mono(`${possessive(model.displayName)} ${period}`, MARGIN + 70, 84, 24, { maxWidth: INNER - 70 - 260 })}
    ${mono(model.productName, CARD_WIDTH - MARGIN, 84, 24, { anchor: 'end' })}

    ${headlineMarkup(model.archetypeDisplayName)}

    ${statsMarkup(model)}
    ${mono(`@${model.login} · ${reach}`, CENTRE, 1306, 18, { anchor: 'middle', maxWidth: INNER })}
  </svg>`;
}
