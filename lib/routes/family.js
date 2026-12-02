import crypto from 'node:crypto';
import { q, one } from '../db.js';
import { bad, text, HttpError } from '../http.js';
import { hashPassword, hashToken, newToken, requireParent, isAdmin } from '../auth.js';
import { BUILTIN_TRAINS, validateTrain } from '../trains.js';
import { emailEnabled } from '../email.js';
import { accessFor, CATALOG, ALL_GAMES } from '../access.js';
import { limit, note, clientIp } from '../limits.js';
import { ENGINES, DEFAULT_TIERS } from '../engines.js';
import { PLANETS, SHIPS, DEFAULT_SHIP_TIERS, ROCKET_GAMES, SHOP_LEVELS } from '../rockets.js';
import { SEAS, SHIP_GAMES } from '../ships.js';
import { SITES, TRUCK_GAMES } from '../trucks.js';
import { SKIES, PLANE_GAMES } from '../planes.js';
import { ROADS, CAR_GAMES } from '../cars.js';
import { QUESTS, levelsOf, BOATS, RIGS, JETS, AUTOS } from '../quests.js';
import { UNLOCK_STEPS, fillTiers } from '../paints.js';
import { evidence, gradesFrom, ageOn, usualGrade, daysToBirthday, GRADE_NAMES, NEED } from '../grades.js';
import { validDay, addExtra } from '../gate.js';
import { email, password, emailTaken } from './auth.js';
import { claimFallback } from './billing.js';
import { getOffers, shopStatus } from '../shop.js';

const AVATARS = ['🚂', '🚃', '🦖', '🦊', '🐻', '🐯', '🦄', '🐸', '🚀', '⚽', '🌈', '⭐'];
// Per-kid settings a parent can change, with their allowed values.
const KID_SETTINGS = {
  letterCase: ['letter_case', ['upper', 'lower', 'both']],
  speak: ['speak', ['names', 'sounds', 'both']],
  traceLevel: ['trace_level', ['easy', 'medium', 'strict', 'auto']],
  math: ['math', ['off', '2', '3', '4', '5']],
  hints: ['hints', ['adaptive', 'quick']],
};

async function ownKid(session, kidId) {
  const kid = await one('select * from kids where id::text = $1 and family_id = $2', [String(kidId), session.familyId]);
  if (!kid) throw new HttpError(404, 'Kid not found');
  return kid;
}

