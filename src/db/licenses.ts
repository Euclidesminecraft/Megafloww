import { desc, eq, sql } from 'drizzle-orm';
import { db, ensureSchemaReady } from './index.ts';
import { clients, type ClientRow } from './schema.ts';
import {
  addDaysToYMD,
  computeLicenseEvaluation,
  formatDatePT,
  getMaputoTodayYMD,
  isValidYMD,
  type LicenseStatus,
} from '../lib/dates.ts';

export interface ClientWithStatus {
  id: number;
  deviceCode: string;
  name: string;
  phone: string;
  expiryDate: string;
  isPending: boolean;
  isBlocked: boolean;
  status: LicenseStatus;
  diasRestantes: number;
  ativo: boolean;
  lastCheckInAt: string | null;
  checkInCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardPayload {
  serverDate: string;
  stats: {
    total: number;
    ativos: number;
    aExpirar: number;
    bloqueados: number;
    expirados: number;
    pendentes: number;
  };
  clients: ClientWithStatus[];
  pending: ClientWithStatus[];
}

export interface PublicLicenseResponse {
  ativo: boolean;
  expira: string;
  diasRestantes: number;
  mensagem: string;
}

function mapRow(row: ClientRow, todayYMD: string): ClientWithStatus {
  const evalResult = computeLicenseEvaluation(row, todayYMD);
  return {
    id: row.id,
    deviceCode: row.deviceCode,
    name: row.name || '',
    phone: row.phone || '',
    expiryDate: row.expiryDate || '',
    isPending: row.isPending,
    isBlocked: row.isBlocked,
    status: evalResult.status,
    diasRestantes: evalResult.diasRestantes,
    ativo: evalResult.ativo,
    lastCheckInAt: row.lastCheckInAt ? row.lastCheckInAt.toISOString() : null,
    checkInCount: row.checkInCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function checkAndRecordLicense(deviceCode: string): Promise<PublicLicenseResponse> {
  try {
    await ensureSchemaReady();
    const todayYMD = getMaputoTodayYMD();
    const now = new Date();

    const rows = await db
      .insert(clients)
      .values({
        deviceCode,
        isPending: true,
        isBlocked: false,
        lastCheckInAt: now,
        checkInCount: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: clients.deviceCode,
        set: {
          lastCheckInAt: now,
          checkInCount: sql`${clients.checkInCount} + 1`,
          updatedAt: now,
        },
      })
      .returning();

    const row = rows[0];
    if (!row || row.isPending) {
      return {
        ativo: false,
        expira: '',
        diasRestantes: 0,
        mensagem: 'Dispositivo não registado. Contacte a M&E Agency IA.',
      };
    }

    const evaluation = computeLicenseEvaluation(row, todayYMD);
    const expira = row.expiryDate || '';

    if (row.isBlocked) {
      return {
        ativo: false,
        expira,
        diasRestantes: evaluation.diasRestantes,
        mensagem: 'Licença bloqueada. Contacte a M&E Agency IA.',
      };
    }

    if (evaluation.rawDias < 0) {
      return {
        ativo: false,
        expira,
        diasRestantes: 0,
        mensagem: expira
          ? `Licença expirada em ${formatDatePT(expira)}. Contacte a M&E Agency IA para renovar.`
          : 'Licença expirada. Contacte a M&E Agency IA para renovar.',
      };
    }

    if (evaluation.diasRestantes === 0) {
      return {
        ativo: true,
        expira,
        diasRestantes: 0,
        mensagem: 'Licença ativa. Expira hoje.',
      };
    }

    if (evaluation.diasRestantes <= 5) {
      return {
        ativo: true,
        expira,
        diasRestantes: evaluation.diasRestantes,
        mensagem:
          evaluation.diasRestantes === 1
            ? 'Licença ativa. Expira em 1 dia.'
            : `Licença ativa. Expira em ${evaluation.diasRestantes} dias.`,
      };
    }

    return {
      ativo: true,
      expira,
      diasRestantes: evaluation.diasRestantes,
      mensagem: 'Licença ativa.',
    };
  } catch (error) {
    console.error('Database error during public license check:', error);
    throw new Error('Erro interno ao verificar licença.', { cause: error });
  }
}

export async function getDashboardData(): Promise<DashboardPayload> {
  try {
    await ensureSchemaReady();
    const todayYMD = getMaputoTodayYMD();
    const allRows = await db
      .select()
      .from(clients)
      .orderBy(desc(clients.lastCheckInAt), desc(clients.createdAt));

    const registered: ClientWithStatus[] = [];
    const pending: ClientWithStatus[] = [];

    let ativos = 0;
    let aExpirar = 0;
    let bloqueados = 0;
    let expirados = 0;

    for (const row of allRows) {
      const mapped = mapRow(row, todayYMD);
      if (mapped.isPending) {
        pending.push(mapped);
        continue;
      }
      registered.push(mapped);
      if (mapped.status === 'Bloqueado') {
        bloqueados += 1;
      } else if (mapped.status === 'Expirado') {
        expirados += 1;
      } else if (mapped.status === 'A expirar') {
        ativos += 1;
        aExpirar += 1;
      } else if (mapped.status === 'Ativo') {
        ativos += 1;
      }
    }

    return {
      serverDate: todayYMD,
      stats: {
        total: registered.length,
        ativos,
        aExpirar,
        bloqueados,
        expirados,
        pendentes: pending.length,
      },
      clients: registered,
      pending,
    };
  } catch (error) {
    console.error('Database error fetching dashboard data:', error);
    throw new Error('Não foi possível carregar os clientes da base de dados.', { cause: error });
  }
}

export async function createOrPromoteClient(input: {
  name: string;
  phone: string;
  deviceCode: string;
  expiryDate: string;
}): Promise<{ client?: ClientWithStatus; conflict?: boolean }> {
  try {
    await ensureSchemaReady();
    const todayYMD = getMaputoTodayYMD();
    const existing = await db
      .select()
      .from(clients)
      .where(eq(clients.deviceCode, input.deviceCode))
      .limit(1);

    const now = new Date();

    if (existing[0]) {
      if (!existing[0].isPending) {
        return { conflict: true };
      }
      const updated = await db
        .update(clients)
        .set({
          name: input.name,
          phone: input.phone,
          expiryDate: input.expiryDate,
          isPending: false,
          isBlocked: false,
          updatedAt: now,
        })
        .where(eq(clients.id, existing[0].id))
        .returning();
      return { client: mapRow(updated[0], todayYMD) };
    }

    const inserted = await db
      .insert(clients)
      .values({
        deviceCode: input.deviceCode,
        name: input.name,
        phone: input.phone,
        expiryDate: input.expiryDate,
        isPending: false,
        isBlocked: false,
        updatedAt: now,
      })
      .returning();

    return { client: mapRow(inserted[0], todayYMD) };
  } catch (error) {
    console.error('Database error creating client:', error);
    throw new Error('Erro ao criar cliente na base de dados.', { cause: error });
  }
}

export async function updateClientRecord(
  id: number,
  input: {
    name: string;
    phone: string;
    deviceCode: string;
    expiryDate: string;
  }
): Promise<{ client?: ClientWithStatus; notFound?: boolean; conflict?: boolean }> {
  try {
    await ensureSchemaReady();
    const todayYMD = getMaputoTodayYMD();
    const existing = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
    if (!existing[0]) {
      return { notFound: true };
    }

    const duplicate = await db
      .select()
      .from(clients)
      .where(eq(clients.deviceCode, input.deviceCode))
      .limit(1);

    if (duplicate[0] && duplicate[0].id !== id) {
      return { conflict: true };
    }

    const updated = await db
      .update(clients)
      .set({
        name: input.name,
        phone: input.phone,
        deviceCode: input.deviceCode,
        expiryDate: input.expiryDate,
        isPending: false,
        updatedAt: new Date(),
      })
      .where(eq(clients.id, id))
      .returning();

    return { client: mapRow(updated[0], todayYMD) };
  } catch (error) {
    console.error('Database error updating client:', error);
    throw new Error('Erro ao atualizar cliente.', { cause: error });
  }
}

export async function renewClient30Days(
  id: number
): Promise<{ client?: ClientWithStatus; notFound?: boolean }> {
  try {
    await ensureSchemaReady();
    const todayYMD = getMaputoTodayYMD();
    const existing = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
    if (!existing[0]) {
      return { notFound: true };
    }

    const currentExpiry = existing[0].expiryDate;
    const baseDate =
      currentExpiry && isValidYMD(currentExpiry) && currentExpiry >= todayYMD
        ? currentExpiry
        : todayYMD;
    const nextExpiry = addDaysToYMD(baseDate, 30);

    const updated = await db
      .update(clients)
      .set({
        expiryDate: nextExpiry,
        isPending: false,
        updatedAt: new Date(),
      })
      .where(eq(clients.id, id))
      .returning();

    return { client: mapRow(updated[0], todayYMD) };
  } catch (error) {
    console.error('Database error renewing client:', error);
    throw new Error('Erro ao renovar licença.', { cause: error });
  }
}

export async function setClientBlocked(
  id: number,
  blocked: boolean
): Promise<{ client?: ClientWithStatus; notFound?: boolean }> {
  try {
    await ensureSchemaReady();
    const todayYMD = getMaputoTodayYMD();
    const updated = await db
      .update(clients)
      .set({
        isBlocked: blocked,
        updatedAt: new Date(),
      })
      .where(eq(clients.id, id))
      .returning();

    if (!updated[0]) {
      return { notFound: true };
    }
    return { client: mapRow(updated[0], todayYMD) };
  } catch (error) {
    console.error('Database error toggling client block state:', error);
    throw new Error('Erro ao alterar estado de bloqueio.', { cause: error });
  }
}

export async function deleteClientRecord(id: number): Promise<boolean> {
  try {
    await ensureSchemaReady();
    const deleted = await db.delete(clients).where(eq(clients.id, id)).returning({ id: clients.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database error deleting client:', error);
    throw new Error('Erro ao apagar registo.', { cause: error });
  }
}
