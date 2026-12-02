// Physics Trucks: "what will happen?" puzzles on a building site. Most puzzles ask for a guess, then play
// what really happens, so a wrong guess still teaches: he watches, then tries again.
// Each game takes one idea: slopes and friction, pulleys, pendulums, levers, momentum, bridges, magnets.
// The engine (notes, jobs, levels, saving) is shared with Puzzle Ships: see /shared/quest.js.
import { truckArt } from '/shared/paints.js';
import { $, wait, shuffle, pick, rand } from '/shared/core.js';
import { sfx, say } from '/shared/audio.js';
import { startQuest, stage, tap, alive, miss, pickPuzzle, predictPuzzle } from '/shared/quest.js';

// ---------- animation helpers ----------
const anim = (el, frames, ms, opts = {}) => el
  ? el.animate(frames, { duration: ms, fill: 'forwards', easing: 'ease-in-out', ...opts }).finished.catch(() => {}) : Promise.resolve();
const still = () => stage.querySelectorAll('*').forEach(el => el.getAnimations().forEach(a => a.cancel()));
const tagAll = on => stage.querySelectorAll('.tag').forEach(t => t.classList.toggle('on', on));
const resetScene = async () => { still(); tagAll(false); };
const answers = (list, unit = '') => list.map(n => `<button class="ans" data-pick="${n}">${n}${unit}</button>`).join('');
const near = (answer, min = 0) => [answer, ...shuffle([answer - 1, answer + 1, answer + 2, answer - 2].filter(n => n >= min)).slice(0, 2)].sort((a, b) => a - b);

// ---------- ramps: slope and friction ----------
// A box slides when the pull down the slope beats the rubbing of the surface.
const SURFACES = { wood: ['wood', .05, 'wood'], ice: ['ice', .03, 'ice'], sand: ['sand', .4, 'sand'] };
function makeRamps(L) {
  const set = [
    [[38, 'wood'], [14, 'wood']],
    [[26, 'ice'], [26, 'sand']],
    [[14, 'sand'], [14, 'ice'], [38, 'ice']],
    [[38, 'sand'], [26, 'ice'], [14, 'ice']],
  ][L].map(([angle, surface], id) => {
    const [, rub, name] = SURFACES[surface], rad = angle * Math.PI / 180;
    return { id, angle, surface, name, pull: Math.sin(rad) - rub * Math.cos(rad) };
  });
  const stuck = L === 2;
  const answer = stuck ? set.find(r => r.pull <= 0).id : [...set].sort((a, b) => b.pull - a.pull)[0].id;
  const text = stuck ? 'Which box will not slide at all?' : 'Which box slides down the fastest?';
  const why = ['The steep ramp. Gravity pulls a box down a steep slope faster.',
    'Ice is slippery. Sand is rough, and the rubbing slows the box. That rubbing is called friction.',
    'A gentle slope and rough sand. The friction is strong enough to hold the box still.',
    'The steepest ramp is covered in rough sand. Friction slows it more than the slope helps.'][L];
  return predictPuzzle({ label: `ramps ${L}`, text, say: text, why,
    stage: shuffle(set).map(r => `<button class="card rampbox" data-pick="${r.id}" data-pull="${r.pull}" aria-label="A ${r.name} ramp">
      <span class="tag"></span><div class="ramp ${r.surface}" style="--a:${r.angle}deg"><span class="slider">📦</span></div><small>${L === 0 ? (r.angle > 20 ? 'steep' : 'gentle') : r.name}</small></button>`).join('') },
  answer, {
    async show() {
      await Promise.all([...stage.querySelectorAll('.rampbox')].map(card => {
        const plank = card.querySelector('.ramp'), box = card.querySelector('.slider'), pull = Number(card.dataset.pull);
        if (pull <= 0) { card.querySelector('.tag').textContent = 'stays put'; return anim(box, [{ translate: '0' }, { translate: '4px' }, { translate: '0' }], 500); }
        return anim(box, [{ translate: '0' }, { translate: `${plank.offsetWidth - box.offsetWidth}px` }], Math.min(2800, 760 / Math.sqrt(pull)), { easing: 'ease-in' });
      }));
      tagAll(true);
      await wait(500);
    },
    reset: resetScene,
  });
}

// ---------- crane: pulleys ----------
// More ropes share the weight, so each rope pulls less.
const craneCard = (ropes, weight, attrs = '') => `<button class="card cranebox" ${attrs}><span class="tag"></span><div class="jib"></div>
  <div class="hang"><div class="ropes">${'<i></i>'.repeat(ropes)}</div><div class="beam">${weight}</div></div><small>${ropes} rope${ropes === 1 ? '' : 's'}</small></button>`;
