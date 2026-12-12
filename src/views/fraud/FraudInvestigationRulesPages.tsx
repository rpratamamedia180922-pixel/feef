import { useEffect, useMemo, useState } from 'react';
import type {
  FraudAcceptanceSuiteResponse,
  FraudCaseDetailResponse,
  FraudCaseRow,
  FraudCaseStatusType,
  FraudCategoryType,
  FraudOverviewResponse,
  FraudRuleRow,
  FraudSeverityType,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatNum } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import {
  CheckCircle2,
  FileCheck2,
  Lock,
  MessageSquarePlus,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { caseStatusKind, severityKind } from './FraudOverviewMonitoringPages';

interface InvestigationPageProps {
  overview: FraudOverviewResponse;
  activeRole: UserRole;
  selectedCaseId: number | null;
  onSelectCase: (id: number) => void;
  onRefresh: () => void;
}

interface RiskFactorItem {
  factor: string;
  weight: number;
  detail: string;
}

interface SupportingRefItem {
  table: string;
  id: string;
  ref: string;
}

interface AiCaseSummaryData {
  evidenceSummary?: string;
  alternativeOperationalExplanations?: string[];
  recommendedVerificationSteps?: string[];
  disclaimer?: string;
  generatedByModel?: string;
  generatedAt?: string;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// PAGE 08 · INVESTIGATION CENTER
// ============================================================================
export function FraudInvestigationCenterPage({
  overview,
  activeRole,
  selectedCaseId,
  onSelectCase,
  onRefresh,
}: InvestigationPageProps) {
  const effectiveCaseId = selectedCaseId ?? overview.cases[0]?.id ?? null;

  const [detail, setDetail] = useState<FraudCaseDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'warning' | 'info'; message: string } | null>(null);

  // Status workflow form
  const [statusInput, setStatusInput] = useState<FraudCaseStatusType>('UNDER_REVIEW');
  const [priorityInput, setPriorityInput] = useState<'P1' | 'P2' | 'P3' | 'P4'>('P2');
  const [investigatorInput, setInvestigatorInput] = useState('Hendra Wijaya');
  const [resTypeInput, setResTypeInput] = useState('VERIFIED_OPERATIONAL');
  const [resNotesInput, setResNotesInput] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Comments & Evidence forms
  const [commentText, setCommentText] = useState('');
  const [savingComment, setSavingComment] = useState(false);

  const [evType, setEvType] = useState<'TRANSACTION_LOG' | 'CCTV_REF' | 'RECEIPT_SCAN' | 'STOCK_COUNT' | 'BANK_DOC' | 'SYSTEM_AUDIT'>('TRANSACTION_LOG');
  const [evTable, setEvTable] = useState('sales_orders');
  const [evRefId, setEvRefId] = useState('');
  const [evFileName, setEvFileName] = useState('pos_shift_audit_log.json');
  const [evNotes, setEvNotes] = useState('');
  const [savingEvidence, setSavingEvidence] = useState(false);

  // AI Summarizer state
  const [aiSummary, setAiSummary] = useState<AiCaseSummaryData | null>(null);
  const [runningAi, setRunningAi] = useState(false);

  useEffect(() => {
    if (!effectiveCaseId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    apiFetch<FraudCaseDetailResponse>(`/api/v1/fraud/cases/${effectiveCaseId}`)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        setStatusInput(res.case.status);
        setPriorityInput(res.case.priority);
        setInvestigatorInput(res.case.assigned_investigator || 'Hendra Wijaya');
        setResTypeInput(res.case.resolution_type || 'VERIFIED_OPERATIONAL');
        setResNotesInput(res.case.resolution_notes || '');
        const cachedAi = safeParseJson<AiCaseSummaryData | null>(res.case.ai_summary_json, null);
        setAiSummary(cachedAi && cachedAi.evidenceSummary ? cachedAi : null);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setBanner({ tone: 'error', message: e instanceof Error ? e.message : 'Unable to load case dossier' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveCaseId]);

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCaseId) return;
    if (['RESOLVED', 'ESCALATED', 'FALSE_POSITIVE'].includes(statusInput) && resNotesInput.trim().length < 10) {
      setBanner({
        tone: 'error',
        message: 'Closure Policy: Recorded resolution notes (at least 10 characters) are mandatory before resolving, escalating, or marking false positive.',
      });
      return;
    }
    setSavingStatus(true);
    setBanner(null);
    try {
      const updated = await apiFetch<FraudCaseDetailResponse>(`/api/v1/fraud/cases/${effectiveCaseId}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: statusInput,
          priority: priorityInput,
          assigned_investigator: investigatorInput,
          resolution_type: resTypeInput,
          resolution_notes: resNotesInput,
        }),
      });
      setDetail(updated);
      setBanner({ tone: 'success', message: `Case ${updated.case.case_code} updated to ${updated.case.status}.` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to update case status' });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCaseId || commentText.trim().length < 3) return;
    setSavingComment(true);
    setBanner(null);
    try {
      const updated = await apiFetch<FraudCaseDetailResponse>(`/api/v1/fraud/cases/${effectiveCaseId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ comment_text: commentText.trim() }),
      });
      setDetail(updated);
      setCommentText('');
      setBanner({ tone: 'success', message: 'Restricted investigator comment recorded.' });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to add comment' });
    } finally {
      setSavingComment(false);
    }
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCaseId || !evFileName.trim()) return;
    setSavingEvidence(true);
    setBanner(null);
    try {
      const updated = await apiFetch<FraudCaseDetailResponse>(`/api/v1/fraud/cases/${effectiveCaseId}/evidence`, {
        method: 'POST',
        body: JSON.stringify({
          evidence_type: evType,
          source_table: evTable.trim(),
          source_ref_id: evRefId.trim() || String(effectiveCaseId),
          file_name: evFileName.trim(),
          notes: evNotes.trim(),
        }),
      });
      setDetail(updated);
      setStatusInput(updated.case.status);
      setEvNotes('');
      setBanner({ tone: 'success', message: `Evidence ${evFileName.trim()} sanitized, SHA-256 hashed, and linked to dossier.` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to attach case evidence' });
    } finally {
      setSavingEvidence(false);
    }
  };

  const handleRunAiSummary = async () => {
    if (!effectiveCaseId) return;
    setRunningAi(true);
    setBanner(null);
    try {
      const summary = await apiFetch<AiCaseSummaryData>(`/api/v1/fraud/cases/${effectiveCaseId}/ai-summary`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAiSummary(summary);
      setBanner({ tone: 'info', message: 'Read-only AI evidence summary generated. Human audit sign-off remains mandatory.' });
    } catch (err: unknown) {
      setBanner({
        tone: 'warning',
        message: err instanceof Error ? err.message : 'AI Evidence Summarizer unavailable',
      });
    } finally {
      setRunningAi(false);
    }
  };

  const caseCols: ColumnDef<FraudCaseRow>[] = [
    {
      key: 'case',
      header: 'Case / Alert',
      sortValue: (r) => r.case_code,
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{r.case_code}</div>
          <div className="text-[11px] text-slate-500">{r.alert_code} · {r.rule_code}</div>
        </div>
      ),
    },
    { key: 'cat', header: 'Domain', render: (r) => <span className="font-mono text-xs">{r.category}</span> },
    {
      key: 'outlet',
      header: 'Outlet',
      render: (r) => <span className="text-xs">{r.outlet_name || 'Consolidated HQ'}</span>,
    },
    {
      key: 'sev',
      header: 'Severity',
      render: (r) => <StatusIndicator kind={severityKind(r.severity)} label={`${r.severity} (${r.risk_score.toFixed(0)})`} />,
    },
    {
      key: 'inv',
      header: 'Investigator',
      render: (r) => <span className="text-xs">{r.assigned_investigator || 'Unassigned'}</span>,
    },
    {
      key: 'status',
      header: 'Workflow Status',
      render: (r) => <StatusIndicator kind={caseStatusKind(r.status)} label={r.status} />,
    },
    {
      key: 'counts',
      header: 'Notes / Evid.',
      align: 'right',
      render: (r) => <span className="font-mono text-xs">{r.comment_count} / {r.evidence_count}</span>,
    },
    {
      key: 'act',
      header: 'Inspect',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => onSelectCase(r.id)}
          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
            r.id === effectiveCaseId
              ? 'bg-teal-700 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          {r.id === effectiveCaseId ? 'Active' : 'Open Dossier'}
        </button>
      ),
    },
  ];

  const riskFactors = useMemo(
    () => safeParseJson<RiskFactorItem[]>(detail?.case.risk_factors_json, []),
    [detail?.case.risk_factors_json]
  );
  const supportingRefs = useMemo(
    () => safeParseJson<SupportingRefItem[]>(detail?.case.supporting_refs_json, []),
    [detail?.case.supporting_refs_json]
  );

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />}

      <SectionCard
        title="Investigation Case Queue"
        subtitle="Lifecycle: NEW → UNDER_REVIEW → EVIDENCE_COLLECTED → RESOLVED / ESCALATED / FALSE_POSITIVE · Dismissals require audit notes"
      >
        <DataTable
          columns={caseCols}
          rows={overview.cases}
          rowKey={(r) => r.id}
          emptyTitle="No risk investigation cases in current scope."
          pageSize={8}
        />
      </SectionCard>

      {loadingDetail && !detail ? (
        <div className="p-6 text-center text-xs text-slate-500">Loading restricted investigation dossier...</div>
      ) : (
        detail && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left column: Explainable Risk Scoring & Case Workflow */}
            <div className="xl:col-span-7 space-y-4">
              <SectionCard
                title={`Dossier ${detail.case.case_code} · ${detail.case.category} Risk Indicator`}
                subtitle={`Rule ${detail.case.rule_code} · Actor Ref: ${detail.case.actor_reference_masked} · Detected ${detail.case.detected_at}`}
                headerRight={<StatusIndicator kind={severityKind(detail.case.severity)} label={`Score ${detail.case.risk_score.toFixed(1)} (${detail.case.confidence_pct.toFixed(0)}% conf.)`} />}
              >
                <div className="space-y-3">
                  <div className="p-3 rounded border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{detail.nonAccusationNotice}</span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {detail.case.explanation_summary}
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-slate-500">Baseline</div>
                      <div className="font-mono font-semibold mt-0.5">{formatNum(detail.case.historical_baseline_value, 2)}</div>
                    </div>
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-slate-500">Observed</div>
                      <div className="font-mono font-semibold text-red-700 dark:text-red-400 mt-0.5">{formatNum(detail.case.observed_value, 2)}</div>
                    </div>
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                      <div className="text-slate-500">Statistical Z-Score</div>
                      <div className="font-mono font-semibold mt-0.5">{detail.case.statistical_zscore.toFixed(2)}σ</div>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Explainable Risk Score Factor Breakdown
                    </div>
                    <div className="space-y-1.5">
                      {riskFactors.map((f, idx) => (
                        <div key={idx} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-3">
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-200">{f.factor}</div>
                            <div className="text-[11px] text-slate-500">{f.detail}</div>
                          </div>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            +{f.weight.toFixed(1)} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {supportingRefs.length > 0 && (
                    <div className="text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Linked Source Records: </span>
                      <span className="font-mono text-slate-600 dark:text-slate-400">
                        {supportingRefs.map((sr) => `${sr.table}#${sr.ref}`).join(' · ')}
                      </span>
                    </div>
                  )}

                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Recommended Verification: </span>
                    {detail.case.recommended_investigation}
                  </div>
                </div>
              </SectionCard>

              <SectionCard
                title="Case Disposition & Workflow Transition"
                subtitle={`Active Role: ${activeRole} · Closure requires >= 10 char verification note`}
              >
                <form onSubmit={handleSaveStatus} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Case Status</label>
                    <select
                      value={statusInput}
                      onChange={(e) => setStatusInput(e.target.value as FraudCaseStatusType)}
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="NEW">NEW</option>
                      <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                      <option value="EVIDENCE_COLLECTED">EVIDENCE_COLLECTED</option>
                      <option value="RESOLVED">RESOLVED (Verified Closed)</option>
                      <option value="ESCALATED">ESCALATED (Management / Audit)</option>
                      <option value="FALSE_POSITIVE">FALSE_POSITIVE (Benign Variance)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Priority</label>
                    <select
                      value={priorityInput}
                      onChange={(e) => setPriorityInput(e.target.value as 'P1' | 'P2' | 'P3' | 'P4')}
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="P1">P1 · Immediate</option>
                      <option value="P2">P2 · Same Day</option>
                      <option value="P3">P3 · 48 Hours</option>
                      <option value="P4">P4 · Routine Audit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Assigned Investigator</label>
                    <input
                      type="text"
                      value={investigatorInput}
                      onChange={(e) => setInvestigatorInput(e.target.value)}
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Resolution Classification</label>
                    <select
                      value={resTypeInput}
                      onChange={(e) => setResTypeInput(e.target.value)}
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="VERIFIED_OPERATIONAL">Verified Operational Root Cause</option>
                      <option value="CONTROL_WEAKNESS_FIXED">Internal Control Weakness Remediated</option>
                      <option value="DATA_ENTRY_ERROR">Data Entry / Sync Timing Discrepancy</option>
                      <option value="PROMO_OR_CATERING_VALIDATED">Promo / Catering Order Validated</option>
                      <option value="ESCALATED_INTERNAL_AUDIT">Escalated to Internal Audit Committee</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Verification & Resolution Notes (mandatory to close/dismiss)
                    </label>
                    <textarea
                      rows={3}
                      value={resNotesInput}
                      onChange={(e) => setResNotesInput(e.target.value)}
                      placeholder="Document physical receipt check, manager override log, or root-cause verification..."
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingStatus}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-teal-700 hover:bg-teal-800 text-white font-medium disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {savingStatus ? 'Saving Disposition...' : 'Update Case Disposition'}
                    </button>
                  </div>
                </form>
              </SectionCard>
            </div>

            {/* Right column: Evidence, Restricted Comments, AI Summarizer */}
            <div className="xl:col-span-5 space-y-4">
              <SectionCard
                title="AI Evidence Summarizer (Read-Only)"
                subtitle="Structured verification assistant · Never fabricates numbers or issues accusations"
                headerRight={
                  <button
                    type="button"
                    onClick={handleRunAiSummary}
                    disabled={runningAi}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-900 dark:bg-teal-700 text-white text-xs font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {runningAi ? 'Summarizing...' : 'Summarize Evidence'}
                  </button>
                }
              >
                {aiSummary ? (
                  <div className="space-y-2.5 text-xs">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{aiSummary.evidenceSummary}</p>
                    {aiSummary.alternativeOperationalExplanations && aiSummary.alternativeOperationalExplanations.length > 0 && (
                      <div>
                        <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Benign Operational Explanations</div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                          {aiSummary.alternativeOperationalExplanations.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiSummary.recommendedVerificationSteps && aiSummary.recommendedVerificationSteps.length > 0 && (
                      <div>
                        <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">Verification Steps</div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                          {aiSummary.recommendedVerificationSteps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 border-t border-slate-200 dark:border-slate-800 pt-2">
                      {aiSummary.disclaimer || detail.nonAccusationNotice}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Click &quot;Summarize Evidence&quot; to generate a grounded factual summary with benign operational alternatives and verification steps.
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title="Sanitized Evidence Vault (SHA-256)"
                subtitle="Path traversal & executable uploads blocked server-side"
              >
                <div className="space-y-3">
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {detail.evidence.length === 0 ? (
                      <div className="text-xs text-slate-500">No evidence artifacts attached yet.</div>
                    ) : (
                      detail.evidence.map((ev) => (
                        <div key={ev.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold flex items-center gap-1">
                              <FileCheck2 className="w-3.5 h-3.5 text-teal-600" />
                              {ev.file_name}
                            </span>
                            <StatusIndicator kind="info" label={ev.evidence_type} />
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-1 break-all">
                            SHA-256: {ev.sha256_hash.slice(0, 28)}... · Ref: {ev.source_table}#{ev.source_ref_id}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleAddEvidence} className="grid grid-cols-2 gap-2 text-xs border-t border-slate-200 dark:border-slate-800 pt-3">
                    <select
                      value={evType}
                      onChange={(e) => setEvType(e.target.value as typeof evType)}
                      className="min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="TRANSACTION_LOG">TRANSACTION_LOG</option>
                      <option value="RECEIPT_SCAN">RECEIPT_SCAN</option>
                      <option value="STOCK_COUNT">STOCK_COUNT</option>
                      <option value="BANK_DOC">BANK_DOC</option>
                      <option value="CCTV_REF">CCTV_REF</option>
                      <option value="SYSTEM_AUDIT">SYSTEM_AUDIT</option>
                    </select>
                    <input
                      type="text"
                      value={evFileName}
                      onChange={(e) => setEvFileName(e.target.value)}
                      placeholder="safe_filename.pdf"
                      className="min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <input
                      type="text"
                      value={evTable}
                      onChange={(e) => setEvTable(e.target.value)}
                      placeholder="source table"
                      className="min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <input
                      type="text"
                      value={evRefId}
                      onChange={(e) => setEvRefId(e.target.value)}
                      placeholder="reference ID"
                      className="min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <input
                      type="text"
                      value={evNotes}
                      onChange={(e) => setEvNotes(e.target.value)}
                      placeholder="Verification evidence note..."
                      className="col-span-2 min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={savingEvidence}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {savingEvidence ? 'Hashing & Attaching...' : 'Attach Sanitized Evidence'}
                    </button>
                  </form>
                </div>
              </SectionCard>

              <SectionCard
                title="Restricted Investigation Comments"
                subtitle="Visible only to authorized Owner / Management / Finance / Outlet Manager roles"
              >
                <div className="space-y-2.5">
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {detail.comments.length === 0 ? (
                      <div className="text-xs text-slate-500">No investigator notes recorded yet.</div>
                    ) : (
                      detail.comments.map((c) => (
                        <div key={c.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-400" />
                              {c.author_name} ({c.author_role})
                            </span>
                            <span>{c.created_at}</span>
                          </div>
                          <p className="mt-1 text-slate-800 dark:text-slate-200">{c.comment_text}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleAddComment} className="flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Add confidential investigator observation..."
                      className="flex-1 min-h-[34px] px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={savingComment || commentText.trim().length < 3}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Post
                    </button>
                  </form>
                </div>
              </SectionCard>
            </div>
          </div>
        )
      )}
    </div>
  );
}

// ============================================================================
// PAGE 09 · RISK RULES CONFIGURATION
// ============================================================================
interface RulesConfigPageProps {
  overview: FraudOverviewResponse;
  activeRole: UserRole;
  onRefresh: () => void;
}

export function FraudRulesConfigPage({ overview, activeRole, onRefresh }: RulesConfigPageProps) {
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'warning'; message: string } | null>(null);

  // Rule editor state
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [ruleCode, setRuleCode] = useState('FRD-POS-01');
  const [ruleName, setRuleName] = useState('Repeated Void / Cancel Spike');
  const [category, setCategory] = useState<FraudCategoryType>('POS');
  const [targetRole, setTargetRole] = useState('CASHIER');
  const [outletIdInput, setOutletIdInput] = useState<string>('');
  const [txType, setTxType] = useState('VOID_CANCEL');
  const [statMethod, setStatMethod] = useState<'THRESHOLD' | 'ZSCORE' | 'DUPLICATE' | 'FREQUENCY' | 'PATTERN'>('FREQUENCY');
  const [thresholdVal, setThresholdVal] = useState('3');
  const [thresholdUnit, setThresholdUnit] = useState('COUNT_PER_DAY');
  const [zscoreCut, setZscoreCut] = useState('2.0');
  const [baseWeight, setBaseWeight] = useState('38');
  const [severityDefault, setSeverityDefault] = useState<FraudSeverityType>('HIGH');
  const [isActive, setIsActive] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  // Policy editor state
  const [retentionDays, setRetentionDays] = useState(String(overview.policy.retention_days));
  const [dupWindowMin, setDupWindowMin] = useState(String(overview.policy.duplicate_window_minutes));
  const [policyZ, setPolicyZ] = useState(String(overview.policy.zscore_cutoff));
  const [alertEmail, setAlertEmail] = useState(overview.policy.critical_alert_email);
  const [notifyCritical, setNotifyCritical] = useState(overview.policy.notify_on_critical === 1);
  const [notifyHigh, setNotifyHigh] = useState(overview.policy.notify_on_high === 1);
  const [outletScoping, setOutletScoping] = useState(overview.policy.outlet_scoping_enforced === 1);
  const [maskPii, setMaskPii] = useState(overview.policy.mask_pii_in_alerts === 1);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadRuleIntoForm = (r: FraudRuleRow) => {
    setEditingId(r.id);
    setRuleCode(r.rule_code);
    setRuleName(r.rule_name);
    setCategory(r.category);
    setTargetRole(r.target_role);
    setOutletIdInput(r.outlet_id ? String(r.outlet_id) : '');
    setTxType(r.tx_type);
    setStatMethod(r.statistical_method);
    setThresholdVal(String(r.threshold_value));
    setThresholdUnit(r.threshold_unit);
    setZscoreCut(String(r.zscore_cutoff));
    setBaseWeight(String(r.base_risk_weight));
    setSeverityDefault(r.severity_default);
    setIsActive(r.is_active === 1);
  };

  const resetNewRule = () => {
    setEditingId(undefined);
    setRuleCode('');
    setRuleName('');
    setCategory('POS');
    setTargetRole('ALL');
    setOutletIdInput('');
    setTxType('ALL');
    setStatMethod('THRESHOLD');
    setThresholdVal('50000');
    setThresholdUnit('IDR');
    setZscoreCut('2.2');
    setBaseWeight('35');
    setSeverityDefault('MEDIUM');
    setIsActive(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRule(true);
    setBanner(null);
    try {
      await apiFetch('/api/v1/fraud/rules', {
        method: 'POST',
        body: JSON.stringify({
          id: editingId,
          rule_code: ruleCode,
          rule_name: ruleName,
          category,
          target_role: targetRole,
          outlet_id: outletIdInput ? Number(outletIdInput) : null,
          tx_type: txType,
          statistical_method: statMethod,
          threshold_value: Number(thresholdVal),
          threshold_unit: thresholdUnit,
          zscore_cutoff: Number(zscoreCut),
          base_risk_weight: Number(baseWeight),
          severity_default: severityDefault,
          is_active: isActive,
        }),
      });
      setBanner({ tone: 'success', message: `Rule ${ruleCode.toUpperCase()} saved and immediately active in scanner.` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to save rule' });
    } finally {
      setSavingRule(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    setBanner(null);
    try {
      await apiFetch('/api/v1/fraud/policy', {
        method: 'POST',
        body: JSON.stringify({
          retention_days: Number(retentionDays),
          duplicate_window_minutes: Number(dupWindowMin),
          zscore_cutoff: Number(policyZ),
          critical_alert_email: alertEmail,
          notify_on_critical: notifyCritical,
          notify_on_high: notifyHigh,
          outlet_scoping_enforced: outletScoping,
          mask_pii_in_alerts: maskPii,
        }),
      });
      setBanner({ tone: 'success', message: 'Global Fraud Retention, Privacy Masking & Alert Policy updated.' });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', message: err instanceof Error ? err.message : 'Failed to update global policy' });
    } finally {
      setSavingPolicy(false);
    }
  };

  const ruleCols: ColumnDef<FraudRuleRow>[] = [
    {
      key: 'code',
      header: 'Rule Code',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.rule_code}</div>
          <div className="text-xs text-slate-500">{r.rule_name}</div>
        </div>
      ),
    },
    { key: 'cat', header: 'Domain', render: (r) => <span className="font-mono text-xs">{r.category}</span> },
    {
      key: 'scope',
      header: 'Outlet / Role Scope',
      render: (r) => <span className="text-xs">{r.outlet_name || 'All Outlets'} · {r.target_role}</span>,
    },
    {
      key: 'method',
      header: 'Method / Threshold',
      align: 'right',
      render: (r) => (
        <span className="font-mono text-xs">
          {r.statistical_method} ≥ {formatNum(r.threshold_value)} {r.threshold_unit} ({r.zscore_cutoff}σ)
        </span>
      ),
    },
    {
      key: 'sev',
      header: 'Weight / Sev',
      render: (r) => <StatusIndicator kind={severityKind(r.severity_default)} label={`${r.severity_default} (${r.base_risk_weight}w)`} />,
    },
    {
      key: 'act',
      header: 'Status',
      render: (r) => <StatusIndicator kind={r.is_active ? 'success' : 'neutral'} label={r.is_active ? 'ACTIVE' : 'PAUSED'} />,
    },
    {
      key: 'edit',
      header: 'Configure',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => loadRuleIntoForm(r)}
          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Edit
        </button>
      ),
    },
  ];

  const notifCols: ColumnDef<FraudOverviewResponse['notifications'][number]>[] = [
    { key: 'code', header: 'Notification', render: (r) => <span className="font-mono text-xs font-semibold">{r.notif_code}</span> },
    { key: 'sev', header: 'Severity', render: (r) => <StatusIndicator kind={severityKind(r.severity)} label={r.severity} /> },
    { key: 'rec', header: 'Channel / Recipient', render: (r) => <span className="text-xs">{r.channel} → {r.recipient_role}</span> },
    { key: 'msg', header: 'Alert Message', render: (r) => <span className="text-xs">{r.title}: {r.message}</span> },
    { key: 'dt', header: 'Sent At', render: (r) => <span className="font-mono text-[11px]">{r.created_at}</span> },
  ];

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />}

      <SectionCard
        title="Configurable Anomaly & Control Rules"
        subtitle="Thresholds configurable per outlet, role, and transaction type · Statistical baseline window 30 days"
        headerRight={
          <button
            type="button"
            onClick={resetNewRule}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            New Rule
          </button>
        }
      >
        <DataTable columns={ruleCols} rows={overview.rules} rowKey={(r) => r.id} pageSize={10} />
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard title={editingId ? `Edit Rule ${ruleCode}` : 'Create / Upsert Detection Rule'} subtitle="Changes take effect on next detection scan">
          <form onSubmit={handleSaveRule} className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Rule Code</label>
              <input
                type="text"
                value={ruleCode}
                onChange={(e) => setRuleCode(e.target.value)}
                required
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Rule Name</label>
              <input
                type="text"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                required
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FraudCategoryType)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="POS">POS</option>
                <option value="CASH">CASH</option>
                <option value="INVENTORY">INVENTORY</option>
                <option value="ACCESS">ACCESS</option>
                <option value="FINANCIAL">FINANCIAL</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Target Role</label>
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="ALL">ALL</option>
                <option value="CASHIER">CASHIER</option>
                <option value="OUTLET_MANAGER">OUTLET_MANAGER</option>
                <option value="OPERATIONAL_STAFF">OPERATIONAL_STAFF</option>
                <option value="FINANCE">FINANCE</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Outlet Scope</label>
              <select
                value={outletIdInput}
                onChange={(e) => setOutletIdInput(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="">All Outlets</option>
                {overview.outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code} · {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Statistical Method</label>
              <select
                value={statMethod}
                onChange={(e) => setStatMethod(e.target.value as typeof statMethod)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="THRESHOLD">THRESHOLD</option>
                <option value="ZSCORE">ZSCORE</option>
                <option value="FREQUENCY">FREQUENCY</option>
                <option value="DUPLICATE">DUPLICATE</option>
                <option value="PATTERN">PATTERN</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Threshold Value</label>
              <input
                type="number"
                step="any"
                value={thresholdVal}
                onChange={(e) => setThresholdVal(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Threshold Unit</label>
              <input
                type="text"
                value={thresholdUnit}
                onChange={(e) => setThresholdUnit(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Z-Score Cutoff</label>
              <input
                type="number"
                step="0.1"
                value={zscoreCut}
                onChange={(e) => setZscoreCut(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Base Risk Weight (5-60)</label>
              <input
                type="number"
                value={baseWeight}
                onChange={(e) => setBaseWeight(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Default Severity</label>
              <select
                value={severityDefault}
                onChange={(e) => setSeverityDefault(e.target.value as FraudSeverityType)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                <span>Rule Active</span>
              </label>
            </div>
            <div className="col-span-2 flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingRule}
                className="px-3.5 py-2 rounded bg-teal-700 hover:bg-teal-800 text-white font-medium disabled:opacity-50"
              >
                {savingRule ? 'Saving...' : 'Save Detection Rule'}
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Global Governance, Retention & Alert Privacy Policy"
          subtitle={overview.access.canEditPolicy ? `Authorized as ${activeRole}` : `Read-only for ${activeRole} (requires OWNER/MANAGEMENT/FINANCE)`}
        >
          <form onSubmit={handleSavePolicy} className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Log Retention (Days)</label>
              <input
                type="number"
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
                disabled={!overview.access.canEditPolicy}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Deduplication Window (Min)</label>
              <input
                type="number"
                value={dupWindowMin}
                onChange={(e) => setDupWindowMin(e.target.value)}
                disabled={!overview.access.canEditPolicy}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Global Z-Score Cutoff</label>
              <input
                type="number"
                step="0.1"
                value={policyZ}
                onChange={(e) => setPolicyZ(e.target.value)}
                disabled={!overview.access.canEditPolicy}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Escalation Alert Email</label>
              <input
                type="email"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                disabled={!overview.access.canEditPolicy}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-60"
              />
            </div>
            <label className="inline-flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={outletScoping}
                onChange={(e) => setOutletScoping(e.target.checked)}
                disabled={!overview.access.canEditPolicy}
              />
              <span>Enforce Outlet Scoping</span>
            </label>
            <label className="inline-flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={maskPii}
                onChange={(e) => setMaskPii(e.target.checked)}
                disabled={!overview.access.canEditPolicy}
              />
              <span>Mask Actor PII in Alerts</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyCritical}
                onChange={(e) => setNotifyCritical(e.target.checked)}
                disabled={!overview.access.canEditPolicy}
              />
              <span>Notify on CRITICAL</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyHigh}
                onChange={(e) => setNotifyHigh(e.target.checked)}
                disabled={!overview.access.canEditPolicy}
              />
              <span>Notify on HIGH</span>
            </label>
            <div className="col-span-2 flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingPolicy || !overview.access.canEditPolicy}
                className="px-3.5 py-2 rounded bg-slate-900 dark:bg-teal-700 text-white font-medium disabled:opacity-50"
              >
                {savingPolicy ? 'Updating...' : 'Update Global Risk Policy'}
              </button>
            </div>
          </form>
        </SectionCard>
      </div>

      <SectionCard title="Automated Alert & Escalation Notification Log" subtitle="Dispatched to authorized governance recipients on HIGH/CRITICAL anomalies">
        <DataTable columns={notifCols} rows={overview.notifications} rowKey={(r) => r.id} pageSize={6} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 10 · AUDIT HISTORY & ACCEPTANCE SUITE
// ============================================================================
interface AuditSuitePageProps {
  overview: FraudOverviewResponse;
  activeRole: UserRole;
  onRefresh: () => void;
}

export function FraudAuditSuitePage({ overview, activeRole, onRefresh }: AuditSuitePageProps) {
  const [suite, setSuite] = useState<FraudAcceptanceSuiteResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const runSuite = async () => {
    setRunning(true);
    setErr(null);
    try {
      const res = await apiFetch<FraudAcceptanceSuiteResponse>('/api/v1/fraud/run-acceptance-tests', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setSuite(res);
      onRefresh();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to run fraud acceptance tests');
    } finally {
      setRunning(false);
    }
  };

  const auditCols: ColumnDef<FraudOverviewResponse['auditLogs'][number]>[] = [
    { key: 'act', header: 'Action', render: (r) => <span className="font-mono text-xs font-semibold">{r.action}</span> },
    { key: 'actor', header: 'Actor', render: (r) => <span className="text-xs">{r.actor_name} ({r.actor_role})</span> },
    { key: 'ent', header: 'Entity', render: (r) => <span className="font-mono text-xs">{r.entity_type} · {r.entity_id}</span> },
    { key: 'dt', header: 'Timestamp', render: (r) => <span className="font-mono text-[11px]">{r.created_at}</span> },
  ];

  const accessCols: ColumnDef<FraudOverviewResponse['investigationAccessLogs'][number]>[] = [
    { key: 'act', header: 'Access Check', render: (r) => <span className="font-mono text-xs font-semibold">{r.action}</span> },
    { key: 'actor', header: 'Actor', render: (r) => <span className="text-xs">{r.actor_name} ({r.actor_role})</span> },
    {
      key: 'res',
      header: 'Decision',
      render: (r) => (
        <StatusIndicator
          kind={r.access_granted ? 'success' : 'danger'}
          label={r.access_granted ? 'GRANTED' : 'DENIED 403'}
        />
      ),
    },
    { key: 'case', header: 'Target / Reason', render: (r) => <span className="text-xs">{r.case_code || r.endpoint} · {r.reason}</span> },
    { key: 'dt', header: 'Timestamp', render: (r) => <span className="font-mono text-[11px]">{r.accessed_at}</span> },
  ];

  const canRunSuite = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole);

  return (
    <div className="space-y-4">
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <SectionCard
        title="Automated Verification & Savepoint Acceptance Suite (FRD-01 .. FRD-10)"
        subtitle="Non-destructive SQLite SAVEPOINT tests covering dedup, scoring, mandatory closure notes, PII masking, RBAC, outlet scope & evidence sanitization"
        headerRight={
          <button
            type="button"
            onClick={runSuite}
            disabled={running || !canRunSuite}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running Tests...' : 'Run 10 Acceptance Tests'}
          </button>
        }
      >
        {!canRunSuite && (
          <FeedbackBanner
            tone="info"
            message={`Acceptance suite execution requires OWNER, MANAGEMENT, or FINANCE role (active: ${activeRole}).`}
          />
        )}
        {suite ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <StatCard label="Suite Status" value={suite.status} tone={suite.failedTests === 0 ? 'success' : 'danger'} />
              <StatCard label="Passed" value={`${suite.passedTests} / ${suite.totalTests}`} tone="success" />
              <StatCard label="Executed At" value={suite.executedAt.slice(11, 19)} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {suite.results.map((r) => (
                <div key={r.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {r.id} · {r.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{r.detail}</div>
                  </div>
                  <StatusIndicator kind={r.passed ? 'success' : 'danger'} label={r.passed ? 'PASS' : 'FAIL'} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500">
            Click &quot;Run 10 Acceptance Tests&quot; to execute FRD-01 through FRD-10 inside rolled-back SQLite savepoints.
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard title="Immutable Fraud & Control Audit Log" subtitle="Rule updates, scans, evidence hashes & case transitions">
          <DataTable columns={auditCols} rows={overview.auditLogs} rowKey={(r) => r.id} pageSize={8} />
        </SectionCard>
        <SectionCard title="Restricted Investigation Access Audit Log" subtitle="Every granted and denied dossier view or scope violation">
          <DataTable columns={accessCols} rows={overview.investigationAccessLogs} rowKey={(r) => r.id} pageSize={8} />
        </SectionCard>
      </div>
    </div>
  );
}
