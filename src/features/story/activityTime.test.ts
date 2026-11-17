import { describe, expect, it } from 'vitest';

import { describeActivityTime } from './activityTime';

describe('describeActivityTime', () => {
  it('states the hour in UTC', () => {
    expect(describeActivityTime({ kind: 'PEAK_HOUR', utcHour: 3 })).toBe(
      'Issues, pull requests and reviews peak around 03:00 UTC.',
    );
  });

  it.each(['NIGHT', 'MORNING', 'AFTERNOON', 'EVENING'] as const)('never names a time of day for the %s band', (band) => {
    const copy = describeActivityTime({ kind: 'UTC_BAND', band });

    expect(copy).toMatch(/between \d{2}:\d{2} and \d{2}:\d{2} UTC\.$/);
    expect(copy).not.toMatch(/night|morning|afternoon|evening|late|early/i);
  });
});
