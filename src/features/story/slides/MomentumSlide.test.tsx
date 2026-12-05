import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { MomentumSlide } from './MomentumSlide';

describe('MomentumSlide', () => {
  it('shows all twelve months with accessible labels', () => {
    render(<MomentumSlide data={buildWrappedFixture()} />);

    expect(screen.getByLabelText('January: 12 contributions')).toBeInTheDocument();
    expect(screen.getByLabelText('December: 0 contributions')).toBeInTheDocument();
  });

  it('leaves the biggest day to its own slide', () => {
    render(<MomentumSlide data={buildWrappedFixture()} />);

    expect(screen.queryByText(/biggest day/i)).not.toBeInTheDocument();
  });
});
