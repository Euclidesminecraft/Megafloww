import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { formatDateMZ, formatDateTimeMZ } from '../lib/formatters.ts';
import type { ClientItem, LicenseStatus } from '../types.ts';

export type ClientFilter = 'todos' | 'ativos' | 'expirar' | 'bloqueados';

interface ClientListProps {
  clients: ClientItem[];
  search: string;
  filter: ClientFilter;
  busyId: number | null;
  onFilterChange: (filter: ClientFilter) => void;
  onAddNew: () => void;
  onRenew: (client: ClientItem) => void;
  onToggleBlock: (client: ClientItem) => void;
  onEdit: (client: ClientItem) => void;
  onDelete: (client: ClientItem) => void;
}

function StatusLabel({ status, diasRestantes }: { status: LicenseStatus; diasRestantes: number }) {
  if (status === 'Ativo') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Ativo</span>
        <span className="text-slate-500 tabular-nums">· {diasRestantes}d</span>
      </span>
    );
  }
  if (status === 'A expirar') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>A expirar</span>
        <span className="text-amber-200/80 tabular-nums">
          · {diasRestantes === 0 ? 'hoje' : `${diasRestantes}d`}
        </span>
      </span>
    );
  }
  if (status === 'Bloqueado') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
        <Ban className="w-3.5 h-3.5 shrink-0" />
        <span>Bloqueado</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-300">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Expirado</span>
    </span>
  );
}

export function ClientList({
  clients,
  search,
  filter,
  busyId,
  onFilterChange,
  onAddNew,
  onRenew,
  onToggleBlock,
  onEdit,
  onDelete,
}: ClientListProps) {
  const query = search.trim().toLowerCase();

  const filtered = clients.filter((c) => {
    if (filter === 'ativos' && c.status !== 'Ativo' && c.status !== 'A expirar') return false;
    if (filter === 'expirar' && c.status !== 'A expirar') return false;
    if (filter === 'bloqueados' && c.status !== 'Bloqueado' && c.status !== 'Expirado') return false;
    if (!query) return true;
    return (
      c.name.toLowerCase().includes(query) ||
      c.phone.toLowerCase().includes(query) ||
      c.deviceCode.toLowerCase().includes(query)
    );
  });

  const filterTabs: { id: ClientFilter; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'ativos', label: 'Ativos' },
    { id: 'expirar', label: 'A expirar' },
    { id: 'bloqueados', label: 'Bloqueados' },
  ];

  return (
    <section className="mf-card rounded-2xl overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-white/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-white">
            Clientes Registados
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            A mostrar {filtered.length} de {clients.length} cliente{clients.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0D18] border border-white/8 overflow-x-auto max-w-full">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-violet-600/80 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm text-slate-300 font-medium">
            {clients.length === 0
              ? 'Ainda não existem clientes registados.'
              : 'Nenhum cliente corresponde à pesquisa ou filtro selecionado.'}
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {clients.length === 0
              ? 'Adicione o primeiro cliente ou aguarde que um dispositivo Android contacte a API.'
              : 'Tente limpar a pesquisa ou selecionar outro estado.'}
          </p>
          {clients.length === 0 && (
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl mf-nav-active text-sm font-medium text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Primeiro Cliente</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Card List */}
          <div className="divide-y divide-white/8 lg:hidden">
            {filtered.map((client) => {
              const isBusy = busyId === client.id;
              return (
                <article key={client.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-white truncate">
                        {client.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mt-0.5">
                        <span>{client.phone || 'Sem telefone'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-300">{client.deviceCode}</span>
                      </div>
                    </div>
                    <div className="shrink-0 pt-0.5">
                      <StatusLabel status={client.status} diasRestantes={client.diasRestantes} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span>
                      Validade:{' '}
                      <strong className="font-mono tabular-nums text-slate-200 font-medium">
                        {formatDateMZ(client.expiryDate)}
                      </strong>
                    </span>
                    <span className="tabular-nums">
                      Último check-in: {formatDateTimeMZ(client.lastCheckInAt)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRenew(client)}
                      className="min-h-[44px] px-3 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-400/30 text-xs font-medium text-violet-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Renovar +30 dias</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleBlock(client)}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer ${
                        client.isBlocked
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/30 text-emerald-200'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/30 text-amber-200'
                      }`}
                    >
                      {client.isBlocked ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Desbloquear</span>
                        </>
                      ) : (
                        <>
                          <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                          <span>Bloquear agora</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onEdit(client)}
                      className="min-h-[44px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDelete(client)}
                      className="min-h-[44px] px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-medium text-rose-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Apagar</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop High-Density Table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                  <th className="py-3.5 px-5">Cliente</th>
                  <th className="py-3.5 px-4">Dispositivo</th>
                  <th className="py-3.5 px-4">Validade</th>
                  <th className="py-3.5 px-4">Estado</th>
                  <th className="py-3.5 px-4">Último Check-in</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {filtered.map((client) => {
                  const isBusy = busyId === client.id;
                  return (
                    <tr key={client.id} className="hover:bg-white/[0.025] transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-white">{client.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {client.phone || 'Sem telefone'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-300">
                        {client.deviceCode}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-200">
                        {formatDateMZ(client.expiryDate)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusLabel status={client.status} diasRestantes={client.diasRestantes} />
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums text-slate-400">
                        {formatDateTimeMZ(client.lastCheckInAt)}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRenew(client)}
                            className="h-9 px-3 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/30 text-xs font-medium text-violet-200 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Renovar +30 dias
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onToggleBlock(client)}
                            className={`h-9 px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer ${
                              client.isBlocked
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/30 text-emerald-200'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/30 text-amber-200'
                            }`}
                          >
                            {client.isBlocked ? 'Desbloquear' : 'Bloquear agora'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onEdit(client)}
                            className="h-9 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onDelete(client)}
                            className="h-9 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/25 text-xs font-medium text-rose-200 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            Apagar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
