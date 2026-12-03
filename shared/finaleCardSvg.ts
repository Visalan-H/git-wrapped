import { contourRings } from './contourRings.js';
import type { FinaleCardModel } from './finaleCardModel.js';
import { readableInk } from './yearShape.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

/** The finale slide's palette: a near-black ground, white type and the glow's colours as accents. */
const GROUND = '#0d0b1a';
const WHITE = '#ffffff';
const MUTED = '#a7a3b8';
const LILAC = '#b9a8ff';
const ICE = '#7fe6f2';
const LIME = '#c8f53c';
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
 * Display lines carry a textLength so they hold their measure in any font: a
 * wider fallback face gets squeezed to the same width instead of overflowing.
 */
function displayText(options: {
  text: string;
  y: number;
  size: number;
  maxWidth: number;
  emPerChar: number;
  fill?: string;
}): string {
  const { text, y, size, maxWidth, emPerChar, fill = WHITE } = options;
  const natural = text.length * size * emPerChar;
  const width = Math.round(Math.min(natural, maxWidth));
  return `<text x="${CENTRE}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="800" font-stretch="118%" style="font-stretch:118%" letter-spacing="${(-size * 0.03).toFixed(1)}" text-anchor="middle" fill="${fill}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${escapeXml(text)}</text>`;
}

function mono(text: string, x: number, y: number, size: number, options: { fill?: string; anchor?: 'start' | 'middle' | 'end' } = {}): string {
  const { fill = MUTED, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" font-weight="500" letter-spacing="${(size * 0.06).toFixed(1)}" text-anchor="${anchor}" fill="${fill}">${escapeXml(text.toUpperCase())}</text>`;
}

/**
 * The same contour rings as the finale slide, as a glow across the top of the card. Each ring is three strokes, wide
 * and faint under narrow and bright. That reads as a blur without an SVG filter, which some renderers drop.
 */
function glowMarkup(): string {
  const passes = [
    { width: 13, opacity: 0.18 },
    { width: 8.5, opacity: 0.35 },
    { width: 4.5, opacity: 0.85 },
  ];
  const rings = contourRings('finale')
    .map((ring) =>
      passes
        .map((pass) => `<path d="${ring.d}" stroke="${ring.color}" stroke-width="${pass.width}" stroke-opacity="${pass.opacity}" />`)
        .join(''),
    )
    .join('');
  return `<g fill="none" transform="translate(${CENTRE} -170) scale(3.3)">${rings}</g>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#card-pool)" />`;
}

function avatarMarkup(model: FinaleCardModel, cx: number, cy: number, r: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  // The initial sits under the photo, so a missing or blocked image still leaves a finished disc.
  const disc = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#2a2540" />
    <text x="${cx}" y="${cy}" font-family="${DISPLAY}" font-size="${Math.round(r * 1.1)}" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="${LILAC}">${initial}</text>`;
  const ring = `<circle cx="${cx}" cy="${cy}" r="${r + 5}" fill="none" stroke="${LILAC}" stroke-width="6" />`;

  if (!model.avatarUrl) return disc + ring;

  return `${disc}
    <image href="${escapeXml(model.avatarUrl)}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#card-avatar)" />
    ${ring}`;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function yearMarkup(weeks: readonly number[], top: number, height: number): string {
  const count = Math.max(1, weeks.length);
  const pitch = INNER / count;
  const barWidth = Math.max(4, Math.floor(pitch * 0.62));
  const max = Math.max(1, ...weeks);
  const baseline = top + height;

  const bars = weeks
    .map((total, index) => {
      const barHeight = total === 0 ? barWidth : Math.round(barWidth + Math.sqrt(total / max) * (height - barWidth));
      const x = (MARGIN + index * pitch).toFixed(1);
      const fill = total === 0 ? 'fill="#ffffff" fill-opacity="0.14"' : `fill="${ICE}"`;
      return `<rect x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" rx="${barWidth / 2}" ${fill} />`;
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) =>
    mono(initial, Math.round(MARGIN + (index + 0.5) * (INNER / 12)), baseline + 36, 18, { anchor: 'middle' }),
  ).join('');

  return bars + months;
}

