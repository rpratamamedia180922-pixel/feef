import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import { CheckCircle2, ClipboardCheck, Plus, Rocket } from 'lucide-react';

interface OpeningTaskRow {
  id: number;
  task_code: string;
  proposed_outlet_id: number;
  site_code: string;
  site_name: string;
  workstream: string;
  task_title: string;
  owner_name: string;
  owner_role: string;
  due_date: string;
  priority: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED';
  completion_pct: number;
  evidence_note: string;
}

interface ExpansionOpsResponse {
  sites: Array<{ id: number; code: string; name: string; city: string; approval_status: string; target_opening_month: number }>;
  selectedSiteId: number | null;
  kpis: {
    totalSitesInPipeline: number;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    avgReadinessPct: number;
    launchReady: boolean;
  };
  tasks: OpeningTaskRow[];
}

export function ExpansionOpsView({ onChanged }: { onChanged?: () => void }) {
  const [data, setData] = useState<ExpansionOpsResponse | null>(null);
  const [siteId, setSiteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [form, setForm] = useState({
    proposed_outlet_id: 0,
    workstream: 'EQUIPMENT' as 'LICENSING' | 'CONSTRUCTION' | 'EQUIPMENT' | 'STAFFING' | 'INVENTORY_IT' | 'MARKETING',
    task_title: '',
    owner_name: 'Rudi Santoso',
    due_date: '2027-02-15',
    priority: 'HIGH' as 'CRITICAL' | 'HIGH' | 'MEDIUM',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<ExpansionOpsResponse>(
        `/api/v1/expansion-ops/overview${siteId ? `?siteId=${siteId}` : ''}`
      );
      setData(res);
      if (res.selectedSiteId && !form.proposed_outlet_id) {
        setForm((f) => ({ ...f, proposed_outlet_id: res.selectedSiteId! }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load expansion readiness tasks');
    } finally {
      setLoading(false);
    }
  }, [siteId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/expansion-ops/tasks', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowNew(false);
      setForm((f) => ({ ...f, task_title: '' }));
      setNotice('Pre-opening milestone task added to store launch checklist.');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    }
  };

  const handleUpdateStatus = async (taskId: number, status: 'IN_PROGRESS' | 'COMPLETED') => {
    setError(null);
    try {
      await apiFetch(`/api/v1/expansion-ops/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, completion_pct: status === 'COMPLETED' ? 100 : 50 }),
      });
      setNotice(`Opening milestone marked ${status}.`);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update milestone');
    }
  };

  const cols: ColumnDef<OpeningTaskRow>[] = [
    { key: 'task_code', header: 'Code', render: (r) => <span className="font-mono font-semibold">{r.task_code}</span> },
    { key: 'workstream', header: 'Workstream', render: (r) => <span className="font-mono text-xs">{r.workstream}</span> },
    {
      key: 'task_title',
      header: 'Pre-Opening Milestone',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.task_title}</div>
          <div className="text-[11px] text-slate-500">{r.site_code} · Owner: {r.owner_name} · Due: {r.due_date}</div>
        </div>
      ),
    },
    { key: 'completion_pct', header: 'Progress', align: 'right', render: (r) => <span className="font-mono tabular-nums">{r.completion_pct}%</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusIndicator
          kind={r.status === 'COMPLETED' ? 'success' : r.status === 'BLOCKED' ? 'danger' : r.status === 'IN_PROGRESS' ? 'info' : 'warning'}
          label={r.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      render: (r) =>
        r.status !== 'COMPLETED' ? (
          <div className="flex items-center gap-1.5">
            {r.status === 'PENDING' && (
              <button
                type="button"
                onClick={() => handleUpdateStatus(r.id, 'IN_PROGRESS')}
                className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Start
              </button>
            )}
            <button
              type="button"
              onClick={() => handleUpdateStatus(r.id, 'COMPLETED')}
              className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800"
            >
              Mark Complete
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Signed Off
          </span>
        ),
    },
  ];

  const kpis = data?.kpis;

  return (
    <div className="space-y-5">
      <PageHeader
        title="03.13 · Outlet Expansion Operations"
        subtitle="Store opening readiness checklists, licensing, kitchen commissioning, crew certification, and operational handover from Hub 05.5 Expansion Intelligence."
        eyebrow="HUB 03 · OPERATIONS"
        actions={
          <div className="flex items-center gap-2">
            <select
              value={siteId ?? data?.selectedSiteId ?? ''}
              onChange={(e) => setSiteId(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900"
            >
              {(data?.sites ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.code} · {s.name} (M{s.target_opening_month})</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNew((s) => !s)}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Milestone
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Expansion Ops Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Checklist Updated" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Pipeline Sites" value={formatNum(kpis?.totalSitesInPipeline ?? 0)} icon={<Rocket className="w-4 h-4" />} />
        <StatCard label="Opening Readiness" value={formatPct(kpis?.avgReadinessPct ?? 0)} tone={(kpis?.avgReadinessPct ?? 0) >= 85 ? 'success' : 'warning'} />
        <StatCard label="Completed Milestones" value={`${kpis?.completedTasks ?? 0} / ${kpis?.totalTasks ?? 0}`} icon={<ClipboardCheck className="w-4 h-4" />} />
        <StatCard label="Launch Gate" value={kpis?.launchReady ? 'READY TO OPEN' : 'PRE-OPENING'} tone={kpis?.launchReady ? 'success' : 'primary'} />
      </div>

      {showNew && (
        <SectionCard title="Add Store Opening Readiness Task">
          <form onSubmit={handleAddTask} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Workstream</label>
              <select
                value={form.workstream}
                onChange={(e) => setForm({ ...form, workstream: e.target.value as typeof form.workstream })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="LICENSING">LICENSING</option>
                <option value="CONSTRUCTION">CONSTRUCTION</option>
                <option value="EQUIPMENT">EQUIPMENT</option>
                <option value="STAFFING">STAFFING</option>
                <option value="INVENTORY_IT">INVENTORY_IT</option>
                <option value="MARKETING">MARKETING</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-slate-500 mb-1">Task Title</label>
              <input
                required
                value={form.task_title}
                onChange={(e) => setForm({ ...form, task_title: e.target.value })}
                placeholder="e.g., Soft-opening kitchen dry run & POS stress test"
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Due Date</label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="md:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNew(false)} className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded">Cancel</button>
              <button type="submit" className="px-3 py-1.5 bg-blue-700 text-white rounded font-medium">Add Task</button>
            </div>
          </form>
        </SectionCard>
      )}

      {loading ? (
        <div className="h-48 bg-slate-100 dark:bg-slate-900 rounded-lg animate-pulse" />
      ) : !data || data.tasks.length === 0 ? (
        <EmptyState title="No opening tasks yet" description="Select a proposed expansion site or add a pre-opening checklist task." />
      ) : (
        <SectionCard title="Store Pre-Opening Operational Checklist">
          <DataTable rows={data.tasks} columns={cols} rowKey={(r) => r.id} />
        </SectionCard>
      )}
    </div>
  );
}
