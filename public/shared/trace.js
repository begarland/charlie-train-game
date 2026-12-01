// The letter-tracing board. A page that uses it includes this markup:
//   <div id="trace" hidden><div class="board"><div class="hd">
//     <button class="chip" id="hear">🔊</button><span id="traceTitle"></span><button class="chip" id="closeTrace">✕</button>
//   </div><svg id="pad" viewBox="-15 -10 130 150"></svg></div></div>
import { $, wait } from './core.js';
import { audio, sfx } from './audio.js';
import { LETTERS } from './letters.js';

const STEP = 3; // spacing of checkpoints along each stroke
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (name, attrs = {}) => {
  const e = document.createElementNS(SVGNS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};

// tolerance(): how far a finger may stray from the letter. onHear(label): the 🔊 button.
export function createTracer({ tolerance, onHear }) {
  const pad = $('pad');
  let tr = null; // the board's state while it is open

  // Opens the board for the given letters, traced one at a time.
  // Resolves with the time taken in ms, or null if the board was closed.
  function open(label, letters) {
    return new Promise(resolve => {
      tr = { label, letters: letters.filter(ch => LETTERS[ch]), at: 0, tol: tolerance(), opened: performance.now(), resolve, down: false, last: null, raf: 0 };
      if (!tr.letters.length) { tr = null; return resolve(0); }
      $('trace').hidden = false;
      startLetter();
      tr.raf = requestAnimationFrame(animateGhost);
    });
  }
  function startLetter() {
    const ch = tr.letters[tr.at];
    pad.textContent = ''; pad.classList.remove('done');
    const title = $('traceTitle');
    title.textContent = 'Trace ';
    tr.letters.forEach((l, i) => {
      const span = document.createElement('span');
      span.textContent = l;
      span.className = i === tr.at ? 'now' : i < tr.at ? 'did' : '';
      title.append(span);
    });
    // Faint writing lines so tall letters and tails sit in the right place.
    const lines = ch === ch.toUpperCase() ? [10, 110] : [45, 95];
    lines.forEach(y => pad.append(svgEl('line', { x1: -10, x2: 110, y1: y, y2: y, class: 'rule' })));
    const strokes = LETTERS[ch].map(d => {
      const guide = svgEl('path', { d, class: 'guide' });
      pad.append(guide);
      return { d, guide };
    });
    strokes.forEach(s => pad.append(svgEl('path', { d: s.d, class: 'ties' })));
    strokes.forEach(s => {
      const len = s.guide.getTotalLength();
      const count = Math.max(2, Math.ceil(len / STEP));
      s.len = len;
      s.pts = Array.from({ length: count + 1 }, (_, i) => s.guide.getPointAtLength(len * i / count));
      s.k = 0;
      s.fill = svgEl('path', { d: s.d, class: 'fill', 'stroke-dasharray': `${len} ${len + 40}`, 'stroke-dashoffset': len });
      s.fill.style.visibility = 'hidden';
      pad.append(s.fill);
    });
    const ink = svgEl('g');
    const ghost = svgEl('circle', { r: 3.2, class: 'ghost' });
    const dot = svgEl('circle', { r: 7.5, class: 'startdot' });
    const num = svgEl('text', { class: 'num' });
    const cursor = svgEl('circle', { r: 5, class: 'cursor' });
    cursor.style.display = 'none';
    pad.append(ink, ghost, dot, num, cursor);
    Object.assign(tr, { strokes, si: 0, ink, ghost, dot, num, cursor, line: null, last: null, down: false, letterDone: false, t0: performance.now() });
    placeMarkers();
  }
  function placeMarkers() {
    const s = tr.strokes[tr.si];
    if (!s) { tr.dot.style.display = tr.num.style.display = tr.ghost.style.display = tr.cursor.style.display = 'none'; return; }
    const started = s.k > 0;
    const p = s.pts[0];
    tr.dot.setAttribute('cx', p.x); tr.dot.setAttribute('cy', p.y);
    tr.num.setAttribute('x', p.x); tr.num.setAttribute('y', p.y); tr.num.textContent = tr.si + 1;
    tr.dot.style.display = tr.num.style.display = started ? 'none' : '';
    const c = s.pts[Math.min(s.k, s.pts.length - 1)];
    tr.cursor.setAttribute('cx', c.x); tr.cursor.setAttribute('cy', c.y);
    tr.cursor.style.display = started ? '' : 'none';
  }
  // A little white dot runs ahead along the track to show which way to go.
  function animateGhost(now) {
    if (!tr) return;
    const s = tr.strokes[tr.si];
    if (s && !tr.down && s.len > 6) {
      const base = s.len * Math.max(0, s.k - 1) / (s.pts.length - 1);
      const p = s.guide.getPointAtLength(base + Math.min(45, s.len - base) * (((now - tr.t0) % 1300) / 1300));
      tr.ghost.setAttribute('cx', p.x); tr.ghost.setAttribute('cy', p.y);
      tr.ghost.style.display = '';
    } else tr.ghost.style.display = 'none';
    tr.raf = requestAnimationFrame(animateGhost);
  }
  const padPoint = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(pad.getScreenCTM().inverse());
  function advance(p) {
    let s = tr.strokes[tr.si];
    let moved = false;
    while (s && Math.hypot(p.x - s.pts[s.k].x, p.y - s.pts[s.k].y) < tr.tol) {
      s.k++; moved = true;
      if (s.k >= s.pts.length) {
        s.fill.setAttribute('stroke-dashoffset', 0); s.fill.style.visibility = '';
        tr.si++; s = tr.strokes[tr.si];
        if (s) sfx.stroke();
        break; // the next stroke starts on the next move
      }
    }
    if (!moved) return;
    const cur = tr.strokes[tr.si];
    if (cur && cur.k > 0) {
      cur.fill.style.visibility = '';
      cur.fill.setAttribute('stroke-dashoffset', cur.len * (1 - (cur.k - 1) / (cur.pts.length - 1)));
      if (cur.k % 4 === 0) sfx.tick(cur.k);
    }
    placeMarkers();
    if (tr.si >= tr.strokes.length) letterTraced();
  }
  function moveTo(p) {
    // Walk from the last point in small steps so fast swipes do not skip checkpoints.
    const a = tr.last || p;
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / 3));
    for (let i = 1; i <= n && tr && !tr.letterDone; i++) {
      advance({ x: a.x + (p.x - a.x) * i / n, y: a.y + (p.y - a.y) * i / n });
    }
    if (tr) tr.last = p;
  }
  pad.addEventListener('pointerdown', e => {
    if (!tr || tr.letterDone) return;
    e.preventDefault(); audio();
    try { pad.setPointerCapture(e.pointerId); } catch {}
    tr.down = true;
    const p = padPoint(e);
    tr.last = null;
    tr.line = svgEl('polyline', { class: 'ink', points: `${p.x.toFixed(1)},${p.y.toFixed(1)}` });
    tr.ink.append(tr.line);
    moveTo(p);
  });
  pad.addEventListener('pointermove', e => {
    if (!tr || !tr.down || tr.letterDone) return;
    e.preventDefault();
    const p = padPoint(e);
    tr.line.setAttribute('points', tr.line.getAttribute('points') + ` ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    moveTo(p);
  });
  const lift = () => { if (tr) { tr.down = false; tr.last = null; } };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);

  async function letterTraced() {
    const session = tr;
    tr.letterDone = true;
    pad.classList.add('done');
    sfx.stroke();
    const last = tr.at === tr.letters.length - 1;
    await wait(last ? 650 : 450);
    if (tr !== session) return;
    if (!last) { tr.at++; return startLetter(); }
    close(performance.now() - tr.opened);
  }
  function close(result = null) {
    if (!tr) return;
    cancelAnimationFrame(tr.raf);
    const { resolve } = tr;
    tr = null;
    $('trace').hidden = true;
    resolve(result);
  }
  $('closeTrace').addEventListener('click', () => close(null));
  $('hear').addEventListener('click', () => tr && onHear?.(tr.label));

  return { open, close, get state() { return tr; } };
}
