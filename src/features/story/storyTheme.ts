import type { CSSProperties } from 'react';

export interface SlideTheme {
  ground: string;
  accent: string;
}

/** Each slide's near-black ground and its one accent. The story blends from one to the next as you swipe. */
const THEMES: Record<string, SlideTheme> = {
  opening: { ground: '#120f0d', accent: '#ff8a6b' },
  'at-a-glance': { ground: '#0d0b1a', accent: '#b9a8ff' },
  momentum: { ground: '#0b110c', accent: '#c8f53c' },
  'biggest-day': { ground: '#140d0a', accent: '#ffbd6b' },
  'showed-up': { ground: '#0d0b1a', accent: '#b9a8ff' },
  consistency: { ground: '#150b12', accent: '#ff8fd0' },
  break: { ground: '#0b110c', accent: '#c8f53c' },
  rhythm: { ground: '#0a1116', accent: '#7fe6f2' },
  'code-dna': { ground: '#140d0a', accent: '#ff8a6b' },
  projects: { ground: '#0d0b1a', accent: '#c8f53c' },
  finale: { ground: '#120f0d', accent: '#ff8a6b' },
};

const FALLBACK: SlideTheme = THEMES.opening;

export function slideTheme(id: string): SlideTheme {
  return THEMES[id] ?? FALLBACK;
}

export function themeStyle(id: string): CSSProperties {
  const theme = slideTheme(id);
  return { '--ground': theme.ground, '--accent': theme.accent } as CSSProperties;
}
