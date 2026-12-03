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
    const arrived = 1 - Math.min(1, Math.abs(d) * 1.4);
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
 * One line of type behind a mask. In the story it rides the swipe: it rises into view as its slide comes up and
 * leaves upward as the slide goes, and later lines lag a little, so a swipe fans the words out. Elsewhere it rises
 * once on its own, in reveal order `i`.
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
  // Each later line travels further for the same swipe, so it arrives a beat after the one above it.
  const lag = 1 + i * 0.28;
  const y = useTransform(distance, (d) => `${Math.max(-1.15, Math.min(1.15, d * lag)) * 115}%`);

  return (
    <span className={`rise ${className}`.trim()}>
      <motion.span className="rise__inner" style={{ y }}>
        {children}
      </motion.span>
    </span>
  );
}
