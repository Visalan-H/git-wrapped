import { render, screen } from '@testing-library/react';

import { buildWrappedFixture, calendarEntry } from '../../../../tests/fixtures';
import { ShowedUpSlide } from './ShowedUpSlide';

describe('ShowedUpSlide', () => {
  it('counts active days out of the whole year', () => {
    render(<ShowedUpSlide data={buildWrappedFixture()} />);

    expect(screen.getByText('2', { selector: '.visually-hidden' })).toBeInTheDocument();
    expect(screen.getByText('of 365 days.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '1% of days with a contribution' })).toBeInTheDocument();
  });

  it('counts only the days so far in a year-to-date report', () => {
    const data = buildWrappedFixture({
      calendar: [calendarEntry('2026-01-01', 1), calendarEntry('2026-01-10', 3), calendarEntry('2026-01-12', 0)],
    });
    render(
      <ShowedUpSlide data={{ ...data, reporting: { ...data.reporting, to: '2026-01-20T23:59:59.000Z', isYearToDate: true } }} />,
    );

    expect(screen.getByText('of 20 days so far.')).toBeInTheDocument();
    expect(screen.getByText('That is 10% of the year.')).toBeInTheDocument();
  });
});
