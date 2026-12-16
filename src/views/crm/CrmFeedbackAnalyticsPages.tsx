import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { CrmHealthResponse, CrmOverviewResponse } from '../../types/platform';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Play,
  ShieldCheck,
  Star,
} from 'lucide-react';

interface FeedbackAnalyticsProps {
  page: 'feedback' | 'analytics';
  data: CrmOverviewResponse;
  health: CrmHealthResponse | null;
  darkMode: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

interface CrmTestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
  durationMs: number;
}

export function CrmFeedbackAnalyticsPages({
  page,
  data,
  health,
  darkMode,
  onRefresh,
  onNotice,
  onError,
}: FeedbackAnalyticsProps) {
  const [busy, setBusy] = useState(false);

  // Feedback form
  const [fbForm, setFbForm] = useState({
    customer_id: data.customers[0]?.id ?? 1,
    outlet_id: data.outlets[0]?.id ?? 1,
    rating: 5,
    channel: 'QR_RECEIPT' as 'POS' | 'QR_RECEIPT' | 'WHATSAPP' | 'WEB' | 'DELIVERY_APP',
    category: 'FOOD_QUALITY' as 'FOOD_QUALITY' | 'SPEED' | 'SERVICE' | 'CLEANLINESS' | 'VALUE',
    comment: '',
  });

  // Complaint form
  const [cmpForm, setCmpForm] = useState({
    customer_id: data.customers[0]?.id ?? 1,
    outlet_id: data.outlets[0]?.id ?? 1,
    category: 'WAIT_TIME' as 'ORDER_ACCURACY' | 'FOOD_SAFETY' | 'WAIT_TIME' | 'BILLING_REFUND' | 'STAFF_SERVICE',
    severity: 'MEDIUM' as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    subject: '',
    description: '',
    refund_request_idr: 0,
  });

  // Resolution state
  const [resolveTargetId, setResolveTargetId] = useState<number | null>(null);
  const [resolveForm, setResolveForm] = useState({
    status: 'RESOLVED' as 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED' | 'CLOSED',
    service_recovery_type: 'VOUCHER' as 'NONE' | 'APOLOGY' | 'VOUCHER' | 'PARTIAL_REFUND' | 'FULL_REFUND' | 'POINTS_COMP',
    recovery_value: 25000,
    resolution_notes: 'Issued service recovery compensation and notified outlet lead.',
  });

  // 11-Test Suite runner
  const [testRun, setTestRun] = useState<{
    passed: number;
    total: number;
    allPassed: boolean;
    executedAt: string;
    results: CrmTestResult[];
  } | null>(null);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/crm/feedback', {
        method: 'POST',
        body: JSON.stringify(fbForm),
      });
      setFbForm({ ...fbForm, comment: '' });
      onNotice('Customer feedback logged with automated sentiment tagging.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Feedback submission failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmpForm.subject.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/v1/crm/complaints', {
        method: 'POST',
        body: JSON.stringify(cmpForm),
      });
      setCmpForm({ ...cmpForm, subject: '', description: '' });
      onNotice('Complaint logged with SLA timer and escalation routing.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Complaint submission failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTargetId) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/crm/complaints/${resolveTargetId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ ...resolveForm, response_minutes: 18 }),
      });
      setResolveTargetId(null);
      onNotice('Complaint updated and service recovery executed.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Complaint resolution failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunAcceptanceTests = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<NonNullable<typeof testRun>>('/api/v1/crm/run-acceptance-tests', {
        method: 'POST',
      });
      setTestRun(res);
      onNotice(`CRM Acceptance Suite completed: ${res.passed}/${res.total} passed.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Acceptance suite failed');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // PAGE 9: CUSTOMER FEEDBACK & COMPLAINT SERVICE RECOVERY
  // ============================================================================
  if (page === 'feedback') {
    const avgRating =
      data.feedback.length > 0
        ? (data.feedback.reduce((s, f) => s + f.rating, 0) / data.feedback.length).toFixed(2)
        : '—';
    const openComplaints = data.complaints.filter((c) => !['RESOLVED', 'CLOSED'].includes(c.status)).length;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Avg CSAT Score" value={`${avgRating} / 5.0`} subtext={`${data.feedback.length} ratings`} tone="success" />
          <StatCard label="Open Complaints" value={openComplaints} subtext="SLA monitored cases" tone={openComplaints > 0 ? 'warning' : 'success'} />
          <StatCard
            label="Positive Feedback"
            value={data.feedback.filter((f) => f.sentiment_label === 'POSITIVE').length}
            subtext="4–5 Star responses"
            tone="primary"
          />
          <StatCard
            label="Service Recoveries"
            value={data.complaints.filter((c) => c.service_recovery_type !== 'NONE').length}
            subtext="Vouchers / Points / Refunds"
            tone="default"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Capture Customer Feedback" subtitle="POS receipt QR, WhatsApp & delivery rating intake">
            <form onSubmit={handleSubmitFeedback} className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Customer</label>
                <select
                  value={fbForm.customer_id}
                  onChange={(e) => setFbForm({ ...fbForm, customer_id: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Outlet</label>
                <select
                  value={fbForm.outlet_id}
                  onChange={(e) => setFbForm({ ...fbForm, outlet_id: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Rating (1–5)</label>
                <select
                  value={fbForm.rating}
                  onChange={(e) => setFbForm({ ...fbForm, rating: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} Stars
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <select
                  value={fbForm.category}
                  onChange={(e) => setFbForm({ ...fbForm, category: e.target.value as typeof fbForm.category })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="FOOD_QUALITY">FOOD_QUALITY</option>
                  <option value="SPEED">SPEED</option>
                  <option value="SERVICE">SERVICE</option>
                  <option value="CLEANLINESS">CLEANLINESS</option>
                  <option value="VALUE">VALUE</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Comment</label>
                <input
                  value={fbForm.comment}
                  onChange={(e) => setFbForm({ ...fbForm, comment: e.target.value })}
                  placeholder="Customer verbatim feedback..."
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 inline-flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5" />
                  Save Feedback
                </button>
              </div>
            </form>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 max-h-60 overflow-y-auto text-xs">
              {data.feedback.map((fb) => (
                <div key={fb.id} className="p-2.5 rounded border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">
                      {fb.customer_name || 'Guest'} · {fb.outlet_name}
                    </span>
                    <StatusIndicator
                      kind={
                        fb.sentiment_label === 'POSITIVE'
                          ? 'success'
                          : fb.sentiment_label === 'NEUTRAL'
                            ? 'warning'
                            : 'danger'
                      }
                      label={`${fb.rating}/5 · ${fb.sentiment_label}`}
                    />
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{fb.comment}</div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Complaint Escalation & Service Recovery Desk" subtitle="SLA tracking with automated recovery voucher or bonus points">
            <form onSubmit={handleCreateComplaint} className="grid grid-cols-2 gap-3 text-xs mb-4">
              <div>
                <label className="block font-medium mb-1">Customer</label>
                <select
                  value={cmpForm.customer_id}
                  onChange={(e) => setCmpForm({ ...cmpForm, customer_id: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Severity & SLA</label>
                <select
                  value={cmpForm.severity}
                  onChange={(e) => setCmpForm({ ...cmpForm, severity: e.target.value as typeof cmpForm.severity })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="LOW">LOW (120m SLA)</option>
                  <option value="MEDIUM">MEDIUM (120m SLA)</option>
                  <option value="HIGH">HIGH (60m SLA · L2)</option>
                  <option value="CRITICAL">CRITICAL (30m SLA · L3 Escalated)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-medium mb-1">Subject *</label>
                <input
                  required
                  value={cmpForm.subject}
                  onChange={(e) => setCmpForm({ ...cmpForm, subject: e.target.value })}
                  placeholder="e.g. Missing spicy mayo on delivery combo"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 rounded bg-amber-600 text-white font-medium hover:bg-amber-700 inline-flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Log Complaint
                </button>
              </div>
            </form>

            {resolveTargetId && (
              <form
                onSubmit={handleResolveComplaint}
                className="mb-3 p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-2 text-xs"
              >
                <div className="font-semibold">Resolve Complaint #{resolveTargetId} & Execute Recovery</div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={resolveForm.status}
                    onChange={(e) => setResolveForm({ ...resolveForm, status: e.target.value as typeof resolveForm.status })}
                    className="px-2 py-1 rounded border bg-white dark:bg-slate-950"
                  >
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="ESCALATED">ESCALATED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                  <select
                    value={resolveForm.service_recovery_type}
                    onChange={(e) =>
                      setResolveForm({
                        ...resolveForm,
                        service_recovery_type: e.target.value as typeof resolveForm.service_recovery_type,
                      })
                    }
                    className="px-2 py-1 rounded border bg-white dark:bg-slate-950"
                  >
                    <option value="VOUCHER">Issue Recovery Voucher</option>
                    <option value="POINTS_COMP">Grant Points Comp</option>
                    <option value="APOLOGY">Apology Only</option>
                  </select>
                  <input
                    type="number"
                    value={resolveForm.recovery_value}
                    onChange={(e) => setResolveForm({ ...resolveForm, recovery_value: Number(e.target.value) })}
                    className="px-2 py-1 rounded border bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setResolveTargetId(null)} className="px-2 py-1 border rounded">
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className="px-2.5 py-1 bg-blue-700 text-white rounded font-medium">
                    Confirm Recovery
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {data.complaints.map((c) => (
                <div key={c.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{c.complaint_code}</span>
                      <span className="ml-2 font-medium">{c.subject}</span>
                    </div>
                    <StatusIndicator
                      kind={c.status === 'RESOLVED' || c.status === 'CLOSED' ? 'success' : c.severity === 'CRITICAL' ? 'danger' : 'warning'}
                      label={`${c.status} (${c.severity})`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {c.customer_name || 'Guest'} · SLA {c.sla_target_minutes}m · Recovery: {c.service_recovery_type}
                      {c.recovery_voucher_code ? ` (${c.recovery_voucher_code})` : ''}
                    </span>
                    {c.status !== 'RESOLVED' && c.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => setResolveTargetId(c.id)}
                        className="text-blue-700 dark:text-blue-400 font-medium underline"
                      >
                        Resolve / Recover
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  // ============================================================================
  // PAGE 10: CRM ANALYTICS, MODULE HEALTH, 11 ACCEPTANCE TESTS & GOVERNANCE
  // ============================================================================
  const clvChartOption = {
    tooltip: { trigger: 'axis' as const },
    legend: {
      data: ['Historical Cohort Spend', 'Members'],
      textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 },
    },
    grid: { left: 60, right: 40, top: 36, bottom: 52 },
    xAxis: {
      type: 'category' as const,
      data: data.segments.map((s) => s.segment_name),
      axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 10, rotate: 18 },
    },
    yAxis: [
      {
        type: 'value' as const,
        axisLabel: {
          color: darkMode ? '#94a3b8' : '#475569',
          fontSize: 10,
          formatter: (v: number) => `${Math.round(v / 1000000)}M`,
        },
        splitLine: { lineStyle: { color: darkMode ? '#1e293b' : '#e2e8f0' } },
      },
      {
        type: 'value' as const,
        axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 10 },
      },
    ],
    series: [
      {
        name: 'Historical Cohort Spend',
        type: 'bar' as const,
        data: data.segments.map((s) => s.total_monetary_idr),
        itemStyle: { color: '#059669', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'Members',
        type: 'line' as const,
        yAxisIndex: 1,
        data: data.segments.map((s) => s.member_count),
        itemStyle: { color: '#1d4ed8' },
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          label="Customer Retention"
          value={formatPct(data.kpis.retentionRatePct)}
          tone="success"
        />
        <StatCard
          label="Churn Risk Rate"
          value={formatPct(data.kpis.churnRatePct)}
          tone={data.kpis.churnRatePct > 35 ? 'danger' : 'warning'}
        />
        <StatCard
          label="Voucher Redemption"
          value={formatPct(data.kpis.redemptionRatePct)}
          tone="primary"
        />
        <StatCard
          label="Campaign Conversion"
          value={formatPct(data.kpis.campaignConversionPct)}
          tone="success"
        />
      </div>

      <SectionCard
        title="Segment Spend & Retention Cohort Chart"
        subtitle="Realized historical customer spend by RFM segment"
      >
        <EChartBox option={clvChartOption} height={260} darkMode={darkMode} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Module Health Monitor (RASAOPS_CRM)"
          subtitle="Live structural verification for deduplication, ledger parity & active RFM definitions"
          headerRight={
            health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={health.status}
              />
            )
          }
        >
          {health ? (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Active Non-Anon Customers</div>
                <div className="font-mono font-bold text-base">{formatNum(health.metrics.totalCustomers)}</div>
              </div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Duplicate Normalized Phones</div>
                <div className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                  {health.metrics.duplicatePhoneCount}
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Account vs Customer Balance Diff</div>
                <div className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                  {health.metrics.accountBalanceMismatches}
                </div>
              </div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Ledger Parity Mismatches</div>
                <div className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                  {health.metrics.ledgerMismatches}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500">Checking module health...</div>
          )}
        </SectionCard>

        <SectionCard
          title="Customer Data Governance & Architecture"
          subtitle="UU PDP compliance, role-based PII masking & separation from accounting/POS engines"
        >
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Controlled Deduplication:</strong> Indonesian phone normalization (+62/08x) & lowercase email indexing prevent duplicate profiles across POS & CRM.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>PII Minimization:</strong> Contact fields are automatically masked for Cashier/Staff roles and require explicit privilege + toggle for Manager/Owner visibility.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Consent & Gateway Guard:</strong> Marketing launches skip OPT_OUT recipients and refuse live execution until external gateways pass HTTPS endpoint tests.
              </span>
            </li>
          </ul>
        </SectionCard>
      </div>

      <SectionCard
        title="11-Test Automated Acceptance Suite (Savepoint Isolated)"
        subtitle="Executes CRM-01..CRM-11 inside SQLite savepoints without mutating production tables"
        headerRight={
          <button
            type="button"
            disabled={busy}
            onClick={handleRunAcceptanceTests}
            className="px-3 py-1.5 rounded bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Run 11 CRM Acceptance Tests
          </button>
        }
      >
        {testRun ? (
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <StatusIndicator
                kind={testRun.allPassed ? 'success' : 'danger'}
                label={`${testRun.passed}/${testRun.total} PASSED`}
              />
              <span className="font-mono text-[11px] text-slate-500">{testRun.executedAt}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {testRun.results.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold">
                      <span className="font-mono text-blue-700 dark:text-blue-400 mr-1.5">{r.id}</span>
                      {r.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{r.detail}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <CheckCircle2
                      className={`w-4 h-4 ${r.status === 'PASS' ? 'text-emerald-600' : 'text-red-600'}`}
                    />
                    <span className="font-mono text-[10px] text-slate-400">{r.durationMs}ms</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <Activity className="w-4 h-4" /> Click &ldquo;Run 11 CRM Acceptance Tests&rdquo; to verify deduplication, loyalty reversals, stacking, consent opt-out, and PII anonymization.
          </div>
        )}
      </SectionCard>
    </div>
  );
}
