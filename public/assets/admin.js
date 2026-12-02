// Admin page: one request, then every tile, chart and table is drawn from that same slice.
const C = Charts, tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const GAMES = Object.keys(C.GAME), ICON = { train: '🚂', rockets: '🚀', ships: '⛵', trucks: '🚚' };
let range = 30;
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const hrs = sec => sec >= 3600 ? (sec / 3600).toFixed(1) + ' h' : Math.round(sec / 60) + ' min';
const tile = (value, label, delta = '') => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span>${delta}</div>`;
const delta = (a, b, what) => a === b ? `<span class="delta">same as the week before</span>`
  : `<span class="delta ${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${Math.abs(a - b)} ${a > b ? 'more' : 'fewer'} ${what} than the week before</span>`;

async function load() {
  $('board').classList.add('loading'); $('msg').textContent = '';
  let d;
  try { d = await api(`admin/stats?days=${range}&tz=${encodeURIComponent(tz)}`); }
  catch (err) {
    if (err.status === 401) return location.replace('/login.html');
    $('board').classList.remove('loading');
    $('msg').textContent = err.status === 403 ? 'This page is only for the people who run the site.' : err.message;
    if (err.status === 403) $('board').hidden = true;
    return;
  }
  draw(d); $('board').classList.remove('loading');
}

