import { useMemo, useState } from 'react';
import type {
  MenuEngineeringOverviewResponse,
  MenuMatrixItemRow,
  MenuQuadrantType,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { resolvePosProductImage } from '../../lib/posImages';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import {
  Package,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';

interface PageProps {
  overview: MenuEngineeringOverviewResponse;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
  onSelectSubPage?: (tabId: string) => void;
}

function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const QUADRANT_COLOR: Record<MenuQuadrantType, string> = {
  STAR: '#059669',
  PLOWHORSE: '#2563eb',
  PUZZLE: '#d97706',
  DOG: '#dc2626',
};

const QUADRANT_TEXT_CLASS: Record<MenuQuadrantType, string> = {
  STAR: 'text-emerald-700 dark:text-emerald-400',
  PLOWHORSE: 'text-blue-700 dark:text-blue-400',
  PUZZLE: 'text-amber-700 dark:text-amber-400',
  DOG: 'text-red-700 dark:text-red-400',
};

const QUADRANT_DESC: Record<MenuQuadrantType, string> = {
  STAR: 'High Popularity · High Margin',
  PLOWHORSE: 'High Popularity · Lower Margin',
  PUZZLE: 'Lower Popularity · High Margin',
  DOG: 'Lower Popularity · Lower Margin',
};

function ProductThumb({
  imageKey,
  sku,
  name,
  sizeClass = 'w-11 h-11',
}: {
  imageKey?: string | null;
  sku?: string | null;
  name: string;
  sizeClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = resolvePosProductImage(imageKey, sku);

  if (!src || imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-md bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0`}
        aria-label={name}
      >
        <UtensilsCrossed className="w-4 h-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800`}
    />
  );
}

// ============================================================================
// PAGE 01 · MENU ENGINEERING OVERVIEW
// ============================================================================
export function MenuOverviewPage({ overview, darkMode, onSelectSubPage }: PageProps) {
  const s = overview.summary;
  const t = overview.thresholds;
  const activeQuad = (item: MenuMatrixItemRow) =>
    overview.filters.category !== 'ALL' ? item.category_quadrant : item.quadrant;

  const quadChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Net Revenue (IDR)', 'Total Contribution (IDR)'], top: 0 },
      grid: { left: 64, right: 20, top: 36, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: ['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'],
      },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Net Revenue (IDR)',
          type: 'bar' as const,
          data: (['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'] as MenuQuadrantType[]).map((q) => ({
            value: overview.items
              .filter((i) => activeQuad(i) === q)
              .reduce((acc, i) => acc + i.net_revenue_idr, 0),
            itemStyle: { color: '#94a3b8', borderRadius: [4, 4, 0, 0] },
          })),
        },
        {
          name: 'Total Contribution (IDR)',
          type: 'bar' as const,
          data: (['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'] as MenuQuadrantType[]).map((q) => ({
            value: overview.items
              .filter((i) => activeQuad(i) === q)
              .reduce((acc, i) => acc + i.total_contribution_idr, 0),
            itemStyle: { color: QUADRANT_COLOR[q], borderRadius: [4, 4, 0, 0] },
          })),
        },
      ],
    }),
    [overview.items, overview.filters.category]
  );

  const cmRankOption = useMemo(() => {
    const sorted = [...overview.items].sort((a, b) => a.total_contribution_idr - b.total_contribution_idr);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 170, right: 24, top: 16, bottom: 28 },
      xAxis: { type: 'value' as const },
      yAxis: {
        type: 'category' as const,
        data: sorted.map((i) => `${i.sku} · ${i.name.slice(0, 20)}`),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          name: 'Total Contribution Margin (IDR)',
          type: 'bar' as const,
          data: sorted.map((i) => ({
            value: i.total_contribution_idr,
            itemStyle: { color: QUADRANT_COLOR[activeQuad(i)], borderRadius: [0, 4, 4, 0] },
          })),
        },
      ],
    };
  }, [overview.items, overview.filters.category]);

  const topStars = useMemo(
    () =>
      [...overview.items]
        .filter((i) => activeQuad(i) === 'STAR')
        .sort((a, b) => b.total_contribution_idr - a.total_contribution_idr)
        .slice(0, 3),
    [overview.items, overview.filters.category]
  );

  const urgentActions = useMemo(
    () =>
      overview.recommendations
        .filter((r) => r.status === 'PENDING_REVIEW' || r.status === 'APPROVED')
        .slice(0, 4),
    [overview.recommendations]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard
          label="Total Units Sold"
          value={formatNum(s.totalUnitsSold)}
          subtext={`${s.totalSkus} active SKUs`}
          tone="primary"
        />
        <StatCard
          label="Menu Net Revenue"
          value={formatIDR(s.netRevenueIdr, true)}
          subtext={`Disc -${formatIDR(s.discountsIdr, true)} · Ref -${formatIDR(s.refundsIdr, true)}`}
          tone="default"
        />
        <StatCard
          label="Total Contribution Margin"
          value={formatIDR(s.totalContributionIdr, true)}
          subtext={`Weighted CM ${formatIDR(s.weightedAvgCmIdr)} / unit`}
          tone="success"
        />
        <StatCard
          label="Portfolio CM %"
          value={formatPct(s.avgCmPct, 1)}
          subtext={`Benchmark ${formatPct(t.cmPctBenchmark, 1)}`}
          tone={s.avgCmPct >= 55 ? 'success' : 'warning'}
        />
        <StatCard
          label="POS Net Parity"
          value={s.posReconciliation.reconciled ? 'RECONCILED' : 'CHECK DIFF'}
          subtext={`Δ ${formatIDR(s.posReconciliation.diffIdr)} vs POS Sales`}
          tone={s.posReconciliation.reconciled ? 'success' : 'danger'}
        />
      </div>

      {/* Quadrant Composition Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'] as MenuQuadrantType[]).map((q) => {
          const itemsInQ = overview.items.filter((i) => activeQuad(i) === q);
          const qRev = itemsInQ.reduce((acc, i) => acc + i.net_revenue_idr, 0);
          const qCm = itemsInQ.reduce((acc, i) => acc + i.total_contribution_idr, 0);
          return (
            <SectionCard key={q}>
              <div className="flex items-center justify-between gap-2">
                <span className={`font-display text-sm font-bold tracking-tight ${QUADRANT_TEXT_CLASS[q]}`}>
                  {q}
                </span>
                <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {itemsInQ.length} SKUs
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{QUADRANT_DESC[q]}</p>
              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Net Rev:</span>
                <span className="font-mono tabular-nums font-medium">{formatIDR(qRev, true)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Total CM:</span>
                <span className={`font-mono tabular-nums font-semibold ${QUADRANT_TEXT_CLASS[q]}`}>
                  {formatIDR(qCm, true)}
                </span>
              </div>
            </SectionCard>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Revenue vs Contribution Margin by Quadrant"
          subtitle={`Scope: ${t.scopeLabel} · Benchmark: ${t.cmMethod} (${formatIDR(t.cmBenchmarkIdr)})`}
          headerRight={
            onSelectSubPage && (
              <button
                type="button"
                onClick={() => onSelectSubPage('matrix')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Open Interactive Matrix
              </button>
            )
          }
        >
          <EChartBox
            option={quadChartOption}
            height={280}
            darkMode={darkMode}
            isEmpty={overview.items.length === 0}
            ariaLabel="Quadrant revenue and contribution margin bar chart"
          />
        </SectionCard>

        <SectionCard
          title="SKU Contribution Margin Ranking"
          subtitle="Net revenue minus approved effective-date recipe BOM & packaging costs"
          headerRight={
            onSelectSubPage && (
              <button
                type="button"
                onClick={() => onSelectSubPage('profitability')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Full P&L Table
              </button>
            )
          }
        >
          <EChartBox
            option={cmRankOption}
            height={280}
            darkMode={darkMode}
            isEmpty={overview.items.length === 0}
            ariaLabel="SKU total contribution margin ranking"
          />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Top Star Performers & Kitchen Capacity"
          subtitle="High-popularity, high-margin hero items with live inventory check"
        >
          <div className="space-y-2.5">
            {topStars.length === 0 ? (
              <p className="text-xs text-slate-500">No items classified as STAR under current thresholds.</p>
            ) : (
              topStars.map((it) => (
                <div
                  key={it.product_id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductThumb imageKey={it.image_key} sku={it.sku} name={it.name} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {it.sku} · {it.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        {formatNum(it.units_sold)} units · CM {formatIDR(it.contribution_margin_idr)} ({formatPct(it.cm_pct, 1)}) · {it.available_servings} servings ready
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {formatIDR(it.total_contribution_idr, true)}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">Total CM</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Active Menu Strategy Queue"
          subtitle="Operational & pricing recommendations pending management decision"
          headerRight={
            onSelectSubPage && (
              <button
                type="button"
                onClick={() => onSelectSubPage('recommendations')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Review Queue ({overview.recommendations.length})
              </button>
            )
          }
        >
          <div className="space-y-2.5">
            {urgentActions.length === 0 ? (
              <p className="text-xs text-slate-500">All recommendations have been reviewed.</p>
            ) : (
              urgentActions.map((rec) => (
                <div
                  key={rec.id}
                  className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {rec.title}
                    </span>
                    <StatusIndicator
                      kind={rec.status === 'APPROVED' ? 'success' : 'warning'}
                      label={rec.status.replace('_', ' ')}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{rec.rationale}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      {rec.sku} · {rec.quadrant}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      Est. +{formatIDR(rec.expected_cm_delta_idr, true)} CM
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 02 · PRODUCT PROFITABILITY
// ============================================================================
export function MenuProductProfitabilityPage({ overview }: PageProps) {
  const t = overview.thresholds;
  const s = overview.summary;

  const columns: ColumnDef<MenuMatrixItemRow>[] = [
    {
      key: 'product',
      header: 'Menu Item',
      sortValue: (r) => r.sku,
      render: (r) => (
        <div className="flex items-center gap-2.5 min-w-[200px]">
          <ProductThumb imageKey={r.image_key} sku={r.sku} name={r.name} sizeClass="w-9 h-9" />
          <div className="min-w-0">
            <div className="font-medium text-xs text-slate-900 dark:text-white truncate">
              {r.sku} · {r.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {r.category} · BOM {r.recipe_version_code} {r.is_combo ? '· Combo' : ''}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'units',
      header: 'Units',
      align: 'right',
      sortValue: (r) => r.units_sold,
      render: (r) => formatNum(r.units_sold),
    },
    {
      key: 'net_price',
      header: 'Net Price',
      align: 'right',
      sortValue: (r) => r.net_selling_price_idr,
      render: (r) => formatIDR(r.net_selling_price_idr),
    },
    {
      key: 'var_cost',
      header: 'Variable Cost',
      align: 'right',
      sortValue: (r) => r.variable_cost_unit_idr,
      render: (r) => (
        <div>
          <div>{formatIDR(r.variable_cost_unit_idr)}</div>
          <div className="text-[10px] text-slate-400">
            F {formatIDR(r.food_cost_unit_idr)} · P {formatIDR(r.packaging_cost_unit_idr)}
          </div>
        </div>
      ),
    },
    {
      key: 'cm_unit',
      header: 'Unit CM',
      align: 'right',
      sortValue: (r) => r.contribution_margin_idr,
      render: (r) => (
        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
          {formatIDR(r.contribution_margin_idr)}
        </span>
      ),
    },
    {
      key: 'cm_pct',
      header: 'CM %',
      align: 'right',
      sortValue: (r) => r.cm_pct,
      render: (r) => (
        <span className={r.cm_pct >= t.cmPctBenchmark ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400'}>
          {formatPct(r.cm_pct, 1)}
        </span>
      ),
    },
    {
      key: 'net_rev',
      header: 'Net Revenue',
      align: 'right',
      sortValue: (r) => r.net_revenue_idr,
      render: (r) => formatIDR(r.net_revenue_idr),
    },
    {
      key: 'total_cm',
      header: 'Total CM',
      align: 'right',
      sortValue: (r) => r.total_contribution_idr,
      render: (r) => <span className="font-semibold">{formatIDR(r.total_contribution_idr)}</span>,
    },
    {
      key: 'mix',
      header: 'Mix % (Cat / Port)',
      align: 'right',
      sortValue: (r) => r.portfolio_mix_pct,
      render: (r) => `${formatPct(r.category_mix_pct, 1)} / ${formatPct(r.portfolio_mix_pct, 1)}`,
    },
    {
      key: 'quadrant',
      header: 'Quadrant',
      sortValue: (r) => r.quadrant,
      render: (r) => {
        const q = overview.filters.category !== 'ALL' ? r.category_quadrant : r.quadrant;
        return (
          <span className={`font-display text-xs font-bold ${QUADRANT_TEXT_CLASS[q]}`}>
            {q}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Gross Menu Sales (ex-PBJT)" value={formatIDR(s.grossRevenueIdr, true)} tone="default" />
        <StatCard
          label="Discounts + Refunds Deducted"
          value={`-${formatIDR(s.discountsIdr + s.refundsIdr, true)}`}
          subtext={`Disc ${formatIDR(s.discountsIdr, true)} · Ref ${formatIDR(s.refundsIdr, true)}`}
          tone="warning"
        />
        <StatCard
          label="Total Variable Cost (BOM+Pkg)"
          value={formatIDR(s.variableCostIdr, true)}
          subtext={`Channel Fees: ${formatIDR(s.channelFeesIdr, true)}`}
          tone="default"
        />
        <StatCard
          label="Net Contribution Margin"
          value={formatIDR(s.totalContributionIdr, true)}
          subtext={`${formatPct(s.avgCmPct, 2)} of Net Revenue`}
          tone="success"
        />
      </div>

      <FeedbackBanner
        tone="info"
        title="Net Pricing & Cost Accounting Policy"
        message={`${t.taxTreatmentNote} Variable Cost pulls approved effective-date recipe BOM quantities (standard cost + yield factor) plus packaging and required modifiers. Channel commissions (${t.includeChannelCommission ? 'DEDUCTED' : 'EXCLUDED from Net Revenue — reported separately'}) are configurable in Matrix & Governance settings.`}
      />

      <SectionCard
        title="Itemized Product Contribution Margin Statement"
        subtitle="Contribution Margin = Net Selling Price - Variable Product Cost | CM % = CM / Net Selling Price × 100%"
        noPadding
      >
        <DataTable
          rows={overview.items}
          columns={columns}
          rowKey={(r) => String(r.product_id)}
          searchPlaceholder="Filter SKU, product name, category, or quadrant..."
          searchFilter={(r, q) =>
            r.sku.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q) ||
            r.quadrant.toLowerCase().includes(q)
          }
          pageSize={12}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 03 · INTERACTIVE MENU MATRIX (4-QUADRANT SCATTER + CONFIGURATOR)
// ============================================================================
export function MenuMatrixInteractivePage({ overview, darkMode, activeRole, onRefresh }: PageProps) {
  const cfg = overview.config;
  const t = overview.thresholds;
  const [selectedSkuId, setSelectedSkuId] = useState<number>(overview.items[0]?.product_id ?? 0);
  const [benchScope, setBenchScope] = useState<'PORTFOLIO' | 'CATEGORY'>(
    overview.filters.category !== 'ALL' ? 'CATEGORY' : 'PORTFOLIO'
  );
  const [popMult, setPopMult] = useState<number>(cfg.popularity_threshold_pct);
  const [cmMethod, setCmMethod] = useState<'WEIGHTED_AVG_CM' | 'SIMPLE_AVG_CM'>(cfg.cm_benchmark_method);
  const [marginBasis, setMarginBasis] = useState<'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT'>(cfg.margin_basis);
  const [includeMods, setIncludeMods] = useState<boolean>(Boolean(cfg.include_modifiers));
  const [includeComm, setIncludeComm] = useState<boolean>(Boolean(cfg.include_channel_commission));
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgFeedback, setCfgFeedback] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const selectedItem =
    overview.items.find((i) => i.product_id === selectedSkuId) ?? overview.items[0] ?? null;

  const isPctAxis = t.marginBasis === 'GROSS_MARGIN_PCT';
  const xThreshold = t.popularityCutoffPct;
  const yThreshold = isPctAxis ? t.cmPctBenchmark : t.cmBenchmarkIdr;

  const scatterOption = useMemo(() => {
    const byQuad = (q: MenuQuadrantType) =>
      overview.items
        .filter((it) => {
          const itemQuad = benchScope === 'CATEGORY' && overview.filters.category !== 'ALL' ? it.category_quadrant : it.quadrant;
          return itemQuad === q;
        })
        .map((it) => {
          const xVal = benchScope === 'CATEGORY' && overview.filters.category !== 'ALL' ? it.category_mix_pct : it.portfolio_mix_pct;
          const yVal = isPctAxis ? it.cm_pct : it.contribution_margin_idr;
          return {
            name: `${it.sku} · ${it.name}`,
            value: [xVal, yVal, it.units_sold, it.net_revenue_idr, it.cm_pct, it.product_id, it.category, it.sku],
            productId: it.product_id,
            imageUrl: resolvePosProductImage(it.image_key, it.sku) || '',
            symbolSize: Math.max(18, Math.min(46, Math.sqrt(Math.max(1, it.net_revenue_idr)) / 140)),
          };
        });

    return {
      tooltip: {
        trigger: 'item' as const,
        confine: true,
        formatter: (params: unknown) => {
          const p = (Array.isArray(params) ? params[0] : params) as {
            data?: { name?: string; value?: unknown[]; imageUrl?: string };
          };
          const d = p?.data;
          if (!d || !Array.isArray(d.value)) return '';
          const [mix, yVal, units, rev, cmPct, , cat] = d.value as [number, number, number, number, number, number, string];
          const imgHtml = d.imageUrl
            ? `<img src="${escHtml(d.imageUrl)}" style="width:40px;height:40px;object-fit:cover;border-radius:4px;flex-shrink:0;" />`
            : '';
          return `
            <div style="display:flex;gap:10px;align-items:flex-start;min-width:220px;">
              ${imgHtml}
              <div style="font-size:11px;line-height:1.45;">
                <div style="font-weight:700;margin-bottom:2px;">${escHtml(d.name)}</div>
                <div style="opacity:0.75;">Category: ${escHtml(cat)}</div>
                <div>Popularity Mix: <b>${Number(mix).toFixed(1)}%</b> (${Number(units)} units)</div>
                <div>Net Revenue: <b>IDR ${Math.round(Number(rev)).toLocaleString('en-US')}</b></div>
                <div>${isPctAxis ? 'CM %' : 'Unit CM'}: <b>${isPctAxis ? `${Number(yVal).toFixed(1)}%` : `IDR ${Math.round(Number(yVal)).toLocaleString('en-US')}`}</b> (${Number(cmPct).toFixed(1)}%)</div>
              </div>
            </div>`;
        },
      },
      legend: { data: ['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'], top: 0 },
      grid: { left: 72, right: 32, top: 44, bottom: 48 },
      xAxis: {
        name: benchScope === 'CATEGORY' && overview.filters.category !== 'ALL' ? 'Category Mix (%)' : 'Menu Popularity Mix (%)',
        nameLocation: 'middle' as const,
        nameGap: 28,
        type: 'value' as const,
      },
      yAxis: {
        name: isPctAxis ? 'Contribution Margin (%)' : 'Unit Contribution Margin (IDR)',
        type: 'value' as const,
      },
      series: (['STAR', 'PLOWHORSE', 'PUZZLE', 'DOG'] as MenuQuadrantType[]).map((q) => ({
        name: q,
        type: 'scatter' as const,
        data: byQuad(q),
        itemStyle: { color: QUADRANT_COLOR[q], opacity: 0.88, borderColor: '#ffffff', borderWidth: 1.5 },
        label: {
          show: true,
          position: 'top' as const,
          fontSize: 10,
          formatter: (p: unknown) => {
            const item = p as { data?: { value?: unknown[] } };
            return escHtml(item?.data?.value?.[7] ?? '');
          },
        },
        markLine:
          q === 'STAR'
            ? {
                silent: true,
                symbol: 'none',
                lineStyle: { type: 'dashed' as const, color: darkMode ? '#94a3b8' : '#475569', width: 1.5 },
                data: [
                  { xAxis: xThreshold, label: { formatter: `Pop ${xThreshold.toFixed(1)}%`, position: 'insideEndTop' as const } },
                  {
                    yAxis: yThreshold,
                    label: {
                      formatter: isPctAxis ? `CM ${yThreshold.toFixed(1)}%` : `CM IDR ${Math.round(yThreshold).toLocaleString('en-US')}`,
                      position: 'insideEndTop' as const,
                    },
                  },
                ],
              }
            : undefined,
      })),
    };
  }, [overview.items, overview.filters.category, benchScope, isPctAxis, xThreshold, yThreshold, darkMode]);

  const handleSaveThresholds = async () => {
    setSavingCfg(true);
    setCfgFeedback(null);
    try {
      await apiFetch('/api/v1/menu-engineering/config', {
        method: 'POST',
        body: JSON.stringify({
          popularity_threshold_pct: popMult,
          cm_benchmark_method: cmMethod,
          margin_basis: marginBasis,
          include_modifiers: includeMods,
          include_channel_commission: includeComm,
        }),
      });
      setCfgFeedback({ tone: 'success', msg: 'Classification thresholds updated across Menu Matrix & Recommendations.' });
      onRefresh();
    } catch (e: unknown) {
      setCfgFeedback({ tone: 'error', msg: e instanceof Error ? e.message : 'Failed to save configuration' });
    } finally {
      setSavingCfg(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2">
          <SectionCard
            title="Four-Quadrant Menu Engineering Matrix"
            subtitle={`Bubble size = Net Revenue · Click any SKU point to inspect recipe BOM, pricing & action plan`}
            headerRight={
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Mix Basis:</span>
                <button
                  type="button"
                  onClick={() => setBenchScope('PORTFOLIO')}
                  className={`px-2 py-1 rounded border text-xs font-medium ${
                    benchScope === 'PORTFOLIO'
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Portfolio
                </button>
                <button
                  type="button"
                  disabled={overview.filters.category === 'ALL'}
                  onClick={() => setBenchScope('CATEGORY')}
                  title={overview.filters.category === 'ALL' ? 'Select a category in the header filter to benchmark within category' : undefined}
                  className={`px-2 py-1 rounded border text-xs font-medium disabled:opacity-40 ${
                    benchScope === 'CATEGORY'
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Category
                </button>
              </div>
            }
          >
            <EChartBox
              option={scatterOption}
              height={420}
              darkMode={darkMode}
              isEmpty={overview.items.length === 0}
              ariaLabel="Interactive four-quadrant menu engineering scatter plot"
              onChartClick={(params) => {
                const d = params.data as { productId?: number } | undefined;
                if (d?.productId) setSelectedSkuId(d.productId);
              }}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
              <span>
                Popularity Threshold: <strong className="font-mono">{formatPct(xThreshold, 2)}</strong> ({t.popularityMethod})
              </span>
              <span>
                Margin Benchmark: <strong className="font-mono">{isPctAxis ? formatPct(yThreshold, 1) : formatIDR(yThreshold)}</strong> ({t.cmMethod})
              </span>
            </div>
          </SectionCard>
        </div>

        {/* Selected Product Inspector */}
        <SectionCard title="Selected SKU Diagnostic" subtitle="Click any bubble on the matrix or pick below">
          <div className="mb-3">
            <label htmlFor="matrix-sku-select" className="sr-only">
              Select Menu Item
            </label>
            <select
              id="matrix-sku-select"
              value={selectedItem?.product_id ?? ''}
              onChange={(e) => setSelectedSkuId(Number(e.target.value))}
              className="w-full min-h-[34px] px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {overview.items.map((i) => (
                <option key={i.product_id} value={i.product_id}>
                  {i.sku} · {i.name} ({i.quadrant})
                </option>
              ))}
            </select>
          </div>

          {selectedItem ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <ProductThumb
                  imageKey={selectedItem.image_key}
                  sku={selectedItem.sku}
                  name={selectedItem.name}
                  sizeClass="w-16 h-16"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {selectedItem.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedItem.sku} · {selectedItem.category}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <span className={`font-display font-bold ${QUADRANT_TEXT_CLASS[selectedItem.quadrant]}`}>
                      {selectedItem.quadrant}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {selectedItem.lifecycle_stage}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-slate-500 block">Net Selling Price</span>
                  <span className="font-mono tabular-nums font-semibold">{formatIDR(selectedItem.net_selling_price_idr)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Variable Cost ({selectedItem.recipe_version_code})</span>
                  <span className="font-mono tabular-nums font-semibold">{formatIDR(selectedItem.variable_cost_unit_idr)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Unit CM / CM %</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {formatIDR(selectedItem.contribution_margin_idr)} ({formatPct(selectedItem.cm_pct, 1)})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Volume & Mix</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {formatNum(selectedItem.units_sold)} units ({formatPct(selectedItem.portfolio_mix_pct, 1)})
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  <span>Strategic Playbook</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{selectedItem.strategy_action}</p>
                <div className="pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{selectedItem.operational_constraint}</span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No item selected.</p>
          )}
        </SectionCard>
      </div>

      {/* Configurable Benchmark Methodology */}
      <SectionCard
        title="Configurable Matrix Classification Methodology"
        subtitle="Adjust popularity index multiplier, CM benchmark rule, and modifier/commission inclusion (no hardcoded arbitrary thresholds)"
        headerRight={<SlidersHorizontal className="w-4 h-4 text-slate-400" />}
      >
        {cfgFeedback && (
          <FeedbackBanner
            tone={cfgFeedback.tone}
            message={cfgFeedback.msg}
            onDismiss={() => setCfgFeedback(null)}
            className="mb-3"
          />
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs">
          <div>
            <label htmlFor="cfg-pop-mult" className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
              Popularity Multiplier (% of 100/N)
            </label>
            <input
              id="cfg-pop-mult"
              type="number"
              min={20}
              max={120}
              step={5}
              value={popMult}
              onChange={(e) => setPopMult(Number(e.target.value))}
              className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label htmlFor="cfg-cm-method" className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
              Margin Benchmark Method
            </label>
            <select
              id="cfg-cm-method"
              value={cmMethod}
              onChange={(e) => setCmMethod(e.target.value as 'WEIGHTED_AVG_CM' | 'SIMPLE_AVG_CM')}
              className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="WEIGHTED_AVG_CM">Weighted Avg CM (Units)</option>
              <option value="SIMPLE_AVG_CM">Simple Mean CM across SKUs</option>
            </select>
          </div>
          <div>
            <label htmlFor="cfg-margin-basis" className="block text-slate-600 dark:text-slate-300 font-medium mb-1">
              Y-Axis Margin Metric
            </label>
            <select
              id="cfg-margin-basis"
              value={marginBasis}
              onChange={(e) => setMarginBasis(e.target.value as 'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT')}
              className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="CONTRIBUTION_MARGIN_IDR">Unit CM (IDR)</option>
              <option value="GROSS_MARGIN_PCT">Contribution Margin (%)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeMods}
                onChange={(e) => setIncludeMods(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Include Modifier Revenue & BOM</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeComm}
                onChange={(e) => setIncludeComm(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Deduct Channel Commission/MDR</span>
            </label>
          </div>
          <div>
            <button
              type="button"
              disabled={savingCfg || !['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole)}
              onClick={handleSaveThresholds}
              className="w-full min-h-[34px] px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-800 text-white font-medium disabled:opacity-45"
            >
              {savingCfg ? 'Updating...' : 'Apply Matrix Rules'}
            </button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 04 · CATEGORY ANALYSIS
// ============================================================================
export function MenuCategoryAnalysisPage({ overview, darkMode }: PageProps) {
  const catOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Category Net Revenue', 'Category Variable Cost', 'Category Total CM'], top: 0 },
      grid: { left: 68, right: 20, top: 36, bottom: 28 },
      xAxis: { type: 'category' as const, data: overview.categories.map((c) => c.category) },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Category Net Revenue',
          type: 'bar' as const,
          data: overview.categories.map((c) => c.netRevenueIdr),
          itemStyle: { color: '#2563eb', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Category Variable Cost',
          type: 'bar' as const,
          data: overview.categories.map((c) => c.variableCostIdr),
          itemStyle: { color: '#94a3b8', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Category Total CM',
          type: 'bar' as const,
          data: overview.categories.map((c) => c.totalCmIdr),
          itemStyle: { color: '#059669', borderRadius: [4, 4, 0, 0] },
        },
      ],
    }),
    [overview.categories]
  );

  type CatRow = MenuEngineeringOverviewResponse['categories'][number];
  const columns: ColumnDef<CatRow>[] = [
    {
      key: 'category',
      header: 'Menu Category',
      sortValue: (r) => r.category,
      render: (r) => <span className="font-semibold text-slate-900 dark:text-white">{r.category}</span>,
    },
    {
      key: 'items',
      header: 'SKUs',
      align: 'right',
      sortValue: (r) => r.itemCount,
      render: (r) => formatNum(r.itemCount),
    },
    {
      key: 'units',
      header: 'Units Sold',
      align: 'right',
      sortValue: (r) => r.unitsSold,
      render: (r) => formatNum(r.unitsSold),
    },
    {
      key: 'rev',
      header: 'Net Revenue',
      align: 'right',
      sortValue: (r) => r.netRevenueIdr,
      render: (r) => formatIDR(r.netRevenueIdr),
    },
    {
      key: 'varcost',
      header: 'Variable Cost',
      align: 'right',
      sortValue: (r) => r.variableCostIdr,
      render: (r) => formatIDR(r.variableCostIdr),
    },
    {
      key: 'cm',
      header: 'Total CM',
      align: 'right',
      sortValue: (r) => r.totalCmIdr,
      render: (r) => <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(r.totalCmIdr)}</span>,
    },
    {
      key: 'cm_pct',
      header: 'Avg CM %',
      align: 'right',
      sortValue: (r) => r.avgCmPct,
      render: (r) => formatPct(r.avgCmPct, 1),
    },
    {
      key: 'pop_cut',
      header: 'Cat. Pop Cutoff',
      align: 'right',
      sortValue: (r) => r.popularityCutoffPct,
      render: (r) => formatPct(r.popularityCutoffPct, 1),
    },
    {
      key: 'cm_bench',
      header: 'Cat. CM Benchmark',
      align: 'right',
      sortValue: (r) => r.cmBenchmarkIdr,
      render: (r) => formatIDR(r.cmBenchmarkIdr),
    },
  ];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Category Revenue, Variable Cost & Margin Contribution"
        subtitle="Each category computes independent internal popularity cutoffs (100% / Category SKU Count × Multiplier) and CM benchmarks"
      >
        <EChartBox
          option={catOption}
          height={310}
          darkMode={darkMode}
          isEmpty={overview.categories.length === 0}
          ariaLabel="Category revenue, variable cost, and contribution margin chart"
        />
      </SectionCard>

      <SectionCard title="Category-Level Menu Engineering Benchmarks" noPadding>
        <DataTable
          rows={overview.categories}
          columns={columns}
          rowKey={(r) => r.category}
          pageSize={10}
        />
      </SectionCard>
    </div>
  );
}
