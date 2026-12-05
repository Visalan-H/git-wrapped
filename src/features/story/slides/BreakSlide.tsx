import { useMemo } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { fitSize, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';
import { YearGrid } from '../art/YearArt';
import { daysSoFar, longestBreak, nextDate, shortDate } from '../calendarStats';

export interface BreakSlideProps {
  data: WrappedResponseV1;
}

export function BreakSlide({ data }: BreakSlideProps) {
  const days = useMemo(() => fillYear(data.calendar, data.reporting.year), [data.calendar, data.reporting.year]);
  const run = useMemo(() => longestBreak(daysSoFar(days, data.reporting.to)), [days, data.reporting.to]);

  return (
    <div className="slide slide--break">
      {run === null ? (
        <>
          <p className="break__none">
            <Rise i={1}>No days off.</Rise>
          </p>
          <p className="voice">
            <Rise i={2}>You never skipped a day between your first and last contribution.</Rise>
          </p>
        </>
      ) : (
        <>
          <p className="voice">
            <Rise i={1}>Your longest break lasted</Rise>
          </p>
          <CountUp
            className="slide__headline-number"
            style={sizeStyle(fitSize(String(run.days), { max: 96, min: 40, emPerChar: 0.47 }))}
            value={run.days}
          />
          <p className="voice">
            <Rise i={3}>day{run.days === 1 ? '' : 's'}.</Rise>
          </p>
          <p className="label break__dates">
            <Rise i={4}>{run.days === 1 ? shortDate(run.from) : `${shortDate(run.from)} to ${shortDate(run.to)}`}</Rise>
          </p>
          <p className="voice break__back">
            <Rise i={5}>Then you came back on {shortDate(nextDate(run.to))}.</Rise>
          </p>
        </>
      )}

      <div className="consistency__calendar">
        <YearGrid days={days} highlight={run} weeksPerBlock={27} />
        {run === null ? null : (
          <p className="label consistency__legend">
            <span className="consistency__key">
              <span aria-hidden="true" className="consistency__swatch consistency__swatch--run" />
              Longest break
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
