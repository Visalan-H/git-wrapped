import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { buildWrappedFixture } from '../../../tests/fixtures';
import { Summary } from './Summary';

describe('Summary', () => {
  it('shows every metric in a normal document flow with real headings', () => {
    render(<Summary data={buildWrappedFixture()} onReturn={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Totals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Monthly activity' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/28/)).toBeInTheDocument();
  });

  it('omits unavailable metrics instead of showing a misleading zero', () => {
    render(
      <Summary
        data={buildWrappedFixture({
          languages: { available: false, values: null, repositorySample: null, reason: 'NOT_FETCHED' },
        })}
        onReturn={vi.fn()}
      />,
    );

    expect(screen.getByText('Language composition is not available.')).toBeInTheDocument();
  });

  it('formats counts, dates and language shares the way the slides do', () => {
    render(
      <Summary
        data={buildWrappedFixture({
          totals: {
            contributions: 12_345,
            commits: { available: true, count: 3_600 },
            issues: { available: true, count: 4 },
            pullRequests: { available: true, count: 1_024 },
            pullRequestReviews: { available: true, count: 2 },
          },
          biggestDays: { dates: ['2026-10-20'], count: 1_068, isTie: false },
          longestStreak: { days: 104, from: '2026-06-30', to: '2026-10-11' },
          languages: {
            available: true,
            values: [
              { rank: 1, name: 'C', bytes: 9_800, percentage: 99.2, color: '#555555' },
              { rank: 2, name: 'Shell', bytes: 5, percentage: 0.04, color: '#89e051' },
              { rank: 3, name: 'Python', bytes: 76, percentage: 0.76, color: '#3572a5' },
            ],
            repositorySample: { examined: 9, totalPublic: 9, isComplete: true },
          },
        })}
        onReturn={vi.fn()}
      />,
    );

    expect(screen.getByText('12,345 public contributions.')).toBeInTheDocument();
    expect(screen.getByText('Commits: 3,600')).toBeInTheDocument();
    expect(screen.getByText('Pull requests: 1,024')).toBeInTheDocument();
    expect(screen.getByText(/October 20, with 1,068 contributions\./)).toBeInTheDocument();
    expect(screen.getByText('Longest streak: 104 days in a row, June 30 to October 11.')).toBeInTheDocument();
    expect(screen.getByText('Python: 0.8%')).toBeInTheDocument();
    expect(screen.getByText('Other: <0.1%')).toBeInTheDocument();
    expect(screen.queryByText(/Shell/)).not.toBeInTheDocument();
    expect(screen.queryByText(/2026-10-20/)).not.toBeInTheDocument();
  });

  it('says which counts are public when private work is in the total', () => {
    const data = buildWrappedFixture();
    render(<Summary data={{ ...data, totals: { ...data.totals, privateContributions: 1_252 } }} onReturn={vi.fn()} />);

    expect(screen.getByText(/including 1,252 private\./)).toBeInTheDocument();
    expect(screen.getByText('Your public work by type:')).toBeInTheDocument();
  });

  it('marks months that have not started yet instead of showing zero', () => {
    const data = buildWrappedFixture();
    render(
      <Summary
        data={{ ...data, reporting: { ...data.reporting, isYearToDate: true, to: '2026-11-17T08:00:00.000Z' } }}
        onReturn={vi.fn()}
      />,
    );

    expect(screen.getByRole('row', { name: 'December Not yet' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'November 0' })).toBeInTheDocument();
  });

  it('explains a missing rhythm in plain words', () => {
    render(
      <Summary
        data={buildWrappedFixture({
          activityTime: { available: false, value: null, sampleSize: 0, isComplete: true, reason: 'INSUFFICIENT_DATA' },
        })}
        onReturn={vi.fn()}
      />,
    );

    expect(screen.getByText('Not enough issues, pull requests or reviews to find your peak hours.')).toBeInTheDocument();
  });

  it('calls onReturn from the back control', () => {
    const onReturn = vi.fn();
    render(<Summary data={buildWrappedFixture()} onReturn={onReturn} />);

    fireEvent.click(screen.getByRole('button', { name: /back to the story/i }));

    expect(onReturn).toHaveBeenCalledOnce();
  });
});
