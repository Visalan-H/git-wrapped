import { describe, expect, it } from 'vitest';

import { foldLoopTail, playableSlide, renderOrder } from './soundtrack';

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

describe('playableSlide', () => {
  const readyOnly = (...slides: number[]) => (slide: number) => slides.includes(slide);

  it("plays the slide's own loop once it is ready", () => {
    expect(playableSlide(3, readyOnly(0, 3), 0)).toBe(3);
  });

  it('keeps the current music going while the new loop renders', () => {
    expect(playableSlide(3, readyOnly(0, 1), 1)).toBe(1);
  });

  it('starts the nearest ready loop when nothing plays yet', () => {
    expect(playableSlide(1, readyOnly(0, 4), null)).toBe(0);
    expect(playableSlide(5, readyOnly(0, 6), null)).toBe(6);
  });

  it('waits when no loop is ready at all', () => {
    expect(playableSlide(2, readyOnly(), null)).toBeNull();
  });
});
