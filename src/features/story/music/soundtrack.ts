/**
 * The story's soundtrack: an original synthwave loop at 112 BPM, made in the browser with the Web Audio API.
 * Nothing is downloaded. Each slide adds a layer, the big-number slides open with an impact and end on a riser, the
 * projects slide gets a longer build, and the finale lifts a whole step with a fuller chord, a countermelody and a roll.
 *
 * Each slide's music is rendered ahead of time into a seamless loop with an OfflineAudioContext. Playback is then
 * just a looping buffer on the audio thread, so a busy page (slide animations on a phone) cannot make notes late
 * or drop out, the way live synthesis on a main-thread timer can.
 */

import { audioContextConstructor, offlineContextConstructor, type OfflineAudioContextConstructor } from './support';

export interface Soundtrack {
  /** Renders the music in the background. Needs no gesture, so it can run while the story loads. */
  prepare: () => void;
  /**
   * Starts the audio. Call it inside a user gesture (a tap that lifts, a click or a key press). Resolves true once
   * the audio is running, and false while the browser still blocks it or has no Web Audio.
   */
  start: () => Promise<boolean>;
  /** Moves the music to a slide, on the next beat. */
  section: (slide: number) => void;
  setMuted: (muted: boolean) => void;
  /** Quietens the music while the story is paused. */
  setDucked: (ducked: boolean) => void;
  /** Pauses the audio while the page is hidden, and carries on when it is visible again. */
  setSuspended: (suspended: boolean) => void;
  dispose: () => void;
}

const BPM = 112;
const SPB = 60 / BPM;
const STEP = SPB / 4;
const STEPS_PER_BAR = 16;
const LOOP_STEPS = STEPS_PER_BAR * 4;
/** Long enough for the reverb and echo to die away; this tail is folded back onto the loop's start. */
const TAIL_S = 3;
/** Lower than a device's 44.1 or 48 kHz to keep rendering quick and memory small; still clear up to 16 kHz. */
const RENDER_RATE = 32000;
const MASTER_LEVEL = 0.6;
const DUCKED_LEVEL = 0.35;
const CROSSFADE_S = 0.08;
const SLIDE_COUNT = 8;
const PROJECTS_SLIDE = 6;
const FINALE_SLIDE = 7;
/** The slides where a big number appears; each loop opens with an impact and builds into it again. */
const REVEAL_SLIDES = [2, 3];

interface Chord {
  root: number;
  tones: number[];
}

/** A minor: i, VI, III, VII. */
const CHORDS: Chord[] = [
  { root: 45, tones: [57, 60, 64] },
  { root: 41, tones: [57, 60, 65] },
  { root: 48, tones: [55, 60, 64] },
  { root: 43, tones: [55, 59, 62] },
];

/**
 * The hook: a short-short-long figure that repeats on each chord (E E G E D C E over Am, then the same shape over
 * F, C and G). [step in bar, MIDI note, length in steps] for each of the four bars.
 */
const LEAD: [number, number, number][][] = [
  [[0, 76, 3], [3, 76, 1], [4, 79, 3], [7, 76, 1], [8, 74, 2], [10, 72, 2], [12, 76, 4]],
  [[0, 77, 3], [3, 77, 1], [4, 76, 3], [7, 72, 1], [8, 69, 2], [10, 72, 2], [12, 77, 4]],
  [[0, 79, 3], [3, 79, 1], [4, 81, 3], [7, 79, 1], [8, 76, 2], [10, 74, 2], [12, 72, 4]],
  [[0, 74, 3], [3, 71, 1], [4, 74, 4], [8, 76, 2], [10, 74, 2], [12, 71, 4]],
];

/** The finale's countermelody: slow notes under the hook, before the finale's lift. */
const COUNTER: [number, number, number][][] = [
  [[0, 72, 8], [8, 69, 8]],
  [[0, 69, 8], [8, 72, 8]],
  [[0, 64, 8], [8, 67, 8]],
  [[0, 67, 8], [8, 62, 8]],
];