export async function overview({ session, query }) {
  requireParent(session);
  const day = validDay(query.get('day'));
  const [family, parents, kids, trains] = await Promise.all([
    one('select id, name, use_builtin from families where id = $1', [session.familyId]),
    q('select id, name, email, weekly_email from parents where family_id = $1 order by created_at', [session.familyId]),
    q(`select k.id, k.name, k.avatar, k.stars, (k.ticket_hash is not null) as has_ticket,
              k.letter_case, k.speak, k.trace_level, k.smart_practice, k.math, k.hints, k.unlock_tiers, k.rocket_level, k.rocket_tiers, k.boat_tiers, k.truck_tiers, k.plane_tiers, k.car_tiers, k.plane_level, k.car_level, k.shop_level, k.shop_total, k.shop_decimal, k.stacks_style, k.birth_month, k.birth_day, k.birth_year, k.ship_level, k.ship_read, k.explain_train, k.explain_rockets, k.explain_trucks, k.truck_level, k.quest_levels, k.time_limit_min, k.play_from, k.play_until,
              coalesce(t.seconds, 0) as played_sec, coalesce(t.extra_sec, 0) as extra_sec, s.ship_answers, s.ship_voyages, s.truck_answers, s.truck_jobs, s.plane_answers, s.plane_flights, s.car_answers, s.car_drives, s.words, s.last_played, s.rocket_answers, s.rocket_flights
       from kids k left join lateral (
         select count(*) filter (where game = 'train' and mode <> 'math')::int as words, max(created_at) as last_played,
                count(*) filter (where game = 'rockets')::int as rocket_answers,
                count(*) filter (where game = 'rockets' and completed_train)::int as rocket_flights,
                count(*) filter (where game = 'ships')::int as ship_answers,
                count(*) filter (where game = 'ships' and completed_train)::int as ship_voyages,
                count(*) filter (where game = 'trucks')::int as truck_answers,
                count(*) filter (where game = 'trucks' and completed_train)::int as truck_jobs,
                count(*) filter (where game = 'planes')::int as plane_answers, count(*) filter (where game = 'planes' and completed_train)::int as plane_flights,
                count(*) filter (where game = 'cars')::int as car_answers, count(*) filter (where game = 'cars' and completed_train)::int as car_drives
         from swaps where kid_id = k.id
       ) s on true
       left join play_time t on t.kid_id = k.id and t.day = $2
       where k.family_id = $1 order by k.created_at`, [session.familyId, day]),
    q('select id, kind, words, shared from trains where family_id = $1 order by created_at', [session.familyId]),
  ]);
  // Each puzzle game's own level, worked out per kid.
  for (const k of kids) k.quest_levels = { ships: levelsOf(k, 'ships'), trucks: levelsOf(k, 'trucks'), planes: levelsOf(k, 'planes'), cars: levelsOf(k, 'cars') };
  // Today's note for each kid, by the parent's own calendar day.
  let tz = query.get('tz') || 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }
  // Age and how far off the next birthday is, for kids whose birthday a parent gave.
  for (const k of kids) { k.age = ageOn(k, new Date(day + 'T00:00:00Z')); k.birthday_in = daysToBirthday(k, day); }
  await Promise.all(kids.map(async k => { k.today = await kidDigest(k, `(created_at at time zone $2)::date = $3::date`, [tz, day]); }));
  // A parent's own unlock numbers, topped up to cover looks added since they were saved.
  for (const k of kids) for (const col of ['unlock_tiers', 'rocket_tiers', 'boat_tiers', 'truck_tiers', 'plane_tiers', 'car_tiers']) if (k[col]) k[col] = fillTiers(k[col]);
  const started = await one(`select (select count(*) from sessions where family_id = $1 and kid_id is not null and expires_at > now())::int as kid_devices,
      (select count(*) from devices where family_id = $1 and role = 'kid' and standalone)::int as on_home_screen`, [session.familyId]);
  const upgrade = await q(`select key, value from site_settings where key in ('upgrade_url', 'upgrade_text', 'manage_url')`);
  const setting = key => upgrade.find(r => r.key === key)?.value || null;
  const base = await accessFor(session.familyId);   // first: it may lock a family whose paid time has run out
  const [paid, offers] = await Promise.all([one('select full_via, pay_kind, paid_until from families where id = $1', [session.familyId]), getOffers()]);
  const shop = shopStatus(), canPay = !!(shop.domain && shop.storefront && offers.length);
  const access = { ...base, catalog: CATALOG, total: ALL_GAMES.length,
    upgradeUrl: setting('upgrade_url'), upgradeText: setting('upgrade_text'),
    // Paying in the shop: the offers to pick from, and for a family that pays, how and until when, with a way to cancel.
    offers: canPay ? offers.map((o, i) => ({ i, label: o.label })) : [],
    paid: paid.full_via === 'shop' && paid.pay_kind ? { kind: paid.pay_kind, until: paid.paid_until,
      manageUrl: setting('manage_url') || (shop.domain ? `https://${shop.domain}/account` : null) } : null };
  return { family, me: session.parentId, isAdmin: await isAdmin(session), access, started, parents, kids, trains, builtin: BUILTIN_TRAINS, avatars: AVATARS, emailEnabled: emailEnabled(),
           engines: ENGINES, defaultTiers: DEFAULT_TIERS, planets: PLANETS,
           ships: SHIPS, defaultShipTiers: DEFAULT_SHIP_TIERS, boats: BOATS, rigs: RIGS, jets: JETS, autos: AUTOS, skies: SKIES, roads: ROADS, planeGames: PLANE_GAMES, carGames: CAR_GAMES, shopLevels: SHOP_LEVELS, seas: SEAS, sites: SITES, shipGames: SHIP_GAMES, truckGames: TRUCK_GAMES };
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

// A single-use code another family can sign up with. Good for 30 days.
export async function addInvite({ session }) {
  requireParent(session);
  const open = await one(`select count(*)::int as n from invites where family_id = $1 and used_at is null
                          and created_at > now() - interval '30 days'`, [session.familyId]);
  if (open.n >= 20) throw bad('You already have 20 unused invites');
  const code = [...crypto.randomBytes(8)].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  await q('insert into invites (code, family_id) values ($1, $2)', [code, session.familyId]);
  return { code };
}

