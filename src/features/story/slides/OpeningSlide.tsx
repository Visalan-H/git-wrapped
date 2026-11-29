import { useMemo } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { Avatar } from '../art/Avatar';
import { fitSize, sizeStyle } from '../art/fit';
import { Rise } from '../art/type';
import { rollYear, YearField } from '../art/YearArt';

export interface OpeningSlideProps {
  data: WrappedResponseV1;
}

export function OpeningSlide({ data }: OpeningSlideProps) {
  const displayName = data.profile.displayName ?? data.profile.login;
  const days = useMemo(() => fillYear(data.calendar, data.reporting.year, data.reporting.through), [data.calendar, data.reporting.year, data.reporting.through]);
  const columns = useMemo(() => rollYear(days, 15), [days]);
  const yearCopy = data.reporting.isYearToDate
    ? `${data.reporting.displayLabel}, in code`
    : `${data.reporting.year} in code`;
  const longestWord = displayName.split(/\s+/).reduce((longest, word) => (word.length > longest.length ? word : longest), '');

  return (
    <div className="slide slide--opening">
      <YearField className="opening__field" columns={columns} />
      <div className="opening__stack">
      <div className="opening__id">
        <Avatar alt={`${displayName}'s GitHub avatar`} name={displayName} src={data.profile.avatarUrl} />
        <a className="opening__login" href={data.profile.githubUrl} rel="noreferrer" target="_blank">
          @{data.profile.login}
        </a>
      </div>

      <p aria-hidden="true" className="opening__year">
        <Rise i={1}>{data.reporting.year}</Rise>
      </p>

      <div className="opening__who">
        <p className="slide__display-name" style={sizeStyle(fitSize(longestWord, { max: 15, min: 7, emPerChar: 0.62, maxWidth: 76 }))}>
          <Rise i={2}>{displayName}</Rise>
        </p>
        <p className="voice">
          <Rise i={3}>{yearCopy}</Rise>
        </p>
      </div>
      </div>
    </div>
  );
}
