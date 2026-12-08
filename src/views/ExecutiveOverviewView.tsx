import { EChartBox } from '../components/EChartBox';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { InteractiveDriverTree } from '../components/diagrams/InteractiveDriverTree';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type { ModelResponse, NavModuleId, OutletScorecardRow } from '../types/platform';
import { BookOpen, Calculator, Database, Download, Package, Receipt, ShoppingBag, Sparkles } from 'lucide-react';

interface ExecutiveOverviewViewProps {
  data: ModelResponse;
  darkMode: boolean;
  onNavigate: (tab: NavModuleId) => void;
  onOpenCopilot: () => void;
  onInspectTrace?: (traceKey?: string) => void;
}

export function ExecutiveOverviewView({ data, darkMode, onNavigate, onOpenCopilot, onInspectTrace }: ExecutiveOverviewViewProps) {
  const { model, comparison } = data;
  const { kpis, valuation, months, annualSummary, outletScorecard, integrityChecks, expansionGates } = model;

  const evDiff = comparison.improved.enterpriseValue - comparison.original.enterpriseValue;
  const ebitdaDiff = comparison.improved.ebitda36M - comparison.original.ebitda36M;
  const isEmpty = kpis.totalModeledOutlets === 0 && kpis.total36MRevenue === 0;

  // Chart 1: 36-Month Revenue, EBITDA & Closing Cash Trajectory
  const trajectoryOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Net Revenue', 'EBITDA', 'Closing Cash'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 24, top: 36, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: months.map((m) => `M${m.monthIndex}`),
      axisLabel: { fontSize: 10 },
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: {
        fontSize: 10,
        formatter: (v: number) => `${(v / 1e9).toFixed(1)}B`,
      },
    },
    series: [
      {
        name: 'Net Revenue',
        type: 'bar' as const,
        data: months.map((m) => Math.round(m.netRevenue)),
        itemStyle: { color: '#1D4ED8', borderRadius: [2, 2, 0, 0] },
      },
      {
        name: 'EBITDA',
        type: 'line' as const,
        smooth: true,
        data: months.map((m) => Math.round(m.ebitda)),
        itemStyle: { color: '#15803D' },
        lineStyle: { width: 2 },
      },
      {
        name: 'Closing Cash',
        type: 'line' as const,
        smooth: true,
        data: months.map((m) => Math.round(m.closingCash)),
        itemStyle: { color: '#0284C7' },
        lineStyle: { width: 2, type: 'dashed' as const },
      },
    ],
  };

  // Chart 2: Enterprise Value Waterfall Bridge
  const waterfallOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 60, right: 20, top: 24, bottom: 32 },
    xAxis: {
      type: 'category' as const,
      data: ['PV Explicit FCFF', 'PV Terminal Val', 'Enterprise Val', 'Less Net Debt', 'Equity Value'],
      axisLabel: { fontSize: 10, interval: 0 },
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(1)}B` },
    },
    series: [
      {
        type: 'bar' as const,
        data: [
          { value: Math.round(valuation.pvExplicitFcff), itemStyle: { color: '#2563EB' } },
          { value: Math.round(valuation.pvTerminalValue), itemStyle: { color: '#4F46E5' } },
          { value: Math.round(valuation.enterpriseValue), itemStyle: { color: '#1E293B' } },
          { value: Math.round(-valuation.netDebt), itemStyle: { color: valuation.netDebt > 0 ? '#DC2626' : '#15803D' } },
          { value: Math.round(valuation.equityValue), itemStyle: { color: '#15803D' } },
        ],
        barWidth: '48%',
      },
    ],
  };

  // Chart 3 (124_Charts): Unit Economics Margin % Trajectory vs Active Outlets
  const marginTrajectoryOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Food Cost %', 'Labor %', 'EBITDA Margin %', 'Active Outlets'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 44, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: months.map((m) => `M${m.monthIndex}`), axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${v}%` } },
      { type: 'value' as const, min: 0, splitLine: { show: false }, axisLabel: { fontSize: 10 } },
    ],
    series: [
      {
        name: 'Food Cost %',
        type: 'line' as const,
        smooth: true,
        data: months.map((m) => (m.netRevenue > 0 ? Number(((m.foodCost / m.netRevenue) * 100).toFixed(1)) : 0)),
        itemStyle: { color: '#D97706' },
      },
      {
        name: 'Labor %',
        type: 'line' as const,
        smooth: true,
        data: months.map((m) => (m.netRevenue > 0 ? Number(((m.laborCost / m.netRevenue) * 100).toFixed(1)) : 0)),
        itemStyle: { color: '#64748B' },
      },
      {
        name: 'EBITDA Margin %',
        type: 'line' as const,
        smooth: true,
        data: months.map((m) => Number(m.ebitdaMarginPct.toFixed(1))),
        itemStyle: { color: '#15803D' },
        lineStyle: { width: 2.5 },
      },
      {
        name: 'Active Outlets',
        type: 'bar' as const,
        yAxisIndex: 1,
        data: months.map((m) => m.activeOutlets),
        itemStyle: { color: 'rgba(37, 99, 235, 0.22)' },
      },
    ],
  };

  // Chart 4 (124_Charts): 36M Revenue Cost Allocation Donut
  const totalFood = months.reduce((s, m) => s + m.foodCost, 0);
  const totalPkgChannel = months.reduce((s, m) => s + m.packagingCost + m.channelAndPaymentFees, 0);
  const totalLabor = months.reduce((s, m) => s + m.laborCost, 0);
  const totalRentUtil = months.reduce((s, m) => s + m.rentCost + m.utilitiesCost, 0);
  const totalHqCkMkt = months.reduce((s, m) => s + m.marketingCost + m.corporateOpex + m.centralKitchenOpex, 0);
  const costAllocationOption = {
    tooltip: { trigger: 'item' as const, formatter: '{b}: {d}%' },
    legend: { bottom: 0, textStyle: { fontSize: 10 } },
    series: [
      {
        type: 'pie' as const,
        radius: ['42%', '70%'],
        center: ['50%', '44%'],
        label: { fontSize: 10, formatter: '{d}%' },
        data: [
          { name: 'Food Cost', value: Math.max(0, Math.round(totalFood)), itemStyle: { color: '#D97706' } },
          { name: 'Pkg & Channel', value: Math.max(0, Math.round(totalPkgChannel)), itemStyle: { color: '#F59E0B' } },
          { name: 'Labor & BPJS', value: Math.max(0, Math.round(totalLabor)), itemStyle: { color: '#475569' } },
          { name: 'Rent & Utilities', value: Math.max(0, Math.round(totalRentUtil)), itemStyle: { color: '#6366F1' } },
          { name: 'Mkt, HQ & CK', value: Math.max(0, Math.round(totalHqCkMkt)), itemStyle: { color: '#94A3B8' } },
          { name: 'EBITDA', value: Math.max(0, Math.round(kpis.total36MEbitda)), itemStyle: { color: '#15803D' } },
        ],
      },
    ],
  };

  const outletCols: ColumnDef<OutletScorecardRow>[] = [
    { key: 'code', header: 'Code', sortValue: (r) => r.code, render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'name',
      header: 'Outlet',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{r.name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {r.city} · M{r.openingMonth} · {r.status}
          </div>
        </div>
      ),
    },
    { key: 'tx', header: 'Tx / Mo', align: 'right', sortValue: (r) => r.monthlyTransactions, render: (r) => formatNum(r.monthlyTransactions) },
    { key: 'rev', header: 'Net Rev / Mo', align: 'right', sortValue: (r) => r.monthlyRevenue, render: (r) => formatIDR(r.monthlyRevenue, true) },
    { key: 'fc', header: 'Food Cost %', align: 'right', sortValue: (r) => r.foodCostPct, render: (r) => formatPct(r.foodCostPct) },
    { key: 'ebitda', header: 'Store EBITDA', align: 'right', sortValue: (r) => r.storeEbitda, render: (r) => formatIDR(r.storeEbitda, true) },
    {
      key: 'margin',
      header: 'EBITDA %',
      align: 'right',
      sortValue: (r) => r.storeEbitdaMarginPct,
      render: (r) => (
        <StatusIndicator
          kind={r.storeEbitdaMarginPct >= 18 ? 'success' : 'warning'}
          label={formatPct(r.storeEbitdaMarginPct)}
        />
      ),
    },
    { key: 'util', header: 'Util %', align: 'right', sortValue: (r) => r.capacityUtilizationPct, render: (r) => formatPct(r.capacityUtilizationPct) },
    { key: 'payback', header: 'Payback', align: 'right', sortValue: (r) => r.paybackMonths, render: (r) => `${r.paybackMonths} mo` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Executive Overview · 121_Executive_Summary & 124_Charts"
        title="Executive Performance & Valuation Cockpit"
        subtitle={`36-Month Horizon · ${kpis.totalModeledOutlets} Modeled Outlets (${kpis.activeOutletCount} Active/Ramping) · ${valuation.methodologyNote}`}
        actions={
          <>
            <a
              href={`/api/v1/reports/export?type=income-statement&format=xlsx&version=${model.version}&scenario=${model.scenario}`}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export 36M XLSX
            </a>
            <button
              type="button"
              onClick={onOpenCopilot}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Ask AI Copilot
            </button>
          </>
        }
      />

      {isEmpty ? (
        <EmptyState
          icon={<Database className="w-5 h-5" aria-hidden="true" />}
          title="No Modeled Outlets or Transactions Available"
          description="The database is currently empty. Restore the 5-outlet baseline or generate a synthetic dataset in the Synthetic Data Lab to populate executive projections."
          action={
            <button
              type="button"
              onClick={() => onNavigate('synthetic')}
              className="min-h-[36px] px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md"
            >
              Open Synthetic Data Lab / Restore Baseline
            </button>
          }
        />
      ) : (
        <>
          {/* Primary KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="36M Net Revenue"
              value={formatIDR(kpis.total36MRevenue, true)}
              subtext={`Avg ${formatNum(kpis.avgMonthlyTransactions)} tx/mo`}
              tone="primary"
            />
            <StatCard
              label="36M Consolidated EBITDA"
              value={formatIDR(kpis.total36MEbitda, true)}
              subtext={`Margin ${formatPct(kpis.avgEbitdaMarginPct)}`}
              tone={kpis.avgEbitdaMarginPct >= 15 ? 'success' : 'warning'}
            />
            <StatCard
              label="36M Net Income"
              value={formatIDR(kpis.total36MNetIncome, true)}
              subtext={`Food ${formatPct(kpis.foodCostPct)} · Labor ${formatPct(kpis.laborPct)}`}
              tone={kpis.total36MNetIncome >= 0 ? 'default' : 'danger'}
            />
            <StatCard
              label="Closing Cash (M36)"
              value={formatIDR(kpis.endingCashM36, true)}
              subtext={`Min Buffer ${formatIDR(kpis.minCashBalance, true)}`}
              tone={kpis.minCashBalance >= 0 ? 'success' : 'danger'}
            />
            <StatCard
              label="Enterprise Value (DCF)"
              value={formatIDR(valuation.enterpriseValue, true)}
              subtext={`WACC ${formatPct(valuation.waccPct, 2)} · g ${formatPct(valuation.terminalGrowthPct)}`}
            />
            <StatCard
              label="Equity Value Bridge"
              value={formatIDR(valuation.equityValue, true)}
              subtext={`IRR ${formatPct(valuation.irrPct)} · ROIC ${formatPct(valuation.roicPct)}`}
            />
            <StatCard
              label="Total Initial CapEx"
              value={formatIDR(kpis.totalInitialInvestment, true)}
              subtext={`Payback ${valuation.paybackMonths} months`}
            />
            <StatCard
              label="Break-Even / Outlet"
              value={`${formatNum(kpis.breakEvenTxPerOutletMonth)} tx/mo`}
              subtext={`Weighted AOV ${formatIDR(kpis.weightedAov)}`}
            />
          </div>

          {/* End-to-End Platform Workflow Diagram */}
          <WorkflowDiagram
            title="Integrated QSR Business & Financial Architecture Pipeline"
            subtitle="Click any stage to navigate directly to the operational or financial module"
            steps={[
              {
                id: 'wf-comm',
                stepNumber: '01 · Commercial',
                title: 'Menu, Channels & Demand',
                subtitle: 'Product mix, pricing, and channel fee rates set AOV & traffic',
                metric: `AOV ${formatIDR(kpis.weightedAov)}`,
                metricNote: `${formatNum(kpis.avgMonthlyTransactions)} tx/mo avg`,
                tone: 'primary',
                icon: <ShoppingBag className="w-3.5 h-3.5" />,
                onClick: () => onNavigate('commercial'),
              },
              {
                id: 'wf-ops',
                stepNumber: '02 · Operations',
                title: 'POS & Kitchen Capacity',
                subtitle: 'Sales transactions trigger recipe BOM depletion & shift logs',
                metric: `${kpis.activeOutletCount}/${kpis.totalModeledOutlets} Outlets`,
                metricNote: 'Live POS → Stock',
                tone: 'neutral',
                icon: <Receipt className="w-3.5 h-3.5" />,
                onClick: () => onNavigate('operations'),
              },
              {
                id: 'wf-inv',
                stepNumber: '03 · Supply & BOM',
                title: 'Central Kitchen & Stock',
                subtitle: 'PO/GRN procurement & waste adjust food cost %',
                metric: `Food ${formatPct(kpis.foodCostPct)}`,
                metricNote: data.centralKitchen.active ? 'CK Savings Active' : 'CK Inactive',
                tone: 'warning',
                icon: <Package className="w-3.5 h-3.5" />,
                onClick: () => onNavigate('inventory'),
              },
              {
                id: 'wf-gl',
                stepNumber: '04 · Accounting',
                title: 'Double-Entry GL & 3-Stmt',
                subtitle: 'Balanced journals & 36M P&L / Balance Sheet / Cash Flow',
                metric: `EBITDA ${formatIDR(kpis.total36MEbitda, true)}`,
                metricNote: `Margin ${formatPct(kpis.avgEbitdaMarginPct)}`,
                tone: 'success',
                icon: <BookOpen className="w-3.5 h-3.5" />,
                onClick: () => onNavigate('statements'),
              },
              {
                id: 'wf-val',
                stepNumber: '05 · Valuation',
                title: 'DCF, Gates & Decisions',
                subtitle: 'FCFF discounting at WACC drives Equity Value & Rollout',
                metric: `EV ${formatIDR(valuation.enterpriseValue, true)}`,
                metricNote: `IRR ${formatPct(valuation.irrPct)}`,
                tone: 'primary',
                icon: <Calculator className="w-3.5 h-3.5" />,
                onClick: () => onNavigate('valuation'),
              },
            ]}
          />

          {/* Dual Model Comparison (Version A Original vs Version B Improved) */}
          <SectionCard
            title="Dual Calculation Audit: Version A (Original Excel) vs Version B (Improved Engine)"
            subtitle={`Active Engine: ${
              model.version === 'ORIGINAL'
                ? 'Version A — Original Workbook Logic'
                : 'Version B — Improved Operational & Tax Logic'
            }`}
            headerRight={
              <div className="flex items-center gap-3">
                {onInspectTrace && (
                  <button
                    type="button"
                    onClick={() => onInspectTrace('EBITDA')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Trace Formula Logic
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
                >
                  Inspect 97-Sheet Registry
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-sm">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Version A — Original Model ({model.scenario})
                </div>
                <div className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  EBITDA {formatIDR(comparison.original.ebitda36M, true)} · EV{' '}
                  {formatIDR(comparison.original.enterpriseValue, true)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Version B — Improved Engine ({model.scenario})
                </div>
                <div className="mt-1 font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                  EBITDA {formatIDR(comparison.improved.ebitda36M, true)} · EV{' '}
                  {formatIDR(comparison.improved.enterpriseValue, true)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Documented Methodology Delta (B − A)</div>
                <div className="mt-1 font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  EBITDA {ebitdaDiff >= 0 ? '+' : ''}
                  {formatIDR(ebitdaDiff, true)} · EV {evDiff >= 0 ? '+' : ''}
                  {formatIDR(evDiff, true)}
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Interactive Value Driver Tree */}
          <InteractiveDriverTree data={data} onInspectTrace={onInspectTrace} />

          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard
              className="lg:col-span-2"
              title="36-Month Consolidated Revenue, EBITDA & Cash Trajectory"
              headerRight={
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  M1 – M36 · {model.scenario}
                </span>
              }
            >
              <EChartBox
                option={trajectoryOption}
                height={290}
                darkMode={darkMode}
                ariaLabel="36-month consolidated net revenue, EBITDA, and closing cash trajectory"
                isEmpty={months.length === 0}
              />
            </SectionCard>

            <SectionCard
              title="DCF Valuation Bridge"
              headerRight={
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  WACC {formatPct(valuation.waccPct, 2)}
                </span>
              }
            >
              <EChartBox
                option={waterfallOption}
                height={290}
                darkMode={darkMode}
                ariaLabel="DCF Enterprise Value to Equity Value bridge chart"
              />
            </SectionCard>
          </div>

          {/* Charts Row 2 (124_Charts): Operating Margin Trajectory & Cost Allocation */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard
              className="lg:col-span-2"
              title="Operating Leverage & Margin % Trajectory vs Outlet Rollout (124_Charts)"
              subtitle="Food cost %, Labor %, and EBITDA margin % scaling against active outlet count"
            >
              <EChartBox
                option={marginTrajectoryOption}
                height={265}
                darkMode={darkMode}
                ariaLabel="36-month Food cost, Labor, and EBITDA margin percentages versus active outlets"
                isEmpty={months.length === 0}
              />
            </SectionCard>

            <SectionCard
              title="36-Month Revenue Allocation Mix"
              subtitle="Share of Net Revenue across COGS, Opex, and EBITDA"
            >
              <EChartBox
                option={costAllocationOption}
                height={265}
                darkMode={darkMode}
                ariaLabel="36-month revenue cost and EBITDA breakdown donut chart"
                isEmpty={kpis.total36MRevenue === 0}
              />
            </SectionCard>
          </div>

          {/* Annual Summary Table */}
          <SectionCard title="3-Year Financial Summary (121_Executive_Summary)">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left font-medium">
                      Period
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Net Revenue
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Gross Profit
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Opex
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      EBITDA
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      EBITDA %
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Net Income
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      FCFF
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Ending Cash
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {annualSummary.map((yr) => (
                    <tr key={yr.year} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">{yr.label}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(yr.revenue, true)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(yr.grossProfit, true)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(yr.opex, true)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-medium">
                        {formatIDR(yr.ebitda, true)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatPct(yr.ebitdaMarginPct)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(yr.netIncome, true)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(yr.fcff, true)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(yr.endingCash, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          {/* Outlet Scorecard */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Outlet Scorecard (123_Outlet_Scorecard · Independent Outlet Economics)
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('expansion')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Manage Outlets & Expansion Gates
              </button>
            </div>
            <DataTable
              rows={outletScorecard}
              columns={outletCols}
              rowKey={(r) => r.outletId}
              pageSize={8}
              caption="Outlet Scorecard performance table"
            />
          </div>

          {/* Integrity Checks & Expansion Gates Side-by-Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Model Integrity & Accounting Checks (09_Model_Check)">
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {integrityChecks.map((chk) => (
                  <div key={chk.checkName} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{chk.checkName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {chk.sheetRef} · {chk.actual}
                      </div>
                    </div>
                    <StatusIndicator
                      kind={chk.status === 'PASS' ? 'success' : chk.status === 'WARN' ? 'warning' : 'danger'}
                      label={chk.status}
                    />
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Expansion Gate Readiness (100_Expansion_Plan)">
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {expansionGates.map((g) => (
                  <div key={g.gateName} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{g.gateName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Threshold: {g.thresholdDesc}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {g.currentValueFormatted}
                      </div>
                      <StatusIndicator
                        kind={g.status === 'PASS' ? 'success' : g.status === 'CONDITIONAL' ? 'warning' : 'danger'}
                        label={g.status}
                        className="mt-0.5"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}
