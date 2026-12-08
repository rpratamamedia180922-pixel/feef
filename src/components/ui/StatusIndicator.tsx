import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Info, XCircle } from 'lucide-react';

export type StatusKind = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusIndicatorProps {
  kind: StatusKind;
  label: string;
  className?: string;
}

const TEXT_CLASSES: Record<StatusKind, string> = {
  success: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  danger: 'text-red-700 dark:text-red-400',
  info: 'text-blue-700 dark:text-blue-400',
  neutral: 'text-slate-600 dark:text-slate-400',
};

const ICON_MAP: Record<StatusKind, React.ReactNode> = {
  success: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  warning: <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  danger: <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  info: <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
  neutral: <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
};

export function StatusIndicator({ kind, label, className = '' }: StatusIndicatorProps) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${TEXT_CLASSES[kind]} ${className}`}>
      {ICON_MAP[kind]}
      <span>{label}</span>
    </span>
  );
}
