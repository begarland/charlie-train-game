// Small helpers every game uses.
export const $ = id => document.getElementById(id);
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Sentence casing for anything shown as a prompt or an explanation: the first letter of each sentence becomes a capital.
// It never lowers anything, so a word shown in capitals on purpose stays as it is, and a list of letters ("c, a, t.") is left alone.
export const sentence = text => String(text).replace(/(^|[.!?]\s+)([a-z])(?!,)/g, (all, before, letter) => before + letter.toUpperCase());
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
export const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
export function wiggle(el) { el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); }
export function confetti(into, bits = ['⭐', '🎉', '🚂', '💛', '🎈']) {
  for (let i = 0; i < 22; i++) {
    const s = document.createElement('span');
    s.className = 'confetti'; s.textContent = bits[i % bits.length];
    s.style.left = Math.random() * 96 + '%';
    s.style.animationDelay = Math.random() * .6 + 's';
    into.append(s);
    setTimeout(() => s.remove(), 3200);
  }
}
// Stop iPad Safari from zooming or scrolling the page during play.
export function lockGestures() {
  for (const type of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(type, e => e.preventDefault());
}
