// The engine behind the puzzle sections (Puzzle Ships, Physics Trucks): a note to read on top, a puzzle
// in the middle, buttons below. Five right answers finish a trip; each level makes every game harder.
//
// A section calls startQuest(config) with its games. A game's make(level) returns a puzzle:
//   { label, text, reading, say, why, stage, controls, solution, run(my) }
//   text      shown on the note. reading: true means it is NOT read aloud unless the note is tapped.
//   say       what the voice says when the puzzle appears.
//   why       optional reason, said after a right answer when explanations are on.
//   run(my)   plays the puzzle; resolves with the number of wrong tries, or null if play stopped.
//   solution  the things to tap, in order, to solve it (used by the automated checks).
import { $, wait, pick, sentence, wiggle, confetti, lockGestures } from './core.js';
import { audio, sfx, say, hush, useCloudVoice } from './audio.js';
import { loadKid, createReporter, withQuery } from './session.js';
import { maybeBonus, cancelBonus, bonusWaiting } from './bonus.js';
import { askAgain, dropAgain } from './again.js';
import { freeOf } from './access.js';
import { PAINTS, paint, installPaints } from './paints.js';

let cfg = null;
const G = { kid: null, trial: false };
let progress = { level: 0, levels: {}, here: {}, voyages: 0, voyagesToUnlock: 2, read: 'tap', explain: true };
let level = 0, trip = 0, playing = false, game = null;
let run = 0, pending = null, noteText = '', heard = false, solution = [];
const reporter = createReporter();

export const stage = $('stage');
export const alive = my => my === run;
// Each game has its own level. A parent's trial can open every level.
const reached = kind => G.trial ? cfg.levels.length - 1 : Math.min(progress.levels?.[kind] ?? progress.level ?? 0, cfg.levels.length - 1);

// Waits for a tap on anything matching the selector. Resolves with the element, or null if play stopped.
export function tap(selector) {
  return new Promise(resolve => { pending = { selector, resolve(v) { pending = null; resolve(v); } }; });
}
// A wrong try: nudge to look again; on a reading puzzle, after two misses read it aloud for them.
export async function miss(q, wrong, el = stage) {
  sfx.boop(); wiggle(el);
  if (q.reading && wrong >= 2) { heard = true; await say(q.text); }
  else say(q.reading ? 'Not quite. Read it again.' : 'Not quite. Try again.');
}
// A puzzle where exactly one thing on screen is right: tap it.
export function pickPuzzle(q, answer) {
  q.solution = [`[data-pick="${answer}"]`];
  q.run = async my => {
    for (let wrong = 0; ;) {
      const el = await tap('[data-pick]');
      if (!alive(my) || !el) return null;
      if (el.dataset.pick === String(answer)) { if (q.found) await q.found(el); return wrong; }
      await miss(q, ++wrong, el);
      if (wrong >= 3) document.querySelector(`[data-pick="${answer}"]`)?.classList.add('right');
    }
  };
  return q;
}
// A "what will happen?" puzzle: tap a guess, watch what really happens, and try again if the guess was wrong.
// show(my, guess) plays the real outcome; reset() puts the scene back.
export function predictPuzzle(q, answer, { show, reset }) {
  q.solution = [`[data-pick="${answer}"]`];
  q.run = async my => {
    for (let wrong = 0; ;) {
      const el = await tap('[data-pick]');
      if (!alive(my) || !el) return null;
      const right = el.dataset.pick === String(answer);
      el.classList.add('chosen');
      if (!right) { wrong++; sfx.boop(); say("Let's watch and see."); } else sfx.tick(6);
      await show(my, el.dataset.pick);
      if (!alive(my)) return null;
      if (right) return wrong;
      await say('Not quite. Now you have seen it, try again.');
      if (!alive(my)) return null;
      el.classList.remove('chosen');
      await reset();
    }
  };
  return q;
}

