import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { ConsistencySlide } from './ConsistencySlide';

describe('ConsistencySlide', () => {
  it('shows the longest streak and its dates', () => {
    render(
      <ConsistencySlide
        data={buildWrappedFixture({
          longestStreak: { days: 12, from: '2026-01-01', to: '2026-01-12' },
        })}
      />,
    );

    expect(screen.getByText('12', { selector: '.visually-hidden' })).toBeInTheDocument();
    expect(screen.getByText(/days in your longest streak/i)).toBeInTheDocument();
    expect(screen.getByText('Jan 1 to Jan 12')).toBeInTheDocument();
  });

  it('shows a zero-day streak without judgmental copy', () => {
    render(<ConsistencySlide data={buildWrappedFixture({ longestStreak: { days: 0, from: null, to: null } })} />);

    expect(screen.getByText(/haven't started a streak yet/i)).toBeInTheDocument();
  });

  it('inks every day of the longest streak on the calendar', () => {
    const { container } = render(
      <ConsistencySlide data={buildWrappedFixture({ longestStreak: { days: 12, from: '2026-01-01', to: '2026-01-12' } })} />,
    );

    const tall = container.querySelector('.consistency__grid')!;
    expect(tall.querySelectorAll('.year-grid__cell')).toHaveLength(365);
    expect(tall.querySelectorAll('.year-grid__cell--run')).toHaveLength(12);
    expect(container.querySelectorAll('.year-grid')).toHaveLength(1);
  });
});
