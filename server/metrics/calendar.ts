import { thresholds } from '../../src/config/thresholds';

export type CalendarEntry = {
  date: string;
  count: number;
  weekday: number;
};

export type ReportingDateRange = {
  from: string;
  to: string;
};

export type MonthlyActivity = {
  month: number;
  count: number;
};

export type BiggestDays = {
  dates: string[];
  count: number;
  isTie: boolean;
};

export type LongestStreak =
  | { days: 0; from: null; to: null }
  | { days: number; from: string; to: string };

export type BusiestWeekdays = {
  weekdays: number[];
  count: number;
  isTie: boolean;
};

export type CalendarTotalConsistency = {
  derivedTotal: number;
  reportedTotal: number;
  isConsistent: boolean;
};

export type CalendarMetrics = {
  calendar: CalendarEntry[];
  monthlyActivity: MonthlyActivity[];
  biggestDays: BiggestDays;
  longestStreak: LongestStreak;
  busiestWeekdays: BusiestWeekdays;
  total: number;
};

export const UTC_ACTIVITY_BANDS = {
  NIGHT: [22, 23, 0, 1, 2, 3, 4],
  MORNING: [5, 6, 7, 8, 9],
  AFTERNOON: [10, 11, 12, 13, 14, 15, 16],
  EVENING: [17, 18, 19, 20, 21],
} as const;

export type UtcActivityBand = keyof typeof UTC_ACTIVITY_BANDS;

export type TimestampActivityInput = {
  timestamps: readonly string[];
  isComplete: boolean;
  isTrustworthy: boolean;
  minimumSampleSize?: number;
};

export type TimestampDistribution = {
  utcHourCounts: number[];
  utcBandCounts: Record<UtcActivityBand, number>;
};

export type ActivityTime =
  | {
      available: true;
      value: { kind: 'PEAK_HOUR'; utcHour: number } | { kind: 'UTC_BAND'; band: UtcActivityBand };
      sampleSize: number;
      isComplete: true;
    }
  | {
      available: false;
      value: null;
      sampleSize: number;
      isComplete: boolean;
      reason: 'INSUFFICIENT_DATA' | 'INCOMPLETE_DATA';
    };

export type TimestampActivityMetrics = {
  distribution: TimestampDistribution;
  activityTime: ActivityTime;
};

const DAY_MS = 24 * 60 * 60 * 1_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_MINIMUM_TIMESTAMP_SAMPLE_SIZE = thresholds.archetypes.nightOwl.minimumTimestampedActivities;

function parseCalendarDate(value: string): number | null {
  if (!DATE_PATTERN.test(value)) return null;

  const milliseconds = Date.parse(`${value}T00:00:00.000Z`);
  if (Number.isNaN(milliseconds)) return null;
  return new Date(milliseconds).toISOString().startsWith(value) ? milliseconds : null;
}

function dateFromUtcInstant(value: string): string {
  const milliseconds = Date.parse(value);
  if (Number.isNaN(milliseconds)) {
    throw new RangeError('Reporting range bounds must be valid UTC instants.');
  }
  return new Date(milliseconds).toISOString().slice(0, 10);
}

function rangeBounds(range: ReportingDateRange): { from: number; to: number } {
  const from = parseCalendarDate(dateFromUtcInstant(range.from));
  const to = parseCalendarDate(dateFromUtcInstant(range.to));
  if (from === null || to === null || from > to) {
    throw new RangeError('Reporting range must have ordered valid UTC bounds.');
  }
  return { from, to };
}

function greatestIndexes(values: readonly number[]): number[] {
  const greatest = Math.max(...values);
  return values.flatMap((value, index) => (value === greatest ? [index] : []));
}

/**
 * Clips entries to the reporting range, derives UTC weekdays, and retains one
 * deterministic value for duplicate dates without double-counting them.
 */
export function normalizeCalendarEntries(
  entries: readonly CalendarEntry[],
  range: ReportingDateRange,
): CalendarEntry[] {
  const { from, to } = rangeBounds(range);
  const byDate = new Map<string, CalendarEntry>();

  for (const entry of entries) {
    const dateMilliseconds = parseCalendarDate(entry.date);
    if (
      dateMilliseconds === null ||
      dateMilliseconds < from ||
      dateMilliseconds > to ||
      !Number.isInteger(entry.count) ||
      entry.count < 0
    ) {
      continue;
    }

    const normalized = {
      date: entry.date,
      count: entry.count,
      weekday: new Date(dateMilliseconds).getUTCDay(),
    };
    const previous = byDate.get(entry.date);
    if (!previous || normalized.count > previous.count) {
      byDate.set(entry.date, normalized);
    }
  }

  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date));
}

export function calculateMonthlyActivity(entries: readonly CalendarEntry[]): MonthlyActivity[] {
  const months = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, count: 0 }));
  for (const entry of entries) {
    const month = Number(entry.date.slice(5, 7));
    if (month >= 1 && month <= 12) months[month - 1].count += entry.count;
  }
  return months;
}

export function calculateBiggestDays(entries: readonly CalendarEntry[]): BiggestDays {
  const activeEntries = entries.filter((entry) => entry.count > 0);
  if (activeEntries.length === 0) return { dates: [], count: 0, isTie: false };

  const count = Math.max(...activeEntries.map((entry) => entry.count));
  const dates = activeEntries.filter((entry) => entry.count === count).map((entry) => entry.date);
  return { dates, count, isTie: dates.length > 1 };
}

