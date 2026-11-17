import { describe, expect, it } from 'vitest';

import { describeActivityTime } from './activityTime';

const utc = { timeZone: 'UTC', locale: 'en-US', now: new Date('2026-11-17T12:00:00Z') };
const kolkata = { timeZone: 'Asia/Kolkata', locale: 'en-US', now: new Date('2026-11-17T12:00:00Z') };

describe('describeActivityTime', () => {
  it('states the hour in UTC alone for a viewer on UTC', () => {
    expect(describeActivityTime({ kind: 'PEAK_HOUR', utcHour: 3 }, utc)).toBe(
      'Issues, PRs and reviews peak around 03:00 UTC.',
    );
  });

  it("adds the viewer's own clock", () => {
    expect(describeActivityTime({ kind: 'PEAK_HOUR', utcHour: 16 }, kolkata)).toBe(
      'Issues, PRs and reviews peak around 16:00 UTC, 9:30 PM your time.',
    );
  });

  it('follows daylight saving time for the day it runs', () => {
    const summer = { timeZone: 'America/New_York', locale: 'en-US', now: new Date('2026-07-01T12:00:00Z') };
    const winter = { ...summer, now: new Date('2026-12-01T12:00:00Z') };

    expect(describeActivityTime({ kind: 'PEAK_HOUR', utcHour: 16 }, summer)).toContain('12:00 PM your time');
    expect(describeActivityTime({ kind: 'PEAK_HOUR', utcHour: 16 }, winter)).toContain('11:00 AM your time');
  });

  it('gives a band in both clocks', () => {
    expect(describeActivityTime({ kind: 'UTC_BAND', band: 'NIGHT' }, kolkata)).toBe(
      'Issues, PRs and reviews peak between 22:00 and 04:59 UTC, 3:30 AM to 10:29 AM your time.',
    );
  });

  it.each(['NIGHT', 'MORNING', 'AFTERNOON', 'EVENING'] as const)('never names a time of day for the %s band', (band) => {
    const copy = describeActivityTime({ kind: 'UTC_BAND', band }, kolkata);

    expect(copy).toMatch(/between \d{2}:\d{2} and \d{2}:\d{2} UTC/);
    expect(copy).not.toMatch(/night|morning|afternoon|evening|late|early/i);
  });

  it('falls back to UTC alone for an unknown zone', () => {
    expect(describeActivityTime({ kind: 'PEAK_HOUR', utcHour: 3 }, { timeZone: 'Not/AZone' })).toBe(
      'Issues, PRs and reviews peak around 03:00 UTC.',
    );
  });
});
