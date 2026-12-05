// Map Planes: geography and the things pilots need. Fly to places on a map, read a compass, read clocks on the
// departure board, judge the weather, and run a pilot's checklist in order. Built on the shared puzzle engine
// (shared/quest.js); L is the level ("sky") of the game being played, 0 to 3.
import { planeArt } from '/shared/paints.js';
import { $, wait, shuffle, pick, rand } from '/shared/core.js';
import { sfx, say } from '/shared/audio.js';
import { startQuest, stage, tap, alive, miss, pickPuzzle } from '/shared/quest.js';
import { LAND } from './world.js';

const opts = list => list.map(([id, html]) => `<button class="opt" data-pick="${id}">${html}</button>`).join('');
const others = (list, not, n) => shuffle(list.filter(x => x !== not)).slice(0, n);

// ---------- the map ----------
// A real world map (Natural Earth coastlines): x is longitude + 180, y is 90 − latitude. The far south is cropped.
const xy = ([lon, lat]) => `${lon + 180},${90 - lat}`;
const CONTINENTS = {
  'North America': { color: '#f6c56b', at: [-102, 46] },
  'South America': { color: '#8fd16b', at: [-58, -12] },
  Europe: { color: '#f49ab5', at: [28, 54] },
  Africa: { color: '#f7a66b', at: [20, 8] },
  Asia: { color: '#c9a4ff', at: [98, 50] },
  Australia: { color: '#7fd1e8', at: [134, -25] },
  Antarctica: { color: '#ffffff', at: [60, -76] },
};
// Places to fly to. Each has things to be known by: [picture, "the place with …"]. The first is the easiest clue.
const PLACES = [
  { id: 'australia', name: 'Australia', at: [134, -25], clues: [['🦘', 'kangaroos'], ['🐨', 'koalas']], fact: 'Kangaroos and koalas live in Australia.' },
  { id: 'china', name: 'China', at: [104, 35], clues: [['🐼', 'pandas'], ['🥟', 'dumplings']], fact: 'Giant pandas live in the bamboo forests of China.' },
  { id: 'kenya', name: 'Kenya', at: [38, 0], clues: [['🦁', 'lions'], ['🦒', 'giraffes']], fact: 'Lions, giraffes and zebras roam the grasslands of Kenya.' },
  { id: 'egypt', name: 'Egypt', at: [30, 27], clues: [['🐫', 'camels and pyramids'], ['🏜️', 'a big sandy desert']], fact: 'The pyramids of Egypt are thousands of years old.' },
  { id: 'france', name: 'France', at: [2, 47], clues: [['🗼', 'the Eiffel Tower'], ['🥐', 'croissants']], fact: 'The Eiffel Tower is in Paris, in France.' },
  { id: 'italy', name: 'Italy', at: [12, 43], clues: [['🍕', 'pizza'], ['🍝', 'spaghetti']], fact: 'Pizza was first made in Italy.' },
  { id: 'uk', name: 'the United Kingdom', at: [-2, 54], clues: [['💂', 'palace guards'], ['☕', 'cups of tea']], fact: 'Guards in tall furry hats stand outside the palace in London.' },
  { id: 'india', name: 'India', at: [79, 22], clues: [['🐅', 'tigers'], ['🐘', 'elephants']], fact: 'Tigers and elephants live in India.' },
  { id: 'japan', name: 'Japan', at: [138, 37], clues: [['🍣', 'sushi'], ['🗻', 'Mount Fuji']], fact: 'Mount Fuji is the tallest mountain in Japan.' },
  { id: 'usa', name: 'the United States', at: [-98, 39], clues: [['🗽', 'the Statue of Liberty'], ['🦅', 'bald eagles']], fact: 'The Statue of Liberty stands in New York, in the United States.' },
  { id: 'canada', name: 'Canada', at: [-106, 57], clues: [['🍁', 'maple syrup'], ['🦫', 'beavers']], fact: 'Maple syrup comes from maple trees in Canada.' },
  { id: 'mexico', name: 'Mexico', at: [-102, 23], clues: [['🌮', 'tacos'], ['🌵', 'tall cactus plants']], fact: 'Tacos come from Mexico.' },
  { id: 'brazil', name: 'Brazil', at: [-52, -10], clues: [['🦜', 'colorful parrots'], ['🌳', 'the Amazon rainforest']], fact: 'The Amazon rainforest in Brazil is the biggest rainforest in the world.' },
  { id: 'antarctica', name: 'Antarctica', at: [20, -74], clues: [['🐧', 'penguins'], ['🧊', 'ice everywhere']], fact: 'Penguins live on the ice in Antarctica. It is the coldest place on Earth.' },
];
const place = id => PLACES.find(p => p.id === id);
// Continents that are not also a place in the list get a passport stamp of their own.
const LANDS = [['North America', '🌎'], ['South America', '🌎'], ['Europe', '🌍'], ['Africa', '🌍'], ['Asia', '🌏']].map(([name, pic]) => ({ id: name.toLowerCase(), name, pic }));
// pins: places to mark (tappable when picks is true). lands: continents that can be tapped.
function mapSvg({ pins = [], lands = false, labels = true, plane = [-140, -8] } = {}) {
  // Name tags: try above, below, right, then left of the pin, and take the first spot that covers no other pin or tag.
  const taken = pins.map(p => { const [x, y] = xy(p.at).split(',').map(Number); return [x - 6, y - 6, x + 6, y + 6]; });
  const hits = b => taken.some(t => b[0] < t[2] && t[0] < b[2] && b[1] < t[3] && t[1] < b[3]) || b[0] < 2 || b[2] > 358 || b[1] < 6 || b[3] > 168;
  const tag = p => { const [x, y] = xy(p.at).split(',').map(Number), name = p.name.replace('the ', ''), w = name.length * 4.1 + 2;
    const spots = [[x, y - 8, 'middle', [x - w / 2, y - 15, x + w / 2, y - 7]], [x, y + 13, 'middle', [x - w / 2, y + 7, x + w / 2, y + 15]],
      [x + 8, y + 2.5, 'start', [x + 7, y - 4, x + 8 + w, y + 4]], [x - 8, y + 2.5, 'end', [x - 8 - w, y - 4, x - 7, y + 4]]];
    const spot = spots.find(s => !hits(s[3])) || spots[0]; taken.push(spot[3]);
    return `<text x="${spot[0]}" y="${spot[1]}" text-anchor="${spot[2]}" class="pin-name">${name}</text>`; };
  return `<div class="map"><svg viewBox="0 4 360 168" aria-label="World map">
    <rect y="4" width="360" height="168" fill="#bfe8fb"/>
    ${Object.entries(CONTINENTS).map(([name, c]) => `<path d="${LAND[name]}" fill="${c.color}" stroke="#2b2d42" stroke-width=".7" stroke-linejoin="round"
      ${lands ? `data-pick="${name}" class="land" role="button" aria-label="${name}"` : ''}/>`).join('')}
    ${lands ? Object.entries(CONTINENTS).map(([name, c]) => `<text x="${c.at[0] + 180}" y="${90 - c.at[1] + 3}" class="land-name">${name}</text>`).join('') : ''}
    ${pins.map(p => { const [x, y] = xy(p.at).split(',').map(Number); return `<g class="pin" data-pick="${p.id}" role="button" aria-label="${p.name}">
      <circle cx="${x}" cy="${y}" r="13" fill="transparent"/><circle cx="${x}" cy="${y}" r="4.5" fill="#e2483d" stroke="#2b2d42" stroke-width="1.5"/>
      ${labels ? tag(p) : ''}</g>`; }).join('')}
    <g id="mapPlane" style="transform: translate(${plane[0] + 180}px, ${90 - plane[1]}px)"><text x="-8" y="6" font-size="16">✈️</text></g>
  </svg></div>`;
}
// The plane flies to where he tapped.
async function flyTo([lon, lat]) {
  const p = $('mapPlane'); if (!p) return;
  p.style.transition = 'transform 1.1s ease-in-out'; p.style.transform = `translate(${lon + 180}px, ${90 - lat}px)`;
  sfx.launch?.(); await wait(1150);
}

