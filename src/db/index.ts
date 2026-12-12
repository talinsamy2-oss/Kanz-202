import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isSqlConfigured(): boolean {
  const directUrl = Boolean(process.env.DATABASE_URL?.trim());
  const parts = Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_DB_NAME
  );
  return directUrl || parts;
}

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    const connectionString = process.env.DATABASE_URL?.trim();
    const sslEnabled = /^(1|true|required)$/i.test(process.env.SQL_SSL || '') ||
      Boolean(process.env.DATABASE_SSL === 'true');
    global._postgresPool = new Pool(
      connectionString
        ? {
            connectionString,
            max: Number(process.env.SQL_POOL_MAX) || 20,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 15000,
            ssl: sslEnabled ? { rejectUnauthorized: false } : false,
          }
        : {
            host: process.env.SQL_HOST,
            port: Number(process.env.SQL_PORT) || 5432,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            max: Number(process.env.SQL_POOL_MAX) || 20,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 15000,
            ssl: sslEnabled ? { rejectUnauthorized: false } : false,
          }
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

export async function checkSqlConnection(): Promise<{ ok: boolean; pingMs: number; error?: string }> {
  if (!isSqlConfigured()) {
    return { ok: false, pingMs: 0, error: 'PostgreSQL غير مهيأ' };
  }
  const startedAt = Date.now();
  try {
    await pool.query('SELECT 1 AS healthy');
    return { ok: true, pingMs: Date.now() - startedAt };
  } catch (error) {
    return {
      ok: false,
      pingMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : 'تعذر الاتصال بـ PostgreSQL',
    };
  }
}
