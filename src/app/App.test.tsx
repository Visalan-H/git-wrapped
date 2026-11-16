import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

import { routes } from './router';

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
