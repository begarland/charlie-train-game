// Small helpers shared by the sign-in and parent pages.
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api/' + path, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || 'Something went wrong'); err.status = res.status; err.code = data.code; throw err; }
  return data;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
// Runs a form's action with its button disabled, and shows the error or success message next to it.
function onSubmit(form, msgEl, action, okText) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; msgEl.className = 'msg'; msgEl.textContent = '';
    try { await action(Object.fromEntries(new FormData(form))); if (okText) { msgEl.className = 'msg ok'; msgEl.textContent = okText; } }
    catch (err) { msgEl.textContent = err.message; }
    btn.disabled = false;
  });
}