function tagsMarkup(labels: readonly string[], y: number): string {
  const gap = 14;
  const widths = labels.map((label) => Math.round(label.length * 15.5 + 48));
  const kept: number[] = [];
  let total = 0;
  for (const width of widths) {
    if (total + width + (kept.length > 0 ? gap : 0) > INNER) break;
    total += width + (kept.length > 0 ? gap : 0);
    kept.push(width);
  }

  let x = CENTRE - total / 2;
  return kept
    .map((width, index) => {
      const tag = `<rect x="${x}" y="${y}" width="${width}" height="48" rx="24" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.3" stroke-width="2" />${mono(labels[index], x + width / 2, y + 31, 19, { fill: WHITE, anchor: 'middle' })}`;
      x += width + gap;
      return tag;
    })
    .join('');
}

function languageEdge(model: FinaleCardModel, y: number, height: number): string {
  const total = model.languages.reduce((sum, language) => sum + language.percentage, 0);
  if (total <= 0) return '';

  let x = 0;
  return model.languages
    .map((language, index) => {
      const isLast = index === model.languages.length - 1;
      const width = isLast ? CARD_WIDTH - x : Math.round((language.percentage / total) * CARD_WIDTH);
      const band = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${escapeXml(language.color)}" />`;
      const label = `${language.name} ${Math.round(language.percentage)}%`;
      const fits = width > label.length * 15 + 36;
      const text = fits ? mono(label, x + 18, y + height / 2 + 7, 19, { fill: readableInk(language.color) }) : '';
      x += width;
      return band + text;
    })
    .join('');
}

/**
 * Builds the finale share card as a plain SVG string: no WASM font shaper or
 * headless renderer, just text templating. The finale slide inlines this same
 * markup, and the card endpoint serves it as a file.
 */
export function renderFinaleCardSvg(model: FinaleCardModel): string {
  const total = model.headlineTotal.toLocaleString('en-US');
  const period = model.isYearToDate ? `${model.year} so far` : String(model.year);
  const streak = model.longestStreakDays > 0 ? [`${model.longestStreakDays}-day streak`] : [];
  const tags = [...streak, ...model.badgeLabels.slice(0, 2)];
  const totalLine =
    model.privateContributions > 0
      ? `contributions in ${period}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions in ${period}`;
  // The line runs about 0.55em per character in the wide face. A long one is squeezed to fit instead of overflowing.
  const totalLineFit =
    totalLine.length * 40 * 0.55 > INNER ? ` textLength="${INNER}" lengthAdjust="spacingAndGlyphs"` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <defs>
      <radialGradient id="card-pool" cx="50%" cy="64%" r="52%"><stop offset="0" stop-color="${GROUND}" stop-opacity="0.85" /><stop offset="1" stop-color="${GROUND}" stop-opacity="0" /></radialGradient>
      <clipPath id="card-avatar"><circle cx="${CENTRE}" cy="300" r="92" /></clipPath>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${GROUND}" />
    ${glowMarkup()}

    ${mono(model.productName, MARGIN, 84, 24, { fill: WHITE })}
    ${mono(period, CARD_WIDTH - MARGIN, 84, 24, { fill: WHITE, anchor: 'end' })}

    ${avatarMarkup(model, CENTRE, 300, 92)}
    ${displayText({ text: model.displayName, y: 480, size: 80, maxWidth: INNER, emPerChar: 0.66 })}
    ${mono(`@${model.login}`, CENTRE, 528, 22, { anchor: 'middle' })}

    ${displayText({ text: total, y: 790, size: 270, maxWidth: INNER + 8, emPerChar: 0.68, fill: LILAC })}
    <text x="${CENTRE}" y="866" font-family="${DISPLAY}" font-size="40" font-weight="700" text-anchor="middle" fill="${WHITE}"${totalLineFit}>${escapeXml(totalLine)}</text>

    ${yearMarkup(model.weeklyContributions, 920, 96)}

    <rect x="${MARGIN}" y="1090" width="${INNER}" height="132" rx="32" fill="#ffffff" fill-opacity="0.07" />
    ${mono('Archetype', CENTRE, 1128, 18, { anchor: 'middle' })}
    ${displayText({ text: model.archetypeDisplayName.toUpperCase(), y: 1190, size: 60, maxWidth: INNER - 80, emPerChar: 0.7, fill: LIME })}

    ${tagsMarkup(tags, 1240)}

    ${languageEdge(model, 1310, 40)}
  </svg>`;
}
