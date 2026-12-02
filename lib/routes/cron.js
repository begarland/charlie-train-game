import { q } from '../db.js';
import { HttpError } from '../http.js';
import { sendEmail, emailEnabled, escapeHtml, siteUrl } from '../email.js';

// Runs once a week from Vercel Cron: tidies old rows and emails each parent a summary of the last 7 days.
export async function weekly({ req }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw new HttpError(401, 'Not allowed');
  await q(`delete from attempts where at < now() - interval '2 days'`);
  await q('delete from sessions where expires_at < now()');
  await q('delete from password_resets where expires_at < now()');
  if (!emailEnabled()) return { sent: 0, reason: 'email is not set up' };

  const rows = await q(`
    select p.email, p.name as parent, k.name as kid, k.avatar,
           count(s.id) filter (where s.game = 'train' and s.mode <> 'math')::int as words,
           count(s.id) filter (where s.game = 'train' and s.completed_train)::int as trains,
           count(s.id) filter (where s.game = 'rockets')::int as sums,
           count(distinct s.created_at::date)::int as days
    from parents p join kids k on k.family_id = p.family_id
    left join swaps s on s.kid_id = k.id and s.created_at > now() - interval '7 days'
    where p.weekly_email group by p.id, k.id order by p.email, k.created_at`);
  const byParent = new Map();
  for (const r of rows) (byParent.get(r.email) || byParent.set(r.email, []).get(r.email)).push(r);
  let sent = 0;
  for (const [to, kids] of byParent) {
    if (!kids.some(k => k.words || k.sums)) continue; // nothing to report this week
    const lines = kids.map(k => `<li>${escapeHtml(k.avatar)} <b>${escapeHtml(k.kid)}</b>: ${k.words} words made, ` +
      `${k.trains} train${k.trains === 1 ? "" : "s"} finished, ${k.sums} Math Rockets answers, played on ${k.days} day${k.days === 1 ? '' : 's'}</li>`).join('');
    const ok = await sendEmail({ to, subject: 'This week at Homegrown Academy',
      html: `<p>Hi ${escapeHtml(kids[0].parent)}, here is the last 7 days:</p><ul>${lines}</ul>
             <p><a href="${siteUrl()}/parents.html">See the details</a>. You can turn this email off on that page.</p>` });
    if (ok) sent++;
  }
  return { sent };
}
