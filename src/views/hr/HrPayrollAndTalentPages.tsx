import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { HrHealthResponse, HrWorkforceOverviewResponse } from '../../types/platform';
import { Award, BookOpen, Calculator, FileText, GraduationCap, Lock, Play, ShieldCheck } from 'lucide-react';

interface TalentProps {
  page: 'payroll' | 'performance' | 'training' | 'analytics';
  data: HrWorkforceOverviewResponse;
  health: HrHealthResponse | null;
  darkMode: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function HrPayrollAndTalentPages({ page, data, health, darkMode, onRefresh, onNotice, onError }: TalentProps) {
  const [busy, setBusy] = useState(false);
  const [payYm, setPayYm] = useState(data.activePayrollPeriod?.period_ym || '2026-12');
  const [selectedSlipId, setSelectedSlipId] = useState<number | null>(data.payslips[0]?.id ?? null);

  // Performance form
  const [perfForm, setPerfForm] = useState({
    employee_id: data.employees[0]?.id ?? 1,
    review_period: '2026-H2',
    kpi_score: 88,
    competency_score: 86,
    attendance_score: 96,
    promotion_recommended: false,
    notes: '',
  });

  // Training form
  const [trainForm, setTrainForm] = useState({
    employee_id: data.employees[0]?.id ?? 1,
    program_name: 'HACCP Food Hygiene Refresher',
    category: 'HYGIENE_HACCP' as 'FOOD_SAFETY' | 'HYGIENE_HACCP' | 'POS_SYSTEM' | 'SERVICE_EXCELLENCE' | 'LEADERSHIP' | 'WORK_SAFETY',
    expiry_date: '2027-12-31',
    hours: 8,
    score: 92,
    competency_level: 'PROFICIENT' as 'NOVICE' | 'COMPETENT' | 'PROFICIENT' | 'EXPERT',
  });

  // 10-case acceptance tests
  const [testSuite, setTestSuite] = useState<{
    passed: number;
    total: number;
    allPassed: boolean;
    results: Array<{ id: string; name: string; status: string; detail: string; durationMs: number }>;
  } | null>(null);

  const handleRunPayroll = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/payroll/calculate', {
        method: 'POST',
        body: JSON.stringify({ periodYm: payYm }),
      });
      onNotice(`Reproducible payroll calculated for ${payYm} with BPJS & PMK 168/2023 PPh 21 TER.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Payroll calculation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDecidePayroll = async (periodId: number, action: 'APPROVE' | 'PAY_AND_POST_GL') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/hr/payroll/${periodId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      onNotice(
        action === 'APPROVE'
          ? 'Payroll period approved (SoD verified).'
          : 'Payroll settled & posted atomically to Finance GL (6101/1101/2102/2201) + Central DJP PPh 21.'
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Payroll workflow failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPerformance = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/performance', { method: 'POST', body: JSON.stringify(perfForm) });
      onNotice('Performance evaluation recorded with transparent 50/30/20 weighted formula.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Performance evaluation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/hr/training', { method: 'POST', body: JSON.stringify(trainForm) });
      onNotice('Training certification recorded.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Training log failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunTests = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<NonNullable<typeof testSuite>>('/api/v1/hr/run-acceptance-tests', { method: 'POST' });
      setTestSuite(res);
      onNotice(`HRIS Acceptance Suite: ${res.passed}/${res.total} PASSED.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Test suite failed');
    } finally {
      setBusy(false);
    }
  };

  if (page === 'payroll') {
    if (!data.access.canViewPayroll) {
      return (
        <SectionCard title="Confidential Payroll Engine — Access Restricted" subtitle="Section M Security Enforcement">
          <div className="p-6 text-center space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <Lock className="w-8 h-8 mx-auto text-amber-600" />
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">Role '{data.access.actorRole}' does not have payroll clearance.</div>
            <p>Switch to OWNER, FINANCE, or MANAGEMENT in the top bar to calculate payroll, approve BPJS/PPh 21 runs, and post GL journals.</p>
          </div>
        </SectionCard>
      );
    }

    const ap = data.activePayrollPeriod;
    const selectedSlip = data.payslips.find((s) => s.id === selectedSlipId) || data.payslips[0];
    const selectedRec = selectedSlip ? data.payrollRecords.find((r) => r.employee_id === selectedSlip.employee_id) : null;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold">Payroll Period:</span>
            <input type="month" value={payYm} onChange={(e) => setPayYm(e.target.value)} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            {ap && <StatusIndicator kind={ap.status === 'PAID' ? 'success' : ap.status === 'APPROVED' ? 'info' : 'warning'} label={`${ap.status} · v${ap.calculation_version} (${ap.rule_version})`} />}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={handleRunPayroll} className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5" /> Calculate / Recalculate
            </button>
            {ap && ap.status === 'CALCULATED' && (
              <button type="button" disabled={busy} onClick={() => handleDecidePayroll(ap.id, 'APPROVE')} className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded">
                Approve Payroll (SoD)
              </button>
            )}
            {ap && ap.status === 'APPROVED' && (
              <button type="button" disabled={busy} onClick={() => handleDecidePayroll(ap.id, 'PAY_AND_POST_GL')} className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-emerald-700 text-white rounded">
                Disburse & Post GL (6101)
              </button>
            )}
          </div>
        </div>

        {ap && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <StatCard label="Gross Earnings" value={formatIDR(ap.total_gross_idr, true)} subtext={`${ap.employee_count} active employees`} tone="primary" />
            <StatCard label="Employee Deductions" value={formatIDR(ap.total_employee_deductions_idr, true)} subtext="BPJS Emp (4%) + PPh 21" tone="warning" />
            <StatCard label="PPh 21 TER (DJP)" value={formatIDR(ap.total_pph21_idr, true)} subtext="PMK 168/2023 Cat A/B/C" tone="default" />
            <StatCard label="Employer BPJS Share" value={formatIDR(ap.total_employer_contributions_idr, true)} subtext="11.24% (Kes/JKK/JKM/JHT/JP)" tone="primary" />
            <StatCard label="Net Take-Home Pay" value={formatIDR(ap.total_net_pay_idr, true)} subtext={ap.journal_entry_id ? `GL Posted #${ap.journal_entry_id}` : 'Pending GL settlement'} tone="success" />
          </div>
        )}

        <SectionCard title="Employee Payroll Register (Reproducible Component Breakdown)" subtitle="Separates Gross Pay, Employee Deductions, PPh 21 TER, Employer BPJS, and Net Take-Home Pay">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Emp</th>
                  <th className="text-left py-2 px-2">Outlet / PTKP</th>
                  <th className="text-right py-2 px-2">Base + Allow</th>
                  <th className="text-right py-2 px-2">OT + Bonus</th>
                  <th className="text-right py-2 px-2">Gross Pay</th>
                  <th className="text-right py-2 px-2">BPJS Emp</th>
                  <th className="text-right py-2 px-2">PPh 21 TER</th>
                  <th className="text-right py-2 px-2">Net Pay</th>
                  <th className="text-right py-2 px-2">Empr BPJS</th>
                  <th className="text-right py-2 px-2">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.payrollRecords.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 px-2 font-medium">{r.employee_name} <span className="text-[11px] text-slate-400">({r.role_title})</span></td>
                    <td className="py-1.5 px-2">{r.outlet_name} · <span className="font-mono">{r.ptkp_status}</span></td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatIDR(r.base_salary_idr + r.fixed_allowance_idr + r.variable_allowance_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatIDR(r.overtime_pay_idr + r.incentive_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold">{formatIDR(r.gross_pay_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-amber-700">{formatIDR(r.bpjs_kes_emp_idr + r.bpjs_jht_emp_idr + r.bpjs_jp_emp_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatIDR(r.pph21_idr)} ({r.pph21_ter_rate_pct}%)</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">{formatIDR(r.net_pay_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono text-blue-700 dark:text-blue-400">{formatIDR(r.total_employer_contrib_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatIDR(r.total_employer_cost_idr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Secure Digital Payslip Viewer" subtitle="Select employee payslip for tokenized statement">
            <div className="space-y-3 text-xs">
              <select
                value={selectedSlip?.id ?? ''}
                onChange={(e) => setSelectedSlipId(Number(e.target.value))}
                className="w-full min-h-[36px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {data.payslips.map((s) => (
                  <option key={s.id} value={s.id}>{s.payslip_number} — {s.employee_name} ({formatIDR(s.net_pay_idr)})</option>
                ))}
              </select>
              {selectedSlip && selectedRec && (
                <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                  <div className="flex justify-between font-semibold border-b border-slate-200 dark:border-slate-800 pb-1.5">
                    <span>Payslip {selectedSlip.payslip_number}</span>
                    <span>{selectedSlip.period_ym}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-y-1 font-mono text-[11px]">
                    <span>Base Salary:</span><span className="text-right">{formatIDR(selectedRec.base_salary_idr)}</span>
                    <span>Fixed + Shift Allowances:</span><span className="text-right">{formatIDR(selectedRec.fixed_allowance_idr + selectedRec.variable_allowance_idr)}</span>
                    <span>Approved OT + Performance:</span><span className="text-right">{formatIDR(selectedRec.overtime_pay_idr + selectedRec.incentive_idr)}</span>
                    <span className="font-semibold">Gross Earnings:</span><span className="text-right font-semibold">{formatIDR(selectedRec.gross_pay_idr)}</span>
                    <span>BPJS Kesehatan Emp (1%):</span><span className="text-right text-rose-600">−{formatIDR(selectedRec.bpjs_kes_emp_idr)}</span>
                    <span>BPJS JHT + JP Emp (3%):</span><span className="text-right text-rose-600">−{formatIDR(selectedRec.bpjs_jht_emp_idr + selectedRec.bpjs_jp_emp_idr)}</span>
                    <span>PPh 21 TER ({selectedRec.pph21_ter_rate_pct}%):</span><span className="text-right text-rose-600">−{formatIDR(selectedRec.pph21_idr)}</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 pt-1 border-t">Net Take-Home Pay:</span>
                    <span className="text-right font-bold text-emerald-700 dark:text-emerald-400 pt-1 border-t">{formatIDR(selectedRec.net_pay_idr)}</span>
                    <span className="text-slate-500">Employer BPJS Paid Separately:</span><span className="text-right text-slate-500">{formatIDR(selectedRec.total_employer_contrib_idr)}</span>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Configured Indonesian Statutory & Payroll Components" subtitle="Versioned rules (PMK 168/2023 TER, BPJS 11.24%, PP 35/2021 OT)">
            <div className="overflow-y-auto max-h-[260px] space-y-2 text-xs">
              {data.complianceRules.map((r) => (
                <div key={r.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between font-medium">
                    <span>{r.rule_name}</span>
                    <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400">{r.version_tag}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{r.jurisdiction}</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  if (page === 'performance') {
    return (
      <div className="space-y-4">
        <SectionCard title="Transparent KPI & Competency Evaluation" subtitle="Deterministic 50% KPI / 30% Competency / 20% Attendance weighting — zero opaque black-box scoring" headerRight={<Award className="w-4 h-4 text-blue-600" />}>
          <form onSubmit={handleAddPerformance} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
            <select value={perfForm.employee_id} onChange={(e) => setPerfForm({ ...perfForm, employee_id: Number(e.target.value) })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <div>
              <label className="block text-[10px] text-slate-500">KPI Score (50%)</label>
              <input type="number" min={0} max={100} value={perfForm.kpi_score} onChange={(e) => setPerfForm({ ...perfForm, kpi_score: Number(e.target.value) })} className="w-full min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Competency (30%)</label>
              <input type="number" min={0} max={100} value={perfForm.competency_score} onChange={(e) => setPerfForm({ ...perfForm, competency_score: Number(e.target.value) })} className="w-full min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500">Attendance (20%)</label>
              <input type="number" min={0} max={100} value={perfForm.attendance_score} onChange={(e) => setPerfForm({ ...perfForm, attendance_score: Number(e.target.value) })} className="w-full min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            </div>
            <label className="inline-flex items-center gap-1.5 min-h-[34px]"><input type="checkbox" checked={perfForm.promotion_recommended} onChange={(e) => setPerfForm({ ...perfForm, promotion_recommended: e.target.checked })} /> Recommend Promotion</label>
            <button type="submit" disabled={busy} className="min-h-[34px] bg-blue-700 text-white rounded font-medium">Save Evaluation</button>
          </form>
        </SectionCard>

        <SectionCard title="Performance Reviews, PIP Plans & Promotion Pipeline" subtitle="Objective supervisor reviews linked to payroll performance bonus">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Review</th>
                  <th className="text-left py-2 px-2">Employee</th>
                  <th className="text-right py-2 px-2">KPI / Comp / Att</th>
                  <th className="text-right py-2 px-2">Overall</th>
                  <th className="text-left py-2 px-2">Outcome</th>
                  <th className="text-left py-2 px-2">PIP / Promotion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.performanceReviews.map((p) => (
                  <tr key={p.id}>
                    <td className="py-1.5 px-2 font-mono">{p.review_code} ({p.review_period})</td>
                    <td className="py-1.5 px-2 font-medium">{p.employee_name} <span className="text-slate-400">({p.outlet_name})</span></td>
                    <td className="py-1.5 px-2 text-right font-mono">{p.kpi_score} / {p.competency_score} / {p.attendance_score}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold">{p.overall_rating}</td>
                    <td className="py-1.5 px-2">
                      <StatusIndicator kind={p.review_outcome === 'EXCEEDS' ? 'success' : p.review_outcome === 'MEETS' ? 'info' : 'danger'} label={p.review_outcome} />
                    </td>
                    <td className="py-1.5 px-2 text-[11px]">
                      {p.pip_required ? <span className="text-rose-700 font-medium">PIP: {p.pip_plan}</span> : p.promotion_recommended ? <span className="text-emerald-700 font-medium">Promotion Ready</span> : 'Nominal'}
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

  if (page === 'training') {
    return (
      <div className="space-y-4">
        <SectionCard title="Record Training & Food Safety Certification" subtitle="Tracks HACCP hygiene, POS mastery, and expiry alerts" headerRight={<GraduationCap className="w-4 h-4 text-blue-600" />}>
          <form onSubmit={handleAddTraining} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
            <select value={trainForm.employee_id} onChange={(e) => setTrainForm({ ...trainForm, employee_id: Number(e.target.value) })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input required value={trainForm.program_name} onChange={(e) => setTrainForm({ ...trainForm, program_name: e.target.value })} placeholder="Program Name" className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <select value={trainForm.category} onChange={(e) => setTrainForm({ ...trainForm, category: e.target.value as 'FOOD_SAFETY' | 'HYGIENE_HACCP' | 'POS_SYSTEM' })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="HYGIENE_HACCP">HYGIENE_HACCP</option>
              <option value="FOOD_SAFETY">FOOD_SAFETY</option>
              <option value="POS_SYSTEM">POS_SYSTEM</option>
              <option value="SERVICE_EXCELLENCE">SERVICE_EXCELLENCE</option>
              <option value="LEADERSHIP">LEADERSHIP</option>
            </select>
            <input type="date" value={trainForm.expiry_date} onChange={(e) => setTrainForm({ ...trainForm, expiry_date: e.target.value })} className="min-h-[34px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <select value={trainForm.competency_level} onChange={(e) => setTrainForm({ ...trainForm, competency_level: e.target.value as 'COMPETENT' | 'PROFICIENT' | 'EXPERT' })} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="COMPETENT">COMPETENT</option>
              <option value="PROFICIENT">PROFICIENT</option>
              <option value="EXPERT">EXPERT</option>
            </select>
            <button type="submit" disabled={busy} className="min-h-[34px] bg-blue-700 text-white rounded font-medium">Log Certification</button>
          </form>
        </SectionCard>

        <SectionCard title="Certification & Competency Matrix" subtitle="Mandatory QSR food handling, cash register & safety readiness">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Cert #</th>
                  <th className="text-left py-2 px-2">Employee</th>
                  <th className="text-left py-2 px-2">Program & Category</th>
                  <th className="text-left py-2 px-2">Competency</th>
                  <th className="text-right py-2 px-2">Score</th>
                  <th className="text-left py-2 px-2">Expiry</th>
                  <th className="text-left py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.trainingRecords.map((t) => (
                  <tr key={t.id}>
                    <td className="py-1.5 px-2 font-mono">{t.certification_no}</td>
                    <td className="py-1.5 px-2 font-medium">{t.employee_name} <span className="text-slate-400">({t.outlet_name})</span></td>
                    <td className="py-1.5 px-2">{t.program_name} <span className="text-[11px] font-mono text-slate-500">[{t.category}]</span></td>
                    <td className="py-1.5 px-2 font-mono">{t.competency_level}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{t.score}%</td>
                    <td className="py-1.5 px-2 font-mono">{t.expiry_date || 'No expiry'}</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind={t.status === 'ACTIVE' ? 'success' : 'warning'} label={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 10: WORKFORCE ANALYTICS, HEALTH MONITOR, SPECS, API & USER GUIDE
  const k = data.kpis;
  const prodChart = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 60, right: 20, top: 24, bottom: 26 },
    xAxis: { type: 'category' as const, data: data.staffingRecommendations.map((r) => r.outletCode), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1000)}k` } },
    series: [
      { name: 'Sales / Labor Hour (IDR)', type: 'bar' as const, itemStyle: { color: '#059669' }, data: data.staffingRecommendations.map((r) => Math.round(r.salesPerLaborHourIdr)) },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Labor Cost % Net Sales" value={formatPct(k.laborCostPct)} subtext="Target QSR range <= 16.0%" tone={k.laborCostPct <= 16 ? 'success' : 'warning'} />
        <StatCard label="Sales / Labor Hour" value={formatIDR(k.salesPerLaborHourIdr)} subtext="Net Sales / Total Labor Hours" tone="primary" />
        <StatCard label="Orders / Employee" value={`${formatNum(k.ordersPerEmployee)} /mo`} subtext="Outlet throughput productivity" tone="success" />
        <StatCard label="Schedule Adherence" value={formatPct(k.scheduleAdherencePct)} subtext={`Utilization ${formatPct(k.laborUtilizationPct)}`} tone="primary" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Sales per Labor Hour by Outlet" subtitle="Live efficiency ratio comparing outlet revenue output against worked hours">
          <EChartBox option={prodChart} height={240} darkMode={darkMode} ariaLabel="Sales per labor hour by outlet chart" />
        </SectionCard>

        <SectionCard
          title="Module Health Monitor (RASAOPS_HRIS) & 10 Automated Acceptance Tests"
          subtitle="Savepoint-isolated verification of onboarding, SoD, conflicts, BPJS/PPh 21, GL posting & RBAC"
          headerRight={
            <button type="button" disabled={busy} onClick={handleRunTests} className="min-h-[32px] px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded text-xs font-medium inline-flex items-center gap-1">
              <Play className="w-3.5 h-3.5" /> Run 10 HRIS Tests
            </button>
          }
        >
          {health && (
            <div className="grid grid-cols-2 gap-2 text-xs mb-3">
              <div className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between"><span>Health Status</span><StatusIndicator kind={health.status === 'HEALTHY' ? 'success' : 'warning'} label={health.status} /></div>
              <div className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between"><span>Payroll Math Errors</span><span className="font-mono font-semibold">{health.metrics.payrollMathMismatches}</span></div>
              <div className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between"><span>Leave-Shift Conflicts</span><span className="font-mono font-semibold">{health.metrics.activeLeaveShiftConflicts}</span></div>
              <div className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between"><span>Compliance Rules</span><span className="font-mono font-semibold">{health.metrics.complianceRulesConfigured}</span></div>
            </div>
          )}
          {testSuite ? (
            <div className="space-y-1.5 max-h-[190px] overflow-y-auto text-xs">
              {testSuite.results.map((t) => (
                <div key={t.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold mr-1.5">{t.id}</span>
                    <span>{t.name}</span>
                    <div className="text-[11px] text-slate-500">{t.detail}</div>
                  </div>
                  <StatusIndicator kind={t.status === 'PASS' ? 'success' : 'danger'} label={t.status} />
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">Click "Run 10 HRIS Tests" to execute full savepoint-isolated verification across onboarding, attendance SoD, shift conflicts, Indonesian payroll & GL posting.</div>
          )}
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <SectionCard title="Payroll Calculation Specification" subtitle="Indonesian Statutory Standards" headerRight={<FileText className="w-4 h-4 text-blue-600" />}>
          <ul className="space-y-1.5 list-disc pl-4 text-slate-600 dark:text-slate-300">
            <li><strong>Hourly Overtime (PP 35/2021)</strong>: Base Hourly = (Base + Fixed Allowance) / 173; Weekday 1.5x Hr 1, 2.0x Hr 2+; Holiday 2x/3x/4x.</li>
            <li><strong>Employer BPJS (11.24%)</strong>: Kes 4% (cap 12M) + JKK 1.24% + JKM 0.30% + JHT 3.70% + JP 2% (cap 10.04M).</li>
            <li><strong>Employee Deductions</strong>: BPJS Kes 1% + JHT 2% + JP 1% + Absence pro-rata + PPh 21 TER (PMK 168/2023 Cat A/B/C).</li>
            <li><strong>GL Accounting Link</strong>: Dr 6101 (Gross + Empr BPJS) = Cr 1101 (Net) + Cr 2102 (BPJS) + Cr 2201 (PPh 21).</li>
          </ul>
        </SectionCard>

        <SectionCard title="HRIS API Reference" subtitle="Mounted under /api/v1/hr/*" headerRight={<BookOpen className="w-4 h-4 text-blue-600" />}>
          <ul className="space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-300">
            <li>GET  /api/v1/hr/overview</li>
            <li>GET  /api/v1/hr/health</li>
            <li>POST /api/v1/hr/employees &amp; /transfer</li>
            <li>POST /api/v1/hr/attendance/clock &amp; /corrections</li>
            <li>POST /api/v1/hr/devices/:id/test</li>
            <li>POST /api/v1/hr/shifts/assign &amp; /:id/swap</li>
            <li>POST /api/v1/hr/leaves &amp; /:id/decide</li>
            <li>POST /api/v1/hr/payroll/calculate &amp; /:id/decide</li>
          </ul>
        </SectionCard>

        <SectionCard title="Operational User Guide" subtitle="Multi-Outlet Workflow" headerRight={<ShieldCheck className="w-4 h-4 text-emerald-600" />}>
          <ol className="space-y-1.5 list-decimal pl-4 text-slate-600 dark:text-slate-300">
            <li>Onboard staff in <strong>Directory</strong> with PTKP, contract, &amp; encrypted PII.</li>
            <li>Test biometric collectors in <strong>Attendance</strong> before enabling terminal sync.</li>
            <li>Schedule weekly shifts in <strong>Shift Scheduler</strong>; collisions &amp; &gt;58h weeks auto-block.</li>
            <li>Run <strong>Payroll</strong> (Finance/Owner), approve with second actor (SoD), and settle to GL.</li>
          </ol>
        </SectionCard>
      </div>
    </div>
  );
}
