import { useEffect, useState } from 'react';

import { Progress } from '../../components/ui/Progress';
import { productConfig } from '../../config/product';

const PHASES = [
  'Finding the public profile',
  'Reading contributions',
  'Building the story',
] as const;

const PHASE_INTERVAL_MS = 1800;

export function LoadingState() {
  const [phaseIndex, setPhaseIndex] = useState(0);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const id = window.setInterval(() => {
      setPhaseIndex((index) => Math.min(index + 1, PHASES.length - 1));
    }, PHASE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <main className="showcase showcase--centered full-viewport-panel" role="status">
      <h1>Building your Wrapped</h1>
      <p className="showcase__lede">{PHASES[phaseIndex]}&hellip;</p>
      <div className="showcase__controls">
        <Progress label={PHASES[phaseIndex]} />
      </div>
      <p className="landing__disclosure">{productConfig.publicDataDisclaimer}</p>
    </main>
  );
}
