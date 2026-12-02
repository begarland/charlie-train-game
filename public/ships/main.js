// Puzzle Ships: reading-comprehension and logic puzzles at sea.
// Reading puzzles show a sentence on the note and do NOT read it aloud unless the note is tapped
// (or the parent chose "always read aloud"), so the kid has to read it. Logic puzzles are spoken.
// Five right answers finish a voyage ("Land ho!"). Each sea (see lib/ships.js) makes every game harder.
//
// A puzzle is a plain object:
//   { label, text, reading, say, stage, controls, solution, run(my) }
// run() plays the puzzle and resolves with the number of wrong tries (or null if play stopped).
// solution is the list of things to tap, in order, to solve it (used by the automated checks).
import { $, wait, shuffle, pick, rand, wiggle, confetti, lockGestures } from '/shared/core.js';
import { audio, sfx, say, hush, useCloudVoice } from '/shared/audio.js';
import { loadKid, createReporter, withQuery } from '/shared/session.js';

const VOYAGE = 5;   // right answers to reach land
const SEAS = ['Harbor', 'Bay', 'Open sea', 'Deep ocean'];
const COLORS = { red: '#e2483d', blue: '#3d7bea', green: '#2fb573', yellow: '#ffc94a' };
const COLOR_NAMES = Object.keys(COLORS);
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
const plural = (n, word) => `${NUM[n]} ${word}${n === 1 ? '' : word.endsWith('x') ? 'es' : 's'}`;

// ---------- drawing ----------
// A sailing ship: hull colour, one to three sails, and an optional flag.
function shipSvg({ hull = 'red', sails = 1, flag = null }) {
  const masts = [60, 34, 86].slice(0, sails);
  return `<svg viewBox="0 0 120 104" aria-hidden="true">
    ${masts.map((x, i) => `<path d="M${x} 72 V${i ? 26 : 14}" stroke="#2b2d42" stroke-width="4" stroke-linecap="round"/>
      <path d="M${x + 3} ${i ? 30 : 18} L${x + 3} 64 L${x + (i === 1 ? -24 : 26)} 64 Z" fill="#fff" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round" transform="${i === 1 ? `translate(${-6} 0)` : ''}"/>`).join('')}
    ${flag ? `<path d="M60 14 l20 -6 l-20 -6 z" fill="${COLORS[flag]}" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>` : ''}
    <path d="M8 72 H112 L96 98 H24 Z" fill="${COLORS[hull]}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
    <path d="M0 100 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/></svg>`;
}
const freighterSvg = () => `<svg viewBox="0 0 200 90" aria-hidden="true">
  <rect x="130" y="14" width="34" height="36" rx="4" fill="#f4f6fb" stroke="#2b2d42" stroke-width="4"/>
  <rect x="140" y="2" width="12" height="14" fill="#e2483d" stroke="#2b2d42" stroke-width="3"/>
  <path d="M6 48 H194 L176 86 H26 Z" fill="#3f4566" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <path d="M6 48 H194" stroke="#e2483d" stroke-width="7"/></svg>`;

// ---------- state ----------
const G = { kid: null, trial: false };
let ships = { level: 0, voyages: 0, voyagesHere: 0, voyagesToUnlock: 2, read: 'tap' };
let sea = 0, trip = 0, playing = false, game = null;
let run = 0, pending = null, noteText = '', heard = false, solution = [];
const app = $('app'), stage = $('stage');
const alive = my => my === run;
const reporter = createReporter();
const seaReached = () => G.trial ? SEAS.length - 1 : Math.min(ships.level, SEAS.length - 1);

// Waits for a tap on anything matching the selector. Resolves with the element, or null if play stopped.
function tap(selector) {
  return new Promise(resolve => { pending = { selector, resolve(v) { pending = null; resolve(v); } }; });
}
app.addEventListener('click', e => {
  if (!pending) return;
  const el = e.target.closest(pending.selector);
  if (el && !el.disabled) { audio(); pending.resolve(el); }
});

