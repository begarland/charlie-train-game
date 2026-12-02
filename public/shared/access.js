// The paywall on the device: games a family does not have show a lock, and tapping one explains why
// instead of starting it. The server also refuses to save a locked game.
import { say } from './audio.js';

let free = null;                                     // null: everything is open
const world = () => location.pathname.split('/').filter(Boolean)[0] || null;   // 'train', 'rockets', ... or null on the "which world" page
const idOf = el => el.dataset.play || el.dataset.game || (el.id === 'flight' ? 'trip' : null);

export const isFree = (id, w = world()) => !free || free.has(`${w}:${id}`);
export const freeOf = (ids, w = world()) => ids.filter(id => isFree(id, w));
export const worldOpen = w => !free || [...free].some(k => k.startsWith(w + ':'));

function lockSheet() {
  let box = document.getElementById('lockSheet');
  if (!box) {
    box = document.createElement('div'); box.id = 'lockSheet';
    box.innerHTML = `<div class="lock-card"><div class="lock-pic">🔒</div><h2>This one is locked</h2>
      <p>Ask a grown-up to unlock it.</p><button type="button">OK</button></div>`;
    box.addEventListener('click', e => { if (e.target === box || e.target.tagName === 'BUTTON') box.hidden = true; });
    document.body.append(box);
  }
  box.hidden = false;
  say('This one is locked. Ask a grown-up to unlock it.');
}

export function applyAccess(data) {
  free = data.access?.free ? new Set(data.access.free) : null;
  if (!free) return;
  const css = document.createElement('style');
  css.textContent = `.is-locked { position: relative; filter: grayscale(.85); opacity: .7; }
    .is-locked::after { content: '🔒'; position: absolute; top: 4px; right: 6px; font-size: clamp(16px, 3.4vmin, 30px); line-height: 1; filter: none; }
    #lockSheet { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(20, 22, 40, .55); }
    #lockSheet[hidden] { display: none; }
    .lock-card { background: #fffaf0; color: #2b2d42; border: 4px solid #2b2d42; border-radius: 24px; box-shadow: 0 6px 0 #2b2d42; padding: 22px 26px;
      text-align: center; max-width: min(86vw, 420px); font-family: inherit; }
    .lock-card h2 { margin: 6px 0; font-size: clamp(22px, 5vmin, 34px); } .lock-card p { margin: 0 0 14px; font-size: clamp(16px, 3.4vmin, 22px); }
    .lock-pic { font-size: clamp(44px, 12vmin, 80px); line-height: 1; }
    .lock-card button { font: inherit; font-weight: 700; font-size: clamp(18px, 4vmin, 26px); padding: 8px 34px; border: 3px solid #2b2d42; border-radius: 99px; background: #ffc94a; color: #2b2d42; cursor: pointer; }`;
  document.head.append(css);
  const w = world();
  if (w) document.querySelectorAll('[data-play], [data-game], #flight').forEach(el => { if (!isFree(idOf(el))) el.classList.add('is-locked'); });
  else document.querySelectorAll('a.door').forEach(el => { if (!worldOpen(el.className.split(' ').find(c => c !== 'door'))) el.classList.add('is-locked'); });
  // Runs before the game's own tap handlers, so a locked game never starts.
  document.addEventListener('click', e => {
    const hit = e.target.closest?.('.is-locked') || (w && !worldOpen(w) && e.target.closest?.('#go'));
    if (!hit) return;
    e.preventDefault(); e.stopImmediatePropagation(); lockSheet();
  }, true);
}
