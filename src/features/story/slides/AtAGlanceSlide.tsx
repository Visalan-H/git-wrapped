import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface AtAGlanceSlideProps {
  data: WrappedResponseV1;
}

const CONTRIBUTION_TYPES = [
  { key: 'commits', label: 'Commits' },
  { key: 'pullRequests', label: 'Pull requests' },
  { key: 'issues', label: 'Issues' },
  { key: 'pullRequestReviews', label: 'Reviews' },
] as const;

export function AtAGlanceSlide({ data }: AtAGlanceSlideProps) {
  return (
    <div className="slide slide--at-a-glance">
      <p className="slide__headline-number">{data.totals.contributions.toLocaleString()}</p>
      <p>public contributions in {data.reporting.displayLabel}.</p>

      <dl className="slide__stat-list">
        {CONTRIBUTION_TYPES.map(({ key, label }) => {
          const total = data.totals[key];
          if (!total.available) return null;
          return (
            <div className="slide__stat" key={key}>
              <dt>{label}</dt>
              <dd>{total.count.toLocaleString()}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
