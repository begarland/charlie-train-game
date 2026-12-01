import pg from 'pg';
import { SCHEMA } from './schema.js';

let pool, ready;

function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 5000 });
  }
  return pool;
}

// Creates any missing tables once per server start; every statement is idempotent.
function ensureSchema() {
  ready ??= getPool().query(SCHEMA).catch(err => { ready = undefined; throw err; });
  return ready;
}

export async function q(text, params) {
  await ensureSchema();
  return (await getPool().query(text, params)).rows;
}

export const one = async (text, params) => (await q(text, params))[0];
