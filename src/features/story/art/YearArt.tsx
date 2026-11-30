import type { CSSProperties } from 'react';

import { intensityLevel, type YearDay } from '../../../../shared/yearShape';

export interface YearGridProps {
  days: readonly YearDay[];
  /** Inclusive ISO dates of the run to highlight. */
  highlight?: { from: string; to: string } | null;
  /** How many week columns each block holds; the year wraps into as many blocks as needed. */
  weeksPerBlock: number;
  className?: string;
}

const CELL = 10;
const INSET = 1;

/** The contribution calendar drawn as blocks of week columns, with one run picked out. */
export function YearGrid({ days, highlight, weeksPerBlock, className = '' }: YearGridProps) {
  const max = Math.max(1, ...days.map((day) => day.count));
  const totalWeeks = (days[days.length - 1]?.week ?? 0) + 1;
  const blockCount = Math.ceil(totalWeeks / weeksPerBlock);
  const blocks = Array.from({ length: blockCount }, (_, block) =>
    days.filter((day) => Math.floor(day.week / weeksPerBlock) === block),
  );

  return (
    <div aria-hidden="true" className={`year-grid ${className}`.trim()}>
      {blocks.map((block, blockIndex) => (
        <svg key={blockIndex} style={{ '--b': blockIndex } as CSSProperties} viewBox={`0 0 ${weeksPerBlock * CELL} ${7 * CELL}`}>
          {block.map((day) => {
            const inRun = Boolean(highlight && day.date >= highlight.from && day.date <= highlight.to);
            const level = intensityLevel(day.count, max);
            return (
              <rect
                className={
                  day.future
                    ? 'year-grid__cell year-grid__cell--future'
                    : inRun
                      ? 'year-grid__cell year-grid__cell--run'
                      : `year-grid__cell year-grid__cell--l${level}`
                }
                height={CELL - INSET * 2}
                key={day.date}
                style={{ '--w': day.week } as CSSProperties}
                width={CELL - INSET * 2}
                x={(day.week - blockIndex * weeksPerBlock) * CELL + INSET}
                y={day.weekday * CELL + INSET}
              />
            );
          })}
        </svg>
      ))}
    </div>
  );
}