export async function addKid({ session, body }) {
  requireParent(session);
  const avatar = AVATARS.includes(body.avatar) ? body.avatar : AVATARS[0];
  const kid = await one('insert into kids (family_id, name, avatar) values ($1, $2, $3) returning id',
    [session.familyId, text(body.name, { name: 'Name', max: 30 }), avatar]);
  return { id: kid.id };
}

export async function updateKid({ session, params, body }) {
  requireParent(session);
  const kid = await ownKid(session, params.id);
  for (const [field, [column, allowed]] of Object.entries(KID_SETTINGS)) {
    if (body[field] === undefined) continue;
    if (!allowed.includes(body[field])) throw bad(`Unknown choice for ${field}`);
    await q(`update kids set ${column} = $1 where id = $2`, [body[field], kid.id]);
  }
  // What each engine or rocket after the first costs. null goes back to the defaults.
  for (const [field, column, count] of [['unlockTiers', 'unlock_tiers', UNLOCK_STEPS.length], ['rocketTiers', 'rocket_tiers', UNLOCK_STEPS.length], ['boatTiers', 'boat_tiers', UNLOCK_STEPS.length], ['truckTiers', 'truck_tiers', UNLOCK_STEPS.length], ['planeTiers', 'plane_tiers', UNLOCK_STEPS.length], ['carTiers', 'car_tiers', UNLOCK_STEPS.length]]) {
    const tiers = body[field];
    if (tiers === undefined) continue;
    if (tiers !== null) {
      const ok = Array.isArray(tiers) && tiers.length === count
        && tiers.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 10000 && (i === 0 || n >= tiers[i - 1]));
      if (!ok) throw bad('Each one needs a whole number, at least as big as the one before');
    }
    await q(`update kids set ${column} = $1 where id = $2`, [tiers === null ? null : JSON.stringify(tiers), kid.id]);
  }
  // "Set every game to": the section's starting level, wiping the levels each game had earned.
  for (const [field, quest] of [['shipLevel', 'ships'], ['truckLevel', 'trucks'], ['planeLevel', 'planes'], ['carLevel', 'cars']]) {
    if (body[field] === undefined) continue;
    const cfg = QUESTS[quest];
    if (!Number.isInteger(body[field]) || body[field] < 0 || body[field] >= cfg.levels.length) throw bad('Unknown level');
    const rest = { ...kid.quest_levels }; delete rest[quest];
    await q(`update kids set ${cfg.column} = $1, quest_levels = $2 where id = $3`, [body[field], JSON.stringify(rest), kid.id]);
    kid[cfg.column] = body[field]; kid.quest_levels = rest;
  }
  // One game's level on its own: { quest: 'ships', game: 'orders', level: 2 }
  if (body.questLevel !== undefined) {
    const { quest, game, level } = body.questLevel || {}, cfg = QUESTS[quest];
    if (!cfg || !Object.hasOwn(cfg.games, game) || !Number.isInteger(level) || level < 0 || level >= cfg.levels.length) throw bad('Unknown game or level');
    const levels = { ...levelsOf(kid, quest), [game]: level };
    await q('update kids set quest_levels = $1 where id = $2', [JSON.stringify({ ...kid.quest_levels, [quest]: levels }), kid.id]);
  }
  if (body.shipRead !== undefined) {
    if (!['tap', 'always'].includes(body.shipRead)) throw bad('Unknown choice for reading aloud');
    await q('update kids set ship_read = $1 where id = $2', [body.shipRead, kid.id]);
  }
  if (body.shopLevel !== undefined) {
    if (!Number.isInteger(body.shopLevel) || body.shopLevel < 0 || body.shopLevel >= SHOP_LEVELS.length) throw bad('Unknown shop level');
    await q('update kids set shop_level = $1 where id = $2', [body.shopLevel, kid.id]);
  }
  // The time gate. null switches each part off.
  if (body.timeLimit !== undefined) {
    const v = body.timeLimit;
    if (v !== null && (!Number.isInteger(v) || v < 5 || v > 600)) throw bad('The daily limit must be between 5 and 600 minutes');
    await q('update kids set time_limit_min = $1 where id = $2', [v, kid.id]);
  }
  for (const [field, column] of [['playFrom', 'play_from'], ['playUntil', 'play_until']]) {
    const v = body[field];
    if (v === undefined) continue;
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 1439)) throw bad('That time does not look right');
    await q(`update kids set ${column} = $1 where id = $2`, [v, kid.id]);
  }
  if (body.shopTotal !== undefined) {
    if (!['auto', 'show', 'hide'].includes(body.shopTotal)) throw bad('Unknown choice');
    await q('update kids set shop_total = $1 where id = $2', [body.shopTotal, kid.id]);
  }
  // Birthday is optional: null clears it; the year is optional too (without it there is no age, only the day).
  if (body.birthday !== undefined) {
    const d = body.birthday;
    if (d === null) await q('update kids set birth_month = null, birth_day = null, birth_year = null where id = $1', [kid.id]);
    else {
      const year = d.year == null || d.year === '' ? null : Number(d.year), now = new Date().getUTCFullYear();
      const real = Number.isInteger(d.month) && Number.isInteger(d.day) && d.month >= 1 && d.month <= 12 && d.day >= 1 && d.day <= new Date(Date.UTC(2024, d.month, 0)).getUTCDate();
      if (!real || (year !== null && !(Number.isInteger(year) && year >= now - 18 && year <= now))) throw bad('That birthday does not look right');
      await q('update kids set birth_month = $2, birth_day = $3, birth_year = $4 where id = $1', [kid.id, d.month, d.day, year]);
    }
  }
  if (body.stacksStyle !== undefined) {
    if (!['auto', 'hands', 'mixed', 'sums'].includes(body.stacksStyle)) throw bad('Unknown choice');
    await q('update kids set stacks_style = $1 where id = $2', [body.stacksStyle, kid.id]);
  }
  if (body.shopDecimal !== undefined) {
    if (!['auto', 'always'].includes(body.shopDecimal)) throw bad('Unknown choice');
    await q('update kids set shop_decimal = $1 where id = $2', [body.shopDecimal, kid.id]);
  }
  if (body.rocketLevel !== undefined) {
    if (!Number.isInteger(body.rocketLevel) || body.rocketLevel < 0 || body.rocketLevel >= PLANETS.length) throw bad('Unknown planet');
    await q('update kids set rocket_level = $1 where id = $2', [body.rocketLevel, kid.id]);
  }
  // Whether each game explains the answer after a right one ("That's right! 3 and 4 make 7.").
  for (const [field, column] of [['explainTrain', 'explain_train'], ['explainRockets', 'explain_rockets'], ['explainTrucks', 'explain_trucks']]) {
    if (typeof body[field] === 'boolean') await q(`update kids set ${column} = $1 where id = $2`, [body[field], kid.id]);
  }
  if (typeof body.smartPractice === 'boolean')
    await q('update kids set smart_practice = $1, practice_train = null where id = $2', [body.smartPractice, kid.id]);
  return { ok: true };
}

