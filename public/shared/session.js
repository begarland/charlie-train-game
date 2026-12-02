// Who is playing, and saving what they do. Shared by every game.
import { store } from './core.js';
import { startGate, localDay } from './gate.js';
import { applyAccess } from './access.js';
import { reportDevice } from './device.js';

// Loads the kid, their settings and their trains. Sends signed-out visitors to the right page.
// Falls back to the copy saved last time when there is no connection.
export async function loadKid() {
  const params = new URLSearchParams(location.search);
  const asKid = params.get('kid');
  const cacheKey = 'wt.game.' + (asKid || 'me');
  let data;
  try {
    const res = await fetch(`/api/game?day=${localDay()}` + (asKid ? '&kid=' + encodeURIComponent(asKid) : ''), { credentials: 'same-origin' });
    if (res.status === 401) { location.replace('/login.html'); return null; }
    if (!res.ok) { location.replace('/parents.html'); return null; }
    data = await res.json();
    store.set(cacheKey, data);
  } catch {
    data = store.get(cacheKey, null);
    if (!data) throw new Error('offline');
  }
  // Only a signed-in parent can use trial mode; a kid's device always saves.
  data.trial = data.canExit && params.has('trial');
  startGate(data);   // the optional daily limit and play hours
  applyAccess(data); // locks on games this family does not have
  reportDevice();
  return data;
}

// Sends finished answers to the server. If the network is down they wait in a small queue
// on the device and go out with the next one.
export function createReporter() {
  let queue = store.get('wt.queue', []);
  const save = () => store.set('wt.queue', queue);
  async function post(body) {
    const res = await fetch('/api/progress', {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (res.status >= 500) throw new Error('server');
    return res.json().catch(() => null);
  }
  async function flush() {
    while (queue.length) { await post(queue[0]); queue.shift(); save(); }
  }
  async function send(body) {
    try { await flush(); return await post(body); }
    catch { queue.push(body); queue = queue.slice(-200); save(); return null; }
  }
  return { send, flush };
}

// Links between the games keep "?kid=…" and trial mode.
export const withQuery = path => path + location.search;
