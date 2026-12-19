import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { BarChart3, Lightbulb } from 'lucide-react';
import { withSapChartDefaults } from '../lib/chartTheme';

export interface ChartHighlight {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'info';
}

interface EChartBoxProps {
  option: EChartsOption;
  height?: number | string;
  darkMode?: boolean;
  className?: string;
  ariaLabel?: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  onChartClick?: (params: { data?: unknown; name?: string; seriesName?: string }) => void;
  title?: string;
  subtitle?: string;
  insight?: string;
  highlights?: ChartHighlight[];
  footnote?: string;
  compact?: boolean;
}

const toneClass: Record<NonNullable<ChartHighlight['tone']>, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  positive: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  negative: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900',
  warning: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  info: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900',
};

export function EChartBox({
  option,
  height = 300,
  darkMode = false,
  className = '',
  ariaLabel = 'Interactive data chart',
  isEmpty = false,
  emptyMessage = 'Belum ada data untuk filter ini.',
  onChartClick,
  title,
  subtitle,
  insight,
  highlights,
  footnote,
  compact = true,
}: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const clickHandlerRef = useRef(onChartClick);
  clickHandlerRef.current = onChartClick;

  useEffect(() => {
    if (!containerRef.current || isEmpty) return;
    if (chartRef.current) {
      chartRef.current.dispose();
    }
    const instance = echarts.init(containerRef.current, darkMode ? 'dark' : undefined);
    chartRef.current = instance;

    instance.on('click', (params) => {
      clickHandlerRef.current?.({
        data: params.data,
        name: params.name,
        seriesName: params.seriesName,
      });
    });

    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, [darkMode, isEmpty]);

  useEffect(() => {
    if (!chartRef.current || isEmpty) return;
    const themed = withSapChartDefaults(option, { darkMode, compact });
    chartRef.current.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: {
          fontFamily: "'DM Sans', system-ui, sans-serif",
        },
        ...themed,
      },
      true,
    );
  }, [option, darkMode, isEmpty, compact]);

  const hasMeta = Boolean(title || subtitle || (highlights && highlights.length > 0) || insight || footnote);

  if (isEmpty) {
    return (
      <div className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 ${className}`}>
        {(title || subtitle) && (
          <div className="px-3 pt-3 pb-1">
            {title && <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</p>}
            {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
        )}
        <div
          role="img"
          aria-label={ariaLabel}
          style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
          className="flex flex-col items-center justify-center text-center px-4 border-t border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 rounded-b-xl"
        >
          <BarChart3 className="w-6 h-6 text-slate-400 dark:text-slate-500 mb-2" aria-hidden="true" />
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">{emptyMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 ${hasMeta ? 'p-3' : ''} ${className}`}>
      {(title || subtitle) && (
        <div className="mb-2">
          {title && <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-tight">{title}</p>}
          {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{subtitle}</p>}
        </div>
      )}

      {highlights && highlights.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Highlight chart">
          {highlights.map((h, i) => (
            <span
              key={`${h.label}-${i}`}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] leading-tight ${toneClass[h.tone ?? 'neutral']}`}
            >
              <span className="font-medium">{h.label}:</span>
              <span className="font-semibold tabular-nums">{h.value}</span>
            </span>
          ))}
        </div>
      )}

      <div
        ref={containerRef}
        role="img"
        aria-label={ariaLabel}
        style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
      />

      {insight && (
        <div className="mt-2 flex items-start gap-2 rounded-lg border border-sky-100 bg-sky-50/70 px-2.5 py-2 dark:border-sky-900/60 dark:bg-sky-950/20">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          <p className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
            <span className="font-semibold text-sky-800 dark:text-sky-300">Key insight: </span>
            {insight}
          </p>
        </div>
      )}

      {footnote && (
        <p className="mt-1.5 text-[10px] leading-snug text-slate-500 dark:text-slate-400">{footnote}</p>
      )}
    </div>
  );
}
