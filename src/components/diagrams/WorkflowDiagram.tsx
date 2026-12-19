import React from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';

export interface WorkflowStep {
  id: string;
  stepNumber: string;
  title: string;
  subtitle: string;
  metric?: string;
  metricNote?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  icon?: React.ReactNode;
  onClick?: () => void;
}

interface WorkflowDiagramProps {
  title?: string;
  subtitle?: string;
  steps: WorkflowStep[];
  className?: string;
}

const TONE_RING: Record<NonNullable<WorkflowStep['tone']>, string> = {
  primary: 'border-[#a9c9ed] dark:border-blue-900/70',
  success: 'border-[#a9d4b7] dark:border-emerald-900/70',
  warning: 'border-[#f5c88a] dark:border-amber-900/70',
  danger: 'border-[#e8b0b0] dark:border-red-900/70',
  neutral: 'border-slate-200 dark:border-slate-800',
};

const TONE_NUM: Record<NonNullable<WorkflowStep['tone']>, string> = {
  primary: 'text-[#0854a0] dark:text-blue-400',
  success: 'text-[#0b5d2e] dark:text-emerald-400',
  warning: 'text-[#c85a00] dark:text-amber-400',
  danger: 'text-[#8b0000] dark:text-red-400',
  neutral: 'text-[#475e75] dark:text-slate-400',
};

const TONE_BG: Record<NonNullable<WorkflowStep['tone']>, string> = {
  primary: 'linear-gradient(180deg, #ebf5fe 0%, #d9ebfb 100%)',
  success: 'linear-gradient(180deg, #edf7f1 0%, #d9eee2 100%)',
  warning: 'linear-gradient(180deg, #fff8ee 0%, #fde9cf 100%)',
  danger: 'linear-gradient(180deg, #fff4f4 0%, #fbe3e3 100%)',
  neutral: 'linear-gradient(180deg, #f8fafc 0%, #eef2f6 100%)',
};

export function WorkflowDiagram({ title, subtitle, steps, className = '' }: WorkflowDiagramProps) {
  if (steps.length === 0) return null;

  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3 ${className}`}
    >
      {(title || subtitle) && (
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            {title && (
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
            )}
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
            {steps.length} tahap
          </span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-stretch gap-2">
        {steps.map((step, idx) => {
          const tone = step.tone ?? 'neutral';
          const isInteractive = typeof step.onClick === 'function';
          const Tag = isInteractive ? 'button' : 'div';
          return (
            <React.Fragment key={step.id}>
              <Tag
                {...(isInteractive ? { type: 'button' as const, onClick: step.onClick } : {})}
                className={`flex-1 min-w-0 text-left p-3 rounded-md border transition-all flex flex-col justify-between gap-2 ${TONE_RING[tone]} ${isInteractive ? 'hover:brightness-[0.98] hover:shadow-sm cursor-pointer' : ''}`}
                style={{ background: TONE_BG[tone] }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[11px] font-semibold ${TONE_NUM[tone]}`}>
                      {step.stepNumber}
                    </span>
                    {step.icon && <span className="text-slate-400 dark:text-slate-500 shrink-0">{step.icon}</span>}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {step.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{step.subtitle}</p>
                </div>

                {(step.metric || step.metricNote) && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                    {step.metric && (
                      <div className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {step.metric}
                      </div>
                    )}
                    {step.metricNote && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{step.metricNote}</div>
                    )}
                  </div>
                )}
              </Tag>

              {idx < steps.length - 1 && (
                <div className="flex items-center justify-center shrink-0 text-slate-400 dark:text-slate-500 py-0.5 lg:py-0">
                  <ArrowRight className="w-4 h-4 hidden lg:block" aria-hidden="true" />
                  <ArrowDown className="w-4 h-4 lg:hidden" aria-hidden="true" />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
