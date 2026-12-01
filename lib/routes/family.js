import { q, one } from '../db.js';
import { bad, text, HttpError } from '../http.js';
import { hashPassword, hashToken, newToken, requireParent } from '../auth.js';
import { BUILTIN_TRAINS, validateTrain } from '../trains.js';
import { email, password, emailTaken } from './auth.js';

const AVATARS = ['🚂', '🚃', '🦖', '🦊', '🐻', '🐯', '🦄', '🐸', '🚀', '⚽', '🌈', '⭐'];

async function ownKid(session, kidId) {
  const kid = await one('select * from kids where id::text = $1 and family_id = $2', [String(kidId), session.familyId]);
  if (!kid) throw new HttpError(404, 'Kid not found');
  return kid;
}

export async function overview({ session }) {
  requireParent(session);
  const [family, parents, kids, trains] = await Promise.all([
    one('select id, name, use_builtin from families where id = $1', [session.familyId]),
    q('select id, name, email from parents where family_id = $1 order by created_at', [session.familyId]),
    q(`select k.id, k.name, k.avatar, k.stars, (k.ticket_hash is not null) as has_ticket,
              s.words, s.last_played
       from kids k left join lateral (
         select count(*)::int as words, max(created_at) as last_played from swaps where kid_id = k.id
       ) s on true
       where k.family_id = $1 order by k.created_at`, [session.familyId]),
    q('select id, words from trains where family_id = $1 order by created_at', [session.familyId]),
  ]);
  return { family, me: session.parentId, parents, kids, trains, builtin: BUILTIN_TRAINS, avatars: AVATARS };
}

export async function updateFamily({ session, body }) {
  requireParent(session);
  if (typeof body.useBuiltin === 'boolean')
    await q('update families set use_builtin = $1 where id = $2', [body.useBuiltin, session.familyId]);
  if (body.name !== undefined)
    await q('update families set name = $1 where id = $2', [text(body.name, { name: 'Family name' }), session.familyId]);
  return { ok: true };
}

export async function addParent({ session, body }) {
  requireParent(session);
  const hash = await hashPassword(password(body.password));
  try {
    await q('insert into parents (family_id, name, email, password_hash) values ($1, $2, $3, $4)',
      [session.familyId, text(body.name, { name: 'Name' }), email(body.email), hash]);
  } catch (err) { throw emailTaken(err); }
  return { ok: true };
}

export async function removeParent({ session, params }) {
  requireParent(session);
  if (params.id === session.parentId) throw bad('You cannot remove yourself');
  await q('delete from parents where id::text = $1 and family_id = $2', [params.id, session.familyId]);
  return { ok: true };
}

export async function addKid({ session, body }) {
  requireParent(session);
  const avatar = AVATARS.includes(body.avatar) ? body.avatar : AVATARS[0];
  const kid = await one('insert into kids (family_id, name, avatar) values ($1, $2, $3) returning id',
    [session.familyId, text(body.name, { name: 'Name', max: 30 }), avatar]);
  return { id: kid.id };
}

export async function removeKid({ session, params }) {
  requireParent(session);
  await ownKid(session, params.id);
  await q('delete from kids where id::text = $1', [params.id]);
  return { ok: true };
}

// Wipes a kid's recorded words, stars and place in the trains, keeping the kid and their login.
export async function clearProgress({ session, params }) {
  requireParent(session);
  const kid = await ownKid(session, params.id);
  await q('delete from swaps where kid_id = $1', [kid.id]);
  await q('update kids set stars = 0, next_train = null where id = $1', [kid.id]);
  return { ok: true };
}

// Makes a fresh login link for a kid. The old link stops working; devices already signed in stay signed in.
export async function newTicket({ session, params }) {
  requireParent(session);
  await ownKid(session, params.id);
  const token = newToken();
  await q('update kids set ticket_hash = $1 where id::text = $2', [hashToken(token), params.id]);
  return { token };
}

export async function addTrain({ session, body }) {
  requireParent(session);
  const count = await one('select count(*)::int as n from trains where family_id = $1', [session.familyId]);
  if (count.n >= 100) throw bad('That is a lot of trains. Remove one first.');
  const words = validateTrain(body.words);
  const train = await one('insert into trains (family_id, words, created_by) values ($1, $2, $3) returning id',
    [session.familyId, JSON.stringify(words), session.parentId]);
  return { id: train.id };
}

export async function removeTrain({ session, params }) {
  requireParent(session);
  await q('delete from trains where id::text = $1 and family_id = $2', [params.id, session.familyId]);
  return { ok: true };
}

export async function kidStats({ session, params, query }) {
  requireParent(session);
  const kid = await ownKid(session, params.id);
  let tz = query.get('tz') || 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }
  const [totals, days, letters, words] = await Promise.all([
    one(`select count(*)::int as words, count(*) filter (where completed_train)::int as trains,
                count(distinct (created_at at time zone $2)::date)::int as days, max(created_at) as last_played
         from swaps where kid_id = $1`, [kid.id, tz]),
    q(`select to_char((created_at at time zone $2)::date, 'YYYY-MM-DD') as day, count(*)::int as words,
              count(*) filter (where completed_train)::int as trains
       from swaps where kid_id = $1 group by 1 order by 1 desc limit 14`, [kid.id, tz]),
    q(`select letter, count(*)::int as times, round(avg(trace_ms))::int as avg_ms
       from swaps where kid_id = $1 group by letter order by letter`, [kid.id]),
    q(`select to_word as word, count(*)::int as times, sum(wrong_taps)::int as wrong_taps,
              count(*) filter (where hinted)::int as hints
       from swaps where kid_id = $1 group by to_word
       having sum(wrong_taps) > 0 or bool_or(hinted)
       order by sum(wrong_taps) + count(*) filter (where hinted) desc, to_word limit 12`, [kid.id]),
  ]);
  return { kid: { id: kid.id, name: kid.name, avatar: kid.avatar, stars: kid.stars }, totals, days, letters, words };
}