const lift = card => anim(card.querySelector('.ropes'), [{ height: `${card.querySelector('.ropes').offsetHeight}px` }, { height: `${card.querySelector('.ropes').offsetHeight * .35}px` }],
  500 + Number(card.dataset.effort || 3) * 110);
function makeCrane(L) {
  if (L <= 1) {
    const ropes = L === 0 ? [1, 2] : [1, 2, 4], weight = pick(L === 0 ? [4, 6, 8] : [8, 12]);
    const text = 'Which crane lifts the beam most easily?';
    return predictPuzzle({ label: `crane ${ropes.join('')}`, text, say: text, why: 'More ropes share the weight, so each rope pulls less.',
      stage: shuffle(ropes).map(n => craneCard(n, weight, `data-pick="${n}" data-effort="${weight / n}" aria-label="A crane with ${n} ropes"`)).join('') },
    Math.max(...ropes), {
      async show() {
        stage.querySelectorAll('.cranebox').forEach(c => { c.querySelector('.tag').textContent = `pull ${c.dataset.effort}`; });
        tagAll(true);
        await Promise.all([...stage.querySelectorAll('.cranebox')].map(lift));
        await wait(400);
      },
      reset: resetScene,
    });
  }
  const each = rand(2, 5), ropes = rand(2, L === 2 ? 4 : 5), weight = each * ropes;
  if (L === 2) {
    const text = `The beam weighs ${weight}. It hangs on ${ropes} ropes. How hard does each rope pull?`;
    return pickPuzzle({ label: `crane ${weight}/${ropes}`, text, say: text, why: `${weight} shared by ${ropes} ropes is ${each} each.`,
      stage: craneCard(ropes, weight, 'disabled'), controls: answers(near(each, 1)), found: () => lift(stage.querySelector('.cranebox')) }, each);
  }
  const text = `The beam weighs ${weight}. Each rope can hold ${each}. How many ropes does the crane need?`;
  return pickPuzzle({ label: `crane ${weight} by ${each}`, text, say: text, why: `${ropes} ropes hold ${ropes} times ${each}, and that is ${weight}.`,
    stage: craneCard(1, weight, 'disabled'), controls: answers(near(ropes, 1)),
    found: () => { stage.querySelector('.ropes').innerHTML = '<i></i>'.repeat(ropes); return lift(stage.querySelector('.cranebox')); } }, ropes);
}

// ---------- wrecking ball: pendulums ----------
// Pulled back farther it hits harder. A longer rope swings more slowly.
const swingCard = (id, len, angle, wall) => `<button class="card swingbox${wall ? ' hit' : ''}" data-pick="${id}" data-len="${len}" data-angle="${angle}" aria-label="A wrecking ball">
  <span class="tag"></span><div class="arm" style="--len:calc(var(--u) * ${len});--ang:${angle}deg"></div>${wall ? '<div class="wall"></div>' : ''}</button>`;
function makeBall(L) {
  const hitting = L === 0 || L === 2;
  if (hitting) {
    const angles = L === 0 ? [20, 60] : [15, 40, 70];
    const text = 'Which ball hits the wall the hardest?';
    return predictPuzzle({ label: `ball pull ${angles.join(' ')}`, text, say: text,
      why: 'The one pulled back the farthest. It starts higher, so it is going faster when it hits.',
      stage: shuffle(angles).map(a => swingCard(a, 1.05, a, true)).join('') },
    Math.max(...angles), {
      async show() {
        await Promise.all([...stage.querySelectorAll('.swingbox')].map(async card => {
          const angle = Number(card.dataset.angle);
          await anim(card.querySelector('.arm'), [{ rotate: `${angle}deg` }, { rotate: '-6deg' }], 650, { easing: 'ease-in' });
          card.querySelector('.tag').textContent = angle >= 45 ? 'smash!' : 'bump';
          await anim(card.querySelector('.wall'), angle >= 45 ? [{ rotate: '0deg' }, { rotate: '82deg' }] : [{ rotate: '0deg' }, { rotate: `${angle / 8}deg` }, { rotate: '0deg' }], 450);
        }));
        tagAll(true);
        await wait(500);
      },
      reset: resetScene,
    });
  }
  const lens = L === 1 ? [.8, 1.6] : [.7, 1.15, 1.6], slowest = L === 3;
  const text = slowest ? 'Which ball swings back and forth the slowest?' : 'Which ball swings back and forth the fastest?';
  return predictPuzzle({ label: `ball rope ${lens.join(' ')}`, text, say: text, why: 'A short rope swings quickly. A long rope swings slowly.',
    stage: shuffle(lens).map(len => swingCard(len, len, 32, false)).join('') },
  slowest ? Math.max(...lens) : Math.min(...lens), {
    async show() {
      await Promise.all([...stage.querySelectorAll('.swingbox')].map(card =>
        anim(card.querySelector('.arm'), [{ rotate: '32deg' }, { rotate: '-32deg' }, { rotate: '32deg' }], 1000 * Math.sqrt(Number(card.dataset.len)), { iterations: 3 })));
      await wait(300);
    },
    reset: resetScene,
  });
}

