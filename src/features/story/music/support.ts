/** Web Audio feature checks. Kept apart from the synth so the page can ask without loading the music code. */

export type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext;
export type OfflineAudioContextConstructor = new (channels: number, length: number, sampleRate: number) => OfflineAudioContext;

export function audioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const scope = window as unknown as { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext;
}

export function offlineContextConstructor(): OfflineAudioContextConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const scope = window as unknown as {
    OfflineAudioContext?: OfflineAudioContextConstructor;
    webkitOfflineAudioContext?: OfflineAudioContextConstructor;
  };
  return scope.OfflineAudioContext ?? scope.webkitOfflineAudioContext;
}

export function isSoundtrackSupported(): boolean {
  return audioContextConstructor() !== undefined && offlineContextConstructor() !== undefined;
}
