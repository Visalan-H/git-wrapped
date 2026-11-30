import { render, screen } from '@testing-library/react';

import { buildFinaleCardModel } from '../../../../shared/finaleCardModel';
import { renderFinaleCardSvg } from '../../../../shared/finaleCardSvg';
import { buildWrappedFixture } from '../../../../tests/fixtures';
import { FinaleSlide } from './FinaleSlide';

describe('FinaleSlide', () => {
  it('shows the headline total and archetype', () => {
    render(<FinaleSlide data={buildWrappedFixture({ totals: { ...buildWrappedFixture().totals, contributions: 500 } })} />);

    expect(screen.getByText('500')).toBeInTheDocument();
    // The card carries the name too, but it is hidden from assistive tech; the readable copy is the one that counts.
    expect(screen.getByText('The Builder', { selector: '.slide__archetype-name' })).toBeInTheDocument();
  });

  it('renders correctly with zero badges', () => {
    render(<FinaleSlide data={buildWrappedFixture({ badges: [] })} />);

    expect(screen.queryByRole('list', { name: 'Badges' })).not.toBeInTheDocument();
  });

  it('renders up to two badges', () => {
    render(
      <FinaleSlide
        data={buildWrappedFixture({
          badges: [
            { id: 'ship-it', label: 'Ship It', evidence: ['12 merged pull requests'] },
            { id: 'polyglot', label: 'Polyglot', evidence: ['6 languages above 5%'] },
          ],
        })}
      />,
    );

    expect(screen.getByText('Ship It')).toBeInTheDocument();
    expect(screen.getByText('Polyglot')).toBeInTheDocument();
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
