import type { EChartsOption } from 'echarts';

export type ChartTone = 'blue' | 'green' | 'orange' | 'red' | 'teal' | 'purple' | 'gold' | 'slate';

type RGB = [number, number, number];

const BASE: Record<ChartTone, { solid: string; rgb: RGB; dark: string }> = {
  blue:   { solid: '#0a6ed1', rgb: [10, 110, 209],  dark: '#0854a0' },  // SAP Morning Horizon blue
  green:  { solid: '#107e3e', rgb: [16, 126, 62],   dark: '#0b5d2e' },  // SAP positive
  orange: { solid: '#e9730c', rgb: [233, 115, 12],  dark: '#c85a00' },  // SAP critical
  red:    { solid: '#bb0000', rgb: [187, 0, 0],     dark: '#8b0000' },  // SAP negative
  teal:   { solid: '#049f9a', rgb: [4, 159, 154],   dark: '#037b77' },  // SAP teal
  purple: { solid: '#6c32a9', rgb: [108, 50, 169],  dark: '#50257e' },  // SAP accent
  gold:   { solid: '#c35500', rgb: [195, 85, 0],    dark: '#a34400' },  // SAP mango
  slate:  { solid: '#5b738b', rgb: [91, 115, 139],  dark: '#475e75' },  // SAP neutral
};

export const SAP_CHART_PALETTE: ChartTone[] = ['blue', 'teal', 'green', 'orange', 'purple', 'gold', 'red', 'slate'];