function setNote(text) {
  const note = $('note');
  note.textContent = text;
  note.classList.toggle('long', text.length > 46);
  note.classList.remove('pop'); void note.offsetWidth; note.classList.add('pop');
  noteText = text;
}
$('note').addEventListener('click', () => { audio(); if (noteText) { heard = true; say(noteText); } });

function renderRoute() {
  $('route').innerHTML = '⛵' + Array.from({ length: VOYAGE }, (_, i) => `<i class="${i < trip ? 'done' : ''}"></i>`).join('') + '🏝️';
}
function toast(text) {
  const el = $('toast');
  el.textContent = text; el.hidden = false;
  setTimeout(() => { el.hidden = true; }, 4000);
}
// A wrong try on a reading puzzle: nudge to read again; after two, read it aloud for them.
async function miss(q, wrong, el = stage) {
  sfx.boop(); wiggle(el);
  if (q.reading && wrong >= 2) { heard = true; await say(q.text); }
  else say(q.reading ? 'Not quite. Read it again.' : 'Not quite. Try again.');
}

// ---------- reading: Captain's orders ----------
// "Load two big red boxes." Tap the right boxes, then set sail.
function makeOrders(L) {
  const cols = shuffle(COLOR_NAMES), sized = L >= 2;
  const reqs = L >= 3
    ? [{ n: rand(1, 2), color: cols[0] }, { n: 1, color: cols[1], size: pick(['big', 'small']) }]
    : [{ n: L === 0 ? rand(1, 2) : rand(1, L === 1 ? 4 : 3), color: cols[0], size: L === 2 ? pick(['big', 'small']) : undefined }];
  const boxes = [];
  const add = (color, size, n) => { for (let i = 0; i < n; i++) boxes.push({ color, size: size || (sized ? pick(['big', 'small']) : 'small') }); };
  for (const r of reqs) add(r.color, r.size, r.n + (L >= 1 ? 1 : 0));                       // a spare, so the number matters
  for (const r of reqs) if (r.size) add(r.color, r.size === 'big' ? 'small' : 'big', 1);    // right colour, wrong size
  for (const c of cols.slice(reqs.length, reqs.length + 2)) add(c, null, rand(1, 2));       // other colours
  const list = shuffle(boxes);
  const fits = (b, r) => b.color === r.color && (!r.size || b.size === r.size);
  const text = `Load ${reqs.map(r => plural(r.n, `${r.size ? r.size + ' ' : ''}${r.color} box`)).join(' and ')}.`;
  const need = reqs.reduce((sum, r) => sum + r.n, 0);
  const check = chosen => chosen.length === need && reqs.every(r => chosen.filter(i => fits(list[i], r)).length === r.n);
  const q = { label: text, text, reading: true, say: "Read the captain's order. Load the boxes, then set sail.",
    stage: `<div class="dock">${list.map((b, i) => `<button class="crate ${b.size}" data-box="${i}" style="--c:${COLORS[b.color]}" aria-label="${b.size} ${b.color} box"></button>`).join('')}</div>`,
    controls: '<button class="go" data-go="1">⚓ Set sail</button>',
    solution: [...reqs.flatMap(r => list.map((b, i) => [b, i]).filter(([b]) => fits(b, r)).slice(0, r.n).map(([, i]) => `[data-box="${i}"]`)), '[data-go]'],
    async run(my) {
      for (let wrong = 0; ;) {
        const el = await tap('[data-box], [data-go]');
        if (!alive(my) || !el) return null;
        if (el.dataset.box !== undefined) { el.classList.toggle('on'); sfx.tick(); continue; }
        if (check([...stage.querySelectorAll('.crate.on')].map(b => Number(b.dataset.box)))) return wrong;
        await miss(q, ++wrong);
      }
    } };
  return q;
}

// A puzzle where exactly one thing on the stage is right: tap it.
function pickPuzzle(q, answer) {
  q.solution = [`[data-pick="${answer}"]`];
  q.run = async my => {
    for (let wrong = 0; ;) {
      const el = await tap('[data-pick]');
      if (!alive(my) || !el) return null;
      if (el.dataset.pick === String(answer)) { if (q.found) q.found(el); return wrong; }
      await miss(q, ++wrong, el);
      if (wrong >= 3) stage.querySelector(`[data-pick="${answer}"]`)?.classList.add('right');
    }
  };
  return q;
}

