// The admin page: numbers across every family, for the people who run the site. Read-only.
// It shows family names and counts, never emails, passwords or login links.
import { q, one } from '../db.js';
import crypto from 'node:crypto';
import { requireAdmin } from '../auth.js';
import { evidence, gradesFrom, ageOn, GRADE_NAMES } from '../grades.js';
import { bad, text, HttpError } from '../http.js';
import { SCHEMA_VERSION } from '../schema.js';
import { PLANETS, ROCKET_GAMES } from '../rockets.js';
import { SHIP_GAMES } from '../ships.js';
import { TRUCK_GAMES } from '../trucks.js';
import { PLANE_GAMES } from '../planes.js';
import { CAR_GAMES } from '../cars.js';
import { ENGINES } from '../engines.js';
import { SHIPS } from '../rockets.js';
import { BOATS, RIGS, JETS, AUTOS } from '../quests.js';
import { emailEnabled, sendEmail, siteUrl as site } from '../email.js';
import { CATALOG, ALL_GAMES, DEFAULT_FREE, cleanGames, lapseAll } from '../access.js';
import { getOffers, parseOffers, offersText, shopStatus } from '../shop.js';
import { siteUrl } from '../email.js';

const FIRST_TRY = `wrong_taps = 0 and (game <> 'train' or not hinted)`;
const TRAIN_MODES = { swap: 'Swap a car', build: 'Build it', missing: 'Missing car', math: 'Bonus rounds', depot: 'Train depot', yard: 'Train yard', name: 'My name' };
function modeName(game, skill) {
  if (skill === 'bonus') return 'Bonus rounds';
  if (game === 'train') return TRAIN_MODES[skill] || skill;
  if (game === 'ships') return SHIP_GAMES[skill] || skill;
  if (game === 'trucks') return TRUCK_GAMES[skill] || skill;
  if (game === 'planes') return PLANE_GAMES[skill] || skill;
  if (game === 'cars') return CAR_GAMES[skill] || skill;
  const [kind, id] = skill.split(':');
  return kind === 'planet' ? 'Planet trip' : ROCKET_GAMES[id] || skill;
}
const count = async (sql, params) => (await one(`select count(*)::int as n from ${sql}`, params)).n;

