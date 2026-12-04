import { act, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { StoryController, type StorySlideDefinition } from './StoryController';

function slide(id: string): StorySlideDefinition {
  return { id, heading: `Heading ${id}`, render: () => <button type="button">Body {id}</button> };
}

function renderController(slideIds = ['a', 'b', 'c'], onExit = vi.fn()) {
  return { onExit, ...render(<StoryController onExit={onExit} slides={slideIds.map(slide)} />) };
}

const story = () => document.querySelector<HTMLElement>('.story')!;

/** Drags a finger from one height to another. The clock lets a test choose a slow drag or a quick flick. */
function drag(fromY: number, toY: number, durationMs = 400) {
  const clock = vi.spyOn(performance, 'now');
  clock.mockReturnValue(1000);
  fireEvent.pointerDown(story(), { button: 0, clientY: fromY, pointerId: 1 });
  fireEvent.pointerMove(story(), { clientY: (fromY + toY) / 2, pointerId: 1 });
  clock.mockReturnValue(1000 + durationMs);
  fireEvent.pointerMove(story(), { clientY: toY, pointerId: 1 });
  fireEvent.pointerUp(story(), { clientY: toY, pointerId: 1 });
  clock.mockRestore();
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

  it('disables Previous on the first slide and swaps Next for Restart on the last', () => {
    renderController();

    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(screen.queryByRole('button', { name: 'Next slide' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restart story' }));
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();
  });

  it('navigates with the up, down, left and right arrow keys', () => {
    renderController();

    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('Slide 3 of 3')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();
  });

  it('advances with the space key, but leaves it to a focused control', () => {
    renderController();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Exit story' }), { key: ' ' });
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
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

    fireEvent.keyDown(screen.getByLabelText('note'), { key: 'ArrowDown' });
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

  it('jumps to the last slide from "Share this story", and hides it there', () => {
    renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Share this story' }));

    expect(screen.getByText('Slide 3 of 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share this story' })).not.toBeInTheDocument();
  });

  it('advances on a swipe up and retreats on a swipe down', () => {
    renderController();

    drag(600, 300);
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();

    drag(300, 600);
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();
  });

  it('turns the page on a short, quick flick', () => {
    renderController();

    drag(500, 440, 60);

    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
  });

  it('springs back from a short, slow drag and ignores a tiny one', () => {
    renderController();

    drag(500, 440, 600);
    drag(500, 505, 60);

    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();
  });

  it('does not press the button a drag started on', () => {
    renderController();
    const body = screen.getByRole('button', { name: 'Body a' });
    const onClick = vi.fn();
    body.addEventListener('click', onClick);

    fireEvent.pointerDown(body, { button: 0, clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(body, { clientY: 470, pointerId: 1 });
    fireEvent.pointerUp(body, { clientY: 470, pointerId: 1 });
    fireEvent.click(body);
    expect(onClick).not.toHaveBeenCalled();

    fireEvent.click(body);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('turns one page per wheel gesture', () => {
    renderController();

    fireEvent.wheel(story(), { deltaY: 30 });
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();

    fireEvent.wheel(story(), { deltaY: 30 });
    fireEvent.wheel(story(), { deltaY: 120 });
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
  });

  it('moves focus to the new slide heading on navigation', () => {
    renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(screen.getByText('Heading b').closest('h2')).toHaveFocus();
  });

  it('opens on the slide it is given and reports each move', () => {
    const onIndexChange = vi.fn();
    render(<StoryController initialIndex={1} onExit={vi.fn()} onIndexChange={onIndexChange} slides={['a', 'b', 'c'].map(slide)} />);

    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(onIndexChange).toHaveBeenLastCalledWith(2);
  });

  it('puts the exit and sound controls before the slide in the tab order', () => {
    renderController();
    const exit = screen.getByRole('button', { name: 'Exit story' });
    const body = screen.getByRole('button', { name: 'Body a' });

    expect(exit.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens on a start screen and holds the story still until it is tapped', () => {
    render(<StoryController intro={{ title: 'Your 2026 Git Wrapped', subtitle: '@ada' }} onExit={vi.fn()} slides={['a', 'b'].map(slide)} />);
    const start = screen.getByRole('button', { name: /Tap to start/ });
    expect(start).toHaveTextContent('Your 2026 Git Wrapped');

    drag(600, 300);
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.wheel(story(), { deltaY: 400 });
    expect(screen.getByText('Slide 1 of 2')).toBeInTheDocument();

    fireEvent.click(start);
    expect(document.activeElement?.tagName).toBe('H2');
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    expect(screen.getByText('Slide 2 of 2')).toBeInTheDocument();
  });

  it('hints to swipe up until the story first moves', () => {
    renderController();
    expect(screen.getByText('Swipe up')).toBeInTheDocument();

    drag(600, 300);
    drag(300, 600);

    expect(screen.queryByText('Swipe up')).not.toBeInTheDocument();
  });

  it('lets an arrow key clear the start screen without also turning the page', () => {
    render(<StoryController intro={{ title: 'Your 2026 Git Wrapped', subtitle: '@ada' }} onExit={vi.fn()} slides={['a', 'b'].map(slide)} />);

    fireEvent.keyDown(window, { key: 'ArrowDown' });

    expect(screen.getByText('Slide 1 of 2')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByText('Slide 2 of 2')).toBeInTheDocument();
  });

  it('asks on the first Escape and exits on the second', () => {
    const { onExit } = renderController();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByText('Press Esc again to leave the story')).toHaveAttribute('role', 'status');

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onExit).toHaveBeenCalledOnce();
  });

  it('forgets a lone Escape after a few seconds', () => {
    vi.useFakeTimers();
    try {
      const { onExit } = renderController();

      fireEvent.keyDown(window, { key: 'Escape' });
      act(() => {
        vi.advanceTimersByTime(3100);
      });
      fireEvent.keyDown(window, { key: 'Escape' });

      expect(onExit).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
