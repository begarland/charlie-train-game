// Sound effects, speech and recorded letter sounds.
import { wait } from './core.js';

let ac = null;
const clips = {};
// Call from a tap: browsers only allow sound after the player has touched the page.
export function audio() {
  if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); }
  if (ac && ac.state === 'suspended') ac.resume();
  return ac;
}
export function tone(freq, dur, { type = 'sine', gain = .18, at = 0, slide = 0 } = {}) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
export const sfx = {
  toot() { [0, .32].forEach(at => { tone(466, .28, { type: 'triangle', at }); tone(587, .28, { type: 'triangle', at }); }); },
  boop() { tone(220, .18, { type: 'triangle', slide: -60 }); },
  tick(i = 0) { tone(520 + i * 6, .05, { gain: .05 }); },
  stroke() { tone(660, .12); tone(880, .15, { at: .09 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, { at: i * .1, type: 'triangle' })); },
  fuel(i = 0) { tone(330 + i * 70, .16, { type: 'triangle' }); tone(495 + i * 70, .2, { type: 'triangle', at: .1 }); },
  launch() { tone(90, 1.6, { type: 'sawtooth', gain: .16, slide: 500 }); tone(60, 1.6, { type: 'square', gain: .06, slide: 300 }); },
  zap() { tone(1200, .25, { type: 'sawtooth', gain: .08, slide: -900 }); },
};
export function say(text) {
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = .8; u.pitch = 1.1; u.lang = 'en-US';
    speechSynthesis.speak(u);
  } catch {}
}
export function hush() { try { speechSynthesis.cancel(); } catch {} }
// Plays a recorded letter sound ("sss", "sh"); resolves when it ends, or at once if there is none.
export async function playSound(name) {
  const a = audio(); if (!a) return;
  try {
    clips[name] ??= fetch(`/sounds/${name}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(buf => a.decodeAudioData(buf));
    const buffer = await clips[name];
    const src = a.createBufferSource(); src.buffer = buffer; src.connect(a.destination); src.start();
    await wait(buffer.duration * 1000 + 120);
  } catch { delete clips[name]; }
}