/** Bass notes as [interval above the chord root, length in steps], by step in the bar. */
type BassGroove = Record<number, [number, number]>;
const BASS_SPARSE: BassGroove = { 2: [0, 1.6], 6: [0, 1.6], 10: [0, 1.6], 14: [0, 1.6] };
const BASS_MOVING: BassGroove = {
  0: [0, 1.7],
  3: [12, 0.8],
  6: [0, 1.2],
  8: [0, 1.7],
  11: [12, 0.8],
  14: [7, 1.2],
};
const BASS_DRIVING: BassGroove = {
  0: [0, 1.2],
  2: [0, 0.9],
  3: [12, 0.8],
  6: [0, 0.9],
  7: [7, 0.8],
  8: [0, 1.2],
  10: [0, 0.9],
  11: [12, 0.8],
  14: [0, 0.9],
  15: [7, 0.8],
};

/** The bass note on a sixteenth step, if any: syncopated, with octave and fifth pops from the second slide on. */
export function bassNoteAt(slide: number, inBar: number): { interval: number; steps: number } | undefined {
  const groove = slide === 0 ? BASS_SPARSE : slide < 4 ? BASS_MOVING : BASS_DRIVING;
  const note = groove[inBar];
  return note ? { interval: note[0], steps: note[1] } : undefined;
}

/** Loudness (0 for none) of the extra snare hit that fills the end of every fourth bar. */
export function drumFillVelocity(slide: number, bar: number, inBar: number): number {
  if (slide < 2 || bar !== 3) return 0;
  if (slide === FINALE_SLIDE) return inBar >= 8 ? Math.min(1, 0.3 + (inBar - 8) * 0.1) : 0;
  const fill: Record<number, number> = slide >= 4 ? { 11: 0.3, 13: 0.35, 14: 0.55, 15: 0.8 } : { 13: 0.35, 14: 0.55, 15: 0.8 };
  return fill[inBar] ?? 0;
}

const PAD_CUTOFF = [500, 900, 1300, 1700, 2100, 2500, 2800, 3400];
const ARP_CUTOFF = [1200, 1200, 1100, 4200, 2600, 3000, 3600, 4200];

const midiToHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

/** One piece of rendered music: a slide's loop, or the one-bar build that leads into the projects slide. */
export type RenderKey = `${number}:loop` | `${typeof PROJECTS_SLIDE}:entry`;

function keysFor(slide: number): RenderKey[] {
  return slide === PROJECTS_SLIDE ? [`${PROJECTS_SLIDE}:entry`, `${PROJECTS_SLIDE}:loop`] : [`${slide}:loop`];
}

/** The order to render in: the slide the visitor is on, then the ones after it, then the ones before. */
export function renderOrder(current: number, slideCount = SLIDE_COUNT): RenderKey[] {
  const slides: number[] = [];
  for (let slide = current; slide < slideCount; slide++) slides.push(slide);
  for (let slide = current - 1; slide >= 0; slide--) slides.push(slide);
  return slides.flatMap(keysFor);
}

/**
 * Turns a render of one loop plus its ringing tail into a loop that repeats without a gap: the tail is added onto
 * the start, where it would have rung over the next time round.
 */
export function foldLoopTail(rendered: Float32Array, loopLength: number): Float32Array {
  const loop = rendered.slice(0, loopLength);
  for (let i = loopLength; i < rendered.length; i++) loop[(i - loopLength) % loopLength] += rendered[i];
  return loop;
}

interface Voice {
  ctx: BaseAudioContext;
  noise: AudioBuffer;
  master: GainNode;
  drums: GainNode;
  padDuck: GainNode;
  bassDuck: GainNode;
  arpDuck: GainNode;
  padFilter: BiquadFilterNode;
  arpFilter: BiquadFilterNode;
  reverb: GainNode;
  gateSend: GainNode;
  gate: GainNode;
  delay: GainNode;
}

/** Random noise shaped into a reverb tail, made once and copied into every render. */
interface NoiseBank {
  noise: Float32Array;
  hall: Float32Array[];
  gatedHall: Float32Array[];
}

const NOISE_CHUNK = 12000;
let noiseBank: Promise<NoiseBank> | null = null;

async function fillChunked(data: Float32Array, sample: (i: number) => number) {
  for (let from = 0; from < data.length; from += NOISE_CHUNK) {
    if (from > 0) await yieldToPage();
    const to = Math.min(from + NOISE_CHUNK, data.length);
    for (let i = from; i < to; i++) data[i] = sample(i);
  }
}

async function impulseData(sampleRate: number, seconds: number, decay: number): Promise<Float32Array[]> {
  const length = Math.floor(sampleRate * seconds);
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (const data of channels) await fillChunked(data, (i) => (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay));
  return channels;
}

