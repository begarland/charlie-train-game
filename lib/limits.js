import { q, one } from './db.js';
import { HttpError } from './http.js';

// Simple attempt counting, to slow down password and ticket guessing.
export const clientIp = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

export async function limit(key, max, minutes) {
  const row = await one(`select count(*)::int as n from attempts where key = $1 and at > now() - $2 * interval '1 minute'`, [key, minutes]);
  if (row.n >= max) throw new HttpError(429, `Too many tries. Wait ${minutes} minutes and try again.`, 'slow_down');
}
export const note = key => q('insert into attempts (key) values ($1)', [key]);
