import { useCallback, useEffect, useRef, useState } from 'react';

import { createLazySoundtrack } from './lazySoundtrack';
import type { Soundtrack } from './soundtrack';
import { isSoundtrackSupported } from './support';

const SOUND_PREFERENCE_KEY = 'git-wrapped:sound';

/**
 * Events a browser counts as permission to play sound. A touch only counts when the finger lifts (pointerup,
 * touchend, click), not when it lands, so pointerdown is deliberately missing.
 */
const UNLOCK_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'] as const;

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
  /** True once the music is actually running. Browsers wait for the first tap or key press. */
  started: boolean;
  toggleSound: () => void;
}

/**
 * Plays the story's soundtrack. Sound is on by default and the music renders in the background while the story
 * loads. It starts on the visitor's first tap or key press, and keeps trying on later ones until the browser lets
 * it run. It follows the current slide, quietens while paused, pauses while the tab is hidden and stops on exit.
 */
export function useSoundtrack(slide: number, paused: boolean): SoundtrackControls {
  const [supported] = useState(isSoundtrackSupported);
  const [soundOn, setSoundOn] = useState(readSoundPreference);
  const [started, setStarted] = useState(false);
  const soundtrack = useRef<Soundtrack | null>(null);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const ensureStarted = useCallback(() => {
    const track = soundtrack.current;
    if (!track) return;
    void track.start().then((running) => {
      if (running && soundtrack.current === track) setStarted(true);
    });
  }, []);

  useEffect(() => {
    if (!supported) return undefined;
    const track = createLazySoundtrack();
    soundtrack.current = track;
    if (soundOnRef.current) track.prepare();
    return () => {
      track.dispose();
      if (soundtrack.current === track) soundtrack.current = null;
    };
  }, [supported]);

  // Every gesture tries to unlock audio until it is running, as long as the visitor has not turned sound off.
  useEffect(() => {
    if (!supported || started) return undefined;
    function unlock() {
      if (soundOnRef.current) ensureStarted();
    }
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, true);
    return () => {
      for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true);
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
    if (next) {
      soundtrack.current?.setMuted(false);
      soundtrack.current?.prepare();
      ensureStarted();
    }
  }, [ensureStarted]);

  return { supported, soundOn, started, toggleSound };
}
