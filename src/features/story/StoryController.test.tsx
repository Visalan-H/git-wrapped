import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { StoryController, type StorySlideDefinition } from './StoryController';

function slide(id: string): StorySlideDefinition {
  return { id, heading: `Heading ${id}`, render: () => <p>Body {id}</p> };
}

function renderController(slideIds = ['a', 'b', 'c'], onExit = vi.fn()) {
  return { onExit, ...render(<StoryController onExit={onExit} slides={slideIds.map(slide)} />) };
}

describe('StoryController', () => {
  it('starts on the first slide and shows slide progress', () => {
    renderController();

    expect(screen.getByText('Heading a')).toBeInTheDocument();
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();
  });

  it('advances and retreats with the Next/Previous buttons', () => {
    renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByText('Heading b')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }));
    expect(screen.getByText('Heading a')).toBeInTheDocument();
  });

  it('disables Previous on the first slide and Next on the last slide', () => {
    renderController();

    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(screen.getByRole('button', { name: 'Next slide' })).toBeDisabled();
  });

  it('navigates with the right and left arrow keys', () => {
    renderController();
    const region = screen.getByRole('group').closest('section')!;

    fireEvent.keyDown(region, { key: 'ArrowRight' });
    expect(screen.getByText('Heading b')).toBeInTheDocument();

    fireEvent.keyDown(region, { key: 'ArrowLeft' });
    expect(screen.getByText('Heading a')).toBeInTheDocument();
  });

  it('advances with the space key', () => {
    renderController();
    const region = screen.getByRole('group').closest('section')!;

    fireEvent.keyDown(region, { key: ' ' });
    expect(screen.getByText('Heading b')).toBeInTheDocument();
  });

  it('ignores arrow keys fired from an editable control', () => {
    render(
      <StoryController
        onExit={vi.fn()}
        slides={[
          { id: 'a', heading: 'Heading a', render: () => <input aria-label="note" /> },
          { id: 'b', heading: 'Heading b', render: () => <p>Body b</p> },
        ]}
      />,
    );

    fireEvent.keyDown(screen.getByLabelText('note'), { key: 'ArrowRight' });
    expect(screen.getByText('Heading a')).toBeInTheDocument();
  });

  it('restarts to the first slide', () => {
    renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restart story' }));

    expect(screen.getByText('Heading a')).toBeInTheDocument();
  });

  it('calls onExit when the exit control is used', () => {
    const { onExit } = renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Exit story' }));

    expect(onExit).toHaveBeenCalledOnce();
  });

  it('shows a review-all-stats control only when a handler is supplied', () => {
    const onReviewAllStats = vi.fn();
    render(<StoryController onExit={vi.fn()} onReviewAllStats={onReviewAllStats} slides={['a', 'b'].map(slide)} />);

    fireEvent.click(screen.getByRole('button', { name: 'Review all stats' }));
    expect(onReviewAllStats).toHaveBeenCalledOnce();
  });

  it('omits the review-all-stats control when no handler is supplied', () => {
    renderController();

    expect(screen.queryByRole('button', { name: 'Review all stats' })).not.toBeInTheDocument();
  });

  it('advances on a leftward swipe and retreats on a rightward swipe', () => {
    renderController();
    const region = screen.getByRole('group').closest('section')!;

    fireEvent.touchStart(region, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 200, clientY: 100 }] });
    expect(screen.getByText('Heading b')).toBeInTheDocument();

    fireEvent.touchStart(region, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 300, clientY: 100 }] });
    expect(screen.getByText('Heading a')).toBeInTheDocument();
  });

  it('ignores a short swipe and a mostly-vertical swipe', () => {
    renderController();
    const region = screen.getByRole('group').closest('section')!;

    fireEvent.touchStart(region, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 290, clientY: 100 }] });
    expect(screen.getByText('Heading a')).toBeInTheDocument();

    fireEvent.touchStart(region, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 200, clientY: 220 }] });
    expect(screen.getByText('Heading a')).toBeInTheDocument();
  });

  it('moves focus to the new slide heading on navigation', () => {
    renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(screen.getByText('Heading b')).toHaveFocus();
  });
});