export async function removeKid({ session, params }) {
  requireParent(session);
  await ownKid(session, params.id);
  await q('delete from kids where id::text = $1', [params.id]);
  return { ok: true };
}

// A parent gives a kid some extra minutes for today, on top of the daily limit.
export async function moreTime({ session, params, body }) {
  requireParent(session);
  const kid = await ownKid(session, params.id);
  const minutes = Number.isInteger(body.minutes) ? Math.max(1, Math.min(180, body.minutes)) : 10;
  await addExtra(kid.id, validDay(body.day), minutes * 60);
  return { ok: true };
}

// Wipes a kid's recorded words, stars and place in the trains, keeping the kid and their login.
export async function clearProgress({ session, params }) {
  requireParent(session);
  const kid = await ownKid(session, params.id);
  await q('delete from swaps where kid_id = $1', [kid.id]);
  await q(`update kids set stars = 0, next_train = null, practice_train = null, livery = 'red', rocket_level = 0, shop_level = 0, ship_level = 0, truck_level = 0, plane_level = 0, car_level = 0, quest_levels = '{}', rocket_ship = 'classic' where id = $1`, [kid.id]);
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

async function roomForTrain(session) {
  const count = await one('select count(*)::int as n from trains where family_id = $1', [session.familyId]);
  if (count.n >= 100) throw bad('That is a lot of trains. Remove one first.');
}

export async function addTrain({ session, body }) {
  requireParent(session);
  await roomForTrain(session);
  const kind = body.kind || 'word';
  const words = validateTrain(kind, body.words);
  const train = await one('insert into trains (family_id, kind, words, created_by) values ($1, $2, $3, $4) returning id',
    [session.familyId, kind, JSON.stringify(words), session.parentId]);
  return { id: train.id };
}

export async function updateTrain({ session, params, body }) {
  requireParent(session);
  if (typeof body.shared === 'boolean')
    await q('update trains set shared = $1 where id::text = $2 and family_id = $3', [body.shared, params.id, session.familyId]);
  return { ok: true };
}

export async function removeTrain({ session, params }) {
  requireParent(session);
  await q('delete from trains where id::text = $1 and family_id = $2', [params.id, session.familyId]);
  return { ok: true };
}

// Trains other families chose to share, minus ones this family already copied. No family names are shown.
export async function sharedTrains({ session }) {
  requireParent(session);
  const trains = await q(`select t.id, t.kind, t.words from trains t
    where t.shared and t.family_id <> $1
      and not exists (select 1 from trains c where c.family_id = $1 and c.copied_from = t.id)
    order by t.created_at desc limit 60`, [session.familyId]);
  return { trains };
}

export async function copyTrain({ session, params }) {
  requireParent(session);
  await roomForTrain(session);
  const copy = await one(`insert into trains (family_id, kind, words, created_by, copied_from)
    select $1, kind, words, $2, id from trains where id::text = $3 and shared and family_id <> $1 returning id`,
    [session.familyId, session.parentId, params.id]);
  if (!copy) throw new HttpError(404, 'That train is no longer shared');
  return { id: copy.id };
}

export async function kidStats({ session, params, query }) {
  requireParent(session);
  const kid = await ownKid(session, params.id);
  let tz = query.get('tz') || 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }
  const [rocketTotals, rocketSkills] = await Promise.all([
    one(`select count(*)::int as answered, count(*) filter (where wrong_taps = 0)::int as first_try,
                count(*) filter (where completed_train)::int as flights
         from swaps where kid_id = $1 and game = 'rockets'`, [kid.id]),
    q(`select train_key, count(*)::int as answered, count(*) filter (where wrong_taps = 0)::int as first_try
       from swaps where kid_id = $1 and game = 'rockets' group by train_key order by train_key`, [kid.id]),
  ]);
  const rockets = { ...rocketTotals, planet: PLANETS[Math.min(kid.rocket_level, PLANETS.length - 1)].name,
    planets: rocketSkills.filter(r => r.train_key.startsWith('planet:'))
      .map(r => ({ ...PLANETS[Number(r.train_key.split(':')[1])] || { name: '?', skill: '' }, answered: r.answered, first_try: r.first_try })),
    games: rocketSkills.filter(r => r.train_key.startsWith('game:'))
      .map(r => ({ name: ROCKET_GAMES[r.train_key.split(':')[1]] || r.train_key, answered: r.answered, first_try: r.first_try })) };
  // Puzzle sections share one shape of stats: totals, and a row per game.
  const questStats = async (game, names, levels) => {
    const own = levelsOf(kid, game);
    const [totals, games] = await Promise.all([
      one(`select count(*)::int as answered, count(*) filter (where wrong_taps = 0)::int as first_try,
                  count(*) filter (where completed_train)::int as voyages, count(*) filter (where hinted)::int as heard
           from swaps where kid_id = $1 and game = $2`, [kid.id, game]),
      q(`select mode, count(*)::int as answered, count(*) filter (where wrong_taps = 0)::int as first_try,
                count(*) filter (where hinted)::int as heard
         from swaps where kid_id = $1 and game = $2 group by mode order by count(*) desc`, [kid.id, game]),
    ]);
    return { ...totals, level: levels[Math.max(...Object.values(own))].name,
      games: games.map(g => ({ name: g.mode === 'bonus' ? 'Bonus rounds' : names[g.mode] || g.mode, level: g.mode === 'bonus' ? '–' : levels[own[g.mode] ?? 0].name, answered: g.answered, first_try: g.first_try, heard: g.heard })) };
  };
  const ships = await questStats('ships', SHIP_GAMES, SEAS);
  ships.sea = ships.level;
  const trucks = await questStats('trucks', TRUCK_GAMES, SITES);
  const planes = await questStats('planes', PLANE_GAMES, SKIES), cars = await questStats('cars', CAR_GAMES, ROADS);
  const [totals, days, letters, words, modes] = await Promise.all([
    one(`select count(*) filter (where mode <> 'math')::int as words, count(*) filter (where completed_train)::int as trains,
                count(*) filter (where mode <> 'math' and wrong_taps = 0 and not hinted)::int as first_try,
                count(*) filter (where mode = 'math')::int as math_asked,
                count(*) filter (where mode = 'math' and wrong_taps = 0)::int as math_first_try,
                count(distinct (created_at at time zone $2)::date)::int as days, max(created_at) as last_played
         from swaps where kid_id = $1 and game = 'train'`, [kid.id, tz]),
    q(`select to_char((created_at at time zone $2)::date, 'YYYY-MM-DD') as day, count(*) filter (where mode <> 'math')::int as words,
              count(*) filter (where completed_train)::int as trains
       from swaps where kid_id = $1 and game = 'train' group by 1 order by 1 desc limit 14`, [kid.id, tz]),
    q(`select letter, count(*)::int as times, round(avg(trace_ms))::int as avg_ms
       from swaps where kid_id = $1 and game = 'train' and length(letter) between 1 and 2 group by letter order by letter`, [kid.id]),
    q(`select to_word as word, count(*)::int as times, sum(wrong_taps)::int as wrong_taps,
              count(*) filter (where hinted)::int as hints
       from swaps where kid_id = $1 and game = 'train' and mode <> 'math' group by to_word
       having sum(wrong_taps) > 0 or bool_or(hinted)
       order by sum(wrong_taps) + count(*) filter (where hinted) desc, to_word limit 12`, [kid.id]),
    q(`select mode, count(*)::int as words, count(*) filter (where wrong_taps = 0 and not hinted)::int as first_try
       from swaps where kid_id = $1 and game = 'train' group by mode order by count(*) desc`, [kid.id]),
  ]);
  const age = ageOn(kid), usual = usualGrade(age);
  const level = { ...gradesFrom(await evidence([kid.id])), age, usual: usual == null ? null : (GRADE_NAMES[usual] || `${usual}th grade`), usualGrade: usual, need: NEED };
  return { kid: { id: kid.id, name: kid.name, avatar: kid.avatar, stars: kid.stars }, level, totals, days, letters, words, modes, rockets, ships, trucks, planes, cars,
           trends: await kidTrends(kid, tz) };
}

