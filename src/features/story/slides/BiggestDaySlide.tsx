import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fitSize, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';
import { formatLongDate } from '../format';

export interface BiggestDaySlideProps {
  data: WrappedResponseV1;
}

function weekdayName(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

export function BiggestDaySlide({ data }: BiggestDaySlideProps) {
  const { count, dates, isTie } = data.biggestDays;
  const date = formatLongDate(dates[0]);
  const others = dates.length - 1;

  return (
    <div className="slide slide--biggest-day">
      <p className="voice">
        <Rise i={1}>{isTie ? 'One of your biggest days was' : 'Your biggest day was'}</Rise>
      </p>
      <p className="biggest__date" style={sizeStyle(fitSize(date, { max: 30, min: 12, emPerChar: 0.5 }))}>
        <Rise i={2}>{date}</Rise>
      </p>
      <p className="label">
        <Rise i={3}>a {weekdayName(dates[0])}</Rise>
      </p>
      <CountUp
        className="slide__headline-number biggest__count"
        style={sizeStyle(fitSize(count.toLocaleString('en-US'), { max: 96, min: 40, emPerChar: 0.47 }))}
        value={count}
      />
      <p className="voice">
        <Rise i={5}>contribution{count === 1 ? '' : 's'} in one day.</Rise>
      </p>
      {others > 0 ? (
        <p className="label biggest__tie">
          <Rise i={6}>
            {others} other day{others === 1 ? '' : 's'} matched it.
          </Rise>
        </p>
      ) : null}
    </div>
  );
}
