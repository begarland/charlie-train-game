// A family is the unit of sharing: parents see every kid in their family,
// and custom word trains belong to the family.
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
`;
