/**
 * The story's soundtrack: an original synthwave loop at 112 BPM, made in the browser with the Web Audio API.
 * Nothing is downloaded. Each slide adds a layer, the projects slide gets a riser, and the finale lifts a whole step.
 */

export interface Soundtrack {
  /** Starts the audio. Browsers only allow this inside a user gesture. Returns false when audio is unavailable. */
  start: () => boolean;
  /** Moves the music to a slide, on the next beat. */
  section: (slide: number) => void;
  setMuted: (muted: boolean) => void;
  /** Quietens the music while the story is paused. */
  setDucked: (ducked: boolean) => void;
  /** Stops scheduling while the page is hidden, and carries on when it is visible again. */
  setSuspended: (suspended: boolean) => void;
  dispose: () => void;
}

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext;

const BPM = 112;
const SPB = 60 / BPM;
const STEP = SPB / 4;
const LOOKAHEAD_S = 0.14;
const TICK_MS = 25;
const MASTER_LEVEL = 0.6;
const DUCKED_LEVEL = 0.35;
const PROJECTS_SLIDE = 6;
const FINALE_SLIDE = 7;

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

/** [step in bar, MIDI note, length in steps] for each of the four bars. */
const LEAD: [number, number, number][][] = [
  [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 74, 4]],
  [[0, 72, 6], [6, 69, 2], [8, 72, 4], [12, 76, 4]],
  [[0, 79, 6], [6, 76, 2], [8, 74, 4], [12, 72, 4]],
  [[0, 71, 4], [4, 74, 4], [8, 79, 8]],
];

const PAD_CUTOFF = [500, 900, 1300, 1700, 2100, 2500, 2800, 3400];
const ARP_CUTOFF = [1200, 1200, 1100, 4200, 2600, 3000, 3600, 4200];

interface Section {
  slide: number;
  step: number;
  transpose: number;
}

const midiToHz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

function audioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const scope = window as unknown as { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext;
}

export function isSoundtrackSupported(): boolean {
  return audioContextConstructor() !== undefined;
}

interface Graph {
  ctx: AudioContext;
  noise: AudioBuffer;
  master: GainNode;
  output: GainNode;
  duck: GainNode;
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

function impulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
  }
  return buffer;
}

function buildGraph(Context: AudioContextConstructor, muted: boolean): Graph {
  const ctx = new Context({ latencyHint: 'playback' });

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;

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
  const duck = ctx.createGain();
  const output = ctx.createGain();
  output.gain.value = muted ? 0 : MASTER_LEVEL;
  master.connect(compressor).connect(limiter).connect(duck).connect(output).connect(ctx.destination);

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
  padFilter.frequency.value = PAD_CUTOFF[0];
  padFilter.Q.value = 2;
  padFilter.connect(padDuck);
  const arpFilter = ctx.createBiquadFilter();
  arpFilter.type = 'lowpass';
  arpFilter.frequency.value = ARP_CUTOFF[0];
  arpFilter.Q.value = 6;
  arpFilter.connect(arpDuck);

  const hall = ctx.createConvolver();
  hall.buffer = impulse(ctx, 2.6, 2.4);
  const reverb = ctx.createGain();
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.28;
  reverb.connect(hall).connect(reverbReturn).connect(master);

  const gatedHall = ctx.createConvolver();
  gatedHall.buffer = impulse(ctx, 1.2, 0.6);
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

  return { ctx, noise, master, output, duck, drums, padDuck, bassDuck, arpDuck, padFilter, arpFilter, reverb, gateSend, gate, delay };
}