/** The noise is the same for every loop, so it is made once, in small steps, instead of inside each render. */
function getNoiseBank(sampleRate: number): Promise<NoiseBank> {
  noiseBank ??= (async () => {
    const noise = new Float32Array(sampleRate * 2);
    await fillChunked(noise, () => Math.random() * 2 - 1);
    return { noise, hall: await impulseData(sampleRate, 2.6, 2.4), gatedHall: await impulseData(sampleRate, 1.2, 0.6) };
  })();
  return noiseBank;
}

function impulse(ctx: BaseAudioContext, channels: Float32Array[]): AudioBuffer {
  const buffer = ctx.createBuffer(2, channels[0].length, ctx.sampleRate);
  channels.forEach((data, channel) => buffer.copyToChannel(data, channel));
  return buffer;
}

/** The mixer for one render: buses, filters, reverb and echo, ending in a compressor and limiter. */
async function buildVoice(ctx: BaseAudioContext, slide: number, bank: NoiseBank): Promise<Voice> {
  const noise = ctx.createBuffer(1, bank.noise.length, ctx.sampleRate);
  noise.copyToChannel(bank.noise, 0);
  await yieldToPage();

  const master = ctx.createGain();
  master.gain.value = 0.7;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.2;
  compressor.knee.value = 8;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.1;
  limiter.knee.value = 0;
  master.connect(compressor).connect(limiter).connect(ctx.destination);

  const drums = ctx.createGain();
  drums.gain.value = 0.9;
  drums.connect(master);
  const padDuck = ctx.createGain();
  padDuck.connect(master);
  const bassDuck = ctx.createGain();
  bassDuck.connect(master);
  const arpDuck = ctx.createGain();
  arpDuck.connect(master);

  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = PAD_CUTOFF[slide] ?? 1500;
  padFilter.Q.value = 2;
  padFilter.connect(padDuck);
  const arpFilter = ctx.createBiquadFilter();
  arpFilter.type = 'lowpass';
  arpFilter.Q.value = 6;
  if (slide === 3) {
    // A filter sweep that opens across the loop.
    arpFilter.frequency.setValueAtTime(500, 0);
    arpFilter.frequency.exponentialRampToValueAtTime(4200, SPB * 14);
  } else {
    arpFilter.frequency.value = ARP_CUTOFF[slide] ?? 2000;
  }
  arpFilter.connect(arpDuck);

  const hall = ctx.createConvolver();
  // Giving a convolver its tail makes the browser prepare it right then, which is slow on a phone, so each
  // one gets a task of its own.
  await yieldToPage();
  hall.buffer = impulse(ctx, bank.hall);
  await yieldToPage();
  const reverb = ctx.createGain();
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.28;
  reverb.connect(hall).connect(reverbReturn).connect(master);

  const gatedHall = ctx.createConvolver();
  gatedHall.buffer = impulse(ctx, bank.gatedHall);
  await yieldToPage();
  const gateSend = ctx.createGain();
  const gate = ctx.createGain();
  gate.gain.value = 0;
  gateSend.connect(gatedHall).connect(gate).connect(drums);

  // A dotted-eighth echo that bounces left and right.
  const delay = ctx.createGain();
  const left = ctx.createDelay(1.5);
  const right = ctx.createDelay(1.5);
  left.delayTime.value = SPB * 0.75;
  right.delayTime.value = SPB * 0.75;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.38;
  const feedbackTone = ctx.createBiquadFilter();
  feedbackTone.type = 'lowpass';
  feedbackTone.frequency.value = 2600;
  const panLeft = ctx.createStereoPanner();
  const panRight = ctx.createStereoPanner();
  panLeft.pan.value = -0.6;
  panRight.pan.value = 0.6;
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  delay.connect(left);
  left.connect(panLeft).connect(wet);
  left.connect(right);
  right.connect(panRight).connect(wet);
  right.connect(feedbackTone).connect(feedback).connect(left);
  wet.connect(master);

  return { ctx, noise, master, drums, padDuck, bassDuck, arpDuck, padFilter, arpFilter, reverb, gateSend, gate, delay };
}

function envelope(gain: GainNode, t: number, attack: number, peak: number, decay: number) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function noiseSource(v: Voice) {
  const source = v.ctx.createBufferSource();
  source.buffer = v.noise;
  return source;
}