// ---------- seesaw: levers ----------
// What counts is weight times distance from the middle.
const box = (weight, place) => `<span class="wbox" style="--p:${place}">${weight}</span>`;
const seesaw = inside => `<div class="seesaw"><div class="plank" id="plank">${inside}</div><div class="pivot"></div></div>`;
const tilt = turn => anim($('plank'), [{ rotate: '0deg' }, { rotate: `${Math.sign(turn) * 9}deg` }], 700);
const sides = '<button class="ans" data-pick="left">⬅ left side</button><button class="ans" data-pick="right">right side ➡</button>';
function makeSeesaw(L) {
  if (L === 0 || L === 3) {
    let wl, wr, dl, dr;
    do {
      [wl, wr] = [rand(1, L ? 4 : 6), rand(1, L ? 4 : 6)];
      [dl, dr] = L ? [rand(1, 3), rand(1, 3)] : [2, 2];
    } while (wl * dl === wr * dr || (L === 3 && (dl === dr || wl === wr)));
    const down = wl * dl > wr * dr ? 'left' : 'right';
    const text = 'Which side of the beam goes down: left or right?';
    const why = L === 0 ? `${Math.max(wl, wr)} is heavier than ${Math.min(wl, wr)}, so that side goes down.`
      : `Multiply the weight by how far out it sits. ${wl} times ${dl} is ${wl * dl}. ${wr} times ${dr} is ${wr * dr}. The bigger number goes down.`;
    return predictPuzzle({ label: `seesaw ${wl}x${dl} ${wr}x${dr}`, text, say: text, why,
      stage: seesaw(box(wl, -dl) + box(wr, dr)), controls: sides },
    down, { show: async () => { await tilt(wr * dr - wl * dl); await wait(400); }, reset: resetScene });
  }
  // Where does the second box go so the beam balances?
  const [wl, dl, wr] = L === 1 ? (w => [w, rand(1, 3), w])(rand(1, 5)) : pick([[2, 1, 1], [2, 2, 4], [3, 1, 1], [1, 2, 2], [3, 2, 2], [2, 3, 3], [4, 1, 2]]);
  const spot = wl * dl / wr;
  const text = `Where does the ${wr} box go to make the beam balance?`;
  const why = L === 1 ? 'The same weight, the same distance from the middle. It balances.'
    : `${wl} times ${dl} is ${wl * dl}. ${wr} times ${spot} is ${wr * spot}. Both sides push down the same.`;
  return predictPuzzle({ label: `balance ${wl}x${dl} with ${wr}`, text, say: text, why,
    stage: seesaw(box(wl, -dl) + [1, 2, 3].map(p => `<button class="slot" data-pick="${p}" style="--p:${p}" aria-label="Spot ${p}">${p}</button>`).join('')) },
  spot, {
    async show(my, guess) {
      const placed = document.createElement('span');
      placed.className = 'wbox placed'; placed.style.setProperty('--p', guess); placed.textContent = wr;
      $('plank').append(placed);
      await tilt(wr * guess - wl * dl);
      await wait(400);
    },
    reset: async () => { still(); stage.querySelector('.placed')?.remove(); },
  });
}

// ---------- bulldozer: pushes and momentum ----------
const lane = (id, dozer, mass) => `<button class="card lane" data-pick="${id}" data-dozer="${dozer}" data-mass="${mass}" aria-label="A bulldozer and a pile">
  <span class="dozer" style="--size:${dozer}">🚜</span><span class="pile" style="--size:${dozer};--mass:${mass}">🪨</span></button>`;
