import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface MomentumSlideProps {
  data: WrappedResponseV1;
}

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function MomentumSlide({ data }: MomentumSlideProps) {
  const maxCount = Math.max(1, ...data.monthlyActivity.map((month) => month.count));
  const highestCount = Math.max(...data.monthlyActivity.map((month) => month.count));
  const highestMonths = data.monthlyActivity.filter((month) => month.count === highestCount && highestCount > 0);

  return (
    <div className="slide slide--momentum">
      <h3 className="visually-hidden">Monthly contribution activity</h3>
      <ul aria-label="Monthly contribution activity" className="slide__month-chart">
        {data.monthlyActivity.map((month) => (
          <li
            aria-label={`${MONTH_LABELS[month.month - 1]}: ${month.count} contributions`}
            className={highestMonths.some((highest) => highest.month === month.month) ? 'slide__month-bar slide__month-bar--peak' : 'slide__month-bar'}
            key={month.month}
          >
            <span aria-hidden="true" className="slide__month-bar-fill" style={{ height: `${(month.count / maxCount) * 100}%` }} />
            <span aria-hidden="true" className="slide__month-bar-label">
              {MONTH_LABELS[month.month - 1].slice(0, 3)}
            </span>
          </li>
        ))}
      </ul>

      <p>
        {data.biggestDays.isTie ? 'One of your biggest days: ' : 'Your biggest day: '}
        {formatDate(data.biggestDays.dates[0])}, with {data.biggestDays.count} contributions.
      </p>
    </div>
  );
}
