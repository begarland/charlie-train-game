// Email goes through Resend when RESEND_API_KEY is set; without it, email features report that they are off.
// Every try is written to email_log (address masked) so the admin page can show what was sent and what failed.
import { q } from './db.js';

export const emailEnabled = () => !!process.env.RESEND_API_KEY;
const mask = to => String(to).replace(/^(.).*(@.*)$/, '$1***$2').slice(0, 120);

export async function sendEmail({ to, subject, html }) {
  if (!emailEnabled()) return false;
  let ok = false, status = null, detail = null;
  try {
    const res = await fetch(process.env.EMAIL_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Homegrown Academy <onboarding@resend.dev>', to: [to], subject, html }),
    });
    ok = res.ok; status = res.status;
    if (!ok) {
      const body = await res.text().catch(() => '');
      try { detail = JSON.parse(body).message || body; } catch { detail = body; }
      detail = String(detail || '').slice(0, 300);
      console.error('email failed', status, detail);
    }
  } catch (err) { detail = ('Could not reach the mail service: ' + err.message).slice(0, 300); console.error('email failed', detail); }
  await q('insert into email_log (to_masked, subject, ok, status, detail) values ($1, $2, $3, $4, $5)', [mask(to), String(subject).slice(0, 200), ok, status, detail]).catch(() => {});
  sendEmail.last = { ok, status, detail };
  return ok;
}

export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function siteUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (req?.headers?.host) return `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers.host}`;
  return 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'localhost');
}