const crashRoad = (l, r) => `<div class="road"><span class="info l">${l.info}</span><span class="info r">${r.info}</span>
  <span class="truck l" style="--size:${l.size}">🚚</span><span class="truck r" style="--size:${r.size}">🚚</span></div>`;
const ways = '<button class="ans" data-pick="left">⬅ left</button><button class="ans" data-pick="right">right ➡</button>';
function makeDozer(L) {
  if (L <= 1) {
    const lanes = L === 0 ? [['small', .6, .34], ['big', .6, .72]] : [['small', .42, .5], ['big', .8, .5]];
    const text = L === 0 ? 'Which pile will the bulldozer push farther?' : 'Which bulldozer pushes the pile farther?';
    return predictPuzzle({ label: `dozer ${L}`, text, say: text,
      why: L === 0 ? 'The small pile is lighter, so the same push moves it farther.' : 'The big bulldozer pushes harder, so the pile goes farther.',
      stage: `<div style="display:grid;gap:calc(var(--u) * .16)">${shuffle(lanes).map(([id, d, m]) => lane(id, d, m)).join('')}</div>` },
    L === 0 ? 'small' : 'big', {
      async show() {
        await Promise.all([...stage.querySelectorAll('.lane')].map(card => {
          const far = card.offsetWidth * Math.min(.62, .19 * Number(card.dataset.dozer) / Number(card.dataset.mass) ** 1.4 + .08);
          return Promise.all(['.dozer', '.pile'].map(sel => anim(card.querySelector(sel), [{ translate: '0' }, { translate: `${far}px` }], 1300)));
        }));
        await wait(400);
      },
      reset: resetScene,
    });
  }
  // Two trucks drive at each other. The one with more weight times speed wins the push.
  let l, r;
  do {
    l = L === 2 ? { weight: pick([1, 3]), speed: 2 } : { weight: rand(1, 4), speed: rand(1, 3) };
    r = L === 2 ? { weight: 4 - l.weight, speed: 2 } : { weight: rand(1, 4), speed: rand(1, 3) };
  } while (l.weight * l.speed === r.weight * r.speed || (L === 3 && l.weight === r.weight));
  for (const t of [l, r]) { t.size = .4 + t.weight * .13; t.info = L === 2 ? (t.weight > 2 ? 'big truck' : 'small truck') : `weight ${t.weight} · speed ${t.speed}`; }
  const push = l.weight * l.speed - r.weight * r.speed, way = push > 0 ? 'right' : 'left';
  const text = 'The trucks crash. Which way do they both slide: left or right?';
  const why = L === 2 ? 'The big truck is heavier, and heavy things are hard to stop. That push is called momentum.'
    : `Multiply weight by speed. ${l.weight} times ${l.speed} is ${l.weight * l.speed}. ${r.weight} times ${r.speed} is ${r.weight * r.speed}. The bigger number wins the push.`;
  return predictPuzzle({ label: `crash ${l.weight}x${l.speed} ${r.weight}x${r.speed}`, text, say: text, why, stage: crashRoad(l, r), controls: ways },
  way, {
    async show() {
      const road = stage.querySelector('.road'), tl = road.querySelector('.truck.l'), tr = road.querySelector('.truck.r');
      const gap = road.offsetWidth - tl.offsetWidth - tr.offsetWidth - road.offsetWidth * .08;
      const meetL = gap * l.speed / (l.speed + r.speed), meetR = gap - meetL, slide = Math.sign(push) * road.offsetWidth * .16;
      await Promise.all([anim(tl, [{ translate: '0' }, { translate: `${meetL}px` }], 1100, { easing: 'linear' }),
        anim(tr, [{ translate: '0' }, { translate: `${-meetR}px` }], 1100, { easing: 'linear' })]);
      sfx.boop();
      await Promise.all([anim(tl, [{ translate: `${meetL}px` }, { translate: `${meetL + slide}px` }], 700, { easing: 'ease-out' }),
        anim(tr, [{ translate: `${-meetR}px` }, { translate: `${-meetR + slide}px` }], 700, { easing: 'ease-out' })]);
      await wait(400);
    },
    reset: resetScene,
  });
}

// ---------- bridge: forces and structure ----------
const bridge = (id, { thick = 8, pillar = false, holds = null, strong = true, pickable = true }) => `<${pickable ? 'button' : 'div'} class="card bridgebox" ${pickable ? `data-pick="${id}"` : ''} data-strong="${strong}">
  ${holds ? `<span class="holds">holds ${holds}</span>` : ''}<div class="water"></div>${pillar ? '<div class="pillar"></div>' : ''}
  <div class="deck" style="--thick:${thick}px"></div><span class="lorry">🚚</span>${pickable ? `<small>${pillar ? 'with a pillar' : thick > 10 ? 'thick' : pillar === false && id === 'plain' ? 'no pillar' : 'thin'}</small>` : ''}</${pickable ? 'button' : 'div'}>`;
