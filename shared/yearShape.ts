import type { WrappedResponseV1 } from './contracts.js';

type CalendarEntry = WrappedResponseV1['calendar'][number];

export interface YearDay {
  date: string;
  count: number;
  /** 0 is Sunday, in UTC. */
  weekday: number;
  /** 0-based week column, with weeks starting on Sunday. */
  week: number;
  month: number;
  /** True for days after the report's last covered day. They are not zero-contribution days. */
  future: boolean;
}

const DAY_MS = 86_400_000;

/** True when a month starts after `through` (YYYY-MM-DD), so none of it is covered yet. */
export function isFutureMonth(year: number, month: number, through: string): boolean {
  return `${year}-${String(month).padStart(2, '0')}-01` > through;
}

/**
 * Expands a sparse contribution calendar into every day of the year, so the
 * artwork always draws a full-year shape. Missing days up to `through` count as
 * zero; days after it are marked future.
 */
export function fillYear(calendar: readonly CalendarEntry[], year: number, through: string): YearDay[] {
  const counts = new Map(calendar.map((entry) => [entry.date, entry.count]));
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const firstWeekday = new Date(start).getUTCDay();
  const days: YearDay[] = [];

  for (let time = start, index = 0; time < end; time += DAY_MS, index += 1) {
    const date = new Date(time);
    const iso = date.toISOString().slice(0, 10);
    days.push({
      date: iso,
      count: counts.get(iso) ?? 0,
      weekday: date.getUTCDay(),
      week: Math.floor((index + firstWeekday) / 7),
      month: date.getUTCMonth() + 1,
      future: iso > through,
    });
  }
  return days;
}

/** Contribution totals per calendar week (Sunday start), 53 or 54 entries. */
export function weeklyTotals(days: readonly YearDay[]): number[] {
  const weeks = (days[days.length - 1]?.week ?? -1) + 1;
  const totals = Array.from({ length: weeks }, () => 0);
  for (const day of days) totals[day.week] += day.count;
  return totals;
}

/** Per calendar week (Sunday start), true when every day of the week is after `through`. */
export function futureWeeks(days: readonly YearDay[]): boolean[] {
  const weeks = (days[days.length - 1]?.week ?? -1) + 1;
  const future = Array.from({ length: weeks }, () => true);
  for (const day of days) if (!day.future) future[day.week] = false;
  return future;
}

/** Contribution totals per weekday, index 0 is Sunday. */
export function weekdayTotals(calendar: readonly CalendarEntry[]): number[] {
  const totals = Array.from({ length: 7 }, () => 0);
  for (const entry of calendar) totals[entry.weekday] += entry.count;
  return totals;
}

/** Maps a count to one of four ink levels (0 is empty) relative to the busiest day. */
export function intensityLevel(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) return 0;
  const ratio = count / max;
  if (ratio > 0.75) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Inks used when a language has no usable colour of its own. */
export const FALLBACK_LANGUAGE_COLORS = ['#e3201b', '#ffd21f', '#fffdf8', '#8fa2ff', '#0b0b10', '#ff8f3d'] as const;

/** Returns a safe hex colour for a language, falling back to the house inks by rank. */
export function languageColor(color: string | null, index: number): string {
  if (color && HEX_COLOR.test(color)) return color;
  return FALLBACK_LANGUAGE_COLORS[index % FALLBACK_LANGUAGE_COLORS.length];
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const full = hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex;
  const r = Number.parseInt(full.slice(1, 3), 16);
  const g = Number.parseInt(full.slice(3, 5), 16);
  const b = Number.parseInt(full.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Picks whichever of the two inks reads better on the given ground. Pure
 * black and white are the defaults because one of them always reaches 4.5:1,
 * which the softer house inks do not on mid-tone language colours.
 */
export function readableInk(ground: string, dark = '#000000', light = '#ffffff'): string {
  return contrastRatio(ground, dark) >= contrastRatio(ground, light) ? dark : light;
}
