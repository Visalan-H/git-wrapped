import type { CSSProperties } from 'react';

import { intensityLevel, type YearDay } from '../../../../shared/yearShape';

export interface FieldCell {
  level: 0 | 1 | 2 | 3 | 4;
  /** Every day in the cell is after the last covered day. Not the same as a quiet day. */
  future: boolean;
  /** At least one covered day in the cell belongs to the highlighted run. */
  run: boolean;
}

/**
 * Rolls the year up into one column per weekday and `rows` rows of consecutive weeks, so each cell is big enough
 * to read as a block. Level is the cell's share of the busiest cell.
 */
export function rollYear(
  days: readonly YearDay[],
  rows: number,
  highlight?: { from: string; to: string } | null,
): FieldCell[][] {
  const totalWeeks = (days[days.length - 1]?.week ?? 0) + 1;
  const sums = Array.from({ length: 7 }, () => Array.from({ length: rows }, () => 0));
  const seen = Array.from({ length: 7 }, () => Array.from({ length: rows }, () => 0));
  const future = Array.from({ length: 7 }, () => Array.from({ length: rows }, () => 0));
  const run = Array.from({ length: 7 }, () => Array.from({ length: rows }, () => false));

  for (const day of days) {
    const row = Math.min(rows - 1, Math.floor((day.week * rows) / totalWeeks));
    seen[day.weekday][row] += 1;
    if (day.future) {
      future[day.weekday][row] += 1;
      continue;
    }
    sums[day.weekday][row] += day.count;
    if (highlight && day.date >= highlight.from && day.date <= highlight.to) run[day.weekday][row] = true;
  }

  const max = Math.max(1, ...sums.flat());
  return sums.map((column, weekday) =>
    column.map((sum, row) => ({
      level: intensityLevel(sum, max),
      future: seen[weekday][row] > 0 && future[weekday][row] === seen[weekday][row],
      run: run[weekday][row],
    })),
  );
}

export interface YearFieldProps {
  columns: readonly (readonly FieldCell[])[];
  className?: string;
}

const CELL = 10;
const INSET = 0.5;

/** The rolled-up year as huge cells. One group per column, so a sweep animates seven nodes, not a hundred. */
export function YearField({ columns, className = '' }: YearFieldProps) {
  const rows = columns[0]?.length ?? 0;

  return (
    <svg
      aria-hidden="true"
      className={`year-field ${className}`.trim()}
      preserveAspectRatio="xMidYMin slice"
      viewBox={`0 0 ${columns.length * CELL} ${rows * CELL}`}
    >
      {columns.map((column, columnIndex) => (
        <g className="year-field__col" key={columnIndex} style={{ '--c': columnIndex } as CSSProperties}>
          {column.map((cell, rowIndex) => (
            <rect
              className={
                cell.future
                  ? 'year-field__cell year-field__cell--future'
                  : cell.run
                    ? 'year-field__cell year-field__cell--run'
                    : `year-field__cell year-field__cell--l${cell.level}`
              }
              height={CELL - INSET * 2}
              key={rowIndex}
              width={CELL - INSET * 2}
              x={columnIndex * CELL + INSET}
              y={rowIndex * CELL + INSET}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export interface YearGridProps {
  days: readonly YearDay[];
  /** Inclusive ISO dates of the run to highlight. */
  highlight?: { from: string; to: string } | null;
  /** How many week columns each block holds; the year wraps into as many blocks as needed. */
  weeksPerBlock: number;
  className?: string;
}

const DAY_CELL = 10;
const DAY_INSET = 0.6;

/** The contribution calendar drawn as blocks of week columns, with one run picked out. */
export function YearGrid({ days, highlight, weeksPerBlock, className = '' }: YearGridProps) {
  const max = Math.max(1, ...days.map((day) => day.count));
  const totalWeeks = (days[days.length - 1]?.week ?? 0) + 1;
  const blockCount = Math.ceil(totalWeeks / weeksPerBlock);
  const blocks = Array.from({ length: blockCount }, (_, block) => {
    const weeks = new Map<number, YearDay[]>();
    for (const day of days) {
      if (Math.floor(day.week / weeksPerBlock) !== block) continue;
      weeks.set(day.week, [...(weeks.get(day.week) ?? []), day]);
    }
    return [...weeks.entries()];
  });

  return (
    <div aria-hidden="true" className={`year-grid ${className}`.trim()}>
      {blocks.map((block, blockIndex) => (
        <svg key={blockIndex} viewBox={`0 0 ${weeksPerBlock * DAY_CELL} ${7 * DAY_CELL}`}>
          {block.map(([week, weekDays]) => (
            <g className="year-grid__week" key={week} style={{ '--w': week } as CSSProperties}>
              {weekDays.map((day) => {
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
                    height={DAY_CELL - DAY_INSET * 2}
                    key={day.date}
                    width={DAY_CELL - DAY_INSET * 2}
                    x={(week - blockIndex * weeksPerBlock) * DAY_CELL + DAY_INSET}
                    y={day.weekday * DAY_CELL + DAY_INSET}
                  />
                );
              })}
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}
