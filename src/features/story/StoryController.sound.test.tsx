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

  it('opens on a "Let\'s go" tap that starts the music and the story', async () => {
    render(<StoryController onExit={vi.fn()} slides={slides} />);

    fireEvent.click(screen.getByRole('button', { name: "Let's go" }));

    expect(track.start).toHaveBeenCalled();
    expect(screen.getByText('Slide 2 of 3')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Share this story' })).toBeInTheDocument();
  });

  it('moves the music along with the slides', () => {
    render(<StoryController onExit={vi.fn()} slides={slides} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));

    expect(track.section).toHaveBeenLastCalledWith(1);
  });

  it('quietens the music while a finger drags the story', () => {
    const { container } = render(<StoryController onExit={vi.fn()} slides={slides} />);
    const story = container.querySelector('.story')!;

    fireEvent.pointerDown(story, { button: 0, clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(story, { clientY: 450, pointerId: 1 });
    expect(track.setDucked).toHaveBeenLastCalledWith(true);

    fireEvent.pointerUp(story, { clientY: 450, pointerId: 1 });
    expect(track.setDucked).toHaveBeenLastCalledWith(false);
  });
});
