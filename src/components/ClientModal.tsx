import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { addDaysClientYMD } from '../lib/formatters.ts';
import type { ClientItem } from '../types.ts';

interface ClientModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'promote';
  serverDate: string;
  initialClient?: ClientItem | null;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (payload: {
    id?: number;
    name: string;
    phone: string;
    deviceCode: string;
    expiryDate: string;
  }) => void;
}

export function ClientModal({
  open,
  mode,
  serverDate,
  initialClient,
  saving,
  error,
  onClose,
  onSave,
}: ClientModalProps) {
  const defaultExpiry = addDaysClientYMD(serverDate, 30);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [expiryDate, setExpiryDate] = useState(defaultExpiry);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialClient) {
      setName(initialClient.name);
      setPhone(initialClient.phone);
      setDeviceCode(initialClient.deviceCode);
      setExpiryDate(initialClient.expiryDate || defaultExpiry);
    } else if (mode === 'promote' && initialClient) {
      setName('');
      setPhone('');
      setDeviceCode(initialClient.deviceCode);
      setExpiryDate(defaultExpiry);
    } else {
      setName('');
      setPhone('');
      setDeviceCode('');
      setExpiryDate(defaultExpiry);
    }
  }, [open, mode, initialClient, defaultExpiry]);

  if (!open) return null;

  const title =
    mode === 'edit'
      ? 'Editar Cliente'
      : mode === 'promote'
        ? 'Registar Dispositivo Pendente'
        : 'Adicionar Cliente';

  const submitLabel =
    mode === 'edit'
      ? 'Guardar Alterações'
      : mode === 'promote'
        ? 'Ativar Licença'
        : 'Criar Cliente';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      id: initialClient?.id,
      name: name.trim(),
      phone: phone.trim(),
      deviceCode: deviceCode.trim(),
      expiryDate,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
    >
      <div className="w-full sm:max-w-lg mf-card-featured rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1 bg-white/15 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 id="client-modal-title" className="font-display text-lg font-semibold text-white">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="client-name" className="block text-sm font-medium text-slate-200 mb-1.5">
              Nome do cliente
            </label>
            <input
              id="client-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Loja Horizonte Maputo"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0D18] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
            />
          </div>

          <div>
            <label htmlFor="client-phone" className="block text-sm font-medium text-slate-200 mb-1.5">
              Telefone
            </label>
            <input
              id="client-phone"
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ex: +258 84 123 4567"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0D18] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
            />
          </div>

          <div>
            <label htmlFor="client-device" className="block text-sm font-medium text-slate-200 mb-1.5">
              Código do dispositivo
            </label>
            <input
              id="client-device"
              type="text"
              required
              minLength={2}
              maxLength={128}
              readOnly={mode === 'promote'}
              value={deviceCode}
              onChange={(e) => setDeviceCode(e.target.value)}
              placeholder="Ex: MF-8F3A9C12"
              className={`w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0D18] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25 ${
                mode === 'promote' ? 'opacity-75 cursor-not-allowed' : ''
              }`}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="client-expiry" className="text-sm font-medium text-slate-200">
                Data de validade
              </label>
              <button
                type="button"
                onClick={() => setExpiryDate(addDaysClientYMD(serverDate, 30))}
                className="text-xs font-medium text-violet-300 hover:text-violet-200 transition-colors cursor-pointer"
              >
                +30 dias a partir de hoje
              </button>
            </div>
            <input
              id="client-expiry"
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0D18] border border-white/10 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[46px] px-4 rounded-xl bg-[#171A2E] hover:bg-[#1E223B] border border-white/10 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] px-5 rounded-xl mf-nav-active text-sm font-semibold text-white hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'A guardar...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