export function sapColor(tone: ChartTone, alpha = 1): string {
  const [r, g, b] = BASE[tone].rgb;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function sapGradient(tone: ChartTone, direction: 'vertical' | 'horizontal' = 'vertical') {
  const { solid, rgb } = BASE[tone];
  const [r, g, b] = rgb;
  if (direction === 'horizontal') {
    return {
      type: 'linear' as const,
      x: 0, y: 0, x2: 1, y2: 0,
      colorStops: [
        { offset: 0, color: `rgba(${r}, ${g}, ${b}, 0.85)` },
        { offset: 1, color: solid },
      ],
    };
  }
  return {
    type: 'linear' as const,
    x: 0, y: 0, x2: 0, y2: 1,
    colorStops: [
      { offset: 0, color: `rgba(${r}, ${g}, ${b}, 0.92)` },
      { offset: 1, color: `rgba(${r}, ${g}, ${b}, 0.28)` },
    ],
  };
}

export function sapLineAreaGradient(tone: ChartTone) {
  const [r, g, b] = BASE[tone].rgb;
  return {
    type: 'linear' as const,
    x: 0, y: 0, x2: 0, y2: 1,
    colorStops: [
      { offset: 0, color: `rgba(${r}, ${g}, ${b}, 0.32)` },
      { offset: 1, color: `rgba(${r}, ${g}, ${b}, 0.02)` },
    ],
  };
}

export function sapStroke(tone: ChartTone): string {
  return BASE[tone].solid;
}

export const SAP_CHART_COLORS = SAP_CHART_PALETTE.map((t) => BASE[t].solid);
export const SAP_CHART_GRADIENTS = SAP_CHART_PALETTE.map((t) => sapGradient(t));
export const SAP_CHART_GRADIENTS_H = SAP_CHART_PALETTE.map((t) => sapGradient(t, 'horizontal'));

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickTone(index: number, preferred?: ChartTone): ChartTone {
  if (preferred) return preferred;
  return SAP_CHART_PALETTE[index % SAP_CHART_PALETTE.length];
}

/**
 * Apply compact SAP UI5-like defaults and gradient colors to an ECharts option.
 * - Keeps any explicit colors the caller already set.
 * - Adds compact grid/legend/axis defaults.
 * - Converts bar/line/area series to SAP gradient styling when they don't already have itemStyle.color.
 */
export function withSapChartDefaults(option: EChartsOption, opts?: { darkMode?: boolean; compact?: boolean }): EChartsOption {
  const dark = opts?.darkMode ?? false;
  const compact = opts?.compact ?? true;
  const o = (option ?? {}) as Record<string, unknown>;

  const baseGrid = compact
    ? { top: 28, right: 16, bottom: 24, left: 40, containLabel: true }
    : { top: 36, right: 24, bottom: 32, left: 48, containLabel: true };

  const axisLabelColor = dark ? '#d5dde5' : '#556b82';
  const axisLineColor = dark ? 'rgba(255,255,255,0.16)' : 'rgba(91,115,139,0.28)';
  const splitLineColor = dark ? 'rgba(255,255,255,0.08)' : 'rgba(91,115,139,0.12)';

  const defaultAxis = {
    axisLabel: { color: axisLabelColor, fontSize: 11, fontFamily: "'DM Sans', system-ui, sans-serif" },
    axisLine: { lineStyle: { color: axisLineColor } },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' as const } },
    nameTextStyle: { color: axisLabelColor, fontSize: 11, fontFamily: "'DM Sans', system-ui, sans-serif" },
  };

  const mergeAxis = (axis: unknown) => {
    if (Array.isArray(axis)) return axis.map((a) => (isObject(a) ? { ...defaultAxis, ...a, axisLabel: { ...defaultAxis.axisLabel, ...(isObject(a.axisLabel) ? a.axisLabel : {}) }, axisLine: { ...defaultAxis.axisLine, ...(isObject(a.axisLine) ? a.axisLine : {}) }, splitLine: { ...defaultAxis.splitLine, ...(isObject(a.splitLine) ? a.splitLine : {}) } } : a));
    if (isObject(axis)) return { ...defaultAxis, ...axis, axisLabel: { ...defaultAxis.axisLabel, ...(isObject(axis.axisLabel) ? axis.axisLabel : {}) }, axisLine: { ...defaultAxis.axisLine, ...(isObject(axis.axisLine) ? axis.axisLine : {}) }, splitLine: { ...defaultAxis.splitLine, ...(isObject(axis.splitLine) ? axis.splitLine : {}) } };
    return { ...defaultAxis };
  };

  const legendRaw = isObject(o.legend) ? o.legend : (o.legend === undefined ? {} : o.legend);
  const legend = isObject(legendRaw)
    ? {
        top: 0,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 12,
        textStyle: { color: axisLabelColor, fontSize: 11, fontFamily: "'DM Sans', system-ui, sans-serif" },
        ...legendRaw,
      }
    : legendRaw;

  const seriesForDetect = Array.isArray(o.series) ? o.series : (isObject(o.series) ? [o.series] : []);
  const hasPie = seriesForDetect.some((s) => isObject(s) && (s.type === 'pie' || s.type === 'doughnut'));
  const tooltipRaw = isObject(o.tooltip) ? o.tooltip : {};
  const tooltip = {
    trigger: hasPie ? 'item' : 'axis',
    confine: true,
    backgroundColor: dark ? 'rgba(29,39,55,0.96)' : 'rgba(255,255,255,0.96)',
    borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(91,115,139,0.2)',
    borderWidth: 1,
    textStyle: { color: dark ? '#f5f6f7' : '#1d2d3e', fontSize: 12, fontFamily: "'DM Sans', system-ui, sans-serif" },
    axisPointer: hasPie ? undefined : { type: 'line', lineStyle: { color: dark ? 'rgba(255,255,255,0.2)' : 'rgba(10,110,209,0.25)' } },
    ...tooltipRaw,
  };

  const decorateSeries = (series: unknown, index: number): unknown => {
    if (!isObject(series)) return series;
    const type = series.type as string | undefined;
    const tone = pickTone(index);
    const s: Record<string, unknown> = { ...series };

    if (type === 'bar') {
      const itemStyle = isObject(s.itemStyle) ? { ...s.itemStyle } : {};
      if (!('color' in itemStyle)) itemStyle.color = sapGradient(tone);
      if (!('borderRadius' in itemStyle)) itemStyle.borderRadius = [4, 4, 0, 0];
      s.itemStyle = itemStyle;
      if (s.barMaxWidth === undefined) s.barMaxWidth = 28;
      if (s.emphasis === undefined) s.emphasis = { focus: 'series', itemStyle: { shadowBlur: 8, shadowColor: sapColor(tone, 0.25) } };
    } else if (type === 'line') {
      const lineStyle = isObject(s.lineStyle) ? { ...s.lineStyle } : {};
      if (!('color' in lineStyle)) lineStyle.color = sapStroke(tone);
      if (!('width' in lineStyle)) lineStyle.width = 2.5;
      s.lineStyle = lineStyle;
      const itemStyle = isObject(s.itemStyle) ? { ...s.itemStyle } : {};
      if (!('color' in itemStyle)) itemStyle.color = sapStroke(tone);
      s.itemStyle = itemStyle;
      if (s.symbol === undefined) s.symbol = 'circle';
      if (s.symbolSize === undefined) s.symbolSize = 6;
      if (s.smooth === undefined) s.smooth = true;
      if (s.areaStyle && isObject(s.areaStyle) && !('color' in s.areaStyle)) {
        s.areaStyle = { ...s.areaStyle, color: sapLineAreaGradient(tone) };
      } else if (s.areaStyle === true) {
        s.areaStyle = { color: sapLineAreaGradient(tone) };
      }
      // Add markPoint highlight for max value when not provided (subtle annotation)
      // (do not force; leave to caller)
    } else if (type === 'pie' || type === 'doughnut') {
      const itemStyle = isObject(s.itemStyle) ? { ...s.itemStyle } : {};
      if (!('borderRadius' in itemStyle)) itemStyle.borderRadius = 4;
      if (!('borderColor' in itemStyle)) itemStyle.borderColor = dark ? '#1d2737' : '#ffffff';
      if (!('borderWidth' in itemStyle)) itemStyle.borderWidth = 2;
      s.itemStyle = itemStyle;
      if (s.radius === undefined) s.radius = type === 'pie' ? ['38%', '68%'] : s.radius;
      if (s.label === undefined) s.label = { color: axisLabelColor, fontSize: 11 };
    }

    return s;
  };

  const seriesRaw = o.series;
  let series: unknown = seriesRaw;
  if (Array.isArray(seriesRaw)) series = seriesRaw.map(decorateSeries);
  else if (isObject(seriesRaw)) series = decorateSeries(seriesRaw, 0);

  const out: Record<string, unknown> = {
    color: SAP_CHART_COLORS,
    ...o,
    grid: isObject(o.grid) ? { ...baseGrid, ...o.grid } : (o.grid ?? baseGrid),
    legend,
    tooltip,
    xAxis: o.xAxis !== undefined ? mergeAxis(o.xAxis) : undefined,
    yAxis: o.yAxis !== undefined ? mergeAxis(o.yAxis) : undefined,
    series,
  };

  // Remove undefined keys to avoid echarts quirks
  Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
  return out as EChartsOption;
}
