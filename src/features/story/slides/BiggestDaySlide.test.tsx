import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { BiggestDaySlide } from './BiggestDaySlide';

describe('BiggestDaySlide', () => {
  it('shows the biggest day, its weekday and its count', () => {
    render(<BiggestDaySlide data={buildWrappedFixture({ biggestDays: { dates: ['2026-03-04'], count: 9, isTie: false } })} />);

    expect(screen.getByText('Your biggest day was')).toBeInTheDocument();
    expect(screen.getByText('March 4')).toBeInTheDocument();
    expect(screen.getByText('a Wednesday')).toBeInTheDocument();
    expect(screen.getByText('9', { selector: '.visually-hidden' })).toBeInTheDocument();
    expect(screen.queryByText(/matched it/)).not.toBeInTheDocument();
  });

  it('says how many other days tied', () => {
    render(
      <BiggestDaySlide
        data={buildWrappedFixture({ biggestDays: { dates: ['2026-03-04', '2026-05-01'], count: 1, isTie: true } })}
      />,
    );

    expect(screen.getByText('One of your biggest days was')).toBeInTheDocument();
    expect(screen.getByText('contribution in one day.')).toBeInTheDocument();
    expect(screen.getByText('1 other day matched it.')).toBeInTheDocument();
  });
});
