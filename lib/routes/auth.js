import { q, one } from '../db.js';
import { bad, text, HttpError } from '../http.js';
import { hashPassword, checkPassword, startSession, endSession, hashToken, newToken, requireParent } from '../auth.js';
import { limit, note, clientIp } from '../limits.js';
import { sendEmail, emailEnabled, escapeHtml, siteUrl } from '../email.js';
import { claimFallback } from './billing.js';

export const email = v => {
  const s = text(v, { name: 'Email', min: 3, max: 200 }).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) throw bad('That email does not look right');
  return s;
};
export const password = v => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 200) throw bad('Password must be at least 8 characters');
  return v;
};
export const emailTaken = err => err.code === '23505'
  ? new HttpError(409, 'That email already has an account', 'email_taken') : err;

// The very first family can sign up freely; after that a new family needs an invite from an existing one.
export async function signup({ req, res, body }) {
  const ip = clientIp(req);
  await limit(`signup:${ip}`, 10, 60);
  const name = text(body.name, { name: 'Your name' });
  const mail = email(body.email);
  const hash = await hashPassword(password(body.password));
  const familyName = text(body.familyName || `${name}'s family`, { name: 'Family name' });
  if (await one('select 1 from parents where lower(email) = $1', [mail])) throw emailTaken({ code: '23505' });
  const code = String(body.invite || '').trim().toUpperCase();
  // A new family comes in on an admin's sign-up code (works many times) or on a one-time invite from another family.
  let viaCode = null, invitedBy = null, plan = 'full';
  if (await one('select 1 from families limit 1')) {
    await note(`signup:${ip}`);
    viaCode = (await one(`update signup_codes set uses = uses + 1 where code = $1 and active
                          and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses) returning code, access`, [code])) || null;
    if (viaCode) { plan = viaCode.access === 'limited' ? 'limited' : 'full'; viaCode = viaCode.code; }
    if (!viaCode) {
      const used = await one(`update invites set used_at = now() where code = $1 and used_at is null
                              and created_at > now() - interval '30 days' returning family_id`, [code]);
      if (!used) throw new HttpError(403, (await one('select 1 from signup_codes where code = $1', [code]))
        ? 'This sign-up code is no longer active. Ask whoever shared it for a new one.'
        : 'You need an invite code to sign up. Check the code and try again.', 'need_invite');
      invitedBy = used.family_id;
    }
  }
  const family = await one('insert into families (name, signup_code, invited_by, plan, full_via) values ($1, $2, $3, $4, $5) returning id', [familyName, viaCode, invitedBy, plan, plan === 'full' ? 'signup' : null]);
  try {
    const parent = await one(`insert into parents (family_id, name, email, password_hash)
                              values ($1, $2, $3, $4) returning id`, [family.id, name, mail, hash]);
    await startSession(req, res, { familyId: family.id, parentId: parent.id });
  } catch (err) {
    await q('delete from families where id = $1', [family.id]);
    if (viaCode) await q('update signup_codes set uses = uses - 1 where code = $1', [viaCode]);
    else await q('update invites set used_at = null where code = $1', [code]);
    throw emailTaken(err);
  }
  if (viaCode) await claimFallback(viaCode, family.id);   // a code from an order nobody matched: the order is now this family's
  // A welcome with the first three steps. Never let a mail problem spoil the sign-up.
  const home = siteUrl(req);
  await sendEmail({ to: mail, subject: 'Welcome to Homegrown Academy', html:
    `<p>Hi ${escapeHtml(name)},</p>
     <p>Welcome to Homegrown Academy: reading, counting and thinking games for little kids, made by a family for their own.</p>
     <p><b>Three steps to get playing:</b></p>
     <ol>
       <li><b>Add your kid</b> on <a href="${home}/parents.html">your family page</a>.</li>
       <li><b>Make their login link</b> ("New login link" on their card) and open it on the phone or tablet they will play on.</li>
       <li><b>Add it to the home screen</b> from the browser's share menu, so it opens like an app.</li>
     </ol>
     <p>Your family page is also where you see their progress, change settings and set time limits. Sign in there with this email address.</p>
     <p>Have fun!<br>Homegrown Academy, a Dash G game</p>` }).catch(() => {});
  return { ok: true };
}

