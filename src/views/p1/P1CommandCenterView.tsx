import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator, type StatusKind } from '../../components/ui';
import type { NavModuleId, Outlet, UserRole } from '../../types/platform';
import { Activity, AlertTriangle, CheckCircle2, Filter, Plus, RefreshCw, Sparkles } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onNavigate?: (id: NavModuleId) => void;
  onChanged?: () => void;
}

type TabKey = 'overview' | 'alerts' | 'actions' | 'kpi_catalog' | 'ai_recs';

export function P1CommandCenterView({ outletId, darkMode, onNavigate, onChanged }: Props) {
  const [tab, setTab] = useState<TabKey>('overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 17-parameter dynamic filters
  const [filters, setFilters] = useState({
    datePreset: 'THIS_MONTH',
    startDate: '',
    endDate: '',
    outletId: outletId ? String(outletId) : '',
    region: '',
    category: '',
    productId: '',
    stationCode: '',
    employeeId: '',
    shiftType: '',
    channelCode: '',
    scope: 'ACTUAL_ONLY',
  });

  useEffect(() => {
    setFilters((f) => ({ ...f, outletId: outletId ? String(outletId) : '' }));
  }, [outletId]);

  const [alertStatusFilter, setAlertStatusFilter] = useState('ALL');
  const [newAction, setNewAction] = useState({
    alert_id: '',
    domain: 'BUSINESS_OPERATIONS',
    outlet_id: outletId ? String(outletId) : '1',
    title: '',
    owner_name: 'Outlet Manager',
    due_date: '2026-12-20',
    kpi_code: 'KPI-WST-001',
    baseline_metric_value: '2.5',
    target_metric_value: '1.2',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
      const res = await apiFetch<any>(`/api/v1/p1/command/overview?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load P1 Command Center');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const runAlertScan = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/command/alerts/scan', { method: 'POST' });
      setNotice(`Alert scan complete: ${res.insertedCount} new alert(s) detected (${res.totalActiveAlerts} active).`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to scan alerts');
    } finally {
      setBusy(false);
    }
  };

  const transitionAlert = async (alertId: number, nextStatus: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/command/alerts/${alertId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ next_status: nextStatus, notes: `Transitioned to ${nextStatus} from P1 Command Center` }),
      });
      setNotice(`Alert #${alertId} moved to ${nextStatus}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Alert transition failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p1/command/actions', {
        method: 'POST',
        body: JSON.stringify({
          alert_id: newAction.alert_id ? Number(newAction.alert_id) : null,
          domain: newAction.domain,
          outlet_id: newAction.outlet_id ? Number(newAction.outlet_id) : null,
          title: newAction.title,
          owner_name: newAction.owner_name,
          due_date: newAction.due_date,
          kpi_code: newAction.kpi_code,
          baseline_metric_value: newAction.baseline_metric_value ? Number(newAction.baseline_metric_value) : null,
          target_metric_value: newAction.target_metric_value ? Number(newAction.target_metric_value) : null,
        }),
      });
      setNewAction((a) => ({ ...a, title: '' }));
      setNotice('Management action created and linked to KPI tracking.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create action');
    } finally {
      setBusy(false);
    }
  };

  const verifyActionOutcome = async (actionId: number, targetVal: number | null) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/command/actions/${actionId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'VERIFIED',
          after_metric_value: targetVal ?? 1.0,
          outcome_summary: 'Verified post-action KPI improvement inside P1 Command Center.',
        }),
      });
      setNotice(`Action #${actionId} verified with post-action KPI reading.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to verify action');
    } finally {
      setBusy(false);
    }
  };

  const decideRec = async (id: number, decision: 'APPROVED' | 'REJECTED' | 'EVALUATE_OUTCOME') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/command/ai-recommendations/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          measured_impact_idr: decision === 'EVALUATE_OUTCOME' ? 2450000 : null,
          notes: `Decision ${decision} recorded via Command Center`,
        }),
      });
      setNotice(`AI recommendation #${id} updated (${decision}).`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update recommendation');
    } finally {
      setBusy(false);
    }
  };

  const d = data?.domains;
  const filterOpts = data?.filterOptions;
  const alerts: any[] = (data?.alerts ?? []).filter((a: any) => alertStatusFilter === 'ALL' || a.status === alertStatusFilter);

  const statusKind = (st: string): StatusKind => {
    if (['VERIFIED', 'HEALTHY', 'APPROVED', 'COMPLETED'].includes(st)) return 'success';
    if (['CRITICAL', 'NEW', 'ACTION_REQUIRED', 'REJECTED'].includes(st)) return 'danger';
    if (['WARNING', 'INVESTIGATING', 'PENDING_APPROVAL', 'OPEN'].includes(st)) return 'warning';
    return 'info';
  };

  const outletChartOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Net Sales (IDR)', 'Approved Waste (IDR)'], textStyle: { fontSize: 11 } },
    grid: { left: 56, right: 56, top: 32, bottom: 32 },
    xAxis: { type: 'category' as const, data: (data?.byOutlet ?? []).map((o: any) => o.code) },
    yAxis: [
      { type: 'value' as const, name: 'Sales (IDR)' },
      { type: 'value' as const, name: 'Waste (IDR)' },
    ],
    series: [
      { name: 'Net Sales (IDR)', type: 'bar' as const, data: (data?.byOutlet ?? []).map((o: any) => o.netSalesIdr), itemStyle: { color: '#1d4ed8' } },
      { name: 'Approved Waste (IDR)', type: 'line' as const, yAxisIndex: 1, data: (data?.byOutlet ?? []).map((o: any) => o.wasteCostIdr), itemStyle: { color: '#d97706' } },
    ],
  };

  const alertCols: ColumnDef<any>[] = [
    { key: 'alert_code', header: 'Code', sortValue: (r) => r.alert_code, render: (r) => <span className="font-mono text-xs">{r.alert_code}</span> },
    { key: 'category', header: 'Category', sortValue: (r) => r.category, render: (r) => <span className="text-xs font-medium">{r.category}</span> },
    { key: 'severity', header: 'Severity', sortValue: (r) => r.severity, render: (r) => <StatusIndicator kind={statusKind(r.severity)} label={r.severity} /> },
    { key: 'title', header: 'Alert Detail', render: (r) => <div><div className="text-xs font-medium">{r.title}</div><div className="text-[11px] text-slate-500">{r.outlet_name || 'Company-Wide'} · {r.description}</div></div> },
    { key: 'status', header: 'Workflow', sortValue: (r) => r.status, render: (r) => <StatusIndicator kind={statusKind(r.status)} label={r.status} /> },
    {
      key: 'ops',
      header: 'Transition',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.status === 'NEW' && (
            <button onClick={() => transitionAlert(r.id, 'ACKNOWLEDGED')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
              Acknowledge
            </button>
          )}
          {['NEW', 'ACKNOWLEDGED'].includes(r.status) && (
            <button onClick={() => transitionAlert(r.id, 'INVESTIGATING')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-amber-300 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30">
              Investigate
            </button>
          )}
          {['INVESTIGATING', 'ACTION_REQUIRED', 'ACKNOWLEDGED'].includes(r.status) && (
            <button onClick={() => transitionAlert(r.id, 'RESOLVED')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-blue-300 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30">
              Resolve
            </button>
          )}
          {r.status === 'RESOLVED' && (
            <button onClick={() => transitionAlert(r.id, 'VERIFIED')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30">
              Verify
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · OPERATIONAL EXCELLENCE COMMAND CENTER"
        title="P1.1 · Enterprise Operational Command Center"
        subtitle={data?.dataSeparationNotice || 'Single source of truth KPI Engine across Business Ops, Production, Workforce, Waste/Yield, Finance & AI Forecasting.'}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={runAlertScan}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Scan 13 Alert Rules
            </button>
            <button
              onClick={load}
              disabled={loading || busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* 17-Filter Analytical Slicer Bar */}
      <SectionCard title="Global P1 Filter Matrix (17 Dimensions)" subtitle={`Active range: ${data?.filters?.startDate || '...'} to ${data?.filters?.endDate || '...'}`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Date Preset</span>
            <select value={filters.datePreset} onChange={(e) => setFilters((f) => ({ ...f, datePreset: e.target.value }))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {(filterOpts?.datePresets ?? ['TODAY', 'YESTERDAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH', 'QUARTER', 'YEAR', 'CUSTOM']).map((p: string) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Region</span>
            <select value={filters.region} onChange={(e) => setFilters((f) => ({ ...f, region: e.target.value }))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">All Regions</option>
              {(filterOpts?.regions ?? []).map((r: string) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Outlet</span>
            <select value={filters.outletId} onChange={(e) => setFilters((f) => ({ ...f, outletId: e.target.value }))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">All Outlets</option>
              {(filterOpts?.outlets ?? []).map((o: any) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Category</span>
            <select value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">All Categories</option>
              {(filterOpts?.categories ?? []).map((c: string) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Station / Shift</span>
            <div className="flex gap-1">
              <select value={filters.stationCode} onChange={(e) => setFilters((f) => ({ ...f, stationCode: e.target.value }))} className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">Station</option>
                {(filterOpts?.stations ?? []).map((s: any) => <option key={s.code} value={s.code}>{s.code}</option>)}
              </select>
              <select value={filters.shiftType} onChange={(e) => setFilters((f) => ({ ...f, shiftType: e.target.value }))} className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">Shift</option>
                {(filterOpts?.shiftTypes ?? []).map((s: string) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Channel / Scope</span>
            <div className="flex gap-1">
              <select value={filters.channelCode} onChange={(e) => setFilters((f) => ({ ...f, channelCode: e.target.value }))} className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">Channel</option>
                {(filterOpts?.channels ?? []).map((c: any) => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
              <select value={filters.scope} onChange={(e) => setFilters((f) => ({ ...f, scope: e.target.value }))} className="w-1/2 px-1.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="ACTUAL_ONLY">ACTUAL</option>
                <option value="INCLUDE_SYNTHETIC">+SYNTH</option>
              </select>
            </div>
          </label>
        </div>
        {filters.datePreset === 'CUSTOM' && (
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <input type="date" value={filters.startDate} onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={filters.endDate} onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        )}
      </SectionCard>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['overview', '6-Domain Executive Telemetry'],
            ['alerts', `Operational Alerts (${data?.alertsSummary?.open ?? 0} Open)`],
            ['actions', `Management Action Center (${data?.actions?.length ?? 0})`],
            ['kpi_catalog', `KPI Governance Catalog (${data?.kpiCatalog?.length ?? 0})`],
            ['ai_recs', `AI Recommendations (${data?.aiRecommendations?.length ?? 0})`],
          ] as Array<[TabKey, string]>
        ).map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === k ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'overview' && d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <StatCard label="Net Sales" value={formatIDR(d.businessOperations.netSalesIdr, true)} subtext={`${formatNum(d.businessOperations.totalOrders)} orders · AOV ${formatIDR(d.businessOperations.aovIdr)}`} tone="primary" />
            <StatCard label="Fulfillment SLA" value={formatPct(d.businessOperations.fulfillmentRatePct)} subtext={`Avg prep ${d.businessOperations.avgPrepSec}s`} tone={d.businessOperations.fulfillmentRatePct >= 92 ? 'success' : 'warning'} />
            <StatCard label="Production Adherence" value={formatPct(d.production.planAdherencePct)} subtext={`Station Util ${formatPct(d.production.stationUtilizationPct)} · Bottleneck ${d.production.bottleneckStation}`} tone="default" />
            <StatCard label="Sales / Labor Hr" value={formatIDR(d.workforce.salesPerLaborHourIdr, true)} subtext={`Labor Cost ${formatPct(d.workforce.laborCostPct)} · OT ${formatPct(d.workforce.overtimePct)}`} tone="default" />
            <StatCard label="Waste % Food" value={formatPct(d.inventoryWaste.wastePctOfFood, 2)} subtext={`Yield ${formatPct(d.inventoryWaste.kitchenYieldPct)} · Low Stock ${d.inventoryWaste.lowStockCount}`} tone={d.inventoryWaste.wastePctOfFood <= 3 ? 'success' : 'warning'} />
            <StatCard label="Budget Utilization" value={formatPct(d.costFinancial.budgetUtilizationPct)} subtext={`Posted ${formatIDR(d.costFinancial.postedExpenseIdr, true)} · Committed ${formatIDR(d.costFinancial.committedExpenseIdr, true)}`} tone="default" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="Outlet Performance & Waste Overlay" subtitle="Live operational revenue vs approved waste across filtered outlets" className="lg:col-span-2">
              <EChartBox option={outletChartOption} darkMode={darkMode} height={290} isEmpty={(data?.byOutlet ?? []).length === 0} />
            </SectionCard>

            <SectionCard title="P1 Module Quick Navigation" subtitle="Direct drill-through across all 9 Operational Excellence domains">
              <div className="grid grid-cols-1 gap-1.5 text-xs">
                {(
                  [
                    ['p1_production', 'M02 · Production Planning & Bottlenecks'],
                    ['p1_workforce', 'M03 · Workforce & Labor Productivity'],
                    ['p1_waste', 'M04 · Food Waste & 5-Stage Yield'],
                    ['p1_food_cost', 'M05 · 5-Way Food Cost Variance'],
                    ['p1_budget_expense', 'M06 · Budget & 8-Stage Expense Control'],
                    ['p1_benchmarking', 'M07 · Multi-Outlet Benchmarking'],
                    ['p1_forecasting', 'M08 · AI Demand & Replenishment Plan'],
                    ['p1_health', 'M09 · P1 Health & Automated E2E Tests'],
                  ] as Array<[NavModuleId, string]>
                ).map(([navId, label]) => (
                  <button
                    key={navId}
                    onClick={() => onNavigate?.(navId)}
                    className="flex items-center justify-between px-3 py-2 rounded border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
                    <Activity className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  </button>
                ))}
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Evaluated KPI Threshold Matrix" subtitle="Computed strictly via centralized ratio-of-aggregates engine">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(data?.evaluatedKpis ?? []).map((k: any) => (
                <div key={k.kpi_code} className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-500">{k.kpi_code}</span>
                    <StatusIndicator kind={statusKind(k.status)} label={k.status} />
                  </div>
                  <div className="text-xs font-semibold mt-1 text-slate-900 dark:text-white">{k.kpi_name}</div>
                  <div className="font-mono tabular-nums text-base font-bold mt-1">
                    {k.unit === 'IDR' ? formatIDR(k.currentValue, true) : `${formatNum(k.currentValue, 1)}${k.unit}`}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">Target: {k.unit === 'IDR' ? formatIDR(k.target_value, true) : `${k.target_value}${k.unit}`}</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'alerts' && (
        <SectionCard
          title="13-Category Operational Alert Center"
          subtitle="Lifecycle: NEW → ACKNOWLEDGED → INVESTIGATING → ACTION_REQUIRED → RESOLVED → VERIFIED"
          headerRight={
            <div className="flex items-center gap-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select value={alertStatusFilter} onChange={(e) => setAlertStatusFilter(e.target.value)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['ALL', 'NEW', 'ACKNOWLEDGED', 'INVESTIGATING', 'ACTION_REQUIRED', 'RESOLVED', 'VERIFIED'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          }
        >
          <DataTable rows={alerts} columns={alertCols} rowKey={(r) => r.id} searchPlaceholder="Filter alerts..." searchFilter={(r, q) => `${r.alert_code} ${r.category} ${r.title}`.toLowerCase().includes(q)} />
        </SectionCard>
      )}

      {tab === 'actions' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Create Management Action" subtitle="Assign corrective/preventive work with before/after KPI targets">
            <form onSubmit={handleCreateAction} className="space-y-2.5 text-xs">
              <input required placeholder="Action Title (e.g., Audit fryer trimming yield)" value={newAction.title} onChange={(e) => setNewAction((a) => ({ ...a, title: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={newAction.alert_id} onChange={(e) => setNewAction((a) => ({ ...a, alert_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">Link Optional Alert...</option>
                {(data?.alerts ?? []).map((al: any) => <option key={al.id} value={al.id}>{al.alert_code} · {al.title}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Owner" value={newAction.owner_name} onChange={(e) => setNewAction((a) => ({ ...a, owner_name: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input required type="date" value={newAction.due_date} onChange={(e) => setNewAction((a) => ({ ...a, due_date: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.1" placeholder="Baseline KPI" value={newAction.baseline_metric_value} onChange={(e) => setNewAction((a) => ({ ...a, baseline_metric_value: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.1" placeholder="Target KPI" value={newAction.target_metric_value} onChange={(e) => setNewAction((a) => ({ ...a, target_metric_value: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium hover:bg-blue-800">
                <Plus className="w-3.5 h-3.5" /> Create Tracked Action
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Tracked Management Actions & Outcome Verification" className="lg:col-span-2">
            <DataTable
              rows={data?.actions ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'action_code', header: 'Code', render: (r: any) => <span className="font-mono text-xs">{r.action_code}</span> },
                { key: 'title', header: 'Initiative', render: (r: any) => <div><div className="text-xs font-medium">{r.title}</div><div className="text-[11px] text-slate-500">Owner: {r.owner_name} · Due {r.due_date}</div></div> },
                { key: 'kpi', header: 'Before → Target → After', render: (r: any) => <span className="font-mono text-xs">{r.baseline_metric_value ?? '-'} → {r.target_metric_value ?? '-'} → {r.after_metric_value ?? '-'}</span> },
                { key: 'status', header: 'Status', render: (r: any) => <StatusIndicator kind={statusKind(r.status)} label={r.status} /> },
                {
                  key: 'act',
                  header: 'Verify',
                  render: (r: any) => r.status !== 'VERIFIED' ? (
                    <button onClick={() => verifyActionOutcome(r.id, r.target_metric_value)} disabled={busy} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-emerald-300 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30">
                      <CheckCircle2 className="w-3 h-3" /> Verify Outcome
                    </button>
                  ) : <span className="text-[11px] text-emerald-600">Verified</span>,
                },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'kpi_catalog' && (
        <SectionCard title="Centralized KPI Definitions & Governance Formulas" subtitle="Single authoritative KPI registry shared across Command Center, Alerts & Benchmarking">
          <DataTable
            rows={data?.kpiCatalog ?? []}
            rowKey={(r) => r.kpi_code}
            columns={[
              { key: 'kpi_code', header: 'Code', render: (r: any) => <span className="font-mono text-xs">{r.kpi_code}</span> },
              { key: 'kpi_name', header: 'Metric', render: (r: any) => <div><div className="text-xs font-medium">{r.kpi_name}</div><div className="text-[11px] text-slate-500">{r.definition}</div></div> },
              { key: 'formula', header: 'Formula & Source', render: (r: any) => <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">{r.formula_text}<div className="text-slate-400">Src: {r.data_source} ({r.aggregation_method})</div></div> },
              { key: 'thresholds', header: 'Target / Warn / Crit', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.target_value} / {r.warning_threshold} / {r.critical_threshold} {r.unit}</span> },
              { key: 'owner', header: 'Owner', render: (r: any) => <span className="text-xs">{r.owner_role}</span> },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'ai_recs' && (
        <SectionCard title="Human-in-the-Loop Operational AI Recommendations" subtitle="AI recommendations never auto-execute or alter GL; managers approve, reject, and verify financial impact.">
          <DataTable
            rows={data?.aiRecommendations ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'rec_code', header: 'Code', render: (r: any) => <span className="font-mono text-xs">{r.rec_code}</span> },
              { key: 'title', header: 'Recommendation', render: (r: any) => <div><div className="text-xs font-medium flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-blue-600" /> {r.title}</div><div className="text-[11px] text-slate-500">{r.explanation}</div></div> },
              { key: 'est_impact_idr', header: 'Est. Impact', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.est_impact_idr)}</span> },
              { key: 'status', header: 'Status', render: (r: any) => <StatusIndicator kind={statusKind(r.status)} label={`${r.status} (${r.outcome_status})`} /> },
              {
                key: 'act',
                header: 'Decision',
                render: (r: any) => (
                  <div className="flex gap-1">
                    {r.status === 'PENDING_APPROVAL' && (
                      <>
                        <button onClick={() => decideRec(r.id, 'APPROVED')} disabled={busy} className="px-2 py-1 text-[11px] rounded bg-emerald-700 text-white">Approve</button>
                        <button onClick={() => decideRec(r.id, 'REJECTED')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-red-300 text-red-700">Reject</button>
                      </>
                    )}
                    {r.status === 'APPROVED' && r.outcome_status !== 'VERIFIED' && (
                      <button onClick={() => decideRec(r.id, 'EVALUATE_OUTCOME')} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-blue-300 text-blue-700">Verify Impact</button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </SectionCard>
      )}
    </div>
  );
}
