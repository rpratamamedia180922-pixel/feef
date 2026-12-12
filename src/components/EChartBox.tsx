import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { BarChart3 } from 'lucide-react';

interface EChartBoxProps {
  option: EChartsOption;
  height?: number | string;
  darkMode?: boolean;
  className?: string;
  ariaLabel?: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  onChartClick?: (params: { data?: unknown; name?: string; seriesName?: string }) => void;
}

export function EChartBox({
  option,
  height = 300,
  darkMode = false,
  className = '',
  ariaLabel = 'Interactive financial data chart',
  isEmpty = false,
  emptyMessage = 'No data available for the active filter or empty database.',
  onChartClick,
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
    chartRef.current.setOption(
      {
        backgroundColor: 'transparent',
        textStyle: {
          fontFamily: "'DM Sans', system-ui, sans-serif",
        },
        tooltip: {
          textStyle: {
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 12,
          },
        },
        ...option,
      },
      true
    );
  }, [option, darkMode, isEmpty]);

  if (isEmpty) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
        className={`flex flex-col items-center justify-center text-center px-4 border border-dashed border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/50 dark:bg-slate-950/40 ${className}`}
      >
        <BarChart3 className="w-6 h-6 text-slate-400 dark:text-slate-500 mb-2" aria-hidden="true" />
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
      className={className}
    />
  );
}
