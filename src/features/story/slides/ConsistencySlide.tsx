import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface ConsistencySlideProps {
  data: WrappedResponseV1;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function joinWeekdayNames(weekdays: readonly number[]): string {
  const names = weekdays.map((day) => WEEKDAY_NAMES[day]);
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function ConsistencySlide({ data }: ConsistencySlideProps) {
  const { longestStreak, busiestWeekdays } = data;

  return (
    <div className="slide slide--consistency">
      <p>
        {longestStreak.days === 0
          ? "You haven't started a streak yet this year."
          : `Your longest streak: ${longestStreak.days} day${longestStreak.days === 1 ? '' : 's'} in a row.`}
      </p>
      <p>
        {busiestWeekdays.isTie
          ? `You're equally active on ${joinWeekdayNames(busiestWeekdays.weekdays)}.`
          : `Your busiest day of the week is ${joinWeekdayNames(busiestWeekdays.weekdays)}.`}
      </p>
    </div>
  );
}
