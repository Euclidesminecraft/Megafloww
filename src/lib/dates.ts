export const SERVER_TIMEZONE = 'Africa/Maputo';

export function getMaputoTodayYMD(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SERVER_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isValidYMD(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function addDaysToYMD(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysYMD(targetYMD: string, baseYMD: string): number {
  const [ty, tm, td] = targetYMD.split('-').map(Number);
  const [by, bm, bd] = baseYMD.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const baseMs = Date.UTC(by, bm - 1, bd);
  return Math.round((targetMs - baseMs) / 86400000);
}

export function formatDatePT(ymd: string): string {
  if (!isValidYMD(ymd)) return ymd;
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

export type LicenseStatus = 'Ativo' | 'A expirar' | 'Bloqueado' | 'Expirado' | 'Pendente';

export function computeLicenseEvaluation(
  row: { isPending: boolean; isBlocked: boolean; expiryDate: string | null },
  todayYMD: string
): {
  status: LicenseStatus;
  diasRestantes: number;
  rawDias: number;
  ativo: boolean;
} {
  if (row.isPending) {
    return { status: 'Pendente', diasRestantes: 0, rawDias: 0, ativo: false };
  }

  const rawDias =
    row.expiryDate && isValidYMD(row.expiryDate)
      ? diffDaysYMD(row.expiryDate, todayYMD)
      : -1;
  const diasRestantes = Math.max(0, rawDias);

  if (row.isBlocked) {
    return { status: 'Bloqueado', diasRestantes, rawDias, ativo: false };
  }

  if (rawDias < 0) {
    return { status: 'Expirado', diasRestantes: 0, rawDias, ativo: false };
  }

  if (rawDias <= 5) {
    return { status: 'A expirar', diasRestantes, rawDias, ativo: true };
  }

  return { status: 'Ativo', diasRestantes, rawDias, ativo: true };
}