async function drive(card) {
  const truck = card.querySelector('.lorry'), across = card.offsetWidth - truck.offsetWidth;
  if (card.dataset.strong === 'true') return anim(truck, [{ translate: '0' }, { translate: `${across}px` }], 1500, { easing: 'linear' });
  await anim(truck, [{ translate: '0' }, { translate: `${across * .45}px` }], 700, { easing: 'linear' });
  sfx.boop();
  await Promise.all([anim(card.querySelector('.deck'), [{ rotate: '0deg' }, { rotate: '22deg' }], 500),
    anim(truck, [{ translate: `${across * .45}px 0` }, { translate: `${across * .5}px ${card.offsetHeight * .5}px` }], 600, { easing: 'ease-in' })]);
}
function makeBridge(L) {
  if (L <= 1) {
    const pair = L === 0 ? [['thin', { thick: 6, strong: false }], ['thick', { thick: 20 }]] : [['plain', { thick: 6, strong: false }], ['pillar', { thick: 6, pillar: true }]];
    const text = 'Which bridge holds the heavy truck?';
    return predictPuzzle({ label: `bridge ${L}`, text, say: text,
      why: L === 0 ? 'The thick bridge. A thin plank bends and snaps under a heavy truck.' : 'The pillar holds the bridge up in the middle, so it does not bend.',
      stage: shuffle(pair).map(([id, opts]) => bridge(id, opts)).join('') },
    pair[1][0], { show: async () => { await Promise.all([...stage.querySelectorAll('.bridgebox')].map(drive)); await wait(400); }, reset: resetScene });
  }
  if (L === 2) {
    const holds = rand(8, 15), best = holds - rand(0, 1), light = best - rand(2, 4), heavy = holds + rand(1, 4);
    const text = `This bridge can hold ${holds}. Which is the heaviest truck that can cross?`;
    return pickPuzzle({ label: `bridge holds ${holds}`, text, say: text, why: `${best} is not more than ${holds}, so it is safe. ${heavy} is too heavy.`,
      stage: bridge('b', { thick: 12, pillar: true, holds, pickable: false }) + `<div class="fleet">${shuffle([light, best, heavy]).map(w =>
        `<button class="lorrybtn" data-pick="${w}" aria-label="A truck that weighs ${w}">🚚<b>${w}</b></button>`).join('')}</div>`,
      found: () => drive(stage.querySelector('.bridgebox')) }, best);
  }
  const each = pick([2, 3]), truck = rand(3, 6), boxes = rand(1, 4), holds = truck + boxes * each + rand(0, each - 1);
  const text = `The bridge holds ${holds}. The truck weighs ${truck}. Each box weighs ${each}. How many boxes can it carry across?`;
  return pickPuzzle({ label: `bridge ${holds} truck ${truck} box ${each}`, text, say: text,
    why: `${truck} and ${boxes} box${boxes === 1 ? '' : 'es'} of ${each} is ${truck + boxes * each}. One more box would make ${truck + (boxes + 1) * each}, and that is too heavy.`,
    stage: bridge('b', { thick: 12, pillar: true, holds, pickable: false }), controls: answers(near(boxes, 0)),
    found: () => drive(stage.querySelector('.bridgebox')) }, boxes);
}

