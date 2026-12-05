import { useMemo, type CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { fitSize, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';
import { daysSoFar } from '../calendarStats';

export interface ShowedUpSlideProps {
  data: WrappedResponseV1;
}

export function ShowedUpSlide({ data }: ShowedUpSlideProps) {
  const days = useMemo(
    () => daysSoFar(fillYear(data.calendar, data.reporting.year), data.reporting.to),
    [data.calendar, data.reporting.year, data.reporting.to],
  );
  const active = days.filter((day) => day.count > 0).length;
  const share = days.length > 0 ? active / days.length : 0;
  const percent = Math.round(share * 100);

  return (
    <div className="slide slide--showed-up">
      <p className="voice">
        <Rise i={1}>You showed up on</Rise>
      </p>
      <CountUp
        className="slide__headline-number"
        style={sizeStyle(fitSize(String(active), { max: 96, min: 40, emPerChar: 0.47 }))}
        value={active}
      />
      <p className="voice">
        <Rise i={3}>
          of {days.length} days{data.reporting.isYearToDate ? ' so far' : ''}.
        </Rise>
      </p>

      <div
        aria-label={`${percent}% of days with a contribution`}
        className="showed-up__bar"
        role="img"
        style={{ '--share': share.toFixed(4) } as CSSProperties}
      >
        <span aria-hidden="true" className="showed-up__fill" />
      </div>
      <p className="label">
        <Rise i={5}>That is {percent}% of the year.</Rise>
      </p>
    </div>
  );
}
