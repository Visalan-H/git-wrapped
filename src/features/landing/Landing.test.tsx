import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { Landing } from './Landing';

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<Landing />} path="/" />
        <Route element={<div>wrapped route for testing</div>} path="/wrapped/:username" />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Landing', () => {
  it('shows the public-data disclosure and submit control', () => {
    renderLanding();

    expect(screen.getByText(/public github data only/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate my wrapped/i })).toBeInTheDocument();
  });

  it('navigates to the canonical wrapped route for a valid username', () => {
    renderLanding();

    fireEvent.change(screen.getByLabelText(/github username/i), { target: { value: '@Octo-Cat' } });
    fireEvent.click(screen.getByRole('button', { name: /generate my wrapped/i }));

    expect(screen.getByText('wrapped route for testing')).toBeInTheDocument();
  });

  it('strips a leading @ and surrounding whitespace before navigating', () => {
    renderLanding();

    fireEvent.change(screen.getByLabelText(/github username/i), { target: { value: '  @octocat  ' } });
    fireEvent.click(screen.getByRole('button', { name: /generate my wrapped/i }));

    expect(screen.getByText('wrapped route for testing')).toBeInTheDocument();
  });

  it('shows an accessible error and does not navigate for an invalid username', () => {
    renderLanding();

    fireEvent.change(screen.getByLabelText(/github username/i), { target: { value: '--nope--' } });
    fireEvent.click(screen.getByRole('button', { name: /generate my wrapped/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/enter a valid github username/i);
    expect(screen.queryByText('wrapped route for testing')).not.toBeInTheDocument();
  });

  it('supports keyboard submission', () => {
    renderLanding();

    const input = screen.getByLabelText(/github username/i);
    fireEvent.change(input, { target: { value: 'octocat' } });
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByText('wrapped route for testing')).toBeInTheDocument();
  });
});
