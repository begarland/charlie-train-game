// Admin page: one request, then every tile, chart and table is drawn from that same slice.
const C = Charts, tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const GAMES = Object.keys(C.GAME), ICON = { train: '🚂', rockets: '🚀', ships: '⛵', trucks: '🚚', planes: '✈️', cars: '🚗' };
let range = 30;
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const hrs = sec => sec >= 3600 ? (sec / 3600).toFixed(1) + ' h' : Math.round(sec / 60) + ' min';
const tile = (value, label, delta = '') => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span>${delta}</div>`;
const delta = (a, b, what) => a === b ? `<span class="delta">same as the week before</span>`
  : `<span class="delta ${a > b ? 'up' : 'down'}">${a > b ? '▲' : '▼'} ${Math.abs(a - b)} ${a > b ? 'more' : 'fewer'} ${what} than the week before</span>`;

// Every device's screen as a rectangle from the same corner, all at one scale: where they pile up is the size to design for.
function screenMap(el, sizes) {
  el.replaceChildren(); el.className = 'viz wide';
  const h3 = document.createElement('h3'); h3.textContent = 'Screens, drawn to scale'; el.append(h3);
  const sub = document.createElement('p'); sub.className = 'muted'; el.append(sub);
  if (!sizes.length) { sub.textContent = 'No device has checked in yet.'; return; }
  sub.textContent = 'Each outline is one device, held the way it was when it checked in. Darker edges are sizes many devices share. Touch or hover for the numbers.';
  const KIND = { Phone: C.GAME.train, Tablet: C.GAME.rockets, Computer: C.GAME.ships }, kinds = Object.keys(KIND).filter(k => sizes.some(s => s.kind === k));
  const lg = document.createElement('div'); lg.className = 'viz-legend';
  for (const k of kinds) { const it = document.createElement('span'), sw = document.createElement('i'); sw.className = 'viz-swatch'; sw.style.background = KIND[k]; it.append(sw, k); lg.append(it); }
  el.append(lg);
  const plot = document.createElement('div'); plot.className = 'viz-plot'; el.append(plot);
  const maxW = Math.max(...sizes.map(s => s.view_w || s.w)), maxH = Math.max(...sizes.map(s => s.view_h || s.h));
  const draw = () => {
    const W = plot.clientWidth || 600, k = Math.min((W - 50) / maxW, 360 / maxH), H = maxH * k + 30, NS = 'http://www.w3.org/2000/svg';
    plot.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Screen sizes drawn to scale"></svg>`; const svg = plot.firstChild;
    const counts = {}; for (const s of sizes) { const key = `${s.kind}|${s.view_w || s.w}|${s.view_h || s.h}`; (counts[key] ??= { ...s, n: 0 }).n++; }
    for (const s of Object.values(counts).sort((a, b) => (b.view_w || b.w) * (b.view_h || b.h) - (a.view_w || a.w) * (a.view_h || a.h))) {
      const w = s.view_w || s.w, h = s.view_h || s.h, r = document.createElementNS(NS, 'rect');
      for (const [a, v] of Object.entries({ x: 40, y: 4, width: w * k, height: h * k, rx: 6, fill: KIND[s.kind] || C.BLUE, 'fill-opacity': .05, stroke: KIND[s.kind] || C.BLUE, 'stroke-width': Math.min(5, 1 + s.n), 'stroke-opacity': .85 })) r.setAttribute(a, v);
      const t = document.createElementNS(NS, 'title'); t.textContent = `${w} × ${h} window on a ${s.w} × ${s.h} screen (${s.kind || 'device'}, ×${s.dpr || 1} pixels): ${s.n} device${s.n === 1 ? '' : 's'}`; r.append(t);
      svg.append(r);
    }
    for (const [x, y, label, anchor] of [[40 + maxW * k, H - 8, `${maxW} px wide`, 'end'], [36, 4 + maxH * k, `${maxH} px tall`, 'end']]) {
      const t = document.createElementNS(NS, 'text'); t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('text-anchor', anchor); t.setAttribute('class', 'viz-axis'); t.textContent = label;
      if (label.includes('tall')) t.setAttribute('transform', `rotate(-90 ${x} ${y})`), t.setAttribute('text-anchor', 'start');
      svg.append(t);
    }
  };
  draw(); new ResizeObserver(draw).observe(plot);
}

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

  // ---- parents ----
  const P = d.parents, pt = P.totals, ago = iso => {
    if (!iso) return 'not in the last month';
    const days = Math.floor((Date.now() - new Date(iso)) / 864e5);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 31 ? `${days} days ago` : new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
  $('parentTiles').innerHTML = tile(pt.parents, 'Parents') + tile(pt.new_week, 'New this week') + tile(pt.signed_in_week, 'Signed in, last 7 days') +
    tile(pt.signed_in_month, 'Signed in, last 30 days') + tile(pt.two_parent_families, 'Families with 2 or more parents') +
    tile(pt.parents ? pct(pt.weekly, pt.parents) + '%' : '–', `Weekly email switched on (${pt.weekly})`) + tile(pt.made_train, 'Parents who made a train');
  const d30 = C.lastDays(30);
  C.columns($('cSignins'), { title: 'Parent sign-ins each day, last 30 days', sub: 'A sign-in lasts 30 days, so a parent who stays signed in shows up about once a month.', xName: 'Day', x: d30.map(C.short),
    series: [{ name: 'Sign-ins', color: C.BLUE, values: d30.map(day => P.signins.find(r => r.day === day)?.signins || 0) }], empty: 'No parent has signed in during the last 30 days.' });
  const st = P.steps;
  C.bars($('cSteps'), { title: 'What families have set up', sub: 'Families that did each thing, all time.', max: st.families,
    rows: [['Added a kid', st.added_kid], ['Made a kid login link', st.login_link], ['Changed a setting', st.changed_setting], ['Made their own train', st.own_train],
      ['Set a time limit', st.time_limit], ['Added a second parent', st.second_parent], ['Invited another family', st.invited], ['Added the parent app to a home screen', st.installed]]
      .map(([label, value]) => ({ label, value, note: `${pct(value, st.families)}%` })) });
  $('parentTable').innerHTML = `<table><tr><th>Parent</th><th>Family</th><th class="num">Joined</th><th class="num">Last signed in</th><th class="num">Devices signed in</th>
    <th class="num">Kids</th><th class="num">Kids last played</th><th class="num">Trains made</th><th>Weekly email</th></tr>
    ${P.list.map(r => `<tr><td>${esc(r.name)}${r.is_admin ? ' <span class="tag">admin</span>' : ''}</td><td>${esc(r.family)}${r.plan === 'limited' ? ' 🔒' : ''}</td><td class="num">${C.short(r.joined)}</td>
      <td class="num">${ago(r.last_signin)}</td><td class="num">${r.logins}</td><td class="num">${r.kids}</td><td class="num">${r.kids_played ? ago(r.kids_played) : 'never'}</td>
      <td class="num">${r.trains}</td><td>${r.weekly_email ? 'on' : 'off'}</td></tr>`).join('')}</table>`;

  // ---- grade levels and ages ----
  const G = d.gradeLevels, known = Object.values(G.ages).reduce((n, v) => n + v, 0);
  $('levelTiles').innerHTML = tile(G.kids, 'Kids') + tile(`${G.withBirthday} of ${G.kids}`, 'Birthday given') + tile(`${known} of ${G.kids}`, 'Birth year given');
  const gradeRows = by => G.order.map(name => ({ label: name, value: by[name] || 0, note: `${pct(by[name] || 0, G.kids)}%`, color: name === 'Not enough yet' ? '#b8bcc8' : undefined }));
  C.bars($('cMathGrade'), { title: 'Math: about what grade', max: G.kids, rows: gradeRows(G.math) });
  C.bars($('cReadGrade'), { title: 'Reading: about what grade', max: G.kids, rows: gradeRows(G.reading) });
  C.bars($('cAges'), { title: 'Ages', sub: 'Kids with a birth year.', rows: Object.entries(G.ages).sort((x, y) => x[0] - y[0]).map(([age, n]) => ({ label: `${age} years`, value: n })), empty: 'No parent has given a birth year yet.' });

  // ---- popular looks ----
  const WORLDS = { train: 'Engines (Word Trains)', rockets: 'Rockets (Math Rockets)', ships: 'Boats (Puzzle Ships)', trucks: 'Trucks (Physics Trucks)', planes: 'Planes (Map Planes)', cars: 'Cars (Kindness Cars)' };
  $('lookCharts').innerHTML = d.looks.map(l => `<div id="cLooks-${l.world}"></div>`).join('');
  for (const l of d.looks) C.bars($('cLooks-' + l.world), { title: WORLDS[l.world], sub: `${l.players} ${l.players === 1 ? 'kid has' : 'kids have'} played here.`, max: Math.max(l.players, 1), color: C.GAME[l.world],
    rows: [...l.rows].sort((x, y) => y.now - x.now || y.picks - x.picks).map(r => ({ label: r.name, value: r.now, note: r.picks ? `picked ${r.picks}×` : '', color: C.GAME[l.world] })), empty: 'Nobody has played this world yet.' });

  // ---- devices and versions ----
  const D = d.devices, dt = D.totals, share = n => `${pct(n, dt.devices)}%`;
  $('devTiles').innerHTML = tile(dt.devices, `Devices, last ${span}`) + tile(dt.today, 'Devices today') + tile(dt.kid, 'Kid devices (login link)') + tile(dt.parent, 'Parent devices') +
    tile(dt.devices ? share(dt.installed) : '–', `Added to home screen (${dt.installed})`) + tile(dt.devices ? share(dt.touch) : '–', 'Touch screens') +
    tile(dt.families ? (dt.devices / dt.families).toFixed(1) : '–', 'Devices per family') +
    tile(dt.devices ? share(D.version.find(v => v.label === d.system.version)?.n || 0) : '–', `On the newest version (${d.system.version})`);
  const rows = (list, color) => list.map(r => ({ label: r.label, value: r.n, note: share(r.n), color }));
  const none = `No device has checked in during the last ${span}.`;
  C.bars($('cVersion'), { title: 'Version being played', sub: `Newest is ${d.system.version}. Older ones are devices that have not reloaded since.`,
    rows: D.version.map(r => ({ label: r.label + (r.label === d.system.version ? ' (newest)' : ''), value: r.n, note: share(r.n), color: r.label === d.system.version ? C.GAME.ships : C.BLUE })), empty: none });
  C.bars($('cKind'), { title: 'Kind of device', rows: rows(D.kind), empty: none });
  C.bars($('cOs'), { title: 'System', rows: rows(D.os), empty: none });
  C.bars($('cBrowser'), { title: 'Browser', rows: rows(D.browser), empty: none });
  C.bars($('cScreens'), { title: 'Screen sizes', sub: 'Width × height in CSS pixels, most common first.', rows: D.screens.map(r => ({ label: `${r.label} (${(r.kind || '').toLowerCase()})`, value: r.n, note: share(r.n) })), empty: none });
  C.bars($('cLang'), { title: 'Language', rows: rows(D.lang), empty: none });
  screenMap($('cSizes'), D.sizes);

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
  choice('Bonus rounds', S.math, { off: 'off', 2: 'every 2nd turn', 3: 'every 3rd turn', 4: 'every 4th turn', 5: 'every 5th turn' });
  choice('Hints', S.hints, { adaptive: 'slow if spammed', quick: 'always quick' });
  C.bars(box.appendChild(document.createElement('div')), { title: 'Switched on', sub: 'Kids with each option.', max: S.kids,
    rows: [['Explain in Word Trains', S.explain_train], ['Explain in Math Rockets', S.explain_rockets], ['Explain in Physics Trucks', S.explain_trucks],
      ['Own unlock levels', S.custom_tiers], ['Has a login link', S.with_ticket]].map(([label, value]) => ({ label, value, note: `${pct(value, S.kids)}%` })) });

  // ---- families ----
  const how = f => f.full_via === 'shop' ? (f.pay_kind === 'sub' ? `subscription to ${C.short(f.paid_until.slice(0, 10))}` : f.paid_until ? `paid to ${C.short(f.paid_until.slice(0, 10))}` : 'paid once')
    : ({ code: 'by code', admin: 'by hand', signup: 'at sign-up' }[f.full_via] || '');
  const when = iso => iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'never';
  $('families').innerHTML = `<table><tr><th>Family</th><th>Came from</th><th class="num">Joined</th><th class="num">Parents</th><th class="num">Kids</th><th class="num">Own trains</th>
    <th class="num">Answers</th><th class="num">Days played</th><th class="num">Play time</th><th class="num">Last played</th><th class="num">Time limits</th><th>Games</th><th></th></tr>
    ${d.families.map(f => `<tr><td>${esc(f.name)}</td><td>${esc(f.source || '–')}</td><td class="num">${C.short(f.joined)}</td><td class="num">${f.parents}</td><td class="num">${f.kids}</td><td class="num">${f.trains}</td>
      <td class="num">${C.num(f.answers)}</td><td class="num">${f.days_played}</td><td class="num">${hrs(f.seconds)}</td><td class="num">${when(f.last_played)}</td><td class="num">${f.gated ? f.gated + ' kid' + (f.gated === 1 ? '' : 's') : '–'}</td>
      <td>${f.plan === 'limited' ? '🔒 some' : 'all'}${f.plan === 'full' ? ` <span class="muted">${how(f)}</span>` : ''} <button class="small" data-family="${f.id}" data-plan="${f.plan === 'limited' ? 'full' : 'limited'}">${f.plan === 'limited' ? 'Give all' : 'Limit'}</button></td>
      <td><button class="small danger" data-remove="${f.id}" data-name="${esc(f.name)}" data-kids="${f.kids}" data-parents="${f.parents}">Remove</button></td></tr>`).join('')}</table>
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
const linkFor = code => `${location.origin}/join/${code}`;   // a small page with a nice preview for text messages, which then opens sign-up
let shareDefault = { title: '', text: '' };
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
  codeList = d.codes; catalog = d.catalog; defaultFree = d.defaultFree; shareDefault = d.shareDefault;
  $('planTiles').innerHTML = tile(d.other.full, 'Families with every game') + tile(d.other.limited, 'Families with some games') + tile(d.other.upgraded, 'Unlocked after signing up')
    + tile(d.other.paying, 'Paying in the shop') + tile(money(d.shop.month, d.shop.currency), 'Paid in the last 30 days') + (d.shop.unmatched.length ? tile(d.shop.unmatched.length, '⚠️ Payments with no family') : '');
  renderShop(d.shop);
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
        <div class="row">${navigator.share ? '<button class="small primary" data-do="share">📤 Share</button>' : ''}<button class="small" data-do="copy">Copy link</button><button class="small" data-do="png">Save QR picture</button>
          <button class="small ${c.active ? 'danger' : ''}" data-do="toggle">${c.active ? 'Pause' : 'Switch back on'}</button>
          <button class="small danger" data-do="delete">Delete</button></div>
        <details class="edit-access"><summary>How the link looks in a text message</summary>
          <div class="preview"><img src="/icons/share.png" alt="" loading="lazy"><b>${esc(c.share_title || shareDefault.title)}</b><span>${esc(c.share_text || shareDefault.text)}</span><small>${esc(location.host)}</small></div>
          <p class="muted">Messages, WhatsApp and most apps show the link like this. Phones keep a copy, so a change here can take a while to show for a link someone has already seen.</p>
          <label>Headline <input data-field="shareTitle" maxlength="70" value="${esc(c.share_title || '')}" placeholder="${esc(shareDefault.title)}"></label>
          <label>Line underneath <textarea data-field="shareText" rows="2" maxlength="200" placeholder="${esc(shareDefault.text)}">${esc(c.share_text || '')}</textarea></label>
          <div class="row"><button class="small primary" data-do="saveShare">Save</button><p class="msg"></p></div>
        </details>
        <details class="edit-access"><summary>Change what this code gives</summary>
          <p class="muted">The free games apply straight away to every family that came in on this code and has not unlocked everything. Switching between "every game" and "some games" only affects new sign-ups.</p>
          <label>What they get <select data-field="access"><option value="full" ${c.access !== 'limited' ? 'selected' : ''}>All games free</option><option value="limited" ${c.access === 'limited' ? 'selected' : ''}>Some games free</option></select></label>
          <div data-field="games" ${c.access === 'limited' ? '' : 'hidden'}>${gamePicker(c.free_games.length ? c.free_games : defaultFree)}</div>
          <div class="row"><button class="small primary" data-do="saveAccess">Save</button><p class="msg"></p></div>
        </details>
        <p class="muted">Made ${when(c.created_at)}${c.expires_at ? `, ${new Date(c.expires_at) > new Date() ? 'stops' : 'stopped'} ${when(c.expires_at)}` : ''}.</p>
        ${c.families.length ? `<details><summary>${c.families.length} famil${c.families.length === 1 ? 'y' : 'ies'} signed up</summary><div class="scroll"><table>
          <tr><th>Family</th><th class="num">Joined</th><th class="num">Kids</th><th class="num">Answers</th><th class="num">Last played</th></tr>
          ${c.families.map(f => `<tr><td>${esc(f.name)}${f.plan === 'limited' ? ' 🔒' : f.full_via === 'shop' ? ' 💳 paid' : f.upgraded ? ' ⭐ unlocked' : ''}</td><td class="num">${C.short(f.joined)}</td><td class="num">${f.kids}</td><td class="num">${C.num(f.answers)}</td><td class="num">${f.last_played ? when(f.last_played) : 'never'}</td></tr>`).join('')}
        </table></div></details>` : '<p class="muted">Nobody has signed up with this one yet.</p>'}
      </div></div>`;
  }).join('') || '<p class="muted">No codes yet. Make the first one above.</p>';
}
$('codes').addEventListener('click', async e => {
  const act = e.target.dataset?.do; if (!act) return;
  const c = codeList.find(x => x.code === e.target.closest('.code').dataset.code);
  if (act === 'png') return qrPng(c);
  if (act === 'copy') { try { await navigator.clipboard.writeText(linkFor(c.code)); e.target.textContent = 'Copied'; } catch { e.target.closest('.code').querySelector('input').select(); } return; }
  if (act === 'share') { try { await navigator.share({ title: c.share_title || shareDefault.title, text: c.share_title || shareDefault.title, url: linkFor(c.code) }); } catch {} return; }
  if (act === 'saveShare') {
    const box = e.target.closest('details'), msg = box.querySelector('.msg');
    try { await api('admin/codes/' + c.code, { method: 'PATCH', body: { shareTitle: box.querySelector('[data-field=shareTitle]').value, shareText: box.querySelector('[data-field=shareText]').value } }); await loadCodes(); }
    catch (err) { msg.textContent = err.message; }
    return;
  }
  if (act === 'saveAccess') {
    const box = e.target.closest('details'), msg = box.querySelector('.msg'), access = box.querySelector('[data-field=access]').value;
    try { await api('admin/codes/' + c.code, { method: 'PATCH', body: { access, ...(access === 'limited' ? { freeGames: pickedGames(box) } : {}) } }); await loadCodes(); }
    catch (err) { msg.textContent = err.message; }
    return;
  }
  if (act === 'delete') {
    if (!confirm(`Delete the code "${c.label}" for good? Its link and QR stop working, including any you have already printed or shared.`)) return;
    try { await api('admin/codes/' + c.code, { method: 'DELETE' }); loadCodes(); } catch (err) { alert(err.message); }
    return;
  }
  if (act === 'toggle') { await api('admin/codes/' + c.code, { method: 'PATCH', body: { active: !c.active } }); loadCodes(); }
});
$('codes').addEventListener('change', e => { if (e.target.dataset?.field === 'access') e.target.closest('details').querySelector('[data-field=games]').hidden = e.target.value !== 'limited'; });
// ---- paying in the shop ----
const money = (n, cur) => n ? new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || 'USD' }).format(n) : '–';
function renderShop(s) {
  const yes = ok => ok ? '✅' : '❌';
  $('shopStatus').innerHTML = `Store ${s.domain ? esc(s.domain) : 'not set'} ${yes(s.domain)} · Storefront token ${yes(s.storefront)} · Webhook secret ${yes(s.webhook)}`;
  $('shopHookUrl').textContent = s.webhookUrl;
  if (document.activeElement?.form !== $('shopForm')) { $('shopForm').offers.value = s.offers; $('shopForm').manageUrl.value = s.manageUrl; }
  document.querySelector('[data-show=shop]').textContent = s.unmatched.length ? 'Shop ⚠️' : 'Shop';   // a payment nobody matched needs a look
  const at = iso => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  $('shopHooks').innerHTML = `<h3>Messages from the shop</h3>` + (!s.hooks.length ? '<p class="muted">None yet. Each paid or cancelled order should show up here within a few seconds.</p>' : `<table>
    <tr><th>When</th><th>About</th><th>Order</th><th>What happened</th></tr>
    ${s.hooks.map(h => `<tr><td>${at(h.at)}</td><td>${esc(h.topic || '–')}</td><td>${esc(h.order_name || '–')}</td><td style="white-space:normal">${h.signed ? '✅' : '❌'} ${esc(h.outcome)}</td></tr>`).join('')}</table>`);
  const opts = s.families.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
  $('unmatched').innerHTML = !s.unmatched.length ? '' : `<h3>⚠️ Payments with no family</h3>
    <p class="muted">Nobody could be matched to these orders. Each got a one-use code that unlocks every game (emailed to the buyer if email is on).
      Give the buyer the code, or put the payment on their family here.</p>
    <table><tr><th>Order</th><th>Kind</th><th class="num">Amount</th><th class="num">Paid</th><th>Code</th><th>Family</th></tr>
    ${s.unmatched.map(p => `<tr><td>${esc(p.order_name || '–')}</td><td>${p.kind === 'sub' ? 'subscription' : 'one-time'}</td><td class="num">${money(p.amount, p.currency)}</td>
      <td class="num">${C.short(p.event_at.slice(0, 10))}</td><td><code>${esc(p.fallback_code || '–')}</code>${p.code_used ? ' (used)' : ''}</td>
      <td><select data-payment="${p.id}"><option value="">Pick a family…</option>${opts}</select></td></tr>`).join('')}</table>`;
}
$('unmatched').addEventListener('change', async e => {
  const id = e.target.dataset?.payment; if (!id || !e.target.value) return;
  if (!confirm(`Put this payment on ${e.target.selectedOptions[0].textContent}? They get every game for as long as it covers.`)) { e.target.value = ''; return; }
  try { await api('admin/payments/' + id, { method: 'PATCH', body: { familyId: e.target.value } }); } catch (err) { alert(err.message); }
  load(); loadCodes();
});
onSubmit($('shopForm'), $('shopMsg'), async body => { const r = await api('admin/shop', { method: 'POST', body }); $('shopForm').offers.value = r.offers; }, 'Saved.');
onSubmit($('addCode'), $('codeMsg'), async body => { delete body.game; if (body.access === 'limited') body.freeGames = pickedGames($('codeGames')); await api('admin/codes', { method: 'POST', body }); $('codeGames').hidden = true; $('addCode').reset(); await loadCodes(); }, 'Made. It is the first one below.');