export async function stats({ session, query }) {
  await requireAdmin(session);
  await lapseAll();
  let tz = query.get('tz') || 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }
  const days = [30, 90, 365].includes(Number(query.get('days'))) ? Number(query.get('days')) : 30;
  const since = `now() - interval '${days} days'`;           // days is one of three fixed numbers, never user text
  const day = `(created_at at time zone $1)::date`;
  const [totals, active, signups, daily, dailyKids, minutes, games, modes, favourites, hours, accuracy, limits, limitSpread,
         sessionSpread, settings, levels, cohorts, loyalty, funnel, families, hardest, speed] = await Promise.all([
    one(`select (select count(*) from families)::int as families, (select count(*) from parents)::int as parents, (select count(*) from kids)::int as kids,
                (select count(*) from swaps)::int as answers, (select coalesce(sum(seconds), 0) from play_time)::int as seconds,
                (select count(*) from trains)::int as trains, (select count(*) from trains where shared)::int as shared_trains,
                (select count(*) from invites)::int as invites, (select count(*) from invites where used_at is not null)::int as invites_used,
                (select count(*) from sessions where kid_id is not null and expires_at > now())::int as kid_devices,
                (select count(*) from sessions where kid_id is null and expires_at > now())::int as parent_devices,
                (select count(*) from speech_clips)::int as clips, (select coalesce(sum(stars), 0) from kids)::int as stars`),
    one(`select count(distinct kid_id) filter (where ${day} = (now() at time zone $1)::date)::int as today,
                count(distinct kid_id) filter (where created_at > now() - interval '7 days')::int as week,
                count(distinct kid_id) filter (where created_at > now() - interval '30 days')::int as month,
                count(distinct kid_id) filter (where created_at > now() - interval '14 days' and created_at <= now() - interval '7 days')::int as prev_week,
                count(*) filter (where created_at > now() - interval '7 days')::int as answers_week,
                count(*) filter (where created_at > now() - interval '14 days' and created_at <= now() - interval '7 days')::int as answers_prev_week
         from swaps where created_at > now() - interval '30 days'`, [tz]),
    q(`select to_char(d, 'YYYY-MM-DD') as day, sum(f)::int as families, sum(p)::int as parents, sum(k)::int as kids from (
         select ${day} as d, 1 as f, 0 as p, 0 as k from families union all
         select ${day}, 0, 1, 0 from parents union all select ${day}, 0, 0, 1 from kids) x group by 1 order by 1`, [tz]),
    q(`select to_char(${day}, 'YYYY-MM-DD') as day, game, count(*)::int as answers, count(distinct kid_id)::int as kids
       from swaps where created_at > ${since} group by 1, 2 order by 1`, [tz]),
    q(`select to_char(${day}, 'YYYY-MM-DD') as day, count(distinct s.kid_id)::int as kids, count(distinct k.family_id)::int as families
       from swaps s join kids k on k.id = s.kid_id where s.created_at > ${since} group by 1 order by 1`.replaceAll('created_at at', 's.created_at at'), [tz]),
    q(`select to_char(day, 'YYYY-MM-DD') as day, sum(seconds)::int as seconds, count(*) filter (where seconds > 0)::int as kids, sum(extra_sec)::int as extra
       from play_time where day > current_date - ${days} group by 1 order by 1`),
    q(`select game, count(*)::int as answers, count(distinct kid_id)::int as kids, count(*) filter (where ${FIRST_TRY})::int as first_try,
              count(*) filter (where completed_train)::int as finished, count(*) filter (where hinted)::int as hinted
       from swaps where created_at > ${since} group by 1`),
    q(`select game, case when game = 'rockets' then train_key else mode end as skill, count(*)::int as answers, count(distinct kid_id)::int as kids,
              count(*) filter (where ${FIRST_TRY})::int as first_try
       from swaps where created_at > ${since} group by 1, 2`),
    q(`select game, count(*)::int as kids from (
         select distinct on (kid_id) kid_id, game from (
           select kid_id, game, count(*) as n from swaps where created_at > ${since} group by 1, 2) c order by kid_id, n desc) f group by 1`),
    q(`select extract(isodow from created_at at time zone $1)::int as dow, extract(hour from created_at at time zone $1)::int as hour, count(*)::int as answers
       from swaps where created_at > ${since} group by 1, 2`, [tz]),
    q(`select to_char(date_trunc('week', created_at at time zone $1), 'YYYY-MM-DD') as week, game, count(*)::int as answers,
              count(*) filter (where ${FIRST_TRY})::int as first_try
       from swaps where created_at > ${since} group by 1, 2 order by 1`, [tz]),
    one(`select count(*)::int as kids, count(*) filter (where time_limit_min is not null)::int as with_limit,
                count(*) filter (where play_from is not null or play_until is not null)::int as with_window,
                count(*) filter (where time_limit_min is not null and (play_from is not null or play_until is not null))::int as with_both,
                round(avg(time_limit_min))::int as avg_limit,
                (select count(*) from play_time t join kids k on k.id = t.kid_id where t.day > current_date - ${days} and k.time_limit_min is not null
                   and t.seconds >= k.time_limit_min * 60)::int as days_at_limit,
                (select count(*) from play_time t join kids k on k.id = t.kid_id where t.day > current_date - ${days} and k.time_limit_min is not null and t.seconds > 0)::int as limited_days,
                (select count(*) from play_time where day > current_date - ${days} and extra_sec > 0)::int as extra_days,
                (select coalesce(sum(extra_sec), 0) from play_time where day > current_date - ${days})::int as extra_sec
         from kids`),
    q(`select time_limit_min as minutes, count(*)::int as kids from kids where time_limit_min is not null group by 1 order by 1`),
    q(`select case when seconds < 300 then 0 when seconds < 600 then 1 when seconds < 1200 then 2 when seconds < 1800 then 3 when seconds < 3600 then 4 else 5 end as bucket,
              count(*)::int as kid_days from play_time where day > current_date - ${days} and seconds > 0 group by 1 order by 1`),
    one(`select count(*)::int as kids,
                jsonb_build_object('upper', count(*) filter (where letter_case = 'upper'), 'lower', count(*) filter (where letter_case = 'lower'), 'both', count(*) filter (where letter_case = 'both')) as letter_case,
                jsonb_build_object('names', count(*) filter (where speak = 'names'), 'sounds', count(*) filter (where speak = 'sounds'), 'both', count(*) filter (where speak = 'both')) as speak,
                jsonb_build_object('easy', count(*) filter (where trace_level = 'easy'), 'medium', count(*) filter (where trace_level = 'medium'), 'strict', count(*) filter (where trace_level = 'strict'), 'auto', count(*) filter (where trace_level = 'auto')) as trace_level,
                jsonb_build_object('off', count(*) filter (where math = 'off'), '2', count(*) filter (where math = '2'), '3', count(*) filter (where math = '3'), '4', count(*) filter (where math = '4'), '5', count(*) filter (where math = '5')) as math,
                jsonb_build_object('adaptive', count(*) filter (where hints = 'adaptive'), 'quick', count(*) filter (where hints = 'quick')) as hints,
                count(*) filter (where explain_train)::int as explain_train, count(*) filter (where explain_rockets)::int as explain_rockets,
                count(*) filter (where explain_trucks)::int as explain_trucks, count(*) filter (where unlock_tiers is not null or rocket_tiers is not null)::int as custom_tiers,
                count(*) filter (where ticket_hash is not null)::int as with_ticket
         from kids`),
    q(`select rocket_level as level, count(*)::int as kids from kids where id in (select kid_id from swaps where game = 'rockets') group by 1 order by 1`),
    // Kids grouped by the week they were added; for each later week, how many of them played.
    q(`with k as (select id, date_trunc('week', created_at at time zone $1) as cohort from kids where created_at > now() - interval '70 days'),
            a as (select distinct kid_id, date_trunc('week', created_at at time zone $1) as wk from swaps where created_at > now() - interval '77 days')
       select to_char(k.cohort, 'YYYY-MM-DD') as cohort, (select count(*) from k k2 where k2.cohort = k.cohort)::int as size,
              (extract(epoch from a.wk - k.cohort) / 604800)::int as week_no, count(distinct a.kid_id)::int as active
       from k left join a on a.kid_id = k.id and a.wk >= k.cohort group by k.cohort, 3 order by 1, 3`, [tz]),
    q(`select case when n = 1 then 0 when n <= 3 then 1 when n <= 7 then 2 when n <= 14 then 3 else 4 end as bucket, count(*)::int as kids
       from (select kid_id, count(distinct ${day}) as n from swaps where created_at > ${since} group by 1) x group by 1 order by 1`, [tz]),
    one(`select (select count(*) from families)::int as families,
                (select count(distinct family_id) from kids)::int as with_kid,
                (select count(distinct k.family_id) from kids k where exists (select 1 from swaps s where s.kid_id = k.id))::int as played,
                (select count(distinct k.family_id) from kids k where (select count(distinct created_at::date) from swaps s where s.kid_id = k.id) >= 2)::int as came_back,
                (select count(distinct k.family_id) from kids k where exists (select 1 from swaps s where s.kid_id = k.id and s.created_at > now() - interval '7 days'))::int as this_week`),
    q(`select f.id, f.plan, (f.upgraded_at is not null) as upgraded, f.full_via, f.pay_kind, f.paid_until, f.name, to_char(f.created_at at time zone $1, 'YYYY-MM-DD') as joined,
              coalesce((select c.label from signup_codes c where c.code = f.signup_code), (select 'Invited by ' || i.name from families i where i.id = f.invited_by)) as source,
              (select count(*) from parents p where p.family_id = f.id)::int as parents, count(distinct k.id)::int as kids,
              (select count(*) from trains t where t.family_id = f.id)::int as trains,
              count(s.id)::int as answers, count(distinct (s.created_at at time zone $1)::date)::int as days_played, max(s.created_at) as last_played,
              (select coalesce(sum(t.seconds), 0) from play_time t join kids k2 on k2.id = t.kid_id where k2.family_id = f.id and t.day > current_date - ${days})::int as seconds,
              (select count(*) from kids k3 where k3.family_id = f.id and (k3.time_limit_min is not null or k3.play_from is not null or k3.play_until is not null))::int as gated
       from families f left join kids k on k.family_id = f.id left join swaps s on s.kid_id = k.id and s.created_at > ${since}
       group by f.id order by count(s.id) desc, f.created_at`, [tz]),
    q(`select to_word as word, count(*)::int as times, round(100.0 * count(*) filter (where wrong_taps = 0 and not hinted) / count(*))::int as first_try_pct
       from swaps where game = 'train' and mode in ('swap', 'build', 'missing') and created_at > ${since}
       group by 1 having count(*) >= 5 order by 3, 2 desc limit 10`),
    q(`select to_char(date_trunc('week', created_at at time zone $1), 'YYYY-MM-DD') as week, round(avg(trace_ms))::int as avg_ms, count(*)::int as letters
       from swaps where game = 'train' and trace_ms > 0 and created_at > ${since} group by 1 order by 1`, [tz]),
  ]);
  const dev = `from devices where last_seen > ${since}`;
  const group = col => q(`select coalesce(${col}, 'Unknown') as label, count(*)::int as n ${dev} group by 1 order by 2 desc limit 12`);
  const [devTotals, devKind, devOs, devBrowser, devVersion, devScreens, devViews, devLang] = await Promise.all([
    one(`select count(*)::int as devices, count(*) filter (where standalone)::int as installed, count(*) filter (where role = 'kid')::int as kid,
                count(*) filter (where role = 'parent')::int as parent, count(*) filter (where touch)::int as touch,
                count(*) filter (where last_seen > now() - interval '1 day')::int as today, count(distinct family_id)::int as families ${dev}`),
    group('kind'), group('os'), group(`browser || case when browser_version <> '' then ' ' || browser_version else '' end`), group('version'),
    q(`select screen_w || ' × ' || screen_h as label, max(kind) as kind, count(*)::int as n ${dev} and screen_w is not null group by screen_w, screen_h order by 3 desc limit 12`),
    q(`select kind, screen_w as w, screen_h as h, view_w, view_h, dpr ${dev} and screen_w is not null limit 2000`),
    group('lang'),
  ]);
  // ---- parents: who they are and what they have set up. Sign-ins come from the saved logins, which last 30 days. ----
  const signedIn = `(expires_at - interval '30 days')`;
  const [parentTotals, signins, parentSteps, parentList] = await Promise.all([
    one(`select count(*)::int as parents, count(*) filter (where weekly_email)::int as weekly,
                (select count(*) from (select 1 from parents group by family_id having count(*) > 1) x)::int as two_parent_families,
                (select count(distinct parent_id) from sessions where parent_id is not null and kid_id is null and ${signedIn} > now() - interval '7 days')::int as signed_in_week,
                (select count(distinct parent_id) from sessions where parent_id is not null and kid_id is null)::int as signed_in_month,
                (select count(distinct created_by) from trains where created_by is not null)::int as made_train,
                count(*) filter (where created_at > now() - interval '7 days')::int as new_week
         from parents`),
    q(`select to_char((${signedIn} at time zone $1)::date, 'YYYY-MM-DD') as day, count(*)::int as signins, count(distinct parent_id)::int as parents
       from sessions where parent_id is not null and kid_id is null group by 1 order by 1`, [tz]),
    one(`select (select count(*) from families)::int as families,
                (select count(distinct family_id) from kids)::int as added_kid,
                (select count(distinct family_id) from kids where ticket_hash is not null)::int as login_link,
                (select count(distinct family_id) from kids where letter_case <> 'upper' or speak <> 'names' or trace_level <> 'easy' or math <> '3' or hints <> 'adaptive'
                   or not explain_train or not explain_rockets or not explain_trucks or unlock_tiers is not null or rocket_tiers is not null)::int as changed_setting,
                (select count(distinct family_id) from trains)::int as own_train,
                (select count(distinct family_id) from kids where time_limit_min is not null or play_from is not null or play_until is not null)::int as time_limit,
                (select count(*) from (select 1 from parents group by family_id having count(*) > 1) x)::int as second_parent,
                (select count(distinct family_id) from invites)::int as invited,
                (select count(distinct family_id) from devices where role = 'parent' and standalone)::int as installed`),
    q(`select p.name, f.name as family, f.plan, p.is_admin, p.weekly_email, to_char(p.created_at at time zone $1, 'YYYY-MM-DD') as joined,
              (select max(${signedIn}) from sessions x where x.parent_id = p.id and x.kid_id is null) as last_signin,
              (select count(*) from sessions x where x.parent_id = p.id and x.kid_id is null and x.expires_at > now())::int as logins,
              (select count(*) from trains t where t.created_by = p.id)::int as trains,
              (select count(*) from kids k where k.family_id = p.family_id)::int as kids,
              (select max(s.created_at) from swaps s join kids k on k.id = s.kid_id where k.family_id = p.family_id) as kids_played
       from parents p join families f on f.id = p.family_id order by 7 desc nulls last, p.created_at desc limit 500`, [tz]),
  ]);
  const parents = { totals: parentTotals, signins, steps: parentSteps, list: parentList };
  const devices = { totals: devTotals, kind: devKind, os: devOs, browser: devBrowser, version: devVersion, screens: devScreens, sizes: devViews, lang: devLang };
  // Approximate grade levels and ages across all kids (counts only; no birthdays leave the server).
  const [allKids, allEvidence] = await Promise.all([q('select id, birth_month, birth_day, birth_year from kids'), evidence()]);
  const tally = { math: {}, reading: {}, ages: {} }; let withBirthday = 0;
  for (const k of allKids) {
    const g = gradesFrom(allEvidence.filter(r => r.kid_id === k.id));
    for (const subject of ['math', 'reading']) { const name = g[subject]?.name || 'Not enough yet'; tally[subject][name] = (tally[subject][name] || 0) + 1; }
    if (k.birth_month) withBirthday++;
    const age = ageOn(k); if (age != null) tally.ages[age] = (tally.ages[age] || 0) + 1;
  }
  const gradeLevels = { ...tally, order: ['Not enough yet', ...[-1, 0, 1, 2, 3].map(n => GRADE_NAMES[n])], kids: allKids.length, withBirthday };
  // Popular looks: what each kid who has played a world drives there now, and how often each look has been picked.
  const LOOKS = [['train', 'livery', ENGINES], ['rockets', 'rocket_ship', SHIPS], ['ships', 'boat', BOATS], ['trucks', 'truck', RIGS], ['planes', 'plane', JETS], ['cars', 'car', AUTOS]];
  const pickRows = await q('select world, look, count(*)::int as n, count(distinct kid_id)::int as kids from look_picks group by 1, 2');
  const looks = await Promise.all(LOOKS.map(async ([world, column, list]) => {
    const now = await q(`select k.${column} as look, count(*)::int as n from kids k where exists (select 1 from swaps s where s.kid_id = k.id and s.game = $1) group by 1`, [world]);
    return { world, players: now.reduce((n, r) => n + r.n, 0), rows: list.map(l => ({ id: l.id, name: l.name, now: now.find(r => r.look === l.id)?.n || 0,
      picks: pickRows.find(r => r.world === world && r.look === l.id)?.n || 0 })).filter(r => r.now || r.picks) };
  }));
  return {
    gradeLevels, looks,
    devices, parents,
    days, totals, active, signups, daily, dailyKids, minutes, games, favourites, hours, accuracy, limits, limitSpread, sessionSpread, settings,
    cohorts, loyalty, funnel, families, hardest, speed,
    // Math Rockets keeps a row per planet; fold those into one "Planet trip" so each row is one game a kid can pick.
    modes: Object.values(modes.reduce((all, m) => {
      const name = modeName(m.game, m.skill), key = m.game + '|' + name, row = all[key] ??= { game: m.game, name, answers: 0, first_try: 0, kids: 0 };
      row.answers += m.answers; row.first_try += m.first_try; row.kids = Math.max(row.kids, m.kids);
      return all;
    }, {})).sort((x, y) => y.answers - x.answers),
    planets: levels.map(l => ({ name: PLANETS[Math.min(l.level, PLANETS.length - 1)].name, level: l.level, kids: l.kids })),
    system: { version: (process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7), schema: SCHEMA_VERSION, email: emailEnabled(),
              cloudVoice: !!(process.env.POLLY_ACCESS_KEY_ID && process.env.POLLY_SECRET_ACCESS_KEY) },
  };
}

