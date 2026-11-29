import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { isGitHubUsername } from '../../../shared/contracts';
import { fillYear } from '../../../shared/yearShape';
import { productConfig } from '../../config/product';
import { analytics } from '../../lib/analytics';
import { rollYear, YearField } from '../story/art/YearArt';
import { StoryPreview } from '../story/StoryPreview';
import { sampleReport } from './sampleReport';

/** Accepts "octocat", "@octocat" or a pasted profile link such as "https://github.com/octocat/". */
function normalizeUsername(rawInput: string): string {
  const value = rawInput.trim();
  const profileLink = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)\/?(?:[?#].*)?$/i.exec(value);
  return (profileLink ? profileLink[1] : value).replace(/^@/, '');
}

export function Landing() {
  const navigate = useNavigate();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const [rawInput, setRawInput] = useState('');
  const sampleColumns = useMemo(
    () => rollYear(fillYear(sampleReport.calendar, sampleReport.reporting.year, sampleReport.reporting.through), 12),
    [],
  );
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    analytics.trackOnce({ name: 'landing_view', payload: {} });
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const username = normalizeUsername(rawInput);
    if (!isGitHubUsername(username)) {
      setError('Enter a valid GitHub username: letters, numbers, and single hyphens only.');
      analytics.track({ name: 'username_submission_result', payload: { result: 'INVALID_USERNAME' } });
      return;
    }

    setError(undefined);
    analytics.track({ name: 'username_submission_result', payload: { result: 'SUCCESS' } });
    navigate(`/wrapped/${encodeURIComponent(username)}`);
  }

  return (
    <main className="landing">
      <div className="landing__pitch">
        <p className="landing__brand">
          <span>{productConfig.name}</span>
          <span>{productConfig.reportingYear}</span>
        </p>

        <h1 className="landing__title">
          Your {productConfig.reportingYear} in code, <em>wrapped.</em>
        </h1>

        <form className="landing__form" noValidate onSubmit={handleSubmit}>
          <label className="landing__label" htmlFor={inputId}>
            GitHub username
          </label>
          <div className={error ? 'landing__field landing__field--invalid' : 'landing__field'}>
            <span aria-hidden="true" className="landing__at">
              @
            </span>
            <input
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              aria-invalid={error ? true : undefined}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              className="landing__input"
              id={inputId}
              onChange={(event) => setRawInput(event.target.value)}
              placeholder="octocat"
              required
              spellCheck={false}
              value={rawInput}
            />
            <button className="landing__submit" type="submit">
              <span>Generate my Wrapped</span>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M4 12h15M13 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          {error ? (
            <p className="landing__error" id={errorId} role="alert">
              {error}
            </p>
          ) : null}
          <p className="landing__hint" id={hintId}>
            {productConfig.publicDataDisclaimer} The story lives at a public URL that anyone with the link can
            open.
          </p>
          <p className="landing__hint">
            Want private work counted? Turn on{' '}
            <a href="https://github.com/settings/profile" rel="noreferrer" target="_blank">
              Include private contributions on my profile
            </a>{' '}
            in your GitHub settings. Your totals and streaks then include it, with no repository names.
          </p>
        </form>
      </div>

      <div className="landing__preview">
        <YearField className="landing__cells" columns={sampleColumns} />
        <StoryPreview data={sampleReport} />
        <p aria-hidden="true" className="landing__preview-note">
          Sample story. Yours is drawn from your own year.
        </p>
      </div>
    </main>
  );
}
