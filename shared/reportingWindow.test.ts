import { describe, expect, it } from 'vitest';

import { clampVisitorDate, localDateString, windowForVisitorDate } from './reportingWindow.js';

const KIRITIMATI = 'Pacific/Kiritimati'; // UTC+14
const BAKER = 'Etc/GMT+12'; // UTC-12
const KOLKATA = 'Asia/Kolkata'; // UTC+5:30

/** What a visitor in `zone` gets when they open the report at `instant`: the report's last day, or null before day one is over. */
function throughFor(instant: string, zone: string, serverInstant = instant): string | null {
  const today = clampVisitorDate(localDateString(new Date(instant), zone), new Date(serverInstant));
  return windowForVisitorDate(today)?.through ?? null;
}

describe('localDateString', () => {
  it('reads the calendar date in the visitor zone, not UTC', () => {
    expect(localDateString(new Date('2026-12-18T20:00:00Z'), KOLKATA)).toBe('2026-12-19');
    expect(localDateString(new Date('2026-12-18T20:00:00Z'), BAKER)).toBe('2026-12-18');
    expect(localDateString(new Date('2026-12-18T20:00:00Z'), KIRITIMATI)).toBe('2026-12-19');
  });
});

describe('windowForVisitorDate', () => {
  it('ends the window on the day before the visitor date', () => {
    const window = windowForVisitorDate('2026-12-18');
    expect(window).toMatchObject({
      year: 2026,
      from: '2026-01-01T00:00:00.000Z',
      through: '2026-12-17',
      to: '2026-12-17T23:59:59.000Z',
      isYearToDate: true,
      displayLabel: 'Jan 1 to Dec 17',
    });
    expect(window?.elapsedDays).toBe(351);
  });

  it('counts elapsed days from January 1 through the last complete day', () => {
    expect(windowForVisitorDate('2026-11-30')?.elapsedDays).toBe(333);
    expect(windowForVisitorDate('2026-01-02')?.elapsedDays).toBe(1);
  });

  it('covers the whole year from December 31 onward, including the next year', () => {
    for (const today of ['2027-01-01', '2027-06-01', '2031-01-01']) {
      expect(windowForVisitorDate(today)).toMatchObject({
        through: '2026-12-31',
        elapsedDays: 365,
        isYearToDate: false,
        displayLabel: 'Your 2026 Git Wrapped',
      });
    }
    expect(windowForVisitorDate('2026-12-31')).toMatchObject({ through: '2026-12-30', isYearToDate: true });
  });

  it('has no window on January 1 of the reporting year or before', () => {
    expect(windowForVisitorDate('2026-01-01')).toBeNull();
    expect(windowForVisitorDate('2025-12-31')).toBeNull();
  });
});

describe('clampVisitorDate', () => {
  const server = new Date('2026-12-18T12:00:00Z');

  it('accepts the server date and one day either side', () => {
    expect(clampVisitorDate('2026-12-18', server)).toBe('2026-12-18');
    expect(clampVisitorDate('2026-12-17', server)).toBe('2026-12-17');
    expect(clampVisitorDate('2026-12-19', server)).toBe('2026-12-19');
  });

  it('pulls a date further away back to the nearest allowed day', () => {
    expect(clampVisitorDate('2026-12-25', server)).toBe('2026-12-19');
    expect(clampVisitorDate('2026-01-05', server)).toBe('2026-12-17');
    expect(clampVisitorDate('1999-01-01', server)).toBe('2026-12-17');
  });

  it('falls back to the server date for missing or malformed input', () => {
    for (const bad of [undefined, null, '', ' ', 'today', '2026-13-01', '2026-02-30', '2026-12-18T00:00', "2026-12-18'; DROP", '12/18/2026']) {
      expect(clampVisitorDate(bad, server)).toBe('2026-12-18');
    }
  });
});

describe('the report end day for visitors in three zones', () => {
  it('on 30 November UTC', () => {
    const at = '2026-11-30T10:00:00Z';
    expect(throughFor(at, KOLKATA)).toBe('2026-11-29');
    expect(throughFor(at, KIRITIMATI)).toBe('2026-11-30');
    expect(throughFor(at, BAKER)).toBe('2026-11-28');
  });

  it('on 18 December UTC', () => {
    const at = '2026-12-18T10:00:00Z';
    expect(throughFor(at, KOLKATA)).toBe('2026-12-17');
    expect(throughFor(at, KIRITIMATI)).toBe('2026-12-18');
    expect(throughFor(at, BAKER)).toBe('2026-12-16');
  });

  it('late on 31 December UTC', () => {
    const at = '2026-12-31T20:00:00Z';
    expect(throughFor(at, KOLKATA)).toBe('2026-12-31');
    expect(throughFor(at, KIRITIMATI)).toBe('2026-12-31');
    expect(throughFor(at, BAKER)).toBe('2026-12-30');
  });

  it('on 1 January of the next year', () => {
    const at = '2027-01-01T10:00:00Z';
    expect(throughFor(at, KOLKATA)).toBe('2026-12-31');
    expect(throughFor(at, KIRITIMATI)).toBe('2026-12-31');
    // It is still 31 December on the UTC-12 clock, so that visitor's year is not over yet.
    expect(throughFor(at, BAKER)).toBe('2026-12-30');
  });

  it('on 1 January of the reporting year', () => {
    const at = '2026-01-01T10:00:00Z';
    expect(throughFor(at, KOLKATA)).toBeNull();
    expect(throughFor(at, KIRITIMATI)).toBe('2026-01-01');
    expect(throughFor(at, BAKER)).toBeNull();
  });

  it('ignores a visitor date that lies about being far in the future', () => {
    const today = clampVisitorDate('2027-06-01', new Date('2026-06-10T12:00:00Z'));
    expect(windowForVisitorDate(today)?.through).toBe('2026-06-10');
  });
});
