import { describe, expect, it } from 'vitest';
import { getReportingWindow } from './dates';

describe('getReportingWindow', () => {
  it('deliberately rejects dates before the reporting year', () => {
    expect(() => getReportingWindow(new Date('2025-12-31T23:59:59.999Z'))).toThrow(
      RangeError,
    );
  });

  it('uses the current UTC instant before the inclusive year-end instant', () => {
    expect(getReportingWindow(new Date('2026-12-31T23:59:58.999Z'))).toEqual({
      year: 2026,
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-12-31T23:59:58.999Z',
      isYearToDate: true,
      displayLabel: '2026 so far',
    });
  });

  it('closes the window at the inclusive year-end instant', () => {
    const window = getReportingWindow(new Date('2026-12-31T23:59:59.000Z'));

    expect(window).toMatchObject({
      to: '2026-12-31T23:59:59.000Z',
      isYearToDate: false,
      displayLabel: '2026',
    });
  });

  it('keeps the closed window after year end', () => {
    expect(getReportingWindow(new Date('2027-01-01T00:00:00.000Z')).to).toBe(
      '2026-12-31T23:59:59.000Z',
    );
  });
});
