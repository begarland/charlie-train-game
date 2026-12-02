// Parent page: kids and their progress, word trains, and the family's parents.
let state = null;
let avatar = null;
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const post = (path, body = {}) => api(path, { method: 'POST', body });
const del = path => api(path, { method: 'DELETE' });

// Picture suggestions for common words; parents can type any emoji instead.
const PICS = { CAT:'🐱', HAT:'🎩', BAT:'🦇', RAT:'🐀', MAT:'🧘', BAG:'🎒', BUG:'🐛', BUS:'🚌', PIG:'🐷', PIN:'📌', PAN:'🍳',
  VAN:'🚐', CAN:'🥫', CAP:'🧢', CUP:'🥤', DOG:'🐕', LOG:'🪵', HOG:'🐗', HUG:'🤗', MUG:'☕', JUG:'🏺', SUN:'☀️', FUN:'🎉',
  PEN:'🖊️', HEN:'🐔', TEN:'🔟', BOX:'📦', FOX:'🦊', SIX:'6️⃣', JET:'✈️', NET:'🥅', NUT:'🥜', HUT:'🛖', COT:'🛏️', DOT:'⚫',
  BED:'🛏️', RED:'🔴', BEE:'🐝', COW:'🐮', CAR:'🚗', BAR:'🍫', JAR:'🫙', BUN:'🍔', RUN:'🏃', MAP:'🗺️', MOP:'🧹', TOP:'🔝',
  POT:'🍲', HOT:'🔥', ANT:'🐜', EGG:'🥚', BALL:'⚽', BELL:'🔔', BOAT:'⛵', COAT:'🧥', GOAT:'🐐', CAKE:'🎂', LAKE:'🏞️',
  RAIN:'🌧️', TRAIN:'🚂', MOON:'🌙', STAR:'⭐', FISH:'🐟', DISH:'🍽️', DUCK:'🦆', SOCK:'🧦', ROCK:'🪨', KING:'👑', RING:'💍', WING:'🪽' };

const when = iso => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'not yet';
const cars = words => `<div class="cars">${words.map(([w, e]) => `<span class="wordcar">${esc(e)} ${esc(w)}</span>`).join('')}</div>`;
// Same rule as the game: in a word train SH, CH and TH ride in one car; in a sentence train each word is a car.
const carsOf = (text, kind) => kind === 'sentence' ? text.split(' ') : text.match(/SH|CH|TH|[A-Z]/g) || [];
const SETTINGS = [
  ['letterCase', 'letter_case', 'Letters', { upper: 'CAPITALS', lower: 'small letters', both: 'a mix of both' }],
  ['speak', 'speak', 'Voice says', { names: 'letter names', sounds: 'letter sounds', both: 'names and sounds' }],
  ['traceLevel', 'trace_level', 'Tracing', { easy: 'easy', medium: 'medium', strict: 'strict', auto: 'auto (stricter later)' }],
  ['math', 'math', 'Bonus rounds (all games)', { off: 'off', 2: 'every 2nd turn', 3: 'every 3rd turn', 4: 'every 4th turn', 5: 'every 5th turn' }],
  ['hints', 'hints', 'Hints', { adaptive: 'slow if spammed', quick: 'always quick' }],
];

async function load() {
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  try { state = await api(`family?day=${day}&tz=${encodeURIComponent(tz)}`); state.day = day; }
  catch (err) { return location.replace('/login.html'); }
  const me = state.parents.find(p => p.id === state.me);
  $('familyName').textContent = '🚂 ' + state.family.name;
  $('signedIn').textContent = `Signed in as ${me.name} (${me.email})`;
  $('adminLink').hidden = !state.isAdmin;
  // On the limited plan: say what is included and how to get the rest.
  const acc = state.access;
  $('planCard').hidden = acc.plan !== 'limited';
  if (acc.plan === 'limited') {
    $('planCount').textContent = `${acc.free.length} of the ${acc.total}`;
    $('planList').textContent = 'Free to play: ' + Object.entries(acc.catalog).map(([w, world]) => {
      const mine = Object.keys(world.games).filter(g => acc.free.includes(`${w}:${g}`)).map(g => world.games[g]);
      return mine.length ? `${world.name} (${mine.join(', ')})` : null;
    }).filter(Boolean).join('; ') + '. The other games show a lock.';
    // Offers from the shop when paying is set up; otherwise the plain link an admin set, if any.
    $('offers').innerHTML = acc.offers.map(o => `<button type="button" class="primary" data-offer="${o.i}">${esc(o.label)}</button>`).join('');
    $('upgradeLink').hidden = !acc.upgradeUrl || acc.offers.length > 0;
    if (acc.upgradeUrl) { $('upgradeLink').href = acc.upgradeUrl; $('upgradeLink').textContent = acc.upgradeText || 'Unlock all games'; }
  }
  // Paying in the shop: how, until when, and a way to cancel.
  $('paidCard').hidden = !acc.paid || acc.plan !== 'full';
  if (acc.paid) {
    const until = acc.paid.until && new Date(acc.paid.until).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    $('paidText').textContent = acc.paid.kind === 'sub'
      ? `You have a subscription. It renews by itself. If you cancel, you keep every game until ${until}.`
      : until ? `You paid once. Every game is yours until ${until}.` : 'You paid once. Every game is yours to keep.';
    $('manageLink').hidden = acc.paid.kind !== 'sub' || !acc.paid.manageUrl;
    if (acc.paid.manageUrl) $('manageLink').href = acc.paid.manageUrl;
  }
  $('weekly').checked = me.weekly_email;
  $('emailNote').hidden = state.emailEnabled;
  renderStart();
  renderKids(); renderTrains(); renderParents(); renderAvatars();
}

