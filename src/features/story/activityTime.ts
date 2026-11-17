import type { WrappedResponseV1 } from '../../../shared/contracts';

type ActivityTimeValue = Extract<WrappedResponseV1['activityTime'], { available: true }>['value'];

const BAND_RANGES: Record<Extract<ActivityTimeValue, { kind: 'UTC_BAND' }>['band'], string> = {
  NIGHT: '22:00 and 04:59',
  MORNING: '05:00 and 09:59',
  AFTERNOON: '10:00 and 16:59',
  EVENING: '17:00 and 21:59',
};

/**
 * GitHub reports event times in UTC with no author offset, so this states the
 * clock hour in UTC and never names a time of day.
 */
export function describeActivityTime(value: ActivityTimeValue): string {
  if (value.kind === 'PEAK_HOUR') {
    return `Issues, pull requests and reviews peak around ${String(value.utcHour).padStart(2, '0')}:00 UTC.`;
  }
  return `Issues, pull requests and reviews peak between ${BAND_RANGES[value.band]} UTC.`;
}
