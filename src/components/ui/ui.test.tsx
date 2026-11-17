import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from './Button';
import { StatusMessage } from './StatusMessage';
import { VisuallyHidden } from './VisuallyHidden';

describe('UI primitives', () => {
  it('uses button semantics', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Generate</Button>);

    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('uses live-region semantics appropriate to message urgency', () => {
    const { rerender } = render(<StatusMessage tone="success">Ready.</StatusMessage>);
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');

    rerender(<StatusMessage tone="error">Try again.</StatusMessage>);
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
  });

  it('keeps hidden context available to assistive technology', () => {
    render(<VisuallyHidden>Extra context</VisuallyHidden>);
    expect(screen.getByText('Extra context')).toHaveClass('visually-hidden');
  });
});
