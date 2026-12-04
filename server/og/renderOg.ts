import { readFileSync } from 'node:fs';

import { Resvg } from '@resvg/resvg-js';
import satori, { type Font } from 'satori';

import { REPORTING_YEAR } from '../../shared/constants.js';
import { contourRings } from '../../shared/contourRings.js';
import type { FinaleCardModel } from '../../shared/finaleCardModel.js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** The share card's palette: a warm near-black ground, pale peach type, and near-black type on the glow's core. */
const GROUND = '#120f0d';
const INK = '#ffd9c9';
const DARK = '#1a0a08';
const PAD_X = 56;
const PAD_Y = 44;

/**
 * Satori reads woff, not woff2, and cannot do variable fonts, so static
 * cuts of the story's faces live beside this file. Each URL is spelled
 * out so Vercel's file tracer bundles it.
 */
let fonts: Font[] | undefined;
function loadFonts(): Font[] {
  fonts ??= [
    { name: 'Archivo', weight: 900, style: 'normal', data: readFileSync(new URL('./fonts/archivo-latin-900-normal.woff', import.meta.url)) },
    { name: 'Martian Mono', weight: 500, style: 'normal', data: readFileSync(new URL('./fonts/martian-mono-latin-500-normal.woff', import.meta.url)) },
  ];
  return fonts;
}

type Child = OgNode | string | number | null | false | undefined;
interface OgNode {
  type: string;
  props: Record<string, unknown>;
}

/** A tiny createElement. Satori takes plain objects, so the server needs no JSX. */
function h(type: string, style: Record<string, unknown>, ...children: Child[]): OgNode {
  const kids = children.filter((child) => child !== null && child !== false && child !== undefined);
  return { type, props: { style, children: kids.length === 1 ? kids[0] : kids } };
}

const mono = (text: string, size: number, color = INK) =>
  h('div', { display: 'flex', fontFamily: 'Martian Mono', fontSize: size, letterSpacing: size * 0.08, color }, text.toUpperCase());

/** The coral heat-map glow of the opening slide and the share card, stretched across the whole image. */
function glowMarkup(): string {
  const bands = contourRings('opening', 14)
    .map((band) => `<path d="${band.d}" fill="${band.color}" stroke="${band.color}" stroke-width="10" stroke-opacity="0.5"/>`)
    .join('');
  return `<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${GROUND}"/><g transform="translate(${OG_WIDTH / 2} ${OG_HEIGHT / 2 - 10}) scale(4.4 3)">${bands}</g>`;
}

function frame(...children: Child[]): OgNode {
  // Satori sizes boxes without their padding, so the inner box gets explicit
  // dimensions instead of the outer box getting padding.
  return h(
    'div',
    { width: OG_WIDTH, height: OG_HEIGHT, display: 'flex' },
    h(
      'div',
      {
        width: OG_WIDTH - PAD_X * 2,
        height: OG_HEIGHT - PAD_Y * 2,
        marginTop: PAD_Y,
        marginLeft: PAD_X,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      },
      ...children,
    ),
  );
}

