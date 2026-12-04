import type { WrappedResponseV1 } from '../../../shared/contracts';

/** Languages under this share read as 0.0% and still took a full band, so they fold into one "Other" band. */
export const SLIVER_PERCENT = 0.5;

export type LanguageBand = { name: string; percentage: number; color: string | null };

export function foldSlivers(values: readonly LanguageBand[]): LanguageBand[] {
  const kept = values.filter((language) => language.percentage >= SLIVER_PERCENT);
  const slivers = values.filter((language) => language.percentage < SLIVER_PERCENT);
  if (slivers.length === 0) return [...values];
  const other = slivers.reduce((sum, language) => sum + language.percentage, 0);
  return [...kept, { name: 'Other', percentage: other, color: null }];
}

/** "68.0", or "<0.1" for a share that would round to zero. */
export function formatShare(percentage: number): string {
  return percentage < 0.05 ? '<0.1' : percentage.toFixed(1);
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** "October 20" from "2026-10-20". */
export function formatLongDate(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** True for a month of a year-to-date report that has not started yet. */
export function isFutureMonth(reporting: WrappedResponseV1['reporting'], month: number): boolean {
  if (!reporting.isYearToDate) return false;
  return month > new Date(reporting.to).getUTCMonth() + 1;
}

/** Which public repositories the language mix comes from, said plainly. */
export function describeSample(examined: number, totalPublic: number): string {
  return examined >= totalPublic
    ? `Based on all ${totalPublic} of your public, non-fork repos.`
    : `Based on ${examined} of your ${totalPublic} public, non-fork repos.`;
}
