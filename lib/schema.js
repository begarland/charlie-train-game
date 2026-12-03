// A family is the unit of sharing: parents see every kid in their family,
// and custom word trains belong to the family.
// Raise this number whenever SCHEMA changes so running servers apply it.
export const SCHEMA_VERSION = 27;

export const SCHEMA = `
create table if not exists families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  use_builtin boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists parents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  name text not null,
  email text not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists parents_email_key on parents (lower(email));
create table if not exists kids (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  name text not null,
  avatar text not null default '🚂',
  ticket_hash text,
  stars integer not null default 0,
  next_train text,
  created_at timestamptz not null default now()
);
create table if not exists trains (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  words jsonb not null,
  created_by uuid references parents(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists swaps (
  id bigserial primary key,
  kid_id uuid not null references kids(id) on delete cascade,
  train_key text not null,
  from_word text not null,
  to_word text not null,
  letter text not null,
  wrong_taps integer not null default 0,
  hinted boolean not null default false,
  trace_ms integer,
  completed_train boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists swaps_kid_time on swaps (kid_id, created_at desc);
create table if not exists sessions (
  token_hash text primary key,
  family_id uuid not null references families(id) on delete cascade,
  parent_id uuid references parents(id) on delete cascade,
  kid_id uuid references kids(id) on delete cascade,
  expires_at timestamptz not null
);

alter table kids add column if not exists letter_case text not null default 'upper';
alter table kids add column if not exists speak text not null default 'names';
alter table kids add column if not exists trace_level text not null default 'easy';
alter table kids add column if not exists smart_practice boolean not null default true;
alter table kids add column if not exists practice_train text;
alter table kids add column if not exists livery text not null default 'red';
alter table kids add column if not exists math text not null default 'some';
alter table kids add column if not exists hints text not null default 'adaptive';
alter table kids add column if not exists unlock_tiers jsonb;
alter table kids add column if not exists rocket_level integer not null default 0;
alter table swaps add column if not exists game text not null default 'train';
alter table kids add column if not exists rocket_tiers jsonb;
alter table kids add column if not exists rocket_ship text not null default 'classic';
alter table kids add column if not exists shop_level integer not null default 0;
alter table kids add column if not exists ship_level integer not null default 0;
alter table kids add column if not exists ship_read text not null default 'tap';
alter table kids add column if not exists explain_train boolean not null default true;
alter table kids add column if not exists explain_rockets boolean not null default true;
alter table kids add column if not exists explain_trucks boolean not null default true;
alter table kids add column if not exists truck_level integer not null default 0;
alter table kids add column if not exists quest_levels jsonb not null default '{}';
alter table kids add column if not exists time_limit_min integer;
alter table kids add column if not exists play_from integer;
alter table kids add column if not exists play_until integer;
create table if not exists play_time (
  kid_id uuid not null references kids(id) on delete cascade,
  day date not null,
  seconds integer not null default 0,
  extra_sec integer not null default 0,
  primary key (kid_id, day)
);
alter table trains add column if not exists kind text not null default 'word';
alter table trains add column if not exists shared boolean not null default false;
alter table trains add column if not exists copied_from uuid;
alter table swaps add column if not exists mode text not null default 'swap';
alter table parents add column if not exists weekly_email boolean not null default true;
create table if not exists invites (
  code text primary key,
  family_id uuid not null references families(id) on delete cascade,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create table if not exists attempts (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists attempts_key_at on attempts (key, at);
create table if not exists password_resets (
  token_hash text primary key,
  parent_id uuid not null references parents(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists speech_clips (
  key text primary key,
  phrase text not null,
  audio bytea not null,
  created_at timestamptz not null default now()
);
alter table parents add column if not exists is_admin boolean not null default false;
create index if not exists swaps_time on swaps (created_at);
-- Sign-up codes an admin hands out (a QR for the school, a link for a forum). Unlike an invite, one code works for many families.
create table if not exists signup_codes (
  code text primary key,
  label text not null,
  created_by uuid references parents(id) on delete set null,
  created_at timestamptz not null default now(),
  max_uses integer,
  expires_at timestamptz,
  active boolean not null default true,
  uses integer not null default 0,
  scans integer not null default 0
);
alter table families add column if not exists signup_code text;
alter table families add column if not exists invited_by uuid;
-- The paywall: a family is 'full' (everything) or 'limited' (only its code's free games). A code decides which its sign-ups get.
alter table signup_codes add column if not exists access text not null default 'full';
alter table signup_codes add column if not exists free_games jsonb not null default '[]';
alter table families add column if not exists plan text not null default 'full';
alter table families add column if not exists upgrade_code text;
alter table families add column if not exists upgraded_at timestamptz;
create table if not exists site_settings (key text primary key, value text not null);
-- What people play on: one row per device (a random id the device keeps), updated each time it checks in.
create table if not exists devices (
  id text primary key,
  family_id uuid not null references families(id) on delete cascade,
  role text not null,
  kind text, os text, browser text, browser_version text, lang text, version text,
  screen_w integer, screen_h integer, view_w integer, view_h integer, dpr real,
  standalone boolean, touch boolean,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  visits integer not null default 1
);
-- The words shown when a code's link is shared in a text message.
alter table signup_codes add column if not exists share_title text;
alter table signup_codes add column if not exists share_text text;
-- Paying in the shop. full_via says why a family has every game ('signup', 'code', 'admin' or 'shop'); only 'shop' can run out.
-- pay_kind is 'once' or 'sub'; paid_until is null for a one-time purchase that never ends.
alter table families add column if not exists full_via text;
alter table families add column if not exists pay_kind text;
alter table families add column if not exists paid_until timestamptz;
alter table families add column if not exists shop_customer text;
create index if not exists families_shop_customer on families (shop_customer);
-- One row per shop event that touched the games (orders for other products are ignored). The unique key makes a
-- repeated delivery of the same webhook do nothing. family_id null = nobody matched yet; fallback_code is the code made for the buyer.
create table if not exists payments (
  id bigserial primary key,
  event_id text,
  topic text not null,
  order_id text not null,
  order_name text,
  kind text not null,
  family_id uuid references families(id) on delete set null,
  matched_by text,
  customer_id text,
  amount numeric(12, 2),
  currency text,
  paid_until timestamptz,
  cancelled_at timestamptz,
  fallback_code text,
  event_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (topic, order_id)
);
create index if not exists payments_family on payments (family_id);
-- Every email the site tries to send, and whether the mail service took it. The address is kept masked.
create table if not exists email_log (
  id bigserial primary key,
  sent_at timestamptz not null default now(),
  to_masked text not null,
  subject text not null,
  ok boolean not null,
  status integer,
  detail text
);
-- Every message the shop sends us, and what we did with it, so a payment that did not unlock can be traced.
create table if not exists shop_hooks (
  id bigserial primary key,
  at timestamptz not null default now(),
  topic text,
  bytes integer not null,
  signed boolean not null,
  outcome text not null,
  order_name text
);
-- Space shop: whether the running "= total" shows while paying. auto = the easier shop levels show it, the harder ones do not.
alter table kids add column if not exists shop_total text not null default 'auto';
-- Space shop: how prices are written. auto = coin shops use whole numbers (91), dollar shops use $; always = every price like $0.91.
alter table kids add column if not exists shop_decimal text not null default 'auto';
-- Bonus rounds are now a number of turns (2 to 5) or off; new kids start at every 3rd turn.
alter table kids alter column math set default '3';
-- Boats and trucks a kid has picked, and a parent's own unlock numbers for them (null = the usual ones).
alter table kids add column if not exists boat text not null default 'red';
alter table kids add column if not exists truck text not null default 'red';
alter table kids add column if not exists boat_tiers jsonb;
alter table kids add column if not exists truck_tiers jsonb;
-- Fuel stacks: auto follows the kid's planet; a parent can instead hold it at hands-on, mixed, or sums.
alter table kids add column if not exists stacks_style text not null default 'auto';
-- A kid's birthday, if a parent chooses to give it: for a happy-birthday in the games, and the year (optional) for age.
alter table kids add column if not exists birth_month integer;
alter table kids add column if not exists birth_day integer;
alter table kids add column if not exists birth_year integer;
-- Two more worlds: Map Planes and Kindness Cars. Starting level, chosen look and unlock numbers, as for ships and trucks.
alter table kids add column if not exists plane_level integer not null default 0;
alter table kids add column if not exists car_level integer not null default 0;
alter table kids add column if not exists plane text not null default 'red';
alter table kids add column if not exists car text not null default 'red';
alter table kids add column if not exists plane_tiers jsonb;
alter table kids add column if not exists car_tiers jsonb;

-- Every time a kid picks a look (an engine, rocket, boat, truck, plane or car), for the admin page's popular looks.
create table if not exists look_picks (
  id bigserial primary key,
  kid_id uuid not null references kids(id) on delete cascade,
  world text not null,
  look text not null,
  at timestamptz not null default now()
);
create index if not exists look_picks_world on look_picks (world, look);
`;

// One-off data changes, run once when a database moves up to that version (after SCHEMA).
export const MIGRATIONS = {
  // Version 6 reordered the Math Rockets planets (9 instead of 8); move saved places to the matching skill.
  6: `
    update kids set rocket_level = case rocket_level when 4 then 3 when 5 then 4 when 6 then 5 when 7 then 8 else rocket_level end;
    update swaps set train_key = case train_key when 'planet:4' then 'planet:3' when 'planet:5' then 'planet:4'
      when 'planet:6' then 'planet:5' when 'planet:7' then 'planet:8' else train_key end where game = 'rockets';
  `,
  // Version 13 added the admin page: the parents of the very first family (the people who set the site up) run it.
  13: `update parents set is_admin = true where family_id = (select id from families order by created_at limit 1);`,
  // Version 17 added paying in the shop. Record why each family that already has every game has it, so nothing to do
  // with payments can ever take it away.
  // Version 22: the bonus-round setting moved from words to a number of turns.
  22: `update kids set math = case math when 'some' then '3' when 'lots' then '2' else math end;`,
  17: `update families set full_via = case when upgrade_code is not null then 'code' when upgraded_at is not null then 'admin' else 'signup' end
       where plan = 'full' and full_via is null;`,
};
