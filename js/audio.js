// 効果音はすべて WebAudio で合成（素材ファイルなし）
import { save } from './save.js';

let ctx, noise;
function ac() {
  if (!ctx) {
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.3 ? 1 : 0.25);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function burst(t, freq, dur, vol, type = 'highpass') {
  const c = ac(), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noise;
  f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t, Math.random() * 0.2, dur);
}

function tone(t, freq, dur, vol, type = 'triangle') {
  const c = ac(), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur);
}

export const sfx = {
  crunch() {
    if (save.mute) return;
    const t = ac().currentTime;
    for (let i = 0; i < 3; i++) burst(t + i * 0.025 + Math.random() * 0.02, 1800 + Math.random() * 2500, 0.07, 0.22);
  },
  boom() {
    if (save.mute) return;
    const t = ac().currentTime;
    burst(t, 500, 0.5, 0.9, 'lowpass');
    for (let i = 0; i < 12; i++) burst(t + Math.random() * 0.35, 2000 + Math.random() * 3000, 0.08, 0.2);
  },
  found() {
    if (save.mute) return;
    const t = ac().currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(t + i * 0.09, f, 0.4, 0.2));
    burst(t, 700, 0.5, 0.4, 'lowpass');
  },
  coin() {
    if (save.mute) return;
    const t = ac().currentTime;
    tone(t, 988, 0.08, 0.12, 'square'); tone(t + 0.07, 1319, 0.25, 0.12, 'square');
  },
  place() {
    if (save.mute) return;
    const t = ac().currentTime;
    burst(t, 900, 0.12, 0.5, 'lowpass'); tone(t, 220, 0.12, 0.15, 'square');
  },
  skill() {
    if (save.mute) return;
    const t = ac().currentTime;
    tone(t, 880, 0.25, 0.15, 'sine'); tone(t + 0.1, 1320, 0.35, 0.15, 'sine');
  },
};