function kick(v: Voice, t: number, velocity = 1) {
  const osc = v.ctx.createOscillator();
  const gain = v.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(155, t);
  osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
  envelope(gain, t, 0.003, 0.95 * velocity, 0.42);
  osc.connect(gain).connect(v.drums);
  osc.start(t);
  osc.stop(t + 0.5);

  // A low body under the thump gives the kick weight.
  const body = v.ctx.createOscillator();
  const bodyGain = v.ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(70, t);
  body.frequency.exponentialRampToValueAtTime(46, t + 0.2);
  envelope(bodyGain, t, 0.004, 0.45 * velocity, 0.32);
  body.connect(bodyGain).connect(v.drums);
  body.start(t);
  body.stop(t + 0.4);

  const click = noiseSource(v);
  const highpass = v.ctx.createBiquadFilter();
  const clickGain = v.ctx.createGain();
  highpass.type = 'highpass';
  highpass.frequency.value = 2500;
  envelope(clickGain, t, 0.001, 0.18 * velocity, 0.02);
  click.connect(highpass).connect(clickGain).connect(v.drums);
  click.start(t);
  click.stop(t + 0.05);

  // The pad, bass and arpeggio pump with the kick.
  for (const bus of [v.padDuck, v.bassDuck, v.arpDuck]) {
    bus.gain.setValueAtTime(bus === v.bassDuck ? 0.12 : 0.2, t);
    bus.gain.setTargetAtTime(1, t + 0.025, bus === v.bassDuck ? 0.07 : 0.09);
  }
}

function boom(v: Voice, t: number) {
  const osc = v.ctx.createOscillator();
  const gain = v.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(90, t);
  osc.frequency.exponentialRampToValueAtTime(30, t + 0.9);
  envelope(gain, t, 0.005, 0.7, 1.1);
  osc.connect(gain).connect(v.drums);
  osc.start(t);
  osc.stop(t + 1.2);
}

function snare(v: Voice, t: number, velocity = 1, gated = true) {
  const body = noiseSource(v);
  const highpass = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  highpass.type = 'highpass';
  highpass.frequency.value = 1100;
  envelope(gain, t, 0.002, 0.42 * velocity, 0.17);
  body.connect(highpass).connect(gain).connect(v.drums);
  if (gated) gain.connect(v.gateSend);
  body.start(t);
  body.stop(t + 0.25);

  const tone = v.ctx.createOscillator();
  const toneGain = v.ctx.createGain();
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(220, t);
  tone.frequency.exponentialRampToValueAtTime(160, t + 0.08);
  envelope(toneGain, t, 0.002, 0.35 * velocity, 0.1);
  tone.connect(toneGain).connect(v.drums);
  if (gated) toneGain.connect(v.gateSend);
  tone.start(t);
  tone.stop(t + 0.2);

  const thump = noiseSource(v);
  const bandpass = v.ctx.createBiquadFilter();
  const thumpGain = v.ctx.createGain();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 900;
  bandpass.Q.value = 0.8;
  envelope(thumpGain, t, 0.002, 0.3 * velocity, 0.12);
  thump.connect(bandpass).connect(thumpGain).connect(v.drums);
  thump.start(t);
  thump.stop(t + 0.2);

  const ring = v.ctx.createOscillator();
  const ringGain = v.ctx.createGain();
  ring.type = 'triangle';
  ring.frequency.setValueAtTime(335, t);
  ring.frequency.exponentialRampToValueAtTime(250, t + 0.05);
  envelope(ringGain, t, 0.002, 0.16 * velocity, 0.06);
  ring.connect(ringGain).connect(v.drums);
  ring.start(t);
  ring.stop(t + 0.12);

  if (gated) {
    v.gate.gain.setValueAtTime(0, t);
    v.gate.gain.linearRampToValueAtTime(1.1, t + 0.005);
    v.gate.gain.setValueAtTime(1.1, t + 0.17);
    v.gate.gain.linearRampToValueAtTime(0, t + 0.2);
  }
}

function clap(v: Voice, t: number) {
  const source = noiseSource(v);
  const bandpass = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 1600;
  bandpass.Q.value = 1.2;
  gain.gain.setValueAtTime(0.0001, t);
  for (const offset of [0, 0.012, 0.024]) {
    gain.gain.setValueAtTime(0.28, t + offset);
    gain.gain.exponentialRampToValueAtTime(0.03, t + offset + 0.01);
  }
  gain.gain.setValueAtTime(0.22, t + 0.036);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  source.connect(bandpass).connect(gain).connect(v.drums);
  gain.connect(v.reverb);
  source.start(t);
  source.stop(t + 0.25);
}

