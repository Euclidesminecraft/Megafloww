import React from 'react';
import type { DashboardStats } from '../types.ts';

interface StatsGridProps {
  stats: DashboardStats;
}

export function StatsGrid({ stats }: StatsGridProps) {
  const activePct = stats.total > 0 ? Math.round((stats.ativos / stats.total) * 100) : 0;
  const blockedRatio = stats.total > 0 ? Math.min(1, stats.bloqueados / stats.total) : 0;
  const arcCircumference = 188.5;
  const arcOffset = arcCircumference * (1 - blockedRatio);

  return (
    <section aria-label="Resumo de licenças" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
      {/* Card 1: Total de Clientes (inspired by Total Users card) */}
      <div className="mf-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[148px]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs sm:text-sm font-medium text-slate-300">Total de Clientes</span>
          <span className="text-xs text-slate-500 font-mono tabular-nums">100%</span>
        </div>

        <div className="my-2">
          <svg viewBox="0 0 180 46" className="w-full h-11 overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="mf-wave-blue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366F1" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M2 38 C 28 34, 42 20, 62 24 C 82 28, 98 10, 122 14 C 144 18, 160 8, 178 4 L 178 46 L 2 46 Z"
              fill="url(#mf-wave-blue)"
            />
            <path
              d="M2 38 C 28 34, 42 20, 62 24 C 82 28, 98 10, 122 14 C 144 18, 160 8, 178 4"
              fill="none"
              stroke="#818CF8"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="62" cy="24" r="3" fill="#0C0E18" stroke="#A5B4FC" strokeWidth="2" />
            <circle cx="122" cy="14" r="3" fill="#0C0E18" stroke="#A5B4FC" strokeWidth="2" />
          </svg>
        </div>

        <div className="flex items-end justify-between gap-2">
          <div className="flex items-end gap-1 h-5" aria-hidden="true">
            <span className="w-1.5 h-2.5 rounded-sm bg-indigo-500/45" />
            <span className="w-1.5 h-4 rounded-sm bg-indigo-400/70" />
            <span className="w-1.5 h-5 rounded-sm bg-violet-400" />
            <span className="w-1.5 h-3.5 rounded-sm bg-indigo-400/60" />
            <span className="w-1.5 h-4.5 rounded-sm bg-indigo-500/50" />
          </div>
          <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
            {stats.total}
          </span>
        </div>
      </div>

      {/* Card 2: Clientes Ativos (highlighted violet glow card matching Revenue Growth) */}
      <div className="mf-card-featured rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[148px]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs sm:text-sm font-medium text-white">Ativos</span>
          <span className="text-xs font-medium text-emerald-300 tabular-nums">{activePct}%</span>
        </div>

        <div className="my-2">
          <svg viewBox="0 0 180 46" className="w-full h-11 overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id="mf-wave-violet" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#A855F7" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path
              d="M2 40 C 24 38, 38 24, 58 26 C 78 28, 92 12, 114 14 C 136 16, 154 22, 178 6 L 178 46 L 2 46 Z"
              fill="url(#mf-wave-violet)"
            />
            <path
              d="M2 40 C 24 38, 38 24, 58 26 C 78 28, 92 12, 114 14 C 136 16, 154 22, 178 6"
              fill="none"
              stroke="#D8B4FE"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx="114" cy="14" r="4" fill="#FFFFFF" />
            <circle cx="114" cy="14" r="8" fill="#C084FC" fillOpacity="0.32" />
          </svg>
        </div>

        <div className="flex items-end justify-between gap-2">
          <span className="text-xs text-violet-200/80">Licenças válidas</span>
          <span className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
            {stats.ativos}
          </span>
        </div>
      </div>

      {/* Card 3: A Expirar em 5 Dias (matching New Subscriptions bar chart card) */}
      <div className="mf-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[148px]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs sm:text-sm font-medium text-slate-300">A Expirar (5 dias)</span>
          <span className="text-xs text-amber-300 tabular-nums">Atenção</span>
        </div>

        <div className="my-2 flex items-end gap-2 h-11 px-1" aria-hidden="true">
          {[36, 54, 82, 46, 68, 92].map((heightPct, idx) => (
            <div key={idx} className="flex-1 h-full flex flex-col justify-end rounded-t-sm bg-white/[0.04]">
              <div
                style={{ height: `${heightPct}%` }}
                className="w-full rounded-t-sm bg-gradient-to-t from-violet-600 via-indigo-500 to-amber-400/85"
              />
            </div>
          ))}
        </div>

        <div className="flex items-end justify-between gap-2">
          <span className="text-xs text-slate-400">Renovação próxima</span>
          <span className="font-display text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums leading-none">
            {stats.aExpirar}
          </span>
        </div>
      </div>

      {/* Card 4: Bloqueados (matching Retention Rate radial arc gauge card) */}
      <div className="mf-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-h-[148px]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs sm:text-sm font-medium text-slate-300">Bloqueados</span>
          {stats.expirados > 0 && (
            <span className="text-xs text-slate-400 tabular-nums">
              {stats.expirados} expirado{stats.expirados === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <div className="my-1 flex items-center justify-center">
          <div className="relative w-28 h-16 flex items-end justify-center">
            <svg viewBox="0 0 140 80" className="w-full h-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="mf-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6366F1" />
                  <stop offset="65%" stopColor="#A855F7" />
                  <stop offset="100%" stopColor="#F43F5E" />
                </linearGradient>
              </defs>
              <path
                d="M 10 70 A 60 60 0 0 1 130 70"
                fill="none"
                stroke="rgba(255,255,255,0.09)"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="M 10 70 A 60 60 0 0 1 130 70"
                fill="none"
                stroke="url(#mf-arc-grad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={arcCircumference}
                strokeDashoffset={stats.bloqueados > 0 ? Math.min(arcCircumference - 16, arcOffset) : arcCircumference - 8}
              />
            </svg>
            <span className="absolute bottom-0 font-display text-2xl sm:text-3xl font-bold text-white tabular-nums leading-none">
              {stats.bloqueados}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Acesso suspenso</span>
          <span className="text-rose-300 tabular-nums">
            {stats.total > 0 ? `${Math.round(blockedRatio * 100)}%` : '0%'}
          </span>
        </div>
      </div>
    </section>
  );
}