export function createSoundtrack(): Soundtrack {
  let graph: Graph | null = null;
  let timer: number | undefined;
  let startTime = 0;
  let nextStep = 0;
  let muted = false;
  let suspended = false;
  let disposed = false;
  const sections: Section[] = [{ slide: 0, step: 0, transpose: 0 }];

  function envelope(gain: GainNode, t: number, attack: number, peak: number, decay: number) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function noiseSource(g: Graph) {
    const source = g.ctx.createBufferSource();
    source.buffer = g.noise;
    return source;
  }

  function kick(g: Graph, t: number, velocity = 1) {
    const osc = g.ctx.createOscillator();
    const gain = g.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    envelope(gain, t, 0.003, 0.95 * velocity, 0.42);
    osc.connect(gain).connect(g.drums);
    osc.start(t);
    osc.stop(t + 0.5);

    const click = noiseSource(g);
    const highpass = g.ctx.createBiquadFilter();
    const clickGain = g.ctx.createGain();
    highpass.type = 'highpass';
    highpass.frequency.value = 2500;
    envelope(clickGain, t, 0.001, 0.18 * velocity, 0.02);
    click.connect(highpass).connect(clickGain).connect(g.drums);
    click.start(t);
    click.stop(t + 0.05);

    // The pad, bass and arpeggio pump with the kick.
    for (const bus of [g.padDuck, g.bassDuck, g.arpDuck]) {
      bus.gain.setValueAtTime(bus === g.bassDuck ? 0.35 : 0.2, t);
      bus.gain.setTargetAtTime(1, t + 0.03, 0.09);
    }
  }

  function boom(g: Graph, t: number) {
    const osc = g.ctx.createOscillator();
    const gain = g.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.9);
    envelope(gain, t, 0.005, 0.7, 1.1);
    osc.connect(gain).connect(g.drums);
    osc.start(t);
    osc.stop(t + 1.2);
  }

  function snare(g: Graph, t: number, velocity = 1, gated = true) {
    const body = noiseSource(g);
    const highpass = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
    highpass.type = 'highpass';
    highpass.frequency.value = 1100;
    envelope(gain, t, 0.002, 0.42 * velocity, 0.17);
    body.connect(highpass).connect(gain).connect(g.drums);
    if (gated) gain.connect(g.gateSend);
    body.start(t);
    body.stop(t + 0.25);

    const tone = g.ctx.createOscillator();
    const toneGain = g.ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(220, t);
    tone.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    envelope(toneGain, t, 0.002, 0.35 * velocity, 0.1);
    tone.connect(toneGain).connect(g.drums);
    if (gated) toneGain.connect(g.gateSend);
    tone.start(t);
    tone.stop(t + 0.2);

    if (gated) {
      g.gate.gain.setValueAtTime(0, t);
      g.gate.gain.linearRampToValueAtTime(1.1, t + 0.005);
      g.gate.gain.setValueAtTime(1.1, t + 0.17);
      g.gate.gain.linearRampToValueAtTime(0, t + 0.2);
    }
  }

  function clap(g: Graph, t: number) {
    const source = noiseSource(g);
    const bandpass = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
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
    source.connect(bandpass).connect(gain).connect(g.drums);
    gain.connect(g.reverb);
    source.start(t);
    source.stop(t + 0.25);
  }

  function hat(g: Graph, t: number, velocity: number, open: boolean) {
    const source = noiseSource(g);
    const highpass = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
    const pan = g.ctx.createStereoPanner();
    highpass.type = 'highpass';
    highpass.frequency.value = 7500;
    pan.pan.value = 0.25;
    envelope(gain, t, 0.001, velocity * 0.22, open ? 0.22 : 0.035);
    source.connect(highpass).connect(gain).connect(pan).connect(g.drums);
    source.start(t);
    source.stop(t + 0.3);
  }

  function crash(g: Graph, t: number, velocity = 0.2) {
    const source = noiseSource(g);
    const highpass = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
    highpass.type = 'highpass';
    highpass.frequency.value = 4200;
    envelope(gain, t, 0.002, velocity, 1.8);
    source.connect(highpass).connect(gain).connect(g.drums);
    gain.connect(g.reverb);
    source.start(t);
    source.stop(t + 2);
  }

  function riser(g: Graph, t: number, duration: number) {
    const source = noiseSource(g);
    const bandpass = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
    source.loop = true;
    bandpass.type = 'bandpass';
    bandpass.Q.value = 3;
    bandpass.frequency.setValueAtTime(300, t);
    bandpass.frequency.exponentialRampToValueAtTime(7000, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + duration);
    gain.gain.linearRampToValueAtTime(0, t + duration + 0.02);
    source.connect(bandpass).connect(gain).connect(g.master);
    gain.connect(g.reverb);
    source.start(t);
    source.stop(t + duration + 0.05);
  }

  function bass(g: Graph, t: number, note: number, length: number, cutoff: number) {
    const frequency = midiToHz(note);
    const saw = g.ctx.createOscillator();
    const sub = g.ctx.createOscillator();
    const lowpass = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
    const subGain = g.ctx.createGain();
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
    gain.connect(g.bassDuck);
    saw.start(t);
    sub.start(t);
    saw.stop(t + length + 0.02);
    sub.stop(t + length + 0.02);
  }

  function pad(g: Graph, t: number, notes: number[], length: number) {
    for (const note of notes) {
      for (const [detune, side] of [
        [-9, -0.5],
        [9, 0.5],
      ]) {
        const osc = g.ctx.createOscillator();
        const gain = g.ctx.createGain();
        const pan = g.ctx.createStereoPanner();
        osc.type = 'sawtooth';
        osc.frequency.value = midiToHz(note);
        osc.detune.value = detune;
        pan.pan.value = side;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.045, t + 0.25);
        gain.gain.setValueAtTime(0.045, t + length - 0.05);
        gain.gain.linearRampToValueAtTime(0.0001, t + length + 0.35);
        osc.connect(gain).connect(pan);
        pan.connect(g.padFilter);
        pan.connect(g.reverb);
        osc.start(t);
        osc.stop(t + length + 0.4);
      }
    }
  }

  function arp(g: Graph, t: number, note: number, velocity: number) {
    const osc = g.ctx.createOscillator();
    const gain = g.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = midiToHz(note);
    envelope(gain, t, 0.003, 0.09 * velocity, 0.13);
    osc.connect(gain);
    gain.connect(g.arpFilter);
    gain.connect(g.delay);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  function lead(g: Graph, t: number, note: number, length: number) {
    const gain = g.ctx.createGain();
    const lowpass = g.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 3200;
    lowpass.Q.value = 1;
    const vibrato = g.ctx.createOscillator();
    const vibratoDepth = g.ctx.createGain();
    vibrato.frequency.value = 5.5;
    vibratoDepth.gain.setValueAtTime(0, t);
    vibratoDepth.gain.linearRampToValueAtTime(12, t + 0.35);
    vibrato.connect(vibratoDepth);
    for (const detune of [-6, 6]) {
      const osc = g.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToHz(note);
      osc.detune.value = detune;
      vibratoDepth.connect(osc.detune);
      osc.connect(lowpass);
      osc.start(t);
      osc.stop(t + length + 0.3);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.075, t + 0.02);
    gain.gain.setValueAtTime(0.06, t + length - 0.03);
    gain.gain.linearRampToValueAtTime(0.0001, t + length + 0.25);
    lowpass.connect(gain);
    gain.connect(g.master);
    gain.connect(g.delay);
    gain.connect(g.reverb);
    vibrato.start(t);
    vibrato.stop(t + length + 0.3);
  }

  function sectionAt(step: number): Section {
    let found = sections[0];
    for (const section of sections) if (section.step <= step) found = section;
    return found;
  }

  function scheduleStep(g: Graph, step: number, t: number) {
    const current = sectionAt(step);
    const slide = current.slide;
    const relative = step - current.step;
    const inBar = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const chord = CHORDS[bar];
    const transpose = current.transpose;
    const building = slide === PROJECTS_SLIDE && relative < 16;

    if (relative === 0) {
      if (slide === 0 || slide === FINALE_SLIDE) {
        crash(g, t, 0.22);
        boom(g, t);
      } else if (building) {
        riser(g, t, STEP * 16);
      } else {
        crash(g, t, 0.13);
      }
    }
    if (slide === PROJECTS_SLIDE && relative === 16) {
      crash(g, t, 0.24);
      boom(g, t);
    }

    if (!building && inBar % 4 === 0) kick(g, t, slide === 0 && relative < 4 ? 0.9 : 1);
    if (building && relative >= 8 && inBar % 4 === 0) kick(g, t, 0.6);
    if (slide >= 2 && !building && (inBar === 4 || inBar === 12)) snare(g, t);
    if (building) {
      const every = relative < 8 ? 4 : relative < 12 ? 2 : 1;
      if (relative % every === 0) snare(g, t, 0.35 + (0.6 * relative) / 16, false);
    }
    if (slide >= 4 && !building && (inBar === 4 || inBar === 12)) clap(g, t);
    if (slide >= 1 && !building) {
      if (slide >= 3) hat(g, t, inBar % 4 === 2 ? 0.9 : 0.4, slide >= 4 && inBar === 14);
      else if (inBar % 4 === 2) hat(g, t, 0.8, false);
    }

    if (inBar === 0) {
      const tones = chord.tones.map((note) => note + transpose);
      if (slide >= 5) tones.push(chord.tones[0] + 12 + transpose);
      pad(g, t, tones, STEP * 16);
    }

    if (!building) {
      const root = chord.root + transpose;
      const cutoff = 220 + slide * 70;
      const octave = inBar === 6 || inBar === 14;
      if (slide === 0) {
        if (inBar % 4 === 2) bass(g, t, root, STEP * 1.6, cutoff);
      } else if (slide < 4) {
        if (inBar % 2 === 0) bass(g, t, octave ? root + 12 : root, STEP * 1.7, cutoff);
      } else if ([0, 2, 3].includes(inBar % 4)) {
        bass(g, t, octave ? root + 12 : root, STEP * 0.9, cutoff);
      }
    }

    if (slide >= 2) {
      const pool = chord.tones.concat(chord.tones.map((note) => note + 12));
      const pattern = slide >= 5 ? [0, 2, 4, 5, 3, 4, 2, 1] : [0, 1, 2, 3, 4, 3, 2, 1];
      arp(g, t, pool[pattern[inBar % 8]] + 12 + transpose, inBar % 4 === 0 ? 1 : 0.7);
    }

    if (slide >= 5 && !building) {
      for (const [at, note, length] of LEAD[bar]) {
        if (at === inBar) lead(g, t, note + transpose - (slide === 5 ? 12 : 0), STEP * length * 0.95);
      }
    }
  }

  function tick() {
    if (!graph) return;
    const horizon = graph.ctx.currentTime + LOOKAHEAD_S;
    while (startTime + nextStep * STEP < horizon) {
      scheduleStep(graph, nextStep, startTime + nextStep * STEP);
      nextStep++;
    }
  }

  function startTimer() {
    if (timer === undefined) timer = window.setInterval(tick, TICK_MS);
  }

  function stopTimer() {
    window.clearInterval(timer);
    timer = undefined;
  }

  return {
    start() {
      if (disposed) return false;
      if (!graph) {
        const Context = audioContextConstructor();
        if (!Context) return false;
        try {
          graph = buildGraph(Context, muted);
        } catch {
          return false;
        }
        startTime = graph.ctx.currentTime + 0.08;
        nextStep = 0;
        sections.splice(1);
      }
      if (graph.ctx.state !== 'running') void graph.ctx.resume().catch(() => undefined);
      if (!suspended) {
        startTimer();
        tick();
      }
      return true;
    },

    section(slide) {
      const current = sections[sections.length - 1];
      if (current.slide === slide) return;
      if (!graph) {
        sections[0] = { slide, step: 0, transpose: slide === FINALE_SLIDE ? 2 : 0 };
        return;
      }
      // Changes land on the next beat so the music stays in time.
      let step = nextStep;
      while (step % 4) step++;
      sections.push({ slide, step, transpose: slide === FINALE_SLIDE ? 2 : 0 });
      if (sections.length > 40) sections.splice(1, 1);
      const at = startTime + step * STEP;
      graph.padFilter.frequency.setTargetAtTime(PAD_CUTOFF[slide] ?? 1500, at, 0.6);
      if (slide === 3) {
        graph.arpFilter.frequency.setValueAtTime(500, at);
        graph.arpFilter.frequency.exponentialRampToValueAtTime(4200, at + SPB * 14);
      } else {
        graph.arpFilter.frequency.setTargetAtTime(ARP_CUTOFF[slide] ?? 2000, at, 0.4);
      }
    },

    setMuted(next) {
      muted = next;
      if (!graph) return;
      const now = graph.ctx.currentTime;
      graph.output.gain.cancelScheduledValues(now);
      graph.output.gain.setValueAtTime(graph.output.gain.value, now);
      graph.output.gain.linearRampToValueAtTime(next ? 0 : MASTER_LEVEL, now + 0.08);
    },

    setDucked(ducked) {
      if (!graph) return;
      const now = graph.ctx.currentTime;
      graph.duck.gain.setTargetAtTime(ducked ? DUCKED_LEVEL : 1, now, 0.12);
    },

    setSuspended(next) {
      suspended = next;
      if (!graph) return;
      if (next) {
        stopTimer();
        void graph.ctx.suspend().catch(() => undefined);
      } else {
        void graph.ctx
          .resume()
          .then(() => {
            if (!graph || suspended) return;
            // Pick the groove back up from now instead of rushing through the steps missed while hidden.
            const elapsed = Math.ceil((graph.ctx.currentTime + 0.05 - startTime) / STEP);
            nextStep = Math.max(nextStep, elapsed);
            startTimer();
          })
          .catch(() => undefined);
      }
    },

    dispose() {
      disposed = true;
      stopTimer();
      const ctx = graph?.ctx;
      graph = null;
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
    },
  };
}
