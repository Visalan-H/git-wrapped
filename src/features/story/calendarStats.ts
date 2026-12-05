import type { YearDay } from '../../../shared/yearShape';

/** Days of the report so far: every day up to and including the report's last date. */
export function daysSoFar(days: readonly YearDay[], to: string): YearDay[] {
  const last = to.slice(0, 10);
  return days.filter((day) => day.date <= last);
}

export interface DayRun {
  days: number;
  from: string;
  to: string;
}

/**
 * The longest run of empty days between two active days. Days before the first contribution or after the last
 * one are left out, so a late start or a quiet week right now never counts as a break.
 */
export function longestBreak(days: readonly YearDay[]): DayRun | null {
  let best: DayRun | null = null;
  let start = -1;
  let seenActive = false;
  days.forEach((day, index) => {
    if (day.count === 0) {
      if (seenActive && start < 0) start = index;
      return;
    }
    if (start >= 0) {
      const length = index - start;
      if (best === null || length > best.days) best = { days: length, from: days[start].date, to: days[index - 1].date };
    }
    seenActive = true;
    start = -1;
  });
  return best;
}

/** "Mar 4" from "2026-03-04". */
export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** The day after a date, as "2026-03-05". */
export function nextDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}
