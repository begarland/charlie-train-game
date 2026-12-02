import { q } from '../db.js';
import { HttpError } from '../http.js';
import { sendEmail, emailEnabled, escapeHtml, siteUrl } from '../email.js';
import { kidDigest } from './family.js';
import { daysToBirthday } from '../grades.js';

// Runs once a week from Vercel Cron: tidies old rows and emails each parent a summary of the last 7 days.
export async function weekly({ req }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw new HttpError(401, 'Not allowed');
  await q(`delete from attempts where at < now() - interval '2 days'`);
  await q('delete from sessions where expires_at < now()');
  await q('delete from password_resets where expires_at < now()');
  if (!emailEnabled()) return { sent: 0, reason: 'email is not set up' };

  const rows = await q(`
    select p.email, p.name as parent, k.name as kid, k.avatar, k.id as kid_id, k.birth_month, k.birth_day, k.unlock_tiers, k.rocket_tiers, k.boat_tiers, k.truck_tiers, k.plane_tiers, k.car_tiers,
           (select coalesce(sum(t.seconds), 0) from play_time t where t.kid_id = k.id and t.day > current_date - 7)::int as seconds,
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
    // One paragraph per kid: how much, how well, what got better, what was earned.
    const notes = await Promise.all(kids.map(async k => {
      const d = await kidDigest({ ...k, id: k.kid_id }, `created_at > now() - interval '7 days'`);
      const until = daysToBirthday(k, new Date().toISOString().slice(0, 10));
      const cake = until != null && until <= 7 ? ` 🎂 ${until === 0 ? 'Happy birthday today!' : `Birthday in ${until} day${until === 1 ? '' : 's'}: the games will say happy birthday.`}` : '';
      if (!d.answers) return `<li>${escapeHtml(k.avatar)} <b>${escapeHtml(k.kid)}</b> did not play this week.${cake}</li>`;
      const bits = [`played on ${k.days} day${k.days === 1 ? '' : 's'} for ${Math.round(k.seconds / 60)} minutes`, `${d.answers} answers, ${Math.round(100 * d.right / d.answers)}% right first try`];
      if (d.better.length) bits.push(`got better at ${d.better.join(' and ')}`);
      if (d.earned.length) bits.push(`earned the ${d.earned.length < 2 ? d.earned[0] : d.earned.slice(0, -1).join(', ') + ' and ' + d.earned.at(-1)}`);
      return `<li>${escapeHtml(k.avatar)} <b>${escapeHtml(k.kid)}</b>: ${escapeHtml(bits.join('; '))}.${cake}</li>`;
    }));
    const lines = notes.join('');
    const ok = await sendEmail({ to, subject: 'This week at Homegrown Academy',
      html: `<p>Hi ${escapeHtml(kids[0].parent)}, here is the last 7 days:</p><ul>${lines}</ul>
             <p><a href="${siteUrl()}/parents.html">See the details</a>. You can turn this email off on that page.</p>` });
    if (ok) sent++;
  }
  return { sent };
}
