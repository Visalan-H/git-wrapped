import type { CSSProperties, ReactNode } from 'react';
import { motion, useTransform } from 'motion/react';

import { order } from './fit';
import { useCountUp } from './motion';
import { useDistance, useStoryPosition, type StoryPosition } from './storyMotion';

export interface CountUpProps {
  value: number;
  className?: string;
  style?: CSSProperties;
  delayMs?: number;
}

/**
 * A hero number that counts up. In the story it counts with the swipe, so it reaches its value as its slide lands.
 * Elsewhere it counts once on its own. Assistive tech reads the final value only.
 */
export function CountUp({ value, className, style, delayMs }: CountUpProps) {
  const position = useStoryPosition();
  const final = value.toLocaleString('en-US');

  return (
    <p className={className} style={style}>
      <span className="visually-hidden">{final}</span>
      {position ? <SwipeCount position={position} value={value} /> : <TimedCount delayMs={delayMs} value={value} />}
    </p>
  );
}

function TimedCount({ value, delayMs }: { value: number; delayMs?: number }) {
  const shown = useCountUp(value, { delayMs });
  return <span aria-hidden="true">{shown.toLocaleString('en-US')}</span>;
}

function SwipeCount({ value, position }: { value: number; position: StoryPosition }) {
  const distance = useDistance(position);
  const shown = useTransform(distance, (d) => {
    // Only a slide coming up from below counts. One that leaves, or comes back from above, keeps its value.
    const arrived = 1 - Math.min(1, Math.max(0, d) * 1.4);
    // Eased, so the count rushes early and slows into its value, like a counter settling.
    return Math.round(value * (1 - (1 - arrived) ** 3)).toLocaleString('en-US');
  });
  return <motion.span aria-hidden="true">{shown}</motion.span>;
}

interface RiseProps {
  children: ReactNode;
  i?: number;
  className?: string;
}

/**
 * One line of type. In the story it rides its slide, and as the slide comes up from below, later lines trail a
 * little further behind, so a swipe fans the words out. Elsewhere it rises once out of a mask, in reveal order `i`.
 */
export function Rise({ children, i = 0, className = '' }: RiseProps) {
  const position = useStoryPosition();
  if (position) {
    return (
      <SwipeRise className={className} i={i} position={position}>
        {children}
      </SwipeRise>
    );
  }

  return (
    <span className={`rise ${className}`.trim()} style={order(i)}>
      <span className="rise__inner rise__inner--once">{children}</span>
    </span>
  );
}

function SwipeRise({ children, i, className, position }: Required<RiseProps> & { position: StoryPosition }) {
  const distance = useDistance(position);
  // Each later line sits further below while its slide comes up, so it lands a beat after the one above it.
  const trail = Math.min(3, i * 0.4);
  const y = useTransform(distance, (d) => `${Math.min(1, Math.max(0, d)) * trail}em`);

  return (
    <span className={`rise ${className}`.trim()}>
      <motion.span className="rise__inner" style={{ y }}>
        {children}
      </motion.span>
    </span>
  );
}
