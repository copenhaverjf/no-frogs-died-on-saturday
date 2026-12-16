// Tiny chip-style sound effects made with the Web Audio API (square and noise waves).
// Placeholder until real chiptune assets arrive in Phase 4.

let ctx: AudioContext | null = null;
let muted = false;

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export const isMuted = () => muted;

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.08, slideTo?: number, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.1) {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  g.gain.value = vol;
  s.buffer = buf;
  s.connect(g).connect(ctx.destination);
  s.start();
}

export const sfx = {
  hop: () => tone(880, 0.05, 'square', 0.03, 1320),
  splat: () => {
    noise(0.25, 0.12);
    tone(220, 0.25, 'square', 0.06, 55);
  },
  close: () => {
    tone(1200, 0.06, 'square', 0.05);
    tone(900, 0.08, 'square', 0.05, undefined, 0.07);
  },
  home: () => {
    tone(660, 0.07, 'square', 0.04);
    tone(880, 0.07, 'square', 0.04, undefined, 0.08);
    tone(1320, 0.1, 'square', 0.04, undefined, 0.16);
  },
  buy: () => {
    tone(523, 0.06, 'square', 0.05);
    tone(1046, 0.12, 'square', 0.05, undefined, 0.06);
  },
  deny: () => tone(150, 0.15, 'square', 0.06),
  click: () => tone(660, 0.03, 'square', 0.03),
  fanfare: () => {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'square', 0.05, undefined, i * 0.13));
  },
  fail: () => {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, undefined, i * 0.16));
  }
};
