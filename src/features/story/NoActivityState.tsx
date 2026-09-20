import { useNavigate } from 'react-router-dom';

import type { WrappedResponseV1 } from '../../../shared/contracts';
import { Button } from '../../components/ui/Button';

export interface NoActivityStateProps {
  data: WrappedResponseV1;
}

export function NoActivityState({ data }: NoActivityStateProps) {
  const navigate = useNavigate();

  return (
    <main className="showcase showcase--centered full-viewport-panel">
      <img alt="" aria-hidden="true" className="slide__avatar" src={data.profile.avatarUrl} />
      <h1>Your next commit starts the story</h1>
      <p className="showcase__lede">
        {data.profile.displayName ?? data.profile.login} doesn&apos;t have any public {data.reporting.year}{' '}
        contributions yet.
      </p>
      <div className="showcase__actions">
        <Button onClick={() => navigate('/')} tone="secondary">
          Try another username
        </Button>
        <Button
          onClick={() => window.location.reload()}
          tone="primary"
        >
          Check again
        </Button>
      </div>
    </main>
  );
}
