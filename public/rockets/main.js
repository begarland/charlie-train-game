// Math Rockets. Every right answer adds a cell of fuel; five cells and the rocket blasts off.
// Each planet is one skill. The questions (what is asked) are kept apart from the scene (how it is drawn):
// a question is a plain object { mode, label, ask, say, answer, choices, stage }.
import { $, wait, shuffle, pick, rand, sentence, wiggle, confetti, lockGestures } from '/shared/core.js';
import { audio, sfx, say, hush, useCloudVoice } from '/shared/audio.js';
import { loadKid, createReporter, withQuery } from '/shared/session.js';
import { createTracer } from '/shared/trace.js';
import { maybeBonus, cancelBonus, bonusWaiting } from '/shared/bonus.js';
import { askAgain, dropAgain } from '/shared/again.js';
import { freeOf } from '/shared/access.js';
import { installPaints } from '/shared/paints.js';
installPaints();   // the gradients the newer rockets are painted with

const FUEL_TO_LAUNCH = 5;
const SPELL_EVERY = 4;          // every 4th turn an alien beams down a word to trace instead
const ALIEN_WORDS = ['MOON', 'STAR', 'ZAP', 'SUN', 'MARS', 'ONE', 'TWO', 'SIX', 'TEN', 'FOUR', 'FIVE', 'NINE', 'ZERO'];
const ALIEN_COLORS = ['#7be08f', '#ff9ecb', '#8fd3ff', '#ffd166', '#c3a4ff', '#ff9f6b'];
const SNACKS = ['🍪', '🧁', '🍩', '🍎', '🧀', '🍓'];
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

// ---------- drawing ----------
// An alien with any number of eyes from 0 to 6.
function alienSvg(eyes, color) {
  // Up to 3 eyes sit in one row, more in two. From 7 to 10 the eyes are drawn smaller so they all fit.
  const rows = eyes <= 3 ? [eyes] : [Math.ceil(eyes / 2), Math.floor(eyes / 2)];
  const many = eyes > 6, gap = many ? 15 : 22, r = many ? 6.5 : 9.5;
  const dots = rows.flatMap((n, row) => Array.from({ length: n }, (_, i) => {
    const x = 50 + (i - (n - 1) / 2) * gap, y = (rows.length === 1 ? 52 : many ? 47 : 44) + row * (many ? 17 : 21);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#2b2d42" stroke-width="2.5"/><circle cx="${x + 1}" cy="${y + 1}" r="${many ? 2.8 : 4}" fill="#2b2d42"/>`;
  })).join('');
  return `<svg viewBox="0 0 100 112" aria-hidden="true">
    <path d="M36 26 L30 8 M64 26 L70 8" stroke="#2b2d42" stroke-width="4" stroke-linecap="round"/>
    <circle cx="30" cy="7" r="5" fill="${color}" stroke="#2b2d42" stroke-width="3"/><circle cx="70" cy="7" r="5" fill="${color}" stroke="#2b2d42" stroke-width="3"/>
    <path d="M30 100 v8 M70 100 v8" stroke="#2b2d42" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="50" cy="62" rx="40" ry="41" fill="${color}" stroke="#2b2d42" stroke-width="4"/>
    ${dots}<path d="M38 ${eyes > 3 ? 86 : 78} q12 9 24 0" fill="none" stroke="#2b2d42" stroke-width="3.5" stroke-linecap="round"/></svg>`;
}
const alien = (eyes, i = 0, cls = '') => `<button class="alien ${cls}" data-alien="${i}" data-pick="${i}">${alienSvg(eyes, ALIEN_COLORS[(i + colorShift) % ALIEN_COLORS.length])}</button>`;
const pile = (n, snack, gone = 0) => `<div class="pile">${Array.from({ length: n }, (_, i) => `<span class="${i >= n - gone ? 'gone' : ''}">${snack}</span>`).join('')}</div>`;
// Rocket ships, in unlock order (keep the ids in step with lib/rockets.js). The first is free; each of
// the rest unlocks at a number of answers. body/trim/glass/flame are fills; deco rides beside the rocket.
const SHIPS = [
  { id: 'classic', name: 'Star Hopper', body: '#f4f6fb', trim: '#e2483d', glass: '#8fd3f4', flame: '#ffb347' },
  { id: 'blue', name: 'Blue Comet', deco: '☄️', body: '#dbe9ff', trim: '#3d7bea', glass: '#ffd166', flame: '#7fd1ff' },
  { id: 'rainbow', name: 'Rainbow Rocket', deco: '🌈', body: 'url(#g-rainbow)', trim: '#a77bff', glass: '#fff', flame: '#ffe45c' },
  { id: 'glitter', name: 'Glitter Rocket', deco: '✨', sparkle: true, body: 'url(#g-glitter)', trim: '#e0519f', glass: '#fff3c9', flame: '#ff9ed8' },
  { id: 'galaxy', name: 'Galaxy Cruiser', deco: '🪐', body: 'url(#g-galaxy)', trim: '#1b1464', glass: '#c9b6ff', flame: '#e05fb5' },
  { id: 'christmas', name: 'Christmas Rocket', deco: '🎄', body: '#f7f3e8', trim: '#1f8f4e', glass: '#e5484d', flame: '#ffd166' },
  { id: 'candy', name: 'Candy Rocket', deco: '🍭', body: 'url(#g-candy)', trim: '#ff6b9d', glass: '#c8f0e0', flame: '#ffd1e0' },
  { id: 'gold', name: 'Golden Rocket', deco: '👑', sparkle: true, body: 'url(#g-gold)', trim: '#c48a12', glass: '#fff', flame: '#fff0a8' },
  { id: 'jungle', name: 'Jungle Jet', deco: '🌴', body: 'url(#g-jungle)', trim: '#1c6b3c', glass: '#ffe9a8', flame: '#ffb347' },
  { id: 'tiger', name: 'Tiger Rocket', deco: '🐯', body: 'url(#g-tiger)', trim: '#c2570c', glass: '#fff1d6', flame: '#ffd23f' },
  { id: 'ocean', name: 'Ocean Rocket', deco: '🐬', body: 'url(#g-ocean)', trim: '#14507a', glass: '#d6f6ff', flame: '#7ff0d0' },
  { id: 'dino', name: 'Dino Rocket', deco: '🦖', body: 'url(#g-dino)', trim: '#3c7d2a', glass: '#f5e663', flame: '#ff8a3d' },
  { id: 'fire', name: 'Fire Rocket', deco: '🔥', body: 'url(#g-fire)', trim: '#9d0208', glass: '#ffe9a8', flame: '#ffd23f' },
  { id: 'ice', name: 'Ice Rocket', deco: '❄️', sparkle: true, body: 'url(#g-ice)', trim: '#4a90c2', glass: '#fff', flame: '#c9f0ff' },
  { id: 'unicorn', name: 'Unicorn Rocket', deco: '🦄', sparkle: true, body: 'url(#g-unicorn)', trim: '#b28dff', glass: '#fff', flame: '#ffe066' },
  { id: 'robot', name: 'Robot Rocket', deco: '🤖', body: 'url(#g-robot)', trim: '#4b5563', glass: '#7ff0d0', flame: '#ff5d5d' },
];
const rocketSvg = (ship = SHIPS[0]) => `<svg viewBox="0 0 80 150" aria-hidden="true">
  <path class="flame" d="M28 118 Q40 165 52 118 Z" style="fill:${ship.flame}" stroke="#ff6b35" stroke-width="3"/>
  <path d="M12 118 L4 140 L26 124 Z M68 118 L76 140 L54 124 Z" style="fill:${ship.trim}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <path d="M40 4 C66 34 64 86 58 122 L22 122 C16 86 14 34 40 4 Z" style="fill:${ship.body}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <path d="M40 4 C52 18 58 34 60 46 L20 46 C22 34 28 18 40 4 Z" style="fill:${ship.trim}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <circle cx="40" cy="72" r="12" style="fill:${ship.glass}" stroke="#2b2d42" stroke-width="4"/></svg>`
  + (ship.deco ? `<span class="deco">${ship.deco}</span>` : '');

// ---------- questions ----------
let colorShift = 0;
const numberChoices = answer => {
  const near = shuffle([answer - 2, answer - 1, answer + 1, answer + 2].filter(n => n >= 0)).slice(0, 2);
  return [answer, ...near].sort((a, b) => a - b).map(String);
};
const numeric = (mode, label, ask, speak, answer, stage) => ({ mode, label, ask, say: speak, answer: String(answer), choices: numberChoices(answer), stage });