// ---------- fly to the place ----------
const stamps = new Set();
function makeFly(L) {
  if (L === 0) {   // continents first
    const name = pick(Object.keys(CONTINENTS)), text = `Fly to ${name}!`;
    return pickPuzzle({ label: `fly ${name.toLowerCase()}`, text, say: text, why: `That is ${name}.`, stage: mapSvg({ lands: true }),
      found: async () => { stamps.add(name.toLowerCase()); await flyTo(CONTINENTS[name].at); } }, name);
  }
  const goal = pick(PLACES), clue = L >= 3 ? pick(goal.clues) : goal.clues[0];
  const pins = shuffle([goal, ...others(PLACES, goal, L === 1 ? 2 : L === 2 ? 4 : 6)]);
  const text = `Fly to the place with ${clue[1]}! ${clue[0]}`;
  return pickPuzzle({ label: `fly ${goal.id}`, text, say: `Fly to the place with ${clue[1]}!`, why: goal.fact, stage: mapSvg({ pins }),
    found: async () => { stamps.add(goal.id); await flyTo(goal.at); } }, goal.id);
}

// ---------- where in the world? (reading the names) ----------
function makeWhere(L) {
  const goal = pick(PLACES);
  if (L >= 3 && Math.random() < .5) {   // the other way round: what would you find there?
    const clue = pick(goal.clues), wrong = others(PLACES, goal, 2).map(p => pick(p.clues));
    const text = `What can you find in ${goal.name}?`;
    return pickPuzzle({ label: `find ${goal.id}`, text, say: text, why: goal.fact, stage: mapSvg({ pins: [goal], plane: goal.at }),
      controls: opts(shuffle([clue, ...wrong]).map(c => [c[1], `${c[0]} ${c[1]}`])) }, clue[1]);
  }
  const clue = L >= 2 ? pick(goal.clues) : goal.clues[0];
  const names = shuffle([goal, ...others(PLACES, goal, L === 0 ? 1 : L === 1 ? 2 : 3)]);
  const text = `Where can you find ${clue[1]}?`;
  return pickPuzzle({ label: `where ${goal.id}`, text, say: text, why: goal.fact,
    stage: `<div class="bigpic">${clue[0]}</div>`, controls: opts(names.map(p => [p.id, p.name.replace('the ', '')])) }, goal.id);
}

