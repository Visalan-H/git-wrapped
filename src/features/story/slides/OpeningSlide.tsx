import { useMemo } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { fillYear } from '../../../../shared/yearShape';
import { Avatar } from '../art/Avatar';
import { fitSize, sizeStyle } from '../art/fit';
import { Rise } from '../art/type';
import { YearSkyline } from '../art/YearArt';

export interface OpeningSlideProps {
  data: WrappedResponseV1;
}

export function OpeningSlide({ data }: OpeningSlideProps) {
  const displayName = data.profile.displayName ?? data.profile.login;
  const days = useMemo(() => fillYear(data.calendar, data.reporting.year, data.reporting.through), [data.calendar, data.reporting.year, data.reporting.through]);
  const yearCopy = data.reporting.isYearToDate
    ? `${data.reporting.displayLabel}, in code`
    : `${data.reporting.year} in code`;
  const longestWord = displayName.split(/\s+/).reduce((longest, word) => (word.length > longest.length ? word : longest), '');

  return (
    <div className="slide slide--opening">
      <div className="opening__id">
        <Avatar alt={`${displayName}'s GitHub avatar`} name={displayName} src={data.profile.avatarUrl} />
        <a className="opening__login" href={data.profile.githubUrl} rel="noreferrer" target="_blank">
          @{data.profile.login}
        </a>
        <span aria-hidden="true" className="eq opening__eq">
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>

      <p aria-hidden="true" className="opening__year">
        <Rise i={1}>{data.reporting.year}</Rise>
      </p>

      <div className="opening__who">
        <p className="slide__display-name" style={sizeStyle(fitSize(longestWord, { max: 15, min: 7, emPerChar: 0.78 }))}>
          <Rise i={2}>{displayName}</Rise>
        </p>
        <p className="voice">
          <Rise i={3}>{yearCopy}</Rise>
        </p>
      </div>

      <YearSkyline className="opening__skyline" days={days} />
    </div>
  );
}
