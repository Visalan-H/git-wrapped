import { afterEach, describe, expect, it, vi } from 'vitest';

import { bassNoteAt, createSoundtrack, drumFillVelocity, foldLoopTail, renderOrder } from './soundtrack';

describe('renderOrder', () => {
  it('renders the slide the visitor is on first, then the ones ahead, then the ones behind', () => {
    expect(renderOrder(3)).toEqual(['3:loop', '4:loop', '5:loop', '6:entry', '6:loop', '7:loop', '2:loop', '1:loop', '0:loop']);
  });

  it('renders the build into the projects slide before its loop', () => {
    const order = renderOrder(6);

    expect(order.slice(0, 2)).toEqual(['6:entry', '6:loop']);
  });

  it('covers every slide exactly once', () => {
    for (let slide = 0; slide < 8; slide++) {
      expect(new Set(renderOrder(slide)).size).toBe(9);
    }
  });
});

describe('foldLoopTail', () => {
  it('adds the ringing tail onto the start so the loop repeats without a gap', () => {
    const rendered = new Float32Array([1, 2, 3, 4, 0.5, 0.25]);

    expect(Array.from(foldLoopTail(rendered, 4))).toEqual([1.5, 2.25, 3, 4]);
  });

  it('wraps a tail longer than the loop more than once', () => {
    const rendered = new Float32Array([1, 1, 1, 1, 1]);

    expect(Array.from(foldLoopTail(rendered, 2))).toEqual([3, 2]);
  });

  it('leaves the rendered samples untouched', () => {
    const rendered = new Float32Array([1, 2, 3]);

    foldLoopTail(rendered, 2);

    expect(Array.from(rendered)).toEqual([1, 2, 3]);
  });
});

describe('bassNoteAt', () => {
  it('keeps the opening slide to a sparse offbeat pulse', () => {
    expect(bassNoteAt(0, 2)).toEqual({ interval: 0, steps: 1.6 });
    expect(bassNoteAt(0, 3)).toBeUndefined();
    expect(bassNoteAt(0, 0)).toBeUndefined();
  });

  it('adds syncopated octave pops on the middle slides', () => {
    expect(bassNoteAt(2, 0)).toEqual({ interval: 0, steps: 1.7 });
    expect(bassNoteAt(2, 3)).toEqual({ interval: 12, steps: 0.8 });
    expect(bassNoteAt(2, 14)).toEqual({ interval: 7, steps: 1.2 });
    expect(bassNoteAt(2, 4)).toBeUndefined();
  });

  it('drives with sixteenth pops on the later slides', () => {
    expect(bassNoteAt(5, 15)).toEqual({ interval: 7, steps: 0.8 });
    expect(bassNoteAt(7, 11)).toEqual({ interval: 12, steps: 0.8 });
    expect(bassNoteAt(5, 12)).toBeUndefined();
  });
});

describe('drumFillVelocity', () => {
  it('has no fill before the third slide or outside the fourth bar', () => {
    expect(drumFillVelocity(1, 3, 15)).toBe(0);
    expect(drumFillVelocity(3, 2, 15)).toBe(0);
  });

  it('rolls up into the end of the fourth bar', () => {
    expect([13, 14, 15].map((step) => drumFillVelocity(3, 3, step))).toEqual([0.35, 0.55, 0.8]);
    expect(drumFillVelocity(3, 3, 12)).toBe(0);
  });

  it('starts earlier from the fifth slide', () => {
    expect(drumFillVelocity(4, 3, 11)).toBe(0.3);
    expect(drumFillVelocity(4, 3, 12)).toBe(0);
  });

  it('gives the finale a half-bar roll that reaches full level', () => {
    expect(drumFillVelocity(7, 3, 7)).toBe(0);
    expect(drumFillVelocity(7, 3, 8)).toBeCloseTo(0.3);
    expect(drumFillVelocity(7, 3, 15)).toBe(1);
  });
});

describe('rendering', () => {
  const created = vi.fn();

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    created.mockClear();
  });

  function setUp() {
    vi.useFakeTimers();
    // A context that refuses to render: enough to count how many renders were started.
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        constructor() {
          created();
          throw new Error('no audio in tests');
        }
      },
    );
    return createSoundtrack();
  }

  it('renders nothing while the sound is off, and starts when it is turned back on', async () => {
    const track = setUp();
    track.setMuted(true);

    track.section(3);
    track.prepare();
    await vi.advanceTimersByTimeAsync(5000);
    expect(created).not.toHaveBeenCalled();

    track.setMuted(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(created).toHaveBeenCalled();
    track.dispose();
  });

  it('waits for the page to settle before the first render', async () => {
    const track = setUp();

    track.prepare();
    await vi.advanceTimersByTimeAsync(10);
    expect(created).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5000);
    expect(created).toHaveBeenCalled();
    track.dispose();
  });
});
