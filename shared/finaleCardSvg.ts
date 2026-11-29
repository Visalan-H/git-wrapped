import type { FinaleCardModel } from './finaleCardModel.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const INK = '#0a2631';
const FOG = '#e5ecf1';
const EMPTY = '#cddae3';
const LIME = '#bdf03a';
/** The one ramp, quietest first. A column of cells climbs it; the busiest week ends in lime. */
const RAMP = ['#a6dcd5', '#52c3b0', '#1f9c8d'] as const;
/** Language bands take the ramp by rank instead of each language's own colour. */
const BAND_RAMP = [LIME, '#1f9c8d', '#52c3b0', '#a6dcd5', '#cddae3'] as const;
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
  anchor?: 'start' | 'end';
  family?: string;
  weight?: number;
}): string {
  const { text, x, y, size, maxWidth, emPerChar, fill = INK, anchor = 'start', family = DISPLAY, weight = 800 } = options;
  const natural = text.length * size * emPerChar;
  const width = Math.round(Math.min(natural, maxWidth));
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${escapeXml(text)}</text>`;
}

function mono(text: string, x: number, y: number, size: number, options: { fill?: string; anchor?: 'start' | 'end' } = {}): string {
  const { fill = INK, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" font-weight="600" text-anchor="${anchor}" fill="${fill}">${escapeXml(text)}</text>`;
}

