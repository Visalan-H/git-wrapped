import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { buildWrappedFixture } from '../../../tests/fixtures';
import { Summary } from './Summary';

describe('Summary', () => {
  it('shows every metric in a normal document flow with real headings', () => {
    render(<Summary data={buildWrappedFixture()} onReturn={vi.fn()} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Totals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Monthly activity' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/28/)).toBeInTheDocument();
  });

  it('omits unavailable metrics instead of showing a misleading zero', () => {
    render(
      <Summary
        data={buildWrappedFixture({
          languages: { available: false, values: null, repositorySample: null, reason: 'NOT_FETCHED' },
        })}
        onReturn={vi.fn()}
      />,
    );

    expect(screen.getByText('Language composition is not available.')).toBeInTheDocument();
  });

  it('calls onReturn from the back control', () => {
    const onReturn = vi.fn();
    render(<Summary data={buildWrappedFixture()} onReturn={onReturn} />);

    fireEvent.click(screen.getByRole('button', { name: /back to the story/i }));

    expect(onReturn).toHaveBeenCalledOnce();
  });
});
