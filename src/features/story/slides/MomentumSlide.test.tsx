import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { MomentumSlide } from './MomentumSlide';

describe('MomentumSlide', () => {
  it('shows all twelve months with accessible labels', () => {
    render(<MomentumSlide data={buildWrappedFixture()} />);

    expect(screen.getByLabelText('January: 12 contributions')).toBeInTheDocument();
    expect(screen.getByLabelText('December: 0 contributions')).toBeInTheDocument();
  });

  it('shows the biggest day plainly when there is no tie', () => {
    render(
      <MomentumSlide
        data={buildWrappedFixture({ biggestDays: { dates: ['2026-03-04'], count: 9, isTie: false } })}
      />,
    );

    expect(screen.getByText(/your biggest day: march 4, with 9 contributions/i)).toBeInTheDocument();
  });

  it('uses neutral tie copy when multiple days tie for biggest', () => {
    render(
      <MomentumSlide
        data={buildWrappedFixture({ biggestDays: { dates: ['2026-03-04', '2026-05-01'], count: 9, isTie: true } })}
      />,
    );

    expect(screen.getByText(/one of your biggest days: march 4, with 9 contributions/i)).toBeInTheDocument();
  });
});