/** Satori draws the type on a clear ground. The glow goes in underneath it before the PNG render. */
async function toPng(node: OgNode): Promise<Buffer> {
  const type = await satori(node as unknown as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: loadFonts(),
  });
  const svg = type.replace(/^<svg[^>]*>/, (open) => `${open}${glowMarkup()}`);
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render().asPng();
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Splits a headline into at most two lines of near-equal length, at a space. */
export function headlineLines(text: string): string[] {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.join(' ').length <= 12) return [words.join(' ')];
  let best = 1;
  for (let split = 1; split < words.length; split += 1) {
    const gap = (cut: number) => Math.abs(words.slice(0, cut).join(' ').length - words.slice(cut).join(' ').length);
    if (gap(split) < gap(best)) best = split;
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/** The headline, big and dark in the glow's core, sized so its longest line fits the width. */
function headline(kicker: string, text: string): OgNode {
  const lines = headlineLines(text);
  const longest = Math.max(...lines.map((line) => line.length));
  // Archivo Black capitals run about 0.72em wide.
  const size = Math.min(lines.length > 1 ? 120 : 150, Math.floor((OG_WIDTH - PAD_X * 2 - 40) / (longest * 0.72)));
  return h(
    'div',
    { display: 'flex', flexDirection: 'column', alignItems: 'center' },
    mono(kicker, 22, DARK),
    ...lines.map((line, index) =>
      h(
        'div',
        { display: 'flex', fontFamily: 'Archivo', fontSize: size, lineHeight: 0.92, letterSpacing: -size * 0.01, color: DARK, marginTop: index === 0 ? 14 : 0 },
        line,
      ),
    ),
  );
}

/** Up to three figures along the bottom. Missing ones are left out rather than shown as zero. */
function stats(entries: readonly [string, string][]): OgNode {
  return h(
    'div',
    { display: 'flex', justifyContent: 'space-around' },
    ...entries.map(([value, label]) =>
      h(
        'div',
        { display: 'flex', flexDirection: 'column', alignItems: 'center' },
        h('div', { display: 'flex', fontFamily: 'Archivo', fontSize: 56, lineHeight: 1, letterSpacing: -2, color: INK }, value),
        h('div', { display: 'flex', marginTop: 8 }, mono(truncate(label, 18), 16)),
      ),
    ),
  );
}

/** The bundled fonts cover Latin only. Other scripts and emoji would render as blank boxes. */
const LATIN_ONLY = /^[ -ɏ‐-‧]+$/;

/** The display name when the fonts can draw it, otherwise the login, which is always ASCII. */
export function ogDisplayName(model: Pick<FinaleCardModel, 'displayName' | 'login'>): string {
  return LATIN_ONLY.test(model.displayName) ? model.displayName : model.login;
}

/**
 * One user's link preview. The avatar arrives as a data URI or not at all,
 * so a slow GitHub avatar host can never fail the render.
 */
export function renderUserOgPng(model: FinaleCardModel, avatarDataUri: string | null): Promise<Buffer> {
  const avatarSize = 52;
  const name = ogDisplayName(model);
  const avatar: OgNode = avatarDataUri
    ? {
        type: 'img',
        props: {
          src: avatarDataUri,
          width: avatarSize,
          height: avatarSize,
          style: { flexShrink: 0, width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, objectFit: 'cover' },
        },
      }
    : h(
        'div',
        {
          flexShrink: 0,
          width: avatarSize,
          height: avatarSize,
          borderRadius: avatarSize / 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#3a1d1a',
          color: INK,
          fontFamily: 'Archivo',
          fontSize: 28,
        },
        name.slice(0, 1).toUpperCase(),
      );

  const period = model.isYearToDate ? `${model.year} so far` : String(model.year);
  const top = model.languages[0];
  const figures: [string, string][] = [
    [model.headlineTotal.toLocaleString('en-US'), model.headlineTotal === 1 ? 'contribution' : 'contributions'],
    ...(model.longestStreakDays > 0 ? [[String(model.longestStreakDays), 'day streak'] as [string, string]] : []),
    ...(top ? [[`${Math.round(top.percentage)}%`, top.name] as [string, string]] : []),
  ];

  return toPng(
    frame(
      h(
        'div',
        { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
        h('div', { display: 'flex', alignItems: 'center', gap: 18 }, avatar, mono(truncate(`${name} · ${period}`, 34), 20)),
        mono(model.productName, 20),
      ),
      headline('Coding type', model.archetypeDisplayName),
      stats(figures),
    ),
  );
}

/** The preview for every page that is not one user's story. */
export function renderSiteOgPng(): Promise<Buffer> {
  return toPng(
    frame(
      h('div', { display: 'flex', justifyContent: 'space-between' }, mono('Git Wrapped', 20), mono(String(REPORTING_YEAR), 20)),
      headline(`Your ${REPORTING_YEAR} on GitHub`, 'Git Wrapped'),
      h('div', { display: 'flex', justifyContent: 'center' }, mono('Type a username. Get the story.', 20)),
    ),
  );
}
