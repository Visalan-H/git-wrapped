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

    expect(screen.getByText(/based on all 4 of your public, non-fork repos/i)).toBeInTheDocument();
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

  it('folds languages under half a percent into one Other band', () => {
    render(
      <CodeDnaSlide
        data={buildWrappedFixture({
          languages: {
            available: true,
            values: [
              { rank: 1, name: 'C', bytes: 980, percentage: 98, color: '#555555' },
              { rank: 2, name: 'Rust', bytes: 10, percentage: 1, color: '#dea584' },
              { rank: 3, name: 'Shell', bytes: 4, percentage: 0.4, color: '#89e051' },
              { rank: 4, name: 'Python', bytes: 3, percentage: 0.3, color: '#3572A5' },
            ],
            repositorySample: { examined: 9, totalPublic: 9, isComplete: true },
          },
        })}
      />,
    );

    expect(screen.queryByText('Shell')).not.toBeInTheDocument();
    expect(screen.queryByText('Python')).not.toBeInTheDocument();
    expect(screen.getByText('Other').nextElementSibling).toHaveTextContent('0.7%');
    expect(screen.queryByText('0.0%')).not.toBeInTheDocument();
  });

  it('shows a share too small to round as under 0.1%, never 0.0%', () => {
    render(
      <CodeDnaSlide
        data={buildWrappedFixture({
          languages: {
            available: true,
            values: [
              { rank: 1, name: 'C', bytes: 9_999, percentage: 99.98, color: '#555555' },
              { rank: 2, name: 'Shell', bytes: 1, percentage: 0.02, color: '#89e051' },
            ],
            repositorySample: { examined: 1, totalPublic: 1, isComplete: true },
          },
        })}
      />,
    );

    expect(screen.getByText('Other').nextElementSibling).toHaveTextContent('<0.1%');
  });
});
