import { useMemo, type ReactNode } from 'react';

import type { WrappedResponseV1 } from '../../../../shared/contracts';
import { buildFinaleCardModel } from '../../../../shared/finaleCardModel';
import { renderFinaleCardSvg } from '../../../../shared/finaleCardSvg';

export interface FinaleSlideProps {
  data: WrappedResponseV1;
  shareActions?: ReactNode;
}

export function FinaleSlide({ data, shareActions }: FinaleSlideProps) {
  const model = useMemo(() => buildFinaleCardModel(data), [data]);
  // The poster on screen is the same SVG the card endpoint serves, so the two cannot drift.
  const poster = useMemo(() => renderFinaleCardSvg(model), [model]);

  return (
    <div className="slide slide--finale">
      <div className="finale__poster">
        <div aria-hidden="true" className="finale__sheet" dangerouslySetInnerHTML={{ __html: poster }} />
      </div>

      <p aria-hidden="true" className="finale__line">
        That&apos;s your year. <em>Post it.</em>
      </p>

      <div className="visually-hidden">
        <p className="slide__display-name">{model.displayName}</p>
        <p>
          {model.headlineTotal.toLocaleString('en-US')}{' '}
          {model.privateContributions > 0
            ? `contributions, ${model.privateContributions.toLocaleString('en-US')} of them private,`
            : 'public contributions,'}{' '}
          {model.reportingLabel}
        </p>
        <p className="slide__archetype-name">{model.archetypeDisplayName}</p>
        {model.badgeLabels.length > 0 ? (
          <ul aria-label="Badges">
            {model.badgeLabels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="slide__share-actions">{shareActions}</div>
    </div>
  );
}
