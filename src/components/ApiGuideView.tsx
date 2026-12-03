import React, { useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';

interface ApiGuideViewProps {
  onRefreshDashboard: () => void;
}

export function ApiGuideView({ onRefreshDashboard }: ApiGuideViewProps) {
  const [testDevice, setTestDevice] = useState('ANDROID-TESTE-01');
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [responseJson, setResponseJson] = useState<string>('');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const safeDevice = encodeURIComponent(testDevice.trim() || 'ANDROID-TESTE-01');
  const fullUrl = `${origin}/api/licenca?device=${safeDevice}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some iframe contexts
    }
  }

  async function handleTestApi(e: React.FormEvent) {
    e.preventDefault();
    setTesting(true);
    try {
      const res = await fetch(`/api/licenca?device=${safeDevice}`);
      const json = await res.json();
      setResponseJson(JSON.stringify(json, null, 2));
      onRefreshDashboard();
    } catch {
      setResponseJson(JSON.stringify({ erro: 'Falha ao testar API' }, null, 2));
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="mf-card rounded-2xl p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="font-display text-base sm:text-lg font-semibold text-white">
          API Pública para a Aplicação Android
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          A aplicação Android deve fazer um pedido <code className="text-violet-300">GET</code> com
          o código único do dispositivo. A validação usa sempre a data oficial do servidor
          (Moçambique UTC+2).
        </p>
      </div>

      <div className="rounded-xl bg-[#0B0D18] border border-white/10 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">URL de exemplo</span>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar ligação'}</span>
          </button>
        </div>
        <div className="font-mono text-xs text-violet-200 break-all select-all">{fullUrl}</div>
      </div>

      <form onSubmit={handleTestApi} className="space-y-3">
        <label htmlFor="api-test-device" className="block text-sm font-medium text-slate-200">
          Testar chamada em tempo real
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="api-test-device"
            type="text"
            value={testDevice}
            onChange={(e) => setTestDevice(e.target.value)}
            placeholder="Código do dispositivo..."
            className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0B0D18] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            disabled={testing}
            className="min-h-[46px] px-5 rounded-xl mf-nav-active text-sm font-semibold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            <span>{testing ? 'A testar...' : 'Testar API'}</span>
          </button>
        </div>
      </form>

      {responseJson && (
        <div className="rounded-xl bg-[#0B0D18] border border-white/10 p-4">
          <div className="text-xs font-medium text-slate-400 mb-2">Resposta JSON do servidor</div>
          <pre className="font-mono text-xs text-emerald-300 overflow-x-auto leading-relaxed">
            {responseJson}
          </pre>
        </div>
      )}
    </section>
  );
}
