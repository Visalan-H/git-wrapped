import type { FinaleCardModel } from './finaleCardModel.js';
import { readableInk } from './yearShape.js';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const INK = '#211d19';
const KRAFT = '#a9a296';
const WHITE = '#f4f0e6';
const ROSE = '#f1a9b8';
const SKY = '#9ccbe8';
const MUSTARD = '#eabd45';
const MINT = '#a8dbbf';
const SHADOW = 'rgba(33,29,25,0.3)';
const MARGIN = 64;
const INNER = CARD_WIDTH - MARGIN * 2;

/** Font stacks match the story. The fallbacks keep a standalone file legible. */
const DISPLAY = "'Instrument Serif', 'Iowan Old Style', Georgia, 'Times New Roman', serif";
const TEXT = "'Archivo Variable', Archivo, 'Helvetica Neue', Arial, sans-serif";

/** Escapes text for safe interpolation into SVG/XML content and attributes. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** A deterministic wobble in the range -1..1, so a torn edge is the same every time it is drawn. */
function jitter(seed: number, step: number): number {
  return Math.sin(seed * 12.9898 + step * 78.233) * 0.5 + Math.sin(seed * 3.1 + step * 1.7) * 0.5;
}

/** The corners of a rectangle with a ragged edge, as an SVG points list. */
function tornPoints(x: number, y: number, width: number, height: number, seed: number): string {
  const points: Array<[number, number]> = [];
  const amount = 7;
  const across = Math.max(6, Math.round(width / 70));
  const down = Math.max(4, Math.round(height / 70));
  for (let i = 0; i <= across; i += 1) points.push([x + (width * i) / across, y + jitter(seed, i) * amount]);
  for (let i = 1; i <= down; i += 1) points.push([x + width + jitter(seed + 1, i) * amount, y + (height * i) / down]);
  for (let i = across - 1; i >= 0; i -= 1) points.push([x + (width * i) / across, y + height + jitter(seed + 2, i) * amount]);
  for (let i = down - 1; i >= 1; i -= 1) points.push([x + jitter(seed + 3, i) * amount, y + (height * i) / down]);
  return points.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
}

/** A torn scrap with a flat offset shadow, tilted about its own centre. */
function scrap(options: { x: number; y: number; width: number; height: number; fill: string; angle: number; seed: number }): string {
  const { x, y, width, height, fill, angle, seed } = options;
  const points = tornPoints(x, y, width, height, seed);
  const transform = `rotate(${angle} ${x + width / 2} ${y + height / 2})`;
  return `<g transform="${transform}"><polygon points="${points}" fill="${SHADOW}" transform="translate(7 9)" /><polygon points="${points}" fill="${fill}" /><polygon points="${points}" fill="url(#card-fibre)" /></g>`;
}

