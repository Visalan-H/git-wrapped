import { useState } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface OpeningSlideProps {
  data: WrappedResponseV1;
}

export function OpeningSlide({ data }: OpeningSlideProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const displayName = data.profile.displayName ?? data.profile.login;
  const yearCopy = data.reporting.isYearToDate
    ? `${data.reporting.year} so far, in code`
    : `${data.reporting.year} in code`;

  return (
    <div className="slide slide--opening">
      {avatarFailed ? (
        <div aria-hidden="true" className="slide__avatar-fallback">
          {displayName.slice(0, 1).toUpperCase()}
        </div>
      ) : (
        <img
          alt={`${displayName}'s GitHub avatar`}
          className="slide__avatar"
          onError={() => setAvatarFailed(true)}
          src={data.profile.avatarUrl}
        />
      )}
      <p className="slide__display-name">{displayName}</p>
      <p>
        <a href={data.profile.githubUrl} rel="noreferrer" target="_blank">
          @{data.profile.login}
        </a>
        's {yearCopy}
      </p>
    </div>
  );
}
