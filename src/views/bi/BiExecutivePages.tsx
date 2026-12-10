import type { BiOverviewResponse } from '../../types/platform';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { AlertTriangle, CheckCircle2, Sparkles, TrendingUp } from 'lucide-react';

interface PageProps {
  overview: BiOverviewResponse;
  darkMode: boolean;
  onNavigateTab: (tab: string) => void;
}

export function BiExecutivePage({ overview, darkMode, onNavigateTab }: PageProps) {
  const s = overview.executiveSummary;
  const openAnoms = overview.anomalies.events.filter((e) => e.status === 'OPEN' || e.status === 'INVESTIGATING');
  const pendingRecs = overview.recommendations.filter((r) => r.status === 'PENDING_APPROVAL');

  const histPeriods = overview.historicalPeriods;
  const revTrendOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Net Revenue (IDR)', 'EBITDA (IDR)'], top: 0 },
    grid: { left: 56, right: 24, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: histPeriods.map((h) => h.period_ym) },
    yAxis: { type: 'value' as const },
    series: [
      {
        name: 'Net Revenue (IDR)',
        type: 'bar' as const,
        data: histPeriods.map((h) => h.net_revenue_idr),
        itemStyle: { color: '#0f766e', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'EBITDA (IDR)',
        type: 'line' as const,
        smooth: true,
        data: histPeriods.map((h) => h.ebitda_idr),
        itemStyle: { color: '#f59e0b' },
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <StatCard
          label="Verified Revenue"
          value={formatIDR(s.actualTotalRevenueIdr, true)}
          subtext={`${formatNum(s.actualOrders)} orders · AOV ${formatIDR(s.actualAovIdr)}`}
          tone="primary"
        />
        <StatCard
          label="Actual EBITDA"
          value={formatIDR(s.actualEbitdaIdr, true)}
          subtext={`Margin ${formatPct(s.actualEbitdaMarginPct)}`}
          tone="success"
        />
        <StatCard
          label="Food Cost %"
          value={formatPct(s.actualFoodCostPct)}
          subtext={`Prime Cost ${formatPct(s.actualPrimeCostPct)}`}
          tone={s.actualFoodCostPct > 36 ? 'warning' : 'default'}
        />
        <StatCard
          label="Same-Store Growth"
          value={formatPct(s.sameStoreSalesGrowthPct)}
          subtext="Audited period delta"
          tone={s.sameStoreSalesGrowthPct >= 0 ? 'success' : 'danger'}
        />
        <StatCard
          label="Open Anomalies"
          value={String(s.openAnomaliesCount)}
          subtext="Correlation vs Causal audit"
          tone={s.openAnomaliesCount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Human Queue"
          value={String(s.pendingApprovalsCount)}
          subtext="AI never auto-executes"
          tone={s.pendingApprovalsCount > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard
            title="Audited Revenue vs EBITDA Trajectory"
            subtitle={`Scope: ${overview.dataScope} · Single financial truth from historical_actuals & live POS`}
          >
            <EChartBox
              option={revTrendOption}
              height={290}
              darkMode={darkMode}
              isEmpty={histPeriods.length === 0}
              emptyMessage="No audited historical periods found for active scope."
            />
          </SectionCard>
        </div>

        <SectionCard
          title="Priority Anomalies & Actions"
          subtitle="Requires human review before execution"
        >
          <div className="space-y-2.5 text-xs">
            {openAnoms.slice(0, 3).map((a) => (
              <div
                key={a.id}
                className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> {a.category}
                  </span>
                  <StatusIndicator kind={a.severity === 'CRITICAL' ? 'danger' : 'warning'} label={a.correlation_vs_causation} />
                </div>
                <p className="mt-1 text-slate-700 dark:text-slate-300 line-clamp-2">{a.factual_summary}</p>
              </div>
            ))}

            {pendingRecs.slice(0, 2).map((r) => (
              <div
                key={r.id}
                className="p-2.5 rounded-lg border border-teal-200 dark:border-teal-900/50 bg-teal-50/60 dark:bg-teal-950/20"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-teal-800 dark:text-teal-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> {r.rec_code}
                  </span>
                  <span className="font-mono text-teal-700 dark:text-teal-300">+{formatIDR(r.calculated_impact_idr, true)}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900 dark:text-slate-100">{r.title}</p>
              </div>
            ))}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                onClick={() => onNavigateTab('anomalies')}
                className="px-2.5 py-1.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-xs font-medium hover:opacity-90"
              >
                Review Anomalies
              </button>
              <button
                onClick={() => onNavigateTab('copilot')}
                className="px-2.5 py-1.5 rounded bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
              >
                Open AI Copilot & Queue
              </button>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Operational Pulse Across Integrated Modules" subtitle="KDS · Inventory · Workforce · CRM">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">KDS Kitchen Prep Speed</div>
            <div className="text-lg font-bold mt-0.5">{overview.operationsIntelligence.avgKitchenPrepMin} min</div>
            <div className="text-slate-500">{overview.operationsIntelligence.kdsDelayedTickets} delayed of {overview.operationsIntelligence.kdsTotalTickets} tickets</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">Inventory Reorder Alerts</div>
            <div className="text-lg font-bold mt-0.5">{overview.operationsIntelligence.lowStockReorderCount} SKUs</div>
            <div className="text-slate-500">Waste cost {formatIDR(s.wasteCostIdr, true)}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">Workforce Overtime Pay</div>
            <div className="text-lg font-bold mt-0.5">{formatIDR(overview.operationsIntelligence.payrollOvertimePayIdr, true)}</div>
            <div className="text-slate-500">Labor ratio {formatPct(s.actualLaborCostPct)}</div>
          </div>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">CRM Repeat Purchase Rate</div>
            <div className="text-lg font-bold mt-0.5">{formatPct(overview.operationsIntelligence.crmRepeatRatePct)}</div>
            <div className="text-slate-500">{overview.operationsIntelligence.crmActiveCustomers} active profiles</div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

export function BiRevenueAnalyticsPage({ overview, darkMode }: { overview: BiOverviewResponse; darkMode: boolean }) {
  const chOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Net Take Rate %', 'Baseline Mix %'], top: 0 },
    grid: { left: 48, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: overview.channelsIntelligence.map((c) => c.name) },
    yAxis: { type: 'value' as const, max: 100 },
    series: [
      {
        name: 'Net Take Rate %',
        type: 'bar' as const,
        data: overview.channelsIntelligence.map((c) => c.netTakeRatePct),
        itemStyle: { color: '#0f766e' },
      },
      {
        name: 'Baseline Mix %',
        type: 'bar' as const,
        data: overview.channelsIntelligence.map((c) => c.baselineMixPct),
        itemStyle: { color: '#3b82f6' },
      },
    ],
  };

  const chCols: ColumnDef<BiOverviewResponse['channelsIntelligence'][number]>[] = [
    { key: 'name', header: 'Sales Channel', render: (r) => <span className="font-semibold">{r.name}</span>, sortValue: (r) => r.name },
    { key: 'orders', header: 'POS Orders', align: 'right', render: (r) => formatNum(r.observedOrders), sortValue: (r) => r.observedOrders },
    { key: 'rev', header: 'Observed Net Revenue', align: 'right', render: (r) => formatIDR(r.observedNetRevenueIdr), sortValue: (r) => r.observedNetRevenueIdr },
    { key: 'mix', header: 'Baseline Mix', align: 'right', render: (r) => formatPct(r.baselineMixPct) },
    { key: 'comm', header: 'Aggregator Fee', align: 'right', render: (r) => formatPct(r.commissionPct) },
    {
      key: 'take',
      header: 'Net Take Rate',
      align: 'right',
      render: (r) => <StatusIndicator kind={r.netTakeRatePct >= 95 ? 'success' : 'warning'} label={formatPct(r.netTakeRatePct)} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Live POS Net Sales" value={formatIDR(overview.executiveSummary.livePosRevenueIdr)} subtext={`${overview.executiveSummary.livePosOrders} settled orders`} tone="primary" />
        <StatCard label="Live POS Discounts" value={formatIDR(overview.executiveSummary.livePosDiscountsIdr)} subtext="Promo + item deductions" />
        <StatCard label="Model 36M Revenue" value={formatIDR(overview.executiveSummary.modelTotal36MRevenueIdr, true)} subtext="Single calculation engine" tone="success" />
        <StatCard label="Same-Store Growth" value={formatPct(overview.executiveSummary.sameStoreSalesGrowthPct)} subtext="Per-outlet progression" />
      </div>
      <SectionCard title="Channel Mix & Net Take Rate Comparison" subtitle="Direct Dine-In / Takeaway vs Food Aggregators">
        <EChartBox option={chOption} height={260} darkMode={darkMode} />
      </SectionCard>
      <SectionCard title="Channel Performance Breakdown">
        <DataTable rows={overview.channelsIntelligence} columns={chCols} rowKey={(r) => r.code} searchPlaceholder="Search channels..." searchFilter={(r, q) => r.name.toLowerCase().includes(q)} />
      </SectionCard>
    </div>
  );
}

export function BiCostIntelligencePage({ overview, darkMode }: { overview: BiOverviewResponse; darkMode: boolean }) {
  const s = overview.executiveSummary;
  const costBarOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Food Cost %', 'Labor %'], top: 0 },
    grid: { left: 48, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: overview.outletPerformance.map((o) => o.code) },
    yAxis: { type: 'value' as const },
    series: [
      { name: 'Food Cost %', type: 'bar' as const, data: overview.outletPerformance.map((o) => o.modelFoodCostPct), itemStyle: { color: '#ef4444' } },
      { name: 'Labor %', type: 'bar' as const, data: overview.outletPerformance.map((o) => o.modelLaborPct), itemStyle: { color: '#6366f1' } },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Actual Food Cost %" value={formatPct(s.actualFoodCostPct)} subtext="Target <= 35.0%" tone={s.actualFoodCostPct > 36 ? 'warning' : 'success'} />
        <StatCard label="Store Labor %" value={formatPct(s.actualLaborCostPct)} subtext="Employer payroll cost" />
        <StatCard label="Prime Cost %" value={formatPct(s.actualPrimeCostPct)} subtext="Food + Labor (target < 55%)" tone={s.actualPrimeCostPct > 55 ? 'danger' : 'primary'} />
        <StatCard label="Kitchen Waste" value={formatIDR(s.wasteCostIdr)} subtext="Spoilage & shrinkage" tone="warning" />
        <StatCard label="Purchase Price Variance" value={formatIDR(s.ppvVarianceIdr)} subtext="3-Way match price delta" />
      </div>
      <SectionCard title="Outlet Prime Cost Benchmarking (Food % + Labor %)" subtitle="Highlights cost drift across store footprints">
        <EChartBox option={costBarOption} height={280} darkMode={darkMode} isEmpty={overview.outletPerformance.length === 0} />
      </SectionCard>
    </div>
  );
}

export function BiProfitabilityAnalyticsPage({ overview }: { overview: BiOverviewResponse }) {
  const cols: ColumnDef<BiOverviewResponse['outletPerformance'][number]>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span>, sortValue: (r) => r.code },
    { key: 'name', header: 'Outlet Name', render: (r) => <span>{r.name} <span className="text-xs text-slate-400">({r.city})</span></span>, sortValue: (r) => r.name },
    { key: 'posRev', header: 'Actual POS Sales', align: 'right', render: (r) => formatIDR(r.actualPosRevenueIdr), sortValue: (r) => r.actualPosRevenueIdr },
    { key: 'payroll', header: 'Actual Payroll', align: 'right', render: (r) => formatIDR(r.actualPayrollCostIdr), sortValue: (r) => r.actualPayrollCostIdr },
    { key: 'waste', header: 'Actual Waste', align: 'right', render: (r) => formatIDR(r.actualWasteCostIdr), sortValue: (r) => r.actualWasteCostIdr },
    { key: 'annRev', header: 'Annualized Run-Rate', align: 'right', render: (r) => formatIDR(r.modelAnnualRevenueIdr, true), sortValue: (r) => r.modelAnnualRevenueIdr },
    {
      key: 'ebitda',
      header: 'Store EBITDA %',
      align: 'right',
      render: (r) => <StatusIndicator kind={r.modelEbitdaMarginPct >= 20 ? 'success' : r.modelEbitdaMarginPct >= 14 ? 'warning' : 'danger'} label={formatPct(r.modelEbitdaMarginPct)} />,
      sortValue: (r) => r.modelEbitdaMarginPct,
    },
    { key: 'payback', header: 'Payback', align: 'right', render: (r) => `${r.modelPaybackMonths} mo`, sortValue: (r) => r.modelPaybackMonths },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatCard label="36M Projected EBITDA" value={formatIDR(overview.executiveSummary.modelTotal36MEbitdaIdr, true)} subtext="Single calculation source of truth" tone="success" />
        <StatCard label="Verified Historical EBITDA" value={formatIDR(overview.executiveSummary.actualEbitdaIdr, true)} subtext={`Margin ${formatPct(overview.executiveSummary.actualEbitdaMarginPct)}`} tone="primary" />
        <StatCard label="Active Outlets Tracked" value={String(overview.outletPerformance.length)} subtext="Actual POS + Store P&L scorecard" />
      </div>
      <SectionCard title="Outlet Profitability & Cost Leaderboard" subtitle="Combines actual transactional telemetry with store economic benchmarks">
        <DataTable
          rows={overview.outletPerformance}
          columns={cols}
          rowKey={(r) => r.outletId}
          searchPlaceholder="Filter outlets..."
          searchFilter={(r, q) => r.name.toLowerCase().includes(q) || r.city.toLowerCase().includes(q)}
        />
      </SectionCard>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
        <span><TrendingUp className="w-3.5 h-3.5 inline mr-1" />All outlet profitability rankings preserve strict isolation between audited actuals and forecast projections.</span>
      </div>
    </div>
  );
}
