import { fireEvent, render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { FinaleSlide } from './FinaleSlide';

describe('FinaleSlide', () => {
  it('shows the headline total and archetype', () => {
    render(<FinaleSlide data={buildWrappedFixture({ totals: { ...buildWrappedFixture().totals, contributions: 500 } })} />);

    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText('The Builder')).toBeInTheDocument();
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

  it('shows an initials fallback when the avatar fails to load', () => {
    render(<FinaleSlide data={buildWrappedFixture()} />);

    fireEvent.error(document.querySelector('.slide__avatar')!);

    expect(document.querySelector('.slide__avatar')).not.toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });
});