function countEyes(max) {
  const n = rand(1, max);
  return numeric('count', `eyes ${n}`, 'How many eyes?', 'How many eyes does the alien have?', n, alien(n));
}
function countAliens(min, max) {
  const n = rand(min, max);
  return numeric('count', `aliens ${n}`, 'How many aliens?', 'How many aliens can you count?', n,
    `<div class="crowd">${Array.from({ length: n }, (_, i) => alien(rand(1, 2), i, 'small')).join('')}</div>`);
}
function countSnacks(min, max) {
  const n = rand(min, max);
  return numeric('count', `snacks ${n}`, 'How many space snacks?', 'How many space snacks can you count?', n, pile(n, pick(SNACKS)));
}
function feed(min, max) {
  const n = rand(min, max), snack = pick(SNACKS);
  return { mode: 'feed', label: `feed ${n}`, ask: `<span class="big">${n} ${snack}</span> Feed the alien ${n} snack${n === 1 ? '' : 's'}`,
    say: `Feed the alien ${n} snack${n === 1 ? '' : 's'}. Then press yum.`,
    answer: String(n), feed: { n, snack, tray: Math.min(10, n + 3) } };
}
function compare() {
  const a = rand(1, 6); let b = rand(1, 6); while (b === a) b = rand(1, 6);
  const more = Math.random() < .6;
  return { mode: 'compare', label: `${a} ${more ? '>' : '<'} ${b}`, ask: `Which alien has ${more ? 'more' : 'fewer'} eyes?`,
    say: `Which alien has ${more ? 'more' : 'fewer'} eyes? Tap it.`, answer: String((a > b) === more ? 0 : 1),
    stage: alien(a, 0, 'pickable') + alien(b, 1, 'pickable'), pick: true, cheer: 'Yes!' };
}
function addEyes(max) {
  const a = rand(1, Math.min(6, max - 1)), b = rand(1, Math.min(6, max - a));
  return numeric('add', `${a}+${b}`, `<span class="big">${a} + ${b}</span> How many eyes in all?`,
    `This alien has ${a} eyes. That alien has ${b}. How many eyes in all?`, a + b, alien(a, 0) + '<span class="op">+</span>' + alien(b, 1));
}
function addSnacks(max) {
  const a = rand(2, Math.min(10, max - 2)), b = rand(2, Math.min(10, max - a));
  return numeric('add', `${a}+${b}`, `<span class="big">${a} + ${b}</span> How many in all?`, `${a} plus ${b}. How many snacks in all?`, a + b,
    pile(a, SNACKS[0]) + '<span class="op">+</span>' + pile(b, SNACKS[1]));
}
function subSnacks(max) {
  const n = rand(3, max), k = rand(1, n - 1);
  return numeric('sub', `${n}-${k}`, `<span class="big">${n} − ${k}</span> How many are left?`,
    `There are ${n} snacks. The alien eats ${k}. How many are left?`, n - k, alien(2, 0) + pile(n, pick(SNACKS), k));
}

// Numbers up to 100, drawn as bars of ten and single blocks so tens and ones can be counted.
const blocks = (n, color) => `<div class="blocks" style="--b:${color}">${'<i class="ten"></i>'.repeat(Math.floor(n / 10))}<span class="ones">${'<i class="one"></i>'.repeat(n % 10)}</span></div>`;
// Wrong answers that are one off, or ten off, so place value matters.
function bigChoices(answer) {
  const near = shuffle([answer - 10, answer + 10, answer - 1, answer + 1].filter(n => n >= 0 && n <= 100)).slice(0, 2);
  return [answer, ...near].sort((a, b) => a - b).map(String);
}
// Builds a sum drawn with tens-and-ones blocks.
function blockSum(a, b, add) {
  const answer = add ? a + b : a - b;
  return { mode: add ? 'add' : 'sub', label: `${a}${add ? '+' : '-'}${b}`, answer: String(answer), choices: bigChoices(answer),
    ask: `<span class="big">${a} ${add ? '+' : '−'} ${b}</span> ${add ? 'How many in all?' : 'How many are left?'}`,
    say: add ? `${a} plus ${b}. How many in all?` : `${a} take away ${b}. How many are left?`,
    stage: blocks(a, '#7be08f') + `<span class="op">${add ? '+' : '−'}</span>` + blocks(b, add ? '#8fd3ff' : '#ff9ecb') };
}
// Whole tens: count the bars, or add and take away tens.
function countTens() {
  const n = rand(1, 10) * 10;
  const near = shuffle([n - 10, n + 10, n + 20, n - 20].filter(x => x >= 10 && x <= 100)).slice(0, 2);
  return { mode: 'count', label: `tens ${n}`, answer: String(n), choices: [n, ...near].sort((x, y) => x - y).map(String),
    ask: 'Each bar is ten. How many blocks?', say: 'Each bar is ten. Count in tens. How many blocks?', stage: blocks(n, '#ffd166') };
}
function tensSum() {
  const add = Math.random() < .55;
  const a = rand(add ? 1 : 2, add ? 8 : 10) * 10;
  return blockSum(a, rand(1, add ? (100 - a) / 10 : a / 10 - 1) * 10, add);
}
// A two-digit number and a few ones, staying at or under max.
function onesSum(max) {
  const add = Math.random() < .55, b = rand(1, 9);
  return blockSum(add ? rand(11, max - b) : rand(11, max), b, add);
}
function fullSum() {
  const add = Math.random() < .55, a = rand(11, 89);
  return blockSum(a, add ? rand(10, 100 - a) : rand(10, a), add);
}

// One entry per planet, in the same order as lib/rockets.js. make() returns the next question for that planet.
const PLANETS = [
  { name: 'Moon', color: '#cfd3dc', make: () => pick([() => countEyes(5), () => countAliens(1, 5), () => feed(1, 5)])() },
  { name: 'Mercury', color: '#b9a48c', make: () => pick([() => countAliens(5, 10), () => countSnacks(6, 10), () => feed(4, 8), () => countEyes(6)])() },
  { name: 'Venus', color: '#e8c26a', make: compare },
  { name: 'Mars', color: '#e2725b', make: () => pick([() => addEyes(5), () => addEyes(10), () => addEyes(10)])() },
  { name: 'Jupiter', color: '#d9a066', make: () => subSnacks(10) },
  { name: 'Saturn', color: '#e3c98f', make: () => pick([() => addSnacks(20), () => subSnacks(20)])() },
  { name: 'Uranus', color: '#8fd6d9', make: () => pick([countTens, tensSum, tensSum])() },
  { name: 'Neptune', color: '#5b7fe0', make: () => onesSum(50) },
  { name: 'Pluto', color: '#b69ad6', make: () => pick([tensSum, () => onesSum(100), fullSum, fullSum])() },
];

// ---------- side games ----------
// How big the numbers get in the side games follows the kid's planet.
const SKILL_MAX = [5, 10, 10, 10, 10, 20, 100, 50, 100];
const skillMax = () => SKILL_MAX[Math.min(rockets.level, SKILL_MAX.length - 1)];
const tensOnly = () => rockets.level === 6;
const word = n => NUMBER_WORDS[n] || String(n);

// Number hunt: six number cards. Listen for the number, then find it. Look-alikes share the screen.
// The picture above each card always matches its number: an alien with that many eyes up to 10,
// and bars of ten with single blocks for bigger numbers.
function numberHunt() {
  const max = skillMax(), step = tensOnly() ? 10 : 1;
  const target = rand(1, max / step) * step;
  const swapped = target > 9 ? Number(String(target).split('').reverse().join('')) : -1;
  const lookalikes = [swapped, target - step, target + step, target + 10, target - 10, target + 2 * step, target - 2 * step];
  const others = [...new Set([...lookalikes, ...Array.from({ length: 12 }, () => rand(0, max / step) * step)])]
    .filter(n => n >= 0 && n <= Math.max(max, 10) && n !== target).slice(0, 5);
  const cards = shuffle([target, ...others]);
  return { mode: 'find', label: `find ${target}`, answer: String(target), pick: true,
    ask: 'Find the number you hear', say: `Find ${word(target)}.`, cheer: `Yes! ${word(target)}`,
    reveal: `Find <span class="big">${target}</span>`,
    stage: `<div class="cards">${cards.map((n, i) => `<button class="card" data-pick="${n}">${n <= 10 ? alienSvg(n, ALIEN_COLORS[i % ALIEN_COLORS.length]) : `<div class="mini">${blocks(n, ALIEN_COLORS[i % ALIEN_COLORS.length])}</div>`}<span>${n}</span></button>`).join('')}</div>` };
}

