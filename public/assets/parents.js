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

async function load() {
  try { state = await api('family'); }
  catch (err) { return location.replace('/login.html'); }
  const me = state.parents.find(p => p.id === state.me);
  $('familyName').textContent = '🚂 ' + state.family.name;
  $('signedIn').textContent = `Signed in as ${me.name} (${me.email})`;
  renderKids(); renderTrains(); renderParents(); renderAvatars();
}

function renderKids() {
  $('kids').innerHTML = state.kids.length ? state.kids.map(k => `
    <div class="kid" data-kid="${esc(k.id)}">
      <div class="row">
        <span class="avatar">${esc(k.avatar)}</span>
        <div class="grow"><div class="who">${esc(k.name)}</div>
          <div class="muted">${k.words} words made · ${k.stars} trains finished · last played ${when(k.last_played)}</div></div>
      </div>
      <div class="row">
        <button class="primary small" data-act="stats">See progress</button>
        <a class="btn small" href="/?kid=${encodeURIComponent(k.id)}">Play on this device</a>
        <a class="btn small" href="/?kid=${encodeURIComponent(k.id)}&trial=1">Try it (not saved)</a>
        <button class="small" data-act="ticket">${k.has_ticket ? 'New login link' : 'Get login link'}</button>
        <button class="small danger" data-act="clear">Clear progress</button>
        <button class="small danger" data-act="remove">Remove</button>
      </div>
      <div class="slot"></div>
    </div>`).join('') : '<p class="muted">No kids yet. Add one below to start playing.</p>';
}

$('kids').addEventListener('click', async e => {
  const act = e.target.dataset?.act; if (!act) return;
  const box = e.target.closest('[data-kid]'), id = box.dataset.kid;
  const kid = state.kids.find(k => k.id === id);
  if (act === 'stats') return showStats(id);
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
document.addEventListener('click', async e => {
  const link = e.target.dataset?.copy; if (!link) return;
  try { await navigator.clipboard.writeText(link); e.target.textContent = 'Copied'; }
  catch { e.target.closest('.ticket').querySelector('input').select(); }
});

async function showStats(id) {
  const s = await api(`kids/${id}/stats?tz=${encodeURIComponent(tz)}`);
  const secs = ms => ms == null ? '–' : (ms / 1000).toFixed(1) + ' s';
  $('statsH').textContent = `${s.kid.avatar} ${s.kid.name}'s progress`;
  $('stats').innerHTML = !s.totals.words ? `<p class="muted">${esc(s.kid.name)} has not made any words yet.</p>` : `
    <div class="tiles">
      <div class="tile"><b>${s.totals.words}</b><span>Words made</span></div>
      <div class="tile"><b>${s.totals.trains}</b><span>Trains finished</span></div>
      <div class="tile"><b>${s.totals.days}</b><span>Days played</span></div>
      <div class="tile"><b>${when(s.totals.last_played)}</b><span>Last played</span></div>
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
      <div><h3>Letters traced</h3><div class="scroll"><table>
        <tr><th>Letter</th><th class="num">Times</th><th class="num">Average time</th></tr>
        ${s.letters.map(l => `<tr><td>${esc(l.letter)}</td><td class="num">${l.times}</td><td class="num">${secs(l.avg_ms)}</td></tr>`).join('')}
      </table></div></div>
    </div>`;
  $('statsCard').hidden = false;
  $('statsCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    <div class="train">${cars(t.words)}<button class="small danger" data-train="${esc(t.id)}">Remove</button></div>`).join('')
    : '<p class="muted">You have not added any trains of your own yet.</p>';
  $('builtin').innerHTML = state.builtin.map(t => `<div class="train">${cars(t.words)}</div>`).join('');
  $('useBuiltin').checked = state.family.use_builtin;
}
$('trains').addEventListener('click', async e => {
  const id = e.target.dataset?.train; if (!id) return;
  await del('trains/' + id); load();
});
$('useBuiltin').addEventListener('change', async e => {
  await api('family', { method: 'PATCH', body: { useBuiltin: e.target.checked } });
});

// Typing words builds one row per word, each with a picture box and a check of the one-letter rule.
const typedWords = () => $('trainWords').value.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
const emojiFor = {};
function renderWordRows() {
  const words = typedWords();
  $('wordRows').innerHTML = words.map((w, i) => {
    const prev = words[i - 1];
    const ok = !prev || (prev.length === w.length && [...prev].filter((c, j) => c !== w[j]).length === 1);
    return `<div class="wordrow"><span><span class="wordcar">${esc(w)}</span>
      ${ok ? '' : `<span class="msg"> must change one letter from ${esc(prev)}</span>`}</span>
      <input class="emoji" data-word="${esc(w)}" value="${esc(emojiFor[w] ?? PICS[w] ?? '')}" placeholder="🙂" maxlength="8" aria-label="Picture for ${esc(w)}"></div>`;
  }).join('');
}
$('trainWords').addEventListener('input', renderWordRows);
$('wordRows').addEventListener('input', e => { if (e.target.dataset.word) emojiFor[e.target.dataset.word] = e.target.value; });
onSubmit($('addTrain'), $('trainMsg'), async () => {
  const words = typedWords().map(word => ({ word, emoji: emojiFor[word] ?? PICS[word] ?? '' }));
  await post('trains', { words });
  $('trainWords').value = ''; renderWordRows(); await load();
}, 'Train added');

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
