import { useNavigate } from 'react-router-dom';

import type { PublicApiError } from '../../../shared/contracts';
import { PUBLIC_API_ERROR_MESSAGES } from '../../../shared/constants';
import { Button } from '../../components/ui/Button';
import { StatusMessage } from '../../components/ui/StatusMessage';

export interface ErrorStateProps {
  code: PublicApiError['code'];
  retryAfterSeconds?: number;
  retry: () => void;
  username: string;
}

const RETRYABLE_CODES: ReadonlySet<PublicApiError['code']> = new Set([
  'GITHUB_RATE_LIMITED',
  'UPSTREAM_UNAVAILABLE',
  'REQUEST_RATE_LIMITED',
  'CONFIGURATION_ERROR',
  'UNKNOWN_ERROR',
]);

function titleForCode(code: PublicApiError['code']): string {
  switch (code) {
    case 'NOT_FOUND':
      return 'We couldn’t find that account';
    case 'UNSUPPORTED_ACCOUNT_TYPE':
      return 'Individual accounts only';
    case 'INVALID_USERNAME':
      return 'That username doesn’t look right';
    default:
      return 'Something got in the way';
  }
}

export function ErrorState({ code, retryAfterSeconds, retry, username }: ErrorStateProps) {
  const navigate = useNavigate();
  const isCorrectable = code === 'NOT_FOUND' || code === 'INVALID_USERNAME' || code === 'UNSUPPORTED_ACCOUNT_TYPE';
  const isRetryable = RETRYABLE_CODES.has(code);

  return (
    <main className="showcase showcase--centered full-viewport-panel">
      <div className="showcase__controls">
        <StatusMessage title={titleForCode(code)} tone="error">
          {PUBLIC_API_ERROR_MESSAGES[code]}
          {retryAfterSeconds ? ` Try again in about ${retryAfterSeconds} seconds.` : null}
        </StatusMessage>
        <div className="showcase__actions">
          {isCorrectable ? (
            <Button onClick={() => navigate('/')} tone="secondary">
              Try a different username
            </Button>
          ) : null}
          {isRetryable ? (
            <Button onClick={retry} tone="primary">
              Try again
            </Button>
          ) : null}
        </div>
      </div>
      <p className="landing__disclosure">Searching for @{username}.</p>
    </main>
  );
}
