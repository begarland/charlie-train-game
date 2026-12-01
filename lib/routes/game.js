import { q, one } from '../db.js';
import { bad, HttpError } from '../http.js';
import { requireSession } from '../auth.js';
import { BUILTIN_TRAINS } from '../trains.js';

// A kid's device plays as that kid. A parent can play as any kid in the family by naming one.
async function playingKid(session, kidId) {
  requireSession(session);
  const id = session.kidId || kidId;
  if (!id) throw new HttpError(400, 'Choose who is playing', 'pick_kid');
  const kid = await one('select id, name, avatar, stars, next_train from kids where id::text = $1 and family_id = $2',
    [String(id), session.familyId]);
  if (!kid) throw new HttpError(404, 'Kid not found', 'pick_kid');
  return kid;
}

export async function playlist({ session, query }) {
  const kid = await playingKid(session, query.get('kid'));
  const family = await one('select use_builtin from families where id = $1', [session.familyId]);
  const custom = (await q('select id, words from trains where family_id = $1 order by created_at', [session.familyId]))
    .map(t => ({ key: 'c:' + t.id, words: t.words }));
  const trains = [...(family.use_builtin || !custom.length ? BUILTIN_TRAINS : []), ...custom];
  return {
    kid: { id: kid.id, name: kid.name, avatar: kid.avatar, stars: kid.stars, nextTrain: kid.next_train },
    trains, canExit: !session.kidId,
  };
}

const word = v => { if (!/^[A-Z]{1,8}$/.test(v)) throw bad('Bad word'); return v; };

export async function progress({ session, body }) {
  const kid = await playingKid(session, body.kid);
  const traceMs = Number.isFinite(body.traceMs) ? Math.max(0, Math.min(600000, Math.round(body.traceMs))) : null;
  await q(`insert into swaps (kid_id, train_key, from_word, to_word, letter, wrong_taps, hinted, trace_ms, completed_train)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [kid.id, String(body.trainKey || '').slice(0, 80), word(body.from), word(body.to), word(body.letter).slice(0, 1),
     Math.max(0, Math.min(99, body.wrongTaps | 0)), !!body.hinted, traceMs, !!body.trainDone]);
  if (body.trainDone) {
    await q('update kids set stars = stars + 1, next_train = $1 where id = $2',
      [String(body.nextTrain || '').slice(0, 80) || null, kid.id]);
  }
  return { ok: true };
}
