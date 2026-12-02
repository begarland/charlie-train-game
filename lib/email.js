// Email goes through Resend when RESEND_API_KEY is set; without it, email features report that they are off.
export const emailEnabled = () => !!process.env.RESEND_API_KEY;

export async function sendEmail({ to, subject, html }) {
  if (!emailEnabled()) return false;
  const res = await fetch(process.env.EMAIL_API_URL || 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Homegrown Academy <onboarding@resend.dev>', to: [to], subject, html }),
  });
  if (!res.ok) console.error('email failed', res.status, await res.text().catch(() => ''));
  return res.ok;
}

export const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function siteUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (req?.headers?.host) return `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers.host}`;
  return 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'localhost');
}
