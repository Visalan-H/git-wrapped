import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { PublicApiError } from '../../../shared/contracts';
import { PUBLIC_API_ERROR_MESSAGES, REPORTING_YEAR } from '../../../shared/constants';
import { Button } from '../../components/ui/Button';
import { productConfig } from '../../config/product';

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
    case 'YEAR_NOT_STARTED':
      return 'Your year starts tomorrow';
    case 'GITHUB_RATE_LIMITED':
    case 'REQUEST_RATE_LIMITED':
      return 'Too fast. Give it a moment';
    default:
      return 'Something got in the way';
  }
}

function useCountdown(seconds: number | undefined): number | undefined {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
    if (!seconds) return;
    const id = window.setInterval(() => {
      setRemaining((value) => {
        if (value === undefined || value <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [seconds]);

  return remaining;
}

export function ErrorState({ code, retryAfterSeconds, retry, username }: ErrorStateProps) {
  const navigate = useNavigate();
  const remaining = useCountdown(retryAfterSeconds);
  const isCorrectable = code === 'NOT_FOUND' || code === 'INVALID_USERNAME' || code === 'UNSUPPORTED_ACCOUNT_TYPE';
  const isRetryable = RETRYABLE_CODES.has(code);
  const isRateLimited = code === 'GITHUB_RATE_LIMITED' || code === 'REQUEST_RATE_LIMITED';
  const isYearNotStarted = code === 'YEAR_NOT_STARTED';
  const showCountdown = isRateLimited && remaining !== undefined;

  return (
    <main className={`state state--error state--${isCorrectable || isYearNotStarted ? 'missing' : isRateLimited ? 'limited' : 'down'}`}>
      <p className="state__brand">
        <span>
          <i aria-hidden="true" className="eq"><i /><i /><i /><i /></i>
          {productConfig.name}
        </span>
        <span>@{username}</span>
      </p>

      <div aria-hidden="true" className="error__art">
        {showCountdown ? (
          <p className="error__count">
            {remaining}
            <span>sec</span>
          </p>
        ) : isYearNotStarted ? (
          <p className="error__handle error__handle--plain">Day one</p>
        ) : isCorrectable ? (
          <p className="error__handle">@{username}</p>
        ) : (
          <p className="error__handle error__handle--plain">No signal</p>
        )}
      </div>

      <div className="state__copy">
        <div aria-live="assertive" className="error__message" role="alert">
          <h1 className="state__title">{titleForCode(code)}</h1>
          <p className="state__voice">
            {isYearNotStarted
              ? `Today is day one of ${REPORTING_YEAR}. Your first full day of commits is done tomorrow, so come back then and your story will be waiting.`
              : PUBLIC_API_ERROR_MESSAGES[code]}
            {retryAfterSeconds ? ` Try again in about ${retryAfterSeconds} seconds.` : null}
          </p>
        </div>
        <div className="state__actions">
          {isRetryable ? (
            <Button onClick={retry} tone="primary">
              Try again
            </Button>
          ) : null}
          {isCorrectable ? (
            <Button onClick={() => navigate('/')} tone="primary">
              Try a different username
            </Button>
          ) : (
            <Button onClick={() => navigate('/')} tone="secondary">
              {isYearNotStarted ? 'Back to the landing page' : 'Back to the start'}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
