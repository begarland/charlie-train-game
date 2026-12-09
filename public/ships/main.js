// Puzzle Ships: reading-comprehension and logic puzzles at sea.
// Reading puzzles show a sentence on the note and do NOT read it aloud unless the note is tapped
// (or the parent chose "always read aloud"), so the kid has to read it. Logic puzzles are spoken.
// Five right answers finish a voyage ("Land ho!"). Each sea (see lib/ships.js) makes every game harder.
//
// A puzzle is a plain object:
// The engine (notes, voyages, levels, saving) is shared with the other puzzle sections: see /shared/quest.js.
import { boatArt } from '/shared/paints.js';
import { $, wait, shuffle, pick, rand, wiggle } from '/shared/core.js';
import { sfx, say } from '/shared/audio.js';
import { startQuest, stage, tap, alive, miss, pickPuzzle } from '/shared/quest.js';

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

// ---------- reading: Word search ----------
// Hidden words in a grid of letters. Find one by dragging from its first letter to its last, or by tapping the first
// letter and then the last. Small grids with words going across first; then down, then slanting, in bigger grids.
const FIND = [
  [['CAT', '🐱'], ['DOG', '🐶'], ['SUN', '☀️'], ['HAT', '🎩'], ['BUS', '🚌'], ['PIG', '🐷'], ['FOX', '🦊'], ['BED', '🛏️'], ['CUP', '☕'], ['BEE', '🐝'], ['CAR', '🚗'], ['MAP', '🗺️'],
   ['JET', '✈️'], ['EGG', '🥚'], ['ANT', '🐜'], ['OWL', '🦉'], ['KEY', '🔑'], ['BOX', '📦'], ['COW', '🐮'], ['HEN', '🐔'], ['VAN', '🚐'], ['PAN', '🍳'], ['NET', '🥅']],
  [['SHIP', '🚢'], ['FISH', '🐟'], ['BOAT', '⛵'], ['CRAB', '🦀'], ['STAR', '⭐'], ['MOON', '🌙'], ['FROG', '🐸'], ['DUCK', '🦆'], ['TREE', '🌳'], ['CAKE', '🎂'], ['BIRD', '🐦'], ['BEAR', '🐻'],
   ['DRUM', '🥁'], ['KITE', '🪁'], ['RAIN', '🌧️'], ['WAVE', '🌊'], ['SEAL', '🦭'], ['FLAG', '🚩'], ['RING', '💍'], ['LION', '🦁']],
  [['WHALE', '🐳'], ['SHARK', '🦈'], ['TRAIN', '🚂'], ['PLANE', '✈️'], ['TRUCK', '🚚'], ['APPLE', '🍎'], ['HORSE', '🐴'], ['TIGER', '🐯'], ['ROBOT', '🤖'], ['CLOUD', '☁️'], ['BEACH', '🏖️'],
   ['PIZZA', '🍕'], ['SNAKE', '🐍'], ['MOUSE', '🐭'], ['HOUSE', '🏠'], ['WATER', '💧']],
  [['ROCKET', '🚀'], ['ANCHOR', '⚓'], ['ISLAND', '🏝️'], ['PIRATE', '🏴‍☠️'], ['TURTLE', '🐢'], ['DRAGON', '🐉'], ['MONKEY', '🐵'], ['BANANA', '🍌'], ['CASTLE', '🏰'], ['SPIDER', '🕷️'], ['FLOWER', '🌸'], ['RABBIT', '🐰']],
];
const SEARCH = [   // per sea: grid size, how many words, which word lengths, which ways they run [down, across]
  { n: 5, count: 3, from: [0], ways: [[0, 1]] },
  { n: 6, count: 3, from: [0, 1], ways: [[0, 1], [1, 0]] },
  { n: 7, count: 4, from: [1, 2], ways: [[0, 1], [1, 0], [1, 1]] },
  { n: 8, count: 5, from: [1, 2, 3], ways: [[0, 1], [1, 0], [1, 1], [-1, 1]] },
];
const FOUND_COLORS = ['#ffd23f', '#8fe3b0', '#ffa8c5', '#9cc9ff', '#ffb36b', '#d3b3ff'];
const NOT_NICE = ['ASS', 'SEX', 'FAG', 'TIT', 'CUM', 'POO', 'PEE', 'BUM', 'DIE', 'GUN', 'HELL', 'DAMN', 'CRAP', 'SHIT', 'FUCK', 'DICK', 'COCK', 'PISS', 'SLUT', 'KILL', 'DEAD', 'BUTT', 'FART', 'ANUS', 'PORN', 'TURD', 'HATE', 'UGLY', 'DUMB', 'BOOB', 'NAZI', 'RAPE', 'SUCK', 'WANK', 'TWAT', 'CUNT', 'ARSE'];
// Every straight run of letters in the grid, in all eight directions, joined up so it can be searched.
function runsOf(grid) {
  const n = grid.length, out = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [-1, 1]]) {
    if (grid[r - dr]?.[c - dc] !== undefined) continue;   // only start a run at its very beginning
    let s = ''; for (let y = r, x = c; grid[y]?.[x] !== undefined; y += dr, x += dc) s += grid[y][x];
    out.push(s, [...s].reverse().join(''));
  }
  return out;
}
function buildSearch(L) {
  const cfg = SEARCH[L], n = cfg.n;
  for (let attempt = 0; attempt < 200; attempt++) {
    const words = shuffle(cfg.from.flatMap(i => FIND[i])).filter(w => w[0].length <= n).slice(0, cfg.count);
    const grid = Array.from({ length: n }, () => Array(n).fill('')), placed = [];
    const ok = words.every(([word]) => {
      for (let tries = 0; tries < 120; tries++) {
        const [dr, dc] = pick(cfg.ways), r = rand(0, n - 1), c = rand(0, n - 1), cells = [...word].map((_, i) => [r + dr * i, c + dc * i]);
        if (!cells.every(([y, x], i) => grid[y]?.[x] !== undefined && (grid[y][x] === '' || grid[y][x] === word[i]))) continue;
        cells.forEach(([y, x], i) => { grid[y][x] = word[i]; }); placed.push({ word, cells }); return true;
      }
      return false;
    });
    if (!ok) continue;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!grid[r][c]) grid[r][c] = 'ABCDEFGHIJKLMNOPRSTUVWY'[rand(0, 22)];
    const runs = runsOf(grid), times = w => runs.reduce((sum, s) => sum + s.split(w).length - 1, 0);
    // Each word must be there exactly once (a word that reads the same backwards would count twice), and nothing unkind by accident.
    if (words.some(([w]) => times(w) !== 1) || NOT_NICE.some(w => times(w))) continue;
    return { grid, placed, words };
  }
  return null;
}
function makeSearch(L) {
  const made = buildSearch(L) || buildSearch(0), { grid, placed, words } = made, n = grid.length, pictures = L < 3;
  const text = 'Find the hidden words.', id = ([r, c]) => `r${r}c${c}`;
  const q = { label: `search ${words.map(w => w[0].toLowerCase()).join(' ')}`, text, say: text,
    why: `You found ${words.map(w => w[0].toLowerCase()).join(', ')}.`,
    solution: placed.flatMap(p => [`[data-cell="${id(p.cells[0])}"]`, `[data-cell="${id(p.cells.at(-1))}"]`]),
    stage: `<div class="ws"><div class="ws-words" id="wsWords">${words.map(([w, pic]) => `<button class="ws-word" data-word="${w}">${pictures ? `<span>${pic}</span>` : ''}${w}</button>`).join('')}</div>
      <div class="ws-grid" id="wsGrid" style="--n:${n}">${grid.map((row, r) => row.map((ch, c) => `<button class="ws-cell" data-cell="${id([r, c])}" data-r="${r}" data-c="${c}">${ch}</button>`).join('')).join('')}</div></div>`,
    async run(my) {
      const box = $('wsGrid'), cell = (r, c) => box.querySelector(`[data-cell="r${r}c${c}"]`), at = el => [Number(el.dataset.r), Number(el.dataset.c)];
      // The cells in a straight line from one to another, or null if they do not line up.
      const line = (a, b) => { const [ar, ac] = at(a), [br, bc] = at(b), dr = br - ar, dc = bc - ac;
        if (dr && dc && Math.abs(dr) !== Math.abs(dc)) return null;
        const len = Math.max(Math.abs(dr), Math.abs(dc)); return Array.from({ length: len + 1 }, (_, i) => cell(ar + Math.sign(dr) * i, ac + Math.sign(dc) * i)); };
      const clear = () => box.querySelectorAll('.sel, .over').forEach(el => el.classList.remove('sel', 'over'));
      let start = null, down = null;
      // Dragging: press on the first letter, slide to the last, let go.
      const under = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#wsGrid [data-cell]');
      box.addEventListener('pointerdown', e => { down = e.target.closest('[data-cell]'); });
      box.addEventListener('pointermove', e => { if (!down) return; const to = under(e); box.querySelectorAll('.over').forEach(el => el.classList.remove('over'));
        if (to && to !== down) (line(down, to) || []).forEach(el => el.classList.add('over')); });
      const drop = e => { const from = down, to = from && under(e); down = null; box.querySelectorAll('.over').forEach(el => el.classList.remove('over'));
        if (from && to && to !== from) { clear(); start = from; from.classList.add('sel'); to.dispatchEvent(new MouseEvent('click', { bubbles: true })); } };
      box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', () => { down = null; });
      $('wsWords').addEventListener('click', e => { const b = e.target.closest('[data-word]'); if (b) say(b.dataset.word.toLowerCase()); });
      const left = new Set(placed.map(p => p.word));
      for (let wrong = 0; ;) {
        const el = await tap('#wsGrid [data-cell]');
        if (!alive(my) || !el) return null;
        if (!start) { start = el; el.classList.add('sel'); continue; }
        if (el === start) { clear(); start = null; continue; }
        const cells = line(start, el), spelled = cells ? cells.map(c => c.textContent).join('') : '';
        const word = [...left].find(w => w === spelled || w === [...spelled].reverse().join(''));
        clear(); start = null;
        if (!word) {
          wrong++; sfx.boop(); wiggle(el);
          if (wrong % 3 === 0) { const hint = placed.find(p => left.has(p.word)), first = cell(...hint.cells[0]); first.classList.add('hint'); setTimeout(() => first.classList.remove('hint'), 1600); }   // show where one starts
          continue;
        }
        const color = FOUND_COLORS[(placed.length - left.size) % FOUND_COLORS.length];
        cells.forEach(c => { c.classList.add('found'); c.style.background = color; });
        left.delete(word); sfx.tick((placed.length - left.size) * 3); say(word.toLowerCase());
        const chip = $('wsWords').querySelector(`[data-word="${word}"]`); if (chip) { chip.classList.add('done'); chip.style.background = color; }
        if (!left.size) { await wait(500); return Math.min(wrong, 9); }
      }
    } };
  return q;
}