// How a kid is changing over time: accuracy by week, answers and minutes by day, tracing speed, and each skill now against before.
const FIRST_TRY = `wrong_taps = 0 and (game <> 'train' or not hinted)`;
const TRAIN_MODES = { swap: 'Swap a car', build: 'Build it', missing: 'Missing car', math: 'Bonus rounds', depot: 'Train depot', yard: 'Train yard', name: 'My name' };
function skillName(game, skill) {
  if (skill === 'bonus') return 'Bonus rounds';
  if (game === 'train') return TRAIN_MODES[skill] || skill;
  if (game === 'ships') return SHIP_GAMES[skill] || skill;
  if (game === 'trucks') return TRUCK_GAMES[skill] || skill;
  if (game === 'planes') return PLANE_GAMES[skill] || skill;
  if (game === 'cars') return CAR_GAMES[skill] || skill;
  const [kind, id] = skill.split(':');
  if (kind === 'planet') { const p = PLANETS[Number(id)]; return p ? `${p.name}: ${p.skill}` : skill; }
  return ROCKET_GAMES[id] || skill;
}
async function kidTrends(kid, tz) {
  const [weeks, days, minutes, skills, tracing] = await Promise.all([
    q(`select to_char(date_trunc('week', created_at at time zone $2), 'YYYY-MM-DD') as week, game,
              count(*)::int as answered, count(*) filter (where ${FIRST_TRY})::int as first_try
       from swaps where kid_id = $1 and created_at > now() - interval '85 days' group by 1, 2 order by 1`, [kid.id, tz]),
    q(`select to_char((created_at at time zone $2)::date, 'YYYY-MM-DD') as day, game,
              count(*)::int as answered, count(*) filter (where ${FIRST_TRY})::int as first_try
       from swaps where kid_id = $1 and created_at > now() - interval '31 days' group by 1, 2 order by 1`, [kid.id, tz]),
    q(`select to_char(day, 'YYYY-MM-DD') as day, seconds from play_time where kid_id = $1 and day > current_date - 31 order by 1`, [kid.id]),
    q(`select game, case when game = 'rockets' then train_key else mode end as skill,
              count(*) filter (where created_at > now() - interval '14 days')::int as now_n,
              count(*) filter (where created_at > now() - interval '14 days' and ${FIRST_TRY})::int as now_right,
              count(*) filter (where created_at <= now() - interval '14 days')::int as before_n,
              count(*) filter (where created_at <= now() - interval '14 days' and ${FIRST_TRY})::int as before_right
       from swaps where kid_id = $1 group by 1, 2`, [kid.id]),
    q(`select to_char(date_trunc('week', created_at at time zone $2), 'YYYY-MM-DD') as week, round(avg(trace_ms))::int as avg_ms, count(*)::int as letters
       from swaps where kid_id = $1 and game = 'train' and trace_ms > 0 and created_at > now() - interval '85 days' group by 1 order by 1`, [kid.id, tz]),
  ]);
  return { weeks, days, minutes, tracing, skills: skills.map(r => ({ ...r, name: skillName(r.game, r.skill) })) };
}

