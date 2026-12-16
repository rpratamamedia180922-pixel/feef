import React from 'react';

interface SectionCardProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  noPadding?: boolean;
  className?: string;
}

export function SectionCard({
  title,
  subtitle,
  headerRight,
  children,
  noPadding = false,
  className = '',
}: SectionCardProps) {
  const hasHeader = Boolean(title || subtitle || headerRight);

  return (
    <section
      className={`feef-section-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden ${
        noPadding ? '' : 'p-4 sm:p-5'
      } ${className}`}
    >
      {hasHeader && (
        <div
          className={`flex flex-wrap items-start justify-between gap-3 ${
            noPadding
              ? 'px-4 py-3.5 border-b border-slate-200 dark:border-slate-800'
              : 'mb-3.5'
          }`}
        >
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white tracking-tight">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