export function calculateLongestStreak(entries: readonly CalendarEntry[]): LongestStreak {
  const activeEntries = entries.filter((entry) => entry.count > 0);
  if (activeEntries.length === 0) return { days: 0, from: null, to: null };

  let best = { days: 1, from: activeEntries[0].date, to: activeEntries[0].date };
  let current = { ...best };
  let previousMilliseconds = parseCalendarDate(activeEntries[0].date)!;

  for (const entry of activeEntries.slice(1)) {
    const milliseconds = parseCalendarDate(entry.date)!;
    if (milliseconds === previousMilliseconds + DAY_MS) {
      current.days += 1;
      current.to = entry.date;
    } else {
      current = { days: 1, from: entry.date, to: entry.date };
    }

    if (current.days > best.days) best = { ...current };
    previousMilliseconds = milliseconds;
  }

  return best;
}

export function calculateBusiestWeekdays(entries: readonly CalendarEntry[]): BusiestWeekdays {
  const totals = Array.from({ length: 7 }, () => 0);
  for (const entry of entries) totals[entry.weekday] += entry.count;

  const weekdays = greatestIndexes(totals);
  return { weekdays, count: totals[weekdays[0]], isTie: weekdays.length > 1 };
}

export function checkCalendarTotal(
  entries: readonly CalendarEntry[],
  reportedTotal: number,
): CalendarTotalConsistency {
  if (!Number.isInteger(reportedTotal) || reportedTotal < 0) {
    throw new RangeError('Reported calendar total must be a non-negative integer.');
  }
  const derivedTotal = entries.reduce((total, entry) => total + entry.count, 0);
  return { derivedTotal, reportedTotal, isConsistent: derivedTotal === reportedTotal };
}

export function calculateCalendarMetrics(
  entries: readonly CalendarEntry[],
  range: ReportingDateRange,
): CalendarMetrics {
  const calendar = normalizeCalendarEntries(entries, range);
  return {
    calendar,
    monthlyActivity: calculateMonthlyActivity(calendar),
    biggestDays: calculateBiggestDays(calendar),
    longestStreak: calculateLongestStreak(calendar),
    busiestWeekdays: calculateBusiestWeekdays(calendar),
    total: calendar.reduce((total, entry) => total + entry.count, 0),
  };
}

function emptyDistribution(): TimestampDistribution {
  return {
    utcHourCounts: Array.from({ length: 24 }, () => 0),
    utcBandCounts: { NIGHT: 0, MORNING: 0, AFTERNOON: 0, EVENING: 0 },
  };
}

function bandForUtcHour(hour: number): UtcActivityBand {
  if (hour <= 4 || hour >= 22) return 'NIGHT';
  if (hour <= 9) return 'MORNING';
  if (hour <= 16) return 'AFTERNOON';
  return 'EVENING';
}

/** Builds UTC-only event distributions and withholds a peak when its source is not trustworthy. */
export function calculateTimestampActivity(input: TimestampActivityInput): TimestampActivityMetrics {
  const distribution = emptyDistribution();
  let hasInvalidTimestamp = false;

  for (const timestamp of input.timestamps) {
    const milliseconds = Date.parse(timestamp);
    if (!timestamp.endsWith('Z') || Number.isNaN(milliseconds)) {
      hasInvalidTimestamp = true;
      continue;
    }
    const hour = new Date(milliseconds).getUTCHours();
    distribution.utcHourCounts[hour] += 1;
    distribution.utcBandCounts[bandForUtcHour(hour)] += 1;
  }

  const sampleSize = input.timestamps.length;
  const minimumSampleSize = input.minimumSampleSize ?? DEFAULT_MINIMUM_TIMESTAMP_SAMPLE_SIZE;
  if (!Number.isInteger(minimumSampleSize) || minimumSampleSize < 1) {
    throw new RangeError('Minimum timestamp sample size must be a positive integer.');
  }

  if (!input.isComplete) {
    return {
      distribution,
      activityTime: { available: false, value: null, sampleSize, isComplete: false, reason: 'INCOMPLETE_DATA' },
    };
  }
  if (hasInvalidTimestamp || !input.isTrustworthy || sampleSize < minimumSampleSize) {
    return {
      distribution,
      activityTime: { available: false, value: null, sampleSize, isComplete: true, reason: 'INSUFFICIENT_DATA' },
    };
  }

  const peakHours = greatestIndexes(distribution.utcHourCounts);
  if (peakHours.length === 1) {
    return {
      distribution,
      activityTime: {
        available: true,
        value: { kind: 'PEAK_HOUR', utcHour: peakHours[0] },
        sampleSize,
        isComplete: true,
      },
    };
  }

  const bands = Object.keys(distribution.utcBandCounts) as UtcActivityBand[];
  const peakBandCount = Math.max(...bands.map((band) => distribution.utcBandCounts[band]));
  const peakBands = bands.filter((band) => distribution.utcBandCounts[band] === peakBandCount);
  if (peakBands.length === 1) {
    return {
      distribution,
      activityTime: {
        available: true,
        value: { kind: 'UTC_BAND', band: peakBands[0] },
        sampleSize,
        isComplete: true,
      },
    };
  }

  return {
    distribution,
    activityTime: { available: false, value: null, sampleSize, isComplete: true, reason: 'INSUFFICIENT_DATA' },
  };
}
