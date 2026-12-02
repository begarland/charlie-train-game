// The time gate on the playing device. If a parent set a daily limit or play hours, this counts play time
// (only while the page is on screen), and covers the game with a friendly stop screen when time is up.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const localDay = today;
const TICK = 30;   // seconds between check-ins

// Why play is blocked right now, or null if it is allowed.
function blocked(gate) {
  if (!gate) return null;
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  if (gate.from != null && gate.until != null && gate.from !== gate.until) {
    const open = gate.from < gate.until ? now >= gate.from && now < gate.until : now >= gate.from || now < gate.until;
    if (!open) return 'hours';
  }
  if (gate.limitMin && gate.usedSec >= gate.limitMin * 60 + (gate.extraSec || 0)) return 'limit';
  return null;
}
const clock = minutes => new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function startGate(data) {
  if (data.trial || !data.gate) return;            // a parent's trial is never gated
  let gate = data.gate, screen = null;
  // Play time is counted even when no limit is set, so the family page can always show "played today".
  function check() {
    const why = blocked(gate);
    if (!why && screen) { screen.remove(); screen = null; }
    if (why && !screen) {
      screen = document.createElement('div');
      screen.className = 'gate';
      screen.innerHTML = `<div class="gate-card"><div class="gate-pic">${why === 'limit' ? '🌙' : '⏰'}</div>
        <h1>${why === 'limit' ? 'All done for today!' : 'Not play time right now'}</h1>
        <p>${why === 'limit' ? 'Great playing. See you tomorrow!' : `Come back between ${clock(gate.from)} and ${clock(gate.until)}.`}</p>
        <a href="/parents.html">Parents</a></div>`;
      document.body.append(screen);
      try { speechSynthesis.cancel(); } catch {}
    }
  }
  async function tick() {
    // While playing, add the time. While stopped, just ask again, in case a parent gave more time.
    const playing = !screen && document.visibilityState === 'visible';
    try {
      const res = await fetch('/api/playtime', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kid: data.kid.id, day: today(), seconds: playing ? TICK : 0 }) });
      if (res.ok) gate = (await res.json()).gate;
    } catch { if (playing) gate.usedSec += TICK; }   // offline: keep counting on the device
    check();
  }
  check();
  setInterval(tick, TICK * 1000);
}
