import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator, type StatusKind } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { AlertTriangle, CheckCircle2, Clock, Plus, RefreshCw, Sliders } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'plans' | 'schedules' | 'bottlenecks' | 'adjustments' | 'policy';

export function P1ProductionView({ outlets, outletId, darkMode, onChanged }: Props) {
  const [tab, setTab] = useState<TabKey>('plans');
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [genForm, setGenForm] = useState({
    outlet_id: String(outletId || outlets[0]?.id || 1),
    plan_date: new Date().toISOString().slice(0, 10),
    shift_type: 'ALL_DAY',
    consumption_policy: 'AT_PRODUCTION_EXECUTION' as 'AT_PRODUCTION_EXECUTION' | 'AT_POS_SALE',
    safety_buffer_pct: '10',
  });
  const [adjustState, setAdjustState] = useState<{ itemId: number; qty: string; reason: string } | null>(null);

  useEffect(() => {
    if (outletId) setGenForm((f) => ({ ...f, outlet_id: String(outletId) }));
  }, [outletId]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p1/production/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load P1 Production Intelligence');
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/production/plans/generate', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: Number(genForm.outlet_id),
          plan_date: genForm.plan_date,
          shift_type: genForm.shift_type,
          consumption_policy: genForm.consumption_policy,
          safety_buffer_pct: Number(genForm.safety_buffer_pct),
        }),
      });
      setNotice(`Generated Production Plan ${res.plan.plan_code} with ${res.items.length} SKU targets and hourly station schedules.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate production plan');
    } finally {
      setBusy(false);
    }
  };

  const handleAdjustItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustState) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/production/plan-items/${adjustState.itemId}/adjust`, {
        method: 'PATCH',
        body: JSON.stringify({ new_qty: Number(adjustState.qty), reason: adjustState.reason }),
      });
      setNotice(`Manager adjustment saved for Plan Item #${adjustState.itemId} with audit trail.`);
      setAdjustState(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to adjust item');
    } finally {
      setBusy(false);
    }
  };

  const transitionPlan = async (planId: number, nextStatus: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/production/plans/${planId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ next_status: nextStatus, qc_notes: `Verified in P1 Production hub (${nextStatus})` }),
      });
      setNotice(`Production Plan #${planId} moved to ${nextStatus}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Plan transition failed');
    } finally {
      setBusy(false);
    }
  };

  const k = data?.kpis;
  const statusKind = (st: string): StatusKind => {
    if (['COMPLETED', 'INSPECTED', 'CLOSED', 'APPROVED'].includes(st)) return 'success';
    if (['IN_PROGRESS', 'RELEASED'].includes(st)) return 'info';
    if (['PLANNED', 'DRAFT'].includes(st)) return 'warning';
    return 'neutral';
  };

  const nextStages: Record<string, string[]> = {
    DRAFT: ['PLANNED', 'APPROVED'],
    PLANNED: ['APPROVED'],
    APPROVED: ['RELEASED'],
    RELEASED: ['IN_PROGRESS'],
    IN_PROGRESS: ['COMPLETED'],
    COMPLETED: ['INSPECTED', 'CLOSED'],
    INSPECTED: ['CLOSED'],
    CLOSED: [],
  };

  const schedules: any[] = data?.schedules ?? [];
  const chartOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 48, right: 20, top: 24, bottom: 32 },
    xAxis: { type: 'category' as const, data: schedules.slice(0, 18).map((s) => `${s.station_code} ${s.hour_slot}`) },
    yAxis: { type: 'value' as const, name: 'Utilization %', max: 120 },
    series: [
      {
        name: 'Station Utilization %',
        type: 'bar' as const,
        data: schedules.slice(0, 18).map((s) => ({
          value: s.utilization_pct,
          itemStyle: { color: s.utilization_pct >= 85 ? '#dc2626' : '#1d4ed8' },
        })),
      },
    ],
  };

  const planCols: ColumnDef<any>[] = [
    { key: 'plan_code', header: 'Plan Code', render: (r) => <span className="font-mono text-xs">{r.plan_code}</span> },
    { key: 'outlet_name', header: 'Outlet & Date', render: (r) => <div><div className="text-xs font-medium">{r.outlet_name}</div><div className="text-[11px] text-slate-500">{r.plan_date} · {r.shift_type}</div></div> },
    { key: 'policy', header: 'Consumption Guard', render: (r) => <span className="font-mono text-[11px]">{r.consumption_policy}</span> },
    { key: 'status', header: 'Stage', render: (r) => <StatusIndicator kind={statusKind(r.status)} label={r.status} /> },
    {
      key: 'ops',
      header: '8-Stage Lifecycle',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {(nextStages[r.status] ?? []).map((ns) => (
            <button key={ns} onClick={() => transitionPlan(r.id, ns)} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-blue-300 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30">
              → {ns}
            </button>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M02 PRODUCTION & CAPACITY INTELLIGENCE"
        title="P1.2 · Advanced Production Planning & Capacity Control"
        subtitle="Demand formula: Recommended = max(0, Forecast + Backlog + TargetClosing - AvailableFG). Enforces consumption guard between KDS batch execution & POS sales."
        actions={
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatCard label="Active Production Plans" value={formatNum(k?.activePlans ?? 0)} subtext={`${k?.totalPlans ?? 0} total`} tone="primary" />
        <StatCard label="Planned Output Units" value={formatNum(k?.totalPlannedQty ?? 0)} subtext={`Good output: ${formatNum(k?.totalGoodQty ?? 0)}`} />
        <StatCard label="Plan Adherence" value={formatPct(k?.planAdherencePct ?? 100)} tone={(k?.planAdherencePct ?? 100) >= 90 ? 'success' : 'warning'} />
        <StatCard label="Production Efficiency" value={formatPct(k?.productionEfficiencyPct ?? 100)} subtext={`Rejected: ${formatNum(k?.totalRejectedQty ?? 0)}`} tone="success" />
        <StatCard label="Station Utilization" value={formatPct(k?.avgStationUtilizationPct ?? 0)} subtext={`${k?.bottleneckAlertsCount ?? 0} bottleneck slot(s)`} tone={(k?.bottleneckAlertsCount ?? 0) > 0 ? 'danger' : 'default'} />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['plans', 'Production Plans & Manager Override'],
            ['schedules', 'Hourly Station Capacity Schedules'],
            ['bottlenecks', `Bottleneck Pre-Breach Alerts (${data?.bottleneckSlots?.length ?? 0})`],
            ['adjustments', `Manager Adjustment Log (${data?.adjustments?.length ?? 0})`],
            ['policy', 'Consumption Policy Guard'],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="Generate Demand-Based Plan" subtitle="Explodes active SKUs, checks FG stock & generates hourly station slots">
              <form onSubmit={handleGeneratePlan} className="space-y-2.5 text-xs">
                <select value={genForm.outlet_id} onChange={(e) => setGenForm((f) => ({ ...f, outlet_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={genForm.plan_date} onChange={(e) => setGenForm((f) => ({ ...f, plan_date: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <select value={genForm.shift_type} onChange={(e) => setGenForm((f) => ({ ...f, shift_type: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="ALL_DAY">ALL_DAY</option>
                    <option value="MORNING">MORNING</option>
                    <option value="AFTERNOON">AFTERNOON</option>
                    <option value="NIGHT">NIGHT</option>
                  </select>
                </div>
                <select value={genForm.consumption_policy} onChange={(e) => setGenForm((f) => ({ ...f, consumption_policy: e.target.value as any }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="AT_PRODUCTION_EXECUTION">AT_PRODUCTION_EXECUTION (Deduct on batch start)</option>
                  <option value="AT_POS_SALE">AT_POS_SALE (Guard: prevent batch raw deduction)</option>
                </select>
                <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium hover:bg-blue-800">
                  <Plus className="w-3.5 h-3.5" /> Generate Production Plan
                </button>
              </form>
            </SectionCard>

            <SectionCard title="8-Stage Production Lifecycle Plans" className="lg:col-span-2">
              <DataTable rows={data?.plans ?? []} columns={planCols} rowKey={(r) => r.id} />
            </SectionCard>
          </div>

          <SectionCard title="Plan Items — Forecast vs Available FG vs Manager Override">
            {adjustState && (
              <form onSubmit={handleAdjustItem} className="mb-3 p-3 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold">Adjust Item #{adjustState.itemId}:</span>
                <input type="number" required value={adjustState.qty} onChange={(e) => setAdjustState((s) => s ? { ...s, qty: e.target.value } : null)} className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input required placeholder="Adjustment reason (mandatory)" value={adjustState.reason} onChange={(e) => setAdjustState((s) => s ? { ...s, reason: e.target.value } : null)} className="flex-1 min-w-[200px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="submit" disabled={busy} className="px-3 py-1 rounded bg-blue-700 text-white font-medium">Save Override</button>
                <button type="button" onClick={() => setAdjustState(null)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
              </form>
            )}
            <DataTable
              rows={data?.planItems ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'sku', header: 'SKU', render: (r: any) => <span className="font-mono text-xs">{r.sku}</span> },
                { key: 'product_name', header: 'Product & Station', render: (r: any) => <div><div className="text-xs font-medium">{r.product_name}</div><div className="text-[11px] text-slate-500">Station {r.station_code}</div></div> },
                { key: 'rec', header: 'Recommended', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.recommended_qty}</span> },
                { key: 'adj', header: 'Manager Adjusted', align: 'right', render: (r: any) => <span className="font-mono text-xs font-bold">{r.manager_adjusted_qty}</span> },
                { key: 'out', header: 'Good / Reject', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.produced_good_qty} / {r.rejected_qty}</span> },
                { key: 'status', header: 'Status', render: (r: any) => <StatusIndicator kind={statusKind(r.status)} label={r.status} /> },
                {
                  key: 'op',
                  header: 'Override',
                  render: (r: any) => (
                    <button onClick={() => setAdjustState({ itemId: r.id, qty: String(r.manager_adjusted_qty), reason: 'Event / rush hour demand adjustment' })} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700">
                      <Sliders className="w-3 h-3" /> Adjust
                    </button>
                  ),
                },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'schedules' && (
        <div className="space-y-4">
          <SectionCard title="Station Capacity Utilization Chart" subtitle="Red bars indicate >= 85% capacity pre-breach bottleneck slots">
            <EChartBox option={chartOption} darkMode={darkMode} height={260} isEmpty={schedules.length === 0} />
          </SectionCard>
          <SectionCard title="Hourly Station Production Schedule">
            <DataTable
              rows={schedules}
              rowKey={(r) => r.id}
              columns={[
                { key: 'schedule_date', header: 'Date & Hour', render: (r: any) => <span className="font-mono text-xs">{r.schedule_date} {r.hour_slot}</span> },
                { key: 'station_code', header: 'Station', render: (r: any) => <span className="font-mono text-xs font-semibold">{r.station_code}</span> },
                { key: 'product_name', header: 'Product', render: (r: any) => <span className="text-xs">{r.product_name}</span> },
                { key: 'batch_size_qty', header: 'Batch Qty', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.batch_size_qty}</span> },
                { key: 'est_prep_minutes', header: 'Load / Cap (min)', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.est_prep_minutes} / {r.station_capacity_minutes}</span> },
                { key: 'util', header: 'Utilization', align: 'right', render: (r: any) => <StatusIndicator kind={r.utilization_pct >= 85 ? 'danger' : 'success'} label={`${r.utilization_pct}%`} /> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'bottlenecks' && (
        <SectionCard title="Capacity Bottleneck Pre-Breach Warnings (>= 85% Utilization)">
          <DataTable
            rows={data?.bottleneckSlots ?? []}
            rowKey={(r) => r.id}
            emptyTitle="No bottleneck slots detected"
            emptyDescription="All scheduled kitchen station time slots are operating below 85% utilization."
            columns={[
              { key: 'schedule_date', header: 'Slot', render: (r: any) => <span className="font-mono text-xs">{r.schedule_date} {r.hour_slot}</span> },
              { key: 'station_code', header: 'Station', render: (r: any) => <span className="font-mono text-xs font-semibold">{r.station_code}</span> },
              { key: 'product_name', header: 'Item', render: (r: any) => <span className="text-xs">{r.product_name}</span> },
              { key: 'utilization_pct', header: 'Utilization', render: (r: any) => <StatusIndicator kind="danger" label={`${r.utilization_pct}% CAPACITY BREACH`} /> },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'adjustments' && (
        <SectionCard title="Manager Production Plan Override Audit Log" subtitle="Preserves system recommended_qty vs manual adjustment reason">
          <DataTable
            rows={data?.adjustments ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'plan_code', header: 'Plan', render: (r: any) => <span className="font-mono text-xs">{r.plan_code}</span> },
              { key: 'product_name', header: 'SKU', render: (r: any) => <span className="text-xs">{r.sku} · {r.product_name}</span> },
              { key: 'delta', header: 'Prev → New', render: (r: any) => <span className="font-mono text-xs">{r.previous_qty} → {r.new_qty}</span> },
              { key: 'reason', header: 'Manager Reason', render: (r: any) => <span className="text-xs">{r.reason}</span> },
              { key: 'by', header: 'Adjusted By', render: (r: any) => <span className="text-xs">{r.adjusted_by} ({r.adjusted_role})</span> },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'policy' && (
        <SectionCard title="Inventory Consumption Policy Guard" subtitle="Prevents double ingredient deduction across Production Batches & POS Sales">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> AT_PRODUCTION_EXECUTION</div>
              <p className="text-slate-600 dark:text-slate-400">Raw ingredients are deducted via FEFO when batch starts (`IN_PROGRESS`), and finished goods stock increases upon completion/inspection.</p>
            </div>
            <div className="p-4 rounded border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 text-amber-600" /> AT_POS_SALE</div>
              <p className="text-slate-600 dark:text-slate-400">Batch transition skips raw ingredient deduction (`ledger count unchanged`) because BOM consumption is already posted upon POS order settlement.</p>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
