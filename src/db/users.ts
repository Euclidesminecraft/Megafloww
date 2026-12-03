import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db, ensureSchemaReady } from './index.ts';
import { adminConfig, users } from './schema.ts';

const ADMIN_PASSWORD_KEY = 'admin_password';
const SESSION_SECRET_KEY = 'session_secret';

export async function getOrCreatePersistentSessionSecret(): Promise<string> {
  try {
    await ensureSchemaReady();
    const existing = await db
      .select()
      .from(adminConfig)
      .where(eq(adminConfig.key, SESSION_SECRET_KEY))
      .limit(1);
    if (existing[0]?.passwordHash) {
      return existing[0].passwordHash;
    }

    const generated = crypto.randomBytes(32).toString('hex');
    await db
      .insert(adminConfig)
      .values({
        key: SESSION_SECRET_KEY,
        passwordHash: generated,
      })
      .onConflictDoNothing({ target: adminConfig.key });

    const rows = await db
      .select()
      .from(adminConfig)
      .where(eq(adminConfig.key, SESSION_SECRET_KEY))
      .limit(1);
    return rows[0]?.passwordHash || generated;
  } catch (error) {
    console.error('Failed to resolve persistent session secret:', error);
    throw new Error('Erro interno de sessão.', { cause: error });
  }
}

export async function getClaimedPasswordHash(): Promise<string | null> {
  try {
    await ensureSchemaReady();
    const rows = await db
      .select()
      .from(adminConfig)
      .where(eq(adminConfig.key, ADMIN_PASSWORD_KEY))
      .limit(1);
    return rows[0]?.passwordHash ?? null;
  } catch (error) {
    console.error('Failed to read admin config:', error);
    throw new Error('Erro ao verificar configuração de administrador.', { cause: error });
  }
}

export async function claimInitialPasswordHash(passwordHash: string): Promise<boolean> {
  try {
    await ensureSchemaReady();
    const inserted = await db
      .insert(adminConfig)
      .values({
        key: ADMIN_PASSWORD_KEY,
        passwordHash,
      })
      .onConflictDoNothing({ target: adminConfig.key })
      .returning();
    return inserted.length > 0;
  } catch (error) {
    console.error('Failed to claim initial admin password:', error);
    throw new Error('Erro ao guardar palavra-passe inicial.', { cause: error });
  }
}

export async function authorizeGoogleAdmin(
  uid: string,
  email: string
): Promise<{ allowed: boolean; user?: typeof users.$inferSelect }> {
  try {
    await ensureSchemaReady();
    const normalizedEmail = email.trim().toLowerCase();
    const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

    if (configuredAdminEmail) {
      if (normalizedEmail !== configuredAdminEmail) {
        return { allowed: false };
      }
      const upserted = await db
        .insert(users)
        .values({ uid, email: normalizedEmail, isAdmin: true })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email: normalizedEmail, isAdmin: true },
        })
        .returning();
      return { allowed: true, user: upserted[0] };
    }

    const existingAdmins = await db
      .select()
      .from(users)
      .where(eq(users.isAdmin, true))
      .limit(1);

    if (existingAdmins.length === 0) {
      const upserted = await db
        .insert(users)
        .values({ uid, email: normalizedEmail, isAdmin: true })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email: normalizedEmail, isAdmin: true },
        })
        .returning();
      return { allowed: true, user: upserted[0] };
    }

    const owner = existingAdmins[0];
    if (owner.uid !== uid) {
      return { allowed: false };
    }

    const updated = await db
      .insert(users)
      .values({ uid, email: normalizedEmail, isAdmin: true })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();

    return { allowed: true, user: updated[0] };
  } catch (error) {
    console.error('Failed to authorize Google admin user:', error);
    throw new Error('Erro ao autenticar administrador.', { cause: error });
  }
}
