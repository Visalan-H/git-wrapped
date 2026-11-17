import { describe, expect, it } from 'vitest';
import {
  calculateCalendarMetrics,
  calculateTimestampActivity,
  checkCalendarTotal,
} from './calendar.js';

const year = {
  from: '2026-01-01T00:00:00.000Z',
  to: '2026-12-31T23:59:59.000Z',
};

describe('calendar metrics', () => {
  it('returns truthful empty-calendar metrics and preserves zero months', () => {
    const metrics = calculateCalendarMetrics([], year);

    expect(metrics.monthlyActivity).toEqual(
      Array.from({ length: 12 }, (_, index) => ({ month: index + 1, count: 0 })),
    );
    expect(metrics.biggestDays).toEqual({ dates: [], count: 0, isTie: false });
    expect(metrics.longestStreak).toEqual({ days: 0, from: null, to: null });
    expect(metrics.busiestWeekdays).toEqual({
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      count: 0,
      isTie: true,
    });
  });

  it('calculates all metrics for one active UTC day', () => {
    const metrics = calculateCalendarMetrics([{ date: '2026-01-01', count: 3, weekday: 0 }], year);

    expect(metrics.calendar).toEqual([{ date: '2026-01-01', count: 3, weekday: 4 }]);
    expect(metrics.monthlyActivity[0]).toEqual({ month: 1, count: 3 });
    expect(metrics.biggestDays).toEqual({ dates: ['2026-01-01'], count: 3, isTie: false });
    expect(metrics.longestStreak).toEqual({ days: 1, from: '2026-01-01', to: '2026-01-01' });
    expect(metrics.busiestWeekdays).toEqual({ weekdays: [4], count: 3, isTie: false });
  });

  it('keeps streaks consecutive across month boundaries', () => {
    const metrics = calculateCalendarMetrics([
      { date: '2026-01-31', count: 1, weekday: 6 },
      { date: '2026-02-01', count: 1, weekday: 0 },
      { date: '2026-02-02', count: 1, weekday: 1 },
    ], year);

    expect(metrics.longestStreak).toEqual({ days: 3, from: '2026-01-31', to: '2026-02-02' });
  });

  it('clips year-boundary activity to reporting dates', () => {
    const metrics = calculateCalendarMetrics([
      { date: '2025-12-31', count: 1, weekday: 3 },
      { date: '2026-01-01', count: 1, weekday: 4 },
      { date: '2026-01-02', count: 1, weekday: 5 },
      { date: '2027-01-01', count: 1, weekday: 5 },
    ], {
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-02T23:59:59.000Z',
    });

    expect(metrics.calendar.map((entry) => entry.date)).toEqual(['2026-01-01', '2026-01-02']);
    expect(metrics.longestStreak).toEqual({ days: 2, from: '2026-01-01', to: '2026-01-02' });
  });

  it('sorts, de-duplicates, and does not bridge missing dates', () => {
    const metrics = calculateCalendarMetrics([
      { date: '2026-01-03', count: 1, weekday: 6 },
      { date: '2026-01-01', count: 2, weekday: 4 },
      { date: '2026-01-01', count: 1, weekday: 4 },
    ], year);

    expect(metrics.calendar).toEqual([
      { date: '2026-01-01', count: 2, weekday: 4 },
      { date: '2026-01-03', count: 1, weekday: 6 },
    ]);
    expect(metrics.longestStreak).toEqual({ days: 1, from: '2026-01-01', to: '2026-01-01' });
    expect(metrics.total).toBe(3);
  });

  it('preserves biggest-day and weekday ties', () => {
    const metrics = calculateCalendarMetrics([
      { date: '2026-01-05', count: 4, weekday: 1 },
      { date: '2026-01-06', count: 4, weekday: 2 },
    ], year);

    expect(metrics.biggestDays).toEqual({
      dates: ['2026-01-05', '2026-01-06'],
      count: 4,
      isTie: true,
    });
    expect(metrics.busiestWeekdays).toEqual({ weekdays: [1, 2], count: 4, isTie: true });
  });

  it('uses UTC calendar dates and weekdays rather than the machine timezone', () => {
    const metrics = calculateCalendarMetrics([{ date: '2026-01-01', count: 1, weekday: 0 }], year);

    expect(metrics.calendar[0]).toEqual({ date: '2026-01-01', count: 1, weekday: 4 });
    expect(metrics.busiestWeekdays.weekdays).toEqual([4]);
  });

  it('reports calendar totals consistently without masking disagreement', () => {
    const calendar = calculateCalendarMetrics([{ date: '2026-04-01', count: 2, weekday: 3 }], year).calendar;

    expect(checkCalendarTotal(calendar, 2)).toEqual({
      derivedTotal: 2,
      reportedTotal: 2,
      isConsistent: true,
    });
    expect(checkCalendarTotal(calendar, 3)).toEqual({
      derivedTotal: 2,
      reportedTotal: 3,
      isConsistent: false,
    });
  });
});

describe('timestamp activity metrics', () => {
  it('returns UTC hour and broad-band distributions', () => {
    const metrics = calculateTimestampActivity({
      timestamps: ['2026-01-01T22:00:00.000Z', '2026-01-02T22:30:00.000Z', '2026-01-02T06:00:00.000Z'],
      isComplete: true,
      isTrustworthy: true,
      minimumSampleSize: 1,
    });

    expect(metrics.distribution.utcHourCounts[22]).toBe(2);
    expect(metrics.distribution.utcHourCounts[6]).toBe(1);
    expect(metrics.distribution.utcBandCounts).toEqual({ NIGHT: 2, MORNING: 1, AFTERNOON: 0, EVENING: 0 });
    expect(metrics.activityTime).toEqual({
      available: true,
      value: { kind: 'PEAK_HOUR', utcHour: 22 },
      sampleSize: 3,
      isComplete: true,
    });
  });

  it('uses a unique broad band instead of arbitrarily selecting a tied peak hour', () => {
    const metrics = calculateTimestampActivity({
      timestamps: ['2026-01-01T22:00:00.000Z', '2026-01-01T23:00:00.000Z'],
      isComplete: true,
      isTrustworthy: true,
      minimumSampleSize: 1,
    });

    expect(metrics.activityTime).toMatchObject({
      available: true,
      value: { kind: 'UTC_BAND', band: 'NIGHT' },
    });
  });

  it('withholds timestamp activity when event pagination is incomplete', () => {
    const metrics = calculateTimestampActivity({
      timestamps: ['2026-01-01T22:00:00.000Z'],
      isComplete: false,
      isTrustworthy: true,
      minimumSampleSize: 1,
    });

    expect(metrics.activityTime).toEqual({
      available: false,
      value: null,
      sampleSize: 1,
      isComplete: false,
      reason: 'INCOMPLETE_DATA',
    });
  });

  it('withholds timestamp activity for untrustworthy or undersized sources', () => {
    const input = {
      timestamps: ['2026-01-01T22:00:00.000Z'],
      isComplete: true,
      isTrustworthy: false,
      minimumSampleSize: 2,
    };

    expect(calculateTimestampActivity(input).activityTime).toMatchObject({
      available: false,
      reason: 'INSUFFICIENT_DATA',
      isComplete: true,
    });
  });
});
