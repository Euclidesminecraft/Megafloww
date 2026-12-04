import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _schemaReadyPromise: Promise<void> | undefined;
}

export function isDbConfigured(): boolean {
  const hasSqlVars = Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_PASSWORD &&
      process.env.SQL_DB_NAME
  );
  const hasVercelPostgresVars = Boolean(
    (process.env.POSTGRES_POOLER_HOST || process.env.POSTGRES_HOST) &&
      process.env.POSTGRES_USER &&
      process.env.POSTGRES_PASSWORD &&
      process.env.POSTGRES_DATABASE
  );
  return hasSqlVars || hasVercelPostgresVars;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const host = (
      process.env.SQL_HOST ||
      process.env.POSTGRES_POOLER_HOST ||
      process.env.POSTGRES_HOST ||
      ''
    ).trim();
    const user = process.env.SQL_USER || process.env.POSTGRES_USER;
    const password = process.env.SQL_PASSWORD || process.env.POSTGRES_PASSWORD;
    const database = process.env.SQL_DB_NAME || process.env.POSTGRES_DATABASE;

    const isUnixSocket = host.startsWith('/');
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      (process.env.SQL_SSL !== 'false' && Boolean(host) && !isUnixSocket && !isLocalhost);
    const port = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined;

    global._postgresPool = new Pool({
      host,
      user,
      password,
      database,
      ...(port && Number.isFinite(port) ? { port } : {}),
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: process.env.VERCEL ? 3 : 10,
      connectionTimeoutMillis: 6000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

export async function ensureSchemaReady(): Promise<void> {
  if (!global._schemaReadyPromise) {
    global._schemaReadyPromise = (async () => {
      try {
        await pool.query('SELECT 1 FROM clients LIMIT 1');
      } catch (err: unknown) {
        const pgCode =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (pgCode !== '42P01') {
          throw err;
        }
        await pool.query(`
          CREATE TABLE IF NOT EXISTS "admin_config" (
            "id" serial PRIMARY KEY NOT NULL,
            "key" text NOT NULL UNIQUE,
            "password_hash" text NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          );
          CREATE TABLE IF NOT EXISTS "clients" (
            "id" serial PRIMARY KEY NOT NULL,
            "device_code" text NOT NULL UNIQUE,
            "name" text,
            "phone" text,
            "expiry_date" text,
            "is_pending" boolean DEFAULT false NOT NULL,
            "is_blocked" boolean DEFAULT false NOT NULL,
            "last_check_in_at" timestamp with time zone,
            "check_in_count" integer DEFAULT 0 NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL,
            "updated_at" timestamp with time zone DEFAULT now() NOT NULL
          );
          CREATE TABLE IF NOT EXISTS "users" (
            "id" serial PRIMARY KEY NOT NULL,
            "uid" text NOT NULL UNIQUE,
            "email" text NOT NULL,
            "is_admin" boolean DEFAULT false NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL
          );
        `);
      }
    })().catch((err) => {
      global._schemaReadyPromise = undefined;
      throw err;
    });
  }
  return global._schemaReadyPromise;
}
