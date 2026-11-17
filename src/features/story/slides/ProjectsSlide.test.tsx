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

  it('shows only an empty state when there are no public repositories', () => {
    const { container } = render(
      <ProjectsSlide
        data={buildWrappedFixture({
          repositories: { available: true, values: [] },
          repositoriesCreated: { available: true, count: 0 },
        })}
      />,
    );

    expect(screen.getByText(/no public repository commits to rank this year/i)).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByText(/repositories started this year/i)).not.toBeInTheDocument();
    expect(container.querySelector('.slide--projects-empty')).not.toBeNull();
  });

  it('says the ranking is missing, not empty, when repositories are unavailable', () => {
    render(
      <ProjectsSlide
        data={buildWrappedFixture({
          repositories: { available: false, values: null, reason: 'INCOMPLETE_DATA' },
          repositoriesCreated: { available: false, count: null, reason: 'INCOMPLETE_DATA' },
        })}
      />,
    );

    expect(screen.getByText(/couldn't rank your public repositories/i)).toBeInTheDocument();
  });

  it('keeps the created count when repositories were started but none took commits', () => {
    render(
      <ProjectsSlide
        data={buildWrappedFixture({
          repositories: { available: true, values: [] },
          repositoriesCreated: { available: true, count: 2 },
        })}
      />,
    );

    expect(screen.getByText(/no public repository commits to rank this year/i)).toBeInTheDocument();
    expect(screen.getByText(/2 public repositories started this year/i)).toBeInTheDocument();
  });

  it('names the top repository without claiming most commits went there', () => {
    render(<ProjectsSlide data={buildWrappedFixture()} />);

    expect(screen.getByText('Your top repository was')).toBeInTheDocument();
    expect(screen.queryByText(/most of your commits/i)).not.toBeInTheDocument();
  });
});
