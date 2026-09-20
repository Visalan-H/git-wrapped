import { useState, type ReactNode } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { buildFinaleCardModel } from '../../../../shared/finaleCardModel';

export interface FinaleSlideProps {
  data: WrappedResponseV1;
  shareActions?: ReactNode;
}

export function FinaleSlide({ data, shareActions }: FinaleSlideProps) {
  const model = buildFinaleCardModel(data);
  const [avatarFailed, setAvatarFailed] = useState(false);

  return (
    <div className="slide slide--finale">
      <p className="eyebrow">{model.productName}</p>
      {avatarFailed ? (
        <div aria-hidden="true" className="slide__avatar-fallback">
          {model.displayName.slice(0, 1).toUpperCase()}
        </div>
      ) : (
        <img
          alt=""
          aria-hidden="true"
          className="slide__avatar"
          onError={() => setAvatarFailed(true)}
          src={model.avatarUrl}
        />
      )}
      <p className="slide__display-name">{model.displayName}</p>
      <p className="slide__headline-number">{model.headlineTotal.toLocaleString()}</p>
      <p>{model.reportingLabel}</p>
      <p className="slide__archetype-name">{model.archetypeDisplayName}</p>

      {model.badgeLabels.length > 0 ? (
        <ul aria-label="Badges" className="slide__badge-list">
          {model.badgeLabels.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      ) : null}

      <div className="slide__share-actions">{shareActions}</div>
    </div>
  );
}
