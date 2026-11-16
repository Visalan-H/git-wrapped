import type { CSSProperties } from 'react';

/**
 * Picks a display size, in stage units, that lets `text` span `maxWidth`
 * without overflowing. `emPerChar` is the average advance of the face in use.
 */
export function fitSize(text: string, options: { maxWidth?: number; emPerChar?: number; max?: number; min?: number } = {}): number {
  const { maxWidth = 88, emPerChar = 0.47, max = 60, min = 12 } = options;
  const length = Math.max(1, text.length);
  return Math.max(min, Math.min(max, maxWidth / (length * emPerChar)));
}

export function sizeStyle(size: number): CSSProperties {
  return { '--size': size.toFixed(2) } as CSSProperties;
}

export function order(index: number): CSSProperties {
  return { '--i': index } as CSSProperties;
}
