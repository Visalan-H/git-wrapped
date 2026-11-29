import type { CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { weekdayTotals } from '../../../../shared/yearShape';
import { describeActivityTime } from '../activityTime';
import { fitSize, sizeStyle } from '../art/fit';
import { Rise } from '../art/type';

export interface RhythmSlideProps {
  data: WrappedResponseV1;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function joinWeekdayNames(weekdays: readonly number[]): string {
  const names = weekdays.map((day) => WEEKDAY_NAMES[day]);
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function longestWord(text: string): string {
  return text.split(/[\s-]+/).reduce((longest, word) => (word.length > longest.length ? word : longest), '');
}

export function RhythmSlide({ data }: RhythmSlideProps) {
  const { activityTime, archetype, busiestWeekdays } = data;
  const totals = weekdayTotals(data.calendar);
  const largest = Math.max(1, ...totals);
  const single = !busiestWeekdays.isTie && busiestWeekdays.weekdays.length === 1;
  const headline = single
    ? `${WEEKDAY_NAMES[busiestWeekdays.weekdays[0]]}s`
    : busiestWeekdays.weekdays.length === 7
      ? 'Every day'
      : busiestWeekdays.weekdays.map((day) => WEEKDAY_NAMES[day].slice(0, 3)).join(' + ');

  return (
    <div className="slide slide--rhythm">
      <div className="rhythm__day">
        <p className="visually-hidden">
          {single
            ? `${joinWeekdayNames(busiestWeekdays.weekdays)} is your busiest day of the week.`
            : `You're equally active on ${joinWeekdayNames(busiestWeekdays.weekdays)}.`}
        </p>
        <p aria-hidden="true" className="voice">
          <Rise i={1}>{single ? 'Your busiest day of the week:' : 'Equally active on'}</Rise>
        </p>
        <p
          aria-hidden="true"
          className="rhythm__weekday"
          style={sizeStyle(fitSize(headline, { max: 22, min: 9, emPerChar: 0.62, maxWidth: 82 }))}
        >
          <Rise i={2}>{headline}</Rise>
        </p>
        {single ? (
          <p aria-hidden="true" className="label rhythm__count">
            <Rise i={3}>
              {totals[busiestWeekdays.weekdays[0]].toLocaleString('en-US')} contributions,{' '}
              {Math.round((totals[busiestWeekdays.weekdays[0]] / Math.max(1, totals.reduce((sum, total) => sum + total, 0))) * 100)}% of
              your year
            </Rise>
          </p>
        ) : null}
      </div>

      <ol aria-label="Contributions by weekday" className="rhythm__week">
        {totals.map((total, weekday) => (
          <li
            aria-label={`${WEEKDAY_NAMES[weekday]}: ${total} contributions`}
            className={busiestWeekdays.weekdays.includes(weekday) && total > 0 ? 'rhythm__dot rhythm__dot--peak' : 'rhythm__dot'}
            key={WEEKDAY_NAMES[weekday]}
            style={{ '--i': weekday, '--scale': Math.sqrt(total / largest).toFixed(4), '--lit': total === 0 ? 0 : Math.max(1, Math.round(Math.sqrt(total / largest) * 5)) } as CSSProperties}
          >
            <span aria-hidden="true" className="rhythm__disc" />
            <span aria-hidden="true" className="rhythm__initial">
              {WEEKDAY_NAMES[weekday].slice(0, 1)}
            </span>
          </li>
        ))}
      </ol>

      {activityTime.available ? <p className="label rhythm__hour">{describeActivityTime(activityTime.value)}</p> : null}

      <div className="rhythm__archetype">
        <p className="label">
          <Rise i={9}>Your archetype</Rise>
        </p>
        <p
          className="slide__archetype-name"
          style={sizeStyle(fitSize(longestWord(archetype.displayName), { max: 15, min: 8, emPerChar: 0.62, maxWidth: 82 }))}
        >
          <Rise i={10}>{archetype.displayName}</Rise>
        </p>
        <p className="voice">
          <Rise i={11}>{archetype.explanation}</Rise>
        </p>
      </div>
    </div>
  );
}
