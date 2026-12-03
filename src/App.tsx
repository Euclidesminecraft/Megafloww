import React, { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  LayoutGrid,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { ApiGuideView } from './components/ApiGuideView.tsx';
import { ClientList, type ClientFilter } from './components/ClientList.tsx';
import { ClientModal } from './components/ClientModal.tsx';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal.tsx';
import { LoginView } from './components/LoginView.tsx';
import { PendingList } from './components/PendingList.tsx';
import { StatsGrid } from './components/StatsGrid.tsx';
import { formatDateMZ } from './lib/formatters.ts';
import type { AuthMode, ClientItem, DashboardData } from './types.ts';

type ActiveTab = 'clientes' | 'pendentes' | 'api';

export default function App() {
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [authInitError, setAuthInitError] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');

  const [activeTab, setActiveTab] = useState<ActiveTab>('clientes');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('todos');
  const [busyId, setBusyId] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'promote'>('create');
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<ClientItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const loadAuthMode = useCallback(async () => {
    setAuthLoading(true);
    setAuthInitError('');
    try {
      const res = await fetch('/api/auth/mode');
      const rawText = await res.text();
      let data: { mode?: AuthMode; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { mode?: AuthMode; error?: string };
      } catch {
        setAuthMode('env');
        setAuthInitError(`API indisponível no servidor (HTTP ${res.status}).`);
        return;
      }
      if (!res.ok) {
        setAuthMode('env');
        setAuthInitError(data.error || `Erro ao contactar servidor (HTTP ${res.status}).`);
        return;
      }
      setAuthMode(data.mode || 'env');
    } catch {
      setAuthMode('env');
      setAuthInitError('Não foi possível contactar o servidor.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthMode();
  }, [loadAuthMode]);

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    setDataError('');
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setToken(null);
        setDashboard(null);
        return;
      }
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setDataError(err.error || 'Erro ao carregar dados.');
        return;
      }
      const data = (await res.json()) as DashboardData;
      setDashboard(data);
    } catch {
      setDataError('Falha de ligação ao servidor.');
    } finally {
      setLoadingData(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchDashboard();
    }
  }, [token, fetchDashboard]);

  function handleLogout() {
    setToken(null);
    setDashboard(null);
    loadAuthMode();
  }

  function openCreateModal() {
    setModalMode('create');
    setEditingClient(null);
    setModalError('');
    setModalOpen(true);
  }

  function openEditModal(client: ClientItem) {
    setModalMode('edit');
    setEditingClient(client);
    setModalError('');
    setModalOpen(true);
  }

  function openPromoteModal(pendingItem: ClientItem) {
    setModalMode('promote');
    setEditingClient(pendingItem);
    setModalError('');
    setModalOpen(true);
  }

  async function handleSaveClient(payload: {
    id?: number;
    name: string;
    phone: string;
    deviceCode: string;
    expiryDate: string;
  }) {
    if (!token) return;
    setModalSaving(true);
    setModalError('');

    try {
      const isEdit = modalMode === 'edit' && payload.id;
      const url = isEdit ? `/api/admin/clients/${payload.id}` : '/api/admin/clients';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: payload.name,
          phone: payload.phone,
          deviceCode: payload.deviceCode,
          expiryDate: payload.expiryDate,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        setToken(null);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setModalError(data.error || 'Não foi possível guardar o cliente.');
        return;
      }

      setModalOpen(false);
      await fetchDashboard();
      showToast(
        modalMode === 'edit'
          ? 'Dados do cliente atualizados.'
          : modalMode === 'promote'
            ? 'Dispositivo associado e licença ativada.'
            : 'Cliente adicionado com sucesso.'
      );
      if (modalMode === 'promote') {
        setActiveTab('clientes');
      }
    } catch {
      setModalError('Erro de ligação ao guardar.');
    } finally {
      setModalSaving(false);
    }
  }

  async function handleRenew(client: ClientItem) {
    if (!token) return;
    setBusyId(client.id);
    try {
      const res = await fetch(`/api/admin/clients/${client.id}/renew`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setToken(null);
        return;
      }
      if (!res.ok) {
        showToast('Erro ao renovar licença.', 'err');
        return;
      }
      await fetchDashboard();
      showToast(`Licença de ${client.name} renovada por +30 dias.`);
    } catch {
      showToast('Erro ao renovar licença.', 'err');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleBlock(client: ClientItem) {
    if (!token) return;
    setBusyId(client.id);
    const action = client.isBlocked ? 'unblock' : 'block';
    try {
      const res = await fetch(`/api/admin/clients/${client.id}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setToken(null);
        return;
      }
      if (!res.ok) {
        showToast('Erro ao alterar bloqueio.', 'err');
        return;
      }
      await fetchDashboard();
      showToast(
        client.isBlocked
          ? `${client.name} desbloqueado.`
          : `${client.name} bloqueado de imediato.`
      );
    } catch {
      showToast('Erro ao alterar bloqueio.', 'err');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!token || !deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/clients/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        setToken(null);
        return;
      }
      if (!res.ok) {
        showToast('Não foi possível apagar o registo.', 'err');
        return;
      }
      setDeleteTarget(null);
      await fetchDashboard();
      showToast('Registo apagado.');
    } catch {
      showToast('Erro ao apagar registo.', 'err');
    } finally {
      setDeleting(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#08090F] flex items-center justify-center px-4">
        <div className="text-sm text-slate-400">A carregar MegaFlow Licenças...</div>
      </div>
    );
  }

  if (!token) {
    return (
      <LoginView
        mode={authMode || 'env'}
        initialError={authInitError}
        onAuthenticated={(newToken) => setToken(newToken)}
      />
    );
  }

  const stats = dashboard?.stats || {
    total: 0,
    ativos: 0,
    aExpirar: 0,
    bloqueados: 0,
    expirados: 0,
    pendentes: 0,
  };
  const serverDate = dashboard?.serverDate || '';

  const pageTitle =
    activeTab === 'clientes'
      ? 'Painel de Licenças'
      : activeTab === 'pendentes'
        ? 'Dispositivos Pendentes'
        : 'API Pública';

  return (
    <div className="min-h-screen bg-[#08090F] text-slate-100 md:p-4 lg:p-6">
      <div className="max-w-[1440px] mx-auto mf-shell md:rounded-3xl min-h-screen md:min-h-[calc(100vh-3rem)] flex flex-col md:flex-row overflow-hidden">
        {/* Desktop Slim Glowing Sidebar Rail */}
        <aside className="hidden md:flex w-[76px] shrink-0 flex-col items-center justify-between py-5 border-r border-white/8 bg-[#0A0C15]">
          <div className="flex flex-col items-center gap-6">
            <div
              className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500/25 to-violet-600/35 border border-violet-400/35 flex items-center justify-center"
              title="MegaFlow Licenças"
            >
              <ShieldCheck className="w-5 h-5 text-violet-300" />
            </div>

            <nav aria-label="Navegação principal" className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('clientes')}
                title="Clientes e Painel"
                aria-label="Clientes e Painel"
                className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  activeTab === 'clientes'
                    ? 'mf-nav-active text-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <LayoutGrid className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pendentes')}
                title="Dispositivos Pendentes"
                aria-label="Dispositivos Pendentes"
                className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  activeTab === 'pendentes'
                    ? 'mf-nav-active text-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Smartphone className="w-5 h-5" />
                {stats.pendentes > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-violet-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                    {stats.pendentes}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('api')}
                title="API Pública"
                aria-label="API Pública"
                className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                  activeTab === 'api'
                    ? 'mf-nav-active text-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Code2 className="w-5 h-5" />
              </button>
            </nav>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Terminar sessão"
            aria-label="Terminar sessão"
            className="w-11 h-11 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
          {/* Top Header Bar */}
          <header className="sticky top-0 z-30 h-14 md:h-16 px-4 sm:px-6 border-b border-white/8 bg-[#0C0E18]/90 backdrop-blur-md flex items-center justify-between gap-3 sm:gap-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg mf-nav-active flex items-center justify-center md:hidden shrink-0">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                  {pageTitle}
                </h1>
              </div>
            </div>

            {/* Desktop Centered Search Bar (matching reference layout) */}
            <div className="hidden md:flex flex-1 max-w-md relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar cliente, telefone ou código..."
                aria-label="Pesquisar cliente, telefone ou código"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#151828] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/70"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={fetchDashboard}
                disabled={loadingData}
                aria-label="Atualizar dados"
                title="Atualizar dados"
                className="min-w-[44px] min-h-[44px] md:min-w-[40px] md:min-h-[40px] rounded-xl bg-[#151828] hover:bg-[#1C2036] border border-white/10 flex items-center justify-center text-slate-300 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[44px] md:min-h-[40px] px-3.5 sm:px-4 rounded-xl mf-nav-active text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Novo Cliente</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sair"
                title="Terminar sessão"
                className="md:hidden min-w-[44px] min-h-[44px] rounded-xl bg-[#151828] border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto">
            {/* Mobile Search Input */}
            {activeTab !== 'api' && (
              <div className="md:hidden relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Pesquisar cliente, telefone ou código..."
                  aria-label="Pesquisar cliente, telefone ou código"
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#151828] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400/70"
                />
              </div>
            )}

            {dataError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-3"
              >
                <span>{dataError}</span>
                <button
                  type="button"
                  onClick={fetchDashboard}
                  className="text-xs font-semibold underline shrink-0 cursor-pointer"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            {activeTab === 'clientes' && (
              <>
                <StatsGrid stats={stats} />
                {serverDate && (
                  <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                    <span>Data oficial do servidor (Moçambique): {formatDateMZ(serverDate)}</span>
                    {stats.pendentes > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('pendentes')}
                        className="text-violet-300 hover:text-violet-200 font-medium cursor-pointer tabular-nums"
                      >
                        {stats.pendentes} dispositivo{stats.pendentes === 1 ? '' : 's'} pendente
                        {stats.pendentes === 1 ? '' : 's'} →
                      </button>
                    )}
                  </div>
                )}
                <ClientList
                  clients={dashboard?.clients || []}
                  search={search}
                  filter={filter}
                  busyId={busyId}
                  onFilterChange={setFilter}
                  onAddNew={openCreateModal}
                  onRenew={handleRenew}
                  onToggleBlock={handleToggleBlock}
                  onEdit={openEditModal}
                  onDelete={(c) => setDeleteTarget(c)}
                />
              </>
            )}

            {activeTab === 'pendentes' && (
              <PendingList
                pending={dashboard?.pending || []}
                search={search}
                busyId={busyId}
                onPromote={openPromoteModal}
                onDelete={(p) => setDeleteTarget(p)}
              />
            )}

            {activeTab === 'api' && <ApiGuideView onRefreshDashboard={fetchDashboard} />}
          </main>
        </div>

        {/* Mobile Bottom Navigation Bar (compact 56px height) */}
        <nav
          aria-label="Navegação móvel"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#0D101B]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-3"
        >
          <button
            type="button"
            onClick={() => setActiveTab('clientes')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              activeTab === 'clientes' ? 'text-violet-300' : 'text-slate-400'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span>Clientes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pendentes')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              activeTab === 'pendentes' ? 'text-violet-300' : 'text-slate-400'
            }`}
          >
            <div className="relative">
              <Smartphone className="w-5 h-5" />
              {stats.pendentes > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded bg-violet-600 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {stats.pendentes}
                </span>
              )}
            </div>
            <span>Pendentes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('api')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              activeTab === 'api' ? 'text-violet-300' : 'text-slate-400'
            }`}
          >
            <Code2 className="w-5 h-5" />
            <span>API</span>
          </button>
        </nav>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-16 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-xl px-4 py-3 text-sm font-medium shadow-xl border ${
            toast.tone === 'err'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
              : 'bg-[#16192E]/95 border-violet-400/40 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}

      <ClientModal
        open={modalOpen}
        mode={modalMode}
        serverDate={serverDate}
        initialClient={editingClient}
        saving={modalSaving}
        error={modalError}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveClient}
      />

      <ConfirmDeleteModal
        client={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
