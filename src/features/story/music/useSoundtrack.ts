import { useCallback, useEffect, useRef, useState } from 'react';

import { createSoundtrack, isSoundtrackSupported, type Soundtrack } from './soundtrack';

const SOUND_PREFERENCE_KEY = 'git-wrapped:sound';

function readSoundPreference(): boolean {
  try {
    return window.localStorage.getItem(SOUND_PREFERENCE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function writeSoundPreference(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_PREFERENCE_KEY, on ? 'on' : 'off');
  } catch {
    // Private windows can refuse storage. The choice still holds for this visit.
  }
}

export interface SoundtrackControls {
  /** False when the browser has no Web Audio, so the sound button stays hidden. */
  supported: boolean;
  soundOn: boolean;
  /** True once the music has actually started. Browsers wait for the first tap or key press. */
  started: boolean;
  toggleSound: () => void;
}

/**
 * Plays the story's soundtrack. Sound is on by default, starts on the visitor's first tap or key press
 * (browsers block audio before that), follows the current slide, quietens while paused, and stops on exit.
 */
export function useSoundtrack(slide: number, paused: boolean): SoundtrackControls {
  const [supported] = useState(isSoundtrackSupported);
  const [soundOn, setSoundOn] = useState(readSoundPreference);
  const [started, setStarted] = useState(false);
  const soundtrack = useRef<Soundtrack | null>(null);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const ensureStarted = useCallback(() => {
    if (!supported) return;
    if (!soundtrack.current) soundtrack.current = createSoundtrack();
    if (soundtrack.current.start()) setStarted(true);
  }, [supported]);

  useEffect(() => {
    if (!supported) return undefined;
    soundtrack.current ??= createSoundtrack();
    const track = soundtrack.current;
    return () => {
      track.dispose();
      soundtrack.current = null;
    };
  }, [supported]);

  // The first gesture anywhere on the page unlocks audio, as long as the visitor has not turned sound off.
  useEffect(() => {
    if (!supported || started) return undefined;
    function unlock() {
      if (soundOnRef.current) ensureStarted();
    }
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, [ensureStarted, started, supported]);

  useEffect(() => {
    soundtrack.current?.section(slide);
  }, [slide]);

  useEffect(() => {
    soundtrack.current?.setDucked(paused);
  }, [paused, started]);

  useEffect(() => {
    soundtrack.current?.setMuted(!soundOn);
  }, [soundOn, started]);

  useEffect(() => {
    if (!supported) return undefined;
    function handleVisibility() {
      soundtrack.current?.setSuspended(document.visibilityState === 'hidden');
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [supported]);

  const toggleSound = useCallback(() => {
    const next = !soundOnRef.current;
    setSoundOn(next);
    writeSoundPreference(next);
    // Turning sound on is itself a gesture, so the music can start right away.
    if (next) ensureStarted();
  }, [ensureStarted]);

  return { supported, soundOn, started, toggleSound };
}