// ---------- reading: Which ship? ----------
// "The green ship has a flag and three sails." Find the one ship that matches every detail.
function makeWhich(L) {
  const count = L === 0 ? 3 : 4;
  for (let attempt = 0; attempt < 300; attempt++) {
    const fleet = Array.from({ length: count }, () => ({ hull: pick(COLOR_NAMES), sails: rand(1, 3), flag: Math.random() < .5 ? pick(COLOR_NAMES) : null }));
    const t = fleet[0], other = pick(COLOR_NAMES.filter(c => c !== t.hull));
    const tests = L === 0 ? [s => s.hull === t.hull]
      : L === 1 ? [s => s.hull === t.hull, s => s.sails === t.sails]
      : L === 2 ? [s => s.hull === t.hull, s => s.sails === t.sails, s => !!s.flag === !!t.flag]
      : [s => s.hull !== other, s => s.sails === t.sails, s => !!s.flag === !!t.flag];
    const passes = s => tests.filter(test => test(s)).length;
    const looks = fleet.map(s => `${s.hull}${s.sails}${s.flag}`);
    if (new Set(looks).size < count) continue;                                    // no twins
    if (fleet.filter(s => passes(s) === tests.length).length !== 1) continue;     // exactly one right answer
    if (L >= 1 && fleet.filter(s => passes(s) === tests.length - 1).length < 2) continue;   // and at least two near misses
    if (L === 3 && !fleet.some(s => s.hull === other)) continue;                  // the "not" has to rule something out
    const sails = plural(t.sails, 'sail'), flag = t.flag ? 'a flag' : 'no flag';
    const text = L === 0 ? `Find the ${t.hull} ship.`
      : L === 1 ? `The ${t.hull} ship has ${sails}.`
      : L === 2 ? `The ${t.hull} ship has ${flag} and ${sails}.`
      : `The ship is not ${other}. It has ${sails} and ${flag}.`;
    const order = shuffle(fleet.map((s, i) => i));
    return pickPuzzle({ label: text, text, reading: true, say: 'Read it. Then tap the right ship.',
      stage: `<div class="fleet">${order.map(i => `<button class="vessel" data-pick="${i}" aria-label="A ship">${shipSvg(fleet[i])}</button>`).join('')}</div>` }, 0);
  }
  return makeWhich(Math.max(0, L - 1));
}

// ---------- reading: Message in a bottle ----------
// "The treasure is between the rock and the hut." Tap the right spot on the beach.
const PLACES = [['palm tree', '🌴'], ['rock', '🪨'], ['hut', '🛖'], ['crab', '🦀'], ['shell', '🐚'], ['flower', '🌺'], ['boat', '🛶'], ['bird', '🦜']];
function makeBottle(L) {
  const spots = shuffle(PLACES).slice(0, 5);
  const at = L === 3 ? rand(1, 3) : rand(0, 4);
  const name = i => spots[i][0];
  const decoy = pick([0, 1, 2, 3, 4].filter(i => i !== at));
  const text = L === 0 ? `Dig by the ${name(at)}.`
    : L === 1 ? `The treasure is ${pick(['under', 'next to', 'behind'])} the ${name(at)}.`
    : L === 2 ? `It is not by the ${name(decoy)}. Look next to the ${name(at)}.`
    : `The treasure is between the ${name(at - 1)} and the ${name(at + 1)}.`;
  return pickPuzzle({ label: text, text, reading: true, say: 'Read the message. Then tap where to dig.',
    stage: `<div class="beach">${spots.map((s, i) => `<button class="spot" data-pick="${i}" aria-label="${s[0]}">${s[1]}</button>`).join('')}</div>`,
    found: el => { el.textContent = '💎'; } }, at);
}

