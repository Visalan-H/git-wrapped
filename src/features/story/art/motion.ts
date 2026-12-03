import { createContext, useContext, useEffect, useState } from 'react';

/** False while a slide waits off screen, ready for a swipe. Its numbers hold at zero until it arrives. */
export const SlideActiveContext = createContext(true);

function queryReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** True when the visitor asked for less motion, or when motion cannot be detected at all. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(queryReducedMotion);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  return reduced;
}

function easeOutExpo(progress: number): number {
  return progress >= 1 ? 1 : 1 - 2 ** (-10 * progress);
}

/**
 * Counts from zero up to `target`. With reduced motion it returns the final
 * value on the first render, so the number is never wrong, only still.
 */
export function useCountUp(target: number, options: { durationMs?: number; delayMs?: number } = {}): number {
  // Short enough that a screenshot a second in already shows the real number.
  const { durationMs = 700, delayMs = 150 } = options;
  const reduced = usePrefersReducedMotion();
  const active = useContext(SlideActiveContext);
  const [value, setValue] = useState(reduced ? target : 0);

  useEffect(() => {
    if (reduced || target === 0) {
      setValue(target);
      return;
    }
    if (!active) return;

    let frame = 0;
    let startedAt: number | undefined;
    const tick = (now: number) => {
      startedAt ??= now + delayMs;
      const progress = Math.max(0, (now - startedAt) / durationMs);
      setValue(Math.round(target * easeOutExpo(Math.min(progress, 1))));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, durationMs, delayMs, reduced, active]);

  return value;
}