$('families').addEventListener('click', async e => {
  const gone = e.target.dataset?.remove;
  if (gone) {
    const t = e.target.dataset;
    if (!confirm(`Remove the family "${t.name}" for good?\n\nThis deletes its ${t.parents} parent sign-in(s), ${t.kids} kid(s) and all of their progress. It cannot be undone.`)) return;
    try { await api('admin/families/' + gone, { method: 'DELETE' }); load(); loadCodes(); } catch (err) { alert(err.message); }
    return;
  }
  const id = e.target.dataset?.family; if (!id) return;
  if (e.target.dataset.plan === 'limited' && !confirm('Lock most games for this family? They keep only the free games.')) return;
  await api('admin/families/' + id, { method: 'PATCH', body: { plan: e.target.dataset.plan } }); load(); loadCodes();
});
// ---- tabs: one group of cards at a time. Charts in a hidden tab draw themselves when it is first shown. ----
function showTab(name) {
  if (!document.querySelector(`[data-show="${name}"]`)) name = 'stats';
  document.querySelectorAll('#tabs [data-show]').forEach(b => b.setAttribute('aria-selected', b.dataset.show === name));
  document.querySelectorAll('#board [data-tab]').forEach(sec => sec.hidden = sec.dataset.tab !== name);
  try { history.replaceState(null, '', '#' + name); } catch {}
}
$('tabs').addEventListener('click', e => { if (e.target.dataset?.show) { showTab(e.target.dataset.show); scrollTo({ top: 0 }); } });
showTab(location.hash.slice(1) || 'stats');
addEventListener('hashchange', () => showTab(location.hash.slice(1) || 'stats'));

