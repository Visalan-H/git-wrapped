import type { FinaleCardModel } from './finaleCardModel.js';
import { readableInk } from './yearShape.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const NIGHT = '#110a2e';
const DEEP = '#0a1546';
const CYAN = '#35eaff';
const MAGENTA = '#ff3cb4';
const LILAC = '#ece8ff';
const HAZE = '#9a8fd6';
const MARGIN = 64;
const INNER = CARD_WIDTH - MARGIN * 2;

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
  x: number;
  y: number;
  size: number;
  maxWidth: number;
  emPerChar: number;
  fill?: string;
  weight?: number;
  family?: string;
  filter?: string;
  anchor?: 'start' | 'end';
}): string {
  const { text, x, y, size, maxWidth, emPerChar, fill = LILAC, weight = 300, family = DISPLAY, filter, anchor = 'start' } = options;
  const natural = text.length * size * emPerChar;
  const width = Math.round(Math.min(natural, maxWidth));
  const stretch = family === DISPLAY ? ' font-stretch="125%" style="font-stretch:125%"' : '';
  const glow = filter ? ` filter="url(#${filter})"` : '';
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}"${stretch} text-anchor="${anchor}" fill="${fill}" textLength="${width}" lengthAdjust="spacingAndGlyphs"${glow}>${escapeXml(text)}</text>`;
}

