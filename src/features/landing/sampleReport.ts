import type { WrappedResponseV1 } from '../../../shared/contracts';
import { REPORTING_WINDOW_END, REPORTING_WINDOW_START, REPORTING_YEAR } from '../../../shared/constants';

/**
 * A made-up developer for the landing-page preview. The calendar comes from a
 * fixed seed, and every figure below is derived from it, so the preview shows
 * a year that adds up.
 */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

const WEEKDAY_WEIGHT = [0.25, 1, 1.15, 1.35, 1.1, 0.85, 0.4];
const MONTH_WEIGHT = [0.7, 0.9, 1.5, 1.2, 0.8, 1, 0.55, 0.3, 1.1, 1.7, 1.25, 0.6];

function buildCalendar(): WrappedResponseV1['calendar'] {
  const random = seededRandom(2026);
  const calendar: WrappedResponseV1['calendar'] = [];
  const end = Date.UTC(REPORTING_YEAR + 1, 0, 1);

  for (let time = Date.UTC(REPORTING_YEAR, 0, 1); time < end; time += 86_400_000) {
    const date = new Date(time);
    const weekday = date.getUTCDay();
    const month = date.getUTCMonth();
    const day = date.getUTCDate();
    const inStreak = (month === 2 && day >= 2) || (month === 3 && day <= 4);
    const weight = WEEKDAY_WEIGHT[weekday] * MONTH_WEIGHT[month];
    const roll = random();

    let count = roll < 0.3 / Math.max(weight, 0.3) ? 0 : Math.round(roll * roll * 11 * weight);
    if (inStreak) count = Math.max(count, 1 + Math.round(random() * 5));
    if (month === 9 && day === 14) count = 31;

    calendar.push({ date: date.toISOString().slice(0, 10), count, weekday });
  }
  return calendar;
}

function longestRun(calendar: WrappedResponseV1['calendar']): WrappedResponseV1['longestStreak'] {
  let best = { days: 0, from: '', to: '' };
  let runStart = -1;
  calendar.forEach((entry, index) => {
    if (entry.count === 0) {
      runStart = -1;
      return;
    }
    if (runStart === -1) runStart = index;
    const days = index - runStart + 1;
    if (days > best.days) best = { days, from: calendar[runStart].date, to: entry.date };
  });
  return best.days === 0 ? { days: 0, from: null, to: null } : best;
}

const calendar = buildCalendar();
const total = calendar.reduce((sum, entry) => sum + entry.count, 0);
const monthlyActivity = Array.from({ length: 12 }, (_, index) => ({
  month: index + 1,
  count: calendar
    .filter((entry) => Number(entry.date.slice(5, 7)) === index + 1)
    .reduce((sum, entry) => sum + entry.count, 0),
}));
const biggestCount = Math.max(...calendar.map((entry) => entry.count));
const biggestDates = calendar.filter((entry) => entry.count === biggestCount).map((entry) => entry.date);
const weekdayTotals = Array.from({ length: 7 }, (_, weekday) =>
  calendar.filter((entry) => entry.weekday === weekday).reduce((sum, entry) => sum + entry.count, 0),
);
const busiestCount = Math.max(...weekdayTotals);
const busiest = weekdayTotals.flatMap((value, weekday) => (value === busiestCount ? [weekday] : []));

const pullRequests = Math.round(total * 0.11);
const reviews = Math.round(total * 0.07);
const issues = Math.round(total * 0.04);
const commits = total - pullRequests - reviews - issues;

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 96'%3E%3Crect width='96' height='96' fill='%23d9d2c3'/%3E%3Ccircle cx='48' cy='38' r='17' fill='%23555'/%3E%3Cpath d='M14 96c2-22 16-32 34-32s32 10 34 32z' fill='%23555'/%3E%3C/svg%3E";

const available = { available: true } as const;

export const sampleReport: WrappedResponseV1 = {
  schemaVersion: 1,
  profile: {
    login: 'ada-ships',
    displayName: 'Ada Ships',
    avatarUrl: AVATAR,
    githubUrl: 'https://github.com/',
  },
  reporting: {
    year: REPORTING_YEAR,
    from: REPORTING_WINDOW_START,
    to: REPORTING_WINDOW_END,
    through: `${REPORTING_YEAR}-12-31`,
    elapsedDays: 365,
    isYearToDate: false,
    displayLabel: `Your ${REPORTING_YEAR} Git Wrapped`,
  },
  totals: {
    contributions: total,
    commits: { available: true, count: commits },
    issues: { available: true, count: issues },
    pullRequests: { available: true, count: pullRequests },
    pullRequestReviews: { available: true, count: reviews },
  },
  calendar,
  monthlyActivity,
  biggestDays: { dates: biggestDates, count: biggestCount, isTie: biggestDates.length > 1 },
  longestStreak: longestRun(calendar),
  busiestWeekdays: { weekdays: busiest, count: busiestCount, isTie: busiest.length > 1 },
  activityTime: { available: true, value: { kind: 'PEAK_HOUR', utcHour: 15 }, sampleSize: 180, isComplete: true },
  languages: {
    available: true,
    values: [
      { rank: 1, name: 'TypeScript', bytes: 482_000, percentage: 48.2, color: '#3178c6' },
      { rank: 2, name: 'Rust', bytes: 231_000, percentage: 23.1, color: '#dea584' },
      { rank: 3, name: 'Python', bytes: 142_000, percentage: 14.2, color: '#3572A5' },
      { rank: 4, name: 'CSS', bytes: 91_000, percentage: 9.1, color: '#663399' },
      { rank: 5, name: 'Shell', bytes: 54_000, percentage: 5.4, color: '#89e051' },
    ],
    repositorySample: { examined: 14, totalPublic: 14, isComplete: true },
  },
  repositories: {
    available: true,
    values: [
      { rank: 1, owner: 'ada-ships', name: 'tide-table', githubUrl: 'https://github.com/', commitContributions: 412 },
      { rank: 2, owner: 'ada-ships', name: 'paper-router', githubUrl: 'https://github.com/', commitContributions: 268 },
      { rank: 3, owner: 'harbor-labs', name: 'signal-kit', githubUrl: 'https://github.com/', commitContributions: 131 },
      { rank: 4, owner: 'ada-ships', name: 'dotfiles', githubUrl: 'https://github.com/', commitContributions: 57 },
    ],
  },
  repositoriesCreated: { available: true, count: 6 },
  archetype: {
    id: 'consistency-champion',
    displayName: 'Consistency Champion',
    explanation: 'You kept a sustained public contribution streak.',
    evidence: ['Your longest contribution streak was 34 days.'],
  },
  badges: [
    { id: 'daily-driver', label: 'Daily Driver', evidence: ['Your longest contribution streak was 34 days.'] },
    { id: 'ship-it', label: 'Ship It', evidence: ['Public commits and pull requests passed 100.'] },
  ],
  availability: {
    commitTotal: available,
    issueTotal: available,
    pullRequestTotal: available,
    pullRequestReviewTotal: available,
    activityTime: available,
    languages: available,
    repositories: available,
    repositoriesCreated: available,
  },
};
