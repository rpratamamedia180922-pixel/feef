import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Cpu, Play, Sliders } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2SimulationOptView({ outletId, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [simForm, setSimForm] = useState({
    scenario_type: 'CUSTOM',
    scenario_name: 'Price +4% & Waste -1.5%',
    price_delta_pct: '4',
    volume_delta_pct: '2',
    food_cost_delta_pct: '0',
    labor_cost_delta_pct: '0',
    waste_delta_pct: '-1.5',
    kitchen_capacity_delta_pct: '5',
  });

  const [optForm, setOptForm] = useState({
    objective: 'MAX_CM',
    max_kitchen_util_pct: '85',
    min_cm_pct: '40',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/simulation/overview');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load scenario simulation lab');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunSim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/simulation/run', {
        method: 'POST',
        body: JSON.stringify({
          scenario_type: simForm.scenario_type,
          scenario_name: simForm.scenario_name,
          outlet_id: outletId,
          assumptions: {
            price_delta_pct: Number(simForm.price_delta_pct),
            volume_delta_pct: Number(simForm.volume_delta_pct),
            food_cost_delta_pct: Number(simForm.food_cost_delta_pct),
            labor_cost_delta_pct: Number(simForm.labor_cost_delta_pct),
            waste_delta_pct: Number(simForm.waste_delta_pct),
            kitchen_capacity_delta_pct: Number(simForm.kitchen_capacity_delta_pct),
          },
          save: true,
        }),
      });
      setNotice(`Scenario saved: EBITDA ${formatIDR(res.financialResults.ebitdaIdr, true)}, Kitchen Util ${res.operationalResults.kitchenUtilizationPct}%.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Simulation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleOptimize = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/simulation/optimize', {
        method: 'POST',
        body: JSON.stringify({
          objective: optForm.objective,
          max_kitchen_util_pct: Number(optForm.max_kitchen_util_pct),
          min_cm_pct: Number(optForm.min_cm_pct),
        }),
      });
      setNotice(`Constrained Optimization ${res.run_code} complete (+${res.improvement_pct}% contribution margin under capacity & margin floor guardrails).`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Optimization failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDecideScenario = async (id: number, status: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/simulation/scenarios/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setNotice(`Scenario #${id} marked ${status}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval blocked');
    } finally {
      setBusy(false);
    }
  };

  const parsedScenarios = (data?.scenarios || []).map((s: any) => ({
    ...s,
    fin: typeof s.financial_results_json === 'string' ? JSON.parse(s.financial_results_json) : s.financial_results_json || {},
    ops: typeof s.operational_results_json === 'string' ? JSON.parse(s.operational_results_json) : s.operational_results_json || {},
  }));

  const scenCols: ColumnDef<any>[] = [
    { key: 'scenario_code', header: 'Scenario', render: (r) => <div><div className="text-xs font-semibold">{r.scenario_name}</div><div className="font-mono text-[11px] text-slate-500">{r.scenario_code} · {r.scenario_type}</div></div> },
    { key: 'rev', header: 'Annual Rev', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.fin.revenueIdr ?? 0, true)}</span> },
    { key: 'ebitda', header: 'EBITDA', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-bold">{formatIDR(r.fin.ebitdaIdr ?? 0, true)}</span> },
    { key: 'irr', header: 'IRR / NPV', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.fin.irrPct ?? 0}% · {formatIDR(r.fin.npvIdr ?? 0, true)}</span> },
    { key: 'util', header: 'Kitchen Util', align: 'right', render: (r) => <StatusIndicator kind={r.ops.bottleneckWarning ? 'warning' : 'success'} label={`${r.ops.kitchenUtilizationPct ?? 0}%`} /> },
    {
      key: 'gate',
      header: 'Approval',
      render: (r) =>
        r.approval_status === 'DRAFT' ? (
          <div className="flex gap-1.5">
            <button type="button" disabled={busy} onClick={() => handleDecideScenario(r.id, 'APPROVED')} className="px-2 py-0.5 text-[11px] bg-emerald-700 text-white rounded">Approve</button>
            <button type="button" disabled={busy} onClick={() => handleDecideScenario(r.id, 'REJECTED')} className="px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded">Reject</button>
          </div>
        ) : (
          <StatusIndicator kind={r.approval_status === 'APPROVED' ? 'success' : 'neutral'} label={r.approval_status} />
        ),
    },
  ];

  const optCols: ColumnDef<any>[] = [
    { key: 'run_code', header: 'Run Code', render: (r) => <span className="font-mono text-xs">{r.run_code}</span> },
    { key: 'objective_function', header: 'Objective', render: (r) => <span className="text-xs font-semibold">{r.objective_function}</span> },
    { key: 'baseline', header: 'Baseline CM/day', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.baseline_metric)}</span> },
    { key: 'optimized', header: 'Optimized CM/day', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">{formatIDR(r.optimized_metric)}</span> },
    { key: 'improvement_pct', header: 'Gain %', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-bold">+{r.improvement_pct}%</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M08 · AI SCENARIO SIMULATION & OPTIMIZATION"
        title="Business Scenario Simulator & Constrained Optimizer"
        subtitle="Simulates P&L, cash flow, payback, IRR, NPV, and kitchen bottleneck utilization before committing operational or pricing adjustments."
      />

      {error && <FeedbackBanner tone="error" title="Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Simulation Complete" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Scenarios Modeled" value={parsedScenarios.length} subtext="Base / Bull / Bear / Custom" tone="primary" icon={<Sliders className="w-4 h-4" />} />
        <StatCard label="Optimization Runs" value={(data?.optimizations || []).length} subtext="Constrained operational & mix plans" tone="success" icon={<Cpu className="w-4 h-4" />} />
        <StatCard label="Best Simulated EBITDA" value={formatIDR(Math.max(0, ...parsedScenarios.map((x: any) => x.fin.ebitdaIdr || 0)), true)} subtext="Annualized operational projection" tone="default" />
        <StatCard label="Approved Scenarios" value={parsedScenarios.filter((x: any) => x.approval_status === 'APPROVED').length} subtext="CFO / Management signed off" tone="default" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <SectionCard title="Multi-Assumption Financial & Operational Simulator">
            <form onSubmit={handleRunSim} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Scenario Name</label>
                <input required value={simForm.scenario_name} onChange={(e) => setSimForm((f) => ({ ...f, scenario_name: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-medium mb-1">Type</label>
                <select value={simForm.scenario_type} onChange={(e) => setSimForm((f) => ({ ...f, scenario_type: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  <option value="CUSTOM">CUSTOM</option>
                  <option value="MANAGEMENT">MANAGEMENT</option>
                  <option value="BULL">BULL</option>
                  <option value="BEAR">BEAR</option>
                  <option value="BASE">BASE</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Menu Price Delta %</label>
                <input type="number" step="0.5" value={simForm.price_delta_pct} onChange={(e) => setSimForm((f) => ({ ...f, price_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Order Volume Delta %</label>
                <input type="number" step="0.5" value={simForm.volume_delta_pct} onChange={(e) => setSimForm((f) => ({ ...f, volume_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Food Cost Delta %</label>
                <input type="number" step="0.5" value={simForm.food_cost_delta_pct} onChange={(e) => setSimForm((f) => ({ ...f, food_cost_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Labor Cost Delta %</label>
                <input type="number" step="0.5" value={simForm.labor_cost_delta_pct} onChange={(e) => setSimForm((f) => ({ ...f, labor_cost_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Waste Delta %</label>
                <input type="number" step="0.5" value={simForm.waste_delta_pct} onChange={(e) => setSimForm((f) => ({ ...f, waste_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Kitchen Capacity %</label>
                <input type="number" step="1" value={simForm.kitchen_capacity_delta_pct} onChange={(e) => setSimForm((f) => ({ ...f, kitchen_capacity_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800">
                  <Play className="w-3.5 h-3.5" /> Run Scenario Simulation
                </button>
              </div>
            </form>
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard title="Constrained Enterprise Optimizer" subtitle="Respects kitchen utilization & minimum CM floor">
            <form onSubmit={handleOptimize} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Objective Function</label>
                <select value={optForm.objective} onChange={(e) => setOptForm((f) => ({ ...f, objective: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  <option value="MAX_CM">MAX_CM (Maximize Contribution Margin)</option>
                  <option value="MIN_WASTE">MIN_WASTE (Minimize Food Waste)</option>
                  <option value="MIN_OPEX">MIN_OPEX (Minimize Operating Expense)</option>
                  <option value="MIN_STOCKOUT">MIN_STOCKOUT (Minimize Stockout Risk)</option>
                  <option value="MAX_CAPACITY">MAX_CAPACITY (Maximize Kitchen Throughput)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">Max Kitchen Util %</label>
                  <input type="number" value={optForm.max_kitchen_util_pct} onChange={(e) => setOptForm((f) => ({ ...f, max_kitchen_util_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Min CM Floor %</label>
                  <input type="number" value={optForm.min_cm_pct} onChange={(e) => setOptForm((f) => ({ ...f, min_cm_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                </div>
              </div>
              <button type="submit" disabled={busy} className="w-full py-2 px-3 bg-emerald-700 text-white font-semibold rounded hover:bg-emerald-800">
                Execute Constrained Optimization
              </button>
            </form>
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Scenario Comparison Matrix" noPadding>
        <DataTable rows={parsedScenarios} columns={scenCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>

      <SectionCard title="Optimization History" noPadding>
        <DataTable rows={data?.optimizations || []} columns={optCols} rowKey={(r) => r.id} pageSize={6} />
      </SectionCard>
    </div>
  );
}
