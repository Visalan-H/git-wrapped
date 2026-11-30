import type { FinaleCardModel } from './finaleCardModel.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const INK = '#111114';
const PAPER = '#ffffff';
const SOFT = '#6b6d75';
const LINE = '#e6e7ea';
const ACCENT = '#2f5bea';
const MARGIN = 64;
const INNER = CARD_WIDTH - MARGIN * 2;

/** Font stacks match the story. The fallbacks keep a standalone file legible. */
const DISPLAY = "'Archivo Variable', Archivo, 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";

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
}): string {
  const { text, x, y, size, maxWidth, emPerChar, fill = INK, anchor = 'start' } = options;
  const natural = text.length * size * emPerChar;
  const width = Math.round(Math.min(natural, maxWidth));
  return `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="600" letter-spacing="${(-size * 0.03).toFixed(1)}" text-anchor="${anchor}" fill="${fill}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${escapeXml(text)}</text>`;
}

function label(text: string, x: number, y: number, size: number, options: { fill?: string; anchor?: 'start' | 'end' } = {}): string {
  const { fill = SOFT, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="400" text-anchor="${anchor}" fill="${fill}">${escapeXml(text)}</text>`;
}

function avatarMarkup(model: FinaleCardModel, x: number, y: number, size: number): string {
  const r = size / 2;
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  // The initial sits under the photo, so a missing or blocked image still leaves a finished disc.
  const tile = `
    <circle cx="${x + r}" cy="${y + r}" r="${r}" fill="${LINE}" />
    <text x="${x + r}" y="${y + r}" font-family="${DISPLAY}" font-size="${Math.round(size * 0.45)}" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="${SOFT}">${initial}</text>`;

  if (!model.avatarUrl) return tile;

  return `${tile}
    <clipPath id="card-avatar"><circle cx="${x + r}" cy="${y + r}" r="${r}" /></clipPath>
    <image href="${escapeXml(model.avatarUrl)}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" clip-path="url(#card-avatar)" />`;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function yearMarkup(model: FinaleCardModel, top: number, height: number): string {
  const weeks = model.weeklyContributions;
  const count = Math.max(1, weeks.length);
  const pitch = INNER / count;
  const barWidth = Math.max(2, Math.floor(pitch * 0.6));
  const max = Math.max(1, ...weeks);
  const baseline = top + height;

  const bars = weeks
    .map((total, index) => {
      const x = (MARGIN + index * pitch).toFixed(1);
      if (model.futureWeeks[index]) {
        return `<rect x="${x}" y="${baseline - 4}" width="${barWidth}" height="4" rx="2" fill="none" stroke="${SOFT}" stroke-width="1" stroke-dasharray="2 2" data-future="true" />`;
      }
      const barHeight = total === 0 ? 4 : Math.round(8 + Math.sqrt(total / max) * (height - 8));
      return `<rect x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" rx="2" fill="${total === 0 ? LINE : ACCENT}" />`;
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) => {
    const text = label(initial, Math.round(MARGIN + (index + 0.5) * (INNER / 12)), baseline + 40, 20, {
      fill: model.futureMonths[index] ? LINE : SOFT,
    }).replace('text-anchor="start"', 'text-anchor="middle"');
    return model.futureMonths[index] ? text.replace('<text ', '<text data-future="true" ') : text;
  }).join('');

  return `${bars}
    ${months}`;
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
  const tags = [...streak, ...model.badgeLabels.slice(0, 2)].join('   ·   ');
  const totalLine =
    model.privateContributions > 0
      ? `contributions ${span}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions ${span}`;
  // The face runs about 0.5em per character; a long line is squeezed to fit instead of overflowing.
  const totalLineFit =
    totalLine.length * 44 * 0.5 > INNER ? ` textLength="${INNER}" lengthAdjust="spacingAndGlyphs"` : '';
  const languages = model.languages
    .slice(0, 4)
    .map((language) => `${language.name} ${Math.round(language.percentage)}%`)
    .join('   ·   ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${PAPER}" />

    ${label(model.productName, MARGIN, 110, 28)}
    ${label(period, CARD_WIDTH - MARGIN, 110, 28, { anchor: 'end' })}

    ${avatarMarkup(model, MARGIN, 180, 112)}
    ${displayText({ text: model.displayName, x: MARGIN + 140, y: 232, size: 56, maxWidth: INNER - 140, emPerChar: 0.56 })}
    ${label(`@${model.login}`, MARGIN + 140, 276, 28)}

    ${displayText({ text: total, x: MARGIN - 6, y: 600, size: 270, maxWidth: INNER + 6, emPerChar: 0.6 })}
    <text x="${MARGIN}" y="712" font-family="${DISPLAY}" font-weight="400" font-size="44" fill="${INK}"${totalLineFit}>${escapeXml(totalLine)}</text>

    ${yearMarkup(model, 800, 120)}

    ${label('Archetype', MARGIN, 1066, 26)}
    ${displayText({ text: model.archetypeDisplayName, x: MARGIN, y: 1136, size: 64, maxWidth: INNER, emPerChar: 0.56 })}
    ${tags ? label(tags, MARGIN, 1196, 28) : ''}

    <rect x="${MARGIN}" y="1240" width="${INNER}" height="1" fill="${LINE}" />
    ${languages ? label(languages, MARGIN, 1296, 26) : ''}
  </svg>`;
}
