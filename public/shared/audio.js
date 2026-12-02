// Sound effects, speech and recorded letter sounds.
import { wait, store } from './core.js';

let ac = null;
const clips = {};
// Call from a tap: browsers only allow sound after the player has touched the page.
export function audio() {
  if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); }
  if (ac && ac.state === 'suspended') ac.resume();
  unlockPlayer();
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
// ----- speech -----
// The voice comes from the device. Devices ship several, and the default is often the most robotic,
// so we pick the most natural one we can find; a parent can also choose one on the "which game?" screen.
const VOICE_KEY = 'wt.voice';
const NATURAL = [/premium/i, /enhanced/i, /natural/i, /neural/i, /siri/i, /^Google US English/i, /\b(Ava|Zoe|Allison|Evan|Nathan|Joelle|Noelle|Samantha|Karen|Daniel|Moira)\b/i];
const NOVELTY = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
export function englishVoices() {
  if (!('speechSynthesis' in window)) return [];
  const score = v => (NATURAL.findIndex(r => r.test(v.name)) + 1 || NATURAL.length + 1) + (NOVELTY.test(v.name) ? 50 : 0) + (/^en[-_]US/i.test(v.lang) ? 0 : .5);
  return speechSynthesis.getVoices().filter(v => /^en([-_]|$)/i.test(v.lang)).sort((a, b) => score(a) - score(b));
}
export const chosenVoice = () => { const all = englishVoices(); return all.find(v => v.voiceURI === store.get(VOICE_KEY, null)) || all[0] || null; };
export const setVoice = uri => store.set(VOICE_KEY, uri);
if ('speechSynthesis' in window) speechSynthesis.getVoices(); // some browsers only load the list after it is first asked for

// Every way of speaking returns a promise that settles when the words have finished, so a game can
// wait for a sentence to end before moving on. A time limit covers devices that never report the end.
const spokenFor = text => Math.min(9000, 900 + text.length * 95);
function deviceSay(text) {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  return new Promise(resolve => {
    setTimeout(resolve, spokenFor(text));
    deviceSpeak(text, resolve);
  });
}
function deviceSpeak(text, done) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voice = chosenVoice();
    u.lang = 'en-US';
    try { if (voice) { u.voice = voice; u.lang = voice.lang; } } catch {} // if a voice cannot be used, speak with the default one
    u.rate = .9; u.pitch = 1;
    u.onend = u.onerror = done;
    speechSynthesis.speak(u);
  } catch { done(); }
}

// When the server has a natural voice set up, phrases are fetched as recordings and played;
// anything that fails (offline, not set up, an odd phrase) is spoken by the device instead.
let cloudVoice = false, speaking = null, turn = 0;
const phraseClips = new Map();
export function useCloudVoice(on) { cloudVoice = !!on; }
function stopSpeaking() {
  turn++;
  try { speaking?.stop(); } catch {}
  speaking = null;
  try { speechSynthesis.cancel(); } catch {}
}
export async function say(text) {
  stopSpeaking();
  const phrase = String(text).trim();
  if (!phrase) return deviceSay(' ');   // a silent first utterance from a tap is what lets the device voice speak later
  const a = cloudVoice && audio();
  if (!a) return deviceSay(phrase);
  const mine = turn;
  try {
    if (!phraseClips.has(phrase)) phraseClips.set(phrase,
      fetch('/api/speech?t=' + encodeURIComponent(phrase), { credentials: 'same-origin' })
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('no clip'))).then(buf => a.decodeAudioData(buf)));
    const buffer = await phraseClips.get(phrase);
    if (mine !== turn) return;            // something newer was said while this loaded
    const src = a.createBufferSource(); src.buffer = buffer; src.connect(a.destination); src.start();
    speaking = src;
    await wait(buffer.duration * 1000 + 100);
  } catch {
    phraseClips.delete(phrase);
    if (mine === turn) await deviceSay(phrase);
  }
}
export function hush() { stopSpeaking(); }
// Plays a recorded letter sound ("sss", "sh"); resolves when it ends, or at once if there is none.
// Recorded letter sounds play through an <audio> element, not the Web Audio context: on iPhone and iPad the context is
// silenced by the ring/silent switch (so the sounds went missing while speech carried on), and an <audio> element is not.
// The element is "unlocked" by the first tap (see audio()), after which it may play without a fresh tap.
let player = null, unlocked = false;
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
function unlockPlayer() {
  if (unlocked || typeof Audio === 'undefined') return;
  unlocked = true;
  player = new Audio(); player.preload = 'auto'; player.src = SILENCE;
  player.play().catch(() => {});
}
async function playClipContext(name) {   // the old way, kept as a fallback
  const a = audio(); if (!a) return;
  try {
    clips[name] ??= fetch(`/sounds/${name}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(buf => a.decodeAudioData(buf));
    const buffer = await clips[name];
    const src = a.createBufferSource(); src.buffer = buffer; src.connect(a.destination); src.start();
    await wait(buffer.duration * 1000 + 120);
  } catch { delete clips[name]; }
}
export async function playSound(name) {
  unlockPlayer();
  if (!player) return playClipContext(name);
  try {
    player.pause(); player.src = `/sounds/${name}.mp3`; player.currentTime = 0;
    const done = new Promise(resolve => { player.onended = resolve; player.onerror = resolve; setTimeout(resolve, 3000); });
    await player.play();
    await done; await wait(120);
  } catch { await playClipContext(name); }
}
