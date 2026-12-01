// Word Train game. One scene, several ways to play:
//   swap    - change one car to turn a word (or sentence) into the next
//   build   - put shuffled cars in order
//   missing - choose and trace the missing car
//   yard    - free play: trace any letter onto any car
//   depot   - a yard full of word trains: listen, then find the right one
import { LETTERS } from './letters.js';

// ---------- look and rewards ----------
// Engines, in unlock order. The first is free; each of the rest unlocks at a number of words made
// (the kid's unlock tiers, which a parent can change). Keep the ids in step with lib/engines.js.
// eng/dark fill the engine, cars are the car backgrounds, ink is the letter colour on the cars.
const stars_bg = (a, b) => `radial-gradient(circle at 20% 30%, #fff 0 1.5px, transparent 2px), radial-gradient(circle at 70% 20%, #fff 0 1px, transparent 1.5px), radial-gradient(circle at 55% 75%, #fff 0 1.5px, transparent 2px), radial-gradient(circle at 85% 60%, #fff 0 1px, transparent 1.5px), linear-gradient(135deg, ${a}, ${b})`;
const LIVERIES = [
  { id: 'red', name: 'Red Rocket', eng: '#e2483d', dark: '#b5322a', cars: ['#ffd166', '#7fd1ff', '#b7e36b', '#ffa66b', '#d9a7ff'] },
  { id: 'blue', name: 'Blue Bolt', deco: '⚡', eng: '#3d7bea', dark: '#2a58b0', cars: ['#ffe08a', '#ff9f9f', '#a8e6cf', '#ffd3b6', '#c7ceea'] },
  { id: 'rainbow', name: 'Rainbow Racer', deco: '🌈', eng: 'url(#g-rainbow)', dark: '#a77bff', cars: ['#ff8b8b', '#ffc56b', '#ffe97a', '#8be3a8', '#8cc4ff', '#c3a4ff'] },
  { id: 'glitter', name: 'Glitter Train', deco: '✨', sparkle: true, puff: '#ffd1ec', eng: 'url(#g-glitter)', dark: '#e0519f',
    cars: ['linear-gradient(135deg, #ff9ed8, #ffe3f4 55%, #ffd76a)', 'linear-gradient(135deg, #c9a4ff, #f3e6ff 55%, #ff9ed8)', 'linear-gradient(135deg, #8fe3ff, #e8fbff 55%, #c9a4ff)'] },
  { id: 'galaxy', name: 'Galaxy Train', deco: '🪐', ink: '#fff', puff: '#c9b6ff', eng: 'url(#g-galaxy)', dark: '#1b1464',
    cars: [stars_bg('#1b1464', '#6a3fae'), stars_bg('#3a1a78', '#c2459f'), stars_bg('#0f2a6b', '#4b6fe0')] },
  { id: 'christmas', name: 'Christmas Train', deco: '🎄', eng: '#1f8f4e', dark: '#c62828',
    cars: ['#e5484d', '#f7f3e8', '#2fa35f', '#e5484d', '#f7f3e8'] },
  { id: 'candy', name: 'Candy Train', deco: '🍭', puff: '#ffd1e0', eng: 'url(#g-candy)', dark: '#ff6b9d',
    cars: ['repeating-linear-gradient(45deg, #ffd1e0 0 12px, #fff 12px 24px)', 'repeating-linear-gradient(45deg, #c8f0e0 0 12px, #fff 12px 24px)', 'repeating-linear-gradient(45deg, #ffe9b0 0 12px, #fff 12px 24px)'] },
  { id: 'gold', name: 'Golden Arrow', deco: '👑', sparkle: true, puff: '#ffe9a8', eng: 'url(#g-gold)', dark: '#c48a12',
    cars: ['linear-gradient(#fff3bf, #f2b632)', 'linear-gradient(#ffe7a0, #e0a520)', 'linear-gradient(#fff3bf, #f2b632)'] },
];
// One piece of scenery joins the railway for every finished train.
const SCENERY = ['🌳', '🏠', '🌲', '🌻', '🏡', '🐄', '⛪', '🌳', '🏫', '⛲', '🐑', '🎡', '🌴', '🏰', '🚦', '🌈', '🗼', '🎪', '🌵', '🏝️'];
const TOLERANCE = { easy: 15, medium: 11, strict: 8 }; // how far a finger may stray from the letter
const STEP = 3;                                         // spacing of checkpoints along each stroke

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attrs = {}) => {
  const e = document.createElementNS(SVGNS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};
const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = list => list[Math.floor(Math.random() * list.length)];
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
// In a word train each car is a letter (SH, CH, TH share a car). In a sentence train each car is a word.
const carsOf = (text, kind) => kind === 'sentence' ? text.split(' ') : text.match(/SH|CH|TH|[A-Z]/g) || [];

// ---------- sound ----------
let ac = null;
const clips = {};
function audio() {
  if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC(); }
  if (ac && ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, dur, { type = 'sine', gain = .18, at = 0, slide = 0 } = {}) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02);
  g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
