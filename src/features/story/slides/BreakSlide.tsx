import { useMemo } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { fitSize, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';
import { daysSoFar, longestBreak, nextDate, shortDate } from '../calendarStats';

export interface BreakSlideProps {
  data: WrappedResponseV1;
}

export function BreakSlide({ data }: BreakSlideProps) {
  const run = useMemo(
    () => longestBreak(daysSoFar(fillYear(data.calendar, data.reporting.year), data.reporting.to)),
    [data.calendar, data.reporting.year, data.reporting.to],
  );

  if (run === null) {
    return (
      <div className="slide slide--break">
        <p className="break__none">
          <Rise i={1}>No days off.</Rise>
        </p>
        <p className="voice">
          <Rise i={2}>You never skipped a day between your first and last contribution.</Rise>
        </p>
      </div>
    );
  }

  return (
    <div className="slide slide--break">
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
    </div>
  );
}
