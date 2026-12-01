import pg from 'pg';
import { SCHEMA, SCHEMA_VERSION, MIGRATIONS } from './schema.js';

let pool, ready;

function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 5000 });
  }
  return pool;
}

// Brings the database up to date once per server start. Every statement in SCHEMA is safe to re-run,
// and the version check keeps normal starts down to one small query.
async function migrate() {
  const p = getPool();
  await p.query('create table if not exists schema_version (v integer not null)');
  const { rows } = await p.query('select max(v) as v from schema_version');
  const current = rows[0].v || 0;
  if (current >= SCHEMA_VERSION) return;
  await p.query(SCHEMA);
  for (const v of Object.keys(MIGRATIONS).map(Number).sort((a, b) => a - b)) {
    if (v > current && v <= SCHEMA_VERSION) await p.query(MIGRATIONS[v]);
  }
  await p.query('insert into schema_version (v) values ($1)', [SCHEMA_VERSION]);
}
function ensureSchema() {
  ready ??= migrate().catch(err => { ready = undefined; throw err; });
  return ready;
}

export async function q(text, params) {
  await ensureSchema();
  return (await getPool().query(text, params)).rows;
}

export const one = async (text, params) => (await q(text, params))[0];
