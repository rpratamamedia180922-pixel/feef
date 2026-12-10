import React, { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum } from '../../lib/formatters';
import { SectionCard, StatusIndicator } from '../../components/ui';
import type { HrWorkforceOverviewResponse } from '../../types/platform';
import { Calendar, Clock, Cpu, RefreshCw } from 'lucide-react';

interface OpsProps {
  page: 'attendance' | 'scheduler' | 'leave';
  data: HrWorkforceOverviewResponse;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function HrOperationsPages({ page, data, onRefresh, onNotice, onError }: OpsProps) {
  const [busy, setBusy] = useState(false);

  // Attendance clock & correction form state
  const [clockEmpId, setClockEmpId] = useState(data.employees[0]?.id ?? 1);
  const [clockDevice, setClockDevice] = useState('MOBILE_ESS');
  const [corrAttId, setCorrAttId] = useState(data.attendanceRecords[0]?.id ?? 1);
  const [corrReason, setCorrReason] = useState('');
  const [deviceUrlMap, setDeviceUrlMap] = useState<Record<number, string>>({});

  // Shift assignment form state
  const [shiftForm, setShiftForm] = useState({
    outlet_id: data.outlets[0]?.id ?? 1,
    employee_id: data.employees[0]?.id ?? 1,
    shift_date: '2026-12-10',
    shift_type: 'MORNING' as 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'PART_TIME' | 'OVERTIME',
    scheduled_hours: 8,
    notes: 'Planned operational shift',
  });
  const [swapTargetId, setSwapTargetId] = useState(data.employees[1]?.id ?? data.employees[0]?.id ?? 1);

  // Leave & Overtime submission
  const [leaveForm, setLeaveForm] = useState({
    employee_id: data.employees[0]?.id ?? 1,
    leave_type: 'ANNUAL' as 'ANNUAL' | 'SICK' | 'UNPAID' | 'MATERNITY' | 'EMERGENCY',
    start_date: '2026-12-15',
    end_date: '2026-12-15',
    reason: 'Family commitment',
  });
  const [otForm, setOtForm] = useState({
    employee_id: data.employees[0]?.id ?? 1,
    overtime_date: '2026-12-10',
    hours: 2,
    is_holiday: false,
    reason: 'Peak dinner rush grill coverage',
  });

  const handleClock = async (action: 'CLOCK_IN' | 'CLOCK_OUT') => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/attendance/clock', {
        method: 'POST',
        body: JSON.stringify({ employee_id: clockEmpId, action, source_device: clockDevice }),
      });
      onNotice(`${action.replace('_', ' ')} logged cleanly.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Clock action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!corrReason.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/attendance/corrections', {
        method: 'POST',
        body: JSON.stringify({
          attendance_id: corrAttId,
          requested_clock_in: '2026-12-09 08:00:00',
          requested_clock_out: '2026-12-09 16:00:00',
          requested_status: 'PRESENT',
          reason: corrReason,
        }),
      });
      setCorrReason('');
      onNotice('Attendance correction queued for Maker-Checker manager approval.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Correction request failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDecideCorrection = async (id: number, decision: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/hr/attendance/corrections/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: `Manager ${decision.toLowerCase()}ed` }),
      });
      onNotice(`Attendance correction ${decision.toLowerCase()}ed.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Decision failed');
    } finally {
      setBusy(false);
    }
  };

  const handleTestDevice = async (deviceId: number, simulateReachable: boolean) => {
    setBusy(true);
    try {
      const endpointUrl = deviceUrlMap[deviceId] || 'https://biometric-gw.internal.nusaqsr.id/v1/punch';
      await apiFetch(`/api/v1/hr/devices/${deviceId}/test`, {
        method: 'POST',
        body: JSON.stringify({ endpointUrl, simulateReachable }),
      });
      onNotice(simulateReachable ? 'Biometric endpoint handshake verified (TESTED_OK).' : 'Device marked disconnected after failed probe.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Device test failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/shifts/assign', {
        method: 'POST',
        body: JSON.stringify(shiftForm),
      });
      onNotice('Shift scheduled and validated against leave conflicts and Indonesian weekly hour limits.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Shift assignment blocked');
    } finally {
      setBusy(false);
    }
  };

  const handleSwapShift = async (shiftId: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/hr/shifts/${shiftId}/swap`, {
        method: 'POST',
        body: JSON.stringify({ swap_with_employee_id: swapTargetId }),
      });
      onNotice('Shift swap executed.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Shift swap failed');
    } finally {
      setBusy(false);
    }
  };

  const calendarDays = useMemo(() => {
    const base = new Date('2026-12-07');
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, []);

  if (page === 'attendance') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Time Clock Terminal (Clock In / Out)" subtitle="Biometric channels remain blocked until endpoint handshake test passes">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs mb-3">
              <select value={clockEmpId} onChange={(e) => setClockEmpId(Number(e.target.value))} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.outlet_code})</option>)}
              </select>
              <select value={clockDevice} onChange={(e) => setClockDevice(e.target.value)} className="min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="MOBILE_ESS">Mobile ESS Web Punch</option>
                <option value="MANUAL_WEB">Manager Terminal</option>
                <option value="BIOMETRIC_FINGERPRINT">Biometric Terminal (Requires Tested OK)</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => handleClock('CLOCK_IN')} className="flex-1 min-h-[36px] bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-medium">
                Clock In
              </button>
              <button type="button" disabled={busy} onClick={() => handleClock('CLOCK_OUT')} className="flex-1 min-h-[36px] bg-slate-900 dark:bg-blue-700 text-white rounded text-xs font-medium">
                Clock Out
              </button>
            </div>
          </SectionCard>

          <SectionCard title="Request Attendance Correction" subtitle="Requires second-person manager approval (Segregation of Duties)">
            <form onSubmit={handleRequestCorrection} className="space-y-2 text-xs">
              <select value={corrAttId} onChange={(e) => setCorrAttId(Number(e.target.value))} className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                {data.attendanceRecords.slice(0, 20).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.attendance_date} · {a.employee_name} ({a.status})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input required placeholder="Audit reason for time correction..." value={corrReason} onChange={(e) => setCorrReason(e.target.value)} className="flex-1 min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                <button type="submit" disabled={busy} className="px-3 min-h-[34px] bg-blue-700 text-white rounded font-medium">Submit</button>
              </div>
            </form>
          </SectionCard>
        </div>

        <SectionCard title="Configurable Biometric & Third-Party Attendance Terminals" subtitle="Do not assume biometric device connectivity until explicitly tested" headerRight={<Cpu className="w-4 h-4 text-slate-400" />}>
          <div className="space-y-2 text-xs">
            {data.devices.map((d) => (
              <div key={d.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{d.device_name} <span className="font-mono text-slate-500">({d.device_code})</span></div>
                  <div className="text-[11px] text-slate-500">{d.notes}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusIndicator kind={d.connection_status === 'TESTED_OK' ? 'success' : d.connection_status === 'UNCONFIGURED' ? 'warning' : 'danger'} label={d.connection_status} />
                  <input
                    placeholder="https://device-collector/v1"
                    value={deviceUrlMap[d.id] ?? d.endpoint_url}
                    onChange={(e) => setDeviceUrlMap({ ...deviceUrlMap, [d.id]: e.target.value })}
                    className="min-h-[30px] px-2 font-mono text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <button type="button" disabled={busy} onClick={() => handleTestDevice(d.id, true)} className="px-2.5 py-1 rounded bg-blue-700 text-white font-medium">
                    Test Handshake
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        {data.attendanceCorrections.length > 0 && (
          <SectionCard title="Attendance Correction Approval Queue (Audit Trail)" subtitle="Maker-Checker enforced">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="text-left py-1.5 px-2">Code</th>
                    <th className="text-left py-1.5 px-2">Employee</th>
                    <th className="text-left py-1.5 px-2">Date</th>
                    <th className="text-left py-1.5 px-2">Requested</th>
                    <th className="text-left py-1.5 px-2">Reason</th>
                    <th className="text-left py-1.5 px-2">Status</th>
                    <th className="text-right py-1.5 px-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.attendanceCorrections.map((c) => (
                    <tr key={c.id}>
                      <td className="py-1.5 px-2 font-mono">{c.correction_code}</td>
                      <td className="py-1.5 px-2 font-medium">{c.employee_name}</td>
                      <td className="py-1.5 px-2 font-mono">{c.attendance_date}</td>
                      <td className="py-1.5 px-2 font-mono">{c.requested_clock_in.slice(11, 16)}–{c.requested_clock_out.slice(11, 16)} ({c.requested_status})</td>
                      <td className="py-1.5 px-2">{c.reason}</td>
                      <td className="py-1.5 px-2"><StatusIndicator kind={c.status === 'APPROVED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'} label={c.status} /></td>
                      <td className="py-1.5 px-2 text-right">
                        {c.status === 'PENDING' && (
                          <div className="inline-flex gap-1.5">
                            <button type="button" onClick={() => handleDecideCorrection(c.id, 'APPROVE')} className="text-emerald-700 font-medium hover:underline">Approve</button>
                            <button type="button" onClick={() => handleDecideCorrection(c.id, 'REJECT')} className="text-rose-700 font-medium hover:underline">Reject</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}

        <SectionCard title="Daily Attendance Log" subtitle="Tracks clock-in/out, break deduction, late arrival, early departure, and overtime minutes">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Date</th>
                  <th className="text-left py-2 px-2">Employee</th>
                  <th className="text-left py-2 px-2">Outlet</th>
                  <th className="text-left py-2 px-2">Clock In / Out</th>
                  <th className="text-right py-2 px-2">Worked</th>
                  <th className="text-right py-2 px-2">Late / OT</th>
                  <th className="text-left py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.attendanceRecords.slice(0, 25).map((a) => (
                  <tr key={a.id}>
                    <td className="py-1.5 px-2 font-mono">{a.attendance_date}</td>
                    <td className="py-1.5 px-2 font-medium">{a.employee_name} <span className="text-slate-400">({a.role_title})</span></td>
                    <td className="py-1.5 px-2">{a.outlet_name}</td>
                    <td className="py-1.5 px-2 font-mono">{a.clock_in_at ? a.clock_in_at.slice(11, 16) : '--'} → {a.clock_out_at ? a.clock_out_at.slice(11, 16) : '--'}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{(a.worked_minutes / 60).toFixed(1)}h</td>
                    <td className="py-1.5 px-2 text-right font-mono">{a.late_minutes > 0 ? `${a.late_minutes}m late` : a.overtime_minutes > 0 ? `+${a.overtime_minutes}m OT` : 'On time'}</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind={a.status === 'PRESENT' ? 'success' : a.status === 'LATE' ? 'warning' : 'danger'} label={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  if (page === 'scheduler') {
    return (
      <div className="space-y-4">
        <SectionCard title="Dynamic Shift Assignment (Leave-Conflict & Labor-Law Guarded)" subtitle="Checks UU Cipta Kerja 40h regular + 18h OT weekly cap & approved leave blocks" headerRight={<Calendar className="w-4 h-4 text-blue-600" />}>
          <form onSubmit={handleAssignShift} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
            <select value={shiftForm.outlet_id} onChange={(e) => setShiftForm({ ...shiftForm, outlet_id: Number(e.target.value) })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
            </select>
            <select value={shiftForm.employee_id} onChange={(e) => setShiftForm({ ...shiftForm, employee_id: Number(e.target.value) })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.outlet_code})</option>)}
            </select>
            <input type="date" value={shiftForm.shift_date} onChange={(e) => setShiftForm({ ...shiftForm, shift_date: e.target.value })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <select value={shiftForm.shift_type} onChange={(e) => setShiftForm({ ...shiftForm, shift_type: e.target.value as 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'PART_TIME' | 'OVERTIME' })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="MORNING">MORNING (08–16)</option>
              <option value="AFTERNOON">AFTERNOON (13–21)</option>
              <option value="NIGHT">NIGHT (15–23)</option>
              <option value="PART_TIME">PART_TIME (4h)</option>
              <option value="OVERTIME">OVERTIME (2h)</option>
            </select>
            <input type="number" step="0.5" min={1} max={12} value={shiftForm.scheduled_hours} onChange={(e) => setShiftForm({ ...shiftForm, scheduled_hours: Number(e.target.value) })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button type="submit" disabled={busy} className="min-h-[34px] bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">Assign Shift</button>
          </form>
        </SectionCard>

        {/* Visual 7-Day Calendar Shift Planner */}
        <SectionCard title="Weekly Visual Calendar Shift Planner (Dec 07 – Dec 13, 2026)" subtitle="Coverage matrix across Morning, Afternoon, Night, and Part-Time blocks">
          <div className="grid grid-cols-1 sm:grid-cols-7 gap-2 text-xs">
            {calendarDays.map((day) => {
              const dayShifts = data.shiftAssignments.filter((s) => s.shift_date === day && s.status !== 'CANCELLED');
              return (
                <div key={day} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 min-h-[160px] flex flex-col">
                  <div className="font-mono font-semibold text-[11px] pb-1.5 mb-1.5 border-b border-slate-200 dark:border-slate-800 flex justify-between">
                    <span>{day.slice(5)}</span>
                    <span className="text-blue-700 dark:text-blue-400">{dayShifts.length} shifts</span>
                  </div>
                  <div className="space-y-1 overflow-y-auto max-h-[180px]">
                    {dayShifts.length === 0 ? (
                      <div className="text-[11px] text-slate-400">Open for scheduling</div>
                    ) : (
                      dayShifts.slice(0, 8).map((s) => (
                        <div key={s.id} className="p-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <div className="font-medium truncate">{s.employee_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{s.shift_type} · {s.start_time}–{s.end_time}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title="Shift Assignments & Swap Desk"
          subtitle="Select a replacement staff member to swap any active shift"
          headerRight={
            <select value={swapTargetId} onChange={(e) => setSwapTargetId(Number(e.target.value))} className="min-h-[30px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.employees.map((e) => <option key={e.id} value={e.id}>Swap target: {e.name}</option>)}
            </select>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-1.5 px-2">Date</th>
                  <th className="text-left py-1.5 px-2">Employee</th>
                  <th className="text-left py-1.5 px-2">Outlet</th>
                  <th className="text-left py-1.5 px-2">Shift</th>
                  <th className="text-right py-1.5 px-2">Hours</th>
                  <th className="text-left py-1.5 px-2">Status</th>
                  <th className="text-right py-1.5 px-2">Swap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.shiftAssignments.slice(0, 20).map((s) => (
                  <tr key={s.id}>
                    <td className="py-1.5 px-2 font-mono">{s.shift_date}</td>
                    <td className="py-1.5 px-2 font-medium">{s.employee_name}</td>
                    <td className="py-1.5 px-2">{s.outlet_name}</td>
                    <td className="py-1.5 px-2 font-mono">{s.shift_type} ({s.start_time}–{s.end_time})</td>
                    <td className="py-1.5 px-2 text-right font-mono">{s.scheduled_hours}h</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind={s.status === 'CANCELLED' ? 'danger' : s.status === 'SWAPPED' ? 'info' : 'success'} label={s.status} /></td>
                    <td className="py-1.5 px-2 text-right">
                      {s.status === 'SCHEDULED' && (
                        <button type="button" disabled={busy} onClick={() => handleSwapShift(s.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1">
                          <RefreshCw className="w-3 h-3" /> Swap
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 6: LEAVE & OVERTIME MANAGEMENT
  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/leaves', { method: 'POST', body: JSON.stringify(leaveForm) });
      onNotice('Leave request submitted with automatic shift conflict scan.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Leave submission failed');
    } finally {
      setBusy(false);
    }
  };

  const decideLeave = async (id: number, decision: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/hr/leaves/${id}/decide`, { method: 'POST', body: JSON.stringify({ decision }) });
      onNotice(`Leave ${decision.toLowerCase()}ed cleanly.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Leave decision blocked');
    } finally {
      setBusy(false);
    }
  };

  const submitOt = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/overtime', { method: 'POST', body: JSON.stringify({ action: 'SUBMIT', ...otForm }) });
      onNotice('Overtime calculated per 1/173 formula and submitted for approval.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Overtime submission failed');
    } finally {
      setBusy(false);
    }
  };

  const decideOt = async (id: number, action: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/overtime', { method: 'POST', body: JSON.stringify({ action, overtime_id: id }) });
      onNotice(`Overtime ${action.toLowerCase()}ed.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Overtime decision blocked');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Submit Leave Request" subtitle="Scans scheduled shifts automatically for conflicts">
          <form onSubmit={submitLeave} className="grid grid-cols-2 gap-2 text-xs">
            <select value={leaveForm.employee_id} onChange={(e) => setLeaveForm({ ...leaveForm, employee_id: Number(e.target.value) })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <select value={leaveForm.leave_type} onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value as 'ANNUAL' | 'SICK' | 'UNPAID' })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="ANNUAL">ANNUAL</option>
              <option value="SICK">SICK</option>
              <option value="UNPAID">UNPAID</option>
              <option value="MATERNITY">MATERNITY</option>
            </select>
            <input type="date" value={leaveForm.start_date} onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <input type="date" value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <input required value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} placeholder="Reason" className="col-span-2 min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button type="submit" disabled={busy} className="col-span-2 min-h-[34px] bg-blue-700 text-white rounded font-medium">Submit Leave</button>
          </form>
        </SectionCard>

        <SectionCard title="Submit Statutory Overtime (Max 4h/Day)" subtitle="Auto-calculates 1/173 × 1.5x (hr 1) & 2.0x (hr 2+)">
          <form onSubmit={submitOt} className="grid grid-cols-2 gap-2 text-xs">
            <select value={otForm.employee_id} onChange={(e) => setOtForm({ ...otForm, employee_id: Number(e.target.value) })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input type="date" value={otForm.overtime_date} onChange={(e) => setOtForm({ ...otForm, overtime_date: e.target.value })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <input type="number" step="0.5" min={0.5} max={4} value={otForm.hours} onChange={(e) => setOtForm({ ...otForm, hours: Number(e.target.value) })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <label className="inline-flex items-center gap-1.5 px-2"><input type="checkbox" checked={otForm.is_holiday} onChange={(e) => setOtForm({ ...otForm, is_holiday: e.target.checked })} /> Public Holiday (2x–4x)</label>
            <input required value={otForm.reason} onChange={(e) => setOtForm({ ...otForm, reason: e.target.value })} placeholder="Operational justification" className="col-span-2 min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button type="submit" disabled={busy} className="col-span-2 min-h-[34px] bg-slate-900 dark:bg-blue-700 text-white rounded font-medium">Log Overtime Claim</button>
          </form>
        </SectionCard>
      </div>

      <SectionCard title="Leave Requests & Shift Conflict Resolution" subtitle="Approving leave releases conflicting scheduled shifts automatically">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Code</th>
                <th className="text-left py-2 px-2">Employee</th>
                <th className="text-left py-2 px-2">Type & Window</th>
                <th className="text-right py-2 px-2">Days</th>
                <th className="text-right py-2 px-2">Shift Conflicts</th>
                <th className="text-left py-2 px-2">Status</th>
                <th className="text-right py-2 px-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.leaveRequests.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5 px-2 font-mono">{l.leave_code}</td>
                  <td className="py-1.5 px-2 font-medium">{l.employee_name}</td>
                  <td className="py-1.5 px-2">{l.leave_type} · {l.start_date} → {l.end_date}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{l.total_days}d</td>
                  <td className="py-1.5 px-2 text-right">
                    <StatusIndicator kind={l.conflict_count > 0 ? 'warning' : 'success'} label={l.conflict_count > 0 ? `${l.conflict_count} conflict` : 'Clear'} />
                  </td>
                  <td className="py-1.5 px-2"><StatusIndicator kind={l.status === 'APPROVED' ? 'success' : l.status === 'REJECTED' ? 'danger' : 'warning'} label={l.status} /></td>
                  <td className="py-1.5 px-2 text-right">
                    {l.status === 'PENDING' && data.access.canManageStaff && (
                      <div className="inline-flex gap-1.5">
                        <button type="button" onClick={() => decideLeave(l.id, 'APPROVE')} className="text-emerald-700 font-medium hover:underline">Approve</button>
                        <button type="button" onClick={() => decideLeave(l.id, 'REJECT')} className="text-rose-700 font-medium hover:underline">Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Overtime Authorizations (Indonesian PP 35/2021)" subtitle="Feeds directly into Monthly Payroll Run" headerRight={<Clock className="w-4 h-4 text-slate-400" />}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Code</th>
                <th className="text-left py-2 px-2">Employee</th>
                <th className="text-left py-2 px-2">Date</th>
                <th className="text-right py-2 px-2">Hours</th>
                <th className="text-right py-2 px-2">Multiplier</th>
                <th className="text-right py-2 px-2">Calculated Pay</th>
                <th className="text-left py-2 px-2">Status</th>
                <th className="text-right py-2 px-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.overtimeRecords.map((o) => (
                <tr key={o.id}>
                  <td className="py-1.5 px-2 font-mono">{o.overtime_code}</td>
                  <td className="py-1.5 px-2 font-medium">{o.employee_name}</td>
                  <td className="py-1.5 px-2 font-mono">{o.overtime_date}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{formatNum(o.hours, 1)}h</td>
                  <td className="py-1.5 px-2 text-right font-mono">{o.rate_multiplier}x</td>
                  <td className="py-1.5 px-2 text-right font-mono font-medium">{formatIDR(o.calculated_pay_idr)}</td>
                  <td className="py-1.5 px-2"><StatusIndicator kind={o.status === 'APPROVED' ? 'success' : o.status === 'REJECTED' ? 'danger' : 'warning'} label={o.status} /></td>
                  <td className="py-1.5 px-2 text-right">
                    {o.status === 'PENDING' && data.access.canManageStaff && (
                      <div className="inline-flex gap-1.5">
                        <button type="button" onClick={() => decideOt(o.id, 'APPROVE')} className="text-emerald-700 font-medium hover:underline">Approve</button>
                        <button type="button" onClick={() => decideOt(o.id, 'REJECT')} className="text-rose-700 font-medium hover:underline">Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