export function setNote(text) {
  const note = $('note');
  text = sentence(text);
  note.textContent = text;
  note.classList.toggle('long', text.length > 46);
  note.classList.remove('pop'); void note.offsetWidth; note.classList.add('pop');
  noteText = text;
}
// ---------- the kid's own boat or truck: sixteen looks, each earned at a number of puzzles solved ----------
const looks = () => cfg.styles ? PAINTS.map((p, n) => ({ ...p, name: cfg.styles.names[n] })) : [];
const lookCost = n => n === 0 ? 0 : (progress.styleTiers || [])[n - 1] ?? Infinity;
const lookOpen = n => G.trial || (progress.answers || 0) >= lookCost(n);
const myLook = () => { const all = looks(), n = all.findIndex(l => l.id === progress.style); return n >= 0 && lookOpen(n) ? all[n] : all[0]; };
const lookArt = (l = myLook()) => `<span class="look${l.sparkle ? ' sparkle' : ''}">${cfg.styles.art(l)}${l.deco ? `<span class="deco">${l.deco}</span>` : ''}</span>`;
const bar = (have, need) => `<span class="bar"><i style="width:${Math.min(100, Math.round(100 * have / need))}%"></i></span>`;
// Called after each saved answer: say so the moment a new look is earned.
function countAnswer() {
  if (!cfg.styles || G.trial) return;
  progress.answers = (progress.answers || 0) + 1;
  const earned = looks().filter((l, n) => n > 0 && lookCost(n) === progress.answers);
  if (earned.length) { toast(`🎉 New ${cfg.styles.noun}: ${earned.map(l => `${l.name} ${l.deco || ''}`).join(', ')}`); confetti($('app'), ['⭐', '✨', '🎉']); }
}
function openLooks() {
  const list = $('lookList'), mine = myLook(), have = progress.answers || 0;
  list.textContent = '';
  looks().forEach((l, n) => {
    const locked = !lookOpen(n), need = lookCost(n);
    const b = document.createElement('button');
    b.className = 'look-tile' + (l.id === mine.id ? ' on' : '') + (locked ? ' locked' : '');
    b.disabled = locked; b.dataset.look = l.id;
    b.innerHTML = `<span class="mini">${cfg.styles.art(l)}</span><b>${l.name} ${l.deco || ''}</b>`
      + (locked ? `${bar(have, need)}<span>🔒 ${have} of ${need} puzzles</span>` : `<span>${l.id === mine.id ? 'Yours' : cfg.styles.pick}</span>`);
    b.addEventListener('click', () => {
      progress.style = l.id; sfx.toot(); renderHome(); openLooks();
      if (!G.trial) fetch('/api/style', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kid: G.kid.id, [cfg.styles.field]: l.id }) }).catch(() => {});
    });
    list.append(b);
  });
  $('looks').hidden = false;
}

function renderRoute() {
  $('route').innerHTML = (cfg.styles ? `<span class="route-look">${cfg.styles.art(myLook())}</span>` : cfg.route[0]) + Array.from({ length: cfg.steps }, (_, i) => `<i class="${i < trip ? 'done' : ''}"></i>`).join('') + cfg.route[1];
}
function toast(text) {
  const el = $('toast');
  el.textContent = text; el.hidden = false;
  setTimeout(() => { el.hidden = true; }, 4000);
}
const gameLabel = () => `${cfg.games[game].name} · ${cfg.levels[level]}`;

