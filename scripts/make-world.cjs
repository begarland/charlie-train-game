// Builds public/planes/world.js: one SVG path per continent from Natural Earth (public domain) 1:110m countries.
// Needs: npm i world-atlas topojson-client world-countries polygon-clipping
const topo = require('world-atlas/countries-110m.json'), { feature } = require('topojson-client'), pc = require('polygon-clipping'), countries = require('world-countries'), fs = require('fs');
const byNum = new Map(countries.map(c => [c.ccn3, c]));
const EXTRA = { Somaliland: 'Africa', Kosovo: 'Europe', 'N. Cyprus': 'Asia' };
const contOf = f => { const c = byNum.get(String(f.id).padStart(3, '0')); if (!c) return EXTRA[f.properties.name];
  if (c.region === 'Americas') return c.subregion === 'South America' ? 'South America' : 'North America';
  if (c.region === 'Oceania') return 'Australia'; if (c.region === 'Antarctic') return 'Antarctica'; return c.region; };
const groups = {}; const add = (k, poly) => (groups[k] ||= []).push(poly);
const box = (a, b) => [[[a, -90], [b, -90], [b, 90], [a, 90], [a, -90]]];
for (const f of feature(topo, topo.objects.countries).features) {
  let cont = contOf(f); if (!cont) { console.error('no continent:', f.properties.name, f.id); continue; }
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  // Land that crosses the edge of the map (far-east Russia, Fiji) is cut in two there.
  const whole = polys.flatMap(p => { const xs = p[0].map(q => q[0]); if (Math.max(...xs) - Math.min(...xs) < 180 || f.properties.name === 'Antarctica') return [p];
    const moved = p.map(r => r.map(([x, y]) => [x < 0 ? x + 360 : x, y]));
    return [...pc.intersection([moved], [box(0, 180)]), ...pc.intersection([moved], [box(180, 360)]).map(q => q.map(r => r.map(([x, y]) => [x - 360, y])))]; });
  for (const p of whole) { const lon = p[0].reduce((s, q) => s + q[0], 0) / p[0].length, lat = p[0].reduce((s, q) => s + q[1], 0) / p[0].length;
    if (f.properties.name === 'Russia') { for (const q of pc.intersection([p], [box(0, 60)])) add('Europe', q); for (const q of [...pc.intersection([p], [box(60, 180)]), ...pc.intersection([p], [box(-180, -100)])]) add('Asia', q); }
    else if (f.properties.name === 'France' && lon < -30) add('South America', p);
    else if (f.properties.name === 'Fr. S. Antarctic Lands') continue;
    else add(cont, p); } }
const area = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const out = {}; let n = 0;
for (const [k, polys] of Object.entries(groups)) { const u = pc.union(...polys.map(p => [p]));
  out[k] = u.filter(p => area(p[0]) > .35).map(p => { const r = p[0].map(([x, y]) => [Math.round((x + 180) * 10) / 10, Math.round((90 - y) * 10) / 10]).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]); n += r.length; return 'M' + r.map(q => q.join(',')).join('L') + 'Z'; }).join(''); }
console.error(Object.keys(out), 'points', n);
fs.writeFileSync(process.argv[2], `// Real coastlines, one SVG path per continent. x is longitude + 180, y is 90 − latitude.\n// Made by scripts/make-world.cjs from Natural Earth 1:110m (public domain).\nexport const LAND = ${JSON.stringify(out, null, 1)};\n`);
