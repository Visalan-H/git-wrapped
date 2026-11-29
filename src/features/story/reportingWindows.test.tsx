import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildFinaleCardModel } from '../../../shared/finaleCardModel';
import { renderFinaleCardSvg } from '../../../shared/finaleCardSvg';
import { localDateString } from '../../../shared/reportingWindow';
import { buildWrappedFixtureForToday } from '../../../tests/fixtures';
import { Summary } from './Summary';
import { MomentumSlide } from './slides/MomentumSlide';
import { ConsistencySlide } from './slides/ConsistencySlide';
import { reportTitle } from './storyModel';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface Scenario {
  name: string;
  now: string;
  zone: string;
  today: string;
  label: string;
  futureMonthCount: number;
  futureDays: number;
}

/** futureMonthCount counts months after the last covered day, taken from the end of the year backwards. */
const scenarios: Scenario[] = [
  { name: '30 Nov, UTC', now: '2026-11-30T12:00:00Z', zone: 'UTC', today: '2026-11-30', label: 'Jan 1 to Nov 29', futureMonthCount: 1, futureDays: 32 },
  { name: '18 Dec, UTC', now: '2026-12-18T12:00:00Z', zone: 'UTC', today: '2026-12-18', label: 'Jan 1 to Dec 17', futureMonthCount: 0, futureDays: 14 },
  { name: '31 Dec late evening, UTC', now: '2026-12-31T22:30:00Z', zone: 'UTC', today: '2026-12-31', label: 'Jan 1 to Dec 30', futureMonthCount: 0, futureDays: 1 },
  { name: '31 Dec late evening, India', now: '2026-12-31T22:30:00Z', zone: 'Asia/Kolkata', today: '2027-01-01', label: 'Your 2026 Git Wrapped', futureMonthCount: 0, futureDays: 0 },
  { name: '1 Jan next year, UTC', now: '2027-01-01T08:00:00Z', zone: 'UTC', today: '2027-01-01', label: 'Your 2026 Git Wrapped', futureMonthCount: 0, futureDays: 0 },
  { name: '1 Jan next year, UTC-12', now: '2027-01-01T08:00:00Z', zone: 'Etc/GMT+12', today: '2026-12-31', label: 'Jan 1 to Dec 30', futureMonthCount: 0, futureDays: 1 },
  { name: '1 Jan next year, UTC+14', now: '2027-01-01T11:00:00Z', zone: 'Pacific/Kiritimati', today: '2027-01-02', label: 'Your 2026 Git Wrapped', futureMonthCount: 0, futureDays: 0 },
  { name: '2 Jan of the reporting year, UTC+14', now: '2026-01-01T10:00:00Z', zone: 'Pacific/Kiritimati', today: '2026-01-02', label: 'Jan 1 to Jan 1', futureMonthCount: 11, futureDays: 364 },
  { name: '2 Jan of the reporting year, India', now: '2026-01-01T20:00:00Z', zone: 'Asia/Kolkata', today: '2026-01-02', label: 'Jan 1 to Jan 1', futureMonthCount: 11, futureDays: 364 },
];

afterEach(() => {
  vi.useRealTimers();
});

describe.each(scenarios)('$name', (scenario) => {
  function visitorData() {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(scenario.now));
    const today = localDateString(new Date(), scenario.zone);
    expect(today).toBe(scenario.today);
    return buildWrappedFixtureForToday(today);
  }

  it('titles the report with the real last day', () => {
    const data = visitorData();

    expect(data.reporting.displayLabel).toBe(scenario.label);
    expect(reportTitle(data)).toBe(
      scenario.label.startsWith('Your') ? "Atlas Coder's 2026 Git Wrapped" : `Atlas Coder's ${scenario.label}`,
    );
  });

  it('shows all twelve months in the summary, with only unstarted months marked', () => {
    render(<Summary data={visitorData()} onReturn={vi.fn()} />);

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(MONTHS);
    const notYet = rows.filter((row) => within(row).queryByText('Not yet'));
    expect(notYet.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(
      MONTHS.slice(12 - scenario.futureMonthCount),
    );
  });

  it('draws twelve month bars and labels the unstarted ones Not yet', () => {
    render(<MomentumSlide data={visitorData()} />);

    const bars = within(screen.getByRole('list', { name: 'Monthly contribution activity' })).getAllByRole('listitem');
    expect(bars).toHaveLength(12);
    const future = bars.filter((bar) => bar.className.includes('slide__month-bar--future'));
    expect(future.map((bar) => bar.getAttribute('aria-label'))).toEqual(
      MONTHS.slice(12 - scenario.futureMonthCount).map((month) => `${month}: Not yet`),
    );
    const elapsed = bars.filter((bar) => !bar.className.includes('slide__month-bar--future'));
    expect(elapsed).toHaveLength(12 - scenario.futureMonthCount);
    expect(elapsed.every((bar) => / contributions$/.test(bar.getAttribute('aria-label') ?? ''))).toBe(true);
  });

  it('draws the days after the last covered day as future cells', () => {
    const { container } = render(<ConsistencySlide data={visitorData()} />);

    expect(container.querySelectorAll('.consistency__grid--wide .year-grid__cell--future')).toHaveLength(
      scenario.futureDays,
    );
    expect(container.querySelectorAll('.consistency__grid--wide .year-grid__cell')).toHaveLength(365);
  });

  it('keeps all twelve month initials on the card and styles the unstarted ones apart', () => {
    const model = buildFinaleCardModel(visitorData());
    const svg = renderFinaleCardSvg(model);

    expect(model.futureMonths).toHaveLength(12);
    expect(model.futureMonths.filter(Boolean)).toHaveLength(scenario.futureMonthCount);
    expect(model.futureMonths.slice(0, 12 - scenario.futureMonthCount).some(Boolean)).toBe(false);
    expect(model.reportingLabel).toBe(scenario.label);
    expect(svg.match(/<text [^>]*font-size="20"[^>]*>[JFMASOND]<\/text>/g)).toHaveLength(12);
    expect((svg.match(/<text data-future="true"/g) ?? []).length).toBe(scenario.futureMonthCount);
  });
});