const sfx = {
  toot() { [0, .32].forEach(at => { tone(466, .28, { type: 'triangle', at }); tone(587, .28, { type: 'triangle', at }); }); },
  boop() { tone(220, .18, { type: 'triangle', slide: -60 }); },
  tick(i = 0) { tone(520 + i * 6, .05, { gain: .05 }); },
  stroke() { tone(660, .12); tone(880, .15, { at: .09 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, { at: i * .1, type: 'triangle' })); },
};
function say(text) {
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = .8; u.pitch = 1.1; u.lang = 'en-US';
    speechSynthesis.speak(u);
  } catch {}
}
// Plays a recorded letter sound ("sss", "sh"); resolves when it ends, or at once if there is none.
async function playSound(name) {
  const a = audio(); if (!a) return;
  try {
    clips[name] ??= fetch(`/sounds/${name}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(buf => a.decodeAudioData(buf));
    const buffer = await clips[name];
    const src = a.createBufferSource(); src.buffer = buffer; src.connect(a.destination); src.start();
    await wait(buffer.duration * 1000 + 120);
  } catch { delete clips[name]; }
}
// Says what is on a car, following the kid's setting: letter names, letter sounds, or both.
async function speakCar(label) {
  const hasSound = label.length <= 2 && G.kid.speak !== 'names';
  if (!hasSound || G.kid.speak === 'both') {
    say(label.length === 2 ? label.split('').join(' ') : label.length === 1 ? label : label.toLowerCase());
    if (hasSound) await wait(900);
  }
  if (hasSound) await playSound(label.toLowerCase());
}

// ---------- state ----------
const G = { kid: null, trains: [], canExit: false, trial: false };
let trainIdx = 0, stars = 0;
let mode = null;        // which game is running
let run = 0;            // changes whenever a game is started or left, so old timers can tell they are stale
let pending = null;     // the tap, choice or build the game is waiting on
let steps = [], kind = 'word', lower = false, livery = LIVERIES[0];
let words = 0, tiers = [];   // words made so far, and the words needed for each engine after the first
let signText = '';
const trainEl = $('train'), signEl = $('sign'), app = $('app');
const alive = my => my === run;
const show = label => lower ? label.toLowerCase() : label;

function waitFor(what, extra = {}) {
  return new Promise(resolve => {
    pending = { what, ...extra, resolve(v) { pending = null; clearTimeout(extra.timer); resolve(v); } };
  });
}

function loadTrain() {
  const train = G.trains[trainIdx];
  kind = train.kind || 'word';
  steps = train.words.map(([text, emoji]) => ({ text, emoji, cars: carsOf(text, kind) }));
  lower = G.kid.letterCase === 'lower' || (G.kid.letterCase === 'both' && Math.random() < .5);
}

function renderStars() { $('stars').textContent = stars ? '⭐'.repeat(Math.min(stars, 8)) + (stars > 8 ? ' ' + stars : '') : ''; }

const engineSvg = () => `
<svg viewBox="0 0 150 120" aria-hidden="true">
  <rect x="96" y="12" width="26" height="10" rx="3" fill="#2b2d42"/>
  <rect x="101" y="20" width="16" height="28" fill="#2b2d42"/>
  <rect x="55" y="44" width="72" height="46" rx="12" style="fill:var(--eng)" stroke="#2b2d42" stroke-width="4"/>
  <circle cx="80" cy="44" r="9" fill="#ffc94a" stroke="#2b2d42" stroke-width="4"/>
  <rect x="10" y="20" width="52" height="70" rx="7" style="fill:var(--eng)" stroke="#2b2d42" stroke-width="4"/>
  <rect x="4" y="11" width="64" height="13" rx="6" fill="#2b2d42"/>
  <rect x="20" y="32" width="32" height="24" rx="5" fill="#dff4fb" stroke="#2b2d42" stroke-width="4"/>
  <circle cx="128" cy="60" r="7" fill="#ffc94a" stroke="#2b2d42" stroke-width="3"/>
  <rect x="6" y="86" width="128" height="10" rx="4" fill="#2b2d42"/>
  <polygon points="130,84 149,108 130,108" style="fill:var(--eng-dark)" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>
  <rect x="0" y="92" width="8" height="5" fill="#2b2d42"/>
  ${[[32, 100, 18], [74, 106, 12], [106, 106, 12]].map(([x, y, r]) => `
  <g class="ewheel"><circle cx="${x}" cy="${y}" r="${r}" fill="#6b6f8a" stroke="#2b2d42" stroke-width="4"/>
  <path d="M${x - r + 3} ${y} H${x + r - 3} M${x} ${y - r + 3} V${y + r - 3}" stroke="#2b2d42" stroke-width="3"/></g>`).join('')}
</svg>`;

// ---------- train and sign ----------
const carWidth = label => Math.max(1, .5 * label.length + .5);

// Draws the train: one car per label (an empty label is an empty car), then the engine.
function buildTrain(labels, emptyMark = '?') {
  trainEl.textContent = '';
  app.style.setProperty('--n', labels.reduce((sum, l) => sum + carWidth(l || 'A'), 0));
  labels.forEach((label, i) => {
    const car = document.createElement('button');
    car.className = 'car' + (label ? '' : ' blank');
    car.style.setProperty('--c', livery.cars[(i + trainIdx) % livery.cars.length]);
    if (label && livery.ink) car.style.color = livery.ink;
    car.style.setProperty('--w', carWidth(label || 'A'));
    car.innerHTML = `<span class="letter"></span><i class="wheel a"></i><i class="wheel b"></i>`;
    car.firstChild.textContent = label ? show(label) : emptyMark;
    car.setAttribute('aria-label', label ? 'Train car ' + label : 'Empty train car');
    trainEl.append(car);
  });
  const eng = document.createElement('div');
  eng.className = 'engine';
  eng.innerHTML = engineSvg() + '<div class="puff"></div><div class="puff"></div><div class="puff"></div>';
  if (livery.deco) { const deco = document.createElement('span'); deco.className = 'deco'; deco.textContent = livery.deco; eng.append(deco); }
  trainEl.append(eng);
}
const carAt = i => trainEl.children[i];
const carIndex = el => [...trainEl.children].indexOf(el);

function setCar(i, label) {
  const car = carAt(i);
  car.classList.remove('blank', 'swap');
  if (livery.ink) car.style.color = livery.ink;
  car.style.setProperty('--w', carWidth(label));
  car.firstChild.textContent = show(label);
  car.setAttribute('aria-label', 'Train car ' + label);
  void car.offsetWidth; car.classList.add('swap');
}
function wiggle(el) { el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); }
function hintCar(i) { carAt(i)?.classList.add('hint'); }
function clearHint() { trainEl.querySelectorAll('.hint').forEach(c => c.classList.remove('hint')); }

function setSign(emoji, cars, { highlight = -1, done = false, speak = null } = {}) {
  signEl.querySelector('.pic').textContent = emoji;
  const word = signEl.querySelector('.word');
  word.textContent = '';
  cars.forEach((label, i) => {
    const span = document.createElement('span');
    span.textContent = show(label);
    if (i === highlight) span.className = 'new';
    word.append(span);
  });
  word.className = 'word' + (kind === 'sentence' && mode !== 'yard' ? ' sentence' : '');
  signEl.classList.toggle('done', done);
  signEl.classList.remove('pop'); void signEl.offsetWidth; signEl.classList.add('pop');
  signText = speak ?? cars.join(kind === 'sentence' ? ' ' : '');
}
const signStep = (step, opts) => setSign(step.emoji, step.cars, { speak: step.text, ...opts });

async function arrive(my, labels, emptyMark) {
  buildTrain(labels, emptyMark);
  trainEl.className = 'off-left'; void trainEl.offsetWidth;
  trainEl.className = 'moving';
  sfx.toot();
  await wait(1700);
  if (alive(my)) trainEl.className = '';
}
async function depart(my) {
  clearHint();
  trainEl.className = 'moving off-right';
  await wait(1900);
}

function confetti() {
  const bits = ['⭐', '🎉', '🚂', '💛', '🎈'];
  for (let i = 0; i < 22; i++) {
    const s = document.createElement('span');
    s.className = 'confetti'; s.textContent = bits[i % bits.length];
    s.style.left = Math.random() * 96 + '%';
    s.style.animationDelay = Math.random() * .6 + 's';
    app.append(s);
    setTimeout(() => s.remove(), 3200);
  }
}

// ---------- saving progress ----------
// Finished words wait in a small queue on the device if the network is down, and are sent later.
let queue = store.get('wt.queue', []);
async function postProgress(body) {
  const res = await fetch('/api/progress', {
    method: 'POST', credentials: 'same-origin', keepalive: true,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (res.status >= 500) throw new Error('server');
  return res.json().catch(() => null);
}
async function flushQueue() {
  while (queue.length) { await postProgress(queue[0]); queue.shift(); store.set('wt.queue', queue); }
}
async function report(swap) {
  if (G.trial) return null;
  const body = { kid: G.kid.id, mode, trainKey: G.trains[trainIdx].key, ...swap };
  if (body.mode !== 'math') wordMade();
  try { await flushQueue(); return await postProgress(body); }
  catch { queue.push(body); queue = queue.slice(-200); store.set('wt.queue', queue); return null; }
}

// Counts a word toward the next engine, and announces an engine the moment it unlocks.
function wordMade() {
  words++;
  const earned = LIVERIES.filter((l, n) => n > 0 && tiers[n - 1] === words);
  if (!earned.length) return;
  const toast = $('toast');
  toast.textContent = `🎉 New engine: ${earned.map(l => `${l.name} ${l.deco || ''}`).join(', ')}`;
  toast.hidden = false;
  confetti(); setTimeout(() => sfx.win(), 300);
  setTimeout(() => { toast.hidden = true; }, 4000);
}

// A whole train is done: star, party, and on to the train the server chose (or simply the next one).
async function finishTrain(my, saved) {
  stars++; renderStars();
  confetti(); sfx.toot(); say('All aboard!');
  await wait(900);
  if (!alive(my)) return;
  await depart(my);
  if (!alive(my)) return;
  const result = await saved;
  const at = G.trains.findIndex(t => t.key === result?.nextTrain);
  trainIdx = at >= 0 ? at : (trainIdx + 1) % G.trains.length;
  PLAY[mode]();
}

// ---------- game: swap one car ----------
async function playSwap() {
  const my = begin('swap');
  loadTrain();
  signStep(steps[0]);
  await arrive(my, steps[0].cars);
  if (!alive(my)) return;
  say(steps[0].text.toLowerCase());
  await wait(1100);
  for (let s = 0; s < steps.length - 1 && alive(my); s++) {
    const from = steps[s], to = steps[s + 1];
    const d = from.cars.findIndex((c, i) => c !== to.cars[i]);
    let wrongTaps = 0, hinted = false, traceMs = null;
    signStep(to);
    say('Make ' + to.text.toLowerCase());
    let helped = false;
    const hint = () => { if (!helped) { helped = true; hintCar(d); signStep(to, { highlight: d }); } };
    while (traceMs === null) {
      const timer = helped ? 0 : setTimeout(() => { if (alive(my)) { hinted = true; hint(); } }, hintDelay());
      const i = await waitFor('car', { timer, expect: d });
      if (!alive(my) || i === null) return;
      if (i !== d) { wiggle(carAt(i)); sfx.boop(); wrongTaps++; if (wrongTaps >= wrongTapsForHint()) hint(); continue; }
      clearHint();
      traceMs = await trace(to.cars[d]);
      if (!alive(my)) return;
    }
    setCar(d, to.cars[d]);
    noteHint(helped);
    const trainDone = s === steps.length - 2;
    const saved = report({ from: from.text, to: to.text, letter: to.cars[d], wrongTaps, hinted, traceMs, trainDone });
    signStep(to, { done: true });
    sfx.win();
    await wait(500);
    if (!alive(my)) return;
    // With letter sounds on, say the new sound and then the whole word.
    if (kind === 'word' && G.kid.speak !== 'names') await playSound(to.cars[d].toLowerCase());
    say(to.text.toLowerCase());
    await wait(1700);
    if (!alive(my)) return;
    if (trainDone) return finishTrain(my, saved);
    await mathBreak(my, to, s + 1, steps.length - 1);
  }
}

// Hints get slower each time one is used, and quicker again after a word made without help,
// so waiting for the flash stops being the fastest way through.
const HINT_SECONDS = [9, 15, 25, 40, 60];
let hintLevel = 0;
const adaptiveHints = () => G.kid.hints !== 'quick';
const hintDelay = () => HINT_SECONDS[adaptiveHints() ? hintLevel : 0] * 1000;
const wrongTapsForHint = () => adaptiveHints() ? Math.min(3, 1 + hintLevel) : 1;
function noteHint(used) {
  hintLevel = used ? Math.min(HINT_SECONDS.length - 1, hintLevel + 1) : Math.max(0, hintLevel - 1);
  store.set('wt.hint.' + G.kid.id, hintLevel);
}

// ---------- math breaks between words ----------
// Quick, easy questions about the word just made. They only ever come between words, never in the middle of one.
const MATH_EVERY = { some: 3, lots: 2 };
const OTHER_WORDS = ['I', 'GO', 'TRAIN', 'ROCKET', 'BANANA', 'ELEPHANT'];
let sinceMath = 0;
function mathQuestions(step, made, total) {
  const word = step.text, letters = word.replace(/ /g, '').length, spoken = word.toLowerCase();
  const qs = [];
  if (kind === 'sentence') qs.push({ ask: 'How many words?', say: 'How many words are on the train?', answer: step.cars.length });
  else if (step.cars.length !== letters) qs.push({ ask: 'How many cars?', say: 'How many cars are on the train?', answer: step.cars.length });
  else qs.push({ ask: 'How many letters?', say: `How many letters are in ${spoken}?`, answer: letters });
  if (kind === 'word') {
    qs.push({ ask: 'How many vowels? A E I O U', say: `How many vowels are in ${spoken}? The vowels are A, E, I, O, U.`,
      answer: [...word].filter(ch => 'AEIOU'.includes(ch)).length });
    const other = pick(OTHER_WORDS.filter(w => w.length !== letters));
    qs.push({ ask: 'Which word is longer?', say: `Which word is longer: ${spoken}, or ${other.toLowerCase()}?`,
      answer: other.length > letters ? other : word, choices: shuffle([word, other]) });
  }
  if (total - made >= 1 && total <= 10)
    qs.push({ ask: `You made ${made}. The train needs ${total}. How many more?`,
      say: `You made ${made}. The train needs ${total}. How many more?`, answer: total - made });
  const n = 1 + Math.floor(Math.random() * 5);
  qs.push({ pic: step.emoji.repeat(n), ask: 'How many?', say: 'How many pictures can you count?', answer: n });
  return qs;
}
function numberChoices(answer) {
  const near = shuffle([answer - 2, answer - 1, answer + 1, answer + 2].filter(n => n >= 0)).slice(0, 2);
  return [answer, ...near].sort((a, b) => a - b);
}
function setQuestion(pic, text) {
  signEl.querySelector('.pic').textContent = pic;
  const word = signEl.querySelector('.word');
  word.textContent = text;
  word.className = 'word question';
  signEl.classList.remove('done', 'pop'); void signEl.offsetWidth; signEl.classList.add('pop');
  signText = text;
}
async function mathBreak(my, step, made, total) {
  const every = MATH_EVERY[G.kid.math];
  if (!every || !alive(my) || ++sinceMath < every) return;
  sinceMath = 0;
  // He rolls the dice himself to start the bonus round.
  const box = $('choices');
  box.textContent = '';
  const die = document.createElement('button');
  die.className = 'choice dice'; die.textContent = '🎲'; die.setAttribute('aria-label', 'Roll the dice');
  box.append(die); box.hidden = false;
  setQuestion('⭐', 'Bonus round! Roll the dice.');
  say('Bonus round! Roll the dice.');
  if (await waitFor('dice', { expect: 'dice' }) === null || !alive(my)) return;
  die.classList.add('rolling'); sfx.tick(4); sfx.tick(10);
  await wait(700);
  if (!alive(my)) return;
  const q = pick(mathQuestions(step, made, total));
  const answer = String(q.answer);
  setQuestion(q.pic || '🔢', q.ask);
  say(q.say);
  showChoices(q.choices || numberChoices(q.answer).map(String));
  let wrongTaps = 0;
  for (;;) {
    const choice = await waitFor('choice', { expect: answer });
    if (!alive(my) || choice === null) return;
    if (choice.label === answer) break;
    wiggle(choice.el); sfx.boop(); wrongTaps++;
    if (wrongTaps >= 2) box.querySelector(`[data-label="${answer}"]`)?.classList.add('right');
  }
  box.hidden = true;
  report({ mode: 'math', from: step.text, to: step.text, letter: '', wrongTaps });
  sfx.win();
  say('Yes! ' + answer.toLowerCase());
  await wait(1600);
}

// ---------- game: build the train ----------
async function playBuild() {
  const my = begin('build');
  loadTrain();
  const todo = steps.slice(0, 5);
  for (let s = 0; s < todo.length && alive(my); s++) {
    const step = todo[s];
    let order = shuffle(step.cars);
    for (let n = 0; n < 8 && order.join('|') === step.cars.join('|'); n++) order = shuffle(step.cars);
    signStep(step);
    if (s === 0) await arrive(my, order); else buildTrain(order);
    if (!alive(my)) return;
    say('Build ' + step.text.toLowerCase());
    if (order.join('|') !== step.cars.join('|')) {
      const ok = await waitFor('build', { order, target: step.cars, selected: null, expect: step.cars });
      if (!alive(my) || !ok) return;
    }
    const trainDone = s === todo.length - 1;
    const saved = report({ from: step.text, to: step.text, letter: '', trainDone });
    signStep(step, { done: true });
    sfx.win();
    await wait(500);
    if (!alive(my)) return;
    say(step.text.toLowerCase());
    await wait(1700);
    if (!alive(my)) return;
    if (trainDone) return finishTrain(my, saved);
    await mathBreak(my, step, s + 1, todo.length);
  }
}
function swapCars(i, j) {
  const p = pending;
  [p.order[i], p.order[j]] = [p.order[j], p.order[i]];
  buildTrain(p.order);
  sfx.tick(8);
  p.selected = null;
  if (p.order.join('|') === p.target.join('|')) p.resolve(true);
}
function buildTap(i) {
  const p = pending;
  if (p.selected === null) { p.selected = i; carAt(i).classList.add('selected'); sfx.tick(); }
  else if (p.selected === i) { p.selected = null; carAt(i).classList.remove('selected'); }
  else swapCars(p.selected, i);
}

// ---------- game: the missing car ----------
function distractors(label) {
  const pool = kind === 'sentence'
    ? [...new Set([...steps.flatMap(s => s.cars), 'THE', 'A', 'BIG', 'RED', 'CAN'])]
    : label.length === 2 ? ['SH', 'CH', 'TH', 'S', 'T', 'C'] : [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  return shuffle(pool.filter(x => x !== label)).slice(0, 2);
}
async function playMissing() {
  const my = begin('missing');
  loadTrain();
  const todo = steps.slice(0, 6);
  for (let s = 0; s < todo.length && alive(my); s++) {
    const step = todo[s];
    const gap = Math.floor(Math.random() * step.cars.length);
    const label = step.cars[gap];
    const shown = step.cars.map((c, i) => i === gap ? '' : c);
    signStep(step);
    if (s === 0) await arrive(my, shown); else buildTrain(shown);
    if (!alive(my)) return;
    say(step.text.toLowerCase());
    let wrongTaps = 0, traceMs = null;
    hintCar(gap);
    showChoices(shuffle([label, ...distractors(label)]));
    while (traceMs === null) {
      $('choices').hidden = false;
      const choice = await waitFor('choice', { expect: label });
      if (!alive(my) || choice === null) return;
      if (choice.label !== label) { wiggle(choice.el); sfx.boop(); wrongTaps++; continue; }
      $('choices').hidden = true;
      traceMs = await trace(label);
      if (!alive(my)) return;
    }
    clearHint();
    setCar(gap, label);
    const trainDone = s === todo.length - 1;
    const saved = report({ from: step.text, to: step.text, letter: label, wrongTaps, traceMs, trainDone });
    signStep(step, { done: true });
    sfx.win();
    await wait(500);
    if (!alive(my)) return;
    say(step.text.toLowerCase());
    await wait(1700);
    if (!alive(my)) return;
    if (trainDone) return finishTrain(my, saved);
    await mathBreak(my, step, s + 1, todo.length);
  }
}
function showChoices(labels) {
  const box = $('choices');
  box.textContent = '';
  labels.forEach(label => {
    const b = document.createElement('button');
    b.className = 'choice'; b.textContent = show(label); b.dataset.label = label;
    box.append(b);
  });
  box.hidden = false;
}
$('choices').addEventListener('click', e => {
  const el = e.target.closest('.choice');
  if (!el || !pending) return;
  audio();
  if (pending.what === 'choice') pending.resolve({ label: el.dataset.label, el });
  else if (pending.what === 'dice' && el.classList.contains('dice')) pending.resolve(true);
});

// ---------- game: the train yard (free play) ----------
let yard = [];
function yardSign() {
  setSign('🎨', yard.map(l => l || '·'), { speak: yard.every(Boolean) ? yard.join('').toLowerCase() : yard.filter(Boolean).join(' ') });
}
async function playYard() {
  const my = begin('yard');
  kind = 'word';
  lower = G.kid.letterCase === 'lower';
  yard = ['', '', ''];
  yardSign();
  await arrive(my, yard, '+');
  if (!alive(my)) return;
  say('Make your own train');
  while (alive(my)) {
    const i = await waitFor('car');
    if (!alive(my) || i === null) return;
    const letter = await pickLetter();
    if (!alive(my)) return;
    if (!letter) continue;
    const ms = await trace(letter);
    if (!alive(my)) return;
    if (ms === null) continue;
    yard[i] = letter;
    setCar(i, letter);
    yardSign();
    sfx.win();
    await wait(400);
    if (alive(my) && yard.every(Boolean)) say(yard.join('').toLowerCase());
  }
}
$('addCar').addEventListener('click', () => {
  if (mode !== 'yard' || yard.length >= 6 || pending?.what !== 'car') return;
  yard.push('');
  buildTrain(yard, '+');
  yardSign();
});
function pickLetter() {
  const grid = $('letters');
  grid.textContent = '';
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const b = document.createElement('button');
    b.className = 'choice small'; b.textContent = show(ch); b.dataset.label = ch;
    grid.append(b);
  }
  $('picker').hidden = false;
  return waitFor('letter').then(v => { $('picker').hidden = true; return v; });
}
$('letters').addEventListener('click', e => {
  const el = e.target.closest('.choice');
  if (el && pending?.what === 'letter') pending.resolve(el.dataset.label);
});
$('closePicker').addEventListener('click', () => pending?.what === 'letter' && pending.resolve(null));

// ---------- game: the train depot (find the word you hear) ----------
// Every word from the family's word trains, grouped by how many letters it has.
function depotWords() {
  const byLength = new Map();
  for (const train of G.trains) {
    if ((train.kind || 'word') !== 'word') continue;
    for (const [word, emoji] of train.words) {
      if (!byLength.has(word.length)) byLength.set(word.length, new Map());
      const seen = byLength.get(word.length);
      if (!seen.has(word) || seen.get(word) === '🚂') seen.set(word, emoji); // keep a real picture over the default one
    }
  }
  return new Map([...byLength].filter(([, words]) => words.size >= 3).sort((a, b) => a[0] - b[0]));
}
function miniTrain(word, slot) {
  const livery = LIVERIES[slot % LIVERIES.length];
  const el = document.createElement('button');
  el.className = 'minitrain';
  el.dataset.word = word;
  el.setAttribute('aria-label', 'Train ' + word);
  carsOf(word, 'word').forEach((label, i) => {
    const car = document.createElement('span');
    car.className = 'mcar'; car.textContent = show(label);
    car.style.setProperty('--c', livery.cars[i % livery.cars.length]);
    car.style.setProperty('--w', carWidth(label));
    if (livery.ink) car.style.color = livery.ink;
    el.append(car);
  });
  const eng = document.createElement('span');
  eng.className = 'mengine'; eng.innerHTML = engineSvg();
  eng.style.setProperty('--eng', livery.eng); eng.style.setProperty('--eng-dark', livery.dark);
  el.append(eng);
  return el;
}
async function playDepot(wanted) {
  const my = begin('depot');
  kind = 'word';
  lower = G.kid.letterCase === 'lower' || (G.kid.letterCase === 'both' && Math.random() < .5);
  const groups = depotWords();
  if (!groups.size) { goHome(); return; }
  const len = groups.has(wanted) ? wanted : groups.has(store.get('wt.depot', 0)) ? store.get('wt.depot', 0) : [...groups.keys()][0];
  store.set('wt.depot', len);
  const pictures = groups.get(len);
  // Letter-count tabs: each one is its own yard.
  const tabs = $('lenTabs');
  tabs.textContent = '';
  if (groups.size > 1) for (const n of groups.keys()) {
    const b = document.createElement('button');
    b.textContent = `${n} letters`; b.setAttribute('aria-pressed', n === len);
    b.addEventListener('click', () => { if (n !== len) playDepot(n); });
    tabs.append(b);
  }
  // Fill up to six sidings. Words from the same train go in together, so look-alikes share the yard.
  const pool = shuffle(G.trains.filter(t => (t.kind || 'word') === 'word')).flatMap(t => t.words.map(w => w[0]))
    .filter((w, i, all) => w.length === len && all.indexOf(w) === i);
  const parked = pool.splice(0, Math.min(6, pool.length));
  const tracks = $('tracks');
  tracks.textContent = '';
  $('sidings').style.setProperty('--len', len);
  shuffle(parked.map((w, i) => i)).forEach(i => {
    const siding = document.createElement('div');
    siding.className = 'siding'; siding.dataset.slot = i;
    siding.append(miniTrain(parked[i], i));
    tracks.append(siding);
  });
  $('sidings').hidden = false;
  sfx.toot();
  await wait(900);
  let last = null, found = 0;
  while (alive(my)) {
    const target = pick(parked.filter(w => w !== last));
    last = target;
    setQuestion(pictures.get(target), 'Find it!');
    signText = 'Find ' + target;
    say('Find ' + target.toLowerCase());
    let wrongTaps = 0;
    for (;;) {
      const el = await waitFor('siding', { expect: target });
      if (!alive(my) || el === null) return;
      if (el.dataset.word === target) break;
      wiggle(el); sfx.boop(); wrongTaps++;
      // Help arrives in steps: first the word to match, then the train itself lights up.
      if (wrongTaps === 2) { setSign(pictures.get(target), carsOf(target, 'word'), { speak: 'Find ' + target }); say('Find ' + target.toLowerCase()); }
      if (wrongTaps >= 4) tracks.querySelector(`[data-word="${target}"]`)?.classList.add('glow');
    }
    const train = tracks.querySelector(`[data-word="${target}"]`);
    const slot = parked.indexOf(target);
    report({ from: target, to: target, letter: '', wrongTaps, trainKey: 'depot:' + len });
    setSign(pictures.get(target), carsOf(target, 'word'), { done: true, speak: target });
    sfx.toot();
    train.classList.remove('glow'); train.classList.add('leaving');
    if (++found % 5 === 0) confetti();
    await wait(700);
    if (!alive(my)) return;
    say(target.toLowerCase());
    await wait(1100);
    if (!alive(my)) return;
    // A new train rolls onto the empty siding (or the same word comes back if the yard has no more).
    if (pool.length) { pool.push(target); parked[slot] = pool.shift(); }
    train.replaceWith(miniTrain(parked[slot], slot));
  }
}
$('tracks').addEventListener('click', e => {
  const el = e.target.closest('.minitrain');
  if (el && pending?.what === 'siding' && !el.classList.contains('leaving')) { audio(); pending.resolve(el); }
});

const PLAY = { swap: playSwap, build: playBuild, missing: playMissing, yard: playYard, depot: playDepot };

// Starts a game: leaves whatever was running and sets up the corner buttons.
function begin(newMode) {
  run++;
  if (pending) pending.resolve(null);
  mode = newMode;
  closeTrace();
  for (const id of ['choices', 'picker', 'depot', 'railway', 'start', 'sidings']) $(id).hidden = true;
  app.classList.toggle('depot-mode', mode === 'depot');
  $('addCar').hidden = mode !== 'yard';
  $('skip').hidden = mode === 'yard' || mode === 'depot';
  $('home').hidden = false;
  clearHint();
  return run;
}
function goHome() {
  run++;
  if (pending) pending.resolve(null);
  mode = null;
  closeTrace();
  try { speechSynthesis.cancel(); } catch {}
  for (const id of ['choices', 'picker', 'depot', 'railway', 'sidings']) $(id).hidden = true;
  app.classList.remove('depot-mode');
  $('home').hidden = $('addCar').hidden = true;
  renderHome();
  $('start').hidden = false;
}

// ---------- taps and drags on the train ----------
let drag = null, justDragged = false;
trainEl.addEventListener('click', e => {
  const car = e.target.closest('.car');
  if (!car || justDragged || !pending) return;
  audio();
  if (pending.what === 'car') pending.resolve(carIndex(car));
  else if (pending.what === 'build') buildTap(carIndex(car));
});
// In the build game a car can also be dragged onto another car to swap them.
trainEl.addEventListener('pointerdown', e => {
  const car = e.target.closest('.car');
  if (!car || pending?.what !== 'build') return;
  drag = { car, x: e.clientX, y: e.clientY, moved: false };
  try { car.setPointerCapture(e.pointerId); } catch {}
});
trainEl.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 10) drag.moved = true;
  if (drag.moved) { drag.car.style.transform = `translate(${dx}px, ${dy}px)`; drag.car.style.zIndex = 3; }
});
const endDrag = e => {
  if (!drag) return;
  const { car, moved } = drag;
  drag = null;
  car.style.transform = car.style.zIndex = '';
  if (!moved || pending?.what !== 'build') return;
  justDragged = true; setTimeout(() => { justDragged = false; }, 60);
  car.style.pointerEvents = 'none';
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.car');
  car.style.pointerEvents = '';
  if (over && over !== car) swapCars(carIndex(car), carIndex(over));
};
trainEl.addEventListener('pointerup', endDrag);
trainEl.addEventListener('pointercancel', endDrag);

// ---------- tracing ----------
const pad = $('pad');
let tr = null; // the tracing board's state while it is open

function traceTolerance() {
  const level = G.kid.traceLevel === 'auto' ? (stars < 5 ? 'easy' : stars < 15 ? 'medium' : 'strict') : G.kid.traceLevel;
  return TOLERANCE[level] || TOLERANCE.easy;
}

// Opens the tracing board for a letter, a letter pair or a whole word, one letter at a time.
// Resolves with the time taken in ms, or null if the board was closed.
function trace(label) {
  return new Promise(resolve => {
    const letters = [...show(label)].filter(ch => LETTERS[ch]);
    tr = { label, letters, at: 0, tol: traceTolerance(), opened: performance.now(), resolve, down: false, last: null, raf: 0 };
    $('trace').hidden = false;
    startLetter();
    speakCar(label);
    tr.raf = requestAnimationFrame(animateGhost);
  });
}
function startLetter() {
  const ch = tr.letters[tr.at];
  pad.textContent = ''; pad.classList.remove('done');
  const title = $('traceTitle');
  title.textContent = 'Trace ';
  tr.letters.forEach((l, i) => {
    const span = document.createElement('span');
    span.textContent = l;
    span.className = i === tr.at ? 'now' : i < tr.at ? 'did' : '';
    title.append(span);
  });
  // Faint writing lines so tall letters and tails sit in the right place.
  const lines = ch === ch.toUpperCase() ? [10, 110] : [45, 95];
  lines.forEach(y => pad.append(svgEl('line', { x1: -10, x2: 110, y1: y, y2: y, class: 'rule' })));
  const strokes = LETTERS[ch].map(d => {
    const guide = svgEl('path', { d, class: 'guide' });
    pad.append(guide);
    return { d, guide };
  });
  strokes.forEach(s => pad.append(svgEl('path', { d: s.d, class: 'ties' })));
  strokes.forEach(s => {
    const len = s.guide.getTotalLength();
    const count = Math.max(2, Math.ceil(len / STEP));
    s.len = len;
    s.pts = Array.from({ length: count + 1 }, (_, i) => s.guide.getPointAtLength(len * i / count));
    s.k = 0;
    s.fill = svgEl('path', { d: s.d, class: 'fill', 'stroke-dasharray': `${len} ${len + 40}`, 'stroke-dashoffset': len });
    s.fill.style.visibility = 'hidden';
    pad.append(s.fill);
  });
  const ink = svgEl('g');
  const ghost = svgEl('circle', { r: 3.2, class: 'ghost' });
  const dot = svgEl('circle', { r: 7.5, class: 'startdot' });
  const num = svgEl('text', { class: 'num' });
  const cursor = svgEl('circle', { r: 5, class: 'cursor' });
  cursor.style.display = 'none';
  pad.append(ink, ghost, dot, num, cursor);
  Object.assign(tr, { strokes, si: 0, ink, ghost, dot, num, cursor, line: null, last: null, down: false, letterDone: false, t0: performance.now() });
  placeMarkers();
}
function placeMarkers() {
  const s = tr.strokes[tr.si];
  if (!s) { tr.dot.style.display = tr.num.style.display = tr.ghost.style.display = tr.cursor.style.display = 'none'; return; }
  const started = s.k > 0;
  const p = s.pts[0];
  tr.dot.setAttribute('cx', p.x); tr.dot.setAttribute('cy', p.y);
  tr.num.setAttribute('x', p.x); tr.num.setAttribute('y', p.y); tr.num.textContent = tr.si + 1;
  tr.dot.style.display = tr.num.style.display = started ? 'none' : '';
  const c = s.pts[Math.min(s.k, s.pts.length - 1)];
  tr.cursor.setAttribute('cx', c.x); tr.cursor.setAttribute('cy', c.y);
  tr.cursor.style.display = started ? '' : 'none';
}
// A little white dot runs ahead along the track to show which way to go.
function animateGhost(now) {
  if (!tr) return;
  const s = tr.strokes[tr.si];
  if (s && !tr.down && s.len > 6) {
    const base = s.len * Math.max(0, s.k - 1) / (s.pts.length - 1);
    const p = s.guide.getPointAtLength(base + Math.min(45, s.len - base) * (((now - tr.t0) % 1300) / 1300));
    tr.ghost.setAttribute('cx', p.x); tr.ghost.setAttribute('cy', p.y);
    tr.ghost.style.display = '';
  } else tr.ghost.style.display = 'none';
  tr.raf = requestAnimationFrame(animateGhost);
}
function padPoint(e) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(pad.getScreenCTM().inverse());
}
function advance(p) {
  let s = tr.strokes[tr.si];
  let moved = false;
  while (s && Math.hypot(p.x - s.pts[s.k].x, p.y - s.pts[s.k].y) < tr.tol) {
    s.k++; moved = true;
    if (s.k >= s.pts.length) {
      s.fill.setAttribute('stroke-dashoffset', 0); s.fill.style.visibility = '';
      tr.si++; s = tr.strokes[tr.si];
      if (s) sfx.stroke();
      break; // the next stroke starts on the next move
    }
  }
  if (!moved) return;
  const cur = tr.strokes[tr.si];
  if (cur && cur.k > 0) {
    cur.fill.style.visibility = '';
    cur.fill.setAttribute('stroke-dashoffset', cur.len * (1 - (cur.k - 1) / (cur.pts.length - 1)));
    if (cur.k % 4 === 0) sfx.tick(cur.k);
  }
  placeMarkers();
  if (tr.si >= tr.strokes.length) letterTraced();
}
function moveTo(p) {
  // Walk from the last point in small steps so fast swipes do not skip checkpoints.
  const a = tr.last || p;
  const n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / 3));
  for (let i = 1; i <= n && tr && !tr.letterDone; i++) {
    advance({ x: a.x + (p.x - a.x) * i / n, y: a.y + (p.y - a.y) * i / n });
  }
  if (tr) tr.last = p;
}
pad.addEventListener('pointerdown', e => {
  if (!tr || tr.letterDone) return;
  e.preventDefault(); audio();
  try { pad.setPointerCapture(e.pointerId); } catch {}
  tr.down = true;
  const p = padPoint(e);
  tr.last = null;
  tr.line = svgEl('polyline', { class: 'ink', points: `${p.x.toFixed(1)},${p.y.toFixed(1)}` });
  tr.ink.append(tr.line);
  moveTo(p);
});
pad.addEventListener('pointermove', e => {
  if (!tr || !tr.down || tr.letterDone) return;
  e.preventDefault();
  const p = padPoint(e);
  tr.line.setAttribute('points', tr.line.getAttribute('points') + ` ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  moveTo(p);
});
const lift = () => { if (tr) { tr.down = false; tr.last = null; } };
pad.addEventListener('pointerup', lift);
pad.addEventListener('pointercancel', lift);

async function letterTraced() {
  const session = tr;
  tr.letterDone = true;
  pad.classList.add('done');
  sfx.stroke();
  const last = tr.at === tr.letters.length - 1;
  await wait(last ? 650 : 450);
  if (tr !== session) return;
  if (!last) { tr.at++; return startLetter(); }
  const ms = performance.now() - tr.opened;
  closeTrace(ms);
}
function closeTrace(result = null) {
  if (!tr) return;
  cancelAnimationFrame(tr.raf);
  const { resolve } = tr;
  tr = null;
  $('trace').hidden = true;
  resolve(result);
}
$('closeTrace').addEventListener('click', () => closeTrace(null));
$('hear').addEventListener('click', () => tr && speakCar(tr.label));

// ---------- home screen, engines and railway ----------
const unlockedAt = n => n === 0 ? 0 : tiers[n - 1];
const isUnlocked = n => G.trial || words >= unlockedAt(n);   // a parent's trial can try every engine
function applyLivery(id) {
  const n = LIVERIES.findIndex(l => l.id === id);
  livery = n >= 0 && isUnlocked(n) ? LIVERIES[n] : LIVERIES[0];
  app.style.setProperty('--eng', livery.eng);
  app.style.setProperty('--eng-dark', livery.dark);
  app.style.setProperty('--puff', livery.puff || '#fff');
  app.classList.toggle('sparkle', !!livery.sparkle);
  G.kid.livery = livery.id;
}
const bar = (have, need) => `<span class="bar"><i style="width:${Math.min(100, Math.round(100 * have / need))}%"></i></span>`;
function renderHome() {
  $('title').textContent = document.title = G.kid.name + "'s Word Train";
  $('homeStars').textContent = stars ? `⭐ ${stars}` : '';
  $('homeEngine').innerHTML = engineSvg();
  // Progress toward the next engine he has not earned yet.
  const next = LIVERIES.findIndex((l, n) => !isUnlocked(n));
  $('nextUnlock').hidden = next < 0;
  if (next >= 0) $('nextUnlock').innerHTML = `<span>🔒 ${LIVERIES[next].name} ${LIVERIES[next].deco || ''}: ${words} of ${unlockedAt(next)} words</span>${bar(words, unlockedAt(next))}`;
}
function openDepot() {
  const list = $('liveries');
  list.textContent = '';
  LIVERIES.forEach((l, n) => {
    const locked = !isUnlocked(n), need = unlockedAt(n);
    const b = document.createElement('button');
    b.className = 'livery' + (l.id === G.kid.livery ? ' on' : '') + (locked ? ' locked' : '') + (l.sparkle ? ' sparkle' : '');
    b.style.setProperty('--eng', l.eng); b.style.setProperty('--eng-dark', l.dark);
    b.disabled = locked;
    b.dataset.engine = l.id;
    b.innerHTML = engineSvg() + `<span class="cars">${l.cars.slice(0, 3).map(c => `<i style="background:${c}"></i>`).join('')}</span>
      <b>${l.name} ${l.deco || ''}</b>` + (locked ? `${bar(words, need)}<span>🔒 ${words} of ${need} words</span>`
        : `<span>${l.id === G.kid.livery ? 'Yours' : 'Tap to drive'}</span>`);
    b.addEventListener('click', () => {
      applyLivery(l.id); sfx.toot(); renderHome(); openDepot();
      if (!mode) buildTrain(steps[0].cars); // repaint the parked train in the new colours
      if (!G.trial) fetch('/api/style', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kid: G.kid.id, livery: l.id }) }).catch(() => {});
    });
    list.append(b);
  });
  $('depot').hidden = false;
}
function openRailway() {
  const line = $('line');
  line.textContent = '';
  for (let i = 0; i < stars; i++) {
    const s = document.createElement('span');
    s.className = 'stop'; s.textContent = SCENERY[i % SCENERY.length];
    line.append(s);
  }
  const eng = document.createElement('span');
  eng.className = 'stop engine-stop'; eng.innerHTML = engineSvg();
  line.append(eng);
  $('railwayTitle').textContent = stars ? `My railway: ${stars} stop${stars === 1 ? '' : 's'}` : 'My railway';
  $('railwayHint').textContent = stars ? 'Every train you finish adds a new stop.' : 'Finish a train to build your first stop.';
  $('railway').hidden = false;
  line.parentElement.scrollLeft = line.parentElement.scrollWidth;
}
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { $(b.dataset.close).hidden = true; }));
$('openDepot').addEventListener('click', () => { audio(); openDepot(); });
$('openRailway').addEventListener('click', () => { audio(); openRailway(); });
document.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => {
  audio(); say(' ');
  PLAY[b.dataset.play]();
}));
$('home').addEventListener('click', goHome);
$('skip').addEventListener('click', async () => {
  if (!mode || mode === 'yard' || mode === 'depot') return;
  const next = PLAY[mode];
  const my = begin(mode);
  await depart(my);
  if (!alive(my)) return;
  trainIdx = (trainIdx + 1) % G.trains.length;
  next();
});
signEl.addEventListener('click', () => { audio(); if (signText) say(signText.toLowerCase()); });

