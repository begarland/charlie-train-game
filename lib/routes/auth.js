import { q, one } from '../db.js';
import { bad, text, HttpError } from '../http.js';
import { hashPassword, checkPassword, startSession, endSession, hashToken, requireParent } from '../auth.js';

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

export async function signup({ req, res, body }) {
  const name = text(body.name, { name: 'Your name' });
  const mail = email(body.email);
  const hash = await hashPassword(password(body.password));
  if (await one('select 1 from parents where lower(email) = $1', [mail])) throw emailTaken({ code: '23505' });
  const family = await one('insert into families (name) values ($1) returning id',
    [text(body.familyName || `${name}'s family`, { name: 'Family name' })]);
  try {
    const parent = await one(`insert into parents (family_id, name, email, password_hash)
                              values ($1, $2, $3, $4) returning id`, [family.id, name, mail, hash]);
    await startSession(req, res, { familyId: family.id, parentId: parent.id });
  } catch (err) {
    await q('delete from families where id = $1', [family.id]);
    throw emailTaken(err);
  }
  return { ok: true };
}

export async function login({ req, res, body }) {
  const parent = await one('select id, family_id, password_hash from parents where lower(email) = $1',
    [String(body.email || '').trim().toLowerCase()]);
  const ok = await checkPassword(String(body.password || ''), parent?.password_hash);
  if (!parent || !ok) throw new HttpError(401, 'Wrong email or password', 'bad_login');
  await startSession(req, res, { familyId: parent.family_id, parentId: parent.id });
  return { ok: true };
}

export async function logout({ req, res }) {
  await endSession(req, res);
  return { ok: true };
}

// A kid signs in with the one-time-printed "ticket" link a parent made for them.
export async function ticket({ req, res, body }) {
  const kid = await one('select id, family_id from kids where ticket_hash = $1', [hashToken(body.token || '')]);
  if (!kid) throw new HttpError(401, 'This ticket is no longer valid. Ask a parent for a new one.', 'bad_ticket');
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

export async function me({ session }) {
  if (!session) return { kind: 'none' };
  if (session.kidId) return { kind: 'kid' };
  return { kind: 'parent' };
}
