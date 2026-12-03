import React from 'react';
import { Smartphone, Trash2, UserPlus } from 'lucide-react';
import { formatDateTimeMZ } from '../lib/formatters.ts';
import type { ClientItem } from '../types.ts';

interface PendingListProps {
  pending: ClientItem[];
  search: string;
  busyId: number | null;
  onPromote: (item: ClientItem) => void;
  onDelete: (item: ClientItem) => void;
}

export function PendingList({
  pending,
  search,
  busyId,
  onPromote,
  onDelete,
}: PendingListProps) {
  const query = search.trim().toLowerCase();
  const filtered = pending.filter((p) =>
    query ? p.deviceCode.toLowerCase().includes(query) : true
  );

  return (
    <section className="mf-card rounded-2xl overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-white/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-white">
            Dispositivos Pendentes
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Códigos desconhecidos que contactaram a API e aguardam registo.
          </p>
        </div>
        <span className="text-xs font-medium text-violet-300 tabular-nums">
          {filtered.length} pendente{filtered.length === 1 ? '' : 's'}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto mb-3">
            <Smartphone className="w-5 h-5 text-slate-400" />
          </div>
          <p className="text-sm text-slate-300 font-medium">
            {pending.length === 0
              ? 'Nenhum dispositivo pendente neste momento.'
              : 'Nenhum código pendente corresponde à pesquisa.'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Quando um telemóvel com a aplicação Android abrir pela primeira vez sem licença, o
            código do dispositivo aparecerá aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/8">
          {filtered.map((item) => {
            const isBusy = busyId === item.id;
            return (
              <article
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-white break-all">
                      {item.deviceCode}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 tabular-nums">
                    <span>Último contacto: {formatDateTimeMZ(item.lastCheckInAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.checkInCount} tentativa{item.checkInCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onPromote(item)}
                    className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial px-4 rounded-xl mf-nav-active text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>Associar Cliente</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDelete(item)}
                    aria-label={`Apagar ${item.deviceCode}`}
                    className="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-medium text-rose-200 inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Apagar</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
