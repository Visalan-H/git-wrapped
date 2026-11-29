import type { CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fitSize, sizeStyle } from '../art/fit';
import { Rise } from '../art/type';
import { intensityLevel } from '../../../../shared/yearShape';
import { formatLongDate, isFutureMonth } from '../format';

export interface MomentumSlideProps {
  data: WrappedResponseV1;
}

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function MomentumSlide({ data }: MomentumSlideProps) {
  const highestCount = Math.max(...data.monthlyActivity.map((month) => month.count));
  const maxCount = Math.max(1, highestCount);
  const peaks = data.monthlyActivity.filter((month) => month.count === highestCount && highestCount > 0);
  const peakNames = peaks.map((month) => MONTH_LABELS[month.month - 1]);
  const headline = peakNames.length <= 2 ? peakNames.join(' + ') : `${peakNames[0]} + ${peakNames.length - 1} more`;
  const isShared = peaks.length > 1;

  return (
    <div className="slide slide--momentum">
      {peaks.length > 0 ? (
        <div className="momentum__peak">
          <p className="voice">
            <Rise i={1}>{isShared ? 'Your loudest months were' : 'Your loudest month was'}</Rise>
          </p>
          <p className="momentum__month" style={sizeStyle(fitSize(headline, { max: 26, min: 10, emPerChar: 0.62, maxWidth: 82 }))}>
            <Rise i={2}>{headline}</Rise>
          </p>
          <p className="label">
            <Rise i={3}>
              {highestCount.toLocaleString('en-US')} contributions{isShared ? ' each' : ''}
            </Rise>
          </p>
        </div>
      ) : null}

      <p className="momentum__day">
        <Rise i={4}>
          {data.biggestDays.isTie ? 'One of your biggest days: ' : 'Your biggest day: '}
          {formatLongDate(data.biggestDays.dates[0])}, with {data.biggestDays.count} contributions.
        </Rise>
      </p>

      <h3 className="visually-hidden">Monthly contribution activity</h3>
      <ul aria-label="Monthly contribution activity" className="slide__month-chart">
        {data.monthlyActivity.map((month) => {
          const isPeak = peaks.some((peak) => peak.month === month.month);
          const isFuture = isFutureMonth(data.reporting, month.month);
          return (
            <li
              aria-label={`${MONTH_LABELS[month.month - 1]}: ${isFuture ? 'Not yet' : `${month.count} contributions`}`}
              className={
                isFuture
                  ? 'slide__month-bar slide__month-bar--future'
                  : isPeak
                    ? 'slide__month-bar slide__month-bar--peak'
                    : 'slide__month-bar'
              }
              data-level={isFuture ? 'future' : intensityLevel(month.count, maxCount)}
              key={month.month}
              style={{ '--i': month.month } as CSSProperties}
            >
              <span aria-hidden="true" className="slide__month-bar-label">
                {MONTH_LABELS[month.month - 1].slice(0, 3)}
              </span>
              <span aria-hidden="true" className="slide__month-bar-note">
                {isFuture ? 'not yet' : month.count}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
