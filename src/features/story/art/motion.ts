import { useEffect, useRef, useState, type RefObject } from 'react';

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
 * Counts from zero up to `target`. The count is written straight into the element behind `ref`, so no frame
 * re-renders React. `initial` is the number to render first: with reduced motion it is the final value on the
 * first render, so the number is never wrong, only still.
 */
export function useCountUp(
  target: number,
  options: { durationMs?: number; delayMs?: number } = {},
): { ref: RefObject<HTMLSpanElement | null>; initial: number } {
  // Short enough that a screenshot a second in already shows the real number.
  const { durationMs = 700, delayMs = 150 } = options;
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const initial = reduced || target === 0 ? target : 0;

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const show = (value: number) => {
      node.textContent = value.toLocaleString('en-US');
    };
    if (reduced || target === 0) {
      show(target);
      return undefined;
    }

    let frame = 0;
    let startedAt: number | undefined;
    const tick = (now: number) => {
      startedAt ??= now + delayMs;
      const progress = Math.max(0, (now - startedAt) / durationMs);
      show(Math.round(target * easeOutExpo(Math.min(progress, 1))));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    show(0);
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, durationMs, delayMs, reduced]);

  return { ref, initial };
}
