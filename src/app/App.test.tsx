import { render, screen } from '@testing-library/react';
import { Analytics } from '@vercel/analytics/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

import { scrubAnalyticsEvent } from '../lib/analytics';
import { App } from './App';
import { routes } from './router';

vi.mock('@vercel/analytics/react', () => ({ Analytics: vi.fn(() => null) }));

function renderAppAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

describe('App routing', () => {
  it('renders the landing page at the root route', () => {
    renderAppAt('/');

    expect(screen.getByRole('heading', { name: /your 2026 in code, wrapped/i })).toBeInTheDocument();
    expect(screen.getByText(/private repositories are not included/i)).toBeInTheDocument();
  });

  it('renders the not-found route for an unknown path', () => {
    renderAppAt('/does-not-exist');

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('App analytics', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(Analytics).mockClear();
  });

  it('mounts Analytics once in production with the username scrubber', () => {
    vi.stubEnv('PROD', true);
    render(<App />);

    expect(Analytics).toHaveBeenCalledTimes(1);
    expect(vi.mocked(Analytics).mock.calls[0]?.[0]).toEqual({ beforeSend: scrubAnalyticsEvent });
  });

  it('does not mount Analytics in development and tests', () => {
    vi.stubEnv('PROD', false);
    render(<App />);

    expect(Analytics).not.toHaveBeenCalled();
  });
});