function hat(v: Voice, t: number, velocity: number, open: boolean) {
  const source = noiseSource(v);
  const highpass = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  const pan = v.ctx.createStereoPanner();
  highpass.type = 'highpass';
  highpass.frequency.value = open ? 6500 : 7500;
  pan.pan.value = 0.25;
  envelope(gain, t, 0.001, velocity * (open ? 0.26 : 0.22), open ? 0.26 : 0.035);
  source.connect(highpass).connect(gain).connect(pan).connect(v.drums);
  source.start(t);
  source.stop(t + 0.3);
}

function crash(v: Voice, t: number, velocity = 0.2) {
  const source = noiseSource(v);
  const highpass = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  highpass.type = 'highpass';
  highpass.frequency.value = 4200;
  envelope(gain, t, 0.002, velocity, 1.8);
  source.connect(highpass).connect(gain).connect(v.drums);
  gain.connect(v.reverb);
  source.start(t);
  source.stop(t + 2);
}

function riser(v: Voice, t: number, duration: number) {
  const source = noiseSource(v);
  const bandpass = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  source.loop = true;
  bandpass.type = 'bandpass';
  bandpass.Q.value = 3;
  bandpass.frequency.setValueAtTime(300, t);
  bandpass.frequency.exponentialRampToValueAtTime(7000, t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.3, t + duration);
  gain.gain.linearRampToValueAtTime(0, t + duration + 0.02);
  source.connect(bandpass).connect(gain).connect(v.master);
  gain.connect(v.reverb);
  source.start(t);
  source.stop(t + duration + 0.05);
}

function bass(v: Voice, t: number, note: number, length: number, cutoff: number) {
  const frequency = midiToHz(note);
  const saw = v.ctx.createOscillator();
  const sub = v.ctx.createOscillator();
  const lowpass = v.ctx.createBiquadFilter();
  const gain = v.ctx.createGain();
  const subGain = v.ctx.createGain();
  saw.type = 'sawtooth';
  saw.frequency.value = frequency;
  sub.type = 'sine';
  sub.frequency.value = frequency / 2;
  subGain.gain.value = 0.7;
  lowpass.type = 'lowpass';
  lowpass.Q.value = 5;
  lowpass.frequency.setValueAtTime(cutoff * 3, t);
  lowpass.frequency.exponentialRampToValueAtTime(cutoff, t + 0.12);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.32, t + 0.006);
  gain.gain.setValueAtTime(0.32, t + length * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  saw.connect(lowpass).connect(gain);
  sub.connect(subGain).connect(gain);
  gain.connect(v.bassDuck);
  saw.start(t);
  sub.start(t);
  saw.stop(t + length + 0.02);
  sub.stop(t + length + 0.02);
}

function pad(v: Voice, t: number, notes: number[], length: number) {
  for (const note of notes) {
    for (const [detune, side] of [
      [-9, -0.5],
      [9, 0.5],
    ]) {
      const osc = v.ctx.createOscillator();
      const gain = v.ctx.createGain();
      const pan = v.ctx.createStereoPanner();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToHz(note);
      osc.detune.value = detune;
      pan.pan.value = side;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.25);
      gain.gain.setValueAtTime(0.045, t + length - 0.05);
      gain.gain.linearRampToValueAtTime(0.0001, t + length + 0.35);
      osc.connect(gain).connect(pan);
      pan.connect(v.padFilter);
      pan.connect(v.reverb);
      osc.start(t);
      osc.stop(t + length + 0.4);
    }
  }
}

function arp(v: Voice, t: number, note: number, velocity: number) {
  const osc = v.ctx.createOscillator();
  const gain = v.ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = midiToHz(note);
  envelope(gain, t, 0.003, 0.09 * velocity, 0.13);
  osc.connect(gain);
  gain.connect(v.arpFilter);
  gain.connect(v.delay);
  osc.start(t);
  osc.stop(t + 0.2);
}

