import { readFileSync } from 'node:fs';

import { Resvg } from '@resvg/resvg-js';
import satori, { type Font } from 'satori';

import { REPORTING_YEAR } from '../../shared/constants.js';
import type { FinaleCardModel } from '../../shared/finaleCardModel.js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const INK = '#141414';
const PAPER = '#f3eee2';
const VERMILION = '#ff4b1f';
const PAD_X = 64;
const PAD_TOP = 52;
const PAD_BOTTOM = 48;
const BARS_HEIGHT = 120;

/**
 * Satori reads woff, not woff2, and cannot do variable fonts, so static
 * cuts of the story's three faces live beside this file. Each URL is spelled
 * out so Vercel's file tracer bundles it.
 */
let fonts: Font[] | undefined;
function loadFonts(): Font[] {
  fonts ??= [
    { name: 'Archivo', weight: 900, style: 'normal', data: readFileSync(new URL('./fonts/archivo-latin-900-normal.woff', import.meta.url)) },
    { name: 'Martian Mono', weight: 500, style: 'normal', data: readFileSync(new URL('./fonts/martian-mono-latin-500-normal.woff', import.meta.url)) },
    { name: 'Instrument Serif', weight: 400, style: 'italic', data: readFileSync(new URL('./fonts/instrument-serif-latin-400-italic.woff', import.meta.url)) },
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
  h('div', { fontFamily: 'Martian Mono', fontSize: size, letterSpacing: size * 0.06, color }, text.toUpperCase());

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const FUTURE_INK = '#8a857a';

/** The year as weekly bars, drawn the same way as the share card. */
function yearBars(weeks: readonly number[], futureWeeks: readonly boolean[], futureMonths: readonly boolean[]): OgNode {
  const max = Math.max(1, ...weeks);
  return h(
    'div',
    { display: 'flex', flexDirection: 'column', width: '100%' },
    h(
      'div',
      { display: 'flex', alignItems: 'flex-end', height: BARS_HEIGHT, gap: 5 },
      ...weeks.map((total, index) =>
        futureWeeks[index]
          ? h('div', { flexGrow: 1, height: 10, border: `2px dashed ${INK}` })
          : h('div', {
              flexGrow: 1,
              height: total === 0 ? 5 : Math.round(12 + Math.sqrt(total / max) * (BARS_HEIGHT - 12)),
              backgroundColor: total === 0 ? INK : VERMILION,
            }),
      ),
    ),
    h('div', { height: 6, backgroundColor: INK }),
    h(
      'div',
      { display: 'flex', marginTop: 8 },
      ...MONTH_INITIALS.map((initial, index) =>
        h('div', { flexGrow: 1, flexBasis: 0, justifyContent: 'center' }, mono(initial, 18, futureMonths[index] ? FUTURE_INK : INK)),
      ),
    ),
  );
}

function header(right: string): OgNode {
  return h(
    'div',
    { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    mono(`Git Wrapped · ${REPORTING_YEAR}`, 22, VERMILION),
    mono(right, 22),
  );
}

function frame(...children: Child[]): OgNode {
  // Satori sizes boxes without their padding, so the inner box gets explicit
  // dimensions instead of the outer box getting padding.
  return h(
    'div',
    { width: OG_WIDTH, height: OG_HEIGHT, display: 'flex', backgroundColor: PAPER, color: INK },
    h(
      'div',
      {
        width: OG_WIDTH - PAD_X * 2,
        height: OG_HEIGHT - PAD_TOP - PAD_BOTTOM,
        marginTop: PAD_TOP,
        marginLeft: PAD_X,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      },
      ...children,
    ),
  );
}

async function toPng(node: OgNode): Promise<Buffer> {
  const svg = await satori(node as unknown as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: loadFonts(),
  });
  return new Resvg(svg, { fitTo: { mode: 'width', value: OG_WIDTH } }).render().asPng();
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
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
  const avatarSize = 176;
  const name = ogDisplayName(model);
  const avatar: OgNode = avatarDataUri
    ? {
        type: 'img',
        props: {
          src: avatarDataUri,
          width: avatarSize,
          height: avatarSize,
          style: { flexShrink: 0, width: avatarSize, height: avatarSize, border: `6px solid ${INK}`, objectFit: 'cover' },
        },
      }
    : h(
        'div',
        {
          flexShrink: 0,
          width: avatarSize,
          height: avatarSize,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: INK,
          color: PAPER,
          fontFamily: 'Archivo',
          fontSize: 110,
        },
        name.slice(0, 1).toUpperCase(),
      );

  const streak = model.longestStreakDays > 0 ? ` · ${model.longestStreakDays}-day streak` : '';

  return toPng(
    frame(
      header(`@${model.login}`),
      h(
        'div',
        { display: 'flex', alignItems: 'center', gap: 44 },
        avatar,
        h(
          'div',
          { display: 'flex', flexDirection: 'column' },
          h('div', { fontFamily: 'Archivo', fontSize: 40, lineHeight: 1 }, truncate(name, 30)),
          h(
            'div',
            { fontFamily: 'Archivo', fontSize: 132, lineHeight: 1, marginTop: 6, color: VERMILION },
            model.headlineTotal.toLocaleString('en-US'),
          ),
          mono(
            `${model.headlineTotal === 1 ? 'contribution' : 'contributions'} · ${model.isYearToDate ? model.reportingLabel : model.year}`,
            22,
          ),
          h(
            'div',
            { fontFamily: 'Instrument Serif', fontStyle: 'italic', fontSize: 44, marginTop: 10 },
            truncate(`${model.archetypeDisplayName}${streak}`, 46),
          ),
        ),
      ),
      yearBars(model.weeklyContributions, model.futureWeeks, model.futureMonths),
    ),
  );
}

/** A made-up but plausible year for the site-wide preview. Deterministic, so the PNG is stable. */
function sampleYear(): number[] {
  return Array.from({ length: 52 }, (_, week) => {
    const wave = Math.sin(week / 4.2) * 0.5 + Math.sin(week / 1.7) * 0.3 + 0.9;
    return week % 11 === 6 ? 0 : Math.max(0, Math.round(wave * 20));
  });
}

/** The preview for every page that is not one user's story. */
export function renderSiteOgPng(): Promise<Buffer> {
  return toPng(
    frame(
      header('Your year in code'),
      h(
        'div',
        { display: 'flex', flexDirection: 'column' },
        h('div', { fontFamily: 'Archivo', fontSize: 150, lineHeight: 0.95 }, 'Git Wrapped'),
        h(
          'div',
          { fontFamily: 'Instrument Serif', fontStyle: 'italic', fontSize: 64, color: VERMILION, marginTop: 8 },
          `your ${REPORTING_YEAR} on GitHub, as a story`,
        ),
      ),
      yearBars(sampleYear(), [], Array.from({ length: 12 }, () => false)),
    ),
  );
}
