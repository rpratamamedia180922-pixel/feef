import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard } from '../components/ui';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { formatIDR, formatPct } from '../lib/formatters';
import type { ModelResponse, Outlet } from '../types/platform';
import { Banknote, Building2, Download, Landmark, Package, Plus, Receipt, RefreshCw, Save } from 'lucide-react';

interface AssumptionRow {
  id: number;
  param_key: string;
  param_name: string;
  param_value: number;
  unit: string;
}

interface ActualSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  ebitda: number;
  netIncome: number;
}

interface BudgetRow {
  id: number;
  period_ym: string;
  budget_revenue_idr: number;
  budget_cogs_idr: number;
  budget_opex_idr: number;
  budget_ebitda_idr: number;
  actual_revenue: number;
  actual_cogs: number;
  actual_opex: number;
  actual_ebitda: number;
}

export function FinancialStatementsView({
  data,
  outlets,
  onChanged,
  darkMode = false,
}: {
  data: ModelResponse;
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
}) {
  const [stmtTab, setStmtTab] = useState<'pnl' | 'variance' | 'bs' | 'cf' | 'wc' | 'capex'>('pnl');
  const [yearFilter, setYearFilter] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Actual vs Budget vs Forecast Variance data
  const [actualSummary, setActualSummary] = useState<ActualSummary | null>(null);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);

  // Configurable Working Capital (DSO / DIO / DPO)
  const [wcAssumptions, setWcAssumptions] = useState<AssumptionRow[]>([]);
  const [wcDrafts, setWcDrafts] = useState<Record<number, string>>({});

  // Add CapEx form
  const [capOutletId, setCapOutletId] = useState<number>(outlets[0]?.id ?? 1);
  const [capName, setCapName] = useState('');
  const [capCategory, setCapCategory] = useState('Kitchen & Fitout');
  const [capCost, setCapCost] = useState('120000000');
  const [capLife, setCapLife] = useState('60');
  const [capMonth, setCapMonth] = useState('4');

  // Add Debt facility form
  const [loanLender, setLoanLender] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState('500000000');
  const [loanRate, setLoanRate] = useState('10.5');
  const [loanTenor, setLoanTenor] = useState('36');
  const [loanStartMonth, setLoanStartMonth] = useState('1');

  // Add Shareholder equity form
  const [shName, setShName] = useState('');
  const [shType, setShType] = useState('INVESTOR_COMMON');
  const [shPct, setShPct] = useState('10');
  const [shCapital, setShCapital] = useState('500000000');

  const loadAux = async () => {
    const [accRes, bRes, aRes] = await Promise.all([
      apiFetch<{ actualSummary: ActualSummary }>('/api/v1/accounting/overview'),
      apiFetch<BudgetRow[]>('/api/v1/accounting/budgets'),
      apiFetch<AssumptionRow[]>('/api/v1/assumptions'),
    ]);
    setActualSummary(accRes.actualSummary);
    setBudgets(bRes);
    const wcList = aRes.filter((a) => ['dso_days', 'dio_days', 'dpo_days'].includes(a.param_key));
    setWcAssumptions(wcList);
    const drafts: Record<number, string> = {};
    for (const w of wcList) drafts[w.id] = String(w.param_value);
    setWcDrafts(drafts);
  };

  useEffect(() => {
    loadAux();
  }, []);

  const { months } = data.model;
  const slice = months.slice((yearFilter - 1) * 12, yearFilter * 12);

  const handleSaveWcDriver = async (item: AssumptionRow) => {
    setError(null);
    setNotice(null);
    const val = Number(wcDrafts[item.id]);
    if (!Number.isFinite(val) || val < 0) {
      setError('Working capital days must be >= 0.');
      return;
    }
    try {
      await apiFetch(`/api/v1/assumptions/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ param_value: val }),
      });
      setNotice(`Updated ${item.param_name} to ${val} days — NWC, Cash Flow, and Balance Sheet updated.`);
      await loadAux();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update working capital driver');
    }
  };

  const handleAddCapex = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/capital/assets', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: capOutletId || outlets[0]?.id || 1,
          name: capName,
          category: capCategory,
          acquisition_cost_idr: Number(capCost),
          useful_life_months: Number(capLife),
          opening_month: Number(capMonth),
        }),
      });
      setCapName('');
      setNotice('Incremental CapEx asset recorded and integrated into 36M Depreciation & Balance Sheet.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create CapEx asset');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/capital/loans', {
        method: 'POST',
        body: JSON.stringify({
          lender: loanLender,
          principal_idr: Number(loanPrincipal),
          annual_interest_rate_pct: Number(loanRate),
          tenor_months: Number(loanTenor),
          start_month: Number(loanStartMonth),
        }),
      });
      setLoanLender('');
      setNotice('Term loan debt facility added and linked to Debt & Interest amortization schedules.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create debt facility');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddShareholder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/v1/capital/shareholders', {
        method: 'POST',
        body: JSON.stringify({
          shareholder_name: shName,
          investor_type: shType,
          ownership_pct: Number(shPct),
          paid_in_capital_idr: Number(shCapital),
          dividend_policy_pct: 25,
        }),
      });
      setShName('');
      setNotice('Shareholder equity tranche recorded and Paid-In Capital synchronized.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record shareholder equity');
    } finally {
      setSubmitting(false);
    }
  };

  const shareholders = data.shareholders ?? [];
  const hasModelMonths = months.length > 0 && months.some((m) => m.netRevenue > 0 || m.totalAssets > 0);
  const monthLabels = months.map((m) => `M${m.monthIndex}`);

  const pnlChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthLabels, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      { name: 'Net Revenue', type: 'bar' as const, itemStyle: { color: '#1d4ed8', opacity: 0.78 }, data: months.map((m) => Number((m.netRevenue / 1e6).toFixed(1))) },
      { name: 'Gross Profit', type: 'line' as const, smooth: true, itemStyle: { color: '#0284c7' }, data: months.map((m) => Number((m.grossProfit / 1e6).toFixed(1))) },
      { name: 'EBITDA', type: 'line' as const, smooth: true, itemStyle: { color: '#059669' }, data: months.map((m) => Number((m.ebitda / 1e6).toFixed(1))) },
      { name: 'Net Income', type: 'line' as const, smooth: true, itemStyle: { color: '#7c3aed' }, data: months.map((m) => Number((m.netIncome / 1e6).toFixed(1))) },
    ],
  };

  const bsChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthLabels, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      { name: 'Cash & Bank', type: 'bar' as const, stack: 'assets', itemStyle: { color: '#059669' }, data: months.map((m) => Number((m.closingCash / 1e6).toFixed(1))) },
      { name: 'AR + Inventory', type: 'bar' as const, stack: 'assets', itemStyle: { color: '#38bdf8' }, data: months.map((m) => Number(((m.ar + m.inventory) / 1e6).toFixed(1))) },
      { name: 'Fixed Assets (Net)', type: 'bar' as const, stack: 'assets', itemStyle: { color: '#1d4ed8' }, data: months.map((m) => Number((m.fixedAssetsNet / 1e6).toFixed(1))) },
      { name: 'Total Liabilities', type: 'line' as const, itemStyle: { color: '#dc2626' }, data: months.map((m) => Number((m.totalLiabilities / 1e6).toFixed(1))) },
      { name: 'Total Equity', type: 'line' as const, itemStyle: { color: '#d97706' }, data: months.map((m) => Number((m.totalEquity / 1e6).toFixed(1))) },
    ],
  };

  const cfChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 56, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthLabels, axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, name: 'Flow (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
      { type: 'value' as const, name: 'Closing Cash', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    ],
    series: [
      { name: 'CFO', type: 'bar' as const, itemStyle: { color: '#059669' }, data: months.map((m) => Number((m.cfo / 1e6).toFixed(1))) },
      { name: 'CFI (CapEx)', type: 'bar' as const, itemStyle: { color: '#dc2626' }, data: months.map((m) => Number((m.cfi / 1e6).toFixed(1))) },
      { name: 'CFF (Debt/Eq)', type: 'bar' as const, itemStyle: { color: '#d97706' }, data: months.map((m) => Number((m.cff / 1e6).toFixed(1))) },
      { name: 'Closing Cash', type: 'line' as const, yAxisIndex: 1, smooth: true, itemStyle: { color: '#1d4ed8' }, data: months.map((m) => Number((m.closingCash / 1e6).toFixed(1))) },
    ],
  };

  const wcChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthLabels, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      { name: 'Inventory (DIO)', type: 'line' as const, smooth: true, itemStyle: { color: '#d97706' }, data: months.map((m) => Number((m.inventory / 1e6).toFixed(1))) },
      { name: 'Accounts Receivable (DSO)', type: 'line' as const, smooth: true, itemStyle: { color: '#0284c7' }, data: months.map((m) => Number((m.ar / 1e6).toFixed(1))) },
      { name: 'Accounts Payable (DPO)', type: 'line' as const, smooth: true, itemStyle: { color: '#059669' }, data: months.map((m) => Number((m.ap / 1e6).toFixed(1))) },
      { name: 'Net Working Capital', type: 'bar' as const, itemStyle: { color: '#64748b', opacity: 0.7 }, data: months.map((m) => Number((m.nwc / 1e6).toFixed(1))) },
    ],
  };

  const capitalChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthLabels, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      { name: 'Fixed Assets Net Book Value', type: 'line' as const, smooth: true, itemStyle: { color: '#1d4ed8' }, data: months.map((m) => Number((m.fixedAssetsNet / 1e6).toFixed(1))) },
      { name: 'Closing Debt Balance', type: 'line' as const, smooth: true, itemStyle: { color: '#dc2626' }, data: months.map((m) => Number((m.closingDebt / 1e6).toFixed(1))) },
      { name: 'Total Equity', type: 'line' as const, smooth: true, itemStyle: { color: '#059669' }, data: months.map((m) => Number((m.totalEquity / 1e6).toFixed(1))) },
    ],
  };

  const m12Wc = months[11] ?? months[0];
  const dioDays = m12Wc && m12Wc.foodCost > 0 ? (m12Wc.inventory / m12Wc.foodCost) * 30 : 7.5;
  const dsoDays = m12Wc && m12Wc.netRevenue > 0 ? (m12Wc.ar / m12Wc.netRevenue) * 30 : 4.0;
  const dpoDays = m12Wc && m12Wc.foodCost > 0 ? (m12Wc.ap / m12Wc.foodCost) * 30 : 14.0;
  const cccDays = dioDays + dsoDays - dpoDays;
  const totalFixedCapex = data.fixedAssets.reduce((s, a) => s + a.acquisition_cost_idr, 0);
  const totalLoanPrincipal = data.loans.reduce((s, l) => s + l.principal_idr, 0);
  const totalPaidInEquity = shareholders.reduce((s, sItem) => s + sItem.paid_in_capital_idr, 0);

  const m1Fc = months[0];
  const latestBudget = budgets[0];
  const varianceRows =
    actualSummary && m1Fc
      ? [
          { label: 'Net Revenue', actual: actualSummary.revenue, budget: latestBudget?.budget_revenue_idr ?? m1Fc.netRevenue, forecast: m1Fc.netRevenue },
          { label: 'Total COGS', actual: actualSummary.cogs, budget: latestBudget?.budget_cogs_idr ?? m1Fc.totalCogs, forecast: m1Fc.totalCogs },
          {
            label: 'Gross Profit',
            actual: actualSummary.grossProfit,
            budget: latestBudget ? latestBudget.budget_revenue_idr - latestBudget.budget_cogs_idr : m1Fc.grossProfit,
            forecast: m1Fc.grossProfit,
            bold: true,
          },
          { label: 'Operating Expenses', actual: actualSummary.opex, budget: latestBudget?.budget_opex_idr ?? m1Fc.totalOpex, forecast: m1Fc.totalOpex },
          { label: 'EBITDA', actual: actualSummary.ebitda, budget: latestBudget?.budget_ebitda_idr ?? m1Fc.ebitda, forecast: m1Fc.ebitda, bold: true },
        ]
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 08 · Worksheets 54_Income_Statement – 58_Working_Capital (Three-Statement Integrated Engine)"
        title="Integrated Financial Statements, Actual vs Budget Variance & Working Capital"
        subtitle={`Calculation Mode: ${data.model.version} · Scenario: ${data.model.scenario}`}
        actions={
          <a
            href={`/api/v1/reports/export?type=income-statement&format=xlsx&version=${data.model.version}&scenario=${data.model.scenario}`}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export 36M Statements
          </a>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Financial statement sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          {[
            { id: 'pnl', label: 'Income Statement (54_IS)' },
            { id: 'variance', label: 'Actual vs Budget vs Forecast' },
            { id: 'bs', label: 'Balance Sheet (55_BS)' },
            { id: 'cf', label: 'Cash Flow (56_CF)' },
            { id: 'wc', label: 'Working Capital (57_WC)' },
            { id: 'capex', label: 'Quick Capital Summary' },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={stmtTab === t.id}
              type="button"
              onClick={() => setStmtTab(t.id as typeof stmtTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                stmtTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Forecast year filter"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          {([1, 2, 3] as const).map((y) => (
            <button
              key={y}
              type="button"
              aria-pressed={yearFilter === y}
              onClick={() => setYearFilter(y)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                yearFilter === y
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Year {y} (M{(y - 1) * 12 + 1}–M{y * 12})
            </button>
          ))}
        </div>
      </div>

      {stmtTab === 'pnl' && (
        <div className="space-y-4">
          <SectionCard title="36-Month Profit & Loss Bridge (IDR Millions)">
            <EChartBox
              option={pnlChart}
              height={250}
              darkMode={darkMode}
              ariaLabel="36-month P&L trajectory chart showing Net Revenue, Gross Profit, EBITDA, and Net Income"
              isEmpty={!hasModelMonths}
            />
          </SectionCard>

          <SectionCard>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left sticky left-0 bg-white dark:bg-slate-900 min-w-[165px]">
                      Line Item (IDR M)
                    </th>
                    {slice.map((m) => (
                      <th key={m.monthIndex} scope="col" className="py-2 text-right font-mono min-w-[78px]">
                        M{m.monthIndex}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[
                    { label: 'Active Outlets', fn: (m: typeof slice[0]) => String(m.activeOutlets) },
                    { label: 'Gross Sales', fn: (m: typeof slice[0]) => (m.grossRevenue / 1e6).toFixed(1) },
                    { label: 'Less: Discounts', fn: (m: typeof slice[0]) => `(${(m.discounts / 1e6).toFixed(1)})` },
                    { label: 'Net Revenue', fn: (m: typeof slice[0]) => (m.netRevenue / 1e6).toFixed(1), bold: true },
                    { label: 'Food Cost (Adj)', fn: (m: typeof slice[0]) => (m.foodCost / 1e6).toFixed(1) },
                    { label: 'Packaging & Channel', fn: (m: typeof slice[0]) => ((m.packagingCost + m.channelAndPaymentFees) / 1e6).toFixed(1) },
                    { label: 'Gross Profit', fn: (m: typeof slice[0]) => (m.grossProfit / 1e6).toFixed(1), bold: true },
                    { label: 'Labor & BPJS', fn: (m: typeof slice[0]) => (m.laborCost / 1e6).toFixed(1) },
                    { label: 'Rent & Utilities', fn: (m: typeof slice[0]) => ((m.rentCost + m.utilitiesCost) / 1e6).toFixed(1) },
                    { label: 'Marketing, HQ & CK', fn: (m: typeof slice[0]) => ((m.marketingCost + m.corporateOpex + m.centralKitchenOpex) / 1e6).toFixed(1) },
                    { label: 'EBITDA', fn: (m: typeof slice[0]) => (m.ebitda / 1e6).toFixed(1), bold: true },
                    { label: 'EBITDA Margin %', fn: (m: typeof slice[0]) => formatPct(m.ebitdaMarginPct) },
                    { label: 'Depreciation', fn: (m: typeof slice[0]) => (m.depreciation / 1e6).toFixed(1) },
                    { label: 'Interest Expense', fn: (m: typeof slice[0]) => (m.interestExpense / 1e6).toFixed(1) },
                    { label: 'Income Tax', fn: (m: typeof slice[0]) => (m.incomeTax / 1e6).toFixed(1) },
                    { label: 'Net Income', fn: (m: typeof slice[0]) => (m.netIncome / 1e6).toFixed(1), bold: true },
                  ].map((row) => (
                    <tr key={row.label} className={row.bold ? 'bg-slate-50/70 dark:bg-slate-800/30 font-semibold' : ''}>
                      <td className="py-2 font-sans text-left sticky left-0 bg-white dark:bg-slate-900">{row.label}</td>
                      {slice.map((m) => (
                        <td key={m.monthIndex} className="py-2 text-right">
                          {row.fn(m)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {stmtTab === 'variance' && (
        <SectionCard
          title="Actual (GL) vs Budget vs Forecast Variance Matrix (58_Variance_Analysis)"
          subtitle={`Compares cumulative Posted General Ledger actuals against ${latestBudget ? `Budget ${latestBudget.period_ym}` : 'M1 Target'} and Engine Forecast M1`}
        >
          {varianceRows.length === 0 ? (
            <EmptyState compact title="No Variance Data" description="Post journals or restore baseline to compute statement variances." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">P&L Line Item</th>
                    <th scope="col" className="py-2 text-right">Actual (Posted GL)</th>
                    <th scope="col" className="py-2 text-right">Budget Target</th>
                    <th scope="col" className="py-2 text-right">Forecast (M1)</th>
                    <th scope="col" className="py-2 text-right">Act vs Budget Var</th>
                    <th scope="col" className="py-2 text-right">Var %</th>
                    <th scope="col" className="py-2 text-right">Act vs Fcst Var</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {varianceRows.map((r) => {
                    const varBud = r.actual - r.budget;
                    const varBudPct = r.budget !== 0 ? (varBud / r.budget) * 100 : 0;
                    const varFc = r.actual - r.forecast;
                    return (
                      <tr key={r.label} className={r.bold ? 'bg-slate-50/70 dark:bg-slate-800/30 font-semibold' : ''}>
                        <td className="py-2.5 font-sans">{r.label}</td>
                        <td className="py-2.5 text-right">{formatIDR(r.actual, true)}</td>
                        <td className="py-2.5 text-right">{formatIDR(r.budget, true)}</td>
                        <td className="py-2.5 text-right">{formatIDR(r.forecast, true)}</td>
                        <td className={`py-2.5 text-right ${varBud >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                          {varBud >= 0 ? '+' : ''}
                          {formatIDR(varBud, true)}
                        </td>
                        <td className="py-2.5 text-right">{formatPct(varBudPct)}</td>
                        <td className={`py-2.5 text-right ${varFc >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                          {varFc >= 0 ? '+' : ''}
                          {formatIDR(varFc, true)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {stmtTab === 'bs' && (
        <div className="space-y-4">
          <SectionCard title="36-Month Balance Sheet Structure: Assets vs Liabilities & Equity (IDR Millions)">
            <EChartBox
              option={bsChart}
              height={250}
              darkMode={darkMode}
              ariaLabel="Stacked bar and line chart of Balance Sheet assets, liabilities, and equity across 36 months"
              isEmpty={!hasModelMonths}
            />
          </SectionCard>

          <SectionCard>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left sticky left-0 bg-white dark:bg-slate-900 min-w-[175px]">
                      Balance Sheet (IDR M)
                    </th>
                    {slice.map((m) => (
                      <th key={m.monthIndex} scope="col" className="py-2 text-right font-mono min-w-[78px]">
                        M{m.monthIndex}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[
                    { label: 'Cash & Bank', fn: (m: typeof slice[0]) => (m.closingCash / 1e6).toFixed(1) },
                    { label: 'Accounts Receivable', fn: (m: typeof slice[0]) => (m.ar / 1e6).toFixed(1) },
                    { label: 'Inventory', fn: (m: typeof slice[0]) => (m.inventory / 1e6).toFixed(1) },
                    { label: 'Fixed Assets (Net)', fn: (m: typeof slice[0]) => (m.fixedAssetsNet / 1e6).toFixed(1) },
                    { label: 'Total Assets', fn: (m: typeof slice[0]) => (m.totalAssets / 1e6).toFixed(1), bold: true },
                    { label: 'Accounts Payable', fn: (m: typeof slice[0]) => (m.ap / 1e6).toFixed(1) },
                    { label: 'Term Loan Debt', fn: (m: typeof slice[0]) => (m.closingDebt / 1e6).toFixed(1) },
                    { label: 'Total Liabilities', fn: (m: typeof slice[0]) => (m.totalLiabilities / 1e6).toFixed(1), bold: true },
                    { label: 'Paid-In Capital', fn: (m: typeof slice[0]) => (m.paidInCapital / 1e6).toFixed(1) },
                    { label: 'Retained Earnings', fn: (m: typeof slice[0]) => (m.retainedEarnings / 1e6).toFixed(1) },
                    { label: 'Total Equity', fn: (m: typeof slice[0]) => (m.totalEquity / 1e6).toFixed(1), bold: true },
                    { label: 'BS Check (A - L&E)', fn: (m: typeof slice[0]) => m.balanceSheetCheck.toFixed(2), bold: true },
                  ].map((row) => (
                    <tr key={row.label} className={row.bold ? 'bg-slate-50/70 dark:bg-slate-800/30 font-semibold' : ''}>
                      <td className="py-2 font-sans text-left sticky left-0 bg-white dark:bg-slate-900">{row.label}</td>
                      {slice.map((m) => (
                        <td key={m.monthIndex} className="py-2 text-right">
                          {row.fn(m)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {stmtTab === 'cf' && (
        <div className="space-y-4">
          <SectionCard title="36-Month Cash Flow Components (CFO / CFI / CFF) & Closing Cash">
            <EChartBox
              option={cfChart}
              height={250}
              darkMode={darkMode}
              ariaLabel="Cash flow chart displaying operating, investing, and financing flows with closing cash balance"
              isEmpty={!hasModelMonths}
            />
          </SectionCard>

          <SectionCard>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left sticky left-0 bg-white dark:bg-slate-900 min-w-[175px]">
                      Cash Flow (IDR M)
                    </th>
                    {slice.map((m) => (
                      <th key={m.monthIndex} scope="col" className="py-2 text-right font-mono min-w-[78px]">
                        M{m.monthIndex}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[
                    { label: 'Net Income', fn: (m: typeof slice[0]) => (m.netIncome / 1e6).toFixed(1) },
                    { label: '(+) Depreciation', fn: (m: typeof slice[0]) => (m.depreciation / 1e6).toFixed(1) },
                    { label: '(-) Change in NWC', fn: (m: typeof slice[0]) => (-m.deltaNwc / 1e6).toFixed(1) },
                    { label: 'Cash Flow from Ops (CFO)', fn: (m: typeof slice[0]) => (m.cfo / 1e6).toFixed(1), bold: true },
                    { label: 'CapEx (CFI)', fn: (m: typeof slice[0]) => (m.cfi / 1e6).toFixed(1) },
                    { label: 'Debt & Equity (CFF)', fn: (m: typeof slice[0]) => (m.cff / 1e6).toFixed(1) },
                    { label: 'Net Change in Cash', fn: (m: typeof slice[0]) => (m.netCashChange / 1e6).toFixed(1), bold: true },
                    { label: 'Closing Cash', fn: (m: typeof slice[0]) => (m.closingCash / 1e6).toFixed(1), bold: true },
                    { label: 'Unlevered FCFF', fn: (m: typeof slice[0]) => (m.fcff / 1e6).toFixed(1) },
                  ].map((row) => (
                    <tr key={row.label} className={row.bold ? 'bg-slate-50/70 dark:bg-slate-800/30 font-semibold' : ''}>
                      <td className="py-2 font-sans text-left sticky left-0 bg-white dark:bg-slate-900">{row.label}</td>
                      {slice.map((m) => (
                        <td key={m.monthIndex} className="py-2 text-right">
                          {row.fn(m)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {stmtTab === 'wc' && (
        <div className="space-y-4">
          <WorkflowDiagram
            title="QSR Negative Cash Conversion Cycle (CCC = DIO + DSO − DPO)"
            subtitle="Fast perishable turns and supplier trade credit create negative working capital that funds expansion."
            steps={[
              {
                id: 'wc-1',
                stepNumber: '01 · DIO',
                title: 'Days Inventory Outstanding',
                subtitle: 'Raw ingredients consumed in kitchen & central kitchen.',
                metric: `${dioDays.toFixed(1)} Days`,
                metricNote: m12Wc ? formatIDR(m12Wc.inventory, true) : 'M12 Inventory',
                tone: 'warning',
                icon: <Package className="w-4 h-4" />,
              },
              {
                id: 'wc-2',
                stepNumber: '02 · (+) DSO',
                title: 'Days Sales Outstanding',
                subtitle: 'POS cash/QRIS settles quickly; aggregator payouts T+2..7.',
                metric: `+${dsoDays.toFixed(1)} Days`,
                metricNote: m12Wc ? formatIDR(m12Wc.ar, true) : 'M12 AR',
                tone: 'primary',
                icon: <Receipt className="w-4 h-4" />,
              },
              {
                id: 'wc-3',
                stepNumber: '03 · (−) DPO',
                title: 'Days Payable Outstanding',
                subtitle: 'Trade supplier credit terms defer cash outflow.',
                metric: `−${dpoDays.toFixed(1)} Days`,
                metricNote: m12Wc ? formatIDR(m12Wc.ap, true) : 'M12 AP',
                tone: 'success',
                icon: <Banknote className="w-4 h-4" />,
              },
              {
                id: 'wc-4',
                stepNumber: '04 · CCC',
                title: 'Net Cash Conversion Cycle',
                subtitle: 'Negative CCC releases working capital as revenue scales.',
                metric: `${cccDays.toFixed(1)} Days`,
                metricNote: m12Wc ? `M12 NWC: ${formatIDR(m12Wc.nwc, true)}` : 'Cash cycle',
                tone: cccDays <= 0 ? 'success' : 'warning',
                icon: <RefreshCw className="w-4 h-4" />,
              },
            ]}
          />

          <SectionCard
            title="Configurable Working Capital Targets (DSO / DIO / DPO Days)"
            subtitle="Changes update ΔNWC, Cash Flow from Operations (CFO), Balance Sheet balances, and Valuation immediately."
          >
            {wcAssumptions.length === 0 ? (
              <EmptyState compact title="No Working Capital Assumptions" description="Restore baseline to configure DSO, DIO, and DPO targets." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {wcAssumptions.map((item) => (
                  <div key={item.id} className="p-3 border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50/50 dark:bg-slate-950/60 space-y-2 text-xs">
                    <label htmlFor={`wc-inp-${item.id}`} className="block font-medium text-slate-800 dark:text-slate-200">
                      {item.param_name}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`wc-inp-${item.id}`}
                        type="number"
                        step="0.5"
                        value={wcDrafts[item.id] ?? ''}
                        onChange={(e) => setWcDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        className="flex-1 min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                      />
                      <span className="text-slate-500 dark:text-slate-400">{item.unit}</span>
                      <button
                        type="button"
                        onClick={() => handleSaveWcDriver(item)}
                        className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard title="36-Month Working Capital Components & NWC (IDR Millions)">
            <EChartBox
              option={wcChart}
              height={240}
              darkMode={darkMode}
              ariaLabel="Line and bar chart of inventory, AR, AP, and net working capital across 36 months"
              isEmpty={!hasModelMonths}
            />
          </SectionCard>

          <SectionCard>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Period</th>
                    <th scope="col" className="py-2 text-right">AR (DSO {dsoDays.toFixed(1)}d)</th>
                    <th scope="col" className="py-2 text-right">Inventory (DIO {dioDays.toFixed(1)}d)</th>
                    <th scope="col" className="py-2 text-right">AP (DPO {dpoDays.toFixed(1)}d)</th>
                    <th scope="col" className="py-2 text-right">Net Working Capital</th>
                    <th scope="col" className="py-2 text-right">ΔNWC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {slice.map((m) => (
                    <tr key={m.monthIndex}>
                      <td className="py-2 font-medium">
                        M{m.monthIndex} ({m.periodLabel})
                      </td>
                      <td className="py-2 text-right">{formatIDR(m.ar)}</td>
                      <td className="py-2 text-right">{formatIDR(m.inventory)}</td>
                      <td className="py-2 text-right">{formatIDR(m.ap)}</td>
                      <td className="py-2 text-right font-medium">{formatIDR(m.nwc)}</td>
                      <td className="py-2 text-right">{formatIDR(m.deltaNwc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {stmtTab === 'capex' && (
        <div className="space-y-6">
          <WorkflowDiagram
            title="Capital Deployment, Depreciation & Financing Architecture (See Module 09 for Full Schedules)"
            subtitle="Paid-in shareholder equity and term debt fund store CapEx; full approval, disposal, and amortization schedules live in Module 09."
            steps={[
              {
                id: 'cap-1',
                stepNumber: '01 · EQUITY',
                title: 'Paid-In Shareholder Equity',
                subtitle: 'Founder & investor tranches synchronized to initial cash equity.',
                metric: formatIDR(totalPaidInEquity, true),
                metricNote: `${shareholders.length} shareholders`,
                tone: 'success',
                icon: <Landmark className="w-4 h-4" />,
              },
              {
                id: 'cap-2',
                stepNumber: '02 · DEBT',
                title: 'Term Loan Facilities',
                subtitle: 'Amortizing bank facilities with interest tax-shield.',
                metric: formatIDR(totalLoanPrincipal, true),
                metricNote: `${data.loans.length} active loans`,
                tone: 'warning',
                icon: <Banknote className="w-4 h-4" />,
              },
              {
                id: 'cap-3',
                stepNumber: '03 · CAPEX',
                title: 'Store Fitout & Equipment',
                subtitle: 'Depreciated straight-line across useful life into Net PP&E.',
                metric: formatIDR(totalFixedCapex, true),
                metricNote: `${data.fixedAssets.length} registered assets`,
                tone: 'primary',
                icon: <Building2 className="w-4 h-4" />,
              },
            ]}
          />

          <SectionCard title="36-Month Capital Structure: Net PP&E, Debt Amortization & Total Equity (IDR Millions)">
            <EChartBox
              option={capitalChart}
              height={240}
              darkMode={darkMode}
              ariaLabel="Line chart showing fixed assets net book value, closing debt balance, and total equity across 36 months"
              isEmpty={!hasModelMonths}
            />
          </SectionCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Quick Add Incremental CapEx Asset">
              <form onSubmit={handleAddCapex} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="cap-outlet" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Outlet
                    </label>
                    <select
                      id="cap-outlet"
                      value={capOutletId}
                      onChange={(e) => setCapOutletId(Number(e.target.value))}
                      className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    >
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.code} · {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cap-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Asset Name
                    </label>
                    <input
                      id="cap-name"
                      required
                      value={capName}
                      onChange={(e) => setCapName(e.target.value)}
                      placeholder="e.g. Blast Chiller & POS Terminal"
                      className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label htmlFor="cap-cat" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Category</label>
                    <input id="cap-cat" value={capCategory} onChange={(e) => setCapCategory(e.target.value)} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="cap-cost" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Cost (IDR)</label>
                    <input id="cap-cost" type="number" required min="100000" value={capCost} onChange={(e) => setCapCost(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="cap-life" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Life (Mo)</label>
                    <input id="cap-life" type="number" min="12" value={capLife} onChange={(e) => setCapLife(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="cap-month" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Spend Month</label>
                    <input id="cap-month" type="number" min="1" max="36" value={capMonth} onChange={(e) => setCapMonth(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                </div>
                <button type="submit" disabled={submitting || outlets.length === 0} className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded font-medium">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Record Incremental CapEx
                </button>
              </form>
            </SectionCard>

            <SectionCard title="Quick Add Term Loan / Shareholder Equity">
              <form onSubmit={handleAddLoan} className="space-y-2.5 text-xs mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="loan-lender" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Lender</label>
                    <input id="loan-lender" required value={loanLender} onChange={(e) => setLoanLender(e.target.value)} placeholder="Bank Mandiri" className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="loan-principal" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Principal</label>
                    <input id="loan-principal" type="number" required value={loanPrincipal} onChange={(e) => setLoanPrincipal(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="loan-rate" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Rate %</label>
                    <input id="loan-rate" type="number" step="0.1" value={loanRate} onChange={(e) => setLoanRate(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                </div>
                <button type="submit" disabled={submitting} className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded font-medium">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Debt Facility
                </button>
              </form>

              <form onSubmit={handleAddShareholder} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end text-xs">
                <div>
                  <label htmlFor="sh-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Shareholder</label>
                  <input id="sh-name" required value={shName} onChange={(e) => setShName(e.target.value)} placeholder="Investor Name" className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="sh-pct" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Stake %</label>
                  <input id="sh-pct" type="number" step="0.5" value={shPct} onChange={(e) => setShPct(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="sh-cap" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Paid-In IDR</label>
                  <input id="sh-cap" type="number" required value={shCapital} onChange={(e) => setShCapital(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <button type="submit" disabled={submitting} className="min-h-[32px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-900 dark:bg-blue-700 text-white rounded font-medium">
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Equity
                </button>
              </form>
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  );
}
