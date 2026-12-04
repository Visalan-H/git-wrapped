import { render, screen } from '@testing-library/react';

import { buildFinaleCardModel } from '../../../../shared/finaleCardModel';
import { renderFinaleCardSvg } from '../../../../shared/finaleCardSvg';
import { buildWrappedFixture } from '../../../../tests/fixtures';
import { FinaleSlide } from './FinaleSlide';

describe('FinaleSlide', () => {
  it('reads out what the poster prints', () => {
    render(<FinaleSlide data={buildWrappedFixture({ totals: { ...buildWrappedFixture().totals, contributions: 500 } })} />);

    expect(screen.getByText('Your coding type: The Builder')).toBeInTheDocument();
    expect(screen.getByText(/^500 public contributions/)).toBeInTheDocument();
    expect(screen.getByText('2-day longest streak')).toBeInTheDocument();
    expect(screen.getByText('Top language: TypeScript, 75%')).toBeInTheDocument();
  });

  it('reads out no badges, because the poster shows none', () => {
    render(
      <FinaleSlide data={buildWrappedFixture({ badges: [{ id: 'ship-it', label: 'Ship It', evidence: ['12 merged pull requests'] }] })} />,
    );

    expect(screen.queryByText('Ship It')).not.toBeInTheDocument();
  });

  it('reserves space for injected share actions', () => {
    render(<FinaleSlide data={buildWrappedFixture()} shareActions={<button>Download PNG</button>} />);

    expect(screen.getByRole('button', { name: 'Download PNG' })).toBeInTheDocument();
  });

  it('shows the same poster the card endpoint serves', () => {
    const data = buildWrappedFixture();
    const { container } = render(<FinaleSlide data={data} />);

    const expected = document.createElement('div');
    expected.innerHTML = renderFinaleCardSvg(buildFinaleCardModel(data));
    expect(container.querySelector('.finale__sheet')!.innerHTML).toBe(expected.innerHTML);
    expect(container.querySelector('.finale__sheet')).toHaveAttribute('aria-hidden', 'true');
  });
});
