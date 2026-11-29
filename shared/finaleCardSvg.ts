import type { FinaleCardModel } from './finaleCardModel.js';
import { readableInk } from './yearShape.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const INK = '#141414';
const PAPER = '#f3eee2';
const VERMILION = '#ff4b1f';
const MARGIN = 64;
const INNER = CARD_WIDTH - MARGIN * 2;

/** Font stacks match the story. The fallbacks keep a standalone file legible. */
const DISPLAY = "'Archivo Variable', Archivo, 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Martian Mono Variable', 'Martian Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace";
const VOICE = "'Instrument Serif', 'Iowan Old Style', Georgia, 'Times New Roman', serif";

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
  return `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-size="${size}" font-weight="900" font-stretch="62%" style="font-stretch:62%" text-anchor="${anchor}" fill="${fill}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${escapeXml(text)}</text>`;
}

function mono(text: string, x: number, y: number, size: number, options: { fill?: string; anchor?: 'start' | 'end' } = {}): string {
  const { fill = INK, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="${MONO}" font-size="${size}" font-weight="500" letter-spacing="${(size * 0.06).toFixed(1)}" text-anchor="${anchor}" fill="${fill}">${escapeXml(text.toUpperCase())}</text>`;
}

function avatarMarkup(model: FinaleCardModel, x: number, y: number, size: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  // The initial sits under the photo, so a missing or blocked image still leaves a finished tile.
  const tile = `
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${INK}" />
    <text x="${x + size / 2}" y="${y + size / 2}" font-family="${DISPLAY}" font-size="${Math.round(size * 0.62)}" font-weight="900" font-stretch="62%" style="font-stretch:62%" text-anchor="middle" dominant-baseline="central" fill="${PAPER}">${initial}</text>`;

  if (!model.avatarUrl) return tile;

  return `${tile}
    <image href="${escapeXml(model.avatarUrl)}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice" filter="url(#card-ink)" />
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="none" stroke="${INK}" stroke-width="6" />`;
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
        return `<rect x="${Number(x) + 1}" y="${baseline - 11}" width="${Math.max(1, barWidth - 2)}" height="10" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3 3" data-future="true" />`;
      }
      const barHeight = total === 0 ? 6 : Math.round(14 + Math.sqrt(total / max) * (height - 14));
      return `<rect x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" fill="${total === 0 ? INK : VERMILION}" />`;
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) => {
    const text = mono(initial, Math.round(MARGIN + (index + 0.5) * (INNER / 12)), baseline + 38, 20, {
      fill: model.futureMonths[index] ? '#8a857a' : INK,
    });
    return model.futureMonths[index] ? text.replace('<text ', '<text data-future="true" ') : text;
  }).join('');

  return `${bars}
    <rect x="${MARGIN}" y="${baseline}" width="${INNER}" height="6" fill="${INK}" />
    ${months}`;
}

function tagsMarkup(labels: readonly string[], y: number): string {
  let x = MARGIN;
  return labels
    .map((label) => {
      const text = label.toUpperCase();
      const width = Math.round(text.length * 17.5 + 44);
      if (x + width > CARD_WIDTH - MARGIN) return '';
      const tag = `<rect x="${x + 2}" y="${y + 2}" width="${width - 4}" height="52" fill="none" stroke="${INK}" stroke-width="4" />${mono(label, x + 22, y + 37, 22)}`;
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
  const period = model.isYearToDate ? model.reportingLabel : String(model.year);
  const span = model.isYearToDate ? model.reportingLabel : `in ${model.year}`;
  const streak = model.longestStreakDays > 0 ? [`${model.longestStreakDays}-day streak`] : [];
  const tags = [...streak, ...model.badgeLabels.slice(0, 2)];
  const name = model.displayName.toUpperCase();
  const totalLine =
    model.privateContributions > 0
      ? `contributions ${span}, ${model.privateContributions.toLocaleString('en-US')} private`
      : `public contributions ${span}`;
  // The serif runs about 0.42em per character; a long line is squeezed to fit instead of overflowing.
  const totalLineFit =
    totalLine.length * 56 * 0.42 > INNER ? ` textLength="${INNER}" lengthAdjust="spacingAndGlyphs"` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${DISPLAY}">
    <defs>
      <filter id="card-ink" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer><feFuncR type="linear" slope="1.15" intercept="-0.04" /><feFuncG type="linear" slope="1.15" intercept="-0.04" /><feFuncB type="linear" slope="1.15" intercept="-0.04" /></feComponentTransfer>
      </filter>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${PAPER}" />

    ${mono(model.productName, MARGIN, 98, 26)}
    ${mono(period, CARD_WIDTH - MARGIN, 98, 26, { anchor: 'end' })}
    <rect x="${MARGIN}" y="124" width="${INNER}" height="6" fill="${INK}" />

    ${avatarMarkup(model, MARGIN, 166, 150)}
    ${displayText({ text: name, x: MARGIN + 178, y: 262, size: 104, maxWidth: INNER - 178, emPerChar: 0.47 })}
    ${mono(`@${model.login}`, MARGIN + 180, 306, 24)}

    ${displayText({ text: total, x: MARGIN - 8, y: 688, size: 440, maxWidth: INNER + 8, emPerChar: 0.44 })}
    <text x="${MARGIN}" y="852" font-family="${VOICE}" font-style="italic" font-size="56" fill="${INK}"${totalLineFit}>${escapeXml(totalLine)}</text>

    ${yearMarkup(model, 888, 108)}

    <rect x="${MARGIN}" y="1062" width="${INNER}" height="132" fill="${INK}" />
    ${mono('Archetype', CARD_WIDTH - MARGIN - 24, 1100, 18, { fill: PAPER, anchor: 'end' })}
    ${displayText({ text: model.archetypeDisplayName.toUpperCase(), x: MARGIN + 26, y: 1166, size: 104, maxWidth: INNER - 220, emPerChar: 0.47, fill: PAPER })}

    ${tagsMarkup(tags, 1216)}

    ${languageEdge(model, 1298, 52)}
  </svg>`;
}
