import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { CheckCircle2, Plus, RefreshCw, Trash2 } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'waste' | 'yield' | 'insights';

export function P1WasteYieldView({ outlets, outletId, darkMode, onChanged }: Props) {
  const [tab, setTab] = useState<TabKey>('waste');
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [wasteForm, setWasteForm] = useState({
    warehouse_id: '1',
    ingredient_id: '1',
    waste_group: 'PREPARATION',
    qty_wasted: '1.5',
    notes: 'Trimming calibration check',
    request_auto_approve: false,
  });

  const [yieldForm, setYieldForm] = useState({
    outlet_id: String(outletId || outlets[0]?.id || 1),
    stage: 'PREPARATION',
    ingredient_id: '1',
    input_qty: '25',
    actual_output_qty: '22.4',
    standard_yield_pct: '92',
    unit: 'kg',
    notes: 'Morning prep batch yield verification',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p1/waste/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Waste & Yield overview');
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/waste/records', {
        method: 'POST',
        body: JSON.stringify({
          warehouse_id: Number(wasteForm.warehouse_id),
          ingredient_id: Number(wasteForm.ingredient_id),
          waste_group: wasteForm.waste_group,
          qty_wasted: Number(wasteForm.qty_wasted),
          notes: wasteForm.notes,
          request_auto_approve: wasteForm.request_auto_approve,
        }),
      });
      setNotice(`Waste recorded (${res.waste_number || res.id}) — status: ${res.status}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record waste');
    } finally {
      setBusy(false);
    }
  };

  const decideWaste = async (id: number, action: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/waste/records/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setNotice(`Waste record #${id} ${action.toLowerCase()}d.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to decide waste');
    } finally {
      setBusy(false);
    }
  };

  const submitYield = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/waste/yields', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: Number(yieldForm.outlet_id),
          stage: yieldForm.stage,
          ingredient_id: Number(yieldForm.ingredient_id),
          input_qty: Number(yieldForm.input_qty),
          actual_output_qty: Number(yieldForm.actual_output_qty),
          standard_yield_pct: Number(yieldForm.standard_yield_pct),
          unit: yieldForm.unit,
          notes: yieldForm.notes,
        }),
      });
      setNotice(`Recorded ${res.stage} yield (${res.actual_yield_pct}% vs ${res.standard_yield_pct}% std).`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record yield');
    } finally {
      setBusy(false);
    }
  };

  const confirmInsight = async (id: number, estSavings: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/p1/waste/insights/${id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ measured_savings_idr: estSavings }),
      });
      setNotice(`Waste prevention insight #${id} moved from HYPOTHESIS to CONFIRMED.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to confirm insight');
    } finally {
      setBusy(false);
    }
  };

  const k = data?.kpis;
  const chartOpt = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 64, right: 20, top: 24, bottom: 28 },
    xAxis: { type: 'category' as const, data: (data?.wasteByGroup ?? []).map((g: any) => g.group) },
    yAxis: { type: 'value' as const, name: 'IDR' },
    series: [
      {
        name: 'Waste Cost (IDR)',
        type: 'bar' as const,
        data: (data?.wasteByGroup ?? []).map((g: any) => g.costIdr),
        itemStyle: { color: '#d97706' },
      },
    ],
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M04 FOOD WASTE, YIELD & PRODUCTION EFFICIENCY"
        title="P1.4 · Food Waste Control & 5-Stage Kitchen Yield"
        subtitle="Tracks 5 waste groups (Preparation, Production, Storage, Service, Inventory Loss) with threshold approval & consistent denominators."
        actions={
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatCard label="Approved Waste" value={formatIDR(k?.approvedWasteCostIdr ?? 0, true)} subtext={`Threshold: ${formatIDR(k?.thresholdApprovalIdr ?? 150000)}`} tone="warning" />
        <StatCard label="Pending Approval" value={formatIDR(k?.pendingWasteCostIdr ?? 0, true)} tone={(k?.pendingWasteCostIdr ?? 0) > 0 ? 'danger' : 'default'} />
        <StatCard label="Waste / Consumption" value={formatPct(k?.wasteOverConsumptionPct ?? 0, 2)} tone="default" />
        <StatCard label="Waste / Prod Input" value={formatPct(k?.wasteOverProdInputPct ?? 0, 2)} tone="default" />
        <StatCard label="Avg Kitchen Yield" value={formatPct(k?.avgKitchenYieldPct ?? 100, 2)} subtext={`Yield var: ${formatIDR(k?.yieldVarianceCostIdr ?? 0, true)}`} tone="success" />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['waste', '5-Group Waste Control & Approvals'],
            ['yield', `5-Stage Yield Measurements (${data?.yields?.length ?? 0})`],
            ['insights', `Waste Prevention Insights (${data?.insights?.length ?? 0})`],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'waste' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="Record Classified Waste">
              <form onSubmit={submitWaste} className="space-y-2.5 text-xs">
                <select value={wasteForm.waste_group} onChange={(e) => setWasteForm((f) => ({ ...f, waste_group: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {Object.keys(data?.wasteGroups ?? { PREPARATION: 1, PRODUCTION: 1, STORAGE: 1, SERVICE: 1, INVENTORY_LOSS: 1 }).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.1" min="0.1" value={wasteForm.qty_wasted} onChange={(e) => setWasteForm((f) => ({ ...f, qty_wasted: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Qty" />
                  <input type="number" min="1" value={wasteForm.ingredient_id} onChange={(e) => setWasteForm((f) => ({ ...f, ingredient_id: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Ingredient ID" />
                </div>
                <input value={wasteForm.notes} onChange={(e) => setWasteForm((f) => ({ ...f, notes: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Root cause note" />
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={wasteForm.request_auto_approve} onChange={(e) => setWasteForm((f) => ({ ...f, request_auto_approve: e.target.checked }))} />
                  <span>Auto-approve if below {formatIDR(k?.thresholdApprovalIdr ?? 150000)} threshold</span>
                </label>
                <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium">
                  <Trash2 className="w-3.5 h-3.5" /> Record Waste Event
                </button>
              </form>
            </SectionCard>
            <SectionCard title="Waste Cost by Standardized Group" className="lg:col-span-2">
              <EChartBox option={chartOpt} darkMode={darkMode} height={240} isEmpty={(data?.wasteByGroup ?? []).length === 0} />
            </SectionCard>
          </div>
          <SectionCard title="Waste Event Ledger & Threshold Approval Queue">
            <DataTable
              rows={data?.wasteRecords ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'num', header: 'Ref / Group', render: (r: any) => <div><div className="font-mono text-xs">{r.waste_number}</div><div className="text-[11px] text-slate-500">{r.waste_group} · {r.reason_code}</div></div> },
                { key: 'item', header: 'Ingredient / SKU', render: (r: any) => <span className="text-xs">{r.ingredient_name || r.product_name || 'Item'} ({r.qty_wasted} {r.unit})</span> },
                { key: 'cost', header: 'Cost', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.waste_cost_idr)}</span> },
                { key: 'status', header: 'Status', render: (r: any) => <StatusIndicator kind={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'} label={r.status} /> },
                {
                  key: 'act',
                  header: 'Decision',
                  render: (r: any) => r.status === 'PENDING' ? (
                    <div className="flex gap-1">
                      <button onClick={() => decideWaste(r.id, 'APPROVE')} disabled={busy} className="px-2 py-1 text-[11px] rounded bg-emerald-700 text-white">Approve</button>
                      <button onClick={() => decideWaste(r.id, 'REJECT')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-red-300 text-red-700">Reject</button>
                    </div>
                  ) : <span className="text-[11px] text-slate-500">{r.approved_by || 'Closed'}</span>,
                },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'yield' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Record 5-Stage Kitchen Yield">
            <form onSubmit={submitYield} className="space-y-2.5 text-xs">
              <select value={yieldForm.stage} onChange={(e) => setYieldForm((f) => ({ ...f, stage: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['RAW_INGREDIENT', 'PREPARATION', 'COOKING', 'BATCH', 'FINISHED_PRODUCT'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" step="0.1" value={yieldForm.input_qty} onChange={(e) => setYieldForm((f) => ({ ...f, input_qty: e.target.value }))} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Input" />
                <input type="number" step="0.1" value={yieldForm.actual_output_qty} onChange={(e) => setYieldForm((f) => ({ ...f, actual_output_qty: e.target.value }))} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Output" />
                <input type="number" step="0.1" value={yieldForm.standard_yield_pct} onChange={(e) => setYieldForm((f) => ({ ...f, standard_yield_pct: e.target.value }))} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Std %" />
              </div>
              <input value={yieldForm.notes} onChange={(e) => setYieldForm((f) => ({ ...f, notes: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Notes" />
              <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium">
                <Plus className="w-3.5 h-3.5" /> Log Yield Check
              </button>
            </form>
          </SectionCard>
          <SectionCard title="Yield Measurement Archive" className="lg:col-span-2">
            <DataTable
              rows={data?.yields ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'code', header: 'Code & Stage', render: (r: any) => <div><div className="font-mono text-xs">{r.measurement_code}</div><div className="text-[11px] text-slate-500">{r.stage}</div></div> },
                { key: 'qty', header: 'In → Actual (Exp)', render: (r: any) => <span className="font-mono text-xs">{r.input_qty} → {r.actual_output_qty} ({r.expected_output_qty}) {r.unit}</span> },
                { key: 'pct', header: 'Actual vs Std Yield', render: (r: any) => <StatusIndicator kind={r.actual_yield_pct >= r.standard_yield_pct - 2 ? 'success' : 'warning'} label={`${r.actual_yield_pct}% (Std ${r.standard_yield_pct}%)`} /> },
                { key: 'cost', header: 'Variance Cost', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.variance_cost_idr)}</span> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'insights' && (
        <SectionCard title="Waste Reduction & Yield Insights (Hypothesis → Confirmed Savings)">
          <DataTable
            rows={data?.insights ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'code', header: 'Code', render: (r: any) => <span className="font-mono text-xs">{r.insight_code}</span> },
              { key: 'title', header: 'Root Cause Hypothesis & Action', render: (r: any) => <div><div className="text-xs font-medium">{r.title}</div><div className="text-[11px] text-slate-500">{r.root_cause_hypothesis}</div></div> },
              { key: 'est', header: 'Est → Measured Savings', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.estimated_monthly_savings_idr)} → {r.measured_savings_idr ? formatIDR(r.measured_savings_idr) : '-'}</span> },
              { key: 'st', header: 'Evidence', render: (r: any) => <StatusIndicator kind={r.evidence_status === 'CONFIRMED' ? 'success' : 'warning'} label={r.evidence_status} /> },
              {
                key: 'act',
                header: 'Confirm',
                render: (r: any) => r.evidence_status === 'HYPOTHESIS' ? (
                  <button onClick={() => confirmInsight(r.id, r.estimated_monthly_savings_idr)} disabled={busy} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-emerald-300 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" /> Confirm
                  </button>
                ) : <span className="text-[11px] text-emerald-600">{r.confirmed_by}</span>,
              },
            ]}
          />
        </SectionCard>
      )}
    </div>
  );
}