function lead(v: Voice, t: number, note: number, length: number, level = 1) {
  const gain = v.ctx.createGain();
  const lowpass = v.ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3200;
  lowpass.Q.value = 1;
  const vibrato = v.ctx.createOscillator();
  const vibratoDepth = v.ctx.createGain();
  vibrato.frequency.value = 5.5;
  vibratoDepth.gain.setValueAtTime(0, t);
  vibratoDepth.gain.linearRampToValueAtTime(12, t + 0.35);
  vibrato.connect(vibratoDepth);
  for (const detune of [-6, 6]) {
    const osc = v.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = midiToHz(note);
    osc.detune.value = detune;
    vibratoDepth.connect(osc.detune);
    osc.connect(lowpass);
    osc.start(t);
    osc.stop(t + length + 0.3);
  }
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.075 * level, t + 0.02);
  gain.gain.setValueAtTime(0.06 * level, t + length - 0.03);
  gain.gain.linearRampToValueAtTime(0.0001, t + length + 0.25);
  lowpass.connect(gain);
  gain.connect(v.master);
  gain.connect(v.delay);
  gain.connect(v.reverb);
  vibrato.start(t);
  vibrato.stop(t + length + 0.3);
}

/**
 * Plays one sixteenth step. `step` places it in the four-bar chord cycle; `relative` counts steps since the slide
 * began, which decides the slide's opening hit and the build into the projects slide.
 */
function scheduleStep(v: Voice, t: number, step: number, relative: number, slide: number) {
  const inBar = step % STEPS_PER_BAR;
  const bar = Math.floor(step / STEPS_PER_BAR) % 4;
  const chord = CHORDS[bar];
  const transpose = slide === FINALE_SLIDE ? 2 : 0;
  const building = slide === PROJECTS_SLIDE && relative < STEPS_PER_BAR;

  if (relative === 0) {
    if (slide === 0 || slide === FINALE_SLIDE) {
      crash(v, t, 0.22);
      boom(v, t);
    } else if (building) {
      riser(v, t, STEP * STEPS_PER_BAR);
    } else if (REVEAL_SLIDES.includes(slide)) {
      crash(v, t, 0.22);
      boom(v, t);
    } else {
      crash(v, t, 0.13);
    }
  }
  if (slide === PROJECTS_SLIDE && relative === STEPS_PER_BAR) {
    crash(v, t, 0.24);
    boom(v, t);
  }
  // A crash marks each time round the loop on the busier slides.
  if (relative > 0 && step === 0 && slide >= 4 && slide !== PROJECTS_SLIDE) crash(v, t, 0.1);
  // The big-number slides and the finale swell into the top of the loop.
  if ((REVEAL_SLIDES.includes(slide) || slide === FINALE_SLIDE) && bar === 3 && inBar === 8) {
    riser(v, t, STEP * 8);
  }

  if (!building && inBar % 4 === 0) kick(v, t, slide === 0 && relative < 4 ? 0.9 : 1);
  if (building && relative >= 8 && inBar % 4 === 0) kick(v, t, 0.6);
  if (slide >= 2 && !building && (inBar === 4 || inBar === 12)) snare(v, t);
  const fill = building ? 0 : drumFillVelocity(slide, bar, inBar);
  if (fill > 0) snare(v, t, fill, false);
  if (building) {
    const every = relative < 8 ? 4 : relative < 12 ? 2 : 1;
    if (relative % every === 0) snare(v, t, 0.35 + (0.6 * relative) / STEPS_PER_BAR, false);
  }
  if (slide >= 4 && !building && (inBar === 4 || inBar === 12)) clap(v, t);
  if (slide >= 1 && !building) {
    if (slide >= 3) hat(v, t, inBar % 4 === 2 ? 0.9 : 0.4, inBar === 6 || inBar === 14);
    else if (inBar % 4 === 2) hat(v, t, 0.8, false);
  }

  if (inBar === 0) {
    const tones = chord.tones.map((note) => note + transpose);
    if (slide >= 5) tones.push(chord.tones[0] + 12 + transpose);
    if (slide === FINALE_SLIDE) tones.push(chord.tones[1] + 12 + transpose, chord.tones[2] + 12 + transpose, chord.root + 12 + transpose);
    pad(v, t, tones, STEP * STEPS_PER_BAR);
  }

  if (!building) {
    const note = bassNoteAt(slide, inBar);
    if (note) bass(v, t, chord.root + transpose + note.interval, STEP * note.steps, 220 + slide * 70);
  }

  if (slide >= 2) {
    const pool = chord.tones.concat(chord.tones.map((note) => note + 12));
    const pattern = slide >= 5 ? [0, 2, 4, 5, 3, 4, 2, 1] : [0, 1, 2, 3, 4, 3, 2, 1];
    arp(v, t, pool[pattern[inBar % 8]] + 12 + transpose, inBar % 4 === 0 ? 1 : 0.7);
  }

  if (slide >= 5 && !building) {
    for (const [at, note, length] of LEAD[bar]) {
      if (at !== inBar) continue;
      lead(v, t, note + transpose - (slide === 5 ? 12 : 0), STEP * length * 0.95);
      if (slide === FINALE_SLIDE) lead(v, t, note + transpose + 12, STEP * length * 0.95, 0.35);
    }
    if (slide === FINALE_SLIDE) {
      for (const [at, note, length] of COUNTER[bar]) {
        if (at === inBar) lead(v, t, note + transpose, STEP * length, 0.6);
      }
    }
  }
}

