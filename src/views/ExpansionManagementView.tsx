import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import type { ModelResponse, Outlet, OutletScorecardRow } from '../types/platform';
import { Edit3, Factory, GitBranch, Plus, Save, ShieldCheck, Store } from 'lucide-react';

interface ExpansionGateRow {
  id: number;
  gate_name: string;
  metric_key: string;
  threshold_desc: string;
  min_value: number;
}

interface ExpansionManagementViewProps {
  data: ModelResponse;
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
}

export function ExpansionManagementView({ data, outlets, onChanged, darkMode = false }: ExpansionManagementViewProps) {
  const { centralKitchen, model } = data;
  const { expansionGates, outletScorecard, kpis, valuation } = model;
  const [showAdd, setShowAdd] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [gatesDb, setGatesDb] = useState<ExpansionGateRow[]>([]);
  const [gateDrafts, setGateDrafts] = useState<Record<number, { minVal: string; desc: string }>>({});

  const [ckForm, setCkForm] = useState({
    active: centralKitchen.active === 1,
    capex_idr: centralKitchen.capex_idr,
    monthly_opex_idr: centralKitchen.monthly_opex_idr,
    food_cost_savings_pct: centralKitchen.food_cost_savings_pct,
    production_capacity_units: centralKitchen.production_capacity_units,
    allocation_method: centralKitchen.allocation_method,
  });

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: `OUT-0${outlets.length + 1}`,
    name: '',
    city: 'Jakarta Barat',
    opening_month: 18,
    status: 'PLANNED',
    seating_capacity: 38,
    kitchen_capacity_hourly: 45,
    mature_daily_tx: 340,
    base_aov_idr: 54000,
    monthly_rent_idr: 27000000,
    initial_capex_idr: 500000000,
    manager_name: 'Expansion Lead',
  });

  const loadGates = async () => {
    const res = await apiFetch<ExpansionGateRow[]>('/api/v1/expansion/gates');
    setGatesDb(res);
    const d: Record<number, { minVal: string; desc: string }> = {};
    for (const g of res) d[g.id] = { minVal: String(g.min_value), desc: g.threshold_desc };
    setGateDrafts(d);
  };

  useEffect(() => {
    loadGates();
  }, []);

  useEffect(() => {
    setCkForm({
      active: centralKitchen.active === 1,
      capex_idr: centralKitchen.capex_idr,
      monthly_opex_idr: centralKitchen.monthly_opex_idr,
      food_cost_savings_pct: centralKitchen.food_cost_savings_pct,
      production_capacity_units: centralKitchen.production_capacity_units,
      allocation_method: centralKitchen.allocation_method,
    });
  }, [centralKitchen]);

  const handleAddOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/outlets', { method: 'POST', body: JSON.stringify(form) });
      setNotice(`Added dynamic outlet '${form.name}' (Opening M${form.opening_month}). Consolidated P&L, Cash Flow, and Valuation updated.`);
      setShowAdd(false);
      setForm({ ...form, code: `OUT-0${outlets.length + 2}`, name: '' });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add outlet');
    }
  };

  const handleSaveOutletEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOutlet) return;
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/v1/outlets/${editingOutlet.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editingOutlet),
      });
      setNotice(`Saved independent economics for ${editingOutlet.code} · ${editingOutlet.name}.`);
      setEditingOutlet(null);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update outlet');
    }
  };

  const handleSaveCk = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/expansion/central-kitchen', {
        method: 'PATCH',
        body: JSON.stringify(ckForm),
      });
      setNotice(`Central Kitchen configuration updated (${ckForm.active ? 'ACTIVE' : 'INACTIVE'}) — COGS, Opex, and CapEx recalculated.`);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Central Kitchen');
    }
  };

  const handleSaveGate = async (id: number) => {
    const d = gateDrafts[id];
    if (!d) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/expansion/gates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ min_value: Number(d.minVal), threshold_desc: d.desc }),
      });
      setNotice('Expansion readiness gate threshold saved and re-evaluated.');
      await loadGates();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update gate threshold');
    }
  };

  const cols: ColumnDef<OutletScorecardRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'name',
      header: 'Outlet & Opening',
      render: (r) => (
        <div>
          <div className="font-medium">{r.name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {r.city} · Opens M{r.openingMonth} · {r.status}
          </div>
        </div>
      ),
    },
    { key: 'tx', header: 'Mature Tx/Mo', align: 'right', render: (r) => formatNum(r.monthlyTransactions) },
    { key: 'rev', header: 'Revenue / Mo', align: 'right', render: (r) => formatIDR(r.monthlyRevenue, true) },
    { key: 'ebitda', header: 'Store EBITDA', align: 'right', render: (r) => formatIDR(r.storeEbitda, true) },
    { key: 'margin', header: 'Margin %', align: 'right', render: (r) => formatPct(r.storeEbitdaMarginPct) },
    { key: 'bep', header: 'BEP Ach.', align: 'right', render: (r) => `${formatPct(r.breakEvenAchievementPct, 0)}` },
    { key: 'payback', header: 'Payback', align: 'right', render: (r) => `${r.paybackMonths} mo` },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (r) => {
        const raw = outlets.find((o) => o.id === r.outletId);
        return raw ? (
          <button
            type="button"
            onClick={() => setEditingOutlet(raw)}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            <Edit3 className="w-3 h-3" aria-hidden="true" /> Edit Econ
          </button>
        ) : null;
      },
    },
  ];

  const passingGates = expansionGates.filter((g) => g.status === 'PASS').length;
  const totalOutletsCapex = outlets.reduce((s, o) => s + o.initial_capex_idr, 0);
  const hasMonths = model.months.length > 0 && model.months.some((m) => m.netRevenue > 0 || m.activeOutlets > 0);
  const sortedByRoi = [...outletScorecard].sort((a, b) => a.paybackMonths - b.paybackMonths);
  const bestStore = sortedByRoi[0];
  const slowestStore = sortedByRoi[sortedByRoi.length - 1];
  const avgOutletMonthlyRev = outletScorecard.length > 0 ? outletScorecard.reduce((s, o) => s + o.monthlyRevenue, 0) / outletScorecard.length : 0;
  const ckSavingsPerOutletMo = avgOutletMonthlyRev * (centralKitchen.food_cost_savings_pct / 100);
  const ckBreakevenStores = ckSavingsPerOutletMo > 0 ? Math.ceil(centralKitchen.monthly_opex_idr / ckSavingsPerOutletMo) : 0;

  const rolloutChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 56, right: 48, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: model.months.map((m) => `M${m.monthIndex}`), axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, name: 'Rev (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
      { type: 'value' as const, name: 'Outlets', minInterval: 1, axisLabel: { fontSize: 10 } },
    ],
    series: [
      { name: 'Monthly Net Revenue (M)', type: 'bar' as const, itemStyle: { color: '#1d4ed8', opacity: 0.78 }, data: model.months.map((m) => Number((m.netRevenue / 1e6).toFixed(1))) },
      { name: 'Active Outlets', type: 'line' as const, yAxisIndex: 1, step: 'end' as const, itemStyle: { color: '#059669' }, lineStyle: { width: 2.5 }, data: model.months.map((m) => m.activeOutlets) },
    ],
  };

  const storePerfChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 50, right: 50, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: outletScorecard.map((o) => o.code), axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, name: 'EBITDA %', axisLabel: { fontSize: 10, formatter: '{value}%' } },
      { type: 'value' as const, name: 'Payback (Mo)', axisLabel: { fontSize: 10, formatter: '{value}m' } },
    ],
    series: [
      { name: 'Store EBITDA Margin %', type: 'bar' as const, itemStyle: { color: '#059669' }, data: outletScorecard.map((o) => Number(o.storeEbitdaMarginPct.toFixed(1))) },
      { name: 'Payback Months', type: 'line' as const, yAxisIndex: 1, itemStyle: { color: '#d97706' }, lineStyle: { width: 2 }, data: outletScorecard.map((o) => o.paybackMonths) },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 12 · Worksheets 100_Expansion_Plan – 106_Expansion_Valuation"
        title="Multi-Outlet Expansion, Independent Store Economics, Central Kitchen & Gates"
        subtitle={`Currently Modeling ${outlets.length} Dynamic Outlets · Every Store, Commissary & Covenant Gate is Independently Configurable`}
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {showAdd ? 'Close Outlet Form' : 'Add Expansion Outlet'}
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Multi-Outlet Expansion & Central Kitchen Deployment Flow (100_Expansion_Plan → 106_Valuation)"
        subtitle="New outlets deploy dynamically into the 36M engine with maturity S-curves, gated by configurable cash, IRR, utilization, and tax thresholds."
        steps={[
          { id: 'exp-1', stepNumber: '01 · PORTFOLIO', title: 'Dynamic Store Pipeline', subtitle: 'Unlimited outlet rollout with individual rent, CapEx, AOV & maturity.', metric: `${outlets.length} Outlets`, metricNote: `Total CapEx: ${formatIDR(totalOutletsCapex, true)}`, tone: 'primary', icon: <Store className="w-4 h-4" /> },
          { id: 'exp-2', stepNumber: '02 · READINESS', title: 'Configurable Gate Checks', subtitle: 'Editable thresholds for EBITDA margin, cash runway, NPV & capacity.', metric: `${passingGates}/${expansionGates.length} Gates Pass`, metricNote: 'Automated gate scoring', tone: passingGates === expansionGates.length && expansionGates.length > 0 ? 'success' : 'warning', icon: <ShieldCheck className="w-4 h-4" /> },
          { id: 'exp-3', stepNumber: '03 · COMMISSARY', title: 'Central Kitchen Synergy', subtitle: `Breakeven scale at ${ckBreakevenStores || 1} active outlets.`, metric: centralKitchen.active ? `-${formatPct(centralKitchen.food_cost_savings_pct)} COGS` : 'Inactive', metricNote: centralKitchen.active ? formatIDR(centralKitchen.monthly_opex_idr, true) + '/mo Opex' : 'Store-direct sourcing', tone: centralKitchen.active ? 'success' : 'neutral', icon: <Factory className="w-4 h-4" /> },
          { id: 'exp-4', stepNumber: '04 · CONSOLIDATED', title: '36M Portfolio Scale', subtitle: 'Aggregates multi-outlet revenue, store EBITDA & payback curves.', metric: formatIDR(kpis.total36MRevenue, true), metricNote: `Ending outlets: ${model.months[model.months.length - 1]?.activeOutlets ?? outlets.length}`, tone: 'success', icon: <GitBranch className="w-4 h-4" /> },
        ]}
      />

      {/* Per-Outlet Independent Economics Editor Drawer */}
      {editingOutlet && (
        <SectionCard
          title={`Edit Independent Store Economics: ${editingOutlet.code} · ${editingOutlet.name}`}
          subtitle="All changes save to database and immediately re-run 36-Month Store P&L, Consolidated Statements, and Valuation."
          headerRight={
            <button type="button" onClick={() => setEditingOutlet(null)} className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded">
              Cancel
            </button>
          }
        >
          <form onSubmit={handleSaveOutletEdit} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 text-xs items-end">
            <div>
              <label htmlFor="ed-status" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Status</label>
              <select id="ed-status" value={editingOutlet.status} onChange={(e) => setEditingOutlet({ ...editingOutlet, status: e.target.value as Outlet['status'] })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="ACTIVE">ACTIVE</option>
                <option value="RAMPING">RAMPING</option>
                <option value="PLANNED">PLANNED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <div>
              <label htmlFor="ed-open" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Opening Month</label>
              <input id="ed-open" type="number" min={1} max={36} value={editingOutlet.opening_month} onChange={(e) => setEditingOutlet({ ...editingOutlet, opening_month: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-tx" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Mature Daily Tx</label>
              <input id="ed-tx" type="number" value={editingOutlet.mature_daily_tx} onChange={(e) => setEditingOutlet({ ...editingOutlet, mature_daily_tx: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-aov" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Base AOV (IDR)</label>
              <input id="ed-aov" type="number" value={editingOutlet.base_aov_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, base_aov_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-rent" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Monthly Rent (IDR)</label>
              <input id="ed-rent" type="number" value={editingOutlet.monthly_rent_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, monthly_rent_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-util" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Utilities / Mo</label>
              <input id="ed-util" type="number" value={editingOutlet.monthly_utilities_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, monthly_utilities_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-mkt" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Marketing / Mo</label>
              <input id="ed-mkt" type="number" value={editingOutlet.monthly_marketing_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, monthly_marketing_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-capex" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Initial CapEx (IDR)</label>
              <input id="ed-capex" type="number" value={editingOutlet.initial_capex_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, initial_capex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ed-kcap" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Kitchen Cap/Hr</label>
              <input id="ed-kcap" type="number" value={editingOutlet.kitchen_capacity_hourly} onChange={(e) => setEditingOutlet({ ...editingOutlet, kitchen_capacity_hourly: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="submit" className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Store Economics
            </button>
          </form>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="36-Month Outlet Rollout Ramp & Consolidated Revenue">
          <EChartBox option={rolloutChart} height={240} darkMode={darkMode} ariaLabel="Dual-axis chart showing monthly net revenue bars and active outlet step count across 36 months" isEmpty={!hasMonths} />
        </SectionCard>
        <SectionCard title="Outlet EBITDA Margin % vs Capital Payback (Months)">
          <EChartBox option={storePerfChart} height={240} darkMode={darkMode} ariaLabel="Dual-axis chart comparing store EBITDA margin percentage and payback months across outlets" isEmpty={outletScorecard.length === 0} />
        </SectionCard>
      </div>

      {showAdd && (
        <SectionCard title="Deploy New Dynamic Expansion Outlet">
          <form onSubmit={handleAddOutlet} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="exp-code" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Outlet Code</label>
              <input id="exp-code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label htmlFor="exp-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Outlet Name</label>
              <input id="exp-name" required placeholder="e.g. Puri Indah Hub" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="exp-city" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">City</label>
              <input id="exp-city" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="exp-month" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Opening Month (1-36)</label>
              <input id="exp-month" type="number" min={1} max={36} value={form.opening_month} onChange={(e) => setForm({ ...form, opening_month: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label htmlFor="exp-tx" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Mature Daily Tx</label>
              <input id="exp-tx" type="number" value={form.mature_daily_tx} onChange={(e) => setForm({ ...form, mature_daily_tx: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label htmlFor="exp-aov" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Base AOV (IDR)</label>
              <input id="exp-aov" type="number" value={form.base_aov_idr} onChange={(e) => setForm({ ...form, base_aov_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label htmlFor="exp-rent" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Monthly Rent (IDR)</label>
              <input id="exp-rent" type="number" value={form.monthly_rent_idr} onChange={(e) => setForm({ ...form, monthly_rent_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label htmlFor="exp-capex" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Initial CapEx (IDR)</label>
              <input id="exp-capex" type="number" value={form.initial_capex_idr} onChange={(e) => setForm({ ...form, initial_capex_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowAdd(false)} className="min-h-[34px] px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded">
                Cancel
              </button>
              <button type="submit" className="min-h-[34px] px-4 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                Deploy Outlet to Model
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Configurable Central Kitchen & Expansion Gates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Central Kitchen Full Configurator (104_Central_Kitchen)"
          headerRight={<StatusIndicator kind={ckForm.active ? 'success' : 'neutral'} label={ckForm.active ? 'ACTIVE' : 'INACTIVE'} />}
        >
          <form onSubmit={handleSaveCk} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="ck-active" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Status</label>
                <select id="ck-active" value={ckForm.active ? '1' : '0'} onChange={(e) => setCkForm({ ...ckForm, active: e.target.value === '1' })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  <option value="1">ACTIVE (Commissary Enabled)</option>
                  <option value="0">INACTIVE (Store-Direct)</option>
                </select>
              </div>
              <div>
                <label htmlFor="ck-alloc" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Allocation Method</label>
                <select id="ck-alloc" value={ckForm.allocation_method} onChange={(e) => setCkForm({ ...ckForm, allocation_method: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  <option value="REVENUE_PROPORTIONAL">REVENUE_PROPORTIONAL</option>
                  <option value="TX_PROPORTIONAL">TX_PROPORTIONAL</option>
                  <option value="EQUAL_SPLIT">EQUAL_SPLIT</option>
                </select>
              </div>
              <div>
                <label htmlFor="ck-capex" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Facility CapEx (IDR)</label>
                <input id="ck-capex" type="number" value={ckForm.capex_idr} onChange={(e) => setCkForm({ ...ckForm, capex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="ck-opex" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Monthly Opex (IDR)</label>
                <input id="ck-opex" type="number" value={ckForm.monthly_opex_idr} onChange={(e) => setCkForm({ ...ckForm, monthly_opex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="ck-save" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">COGS Savings (%)</label>
                <input id="ck-save" type="number" step="0.1" value={ckForm.food_cost_savings_pct} onChange={(e) => setCkForm({ ...ckForm, food_cost_savings_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="ck-cap" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Capacity (Units/Mo)</label>
                <input id="ck-cap" type="number" value={ckForm.production_capacity_units} onChange={(e) => setCkForm({ ...ckForm, production_capacity_units: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div className="flex justify-end pt-1">
              <button type="submit" className="min-h-[34px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Central Kitchen Config
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Configurable Expansion Readiness Gates (105_Expansion_Gates)">
          {gatesDb.length === 0 ? (
            <EmptyState compact title="No Gates Configured" description="Restore baseline to configure expansion readiness gates." />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {gatesDb.map((g, idx) => {
                const liveGate = expansionGates[idx];
                const d = gateDrafts[g.id] ?? { minVal: String(g.min_value), desc: g.threshold_desc };
                return (
                  <div key={g.id} className="py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{g.gate_name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Current Actual: <span className="font-mono font-semibold">{liveGate?.currentValueFormatted ?? '—'}</span></div>
                      </div>
                      {liveGate && (
                        <StatusIndicator
                          kind={liveGate.status === 'PASS' ? 'success' : liveGate.status === 'CONDITIONAL' ? 'warning' : 'danger'}
                          label={liveGate.status}
                        />
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label htmlFor={`gt-val-${g.id}`} className="sr-only">Min threshold for {g.gate_name}</label>
                      <input
                        id={`gt-val-${g.id}`}
                        type="number"
                        value={d.minVal}
                        onChange={(e) => setGateDrafts((p) => ({ ...p, [g.id]: { ...d, minVal: e.target.value } }))}
                        className="w-28 min-h-[30px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                      <label htmlFor={`gt-desc-${g.id}`} className="sr-only">Description for {g.gate_name}</label>
                      <input
                        id={`gt-desc-${g.id}`}
                        value={d.desc}
                        onChange={(e) => setGateDrafts((p) => ({ ...p, [g.id]: { ...d, desc: e.target.value } }))}
                        className="flex-1 min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                      <button type="button" onClick={() => handleSaveGate(g.id)} className="min-h-[30px] px-2.5 py-1 bg-slate-900 dark:bg-blue-700 text-white rounded font-medium">
                        Save
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* 8 Expansion Decision Intelligence Questions */}
      <SectionCard title="Expansion Decision Intelligence (8 Core Multi-Outlet Strategy Answers)">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { q: '1. Optimal Rollout Pace', a: `${outlets.length} outlets sequenced M1–M${Math.max(1, ...outlets.map((o) => o.opening_month))} matches internal operating cash generation.` },
            { q: '2. Cash Trough & Runway', a: `Lowest projected cash is ${formatIDR(kpis.minCashBalance, true)} (${kpis.minCashBalance >= 450e6 ? 'above' : 'below'} IDR 450M gate).` },
            { q: '3. Fastest vs Slowest ROI', a: bestStore ? `${bestStore.name} pays back in ${bestStore.paybackMonths} mo; ${slowestStore?.name} takes ${slowestStore?.paybackMonths} mo.` : 'No active outlets' },
            { q: '4. Central Kitchen Breakeven', a: `Requires ${ckBreakevenStores || 1} active outlets to absorb ${formatIDR(centralKitchen.monthly_opex_idr, true)}/mo commissary opex via -${centralKitchen.food_cost_savings_pct}% COGS.` },
            { q: '5. Value Spread (IRR − WACC)', a: `IRR ${formatPct(valuation.irrPct)} vs WACC ${formatPct(valuation.waccPct)} (+${(valuation.irrPct - valuation.waccPct).toFixed(1)}% spread).` },
            { q: '6. Expansion CapEx Efficiency', a: `Total CapEx deployed ${formatIDR(kpis.totalInitialInvestment, true)} yielding ${formatIDR(valuation.enterpriseValue, true)} EV.` },
            { q: '7. Gate Readiness Score', a: `${passingGates} of ${expansionGates.length} quantitative rollout gates currently PASS.` },
            { q: '8. Executive Rollout Verdict', a: passingGates === expansionGates.length && kpis.minCashBalance >= 0 ? 'PROCEED with staged outlet openings & quarterly covenant checks.' : 'CONDITIONAL — tighten store CapEx or confirm cash buffer prior to opening next site.' },
          ].map((item) => (
            <div key={item.q} className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-1">
              <div className="font-semibold text-blue-700 dark:text-blue-400">{item.q}</div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Multi-Outlet P&L Table */}
      <div className="space-y-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Multi-Outlet Rollout & Independent Store P&L Comparison (103_Multi_Outlet_PnL · Click Edit Econ to Configure)
        </h2>
        <DataTable
          rows={outletScorecard}
          columns={cols}
          rowKey={(r) => r.outletId}
          pageSize={10}
          emptyTitle="No modeled outlets"
          emptyDescription="Add an expansion outlet above or restore the 5-outlet baseline."
        />
      </div>
    </div>
  );
}