// The row of levels for the game being played: tap an unlocked one to switch to it.
function renderLevels() {
  const box = $('levels');
  box.textContent = '';
  cfg.levels.forEach((name, i) => {
    const b = document.createElement('button');
    b.disabled = i > reached(game);
    b.textContent = (b.disabled ? '🔒 ' : cfg.levelIcon + ' ') + name;
    b.setAttribute('aria-pressed', i === level);
    b.addEventListener('click', () => { if (i !== level) playGame(game, i); });
    box.append(b);
  });
  if (!G.trial && level === reached(game) && level < cfg.levels.length - 1) {
    const goal = document.createElement('span');
    goal.className = 'goal'; goal.textContent = `⭐ ${Math.min(progress.here?.[game] || 0, progress.voyagesToUnlock)} / ${progress.voyagesToUnlock}`;
    box.append(goal);
  }
}
async function playGame(kind, at = reached(kind)) {
  const my = ++run;
  if (pending) pending.resolve(null);
  playing = true; game = kind; level = Math.min(at, reached(kind));
  $('start').hidden = true; $('home').hidden = false;
  $('gameName').textContent = gameLabel();
  renderLevels();
  trip = 0; renderRoute();
  while (alive(my)) {
    const q = cfg.games[kind].make(level);
    heard = false;
    stage.innerHTML = q.stage;
    $('controls').innerHTML = q.controls || '';
    if (cfg.hearOptions) hearable();
    setNote(q.text);
    solution = q.solution;
    // Reading puzzles only get a short prompt, unless the parent asked for everything to be read aloud.
    say(q.reading && progress.read === 'always' ? q.text : q.say);
    const wrong = await q.run(my);
    if (wrong === null || !alive(my)) return;
    solution = [];
    trip++;
    const landed = trip >= cfg.steps;
    const saved = G.trial ? Promise.resolve(null)
      : reporter.send({ kid: G.kid.id, game: cfg.id, activity: kind, level, from: q.label, wrongTaps: wrong, heard, landed });
    renderRoute(); sfx.win(); countAnswer();
    const why = q.why && progress.explain !== false ? q.why : null;
    if (why) setNote(why);
    await say(why ? `That's right! ${why}` : pick(cfg.cheers));
    await wait(why ? 900 : 500);
    if (!alive(my)) return;
    if (landed) { await arrive(my, saved); if (!alive(my)) return; continue; }
    // Every few puzzles, a quick bonus question of a different kind.
    const bonus = cfg.bonus && await maybeBonus({ setting: G.kid.math, ...cfg.bonus, level, lower: G.kid.letterCase === 'lower',
      stage, controls: $('controls'), setText: setNote, alive: () => alive(my) });
    if (!alive(my)) return;
    if (bonus) {
      if (!G.trial) reporter.send({ kid: G.kid.id, game: cfg.id, activity: 'bonus', level, from: bonus.label, wrongTaps: bonus.wrong });
      countAnswer();
      setNote(bonus.why);
      await say(`That's right! ${bonus.why}`);
      await wait(700);
      if (!alive(my)) return;
    }
  }
}
// The trip is done: celebrate, count it, and move up a level if that opened one.
async function arrive(my, saved) {
  stage.innerHTML = `<div style="font-size:calc(var(--u) * 1.6);line-height:1">${cfg.arrival.art}</div>`;
  $('controls').innerHTML = '';
  setNote(cfg.arrival.text);
  sfx.toot(); confetti($('app'), cfg.arrival.confetti);
  await say(cfg.arrival.text);
  if (!alive(my)) return;
  const result = await saved, before = reached(game);
  if (result?.[cfg.id]) progress = { ...result[cfg.id], style: progress.style, answers: Math.max(result[cfg.id].answers || 0, progress.answers || 0) }; else if (!G.trial) progress.voyages++;
  renderLevels();
  if (reached(game) > before) {   // this game's next level just opened: carry on there
    level = reached(game);
    renderLevels();
    toast(`🎉 ${cfg.arrival.unlocked}: ${cfg.levels[level]}!`); say(`${cfg.arrival.unlocked}! ${cfg.levels[level]}.`);
    $('gameName').textContent = gameLabel();
  }
  await wait(1800);
  if (!alive(my)) return;
  await askAgain($('app'));
  if (!alive(my)) return;
  stage.textContent = '';
  trip = 0; renderRoute();
}

