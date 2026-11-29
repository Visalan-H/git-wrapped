import { fireEvent, render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { OpeningSlide } from './OpeningSlide';

describe('OpeningSlide', () => {
  it('shows display name, login, and year-to-date-safe copy for a full year', () => {
    render(<OpeningSlide data={buildWrappedFixture()} />);

    expect(screen.getByText(/atlas coder/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@atlas-coder' })).toBeInTheDocument();
    expect(screen.getByText(/2026 in code/)).toBeInTheDocument();
  });

  it('falls back to the login when display name is missing', () => {
    render(<OpeningSlide data={buildWrappedFixture({ profile: { ...buildWrappedFixture().profile, displayName: null } })} />);

    expect(screen.getByRole('link', { name: '@atlas-coder' })).toBeInTheDocument();
  });

  it('names the last covered day for a year-to-date report', () => {
    const data = buildWrappedFixture({
      reporting: {
        ...buildWrappedFixture().reporting,
        isYearToDate: true,
        through: '2026-12-17',
        elapsedDays: 351,
        displayLabel: 'Jan 1 to Dec 17',
      },
    });
    render(<OpeningSlide data={data} />);

    expect(screen.getByText('Jan 1 to Dec 17, in code')).toBeInTheDocument();
  });

  it('rolls every day of the year into cells and sets the unstarted days apart in the field', () => {
    const data = buildWrappedFixture({
      reporting: { ...buildWrappedFixture().reporting, isYearToDate: true, through: '2026-12-17', elapsedDays: 351 },
    });
    const { container } = render(<OpeningSlide data={data} />);

    // Seven weekday columns of fifteen rolled-up cells; the last row is all unstarted days.
    expect(container.querySelectorAll('.year-field__cell')).toHaveLength(105);
    expect(container.querySelectorAll('.year-field__cell--future').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.year-field__col')).toHaveLength(7);
  });

  it('links to the public GitHub profile safely', () => {
    render(<OpeningSlide data={buildWrappedFixture()} />);

    const link = screen.getByRole('link', { name: '@atlas-coder' });
    expect(link).toHaveAttribute('href', 'https://github.com/atlas-coder');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('shows an initial fallback when the avatar fails to load', () => {
    render(<OpeningSlide data={buildWrappedFixture()} />);

    fireEvent.error(screen.getByAltText(/atlas coder's github avatar/i));

    expect(screen.queryByAltText(/github avatar/i)).not.toBeInTheDocument();
    expect(screen.getByText('A')).toBeInTheDocument();
  });
});
