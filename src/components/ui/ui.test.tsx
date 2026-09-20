import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { Progress } from './Progress';
import { StatusMessage } from './StatusMessage';
import { TextInput } from './TextInput';
import { VisuallyHidden } from './VisuallyHidden';

describe('UI primitives', () => {
  it('uses button semantics and names icon-only controls', () => {
    const onClick = vi.fn();
    render(<><Button onClick={onClick}>Generate</Button><IconButton label="Dismiss notice">×</IconButton></>);

    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Dismiss notice' })).toBeInTheDocument();
  });

  it('connects input guidance and errors without discarding consumer descriptions', () => {
    render(<TextInput aria-describedby="external-context" error="Enter a username." hint="Letters and hyphens." label="GitHub username" required />);

    const input = screen.getByRole('textbox', { name: /github username/i });
    const error = screen.getByRole('alert');

    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', expect.stringContaining('external-context'));
    expect(input).toHaveAttribute('aria-describedby', expect.stringContaining(error.id));
  });

  it('uses live-region semantics appropriate to message urgency', () => {
    const { rerender } = render(<StatusMessage tone="success">Ready.</StatusMessage>);
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');

    rerender(<StatusMessage tone="error">Try again.</StatusMessage>);
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
  });

  it('announces determinate and indeterminate progress', () => {
    const { rerender } = render(<Progress label="Loading activity" max={8} value={3} />);
    expect(screen.getByRole('progressbar', { name: 'Loading activity' })).toHaveAttribute('aria-valuenow', '3');

    rerender(<Progress label="Loading activity" />);
    expect(screen.getByRole('progressbar', { name: 'Loading activity' })).toHaveAttribute('aria-busy', 'true');
  });

  it('keeps hidden context available to assistive technology', () => {
    render(<VisuallyHidden>Extra context</VisuallyHidden>);
    expect(screen.getByText('Extra context')).toHaveClass('visually-hidden');
  });
});
