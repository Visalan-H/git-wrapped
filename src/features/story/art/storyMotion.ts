import { createContext, useContext } from 'react';
import { useTransform, type MotionValue } from 'motion/react';

export interface StoryPosition {
  /** Where the story is, in slides. 2.4 means four tenths of the way from the third slide to the fourth. */
  progress: MotionValue<number>;
  /** This slide's place in the story. */
  at: number;
}

/** Given to each slide in the full story. The landing preview has none, so its slides animate on their own. */
export const StoryPositionContext = createContext<StoryPosition | null>(null);

export function useStoryPosition(): StoryPosition | null {
  return useContext(StoryPositionContext);
}

/** How far this slide sits from the screen: 0 on screen, 1 a screen below, -1 a screen above. */
export function useDistance(position: StoryPosition): MotionValue<number> {
  return useTransform(position.progress, (progress) => position.at - progress);
}
