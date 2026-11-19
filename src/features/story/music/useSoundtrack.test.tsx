import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Soundtrack } from './soundtrack';

const track: { [K in keyof Soundtrack]: ReturnType<typeof vi.fn> } = {
  start: vi.fn(() => true),
  section: vi.fn(),
  setMuted: vi.fn(),
  setDucked: vi.fn(),
  setSuspended: vi.fn(),
  dispose: vi.fn(),
};
let supported = true;

vi.mock('./soundtrack', () => ({
  createSoundtrack: () => track,
  isSoundtrackSupported: () => supported,
}));

const { useSoundtrack } = await import('./useSoundtrack');

beforeEach(() => {
  supported = true;
  window.localStorage.clear();
  for (const fn of Object.values(track)) fn.mockClear();
  track.start.mockReturnValue(true);
});

afterEach(() => {
  window.localStorage.clear();
});

describe('useSoundtrack', () => {
  it('waits for the first gesture before starting the music', () => {
    const { result } = renderHook(() => useSoundtrack(0, false));

    expect(track.start).not.toHaveBeenCalled();
    expect(result.current.started).toBe(false);

    act(() => {
      fireEvent.pointerDown(window);
    });

    expect(track.start).toHaveBeenCalledOnce();
    expect(result.current.started).toBe(true);
  });

  it('starts on a key press too', () => {
    renderHook(() => useSoundtrack(0, false));

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
    });

    expect(track.start).toHaveBeenCalledOnce();
  });

  it('follows the current slide and quietens while paused', () => {
    const { rerender } = renderHook(({ slide, paused }) => useSoundtrack(slide, paused), {
      initialProps: { slide: 0, paused: false },
    });

    rerender({ slide: 3, paused: false });
    expect(track.section).toHaveBeenLastCalledWith(3);

    rerender({ slide: 3, paused: true });
    expect(track.setDucked).toHaveBeenLastCalledWith(true);

    rerender({ slide: 3, paused: false });
    expect(track.setDucked).toHaveBeenLastCalledWith(false);
  });

  it('remembers turning sound off and does not start on the next visit', () => {
    const first = renderHook(() => useSoundtrack(0, false));
    act(() => first.result.current.toggleSound());

    expect(first.result.current.soundOn).toBe(false);
    expect(track.setMuted).toHaveBeenLastCalledWith(true);
    expect(window.localStorage.getItem('git-wrapped:sound')).toBe('off');
    first.unmount();
    track.start.mockClear();

    const second = renderHook(() => useSoundtrack(0, false));
    act(() => {
      fireEvent.pointerDown(window);
    });

    expect(second.result.current.soundOn).toBe(false);
    expect(track.start).not.toHaveBeenCalled();
  });

  it('starts the music straight away when sound is turned back on', () => {
    window.localStorage.setItem('git-wrapped:sound', 'off');
    const { result } = renderHook(() => useSoundtrack(0, false));

    act(() => result.current.toggleSound());

    expect(result.current.soundOn).toBe(true);
    expect(track.start).toHaveBeenCalledOnce();
    expect(track.setMuted).toHaveBeenLastCalledWith(false);
  });

  it('pauses the music while the tab is hidden', () => {
    renderHook(() => useSoundtrack(0, false));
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

  it('stops the music when the story closes', () => {
    const { unmount } = renderHook(() => useSoundtrack(0, false));

    unmount();

    expect(track.dispose).toHaveBeenCalled();
  });

  it('does nothing in a browser without Web Audio', () => {
    supported = false;
    const { result } = renderHook(() => useSoundtrack(0, false));

    act(() => {
      fireEvent.pointerDown(window);
    });

    expect(result.current.supported).toBe(false);
    expect(track.start).not.toHaveBeenCalled();
  });
});
