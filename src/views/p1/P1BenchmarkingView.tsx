import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Award, Plus, RefreshCw, Save } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'scorecard' | 'weights' | 'plans';

export function P1BenchmarkingView({ outlets, darkMode }: Props) {
  const [tab, setTab] = useState<TabKey>('scorecard');
  const [peerGroupCode, setPeerGroupCode] = useState('');
  const [data, setData] = useState<any>(null);
  const [weightsDraft, setWeightsDraft] = useState<Array<{ metric_key: string; metric_label: string; weight_pct: number }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [planForm, setPlanForm] = useState({
    outlet_id: String(outlets[0]?.id || 1),
    weak_kpi_code: 'KPI-WST-001',
    initiative_title: '',
    target_gap_desc: 'Close waste % gap vs top-quartile peer group',
    action_steps: 'Daily prep yield audit and fryer portion check',
    owner_name: 'Outlet Manager',
    baseline_value: '2.8',
    target_value: '1.5',
    due_date: '2027-01-15',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = peerGroupCode ? `?peerGroupCode=${peerGroupCode}` : '';
      const res = await apiFetch<any>(`/api/v1/p1/benchmarking/overview${qs}`);
      setData(res);
      setWeightsDraft((res?.weights ?? []).map((w: any) => ({ metric_key: w.metric_key, metric_label: w.metric_label, weight_pct: w.weight_pct })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Benchmarking overview');
    }
  }, [peerGroupCode]);

  useEffect(() => {
    load();
  }, [load]);

  const weightSum = weightsDraft.reduce((s, w) => s + Number(w.weight_pct || 0), 0);

  const saveWeights = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p1/benchmarking/weights', {
        method: 'PUT',
        body: JSON.stringify({ weights: weightsDraft }),
      });
      setNotice('Composite benchmark weights saved (total = 100%) and rankings recomputed.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update weights');
    } finally {
      setBusy(false);
    }
  };

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/benchmarking/improvement-plans', {
        method: 'POST',
        body: JSON.stringify({
          ...planForm,
          outlet_id: Number(planForm.outlet_id),
          baseline_value: Number(planForm.baseline_value),
          target_value: Number(planForm.target_value),
        }),
      });
      setNotice(`Created Outlet Improvement Plan ${res.plan_code}.`);
      setPlanForm((p) => ({ ...p, initiative_title: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create plan');
    } finally {
      setBusy(false);
    }
  };

  const cs = data?.companySummary;
  const scorecard: any[] = data?.scorecard ?? [];
  const chartOpt = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Composite Score', 'Fulfillment %', 'Food Cost %'], textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 32, bottom: 28 },
    xAxis: { type: 'category' as const, data: scorecard.map((s) => s.code) },
    yAxis: { type: 'value' as const, max: 100 },
    series: [
      { name: 'Composite Score', type: 'bar' as const, data: scorecard.map((s) => s.compositeScore), itemStyle: { color: '#1d4ed8' } },
      { name: 'Fulfillment %', type: 'line' as const, data: scorecard.map((s) => s.fulfillmentRatePct), itemStyle: { color: '#059669' } },
      { name: 'Food Cost %', type: 'line' as const, data: scorecard.map((s) => s.foodCostPct), itemStyle: { color: '#d97706' } },
    ],
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M07 MULTI-OUTLET PERFORMANCE & BENCHMARKING"
        title="P1.7 · Multi-Outlet Scorecard, Peer Groups & Improvement Plans"
        subtitle="Normalized cross-outlet comparison using configurable composite score weights (enforced 100% total) and peer cohort filters."
        actions={
          <div className="flex items-center gap-2">
            <select value={peerGroupCode} onChange={(e) => setPeerGroupCode(e.target.value)} className="px-2.5 py-1.5 rounded-md text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="">All Outlets (Enterprise Peer Set)</option>
              {(data?.peerGroups ?? []).map((g: any) => <option key={g.group_code} value={g.group_code}>{g.group_name}</option>)}
            </select>
            <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="Outlets Ranked" value={String(cs?.outletCount ?? 0)} tone="primary" />
        <StatCard label="Company Avg Score" value={`${cs?.companyAvgScore ?? 0} / 100`} subtext={`Avg Food Cost ${formatPct(cs?.companyAvgFoodCostPct ?? 0)}`} />
        <StatCard label="Top Performer (#1)" value={cs?.topPerformer ? `${cs.topPerformer.code} (${cs.topPerformer.compositeScore})` : '-'} subtext={cs?.topPerformer?.name} tone="success" />
        <StatCard label="Focus Outlet (Lowest)" value={cs?.bottomPerformer ? `${cs.bottomPerformer.code} (${cs.bottomPerformer.compositeScore})` : '-'} subtext={cs?.bottomPerformer?.name} tone="warning" />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['scorecard', 'Outlet Ranking Scorecard'],
            ['weights', 'Configurable Score Weights (100%)'],
            ['plans', `Improvement Plans (${data?.improvementPlans?.length ?? 0})`],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'scorecard' && (
        <div className="space-y-4">
          <SectionCard title="Outlet Composite Score & Efficiency Comparison">
            <EChartBox option={chartOpt} darkMode={darkMode} height={260} isEmpty={scorecard.length === 0} />
          </SectionCard>
          <SectionCard title="Normalized Outlet Scorecard">
            <DataTable
              rows={scorecard}
              rowKey={(r) => r.outletId}
              columns={[
                { key: 'rank', header: 'Rank', render: (r: any) => <span className="font-mono text-xs font-bold flex items-center gap-1">{r.rank === 1 && <Award className="w-3.5 h-3.5 text-amber-500" />}#{r.rank}</span> },
                { key: 'name', header: 'Outlet & Region', render: (r: any) => <div><div className="text-xs font-medium">{r.code} · {r.name}</div><div className="text-[11px] text-slate-500">{r.region} · {r.city}</div></div> },
                { key: 'score', header: 'Composite Score', align: 'right', render: (r: any) => <StatusIndicator kind={r.compositeScore >= 75 ? 'success' : r.compositeScore >= 55 ? 'info' : 'warning'} label={`${r.compositeScore} / 100`} /> },
                { key: 'fc', header: 'Food Cost %', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatPct(r.foodCostPct)}</span> },
                { key: 'lc', header: 'Labor Cost %', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatPct(r.laborCostPct)}</span> },
                { key: 'ful', header: 'Fulfillment SLA', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatPct(r.fulfillmentRatePct)}</span> },
                { key: 'sqm', header: 'Sales / Sqm', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.salesPerSqmIdr)}</span> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'weights' && (
        <SectionCard
          title="Configurable Benchmark Composite Scoring Matrix"
          subtitle="Total weight across all 7 normalized metrics must equal exactly 100%."
          headerRight={
            <button onClick={saveWeights} disabled={busy || Math.abs(weightSum - 100) > 0.01} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-blue-700 text-white disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> Save Weights ({weightSum.toFixed(0)}%)
            </button>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {weightsDraft.map((w, idx) => (
              <div key={w.metric_key} className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-medium">{w.metric_label}</div>
                <div className="font-mono text-[11px] text-slate-500">{w.metric_key}</div>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={w.weight_pct}
                  onChange={(e) => {
                    const next = [...weightsDraft];
                    next[idx] = { ...next[idx], weight_pct: Number(e.target.value) };
                    setWeightsDraft(next);
                  }}
                  className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Launch Outlet Improvement Plan">
            <form onSubmit={createPlan} className="space-y-2.5 text-xs">
              <select value={planForm.outlet_id} onChange={(e) => setPlanForm((p) => ({ ...p, outlet_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
              </select>
              <input required placeholder="Initiative Title" value={planForm.initiative_title} onChange={(e) => setPlanForm((p) => ({ ...p, initiative_title: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input placeholder="Target Gap" value={planForm.target_gap_desc} onChange={(e) => setPlanForm((p) => ({ ...p, target_gap_desc: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.1" value={planForm.baseline_value} onChange={(e) => setPlanForm((p) => ({ ...p, baseline_value: e.target.value }))} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Baseline" />
                <input type="number" step="0.1" value={planForm.target_value} onChange={(e) => setPlanForm((p) => ({ ...p, target_value: e.target.value }))} className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Target" />
              </div>
              <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium">
                <Plus className="w-3.5 h-3.5" /> Create Improvement Plan
              </button>
            </form>
          </SectionCard>
          <SectionCard title="Tracked Outlet Improvement Initiatives" className="lg:col-span-2">
            <DataTable
              rows={data?.improvementPlans ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'code', header: 'Code', render: (r: any) => <span className="font-mono text-xs">{r.plan_code}</span> },
                { key: 'title', header: 'Outlet & Initiative', render: (r: any) => <div><div className="text-xs font-medium">{r.outlet_name}: {r.initiative_title}</div><div className="text-[11px] text-slate-500">{r.action_steps}</div></div> },
                { key: 'val', header: 'Base → Cur → Target', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.baseline_value} → {r.current_value} → {r.target_value}</span> },
                { key: 'st', header: 'Status', render: (r: any) => <StatusIndicator kind={r.status === 'COMPLETED' ? 'success' : 'info'} label={r.status} /> },
              ]}
            />
          </SectionCard>
        </div>
      )}
    </div>
  );
}
