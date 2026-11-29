import { describe, expect, it } from 'vitest';

import {
  contrastRatio,
  fillYear,
  futureWeeks,
  intensityLevel,
  isFutureMonth,
  languageColor,
  readableInk,
  weekdayTotals,
  weeklyTotals,
} from './yearShape.js';

const entry = (date: string, count: number) => ({ date, count, weekday: new Date(`${date}T00:00:00Z`).getUTCDay() });

describe('year shape helpers', () => {
  it('expands a sparse calendar into every day of the year', () => {
    const days = fillYear([entry('2026-01-05', 8), entry('2026-12-31', 2)], 2026, '2026-12-31');

    expect(days).toHaveLength(365);
    expect(days[0]).toMatchObject({ date: '2026-01-01', count: 0, weekday: 4, week: 0, month: 1 });
    expect(days[4]).toMatchObject({ date: '2026-01-05', count: 8, week: 1 });
    expect(days[364]).toMatchObject({ date: '2026-12-31', count: 2, month: 12 });
  });

  it('marks days after the last covered day as future, not as empty days', () => {
    const days = fillYear([entry('2026-12-17', 4)], 2026, '2026-12-17');

    expect(days).toHaveLength(365);
    expect(days[350]).toMatchObject({ date: '2026-12-17', count: 4, future: false });
    expect(days[351]).toMatchObject({ date: '2026-12-18', count: 0, future: true });
    expect(days.filter((day) => day.future)).toHaveLength(14);
    expect(days.filter((day) => !day.future && day.count === 0)).toHaveLength(350);
  });

  it('flags only weeks and months that are wholly after the last covered day', () => {
    const days = fillYear([], 2026, '2026-01-01');

    expect(isFutureMonth(2026, 1, '2026-01-01')).toBe(false);
    expect(isFutureMonth(2026, 2, '2026-01-31')).toBe(true);
    expect(isFutureMonth(2026, 12, '2026-12-01')).toBe(false);
    expect(futureWeeks(days).filter(Boolean)).toHaveLength(52);
    expect(futureWeeks(days)[0]).toBe(false);
  });

  it('handles a leap year', () => {
    expect(fillYear([], 2028, '2028-12-31')).toHaveLength(366);
  });

  it('totals by week and by weekday without losing contributions', () => {
    const calendar = [entry('2026-01-03', 3), entry('2026-01-04', 5), entry('2026-01-05', 7)];
    const weeks = weeklyTotals(fillYear(calendar, 2026, '2026-12-31'));

    expect(weeks.slice(0, 2)).toEqual([3, 12]);
    expect(weeks.reduce((sum, week) => sum + week, 0)).toBe(15);
    expect(weekdayTotals(calendar)).toEqual([5, 7, 0, 0, 0, 0, 3]);
  });

  it('maps counts to ink levels relative to the busiest day', () => {
    expect([0, 1, 3, 6, 8].map((count) => intensityLevel(count, 8))).toEqual([0, 1, 2, 3, 4]);
    expect(intensityLevel(5, 0)).toBe(0);
  });

  it('only passes real hex colours through to styles and markup', () => {
    expect(languageColor('#3178c6', 0)).toBe('#3178c6');
    expect(languageColor(null, 1)).toMatch(/^#[0-9a-f]{6}$/);
    expect(languageColor('red;background:url(x)', 2)).toMatch(/^#[0-9a-f]{6}$/);
    expect(languageColor('"/><script>', 9)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('picks an ink that meets WCAG AA on any language colour', () => {
    for (const ground of ['#3178c6', '#f1e05a', '#89e051', '#663399', '#000000', '#ffffff', '#dea584', '#3572A5']) {
      expect(contrastRatio(ground, readableInk(ground))).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('slide colour pairs', () => {
  const pairs: Record<string, [string, string]> = {
    opening: ['#ff4b1f', '#160b07'],
    glance: ['#f3eee2', '#1b2a9c'],
    momentum: ['#0e3b2e', '#ffd84a'],
    consistency: ['#f2b8c6', '#5a0f2e'],
    rhythm: ['#1b2a9c', '#f3eee2'],
    rhythmAccent: ['#1b2a9c', '#f2b8c6'],
    codeDna: ['#141414', '#f3eee2'],
    projects: ['#ffd84a', '#141414'],
  };

  it.each(Object.entries(pairs))('%s meets WCAG AA for body text', (_name, [ground, ink]) => {
    expect(contrastRatio(ground, ink)).toBeGreaterThanOrEqual(4.5);
  });
});