// The optional time gate: a daily limit, and the hours when play is allowed.
const hhmm = minutes => minutes == null ? '' : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
function timeGate(k) {
  const on = k.time_limit_min || k.play_from != null;
  const played = Math.round(k.played_sec / 60), extra = Math.round(k.extra_sec / 60);
  return `<details class="unlocks"${on ? ' open' : ''}><summary>Time limits${on ? '' : ' (off)'}</summary>
    <p class="muted">Both are optional. When time is up, the games show a friendly "all done for today" screen. "Try it (not saved)" is never limited.</p>
    <div class="settings">
      <label>Daily play limit
        <select data-setting="timeLimit" aria-label="Daily play limit for ${esc(k.name)}">${[['', 'no limit'], ...[...new Set([10, 15, 20, 30, 45, 60, 90, 120, k.time_limit_min].filter(Boolean))].sort((x, y) => x - y).map(m => [m, `${m} minutes`])]
          .map(([v, text]) => `<option value="${v}"${(k.time_limit_min || '') === v ? ' selected' : ''}>${text}</option>`).join('')}</select></label>
      <label>Play allowed from <input type="time" data-setting="playFrom" value="${hhmm(k.play_from)}" aria-label="Play allowed from, for ${esc(k.name)}"></label>
      <label>until <input type="time" data-setting="playUntil" value="${hhmm(k.play_until)}" aria-label="Play allowed until, for ${esc(k.name)}"></label>
    </div>
    <div class="row"><span class="grow muted">Played today: ${played} min${k.time_limit_min ? ` of ${k.time_limit_min + extra}` : ''}${extra ? ` (includes ${extra} extra)` : ''}</span>
      ${k.time_limit_min ? '<button class="small" data-act="moretime">+10 minutes today</button>' : ''}</div>
  </details>`;
}
// Each game in a puzzle section has its own level. One row per game, plus a way to set them all at once.
function questLevels(k, quest, word, levels, games) {
  const mine = k.quest_levels[quest];
  const options = at => levels.map((l, i) => `<option value="${i}"${i === at ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
  return `<details class="unlocks" open><summary>Each game's ${word}</summary>
    <p class="muted">Every game unlocks its own ${word}s as ${esc(k.name)} finishes it. You can also set them here.</p>
    <div class="settings">${Object.entries(games).map(([id, name]) => `<label>${esc(name)}
      <select data-quest="${quest}" data-game="${id}" aria-label="${esc(name)} ${word} for ${esc(k.name)}">${options(mine[id])}</select></label>`).join('')}
      <label>Set every game to
        <select data-quest="${quest}" data-game="" aria-label="Set every game's ${word}"><option value="">choose…</option>${options(-1)}</select></label></div>
  </details>`;
}
// A fold-out list of numbers: how much each engine (or rocket) after the first one costs.
function unlockEditor(k, field, title, items, tiers, unit) {
  return `<details class="unlocks" data-field="${field}"><summary>${title}</summary>
    <p class="muted">${esc(k.name)} starts with the ${esc(items[0].name)}. Set how many ${unit} unlock each of the others.</p>
    <div class="settings">${items.slice(1).map((item, i) => `<label>${esc(item.name)}
      <input type="number" inputmode="numeric" min="1" max="10000" data-tier="${i}" value="${tiers[i]}" aria-label="${unit} for ${esc(item.name)}"></label>`).join('')}</div>
    <div class="row"><button class="small primary" data-act="tiers">Save unlocks</button>
      <button class="small" data-act="tiers-default">Use the usual numbers</button><span class="msg"></span></div>
  </details>`;
}
const pickList = (k, field, column, label, options, cls = '') => `<label class="${cls}">${label}
  <select data-setting="${field}" aria-label="${label} for ${esc(k.name)}">${Object.entries(options).map(([v, text]) =>
    `<option value="${v}"${String(k[column]) === v ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`;
const setting = (k, field) => pickList(k, ...SETTINGS.find(s => s[0] === field));
const openTab = {};   // which game's tab is showing for each kid, kept across re-renders

// A short checklist for a brand-new family. It ticks itself off, and goes away once a kid's device is signed in.
function renderStart() {
  const kids = state.kids, steps = [
    [kids.length > 0, 'Add your kid', 'Type their name under <b>Add a kid</b> below and pick a picture.'],
    [kids.some(k => k.has_ticket), 'Make their login link', 'On their card, press <b>New login link</b>. It is their key: no password to remember.'],
    [state.started.kid_devices > 0, 'Open the link on the phone or tablet they will play on', 'Send it to that device (a text or AirDrop works), open it there and press <b>All aboard!</b> once. It stays signed in.'],
    [state.started.on_home_screen > 0, 'Add it to the home screen', 'On that device: the browser\'s Share button, then <b>Add to Home Screen</b>. It then opens like an app.'],
  ];
  let hidden = false; try { hidden = localStorage.getItem('wt.start.hide') === '1'; } catch {}
  const done = steps.slice(0, 3).every(s => s[0]);
  $('startCard').hidden = hidden || done;
  if ($('startCard').hidden) return;
  const next = steps.findIndex(s => !s[0]);
  $('startSteps').innerHTML = steps.map(([ok, title, how], i) => `<li class="${ok ? 'done' : i === next ? 'next' : ''}"><span class="tick">${ok ? '✅' : i + 1}</span>
    <div><b>${title}</b>${ok ? '' : `<p class="muted">${how}</p>`}</div></li>`).join('');
}
$('hideStart').onclick = () => { try { localStorage.setItem('wt.start.hide', '1'); } catch {} $('startCard').hidden = true; };

// Birthday: optional. Month and day give a happy-birthday in the games; the year (also optional) gives an age.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function birthdayNote(k) {
  if (k.birthday_in == null) return '';
  if (k.birthday_in === 0) return ` <b>🎂 Happy birthday${k.age != null ? `: ${k.age} today` : ''}!</b>`;
  return k.birthday_in <= 14 ? ` 🎂 Birthday in ${k.birthday_in} day${k.birthday_in === 1 ? '' : 's'}.` : '';
}
function birthdayEditor(k) {
  const year = new Date().getFullYear();
  return `<details class="unlocks bday"><summary>Birthday (optional)${k.birth_month ? `: ${MONTHS[k.birth_month - 1]} ${k.birth_day}${k.age != null ? `, age ${k.age}` : ''}` : ''}</summary>
    <p class="muted">Only used to say happy birthday in the games and, with the year, to show ${esc(k.name)}'s age next to their progress. Leave it empty if you would rather not say. <a href="/privacy.html">How we handle it</a>.</p>
    <div class="settings">
      <label>Month <select data-bday="month"><option value="">–</option>${MONTHS.map((m, i) => `<option value="${i + 1}"${k.birth_month === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
      <label>Day <select data-bday="day"><option value="">–</option>${Array.from({ length: 31 }, (_, i) => `<option${k.birth_day === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label>Year (optional) <select data-bday="year"><option value="">–</option>${Array.from({ length: 13 }, (_, i) => `<option${k.birth_year === year - i ? ' selected' : ''}>${year - i}</option>`).join('')}</select></label>
    </div>
    <div class="row"><button class="small primary" data-act="bday">Save birthday</button><button class="small" data-act="bday-clear">Remove</button><span class="msg"></span></div>
  </details>`;
}

// Today in a sentence or two: how long, how much, how well, what got better and what was earned.
function todayNote(k) {
  const t = k.today, min = Math.round((k.played_sec || 0) / 60);
  if (!t || !t.answers) return min ? `Today: ${min} minute${min === 1 ? '' : 's'} of play, no answers saved yet.` : 'Has not played today.';
  const list = items => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1);
  const WORLD = { train: 'Word Trains', rockets: 'Math Rockets', ships: 'Puzzle Ships', trucks: 'Physics Trucks', planes: 'Map Planes', cars: 'Kindness Cars' };
  const parts = [`<b>Today:</b> ${min ? `${min} minute${min === 1 ? '' : 's'}, ` : ''}${t.answers} answer${t.answers === 1 ? '' : 's'}, ${Math.round(100 * t.right / t.answers)}% right first try in ${list(t.worlds.map(w => WORLD[w]))}.`];
  if (t.better.length) parts.push(`Got better at ${list(t.better.map(esc))}.`);
  if (t.earned.length) parts.push(`🎉 Earned the ${list(t.earned.map(esc))}.`);
  return parts.join(' ');
}
// One card per kid: what both games share on top, then a tab for each game with its own progress and settings.
function renderKids() {
  $('kids').innerHTML = state.kids.length ? state.kids.map(k => {
    const tab = openTab[k.id] || 'train';
    const planet = state.planets[Math.min(k.rocket_level, state.planets.length - 1)];
    return `
    <div class="kid" data-kid="${esc(k.id)}">
      <div class="row">
        <span class="avatar">${esc(k.avatar)}</span>
        <div class="grow"><div class="who">${esc(k.name)}</div>
          <div class="muted">Last played ${when(k.last_played)}</div>
          <div class="today">${todayNote(k)}${birthdayNote(k)}</div></div>
      </div>
      <div class="row">
        <a class="btn small primary" href="/?kid=${encodeURIComponent(k.id)}">Play on this device</a>
        <a class="btn small" href="/?kid=${encodeURIComponent(k.id)}&trial=1">Try it (not saved)</a>
        <button class="small" data-act="ticket">${k.has_ticket ? 'New login link' : 'Get login link'}</button>
        <button class="small" data-act="stats" data-game="all">📊 View all progress</button>
      </div>
      <div class="settings">${setting(k, 'letterCase')}${setting(k, 'traceLevel')}${setting(k, 'math')}</div>
      ${timeGate(k)}
      ${birthdayEditor(k)}
      <div class="slot"></div>

      <div class="tabs" role="tablist" aria-label="Game">
        <button type="button" role="tab" data-tab="train" aria-selected="${tab === 'train'}">🚂 Word Trains</button>
        <button type="button" role="tab" data-tab="rockets" aria-selected="${tab === 'rockets'}">🚀 Math Rockets</button>
        <button type="button" role="tab" data-tab="ships" aria-selected="${tab === 'ships'}">⛵ Puzzle Ships</button>
        <button type="button" role="tab" data-tab="trucks" aria-selected="${tab === 'trucks'}">🚚 Physics Trucks</button>
        <button type="button" role="tab" data-tab="planes" aria-selected="${tab === 'planes'}">✈️ Map Planes</button>
        <button type="button" role="tab" data-tab="cars" aria-selected="${tab === 'cars'}">🚗 Kindness Cars</button>
      </div>
      <div class="panel" data-panel="train"${tab === 'train' ? '' : ' hidden'}>
        <div class="row"><span class="grow muted">${k.words} words made · ${k.stars} trains finished</span>
          <button class="primary small" data-act="stats" data-game="train">See progress</button></div>
        <div class="settings">${setting(k, 'speak')}${setting(k, 'hints')}
          <label class="check"><input type="checkbox" data-setting="smartPractice"${k.smart_practice ? ' checked' : ''}> Bring back tricky trains</label>
          <label class="check"><input type="checkbox" data-setting="explainTrain"${k.explain_train ? ' checked' : ''}> Explain bonus-round answers</label></div>
        ${unlockEditor(k, 'unlockTiers', 'Engine unlocks', state.engines, k.unlock_tiers || state.defaultTiers, 'Word Trains words')}
      </div>
      <div class="panel" data-panel="rockets"${tab === 'rockets' ? '' : ' hidden'}>
        <div class="row"><span class="grow muted">${k.rocket_answers} answers · ${k.rocket_flights} rocket flights · on ${esc(planet.name)}</span>
          <button class="primary small" data-act="stats" data-game="rockets">See progress</button></div>
        <div class="settings">${pickList(k, 'rocketLevel', 'rocket_level', 'Rocket planet',
          Object.fromEntries(state.planets.map((p, i) => [i, `${p.name}: ${p.skill}`])), 'wide')}
          ${pickList(k, 'shopLevel', 'shop_level', 'Space shop level',
          Object.fromEntries(state.shopLevels.map((p, i) => [i, `${p.name}: ${p.skill}`])), 'wide')}
          ${pickList(k, 'shopTotal', 'shop_total', 'Space shop "= total" while paying',
          { auto: 'easier levels only', show: 'always show', hide: 'hide (shows after 2 misses)' }, 'wide')}
          ${pickList(k, 'stacksStyle', 'stacks_style', 'Fuel stacks',
          { auto: 'follows the rocket planet', hands: 'hands-on: load and share real rods', mixed: 'mixed: by hand and with sums', sums: 'sums only (× and ÷)' }, 'wide')}
          ${pickList(k, 'shopDecimal', 'shop_decimal', 'Space shop prices',
          { auto: 'coins as whole numbers (91)', always: 'always with a decimal ($0.91)' }, 'wide')}
          <label class="check wide"><input type="checkbox" data-setting="explainRockets"${k.explain_rockets ? ' checked' : ''}> Explain the answer after each right one</label></div>
        ${unlockEditor(k, 'rocketTiers', 'Rocket unlocks', state.ships, k.rocket_tiers || state.defaultShipTiers, 'Math Rockets answers')}
      </div>

      <div class="panel" data-panel="ships"${tab === 'ships' ? '' : ' hidden'}>
        <div class="row"><span class="grow muted">${k.ship_answers} puzzles solved · ${k.ship_voyages} voyages</span>
          <button class="primary small" data-act="stats" data-game="ships">See progress</button></div>
        ${questLevels(k, 'ships', 'sea', state.seas, state.shipGames)}
        <div class="settings">${pickList(k, 'shipRead', 'ship_read', 'Reading the sentences aloud', { tap: 'only when tapped (so they read first)', always: 'always read aloud' }, 'wide')}</div>
        ${unlockEditor(k, 'boatTiers', 'Boat unlocks', state.boats, k.boat_tiers || state.defaultTiers, 'Puzzle Ships puzzles')}
      </div>
      <div class="panel" data-panel="trucks"${tab === 'trucks' ? '' : ' hidden'}>
        <div class="row"><span class="grow muted">${k.truck_answers} puzzles solved · ${k.truck_jobs} jobs done</span>
          <button class="primary small" data-act="stats" data-game="trucks">See progress</button></div>
        ${questLevels(k, 'trucks', 'site', state.sites, state.truckGames)}
        <div class="settings"><label class="check wide"><input type="checkbox" data-setting="explainTrucks"${k.explain_trucks ? ' checked' : ''}> Explain why after each right answer</label></div>
        ${unlockEditor(k, 'truckTiers', 'Truck unlocks', state.rigs, k.truck_tiers || state.defaultTiers, 'Physics Trucks puzzles')}
      </div>
      <div class="panel" data-panel="planes"${tab === 'planes' ? '' : ' hidden'}>
        <div class="row"><span class="grow muted">${k.plane_answers} puzzles solved · ${k.plane_flights} flights done</span>
          <button class="primary small" data-act="stats" data-game="planes">See progress</button></div>
        ${questLevels(k, 'planes', 'sky level', state.skies, state.planeGames)}
        ${unlockEditor(k, 'planeTiers', 'Plane unlocks', state.jets, k.plane_tiers || state.defaultTiers, 'Map Planes puzzles')}
      </div>
      <div class="panel" data-panel="cars"${tab === 'cars' ? '' : ' hidden'}>
        <div class="row"><span class="grow muted">${k.car_answers} puzzles solved · ${k.car_drives} drives done</span>
          <button class="primary small" data-act="stats" data-game="cars">See progress</button></div>
        ${questLevels(k, 'cars', 'road', state.roads, state.carGames)}
        ${unlockEditor(k, 'carTiers', 'Car unlocks', state.autos, k.car_tiers || state.defaultTiers, 'Kindness Cars puzzles')}
      </div>

      <div class="row danger-row">
        <button class="small danger" data-act="clear">Clear progress</button>
        <button class="small danger" data-act="remove">Remove ${esc(k.name)}</button>
      </div>
    </div>`; }).join('') : '<p class="muted">No kids yet. Add one below to start playing.</p>';
}
$('kids').addEventListener('click', e => {
  const tab = e.target.dataset?.tab; if (!tab) return;
  const box = e.target.closest('[data-kid]');
  openTab[box.dataset.kid] = tab;
  box.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  box.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== tab; });
});

$('kids').addEventListener('click', async e => {
  const act = e.target.dataset?.act; if (!act) return;
  const box = e.target.closest('[data-kid]'), id = box.dataset.kid;
  const kid = state.kids.find(k => k.id === id);
  if (act === 'stats') return showStats(id, e.target.dataset.game);
  if (act === 'moretime') { await post(`kids/${id}/time`, { day: state.day, minutes: 10 }); return load(); }
  if (act === 'bday' || act === 'bday-clear') {
    const ed = e.target.closest('.bday'), msg = ed.querySelector('.msg'), pick = f => ed.querySelector(`[data-bday=${f}]`).value;
    const birthday = act === 'bday-clear' ? null : { month: Number(pick('month')), day: Number(pick('day')), year: pick('year') ? Number(pick('year')) : null };
    try { await api('kids/' + id, { method: 'PATCH', body: { birthday } }); await load(); }
    catch (err) { msg.className = 'msg'; msg.textContent = err.message; }
    return;
  }
  if (act === 'tiers' || act === 'tiers-default') {
    const editor = e.target.closest('.unlocks'), field = editor.dataset.field;
    const msg = editor.querySelector('.msg');
    const defaults = state.defaultTiers;   // the same usual numbers for engines, rockets, boats and trucks
    const tiers = act === 'tiers' ? [...editor.querySelectorAll('[data-tier]')].map(i => Number(i.value)) : null;
    try {
      await api('kids/' + id, { method: 'PATCH', body: { [field]: tiers } });
      if (!tiers) editor.querySelectorAll('[data-tier]').forEach((i, n) => { i.value = defaults[n]; });
      kid[{ unlockTiers: 'unlock_tiers', rocketTiers: 'rocket_tiers', boatTiers: 'boat_tiers', truckTiers: 'truck_tiers', planeTiers: 'plane_tiers', carTiers: 'car_tiers' }[field]] = tiers;
      msg.className = 'msg ok'; msg.textContent = 'Saved';
    } catch (err) { msg.className = 'msg'; msg.textContent = err.message; }
    return;
  }
  if (act === 'clear') {
    if (!confirm(`Clear all of ${kid.name}'s progress? Their words, stars and stats go back to zero. This cannot be undone.`)) return;
    await del(`kids/${id}/progress`); $('statsCard').hidden = true; return load();
  }
  if (act === 'remove') {
    if (!confirm(`Remove ${kid.name} and all of their progress? This cannot be undone.`)) return;
    await del('kids/' + id); $('statsCard').hidden = true; return load();
  }
  if (act === 'ticket') {
    if (kid.has_ticket && !confirm(`Make a new login link for ${kid.name}? The old link will stop working. Devices already signed in stay signed in.`)) return;
    const { token } = await post(`kids/${id}/ticket`);
    kid.has_ticket = true; e.target.textContent = 'New login link';
    const link = `${location.origin}/ticket.html#${token}`;
    box.querySelector('.slot').innerHTML = `<div class="ticket">
      <b>🎟️ ${esc(kid.name)}'s login link</b>
      <input readonly value="${esc(link)}" aria-label="Login link" onfocus="this.select()">
      <div class="row"><button class="small" data-copy="${esc(link)}">Copy link</button>
      <span class="muted">Open it once on ${esc(kid.name)}'s device and tap All aboard. Copy it now: it is shown only this once.</span></div></div>`;
  }
});
$('kids').addEventListener('change', async e => {
  // A puzzle game's level, or "set every game to".
  const quest = e.target.dataset?.quest;
  if (quest && e.target.value !== '') {
    const id = e.target.closest('[data-kid]').dataset.kid, level = Number(e.target.value), game = e.target.dataset.game;
    await api('kids/' + id, { method: 'PATCH', body: game ? { questLevel: { quest, game, level } } : { [{ ships: 'shipLevel', trucks: 'truckLevel', planes: 'planeLevel', cars: 'carLevel' }[quest]]: level } });
    if (!game) await load();
    return;
  }
  const field = e.target.dataset?.setting; if (!field) return;
  if (['timeLimit', 'playFrom', 'playUntil'].includes(field)) {   // the time gate: empty means "off"
    const raw = e.target.value, id = e.target.closest('[data-kid]').dataset.kid;
    const value = raw === '' ? null : field === 'timeLimit' ? Number(raw) : Number(raw.slice(0, 2)) * 60 + Number(raw.slice(3, 5));
    await api('kids/' + id, { method: 'PATCH', body: { [field]: value } });
    if (field === 'timeLimit') await load();
    return;
  }
  const id = e.target.closest('[data-kid]').dataset.kid;
  const value = e.target.type === 'checkbox' ? e.target.checked : ['rocketLevel', 'shopLevel', 'shipLevel', 'truckLevel'].includes(field) ? Number(e.target.value) : e.target.value;
  await api('kids/' + id, { method: 'PATCH', body: { [field]: value } });
});
document.addEventListener('click', async e => {
  const link = e.target.dataset?.copy; if (!link) return;
  try { await navigator.clipboard.writeText(link); e.target.textContent = 'Copied'; }
  catch { e.target.closest('.ticket').querySelector('input').select(); }
});

async function showStats(id, game = 'train') {
  const s = await api(`kids/${id}/stats?tz=${encodeURIComponent(tz)}`);
  const secs = ms => ms == null ? '–' : (ms / 1000).toFixed(1) + ' s';
  const pct = (right, total) => total ? Math.round(100 * right / total) + '%' : '–';
  // Two cells: the percentage right first try, then the count behind it.
  const firstTry = (right, total) => `<td class="num"><b>${pct(right, total)}</b></td><td class="num">${right}</td>`;
  const NAMES = { train: '🚂 Word Trains', rockets: '🚀 Math Rockets', ships: '⛵ Puzzle Ships', trucks: '🚚 Physics Trucks', planes: '✈️ Map Planes', cars: '🚗 Kindness Cars' };
  $('statsH').textContent = `${s.kid.avatar} ${s.kid.name}: ${game === 'all' ? 'all progress' : NAMES[game] + ' progress'}`;
  const r = s.rockets;
  const rocketHtml = (!r.answered ? `<p class="muted">No Math Rockets answers yet.</p>` : `
    <div class="tiles">
      <div class="tile"><b>${r.answered}</b><span>Answers</span></div>
      <div class="tile"><b>${pct(r.first_try, r.answered)}</b><span>Right first try (${r.first_try} of ${r.answered})</span></div>
      <div class="tile"><b>${r.flights}</b><span>Rocket flights</span></div>
      <div class="tile"><b>${esc(r.planet)}</b><span>Furthest planet</span></div>
    </div>
    <div class="scroll"><table>
      <tr><th>Planet or game</th><th class="num">Answers</th><th class="num">% right</th><th class="num">First try</th><th>Skill</th></tr>
      ${r.planets.map(p => `<tr><td>${esc(p.name)}</td><td class="num">${p.answered}</td>${firstTry(p.first_try, p.answered)}<td>${esc(p.skill)}</td></tr>`).join('')}
      ${r.games.map(g => `<tr><td>${esc(g.name)}</td><td class="num">${g.answered}</td>${firstTry(g.first_try, g.answered)}<td>Side game</td></tr>`).join('')}
    </table></div>`);
  const trainHtml = (!s.totals.words ? `<p class="muted">${esc(s.kid.name)} has not made any words yet.</p>` : `
    <div class="tiles">
      <div class="tile"><b>${s.totals.words}</b><span>Words made</span></div>
      <div class="tile"><b>${pct(s.totals.first_try, s.totals.words)}</b><span>Right first try (${s.totals.first_try} of ${s.totals.words})</span></div>
      <div class="tile"><b>${s.totals.trains}</b><span>Trains finished</span></div>
      <div class="tile"><b>${s.totals.days}</b><span>Days played</span></div>
      <div class="tile"><b>${when(s.totals.last_played)}</b><span>Last played</span></div>
      ${s.totals.math_asked ? `<div class="tile"><b>${pct(s.totals.math_first_try, s.totals.math_asked)}</b><span>Bonus right first try (${s.totals.math_first_try} of ${s.totals.math_asked})</span></div>` : ''}
    </div>
    <div class="cols">
      <div><h3>Recent days</h3><div class="scroll"><table>
        <tr><th>Day</th><th class="num">Words</th><th class="num">Trains</th></tr>
        ${s.days.map(d => `<tr><td>${when(d.day + 'T12:00:00')}</td><td class="num">${d.words}</td><td class="num">${d.trains}</td></tr>`).join('')}
      </table></div></div>
      <div><h3>Words that needed help</h3>${s.words.length ? `<div class="scroll"><table>
        <tr><th>Word</th><th class="num">Made</th><th class="num">Wrong taps</th><th class="num">Hints</th></tr>
        ${s.words.map(w => `<tr><td>${esc(w.word)}</td><td class="num">${w.times}</td><td class="num">${w.wrong_taps}</td><td class="num">${w.hints}</td></tr>`).join('')}
      </table></div>` : '<p class="muted">None so far. Every car was picked first try.</p>'}</div>
      <div><h3>Games played</h3><div class="scroll"><table>
        <tr><th>Game</th><th class="num">Words</th><th class="num">% right</th><th class="num">First try</th></tr>
        ${s.modes.map(m => `<tr><td>${{ swap: 'Swap a car', build: 'Build it', missing: 'Missing car', math: 'Math questions', depot: 'Train depot', yard: 'Train yard', name: 'My name' }[m.mode] || esc(m.mode)}</td><td class="num">${m.words}</td>${firstTry(m.first_try, m.words)}</tr>`).join('')}
      </table></div></div>
      <div><h3>Letters traced</h3><div class="scroll"><table>
        <tr><th>Letter</th><th class="num">Times</th><th class="num">Average time</th></tr>
        ${s.letters.map(l => `<tr><td>${esc(l.letter)}</td><td class="num">${l.times}</td><td class="num">${secs(l.avg_ms)}</td></tr>`).join('')}
      </table></div></div>
    </div>`);
  // Puzzle Ships and Physics Trucks share one layout.
  const questHtml = (d, words) => !d.answered ? `<p class="muted">No ${words.title} puzzles solved yet.</p>` : `
    <div class="tiles">
      <div class="tile"><b>${d.answered}</b><span>Puzzles solved</span></div>
      <div class="tile"><b>${pct(d.first_try, d.answered)}</b><span>Right first try (${d.first_try} of ${d.answered})</span></div>
      <div class="tile"><b>${d.voyages}</b><span>${words.trips}</span></div>
      <div class="tile"><b>${esc(d.level)}</b><span>${words.furthest}</span></div>
    </div>
    <div class="scroll"><table>
      <tr><th>Game</th><th class="num">Solved</th><th class="num">% right</th><th class="num">First try</th><th>${words.level}</th>${words.heard ? '<th class="num">Asked to hear it</th>' : ''}</tr>
      ${d.games.map(g => `<tr><td>${esc(g.name)}</td><td class="num">${g.answered}</td>${firstTry(g.first_try, g.answered)}<td>${esc(g.level)}</td>${words.heard ? `<td class="num">${g.heard}</td>` : ''}</tr>`).join('')}
    </table></div>`;
  const shipHtml = questHtml(s.ships, { title: 'Puzzle Ships', trips: 'Voyages', furthest: 'Furthest sea', level: 'Sea', heard: true });
  const truckHtml = questHtml(s.trucks, { title: 'Physics Trucks', trips: 'Jobs done', furthest: 'Furthest site', level: 'Site' });
  const planeHtml = questHtml(s.planes, { title: 'Map Planes', trips: 'Flights done', furthest: 'Furthest sky', level: 'Sky' });
  const carHtml = questHtml(s.cars, { title: 'Kindness Cars', trips: 'Drives done', furthest: 'Furthest road', level: 'Road' });
  const parts = { train: trainHtml, rockets: rocketHtml, ships: shipHtml, trucks: truckHtml, planes: planeHtml, cars: carHtml };
  // "View all progress" stacks the four games, each under its own heading.
  // An approximate school-grade guide: bragging rights, with its limits spelled out.
  const L = s.level, lvl = (title, g) => `<div class="tile"><b class="grade">${g ? esc(g.name) : '–'}</b><span>${title}</span>
    <span class="delta">${g ? `From ${esc(g.because)}` : `Shows after ${L.need} right first try at one level`}</span>
    ${g && L.usualGrade != null && g.grade > L.usualGrade ? `<span class="delta up">▲ Ahead of most ${L.age}-year-olds</span>` : ''}</div>`;
  const levelHtml = `<h3 class="game-head">🎓 About what grade level?</h3>
    <div class="tiles">${lvl('Math', L.math)}${lvl('Reading', L.reading)}${L.age != null ? `<div class="tile"><b>${L.age}</b><span>Years old</span><span class="delta">Most ${L.age}-year-olds are in ${esc(L.usual)}</span></div>` : ''}</div>
    <p class="muted">A rough guide in US school grades, not a test. It takes the hardest level ${esc(s.kid.name)} has done well here (${L.need} or more right first try) and matches it to the grade where that skill is usually taught.</p>`;
  $('stats').innerHTML = levelHtml + `<h3 class="game-head">📈 Trends</h3><div id="trends" class="stack"></div>` +
    (game === 'all' ? Object.keys(parts).map(g => `<h3 class="game-head">${NAMES[g]}</h3>${parts[g]}`).join('') : `<h3 class="game-head">Totals</h3>` + (parts[game] || trainHtml));
  $('statsCard').hidden = false;
  renderTrends($('trends'), s, game);
  $('statsCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Trends: is it getting better? The last 7 days against the 7 before, accuracy week by week, how much play, and each skill now against before.
function renderTrends(box, s, game) {
  const t = s.trends, C = Charts, games = game === 'all' ? Object.keys(C.GAME) : [game];
  const pct = (right, n) => n ? Math.round(100 * right / n) : null;
  if (!t.days.length && !t.weeks.some(w => games.includes(w.game)) && !t.minutes.length) {
    box.innerHTML = `<p class="muted">Trends show up here after ${esc(s.kid.name)} has played on a few different days.</p>`; return;
  }
  // --- this week against last week ---
  const days = C.lastDays(14), sum = (from, to, f) => days.slice(from, to).reduce((n, d) => n + f(d), 0);
  const on = (d, key) => t.days.filter(r => r.day === d && games.includes(r.game)).reduce((n, r) => n + r[key], 0);
  const mins = d => (t.minutes.find(r => r.day === d)?.seconds || 0) / 60;
  const now = { n: sum(7, 14, d => on(d, 'answered')), right: sum(7, 14, d => on(d, 'first_try')), min: sum(7, 14, mins), days: sum(7, 14, d => on(d, 'answered') ? 1 : 0) };
  const was = { n: sum(0, 7, d => on(d, 'answered')), right: sum(0, 7, d => on(d, 'first_try')), min: sum(0, 7, mins), days: sum(0, 7, d => on(d, 'answered') ? 1 : 0) };
  const delta = (a, b, unit) => b == null || a == null ? '<span class="delta">no week before to compare</span>'
    : a === b ? '<span class="delta">same as the week before</span>'
    : `<span class="delta ${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${Math.abs(a - b)}${unit} ${a > b ? 'more' : 'less'} than the week before</span>`;
  const pNow = pct(now.right, now.n), pWas = pct(was.right, was.n), had = was.n > 0 || was.min > 0;
  const tiles = `<div class="tiles">
    <div class="tile"><b>${pNow == null ? '–' : pNow + '%'}</b><span>Right first try, last 7 days</span>${delta(pNow, pWas, ' points')}</div>
    <div class="tile"><b>${now.n}</b><span>Answers, last 7 days</span>${delta(now.n, had ? was.n : null, '')}</div>
    <div class="tile"><b>${now.days}</b><span>Days played, last 7 days</span>${delta(now.days, had ? was.days : null, '')}</div>
    <div class="tile"><b>${Math.round(now.min)}</b><span>Minutes played, all games</span>${delta(Math.round(now.min), had ? Math.round(was.min) : null, ' min')}</div>
  </div>`;
  // --- each skill: the last two weeks against everything before ---
  const skills = t.skills.filter(r => games.includes(r.game) && r.now_n + r.before_n > 0).map(r => {
    const a = pct(r.now_right, r.now_n), b = pct(r.before_right, r.before_n);
    return { ...r, a, b, change: r.now_n >= 5 && r.before_n >= 5 ? a - b : null };
  }).sort((x, y) => (y.change ?? -999) - (x.change ?? -999) || y.now_n - x.now_n);
  const better = skills.filter(r => r.change >= 5).slice(0, 3), worse = skills.filter(r => r.change != null && r.change <= -5).slice(-3).reverse();
  const icon = { train: '🚂', rockets: '🚀', ships: '⛵', trucks: '🚚', planes: '✈️', cars: '🚗' };
  const list = rows => rows.map(r => `${icon[r.game]} ${esc(r.name)} (${r.b}% → ${r.a}%)`).join(', ');
  const headline = (better.length ? `<p><b>Getting better:</b> ${list(better)}</p>` : '') + (worse.length ? `<p><b>Could use practice:</b> ${list(worse)}</p>` : '');
  const cell = (p, n) => `<td class="num">${p == null ? '–' : `<b>${p}%</b> <span class="muted">of ${n}</span>`}</td>`;
  const changeCell = r => r.change == null ? `<span class="muted">${!r.before_n ? 'new' : !r.now_n ? 'not played lately' : 'too few to tell'}</span>`
    : Math.abs(r.change) < 5 ? 'steady' : `<span class="delta ${r.change > 0 ? 'up' : 'down'}">${r.change > 0 ? '▲' : '▼'} ${Math.abs(r.change)} points</span>`;
  const skillTable = !skills.length ? '' : `<div><h3>Each skill: last 2 weeks against before</h3>
    <p class="muted">Right first try. A change needs at least 5 answers on each side.</p>
    <div class="scroll"><table><tr><th>Skill</th><th class="num">Before</th><th class="num">Last 2 weeks</th><th>Change</th></tr>
    ${skills.map(r => `<tr><td>${icon[r.game]} ${esc(r.name)}</td>${cell(r.b, r.before_n)}${cell(r.a, r.now_n)}<td>${changeCell(r)}</td></tr>`).join('')}</table></div></div>`;
  box.innerHTML = tiles + headline + `<div class="charts"><div id="tAcc"></div><div id="tAns"></div><div id="tMin"></div><div id="tTrace"></div></div>` + skillTable;

  // --- week by week (starting at the first week with anything in it) ---
  let weeks = C.lastWeeks(12);
  const first = weeks.findIndex(w => t.weeks.some(r => r.week === w && games.includes(r.game)) || t.tracing.some(r => r.week === w));
  weeks = weeks.slice(Math.max(0, Math.min(first < 0 ? 8 : first, 8)));
  const wk = (w, g) => t.weeks.find(r => r.week === w && r.game === g);
  C.line($('tAcc'), { title: 'Right first try, week by week', sub: 'Higher is better. Each point is one week (starting Monday).', xName: 'Week of', percent: true, fmt: v => Math.round(v) + '%',
    x: weeks.map(C.short), series: games.map(g => ({ name: C.GAME_NAMES[g], color: C.GAME[g],
      values: weeks.map(w => { const r = wk(w, g); return r ? 100 * r.first_try / r.answered : null; }), counts: weeks.map(w => { const r = wk(w, g); return r ? r.answered + ' answers' : null; }) })) });
  const d30 = C.lastDays(30);
  C.columns($('tAns'), { title: 'Answers each day, last 30 days', xName: 'Day', x: d30.map(C.short),
    series: games.map(g => ({ name: C.GAME_NAMES[g], color: C.GAME[g], values: d30.map(d => t.days.find(r => r.day === d && r.game === g)?.answered || 0) })) });
  C.columns($('tMin'), { title: 'Minutes played each day, last 30 days', sub: 'All four games together.', xName: 'Day', x: d30.map(C.short), fmt: v => String(Math.round(v)),
    series: [{ name: 'Minutes', color: C.BLUE, values: d30.map(d => Math.round(mins(d))) }], empty: 'No play time counted in the last 30 days.' });
  if (games.includes('train')) C.line($('tTrace'), { title: 'Time to trace a letter, week by week', sub: 'Lower is better: the average seconds per letter in Word Trains.', xName: 'Week of',
    fmt: v => v.toFixed(1) + ' s', x: weeks.map(C.short), empty: 'No letters traced in the last 12 weeks.',
    series: [{ name: 'Seconds per letter', color: C.BLUE, values: weeks.map(w => { const r = t.tracing.find(x => x.week === w); return r ? r.avg_ms / 1000 : null; }),
      counts: weeks.map(w => { const r = t.tracing.find(x => x.week === w); return r ? r.letters + ' letters' : null; }) }] });
  else $('tTrace').remove();
}
$('closeStats').onclick = () => { $('statsCard').hidden = true; };

function renderAvatars() {
  avatar ??= state.avatars[0];
  $('avatars').innerHTML = state.avatars.map(a => `<button type="button" aria-pressed="${a === avatar}" data-avatar="${a}">${a}</button>`).join('');
}
$('avatars').addEventListener('click', e => { if (e.target.dataset.avatar) { avatar = e.target.dataset.avatar; renderAvatars(); } });
onSubmit($('addKid'), $('kidMsg'), async body => { await post('kids', { ...body, avatar }); $('addKid').reset(); await load(); });

function renderTrains() {
  $('trains').innerHTML = state.trains.length ? state.trains.map(t => `
    <div class="train">${cars(t.words)}
      <button class="small" data-share="${esc(t.id)}" data-on="${t.shared}">${t.shared ? 'Shared ✓ (stop)' : 'Share with other families'}</button>
      <button class="small danger" data-train="${esc(t.id)}">Remove</button></div>`).join('')
    : '<p class="muted">You have not added any trains of your own yet.</p>';
  $('builtin').innerHTML = state.builtin.map(t => `<div class="train">${cars(t.words)}</div>`).join('');
  $('useBuiltin').checked = state.family.use_builtin;
}
$('trains').addEventListener('click', async e => {
  const { train, share, on } = e.target.dataset || {};
  if (share) { await api('trains/' + share, { method: 'PATCH', body: { shared: on !== 'true' } }); return load(); }
  if (train) { await del('trains/' + train); load(); }
});
async function loadShared() {
  const { trains } = await api('trains/shared');
  $('shared').innerHTML = trains.length ? trains.map(t => `
    <div class="train">${cars(t.words)}<button class="small primary" data-copy-train="${esc(t.id)}">Add to ours</button></div>`).join('')
    : '<p class="muted">Nothing shared yet.</p>';
}
$('sharedBox').addEventListener('toggle', e => { if (e.target.open) loadShared(); });
$('shared').addEventListener('click', async e => {
  const id = e.target.dataset?.copyTrain; if (!id) return;
  await post(`trains/${id}/copy`); await load(); loadShared();
});
$('useBuiltin').addEventListener('change', async e => {
  await api('family', { method: 'PATCH', body: { useBuiltin: e.target.checked } });
});

// Typing builds one row per word (or sentence), each with a picture box and a check of the one-change rule.
let trainKind = 'word';
const typedWords = () => trainKind === 'sentence'
  ? $('trainWords').value.toUpperCase().split(/\n+/).map(l => l.replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
  : $('trainWords').value.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
const emojiFor = {};
const guessPic = text => emojiFor[text] ?? PICS[text] ?? text.split(' ').map(w => PICS[w]).filter(Boolean).pop() ?? '';
function renderWordRows() {
  const words = typedWords();
  const unit = trainKind === 'sentence' ? 'word' : 'letter';
  $('wordRows').innerHTML = words.map((w, i) => {
    const prev = words[i - 1];
    const [a, b] = [prev ? carsOf(prev, trainKind) : [], carsOf(w, trainKind)];
    const ok = !prev || (a.length === b.length && a.filter((c, j) => c !== b[j]).length === 1);
    return `<div class="wordrow"><span><span class="wordcar">${esc(w)}</span>
      ${ok ? '' : `<span class="msg"> must change one ${unit} from ${esc(prev)}</span>`}</span>
      <input class="emoji" data-word="${esc(w)}" value="${esc(guessPic(w))}" placeholder="🙂" maxlength="8" aria-label="Picture for ${esc(w)}"></div>`;
  }).join('');
}
function setKind(kind) {
  trainKind = kind;
  $('kindWord').setAttribute('aria-selected', kind === 'word');
  $('kindSentence').setAttribute('aria-selected', kind === 'sentence');
  $('trainLabel').textContent = kind === 'word' ? 'Words, in order' : 'Sentences, one per line';
  $('trainWords').placeholder = kind === 'word' ? 'cat cot dot dog' : 'the cat sat\nthe dog sat\nthe dog ran';
  $('trainWords').rows = kind === 'word' ? 1 : 4;
  renderWordRows();
}
$('kindWord').onclick = () => setKind('word');
$('kindSentence').onclick = () => setKind('sentence');
$('trainWords').addEventListener('input', renderWordRows);
$('wordRows').addEventListener('input', e => { if (e.target.dataset.word) emojiFor[e.target.dataset.word] = e.target.value; });
onSubmit($('addTrain'), $('trainMsg'), async () => {
  const words = typedWords().map(word => ({ word, emoji: guessPic(word) }));
  await post('trains', { kind: trainKind, words });
  $('trainWords').value = ''; renderWordRows(); await load();
}, 'Train added');

$('weekly').addEventListener('change', e => api('me', { method: 'PATCH', body: { weeklyEmail: e.target.checked } }));
$('newInvite').addEventListener('click', async () => {
  $('inviteMsg').textContent = '';
  try {
    const { code } = await post('invites');
    const link = `${location.origin}/login.html?invite=${code}`;
    $('inviteSlot').innerHTML = `<div class="ticket"><b>✉️ Invite link</b>
      <input readonly value="${esc(link)}" aria-label="Invite link" onfocus="this.select()">
      <div class="row"><button class="small" data-copy="${esc(link)}">Copy link</button>
      <span class="muted">Send this to the other parent. The code is ${esc(code)}.</span></div></div>`;
  } catch (err) { $('inviteMsg').textContent = err.message; }
});

function renderParents() {
  $('parents').innerHTML = state.parents.map(p => `<div class="row"><span class="grow"><b>${esc(p.name)}</b>
    <span class="muted">${esc(p.email)}</span></span>${p.id === state.me ? '<span class="muted">you</span>'
    : `<button class="small danger" data-parent="${esc(p.id)}" data-name="${esc(p.name)}">Remove</button>`}</div>`).join('');
}
$('parents').addEventListener('click', async e => {
  const id = e.target.dataset?.parent; if (!id) return;
  if (!confirm(`Remove ${e.target.dataset.name} from this family?`)) return;
  await del('parents/' + id); load();
});
onSubmit($('addParent'), $('pMsg'), async body => { await post('parents', body); $('addParent').reset(); await load(); }, 'Parent added');
onSubmit($('changePw'), $('pwMsg'), async body => { await post('auth/password', body); $('changePw').reset(); }, 'Password changed');
$('signOut').onclick = async () => { await post('auth/logout'); location.replace('/login.html'); };

load();

$('offers').addEventListener('click', async e => {
  const i = e.target.dataset?.offer; if (i === undefined) return;
  e.target.disabled = true; $('offerMsg').textContent = '';
  try { location.href = (await post('billing/checkout', { offer: Number(i) })).url; }
  catch (err) { $('offerMsg').textContent = err.message; e.target.disabled = false; }
});
// Back from paying in another tab: the shop tells us within a minute or so, so look again when this page is shown.
document.addEventListener('visibilitychange', () => { if (!document.hidden && state?.access?.plan === 'limited') load(); });
onSubmit($('redeem'), $('redeemMsg'), async body => { await post('family/redeem', body); $('redeem').reset(); await load(); });
