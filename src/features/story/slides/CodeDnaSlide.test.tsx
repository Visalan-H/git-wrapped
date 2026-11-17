import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { CodeDnaSlide } from './CodeDnaSlide';

describe('CodeDnaSlide', () => {
  it('shows repository-composition copy, not a "written in" claim', () => {
    render(<CodeDnaSlide data={buildWrappedFixture()} />);

    expect(screen.getAllByText(/languages in your public repos/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/written in 2026/i)).not.toBeInTheDocument();
  });

  it('discloses the sample size', () => {
    render(<CodeDnaSlide data={buildWrappedFixture()} />);

    expect(screen.getByText(/based on up to 4 of 4 public, non-fork repos/i)).toBeInTheDocument();
  });

  it('falls back to an accessible color when GitHub supplies none', () => {
    const { container } = render(
      <CodeDnaSlide
        data={buildWrappedFixture({
          languages: {
            available: true,
            values: [{ rank: 1, name: 'Zig', bytes: 100, percentage: 100, color: null }],
            repositorySample: { examined: 1, totalPublic: 1, isComplete: true },
          },
        })}
      />,
    );

    const band = container.querySelector('.dna__band') as HTMLElement;
    expect(band.style.getPropertyValue('--band')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(band.style.getPropertyValue('--band-ink')).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('shows a truthful message when no language data is available', () => {
    render(
      <CodeDnaSlide
        data={buildWrappedFixture({ languages: { available: false, values: null, repositorySample: null, reason: 'NOT_FETCHED' } })}
      />,
    );

    expect(screen.getByText(/couldn't determine a language breakdown/i)).toBeInTheDocument();
  });
});