// ---- sign-up codes: one per place the site is shared (school, a forum, friends), each with its own QR ----
const codeRow = `code, label, created_at, max_uses, expires_at, active, uses, scans, access, free_games, share_title, share_text,
  (active and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses)) as live`;
function codeFields(body) {
  const out = {};
  if (body.label !== undefined) out.label = text(body.label, { name: 'Name', max: 40 });
  if (body.maxUses !== undefined) {
    const n = body.maxUses === null || body.maxUses === '' ? null : Number(body.maxUses);
    if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 100000)) throw bad('The limit must be a whole number, or empty for no limit');
    out.max_uses = n;
  }
  if (body.days !== undefined) {
    const n = body.days === null || body.days === '' ? null : Number(body.days);
    if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 3650)) throw bad('Days must be a whole number, or empty for no end date');
    out.days = n;
  }
  if (typeof body.active === 'boolean') out.active = body.active;
  if (body.access !== undefined) {
    if (!['full', 'limited'].includes(body.access)) throw bad('Access is full or limited');
    out.access = body.access;
  }
  if (body.shareTitle !== undefined) out.share_title = String(body.shareTitle || '').trim().slice(0, 70);
  if (body.shareText !== undefined) out.share_text = String(body.shareText || '').trim().slice(0, 200);
  if (body.freeGames !== undefined) out.free_games = cleanGames(body.freeGames);
  if (out.access === 'limited' && body.freeGames !== undefined && !out.free_games.length) throw bad('Pick at least one free game');
  return out;
}
export async function codes({ session, req, query }) {
  await requireAdmin(session);
  await lapseAll();
  let tz = query.get('tz') || 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'UTC'; }
  const [list, families, other] = await Promise.all([
    // Codes made for shop orders nobody matched are listed with those payments instead.
    q(`select ${codeRow} from signup_codes where code not in (select fallback_code from payments where fallback_code is not null) order by created_at desc`),
    q(`select f.signup_code as code, f.name, f.plan, (f.upgraded_at is not null) as upgraded, f.full_via, to_char(f.created_at at time zone $1, 'YYYY-MM-DD') as joined, count(distinct k.id)::int as kids,
              count(s.id)::int as answers, max(s.created_at) as last_played
       from families f left join kids k on k.family_id = f.id left join swaps s on s.kid_id = k.id
       where f.signup_code is not null group by f.id order by f.created_at desc`, [tz]),
    one(`select count(*) filter (where plan = 'limited')::int as limited, count(*) filter (where plan = 'full')::int as full,
                count(*) filter (where upgraded_at is not null)::int as upgraded,
                count(*) filter (where signup_code is null and invited_by is not null)::int as invited,
                count(*) filter (where signup_code is null and invited_by is null)::int as direct,
                count(*) filter (where plan = 'full' and full_via = 'shop')::int as paying from families`),
  ]);
  // Payments: totals, and the ones no family could be matched to (the admin puts those right by hand).
  const [pay, unmatched, familyNames] = await Promise.all([
    one(`select count(*) filter (where cancelled_at is null)::int as payments, coalesce(sum(amount) filter (where cancelled_at is null and event_at > now() - interval '30 days'), 0)::float as month,
                min(currency) as currency from payments`),
    q(`select p.id, p.order_name, p.kind, p.amount::float, p.currency, p.event_at, p.fallback_code, c.uses as code_used
       from payments p left join signup_codes c on c.code = p.fallback_code where p.family_id is null and p.cancelled_at is null order by p.event_at desc limit 100`),
    q(`select id, name from families order by name limit 2000`),
  ]);
  const settings = Object.fromEntries((await q('select key, value from site_settings')).map(r => [r.key, r.value]));
  const shop = { ...shopStatus(), offers: offersText(await getOffers()), manageUrl: settings.manage_url || '', webhookUrl: `${siteUrl(req)}/api/shopify/webhook`,
                 ...pay, unmatched, families: unmatched.length ? familyNames : [],
                 hooks: await q('select at, topic, bytes, signed, outcome, order_name from shop_hooks order by id desc limit 15') };
  return { codes: list.map(c => ({ ...c, families: families.filter(f => f.code === c.code) })), other, shop,
           shareDefault: SHARE,
           catalog: CATALOG, total: ALL_GAMES.length, defaultFree: DEFAULT_FREE, upgradeUrl: settings.upgrade_url || '', upgradeText: settings.upgrade_text || '' };
}
export async function addCode({ session, body }) {
  await requireAdmin(session);
  const f = codeFields(body);
  if (!f.label) throw bad('Give the code a name, like School or Reddit');
  if ((await one('select count(*)::int as n from signup_codes')).n >= 200) throw bad('There are already 200 codes');
  const code = [...crypto.randomBytes(8)].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  const access = f.access || 'full', free = access === 'limited' ? (f.free_games?.length ? f.free_games : DEFAULT_FREE) : [];
  return one(`insert into signup_codes (code, label, created_by, max_uses, expires_at, access, free_games)
              values ($1, $2, $3, $4, now() + $5 * interval '1 day', $6, $7) returning ${codeRow}`,
    [code, f.label, session.parentId, f.max_uses ?? null, f.days ?? null, access, JSON.stringify(free)]);
}
export async function updateCode({ session, params, body }) {
  await requireAdmin(session);
  const f = codeFields(body), code = String(params.code).toUpperCase();
  const row = await one(`update signup_codes set label = coalesce($2, label), active = coalesce($3, active),
      max_uses = case when $4 then $5 else max_uses end, expires_at = case when $6 then now() + $7 * interval '1 day' else expires_at end
      , access = coalesce($8, access), free_games = coalesce($9::jsonb, free_games)
      , share_title = case when $10 then nullif($11, '') else share_title end, share_text = case when $12 then nullif($13, '') else share_text end
    where code = $1 returning ${codeRow}`, [code, f.label ?? null, f.active ?? null, 'max_uses' in f, f.max_uses ?? null, 'days' in f, f.days ?? null,
      f.access ?? null, f.free_games ? JSON.stringify(f.free_games) : null, 'share_title' in f, f.share_title ?? '', 'share_text' in f, f.share_text ?? '']);
  if (!row) throw new HttpError(404, 'No such code');
  return row;
}

