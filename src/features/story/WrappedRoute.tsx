import { useCallback, useState } from 'react';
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

const PLACE_KEY = 'git-wrapped:slide:';

/** The slide a visitor last saw in this tab, so a reload or a trip to the stats page does not start them over. */
function readPlace(username: string): number {
  try {
    const saved = Number(window.sessionStorage.getItem(PLACE_KEY + username.toLowerCase()));
    return Number.isInteger(saved) && saved > 0 ? saved : 0;
  } catch {
    return 0;
  }
}

function savePlace(username: string, index: number) {
  try {
    window.sessionStorage.setItem(PLACE_KEY + username.toLowerCase(), String(index));
  } catch {
    // Storage can be off in private modes. The story still works, it just starts over next time.
  }
}

export function WrappedRoute() {
  const { username } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const [showSummary, setShowSummary] = useState(false);
  // After the stats page the visitor has already tapped in, so the story skips its start screen.
  const [returning, setReturning] = useState(false);
  const isValid = Boolean(username) && isGitHubUsername(username!);
  const { state, retry } = useWrappedReport(isValid ? username! : '');
  const rememberPlace = useCallback((index: number) => savePlace(username ?? '', index), [username]);

  if (!isValid) return <NotFoundRoute />;

  if (state.status === 'loading') return <LoadingState username={username!} />;

  if (state.status === 'error') {
    return <ErrorState code={state.code} retry={retry} retryAfterSeconds={state.retryAfterSeconds} username={username!} />;
  }

  if (state.data.totals.contributions === 0) {
    return <NoActivityState data={state.data} />;
  }

  if (showSummary) {
    return (
      <Summary
        data={state.data}
        onReturn={() => {
          setReturning(true);
          setShowSummary(false);
        }}
      />
    );
  }

  const shareActions = (
    <ShareActions
      cardUrl={`/api/card/${encodeURIComponent(state.data.profile.login)}`}
      login={state.data.profile.login}
      publicUrl={`${window.location.origin}/wrapped/${encodeURIComponent(state.data.profile.login)}`}
    />
  );

  const intro = {
    title: state.data.reporting.isYearToDate
      ? `Your ${state.data.reporting.year} so far`
      : `Your ${state.data.reporting.year} Git Wrapped`,
    subtitle: `@${state.data.profile.login}`,
  };

  return (
    <StoryController
      initialIndex={readPlace(username!)}
      intro={returning ? undefined : intro}
      onExit={() => navigate('/')}
      onIndexChange={rememberPlace}
      onReviewAllStats={() => setShowSummary(true)}
      slides={buildStorySlides(state.data, shareActions)}
    />
  );
}
