import type { CSSProperties, ReactNode } from 'react';

import { order } from './fit';
import { useCountUp } from './motion';

export interface CountUpProps {
  value: number;
  className?: string;
  style?: CSSProperties;
  delayMs?: number;
}

/** A hero number that counts up once. Assistive tech reads the final value only. */
export function CountUp({ value, className, style, delayMs }: CountUpProps) {
  const { ref, initial } = useCountUp(value, { delayMs });
  const final = value.toLocaleString('en-US');

  return (
    <p className={className} style={style}>
      <span className="visually-hidden">{final}</span>
      <span aria-hidden="true" ref={ref}>
        {initial.toLocaleString('en-US')}
      </span>
    </p>
  );
}

/** One line of type that rises out of a mask, in reveal order `i`. */
export function Rise({ children, i = 0, className = '' }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <span className={`rise ${className}`.trim()} style={order(i)}>
      <span className="rise__inner">{children}</span>
    </span>
  );
}