// ---------- magnet crane ----------
// Magnets pull iron and steel, and nothing else in the yard.
const STEEL = [['bolt', '🔩'], ['wrench', '🔧'], ['chain', '⛓️'], ['paperclip', '📎'], ['scissors', '✂️'], ['steel can', '🥫'], ['hammer', '🔨']];
const OTHER = [['log', '🪵'], ['sock', '🧦'], ['apple', '🍎'], ['rock', '🪨'], ['teddy', '🧸'], ['paper', '📄'], ['ball', '🏀'], ['brick', '🧱'], ['leaf', '🍃'], ['banana', '🍌']];
function makeMagnet(L) {
  const total = [4, 5, 6, 8][L], steelCount = rand(1, Math.min(3, total - 2)) + (L === 3 ? 1 : 0);
  const steel = shuffle(STEEL).slice(0, steelCount), other = shuffle(OTHER).slice(0, total - steelCount);
  const items = shuffle([...steel.map(i => [...i, true]), ...other.map(i => [...i, false])]);
  const text = 'Tap everything the magnet can pick up. Then tap lift.';
  const q = { label: `magnet ${steel.map(i => i[0]).join(' ')}`, text, say: text,
    why: `Magnets pull iron and steel, like the ${steel.map(i => i[0]).join(' and the ')}. They do not pull things like the ${other[0][0]}.`,
    stage: `<div class="scrapyard"><svg class="magnet" id="magnet" viewBox="0 0 100 104" aria-hidden="true"><path d="M12 98V46a38 38 0 0 1 76 0v52H62V46a12 12 0 0 0-24 0v52z" fill="#e2483d" stroke="#2b2d42" stroke-width="5" stroke-linejoin="round"/><path d="M12 98V76h26v22zM62 98V76h26v22z" fill="#d7dde3" stroke="#2b2d42" stroke-width="5" stroke-linejoin="round"/></svg><div class="scrap">${items.map((it, i) =>
      `<button class="item" data-item="${i}" aria-label="${it[0]}">${it[1]}</button>`).join('')}</div></div>`,
    controls: '<button class="go" data-go="1">Lift ✓</button>',
    solution: [...items.map((it, i) => it[2] ? `[data-item="${i}"]` : null).filter(Boolean), '[data-go]'],
    async run(my) {
      for (let wrong = 0; ;) {
        const el = await tap('[data-item], [data-go]');
        if (!alive(my) || !el) return null;
        if (el.dataset.item !== undefined) { el.classList.toggle('on'); sfx.tick(); continue; }
        const chosen = new Set([...stage.querySelectorAll('.item.on')].map(b => Number(b.dataset.item)));
        if (items.every((it, i) => chosen.has(i) === it[2])) {
          // The steel things jump up to the magnet; everything else stays on the ground.
          await Promise.all([...stage.querySelectorAll('.item.on')].map(b => anim(b, [{ translate: '0' }, { translate: `0 ${-b.offsetHeight * .9}px` }], 500)));
          return wrong;
        }
        await miss(q, ++wrong);
        if (wrong >= 2) items.forEach((it, i) => { if (it[2]) stage.querySelector(`[data-item="${i}"]`).classList.add('right'); });
      }
    } };
  return q;
}

startQuest({
  id: 'trucks', title: 'Physics Trucks',
  games: {
    ramps: { name: 'Ramps', make: makeRamps },
    crane: { name: 'Crane', make: makeCrane },
    ball: { name: 'Wrecking ball', make: makeBall },
    seesaw: { name: 'Seesaw beam', make: makeSeesaw },
    dozer: { name: 'Bulldozer', make: makeDozer },
    bridge: { name: 'Bridge', make: makeBridge },
    magnet: { name: 'Magnet crane', make: makeMagnet },
  },
  levels: ['Sandbox', 'Building site', 'Big dig', 'Skyscraper'], levelIcon: '🚧',
  steps: 5, route: ['🚚', '🏢'],
  cheers: ['Good work!', 'Yes! Nice thinking.', 'That is right!', 'Great job, builder!'],
  arrival: { art: '🏢🎉', text: 'Job done! The building is finished!', confetti: ['🧱', '⭐', '🚚', '🏗️', '🔩'], unlocked: 'New site' },
  homeArt: () => '🚚🏗️',
  // His own truck, in sixteen looks earned by solving puzzles (names in step with lib/paints.js).
  styles: { field: 'truck', noun: 'truck', pick: 'Tap to drive', art: truckArt,
    names: ['Red Dump Truck', 'Blue Hauler', 'Rainbow Truck', 'Glitter Truck', 'Galaxy Truck', 'Christmas Truck', 'Candy Truck', 'Golden Digger', 'Jungle Truck', 'Tiger Truck', 'Ocean Truck', 'Dino Truck', 'Fire Truck', 'Ice Truck', 'Unicorn Truck', 'Robot Truck'] },
  tally: n => `🏢 ${n} job${n === 1 ? '' : 's'} done`,
  offline: 'The trucks cannot reach the site. Check the internet, then reload.',
  // Physics here, so the bonus rounds mix in sums and words.
  bonus: { kinds: ['count', 'add', 'more', 'first', 'letters', 'match', 'rhyme'],
    theme: [['truck', '🚚'], ['crane', '🏗️'], ['brick', '🧱'], ['bolt', '🔩'], ['rock', '🪨'], ['cone', '🚧']] },
});