// ---------- logic: Do not sink! ----------
// The ship can carry so much. Load boxes to fill it exactly; one too many and it sinks.
function makeCargo(L) {
  const limit = [rand(3, 5), rand(6, 10), rand(11, 20), rand(16, 30)][L];
  const parts = [];
  for (let left = limit, k = L === 0 ? 2 : rand(2, 3); k > 0; k--) {
    const part = k === 1 ? left : rand(1, Math.max(1, Math.min(left - (k - 1), Math.ceil(limit * .6))));
    parts.push(part); left -= part;
  }
  const extras = Array.from({ length: L >= 2 ? 3 : 2 }, () => rand(1, Math.max(2, Math.ceil(limit * .6))));
  const weights = shuffle([...parts, ...extras]);
  const used = new Set();
  const text = `This ship can carry ${limit}. Fill it up. Do not sink it!`;
  const q = { label: `carry ${limit}`, text, say: text,
    stage: `<div class="harbor"><div class="freighter" id="freighter">${freighterSvg()}</div><span class="gauge" id="gauge">0 / ${limit}</span>
      <div class="dock">${weights.map((w, i) => `<button class="crate num" data-box="${i}" aria-label="A box that weighs ${w}">${w}</button>`).join('')}</div></div>`,
    solution: parts.map(p => { const i = weights.findIndex((w, j) => w === p && !used.has(j)); used.add(i); return `[data-box="${i}"]`; }),
    async run(my) {
      for (let wrong = 0; ;) {
        const el = await tap('[data-box]');
        if (!alive(my) || !el) return null;
        el.classList.toggle('on'); sfx.tick();
        const load = [...stage.querySelectorAll('.crate.on')].reduce((sum, b) => sum + weights[b.dataset.box], 0);
        $('gauge').textContent = `${load} / ${limit}`;
        $('freighter').style.translate = `0 ${Math.min(load / limit, 1) * 26}%`;   // heavier ships sit lower in the water
        if (load === limit) return wrong;
        if (load > limit) {
          wrong++;
          $('freighter').classList.add('sunk'); sfx.boop();
          await say('Too heavy! It sinks.');
          if (!alive(my)) return null;
          await wait(500);
          stage.querySelectorAll('.crate.on').forEach(b => b.classList.remove('on'));
          $('freighter').classList.remove('sunk'); $('freighter').style.translate = ''; $('gauge').textContent = `0 / ${limit}`;
        }
      }
    } };
  return q;
}

