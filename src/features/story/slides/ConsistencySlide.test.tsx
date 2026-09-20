import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { ConsistencySlide } from './ConsistencySlide';

describe('ConsistencySlide', () => {
  it('shows the longest streak and busiest weekday when there is no tie', () => {
    render(
      <ConsistencySlide
        data={buildWrappedFixture({
          longestStreak: { days: 12, from: '2026-01-01', to: '2026-01-12' },
          busiestWeekdays: { weekdays: [2], count: 20, isTie: false },
        })}
      />,
    );

    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText(/days in your longest streak/i)).toBeInTheDocument();
    expect(screen.getByText('Tuesday')).toBeInTheDocument();
    expect(screen.getByText(/is your busiest day of the week/i)).toBeInTheDocument();
  });

  it('shows a zero-day streak without judgmental copy', () => {
    render(<ConsistencySlide data={buildWrappedFixture({ longestStreak: { days: 0, from: null, to: null } })} />);

    expect(screen.getByText(/haven't started a streak yet/i)).toBeInTheDocument();
  });

  it('uses neutral tied copy for multiple busiest weekdays', () => {
    render(
      <ConsistencySlide
        data={buildWrappedFixture({ busiestWeekdays: { weekdays: [1, 3, 5], count: 10, isTie: true } })}
      />,
    );

    expect(screen.getByText(/equally active on monday, wednesday and friday/i)).toBeInTheDocument();
  });
});
