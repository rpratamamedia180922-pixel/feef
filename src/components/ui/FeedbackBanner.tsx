import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type FeedbackTone = 'info' | 'success' | 'warning' | 'error';

interface FeedbackBannerProps {
  tone?: FeedbackTone;
  title?: string;
  message: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const TONE_STYLE: Record<FeedbackTone, string> = {
  info: 'bg-blue-50 dark:bg-blue-950/35 border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-200',
  success:
    'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200',
  warning:
    'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200',
  error: 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200',
};

const TONE_ICON: Record<FeedbackTone, React.ReactNode> = {
  info: <Info className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />,
  success: (
    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
  ),
  warning: (
    <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
  ),
  error: <AlertCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />,
};

export function FeedbackBanner({
  tone = 'info',
  title,
  message,
  action,
  onDismiss,
  className = '',
}: FeedbackBannerProps) {
  const ariaRole = tone === 'error' || tone === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={ariaRole}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={`px-3.5 py-2.5 border rounded-md flex flex-wrap items-start justify-between gap-3 text-xs ${TONE_STYLE[tone]} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {TONE_ICON[tone]}
        <div className="min-w-0 leading-relaxed">
          {title && <span className="font-semibold mr-1.5">{title}:</span>}
          <span>{message}</span>
        </div>
      </div>

      {(action || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0">
          {action}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
