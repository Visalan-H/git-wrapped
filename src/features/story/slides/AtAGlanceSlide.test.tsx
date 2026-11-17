import { render, screen } from '@testing-library/react';

import { buildWrappedFixture } from '../../../../tests/fixtures';
import { AtAGlanceSlide } from './AtAGlanceSlide';

describe('AtAGlanceSlide', () => {
  it('shows the total contributions as the dominant statistic', () => {
    render(<AtAGlanceSlide data={buildWrappedFixture({ totals: { ...buildWrappedFixture().totals, contributions: 1234 } })} />);

    expect(screen.getByText('1,234', { selector: '.visually-hidden' })).toBeInTheDocument();
    expect(screen.getByText(/public contributions in 2026/i)).toBeInTheDocument();
  });

  it('shows every available contribution type, including a genuine zero', () => {
    const data = buildWrappedFixture({
      totals: {
        contributions: 5,
        commits: { available: true, count: 0 },
        issues: { available: true, count: 5 },
        pullRequests: { available: true, count: 0 },
        pullRequestReviews: { available: true, count: 0 },
      },
    });
    render(<AtAGlanceSlide data={data} />);

    expect(screen.getByText('Commits').nextElementSibling).toHaveTextContent('0');
  });

  it('omits an unavailable contribution type rather than showing zero', () => {
    const data = buildWrappedFixture({
      totals: {
        contributions: 5,
        commits: { available: true, count: 5 },
        issues: { available: false, count: null, reason: 'INCOMPLETE_DATA' },
        pullRequests: { available: true, count: 0 },
        pullRequestReviews: { available: true, count: 0 },
      },
    });
    render(<AtAGlanceSlide data={data} />);

    expect(screen.queryByText('Issues')).not.toBeInTheDocument();
  });

  it('names the private share and drops the word public when private work is counted', () => {
    const fixture = buildWrappedFixture();
    render(<AtAGlanceSlide data={buildWrappedFixture({ totals: { ...fixture.totals, privateContributions: 1256 } })} />);

    expect(screen.getByText(/^contributions in 2026, 1,256 of them private\. Your public work:$/i)).toBeInTheDocument();
    expect(screen.queryByText(/public contributions/i)).not.toBeInTheDocument();
  });

  it('says public when no private work is counted', () => {
    render(<AtAGlanceSlide data={buildWrappedFixture()} />);

    expect(screen.queryByText(/of them private/i)).not.toBeInTheDocument();
    expect(screen.getByText(/public contributions in 2026/i)).toBeInTheDocument();
  });
});