// ---------- logic: Plot the course ----------
// Line up arrows to steer the ship to the port without hitting a rock, then press Go.
const MOVES = { L: [-1, 0, '⬅️'], R: [1, 0, '➡️'], U: [0, -1, '⬆️'], D: [0, 1, '⬇️'] };
function makeCourse(L) {
  const [cols, rows, rockCount] = [[4, 1, 0], [4, 3, 0], [5, 3, 3], [6, 4, 6]][L];
  const start = { x: 0, y: rand(0, rows - 1) }, port = { x: cols - 1, y: rand(0, rows - 1) };
  // One safe route, so rocks never block every way through.
  const route = [], safe = new Set([`${start.x},${start.y}`]);
  for (let x = start.x, y = start.y; x !== port.x || y !== port.y;) {
    const sideways = y !== port.y && (x === port.x || Math.random() < .45);
    const move = sideways ? (port.y > y ? 'D' : 'U') : 'R';
    x += MOVES[move][0]; y += MOVES[move][1];
    route.push(move); safe.add(`${x},${y}`);
  }
  const free = shuffle(Array.from({ length: cols * rows }, (_, i) => `${i % cols},${Math.floor(i / cols)}`).filter(c => !safe.has(c)));
  const rocks = new Set(free.slice(0, rockCount));
  const text = 'Steer the ship to the port. Tap the arrows, then tap go.';
  const q = { label: `course ${cols}x${rows}`, text, say: text,
    stage: `<div class="chart" style="--cols:${cols};--rows:${rows}">${Array.from({ length: cols * rows }, (_, i) => {
      const key = `${i % cols},${Math.floor(i / cols)}`;
      return `<span class="cell">${key === `${port.x},${port.y}` ? '🏝️' : rocks.has(key) ? '🪨' : ''}</span>`;
    }).join('')}<span class="boat" id="boat" style="--x:${start.x};--y:${start.y}">⛵</span></div>`,
    controls: `<span id="seq" aria-label="Your steps"></span>${['L', 'U', 'D', 'R'].map(m => `<button class="ctl" data-arrow="${m}" aria-label="Arrow">${MOVES[m][2]}</button>`).join('')}
      <button class="ctl" data-undo="1" aria-label="Take back one arrow">⌫</button><button class="go" data-go="1">Go ✓</button>`,
    solution: [...route.map(m => `[data-arrow="${m}"]`), '[data-go]'],
    async run(my) {
      const steps = [];
      const show = () => { $('seq').textContent = steps.map(m => MOVES[m][2]).join(''); };
      const place = (x, y) => { $('boat').style.setProperty('--x', x); $('boat').style.setProperty('--y', y); };
      for (let wrong = 0; ;) {
        const el = await tap('[data-arrow], [data-undo], [data-go]');
        if (!alive(my) || !el) return null;
        if (el.dataset.arrow) { if (steps.length < 14) { steps.push(el.dataset.arrow); sfx.tick(steps.length); show(); } continue; }
        if (el.dataset.undo) { steps.pop(); show(); continue; }
        // Sail the steps one at a time.
        let x = start.x, y = start.y, result = 'short';
        for (const m of steps) {
          x += MOVES[m][0]; y += MOVES[m][1];
          const off = x < 0 || y < 0 || x >= cols || y >= rows;
          if (!off) place(x, y);
          await wait(340);
          if (!alive(my)) return null;
          if (off || rocks.has(`${x},${y}`)) { result = 'crash'; break; }
          if (x === port.x && y === port.y) { result = 'port'; break; }
        }
        if (result === 'port') return wrong;
        wrong++; sfx.boop(); wiggle(stage);
        await say(result === 'crash' ? 'Crash! Try another way.' : 'Not at the port yet. Add more arrows.');
        if (!alive(my)) return null;
        place(start.x, start.y);
        if (result === 'crash') { steps.length = 0; show(); }
      }
    } };
  return q;
}

// ---------- logic: Signal flags ----------
// Ships signal with a pattern of flags. Which flag comes next?
function makeFlags(L) {
  const cols = shuffle(COLOR_NAMES);
  const unit = [[[0, 1]], [[0, 0, 1], [0, 1, 1]], [[0, 1, 2]], [[0, 0, 1, 1], [0, 1, 0, 2], [0, 1, 2, 1]]][L];
  const beat = pick(unit), shown = L === 3 ? 6 : 5;
  const seq = Array.from({ length: shown + 1 }, (_, i) => cols[beat[i % beat.length]]);
  const used = [...new Set(beat)].map(i => cols[i]);
  const choices = shuffle([...used, cols.find(c => !used.includes(c))].filter(Boolean));
  const text = 'Which flag comes next?';
  return pickPuzzle({ label: `flags ${beat.join('')}`, text, say: text,
    stage: `<div class="flags">${seq.slice(0, shown).map(c => `<span class="flag" style="--c:${COLORS[c]}"></span>`).join('')}<span class="flag ask">?</span></div>`,
    controls: choices.map(c => `<button class="flagbtn" data-pick="${c}" aria-label="${c} flag"><span class="flag" style="--c:${COLORS[c]}"></span></button>`).join('') }, seq[shown]);
}

