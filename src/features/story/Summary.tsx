import type { WrappedResponseV1 } from '../../../shared/contracts';
import { Button } from '../../components/ui/Button';
import { describeActivityTime } from './activityTime';
import { reportTitle } from './storyModel';

export interface SummaryProps {
  data: WrappedResponseV1;
  onReturn: () => void;
}

const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function Summary({ data, onReturn }: SummaryProps) {
  return (
    <main className="summary">
      <Button onClick={onReturn} tone="secondary">
        Back to the story
      </Button>

      <h1>
        {reportTitle(data)}
      </h1>
      <p>
        <a href={data.profile.githubUrl} rel="noreferrer" target="_blank">
          @{data.profile.login} on GitHub
        </a>
      </p>

      <h2>Totals</h2>
      <p>
        {data.totals.contributions.toLocaleString()}{' '}
        {(data.totals.privateContributions ?? 0) > 0
          ? `contributions, including ${(data.totals.privateContributions ?? 0).toLocaleString()} private.`
          : 'public contributions.'}
      </p>
      <ul>
        {data.totals.commits.available ? <li>Commits: {data.totals.commits.count}</li> : null}
        {data.totals.issues.available ? <li>Issues: {data.totals.issues.count}</li> : null}
        {data.totals.pullRequests.available ? <li>Pull requests: {data.totals.pullRequests.count}</li> : null}
        {data.totals.pullRequestReviews.available ? (
          <li>Reviews: {data.totals.pullRequestReviews.count}</li>
        ) : null}
      </ul>

      <h2>Monthly activity</h2>
      <table>
        <caption className="visually-hidden">Contributions by month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Contributions</th>
          </tr>
        </thead>
        <tbody>
          {data.monthlyActivity.map((month) => (
            <tr key={month.month}>
              <th scope="row">{MONTH_LABELS[month.month - 1]}</th>
              <td>{month.count}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Biggest day and streak</h2>
      <p>
        {data.biggestDays.isTie ? 'One of your biggest days: ' : 'Your biggest day: '}
        {data.biggestDays.dates.join(', ')} with {data.biggestDays.count} contributions.
      </p>
      <p>
        {data.longestStreak.days === 0
          ? 'No streak yet this year.'
          : `Longest streak: ${data.longestStreak.days} days (${data.longestStreak.from} to ${data.longestStreak.to}).`}
      </p>
      <p>
        {data.busiestWeekdays.isTie ? 'Equally active on: ' : 'Busiest day of the week: '}
        {data.busiestWeekdays.weekdays.map((day) => WEEKDAY_NAMES[day]).join(', ')}.
      </p>

      <h2>Coding rhythm</h2>
      {data.activityTime.available ? (
        <p>{describeActivityTime(data.activityTime.value)}</p>
      ) : (
        <p>Not enough trustworthy timestamp data to show a rhythm.</p>
      )}
      <p>Archetype: {data.archetype.displayName}. {data.archetype.explanation}</p>

      <h2>Languages</h2>
      {data.languages.available ? (
        <>
          <ul>
            {data.languages.values.map((language) => (
              <li key={language.name}>
                {language.name}: {language.percentage.toFixed(1)}%
              </li>
            ))}
          </ul>
          <p>
            Based on up to {data.languages.repositorySample.examined} of{' '}
            {data.languages.repositorySample.totalPublic} public, non-fork repos.
          </p>
        </>
      ) : (
        <p>Language composition is not available.</p>
      )}

      <h2>Repositories</h2>
      {data.repositories.available && data.repositories.values.length > 0 ? (
        <ul>
          {data.repositories.values.map((repository) => (
            <li key={`${repository.owner}/${repository.name}`}>
              <a href={repository.githubUrl} rel="noreferrer" target="_blank">
                {repository.owner}/{repository.name}
              </a>
              : {repository.commitContributions} commit contributions
            </li>
          ))}
        </ul>
      ) : (
        <p>No ranked public repository commits yet this year.</p>
      )}
      {data.repositoriesCreated.available ? (
        <p>{data.repositoriesCreated.count} public repositories started this year.</p>
      ) : null}

      <h2>Badges</h2>
      {data.badges.length > 0 ? (
        <ul>
          {data.badges.map((badge) => (
            <li key={badge.id}>{badge.label}</li>
          ))}
        </ul>
      ) : (
        <p>No badges earned this year.</p>
      )}
    </main>
  );
}