function renderHome() {
  $('title').textContent = document.title = `${G.kid.name}'s ${cfg.title}`;
  $('homeArt').innerHTML = cfg.styles ? lookArt() : cfg.homeArt();
  cfg.onHome?.(progress);
  if (cfg.styles) {   // progress toward the next look he has not earned yet
    const all = looks(), next = all.findIndex((l, n) => !lookOpen(n)), have = progress.answers || 0;
    $('nextUnlock').hidden = next < 0;
    if (next >= 0) $('nextUnlock').innerHTML = `<span>🔒 ${all[next].name} ${all[next].deco || ''}: ${have} of ${lookCost(next)} puzzles</span>${bar(have, lookCost(next))}`;
  }
  $('tally').textContent = progress.voyages ? cfg.tally(progress.voyages) : '';
  // Each game's tile shows the level that game has reached.
  document.querySelectorAll('[data-game]').forEach(tile => {
    let tag = tile.querySelector('small');
    if (!tag) { tag = document.createElement('small'); tile.append(tag); }
    tag.textContent = `${cfg.levelIcon} ${cfg.levels[reached(tile.dataset.game)]}`;
  });
}
function goHome() {
  run++;
  if (pending) pending.resolve(null);
  playing = false; solution = [];
  cancelBonus(); dropAgain();
  hush();
  stage.textContent = ''; $('controls').textContent = '';
  $('home').hidden = true;
  renderHome();
  $('start').hidden = false;
}

// What to say for an answer button: its words, without the pictures.
const spoken = el => (el?.textContent || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').trim();
// Give every answer with words a speaker button of its own.
function hearable() {
  document.querySelectorAll('#controls .opt').forEach(b => { if (!/\p{L}/u.test(spoken(b))) return;
    const wrap = document.createElement('span'); wrap.className = 'hear-wrap'; b.replaceWith(wrap);
    const ear = document.createElement('button'); ear.type = 'button'; ear.className = 'hear'; ear.dataset.hear = ''; ear.textContent = '🔊'; ear.setAttribute('aria-label', 'Hear: ' + spoken(b));
    wrap.append(b, ear); });
}
export async function startQuest(config) {
  cfg = config;
  $('app').addEventListener('click', e => {
    if (!pending) return;
    const el = e.target.closest(pending.selector);
    if (el && !el.disabled) { audio(); pending.resolve(el); }
  });
  // Tapping the question reads it, and then the answers to choose from.
  $('note').addEventListener('click', () => { audio(); if (noteText) { heard = true; say([noteText, ...(cfg.hearOptions ? [...document.querySelectorAll('#controls .opt')].map(spoken).filter(Boolean) : [])].join(' ... ')); } });
  // A small speaker beside each answer reads that answer without choosing it.
  $('controls').addEventListener('click', e => { const b = e.target.closest('[data-hear]'); if (!b) return;
    e.stopPropagation(); audio(); say(spoken(b.previousElementSibling)); });
  // The big button picks one of the games at random.
  $('go').addEventListener('click', () => { audio(); say(' '); playGame(pick(freeOf(Object.keys(cfg.games)))); });
  document.querySelectorAll('[data-game]').forEach(b => b.addEventListener('click', () => { audio(); say(' '); playGame(b.dataset.game); }));
  $('home').addEventListener('click', goHome);
  if (cfg.styles) {
    installPaints();
    $('openLooks').addEventListener('click', () => { audio(); openLooks(); });
    $('closeLooks').addEventListener('click', () => { $('looks').hidden = true; });
  }
  lockGestures();
  // Lets an automated check see what the game is waiting for and how to solve the puzzle on screen.
  window['__' + cfg.id] = {
    get state() { return { playing, game, level, sea: level, trip, reached: game ? reached(game) : progress.level, levels: progress.levels, voyages: progress.voyages, waiting: pending?.selector || null, bonus: bonusWaiting(), solution, note: noteText, heard }; },
  };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

  let data;
  try { data = await loadKid(); }
  catch { $('startMsg').textContent = cfg.offline; return; }
  if (!data) return;
  Object.assign(G, { kid: data.kid, trial: data.trial });
  useCloudVoice(data.cloudVoice);
  if (data[cfg.id]) progress = { ...progress, ...data[cfg.id] };
  $('trialTag').hidden = !G.trial;
  $('exit').hidden = !data.canExit;
  $('games').href = withQuery('/');
  renderHome();
  $('startMsg').hidden = true;
  $('menu').hidden = false;
  reporter.flush().catch(() => {});
}