// ---------- compass flying ----------
const DIRS = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
function makeCompass(L) {
  const size = L >= 3 ? 7 : 5, mid = (size - 1) / 2, legs = L === 0 ? 1 : L === 1 ? 2 : 3, reach = L >= 2 ? 2 : 1;
  let x = mid, y = mid, last = null; const route = [];
  for (let i = 0; i < legs; i++) {
    const open = Object.keys(DIRS).filter(d => d !== last && !(last && DIRS[d][0] === -DIRS[last][0] && DIRS[d][1] === -DIRS[last][1]))
      .filter(d => { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; return nx >= 0 && ny >= 0 && nx < size && ny < size; });
    const d = pick(open), room = d === 'north' ? y : d === 'south' ? size - 1 - y : d === 'east' ? size - 1 - x : x, n = rand(1, Math.max(1, Math.min(reach, room)));
    x += DIRS[d][0] * n; y += DIRS[d][1] * n; route.push([d, n]); last = d;
  }
  const goal = `${x},${y}`, spots = new Set([goal]);
  // Wrong landing spots: the mirror image, and neighbours of the right one.
  for (const s of shuffle([[2 * mid - x, 2 * mid - y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [mid, mid + 1], [mid + 1, mid]])) {
    if (spots.size >= 3) break;
    if (s[0] >= 0 && s[1] >= 0 && s[0] < size && s[1] < size && !(s[0] === mid && s[1] === mid)) spots.add(`${s[0]},${s[1]}`);
  }
  const steps = route.map(([d, n]) => `${d}${n > 1 ? ` ${n}` : ''}`), text = `Fly ${steps.join(', then ')}. Where do you land?`;
  const cells = Array.from({ length: size * size }, (_, i) => { const cx = i % size, cy = Math.floor(i / size), key = `${cx},${cy}`;
    return cx === mid && cy === mid ? '<span class="cell start">✈️</span>' : spots.has(key) ? `<button class="cell spot" data-pick="${key}" aria-label="Land here">🛬</button>` : '<span class="cell"></span>'; }).join('');
  return pickPuzzle({ label: `compass ${steps.join(' ')}`, text, say: text,
    why: `${route.map(([d, n]) => `${n} ${d}`).join(', then ')}. North is up, south is down, east is right and west is left.`,
    stage: `<div class="sky"><div class="rose"><b>N</b><span>W ✛ E</span><b>S</b></div><div class="grid" style="--n:${size}">${cells}</div></div>` }, goal);
}

// ---------- departure board: reading a clock ----------
const NUMS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const digital = (h, m) => `${h}:${String(m).padStart(2, '0')}`;
const spoken = (h, m) => m === 0 ? `${NUMS[h % 12]} o'clock` : m === 30 ? `half past ${NUMS[h % 12]}` : m === 15 ? `quarter past ${NUMS[h % 12]}` : m === 45 ? `quarter to ${NUMS[(h + 1) % 12]}` : `${NUMS[h % 12]} ${m < 10 ? 'oh ' : ''}${m}`;
function clockSvg(h, m) {
  const hand = (angle, len, w) => { const a = (angle - 90) * Math.PI / 180; return `<path d="M50 50 L${50 + len * Math.cos(a)} ${50 + len * Math.sin(a)}" stroke="#2b2d42" stroke-width="${w}" stroke-linecap="round"/>`; };
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#fff" stroke="#2b2d42" stroke-width="4"/>
    ${Array.from({ length: 12 }, (_, i) => { const a = (i * 30 - 90) * Math.PI / 180, n = i || 12; return `<text x="${50 + 36 * Math.cos(a)}" y="${50 + 36 * Math.sin(a) + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#2b2d42">${n}</text>`; }).join('')}
    ${hand((h % 12) * 30 + m / 2, 22, 5)}${hand(m * 6, 32, 3)}<circle cx="50" cy="50" r="3.5" fill="#e2483d"/></svg>`;
}
function makeClock(L) {
  const minutes = L === 0 ? [0] : L === 1 ? [0, 30] : L === 2 ? [0, 15, 30, 45] : Array.from({ length: 12 }, (_, i) => i * 5);
  const h = rand(1, 12), m = pick(minutes), key = (a, b) => `${a}:${b}`;
  const wrong = new Set();
  // Wrong clocks: other hours, and (later on) the hands the wrong way round.
  if (L >= 2 && m && m / 5 !== h % 12) wrong.add(key(m / 5 || 12, (h % 12) * 5));
  while (wrong.size < 2) { const h2 = rand(1, 12), m2 = pick(minutes); if (key(h2, m2) !== key(h, m)) wrong.add(key(h2, m2)); }
  const city = pick(PLACES).name, text = `Your flight to ${city} leaves at ${digital(h, m)}. Which clock shows it?`;
  const clocks = shuffle([key(h, m), ...wrong]).map(k => { const [a, b] = k.split(':').map(Number); return `<button class="card clock" data-pick="${k}" aria-label="A clock">${clockSvg(a, b)}</button>`; }).join('');
  return pickPuzzle({ label: `clock ${digital(h, m)}`, text, say: `Your flight to ${city} leaves at ${spoken(h, m)}. Which clock shows it?`,
    why: `The short hand shows the hour: ${h}. The long hand shows the minutes: ${m === 0 ? `on the 12, so it is exactly ${h} o'clock` : m}.`,
    stage: `<div class="board"><span>✈️ ${city.replace('the ', '')}</span><b>${digital(h, m)}</b></div><div class="clocks">${clocks}</div>` }, key(h, m));
}

// ---------- weather check ----------
const SKIES = [['☀️', 'sunny', true], ['⛅', 'a few clouds', true], ['🌈', 'a rainbow after the rain', true], ['⛈️', 'a thunderstorm', false],
  ['🌫️', 'thick fog', false], ['🌪️', 'a tornado', false], ['🌨️', 'a snowstorm', false]];
const yesNo = () => opts([['yes', '👍 Yes'], ['no', '👎 No']]);
function makeWeather(L) {
  const kind = L === 0 ? 'safe' : L === 1 ? pick(['safe', 'which']) : L === 2 ? pick(['which', 'wind']) : pick(['wind', 'cloud', 'which']);
  if (kind === 'safe') {
    const [pic, name, ok] = pick(SKIES), text = 'Look at the sky. Is it safe to take off?';
    return pickPuzzle({ label: `weather ${name}`, text, say: text, why: ok ? `Yes. It is ${name}, so the pilot can see and the air is calm.` : `No. ${name[0].toUpperCase() + name.slice(1)} is not safe to fly in. Pilots wait for it to pass.`,
      stage: `<div class="bigpic">${pic}</div>`, controls: yesNo() }, ok ? 'yes' : 'no');
  }
  if (kind === 'which') {
    const good = pick(SKIES.filter(s => s[2])), bad = shuffle(SKIES.filter(s => !s[2])).slice(0, 2), text = 'Which sky is safe to fly in?';
    return pickPuzzle({ label: `sky ${good[1]}`, text, say: text, why: `${good[1][0].toUpperCase() + good[1].slice(1)} is safe. Storms, fog and strong winds are not.`,
      stage: `<div class="clocks">${shuffle([good, ...bad]).map(s => `<button class="card sky-card" data-pick="${s[1]}" aria-label="${s[1]}">${s[0]}</button>`).join('')}</div>` }, good[1]);
  }
  if (kind === 'wind') {
    const tail = Math.random() < .5, text = tail ? 'The wind blows from behind the plane. Does the plane go faster or slower?' : 'The wind blows at the front of the plane. Does the plane go faster or slower?';
    return pickPuzzle({ label: `wind ${tail ? 'tail' : 'head'}`, text, say: text,
      why: tail ? 'Faster. Wind from behind pushes the plane along. Pilots call it a tailwind.' : 'Slower. Wind at the front pushes against the plane. Pilots call it a headwind.',
      stage: `<div class="wind">${tail ? '<span>💨💨</span><span class="p">✈️</span>' : '<span class="p">✈️</span><span class="flip">💨💨</span>'}</div>`,
      controls: opts([['faster', '⏩ Faster'], ['slower', '⏪ Slower']]) }, tail ? 'faster' : 'slower');
  }
  const [pic, ask, right, wrongs, why] = pick([
    ['🌧️', 'What falls from a dark gray cloud?', 'rain', ['sand', 'leaves'], 'Rain. Clouds are made of tiny drops of water. When the drops get heavy, they fall as rain.'],
    ['🌨️', 'What falls from a cloud when it is very cold?', 'snow', ['rain', 'sunshine'], 'Snow. When it is freezing, the water in the cloud turns into snowflakes.'],
    ['⚡', 'What is the loud sound that comes after lightning?', 'thunder', ['wind', 'an echo'], 'Thunder. Lightning heats the air so fast that it makes a loud boom.'],
    ['🌬️', 'What is moving air called?', 'wind', ['fog', 'rain'], 'Wind. You cannot see air, but you can feel it move and watch it push the clouds.'],
  ]);
  return pickPuzzle({ label: `cloud ${right}`, text: ask, say: ask, why, stage: `<div class="bigpic">${pic}</div>`,
    controls: opts(shuffle([right, ...wrongs]).map(w => [w, w])) }, right);
}

// ---------- flight calendar: the months of the year ----------
// What comes next and before, which number month, counting on (round the end of the year), and how many days.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
// The year as a grid. mark: months to light up. names: full, short or none (just the numbers).
const yearGrid = (mark = [], names = 'full') => `<div class="year">${MONTHS.map((m, i) =>
  `<span class="month${mark.includes(i) ? ' on' : ''}"><small>${i + 1}</small>${names === 'full' ? m : names === 'short' ? m.slice(0, 3) : ''}</span>`).join('')}</div>`;
function makeMonths(L) {
  const i = rand(0, 11), m = MONTHS[i], near = (right, n = 2) => shuffle([right, ...shuffle(MONTHS.filter(x => x !== right)).slice(0, n)]);
  const ask = (label, text, right, list, why, stageHtml) => pickPuzzle({ label: `months ${label}`, text, say: text, why, stage: stageHtml, controls: opts(list.map(x => [x, x])) }, right);
  const kinds = [['after', 'first'], ['after', 'before', 'first', 'last'], ['before', 'number', 'which', 'add'], ['add', 'back', 'days', 'short', 'number']][L];
  const kind = pick(kinds), grid = L === 0 ? yearGrid([i]) : L === 1 ? yearGrid([i], 'short') : L === 2 ? yearGrid([], 'none') : `<div class="bigpic">🎫</div>`;
  if (kind === 'after') { const r = MONTHS[(i + 1) % 12];
    return ask(`after ${m}`, `Which month comes after ${m}?`, r, near(r), `${r} comes after ${m}.${i === 11 ? ' After December the year starts again.' : ''}`, grid); }
  if (kind === 'before') { const r = MONTHS[(i + 11) % 12];
    return ask(`before ${m}`, `Which month comes before ${m}?`, r, near(r), `${r} comes before ${m}.`, grid); }
  if (kind === 'first') return ask('first', 'Which month is the first month of the year?', 'January', near('January'), 'January is the first month. The year starts on January the first.', L === 0 ? yearGrid([0]) : yearGrid([], 'short'));
  if (kind === 'last') return ask('last', 'Which month is the last month of the year?', 'December', near('December'), 'December is the last month. There are twelve months in a year.', yearGrid([], 'short'));
  if (kind === 'number') { const r = String(i + 1), wrong = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(n => n !== i + 1 && Math.abs(n - i - 1) <= 3)).slice(0, 2).map(String);
    return ask(`number ${m}`, `What number month is ${m}?`, r, shuffle([r, ...wrong]).sort((a, b) => a - b), `${m} is the ${NTH[i]} month of the year.`, grid); }
  if (kind === 'which') return ask(`which ${i + 1}`, `Which month is the ${NTH[i]} month of the year?`, m, near(m), `${m} is the ${NTH[i]} month of the year.`, grid);
  if (kind === 'add' || kind === 'back') { const n = rand(2, L === 3 ? 5 : 3), fwd = kind === 'add', r = MONTHS[(i + (fwd ? n : 12 - n)) % 12];
    const text = fwd ? `Your flight is in ${m}. You fly home ${n} months later. Which month is that?` : `You land in ${m}. You bought the ticket ${n} months before. Which month was that?`;
    return ask(`${kind} ${m} ${n}`, text, r, near(r, L === 3 ? 3 : 2), `Count ${fwd ? 'on' : 'back'} ${n} from ${m}: ${Array.from({ length: n }, (_, k) => MONTHS[(i + (fwd ? k + 1 : 12 - k - 1)) % 12]).join(', ')}.`, grid); }
  if (kind === 'short') return ask(`short ${m}`, `The ticket says ${m.slice(0, 3).toUpperCase()}. Which month is that?`, m, near(m, 3), `${m.slice(0, 3)} is short for ${m}.`, `<div class="board"><span>✈️ ${m.slice(0, 3).toUpperCase()} ${rand(1, 28)}</span></div>`);
  const r = String(DAYS[i]);   // how many days
  return ask(`days ${m}`, `How many days are in ${m}?`, r, ['28', '30', '31'], i === 1 ? 'February has 28 days. In a leap year it has 29.' : `${m} has ${r} days.`, grid);
}

// ---------- pilot checklist: do the steps in order ----------
const CHECKS = [['🚪', 'Close the door'], ['💺', 'Seatbelts on'], ['💡', 'Lights on'], ['⛽', 'Check the fuel'], ['🎧', 'Call the tower'], ['🧭', 'Check the compass'], ['🛞', 'Check the wheels'], ['🪽', 'Flaps down']];
function makeChecklist(L) {
  const count = L === 0 ? 3 : L === 1 ? 4 : L === 2 ? 3 : rand(4, 5), hide = L >= 2;
  const steps = shuffle(CHECKS).slice(0, count), text = hide ? 'Remember the checklist. Then do it in order.' : 'Do the pilot checklist in order, from the top.';
  const list = `<ol class="checks" id="checks">${steps.map(([pic, name], i) => `<li data-row="${i}"><span>${pic}</span>${name}</li>`).join('')}</ol>`;
  const q = { label: `checklist ${count}${hide ? ' hidden' : ''}`, text, say: text, why: `Pilots do the same steps in the same order every time, so nothing is forgotten. ${steps.map(s => s[1]).join(', then ')}.`,
    stage: `<div class="checklist">${list}<div class="check-btns">${shuffle(steps.map((s, i) => [s, i])).map(([[pic, name], i]) => `<button class="card step" data-step="${i}" aria-label="${name}">${pic}</button>`).join('')}</div></div>`,
    solution: steps.map((_, i) => `[data-step="${i}"]`),
    async run(my) {
      if (hide) { await wait(900 + count * 900); if (!alive(my)) return null; $('checks')?.classList.add('covered'); }
      let next = 0;
      for (let wrong = 0; ;) {
        const el = await tap('[data-step]:not(.done)');
        if (!alive(my) || !el) return null;
        if (Number(el.dataset.step) === next) {
          el.classList.add('done'); sfx.tick(next * 4); stage.querySelector(`[data-row="${next}"]`)?.classList.add('ticked');
          if (++next === steps.length) { $('checks')?.classList.remove('covered'); return wrong; }
        } else { await miss(q, ++wrong, el); if (wrong >= 2) $('checks')?.classList.remove('covered'); }
      }
    } };
  return q;
}

// ---------- passport ----------
function openPassport() {
  const one = (id, name, pic) => `<div class="stamp${stamps.has(id) ? ' got' : ''}"><span>${stamps.has(id) ? pic : '❔'}</span><b>${name}</b></div>`;
  const all = [...LANDS.map(l => l.id), ...PLACES.map(p => p.id)], got = all.filter(id => stamps.has(id)).length;
  $('stampList').innerHTML = `<p class="muted">${got} of ${all.length} stamps. Fly somewhere to earn its stamp.</p>
    <div class="stamps">${LANDS.map(l => one(l.id, l.name, l.pic)).join('')}${PLACES.map(p => one(p.id, p.name.replace('the ', ''), p.clues[0][0])).join('')}</div>`;
  $('passport').hidden = false;
}
$('openPassport').addEventListener('click', openPassport);
$('closePassport').addEventListener('click', () => { $('passport').hidden = true; });

startQuest({
  hearOptions: true,
  id: 'planes', title: 'Map Planes',
  games: {
    fly: { name: 'Fly to the place', make: makeFly },
    where: { name: 'Where in the world?', make: makeWhere },
    compass: { name: 'Compass flying', make: makeCompass },
    clock: { name: 'Departure board', make: makeClock },
    weather: { name: 'Weather check', make: makeWeather },
    checklist: { name: 'Pilot checklist', make: makeChecklist },
    months: { name: 'Flight calendar', make: makeMonths },
  },
  levels: ['Runway', 'Clouds', 'Jet stream', 'Around the world'], levelIcon: '☁️',
  steps: 5, route: ['✈️', '🛬'],
  cheers: ['Roger that!', 'Nice flying, captain!', 'Yes! Well spotted.', 'Cleared for takeoff!'],
  arrival: { art: '🛬🌍', text: 'Touchdown! What a great flight!', confetti: ['✈️', '⭐', '🌍', '☁️', '🧳'], unlocked: 'New sky' },
  homeArt: () => '✈️',
  // His own plane, in sixteen looks earned by solving puzzles (names in step with lib/paints.js).
  styles: { field: 'plane', noun: 'plane', pick: 'Tap to fly', art: planeArt,
    names: ['Red Flyer', 'Blue Jet', 'Rainbow Plane', 'Glitter Plane', 'Galaxy Jet', 'Christmas Plane', 'Candy Plane', 'Golden Eagle', 'Jungle Plane', 'Tiger Jet', 'Ocean Plane', 'Dino Plane', 'Fire Jet', 'Ice Plane', 'Unicorn Plane', 'Robot Jet'] },
  tally: n => `🛬 ${n} flight${n === 1 ? '' : 's'}`,
  offline: 'The plane cannot reach the tower. Check the internet, then reload.',
  onHome: progress => { (progress.stamps || []).forEach(s => (place(s) || LANDS.some(l => l.id === s)) && stamps.add(s)); },
  bonus: { kinds: ['count', 'add', 'takeaway', 'more', 'first', 'letters'],
    theme: [['plane', '✈️'], ['cloud', '☁️'], ['bag', '🧳'], ['globe', '🌍'], ['ticket', '🎫'], ['kite', '🪁']] },
});
