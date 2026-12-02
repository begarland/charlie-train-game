// The looks a kid can earn, shared by the four worlds: sixteen colour schemes, each used to paint an engine,
// a rocket, a boat or a truck. Ids and order match lib/paints.js (the order is the unlock order).
// main fills the body (a colour, or one of the gradients below), dark is the trim, light and accent are details.
export const PAINTS = [
  { id: 'red', main: '#e2483d', dark: '#b5322a', light: '#fff', accent: '#ffd166' },
  { id: 'blue', deco: '⚡', main: '#3d7bea', dark: '#2a58b0', light: '#dbe9ff', accent: '#ffd166' },
  { id: 'rainbow', deco: '🌈', main: 'url(#g-rainbow)', dark: '#a77bff', light: '#fff', accent: '#ffe45c' },
  { id: 'glitter', deco: '✨', sparkle: true, main: 'url(#g-glitter)', dark: '#e0519f', light: '#fff3c9', accent: '#ff9ed8' },
  { id: 'galaxy', deco: '🪐', main: 'url(#g-galaxy)', dark: '#1b1464', light: '#c9b6ff', accent: '#e05fb5' },
  { id: 'christmas', deco: '🎄', main: '#1f8f4e', dark: '#c62828', light: '#f7f3e8', accent: '#ffd166' },
  { id: 'candy', deco: '🍭', main: 'url(#g-candy)', dark: '#ff6b9d', light: '#c8f0e0', accent: '#ffd1e0' },
  { id: 'gold', deco: '👑', sparkle: true, main: 'url(#g-gold)', dark: '#c48a12', light: '#fff', accent: '#fff0a8' },
  { id: 'jungle', deco: '🌴', main: 'url(#g-jungle)', dark: '#1c6b3c', light: '#e9f7c7', accent: '#ffb347' },
  { id: 'tiger', deco: '🐯', main: 'url(#g-tiger)', dark: '#c2570c', light: '#fff1d6', accent: '#2b2d42' },
  { id: 'ocean', deco: '🐬', main: 'url(#g-ocean)', dark: '#14507a', light: '#d6f6ff', accent: '#7ff0d0' },
  { id: 'dino', deco: '🦖', main: 'url(#g-dino)', dark: '#3c7d2a', light: '#f5e663', accent: '#ff8a3d' },
  { id: 'fire', deco: '🔥', main: 'url(#g-fire)', dark: '#9d0208', light: '#ffe9a8', accent: '#ffd23f' },
  { id: 'ice', deco: '❄️', sparkle: true, main: 'url(#g-ice)', dark: '#4a90c2', light: '#fff', accent: '#c9f0ff' },
  { id: 'unicorn', deco: '🦄', sparkle: true, main: 'url(#g-unicorn)', dark: '#b28dff', light: '#fff', accent: '#ffe066' },
  { id: 'robot', deco: '🤖', main: 'url(#g-robot)', dark: '#4b5563', light: '#7ff0d0', accent: '#ff5d5d' },
];
export const paint = id => PAINTS.find(p => p.id === id) || PAINTS[0];

