import type { Soundtrack } from './soundtrack';

/**
 * A Soundtrack whose synth code is fetched on demand, so it stays out of the main bundle. Calls made before it
 * arrives are queued and replayed in order; start() waits for it.
 */
export function createLazySoundtrack(): Soundtrack {
  let real: Soundtrack | null = null;
  let disposed = false;
  let queued: ((track: Soundtrack) => void)[] = [];
  const loaded = import('./soundtrack').then(
    ({ createSoundtrack }) => {
      if (disposed) return null;
      real = createSoundtrack();
      for (const call of queued) call(real);
      queued = [];
      return real;
    },
    () => null,
  );

  function forward(call: (track: Soundtrack) => void) {
    if (disposed) return;
    if (real) call(real);
    else queued.push(call);
  }

  return {
    prepare: () => forward((t) => t.prepare()),
    start: () => (real ? real.start() : loaded.then((t) => (t && !disposed ? t.start() : false))),
    section: (slide) => forward((t) => t.section(slide)),
    setMuted: (muted) => forward((t) => t.setMuted(muted)),
    setDucked: (ducked) => forward((t) => t.setDucked(ducked)),
    setSuspended: (suspended) => forward((t) => t.setSuspended(suspended)),
    dispose: () => {
      disposed = true;
      queued = [];
      real?.dispose();
    },
  };
}