const STEPS_PER_BATCH = 8;
/** A batch also ends once it has run this long, so a frame of animation always fits between two of them. */
const SLICE_MS = 4;
/** The opening slide's animations run for about two seconds; the music waits for most of them. */
const OPENING_SETTLE_MS = 1200;

/** Gives the page a turn, so a frame can be drawn before the next piece of work. */
function yieldToPage(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

/**
 * Resolves once the first slide has had a frame, its opening animation has mostly played and the page is idle
 * (or, failing that, after a short wait).
 */
function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => resolve(), { timeout: 1500 });
      else resolve();
    };
    const settle = () => window.setTimeout(idle, OPENING_SETTLE_MS);
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(() => window.requestAnimationFrame(settle));
    else settle();
  });
}

async function render(Offline: OfflineAudioContextConstructor, key: RenderKey): Promise<AudioBuffer> {
  const [slideText, kind] = key.split(':');
  const slide = Number(slideText);
  const steps = kind === 'entry' ? STEPS_PER_BAR : LOOP_STEPS;
  // The projects loop is the music after its build, so it counts from the drop.
  const offset = slide === PROJECTS_SLIDE && kind === 'loop' ? STEPS_PER_BAR : 0;
  const loopLength = Math.round(steps * STEP * RENDER_RATE);
  const ctx = new Offline(2, loopLength + Math.round(TAIL_S * RENDER_RATE), RENDER_RATE);
  const voice = await buildVoice(ctx, slide, await getNoiseBank(RENDER_RATE));
  // Adding the notes is main-thread work, so it goes in small batches with a break between, and no one task
  // holds up the slide animations on a slow phone.
  let sliceStart = performance.now();
  for (let step = 0; step < steps; step++) {
    scheduleStep(voice, step * STEP, step, step + offset, slide);
    if ((step + 1) % STEPS_PER_BATCH === 0 || performance.now() - sliceStart >= SLICE_MS) {
      await yieldToPage();
      sliceStart = performance.now();
    }
  }
  await yieldToPage();
  const rendered = await ctx.startRendering();
  if (kind === 'entry') return rendered;

  await yieldToPage();
  const loop = ctx.createBuffer(2, loopLength, RENDER_RATE);
  for (let channel = 0; channel < 2; channel++) {
    if (channel > 0) await yieldToPage();
    loop.getChannelData(channel).set(foldLoopTail(rendered.getChannelData(channel), loopLength));
  }
  return loop;
}

interface Playing {
  gain: GainNode;
  sources: AudioBufferSourceNode[];
  slide: number;
}