// Give one family everything, or put it back on its code's free games.
export async function setFamilyPlan({ session, params, body }) {
  await requireAdmin(session);
  if (!['full', 'limited'].includes(body.plan)) throw bad('Plan is full or limited');
  // Given by hand it is for good: a subscription running out never takes it away. Limiting clears the reason.
  const row = await one(`update families set plan = $2, upgraded_at = case when $2 = 'full' and plan = 'limited' then now() when $2 = 'limited' then null else upgraded_at end,
                           full_via = case when $2 = 'full' then 'admin' end
                         where id::text = $1 returning id, plan`, [String(params.id), body.plan]);
  if (!row) throw new HttpError(404, 'No such family');
  return row;
}
// Where a parent on the limited plan is sent to pay, and the words on that button.
export async function setUpgrade({ session, body }) {
  await requireAdmin(session);
  const url = String(body.url || '').trim().slice(0, 500), words = String(body.text || '').trim().slice(0, 120);
  if (url && !/^https:\/\/[^\s]+$/.test(url)) throw bad('The link must start with https://');
  for (const [key, value] of [['upgrade_url', url], ['upgrade_text', words]]) {
    if (value) await q(`insert into site_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`, [key, value]);
    else await q('delete from site_settings where key = $1', [key]);
  }
  return { ok: true };
}