function draw(d) {
  const T = d.totals, A = d.active, span = d.days === 365 ? 'year' : d.days + ' days';
  // Long ranges are drawn by week so the columns stay wide enough to read.
  const byWeek = d.days > 90, xs = byWeek ? C.lastWeeks(Math.ceil(d.days / 7)) : C.lastDays(d.days), slot = day => byWeek ? C.monday(day) : day;
  const fold = (rows, key, pick = () => true) => xs.map(x => rows.filter(r => slot(r.day) === x && pick(r)).reduce((n, r) => n + r[key], 0));
  const peak = (rows, key) => xs.map(x => Math.max(0, ...rows.filter(r => slot(r.day) === x).map(r => r[key])));
  const xl = xs.map(C.short), xName = byWeek ? 'Week of' : 'Day', each = byWeek ? 'each week' : 'each day';

  $('nowTiles').innerHTML =
    tile(A.today, 'Kids playing today') + tile(A.week, 'Kids this week', delta(A.week, A.prev_week, 'kids')) + tile(A.month, 'Kids, last 30 days') +
    tile(A.month ? pct(A.today, A.month) + '%' : '–', 'Stickiness (today ÷ 30 days)') +
    tile(C.num(A.answers_week), 'Answers this week', delta(A.answers_week, A.answers_prev_week, 'answers')) +
    tile(T.families, 'Families') + tile(T.parents, 'Parents') + tile(T.kids, 'Kids') +
    tile(C.num(T.answers), 'Answers, all time') + tile(hrs(T.seconds), 'Play time, all time') + tile(C.num(T.stars), 'Stars earned');

  // ---- growth ----
  const firstDay = d.signups[0]?.day || C.localDay(), all = [];
  for (let w = C.monday(firstDay); w <= C.localDay(); w = C.addDays(w, 7)) all.push(w);
  const run = key => { let n = 0; return all.map(w => n += d.signups.filter(r => C.monday(r.day) === w).reduce((t, r) => t + r[key], 0)); };
  C.line($('cGrowth'), { title: 'Total sign-ups, since the start', sub: 'Running totals by week.', xName: 'Week of', x: all.map(C.short),
    series: [{ name: 'Kids', color: C.GAME.train, values: run('kids') }, { name: 'Parents', color: C.GAME.rockets, values: run('parents') }, { name: 'Families', color: C.GAME.ships, values: run('families') }] });
  C.columns($('cSignups'), { title: `New families, last ${span}`, xName, x: xl, series: [{ name: 'New families', color: C.BLUE, values: fold(d.signups, 'families') }], empty: `No new families in the last ${span}.` });
  const F = d.funnel;
  C.bars($('cFunnel'), { title: 'From sign-up to regular player', sub: 'Families that reached each step, all time.', max: F.families,
    rows: [['Signed up', F.families], ['Added a kid', F.with_kid], ['Kid has played', F.played], ['Played on 2 or more days', F.came_back], ['Played in the last 7 days', F.this_week]]
      .map(([label, value]) => ({ label, value, note: `${pct(value, F.families)}%` })) });

  // ---- activity ----
  C.line($('cDau'), { title: byWeek ? 'Most kids playing in a day, by week' : 'Kids playing each day', xName, x: xl,
    series: [{ name: 'Kids', color: C.GAME.train, values: peak(d.dailyKids, 'kids') }, { name: 'Families', color: C.GAME.rockets, values: peak(d.dailyKids, 'families') }] });
  C.columns($('cAnswers'), { title: `Answers ${each}, by game`, xName, x: xl,
    series: GAMES.map(g => ({ name: C.GAME_NAMES[g], color: C.GAME[g], values: fold(d.daily, 'answers', r => r.game === g) })) });
  C.columns($('cMinutes'), { title: `Minutes played ${each}`, sub: 'Every kid added together.', xName, x: xl, fmt: v => C.num(Math.round(v)),
    series: [{ name: 'Minutes', color: C.BLUE, values: fold(d.minutes, 'seconds').map(v => Math.round(v / 60)) }] });
  const mk = fold(d.minutes, 'kids'), ms = fold(d.minutes, 'seconds');
  C.line($('cPerKid'), { title: 'Minutes per playing kid', sub: 'On days they played. How long a sitting lasts.', xName, x: xl, fmt: v => v.toFixed(0),
    series: [{ name: 'Minutes per kid', color: C.BLUE, values: ms.map((v, i) => mk[i] ? v / 60 / mk[i] : null) }] });
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], hour = h => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
  C.heat($('cHours'), { title: 'When kids play', sub: `Answers by day of the week and hour, in your time zone, last ${span}.`, corner: '',
    rows: DOW, cols: Array.from({ length: 24 }, (_, h) => h % 3 ? '' : hour(h)), unit: 'answers',
    tipTitle: (r, c, h) => `${r}, ${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`, values: DOW.map((_, i) => Array.from({ length: 24 }, (_, h) => d.hours.find(x => x.dow === i + 1 && x.hour === h)?.answers || 0)) });

  // ---- games ----
  const g = name => d.games.find(r => r.game === name) || { answers: 0, kids: 0, first_try: 0, finished: 0, hinted: 0 };
  const totalAnswers = GAMES.reduce((n, k) => n + g(k).answers, 0), favKids = d.favourites.reduce((n, r) => n + r.kids, 0);
  C.bars($('cShare'), { title: `Share of answers, last ${span}`,
    rows: GAMES.map(k => ({ label: `${ICON[k]} ${C.GAME_NAMES[k]}`, value: g(k).answers, color: C.GAME[k], note: `${pct(g(k).answers, totalAnswers)}%` })) });
  C.bars($('cFav'), { title: 'Favourite game', sub: 'Kids whose most-played game it is.',
    rows: GAMES.map(k => { const n = d.favourites.find(r => r.game === k)?.kids || 0; return { label: `${ICON[k]} ${C.GAME_NAMES[k]}`, value: n, color: C.GAME[k], note: `${pct(n, favKids)}%` }; }) });
  C.bars($('cModes'), { title: 'Most-played games inside each world', sub: 'Answers, with how many kids played it.',
    rows: d.modes.slice(0, 16).map(m => ({ label: `${ICON[m.game]} ${m.name}`, value: m.answers, color: C.GAME[m.game], note: `${m.kids} kid${m.kids === 1 ? '' : 's'}` })) });
  C.bars($('cReach'), { title: 'Kids who tried each world', sub: `Out of ${A.month} kids active in the last 30 days.`,
    rows: GAMES.map(k => ({ label: `${ICON[k]} ${C.GAME_NAMES[k]}`, value: g(k).kids, color: C.GAME[k] })) });
  C.bars($('cPlanets'), { title: 'Math Rockets: furthest planet', sub: 'Where kids who have played it are now.',
    rows: d.planets.map(p => ({ label: p.name, value: p.kids })), empty: 'Nobody has flown yet.' });

  // ---- learning ----
  const weeks = [...new Set(d.accuracy.map(r => r.week))].sort();
  C.line($('cAcc'), { title: 'Right first try, by week', sub: 'All kids together.', xName: 'Week of', percent: true, fmt: v => Math.round(v) + '%', x: weeks.map(C.short),
    series: GAMES.map(k => ({ name: C.GAME_NAMES[k], color: C.GAME[k],
      values: weeks.map(w => { const r = d.accuracy.find(x => x.week === w && x.game === k); return r ? 100 * r.first_try / r.answers : null; }),
      counts: weeks.map(w => d.accuracy.find(x => x.week === w && x.game === k)?.answers ?? null) })) });
  C.line($('cSpeed'), { title: 'Time to trace a letter, by week', sub: 'Average seconds. Lower is better.', xName: 'Week of', fmt: v => v.toFixed(1) + ' s', x: d.speed.map(r => C.short(r.week)),
    series: [{ name: 'Seconds per letter', color: C.BLUE, values: d.speed.map(r => r.avg_ms / 1000), counts: d.speed.map(r => r.letters) }], empty: 'No letters traced in this range.' });
  C.bars($('cGameAcc'), { title: `Right first try, last ${span}`, max: 100, fmt: v => v + '%',
    rows: GAMES.filter(k => g(k).answers).map(k => ({ label: `${ICON[k]} ${C.GAME_NAMES[k]}`, value: pct(g(k).first_try, g(k).answers), color: C.GAME[k], note: `of ${C.num(g(k).answers)}` })) });
  C.bars($('cHard'), { title: 'Hardest words', sub: 'Lowest share right first try (made at least 5 times).', max: 100, fmt: v => v + '%',
    rows: d.hardest.map(w => ({ label: w.word, value: w.first_try_pct, note: `of ${w.times}` })), empty: 'Not enough words made yet.' });

  // ---- coming back ----
  const LOYAL = ['1 day', '2 to 3 days', '4 to 7 days', '8 to 14 days', '15 or more'], SESS = ['under 5 min', '5 to 10', '10 to 20', '20 to 30', '30 to 60', 'over an hour'];
  C.bars($('cLoyal'), { title: `Days played per kid, last ${span}`, rows: LOYAL.map((label, i) => ({ label, value: d.loyalty.find(r => r.bucket === i)?.kids || 0, note: 'kids' })) });
  C.bars($('cSession'), { title: 'Minutes in a day of play', sub: `Each kid-day in the last ${span}.`, rows: SESS.map((label, i) => ({ label, value: d.sessionSpread.find(r => r.bucket === i)?.kid_days || 0 })) });
  const cohorts = [...new Set(d.cohorts.map(r => r.cohort))], thisWeek = C.monday(C.localDay());
  const maxWeek = Math.max(0, ...d.cohorts.map(r => r.week_no ?? 0));
  C.heat($('cCohort'), { title: 'Retention: do new kids keep playing?', sub: 'Each row is the kids added in one week. Each box is the share of them who played that many weeks later.',
    corner: 'Added week of', text: true, max: 100, fmt: v => v + '%', unit: 'of those kids played',
    rows: cohorts.map(c => `${C.short(c)} (${d.cohorts.find(r => r.cohort === c).size} kid${d.cohorts.find(r => r.cohort === c).size === 1 ? '' : 's'})`),
    cols: Array.from({ length: maxWeek + 1 }, (_, i) => i ? `+${i} wk` : 'first wk'),
    values: cohorts.map(c => Array.from({ length: maxWeek + 1 }, (_, i) => {
      if (C.addDays(c, 7 * i) > thisWeek) return null;   // that week has not happened yet
      const size = d.cohorts.find(r => r.cohort === c).size; return pct(d.cohorts.find(r => r.cohort === c && r.week_no === i)?.active || 0, size);
    })), empty: 'No kids were added in the last 10 weeks.' });

  // ---- time limits ----
  const L = d.limits;
  $('limitTiles').innerHTML = tile(`${L.with_limit} of ${L.kids}`, 'Kids with a daily limit') + tile(`${L.with_window} of ${L.kids}`, 'Kids with play hours set') +
    tile(L.avg_limit == null ? '–' : L.avg_limit + ' min', 'Average daily limit') +
    tile(L.limited_days ? pct(L.days_at_limit, L.limited_days) + '%' : '–', `Days the limit was reached (${L.days_at_limit} of ${L.limited_days})`) +
    tile(Math.round(L.extra_sec / 60) + ' min', `Extra time parents gave (${L.extra_days} time${L.extra_days === 1 ? '' : 's'})`);
  C.bars($('cLimits'), { title: 'Daily limits parents chose', rows: d.limitSpread.map(r => ({ label: r.minutes + ' min', value: r.kids, note: 'kids' })), empty: 'No family has set a daily limit.' });
  C.columns($('cExtra'), { title: `Extra minutes given ${each}`, xName, x: xl, series: [{ name: 'Extra minutes', color: C.BLUE, values: fold(d.minutes, 'extra').map(v => Math.round(v / 60)) }],
    empty: `No extra time given in the last ${span}.` });

  // ---- settings ----
  const S = d.settings, box = $('cSettings'); box.replaceChildren();
  const choice = (title, counts, names) => C.bars(box.appendChild(document.createElement('div')), { title, max: S.kids,
    rows: Object.entries(names).map(([k, label]) => ({ label, value: counts[k] || 0, note: `${pct(counts[k] || 0, S.kids)}%` })) });
  choice('Letters', S.letter_case, { upper: 'CAPITALS', lower: 'small letters', both: 'a mix' });
  choice('Voice says', S.speak, { names: 'letter names', sounds: 'letter sounds', both: 'both' });
  choice('Tracing', S.trace_level, { easy: 'easy', medium: 'medium', strict: 'strict', auto: 'auto' });
  choice('Bonus rounds', S.math, { off: 'off', some: 'every 3rd turn', lots: 'every 2nd turn' });
  choice('Hints', S.hints, { adaptive: 'slow if spammed', quick: 'always quick' });
  C.bars(box.appendChild(document.createElement('div')), { title: 'Switched on', sub: 'Kids with each option.', max: S.kids,
    rows: [['Explain in Word Trains', S.explain_train], ['Explain in Math Rockets', S.explain_rockets], ['Explain in Physics Trucks', S.explain_trucks],
      ['Own unlock levels', S.custom_tiers], ['Has a login link', S.with_ticket]].map(([label, value]) => ({ label, value, note: `${pct(value, S.kids)}%` })) });

  // ---- families ----
  const when = iso => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'never';
  $('families').innerHTML = `<table><tr><th>Family</th><th>Came from</th><th class="num">Joined</th><th class="num">Parents</th><th class="num">Kids</th><th class="num">Own trains</th>
    <th class="num">Answers</th><th class="num">Days played</th><th class="num">Play time</th><th class="num">Last played</th><th class="num">Time limits</th><th>Games</th></tr>
    ${d.families.map(f => `<tr><td>${esc(f.name)}</td><td>${esc(f.source || '–')}</td><td class="num">${C.short(f.joined)}</td><td class="num">${f.parents}</td><td class="num">${f.kids}</td><td class="num">${f.trains}</td>
      <td class="num">${C.num(f.answers)}</td><td class="num">${f.days_played}</td><td class="num">${hrs(f.seconds)}</td><td class="num">${when(f.last_played)}</td><td class="num">${f.gated ? f.gated + ' kid' + (f.gated === 1 ? '' : 's') : '–'}</td>
      <td>${f.plan === 'limited' ? '🔒 some' : 'all'} <button class="small" data-family="${f.id}" data-plan="${f.plan === 'limited' ? 'full' : 'limited'}">${f.plan === 'limited' ? 'Give all' : 'Limit'}</button></td></tr>`).join('')}</table>
    <p class="muted">Answers, days and play time are for the last ${span}.</p>`;

  // ---- site ----
  const Y = d.system;
  $('siteTiles').innerHTML = tile(Y.version, 'Version') + tile(Y.schema, 'Database version') + tile(T.kid_devices, 'Kid devices signed in') + tile(T.parent_devices, 'Parent devices signed in') +
    tile(`${T.invites_used} of ${T.invites}`, 'Invites used') + tile(T.trains, 'Trains parents made') + tile(T.shared_trains, 'Trains shared') +
    tile(Y.email ? 'on' : 'off', 'Email') + tile(Y.cloudVoice ? 'on' : 'off', 'Natural voice') + tile(T.clips, 'Saved voice clips');
  $('asOf').textContent = `Every family on the site. Family names and counts only: no emails or login links. Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
}

// ---- sign-up codes ----
let codeList = [];
const linkFor = code => `${location.origin}/login.html?invite=${code}`;
function qrOf(text) { const qr = qrcode(0, 'M'); qr.addData(text); qr.make(); return qr; }
function qrSvg(text) {
  const qr = qrOf(text), n = qr.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 2},${r + 2}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 4} ${n + 4}" role="img" aria-label="QR code" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
// A printable picture: the QR with what it is for underneath.
function qrPng(c) {
  const qr = qrOf(linkFor(c.code)), n = qr.getModuleCount(), cell = Math.floor(880 / (n + 4)), size = cell * (n + 4);
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size + 150;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect((k + 2) * cell, (r + 2) * cell, cell, cell);
  g.textAlign = 'center'; g.fillStyle = '#2b2d42';
  g.font = '700 52px Fredoka, "Arial Rounded MT Bold", sans-serif'; g.fillText('Scan to sign up', size / 2, size + 40);
  g.font = '500 34px Fredoka, "Arial Rounded MT Bold", sans-serif'; g.fillText(`${location.host} · code ${c.code}`, size / 2, size + 100);
  const a = document.createElement('a'); a.download = `signup-${c.label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`; a.href = cv.toDataURL('image/png'); a.click();
}
let catalog = {}, defaultFree = [];
const gamePicker = chosen => Object.entries(catalog).map(([w, world]) => `<fieldset class="games"><legend>${ICON[w]} ${esc(world.name)}</legend>
  ${Object.entries(world.games).map(([g, name]) => `<label class="check"><input type="checkbox" name="game" value="${w}:${g}" ${chosen.includes(`${w}:${g}`) ? 'checked' : ''}> ${esc(name)}</label>`).join('')}</fieldset>`).join('');
const pickedGames = box => [...box.querySelectorAll('input[name=game]:checked')].map(i => i.value);
const describe = c => c.access !== 'limited' ? 'All games free' : `${c.free_games.length} of ${Object.values(catalog).reduce((n, w) => n + Object.keys(w.games).length, 0)} games free`;
$('codeAccess').onchange = () => { $('codeGames').hidden = $('codeAccess').value !== 'limited'; if (!$('codeGames').hidden && !$('codeGames').innerHTML) $('codeGames').innerHTML = gamePicker(defaultFree); };

async function loadCodes() {
  let d; try { d = await api(`admin/codes?tz=${encodeURIComponent(tz)}`); } catch { return; }
  codeList = d.codes; catalog = d.catalog; defaultFree = d.defaultFree;
  $('planTiles').innerHTML = tile(d.other.full, 'Families with every game') + tile(d.other.limited, 'Families with some games') + tile(d.other.upgraded, 'Unlocked after signing up');
  if (document.activeElement?.form !== $('upgradeForm')) { $('upgradeForm').url.value = d.upgradeUrl; $('upgradeForm').text.value = d.upgradeText; }
  const when = iso => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'not yet';
  C.bars($('cSources'), { title: 'Where families came from', sub: 'Sign-ups by code, all time.',
    rows: [...d.codes.map(c => ({ label: c.label, value: c.uses, note: c.scans ? `${Math.round(100 * c.uses / c.scans)}% of ${c.scans} opens` : 'no opens yet' })),
      { label: 'Invited by a family', value: d.other.invited, color: '#f47230' }, { label: 'No code', value: d.other.direct, color: '#00b894' }] });
  $('codes').innerHTML = d.codes.map(c => {
    const state = !c.active ? 'Paused' : !c.live ? (c.max_uses != null && c.uses >= c.max_uses ? 'Full' : 'Ended') : 'Working';
    return `<div class="code ${c.live ? '' : 'off'}" data-code="${esc(c.code)}">
      <div class="qr">${qrSvg(linkFor(c.code))}</div>
      <div class="stack">
        <div class="row"><b class="who">${esc(c.label)}</b><span class="tag">${state}</span><span class="tag">${c.access === 'limited' ? '🔒 ' : ''}${describe(c)}</span></div>
        <div class="tiles">
          <div class="tile"><b>${c.scans}</b><span>Opened</span></div>
          <div class="tile"><b>${c.uses}${c.max_uses != null ? ' of ' + c.max_uses : ''}</b><span>Signed up</span></div>
          <div class="tile"><b>${c.scans ? Math.round(100 * c.uses / c.scans) + '%' : '–'}</b><span>Opened, then signed up</span></div>
        </div>
        <input readonly value="${esc(linkFor(c.code))}" aria-label="Sign-up link for ${esc(c.label)}" onfocus="this.select()">
        <div class="row"><button class="small" data-do="copy">Copy link</button><button class="small" data-do="png">Save QR picture</button>
          <button class="small ${c.active ? 'danger' : ''}" data-do="toggle">${c.active ? 'Pause' : 'Switch back on'}</button></div>
        <details class="edit-access"><summary>Change what this code gives</summary>
          <p class="muted">The free games apply straight away to every family that came in on this code and has not unlocked everything. Switching between "every game" and "some games" only affects new sign-ups.</p>
          <label>What they get <select data-field="access"><option value="full" ${c.access !== 'limited' ? 'selected' : ''}>All games free</option><option value="limited" ${c.access === 'limited' ? 'selected' : ''}>Some games free</option></select></label>
          <div data-field="games" ${c.access === 'limited' ? '' : 'hidden'}>${gamePicker(c.free_games.length ? c.free_games : defaultFree)}</div>
          <div class="row"><button class="small primary" data-do="saveAccess">Save</button><p class="msg"></p></div>
        </details>
        <p class="muted">Made ${when(c.created_at)}${c.expires_at ? `, ${new Date(c.expires_at) > new Date() ? 'stops' : 'stopped'} ${when(c.expires_at)}` : ''}.</p>
        ${c.families.length ? `<details><summary>${c.families.length} famil${c.families.length === 1 ? 'y' : 'ies'} signed up</summary><div class="scroll"><table>
          <tr><th>Family</th><th class="num">Joined</th><th class="num">Kids</th><th class="num">Answers</th><th class="num">Last played</th></tr>
          ${c.families.map(f => `<tr><td>${esc(f.name)}${f.plan === 'limited' ? ' 🔒' : f.upgraded ? ' ⭐ unlocked' : ''}</td><td class="num">${C.short(f.joined)}</td><td class="num">${f.kids}</td><td class="num">${C.num(f.answers)}</td><td class="num">${f.last_played ? when(f.last_played) : 'never'}</td></tr>`).join('')}
        </table></div></details>` : '<p class="muted">Nobody has signed up with this one yet.</p>'}
      </div></div>`;
  }).join('') || '<p class="muted">No codes yet. Make the first one above.</p>';
}
$('codes').addEventListener('click', async e => {
  const act = e.target.dataset?.do; if (!act) return;
  const c = codeList.find(x => x.code === e.target.closest('.code').dataset.code);
  if (act === 'png') return qrPng(c);
  if (act === 'copy') { try { await navigator.clipboard.writeText(linkFor(c.code)); e.target.textContent = 'Copied'; } catch { e.target.closest('.code').querySelector('input').select(); } return; }
  if (act === 'saveAccess') {
    const box = e.target.closest('details'), msg = box.querySelector('.msg'), access = box.querySelector('[data-field=access]').value;
    try { await api('admin/codes/' + c.code, { method: 'PATCH', body: { access, ...(access === 'limited' ? { freeGames: pickedGames(box) } : {}) } }); await loadCodes(); }
    catch (err) { msg.textContent = err.message; }
    return;
  }
  if (act === 'toggle') { await api('admin/codes/' + c.code, { method: 'PATCH', body: { active: !c.active } }); loadCodes(); }
});
$('codes').addEventListener('change', e => { if (e.target.dataset?.field === 'access') e.target.closest('details').querySelector('[data-field=games]').hidden = e.target.value !== 'limited'; });
onSubmit($('upgradeForm'), $('upgradeMsg'), body => api('admin/upgrade', { method: 'POST', body }), 'Saved.');
onSubmit($('addCode'), $('codeMsg'), async body => { delete body.game; if (body.access === 'limited') body.freeGames = pickedGames($('codeGames')); await api('admin/codes', { method: 'POST', body }); $('codeGames').hidden = true; $('addCode').reset(); await loadCodes(); }, 'Made. It is the first one below.');

$('families').addEventListener('click', async e => {
  const id = e.target.dataset?.family; if (!id) return;
  if (e.target.dataset.plan === 'limited' && !confirm('Lock most games for this family? They keep only the free games.')) return;
  await api('admin/families/' + id, { method: 'PATCH', body: { plan: e.target.dataset.plan } }); load(); loadCodes();
});
document.querySelectorAll('[data-days]').forEach(b => b.onclick = () => {
  range = Number(b.dataset.days);
  document.querySelectorAll('[data-days]').forEach(x => x.setAttribute('aria-pressed', x === b));
  load();
});
$('refresh').onclick = () => { load(); loadCodes(); };
load(); loadCodes();
