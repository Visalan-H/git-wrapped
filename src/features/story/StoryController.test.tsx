import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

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

describe('StoryController autoplay', () => {
  function allowMotion() {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const fill = () => document.querySelector('.story__segment-fill');
  const story = () => document.querySelector('.story')!;

  it('stays still and offers no pause control when motion is reduced', () => {
    renderController();

    expect(fill()).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pause story' })).not.toBeInTheDocument();
    expect(story()).toHaveAttribute('data-playing', 'false');
  });

  it('advances when the progress segment finishes, without stealing focus', () => {
    allowMotion();
    renderController();
    expect(story()).toHaveAttribute('data-playing', 'true');

    fireEvent.animationEnd(fill()!);

    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Heading b')).not.toHaveFocus();
  });

  it('stops on the last slide', () => {
    allowMotion();
    renderController(['a', 'b']);

    fireEvent.animationEnd(fill()!);

    expect(screen.getByText('Slide 2 of 2')).toBeInTheDocument();
    expect(fill()).not.toBeInTheDocument();
    expect(story()).toHaveAttribute('data-playing', 'false');
  });

  it('pauses and resumes from the pause control', () => {
    allowMotion();
    renderController();

    fireEvent.click(screen.getByRole('button', { name: 'Pause story' }));
    expect(story()).toHaveAttribute('data-playing', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Play story' }));
    expect(story()).toHaveAttribute('data-playing', 'true');
  });

  it('pauses while a tap zone is held, and a long hold does not turn the page', () => {
    allowMotion();
    renderController();
    const next = screen.getByRole('button', { name: 'Next slide' });
    const clock = vi.spyOn(performance, 'now');

    clock.mockReturnValue(1000);
    fireEvent.pointerDown(next);
    expect(story()).toHaveAttribute('data-playing', 'false');

    clock.mockReturnValue(1900);
    fireEvent.pointerUp(next);
    fireEvent.click(next);

    expect(story()).toHaveAttribute('data-playing', 'true');
    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();

    clock.mockReturnValue(2000);
    fireEvent.pointerDown(next);
    clock.mockReturnValue(2080);
    fireEvent.pointerUp(next);
    fireEvent.click(next);
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
    clock.mockRestore();
  });

  it('hands control to the keyboard: arrow keys pause the timer', () => {
    allowMotion();
    renderController();

    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
    expect(story()).toHaveAttribute('data-playing', 'false');
  });

  it('leaves the space key to a focused control', () => {
    renderController();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Exit story' }), { key: ' ' });

    expect(screen.getByText('Slide 1 of 3')).toBeInTheDocument();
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

  it('marks finished, current and upcoming segments', () => {
    renderController();
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    const segments = [...document.querySelectorAll('.story__segment')].map((segment) => segment.className);
    expect(segments).toEqual([
      'story__segment story__segment--done',
      'story__segment story__segment--current',
      'story__segment',
    ]);
  });
});
