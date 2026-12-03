import React from 'react';
import { Trash2, X } from 'lucide-react';
import type { ClientItem } from '../types.ts';

interface ConfirmDeleteModalProps {
  client: ClientItem | null;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  client,
  deleting,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!client) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="w-full sm:max-w-md mf-card rounded-t-3xl sm:rounded-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5 text-rose-400" />
            </div>
            <h2 id="delete-modal-title" className="font-display text-lg font-semibold text-white">
              Apagar registo?
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed mb-5">
          Tem a certeza de que pretende apagar{' '}
          <span className="font-semibold text-white">
            {client.name ? `${client.name} (${client.deviceCode})` : client.deviceCode}
          </span>
          ? Esta ação não pode ser anulada.
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="min-h-[46px] px-4 rounded-xl bg-[#171A2E] hover:bg-[#1E223B] border border-white/10 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="min-h-[46px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            {deleting ? 'A apagar...' : 'Sim, apagar'}
          </button>
        </div>
      </div>
    </div>
  );
}