function avatarMarkup(model: FinaleCardModel, x: number, y: number, size: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  // The initial sits under the photo, so a missing or blocked image still leaves a finished tile.
  const tile = `
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${RAMP[1]}" />
    <text x="${x + size / 2}" y="${y + size / 2}" font-family="${MONO}" font-size="${Math.round(size * 0.52)}" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="${INK}">${initial}</text>`;

  if (!model.avatarUrl) return tile;

  return `${tile}
    <image href="${escapeXml(model.avatarUrl)}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" />
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="none" stroke="${INK}" stroke-width="5" />`;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/** Weeks are paired into one column each, so the cells are big enough to read on a phone. */
const WEEKS_PER_COLUMN = 2;

/** One column of cells per pair of calendar weeks, filled from the bottom. Pairs that have not happened are dashed outlines. */
function yearMarkup(model: FinaleCardModel, top: number, height: number): string {
  const groups = Math.ceil(model.weeklyContributions.length / WEEKS_PER_COLUMN);
  const totals = Array.from({ length: groups }, (_, group) =>
    model.weeklyContributions.slice(group * WEEKS_PER_COLUMN, (group + 1) * WEEKS_PER_COLUMN).reduce((sum, week) => sum + week, 0),
  );
  const unstarted = Array.from({ length: groups }, (_, group) =>
    model.futureWeeks.slice(group * WEEKS_PER_COLUMN, (group + 1) * WEEKS_PER_COLUMN).every(Boolean),
  );
  const pitch = INNER / Math.max(1, groups);
  const cell = Math.max(2, pitch - 4);
  const rows = Math.max(1, Math.floor(height / pitch));
  const baseline = top + rows * pitch;
  const max = Math.max(1, ...totals);
  const busiest = totals.findIndex((total) => total === max);

  const cells = totals
    .map((total, index) => {
      const x = (MARGIN + index * pitch + 2).toFixed(1);
      if (unstarted[index]) {
        return `<rect x="${x}" y="${(baseline - pitch + 2).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="4 4" data-future="true" />`;
      }
      const lit = total === 0 ? 0 : Math.max(1, Math.round(Math.sqrt(total / max) * rows));
      return Array.from({ length: rows }, (_, row) => {
        const y = (baseline - (row + 1) * pitch + 2).toFixed(1);
        const isLit = row < lit;
        const isPeak = isLit && row === lit - 1 && index === busiest;
        const fill = !isLit ? EMPTY : isPeak ? LIME : RAMP[Math.min(RAMP.length - 1, Math.floor((row / rows) * RAMP.length))];
        return `<rect x="${x}" y="${y}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="${fill}" />`;
      }).join('');
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) => {
    const text = mono(initial, Math.round(MARGIN + (index + 0.5) * (INNER / 12)), baseline + 36, 20, {
      fill: model.futureMonths[index] ? '#5d7684' : INK,
    });
    return model.futureMonths[index] ? text.replace('<text ', '<text data-future="true" ') : text;
  }).join('');

  return `${cells}
    ${months}`;
}

function tagsMarkup(labels: readonly string[], y: number): string {
  let x = MARGIN;
  return labels
    .map((label) => {
      const width = Math.round(label.length * 14.5 + 44);
      if (x + width > CARD_WIDTH - MARGIN) return '';
      const tag = `<rect x="${x + 2}" y="${y + 2}" width="${width - 4}" height="52" fill="none" stroke="${INK}" stroke-width="3" />${mono(label, x + 22, y + 37, 22)}`;
      x += width + 14;
      return tag;
    })
    .join('');
}

function languageEdge(model: FinaleCardModel, y: number, height: number): string {
  const total = model.languages.reduce((sum, language) => sum + language.percentage, 0);
  if (total <= 0) return `<rect x="0" y="${y}" width="${CARD_WIDTH}" height="${height}" fill="${INK}" />`;

  let x = 0;
  return model.languages
    .map((language, index) => {
      const isLast = index === model.languages.length - 1;
      const width = isLast ? CARD_WIDTH - x : Math.round((language.percentage / total) * CARD_WIDTH);
      const band = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${BAND_RAMP[index % BAND_RAMP.length]}" />`;
      const label = `${language.name} ${Math.round(language.percentage)}%`;
      const fits = width > label.length * 15 + 36;
      const text = fits ? mono(label, x + 18, y + height / 2 + 7, 19, { fill: INK }) : '';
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
  const name = model.displayName;
  const totalBlock = 300;
  const totalLine =
    model.privateContributions > 0
      ? `contributions ${span}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions ${span}`;
  // The serif runs about 0.42em per character; a long line is squeezed to fit instead of overflowing.
  const totalLineFit =
    totalLine.length * 44 * 0.5 > INNER ? ` textLength="${INNER}" lengthAdjust="spacingAndGlyphs"` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${FOG}" />

    ${mono(model.productName, MARGIN, 98, 26)}
    ${mono(period, CARD_WIDTH - MARGIN, 98, 26, { anchor: 'end' })}
    <rect x="${MARGIN}" y="124" width="${INNER}" height="4" fill="${INK}" />

    ${avatarMarkup(model, MARGIN, 166, 150)}
    ${displayText({ text: name, x: MARGIN + 178, y: 262, size: 96, maxWidth: INNER - 178, emPerChar: 0.56 })}
    ${mono(`@${model.login}`, MARGIN + 180, 306, 24)}

    <rect x="${MARGIN}" y="360" width="${INNER}" height="${totalBlock}" fill="${LIME}" />
    ${displayText({ text: total, x: MARGIN + 28, y: 360 + totalBlock - 44, size: 330, maxWidth: INNER - 56, emPerChar: 0.6, family: MONO })}
    <text x="${MARGIN}" y="${360 + totalBlock + 70}" font-family="${DISPLAY}" font-weight="500" font-size="44" fill="${INK}"${totalLineFit}>${escapeXml(totalLine)}</text>

    ${yearMarkup(model, 852, 150)}

    <rect x="${MARGIN}" y="1062" width="${INNER}" height="132" fill="${INK}" />
    ${mono('Archetype', CARD_WIDTH - MARGIN - 24, 1100, 20, { fill: LIME, anchor: 'end' })}
    ${displayText({ text: model.archetypeDisplayName, x: MARGIN + 26, y: 1166, size: 84, maxWidth: INNER - 220, emPerChar: 0.56, fill: FOG })}

    ${tagsMarkup(tags, 1216)}

    ${languageEdge(model, 1298, 52)}
  </svg>`;
}