// Stop iPad Safari from zooming or scrolling the page during play.
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());

// ---------- start-up: who is playing, and which trains ----------
async function boot() {
  const params = new URLSearchParams(location.search);
  const asKid = params.get('kid');
  const cacheKey = 'wt.game.' + (asKid || 'me');
  let data;
  try {
    const res = await fetch('/api/game' + (asKid ? '?kid=' + encodeURIComponent(asKid) : ''), { credentials: 'same-origin' });
    if (res.status === 401) return location.replace('/login.html');
    if (!res.ok) return location.replace('/parents.html');
    data = await res.json();
    store.set(cacheKey, data);
  } catch {
    // No connection: carry on with the trains saved from last time, if there are any.
    data = store.get(cacheKey, null);
    if (!data) { $('startMsg').textContent = 'The train cannot reach the station. Check the internet, then reload.'; return; }
  }
  Object.assign(G, { kid: data.kid, trains: data.trains, canExit: data.canExit });
  // Only a signed-in parent can use trial mode; a kid's device always saves.
  G.trial = data.canExit && params.has('trial');
  stars = G.trial ? 0 : data.kid.stars;
  trainIdx = G.trial ? 0 : Math.max(0, G.trains.findIndex(t => t.key === data.kid.nextTrain));
  words = G.trial ? 0 : data.kid.words || 0;
  tiers = data.kid.unlockTiers || [5, 10, 15, 20, 25, 35, 50];
  $('trialTag').hidden = !G.trial;
  $('exit').hidden = !data.canExit;
  $('parentsLink').hidden = data.canExit;
  hintLevel = Math.min(HINT_SECONDS.length - 1, store.get('wt.hint.' + data.kid.id, 0) | 0);
  applyLivery(data.kid.livery);
  renderStars();
  renderHome();
  // A parked train behind the start screen so the scene is never empty.
  loadTrain();
  signStep(steps[0]);
  buildTrain(steps[0].cars);
  trainEl.className = '';
  $('startMsg').hidden = true;
  $('menu').hidden = false;
  flushQueue().catch(() => {});
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

// Lets an automated check see what the game is waiting for.
window.__wordTrain = {
  get trace() { return tr; },
  get state() { return { mode, trainIdx, stars, words, livery: livery.id, waiting: pending?.what || null, expect: pending?.expect, hintLevel, hintDelay: G.kid ? hintDelay() : null, order: pending?.order, tracing: !!tr }; },
};
