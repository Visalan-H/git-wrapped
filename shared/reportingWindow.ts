import { REPORTING_YEAR } from './constants.js';

/**
 * The one place that decides which days a report covers: from January 1 of the
 * reporting year through the visitor's last complete day. Server and browser
 * both call it, so the story, the card and the link preview agree.
 */
export interface ReportingWindow {
  year: typeof REPORTING_YEAR;
  from: string;
  /** End of the last covered day, as a UTC instant. */
  to: string;
  /** The last covered day, as YYYY-MM-DD. */
  through: string;
  /** Days from January 1 through `through`, inclusive. */
  elapsedDays: number;
  isYearToDate: boolean;
  displayLabel: string;
}

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseDate(value: string): number | null {
  if (!DATE_PATTERN.test(value)) return null;
  const milliseconds = Date.parse(`${value}T00:00:00.000Z`);
  if (Number.isNaN(milliseconds)) return null;
  return new Date(milliseconds).toISOString().startsWith(value) ? milliseconds : null;
}

const isoDate = (milliseconds: number) => new Date(milliseconds).toISOString().slice(0, 10);

/** The calendar date on the visitor's clock. Pass a zone only in tests; the browser's own zone is the default. */
export function localDateString(now: Date, timeZone?: string): string {
  // en-CA prints year-month-day, which is the format the API takes.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * Treats the visitor's date as untrusted. Zones run from UTC-12 to UTC+14, so a real date is never more than one day
 * from the server's UTC date. Anything else is pulled back to that range, and junk becomes the server date.
 */
export function clampVisitorDate(raw: string | null | undefined, serverNow: Date): string {
  const server = parseDate(isoDate(serverNow.getTime()))!;
  const requested = typeof raw === 'string' ? parseDate(raw) : null;
  if (requested === null) return isoDate(server);
  return isoDate(Math.min(Math.max(requested, server - DAY_MS), server + DAY_MS));
}

/** The window for a visitor whose date is `today`, or null while no day of the reporting year is complete. */
export function windowForVisitorDate(today: string): ReportingWindow | null {
  const todayMs = parseDate(today);
  if (todayMs === null) return null;

  const startMs = Date.UTC(REPORTING_YEAR, 0, 1);
  const lastDayMs = Date.UTC(REPORTING_YEAR, 11, 31);
  const throughMs = Math.min(todayMs - DAY_MS, lastDayMs);
  if (throughMs < startMs) return null;

  const through = isoDate(throughMs);
  const isYearToDate = throughMs < lastDayMs;
  const last = new Date(throughMs);
  return {
    year: REPORTING_YEAR,
    from: `${REPORTING_YEAR}-01-01T00:00:00.000Z`,
    to: `${through}T23:59:59.000Z`,
    through,
    elapsedDays: Math.round((throughMs - startMs) / DAY_MS) + 1,
    isYearToDate,
    displayLabel: isYearToDate
      ? `Jan 1 to ${MONTHS[last.getUTCMonth()]} ${last.getUTCDate()}`
      : `Your ${REPORTING_YEAR} Git Wrapped`,
  };
}
