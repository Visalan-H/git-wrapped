import type { CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fitSize, order, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';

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
  const total = data.totals.contributions;
  const privateCount = data.totals.privateContributions ?? 0;
  const rows = CONTRIBUTION_TYPES.flatMap(({ key, label }) => {
    const entry = data.totals[key];
    return entry.available ? [{ key, label, count: entry.count }] : [];
  });
  const largest = Math.max(1, ...rows.map((row) => row.count));
  const period = data.reporting.isYearToDate ? `from ${data.reporting.displayLabel}` : `in ${data.reporting.year}`;

  return (
    <div className="slide slide--at-a-glance">
      <div className="glance__hero">
        <CountUp
          className="slide__headline-number"
          style={sizeStyle(fitSize(total.toLocaleString('en-US'), { max: 38, min: 16, emPerChar: 0.64 }))}
          value={total}
        />
        <p className="voice">
          <Rise i={2}>
            {/* GitHub gives private work as one count, with no breakdown and no repository names. */}
            {privateCount > 0
              ? `contributions ${period}, ${privateCount.toLocaleString('en-US')} of them private. Your public work:`
              : `public contributions ${period}.`}
          </Rise>
        </p>
      </div>

      <dl className="glance__ledger">
        {rows.map((row, index) => (
          <div
            className="glance__row"
            key={row.key}
            style={{ ...order(index + 3), '--share': (row.count / largest).toFixed(4) } as CSSProperties}
          >
            <dt>{row.label}</dt>
            <dd>{row.count.toLocaleString('en-US')}</dd>
            <span aria-hidden="true" className="glance__bar" />
          </div>
        ))}
      </dl>
    </div>
  );
}
