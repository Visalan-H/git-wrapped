import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * True while the stage around `ref` is at least as wide as it is tall: the same test as the stage's
 * `min-aspect-ratio: 1/1` container query, so one copy of a layout-dependent drawing can follow it.
 */
export function useStageLandscape(ref: RefObject<HTMLElement | null>): boolean {
  const [landscape, setLandscape] = useState(false);

  useLayoutEffect(() => {
    const stage = ref.current?.closest<HTMLElement>('.stage');
    if (!stage) return undefined;
    const measure = () => setLandscape(stage.clientWidth >= stage.clientHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [ref]);

  return landscape;
}
