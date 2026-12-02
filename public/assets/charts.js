// Small hand-drawn charts for the family and admin pages: lines, stacked columns, bar lists and heat grids.
// No library. Every chart has a hover/touch readout and a "Show as table" view, so nothing depends on colour alone.
const Charts = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  // One colour per game, in a fixed order checked for colour-blind separation. Colour follows the game, never its rank.
  const GAME = { train: '#257de0', rockets: '#f47230', ships: '#00b894', trucks: '#f2a600', planes: '#ee7fac', cars: '#008a17' };
  const GAME_NAMES = { train: 'Word Trains', rockets: 'Math Rockets', ships: 'Puzzle Ships', trucks: 'Physics Trucks', planes: 'Map Planes', cars: 'Kindness Cars' };
  const BLUE = '#257de0';
  const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];   // light to dark: more is darker
  const GRID = '#e9e2d2', AXIS = '#5d6079';

  const s = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };
  const h = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; parent?.append(e); return e; };
  const num = v => v == null ? '–' : Math.abs(v) >= 10000 ? (v / 1000).toFixed(v >= 100000 ? 0 : 1) + 'K' : Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1);

  // ---- the one shared readout ----
  let tip;
  function showTip(x, y, title, rows) {
    tip ??= h('div', 'viz-tip', null, document.body);
    tip.replaceChildren();
    if (title) h('div', 'viz-tip-title', title, tip);
    for (const r of rows) {
      const row = h('div', 'viz-tip-row', null, tip);
      if (r.color) h('i', 'viz-key', null, row).style.background = r.color;
      h('b', null, r.value, row); h('span', null, r.name, row);
    }
    tip.hidden = false;
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14)) + 'px';
    tip.style.top = Math.max(6, y - ht - 12 < 6 ? y + 18 : y - ht - 12) + 'px';
  }
  const hideTip = () => { if (tip) tip.hidden = true; };
  addEventListener('scroll', hideTip, { passive: true, capture: true });

  // ---- shared frame: title, note, legend, plot, table ----
  function frame(el, o) {
    el.replaceChildren(); el.classList.add('viz');
    if (o.title) h('h3', null, o.title, el);
    if (o.sub) h('p', 'muted', o.sub, el);
    if (o.series && o.series.length > 1) {
      const lg = h('div', 'viz-legend', null, el);
      for (const sr of o.series) { const it = h('span', null, null, lg); h('i', o.line ? 'viz-key' : 'viz-swatch', null, it).style.background = sr.color; it.append(sr.name); }
    }
    return h('div', 'viz-plot', null, el);
  }
  function tableView(el, head, rows) {
    const d = h('details', 'viz-table', null, el); h('summary', null, 'Show as table', d);
    const t = h('table', null, null, h('div', 'scroll', null, d));
    const tr = h('tr', null, null, t); head.forEach((c, i) => h('th', i ? 'num' : null, c, tr));
    for (const r of rows) { const row = h('tr', null, null, t); r.forEach((c, i) => h('td', i ? 'num' : null, c, row)); }
  }
  const empty = (el, o) => { frame(el, { title: o.title, sub: o.sub }); h('p', 'muted viz-empty', o.empty || 'Nothing to show yet.', el); };
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(v)), m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 4 ? 4 : m <= 5 ? 5 : 10) * p;
  }
  // Redraws a chart when its box changes width (phone turned, card resized).
  function responsive(plot, draw) {
    let last = 0;
    const go = () => { const w = plot.clientWidth; if (w && w !== last) { last = w; draw(w); } };
    go(); new ResizeObserver(go).observe(plot);
  }
  // Axes shared by line and column charts. Returns the scales.
  function axes(svg, W, H, o, max) {
    const L = 38, R = 10, T = 10, B = 22, iw = W - L - R, ih = H - T - B;
    const y = v => T + ih - (v / max) * ih;
    const steps = o.percent ? [0, 50, 100] : [0, max / 2, max];
    for (const t of steps) {
      s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: GRID, 'stroke-width': 1 }, svg);
      s('text', { x: L - 6, y: y(t) + 4, 'text-anchor': 'end', class: 'viz-axis' }, svg).textContent = (o.fmt || num)(t);
    }
    return { L, R, T, B, iw, ih, y };
  }
  function xLabels(svg, labels, xAt, W, H) {
    const n = labels.length, want = Math.max(2, Math.min(n, Math.floor(W / 80)));
    const picks = new Set(Array.from({ length: want }, (_, i) => Math.round(i * (n - 1) / (want - 1 || 1))));
    for (const i of picks) s('text', { x: xAt(i), y: H - 5, class: 'viz-axis',
      'text-anchor': i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle' }, svg).textContent = labels[i];
  }
  function nearest(evt, svg, n, xAt) {
    const px = evt.clientX - svg.getBoundingClientRect().left; let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(xAt(i) - px) < Math.abs(xAt(best) - px)) best = i;
    return best;
  }

  // ---- line chart: change over time. o = { title, sub, x: [labels], series: [{ name, color, values }], fmt, percent, counts } ----
  function line(el, o) {
    if (!o.series.some(sr => sr.values.some(v => v != null))) return empty(el, o);
    const plot = frame(el, { ...o, line: true }), fmt = o.fmt || num, n = o.x.length;
    const max = o.percent ? 100 : niceMax(Math.max(...o.series.flatMap(sr => sr.values.map(v => v ?? 0))));
    responsive(plot, W => {
      plot.replaceChildren();
      const H = o.height || 190, svg = s('svg', { width: W, height: H, role: 'img', 'aria-label': o.title || 'Line chart' }, plot);
      const a = axes(svg, W, H, o, max), xAt = i => a.L + (n === 1 ? a.iw / 2 : i * a.iw / (n - 1));
      xLabels(svg, o.x, xAt, W, H);
      const cross = s('line', { y1: a.T, y2: a.T + a.ih, stroke: AXIS, 'stroke-width': 1, visibility: 'hidden' }, svg);
      for (const sr of o.series) {
        let d = '', pen = false;
        sr.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${xAt(i).toFixed(1)},${a.y(v).toFixed(1)}`; pen = true; });
        s('path', { d, fill: 'none', stroke: sr.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
        // A dot on every point when there are few of them (and always on a point with no neighbours, which a line cannot show).
        sr.values.forEach((v, i) => {
          if (v == null) return;
          const alone = sr.values[i - 1] == null && sr.values[i + 1] == null;
          if (n <= 16 || alone || i === sr.values.findLastIndex(x => x != null))
            s('circle', { cx: xAt(i), cy: a.y(v), r: 4, fill: sr.color, stroke: '#fff', 'stroke-width': 2 }, svg);
        });
      }
      const move = evt => {
        const i = nearest(evt, svg, n, xAt);
        cross.setAttribute('x1', xAt(i)); cross.setAttribute('x2', xAt(i)); cross.setAttribute('visibility', 'visible');
        showTip(evt.clientX, evt.clientY, o.x[i], o.series.map(sr => ({ color: sr.color, name: sr.name + (sr.counts?.[i] != null ? ` (${sr.counts[i]})` : ''), value: sr.values[i] == null ? '–' : fmt(sr.values[i]) })));
      };
      const hit = s('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent', style: 'touch-action: pan-y' }, svg);
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
      hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); hideTip(); });
    });
    tableView(el, [o.xName || 'When', ...o.series.map(sr => sr.name)], o.x.map((x, i) => [x, ...o.series.map(sr => sr.values[i] == null ? '–' : fmt(sr.values[i]))]));
  }

  // ---- stacked columns: how much, per day or week. Same options as line(). ----
  function columns(el, o) {
    const n = o.x.length, totals = o.x.map((_, i) => o.series.reduce((t, sr) => t + (sr.values[i] || 0), 0));
    if (!totals.some(Boolean)) return empty(el, o);
    const plot = frame(el, o), fmt = o.fmt || num, max = niceMax(Math.max(...totals));
    responsive(plot, W => {
      plot.replaceChildren();
      const H = o.height || 190, svg = s('svg', { width: W, height: H, role: 'img', 'aria-label': o.title || 'Column chart' }, plot);
      const a = axes(svg, W, H, o, max), band = a.iw / n, bw = Math.max(1, Math.min(24, band - 2)), xAt = i => a.L + band * (i + .5);
      xLabels(svg, o.x, xAt, W, H);
      const wash = s('rect', { y: a.T, width: band, height: a.ih, fill: '#2b2d42', opacity: .07, visibility: 'hidden' }, svg);
      for (let i = 0; i < n; i++) {
        let base = 0; const live = o.series.filter(sr => sr.values[i] > 0);
        live.forEach((sr, k) => {
          const y0 = a.y(base), y1 = a.y(base += sr.values[i]), top = k === live.length - 1;
          const gap = top ? 0 : 2, hgt = Math.max(1, y0 - y1 - gap), x = xAt(i) - bw / 2, r = top ? Math.min(4, bw / 2, hgt) : 0;
          // Rounded at the data end only; square where it meets the baseline or the segment below.
          s('path', { d: `M${x},${y1 + gap + hgt}V${y1 + gap + r}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}V${y1 + gap + hgt}z`, fill: sr.color }, svg);
        });
      }
      const move = evt => {
        const i = Math.max(0, Math.min(n - 1, Math.floor((evt.clientX - svg.getBoundingClientRect().left - a.L) / band)));
        wash.setAttribute('x', a.L + band * i); wash.setAttribute('visibility', 'visible');
        const rows = o.series.filter(sr => sr.values[i] > 0 || o.series.length === 1).map(sr => ({ color: sr.color, name: sr.name, value: fmt(sr.values[i] || 0) }));
        if (o.series.length > 1) rows.push({ name: 'Total', value: fmt(totals[i]) });
        showTip(evt.clientX, evt.clientY, o.x[i], rows);
      };
      const hit = s('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent', style: 'touch-action: pan-y' }, svg);
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move);
      hit.addEventListener('pointerleave', () => { wash.setAttribute('visibility', 'hidden'); hideTip(); });
    });
    tableView(el, [o.xName || 'When', ...o.series.map(sr => sr.name)], o.x.map((x, i) => [x, ...o.series.map(sr => fmt(sr.values[i] || 0))]));
  }

  // ---- bar list: compare named things. o = { title, sub, rows: [{ label, value, color, note }], fmt, max } ----
  function bars(el, o) {
    if (!o.rows.length) return empty(el, o);
    frame(el, o);
    const max = o.max || Math.max(...o.rows.map(r => r.value), 1), fmt = o.fmt || num;
    const list = h('div', 'viz-bars', null, el);
    for (const r of o.rows) {
      h('span', 'viz-bar-label', r.label, list);
      const track = h('span', 'viz-bar-track', null, list), bar = h('i', null, null, track);
      bar.style.width = Math.max(r.value > 0 ? .8 : 0, 100 * r.value / max) + '%'; bar.style.background = r.color || BLUE;
      h('b', null, fmt(r.value) + (r.note ? ' ' : ''), list).append(r.note ? h('small', null, r.note) : '');
    }
  }

  // ---- heat grid: a number for every pair. o = { title, sub, rows, cols, values[r][c] (null = no cell), fmt, text, corner } ----
  function heat(el, o) {
    const flat = o.values.flat().filter(v => v != null);
    if (!flat.some(v => v > 0)) return empty(el, o);
    frame(el, o);
    const max = o.max || Math.max(...flat), fmt = o.fmt || num;
    const grid = h('div', 'viz-heat' + (o.text ? ' with-text' : ''), null, h('div', 'scroll', null, el));
    grid.style.gridTemplateColumns = `max-content repeat(${o.cols.length}, minmax(${o.text ? 34 : 12}px, 1fr))`;
    h('span', 'viz-axis', o.corner || '', grid);
    for (const c of o.cols) h('span', 'viz-axis viz-heat-col', c, grid);
    o.rows.forEach((r, ri) => {
      h('span', 'viz-axis viz-heat-row', r, grid);
      o.cols.forEach((c, ci) => {
        const v = o.values[ri][ci], cell = h('i', null, null, grid);
        if (v == null) { cell.className = 'none'; return; }
        const step = v <= 0 ? -1 : Math.min(RAMP.length - 1, Math.floor(RAMP.length * v / max - 1e-9));
        cell.style.background = step < 0 ? '#f1ece0' : RAMP[step];
        if (o.text) { cell.textContent = fmt(v); cell.style.color = step >= 3 ? '#fff' : '#2b2d42'; }
        const show = evt => showTip(evt.clientX, evt.clientY, o.tipTitle ? o.tipTitle(r, c, ci) : `${r}, ${c}`, [{ name: o.unit || '', value: fmt(v) }]);
        cell.addEventListener('pointermove', show); cell.addEventListener('pointerdown', show); cell.addEventListener('pointerleave', hideTip);
      });
    });
    if (!o.text) {
      const key = h('div', 'viz-legend', null, el); key.append('less ');
      for (const c of ['#f1ece0', ...RAMP]) h('i', 'viz-swatch', null, key).style.background = c;
      key.append(' more');
    }
    tableView(el, [o.corner || '', ...o.cols], o.rows.map((r, ri) => [r, ...o.values[ri].map(v => v == null ? '' : fmt(v))]));
  }

  // ---- helpers for day and week labels ("2026-12-02" strings, so time zones stay out of it) ----
  const addDays = (day, k) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
  const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const lastDays = k => Array.from({ length: k }, (_, i) => addDays(localDay(), i - k + 1));
  const monday = day => addDays(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const lastWeeks = k => Array.from({ length: k }, (_, i) => addDays(monday(localDay()), 7 * (i - k + 1)));
  const short = day => new Date(day + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return { line, columns, bars, heat, GAME, GAME_NAMES, BLUE, num, addDays, localDay, lastDays, lastWeeks, monday, short };
})();
