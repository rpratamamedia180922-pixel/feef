import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { apiFetch } from '../lib/api';
import { formatIDR, formatPct } from '../lib/formatters';
import { EChartBox } from '../components/EChartBox';
import {
  FeedbackBanner,
  PageHeader,
  SectionCard,
  StatCard,
  StatusIndicator,
} from '../components/ui';
import { FinanceLedgerPages } from './finance/FinanceLedgerPages';
import { FinancePlanningPages } from './finance/FinancePlanningPages';
import { FinanceConsolidationPages } from './finance/FinanceConsolidationPages';
import type {
  CalcVersion,
  FinanceControlOverviewResponse,
  FinanceStatementGranularity,
  Outlet,
  ScenarioType,
} from '../types/platform';
import {
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GitMerge,
  Landmark,
  Layers,
  Scale,
  TrendingUp,
  Wallet,
} from 'lucide-react';

export type FinancePageId =
  | 'overview'
  | 'ledger'
  | 'journals'
  | 'statements'
  | 'budgets'
  | 'forecast'
  | 'cash'
  | 'bank_recon'
  | 'outlet_pnl'
  | 'tax'
  | 'consolidation'
  | 'audit_close';

const FINANCE_PAGES: Array<{ id: FinancePageId; label: string; icon: typeof Layers }> = [
  { id: 'overview', label: '1. Financial Overview', icon: Layers },
  { id: 'ledger', label: '2. General Ledger', icon: BookOpen },
  { id: 'journals', label: '3. Journal Management', icon: FileSpreadsheet },
  { id: 'statements', label: '4. Financial Statements', icon: Landmark },
  { id: 'budgets', label: '5. Budget Control', icon: Calculator },
  { id: 'forecast', label: '6. Rolling Forecast', icon: TrendingUp },
  { id: 'cash', label: '7. Cash Management', icon: Wallet },
  { id: 'bank_recon', label: '8. Bank Reconciliation', icon: CheckCircle2 },
  { id: 'outlet_pnl', label: '9. Outlet Profitability', icon: Building2 },
  { id: 'tax', label: '10. Tax Management', icon: Scale },
  { id: 'consolidation', label: '11. Consolidation & WC', icon: GitMerge },
  { id: 'audit_close', label: '12. Audit & Closing', icon: ClipboardCheck },
];

interface FinanceControlTowerViewProps {
  outlets: Outlet[];
  outletId: number | null;
  version: CalcVersion;
  scenario: ScenarioType;
  darkMode: boolean;
  onChanged: () => Promise<void>;
  initialTab?: FinancePageId;
}