// ---------- logic and reading: Who goes where? ----------
// "The cat is not on the red boat." Read the clues and put each animal on its boat.
const ANIMALS = [['cat', '🐱'], ['dog', '🐶'], ['pig', '🐷'], ['fox', '🦊'], ['owl', '🦉'], ['hen', '🐔']];
function permutations(list) {
  return list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [x, ...rest]));
}
function makeWho(L) {
  const n = L >= 2 ? 3 : 2;
  const boats = shuffle(COLOR_NAMES).slice(0, n), animals = shuffle(ANIMALS).slice(0, n);
  // The answer: animal i rides boat i. A clue says an animal is, or is not, on a boat.
  const clue = (a, b, yes) => ({ a, b, yes, text: `The ${animals[a][0]} is ${yes ? '' : 'not '}on the ${boats[b]} boat.` });
  const fits = (order, c) => (order[c.a] === c.b) === c.yes;
  const answers = clues => permutations(boats.map((_, i) => i)).filter(order => clues.every(c => fits(order, c)));
  const truths = shuffle(animals.map((_, a) => clue(a, a, true)));
  const denials = shuffle(animals.flatMap((_, a) => boats.map((_, b) => b).filter(b => b !== a).map(b => clue(a, b, false))));
  const pool = L === 0 ? truths : L === 1 ? denials : L === 2 ? [truths[0], ...denials] : denials;
  let clues = [];
  for (const c of pool) { if (answers(clues).length === 1) break; clues.push(c); }
  // Drop any clue that is not needed.
  for (const c of [...clues]) { const rest = clues.filter(x => x !== c); if (rest.length && answers(rest).length === 1) clues = rest; }
  const text = clues.map(c => c.text).join(' ');
  const q = { label: text, text, reading: true, say: 'Read the clues. Put each animal on a boat, then tap done.',
    stage: `<div class="puzzle"><div class="boats">${boats.map(b => `<button class="boatseat" data-boat="${b}" aria-label="${b} boat">${shipSvg({ hull: b })}<span class="seat"></span></button>`).join('')}</div>
      <div class="pier" id="pier">${shuffle(animals).map(a => `<button class="animal" data-animal="${a[0]}" aria-label="${a[0]}">${a[1]}</button>`).join('')}</div></div>`,
    controls: '<button class="go" data-go="1">Done ✓</button>',
    solution: [...animals.flatMap((a, i) => [`[data-animal="${a[0]}"]`, `[data-boat="${boats[i]}"]`]), '[data-go]'],
    async run(my) {
      let held = null;
      for (let wrong = 0; ;) {
        const el = await tap('[data-animal], [data-boat], [data-go]');
        if (!alive(my) || !el) return null;
        if (el.dataset.animal) {   // pick an animal up (from the pier or from a boat)
          stage.querySelector('.animal.on')?.classList.remove('on');
          held = el; el.classList.add('on'); sfx.tick();
          continue;
        }
        if (el.dataset.boat) {
          if (!held) { say('Tap an animal first.'); continue; }
          const seat = el.querySelector('.seat');
          if (seat.firstChild && seat.firstChild !== held) $('pier').append(seat.firstChild);   // whoever was there goes back
          held.classList.remove('on'); seat.append(held); held = null; sfx.tick(8);
          continue;
        }
        const seated = boats.map(b => stage.querySelector(`[data-boat="${b}"] .animal`)?.dataset.animal);
        if (seated.some(a => !a)) { say('Put every animal on a boat first.'); continue; }
        if (seated.every((a, i) => a === animals[i][0])) return wrong;
        wrong++;
        await miss(q, wrong);
        if (!alive(my)) return null;
        stage.querySelectorAll('.boatseat .animal').forEach(a => $('pier').append(a));
      }
    } };
  return q;
}

const GAMES = {
  orders: { name: "Captain's orders", make: makeOrders },
  which: { name: 'Which ship?', make: makeWhich },
  bottle: { name: 'Message in a bottle', make: makeBottle },
  cargo: { name: 'Do not sink!', make: makeCargo },
  course: { name: 'Plot the course', make: makeCourse },
  flags: { name: 'Signal flags', make: makeFlags },
  who: { name: 'Who goes where?', make: makeWho },
};

