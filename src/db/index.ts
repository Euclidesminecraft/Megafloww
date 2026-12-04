import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _schemaReadyPromise: Promise<void> | undefined;
}

interface ResolvedPgConfig {
  host: string;
  port?: number;
  user: string;
  password: string;
  database: string;
  ssl: boolean | { rejectUnauthorized: false };
}

function resolvePgConfig(): ResolvedPgConfig | null {
  // 1. Primary Cloud SQL / explicit SQL_* configuration (Object Method)
  if (
    process.env.SQL_HOST &&
    process.env.SQL_USER &&
    process.env.SQL_PASSWORD &&
    process.env.SQL_DB_NAME
  ) {
    const host = process.env.SQL_HOST.trim();
    const isUnixSocket = host.startsWith('/');
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      (process.env.SQL_SSL !== 'false' && Boolean(host) && !isUnixSocket && !isLocalhost);
    const port = process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined;

    return {
      host,
      ...(port && Number.isFinite(port) ? { port } : {}),
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    };
  }

  // 2. Vercel Supabase / Postgres Integration (POSTGRES_PRISMA_URL / POSTGRES_URL parsed into Object Method)
  const vercelUrl = (process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL || '').trim();
  if (vercelUrl) {
    try {
      const parsed = new URL(vercelUrl);
      const host = parsed.hostname;
      const port = parsed.port ? Number(parsed.port) : 5432;
      const user = decodeURIComponent(parsed.username);
      const password = decodeURIComponent(parsed.password);
      const database = parsed.pathname.replace(/^\//, '') || 'postgres';
      if (host && user && password) {
        return {
          host,
          port: Number.isFinite(port) ? port : 5432,
          user,
          password,
          database,
          ssl: { rejectUnauthorized: false },
        };
      }
    } catch {
      // Fallback to discrete POSTGRES_* variables below
    }
  }

  // 3. Discrete Vercel POSTGRES_* variables (auto-adding SUPABASE_PROJECT_REF tenant suffix when using pooler)
  const poolerHost = (process.env.POSTGRES_POOLER_HOST || '').trim();
  const directHost = (process.env.POSTGRES_HOST || '').trim();
  const host = poolerHost || directHost;
  let user = (process.env.POSTGRES_USER || '').trim();
  const password = process.env.POSTGRES_PASSWORD || '';
  const database = (process.env.POSTGRES_DATABASE || 'postgres').trim();
  const projectRef = (process.env.SUPABASE_PROJECT_REF || '').trim();

  if (poolerHost && user === 'postgres' && projectRef) {
    user = `postgres.${projectRef}`;
  }

  if (host && user && password && database) {
    const port = process.env.SQL_PORT
      ? Number(process.env.SQL_PORT)
      : poolerHost
        ? 6543
        : 5432;
    return {
      host,
      port: Number.isFinite(port) ? port : 5432,
      user,
      password,
      database,
      ssl: { rejectUnauthorized: false },
    };
  }

  return null;
}

export function isDbConfigured(): boolean {
  return resolvePgConfig() !== null;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const cfg = resolvePgConfig();
    global._postgresPool = new Pool({
      host: cfg?.host,
      port: cfg?.port,
      user: cfg?.user,
      password: cfg?.password,
      database: cfg?.database,
      ...(cfg?.ssl ? { ssl: cfg.ssl } : {}),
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
          )
        `);
        await pool.query(`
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
          )
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS "users" (
            "id" serial PRIMARY KEY NOT NULL,
            "uid" text NOT NULL UNIQUE,
            "email" text NOT NULL,
            "is_admin" boolean DEFAULT false NOT NULL,
            "created_at" timestamp with time zone DEFAULT now() NOT NULL
          )
        `);
      }
    })().catch((err) => {
      global._schemaReadyPromise = undefined;
      throw err;
    });
  }
  return global._schemaReadyPromise;
}
