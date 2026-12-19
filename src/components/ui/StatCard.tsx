import React from 'react';
import { AlertTriangle, CheckCircle2, TrendingDown, TrendingUp } from 'lucide-react';

export type StatTone = 'default' | 'primary' | 'success' | 'warning' | 'danger';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: StatTone;
  icon?: React.ReactNode;
  statusText?: string;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<StatTone, string> = {
  default: 'text-slate-900 dark:text-white',
  primary: 'text-blue-700 dark:text-blue-400',
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-red-700 dark:text-red-400',
};

const ACCENT: Record<StatTone, string> = {
  default: 'linear-gradient(90deg, #94a3b8 0%, #cbd5e1 100%)',
  primary: 'linear-gradient(90deg, #2563EB 0%, #7C3AED 100%)',
  success: 'linear-gradient(90deg, #34D399 0%, #059669 100%)',
  warning: 'linear-gradient(90deg, #F59E0B 0%, #F97316 100%)',
  danger: 'linear-gradient(90deg, #F43F5E 0%, #DC2626 100%)',
};

const TONE_ICON: Record<Exclude<StatTone, 'default' | 'primary'>, React.ReactNode> = {
  success: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />,
  warning: <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />,
  danger: <TrendingDown className="w-3.5 h-3.5 text-red-700 dark:text-red-400 shrink-0" aria-hidden="true" />,
};

export function StatCard({
  label,
  value,
  subtext,
  tone = 'default',
  icon,
  statusText,
  className = '',
}: StatCardProps) {
  return (
    <div
      className={`feef-stat-card relative overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 transition-colors ${className}`}
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ background: ACCENT[tone] }} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
          {label}
        </span>
        {icon ? (
          <span className="text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true">
            {icon}
          </span>
        ) : tone === 'primary' ? (
          <TrendingUp className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
        ) : tone !== 'default' ? (
          TONE_ICON[tone]
        ) : null}
      </div>

      <div className={`font-mono tabular-nums text-lg sm:text-xl font-bold mt-1.5 tracking-tight ${VALUE_TONE_CLASSES[tone]}`}>
        {value}
      </div>

      {(subtext || statusText) && (
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
          {statusText && (
            <span className={`font-semibold ${VALUE_TONE_CLASSES[tone]}`}>{statusText}</span>
          )}
          {statusText && subtext && <span aria-hidden="true">-</span>}
          {subtext && <span className="truncate">{subtext}</span>}
        </div>
      )}
    </div>
  );
}
