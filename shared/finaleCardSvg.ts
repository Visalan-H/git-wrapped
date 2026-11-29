import type { FinaleCardModel } from './finaleCardModel.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const INK = '#000000';
const PAPER = '#ffffff';
const BLUE = '#1d3fff';
const GREY = '#666666';
const MARGIN = 72;
const INNER = CARD_WIDTH - MARGIN * 2;

/** The card is Archivo throughout: width and weight carry the hierarchy. The fallbacks keep a standalone file legible. */
const DISPLAY = "'Archivo Variable', Archivo, 'Helvetica Neue', Arial, sans-serif";

/** Language bands run from ink through blue to greys, so the strip stays inside the two-colour card. */
const BAND_FILLS = [INK, BLUE, '#666666', '#a6a6a6', '#d0d0d0', '#e8e8e8'] as const;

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
}): string {
  const { text, x, y, size, maxWidth, emPerChar, fill = INK, weight = 200 } = options;
  const natural = text.length * size * emPerChar;
  const width = Math.round(Math.min(natural, maxWidth));
  return `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="${weight}" font-stretch="125%" style="font-stretch:125%" letter-spacing="${(-size * 0.03).toFixed(1)}" fill="${fill}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${escapeXml(text)}</text>`;
}

function plain(
  text: string,
  x: number,
  y: number,
  size: number,
  options: { fill?: string; anchor?: 'start' | 'end'; weight?: number; maxWidth?: number } = {},
): string {
  const { fill = INK, anchor = 'start', weight = 400, maxWidth } = options;
  const fit = maxWidth && text.length * size * 0.52 > maxWidth ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}"${fit}>${escapeXml(text)}</text>`;
}

function avatarMarkup(model: FinaleCardModel, x: number, y: number, size: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  // The initial sits under the photo, so a missing or blocked image still leaves a finished tile.
  const tile = `
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${INK}" />
    <text x="${x + size / 2}" y="${y + size / 2}" font-family="${DISPLAY}" font-size="${Math.round(size * 0.55)}" font-weight="300" font-stretch="125%" style="font-stretch:125%" text-anchor="middle" dominant-baseline="central" fill="${PAPER}">${initial}</text>`;

  if (!model.avatarUrl) return tile;

  return `${tile}
    <image href="${escapeXml(model.avatarUrl)}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" filter="url(#card-ink)" />`;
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
      // Weeks that have not happened are dashed outlines, never empty bars.
      if (model.futureWeeks[index]) {
        return `<rect data-week="${index}" x="${Number(x) + 1}" y="${baseline - 11}" width="${Math.max(1, barWidth - 2)}" height="10" fill="none" stroke="${GREY}" stroke-width="2" stroke-dasharray="3 3" data-future="true" />`;
      }
      const barHeight = total === 0 ? 4 : Math.round(12 + Math.sqrt(total / max) * (height - 12));
      const fill = total === max && total > 0 ? BLUE : INK;
      return `<rect data-week="${index}" x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" fill="${total === 0 ? '#d0d0d0' : fill}" />`;
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) => {
    const text = plain(initial, Math.round(MARGIN + (index + 0.5) * (INNER / 12)), baseline + 40, 20, {
      fill: GREY,
      anchor: 'start',
      weight: 500,
    }).replace('text-anchor="start"', 'text-anchor="middle"');
    return model.futureMonths[index] ? text.replace('<text ', '<text data-future="true" opacity="0.55" ') : text;
  }).join('');

  return `${bars}
    ${months}`;
}

function languageStrip(model: FinaleCardModel, y: number, height: number): string {
  const total = model.languages.reduce((sum, language) => sum + language.percentage, 0);
  if (total <= 0) return `<rect x="${MARGIN}" y="${y}" width="${INNER}" height="${height}" fill="${INK}" />`;

  let x = MARGIN;
  const bands = model.languages
    .map((language, index) => {
      const isLast = index === model.languages.length - 1;
      const width = isLast ? MARGIN + INNER - x : Math.round((language.percentage / total) * INNER);
      const band = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${BAND_FILLS[index % BAND_FILLS.length]}" />`;
      x += width;
      return band;
    })
    .join('');

  const legend = model.languages
    .slice(0, 3)
    .map((language) => `${language.name} ${Math.round(language.percentage)}%`)
    .join('   ');
  return `${bands}${plain(legend, MARGIN, y + height + 44, 28, { fill: GREY, weight: 450, maxWidth: INNER })}`;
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
  const tags = [...streak, ...model.badgeLabels.slice(0, 2)].join('  /  ');
  const totalLine =
    model.privateContributions > 0
      ? `contributions ${span}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions ${span}`;
  // The widest face runs about 0.64em per digit. The size follows the length, so the numeral is never squeezed.
  const totalSize = Math.round(Math.min(380, INNER / (Math.max(1, total.length) * 0.62)));
  const nameSize = 60;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <defs>
      <filter id="card-ink" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0" />
      </filter>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${PAPER}" />

    ${plain(model.productName, MARGIN, 108, 28, { weight: 600 })}
    ${plain(period, CARD_WIDTH - MARGIN, 108, 28, { anchor: 'end', fill: GREY, weight: 450 })}

    ${avatarMarkup(model, MARGIN, 190, 112)}
    ${displayText({ text: model.displayName, x: MARGIN + 144, y: 252, size: nameSize, maxWidth: INNER - 144, emPerChar: 0.6, weight: 300 })}
    ${plain(`@${model.login}`, MARGIN + 146, 292, 28, { fill: GREY, weight: 450 })}

    ${displayText({ text: total, x: MARGIN - 8, y: 340 + totalSize * 0.78, size: totalSize, maxWidth: INNER + 8, emPerChar: 0.62, fill: BLUE })}
    ${plain(totalLine, MARGIN, 340 + totalSize * 0.78 + 64, 36, { fill: GREY, weight: 350, maxWidth: INNER })}

    ${yearMarkup(model, 800, 150)}

    ${plain('Archetype', MARGIN, 1062, 28, { fill: GREY, weight: 450 })}
    ${displayText({ text: model.archetypeDisplayName, x: MARGIN - 3, y: 1148, size: 84, maxWidth: INNER, emPerChar: 0.6, weight: 200 })}
    ${tags ? plain(tags, MARGIN, 1196, 28, { fill: INK, weight: 450, maxWidth: INNER }) : ''}

    ${languageStrip(model, 1246, 14)}
  </svg>`;
}