// The gradients and patterns the paints use. Pages that already define some keep their own.
const stops = list => list.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('');
const DEFS = {
  'g-rainbow': `<linearGradient id="g-rainbow" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#ff5d5d'], [.25, '#ffb347'], [.5, '#ffe45c'], [.75, '#5fd68a'], [1, '#5d9bff']])}</linearGradient>`,
  'g-glitter': `<linearGradient id="g-glitter" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#ff7ac8'], [.55, '#ffc2e6'], [1, '#ffd76a']])}</linearGradient>`,
  'g-galaxy': `<linearGradient id="g-galaxy" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#1b1464'], [.6, '#6a3fae'], [1, '#e05fb5']])}</linearGradient>`,
  'g-gold': `<linearGradient id="g-gold" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#fff0a8'], [.5, '#f2b632'], [1, '#c48a12']])}</linearGradient>`,
  'g-candy': `<pattern id="g-candy" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="16" height="16" fill="#fff"/><rect width="8" height="16" fill="#ff6b9d"/></pattern>`,
  'g-jungle': `<linearGradient id="g-jungle" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#8fd96b'], [.6, '#2fa35f'], [1, '#1c6b3c']])}</linearGradient>`,
  'g-tiger': `<pattern id="g-tiger" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-25)"><rect width="22" height="22" fill="#ff9a2e"/><path d="M0 4 Q6 0 11 4 T22 4 V9 Q16 5 11 9 T0 9 Z" fill="#2b2d42"/></pattern>`,
  'g-ocean': `<linearGradient id="g-ocean" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#35d6e0'], [.55, '#1f8fd1'], [1, '#2a58b0']])}</linearGradient>`,
  'g-dino': `<pattern id="g-dino" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#6cbf4b"/><circle cx="5" cy="6" r="3" fill="#3c7d2a"/><circle cx="15" cy="15" r="2.5" fill="#f5e663"/></pattern>`,
  'g-fire': `<linearGradient id="g-fire" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#ffd23f'], [.5, '#ff6b35'], [1, '#d62828']])}</linearGradient>`,
  'g-ice': `<linearGradient id="g-ice" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#ffffff'], [.5, '#c9f0ff'], [1, '#8fd3f4']])}</linearGradient>`,
  'g-unicorn': `<linearGradient id="g-unicorn" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#ffc6e6'], [.35, '#d4c1ff'], [.7, '#b8e6ff'], [1, '#c8f7dc']])}</linearGradient>`,
  'g-robot': `<linearGradient id="g-robot" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#e6ebf0'], [.5, '#aab4bf'], [1, '#7c8894']])}</linearGradient>`,
};
export function installPaints() {
  const missing = Object.keys(DEFS).filter(id => !document.getElementById(id));
  if (!missing.length) return;
  const holder = document.createElement('div');
  holder.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${missing.map(id => DEFS[id]).join('')}</defs></svg>`;
  document.body.prepend(holder.firstChild);
}

// A sailboat and a dump truck painted with one of the looks.
export const boatArt = p => `<svg viewBox="0 0 120 104" aria-hidden="true">
  <path d="M60 72 V10 M34 72 V26" stroke="#2b2d42" stroke-width="4" stroke-linecap="round"/>
  <path d="M63 16 L63 64 L92 64 Z" style="fill:${p.light}" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>
  <path d="M31 30 L31 64 L8 64 Z" style="fill:${p.accent}" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>
  <path d="M60 10 l20 -5 l-20 -5 z" style="fill:${p.dark}" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>
  <path d="M8 72 H112 L96 98 H24 Z" style="fill:${p.main}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <path d="M14 80 H106" style="stroke:${p.dark}" stroke-width="5" stroke-linecap="round"/>
  <path d="M0 100 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/></svg>`;
export const truckArt = p => `<svg viewBox="0 0 150 100" aria-hidden="true">
  <path d="M6 30 H86 L96 70 H14 Z" style="fill:${p.main}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <path d="M10 42 H89" style="stroke:${p.dark}" stroke-width="6"/>
  <path d="M100 34 H126 L142 54 V74 H100 Z" style="fill:${p.dark}" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/>
  <path d="M108 40 H124 L134 54 H108 Z" style="fill:${p.light}" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/>
  <rect x="8" y="68" width="136" height="10" rx="4" fill="#2b2d42"/>
  <circle cx="140" cy="64" r="4" style="fill:${p.accent}" stroke="#2b2d42" stroke-width="2"/>
  ${[34, 64, 120].map(x => `<circle cx="${x}" cy="82" r="14" fill="#4b4f66" stroke="#2b2d42" stroke-width="4"/><circle cx="${x}" cy="82" r="5" style="fill:${p.accent}" stroke="#2b2d42" stroke-width="2"/>`).join('')}</svg>`;
