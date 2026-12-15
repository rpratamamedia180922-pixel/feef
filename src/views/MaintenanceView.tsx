import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type { Outlet } from '../types/platform';
import { AlertTriangle, CheckCircle2, Clock, Plus, Wrench } from 'lucide-react';

interface EquipmentRow {
  id: number;
  asset_code: string;
  outlet_id: number;
  outlet_name: string;
  equipment_name: string;
  category: string;
  brand_model: string;
  pm_interval_days: number;
  last_service_date: string;
  next_service_date: string;
  criticality: string;
  status: string;
  replacement_cost_idr: number;
}

interface WorkOrderRow {
  id: number;
  wo_number: string;
  equipment_id: number;
  asset_code: string;
  equipment_name: string;
  outlet_name: string;
  wo_type: string;
  priority: string;
  issue_summary: string;
  labor_cost_idr: number;
  parts_cost_idr: number;
  total_cost_idr: number;
  downtime_hours: number;
  status: string;
  assigned_technician: string;
  journal_entry_id: number | null;
  created_at: string;
}

interface ScheduleRow {
  id: number;
  schedule_code: string;
  asset_code: string;
  equipment_name: string;
  outlet_name: string;
  task_title: string;
  frequency_days: number;
  next_due_date: string;
  assigned_to: string;
  estimated_cost_idr: number;
}

interface MaintenanceOverview {
  kpis: {
    totalEquipment: number;
    operationalCount: number;
    needsServiceCount: number;
    openWorkOrders: number;
    totalRepairSpendIdr: number;
    totalDowntimeHours: number;
    uptimePct: number;
  };
  equipment: EquipmentRow[];
  schedules: ScheduleRow[];
  workOrders: WorkOrderRow[];
  downtimeLogs: Array<{
    id: number;
    asset_code: string;
    equipment_name: string;
    outlet_name: string;
    downtime_hours: number;
    impact_level: string;
    estimated_lost_sales_idr: number;
    notes: string;
  }>;
}

