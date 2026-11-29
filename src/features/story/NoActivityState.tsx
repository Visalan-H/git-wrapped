import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import type { WrappedResponseV1 } from '../../../shared/contracts';
import { fillYear } from '../../../shared/yearShape';
import { Button } from '../../components/ui/Button';
import { productConfig } from '../../config/product';
import { Avatar } from './art/Avatar';
import { YearGrid } from './art/YearArt';

export interface NoActivityStateProps {
  data: WrappedResponseV1;
}

export function NoActivityState({ data }: NoActivityStateProps) {
  const navigate = useNavigate();
  const name = data.profile.displayName ?? data.profile.login;
  const days = useMemo(() => fillYear([], data.reporting.year, data.reporting.through), [data.reporting.year, data.reporting.through]);

  return (
    <main className="state state--quiet">
      <p className="state__brand">
        <span>
          <i aria-hidden="true" className="eq"><i /><i /><i /><i /></i>
          {productConfig.name}
        </span>
        <span>@{data.profile.login}</span>
      </p>

      <div className="quiet__art">
        <Avatar name={name} src={data.profile.avatarUrl} />
        {/* One row of the year, so the art stays short and both buttons fit on a phone's first screen. */}
        <YearGrid className="quiet__grid" days={days} weeksPerBlock={54} />
      </div>

      <div className="state__copy">
        <h1 className="state__title">Your next commit starts the story</h1>
        <p className="state__voice">
          {name} doesn&apos;t have any public {data.reporting.year} contributions yet.
        </p>
        <div className="state__actions">
          <Button onClick={() => window.location.reload()} tone="primary">
            Check again
          </Button>
          <Button onClick={() => navigate('/')} tone="secondary">
            Try another username
          </Button>
        </div>
      </div>
    </main>
  );
}
