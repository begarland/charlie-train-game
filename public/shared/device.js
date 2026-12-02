// Tells the server what kind of device and which version of the site is in use, so the admin page can show
// what people actually play on. It sends a made-up id kept on this device, never the raw browser string or location.
import { VERSION } from '/version.js';

function describe() {
  const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
  // An iPad says it is a Mac; a Mac with a touch screen does not exist, so touch gives it away.
  const os = /iPhone|iPod/.test(ua) ? 'iOS' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'iPadOS' : /Android/.test(ua) ? 'Android'
    : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const kind = os === 'iPadOS' || (os === 'Android' && !/Mobile/.test(ua)) ? 'Tablet' : os === 'iOS' || os === 'Android' ? 'Phone' : 'Computer';
  const pick = (re, name) => { const m = ua.match(re); return m ? [name, m[1]] : null; };
  const [browser, version] = pick(/Edg(?:e|A|iOS)?\/(\d+)/, 'Edge') || pick(/SamsungBrowser\/(\d+)/, 'Samsung Internet') || pick(/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox')
    || pick(/(?:Chrome|CriOS)\/(\d+)/, 'Chrome') || pick(/Version\/(\d+)[.\d]* .*Safari/, 'Safari') || (/AppleWebKit/.test(ua) ? ['Safari', ''] : ['Other', '']);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return { os, kind, browser, browserVersion: version, touch, standalone, lang: (navigator.language || '').slice(0, 12),
    screenW: screen.width, screenH: screen.height, viewW: innerWidth, viewH: innerHeight, dpr: Math.round((devicePixelRatio || 1) * 100) / 100, version: VERSION.sha };
}

export function reportDevice() {
  try {
    let id = localStorage.getItem('wt.device');
    if (!id) { id = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('wt.device', id); }
    // Once every six hours is plenty, unless the version changed in between.
    const [sentVersion, at] = (localStorage.getItem('wt.device.sent') || '|0').split('|');
    if (sentVersion === VERSION.sha && Date.now() - Number(at) < 6 * 3600e3) return;
    fetch('/api/device', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...describe() }) })
      .then(r => { if (r.ok) localStorage.setItem('wt.device.sent', `${VERSION.sha}|${Date.now()}`); }).catch(() => {});
  } catch {}
}