// Space hops: the rocket sits on a number line. Hop forward (or back) and tap where it lands.
function spaceHops() {
  const max = skillMax(), tens = max > 20;
  const step = tens ? 10 : 1, top = tens ? 100 : max <= 10 ? 10 : 20;
  const back = Math.random() < .5;   // half the turns hop backwards, which is taking away
  const hops = rand(1, tens ? 3 : top === 10 ? 3 : 5);
  const start = (back ? rand(hops, top / step) : rand(0, top / step - hops)) * step;
  const land = start + (back ? -1 : 1) * hops * step;
  const unit = tens ? (hops === 1 ? 'ten' : 'tens') : '';
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  return { mode: 'line', label: `${start}${back ? '-' : '+'}${hops * step}`, answer: String(land), pick: true,
    ask: `Start at <span class="big">${start}</span> Hop <span class="big">${hops}</span> ${unit} ${back ? 'back' : 'more'}`,
    say: `Start at ${start}. Hop ${hops} ${unit} ${back ? 'back' : 'more'}. Where do you land?`, cheer: `Yes! ${word(land)}`,
    stage: `<div class="line" style="--ticks:${ticks.length}">${ticks.map(n => `<button class="tick${n === start ? ' start' : ''}" data-pick="${n}"><i></i><span>${n}</span></button>`).join('')}
      <span class="hopper" style="--at:${ticks.indexOf(start)}">🚀</span></div>`,
    // After the right answer the rocket flies along the line to where it lands.
    after: async () => { $('stage').querySelector('.hopper')?.style.setProperty('--at', ticks.indexOf(land)); sfx.zap(); await wait(900); } };
}

