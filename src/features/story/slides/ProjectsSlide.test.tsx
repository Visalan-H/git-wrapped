import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { ProjectsSlide } from './ProjectsSlide';

describe('ProjectsSlide', () => {
  it('lists ranked repositories with safe public links', () => {
    render(<ProjectsSlide data={buildWrappedFixture()} />);

    const link = screen.getByRole('link', { name: /atlas-coder\/signal-lantern/i });
    expect(link).toHaveAttribute('href', 'https://github.com/atlas-coder/signal-lantern');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('shows repositories created this year when available', () => {
    render(<ProjectsSlide data={buildWrappedFixture({ repositoriesCreated: { available: true, count: 3 } })} />);

    expect(screen.getByText(/3 public repositories started this year/i)).toBeInTheDocument();
  });

  it('does not claim a repositories-created count when unavailable', () => {
    render(
      <ProjectsSlide
        data={buildWrappedFixture({ repositoriesCreated: { available: false, count: null, reason: 'INCOMPLETE_DATA' } })}
      />,
    );

    expect(screen.queryByText(/repositories started this year/i)).not.toBeInTheDocument();
  });

  it('shows a plain message with zero ranked repositories', () => {
    render(<ProjectsSlide data={buildWrappedFixture({ repositories: { available: true, values: [] } })} />);

    expect(screen.getByText(/no ranked public repository commits yet/i)).toBeInTheDocument();
  });
});