export function createSoundtrack(): Soundtrack {
  let ctx: AudioContext | null = null;
  let output: GainNode | null = null;
  let duck: GainNode | null = null;
  let playing: Playing | null = null;
  let beatZero = 0;
  let desired = 0;
  let muted = false;
  let suspended = false;
  let disposed = false;
  let rendering = false;
  let settled: Promise<void> | null = null;
  let queue: RenderKey[] = [];
  const buffers = new Map<RenderKey, AudioBuffer>();
  const failed = new Set<RenderKey>();

  function ready(slide: number) {
    return keysFor(slide).every((key) => buffers.has(key));
  }

  function nextBeat(context: AudioContext) {
    const beats = Math.ceil((context.currentTime + 0.06 - beatZero) / SPB);
    return beatZero + beats * SPB;
  }

  function play(slide: number) {
    if (!ctx || !duck || ctx.state !== 'running' || !ready(slide)) return;
    if (playing?.slide === slide) return;

    const at = playing ? nextBeat(ctx) : ctx.currentTime + 0.05;
    if (!playing) beatZero = at;

    const gain = ctx.createGain();
    gain.connect(duck);
    const sources: AudioBufferSourceNode[] = [];
    let loopAt = at;
    if (slide === PROJECTS_SLIDE) {
      const entry = ctx.createBufferSource();
      entry.buffer = buffers.get(`${PROJECTS_SLIDE}:entry`) ?? null;
      entry.connect(gain);
      entry.start(at);
      sources.push(entry);
      loopAt = at + STEP * STEPS_PER_BAR;
    }
    const loop = ctx.createBufferSource();
    loop.buffer = buffers.get(`${slide}:loop`) ?? null;
    loop.loop = true;
    loop.connect(gain);
    loop.start(loopAt);
    sources.push(loop);

    if (playing) {
      const old = playing;
      old.gain.gain.setValueAtTime(1, at);
      old.gain.gain.linearRampToValueAtTime(0, at + CROSSFADE_S);
      for (const source of old.sources) source.stop(at + CROSSFADE_S + 0.02);
      window.setTimeout(() => old.gain.disconnect(), (at - ctx.currentTime + 1) * 1000);
    }
    playing = { gain, sources, slide };
  }

  async function pump() {
    // Nothing renders while the sound is off; unmuting picks the work up again.
    if (rendering || disposed || muted) return;
    const Offline = offlineContextConstructor();
    if (!Offline) return;
    rendering = true;
    // Wait for the first slide to paint and the page to settle once, before the first render.
    settled ??= whenIdle();
    await settled;
    while (queue.length > 0 && !disposed && !muted) {
      const key = queue.shift()!;
      if (buffers.has(key) || failed.has(key)) continue;
      try {
        if (disposed) break;
        buffers.set(key, await render(Offline, key));
      } catch {
        failed.add(key);
      }
      if (!disposed && ready(desired)) play(desired);
    }
    rendering = false;
  }

  function prioritize(slide: number) {
    queue = renderOrder(slide).filter((key) => !buffers.has(key) && !failed.has(key));
  }

  function prepare() {
    if (disposed) return;
    prioritize(desired);
    void pump();
  }

  return {
    prepare,

    start() {
      if (disposed) return Promise.resolve(false);
      if (!ctx) {
        const Context = audioContextConstructor();
        if (!Context) return Promise.resolve(false);
        try {
          ctx = new Context({ latencyHint: 'playback' });
        } catch {
          return Promise.resolve(false);
        }
        duck = ctx.createGain();
        output = ctx.createGain();
        output.gain.value = muted ? 0 : MASTER_LEVEL;
        duck.connect(output).connect(ctx.destination);
      }
      prepare();
      const context = ctx;
      // resume() has to be called inside the gesture; it settles once the browser lets audio run.
      return context
        .resume()
        .then(() => {
          if (disposed || context.state !== 'running') return false;
          if (suspended) void context.suspend();
          else play(desired);
          return true;
        })
        .catch(() => false);
    },

    section(slide) {
      if (disposed || slide === desired) return;
      desired = slide;
      prioritize(slide);
      void pump();
      play(slide);
    },

    setMuted(next) {
      muted = next;
      if (!next) {
        prioritize(desired);
        void pump();
      }
      if (!ctx || !output) return;
      const now = ctx.currentTime;
      output.gain.cancelScheduledValues(now);
      output.gain.setValueAtTime(output.gain.value, now);
      output.gain.linearRampToValueAtTime(next ? 0 : MASTER_LEVEL, now + 0.08);
    },

    setDucked(ducked) {
      if (!ctx || !duck) return;
      duck.gain.setTargetAtTime(ducked ? DUCKED_LEVEL : 1, ctx.currentTime, 0.12);
    },

    setSuspended(next) {
      suspended = next;
      if (!ctx || ctx.state === 'closed') return;
      // The loops sit on the audio clock, which stops while suspended, so they carry on in time afterwards.
      if (next) void ctx.suspend().catch(() => undefined);
      else void ctx.resume().catch(() => undefined);
    },

    dispose() {
      disposed = true;
      queue = [];
      buffers.clear();
      const context = ctx;
      ctx = null;
      playing = null;
      if (context && context.state !== 'closed') void context.close().catch(() => undefined);
    },
  };
}
