import { useEffect, useState, type CSSProperties } from 'react';

import { productConfig } from '../../config/product';
import { usePrefersReducedMotion } from './art/motion';

const PHASES = [
  'Finding the public profile',
  'Reading contributions',
  'Building the story',
] as const;

const PHASE_INTERVAL_MS = 1800;
const COLUMNS = 9;
const LEVELS = [0, 1, 0, 2, 1, 3, 0, 4] as const;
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
      <p className="state__brand">
        <span>{productConfig.name}</span>
        <span>{username ? `@${username}` : productConfig.reportingYear}</span>
      </p>

      <svg aria-hidden="true" className="loading__grid" viewBox={`0 0 ${COLUMNS * 10} ${ROWS * 10}`}>
        {Array.from({ length: COLUMNS }, (_, column) => (
          // One animated group per column, so the whole grid fills in sweeps instead of cell by cell.
          <g className="loading__col" key={column} style={{ '--d': (column * 0.22).toFixed(2) } as CSSProperties}>
            {Array.from({ length: ROWS }, (_, row) => (
              <rect
                className={`year-field__cell year-field__cell--l${LEVELS[Math.floor(scatter(column, row) * LEVELS.length)]}`}
                height="9"
                key={row}
                width="9"
                x={column * 10 + 0.5}
                y={row * 10 + 0.5}
              />
            ))}
          </g>
        ))}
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
