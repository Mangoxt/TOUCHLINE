/**
 * Small synth sound bank for the match view. No audio files, so the whole
 * game stays one bundle. All calls are safe: if the browser blocks audio,
 * nothing throws.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let crowdGain: GainNode | null = null;
let crowdLow: BiquadFilterNode | null = null;
let crowdSource: AudioBufferSourceNode | null = null;
let crowdIsPaused = false;
let muted = false;

const ensure = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

export function setMuted(next: boolean) {
  muted = next;
  if (master && ctx) master.gain.setTargetAtTime(next ? 0 : 0.5, ctx.currentTime, 0.05);
}

export const isMuted = () => muted;

export function unlockAudio() {
  ensure();
}

/** Brown noise buffer: the base of the crowd. */
function noiseBuffer(c: AudioContext, seconds: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  return buf;
}

/** Soft stadium rumble that runs while the match plays. */
export function startCrowd() {
  const c = ensure();
  if (!c || !master || crowdSource) return;
  try {
    crowdGain = c.createGain();
    crowdGain.gain.value = 0;
    crowdGain.connect(master);

    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c, 4);
    src.loop = true;

    const band = c.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 620;
    band.Q.value = 0.6;

    const low = c.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 1600;
    crowdLow = low;

    src.connect(band).connect(low).connect(crowdGain);
    src.start();
    crowdSource = src;
    crowdIsPaused = false;
    crowdGain.gain.setTargetAtTime(0.085, c.currentTime, 1.0);
  } catch {
    /* ignore */
  }
}

export function stopCrowd() {
  const c = ctx;
  if (!c || !crowdGain || !crowdSource) return;
  try {
    crowdGain.gain.setTargetAtTime(0, c.currentTime, 0.25);
    const src = crowdSource;
    setTimeout(() => {
      try {
        src.stop();
      } catch {
        /* ignore */
      }
    }, 900);
    crowdSource = null;
    crowdGain = null;
    crowdLow = null;
    crowdIsPaused = false;
  } catch {
    /* ignore */
  }
}

export function setCrowdPaused(paused: boolean) {
  crowdIsPaused = paused;
  const c = ctx;
  if (!c || !crowdGain) return;
  try {
    crowdGain.gain.setTargetAtTime(paused ? 0 : 0.085, c.currentTime, 0.18);
  } catch {
    /* ignore */
  }
}

export function setCrowdExcitement(level: number) {
  const c = ctx;
  if (!c || !crowdGain || !crowdLow || crowdIsPaused) return;
  const clamped = Math.max(0, Math.min(1, level));
  try {
    crowdGain.gain.setTargetAtTime(0.085 + clamped * 0.125, c.currentTime, 0.22);
    crowdLow.frequency.setTargetAtTime(1600 + clamped * 2000, c.currentTime, 0.22);
  } catch {
    /* ignore */
  }
}

/** Type "whistle" burst used for kickoff, half time and fouls. */
export function whistle(kind: "short" | "long" | "triple" = "short") {
  const c = ensure();
  if (!c || !master || muted) return;
  const blasts = kind === "triple" ? [0, 0.16, 0.32] : [0];
  const len = kind === "long" ? 0.55 : 0.2;
  for (const offset of blasts) {
    const t0 = c.currentTime + offset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const peak = c.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.value = 3000;
    peak.gain.value = 10;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2350, t0);
    osc.frequency.setValueAtTime(2650, t0 + len * 0.35);
    osc.frequency.setValueAtTime(2400, t0 + len);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.17, t0 + 0.02);
    gain.gain.setValueAtTime(0.17, t0 + len * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    osc.connect(peak).connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + len + 0.05);
  }
}

/** Boot hitting the ball. */
export function kick(power = 1) {
  const c = ensure();
  if (!c || !master || muted) return;
  const t0 = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(190 * power, t0);
  osc.frequency.exponentialRampToValueAtTime(58, t0 + 0.13);
  gain.gain.setValueAtTime(0.28 * power, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.17);

  // A short click of leather.
  const noise = c.createBufferSource();
  noise.buffer = noiseBuffer(c, 0.08);
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1200;
  const ng = c.createGain();
  ng.gain.value = 0.09 * power;
  noise.connect(hp).connect(ng).connect(master);
  noise.start(t0);
}

/** Crowd swells up. Used on a big chance and a goal. */
export function crowdRoar(strength = 1) {
  const c = ensure();
  if (!c || !master || muted) return;
  const t0 = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 3.0);
  const band = c.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.setValueAtTime(380, t0);
  band.frequency.linearRampToValueAtTime(1100, t0 + 0.75);
  band.Q.value = 0.7;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.24 * strength, t0 + 0.24);
  gain.gain.setValueAtTime(0.21 * strength, t0 + 0.85);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.9);
  src.connect(band).connect(gain).connect(master);
  src.start(t0);
}

/** Net and posts after a goal. */
export function netHit() {
  const c = ensure();
  if (!c || !master || muted) return;
  const t0 = c.currentTime + 0.04;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 0.3);
  const bp = c.createBiquadFilter();
  bp.type = "highpass";
  bp.frequency.value = 2600;
  const g = c.createGain();
  g.gain.setValueAtTime(0.14, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
  src.connect(bp).connect(g).connect(master);
  src.start(t0);
}

/** Referee whistle plus a low thud for a card. */
export function card() {
  whistle("short");
  const c = ensure();
  if (!c || !master || muted) return;
  const t0 = c.currentTime + 0.12;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = "square";
  osc.frequency.value = 220;
  g.gain.setValueAtTime(0.05, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.22);
}

/** Woodwork: a clean metallic ping. */
export function post() {
  const c = ensure();
  if (!c || !master || muted) return;
  const t0 = c.currentTime;
  for (const [f, vol] of [
    [1180, 0.16],
    [1780, 0.08],
  ] as [number, number][]) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.55);
  }
}

/** Final whistle: long, then a crowd buzz. */
export function fullTime() {
  whistle("triple");
  setTimeout(() => whistle("long"), 420);
  setTimeout(() => crowdRoar(1.2), 500);
}
