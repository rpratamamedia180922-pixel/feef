import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import type { Outlet } from '../types/platform';
import { Building2, Calculator, Clock, Landmark, Plus, Users } from 'lucide-react';

interface EmployeeRow {
  id: number;
  code: string;
  name: string;
  role_title: string;
  outlet_id: number;
  outlet_name: string;
  base_salary_idr: number;
  employer_load_pct: number;
  status: string;
}

interface ShiftRow {
  id: number;
  outlet_id: number;
  employee_id: number;
  employee_name: string;
  role_title: string;
  outlet_name: string;
  shift_date: string;
  shift_name: string;
  scheduled_hours: number;
  overtime_hours: number;
  attendance_status: string;
  notes: string;
}

export function WorkforceManagementView({
  outlets,
  onChanged,
  darkMode = false,
}: {
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
}) {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [empEdit, setEmpEdit] = useState({
    role_title: '',
    outlet_id: 1,
    base_salary_idr: 5000000,
    employer_load_pct: 11.24,
    status: 'ACTIVE',
  });

  const [form, setForm] = useState({
    code: `EMP-${Math.floor(600 + Math.random() * 300)}`,
    name: '',
    role_title: 'Line Cook',
    outlet_id: outlets[0]?.id ?? 1,
    base_salary_idr: 5100000,
    employer_load_pct: 11.24,
  });

  const [shiftForm, setShiftForm] = useState({
    outlet_id: outlets[0]?.id ?? 1,
    employee_id: 1,
    shift_date: new Date().toISOString().slice(0, 10),
    shift_name: 'MORNING',
    scheduled_hours: 8,
    overtime_hours: 0,
    attendance_status: 'PRESENT',
    notes: 'Regular operational shift',
  });

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<{ employees: EmployeeRow[]; shifts?: ShiftRow[] }>('/api/v1/operations/overview');
    setEmployees(res.employees);
    setShifts(res.shifts ?? []);
    if (res.employees.length > 0 && !res.employees.some((e) => e.id === shiftForm.employee_id)) {
      setShiftForm((s) => ({ ...s, employee_id: res.employees[0].id }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (outlets.length > 0 && !outlets.some((o) => o.id === form.outlet_id)) {
      setForm((f) => ({ ...f, outlet_id: outlets[0].id }));
    }
    if (outlets.length > 0 && !outlets.some((o) => o.id === shiftForm.outlet_id)) {
      setShiftForm((s) => ({ ...s, outlet_id: outlets[0].id }));
    }
  }, [outlets, form.outlet_id, shiftForm.outlet_id]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/workforce/employees', { method: 'POST', body: JSON.stringify(form) });
      setShowAdd(false);
      setForm({ ...form, code: `EMP-${Math.floor(600 + Math.random() * 300)}`, name: '' });
      setNotice('New staff member added and payroll recalculated.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add employee');
    }
  };

  const handleSaveEdit = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/workforce/employees/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(empEdit),
      });
      setEditingId(null);
      setNotice('Staff assignment, compensation & statutory load updated.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update employee');
    }
  };

  const handleLogShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/workforce/shifts', {
        method: 'POST',
        body: JSON.stringify(shiftForm),
      });
      setNotice('Shift attendance & overtime logged.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log shift');
    }
  };

  const activeEmployees = employees.filter((e) => e.status === 'ACTIVE');
  const totalBasePayroll = activeEmployees.reduce((s, e) => s + e.base_salary_idr, 0);
  const totalBpjsLoad = activeEmployees.reduce((s, e) => s + e.base_salary_idr * (e.employer_load_pct / 100), 0);
  const totalOvertimeHours = shifts.reduce((s, sh) => s + sh.overtime_hours, 0);
  const overtimeCostEst = totalOvertimeHours * 38000;
  const totalMonthlyPayroll = totalBasePayroll + totalBpjsLoad + overtimeCostEst;
  const avgLoadPct = totalBasePayroll > 0 ? (totalBpjsLoad / totalBasePayroll) * 100 : 11.24;

  // Labor Productivity Analytics
  const totalEstDailyTx = outlets.filter((o) => o.status !== 'CLOSED').reduce((s, o) => s + o.mature_daily_tx, 0);
  const totalEstMonthlyTx = totalEstDailyTx * 30;
  const totalEstMonthlyRev = outlets
    .filter((o) => o.status !== 'CLOSED')
    .reduce((s, o) => s + o.mature_daily_tx * o.operating_days_month * o.base_aov_idr, 0);
  const laborPerTx = totalEstMonthlyTx > 0 ? totalMonthlyPayroll / totalEstMonthlyTx : 0;
  const laborPctRev = totalEstMonthlyRev > 0 ? (totalMonthlyPayroll / totalEstMonthlyRev) * 100 : 0;
  const txPerStaffDay = activeEmployees.length > 0 ? totalEstDailyTx / activeEmployees.length : 0;

  const outletAggMap = new Map<string, { base: number; load: number; count: number }>();
  const roleAggMap = new Map<string, { loaded: number; count: number }>();
  for (const e of activeEmployees) {
    const oName = e.outlet_name || `Outlet ${e.outlet_id}`;
    const prevO = outletAggMap.get(oName) ?? { base: 0, load: 0, count: 0 };
    const loadAmt = e.base_salary_idr * (e.employer_load_pct / 100);
    outletAggMap.set(oName, { base: prevO.base + e.base_salary_idr, load: prevO.load + loadAmt, count: prevO.count + 1 });

    const rName = e.role_title || 'Staff';
    const prevR = roleAggMap.get(rName) ?? { loaded: 0, count: 0 };
    roleAggMap.set(rName, { loaded: prevR.loaded + e.base_salary_idr + loadAmt, count: prevR.count + 1 });
  }
  const outletEntries = Array.from(outletAggMap.entries());
  const roleEntries = Array.from(roleAggMap.entries()).sort((a, b) => b[1].loaded - a[1].loaded);

  const outletPayrollChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 66, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: outletEntries.map(([n]) => n), axisLabel: { fontSize: 10 } },
    yAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` },
    },
    series: [
      { name: 'Base Salary', type: 'bar' as const, stack: 'pay', itemStyle: { color: '#1d4ed8' }, data: outletEntries.map(([, v]) => Math.round(v.base)) },
      { name: 'BPJS Employer Load', type: 'bar' as const, stack: 'pay', itemStyle: { color: '#059669' }, data: outletEntries.map(([, v]) => Math.round(v.load)) },
    ],
  };

  const roleChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 130, right: 20, top: 18, bottom: 26 },
    xAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` },
    },
    yAxis: { type: 'category' as const, data: roleEntries.map(([r, v]) => `${r} (${v.count})`), axisLabel: { fontSize: 10 } },
    series: [
      { name: 'Monthly Loaded Cost', type: 'bar' as const, itemStyle: { color: '#0284c7' }, data: roleEntries.map(([, v]) => Math.round(v.loaded)) },
    ],
  };

  const cols: ColumnDef<EmployeeRow>[] = [
    { key: 'code', header: 'ID', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    { key: 'name', header: 'Employee', sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
    {
      key: 'role',
      header: 'Position',
      sortValue: (r) => r.role_title,
      render: (r) =>
        editingId === r.id ? (
          <input aria-label="Role title" value={empEdit.role_title} onChange={(e) => setEmpEdit({ ...empEdit, role_title: e.target.value })} className="w-28 px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950" />
        ) : (
          r.role_title
        ),
    },
    {
      key: 'outlet',
      header: 'Assigned Outlet',
      sortValue: (r) => r.outlet_name,
      render: (r) =>
        editingId === r.id ? (
          <select aria-label="Outlet" value={empEdit.outlet_id} onChange={(e) => setEmpEdit({ ...empEdit, outlet_id: Number(e.target.value) })} className="px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950">
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        ) : (
          r.outlet_name
        ),
    },
    {
      key: 'base',
      header: 'Base Salary',
      align: 'right',
      sortValue: (r) => r.base_salary_idr,
      render: (r) =>
        editingId === r.id ? (
          <input aria-label="Base salary" type="number" value={empEdit.base_salary_idr} onChange={(e) => setEmpEdit({ ...empEdit, base_salary_idr: Number(e.target.value) })} className="w-24 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
        ) : (
          formatIDR(r.base_salary_idr)
        ),
    },
    {
      key: 'load',
      header: 'BPJS %',
      align: 'right',
      render: (r) =>
        editingId === r.id ? (
          <input aria-label="BPJS load %" type="number" step="0.01" value={empEdit.employer_load_pct} onChange={(e) => setEmpEdit({ ...empEdit, employer_load_pct: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
        ) : (
          formatPct(r.employer_load_pct, 2)
        ),
    },
    {
      key: 'total',
      header: 'Fully Loaded / Mo',
      align: 'right',
      render: (r) => formatIDR(r.base_salary_idr * (1 + r.employer_load_pct / 100)),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) =>
        editingId === r.id ? (
          <select aria-label="Status" value={empEdit.status} onChange={(e) => setEmpEdit({ ...empEdit, status: e.target.value })} className="px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950">
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
          </select>
        ) : (
          <StatusIndicator kind={r.status === 'ACTIVE' ? 'success' : 'neutral'} label={r.status} />
        ),
    },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (r) =>
        editingId === r.id ? (
          <div className="inline-flex gap-1.5">
            <button type="button" onClick={() => handleSaveEdit(r.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
              Save
            </button>
            <button type="button" onClick={() => setEditingId(null)} className="text-slate-500">
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingId(r.id);
              setEmpEdit({
                role_title: r.role_title,
                outlet_id: r.outlet_id,
                base_salary_idr: r.base_salary_idr,
                employer_load_pct: r.employer_load_pct,
                status: r.status,
              });
            }}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            Edit
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 04D · Worksheets 34_Staffing_Model & 35_Labor_Model"
        title="Workforce, Shift Scheduling & Labor Productivity Analytics"
        subtitle={`${activeEmployees.length} Active Staff · Monthly Loaded Payroll: ${formatIDR(totalMonthlyPayroll)} · Labor % Rev: ${formatPct(laborPctRev)}`}
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {showAdd ? 'Close Staff Form' : 'Add Staff Member'}
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Workforce Cost & Productivity Pipeline (34_Staffing → 35_Labor → P&L)"
        subtitle="Roster & shift overtime feed loaded payroll, BPJS statutory load, and labor productivity per transaction."
        steps={[
          {
            id: 'wf-1',
            stepNumber: '01 · ROSTER',
            title: 'Active Staffing Plan',
            subtitle: 'Active kitchen, cashier, and store leadership roster.',
            metric: `${activeEmployees.length} / ${outletEntries.length} Outlets`,
            metricNote: `${txPerStaffDay.toFixed(1)} tx/staff/day`,
            tone: 'primary',
            icon: <Users className="w-4 h-4" />,
          },
          {
            id: 'wf-2',
            stepNumber: '02 · BASE & OT',
            title: 'Base + Shift Overtime',
            subtitle: 'Gross contractual wages plus logged shift overtime.',
            metric: formatIDR(totalBasePayroll + overtimeCostEst, true),
            metricNote: `${totalOvertimeHours} OT hrs logged`,
            tone: 'neutral',
            icon: <Building2 className="w-4 h-4" />,
          },
          {
            id: 'wf-3',
            stepNumber: '03 · BPJS LOAD',
            title: 'Employer BPJS & Statutory',
            subtitle: 'JKK, JKM, JHT, JP, and BPJS Kesehatan employer share.',
            metric: `+${formatPct(avgLoadPct, 2)} (${formatIDR(totalBpjsLoad, true)})`,
            metricNote: 'Statutory burden rate',
            tone: 'warning',
            icon: <Calculator className="w-4 h-4" />,
          },
          {
            id: 'wf-4',
            stepNumber: '04 · PRODUCTIVITY',
            title: 'Loaded Labor / Tx',
            subtitle: 'Fully loaded payroll efficiency vs store revenue.',
            metric: formatIDR(laborPerTx),
            metricNote: `${formatPct(laborPctRev)} of mature rev`,
            tone: laborPctRev <= 18 ? 'success' : 'warning',
            icon: <Landmark className="w-4 h-4" />,
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Monthly Loaded Payroll by Outlet (Base + BPJS Load)">
          <EChartBox
            option={outletPayrollChart}
            height={250}
            darkMode={darkMode}
            ariaLabel="Stacked bar chart of monthly base salary and BPJS load by outlet"
            isEmpty={outletEntries.length === 0}
          />
        </SectionCard>
        <SectionCard title="Loaded Cost & Headcount by Role">
          <EChartBox
            option={roleChart}
            height={250}
            darkMode={darkMode}
            ariaLabel="Horizontal bar chart of monthly loaded payroll by staff role"
            isEmpty={roleEntries.length === 0}
          />
        </SectionCard>
      </div>

      {showAdd && (
        <SectionCard title="New Staff Member">
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label htmlFor="emp-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Full Name
              </label>
              <input id="emp-name" required placeholder="e.g. Budi Santoso" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="emp-role" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Role Title
              </label>
              <input id="emp-role" required value={form.role_title} onChange={(e) => setForm({ ...form, role_title: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="emp-outlet" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Assigned Outlet
              </label>
              <select id="emp-outlet" value={form.outlet_id} onChange={(e) => setForm({ ...form, outlet_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="emp-salary" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Base Salary (IDR)
              </label>
              <input id="emp-salary" type="number" value={form.base_salary_idr} onChange={(e) => setForm({ ...form, base_salary_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <button type="submit" disabled={outlets.length === 0} className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded disabled:opacity-40">
              Save Staff
            </button>
          </form>
        </SectionCard>
      )}

      <DataTable
        rows={employees}
        columns={cols}
        rowKey={(r) => r.id}
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) || r.outlet_name.toLowerCase().includes(q) || r.role_title.toLowerCase().includes(q)
        }
        searchPlaceholder="Search staff by name, role, or outlet..."
        pageSize={12}
        emptyTitle="No staff members registered"
        emptyDescription="Add a staff member above (requires at least one outlet) or restore baseline."
      />

      {/* Shift Scheduling & Overtime */}
      <SectionCard
        title="Shift Scheduling, Attendance & Overtime Tracking"
        headerRight={<Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />}
      >
        <form onSubmit={handleLogShift} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="sh-emp" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Staff Member
            </label>
            <select id="sh-emp" value={shiftForm.employee_id} onChange={(e) => setShiftForm({ ...shiftForm, employee_id: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
              {employees.map((em) => (
                <option key={em.id} value={em.id}>
                  {em.name} ({em.role_title})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sh-outlet" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Outlet
            </label>
            <select id="sh-outlet" value={shiftForm.outlet_id} onChange={(e) => setShiftForm({ ...shiftForm, outlet_id: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sh-slot" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Shift & Date
            </label>
            <div className="flex gap-1">
              <select id="sh-slot" value={shiftForm.shift_name} onChange={(e) => setShiftForm({ ...shiftForm, shift_name: e.target.value })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="MORNING">MORNING</option>
                <option value="AFTERNOON">AFTERNOON</option>
                <option value="CLOSING">CLOSING</option>
              </select>
              <input aria-label="Shift date" type="date" value={shiftForm.shift_date} onChange={(e) => setShiftForm({ ...shiftForm, shift_date: e.target.value })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
          </div>
          <div>
            <label htmlFor="sh-hrs" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Sched / OT Hours
            </label>
            <div className="flex gap-1">
              <input id="sh-hrs" type="number" step="0.5" value={shiftForm.scheduled_hours} onChange={(e) => setShiftForm({ ...shiftForm, scheduled_hours: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              <input aria-label="Overtime hours" type="number" step="0.5" min={0} value={shiftForm.overtime_hours} onChange={(e) => setShiftForm({ ...shiftForm, overtime_hours: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
          </div>
          <div>
            <label htmlFor="sh-att" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Attendance
            </label>
            <select id="sh-att" value={shiftForm.attendance_status} onChange={(e) => setShiftForm({ ...shiftForm, attendance_status: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
              <option value="PRESENT">PRESENT</option>
              <option value="LATE">LATE</option>
              <option value="ABSENT">ABSENT</option>
            </select>
          </div>
          <button type="submit" disabled={employees.length === 0} className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded disabled:opacity-40 whitespace-nowrap">
            Log Shift
          </button>
        </form>

        {shifts.length === 0 ? (
          <EmptyState compact title="No Shifts Logged" description="Log a staff shift schedule and overtime entry above." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Date</th>
                  <th scope="col" className="py-2 text-left">Employee</th>
                  <th scope="col" className="py-2 text-left">Outlet & Shift</th>
                  <th scope="col" className="py-2 text-right">Sched Hrs</th>
                  <th scope="col" className="py-2 text-right">OT Hrs</th>
                  <th scope="col" className="py-2 text-left pl-3">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {shifts.slice(0, 10).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 font-mono">{s.shift_date}</td>
                    <td className="py-2 font-medium">
                      {s.employee_name} <span className="text-slate-500 dark:text-slate-400">({s.role_title})</span>
                    </td>
                    <td className="py-2">
                      {s.outlet_name} · <span className="font-mono">{s.shift_name}</span>
                    </td>
                    <td className="py-2 text-right font-mono">{formatNum(s.scheduled_hours, 1)}h</td>
                    <td className={`py-2 text-right font-mono ${s.overtime_hours > 0 ? 'text-amber-700 dark:text-amber-400 font-semibold' : ''}`}>
                      {formatNum(s.overtime_hours, 1)}h
                    </td>
                    <td className="py-2 pl-3">
                      <StatusIndicator kind={s.attendance_status === 'PRESENT' ? 'success' : s.attendance_status === 'LATE' ? 'warning' : 'danger'} label={s.attendance_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
