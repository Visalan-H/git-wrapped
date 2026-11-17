import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/router';

vi.mock('./WrappedRoute', () => ({
  WrappedRoute: () => {
    throw new Error('A slide broke');
  },
}));

beforeEach(() => {
  // React logs caught render errors; keep the test output clean.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('StoryErrorBoundary', () => {
  it('shows a plain fallback with a link home when the story crashes', () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/wrapped/octo-user'] });
    render(<RouterProvider router={router} />);

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Git Wrapped' })).toHaveAttribute('href', '/');
  });
});
