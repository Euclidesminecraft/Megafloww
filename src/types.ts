export type LicenseStatus = 'Ativo' | 'A expirar' | 'Bloqueado' | 'Expirado' | 'Pendente';

export interface ClientItem {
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

export interface DashboardStats {
  total: number;
  ativos: number;
  aExpirar: number;
  bloqueados: number;
  expirados: number;
  pendentes: number;
}

export interface DashboardData {
  serverDate: string;
  stats: DashboardStats;
  clients: ClientItem[];
  pending: ClientItem[];
}

export type AuthMode = 'env' | 'claimed' | 'setup_required';
