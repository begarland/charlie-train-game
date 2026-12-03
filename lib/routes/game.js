import { q, one } from '../db.js';
import { bad, HttpError } from '../http.js';
import { requireSession } from '../auth.js';
import { familyTrains } from '../trains.js';
import { tiersFor, ENGINES } from '../engines.js';
import { fillTiers } from '../paints.js';
import { speechEnabled } from '../speech.js';
import { QUESTS, levelsOf } from '../quests.js';
import { validDay, gateFor, addPlay } from '../gate.js';
import { accessFor, allowed } from '../access.js';
import { PLANETS, FLIGHTS_TO_UNLOCK, ROCKET_MODES, ROCKET_GAMES, SHIPS, shipTiersFor, SHOP_LEVELS, SHOP_ANSWERS_TO_UNLOCK } from '../rockets.js';

const ENGINE_IDS = ENGINES.map(e => e.id);
const MODES = ['swap', 'build', 'missing', 'math', 'depot', 'yard', 'name'];

// A kid's device plays as that kid. A parent can play as any kid in the family by naming one.
async function playingKid(session, kidId) {
  requireSession(session);
  const id = session.kidId || kidId;
  if (!id) throw new HttpError(400, 'Choose who is playing', 'pick_kid');
  const kid = await one('select * from kids where id::text = $1 and family_id = $2', [String(id), session.familyId]);
  if (!kid) throw new HttpError(404, 'Kid not found', 'pick_kid');
  return kid;
}

export async function playlist({ session, query }) {
  const kid = await playingKid(session, query.get('kid'));
  const trains = await familyTrains(session.familyId);
  const practice = trains.some(t => t.key === kid.practice_train) ? kid.practice_train : null;
  const made = await one(`select count(*)::int as n from swaps where kid_id = $1 and game = 'train' and mode <> 'math'`, [kid.id]);
  return {
    kid: { id: kid.id, name: kid.name, avatar: kid.avatar, stars: kid.stars, birthday: kid.birth_month && kid.birth_day ? { month: kid.birth_month, day: kid.birth_day } : null, nextTrain: practice || kid.next_train,
           practice: !!practice, letterCase: kid.letter_case, speak: kid.speak, traceLevel: kid.trace_level, livery: kid.livery,
           math: kid.math, hints: kid.hints, explainTrain: kid.explain_train, explainRockets: kid.explain_rockets, shopTotal: kid.shop_total, shopDecimal: kid.shop_decimal, stacksStyle: kid.stacks_style, words: made.n, unlockTiers: tiersFor(kid) },
    trains, canExit: !session.kidId, cloudVoice: speechEnabled(),
    access: await accessFor(session.familyId),
    gate: await gateFor(kid, validDay(query.get('day'))),
    rockets: await rocketState(kid),
    ships: await questState(kid, 'ships'),
    trucks: await questState(kid, 'trucks'),
    planes: { ...(await questState(kid, 'planes')), stamps: (await q(`select distinct from_word from swaps where kid_id = $1 and game = 'planes' and mode = 'fly'`, [kid.id])).map(r => r.from_word.replace(/^fly /, '')) },
    cars: await questState(kid, 'cars'),
  };
}

