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
      {longestStreak.days === 0 ? (
        <p>You haven&apos;t started a streak yet this year.</p>
      ) : (
        <>
          <p className="slide__headline-number">{longestStreak.days}</p>
          <p>day{longestStreak.days === 1 ? '' : 's'} in your longest streak in a row.</p>
        </>
      )}

      <p className="slide__archetype-name">
        {busiestWeekdays.isTie ? 'Equally active' : joinWeekdayNames(busiestWeekdays.weekdays)}
      </p>
      <p>
        {busiestWeekdays.isTie
          ? `You're equally active on ${joinWeekdayNames(busiestWeekdays.weekdays)}.`
          : 'is your busiest day of the week.'}
      </p>
    </div>
  );
}