// ---- email log ----
async function loadEmails() {
  let d; try { d = await api('admin/emails'); } catch { return; }
  $('emailStatus').textContent = d.enabled ? `Email is on. Sent as ${d.from || 'the mail service test sender (EMAIL_FROM is not set)'}. Addresses are shown masked.`
    : 'Email is off: no mail key is set, so nothing is sent.';
  $('testEmail').disabled = !d.enabled;
  const when = iso => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  $('emailLog').innerHTML = !d.log.length ? '<p class="muted">Nothing has been sent since this log was added.</p>' : `<table>
    <tr><th>When</th><th>To</th><th>Subject</th><th>Result</th></tr>
    ${d.log.map(r => `<tr><td>${when(r.sent_at)}</td><td>${esc(r.to_masked)}</td><td>${esc(r.subject)}</td>
      <td style="white-space:normal">${r.ok ? '✅ accepted by the mail service' : `❌ refused${r.status ? ' (' + r.status + ')' : ''}: ${esc(r.detail || 'no reason given')}`}</td></tr>`).join('')}</table>
    <p class="muted">"Accepted" means the mail service took it. Whether it then reached the inbox shows in the mail service's own log.</p>`;
}
$('testEmail').onclick = async () => {
  const msg = $('emailMsg'); msg.className = 'msg'; msg.textContent = 'Sending…';
  try {
    const r = await api('admin/emails/test', { method: 'POST', body: {} });
    msg.className = r.ok ? 'msg ok' : 'msg';
    msg.textContent = r.ok ? 'Sent to your sign-in address. Check your inbox and spam.' : `The mail service refused it${r.status ? ' (' + r.status + ')' : ''}: ${r.detail || 'no reason given'}`;
  } catch (err) { msg.textContent = err.message; }
  loadEmails();
};

document.querySelectorAll('[data-days]').forEach(b => b.onclick = () => {
  range = Number(b.dataset.days);
  document.querySelectorAll('[data-days]').forEach(x => x.setAttribute('aria-pressed', x === b));
  load();
});
$('refresh').onclick = () => { load(); loadCodes(); loadEmails(); };
load(); loadCodes(); loadEmails();
