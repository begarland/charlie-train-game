// The optional time gate: a daily play limit and/or the hours when play is allowed, set per kid by a parent.
// Play time is counted on the server, so it holds across devices. "Day" is the kid's own calendar day,
// sent by the device (checked to be within two days of the server's date).
import { one, q } from './db.js';

export function validDay(day) {
  const ok = typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && Math.abs(Date.parse(day) - Date.now()) < 2 * 864e5;
  return ok ? day : new Date().toISOString().slice(0, 10);
}
export async function gateFor(kid, day) {
  const row = await one('select seconds, extra_sec from play_time where kid_id = $1 and day = $2', [kid.id, day]);
  return { limitMin: kid.time_limit_min, from: kid.play_from, until: kid.play_until, usedSec: row?.seconds || 0, extraSec: row?.extra_sec || 0 };
}
export const addPlay = (kidId, day, seconds) => q(`insert into play_time (kid_id, day, seconds) values ($1, $2, $3)
  on conflict (kid_id, day) do update set seconds = play_time.seconds + excluded.seconds`, [kidId, day, seconds]);
export const addExtra = (kidId, day, seconds) => q(`insert into play_time (kid_id, day, extra_sec) values ($1, $2, $3)
  on conflict (kid_id, day) do update set extra_sec = play_time.extra_sec + excluded.extra_sec`, [kidId, day, seconds]);
