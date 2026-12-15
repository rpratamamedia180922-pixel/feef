import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { RefreshCw, Sparkles, UserCheck, Users } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'productivity' | 'recommendations' | 'skills' | 'allocations';

export function P1WorkforceView({ outlets, outletId, darkMode, onChanged }: Props) {
  const [tab, setTab] = useState<TabKey>('productivity');
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [recForm, setRecForm] = useState({
    outlet_id: String(outletId || outlets[0]?.id || 1),
    target_date: new Date().toISOString().slice(0, 10),
    shift_type: 'AFTERNOON',
    forecast_orders: '140',
  });

  const [allocForm, setAllocForm] = useState({
    outlet_id: String(outletId || outlets[0]?.id || 1),
    allocation_date: new Date().toISOString().slice(0, 10),
    shift_type: 'AFTERNOON',
    station_code: 'FRYING',
    employee_id: '',
    allocated_hours: '7.5',
  });

  useEffect(() => {
    if (outletId) {
      setRecForm((f) => ({ ...f, outlet_id: String(outletId) }));
      setAllocForm((f) => ({ ...f, outlet_id: String(outletId) }));
    }
  }, [outletId]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p1/workforce/overview${qs}`);
      setData(res);
      if (!allocForm.employee_id && res?.skills?.[0]?.employee_id) {
        setAllocForm((f) => ({ ...f, employee_id: String(res.skills[0].employee_id) }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load P1 Workforce Intelligence');
    }
  }, [outletId, allocForm.employee_id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerateRecs = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any[]>('/api/v1/p1/workforce/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: Number(recForm.outlet_id),
          target_date: recForm.target_date,
          shift_type: recForm.shift_type,
          forecast_orders: Number(recForm.forecast_orders),
        }),
      });
      setNotice(`Generated ${res.length} station staffing recommendations awaiting manager decision.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate staffing recommendations');
    } finally {
      setBusy(false);
    }
  };

  const decideRec = async (id: number, decision: 'APPROVED' | 'MODIFIED' | 'REJECTED', recommendedHc: number) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p1/workforce/recommendations/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          final_headcount: decision === 'MODIFIED' ? recommendedHc + 1 : recommendedHc,
          reason: `Manager decision (${decision}) from P1 Workforce hub`,
        }),
      });
      setNotice(`Staffing recommendation #${id} ${decision.toLowerCase()}. Original recommended headcount preserved.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p1/workforce/allocations', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: Number(allocForm.outlet_id),
          allocation_date: allocForm.allocation_date,
          shift_type: allocForm.shift_type,
          station_code: allocForm.station_code,
          employee_id: Number(allocForm.employee_id),
          allocated_hours: Number(allocForm.allocated_hours),
        }),
      });
      setNotice('Labor allocation saved and synchronized to HR shift schedule.');
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Allocation failed');
    } finally {
      setBusy(false);
    }
  };

  const k = data?.kpis;
  const prodChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Sales/Labor Hr (IDR)', 'Labor Cost %'], textStyle: { fontSize: 11 } },
    grid: { left: 56, right: 48, top: 28, bottom: 30 },
    xAxis: { type: 'category' as const, data: (data?.outletProductivity ?? []).map((o: any) => o.code) },
    yAxis: [{ type: 'value' as const }, { type: 'value' as const, max: 45 }],
    series: [
      { name: 'Sales/Labor Hr (IDR)', type: 'bar' as const, data: (data?.outletProductivity ?? []).map((o: any) => o.salesPerLaborHourIdr), itemStyle: { color: '#1d4ed8' } },
      { name: 'Labor Cost %', type: 'line' as const, yAxisIndex: 1, data: (data?.outletProductivity ?? []).map((o: any) => o.laborCostPct), itemStyle: { color: '#059669' } },
    ],
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M03 WORKFORCE INTELLIGENCE & LABOR PRODUCTIVITY"
        title="P1.3 · Workforce Intelligence, Skills & Staffing Control"
        subtitle="Extends HRIS shift assignments with demand-workload staffing recommendations, station certifications, and Sales/Labor Hour productivity."
        actions={
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatCard label="Avg Sales / Labor Hr" value={formatIDR(k?.avgSalesPerLaborHourIdr ?? 0, true)} tone="primary" />
        <StatCard label="Total Labor Hours" value={formatNum(k?.totalLaborHours ?? 0, 1)} />
        <StatCard label="Certified Skills" value={formatNum(k?.totalCertifiedSkills ?? 0)} tone="success" />
        <StatCard label="Pending Staffing Recs" value={formatNum(k?.pendingRecommendations ?? 0)} tone={(k?.pendingRecommendations ?? 0) > 0 ? 'warning' : 'default'} />
        <StatCard label="Approved Recs" value={formatNum(k?.approvedRecommendations ?? 0)} tone="success" />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['productivity', 'Outlet & Shift Labor Productivity'],
            ['recommendations', `AI Staffing Queue (${k?.pendingRecommendations ?? 0} Pending)`],
            ['skills', 'Employee Station Skills & Shift Templates'],
            ['allocations', 'Station Labor Allocations'],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'productivity' && (
        <div className="space-y-4">
          <SectionCard title="Sales per Labor Hour vs Labor Cost % by Outlet">
            <EChartBox option={prodChart} darkMode={darkMode} height={260} isEmpty={(data?.outletProductivity ?? []).length === 0} />
          </SectionCard>
          <SectionCard title="Outlet Labor Productivity KPIs">
            <DataTable
              rows={data?.outletProductivity ?? []}
              rowKey={(r) => r.outletId}
              columns={[
                { key: 'name', header: 'Outlet', render: (r: any) => <span className="text-xs font-medium">{r.code} · {r.name}</span> },
                { key: 'headcount', header: 'Crew', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.headcount}</span> },
                { key: 'hrs', header: 'Labor Hrs', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.laborHours}h (OT {r.overtimePct}%)</span> },
                { key: 'splh', header: 'Sales / LH', align: 'right', render: (r: any) => <span className="font-mono text-xs font-semibold">{formatIDR(r.salesPerLaborHourIdr)}</span> },
                { key: 'oplh', header: 'Orders / LH', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.ordersPerLaborHour}</span> },
                { key: 'lc', header: 'Labor Cost %', align: 'right', render: (r: any) => <StatusIndicator kind={r.laborCostPct <= 22 ? 'success' : 'warning'} label={formatPct(r.laborCostPct)} /> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'recommendations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Generate Station Staffing Plan" subtitle="Never auto-schedules; queues recommendation for manager decision">
            <form onSubmit={handleGenerateRecs} className="space-y-2.5 text-xs">
              <select value={recForm.outlet_id} onChange={(e) => setRecForm((f) => ({ ...f, outlet_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="date" value={recForm.target_date} onChange={(e) => setRecForm((f) => ({ ...f, target_date: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <select value={recForm.shift_type} onChange={(e) => setRecForm((f) => ({ ...f, shift_type: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="MORNING">MORNING</option>
                  <option value="AFTERNOON">AFTERNOON</option>
                  <option value="NIGHT">NIGHT</option>
                </select>
              </div>
              <input type="number" min="10" value={recForm.forecast_orders} onChange={(e) => setRecForm((f) => ({ ...f, forecast_orders: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Forecast Orders" />
              <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium">
                <Sparkles className="w-3.5 h-3.5" /> Compute Staffing Need
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Human Staffing Approval Queue" className="lg:col-span-2">
            <DataTable
              rows={data?.recommendations ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'station', header: 'Shift & Station', render: (r: any) => <div><div className="text-xs font-medium">{r.outlet_name} · {r.station_code}</div><div className="text-[11px] text-slate-500">{r.target_date} {r.shift_type} ({r.forecast_orders} orders)</div></div> },
                { key: 'hc', header: 'Rec vs Sched → Final', render: (r: any) => <span className="font-mono text-xs">{r.recommended_headcount} vs {r.scheduled_headcount} → {r.final_headcount ?? '-'}</span> },
                { key: 'status', header: 'Decision', render: (r: any) => <StatusIndicator kind={r.decision_status === 'APPROVED' || r.decision_status === 'MODIFIED' ? 'success' : r.decision_status === 'REJECTED' ? 'danger' : 'warning'} label={r.decision_status} /> },
                {
                  key: 'act',
                  header: 'Action',
                  render: (r: any) => r.decision_status === 'PENDING_REVIEW' ? (
                    <div className="flex gap-1">
                      <button onClick={() => decideRec(r.id, 'APPROVED', r.recommended_headcount)} disabled={busy} className="px-2 py-1 text-[11px] rounded bg-emerald-700 text-white">Approve</button>
                      <button onClick={() => decideRec(r.id, 'MODIFIED', r.recommended_headcount)} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-blue-300 text-blue-700">+1 Modify</button>
                      <button onClick={() => decideRec(r.id, 'REJECTED', r.recommended_headcount)} disabled={busy} className="px-2 py-1 text-[11px] rounded border border-red-300 text-red-700">Reject</button>
                    </div>
                  ) : <span className="text-[11px] text-slate-500">{r.decided_by}</span>,
                },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'skills' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Standard QSR Shift Templates">
            <div className="space-y-2 text-xs">
              {(data?.templates ?? []).map((t: any) => (
                <div key={t.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="font-semibold">{t.template_name} ({t.shift_type})</div>
                  <div className="font-mono text-[11px] text-slate-500">{t.start_time}–{t.end_time} · {t.standard_hours}h · Min {t.min_headcount} crew</div>
                </div>
              ))}
            </div>
          </SectionCard>
          <SectionCard title="Certified Employee Station Skills Matrix" className="lg:col-span-2">
            <DataTable
              rows={data?.skills ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'employee', header: 'Employee', render: (r: any) => <div><div className="text-xs font-medium">{r.employee_name}</div><div className="text-[11px] text-slate-500">{r.role_title} · {r.outlet_name}</div></div> },
                { key: 'station', header: 'Station', render: (r: any) => <span className="font-mono text-xs">{r.station_code}</span> },
                { key: 'level', header: 'Skill Level', align: 'right', render: (r: any) => <span className="font-mono text-xs">L{r.skill_level} ({r.max_hourly_units} u/hr)</span> },
                { key: 'cert', header: 'Certified', render: (r: any) => <StatusIndicator kind={r.certified ? 'success' : 'warning'} label={r.certified ? 'Certified' : 'Trainee'} /> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'allocations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Allocate Employee to Kitchen Station" subtitle="Syncs directly into HR shift_assignments table">
            <form onSubmit={handleCreateAllocation} className="space-y-2.5 text-xs">
              <select value={allocForm.outlet_id} onChange={(e) => setAllocForm((f) => ({ ...f, outlet_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
              </select>
              <select value={allocForm.employee_id} onChange={(e) => setAllocForm((f) => ({ ...f, employee_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {Array.from(new Map((data?.skills ?? []).map((s: any) => [s.employee_id, s])).values()).map((s: any) => (
                  <option key={s.employee_id} value={s.employee_id}>{s.employee_name} ({s.role_title})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={allocForm.station_code} onChange={(e) => setAllocForm((f) => ({ ...f, station_code: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['FRYING', 'GRILLING', 'BEVERAGE', 'ASSEMBLY', 'PACKING'].map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <select value={allocForm.shift_type} onChange={(e) => setAllocForm((f) => ({ ...f, shift_type: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="MORNING">MORNING</option>
                  <option value="AFTERNOON">AFTERNOON</option>
                  <option value="NIGHT">NIGHT</option>
                </select>
              </div>
              <button type="submit" disabled={busy || !allocForm.employee_id} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium">
                <UserCheck className="w-3.5 h-3.5" /> Assign Station & Sync HRIS
              </button>
            </form>
          </SectionCard>
          <SectionCard title="Active Station Labor Allocations" className="lg:col-span-2">
            <DataTable
              rows={data?.allocations ?? []}
              rowKey={(r) => r.id}
              columns={[
                { key: 'date', header: 'Date & Shift', render: (r: any) => <span className="font-mono text-xs">{r.allocation_date} · {r.shift_type}</span> },
                { key: 'station', header: 'Station', render: (r: any) => <span className="font-mono text-xs font-semibold">{r.station_code}</span> },
                { key: 'emp', header: 'Employee', render: (r: any) => <span className="text-xs">{r.employee_name} ({r.outlet_name})</span> },
                { key: 'hrs', header: 'Hours', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.allocated_hours}h</span> },
                { key: 'rate', header: 'Est. Cost', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.allocated_hours * r.hourly_rate_idr)}</span> },
              ]}
            />
          </SectionCard>
        </div>
      )}
    </div>
  );
}
