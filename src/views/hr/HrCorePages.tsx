import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { HrHealthResponse, HrWorkforceOverviewResponse } from '../../types/platform';
import { AlertTriangle, ArrowRightLeft, Building2, Clock, Lock, Plus, ShieldCheck, Smartphone, Users } from 'lucide-react';

interface CoreProps {
  page: 'overview' | 'directory' | 'organization';
  data: HrWorkforceOverviewResponse;
  health: HrHealthResponse | null;
  darkMode: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function HrCorePages({ page, data, health, darkMode, onRefresh, onNotice, onError }: CoreProps) {
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [unmaskPii, setUnmaskPii] = useState(false);
  const [unmaskedData, setUnmaskedData] = useState<HrWorkforceOverviewResponse['employees'] | null>(null);

  const [empForm, setEmpForm] = useState({
    name: '',
    role_title: 'Line Cook',
    outlet_id: data.outlets[0]?.id ?? 1,
    department_id: data.departments[0]?.id ?? 1,
    employment_type: 'FULL_TIME' as 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'PROBATION',
    contract_type: 'PKWT' as 'PKWT' | 'PKWTT' | 'PART_TIME' | 'PROBATION',
    base_salary_idr: 5100000,
    ptkp_status: 'TK/0',
    nik_plain: '',
    bank_account_plain: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
  });

  const [txForm, setTxForm] = useState({
    employee_id: data.employees[0]?.id ?? 1,
    to_outlet_id: data.outlets[1]?.id ?? data.outlets[0]?.id ?? 1,
    new_position_title: 'Kitchen Supervisor',
    change_type: 'TRANSFER' as 'TRANSFER' | 'PROMOTION' | 'ROTATION',
    new_base_salary_idr: 6400000,
    reason: 'Cross-outlet operational coverage & leadership development',
  });

  // Mobile-friendly Employee Self-Service quick action
  const [essEmpId, setEssEmpId] = useState<number>(data.employees[0]?.id ?? 1);
  const [essLeaveType, setEssLeaveType] = useState<'ANNUAL' | 'SICK' | 'UNPAID'>('ANNUAL');
  const [essLeaveDate, setEssLeaveDate] = useState('2026-12-22');

  const handleEssClock = async (action: 'CLOCK_IN' | 'CLOCK_OUT') => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/attendance/clock', {
        method: 'POST',
        body: JSON.stringify({
          employee_id: essEmpId,
          action,
          source_device: 'MOBILE_ESS',
          notes: `Self-service mobile ${action.toLowerCase()}`,
        }),
      });
      onNotice(`Self-service ${action.replace('_', ' ')} recorded for employee #${essEmpId}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Clock action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleEssLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/leaves', {
        method: 'POST',
        body: JSON.stringify({
          employee_id: essEmpId,
          leave_type: essLeaveType,
          start_date: essLeaveDate,
          end_date: essLeaveDate,
          reason: 'Submitted from Employee Self-Service panel',
        }),
      });
      onNotice('Leave request submitted for supervisor approval.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Leave request failed');
    } finally {
      setBusy(false);
    }
  };

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empForm.name.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/employees', {
        method: 'POST',
        body: JSON.stringify(empForm),
      });
      setShowAdd(false);
      setEmpForm({ ...empForm, name: '', nik_plain: '', bank_account_plain: '' });
      onNotice('Employee onboarded with contract, outlet assignment, and encrypted PII.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Onboarding failed');
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/employees/transfer', {
        method: 'POST',
        body: JSON.stringify(txForm),
      });
      setShowTransfer(false);
      onNotice(`Employee ${txForm.change_type.toLowerCase()} recorded cleanly.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setBusy(false);
    }
  };

  const togglePiiUnmask = async () => {
    if (unmaskPii) {
      setUnmaskPii(false);
      setUnmaskedData(null);
      return;
    }
    try {
      const res = await apiFetch<HrWorkforceOverviewResponse>('/api/v1/hr/overview?unmask=true');
      setUnmaskedData(res.employees);
      setUnmaskPii(true);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Insufficient permissions to unmask PII');
    }
  };

  if (page === 'overview') {
    const k = data.kpis;
    const outletLaborChart = {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 60, right: 50, top: 34, bottom: 26 },
      xAxis: { type: 'category' as const, data: data.staffingRecommendations.map((r) => r.outletCode), axisLabel: { fontSize: 10 } },
      yAxis: [
        { type: 'value' as const, name: 'IDR M', axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1e6)}M` } },
        { type: 'value' as const, name: 'Labor %', axisLabel: { fontSize: 10, formatter: '{value}%' } },
      ],
      series: [
        {
          name: 'Monthly Loaded Labor',
          type: 'bar' as const,
          itemStyle: { color: '#1d4ed8' },
          data: data.staffingRecommendations.map((r) => r.monthlyLaborCostIdr),
        },
        {
          name: 'Labor Cost % Sales',
          type: 'line' as const,
          yAxisIndex: 1,
          itemStyle: { color: '#059669' },
          data: data.staffingRecommendations.map((r) => Number(r.laborCostPct.toFixed(1))),
        },
      ],
    };

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Active Employees" value={String(k.activeEmployees)} subtext={`${data.outlets.filter((o) => o.status !== 'CLOSED').length} operating outlets`} tone="primary" icon={<Users className="w-4 h-4" />} />
          <StatCard label="Attendance Rate" value={formatPct(k.attendanceRatePct)} subtext={`Adherence: ${formatPct(k.scheduleAdherencePct)}`} tone="success" />
          <StatCard label="Late Arrivals" value={String(k.lateArrivals)} subtext="Recent shift check-in delays" tone={k.lateArrivals > 3 ? 'warning' : 'default'} icon={<Clock className="w-4 h-4" />} />
          <StatCard label="Absence Rate" value={formatPct(k.absenceRatePct)} subtext="Unexcused / absent logs" tone={k.absenceRatePct > 4 ? 'danger' : 'default'} />
          <StatCard label="Loaded Labor Cost / Mo" value={formatIDR(k.monthlyLaborCostIdr, true)} subtext={`${formatPct(k.laborCostPct)} of net sales`} tone="primary" />
          <StatCard label="Approved Overtime" value={`${formatNum(k.overtimeHours, 1)}h`} subtext={`${formatIDR(k.overtimeCostIdr)} (${formatPct(k.overtimeRatioPct)})`} tone="warning" />
          <StatCard label="Sales / Labor Hour" value={formatIDR(k.salesPerLaborHourIdr)} subtext={`${k.ordersPerEmployee} orders/employee/mo`} tone="success" />
          <StatCard label="Staffing Shortages" value={String(k.staffingShortages)} subtext="Headcount below peak forecast" tone={k.staffingShortages > 0 ? 'danger' : 'success'} icon={<AlertTriangle className="w-4 h-4" />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard
            title="Outlet Labor Cost & Ratio vs Forecast Sales"
            subtitle="Links active employee payroll + 11.24% BPJS load against store revenue capacity"
            className="lg:col-span-2"
          >
            <EChartBox option={outletLaborChart} height={260} darkMode={darkMode} ariaLabel="Outlet labor cost and percentage chart" />
          </SectionCard>

          <SectionCard
            title="Employee Self-Service (Mobile Ready)"
            subtitle="Quick attendance punch & leave submission for floor crew"
            headerRight={<Smartphone className="w-4 h-4 text-blue-600" />}
          >
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Staff Profile</label>
                <select
                  value={essEmpId}
                  onChange={(e) => setEssEmpId(Number(e.target.value))}
                  className="w-full min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  {data.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · {e.role_title} ({e.outlet_code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEssClock('CLOCK_IN')}
                  className="min-h-[38px] px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50"
                >
                  Clock In Now
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleEssClock('CLOCK_OUT')}
                  className="min-h-[38px] px-3 py-2 rounded bg-slate-800 hover:bg-slate-900 dark:bg-blue-700 text-white font-medium disabled:opacity-50"
                >
                  Clock Out
                </button>
              </div>

              <form onSubmit={handleEssLeave} className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-medium text-slate-700 dark:text-slate-300">Quick Leave Request</div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={essLeaveType}
                    onChange={(e) => setEssLeaveType(e.target.value as 'ANNUAL' | 'SICK' | 'UNPAID')}
                    className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="ANNUAL">Annual Leave</option>
                    <option value="SICK">Sick Leave</option>
                    <option value="UNPAID">Unpaid Leave</option>
                  </select>
                  <input
                    type="date"
                    value={essLeaveDate}
                    onChange={(e) => setEssLeaveDate(e.target.value)}
                    className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[34px] bg-blue-700 hover:bg-blue-800 text-white rounded font-medium disabled:opacity-50"
                >
                  Submit Leave Request
                </button>
              </form>
            </div>
          </SectionCard>
        </div>

        <SectionCard
          title="Forecast-Driven Outlet Staffing vs Roster Capacity"
          subtitle="Recommends minimum shift headcount from mature transaction forecasts & hourly kitchen throughput"
          headerRight={
            health && (
              <StatusIndicator kind={health.status === 'HEALTHY' ? 'success' : 'warning'} label={`Module ${health.module}: ${health.status}`} />
            )
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Outlet</th>
                  <th className="text-right py-2 px-2">Forecast Tx/Day</th>
                  <th className="text-right py-2 px-2">Peak Orders/Hr</th>
                  <th className="text-right py-2 px-2">Rec. Staff/Shift</th>
                  <th className="text-right py-2 px-2">Active Roster</th>
                  <th className="text-right py-2 px-2">Shortage</th>
                  <th className="text-right py-2 px-2">Sales / Labor Hr</th>
                  <th className="text-right py-2 px-2">Labor % Rev</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.staffingRecommendations.map((r) => (
                  <tr key={r.outletId}>
                    <td className="py-2 px-2 font-medium">{r.outletCode} · {r.outletName}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatNum(r.forecastDailyTx)}</td>
                    <td className="py-2 px-2 text-right font-mono">{r.peakOrdersPerHour}</td>
                    <td className="py-2 px-2 text-right font-mono">{r.recommendedHeadcountPerShift} × 2 shifts</td>
                    <td className="py-2 px-2 text-right font-mono">{r.activeRosterCount}</td>
                    <td className="py-2 px-2 text-right font-mono">
                      <StatusIndicator kind={r.shortageCount > 0 ? 'danger' : 'success'} label={r.shortageCount > 0 ? `-${r.shortageCount} Short` : 'Covered'} />
                    </td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(r.salesPerLaborHourIdr)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatPct(r.laborCostPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  if (page === 'directory') {
    const displayedEmployees = unmaskPii && unmaskedData ? unmaskedData : data.employees;
    const cols: ColumnDef<HrWorkforceOverviewResponse['employees'][number]>[] = [
      { key: 'code', header: 'Emp ID', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
      {
        key: 'name',
        header: 'Employee',
        sortValue: (r) => r.name,
        render: (r) => (
          <div>
            <div className="font-medium text-xs">{r.name}</div>
            <div className="text-[11px] text-slate-500">{r.work_email}</div>
          </div>
        ),
      },
      {
        key: 'pos',
        header: 'Position & Dept',
        render: (r) => (
          <div className="text-xs">
            <div>{r.role_title}</div>
            <div className="text-[11px] text-slate-500">{r.dept_name || 'Operations'} · {r.employment_type}</div>
          </div>
        ),
      },
      { key: 'outlet', header: 'Outlet & Brand', render: (r) => <span className="text-xs">{r.outlet_name} ({r.brand_name})</span> },
      {
        key: 'pii',
        header: 'Encrypted PII (NIK / Bank)',
        render: (r) => (
          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
            <div>NIK: {r.nik_display}</div>
            <div>Bank: {r.bank_account_display}</div>
          </div>
        ),
      },
      {
        key: 'emergency',
        header: 'Emergency Contact',
        render: (r) => (
          <div className="text-[11px]">
            <div>{r.emergency_contact_name}</div>
            <div className="font-mono text-slate-500">{r.emergency_contact_phone}</div>
          </div>
        ),
      },
      {
        key: 'salary',
        header: 'Base Salary / PTKP',
        align: 'right',
        render: (r) =>
          r.base_salary_idr !== null ? (
            <div className="text-right">
              <div className="font-mono font-medium">{formatIDR(r.base_salary_idr)}</div>
              <div className="text-[11px] text-slate-500">PTKP {r.ptkp_status} · Load {r.employer_load_pct}%</div>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400"><Lock className="w-3 h-3" /> Restricted</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => <StatusIndicator kind={r.status === 'ACTIVE' ? 'success' : 'neutral'} label={r.status} />,
      },
    ];

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Confidential compensation, NIK, and bank details are encrypted on server and restricted by user role ({data.access.actorRole}).
          </div>
          <div className="flex flex-wrap gap-2">
            {data.access.canViewPayroll && (
              <button
                type="button"
                onClick={togglePiiUnmask}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                {unmaskPii ? 'Mask PII Fields' : 'Authorized Unmask PII'}
              </button>
            )}
            {data.access.canViewPayroll && (
              <button
                type="button"
                onClick={() => setShowTransfer((v) => !v)}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer / Promote
              </button>
            )}
            {data.access.canManageStaff && (
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded"
              >
                <Plus className="w-3.5 h-3.5" /> Onboard Employee
              </button>
            )}
          </div>
        </div>

        {showAdd && (
          <SectionCard title="Onboard New Employee (Master Data + Contract + Encrypted PII)">
            <form onSubmit={handleOnboard} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <input required placeholder="Full Name" value={empForm.name} onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <input required placeholder="Position Title" value={empForm.role_title} onChange={(e) => setEmpForm({ ...empForm, role_title: e.target.value })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <select value={empForm.outlet_id} onChange={(e) => setEmpForm({ ...empForm, outlet_id: Number(e.target.value) })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                {data.outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <select value={empForm.employment_type} onChange={(e) => setEmpForm({ ...empForm, employment_type: e.target.value as 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="FULL_TIME">FULL_TIME</option>
                <option value="CONTRACT">CONTRACT (PKWT)</option>
                <option value="PART_TIME">PART_TIME</option>
              </select>
              <input type="number" required placeholder="Base Salary IDR" value={empForm.base_salary_idr} onChange={(e) => setEmpForm({ ...empForm, base_salary_idr: Number(e.target.value) })} className="min-h-[36px] px-2.5 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <select value={empForm.ptkp_status} onChange={(e) => setEmpForm({ ...empForm, ptkp_status: e.target.value })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="TK/0">PTKP TK/0 (Cat A)</option>
                <option value="TK/1">PTKP TK/1 (Cat A)</option>
                <option value="K/0">PTKP K/0 (Cat A)</option>
                <option value="K/1">PTKP K/1 (Cat B)</option>
                <option value="K/2">PTKP K/2 (Cat B)</option>
                <option value="K/3">PTKP K/3 (Cat C)</option>
              </select>
              <input placeholder="NIK (AES-GCM Encrypted)" value={empForm.nik_plain} onChange={(e) => setEmpForm({ ...empForm, nik_plain: e.target.value })} className="min-h-[36px] px-2.5 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <input placeholder="Bank Acct (Encrypted)" value={empForm.bank_account_plain} onChange={(e) => setEmpForm({ ...empForm, bank_account_plain: e.target.value })} className="min-h-[36px] px-2.5 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <input placeholder="Emergency Contact Name" value={empForm.emergency_contact_name} onChange={(e) => setEmpForm({ ...empForm, emergency_contact_name: e.target.value })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <input placeholder="Emergency Phone" value={empForm.emergency_contact_phone} onChange={(e) => setEmpForm({ ...empForm, emergency_contact_phone: e.target.value })} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <div className="sm:col-span-2 flex gap-2">
                <button type="submit" disabled={busy} className="px-4 min-h-[36px] bg-blue-700 text-white rounded font-medium">Create Employee & Contract</button>
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 min-h-[36px] border border-slate-200 dark:border-slate-700 rounded">Cancel</button>
              </div>
            </form>
          </SectionCard>
        )}

        {showTransfer && (
          <SectionCard title="Outlet Transfer or Promotion">
            <form onSubmit={handleTransfer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
              <select value={txForm.employee_id} onChange={(e) => setTxForm({ ...txForm, employee_id: Number(e.target.value) })} className="min-h-[36px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              <select value={txForm.change_type} onChange={(e) => setTxForm({ ...txForm, change_type: e.target.value as 'TRANSFER' | 'PROMOTION' | 'ROTATION' })} className="min-h-[36px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="TRANSFER">TRANSFER</option>
                <option value="PROMOTION">PROMOTION</option>
                <option value="ROTATION">ROTATION</option>
              </select>
              <select value={txForm.to_outlet_id} onChange={(e) => setTxForm({ ...txForm, to_outlet_id: Number(e.target.value) })} className="min-h-[36px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                {data.outlets.map((o) => <option key={o.id} value={o.id}>To: {o.name}</option>)}
              </select>
              <input value={txForm.new_position_title} onChange={(e) => setTxForm({ ...txForm, new_position_title: e.target.value })} placeholder="New Title" className="min-h-[36px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <input type="number" value={txForm.new_base_salary_idr} onChange={(e) => setTxForm({ ...txForm, new_base_salary_idr: Number(e.target.value) })} className="min-h-[36px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              <button type="submit" disabled={busy} className="min-h-[36px] bg-blue-700 text-white rounded font-medium">Execute</button>
            </form>
          </SectionCard>
        )}

        <DataTable
          rows={displayedEmployees}
          columns={cols}
          rowKey={(r) => r.id}
          searchFilter={(r, q) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.outlet_name.toLowerCase().includes(q) || r.role_title.toLowerCase().includes(q)}
          searchPlaceholder="Search employee ID, name, position, or outlet..."
          pageSize={12}
          emptyTitle="No employees found"
          emptyDescription="Onboard an employee above to populate the HR directory."
        />

        <SectionCard title="Active Employment Contracts (PKWT / PKWTT / Part-Time)" subtitle="Contractual wage & weekly working hour obligations">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Contract #</th>
                  <th className="text-left py-2 px-2">Employee</th>
                  <th className="text-left py-2 px-2">Type</th>
                  <th className="text-left py-2 px-2">Term</th>
                  <th className="text-right py-2 px-2">Weekly Hrs</th>
                  <th className="text-right py-2 px-2">Fixed Allow.</th>
                  <th className="text-left py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.contracts.slice(0, 12).map((c) => (
                  <tr key={c.id}>
                    <td className="py-1.5 px-2 font-mono">{c.contract_number}</td>
                    <td className="py-1.5 px-2 font-medium">{c.employee_name}</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind="info" label={c.contract_type} /></td>
                    <td className="py-1.5 px-2 font-mono">{c.start_date} → {c.end_date || 'Permanent'}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{c.work_hours_per_week}h/wk</td>
                    <td className="py-1.5 px-2 text-right font-mono">{data.access.canManageStaff ? formatIDR(c.fixed_allowance_idr) : 'Restricted'}</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind={c.status === 'ACTIVE' ? 'success' : 'neutral'} label={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 3: ORGANIZATION STRUCTURE
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.departments.map((d) => (
          <SectionCard key={d.id} title={d.dept_name} subtitle={`${d.dept_code} · ${d.regional_zone}`} headerRight={<Building2 className="w-4 h-4 text-blue-600" />}>
            <div className="text-xs space-y-1.5">
              <div className="flex justify-between"><span className="text-slate-500">Category</span><span className="font-mono">{d.category}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Department Head</span><span className="font-medium">{d.head_name || 'COO / Executive'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Active vs Budget</span><span className="font-mono font-semibold">{d.active_count} / {d.budget_headcount} FTE</span></div>
              <p className="text-[11px] text-slate-500 pt-1">{d.description}</p>
            </div>
          </SectionCard>
        ))}
      </div>

      <SectionCard title="Job Positions, Grade Architecture & Compensation Bands" subtitle="Standardized QSR positions linked to KPI templates">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Code</th>
                <th className="text-left py-2 px-2">Position Title</th>
                <th className="text-left py-2 px-2">Department</th>
                <th className="text-left py-2 px-2">Grade</th>
                <th className="text-right py-2 px-2">Salary Band (Min – Max)</th>
                <th className="text-right py-2 px-2">Employer BPJS %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.positions.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 px-2 font-mono">{p.position_code}</td>
                  <td className="py-2 px-2 font-medium">{p.title}</td>
                  <td className="py-2 px-2">{p.dept_name || 'Corporate'}</td>
                  <td className="py-2 px-2 font-mono">{p.grade_level}</td>
                  <td className="py-2 px-2 text-right font-mono">{data.access.canManageStaff ? `${formatIDR(p.min_salary_idr)} – ${formatIDR(p.max_salary_idr)}` : 'Restricted'}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatPct(p.default_employer_load_pct, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Reporting Lines, Outlet Transfers & Promotion History" subtitle="Immutable movement trail across multi-outlet operations">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Employee</th>
                <th className="text-left py-2 px-2">Event</th>
                <th className="text-left py-2 px-2">Outlet Transition</th>
                <th className="text-left py-2 px-2">Role Title</th>
                <th className="text-left py-2 px-2">Effective Date</th>
                <th className="text-left py-2 px-2">Approved By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.assignments.slice(0, 20).map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5 px-2 font-medium">{a.employee_name}</td>
                  <td className="py-1.5 px-2"><StatusIndicator kind={a.change_type === 'PROMOTION' ? 'success' : 'info'} label={a.change_type} /></td>
                  <td className="py-1.5 px-2">{a.from_outlet_name ? `${a.from_outlet_name} → ` : ''}{a.outlet_name}</td>
                  <td className="py-1.5 px-2">{a.position_title}</td>
                  <td className="py-1.5 px-2 font-mono">{a.effective_date}</td>
                  <td className="py-1.5 px-2">{a.approved_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
