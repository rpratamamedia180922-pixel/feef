import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { ArrowRight, Play, RefreshCw, ShieldCheck } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'forecast' | 'ops_conversion' | 'approval_queue' | 'drift';

export function P1ForecastingView({ outlets, outletId, darkMode, onChanged }: Props) {
  const [tab, setTab] = useState<TabKey>('forecast');
  const [data, setData] = useState<any>(null);
  const [lastRunDetail, setLastRunDetail] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [runForm, setRunForm] = useState({
    outlet_id: String(outletId || ''),
    horizon: 'NEXT_7D',
    method: 'AUTO_SELECT',
  });

  useEffect(() => {
    setRunForm((f) => ({ ...f, outlet_id: outletId ? String(outletId) : '' }));
  }, [outletId]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p1/forecasting/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load AI Demand Forecasting');
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunForecast = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/forecasting/run', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: runForm.outlet_id ? Number(runForm.outlet_id) : null,
          horizon: runForm.horizon,
          method: runForm.method,
        }),
      });
      setLastRunDetail(res);
      setNotice(`Forecast ${res.runCode} executed (${res.chosenMethod}, WAPE=${res.metrics.wapePct}% vs Naive=${res.baselineComparison.naiveWapePct}%).`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to execute forecast');
    } finally {
      setBusy(false);
    }
  };

  const handleConvertToOps = async (runId?: number) => {
    setBusy(true);
    setError(null);
    try {
      const targetOutletId = Number(runForm.outlet_id || outletId || outlets[0]?.id || 1);
      const res = await apiFetch<any>('/api/v1/p1/forecasting/operational-plans', {
        method: 'POST',
        body: JSON.stringify({
          forecast_run_id: runId ?? lastRunDetail?.runId ?? data?.runs?.[0]?.id ?? null,
          outlet_id: targetOutletId,
          horizon_code: runForm.horizon,
        }),
      });
      setNotice(`Converted forecast into Operational Plan ${res.ops_plan_code} awaiting Human Approval.`);
      setTab('approval_queue');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to convert forecast to ops plan');
    } finally {
      setBusy(false);
    }
  };

  const handleDecidePlan = async (planId: number, decision: 'ACCEPT' | 'MODIFY' | 'REJECT' | 'SCHEDULE', createProdPlan: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/v1/p1/forecasting/operational-plans/${planId}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          create_production_plan: createProdPlan,
          notes: `Manager ${decision} decision via P1 Forecasting`,
        }),
      });
      setNotice(`Forecast Operational Plan ${res.ops_plan_code} decided (${res.decision_status})${res.linked_production_plan_id ? ` · Linked Production Plan #${res.linked_production_plan_id}` : ''}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision failed');
    } finally {
      setBusy(false);
    }
  };

  const latestResults: any[] = lastRunDetail?.predictions ?? data?.latestResults ?? [];
  const ciChartOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Point Forecast', 'Upper 95% CI', 'Lower 95% CI'], textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 28, bottom: 28 },
    xAxis: { type: 'category' as const, data: latestResults.map((p: any) => p.targetPeriod || p.target_period) },
    yAxis: { type: 'value' as const, name: 'Units' },
    series: [
      { name: 'Point Forecast', type: 'line' as const, smooth: true, data: latestResults.map((p: any) => p.pointForecast ?? p.point_forecast), itemStyle: { color: '#1d4ed8' } },
      { name: 'Upper 95% CI', type: 'line' as const, lineStyle: { type: 'dashed' as const }, data: latestResults.map((p: any) => p.upperCi ?? p.upper_ci), itemStyle: { color: '#64748b' } },
      { name: 'Lower 95% CI', type: 'line' as const, lineStyle: { type: 'dashed' as const }, data: latestResults.map((p: any) => p.lowerCi ?? p.lower_ci), itemStyle: { color: '#94a3b8' } },
    ],
  };

  const firstOpsPlan = data?.opsPlans?.[0];
  const parsedConversion = firstOpsPlan ? (() => { try { return JSON.parse(firstOpsPlan.conversion_payload_json || '{}'); } catch { return {}; } })() : {};

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M08 AI DEMAND FORECASTING & OPERATIONAL PLANNING"
        title="P1.8 · Multi-Horizon Demand Forecasting & Human Approval Queue"
        subtitle="Calibrated SMA/WMA/EMA/Seasonal/Linear Regression vs Naive Baseline. Never posts forecasts to accounting or auto-executes without human sign-off."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select value={runForm.horizon} onChange={(e) => setRunForm((f) => ({ ...f, horizon: e.target.value }))} className="px-2 py-1.5 rounded text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              {(data?.supportedHorizons ?? ['NEXT_HOUR', 'NEXT_SHIFT', 'NEXT_DAY', 'NEXT_7D', 'NEXT_14D', 'NEXT_30D', 'MONTHLY']).map((h: string) => <option key={h} value={h}>{h}</option>)}
            </select>
            <select value={runForm.method} onChange={(e) => setRunForm((f) => ({ ...f, method: e.target.value }))} className="px-2 py-1.5 rounded text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="AUTO_SELECT">AUTO_SELECT (Best WAPE)</option>
              {(data?.supportedMethods ?? ['SMA', 'WMA', 'EMA', 'SEASONAL', 'LINEAR_REGRESSION', 'BASELINE_NAIVE']).map((m: string) => <option key={m} value={m}>{m}</option>)}
            </select>
            <button onClick={handleRunForecast} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-blue-700 text-white hover:bg-blue-800">
              <Play className="w-3.5 h-3.5" /> Run Forecast
            </button>
            <button onClick={() => handleConvertToOps()} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-emerald-600 text-emerald-700 dark:text-emerald-400">
              <ArrowRight className="w-3.5 h-3.5" /> Convert to Ops Plan
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatCard label="Latest Method" value={lastRunDetail?.chosenMethod || data?.runs?.[0]?.method_type || 'N/A'} subtext={lastRunDetail?.horizon || data?.runs?.[0]?.entity_ref || ''} tone="primary" />
        <StatCard label="WAPE / Error" value={formatPct(lastRunDetail?.metrics?.wapePct ?? data?.runs?.[0]?.mape_pct ?? 0, 2)} subtext={`RMSE: ${lastRunDetail?.metrics?.rmse ?? data?.runs?.[0]?.rmse ?? 0}`} tone="success" />
        <StatCard label="Naive Improvement" value={lastRunDetail ? `${lastRunDetail.baselineComparison.improvementPts > 0 ? '+' : ''}${lastRunDetail.baselineComparison.improvementPts}%` : '-'} subtext={lastRunDetail ? `Naive WAPE ${lastRunDetail.baselineComparison.naiveWapePct}%` : 'Run forecast to benchmark'} />
        <StatCard label="Censored Stockouts" value={String(lastRunDetail?.censoredAdjustedCount ?? 0)} subtext="Adjusted historical outages" />
        <StatCard label="Pending Human Approvals" value={String((data?.opsPlans ?? []).filter((p: any) => p.decision_status === 'PENDING_APPROVAL').length)} tone="warning" />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['forecast', 'Forecast Curve & Baseline Comparison'],
            ['ops_conversion', 'Demand → Production & Net Replenishment'],
            ['approval_queue', `Human Approval Queue (${data?.opsPlans?.length ?? 0})`],
            ['drift', `Model Evaluations & Drift Registry (${data?.evaluations?.length ?? 0})`],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'forecast' && (
        <div className="space-y-4">
          <SectionCard title="Confidence Interval Demand Trajectory" subtitle={lastRunDetail?.explanation || data?.runs?.[0]?.explanation || 'Select horizon & run statistical demand forecast'}>
            <EChartBox option={ciChartOption} darkMode={darkMode} height={270} isEmpty={latestResults.length === 0} />
          </SectionCard>
          <SectionCard title="Recent Forecast Runs">
            <DataTable
              rows={data?.runs ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'code', header: 'Run Code', render: (r: any) => <span className="font-mono text-xs">{r.run_code}</span> },
                { key: 'method', header: 'Method & Horizon', render: (r: any) => <span className="text-xs font-medium">{r.method_type} · {r.entity_ref}</span> },
                { key: 'err', header: 'WAPE / MAE / RMSE', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.mape_pct}% / {r.mae} / {r.rmse}</span> },
                { key: 'st', header: 'Drift Status', render: (r: any) => <StatusIndicator kind={r.status === 'COMPLETED' ? 'success' : 'warning'} label={r.status} /> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'ops_conversion' && (
        <div className="space-y-4">
          <SectionCard title="Net Ingredient Replenishment Calculation" subtitle={firstOpsPlan ? `Plan ${firstOpsPlan.ops_plan_code}: accounts for usable non-expired stock, open POs & safety stock.` : 'Click Convert to Ops Plan above to generate replenishment lines.'}>
            <DataTable
              rows={parsedConversion?.replenishmentPlan ?? []}
              rowKey={(r, i) => `${r.ingredient_id}-${i}`}
              columns={[
                { key: 'code', header: 'Ingredient', render: (r: any) => <span className="text-xs font-medium">{r.code} · {r.name}</span> },
                { key: 'gross', header: 'Gross BOM Need', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.gross_required_qty} {r.unit}</span> },
                { key: 'stk', header: 'Usable Stock', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.usable_stock_qty}</span> },
                { key: 'po', header: 'Open POs', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.open_po_qty}</span> },
                { key: 'net', header: 'Net Order Qty', align: 'right', render: (r: any) => <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">{r.net_order_qty} {r.unit}</span> },
                { key: 'cost', header: 'Est. PO Cost', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.est_cost_idr)}</span> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'approval_queue' && (
        <SectionCard title="Human Manager Decision Queue (ACCEPT / MODIFY / REJECT / SCHEDULE)" subtitle="Preserves original AI recommendation alongside final approved quantities.">
          <DataTable
            rows={data?.opsPlans ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'code', header: 'Ops Plan', render: (r: any) => <div><div className="font-mono text-xs">{r.ops_plan_code}</div><div className="text-[11px] text-slate-500">{r.outlet_name} · {r.horizon_code}</div></div> },
              { key: 'qty', header: 'Demand → Prod / Labor / PO', render: (r: any) => <span className="font-mono text-xs">{r.predicted_demand_units}u → {r.recommended_prod_qty} prod · {r.recommended_labor_hours} LH · {formatIDR(r.net_replenishment_cost_idr, true)}</span> },
              { key: 'st', header: 'Decision', render: (r: any) => <StatusIndicator kind={['ACCEPT', 'SCHEDULE', 'MODIFY'].includes(r.decision_status) ? 'success' : r.decision_status === 'REJECT' ? 'danger' : 'warning'} label={r.decision_status} /> },
              {
                key: 'act',
                header: 'Manager Action',
                render: (r: any) => r.decision_status === 'PENDING_APPROVAL' ? (
                  <div className="flex flex-wrap gap-1">
                    <button onClick={() => handleDecidePlan(r.id, 'SCHEDULE', true)} disabled={busy} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-emerald-700 text-white"><ShieldCheck className="w-3 h-3" /> Schedule Prod</button>
                    <button onClick={() => handleDecidePlan(r.id, 'ACCEPT', false)} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-blue-300 text-blue-700">Accept</button>
                    <button onClick={() => handleDecidePlan(r.id, 'REJECT', false)} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-red-300 text-red-700">Reject</button>
                  </div>
                ) : <span className="text-[11px] text-slate-500">{r.decided_by}{r.linked_production_plan_id ? ` · Plan #${r.linked_production_plan_id}` : ''}</span>,
              },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'drift' && (
        <SectionCard title="Model Accuracy & Drift Monitoring Registry">
          <DataTable
            rows={data?.evaluations ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'model', header: 'Model', render: (r: any) => <span className="font-mono text-xs">{r.model_code} ({r.target_domain})</span> },
              { key: 'win', header: 'Horizon', render: (r: any) => <span className="text-xs">{r.evaluation_window} (n={r.sample_count})</span> },
              { key: 'wape', header: 'WAPE % / Bias %', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.mape_pct}% / {r.bias_pct}%</span> },
              { key: 'drift', header: 'Drift', render: (r: any) => <StatusIndicator kind={r.drift_status === 'COMPLETED' ? 'success' : 'warning'} label={r.drift_status} /> },
            ]}
          />
        </SectionCard>
      )}
    </div>
  );
}
