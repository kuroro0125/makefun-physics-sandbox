// audio.js — every sound is synthesized with WebAudio; no audio files.
// The context is created lazily on the first user gesture (browser policy).

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  // Master chain runs through a compressor so dense impact clusters
  // cannot clip or blast.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 24;
  comp.ratio.value = 8;
  comp.attack.value = 0.003;
  comp.release.value = 0.24;
  master.connect(comp);
  comp.connect(ctx.destination);
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, lowFreq) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

function emitThud(impulse) {
  const v = Math.min(0.6, 0.08 + impulse * 0.012);
  noiseBurst(0.09, v, 300 + impulse * 12);
  tone(70 + Math.random() * 20, 0.08, 'sine', v * 0.7, 45);
}

// Throttle: at most ~4 thuds per 50 ms window. Extra impacts in a full
// window are dropped except the loudest, which is kept and played when
// the next window opens.
let thudWindowStart = 0;
let thudCount = 0;
let thudPending = 0;

// A dull thud whose weight follows the collision impulse.
export function playThud(impulse) {
  if (!ctx) return;
  const now = performance.now();
  if (now - thudWindowStart >= 50) {
    thudWindowStart = now;
    thudCount = 0;
    if (thudPending > 0) {
      const pending = thudPending;
      thudPending = 0;
      emitThud(pending);
      thudCount = 1;
    }
  }
  if (thudCount < 4) {
    emitThud(impulse);
    thudCount += 1;
  } else if (impulse > thudPending) {
    thudPending = impulse;
  }
}

export function playPop() {
  tone(520, 0.14, 'triangle', 0.35, 980);
  setTimeout(() => tone(780, 0.16, 'triangle', 0.3, 1240), 60);
}

export function playBoom() {
  if (!ctx) return;
  noiseBurst(0.45, 0.8, 900);
  tone(120, 0.4, 'sine', 0.7, 32);
}

export function playClick() {
  tone(660, 0.05, 'square', 0.08);
}

export function playFanfare() {
  if (!ctx) return;
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.3), i * 110));
}