export function MaintenanceView({
  outlets,
  outletId,
  darkMode = false,
  onChanged,
}: {
  outlets: Outlet[];
  outletId: number | null;
  darkMode?: boolean;
  onChanged?: () => void;
}) {
  const [tab, setTab] = useState<'orders' | 'equipment' | 'schedules' | 'downtime'>('orders');
  const [data, setData] = useState<MaintenanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showNewEq, setShowNewEq] = useState(false);
  const [eqForm, setEqForm] = useState({
    outlet_id: outletId ?? outlets[0]?.id ?? 1,
    equipment_name: '',
    category: 'COOKING',
    brand_model: '',
    pm_interval_days: 30,
    criticality: 'HIGH' as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
    replacement_cost_idr: 25000000,
  });

  const [showNewWo, setShowNewWo] = useState(false);
  const [woForm, setWoForm] = useState({
    equipment_id: 0,
    wo_type: 'CORRECTIVE' as 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY',
    priority: 'HIGH' as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW',
    issue_summary: '',
    labor_cost_idr: 350000,
    parts_cost_idr: 500000,
    downtime_hours: 1,
    assigned_technician: 'Facilities Team',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<MaintenanceOverview>(
        `/api/v1/maintenance/overview${outletId ? `?outletId=${outletId}` : ''}`
      );
      setData(res);
      if (res.equipment.length > 0 && !woForm.equipment_id) {
        setWoForm((f) => ({ ...f, equipment_id: res.equipment[0].id }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load maintenance overview');
    } finally {
      setLoading(false);
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/maintenance/equipment', {
        method: 'POST',
        body: JSON.stringify(eqForm),
      });
      setShowNewEq(false);
      setEqForm((f) => ({ ...f, equipment_name: '', brand_model: '' }));
      setNotice('Kitchen / store asset registered with automated PM schedule.');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register equipment');
    }
  };

  const handleCreateWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/maintenance/work-orders', {
        method: 'POST',
        body: JSON.stringify(woForm),
      });
      setShowNewWo(false);
      setWoForm((f) => ({ ...f, issue_summary: '' }));
      setNotice('Maintenance work order opened and equipment status updated.');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create work order');
    }
  };

  const handleCompleteWo = async (woId: number, decision: 'COMPLETE' | 'REJECT') => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/v1/maintenance/work-orders/${woId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ decision, payment_account_code: '1101' }),
      });
      setNotice(
        decision === 'COMPLETE'
          ? 'Work order completed, repair cost posted to GL (Account 6103), and asset restored to OPERATIONAL.'
          : 'Work order cancelled.'
      );
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update work order');
    }
  };

  const woCols: ColumnDef<WorkOrderRow>[] = [
    { key: 'wo_number', header: 'WO #', render: (r) => <span className="font-mono font-semibold">{r.wo_number}</span> },
    {
      key: 'equipment',
      header: 'Equipment & Outlet',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.equipment_name}</div>
          <div className="text-[11px] font-mono text-slate-500">{r.asset_code} · {r.outlet_name}</div>
        </div>
      ),
    },
    { key: 'wo_type', header: 'Type', render: (r) => <span className="font-mono text-xs">{r.wo_type} · {r.priority}</span> },
    { key: 'issue_summary', header: 'Issue Summary', render: (r) => <span className="text-xs">{r.issue_summary}</span> },
    { key: 'total_cost_idr', header: 'Repair Cost', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.total_cost_idr)}</span> },
    { key: 'downtime_hours', header: 'Downtime', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.downtime_hours, 1)}h</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusIndicator
          kind={r.status === 'COMPLETED' ? 'success' : r.status === 'CANCELLED' ? 'neutral' : 'warning'}
          label={r.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.status === 'OPEN' || r.status === 'IN_PROGRESS' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleCompleteWo(r.id, 'COMPLETE')}
              className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 whitespace-nowrap"
            >
              Complete & Post GL
            </button>
            <button
              type="button"
              onClick={() => handleCompleteWo(r.id, 'REJECT')}
              className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-mono text-slate-500">
            {r.journal_entry_id ? `JE #${r.journal_entry_id}` : 'Closed'}
          </span>
        ),
    },
  ];

  const eqCols: ColumnDef<EquipmentRow>[] = [
    { key: 'asset_code', header: 'Asset Code', render: (r) => <span className="font-mono font-semibold">{r.asset_code}</span> },
    { key: 'equipment_name', header: 'Equipment', render: (r) => <span>{r.equipment_name}</span> },
    { key: 'outlet_name', header: 'Outlet', render: (r) => <span>{r.outlet_name}</span> },
    { key: 'category', header: 'Category', render: (r) => <span className="font-mono text-xs">{r.category}</span> },
    { key: 'next_service_date', header: 'Next PM Due', render: (r) => <span className="font-mono text-xs">{r.next_service_date}</span> },
    { key: 'replacement_cost_idr', header: 'Asset Value', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.replacement_cost_idr)}</span> },
    {
      key: 'status',
      header: 'Condition',
      render: (r) => (
        <StatusIndicator
          kind={r.status === 'OPERATIONAL' ? 'success' : r.status === 'DOWN' ? 'danger' : 'warning'}
          label={r.status}
        />
      ),
    },
  ];

  const kpis = data?.kpis;

  return (
    <div className="space-y-5">
      <PageHeader
        title="03.11 · Maintenance Management"
        subtitle="Kitchen & outlet equipment registry, preventive maintenance schedules, repair work orders, downtime impact, and GL expense posting."
        eyebrow="HUB 03 · OPERATIONS"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewEq((s) => !s)}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Register Equipment
            </button>
            <button
              type="button"
              onClick={() => setShowNewWo((s) => !s)}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5"
            >
              <Wrench className="w-3.5 h-3.5" /> Open Work Order
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Maintenance Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Maintenance Updated" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label="Tracked Equipment" value={formatNum(kpis?.totalEquipment ?? 0)} subtext={`${kpis?.operationalCount ?? 0} operational`} />
        <StatCard label="Fleet Uptime" value={formatPct(kpis?.uptimePct ?? 100)} tone={(kpis?.uptimePct ?? 100) >= 85 ? 'success' : 'warning'} />
        <StatCard label="Needs Service / Down" value={formatNum(kpis?.needsServiceCount ?? 0)} tone={(kpis?.needsServiceCount ?? 0) > 0 ? 'warning' : 'success'} />
        <StatCard label="Open Work Orders" value={formatNum(kpis?.openWorkOrders ?? 0)} icon={<AlertTriangle className="w-4 h-4" />} />
        <StatCard label="Posted Repair Spend" value={formatIDR(kpis?.totalRepairSpendIdr ?? 0)} subtext={`${formatNum(kpis?.totalDowntimeHours ?? 0, 1)}h downtime`} icon={<Clock className="w-4 h-4" />} />
      </div>

      {showNewEq && (
        <SectionCard title="Register New Kitchen / Store Equipment">
          <form onSubmit={handleCreateEquipment} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Outlet</label>
              <select
                value={eqForm.outlet_id}
                onChange={(e) => setEqForm({ ...eqForm, outlet_id: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>{o.code} · {o.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Equipment Name</label>
              <input
                required
                value={eqForm.equipment_name}
                onChange={(e) => setEqForm({ ...eqForm, equipment_name: e.target.value })}
                placeholder="e.g., Commercial Ice Maker 120kg"
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Category</label>
              <select
                value={eqForm.category}
                onChange={(e) => setEqForm({ ...eqForm, category: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="COOKING">COOKING</option>
                <option value="REFRIGERATION">REFRIGERATION</option>
                <option value="POS_IT">POS_IT</option>
                <option value="HVAC_EXHAUST">HVAC_EXHAUST</option>
                <option value="UTILITIES">UTILITIES</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">PM Interval (Days)</label>
              <input
                type="number"
                min={7}
                value={eqForm.pm_interval_days}
                onChange={(e) => setEqForm({ ...eqForm, pm_interval_days: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="md:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewEq(false)} className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded">Cancel</button>
              <button type="submit" className="px-3 py-1.5 bg-blue-700 text-white rounded font-medium">Save Asset & Schedule</button>
            </div>
          </form>
        </SectionCard>
      )}

      {showNewWo && (
        <SectionCard title="Open Repair / Preventive Work Order">
          <form onSubmit={handleCreateWorkOrder} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Equipment Asset</label>
              <select
                value={woForm.equipment_id}
                onChange={(e) => setWoForm({ ...woForm, equipment_id: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {data?.equipment.map((eq) => (
                  <option key={eq.id} value={eq.id}>{eq.asset_code} · {eq.equipment_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Work Order Type</label>
              <select
                value={woForm.wo_type}
                onChange={(e) => setWoForm({ ...woForm, wo_type: e.target.value as 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY' })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="CORRECTIVE">CORRECTIVE</option>
                <option value="PREVENTIVE">PREVENTIVE</option>
                <option value="EMERGENCY">EMERGENCY</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Priority</label>
              <select
                value={woForm.priority}
                onChange={(e) => setWoForm({ ...woForm, priority: e.target.value as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Estimated Parts + Labor (IDR)</label>
              <input
                type="number"
                value={woForm.parts_cost_idr}
                onChange={(e) => setWoForm({ ...woForm, parts_cost_idr: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-slate-500 mb-1">Issue Summary</label>
              <input
                required
                value={woForm.issue_summary}
                onChange={(e) => setWoForm({ ...woForm, issue_summary: e.target.value })}
                placeholder="Describe symptom, fault code, or required PM task"
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Downtime (Hours)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={woForm.downtime_hours}
                onChange={(e) => setWoForm({ ...woForm, downtime_hours: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="md:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewWo(false)} className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded">Cancel</button>
              <button type="submit" className="px-3 py-1.5 bg-blue-700 text-white rounded font-medium">Create Work Order</button>
            </div>
          </form>
        </SectionCard>
      )}

      <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
        {(
          [
            ['orders', 'Work Orders & GL Repairs'],
            ['equipment', 'Equipment Asset Register'],
            ['schedules', 'PM Schedules'],
            ['downtime', 'Downtime & Impact Logs'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              tab === id
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 bg-slate-100 dark:bg-slate-900 rounded-lg animate-pulse" />
      ) : !data ? (
        <EmptyState title="No maintenance data" description="Equipment register is empty." />
      ) : (
        <>
          {tab === 'orders' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2">
                <SectionCard title="Work Orders & Repair Settlements">
                  <DataTable rows={data.workOrders} columns={woCols} rowKey={(r) => r.id} />
                </SectionCard>
              </div>
              <SectionCard title="Repair Spend by Asset">
                <EChartBox
                  darkMode={darkMode}
                  height={280}
                  option={{
                    tooltip: { trigger: 'axis' },
                    xAxis: {
                      type: 'category',
                      data: data.workOrders.slice(0, 6).map((w) => w.wo_number),
                    },
                    yAxis: { type: 'value' },
                    series: [
                      {
                        type: 'bar',
                        data: data.workOrders.slice(0, 6).map((w) => w.total_cost_idr),
                        itemStyle: { color: '#1d4ed8' },
                      },
                    ],
                  }}
                />
              </SectionCard>
            </div>
          )}

          {tab === 'equipment' && (
            <SectionCard title="Outlet Kitchen & Facility Equipment Register">
              <DataTable rows={data.equipment} columns={eqCols} rowKey={(r) => r.id} />
            </SectionCard>
          )}

          {tab === 'schedules' && (
            <SectionCard title="Preventive Maintenance (PM) Schedules">
              <DataTable
                rows={data.schedules}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'schedule_code', header: 'Schedule', render: (r) => <span className="font-mono font-semibold">{r.schedule_code}</span> },
                  { key: 'equipment_name', header: 'Equipment', render: (r) => <span>{r.equipment_name}</span> },
                  { key: 'outlet_name', header: 'Outlet', render: (r) => <span>{r.outlet_name}</span> },
                  { key: 'task_title', header: 'PM Checklist Task', render: (r) => <span className="text-xs">{r.task_title}</span> },
                  { key: 'frequency_days', header: 'Every', align: 'right', render: (r) => <span className="font-mono">{r.frequency_days}d</span> },
                  { key: 'next_due_date', header: 'Next Due', render: (r) => <span className="font-mono">{r.next_due_date}</span> },
                  { key: 'estimated_cost_idr', header: 'Est. Cost', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.estimated_cost_idr)}</span> },
                ]}
              />
            </SectionCard>
          )}

          {tab === 'downtime' && (
            <SectionCard title="Equipment Downtime & Lost Revenue Estimates">
              <DataTable
                rows={data.downtimeLogs}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'asset_code', header: 'Asset', render: (r) => <span className="font-mono font-semibold">{r.asset_code}</span> },
                  { key: 'equipment_name', header: 'Equipment', render: (r) => <span>{r.equipment_name}</span> },
                  { key: 'outlet_name', header: 'Outlet', render: (r) => <span>{r.outlet_name}</span> },
                  { key: 'downtime_hours', header: 'Hours', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.downtime_hours, 1)}h</span> },
                  { key: 'impact_level', header: 'Impact', render: (r) => <StatusIndicator kind={r.impact_level === 'CRITICAL' ? 'danger' : 'warning'} label={r.impact_level} /> },
                  { key: 'estimated_lost_sales_idr', header: 'Est. Impact', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.estimated_lost_sales_idr)}</span> },
                  { key: 'notes', header: 'Notes', render: (r) => <span className="text-xs">{r.notes}</span> },
                ]}
              />
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