// ---------- turning: Turn the wheel ----------
// "Turn the boat 90° to the right. Which one shows it?" Quarter and half turns first, then left turns, three-quarter
// and full turns, working out how far something turned, and at the top two turns in a row and 45° steps.
const TURNERS = [['boat', '⛵'], ['fish', '🐟'], ['flag', '🚩'], ['key', '🔑'], ['whale', '🐳'], ['duck', '🦆']];
const turned = (pic, deg, extra = '') => `<span class="turned" style="rotate:${deg}deg${extra}">${pic}</span>`;
const norm = d => ((d % 360) + 360) % 360;
const TURN_NAME = { 90: 'a quarter turn', 180: 'a half turn', 270: 'a three-quarter turn', 360: 'a full turn' };
function makeTurn(L) {
  const [name, pic] = pick(TURNERS);
  const card = (id, deg, extra) => `<button class="turncard" data-pick="${id}" aria-label="Choice">${turned(pic, deg, extra)}</button>`;
  const start = `<span class="turncard start">${turned(pic, 0)}<small>Start</small></span>`;
  // How far did it turn? (from the third sea)
  if (L >= 2 && Math.random() < .4) {
    const deg = pick(L === 3 ? [45, 90, 135, 180, 270] : [90, 180, 270]), text = `The ${name} turned to the right. How far did it turn?`;
    const choices = L === 3 ? shuffle([deg, ...shuffle([45, 90, 135, 180, 270].filter(d => d !== deg)).slice(0, 3)]).sort((a, b) => a - b) : [90, 180, 270];
    return pickPuzzle({ label: `turn how ${deg}`, text, say: text, why: `It turned ${deg} degrees${TURN_NAME[deg] ? `. That is ${TURN_NAME[deg]}` : deg === 45 ? '. That is half of a quarter turn' : ''}.`,
      stage: `<div class="turns">${start}<span class="turn-arrow">↻</span><span class="turncard">${turned(pic, deg)}</span></div>`,
      controls: choices.map(d => `<button class="opt" data-pick="${d}">${d}°</button>`).join('') }, deg);
  }
  // Which picture shows the turn?
  const side = d => d > 0 ? 'right' : 'left', arrow = d => d > 0 ? '↻' : '↺';
  let steps, all = [0, 90, 180, 270];
  if (L === 0) steps = [pick([90, 180])];
  else if (L === 1) steps = [pick([90, -90, 180])];
  else if (L === 2) steps = [pick([270, -270, 360, -90, 180])];
  else if (Math.random() < .5) steps = [pick([90, -90, 180]), pick([90, -90, 180, 270])];   // two turns, one after the other
  else { steps = [pick([45, -45, 135, -135, 225])]; all = [0, 45, 90, 135, 180, 225, 270, 315]; }
  const end = norm(steps.reduce((a, b) => a + b, 0));
  const words = steps.map(d => `${Math.abs(d)}° to the ${side(d)}`).join(', then '), spoken = steps.map(d => `${Math.abs(d)} degrees to the ${side(d)}`).join(', then ');
  const text = `Turn the ${name} ${words}. Which one shows it?`;
  const others = shuffle(all.filter(d => d !== end)).slice(0, L === 0 ? 2 : 3);
  // At the top, one wrong choice is the right turn but flipped over like in a mirror.
  const choices = shuffle([[end, end, ''], ...others.map((d, i) => L === 3 && i === 0 && steps.length === 1 ? ['flip', end, '; scale: -1 1'] : [d, d, ''])]);
  const one = steps.length === 1 ? Math.abs(steps[0]) : null;
  const why = steps.length > 1 ? `${steps.map(d => `${Math.abs(d)} to the ${side(d)}`).join(' and then ')} ends up ${end === 0 ? 'back where it started' : `the same as ${end} degrees to the right`}.`
    : one === 360 ? 'A full turn is 360 degrees. It ends up back where it started.' : one === 180 ? 'A half turn is 180 degrees. It ends up upside down.'
    : one === 90 ? 'A quarter turn is 90 degrees.' : one === 270 ? `A three-quarter turn is 270 degrees. It is the same as 90 degrees to the ${side(-steps[0])}.`
    : `${one} degrees is ${one === 45 ? 'half of a quarter turn' : one === 135 ? 'a quarter turn and a half more' : 'a half turn and a bit more'}.`;
  return pickPuzzle({ label: `turn ${steps.join(' ')}`, text, say: `Turn the ${name} ${spoken}. Which one shows it?`, why,
    stage: `<div class="turns">${start}<span class="turn-arrow">${steps.map(arrow).join('')}</span><span class="turncard ask">?</span></div>`,
    controls: `<div class="turns">${choices.map(([id, deg, extra]) => card(id, deg, extra)).join('')}</div>` }, end);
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
  turn: { name: 'Turn the wheel', make: makeTurn },
  search: { name: 'Word search', make: makeSearch },
};

