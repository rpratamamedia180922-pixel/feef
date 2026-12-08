import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatPct } from '../lib/formatters';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type { ModelResponse, Outlet } from '../types/platform';
import { Banknote, Building2, Check, Landmark, Plus, Save, Trash2, TrendingDown } from 'lucide-react';

interface FixedAssetRow {
  id: number;
  asset_code: string;
  outlet_id: number;
  outlet_name: string | null;
  name: string;
  category: string;
  acquisition_cost_idr: number;
  budget_idr: number;
  useful_life_months: number;
  opening_month: number;
  location_name: string;
  ownership_type: string;
  approval_status: string;
  disposal_status: string;
  status: string;
}

interface LoanRow {
  id: number;
  loan_code: string;
  lender: string;
  principal_idr: number;
  annual_interest_rate_pct: number;
  tenor_months: number;
  start_month: number;
  status: string;
}

interface ShareholderRow {
  id: number;
  shareholder_name: string;
  investor_type: string;
  ownership_pct: number;
  paid_in_capital_idr: number;
  dividend_policy_pct: number;
  entry_date: string;
}

export function CapitalManagementView({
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
  const [assets, setAssets] = useState<FixedAssetRow[]>([]);
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [shareholders, setShareholders] = useState<ShareholderRow[]>([]);
  const [subTab, setSubTab] = useState<'capex' | 'depr' | 'debt' | 'equity'>('capex');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [capForm, setCapForm] = useState({
    outlet_id: outlets[0]?.id ?? 1,
    name: '',
    category: 'Kitchen & Fitout',
    acquisition_cost_idr: 145000000,
    budget_idr: 150000000,
    useful_life_months: 60,
    opening_month: 3,
    ownership_type: 'OWNED',
  });

  const [loanForm, setLoanForm] = useState({
    lender: '',
    principal_idr: 450000000,
    annual_interest_rate_pct: 10.5,
    tenor_months: 36,
    start_month: 1,
  });

  const [shForm, setShForm] = useState({
    shareholder_name: '',
    investor_type: 'INVESTOR_COMMON',
    ownership_pct: 10,
    paid_in_capital_idr: 400000000,
    dividend_policy_pct: 25,
  });

  const [loanDrafts, setLoanDrafts] = useState<Record<number, { rate: string; tenor: string; status: string }>>({});
  const [shDrafts, setShDrafts] = useState<Record<number, { pct: string; cap: string; div: string }>>({});
  const [lifeDrafts, setLifeDrafts] = useState<Record<number, string>>({});

  const load = async () => {
    const res = await apiFetch<{ assets: FixedAssetRow[]; loans: LoanRow[]; shareholders: ShareholderRow[] }>('/api/v1/capital/overview');
    setAssets(res.assets);
    setLoans(res.loans);
    setShareholders(res.shareholders);
    const lD: Record<number, { rate: string; tenor: string; status: string }> = {};
    for (const l of res.loans) {
      lD[l.id] = { rate: String(l.annual_interest_rate_pct), tenor: String(l.tenor_months), status: l.status };
    }
    setLoanDrafts(lD);
    const sD: Record<number, { pct: string; cap: string; div: string }> = {};
    for (const s of res.shareholders) {
      sD[s.id] = { pct: String(s.ownership_pct), cap: String(s.paid_in_capital_idr), div: String(s.dividend_policy_pct) };
    }
    setShDrafts(sD);
    const lfD: Record<number, string> = {};
    for (const a of res.assets) lfD[a.id] = String(a.useful_life_months);
    setLifeDrafts(lfD);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/capital/assets', {
        method: 'POST',
        body: JSON.stringify({ ...capForm, outlet_id: capForm.outlet_id || outlets[0]?.id || 1 }),
      });
      setNotice(`Registered asset '${capForm.name}' and recalculated 36M Depreciation & Net PP&E.`);
      setCapForm({ ...capForm, name: '' });
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create asset');
    }
  };

  const handlePatchAsset = async (id: number, patch: Record<string, unknown>, msg: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/v1/capital/assets/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      setNotice(msg);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update asset');
    }
  };

  const handleAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/capital/loans', { method: 'POST', body: JSON.stringify(loanForm) });
      setNotice(`Added debt facility from ${loanForm.lender}. Amortization & Interest expenses updated.`);
      setLoanForm({ ...loanForm, lender: '' });
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add loan');
    }
  };

  const handleSaveLoan = async (id: number) => {
    const d = loanDrafts[id];
    if (!d) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/capital/loans/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          annual_interest_rate_pct: Number(d.rate),
          tenor_months: Number(d.tenor),
          status: d.status,
        }),
      });
      setNotice('Updated term loan parameters and synchronized 36M debt schedule.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update loan');
    }
  };

  const handleAddShareholder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/capital/shareholders', { method: 'POST', body: JSON.stringify(shForm) });
      setNotice(`Added shareholder '${shForm.shareholder_name}' and synchronized Paid-In Capital.`);
      setShForm({ ...shForm, shareholder_name: '' });
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add shareholder');
    }
  };

  const handleSaveShareholder = async (id: number) => {
    const d = shDrafts[id];
    if (!d) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/capital/shareholders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ownership_pct: Number(d.pct),
          paid_in_capital_idr: Number(d.cap),
          dividend_policy_pct: Number(d.div),
        }),
      });
      setNotice('Updated shareholder cap table and synchronized initial_cash_equity.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update shareholder');
    }
  };

  const activeAssets = assets.filter((a) => a.status === 'ACTIVE');
  const totalAcquisition = activeAssets.reduce((s, a) => s + a.acquisition_cost_idr, 0);
  const totalBudget = activeAssets.reduce((s, a) => s + (a.budget_idr || a.acquisition_cost_idr), 0);
  const monthlyDepr = activeAssets.reduce((s, a) => s + a.acquisition_cost_idr / Math.max(1, a.useful_life_months), 0);
  const totalLoanPrincipal = loans.reduce((s, l) => s + l.principal_idr, 0);
  const totalEquity = shareholders.reduce((s, sItem) => s + sItem.paid_in_capital_idr, 0);

  const capexVarianceChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: activeAssets.slice(0, 8).map((a) => a.asset_code), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1e6)}M` } },
    series: [
      { name: 'Budget CapEx', type: 'bar' as const, itemStyle: { color: '#94a3b8' }, data: activeAssets.slice(0, 8).map((a) => Math.round(a.budget_idr || a.acquisition_cost_idr)) },
      { name: 'Actual Cost', type: 'bar' as const, itemStyle: { color: '#1d4ed8' }, data: activeAssets.slice(0, 8).map((a) => Math.round(a.acquisition_cost_idr)) },
    ],
  };

  const deprScheduleChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 56, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: data.model.months.map((m) => `M${m.monthIndex}`), axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, name: 'Monthly Depr', axisLabel: { fontSize: 10, formatter: '{value}M' } },
      { type: 'value' as const, name: 'Net PP&E', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    ],
    series: [
      { name: 'Monthly Depreciation', type: 'bar' as const, itemStyle: { color: '#d97706' }, data: data.model.months.map((m) => Number((m.depreciation / 1e6).toFixed(2))) },
      { name: 'Net Book Value (PP&E)', type: 'line' as const, yAxisIndex: 1, smooth: true, itemStyle: { color: '#1d4ed8' }, data: data.model.months.map((m) => Number((m.fixedAssetsNet / 1e6).toFixed(1))) },
    ],
  };

  const debtScheduleChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 56, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: data.model.months.map((m) => `M${m.monthIndex}`), axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, name: 'Debt Bal (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
      { type: 'value' as const, name: 'Interest (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    ],
    series: [
      { name: 'Ending Debt Principal', type: 'bar' as const, itemStyle: { color: '#dc2626', opacity: 0.78 }, data: data.model.months.map((m) => Number((m.closingDebt / 1e6).toFixed(1))) },
      { name: 'Monthly Interest Expense', type: 'line' as const, yAxisIndex: 1, smooth: true, itemStyle: { color: '#d97706' }, data: data.model.months.map((m) => Number((m.interestExpense / 1e6).toFixed(2))) },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 09 · Worksheets 60_Capex_Management – 64_Equity_Schedule"
        title="CapEx, Fixed Assets, Depreciation, Debt & Equity Capitalization"
        subtitle="Full Asset Lifecycle (Approve / Dispose / Budget Variance), Straight-Line Depreciation, Term Loans & Cap Table"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Active Fixed Assets (CapEx)" value={formatIDR(totalAcquisition, true)} subtext={`Budget Var: ${formatIDR(totalAcquisition - totalBudget, true)}`} tone="primary" />
        <StatCard label="Monthly Run-Rate Depr." value={formatIDR(monthlyDepr, true)} subtext={`${activeAssets.length} depreciable assets`} />
        <StatCard label="Term Loan Principal" value={formatIDR(totalLoanPrincipal, true)} subtext={`${loans.length} facilities registered`} tone="warning" />
        <StatCard label="Paid-In Shareholder Equity" value={formatIDR(totalEquity, true)} subtext={`${shareholders.length} shareholders`} tone="success" />
      </div>

      <WorkflowDiagram
        title="Capital Lifecycle & Balance Sheet Sync Workflow (60_Capex → 61_Depr → 62_Debt → 64_Equity)"
        subtitle="Capital commitments flow directly into CFI, straight-line Net PP&E depreciation, debt service interest tax shield, and equity financing."
        steps={[
          { id: 'cap-1', stepNumber: '01 · CAPEX REGISTER', title: 'Asset Approval & Budget', subtitle: 'Track budget vs actual acquisition cost and disposals.', metric: formatIDR(totalAcquisition, true), metricNote: `${assets.length} total assets`, tone: 'primary', icon: <Building2 className="w-4 h-4" /> },
          { id: 'cap-2', stepNumber: '02 · DEPRECIATION', title: 'Straight-Line Schedule', subtitle: 'Editable useful life months adjust EBIT & Net PP&E.', metric: `${formatIDR(monthlyDepr, true)}/mo`, metricNote: 'Non-cash CFO add-back', tone: 'neutral', icon: <TrendingDown className="w-4 h-4" /> },
          { id: 'cap-3', stepNumber: '03 · DEBT FACILITIES', title: 'Amortization & Interest', subtitle: 'Configurable lender rate, tenor & active loan status.', metric: formatIDR(totalLoanPrincipal, true), metricNote: `${loans.length} facilities`, tone: 'warning', icon: <Banknote className="w-4 h-4" /> },
          { id: 'cap-4', stepNumber: '04 · CAP TABLE', title: 'Shareholders & Dividends', subtitle: 'Auto-syncs initial_cash_equity in DCF Equity Value.', metric: formatIDR(totalEquity, true), metricNote: `${shareholders.length} equity tranches`, tone: 'success', icon: <Landmark className="w-4 h-4" /> },
        ]}
      />

      <div role="tablist" aria-label="Module 09 Capital views" className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        {[
          { id: 'capex', label: `CapEx & Asset Register (${assets.length})` },
          { id: 'depr', label: 'Depreciation Schedule (61_Depr)' },
          { id: 'debt', label: `Debt & Interest (${loans.length})` },
          { id: 'equity', label: `Shareholders & Equity (${shareholders.length})` },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={subTab === t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'capex' && (
        <div className="space-y-4">
          <SectionCard title="CapEx Actual Cost vs Approved Budget (Top 8 Assets)">
            <EChartBox option={capexVarianceChart} height={220} darkMode={darkMode} ariaLabel="CapEx budget vs actual acquisition cost bar chart" isEmpty={activeAssets.length === 0} />
          </SectionCard>

          <SectionCard title="Register New CapEx Asset">
            <form onSubmit={handleAddAsset} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs items-end">
              <div>
                <label htmlFor="m9-outlet" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Outlet</label>
                <select id="m9-outlet" value={capForm.outlet_id} onChange={(e) => setCapForm({ ...capForm, outlet_id: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="m9-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Asset Description</label>
                <input id="m9-name" required value={capForm.name} onChange={(e) => setCapForm({ ...capForm, name: e.target.value })} placeholder="e.g. Combi Oven Rational" className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-cat" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Category</label>
                <input id="m9-cat" value={capForm.category} onChange={(e) => setCapForm({ ...capForm, category: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-budget" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Budget CapEx (IDR)</label>
                <input id="m9-budget" type="number" value={capForm.budget_idr} onChange={(e) => setCapForm({ ...capForm, budget_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-cost" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Actual Cost (IDR)</label>
                <input id="m9-cost" type="number" required value={capForm.acquisition_cost_idr} onChange={(e) => setCapForm({ ...capForm, acquisition_cost_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-life" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Useful Life (Mo)</label>
                <input id="m9-life" type="number" min={12} value={capForm.useful_life_months} onChange={(e) => setCapForm({ ...capForm, useful_life_months: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-mo" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Spend Month (1–36)</label>
                <input id="m9-mo" type="number" min={1} max={36} value={capForm.opening_month} onChange={(e) => setCapForm({ ...capForm, opening_month: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <button type="submit" disabled={outlets.length === 0} className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded font-medium">
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add CapEx Asset
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Fixed Asset Register & Disposal Controls (60_Capex)">
            {assets.length === 0 ? (
              <EmptyState compact title="No Assets Registered" description="Register fixed assets above or restore baseline." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Code</th>
                      <th scope="col" className="py-2 text-left">Asset & Outlet</th>
                      <th scope="col" className="py-2 text-right">Budget</th>
                      <th scope="col" className="py-2 text-right">Actual Cost</th>
                      <th scope="col" className="py-2 text-right">Variance</th>
                      <th scope="col" className="py-2 text-left pl-4">Approval / Disposal</th>
                      <th scope="col" className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {assets.map((a) => {
                      const bud = a.budget_idr || a.acquisition_cost_idr;
                      const diff = a.acquisition_cost_idr - bud;
                      return (
                        <tr key={a.id}>
                          <td className="py-2 font-mono">{a.asset_code}</td>
                          <td className="py-2">
                            <div className="font-medium">{a.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {a.outlet_name ?? 'HQ'} · {a.category} · M{a.opening_month}
                            </div>
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatIDR(bud, true)}</td>
                          <td className="py-2 text-right font-mono tabular-nums font-medium">{formatIDR(a.acquisition_cost_idr, true)}</td>
                          <td className={`py-2 text-right font-mono tabular-nums ${diff <= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                            {diff > 0 ? '+' : ''}{formatIDR(diff, true)}
                          </td>
                          <td className="py-2 pl-4">
                            <div className="flex flex-wrap gap-1">
                              <StatusIndicator kind={a.approval_status === 'APPROVED' ? 'success' : 'warning'} label={a.approval_status} />
                              <StatusIndicator kind={a.status === 'ACTIVE' ? 'info' : 'danger'} label={a.disposal_status || a.status} />
                            </div>
                          </td>
                          <td className="py-2 text-right space-x-2 whitespace-nowrap">
                            {a.approval_status !== 'APPROVED' && (
                              <button type="button" onClick={() => handlePatchAsset(a.id, { approval_status: 'APPROVED' }, `Approved ${a.asset_code}`)} className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium">
                                <Check className="w-3 h-3" aria-hidden="true" /> Approve
                              </button>
                            )}
                            {a.status === 'ACTIVE' ? (
                              <button type="button" onClick={() => handlePatchAsset(a.id, { disposal_status: 'DISPOSED', status: 'DISPOSED' }, `Disposed ${a.asset_code}`)} className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 hover:underline font-medium">
                                <Trash2 className="w-3 h-3" aria-hidden="true" /> Dispose
                              </button>
                            ) : (
                              <button type="button" onClick={() => handlePatchAsset(a.id, { disposal_status: 'IN_SERVICE', status: 'ACTIVE' }, `Restored ${a.asset_code} to active service`)} className="text-blue-700 dark:text-blue-400 hover:underline font-medium">
                                Restore
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {subTab === 'depr' && (
        <div className="space-y-4">
          <SectionCard title="36-Month Straight-Line Depreciation & Net Book Value Schedule (61_Depreciation)">
            <EChartBox option={deprScheduleChart} height={240} darkMode={darkMode} ariaLabel="Monthly depreciation expense and net PP&E book value chart" isEmpty={data.model.months.length === 0} />
          </SectionCard>

          <SectionCard title="Asset Useful Life Configurator & Monthly Depreciation Charge">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Asset</th>
                    <th scope="col" className="py-2 text-right">Acquisition Cost</th>
                    <th scope="col" className="py-2 text-right">Useful Life (Months)</th>
                    <th scope="col" className="py-2 text-right">Monthly Depreciation</th>
                    <th scope="col" className="py-2 text-right">36M Accumulated</th>
                    <th scope="col" className="py-2 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeAssets.map((a) => {
                    const life = Math.max(12, Number(lifeDrafts[a.id] ?? a.useful_life_months));
                    const mDepr = a.acquisition_cost_idr / life;
                    const activeMonths = Math.max(0, 36 - a.opening_month + 1);
                    const accum36 = Math.min(a.acquisition_cost_idr, mDepr * activeMonths);
                    return (
                      <tr key={a.id}>
                        <td className="py-2 font-medium">{a.name} ({a.asset_code})</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(a.acquisition_cost_idr, true)}</td>
                        <td className="py-2 text-right">
                          <label htmlFor={`life-${a.id}`} className="sr-only">Useful life months for {a.asset_code}</label>
                          <input
                            id={`life-${a.id}`}
                            type="number"
                            min={12}
                            value={lifeDrafts[a.id] ?? String(a.useful_life_months)}
                            onChange={(e) => setLifeDrafts((p) => ({ ...p, [a.id]: e.target.value }))}
                            className="w-20 px-2 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(mDepr, true)}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(accum36, true)}</td>
                        <td className="py-2 text-right">
                          <button type="button" onClick={() => handlePatchAsset(a.id, { useful_life_months: life }, `Updated useful life for ${a.asset_code}`)} className="px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium">
                            Update
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {subTab === 'debt' && (
        <div className="space-y-4">
          <SectionCard title="36-Month Debt Principal Balance & Monthly Interest Expense (62_Debt · 63_Interest)">
            <EChartBox option={debtScheduleChart} height={240} darkMode={darkMode} ariaLabel="Term loan balance and monthly interest expense chart" isEmpty={data.model.months.length === 0} />
          </SectionCard>

          <SectionCard title="Debt Facilities Configuration & Amortization">
            <form onSubmit={handleAddLoan} className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div className="sm:col-span-2">
                <label htmlFor="m9-lender" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Lender Institution</label>
                <input id="m9-lender" required value={loanForm.lender} onChange={(e) => setLoanForm({ ...loanForm, lender: e.target.value })} placeholder="e.g. BCA Investment Loan" className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-prin" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Principal (IDR)</label>
                <input id="m9-prin" type="number" required value={loanForm.principal_idr} onChange={(e) => setLoanForm({ ...loanForm, principal_idr: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-rate" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Rate (% p.a.)</label>
                <input id="m9-rate" type="number" step="0.1" value={loanForm.annual_interest_rate_pct} onChange={(e) => setLoanForm({ ...loanForm, annual_interest_rate_pct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="m9-tenor" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tenor (Mo)</label>
                <input id="m9-tenor" type="number" min={6} value={loanForm.tenor_months} onChange={(e) => setLoanForm({ ...loanForm, tenor_months: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <button type="submit" className="min-h-[32px] inline-flex items-center justify-center gap-1 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Loan
              </button>
            </form>

            {loans.length === 0 ? (
              <EmptyState compact title="No Debt Facilities" description="Add a term loan above or restore baseline." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Code</th>
                      <th scope="col" className="py-2 text-left">Lender</th>
                      <th scope="col" className="py-2 text-right">Principal</th>
                      <th scope="col" className="py-2 text-right">Interest %</th>
                      <th scope="col" className="py-2 text-right">Tenor (Mo)</th>
                      <th scope="col" className="py-2 text-left pl-3">Status</th>
                      <th scope="col" className="py-2 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {loans.map((l) => {
                      const d = loanDrafts[l.id] ?? { rate: String(l.annual_interest_rate_pct), tenor: String(l.tenor_months), status: l.status };
                      return (
                        <tr key={l.id}>
                          <td className="py-2 font-mono">{l.loan_code}</td>
                          <td className="py-2 font-medium">{l.lender} (Start M{l.start_month})</td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatIDR(l.principal_idr, true)}</td>
                          <td className="py-2 text-right">
                            <label htmlFor={`ln-r-${l.id}`} className="sr-only">Rate for {l.loan_code}</label>
                            <input id={`ln-r-${l.id}`} type="number" step="0.1" value={d.rate} onChange={(e) => setLoanDrafts((p) => ({ ...p, [l.id]: { ...d, rate: e.target.value } }))} className="w-16 px-2 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                          </td>
                          <td className="py-2 text-right">
                            <label htmlFor={`ln-t-${l.id}`} className="sr-only">Tenor for {l.loan_code}</label>
                            <input id={`ln-t-${l.id}`} type="number" min={6} value={d.tenor} onChange={(e) => setLoanDrafts((p) => ({ ...p, [l.id]: { ...d, tenor: e.target.value } }))} className="w-16 px-2 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                          </td>
                          <td className="py-2 pl-3">
                            <label htmlFor={`ln-s-${l.id}`} className="sr-only">Status for {l.loan_code}</label>
                            <select id={`ln-s-${l.id}`} value={d.status} onChange={(e) => setLoanDrafts((p) => ({ ...p, [l.id]: { ...d, status: e.target.value } }))} className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="PAID_OFF">PAID_OFF</option>
                            </select>
                          </td>
                          <td className="py-2 text-right">
                            <button type="button" onClick={() => handleSaveLoan(l.id)} className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium">
                              <Save className="w-3 h-3" aria-hidden="true" /> Save
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {subTab === 'equity' && (
        <SectionCard title="Shareholder Cap Table & Paid-In Equity Schedule (64_Equity)" subtitle="Edits automatically update initial_cash_equity in Balance Sheet and Equity Value">
          <form onSubmit={handleAddShareholder} className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div className="sm:col-span-2">
              <label htmlFor="m9-sh-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Shareholder Name</label>
              <input id="m9-sh-name" required value={shForm.shareholder_name} onChange={(e) => setShForm({ ...shForm, shareholder_name: e.target.value })} placeholder="e.g. Archipelago Growth Fund" className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="m9-sh-type" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Class</label>
              <select id="m9-sh-type" value={shForm.investor_type} onChange={(e) => setShForm({ ...shForm, investor_type: e.target.value })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="FOUNDER_COMMON">FOUNDER_COMMON</option>
                <option value="INVESTOR_COMMON">INVESTOR_COMMON</option>
                <option value="INVESTOR_PREFERRED">INVESTOR_PREFERRED</option>
              </select>
            </div>
            <div>
              <label htmlFor="m9-sh-pct" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Stake %</label>
              <input id="m9-sh-pct" type="number" step="0.5" value={shForm.ownership_pct} onChange={(e) => setShForm({ ...shForm, ownership_pct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="m9-sh-cap" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Paid-In IDR</label>
              <input id="m9-sh-cap" type="number" required value={shForm.paid_in_capital_idr} onChange={(e) => setShForm({ ...shForm, paid_in_capital_idr: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="submit" className="min-h-[32px] inline-flex items-center justify-center gap-1 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Equity
            </button>
          </form>

          {shareholders.length === 0 ? (
            <EmptyState compact title="No Shareholders" description="Add shareholder tranches above or restore baseline." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Shareholder</th>
                    <th scope="col" className="py-2 text-left">Investor Type</th>
                    <th scope="col" className="py-2 text-right">Ownership %</th>
                    <th scope="col" className="py-2 text-right">Paid-In Capital (IDR)</th>
                    <th scope="col" className="py-2 text-right">Dividend Policy %</th>
                    <th scope="col" className="py-2 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {shareholders.map((s) => {
                    const d = shDrafts[s.id] ?? { pct: String(s.ownership_pct), cap: String(s.paid_in_capital_idr), div: String(s.dividend_policy_pct) };
                    return (
                      <tr key={s.id}>
                        <td className="py-2 font-medium">{s.shareholder_name}</td>
                        <td className="py-2 font-mono text-slate-500 dark:text-slate-400">{s.investor_type}</td>
                        <td className="py-2 text-right">
                          <label htmlFor={`sh-p-${s.id}`} className="sr-only">Ownership pct for {s.shareholder_name}</label>
                          <input id={`sh-p-${s.id}`} type="number" step="0.5" value={d.pct} onChange={(e) => setShDrafts((p) => ({ ...p, [s.id]: { ...d, pct: e.target.value } }))} className="w-16 px-2 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                        </td>
                        <td className="py-2 text-right">
                          <label htmlFor={`sh-c-${s.id}`} className="sr-only">Paid-in capital for {s.shareholder_name}</label>
                          <input id={`sh-c-${s.id}`} type="number" value={d.cap} onChange={(e) => setShDrafts((p) => ({ ...p, [s.id]: { ...d, cap: e.target.value } }))} className="w-32 px-2 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                        </td>
                        <td className="py-2 text-right">
                          <label htmlFor={`sh-d-${s.id}`} className="sr-only">Dividend policy pct for {s.shareholder_name}</label>
                          <input id={`sh-d-${s.id}`} type="number" step="1" value={d.div} onChange={(e) => setShDrafts((p) => ({ ...p, [s.id]: { ...d, div: e.target.value } }))} className="w-16 px-2 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                        </td>
                        <td className="py-2 text-right">
                          <button type="button" onClick={() => handleSaveShareholder(s.id)} className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium">
                            <Save className="w-3 h-3" aria-hidden="true" /> Save
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 dark:border-slate-800 font-semibold">
                    <td colSpan={2} className="py-2">Total Capitalization</td>
                    <td className="py-2 text-right font-mono">{formatPct(shareholders.reduce((s, x) => s + x.ownership_pct, 0))}</td>
                    <td className="py-2 text-right font-mono">{formatIDR(totalEquity, true)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
