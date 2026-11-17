import type { WrappedResponseV1 } from '../../../shared/contracts';

type ActivityTimeValue = Extract<WrappedResponseV1['activityTime'], { available: true }>['value'];
type UtcBand = Extract<ActivityTimeValue, { kind: 'UTC_BAND' }>['band'];

const BAND_HOURS: Record<UtcBand, [start: number, end: number]> = {
  NIGHT: [22, 4],
  MORNING: [5, 9],
  AFTERNOON: [10, 16],
  EVENING: [17, 21],
};

export interface LocalTimeOptions {
  /** IANA zone of the viewer. Defaults to the browser's zone. */
  timeZone?: string;
  /** BCP 47 locale for the clock format. Defaults to the browser's locale. */
  locale?: string;
  /** The day whose offset applies, so daylight saving time is right. Defaults to today. */
  now?: Date;
}

function utcClock(hour: number, minute = 0): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The viewer's clock reading at a UTC hour and minute today, or null when their zone is UTC or unknown. */
function localClock(hour: number, minute: number, options: LocalTimeOptions): string | null {
  try {
    const now = options.now ?? new Date();
    const instant = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute));
    const format = (timeZone: string) =>
      new Intl.DateTimeFormat(options.locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(instant);
    const local = format(options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    return local === format('UTC') ? null : local;
  } catch {
    return null;
  }
}

/**
 * GitHub reports event times in UTC with no author offset. The UTC clock is
 * the fact; the viewer's own clock is added so nobody has to do the maths.
 * It never names a time of day, because the author may live elsewhere.
 */
export function describeActivityTime(value: ActivityTimeValue, options: LocalTimeOptions = {}): string {
  if (value.kind === 'PEAK_HOUR') {
    const local = localClock(value.utcHour, 0, options);
    const yours = local ? `, ${local} your time` : '';
    return `Issues, PRs and reviews peak around ${utcClock(value.utcHour)} UTC${yours}.`;
  }
  const [start, end] = BAND_HOURS[value.band];
  const localStart = localClock(start, 0, options);
  const localEnd = localClock(end, 59, options);
  const yours = localStart && localEnd ? `, ${localStart} to ${localEnd} your time` : '';
  return `Issues, PRs and reviews peak between ${utcClock(start)} and ${utcClock(end, 59)} UTC${yours}.`;
}
