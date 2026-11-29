import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const track = {
  prepare: vi.fn(),
  start: vi.fn(() => Promise.resolve(true)),
  section: vi.fn(),
  setMuted: vi.fn(),
  setDucked: vi.fn(),
  setSuspended: vi.fn(),
  dispose: vi.fn(),
};
let supported = true;

vi.mock('./soundtrack', () => ({
  createSoundtrack: () => track,
}));
vi.mock('./support', () => ({
  isSoundtrackSupported: () => supported,
}));

const { useSoundtrack } = await import('./useSoundtrack');

/** Lets the lazily loaded soundtrack module arrive and replay what was asked of it. */
async function loaded() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Fires an event and lets the start() promise settle. */
async function gesture(fire: () => void) {
  await act(async () => {
    fire();
    await Promise.resolve();
  });
}

beforeEach(() => {
  supported = true;
  window.localStorage.clear();
  for (const fn of Object.values(track)) fn.mockClear();
  track.start.mockImplementation(() => Promise.resolve(true));
});

afterEach(() => {
  window.localStorage.clear();
});

describe('useSoundtrack', () => {
  it('renders the music in the background as soon as the story opens', async () => {
    renderHook(() => useSoundtrack(0, false));
    await loaded();

    expect(track.prepare).toHaveBeenCalledOnce();
    expect(track.start).not.toHaveBeenCalled();
  });

  it('does not start on a finger landing, because phones only allow sound once it lifts', async () => {
    const { result } = renderHook(() => useSoundtrack(0, false));
    await loaded();

    await gesture(() => fireEvent.pointerDown(window));
    expect(track.start).not.toHaveBeenCalled();

    await gesture(() => fireEvent.pointerUp(window));
    expect(track.start).toHaveBeenCalledOnce();
    expect(result.current.started).toBe(true);
  });

  it.each([
    ['touchend', () => fireEvent.touchEnd(window)],
    ['click', () => fireEvent.click(window)],
    ['keydown', () => fireEvent.keyDown(window, { key: 'ArrowRight' })],
  ])('starts on %s', async (_name, fire) => {
    renderHook(() => useSoundtrack(0, false));
    await loaded();

    await gesture(fire);

    expect(track.start).toHaveBeenCalledOnce();
  });

  it('keeps trying on later taps while the browser still blocks audio', async () => {
    track.start.mockImplementationOnce(() => Promise.resolve(false));
    const { result } = renderHook(() => useSoundtrack(0, false));
    await loaded();

    await gesture(() => fireEvent.pointerUp(window));
    expect(result.current.started).toBe(false);

    await gesture(() => fireEvent.pointerUp(window));
    expect(track.start).toHaveBeenCalledTimes(2);
    expect(result.current.started).toBe(true);

    await gesture(() => fireEvent.pointerUp(window));
    expect(track.start).toHaveBeenCalledTimes(2);
  });

  it('follows the current slide and quietens while paused', async () => {
    const { rerender } = renderHook(({ slide, paused }) => useSoundtrack(slide, paused), {
      initialProps: { slide: 0, paused: false },
    });
    await loaded();

    rerender({ slide: 3, paused: false });
    expect(track.section).toHaveBeenLastCalledWith(3);

    rerender({ slide: 3, paused: true });
    expect(track.setDucked).toHaveBeenLastCalledWith(true);

    rerender({ slide: 3, paused: false });
    expect(track.setDucked).toHaveBeenLastCalledWith(false);
  });

  it('remembers turning sound off and neither renders nor starts on the next visit', async () => {
    const first = renderHook(() => useSoundtrack(0, false));
    await loaded();
    act(() => first.result.current.toggleSound());

    expect(first.result.current.soundOn).toBe(false);
    expect(track.setMuted).toHaveBeenLastCalledWith(true);
    expect(window.localStorage.getItem('git-wrapped:sound')).toBe('off');
    first.unmount();
    track.start.mockClear();
    track.prepare.mockClear();

    const second = renderHook(() => useSoundtrack(0, false));
    await loaded();
    await gesture(() => fireEvent.pointerUp(window));

    expect(second.result.current.soundOn).toBe(false);
    expect(track.prepare).not.toHaveBeenCalled();
    expect(track.start).not.toHaveBeenCalled();
  });

  it('starts the music straight away when sound is turned back on', async () => {
    window.localStorage.setItem('git-wrapped:sound', 'off');
    const { result } = renderHook(() => useSoundtrack(0, false));
    await loaded();

    await gesture(() => result.current.toggleSound());

    expect(result.current.soundOn).toBe(true);
    expect(track.prepare).toHaveBeenCalledOnce();
    expect(track.start).toHaveBeenCalledOnce();
    expect(track.setMuted).toHaveBeenLastCalledWith(false);
  });

  it('pauses the music while the tab is hidden', async () => {
    renderHook(() => useSoundtrack(0, false));
    await loaded();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');

    visibility.mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(track.setSuspended).toHaveBeenLastCalledWith(true);

    visibility.mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(track.setSuspended).toHaveBeenLastCalledWith(false);
    visibility.mockRestore();
  });

  it('stops the music when the story closes', async () => {
    const { unmount } = renderHook(() => useSoundtrack(0, false));
    await loaded();

    unmount();

    expect(track.dispose).toHaveBeenCalled();
  });

  it('does nothing in a browser without Web Audio', async () => {
    supported = false;
    const { result } = renderHook(() => useSoundtrack(0, false));
    await loaded();

    await gesture(() => fireEvent.pointerUp(window));

    expect(result.current.supported).toBe(false);
    expect(track.prepare).not.toHaveBeenCalled();
    expect(track.start).not.toHaveBeenCalled();
  });
});
