import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isGitHubUsername } from '../../../shared/contracts';
import { NotFoundRoute } from '../landing/NotFoundRoute';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';
import { NoActivityState } from './NoActivityState';
import { ShareActions } from './ShareActions';
import { StoryController } from './StoryController';
import { Summary } from './Summary';
import { buildStorySlides } from './storyModel';
import { useWrappedReport } from './useWrappedReport';

export function WrappedRoute() {
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const [showSummary, setShowSummary] = useState(false);
  const isValid = Boolean(username) && isGitHubUsername(username!);
  const { state, retry } = useWrappedReport(isValid ? username! : '');

  if (!isValid) return <NotFoundRoute />;

  if (state.status === 'loading') return <LoadingState username={username!} />;

  if (state.status === 'error') {
    return <ErrorState code={state.code} retry={retry} retryAfterSeconds={state.retryAfterSeconds} username={username!} />;
  }

  if (state.data.totals.contributions === 0) {
    return <NoActivityState data={state.data} />;
  }

  if (showSummary) {
    return <Summary data={state.data} onReturn={() => setShowSummary(false)} />;
  }

  const shareActions = (
    <ShareActions
      cardUrl={`/api/card/${encodeURIComponent(state.data.profile.login)}`}
      login={state.data.profile.login}
      publicUrl={`${window.location.origin}/wrapped/${encodeURIComponent(state.data.profile.login)}`}
    />
  );

  return (
    <StoryController
      intro={{
        title: state.data.reporting.isYearToDate
          ? `Your ${state.data.reporting.year} so far`
          : `Your ${state.data.reporting.year} Git Wrapped`,
        subtitle: `@${state.data.profile.login}`,
      }}
      onExit={() => navigate('/')}
      onReviewAllStats={() => setShowSummary(true)}
      slides={buildStorySlides(state.data, shareActions)}
    />
  );
}