// A family on the limited plan types in a full-access code (from a purchase, or from a friend) to unlock everything.
export async function redeem({ req, session, body }) {
  requireParent(session);
  const ip = clientIp(req);
  await limit(`redeem:${ip}`, 10, 15);
  const code = String(body.code || '').trim().toUpperCase().slice(0, 16);
  if ((await accessFor(session.familyId)).plan === 'full') return { ok: true, already: true };
  const hit = await one(`update signup_codes set uses = uses + 1 where code = $1 and access = 'full' and active
                         and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses) returning code`, [code]);
  if (!hit) { await note(`redeem:${ip}`); throw bad('That code does not unlock more games. Check it and try again.'); }
  await q(`update families set plan = 'full', full_via = 'code', upgrade_code = $2, upgraded_at = now() where id = $1`, [session.familyId, hit.code]);
  await claimFallback(hit.code, session.familyId);
  return { ok: true };
}

// ---- the daily note: what a kid did in one stretch of time, in a sentence or two ----
// `inside` is a SQL condition on swaps.created_at that picks the stretch (today, or the last 7 days); $1 is the kid.
export async function kidDigest(kid, inside, params = []) {
  const rows = await q(`select game, case when game = 'rockets' then train_key else mode end as skill,
      count(*) filter (where ${inside})::int as now_n, count(*) filter (where ${inside} and ${FIRST_TRY})::int as now_right,
      count(*) filter (where not (${inside}))::int as before_n, count(*) filter (where not (${inside}) and ${FIRST_TRY})::int as before_right
    from swaps where kid_id = $1 group by 1, 2`, [kid.id, ...params]);
  const sum = (key, keep = () => true) => rows.filter(keep).reduce((n, r) => n + r[key], 0);
  const answers = sum('now_n'), right = sum('now_right');
  // Skills that went up by at least 10 points, with enough answers on both sides to mean something.
  const better = rows.filter(r => r.skill !== 'bonus' && r.skill !== 'math' && r.now_n >= 4 && r.before_n >= 5
      && r.now_right / r.now_n - r.before_right / r.before_n >= .1)
    .sort((x, y) => (y.now_right / y.now_n - y.before_right / y.before_n) - (x.now_right / x.now_n - x.before_right / x.before_n))
    .slice(0, 2).map(r => skillName(r.game, r.skill).split(': ').pop().replace(/^./, c => c.toLowerCase()));   // a planet is named by its skill: "counting to 10"
  // Looks earned: the count in that world crossed an unlock number during the stretch.
  const worlds = [['train', ENGINES, fillTiers(kid.unlock_tiers), r => r.game === 'train' && r.skill !== 'math'], ['rockets', SHIPS, fillTiers(kid.rocket_tiers), r => r.game === 'rockets'],
    ['ships', BOATS, fillTiers(kid.boat_tiers), r => r.game === 'ships'], ['trucks', RIGS, fillTiers(kid.truck_tiers), r => r.game === 'trucks'],
    ['planes', JETS, fillTiers(kid.plane_tiers), r => r.game === 'planes'], ['cars', AUTOS, fillTiers(kid.car_tiers), r => r.game === 'cars']];
  const earned = worlds.flatMap(([, list, tiers, mine]) => { const was = sum('before_n', mine), is = was + sum('now_n', mine);
    return tiers.map((t, i) => was < t && t <= is ? list[i + 1].name : null).filter(Boolean); });
  return { answers, right, better, earned, worlds: worlds.map(([w, , , mine]) => [w, sum('now_n', mine)]).filter(([, n]) => n).map(([w]) => w) };
}