function mono(text: string, x: number, y: number, size: number, options: { fill?: string; anchor?: 'start' | 'end' } = {}): string {
  const { fill = LILAC, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" font-weight="500" text-anchor="${anchor}" fill="${fill}">${escapeXml(text)}</text>`;
}

function avatarMarkup(model: FinaleCardModel, x: number, y: number, size: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  const centre = x + size / 2;
  // The initial sits under the photo, so a missing or blocked image still leaves a finished tile.
  const tile = `
    <circle cx="${centre}" cy="${y + size / 2}" r="${size / 2}" fill="${CYAN}" fill-opacity="0.18" />
    <text x="${centre}" y="${y + size / 2}" font-family="${MONO}" font-size="${Math.round(size * 0.46)}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${CYAN}">${initial}</text>`;

  if (!model.avatarUrl) return tile;

  return `${tile}
    <image href="${escapeXml(model.avatarUrl)}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" clip-path="url(#card-avatar)" />
    <circle cx="${centre}" cy="${y + size / 2}" r="${size / 2}" fill="none" stroke="${CYAN}" stroke-width="4" />`;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function yearMarkup(model: FinaleCardModel, top: number, height: number): string {
  const weeks = model.weeklyContributions;
  const count = Math.max(1, weeks.length);
  const pitch = INNER / count;
  const barWidth = Math.max(2, Math.floor(pitch * 0.72));
  const max = Math.max(1, ...weeks);
  const baseline = top + height;

  const bars = weeks
    .map((total, index) => {
      const x = (MARGIN + index * pitch).toFixed(1);
      if (model.futureWeeks[index]) {
        return `<rect x="${Number(x) + 1}" y="${baseline - 11}" width="${Math.max(1, barWidth - 2)}" height="10" fill="none" stroke="${HAZE}" stroke-width="2" stroke-dasharray="3 3" data-future="true" />`;
      }
      const barHeight = total === 0 ? 6 : Math.round(14 + Math.sqrt(total / max) * (height - 14));
      // A quiet week is a dim stub in the haze; an active week is lit.
      return `<rect x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" rx="${Math.min(3, barWidth / 2)}" fill="${total === 0 ? HAZE : CYAN}"${total === 0 ? ' fill-opacity="0.45"' : ' data-active="true"'} />`;
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) => {
    const text = mono(initial, Math.round(MARGIN + (index + 0.5) * (INNER / 12)), baseline + 38, 20, {
      fill: model.futureMonths[index] ? HAZE : LILAC,
    });
    return model.futureMonths[index] ? text.replace('<text ', '<text data-future="true" ') : text;
  }).join('');

  return `${bars}
    <rect x="${MARGIN}" y="${baseline}" width="${INNER}" height="3" fill="${LILAC}" fill-opacity="0.35" />
    ${months}`;
}

function tagsMarkup(labels: readonly string[], y: number): string {
  let x = MARGIN;
  return labels
    .map((label) => {
      const width = Math.round(label.length * 17.5 + 44);
      const text = label.toUpperCase();
      if (x + width > CARD_WIDTH - MARGIN) return '';
      const tag = `<rect x="${x + 1}" y="${y + 1}" width="${width - 2}" height="54" rx="27" fill="none" stroke="${MAGENTA}" stroke-width="2" />${mono(text, x + 22, y + 37, 22)}`;
      x += width + 14;
      return tag;
    })
    .join('');
}

function languageEdge(model: FinaleCardModel, y: number, height: number): string {
  const total = model.languages.reduce((sum, language) => sum + language.percentage, 0);
  if (total <= 0) return `<rect x="0" y="${y}" width="${CARD_WIDTH}" height="${height}" fill="${HAZE}" fill-opacity="0.3" />`;

  let x = 0;
  return model.languages
    .map((language, index) => {
      const isLast = index === model.languages.length - 1;
      const width = isLast ? CARD_WIDTH - x : Math.round((language.percentage / total) * CARD_WIDTH);
      const band = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${escapeXml(language.color)}" />`;
      const label = `${language.name} ${Math.round(language.percentage)}%`;
      const fits = width > label.length * 15 + 36;
      const text = fits ? mono(label.toUpperCase(), x + 18, y + height / 2 + 7, 19, { fill: readableInk(language.color) }) : '';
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
  const period = model.isYearToDate ? model.reportingLabel : String(model.year);
  const span = model.isYearToDate ? model.reportingLabel : `in ${model.year}`;
  const streak = model.longestStreakDays > 0 ? [`${model.longestStreakDays}-day streak`] : [];
  const tags = [...streak, ...model.badgeLabels.slice(0, 2)];
  const totalLine =
    model.privateContributions > 0
      ? `contributions ${span}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions ${span}`;
  // The serif runs about 0.42em per character; a long line is squeezed to fit instead of overflowing.
  const totalLineFit =
    totalLine.length * 34 * 0.66 > INNER ? ` textLength="${INNER}" lengthAdjust="spacingAndGlyphs"` : '';

  // Mono digits advance about 0.6em; the total is sized to fill the measure, up to a ceiling.
  const totalSize = Math.min(280, Math.floor(INNER / (Math.max(1, total.length) * 0.58)));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <defs>
      <linearGradient id="card-ground" x1="0" x2="0" y1="0" y2="1"><stop offset="0.3" stop-color="${NIGHT}" /><stop offset="1" stop-color="${DEEP}" /></linearGradient>
      <radialGradient id="card-lamp-a" cx="1" cy="0" r="0.9"><stop offset="0" stop-color="${MAGENTA}" stop-opacity="0.34" /><stop offset="1" stop-color="${MAGENTA}" stop-opacity="0" /></radialGradient>
      <radialGradient id="card-lamp-b" cx="0" cy="1" r="0.9"><stop offset="0" stop-color="${CYAN}" stop-opacity="0.26" /><stop offset="1" stop-color="${CYAN}" stop-opacity="0" /></radialGradient>
      <filter id="card-glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="16" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      <clipPath id="card-avatar"><circle cx="${MARGIN + 75}" cy="${166 + 75}" r="75" /></clipPath>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#card-ground)" />
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#card-lamp-a)" />
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="url(#card-lamp-b)" />

    ${mono(model.productName, MARGIN, 98, 26, { fill: CYAN })}
    ${mono(period, CARD_WIDTH - MARGIN, 98, 26, { anchor: 'end' })}
    <rect x="${MARGIN}" y="124" width="${INNER}" height="2" fill="${LILAC}" fill-opacity="0.3" />

    ${avatarMarkup(model, MARGIN, 166, 150)}
    ${displayText({ text: model.displayName.toUpperCase(), x: MARGIN + 190, y: 238, size: 64, maxWidth: INNER - 190, emPerChar: 0.7 })}
    ${mono(`@${model.login}`, MARGIN + 192, 290, 26, { fill: MAGENTA })}

    ${displayText({ text: total, x: MARGIN - 6, y: 610, size: totalSize, maxWidth: INNER + 6, emPerChar: 0.58, fill: CYAN, weight: 700, family: MONO, filter: 'card-glow' })}
    <text x="${MARGIN}" y="700" font-family="${DISPLAY}" font-stretch="125%" style="font-stretch:125%" font-weight="300" font-size="34" fill="${LILAC}"${totalLineFit}>${escapeXml(totalLine)}</text>

    ${yearMarkup(model, 770, 140)}

    <rect x="${MARGIN + 1}" y="1008" width="${INNER - 2}" height="172" rx="36" fill="${MAGENTA}" fill-opacity="0.12" stroke="${MAGENTA}" stroke-width="2" />
    ${mono('Archetype', MARGIN + 36, 1054, 22, { fill: HAZE })}
    ${displayText({ text: model.archetypeDisplayName.toUpperCase(), x: MARGIN + 34, y: 1142, size: 70, maxWidth: INNER - 68, emPerChar: 0.7, fill: MAGENTA, weight: 400 })}

    ${tagsMarkup(tags, 1214)}

    ${languageEdge(model, 1298, 52)}
  </svg>`;
}