// ---------- the voyage ----------
async function playGame(kind) {
  const my = ++run;
  if (pending) pending.resolve(null);
  playing = true; game = kind;
  $('start').hidden = true; $('home').hidden = false;
  $('gameName').textContent = `${GAMES[kind].name} · ${SEAS[sea]}`;
  trip = 0; renderRoute();
  while (alive(my)) {
    const q = GAMES[kind].make(sea);
    heard = false;
    stage.innerHTML = q.stage;
    $('controls').innerHTML = q.controls || '';
    setNote(q.text);
    solution = q.solution;
    // Reading puzzles only get a short prompt, unless the parent asked for everything to be read aloud.
    say(q.reading && ships.read !== 'always' ? q.say : q.reading ? `${q.text}` : q.say);
    const wrong = await q.run(my);
    if (wrong === null || !alive(my)) return;
    solution = [];
    trip++;
    const landed = trip >= VOYAGE;
    const saved = G.trial ? Promise.resolve(null)
      : reporter.send({ kid: G.kid.id, game: 'ships', activity: kind, sea, from: q.label, wrongTaps: wrong, heard, landed });
    renderRoute(); sfx.win();
    await say(pick(['Aye aye!', 'Well done, sailor!', 'Yes! Good thinking.', 'Shipshape!']));
    await wait(500);
    if (!alive(my)) return;
    if (landed) { await landHo(my, saved); if (!alive(my)) return; }
  }
}
async function landHo(my, saved) {
  stage.innerHTML = '<div style="font-size:calc(var(--u) * 1.6);line-height:1">🏝️💎</div>';
  $('controls').innerHTML = '';
  setNote('Land ho! You found the treasure!');
  sfx.toot(); confetti(app, ['💎', '⭐', '⛵', '🏝️', '🐚']);
  await say('Land ho! You found the treasure!');
  if (!alive(my)) return;
  const result = await saved, before = seaReached();
  if (result?.ships) ships = result.ships; else if (!G.trial) ships.voyages++;
  if (seaReached() > before) {   // a new sea opens: sail on into it
    sea = seaReached();
    toast(`🎉 New sea: ${SEAS[sea]}!`); say(`New sea! The ${SEAS[sea]}.`);
    $('gameName').textContent = `${GAMES[game].name} · ${SEAS[sea]}`;
  }
  await wait(1800);
  trip = 0; renderRoute();
}

// ---------- home screen ----------
function renderHome() {
  $('title').textContent = document.title = G.kid.name + "'s Puzzle Ships";
  $('homeShip').innerHTML = shipSvg({ hull: 'red', sails: 2, flag: 'yellow' });
  $('treasure').textContent = ships.voyages ? `🏝️ ${ships.voyages} voyage${ships.voyages === 1 ? '' : 's'}` : '';
  const box = $('seas');
  box.textContent = '';
  SEAS.forEach((name, i) => {
    const b = document.createElement('button');
    b.disabled = i > seaReached();
    b.textContent = (b.disabled ? '🔒 ' : '🌊 ') + name;
    b.setAttribute('aria-pressed', i === sea);
    b.addEventListener('click', () => { sea = i; renderHome(); });
    box.append(b);
  });
}
function goHome() {
  run++;
  if (pending) pending.resolve(null);
  playing = false; solution = [];
  hush();
  stage.textContent = ''; $('controls').textContent = '';
  $('home').hidden = true;
  renderHome();
  $('start').hidden = false;
}
// "Set sail!" picks one of the games at random.
$('go').addEventListener('click', () => { audio(); say(' '); playGame(pick(Object.keys(GAMES))); });
document.querySelectorAll('[data-game]').forEach(b => b.addEventListener('click', () => { audio(); say(' '); playGame(b.dataset.game); }));
$('home').addEventListener('click', goHome);
lockGestures();

async function boot() {
  let data;
  try { data = await loadKid(); }
  catch { $('startMsg').textContent = 'The ship cannot reach the harbor. Check the internet, then reload.'; return; }
  if (!data) return;
  Object.assign(G, { kid: data.kid, trial: data.trial });
  useCloudVoice(data.cloudVoice);
  if (data.ships) ships = { ...ships, ...data.ships };
  sea = Math.min(ships.level, SEAS.length - 1);   // a parent's trial may open any sea, but starts where the kid is
  $('trialTag').hidden = !G.trial;
  $('exit').hidden = !data.canExit;
  $('games').href = withQuery('/');
  renderHome();
  $('startMsg').hidden = true;
  $('menu').hidden = false;
  reporter.flush().catch(() => {});
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

// Lets an automated check see what the game is waiting for and how to solve the puzzle on screen.
window.__ships = {
  get state() { return { playing, game, sea, trip, level: ships.level, voyages: ships.voyages, waiting: pending?.selector || null, solution, note: noteText, heard }; },
};
