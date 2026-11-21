import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const track = {
  prepare: vi.fn(),
  start: vi.fn(() => Promise.resolve(true)),
  section: vi.fn(),
  setMuted: vi.fn(),
  setDucked: vi.fn(),
  setSuspended: vi.fn(),
  dispose: vi.fn(),
};

vi.mock('./music/soundtrack', () => ({
  createSoundtrack: () => track,
  isSoundtrackSupported: () => true,
}));

const { StoryController } = await import('./StoryController');

const slides = ['a', 'b', 'c'].map((id) => ({ id, heading: `Heading ${id}`, render: () => <p>Body {id}</p> }));

afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe('StoryController sound', () => {
  it('shows a sound button that turns the music off and back on', () => {
    render(<StoryController onExit={vi.fn()} slides={slides} />);

    const button = screen.getByRole('button', { name: 'Turn sound off' });
    expect(button).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button);

    expect(screen.getByRole('button', { name: 'Turn sound on' })).toHaveAttribute('aria-pressed', 'false');
    expect(track.setMuted).toHaveBeenLastCalledWith(true);
  });

  it('moves the music along with the slides', () => {
    render(<StoryController onExit={vi.fn()} slides={slides} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(track.section).toHaveBeenLastCalledWith(1);
  });

  it('quietens the music while a finger holds the story', () => {
    const { container } = render(<StoryController onExit={vi.fn()} slides={slides} />);

    fireEvent.pointerDown(container.querySelector('.story__zone--next')!);
    expect(track.setDucked).toHaveBeenLastCalledWith(true);

    fireEvent.pointerUp(window);
    expect(track.setDucked).toHaveBeenLastCalledWith(false);
  });
});
