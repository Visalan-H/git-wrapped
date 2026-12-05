import { fillYear } from '../../../shared/yearShape';
import { daysSoFar, longestBreak, nextDate, shortDate } from './calendarStats';

function year(counts: Record<string, number>) {
  return fillYear(
    Object.entries(counts).map(([date, count]) => ({ date, count, weekday: new Date(`${date}T00:00:00Z`).getUTCDay() })),
    2026,
  );
}

describe('daysSoFar', () => {
  it('keeps every day up to the report end', () => {
    expect(daysSoFar(year({}), '2026-03-31T23:59:59.999Z')).toHaveLength(90);
    expect(daysSoFar(year({}), '2026-12-31T23:59:59.999Z')).toHaveLength(365);
  });
});

describe('longestBreak', () => {
  it('finds the longest empty run between two active days', () => {
    const run = longestBreak(year({ '2026-01-05': 1, '2026-01-09': 2, '2026-02-01': 3, '2026-02-03': 1 }));

    expect(run).toEqual({ days: 22, from: '2026-01-10', to: '2026-01-31' });
  });

  it('ignores the quiet days before the first and after the last contribution', () => {
    expect(longestBreak(year({ '2026-06-01': 1, '2026-06-03': 1 }))).toEqual({ days: 1, from: '2026-06-02', to: '2026-06-02' });
  });

  it('keeps the first of two equal breaks', () => {
    expect(longestBreak(year({ '2026-01-01': 1, '2026-01-03': 1, '2026-01-05': 1 }))?.from).toBe('2026-01-02');
  });

  it('returns null with no gap between active days', () => {
    expect(longestBreak(year({}))).toBeNull();
    expect(longestBreak(year({ '2026-04-01': 4 }))).toBeNull();
    expect(longestBreak(year({ '2026-04-01': 4, '2026-04-02': 1 }))).toBeNull();
  });
});

describe('dates', () => {
  it('formats a short date and steps to the next day across a month end', () => {
    expect(shortDate('2026-03-04')).toBe('Mar 4');
    expect(nextDate('2026-01-31')).toBe('2026-02-01');
  });
});
