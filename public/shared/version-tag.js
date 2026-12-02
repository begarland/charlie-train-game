// A small version label for the top right of a screen, e.g. "v 98f1d23 · Dec 2, 2:32 PM".
// It also asks the server which version is newest; if this screen is older, the label
// turns into an "Update" button that reloads the page.
import { VERSION } from '/version.js';

export function showVersion(into, { dark = false } = {}) {
  const tag = document.createElement('button');
  const when = VERSION.time ? new Date(VERSION.time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  tag.textContent = `v ${VERSION.sha}${when ? ' · ' + when : ''}`;
  tag.setAttribute('aria-label', 'Version ' + tag.textContent);
  tag.style.cssText = `position:absolute;top:4px;right:max(8px, env(safe-area-inset-right, 0px));z-index:9;padding:2px 10px;border:0;border-radius:99px;
    font:500 12px/1.4 system-ui,sans-serif;white-space:nowrap;background:${dark ? 'rgba(255,255,255,.14)' : 'rgba(43,45,66,.08)'};color:${dark ? '#fff' : '#2b2d42'};opacity:.8;`;
  into.append(tag);
  fetch('/api/version').then(r => r.ok ? r.json() : null).then(latest => {
    if (!latest || !latest.sha || latest.sha === 'dev' || latest.sha === VERSION.sha) return;
    tag.textContent = '🔄 New version: tap to update';
    tag.style.background = '#ffc94a'; tag.style.color = '#2b2d42'; tag.style.opacity = '1'; tag.style.fontWeight = '700'; tag.style.fontSize = '14px'; tag.style.padding = '5px 14px';
    tag.addEventListener('click', async () => {
      tag.textContent = 'Updating…';
      // Drop the saved offline copy so the reload brings every file fresh.
      try { for (const key of await caches.keys()) await caches.delete(key); } catch {}
      try { for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.update(); } catch {}
      location.reload();
    });
  }).catch(() => {});
  return tag;
}