export function FinanceControlTowerView({
  outlets,
  outletId,
  version,
  scenario,
  darkMode,
  onChanged,
  initialTab,
}: FinanceControlTowerViewProps) {
  const [activePage, setActivePage] = useState<FinancePageId>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setActivePage(initialTab);
  }, [initialTab]);
  const [granularity, setGranularity] = useState<FinanceStatementGranularity>('MONTHLY');
  const [periodYm, setPeriodYm] = useState<string>('2026-12');
  const [customStart, setCustomStart] = useState<string>('2026-01-01');
  const [customEnd, setCustomEnd] = useState<string>('2026-12-31');
  const [includeSynthetic, setIncludeSynthetic] = useState<boolean>(true);

  const [data, setData] = useState<FinanceControlOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'info'; msg: string } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        granularity,
        periodYm,
        includeSynthetic: String(includeSynthetic),
        version,
        scenario,
      });
      if (outletId) qs.set('outletId', String(outletId));
      if (granularity === 'CUSTOM') {
        qs.set('startDate', customStart);
        qs.set('endDate', customEnd);
      }
      const res = await apiFetch<FinanceControlOverviewResponse>(`/api/v1/finance/overview?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setBanner({ tone: 'error', msg: err instanceof Error ? err.message : 'Failed to load Finance Control Tower' });
    } finally {
      setLoading(false);
    }
  }, [granularity, periodYm, customStart, customEnd, includeSynthetic, outletId, version, scenario]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleRefreshAll = async () => {
    await loadOverview();
    await onChanged();
  };

  const overviewChartOption = useMemo<EChartsOption>(() => {
    const months = data?.rollingForecast.monthlySeries.slice(0, 12) ?? [];
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Forecast Revenue (M)', 'Forecast EBITDA (M)', 'Cash Balance (M)'], textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 } },
      grid: { left: 52, right: 20, top: 36, bottom: 30 },
      xAxis: { type: 'category' as const, data: months.map((m) => m.periodLabel), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `${v}M` } },
      series: [
        { name: 'Forecast Revenue (M)', type: 'bar' as const, data: months.map((m) => Math.round(m.netRevenue / 1e6)), itemStyle: { color: '#2563eb' } },
        { name: 'Forecast EBITDA (M)', type: 'line' as const, smooth: true, data: months.map((m) => Math.round(m.ebitda / 1e6)), itemStyle: { color: '#10b981' } },
        { name: 'Cash Balance (M)', type: 'line' as const, smooth: true, data: months.map((m) => Math.round(m.closingCash / 1e6)), itemStyle: { color: '#d97706' } },
      ],
    };
  }, [data?.rollingForecast.monthlySeries, darkMode]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enterprise Finance Control Tower"
        subtitle={`Double-entry GL, multi-period reporting, budgets, 12–36M rolling forecasts, treasury, outlet consolidation & Indonesian tax · Scope: ${data.filter.label}`}
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={granularity}
              onChange={(e) => setGranularity(e.target.value as FinanceStatementGranularity)}
              aria-label="Statement period granularity"
              className="min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-medium"
            >
              <option value="DAILY">Daily</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="ANNUAL">Annual</option>
              <option value="YTD">Year-to-Date (YTD)</option>
              <option value="CUSTOM">Custom Range</option>
            </select>
            <input
              type="month"
              value={periodYm}
              onChange={(e) => setPeriodYm(e.target.value)}
              aria-label="Reference accounting period"
              className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono"
            />
            {granularity === 'CUSTOM' && (
              <>
                <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </>
            )}
            <label className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 cursor-pointer">
              <input type="checkbox" checked={includeSynthetic} onChange={(e) => setIncludeSynthetic(e.target.checked)} />
              <span>Include Synthetic</span>
            </label>
          </div>
        }
      />

      {banner && (
        <FeedbackBanner
          tone={banner.tone}
          title={banner.tone === 'error' ? 'Financial Control Alert' : 'Finance Control Update'}
          message={banner.msg}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* 8 Executive Financial Control Tower KPIs (§M) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Actual GL Revenue" value={formatIDR(data.kpis.revenue)} subtext={data.filter.label} />
        <StatCard label="Gross Profit" value={formatIDR(data.kpis.grossProfit)} subtext={`Margin ${formatPct(data.financialStatements.profitAndLoss.grossMarginPct)}`} />
        <StatCard label="Period EBITDA" value={formatIDR(data.kpis.ebitda)} subtext={`Margin ${formatPct(data.financialStatements.profitAndLoss.ebitdaMarginPct)}`} />
        <StatCard label="Period Net Income" value={formatIDR(data.kpis.netIncome)} subtext="Actual Posted GL" />
        <StatCard label="Treasury Cash Position" value={formatIDR(data.kpis.cashPosition)} subtext={`${data.treasury.cashAccounts.length} Active Cash/Bank Accounts`} />
        <StatCard label="Budget Utilization" value={formatPct(data.kpis.budgetUtilizationPct)} subtext={`${data.provenanceBreakdown.budgetPlans} Active Budgets`} />
        <StatCard label="Net Working Capital" value={formatIDR(data.kpis.workingCapitalNwc)} subtext={`CCC: ${data.workingCapital.cashConversionCycleDays} days`} />
        <StatCard label="Outstanding Payables" value={formatIDR(data.kpis.outstandingPayables)} subtext="Open Supplier AP (2101)" />
      </div>

      {/* Explicit Data Provenance Separation Bar (§A) */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-[11px] font-mono">
        <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-500">ACTUAL GL</div>
          <div className="font-semibold text-emerald-700 dark:text-emerald-400">{data.provenanceBreakdown.actualGlJournals} Posted JEs</div>
        </div>
        <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-500">BUDGETS</div>
          <div className="font-semibold text-blue-700 dark:text-blue-400">{data.provenanceBreakdown.budgetPlans} Controlled Plans</div>
        </div>
        <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-500">FORECASTS</div>
          <div className="font-semibold text-indigo-700 dark:text-indigo-400">{data.provenanceBreakdown.forecastVersions} Rolling Versions</div>
        </div>
        <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-500">SCENARIO</div>
          <div className="font-semibold">{data.provenanceBreakdown.activeScenario} ({data.provenanceBreakdown.calcVersion})</div>
        </div>
        <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-500">TB & BS IDENTITY</div>
          <div className="font-semibold text-emerald-700 dark:text-emerald-400">
            {data.trialBalanceTotals.isBalanced && data.financialStatements.balanceSheet.isBalanced ? '0 IDR VARIANCE' : 'CHECK VARIANCE'}
          </div>
        </div>
        <div className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-500">SYNTHETIC DATA</div>
          <div className="font-semibold text-amber-700 dark:text-amber-400">{data.provenanceBreakdown.syntheticGlCount} Tagged JEs</div>
        </div>
      </div>

      {/* 12-Page Interactive Navigation Strip */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {FINANCE_PAGES.map((p) => {
          const Icon = p.icon;
          const active = activePage === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePage(p.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-blue-700 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      {/* PAGE 1: FINANCIAL OVERVIEW */}
      {activePage === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard
              title="12-Month Rolling Forecast vs Liquidity Trajectory"
              subtitle="Live projection engine trajectory anchored to baseline assumptions"
              className="lg:col-span-2"
            >
              <EChartBox option={overviewChartOption} height={280} darkMode={darkMode} isEmpty={data.rollingForecast.monthlySeries.length === 0} />
            </SectionCard>

            <SectionCard title="Double-Entry & Control Health" subtitle="Live ledger, subledger parity & treasury readiness">
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Trial Balance (Dr = Cr)</span>
                  <StatusIndicator kind={data.trialBalanceTotals.isBalanced ? 'success' : 'danger'} label={data.trialBalanceTotals.isBalanced ? 'BALANCED' : 'UNBALANCED'} />
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Balance Sheet (A = L + E)</span>
                  <StatusIndicator kind={data.financialStatements.balanceSheet.isBalanced ? 'success' : 'danger'} label={data.financialStatements.balanceSheet.isBalanced ? 'BALANCED' : 'VARIANCE'} />
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Active GL Mappings</span>
                  <span className="font-mono font-semibold">{data.accountingMappings.length} Automated Events</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Working Capital (DIO/DSO/DPO)</span>
                  <span className="font-mono">{data.workingCapital.dioDays}d / {data.workingCapital.dsoDays}d / {data.workingCapital.dpoDays}d</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span>Intercompany Eliminations</span>
                  <span className="font-mono font-semibold">{formatIDR(data.consolidation.intercompanyEliminated)}</span>
                </div>
                <div className="pt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setActivePage('journals')} className="min-h-[34px] px-2.5 bg-blue-700 text-white rounded font-medium">Post Journal</button>
                  <button type="button" onClick={() => setActivePage('audit_close')} className="min-h-[34px] px-2.5 border border-slate-300 dark:border-slate-700 rounded font-medium">Run 12 Tests</button>
                </div>
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Repository Audit & Gap Analysis Matrix (§B)" subtitle="Integrated enterprise financial architecture extending FEEF COA, GL, DCF, Tax & Subledgers without duplication">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="text-left py-2 px-2">Enterprise Financial Capability</th>
                    <th className="text-left py-2 px-2">Audit Status</th>
                    <th className="text-left py-2 px-2">Implementation & Integration Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.auditMatrix.map((row) => (
                    <tr key={row.feature}>
                      <td className="py-2 px-2 font-medium">{row.feature}</td>
                      <td className="py-2 px-2">
                        <StatusIndicator kind={row.status.includes('BUILT') || row.status.includes('INTEGRATED') ? 'success' : 'info'} label={row.status} />
                      </td>
                      <td className="py-2 px-2 text-slate-600 dark:text-slate-300">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {(activePage === 'ledger' || activePage === 'journals' || activePage === 'statements') && (
        <FinanceLedgerPages
          page={activePage}
          data={data}
          outlets={outlets}
          onChanged={handleRefreshAll}
          onBanner={(tone, msg) => setBanner({ tone, msg })}
        />
      )}

      {(activePage === 'budgets' || activePage === 'forecast' || activePage === 'cash' || activePage === 'bank_recon') && (
        <FinancePlanningPages
          page={activePage}
          data={data}
          outlets={outlets}
          darkMode={darkMode}
          onChanged={handleRefreshAll}
          onBanner={(tone, msg) => setBanner({ tone, msg })}
        />
      )}

      {(activePage === 'outlet_pnl' || activePage === 'tax' || activePage === 'consolidation' || activePage === 'audit_close') && (
        <FinanceConsolidationPages
          page={activePage}
          data={data}
          outlets={outlets}
          darkMode={darkMode}
          onChanged={handleRefreshAll}
          onBanner={(tone, msg) => setBanner({ tone, msg })}
        />
      )}
    </div>
  );
}

void BarChart3;
