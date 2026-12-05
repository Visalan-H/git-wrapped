import { render, screen } from '@testing-library/react';

import { buildWrappedFixture, calendarEntry } from '../../../../tests/fixtures';
import { BreakSlide } from './BreakSlide';

describe('BreakSlide', () => {
  it('shows the longest gap, its dates and the day back', () => {
    render(
      <BreakSlide
        data={buildWrappedFixture({
          calendar: [calendarEntry('2026-03-01', 2), calendarEntry('2026-03-12', 1), calendarEntry('2026-03-14', 4)],
        })}
      />,
    );

    expect(screen.getByText('10', { selector: '.visually-hidden' })).toBeInTheDocument();
    expect(screen.getByText('Mar 2 to Mar 11')).toBeInTheDocument();
    expect(screen.getByText('Then you came back on Mar 12.')).toBeInTheDocument();
  });

  it('lights every day of the break on the year calendar', () => {
    const { container } = render(
      <BreakSlide
        data={buildWrappedFixture({ calendar: [calendarEntry('2026-03-01', 2), calendarEntry('2026-03-12', 1)] })}
      />,
    );

    expect(container.querySelectorAll('.year-grid__cell')).toHaveLength(365);
    expect(container.querySelectorAll('.year-grid__cell--run')).toHaveLength(10);
  });

  it('says so when there was no day off', () => {
    render(<BreakSlide data={buildWrappedFixture()} />);

    expect(screen.getByText('No days off.')).toBeInTheDocument();
  });
});