startQuest({
  id: 'ships', title: 'Puzzle Ships', games: GAMES,
  levels: ['Harbor', 'Bay', 'Open sea', 'Deep ocean'], levelIcon: '🌊',
  steps: 5, route: ['⛵', '🏝️'],
  cheers: ['Aye aye!', 'Well done, sailor!', 'Yes! Good thinking.', 'Shipshape!'],
  arrival: { art: '🏝️💎', text: 'Land ho! You found the treasure!', confetti: ['💎', '⭐', '⛵', '🏝️', '🐚'], unlocked: 'New sea' },
  homeArt: () => shipSvg({ hull: 'red', sails: 2, flag: 'yellow' }),
  // His own boat, in sixteen looks earned by solving puzzles (names in step with lib/paints.js).
  styles: { field: 'boat', noun: 'boat', pick: 'Tap to sail', art: boatArt,
    names: ['Red Sailboat', 'Blue Wave', 'Rainbow Boat', 'Glitter Boat', 'Galaxy Ship', 'Christmas Boat', 'Candy Boat', 'Golden Galleon', 'Jungle Boat', 'Tiger Boat', 'Dolphin Boat', 'Dino Boat', 'Fire Boat', 'Ice Breaker', 'Unicorn Boat', 'Robot Boat'] },
  tally: n => `🏝️ ${n} voyage${n === 1 ? '' : 's'}`,
  offline: 'The ship cannot reach the harbor. Check the internet, then reload.',
  // Reading and logic here, so the bonus rounds are quick sums.
  bonus: { kinds: ['count', 'add', 'takeaway', 'next', 'more'],
    theme: [['anchor', '⚓'], ['fish', '🐟'], ['boat', '⛵'], ['shell', '🐚'], ['crab', '🦀'], ['whale', '🐳']] },
});