/**
 * Display lines carry a textLength only when they would overrun, so a long line is squeezed to its
 * measure instead of leaving the card.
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
  const fit = natural > maxWidth ? ` textLength="${Math.round(maxWidth)}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${x}" y="${y}" font-family="${DISPLAY}" font-style="italic" font-size="${size}" font-weight="400" text-anchor="${anchor}" fill="${fill}"${fit}>${escapeXml(text)}</text>`;
}

function small(text: string, x: number, y: number, size: number, options: { fill?: string; anchor?: 'start' | 'end' | 'middle' } = {}): string {
  const { fill = INK, anchor = 'start' } = options;
  return `<text x="${x}" y="${y}" font-family="${TEXT}" font-size="${size}" font-weight="700" text-anchor="${anchor}" fill="${fill}">${escapeXml(text)}</text>`;
}

function avatarMarkup(model: FinaleCardModel, x: number, y: number, size: number): string {
  const initial = escapeXml(model.displayName.slice(0, 1).toUpperCase());
  const frame = 14;
  const inner = size - frame * 2;
  // The initial sits under the photo, so a missing or blocked image still leaves a finished print.
  const tile = `
    <g transform="rotate(-4 ${x + size / 2} ${y + size / 2})">
    <rect x="${x + 7}" y="${y + 9}" width="${size}" height="${size}" fill="${SHADOW}" />
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${WHITE}" />
    <rect x="${x + frame}" y="${y + frame}" width="${inner}" height="${inner}" fill="${SKY}" />
    <text x="${x + size / 2}" y="${y + size / 2}" font-family="${DISPLAY}" font-style="italic" font-size="${Math.round(size * 0.7)}" text-anchor="middle" dominant-baseline="central" fill="${INK}">${initial}</text>`;

  if (!model.avatarUrl) return `${tile}</g>`;

  return `${tile}
    <image href="${escapeXml(model.avatarUrl)}" x="${x + frame}" y="${y + frame}" width="${inner}" height="${inner}" preserveAspectRatio="xMidYMid slice" />
    </g>`;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function yearMarkup(model: FinaleCardModel, top: number, height: number): string {
  const weeks = model.weeklyContributions;
  const count = Math.max(1, weeks.length);
  const pad = 30;
  const pitch = (INNER - pad * 2) / count;
  const barWidth = Math.max(2, Math.floor(pitch * 0.72));
  const max = Math.max(1, ...weeks);
  const baseline = top + height;
  const left = MARGIN + pad;

  const bars = weeks
    .map((total, index) => {
      const x = (left + index * pitch).toFixed(1);
      if (model.futureWeeks[index]) {
        return `<rect x="${Number(x) + 1}" y="${baseline - 11}" width="${Math.max(1, barWidth - 2)}" height="10" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3 3" data-future="true" />`;
      }
      const barHeight = total === 0 ? 6 : Math.round(14 + Math.sqrt(total / max) * (height - 14));
      return `<rect x="${x}" y="${baseline - barHeight}" width="${barWidth}" height="${barHeight}" fill="${total === 0 ? INK : ROSE}" />`;
    })
    .join('');

  const months = MONTH_INITIALS.map((initial, index) => {
    const text = small(initial, Math.round(left + (index + 0.5) * ((INNER - pad * 2) / 12)), baseline + 40, 24, {
      fill: model.futureMonths[index] ? '#6b665c' : INK,
      anchor: 'middle',
    });
    return model.futureMonths[index] ? text.replace('<text ', '<text data-future="true" ') : text;
  }).join('');

  return `${scrap({ x: MARGIN, y: top - 36, width: INNER, height: height + 100, fill: WHITE, angle: -0.8, seed: 5 })}
    ${bars}
    <rect x="${left}" y="${baseline}" width="${INNER - pad * 2}" height="5" fill="${INK}" />
    ${months}`;
}

function tagsMarkup(labels: readonly string[], y: number): string {
  let x = MARGIN;
  return labels
    .map((label, index) => {
      const width = Math.round(label.length * 15 + 48);
      if (x + width > CARD_WIDTH - MARGIN) return '';
      const fill = index % 2 === 0 ? MUSTARD : SKY;
      const tag = `<g transform="rotate(${index % 2 === 0 ? -1.5 : 1.5} ${x + width / 2} ${y + 26})"><rect x="${x + 5}" y="${y + 6}" width="${width}" height="52" fill="${SHADOW}" /><rect x="${x}" y="${y}" width="${width}" height="52" fill="${fill}" stroke="${INK}" stroke-width="3" />${small(label, x + 24, y + 35, 24)}</g>`;
      x += width + 22;
      return tag;
    })
    .join('');
}

function languageEdge(model: FinaleCardModel, y: number, height: number): string {
  const total = model.languages.reduce((sum, language) => sum + language.percentage, 0);
  if (total <= 0) return `<rect x="0" y="${y}" width="${CARD_WIDTH}" height="${height}" fill="${INK}" clip-path="url(#card-tear)" />`;

  let x = 0;
  const bands = model.languages
    .map((language, index) => {
      const isLast = index === model.languages.length - 1;
      const width = isLast ? CARD_WIDTH - x : Math.round((language.percentage / total) * CARD_WIDTH);
      const band = `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${escapeXml(language.color)}" />`;
      const label = `${language.name} ${Math.round(language.percentage)}%`;
      const fits = width > label.length * 14 + 36;
      const text = fits ? small(label, x + 18, y + height / 2 + 14, 22, { fill: readableInk(language.color) }) : '';
      x += width;
      return band + text;
    })
    .join('');
  return `<g clip-path="url(#card-tear)">${bands}</g>`;
}

/** The ragged top edge of the language strip. */
function tearPath(y: number): string {
  const steps = 18;
  const points = [`0,${CARD_HEIGHT}`];
  for (let i = 0; i <= steps; i += 1) points.push(`${((CARD_WIDTH * i) / steps).toFixed(1)},${(y + jitter(11, i) * 6).toFixed(1)}`);
  points.push(`${CARD_WIDTH},${CARD_HEIGHT}`);
  return points.join(' ');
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
  // The sans runs about 0.52em per character; a long line is squeezed to fit instead of overflowing.
  const totalLineFit =
    totalLine.length * 36 * 0.52 > INNER - 80 ? ` textLength="${INNER - 80}" lengthAdjust="spacingAndGlyphs"` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" font-family="${TEXT}">
    <defs>
      <filter id="card-grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
        <feColorMatrix values="0 0 0 0 0.13  0 0 0 0 0.11  0 0 0 0 0.09  0 0 0 1.1 -0.42" />
      </filter>
      <filter id="card-grain-fine" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="3" />
        <feColorMatrix values="0 0 0 0 0.13  0 0 0 0 0.11  0 0 0 0 0.09  0 0 0 0.9 -0.4" />
      </filter>
      <pattern id="card-fibre" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" patternUnits="userSpaceOnUse"><rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" filter="url(#card-grain-fine)" opacity="0.55" /></pattern>
      <clipPath id="card-tear"><polygon points="${tearPath(1298)}" /></clipPath>
    </defs>
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${KRAFT}" />
    <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" filter="url(#card-grain)" />

    ${small(model.productName, MARGIN, 98, 30)}
    ${small(period, CARD_WIDTH - MARGIN, 98, 30, { anchor: 'end' })}
    <line x1="${MARGIN}" y1="124" x2="${MARGIN + INNER}" y2="124" stroke="${INK}" stroke-width="3" stroke-dasharray="14 10" />

    ${avatarMarkup(model, MARGIN + 6, 160, 164)}
    ${displayText({ text: model.displayName, x: MARGIN + 212, y: 262, size: 112, maxWidth: INNER - 220, emPerChar: 0.4 })}
    ${small(`@${model.login}`, MARGIN + 214, 312, 28)}

    ${scrap({ x: MARGIN - 14, y: 392, width: INNER + 28, height: 520, fill: SKY, angle: -2.2, seed: 2 })}
    ${displayText({ text: total, x: MARGIN + 18, y: 740, size: 400, maxWidth: INNER - 40, emPerChar: 0.46 })}
    <text x="${MARGIN + 40}" y="846" font-family="${TEXT}" font-weight="700" font-size="36" fill="${INK}"${totalLineFit}>${escapeXml(totalLine)}</text>

    ${yearMarkup(model, 1036, 66)}

    ${scrap({ x: MARGIN + 20, y: 1180, width: INNER - 40, height: 112, fill: MINT, angle: 1.4, seed: 9 })}
    ${small('Archetype', MARGIN + 52, 1214, 22)}
    ${displayText({ text: model.archetypeDisplayName, x: MARGIN + 50, y: 1272, size: 70, maxWidth: INNER - 120, emPerChar: 0.4 })}

    ${tagsMarkup(tags, 934)}

    ${languageEdge(model, 1304, 46)}
  </svg>`;
}