// Patterns: what comes next? Pictures on the early planets, then counting on, back, and in twos, fives and tens.
const PATTERN_PICS = [['🌕', '🪐'], ['⭐', '🚀'], ['👽', '🛸'], ['☄️', '🌍', '⭐'], ['🚀', '🪐', '👽']];
function patternTiles(shown) {
  return `<div class="pattern${shown.length > 4 ? ' long' : ''}">${shown.map(x => `<span class="tile">${x}</span>`).join('')}<span class="tile ask">?</span></div>`;
}
function picturePattern() {
  const pics = pick(PATTERN_PICS), unit = pics.length === 2 ? pick([[0, 1], [0, 0, 1], [0, 1, 1]]) : [0, 1, 2];
  const seq = Array.from({ length: 6 }, (_, i) => pics[unit[i % unit.length]]);
  const choices = shuffle([...new Set([...pics, pick(['🌙', '☀️'])])]);
  return { mode: 'pattern', label: `pics ${unit.join('')}`, answer: seq[5], choices, ask: 'What comes next?', say: 'What comes next in the pattern?',
    cheer: 'Yes!', stage: patternTiles(seq.slice(0, 5)) };
}
function numberPattern() {
  const max = skillMax(), level = rockets.level;
  const steps = level >= 6 ? [10, 5, 2, -10, -5] : level === 5 ? [1, 2, 2, -1, -2] : level >= 3 ? [1, 1, -1] : [1];
  const step = pick(steps), size = Math.abs(step);
  const lowest = rand(0, Math.max(0, Math.floor((max - 4 * size) / size))) * (size > 1 ? size : 1);
  const up = Array.from({ length: 5 }, (_, i) => lowest + i * size);
  const seq = step > 0 ? up : [...up].reverse();
  const answer = seq[4];
  // Tempting wrong answers first, then plain neighbours so there are always three buttons.
  const near = [...shuffle([answer + 1, answer - 1, answer + size, answer - size, answer + 2 * size]), answer + 2, answer + 3, answer + 4]
    .filter(n => n >= 0 && n !== answer && n !== seq[3]);
  const choices = [...new Set([answer, ...near])].slice(0, 3).sort((a, b) => a - b).map(String);
  return { mode: 'pattern', label: `${seq[0]} by ${step}`, answer: String(answer), choices, ask: 'What comes next?',
    say: `What comes next? ${seq.slice(0, 4).join(', ')}.`, cheer: `Yes! ${word(answer)}`, stage: patternTiles(seq.slice(0, 4)) };
}
// Space shop: pay the price with space money, or work out the change. It has its own ladder of levels
// (keep the order in step with SHOP_LEVELS in lib/rockets.js). Money is counted in space coins, like cents:
// a space penny is 1, a nickel 5, a dime 10, a quarter 25, and a space dollar is 100. Bills are $1, $5, $10 and $20.
const SHOP_ITEMS = [['🍪', 'cookie'], ['🧃', 'juice'], ['🍎', 'apple'], ['🧸', 'teddy'], ['🎈', 'balloon'], ['🍕', 'pizza'], ['🪀', 'yo-yo'], ['🛸', 'toy spaceship']];
const COIN_NAMES = { 1: 'penny', 5: 'nickel', 10: 'dime', 25: 'quarter' };
const COINS = [1, 5, 10, 25];
// min/max are prices in space coins. step is the smallest price step. dollars: show prices as $; cents: always show .00
const SHOPS = [
  { name: 'Penny shop', coin: 1, wallet: [1], min: 1, max: 10, total: true },
  { name: 'Nickel shop', coin: 5, wallet: [1, 5], min: 5, max: 25, total: true },
  { name: 'Dime shop', coin: 10, wallet: [1, 5, 10], min: 10, max: 50, total: true },
  { name: 'Quarter shop', coin: 25, wallet: COINS, min: 25, max: 100 },
  { name: 'Change shop', icon: '💱', wallet: COINS, min: 5, max: 100, change: [25, 50, 75, 100],
    intro: ['The change shop! Pay, or work out the change.', 'Welcome to the change shop. Sometimes you pay. Sometimes you work out the change.'] },
  { name: 'Dollar shop', icon: '$1', wallet: [100, 500], min: 100, max: 2000, step: 100, dollars: true, total: true, show: [100],
    intro: ['A space dollar is worth <span class="big">100</span> space coins', 'This is a space dollar. It is worth 100 space coins.'] },
  { name: 'Big bill shop', icon: '$20', wallet: [100, 500, 1000, 2000], min: 500, max: 10000, step: 100, dollars: true, show: [500, 1000, 2000],
    intro: ['Bigger space dollars: <span class="big">5, 10, 20</span>', 'Here are bigger space dollars. Five, ten, and twenty.'] },
  { name: 'Dollars and coins shop', icon: '$¢', wallet: [100, 500, ...COINS], min: 105, max: 1000, step: 5, dollars: true, cents: true, show: [100, 25, 10],
    intro: ['Space dollars and space coins together', 'Now use space dollars and space coins together.'] },
  { name: 'Dollar change shop', icon: '💱$', wallet: [100, 500, 1000, ...COINS], min: 105, max: 2000, step: 5, dollars: true, cents: true, change: [500, 1000, 2000],
    show: [500, 1000, 2000], intro: ['The dollar change shop! Pay, or work out the change.', 'Welcome to the dollar change shop. Sometimes you pay. Sometimes you work out the change.'] },
];
let shopLevel = 0;                  // the level being played now
const shopSeen = new Set();         // levels already introduced this visit
const shopReached = () => G.trial ? SHOPS.length - 1 : Math.min(rockets.shopLevel || 0, SHOPS.length - 1);
// How an amount is written on a price tag, and how it is said aloud.
// A parent can ask for every price to be written with a decimal ($0.91) instead of as a count of coins (91).
const decimals = () => G.kid?.shopDecimal === 'always';
const price$ = (n, shop = SHOPS[shopLevel]) => decimals() ? '$' + (n / 100).toFixed(2) : !shop.dollars ? String(n) : shop.cents || n % 100 ? '$' + (n / 100).toFixed(2) : '$' + n / 100;
function sayMoney(n, shop = SHOPS[shopLevel]) {
  if (!shop.dollars) return `${word(n)} space coin${n === 1 ? '' : 's'}`;
  const d = Math.floor(n / 100), c = n % 100;
  return [d ? `${d} space dollar${d === 1 ? '' : 's'}` : '', c ? `${c} space coin${c === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ') || 'nothing';
}
// One coin or bill as a button.
const coin = (value, attr = '', extra = '') => value >= 100
  ? `<button class="bill b${value / 100} ${extra}" ${attr}>$${value / 100}</button>`
  : `<button class="coin c${value} ${extra}" ${attr}>${value}${SHOPS[shopLevel].dollars || decimals() ? '¢' : ''}</button>`;
const moneyName = v => v >= 100 ? `${v / 100} dollar bill` : `space ${COIN_NAMES[v]}`;
function moneyChoices(answer, shop) {
  const jumps = shop.dollars ? (shop.cents ? [100, -100, 25, -25, 10, -10, 5, -5] : [100, -100, 200, -200, 500]) : [10, -10, 1, -1];
  const near = shuffle(jumps.map(j => answer + j).filter(n => n >= 0)).slice(0, 2);
  return [answer, ...near].sort((x, y) => x - y).map(n => price$(n, shop));
}
function spaceShop() {
  const shop = SHOPS[shopLevel], step = shop.step || 1;
  const [pic, name] = pick(SHOP_ITEMS);
  const price = rand(shop.min / step, shop.max / step) * step;
  const tag = price$(price);
  // In a change shop, half the turns ask for the change.
  const payWith = (shop.change || []).filter(n => n > price).slice(0, 2);
  if (payWith.length && Math.random() < .5) {
    const paid = pick(payWith), change = paid - price;
    const handed = shop.dollars ? coin(paid, 'disabled') : coin(25, 'disabled').repeat(paid / 25);
    return { mode: 'shop', label: `change ${paid}-${price}`, answer: price$(change), choices: moneyChoices(change, shop),
      ask: `<span class="big">${price$(paid)} − ${tag}</span> Change?`,
      say: `The ${name} costs ${sayMoney(price)}. The alien pays ${sayMoney(paid)}. How much change?`, cheer: `Yes! ${sayMoney(change)}`,
      stage: `<span class="item">${pic}<b>${tag}</b></span><span class="op">←</span><div class="paid">${handed}</div>` };
  }
  return { mode: 'shop', label: `pay ${price}`, answer: String(price),
    ask: `${pic} costs <span class="big">${tag}</span>`,
    say: `The ${name} costs ${sayMoney(price)}. Pay ${sayMoney(price)}.`,
    cheer: `Thank you for ${sayMoney(price)}!`, showTotal: G.kid.shopTotal === 'show' ? true : G.kid.shopTotal === 'hide' ? false : !!shop.total, cap: shop.max * 2,
    submit: 'Pay ✓', wrongSay: v => `That is ${sayMoney(v)}. The price is ${sayMoney(price)}.`, totalText: price$,
    stage: `<div class="shop"><div class="row"><span class="item">${pic}<b>${tag}</b></span>
        <div class="tray"><div id="tally" aria-label="Money paid"></div><span class="total" id="total"></span></div></div>
      <div class="wallet${shop.wallet.length > 5 ? ' many' : ''}">${shop.wallet.map(c => coin(c, `data-add="${c}" aria-label="Add a ${moneyName(c)}"`)).join('')}</div></div>`,
    tallyHtml: items => items.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).map(([v, i]) => coin(v, `data-take="${i}" aria-label="Take back a ${moneyName(v)}"`)).join('') };
}
// The row of shop levels at the side of the screen, and progress toward the next one.
function renderShopTabs() {
  const box = $('levelTabs');
  box.textContent = '';
  SHOPS.forEach((shop, i) => {
    const locked = i > shopReached();
    const b = document.createElement('button');
    b.className = 'level'; b.disabled = locked; b.dataset.shop = i;
    b.setAttribute('aria-pressed', i === shopLevel);
    b.setAttribute('aria-label', shop.name + (locked ? ', locked' : ''));
    b.innerHTML = locked ? '🔒' : shop.icon ? `<i class="tag">${shop.icon}</i>` : `<i class="coin c${shop.coin}">${shop.coin}</i>`;
    b.addEventListener('click', () => { if (i !== shopLevel) { shopLevel = i; playGame('shop'); } });
    box.append(b);
  });
  if (!G.trial && shopLevel === shopReached() && shopLevel < SHOPS.length - 1) {
    const goal = document.createElement('span');
    goal.className = 'goal'; goal.textContent = `⭐ ${Math.min(rockets.shopDone || 0, rockets.shopNeed)} / ${rockets.shopNeed}`;
    box.append(goal);
  }
  box.hidden = false;
}
// The first time a level is opened, meet its new coin or bill.
async function introduceCoin(my) {
  const shop = SHOPS[shopLevel];
  if (shopSeen.has(shopLevel)) return;
  shopSeen.add(shopLevel);
  $('choices').hidden = true;
  if (shop.intro) {
    $('stage').innerHTML = `<div class="paid">${(shop.show || shop.wallet).map(c => coin(c, 'disabled', 'large')).join('')}</div>`;
    setAsk(...shop.intro);
  } else {
    $('stage').innerHTML = coin(shop.coin, 'disabled', 'huge');
    setAsk(`A space ${COIN_NAMES[shop.coin]} is worth <span class="big">${shop.coin}</span>`, `This is a space ${COIN_NAMES[shop.coin]}. It is worth ${shop.coin}.`);
  }
  await wait(3800);
}

// Number builder: make the number from bars of ten and single blocks.
function numberBuilder() {
  const max = skillMax(), step = tensOnly() ? 10 : 1;
  const target = rand(max > 10 ? 2 : 1, max / step) * step;
  const tens = max > 10;
  return { mode: 'build', label: `build ${target}`, answer: String(target),
    ask: `Build <span class="big">${target}</span>`, say: tens ? `Build ${target} with tens and ones.` : `Build ${target} with blocks.`,
    cheer: `Yes! ${word(target)}`, showTotal: true,
    submit: 'Done ✓', wrongSay: v => `That is ${v}. Build ${target}.`,
    stage: `<div class="builder"><div class="row"><div class="blocks big" id="tally" style="--b:#7be08f" aria-label="Your blocks"></div><span class="total" id="total"></span></div>
      <div class="wallet">${tens ? '<button class="adder" data-add="10" aria-label="Add a ten"><i class="ten"></i>+10</button>' : ''}
        ${step === 1 ? '<button class="adder" data-add="1" aria-label="Add a one"><i class="one"></i>+1</button>' : ''}</div></div>`,
    tallyHtml: items => {
      const at = v => items.map((x, i) => [x, i]).filter(([x]) => x === v);
      return at(10).map(([, i]) => `<button class="ten" data-take="${i}" aria-label="Take away a ten"></button>`).join('')
        + `<span class="ones">${at(1).map(([, i]) => `<button class="one" data-take="${i}" aria-label="Take away a one"></button>`).join('')}</span>`;
    } };
}

// Fuel stacks: multiplication and division as equal groups. "We need 15 fuel rods": load stacks that are all the same size
// until they make the number. Five stacks of 3 and three stacks of 5 are both right.
function fuelStacks() {
  // Normally his planet decides how hard this is; a parent can hold it at hands-on, mixed, or sums.
  const L = { hands: 0, mixed: 4, sums: 8 }[G.kid.stacksStyle] ?? rockets.level;
  const pool = L <= 2 ? [2, 5, 10] : L <= 5 ? [2, 3, 4, 5, 10] : [2, 3, 4, 5, 6, 7, 8, 9, 10];
  const most = L <= 2 ? 5 : L <= 5 ? 6 : 10;
  const size = pick(pool), groups = rand(2, most), target = size * groups;
  // Early planets: no sums yet. He loads real rods into stacks, so he sees what "3 stacks of 2" and "6 shared into 3" look like.
  // Middle planets keep the sharing by hand as one of the turns.
  const roll = Math.random();
  if (L <= 2 || (L <= 5 && roll < .3)) {
    const small = L <= 2, s2 = small ? pick([2, 2, 3, 4, 5]) : size, g2 = small ? rand(2, Math.max(2, Math.min(4, Math.floor(12 / s2)))) : Math.min(groups, 5), all = s2 * g2;
    const guided = small && Math.random() < .55;
    return guided
      ? { mode: 'stacks', label: `load ${g2}x${s2}`, answer: String(all), submit: 'Load ✓', bay: { pile: all, stacks: g2, cap: s2, guided: true },
          ask: `Load <span class="big">${g2}</span> stacks of <span class="big">${s2}</span>`, say: `Load ${g2} stacks of ${s2} fuel rods. Tap the rods to load them.`,
          cheer: `Yes! ${g2} stacks of ${s2}.`, hint: () => `Keep loading. ${s2} rods in every stack.` }
      : { mode: 'stacks', label: `share ${all}/${g2}`, answer: String(s2), submit: 'Load ✓', bay: { pile: all, stacks: g2, cap: null, guided: false },
          ask: `Share <span class="big">${all}</span> rods into <span class="big">${g2}</span> stacks`, say: `Share ${all} fuel rods into ${g2} stacks. Tap a stack to put a rod in it. Make every stack the same.`,
          cheer: `Yes! ${s2} in each stack.`, hint: b => b.pile ? 'Use all the rods.' : 'Every stack needs the same number. Tap a rod to take it back.' };
  }
  // Some turns go the other way: the rods are already in equal stacks, and he works out how many are in each.
  if (roll > .6) {
    const stacks = Array.from({ length: groups }, () => `<span class="rods">${'<i></i>'.repeat(size)}</span>`).join('');
    const wrong = shuffle([size + 1, size - 1, size + 2, groups].filter(n => n > 0 && n !== size)).filter((n, i, all) => all.indexOf(n) === i).slice(0, 2);
    return { mode: 'stacks', label: `share ${target}/${groups}`, answer: String(size), choices: [size, ...wrong].sort((x, y) => x - y).map(String),
      ask: `<span class="big">${target} ÷ ${groups}</span> How many in each stack?`,
      say: `${target} fuel rods in ${groups} equal stacks. How many in each stack?`, cheer: `Yes! ${size} in each stack.`,
      // Early on the stacks are drawn so he can count one; later only the numbers show.
      stage: L <= 5 ? `<div class="rack shared">${stacks}</div>` : `<div class="share-sum"><b>${target}</b><span>🔋</span><i>÷</i><b>${groups}</b><span>🚀</span></div>` };
  }
  const offered = [...shuffle(pool.filter(x => x !== size)).slice(0, 2), size].sort((x, y) => x - y);
  let nagged = 0;
  return { mode: 'stacks', label: `stacks ${target}`, answer: String(target),
    ask: `<span class="big">${target}</span> fuel rods to load`,
    say: `We need ${target} fuel rods. Load stacks that are all the same size.`,
    cheer: `Yes! ${target} fuel rods.`, showTotal: L <= 5, cap: target + 10,
    submit: 'Load ✓', wrongSay: v => `That is ${v}. We need ${target}.`,
    // Equal groups only: once a stack is in, the other sizes wait until the rack is empty again.
    canAdd: (items, v) => !items.length || items[0] === v,
    refused: () => { if (Date.now() - nagged > 6000) { nagged = Date.now(); say('Use stacks that are all the same size. Tap a stack to take it away.'); } },
    onTally: items => $('stage').querySelectorAll('[data-add]').forEach(b => b.classList.toggle('dim', items.length > 0 && Number(b.dataset.add) !== items[0])),
    totalFull: items => items.length ? `${items.length} × ${items[0]} = ${items.length * items[0]}` : '= 0',
    stage: `<div class="builder stacks"><div class="row"><div class="rack" id="tally" aria-label="Your stacks"></div><span class="total" id="total"></span></div>
      <div class="wallet">${offered.map(n => `<button class="adder" data-add="${n}" aria-label="Add a stack of ${n}"><span class="rods">${'<i></i>'.repeat(n)}</span>+${n}</button>`).join('')}</div></div>`,
    tallyHtml: items => items.map((v, i) => `<button class="rods" data-take="${i}" aria-label="Take away a stack of ${v}">${'<i></i>'.repeat(v)}</button>`).join('') };
}

const GAMES = {
  stacks: { name: 'Fuel stacks', make: fuelStacks },
  shop: { name: 'Space shop', make: spaceShop },
  build: { name: 'Number builder', make: numberBuilder },
  find: { name: 'Number hunt', make: numberHunt },
  line: { name: 'Space hops', make: spaceHops },
  pattern: { name: 'Patterns', make: () => rockets.level <= 1 || (rockets.level <= 4 && Math.random() < .3) ? picturePattern() : numberPattern() },
};

// ---------- state ----------
const G = { kid: null, trial: false, canExit: false };
let rockets = { level: 0, flights: [], flightsToUnlock: 2, answers: 0, shipTiers: [5, 10, 15, 20, 25, 35, 50], ship: 'classic' };
let ship = SHIPS[0];
let planet = 0, fuel = 0, playing = false;
let run = 0, pending = null, askText = '';
const app = $('app');
const alive = my => my === run;
const reporter = createReporter();
const lastReached = () => G.trial ? PLANETS.length - 1 : Math.min(rockets.level, PLANETS.length - 1);

function waitFor(what, extra = {}) {
  return new Promise(resolve => { pending = { what, ...extra, resolve(v) { pending = null; resolve(v); } }; });
}
function report(q, wrongTaps, launched, activity) {
  if (G.trial) return Promise.resolve(null);
  answered();
  return reporter.send({ kid: G.kid.id, game: 'rockets', planet, activity, shopLevel: activity === 'shop' ? shopLevel : undefined,
    mode: q.mode, from: q.label, to: q.answer, wrongTaps, launched });
}
const tracer = createTracer({ tolerance: () => ({ easy: 15, medium: 11, strict: 8 }[G.kid.traceLevel] || 15), onHear: word => say(word.toLowerCase()) });

// ---------- rocket ships ----------
const shipCost = n => n === 0 ? 0 : rockets.shipTiers[n - 1];
const shipUnlocked = n => G.trial || rockets.answers >= shipCost(n);   // a parent's trial can try every rocket
const bar = (have, need) => `<span class="bar"><i style="width:${Math.min(100, Math.round(100 * have / need))}%"></i></span>`;
function applyShip(id) {
  const n = SHIPS.findIndex(s => s.id === id);
  ship = n >= 0 && shipUnlocked(n) ? SHIPS[n] : SHIPS[0];
  $('rocket').innerHTML = rocketSvg(ship);
  $('rocket').classList.toggle('sparkle', !!ship.sparkle);
}
// Counts an answer toward the next rocket, and announces a rocket the moment it unlocks.
function answered() {
  rockets.answers++;
  const earned = SHIPS.filter((s, n) => n > 0 && rockets.shipTiers[n - 1] === rockets.answers);
  if (earned.length) { toast(`🎉 New rocket: ${earned.map(s => `${s.name} ${s.deco || ''}`).join(', ')}`); confetti(app, ['⭐', '🚀', '✨']); }
}
function openShips() {
  const list = $('shipList');
  list.textContent = '';
  SHIPS.forEach((s, n) => {
    const locked = !shipUnlocked(n), need = shipCost(n);
    const b = document.createElement('button');
    b.className = 'planet-tile ship-tile' + (s.id === ship.id ? ' on' : '') + (locked ? ' locked' : '');
    b.disabled = locked; b.dataset.ship = s.id;
    b.innerHTML = `<span class="mini">${rocketSvg({ ...s, deco: '' })}</span><b>${s.name} ${s.deco || ''}</b>`
      + (locked ? `${bar(rockets.answers, need)}<span>🔒 ${rockets.answers} of ${need} answers</span>` : `<span>${s.id === ship.id ? 'Yours' : 'Tap to fly'}</span>`);
    b.addEventListener('click', () => {
      applyShip(s.id); sfx.zap(); renderHome(); openShips();
      if (!G.trial) fetch('/api/style', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kid: G.kid.id, ship: s.id }) }).catch(() => {});
    });
    list.append(b);
  });
  $('ships').hidden = false;
}

// ---------- scene ----------
function setAsk(html, speak) {
  const el = $('ask');
  el.innerHTML = sentence(html);
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  askText = speak;
  say(speak);
}
function renderFuel() {
  $('fuel').innerHTML = Array.from({ length: FUEL_TO_LAUNCH }, (_, i) => `<i class="${i < fuel ? 'full' : ''}"></i>`).join('');
}
function setPlanet(i) {
  planet = i;
  app.style.setProperty('--planet', PLANETS[i].color);
  $('planetName').textContent = '🪐 ' + PLANETS[i].name;
}
function showChoices(labels) {
  const box = $('choices');
  box.textContent = '';
  for (const label of labels) {
    const b = document.createElement('button');
    b.className = 'choice'; b.textContent = label; b.dataset.label = label;
    box.append(b);
  }
  box.hidden = false;
}
function toast(text) {
  const el = $('toast');
  el.textContent = text; el.hidden = false;
  setTimeout(() => { el.hidden = true; }, 4000);
}

// ---------- asking ----------
// Shows one question and waits until it is answered correctly. Returns the number of wrong tries, or null if play stopped.
async function askQuestion(my, q) {
  colorShift = rand(0, 5);
  $('choices').hidden = true;
  $('stage').innerHTML = q.feed ? feedStage(q.feed) : q.stage;
  setAsk(q.ask, q.say);
  let wrong = 0;
  $('stage').classList.toggle('show-total', !!q.showTotal);
  if (q.bay) {   // load loose rods into stacks by hand, then press the button to check
    bay = { ...q.bay, total: q.bay.pile, count: Array(q.bay.stacks).fill(0) }; renderBay();
    $('choices').innerHTML = `<button class="choice yum" data-submit="1">${q.submit}</button>`;
    $('choices').hidden = false;
    for (;;) {
      const pressed = await waitFor('submit', { expect: q.answer, bay: true });
      if (!alive(my) || pressed === null) { bay = null; return null; }
      if (bayDone()) break;
      wrong++; sfx.boop(); wiggle($('stage').querySelector('.bay'));
      say(q.hint(bay));
    }
    bay = null;
  } else if (q.submit) {   // put coins or blocks down, then press the button to check
    tally = []; tallyOf = q; renderTally();
    $('choices').innerHTML = `<button class="choice yum" data-submit="1">${q.submit}</button>`;
    $('choices').hidden = false;
    for (;;) {
      const total = await waitFor('submit', { expect: q.answer });
      if (!alive(my) || total === null) return null;
      if (String(total) === q.answer) break;
      wrong++; sfx.boop(); wiggle($('tally'));
      say(q.wrongSay(total));
      if (wrong >= 2) $('stage').classList.add('show-total');   // after two misses, show the running total
    }
  } else if (q.feed) {
    showYum();
    for (;;) {
      const fed = await waitFor('feed', { expect: q.feed.n });
      if (!alive(my) || fed === null) return null;
      if (fed === q.feed.n) break;
      wrong++; sfx.boop(); wiggle($('stage').querySelector('.alien'));
      say(`That is ${fed}. I want ${q.feed.n}.`);
    }
  } else if (q.pick) {   // tap the right thing on the stage: an alien, a number card, a spot on the number line
    for (;;) {
      const el = await waitFor('pick', { expect: q.answer });
      if (!alive(my) || el === null) return null;
      if (el.dataset.pick === q.answer) break;
      wrong++; sfx.boop(); wiggle(el);
      if (wrong === 1 && q.reveal) $('ask').innerHTML = q.reveal;
      if (wrong >= 2) $('stage').querySelector(`[data-pick="${q.answer}"]`).classList.add('right');
    }
  } else {
    showChoices(q.choices);
    for (;;) {
      const choice = await waitFor('choice', { expect: q.answer });
      if (!alive(my) || choice === null) return null;
      if (choice.dataset.label === q.answer) break;
      wrong++; sfx.boop(); wiggle(choice);
      if (wrong >= 2) $('choices').querySelector(`[data-label="${q.answer}"]`).classList.add('right');
    }
  }
  $('choices').hidden = true;
  sfx.win();
  // Let the whole sentence finish ("Thank you for seven space coins!") before the next question starts talking.
  const why = G.kid.explainRockets !== false && explain(q);
  if (why) $('ask').innerHTML = sentence(why);   // keep the reason on the sign while it is read out
  const cheered = say(why ? `That's right! ${why}` : q.cheer || `Yes! ${NUMBER_WORDS[q.answer] || q.answer}`);
  if (q.after) await q.after();
  await cheered;
  return wrong;
}

// Fuel stacks by hand: loose rods in a pile on the left, stacks to load on the right.
let bay = null, bayNag = 0;
function renderBay() {
  const rod = attr => `<i ${attr}></i>`, tallest = bay.cap || Math.max(2, ...bay.count, Math.ceil(bay.total / bay.count.length));
  $('stage').innerHTML = `<div class="deal">
    <div class="pile" aria-label="Rods to load">${rod('data-rod="1"').repeat(bay.pile)}</div>
    <span class="op">→</span>
    <div class="bay">${bay.count.map((n, i) => `<div class="frame" data-stack="${i}" role="button" aria-label="Stack ${i + 1}: ${n} rod${n === 1 ? '' : 's'}" style="--tall:${tallest}">
      ${bay.guided ? rod('class="slot"').repeat(bay.cap - n) : ''}${rod(`data-back="${i}"`).repeat(n)}</div>`).join('')}</div></div>`;
}
function bayTap(e) {
  const back = e.target.closest('[data-back]'), stack = e.target.closest('[data-stack]'), loose = e.target.closest('[data-rod]');
  const room = i => bay.pile > 0 && (!bay.cap || bay.count[i] < bay.cap);
  if (back) { bay.count[Number(back.dataset.back)]--; bay.pile++; sfx.tick(); }
  else if (stack && room(Number(stack.dataset.stack))) { bay.count[Number(stack.dataset.stack)]++; bay.pile--; sfx.tick(bay.total - bay.pile); }
  else if (loose && bay.guided) { const i = bay.count.findIndex((n, k) => room(k)); if (i >= 0) { bay.count[i]++; bay.pile--; sfx.tick(bay.total - bay.pile); } }
  else if (loose && Date.now() - bayNag > 5000) { bayNag = Date.now(); say('Tap a stack to put a rod in it.'); wiggle($('stage').querySelector('.bay')); return; }
  else return;
  renderBay();
}
const bayDone = () => bay.pile === 0 && bay.count.every(n => n === bay.count[0]);

// Coins or blocks put down so far in the shop and the builder.
let tally = [], tallyOf = null;
const tallySum = () => tally.reduce((sum, v) => sum + v, 0);
function renderTally() {
  $('tally').innerHTML = tallyOf.tallyHtml(tally);
  $('total').textContent = tallyOf.totalFull ? tallyOf.totalFull(tally) : '= ' + (tallyOf.totalText ? tallyOf.totalText(tallySum()) : tallySum());
  tallyOf.onTally?.(tally);
}

// The reason behind a right answer, said after it when explanations are on ("3 and 4 make 7.").
// It is worked out from the question's label, so every game gets one without each builder repeating it.
const countUp = n => Array.from({ length: n }, (_, i) => i + 1).join(', ');
const things = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;
function tensAndOnes(n) {
  const tens = Math.floor(n / 10), ones = n % 10;
  return [tens ? things(tens, 'ten') : '', ones ? things(ones, 'one') : ''].filter(Boolean).join(' and ') || 'nothing';
}
function explain(q) {
  const label = q.label; let m;
  if ((m = label.match(/^eyes (\d+)$/))) return `${countUp(+m[1])}. The alien has ${things(+m[1], 'eye')}.`;
  if ((m = label.match(/^(aliens|snacks) (\d+)$/))) return `${countUp(+m[2])}. There ${m[2] === '1' ? 'is' : 'are'} ${things(+m[2], m[1].slice(0, -1))}.`;
  if ((m = label.match(/^feed (\d+)$/))) return `${countUp(+m[1])}. That is ${things(+m[1], 'snack')}.`;
  if ((m = label.match(/^(\d+) ([<>]) (\d+)$/))) {
    const [big, small] = [Math.max(+m[1], +m[3]), Math.min(+m[1], +m[3])];
    return `One alien has ${things(big, 'eye')}. The other has ${small}. ${m[2] === '>' ? `${big} is more than ${small}` : `${small} is less than ${big}`}.`;
  }
  if ((m = label.match(/^tens (\d+)$/))) return `Count in tens: ${Array.from({ length: m[1] / 10 }, (_, i) => (i + 1) * 10).join(', ')}. There are ${m[1]} blocks.`;
  if ((m = label.match(/^load (\d+)x(\d+)$/))) return `${things(+m[1], 'stack')} of ${m[2]} make ${m[1] * m[2]}. ${m[1]} times ${m[2]} is ${m[1] * m[2]}.`;
  if ((m = label.match(/^share (\d+)\/(\d+)$/))) return `${m[1]} shared into ${things(+m[2], 'stack')} is ${m[1] / m[2]} in each. ${m[2]} times ${m[1] / m[2]} is ${m[1]}.`;
  if ((m = label.match(/^stacks (\d+)$/)) && tally.length) return `${things(tally.length, 'stack')} of ${tally[0]} make ${m[1]}. ${tally.length} times ${tally[0]} is ${m[1]}.`;
  if ((m = label.match(/^(find|build) (\d+)$/))) return +m[2] >= 10 ? `${m[2]} is ${tensAndOnes(+m[2])}.` : `That is ${m[2]}.`;
  if ((m = label.match(/^(-?\d+) by (-?\d+)$/))) return `It goes ${+m[2] > 0 ? 'up' : 'down'} by ${Math.abs(m[2])} each time. Next comes ${q.answer}.`;
  if (label.startsWith('pics')) return 'The pattern repeats, again and again.';
  if ((m = label.match(/^change (\d+)-(\d+)$/))) return SHOPS[shopLevel].dollars ? null : `${m[1]} take away ${m[2]} leaves ${m[1] - m[2]}.`;
  if ((m = label.match(/^(\d+)([+-])(\d+)$/))) {
    const a = +m[1], b = +m[3], plus = m[2] === '+', result = plus ? a + b : a - b;
    if (q.mode === 'line') {   // list the hops on the number line
      const step = a % 10 === 0 && b % 10 === 0 && b >= 10 ? 10 : 1;
      const hops = Array.from({ length: b / step }, (_, i) => a + (plus ? 1 : -1) * (i + 1) * step);
      return `From ${a}, hop ${plus ? 'on' : 'back'}: ${hops.join(', ')}. You land on ${result}.`;
    }
    const tens = a % 10 === 0 && b % 10 === 0 ? ` ${things(a / 10, 'ten')} ${plus ? 'and' : 'take away'} ${things(b / 10, 'ten')} ${plus ? 'make' : 'leaves'} ${things(result / 10, 'ten')}.` : '';
    return (plus ? `${a} and ${b} make ${result}.` : `${a} take away ${b} leaves ${result}.`) + tens;
  }
  return null;   // paying in the shop keeps its thank-you, and traced words need no reason
}

// Feeding: tap a snack on the tray to put it on the plate, tap it on the plate to take it back.
function feedStage({ snack, tray }) {
  return `<div class="feed"><div class="row">${alien(2, 0)}<div class="plate" id="plate" aria-label="Plate"></div></div>
    <div class="tray" id="tray">${Array.from({ length: tray }, () => `<button class="snack">${snack}</button>`).join('')}</div></div>`;
}
function showYum() {
  const box = $('choices');
  box.innerHTML = '<button class="choice yum" data-yum="1">Yum! ✓</button>';
  box.hidden = false;
}
$('stage').addEventListener('click', e => {
  audio();
  const snack = e.target.closest('.snack');
  if (snack && pending?.what === 'feed') {
    (snack.parentElement.id === 'tray' ? $('plate') : $('tray')).append(snack);
    sfx.tick($('plate').children.length * 3);
    return;
  }
  if (pending?.what === 'submit' && bay) return bayTap(e);
  if (pending?.what === 'submit') {
    const add = e.target.closest('[data-add]'), take = e.target.closest('[data-take]');
    if (add && tallyOf.canAdd && !tallyOf.canAdd(tally, Number(add.dataset.add))) { sfx.boop(); wiggle($('tally')); tallyOf.refused?.(); }
    else if (add && tally.length < 30 && tallySum() + Number(add.dataset.add) <= (tallyOf.cap || 150)) { tally.push(Number(add.dataset.add)); sfx.tick(tally.length * 2); renderTally(); }
    else if (take) { tally.splice(Number(take.dataset.take), 1); sfx.tick(); renderTally(); }
    return;
  }
  const el = e.target.closest('[data-pick]');
  if (el && pending?.what === 'pick') pending.resolve(el);
});
$('choices').addEventListener('click', e => {
  audio();
  const el = e.target.closest('.choice');
  if (!el || !pending) return;
  if (pending.what === 'choice') pending.resolve(el);
  else if (pending.what === 'feed' && el.dataset.yum) pending.resolve($('plate').children.length);
  else if (pending.what === 'submit' && el.dataset.submit) pending.resolve(tallySum());
});
$('ask').addEventListener('click', () => { audio(); if (askText) say(askText); });

// An alien beams down a word to trace. Returns false if the board was closed without finishing.
async function spellRound(my) {
  const word = pick(ALIEN_WORDS);
  const lower = G.kid.letterCase === 'lower' || (G.kid.letterCase === 'both' && Math.random() < .5);
  const shown = lower ? word.toLowerCase() : word;
  $('choices').hidden = true;
  colorShift = rand(0, 5);
  $('stage').innerHTML = `<div class="beam">${alien(3, 0)}<div class="word">${shown}</div></div>`;
  sfx.zap();
  setAsk(`The alien beams down a word! Trace <span class="big">${shown}</span>`, `The alien beams down a word. ${word.toLowerCase()}. Trace it.`);
  await wait(1800);
  if (!alive(my)) return null;
  const ms = await tracer.open(word, [...shown]);
  if (!alive(my)) return null;
  if (ms === null) return false;
  sfx.win(); say(word.toLowerCase());
  return { mode: 'spell', label: word, answer: word };
}

// ---------- the game loop ----------
async function play(startPlanet) {
  const my = ++run;
  if (pending) pending.resolve(null);
  playing = true;
  for (const id of ['start', 'planets', 'ships', 'numbers', 'choices', 'levelTabs']) $(id).hidden = true;
  $('home').hidden = false;
  setPlanet(startPlanet);
  fuel = 0; renderFuel();
  $('rocket').classList.remove('liftoff', 'landing');
  let turn = 0;
  while (alive(my)) {
    turn++;
    let q, wrong = 0;
    if (turn % SPELL_EVERY === 0) {
      q = await spellRound(my);
      if (q === null) return;
      if (q === false) continue;       // closed the tracing board: no fuel, on to the next question
    } else {
      q = PLANETS[planet].make();
      wrong = await askQuestion(my, q);
      if (wrong === null) return;
    }
    fuel++;
    const launched = fuel >= FUEL_TO_LAUNCH;
    const saved = report(q, wrong, launched);
    renderFuel(); sfx.fuel(fuel);
    await wait(700);
    if (!alive(my)) return;
    if (launched) { await launch(my, saved); if (!alive(my)) return; }
  }
}
// A side game: same fuel and blast-off, questions from that game, no planet to unlock.
async function playGame(kind) {
  const my = ++run;
  if (pending) pending.resolve(null);
  playing = true;
  for (const id of ['start', 'planets', 'ships', 'numbers', 'choices', 'levelTabs']) $(id).hidden = true;
  $('home').hidden = false;
  setPlanet(Math.min(rockets.level, PLANETS.length - 1));
  $('planetName').textContent = GAMES[kind].name;
  fuel = 0; renderFuel();
  $('rocket').classList.remove('liftoff', 'landing');
  if (kind === 'shop') {
    shopLevel = Math.min(shopLevel, shopReached());
    renderShopTabs();
    await introduceCoin(my);
    if (!alive(my)) return;
  }
  while (alive(my)) {
    const q = GAMES[kind].make();
    const wrong = await askQuestion(my, q);
    if (wrong === null) return;
    fuel++;
    const saved = report(q, wrong, false, kind);
    renderFuel(); sfx.fuel(fuel);
    await wait(700);
    if (!alive(my)) return;
    if (kind === 'shop') {
      // Count the answer toward the next shop level, and move up the moment it opens.
      const before = shopReached();
      const result = await saved;
      if (!alive(my)) return;
      if (result?.rockets) rockets = { ...result.rockets, answers: Math.max(result.rockets.answers, rockets.answers) };
      else if (!G.trial && shopLevel === before) rockets.shopDone = (rockets.shopDone || 0) + 1;
      if (shopReached() > before) {
        shopLevel = shopReached();
        toast(`🎉 New shop: ${SHOPS[shopLevel].name}!`); confetti(app, ['⭐', '🪙', '✨']);
        renderShopTabs();
        await introduceCoin(my);
        if (!alive(my)) return;
      } else renderShopTabs();
    }
    if (fuel >= FUEL_TO_LAUNCH) { await launch(my, null); if (!alive(my)) return; $('planetName').textContent = GAMES[kind].name; continue; }
    await bonusRound(my);
    if (!alive(my)) return;
  }
}
// Math here, so the bonus rounds are about letters and words. (The planet trip has its own: the alien words.)
const BONUS_THEME = [['rocket', '🚀'], ['moon', '🌙'], ['star', '⭐'], ['sun', '☀️'], ['alien', '👽'], ['planet', '🪐']];
async function bonusRound(my) {
  const bonus = await maybeBonus({ setting: G.kid.math, kinds: ['first', 'match', 'letters', 'rhyme'], theme: BONUS_THEME,
    lower: G.kid.letterCase === 'lower', stage: $('stage'), controls: $('choices'), setText: text => { $('ask').textContent = text; askText = text; },
    alive: () => alive(my) });
  if (!bonus || !alive(my)) return;
  $('choices').hidden = true;
  if (!G.trial) { answered(); reporter.send({ kid: G.kid.id, game: 'rockets', planet, activity: 'bonus', mode: 'bonus', from: bonus.label, to: bonus.answer, wrongTaps: bonus.wrong }); }
  $('ask').textContent = sentence(bonus.why);
  await say(`That's right! ${bonus.why}`);
  await wait(700);
}
async function launch(my, saved) {
  $('stage').textContent = '';
  setAsk('<span class="big">🚀 Blast off!</span>', 'Five, four, three, two, one. Blast off!');
  await wait(2600);
  if (!alive(my)) return;
  sfx.launch(); confetti(app, ['⭐', '🚀', '🪐', '✨', '👽']);
  $('rocket').classList.add('liftoff');
  await wait(2100);
  if (!alive(my)) return;
  const result = await saved;
  const before = rockets.level;
  if (result?.rockets) rockets = { ...result.rockets, answers: Math.max(result.rockets.answers, rockets.answers) };
  else if (!G.trial && saved) rockets.flights[planet] = (rockets.flights[planet] || 0) + 1;   // side games pass no save: no flight to count
  // A newly opened planet becomes the next stop.
  if (rockets.level > before) { setPlanet(rockets.level); toast(`🎉 New planet: ${PLANETS[rockets.level].name}!`); say(`New planet! ${PLANETS[rockets.level].name}.`); }
  fuel = 0; renderFuel();
  $('rocket').classList.replace('liftoff', 'landing'); void $('rocket').offsetWidth; $('rocket').classList.remove('landing');
  await wait(2000);
  if (!alive(my)) return;
  await askAgain(app);
}

// ---------- home screen and planets ----------
function renderHome() {
  $('title').textContent = document.title = G.kid.name + "'s Math Rockets";
  $('homeRocket').innerHTML = rocketSvg(ship);
  const next = SHIPS.findIndex((s, n) => !shipUnlocked(n));
  $('nextUnlock').hidden = next < 0;
  if (next >= 0) $('nextUnlock').innerHTML = `<span>🔒 ${SHIPS[next].name} ${SHIPS[next].deco || ''}: ${rockets.answers} of ${shipCost(next)} answers</span>${bar(rockets.answers, shipCost(next))}`;
  $('nextStop').textContent = `Next stop: ${PLANETS[lastReached()].name} 🪐`;
}
function goHome() {
  run++;
  if (pending) pending.resolve(null);
  playing = false;
  cancelBonus(); dropAgain();
  tracer.close(); hush();
  $('choices').hidden = $('home').hidden = $('levelTabs').hidden = true;
  $('stage').textContent = '';
  renderHome();
  $('start').hidden = false;
}
function openPlanets() {
  const list = $('planetList');
  list.textContent = '';
  PLANETS.forEach((p, i) => {
    const locked = i > lastReached();
    const flights = rockets.flights[i] || 0;
    const b = document.createElement('button');
    b.className = 'planet-tile' + (i === lastReached() ? ' on' : '');
    b.disabled = locked; b.dataset.planet = i;
    const status = locked ? '🔒' : i === rockets.level && i < PLANETS.length - 1 && !G.trial
      ? `🚀 ${Math.min(flights, rockets.flightsToUnlock)} of ${rockets.flightsToUnlock} flights` : flights ? `🚀 × ${flights}` : 'Tap to fly';
    b.innerHTML = `<span class="ball" style="background:${p.color}"></span><b>${p.name}</b><span>${status}</span>`;
    b.addEventListener('click', () => { audio(); play(i); });
    list.append(b);
  });
  $('planets').hidden = false;
}
// "Blast off!" picks one of the math games at random; "Planet trip" is the planet ladder itself.
$('go').addEventListener('click', () => {
  audio(); say(' ');
  const choice = pick(freeOf(['trip', ...Object.keys(GAMES)]));
  if (choice === 'trip') play(lastReached()); else playGame(choice);
});
$('flight').addEventListener('click', () => { audio(); say(' '); play(lastReached()); });
$('openPlanets').addEventListener('click', () => { audio(); openPlanets(); });

// The number board: a hundred chart. Tap any number to hear it and see it as tens and ones.
function openNumbers() {
  const grid = $('numberGrid');
  if (!grid.children.length) for (let n = 1; n <= 100; n++) {
    const b = document.createElement('button');
    b.className = 'num'; b.textContent = n; b.dataset.n = n;
    grid.append(b);
  }
  $('numberShow').innerHTML = '<span class="hint">Tap a number to hear it and see its tens and ones</span>';
  grid.querySelector('.on')?.classList.remove('on');
  $('numbers').hidden = false;
}
$('numberGrid').addEventListener('click', e => {
  const b = e.target.closest('.num'); if (!b) return;
  audio();
  const n = Number(b.dataset.n), tens = Math.floor(n / 10), ones = n % 10;
  $('numberGrid').querySelector('.on')?.classList.remove('on');
  b.classList.add('on');
  const parts = [tens ? `${tens} ten${tens === 1 ? '' : 's'}` : '', ones ? `${ones} one${ones === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  $('numberShow').innerHTML = `<b>${n}</b>${blocks(n, '#7be08f')}<span class="hint">${parts}</span>${tens && ones ? `<span class="sum">${tens * 10} + ${ones}</span>` : ''}`;
  say(String(n));
});
$('openNumbers').addEventListener('click', () => { audio(); openNumbers(); });
$('closeNumbers').addEventListener('click', () => { $('numbers').hidden = true; hush(); });
document.querySelectorAll('[data-game]').forEach(b => b.addEventListener('click', () => { audio(); say(' '); playGame(b.dataset.game); }));
$('closePlanets').addEventListener('click', () => { $('planets').hidden = true; });
$('openShips').addEventListener('click', () => { audio(); openShips(); });
$('closeShips').addEventListener('click', () => { $('ships').hidden = true; });
$('home').addEventListener('click', goHome);
lockGestures();

async function boot() {
  let data;
  try { data = await loadKid(); }
  catch { $('startMsg').textContent = 'The rocket cannot reach mission control. Check the internet, then reload.'; return; }
  if (!data) return;
  Object.assign(G, { kid: data.kid, trial: data.trial, canExit: data.canExit });
  useCloudVoice(data.cloudVoice);
  if (data.rockets) rockets = { ...rockets, ...data.rockets };
  shopLevel = shopReached();
  if (G.trial) rockets.answers = 0;
  $('trialTag').hidden = !G.trial;
  $('exit').hidden = !data.canExit;
  $('games').href = withQuery('/');
  applyShip(rockets.ship);
  setPlanet(lastReached());
  renderFuel(); renderHome();
  $('startMsg').hidden = true;
  $('menu').hidden = false;
  reporter.flush().catch(() => {});
}
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});

// Lets an automated check see what the game is waiting for.
window.__rockets = {
  get trace() { return tracer.state; },
  get state() { return { playing, planet, fuel, level: rockets.level, shopLevel, shopReached: rockets.shopLevel, shopDone: rockets.shopDone, flights: rockets.flights, answers: rockets.answers, ship: ship.id, waiting: pending?.what || null, bonus: bonusWaiting(), expect: pending?.expect, bay: bay && { pile: bay.pile, count: [...bay.count], cap: bay.cap, guided: bay.guided }, tracing: !!tracer.state }; },
};
