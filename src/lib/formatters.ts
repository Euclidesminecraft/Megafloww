export function formatDateMZ(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '—';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateTimeMZ(iso: string | null): string {
  if (!iso) return 'Nunca verificou';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Nunca verificou';
  return new Intl.DateTimeFormat('pt-MZ', {
    timeZone: 'Africa/Maputo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function addDaysClientYMD(baseYMD: string, days: number): string {
  const safeBase = /^\d{4}-\d{2}-\d{2}$/.test(baseYMD)
    ? baseYMD
    : new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Maputo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
  const [y, m, d] = safeBase.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}
