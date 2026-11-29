import { useMemo, type CSSProperties } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { fitSize, order, sizeStyle } from '../art/fit';
import { CountUp, Rise } from '../art/type';
import { rollYear, YearField } from '../art/YearArt';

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
  const days = useMemo(() => fillYear(data.calendar, data.reporting.year, data.reporting.through), [data.calendar, data.reporting.year, data.reporting.through]);
  const columns = useMemo(() => rollYear(days, 8), [days]);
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
      <YearField className="glance__field" columns={columns} />
      <div className="glance__hero">
        <CountUp
          className="slide__headline-number"
          style={sizeStyle(fitSize(total.toLocaleString('en-US'), { max: 34, min: 14, emPerChar: 0.6, maxWidth: 82 }))}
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
            style={{ ...order(index + 3), '--lit': row.count === 0 ? 0 : Math.max(1, Math.ceil((row.count / largest) * 7)) } as CSSProperties}
          >
            <dt>{row.label}</dt>
            <dd>{row.count.toLocaleString('en-US')}</dd>
            <span aria-hidden="true" className="glance__bar cellbar" />
          </div>
        ))}
      </dl>
    </div>
  );
}
