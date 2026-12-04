import { useEffect, useState, type CSSProperties } from 'react';

import { productConfig } from '../../config/product';
import { PageGlow } from './art/ContourGlow';
import { usePrefersReducedMotion } from './art/motion';

const PHASES = [
  'Finding the public profile',
  'Reading contributions',
  'Building the story',
] as const;

const PHASE_INTERVAL_MS = 1800;
const COLUMNS = 18;
const ROWS = 7;

/** A stable scatter, so the grid fills in an uneven order without any randomness at render time. */
function scatter(column: number, row: number): number {
  return ((column * 7 + row * 13 + column * row * 3) % 11) / 11;
}

export interface LoadingStateProps {
  username?: string;
}

export function LoadingState({ username }: LoadingStateProps) {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;

    const id = window.setInterval(() => {
      setPhaseIndex((index) => Math.min(index + 1, PHASES.length - 1));
    }, PHASE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  return (
    <main className="state state--loading" role="status">
      <PageGlow seed="at-a-glance" />
      <p className="state__brand">
        <span>{productConfig.name}</span>
        <span>{username ? `@${username}` : productConfig.reportingYear}</span>
      </p>

      <svg aria-hidden="true" className="loading__grid" viewBox={`0 0 ${COLUMNS * 10} ${ROWS * 10}`}>
        {Array.from({ length: COLUMNS * ROWS }, (_, cell) => {
          const column = Math.floor(cell / ROWS);
          const row = cell % ROWS;
          return (
            <rect
              height="8"
              rx="2"
              key={cell}
              style={{ '--d': (column * 0.09 + scatter(column, row) * 0.9).toFixed(2) } as CSSProperties}
              width="8"
              x={column * 10 + 1}
              y={row * 10 + 1}
            />
          );
        })}
      </svg>

      <div className="state__copy">
        <h1 className="state__title">Building your Wrapped</h1>
        <p className="state__voice" key={phaseIndex}>
          {PHASES[phaseIndex]}&hellip;
        </p>
        <ol aria-hidden="true" className="loading__steps">
          {PHASES.map((phase, index) => (
            <li className={index <= phaseIndex ? 'loading__step loading__step--on' : 'loading__step'} key={phase} />
          ))}
        </ol>
      </div>

      <p className="state__foot">{productConfig.publicDataDisclaimer}</p>
    </main>
  );
}
