import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { q, one } from './db.js';
import { HttpError } from './http.js';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'wt_session';
const DAY = 86400;

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function checkPassword(password, stored) {
  const [, salt, key] = (stored || '').split('$');
  if (!salt || !key) return false;
  const want = Buffer.from(key, 'base64');
  const got = await scrypt(password, Buffer.from(salt, 'base64'), want.length);
  return crypto.timingSafeEqual(want, got);
}

export const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = token => crypto.createHash('sha256').update(String(token)).digest('hex');

function setCookie(req, res, value, maxAge) {
  const secure = (req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}
function readCookie(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m && m[1];
}

// Parents stay signed in for 30 days; a kid's device stays signed in for a year.
export async function startSession(req, res, { familyId, parentId = null, kidId = null }) {
  const token = newToken();
  const days = kidId ? 365 : 30;
  await q(`insert into sessions (token_hash, family_id, parent_id, kid_id, expires_at)
           values ($1, $2, $3, $4, now() + $5 * interval '1 day')`, [hashToken(token), familyId, parentId, kidId, days]);
  setCookie(req, res, token, days * DAY);
}

export async function endSession(req, res) {
  const token = readCookie(req);
  if (token) await q('delete from sessions where token_hash = $1', [hashToken(token)]);
  setCookie(req, res, '', 0);
}

export async function getSession(req) {
  const token = readCookie(req);
  if (!token) return null;
  const s = await one(`select family_id, parent_id, kid_id from sessions
                       where token_hash = $1 and expires_at > now()`, [hashToken(token)]);
  return s ? { familyId: s.family_id, parentId: s.parent_id, kidId: s.kid_id } : null;
}

export function requireSession(session) {
  if (!session) throw new HttpError(401, 'Please sign in', 'signed_out');
  return session;
}
export function requireParent(session) {
  if (!requireSession(session).parentId) throw new HttpError(403, 'Parents only', 'parents_only');
  return session;
}

// The admin page is for the people who run the site (see migration 13), not for every parent.
export async function isAdmin(session) {
  if (!session?.parentId) return false;
  return !!(await one('select is_admin from parents where id = $1', [session.parentId]))?.is_admin;
}
export async function requireAdmin(session) {
  requireParent(session);
  if (!(await isAdmin(session))) throw new HttpError(403, 'Admins only', 'admins_only');
  return session;
}
