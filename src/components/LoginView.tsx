import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { AuthMode } from '../types.ts';

interface LoginViewProps {
  mode: AuthMode;
  initialError?: string;
  onAuthenticated: (token: string) => void;
}

export function LoginView({ mode, initialError = '', onAuthenticated }: LoginViewProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);

  const isSetup = mode === 'setup_required';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (isSetup) {
      if (password.trim().length < 6) {
        setError('A palavra-passe deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As palavras-passe não coincidem.');
        return;
      }
    } else if (!password) {
      setError('Introduza a palavra-passe de administrador.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const rawText = await res.text();
      let data: { token?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { token?: string; error?: string };
      } catch {
        setError(`O servidor devolveu uma resposta inesperada (HTTP ${res.status}).`);
        return;
      }
      if (!res.ok || !data.token) {
        setError(data.error || `Falha na autenticação (HTTP ${res.status}).`);
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Não foi possível contactar o servidor.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Conta Google não autorizada.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('Não foi possível concluir o início de sessão com Google.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#08090F] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md mf-card-featured rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl mf-nav-active flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold text-white tracking-tight">
              MegaFlow Licenças
            </h1>
            <p className="text-xs text-slate-400">
              {isSetup
                ? 'Defina a palavra-passe inicial de administrador'
                : 'Acesso restrito ao administrador'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-password"
              className="block text-sm font-medium text-slate-200 mb-1.5"
            >
              {isSetup ? 'Nova palavra-passe' : 'Palavra-passe de administrador'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder="Introduza a palavra-passe..."
                className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#0D101E] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-200 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="admin-password-confirm"
                className="block text-sm font-medium text-slate-200 mb-1.5"
              >
                Confirmar palavra-passe
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Repita a palavra-passe..."
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#0D101E] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/25"
                />
              </div>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                Pode também definir <code className="text-violet-300">ADMIN_PASSWORD</code> nas
                definições de ambiente (Secrets) a qualquer momento.
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl mf-nav-active text-sm font-semibold text-white hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'A verificar...'
              : isSetup
                ? 'Guardar e Entrar'
                : 'Entrar no Painel'}
          </button>
        </form>

        <div className="mt-5 pt-5 border-t border-white/8">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full min-h-[44px] rounded-xl bg-[#16192C] hover:bg-[#1C2038] border border-white/10 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            Entrar com conta Google autorizada
          </button>
        </div>
      </div>
    </div>
  );
}
