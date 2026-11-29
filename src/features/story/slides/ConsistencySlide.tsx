import { useMemo, useRef } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { fitSize, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';
import { useStageLandscape } from '../art/useStageLandscape';
import { YearGrid } from '../art/YearArt';

export interface ConsistencySlideProps {
  data: WrappedResponseV1;
}

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function ConsistencySlide({ data }: ConsistencySlideProps) {
  const { longestStreak } = data;
  const calendar = useRef<HTMLDivElement>(null);
  const landscape = useStageLandscape(calendar);
  const days = useMemo(() => fillYear(data.calendar, data.reporting.year, data.reporting.through), [data.calendar, data.reporting.year, data.reporting.through]);
  const activeDays = days.filter((day) => !day.future && day.count > 0).length;
  const run =
    longestStreak.from !== null && longestStreak.to !== null
      ? { from: longestStreak.from, to: longestStreak.to }
      : null;

  return (
    <div className="slide slide--consistency">
      <div className="consistency__hero">
        {run === null ? (
          <p className="consistency__none">
            <Rise i={1}>You haven&apos;t started a streak yet this year.</Rise>
          </p>
        ) : (
          <>
            <CountUp
              className="slide__headline-number"
              style={sizeStyle(fitSize(String(longestStreak.days), { max: 30, min: 16, emPerChar: 0.6, maxWidth: 70 }))}
              value={longestStreak.days}
            />
            <p className="voice">
              <Rise i={2}>day{longestStreak.days === 1 ? '' : 's'} in your longest streak in a row.</Rise>
            </p>
            <p className="label">
              <Rise i={3}>
                {longestStreak.days === 1 ? shortDate(run.from) : `${shortDate(run.from)} to ${shortDate(run.to)}`}
              </Rise>
            </p>
          </>
        )}
      </div>

      <div className="consistency__calendar" ref={calendar}>
        <YearGrid className="consistency__grid" days={days} highlight={run} weeksPerBlock={landscape ? 54 : 18} />
        <p className="label">
          {activeDays} active day{activeDays === 1 ? '' : 's'} on the calendar
        </p>
      </div>
    </div>
  );
}
