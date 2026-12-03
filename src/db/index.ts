import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

const { Pool, types } = pg;

// Preserve numeric parity for aggregate COUNT(*) and decimal fields
types.setTypeParser(20, (val) => (val === null ? null : parseInt(val, 10)));
types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

declare global {
  var _postgresPool: pg.Pool | undefined;
}

const TRANSIENT_PG_CODES = new Set(['57P01', '57P02', '57P03', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT']);

function isIdleTermination(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  const code = String(record.code || '').toUpperCase();
  if (TRANSIENT_PG_CODES.has(code)) return true;
  const msg = String(record.message || '').toLowerCase();
  return (
    msg.includes('terminating connection due to administrator command') ||
    msg.includes('connection terminated unexpectedly')
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 15,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      if (isIdleTermination(err)) return;
      console.warn('[Drizzle SQL] Idle pool client recycled:', err.message);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