// What is for sale in the shop (one offer per line) and where a paying parent goes to manage or cancel.
export async function setShop({ session, body }) {
  await requireAdmin(session);
  const offers = parseOffers(body.offers);
  const manage = String(body.manageUrl || '').trim().slice(0, 500);
  if (manage && !/^https:\/\/[^\s]+$/.test(manage)) throw bad('The link must start with https://');
  for (const [key, value] of [['shop_offers', offers.length ? JSON.stringify(offers) : ''], ['manage_url', manage]]) {
    if (value) await q(`insert into site_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`, [key, value]);
    else await q('delete from site_settings where key = $1', [key]);
  }
  return { ok: true, offers: offersText(offers) };
}

// ---- share links: /join/CODE is a tiny page whose only job is a good preview in a text message, then it moves on to sign-up ----
export const SHARE = { title: 'Homegrown Academy: read, count and think through play', text: 'Word Trains, Math Rockets, Puzzle Ships and Physics Trucks. Reading, math and thinking games for little kids. Tap to sign up.' };
const html = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function join({ req, params }) {
  const code = String(params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  const row = await one('select share_title, share_text from signup_codes where code = $1', [code]);
  const title = html(row?.share_title || SHARE.title), text = html(row?.share_text || SHARE.text);
  const origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`, to = `/login.html?invite=${code}`;
  return { type: 'text/html; charset=utf-8', cache: 'public, max-age=300', raw: `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${text}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Homegrown Academy">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${text}">
<meta property="og:url" content="${origin}/join/${code}">
<meta property="og:image" content="${origin}/icons/share.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${text}"><meta name="twitter:image" content="${origin}/icons/share.png">
<link rel="icon" href="/icons/icon-192.png">
<meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)})</script>
<p style="font: 18px system-ui; text-align: center; margin-top: 20vh"><a href="${to}">Sign up for Homegrown Academy</a></p></html>` };
}

// ---- email: what was sent, and a test send to the admin's own address ----
export async function emails({ session }) {
  await requireAdmin(session);
  const from = process.env.EMAIL_FROM || null;
  return { enabled: emailEnabled(), from, log: await q('select sent_at, to_masked, subject, ok, status, detail from email_log order by id desc limit 30') };
}
export async function testEmail({ req, session }) {
  await requireAdmin(session);
  if (!emailEnabled()) throw bad('Email is not switched on: RESEND_API_KEY is missing');
  const me = await one('select name, email from parents where id = $1', [session.parentId]);
  const ok = await sendEmail({ to: me.email, subject: 'Test email from Homegrown Academy',
    html: `<p>Hi ${me.name.replace(/[<>&]/g, '')}, this is a test from the admin page.</p><p>If you can read it, email is working. <a href="${site(req)}/admin.html">Back to Admin</a></p>` });
  return { ok, ...(sendEmail.last || {}) };
}

// Remove a whole family: its parents, kids, progress, trains and sign-ins. For test accounts and families who ask to be deleted.
// Not your own family, not one with an admin in it, and not one that is paying (cancel or refund that in the shop first).
export async function removeFamily({ session, params }) {
  await requireAdmin(session);
  const f = await one(`select f.id, f.name, f.pay_kind, exists (select 1 from parents p where p.family_id = f.id and p.is_admin) as has_admin
                       from families f where f.id::text = $1`, [String(params.id)]);
  if (!f) throw new HttpError(404, 'No such family');
  if (f.id === session.familyId) throw bad('That is your own family');
  if (f.has_admin) throw bad('That family has an admin in it');
  if (f.pay_kind) throw bad('That family is paying. Cancel or refund the order in the shop first.');
  await q('delete from families where id = $1', [f.id]);
  return { ok: true, name: f.name };
}

// Delete a sign-up code for good. Only one that no family depends on: a family that joined with a code takes its free
// games from it, so those codes can be paused but not deleted (remove the family first if it was a test).
export async function removeCode({ session, params }) {
  await requireAdmin(session);
  const code = String(params.code).toUpperCase();
  if (!(await one('select 1 from signup_codes where code = $1', [code]))) throw new HttpError(404, 'No such code');
  const used = await one('select count(*)::int as n from families where signup_code = $1 or upgrade_code = $1', [code]);
  if (used.n) throw bad(`${used.n} famil${used.n === 1 ? 'y' : 'ies'} signed up or unlocked with this code. Pause it instead, or remove those families first.`);
  if (await one('select 1 from payments where fallback_code = $1 and family_id is null and cancelled_at is null', [code]))
    throw bad('This code belongs to a shop payment that nobody has claimed yet. Give it to the buyer, or match the payment to a family first.');
  await q('delete from signup_codes where code = $1', [code]);
  return { ok: true };
}
