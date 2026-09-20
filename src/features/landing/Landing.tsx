import { useEffect, useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { isGitHubUsername } from '../../../shared/contracts';
import { Button } from '../../components/ui/Button';
import { CodeMotif } from '../../components/ui/CodeMotif';
import { TextInput } from '../../components/ui/TextInput';
import { productConfig } from '../../config/product';
import { analytics } from '../../lib/analytics';

function normalizeUsername(rawInput: string): string {
  return rawInput.trim().replace(/^@/, '');
}

export function Landing() {
  const navigate = useNavigate();
  const inputId = useId();
  const [rawInput, setRawInput] = useState('');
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
    <main className="showcase full-viewport-panel">
      <CodeMotif className="showcase__motif" />
      <p className="eyebrow">{productConfig.reportingYear}</p>
      <h1>{productConfig.name}</h1>
      <p className="showcase__lede">Your {productConfig.reportingYear} in code, wrapped.</p>

      <form className="showcase__controls" noValidate onSubmit={handleSubmit}>
        <TextInput
          error={error}
          hint="Letters, numbers, and single hyphens. We'll add the @ for you."
          id={inputId}
          label="GitHub username"
          onChange={(event) => setRawInput(event.target.value)}
          placeholder="octocat"
          required
          value={rawInput}
        />
        <div className="showcase__actions">
          <Button tone="primary" type="submit">
            Generate my Wrapped
          </Button>
        </div>
      </form>

      <p className="landing__disclosure">{productConfig.publicDataDisclaimer}</p>
      <p className="landing__disclosure">
        The story lives at a public URL that anyone with the link can open.
      </p>
    </main>
  );
}