// Where the kid is in a puzzle section: each game's level, trips finished at that level, and totals.
async function questState(kid, quest, levels = levelsOf(kid, quest)) {
  const cfg = QUESTS[quest];
  const rows = await q(`select mode, letter, count(*)::int as answers, count(*) filter (where completed_train)::int as trips
    from swaps where kid_id = $1 and game = $2 group by mode, letter`, [kid.id, quest]);
  const here = Object.fromEntries(Object.keys(cfg.games).map(g =>
    [g, rows.find(r => r.mode === g && r.letter === String(levels[g]))?.trips || 0]));
  return { level: Math.max(...Object.values(levels)), levels, here,
           voyages: rows.reduce((sum, r) => sum + r.trips, 0), answers: rows.reduce((sum, r) => sum + r.answers, 0),
           voyagesToUnlock: cfg.need, style: kid[cfg.styleColumn], styleTiers: fillTiers(kid[cfg.tiersColumn]), ...cfg.extra(kid) };
}
async function questProgress(kid, body) {
  const quest = body.game, cfg = QUESTS[quest];
  const at = Math.max(0, Math.min(cfg.levels.length - 1, (body.level ?? body.sea) | 0));
  const activity = body.activity === 'bonus' || Object.hasOwn(cfg.games, body.activity) ? body.activity : Object.keys(cfg.games)[0];
  const label = String(body.from ?? '').replace(/[^\w .,'!?-]/g, '').slice(0, 80);
  await q(`insert into swaps (kid_id, game, train_key, from_word, to_word, letter, wrong_taps, hinted, completed_train, mode)
           values ($1, $2, $3, $4, '', $5, $6, $7, $8, $9)`,
    [kid.id, quest, `${quest}:${activity}`, label, String(at), Math.max(0, Math.min(99, body.wrongTaps | 0)), !!body.heard, !!body.landed, activity]);
  const levels = levelsOf(kid, quest);
  // Enough trips at this game's top level opens the next level, for this game only.
  if (body.landed && at === levels[activity] && at < cfg.levels.length - 1) {
    const state = await questState(kid, quest, levels);
    if (state.here[activity] >= cfg.need) {
      levels[activity]++;
      await q('update kids set quest_levels = $1 where id = $2', [JSON.stringify({ ...kid.quest_levels, [quest]: levels }), kid.id]);
    }
  }
  return { ok: true, [quest]: await questState(kid, quest, levels) };
}

// Where the kid is in Math Rockets: furthest planet reached, and flights made from each planet.
async function rocketState(kid, level = kid.rocket_level, shopLevel = kid.shop_level) {
  const rows = await q(`select train_key, count(*)::int as n from swaps
    where kid_id = $1 and game = 'rockets' and completed_train group by train_key`, [kid.id]);
  const flights = PLANETS.map((_, i) => rows.find(r => r.train_key === 'planet:' + i)?.n || 0);
  const answers = await one(`select count(*)::int as n from swaps where kid_id = $1 and game = 'rockets'`, [kid.id]);
  return { level: Math.min(level, PLANETS.length - 1), flights, flightsToUnlock: FLIGHTS_TO_UNLOCK, planets: PLANETS.length,
           answers: answers.n, shipTiers: shipTiersFor(kid), ship: kid.rocket_ship,
           shopLevel: Math.min(shopLevel, SHOP_LEVELS.length - 1), shopDone: await shopAnswers(kid, shopLevel), shopNeed: SHOP_ANSWERS_TO_UNLOCK };
}
// Right answers so far at one Space shop level (the level is kept in the row's "letter" column).
async function shopAnswers(kid, shopLevel) {
  const row = await one(`select count(*)::int as n from swaps where kid_id = $1 and game = 'rockets' and train_key = 'game:shop' and letter = $2`,
    [kid.id, String(shopLevel)]);
  return row.n;
}

async function rocketProgress(kid, body) {
  const planet = Math.max(0, Math.min(PLANETS.length - 1, body.planet | 0));
  const mode = ROCKET_MODES.includes(body.mode) ? body.mode : 'count';
  const sideGame = Object.hasOwn(ROCKET_GAMES, body.activity);
  const playedShop = body.activity === 'shop' ? Math.max(0, Math.min(SHOP_LEVELS.length - 1, body.shopLevel | 0)) : null;
  const short = v => String(v ?? '').replace(/[^\w +\-=<>?]/g, '').slice(0, 40);
  await q(`insert into swaps (kid_id, game, train_key, from_word, to_word, letter, wrong_taps, completed_train, mode)
           values ($1, 'rockets', $2, $3, $4, $8, $5, $6, $7)`,
    [kid.id, sideGame ? 'game:' + body.activity : 'planet:' + planet, short(body.from), short(body.to),
     Math.max(0, Math.min(99, body.wrongTaps | 0)), !sideGame && !!body.launched, mode, playedShop === null ? '' : String(playedShop)]);
  let level = kid.rocket_level, shopLevel = kid.shop_level;
  // Enough right answers at the highest shop level opens the next one.
  if (playedShop === shopLevel && shopLevel < SHOP_LEVELS.length - 1 && await shopAnswers(kid, shopLevel) >= SHOP_ANSWERS_TO_UNLOCK) {
    shopLevel++;
    await q('update kids set shop_level = $1 where id = $2', [shopLevel, kid.id]);
  }
  if (body.launched && !sideGame) {
    const state = await rocketState(kid);
    // Enough flights from the furthest planet opens the next one.
    if (planet === level && level < PLANETS.length - 1 && state.flights[planet] >= FLIGHTS_TO_UNLOCK) {
      level++;
      await q('update kids set rocket_level = $1 where id = $2', [level, kid.id]);
    }
  }
  return { ok: true, rockets: await rocketState(kid, level, shopLevel) };
}

// Picks a train worth revisiting: one whose words recently needed hints or wrong taps,
// or that uses the letters this kid traces slowest.
async function practicePick(kid, trains, justDone) {
  const weakWords = new Set((await q(`select distinct to_word from swaps where kid_id = $1 and game = 'train' and mode <> 'math' and (wrong_taps > 0 or hinted)
    and created_at > now() - interval '30 days'`, [kid.id])).map(r => r.to_word));
  const slowLetters = (await q(`select letter from swaps where kid_id = $1 and game = 'train' and length(letter) = 1 and trace_ms is not null
    group by letter having count(*) >= 2 order by avg(trace_ms) desc limit 3`, [kid.id])).map(r => r.letter);
  let best = null, bestScore = 0;
  for (const t of trains) {
    if (t.key === justDone) continue;
    const targets = t.words.slice(1).map(w => w[0]);
    const score = targets.filter(w => weakWords.has(w)).length * 2
      + targets.filter(w => slowLetters.some(l => w.includes(l))).length;
    if (score > bestScore) { best = t.key; bestScore = score; }
  }
  return best;
}

const words = v => { if (typeof v !== 'string' || !/^[A-Z ]{1,40}$/.test(v)) throw bad('Bad word'); return v; };

export async function progress({ session, body }) {
  const kid = await playingKid(session, body.kid);
  // A locked game saves nothing (the device already shows a lock; this is the backstop).
  if (!allowed(await accessFor(session.familyId), body.game || 'train', body.mode || 'swap')) throw new HttpError(403, 'This game is locked', 'locked');
  if (body.game === 'rockets') return rocketProgress(kid, body);
  if (Object.hasOwn(QUESTS, body.game)) return questProgress(kid, body);
  const mode = MODES.includes(body.mode) ? body.mode : 'swap';
  const letter = typeof body.letter === 'string' && /^[A-Z]{0,8}$/.test(body.letter) ? body.letter : '';
  const traceMs = Number.isFinite(body.traceMs) ? Math.max(0, Math.min(600000, Math.round(body.traceMs))) : null;
  const trainKey = String(body.trainKey || '').slice(0, 120);
  await q(`insert into swaps (kid_id, train_key, from_word, to_word, letter, wrong_taps, hinted, trace_ms, completed_train, mode)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [kid.id, trainKey, words(body.from), words(body.to), letter,
     Math.max(0, Math.min(99, body.wrongTaps | 0)), !!body.hinted, traceMs, !!body.trainDone, mode]);
  if (!body.trainDone) return { ok: true };

  // A finished train earns a star and decides what comes next. A practice train is a detour:
  // it does not move the kid's place in the regular order.
  const trains = await familyTrains(session.familyId);
  const wasPractice = kid.practice_train === trainKey;
  let next = kid.next_train;
  if (!wasPractice) {
    const at = trains.findIndex(t => t.key === trainKey);
    next = trains[(at + 1) % trains.length].key;
  }
  const stars = kid.stars + 1;
  const practice = kid.smart_practice && !wasPractice && stars % 3 === 0 ? await practicePick(kid, trains, trainKey) : null;
  await q('update kids set stars = $1, next_train = $2, practice_train = $3 where id = $4', [stars, next, practice, kid.id]);
  return { ok: true, stars, nextTrain: practice || next };
}

// The playing device checks in every half minute: add the play time and send back the gate.
export async function playtime({ session, body }) {
  const kid = await playingKid(session, body.kid);
  const day = validDay(body.day), seconds = Math.max(0, Math.min(90, body.seconds | 0));
  if (seconds) await addPlay(kid.id, day, seconds);
  return { gate: await gateFor(kid, day) };
}

// The kid's chosen engine and car colours.
export async function style({ session, body }) {
  const kid = await playingKid(session, body.kid);
  if (body.ship !== undefined) {
    if (!SHIPS.some(s => s.id === body.ship)) throw bad('Unknown rocket');
    await q('update kids set rocket_ship = $1 where id = $2', [body.ship, kid.id]);
    return picked(kid, 'rockets', body.ship);
  }
  for (const [name, quest] of Object.entries(QUESTS)) {   // a boat, truck, plane or car
    const choice = body[quest.styleColumn];
    if (choice === undefined) continue;
    if (!quest.styles.some(x => x.id === choice)) throw bad('Unknown choice');
    await q(`update kids set ${quest.styleColumn} = $1 where id = $2`, [choice, kid.id]);
    return picked(kid, name, choice);
  }
  if (!ENGINE_IDS.includes(body.livery)) throw bad('Unknown engine');
  await q('update kids set livery = $1 where id = $2', [body.livery, kid.id]);
  return picked(kid, 'train', body.livery);
}
// Keep a note of each pick, so the admin page can show which looks are popular over time.
async function picked(kid, world, look) {
  await q('insert into look_picks (kid_id, world, look) values ($1, $2, $3)', [kid.id, world, look]).catch(() => {});
  return { ok: true };
}

// A device says what it is (see public/shared/device.js). Kept per device for the admin page.
export async function device({ session, body }) {
  requireSession(session);
  const id = String(body.id || '');
  if (!/^[0-9a-f-]{20,40}$/i.test(id)) throw bad('Bad device');
  const word = (v, max = 24) => typeof v === 'string' ? v.replace(/[^\w .-]/g, '').slice(0, max) : null;
  const size = v => Number.isFinite(v) && v > 0 && v < 20000 ? Math.round(v) : null;
  await q(`insert into devices (id, family_id, role, kind, os, browser, browser_version, lang, version, screen_w, screen_h, view_w, view_h, dpr, standalone, touch)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           on conflict (id) do update set family_id = excluded.family_id, role = excluded.role, kind = excluded.kind, os = excluded.os, browser = excluded.browser,
             browser_version = excluded.browser_version, lang = excluded.lang, version = excluded.version, screen_w = excluded.screen_w, screen_h = excluded.screen_h,
             view_w = excluded.view_w, view_h = excluded.view_h, dpr = excluded.dpr, standalone = excluded.standalone, touch = excluded.touch,
             last_seen = now(), visits = devices.visits + 1`,
    [id, session.familyId, session.kidId ? 'kid' : 'parent', word(body.kind), word(body.os), word(body.browser), word(body.browserVersion, 8), word(body.lang, 12), word(body.version, 12),
     size(body.screenW), size(body.screenH), size(body.viewW), size(body.viewH), Number.isFinite(body.dpr) ? Math.max(.5, Math.min(8, body.dpr)) : null, !!body.standalone, !!body.touch]);
  return { ok: true };
}