export async function login({ req, res, body }) {
  const mail = String(body.email || '').trim().toLowerCase().slice(0, 200);
  const ip = clientIp(req);
  await limit(`login:${mail}`, 8, 15);
  await limit(`ip:${ip}`, 40, 15);
  const parent = await one('select id, family_id, password_hash from parents where lower(email) = $1', [mail]);
  const ok = await checkPassword(String(body.password || ''), parent?.password_hash);
  if (!parent || !ok) {
    await Promise.all([note(`login:${mail}`), note(`ip:${ip}`)]);
    throw new HttpError(401, 'Wrong email or password', 'bad_login');
  }
  await startSession(req, res, { familyId: parent.family_id, parentId: parent.id });
  return { ok: true };
}

export async function logout({ req, res }) {
  await endSession(req, res);
  return { ok: true };
}

// A kid signs in with the "ticket" link a parent made for them.
export async function ticket({ req, res, body }) {
  const ip = clientIp(req);
  await limit(`ticket:${ip}`, 20, 15);
  const kid = await one('select id, family_id from kids where ticket_hash = $1', [hashToken(body.token || '')]);
  if (!kid) {
    await note(`ticket:${ip}`);
    throw new HttpError(401, 'This ticket is no longer valid. Ask a parent for a new one.', 'bad_ticket');
  }
  await startSession(req, res, { familyId: kid.family_id, kidId: kid.id });
  return { ok: true };
}

export async function changePassword({ session, body }) {
  requireParent(session);
  const parent = await one('select password_hash from parents where id = $1', [session.parentId]);
  if (!await checkPassword(String(body.current || ''), parent.password_hash)) throw bad('Current password is wrong');
  await q('update parents set password_hash = $1 where id = $2', [await hashPassword(password(body.next)), session.parentId]);
  return { ok: true };
}

// Emails a one-hour reset link. Answers the same way whether or not the email has an account.
export async function forgot({ req, body }) {
  if (!emailEnabled()) throw new HttpError(503, 'Password reset by email is not set up yet. Ask the other parent in your family to remove and re-add you.', 'no_email');
  const mail = String(body.email || '').trim().toLowerCase().slice(0, 200);
  await limit(`forgot:${mail}`, 3, 60);
  await limit(`forgot-ip:${clientIp(req)}`, 10, 60);
  await Promise.all([note(`forgot:${mail}`), note(`forgot-ip:${clientIp(req)}`)]);
  const parent = await one('select id, name, email from parents where lower(email) = $1', [mail]);
  if (parent) {
    const token = newToken();
    await q(`insert into password_resets (token_hash, parent_id, expires_at) values ($1, $2, now() + interval '1 hour')`,
      [hashToken(token), parent.id]);
    const link = `${siteUrl(req)}/reset.html#${token}`;
    await sendEmail({ to: parent.email, subject: 'Reset your Homegrown Academy password',
      html: `<p>Hi ${escapeHtml(parent.name)},</p><p>Use this link to choose a new Homegrown Academy password. It works for one hour.</p>
             <p><a href="${link}">${link}</a></p><p>If you did not ask for this, you can ignore this email.</p>` });
  }
  return { ok: true };
}

export async function reset({ req, body }) {
  await limit(`reset:${clientIp(req)}`, 20, 15);
  const hash = await hashPassword(password(body.password));
  const row = await one('delete from password_resets where token_hash = $1 and expires_at > now() returning parent_id',
    [hashToken(body.token || '')]);
  if (!row) {
    await note(`reset:${clientIp(req)}`);
    throw bad('This reset link has expired. Ask for a new one.');
  }
  await q('update parents set password_hash = $1 where id = $2', [hash, row.parent_id]);
  await q('delete from sessions where parent_id = $1', [row.parent_id]);
  return { ok: true };
}

export async function me({ session }) {
  if (!session) return { kind: 'none' };
  return { kind: session.kidId ? 'kid' : 'parent' };
}

export async function updateMe({ session, body }) {
  requireParent(session);
  if (typeof body.weeklyEmail === 'boolean')
    await q('update parents set weekly_email = $1 where id = $2', [body.weeklyEmail, session.parentId]);
  return { ok: true };
}

// The sign-up page asks whether the code in its link still works, which also counts one opening of that link
// (so an admin can see scans against sign-ups). It says only yes or no.
export async function checkCode({ req, body }) {
  const ip = clientIp(req);
  await limit(`code:${ip}`, 30, 15);
  await note(`code:${ip}`);
  const code = String(body.code || '').trim().toUpperCase().slice(0, 16);
  const live = `active and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses)`;
  const hit = await one(`update signup_codes set scans = scans + 1 where code = $1 returning (${live}) as ok`, [code]);
  if (hit) return { ok: hit.ok };
  return { ok: !!(await one(`select 1 from invites where code = $1 and used_at is null and created_at > now() - interval '30 days'`, [code])) };
}
