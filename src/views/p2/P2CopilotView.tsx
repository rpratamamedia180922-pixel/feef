import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { BrainCircuit, Send, ShieldCheck, FilePlus2 } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
}

export function P2CopilotView({ outletId, activeRole }: Props) {
  const [data, setData] = useState<any>(null);
  const [question, setQuestion] = useState('What is total revenue this month and which product has the highest contribution margin?');
  const [answer, setAnswer] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [draftForm, setDraftForm] = useState({
    action_type: 'PRICING_PROPOSAL',
    title: '',
    factual_basis: '',
    recommended_action: '',
    estimated_impact_idr: '4500000',
  });

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/api/v1/p2/copilot/overview');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load AI Copilot');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAsk = async (qOverride?: string) => {
    const qText = (qOverride ?? question).trim();
    if (!qText) return;
    if (qOverride) setQuestion(qOverride);
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/copilot/ask', {
        method: 'POST',
        body: JSON.stringify({ question: qText, outletId }),
      });
      setAnswer(res);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Copilot query blocked or failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftForm.title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/copilot/draft-action', {
        method: 'POST',
        body: JSON.stringify({
          ...draftForm,
          outlet_id: outletId,
          estimated_impact_idr: Number(draftForm.estimated_impact_idr || 0),
        }),
      });
      setNotice('Human-gated draft proposal queued (ai_auto_executable = 0, requires_human_approval = 1).');
      setDraftForm((f) => ({ ...f, title: '', factual_basis: '', recommended_action: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create draft proposal');
    } finally {
      setBusy(false);
    }
  };

  const draftCols: ColumnDef<any>[] = [
    { key: 'rec_code', header: 'Draft Code', render: (r) => <span className="font-mono text-xs">{r.rec_code}</span> },
    { key: 'category', header: 'Type', render: (r) => <span className="text-xs font-semibold">{r.category}</span> },
    { key: 'title', header: 'Proposal', render: (r) => <div><div className="text-xs font-semibold">{r.title}</div><div className="text-[11px] text-slate-500">{r.factual_basis}</div></div> },
    { key: 'gate', header: 'Execution Policy', render: () => <StatusIndicator kind="info" label="Human Approval Mandatory" /> },
    { key: 'status', header: 'Status', render: (r) => <StatusIndicator kind={r.status === 'APPROVED' ? 'success' : 'warning'} label={r.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M09 · GOVERNED DECISION ASSISTANT"
        title="AI Operations Copilot & Enterprise Decision Assistant"
        subtitle="SQL-grounded cross-HUB intelligence solver with strict prompt-injection shielding, RBAC sensitivity checks, and mandatory human approval on every draft action."
      />

      {error && <FeedbackBanner tone="error" title="Security / Query Block" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Draft Proposal Queued" message={notice} onDismiss={() => setNotice(null)} />}

      <FeedbackBanner
        tone="info"
        title={`Active Security Posture (Role: ${activeRole})`}
        message={`Prompt-injection firewall active · Sensitive payroll/PII queries restricted by server RBAC · Engine: ${data?.geminiConfigured ? 'Gemini + SQL Grounding' : 'Verified Local SQL Grounding Engine'}.`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          <SectionCard title="Cross-HUB Decision Query Console" subtitle="Every answer separates Factual Data, Calculated Results, Recommendations, and Unverified Assumptions">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(data?.sampleQuestions || []).map((q: string) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAsk(q)}
                    className="px-2.5 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAsk();
                  }}
                  placeholder="Ask about outlet profitability, waste cost, +5% price impact, churn risk, maintenance, or cash flow..."
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => handleAsk()}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-700 text-white rounded hover:bg-blue-800"
                >
                  <Send className="w-3.5 h-3.5" /> Ask Copilot
                </button>
              </div>
            </div>

            {answer?.response && (
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span className="inline-flex items-center gap-1"><BrainCircuit className="w-3.5 h-3.5 text-blue-600" /> {answer.engineUsed}</span>
                  <span>Citations: {(answer.response.citations || []).join(', ')}</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded leading-relaxed">
                  {answer.response.summary}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">Factual SQL Grounding</div>
                    <ul className="list-disc pl-4 space-y-1">
                      {(answer.response.factualData || []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="font-semibold text-blue-700 dark:text-blue-400 mb-1">Calculated Outputs & Recommendations</div>
                    <ul className="list-disc pl-4 space-y-1">
                      {(answer.response.calculatedResults || []).map((x: string, i: number) => <li key={`c-${i}`}>{x}</li>)}
                      {(answer.response.recommendations || []).map((x: string, i: number) => <li key={`r-${i}`}>{x}</li>)}
                    </ul>
                  </div>
                </div>
                {(answer.response.unverifiedAssumptions || []).length > 0 && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                    Assumptions / Disclosures: {answer.response.unverifiedAssumptions.join(' | ')}
                  </div>
                )}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard title="Propose Human-Gated Draft Action" subtitle="Copilot drafts require explicit human approval before touching POS, PO, or GL">
            <form onSubmit={handleCreateDraft} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Draft Action Type</label>
                <select value={draftForm.action_type} onChange={(e) => setDraftForm((f) => ({ ...f, action_type: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  <option value="PRICING_PROPOSAL">PRICING_PROPOSAL</option>
                  <option value="DRAFT_PURCHASE_REQUEST">DRAFT_PURCHASE_REQUEST</option>
                  <option value="DRAFT_PROMOTION">DRAFT_PROMOTION</option>
                  <option value="MAINTENANCE_REQUEST">MAINTENANCE_REQUEST</option>
                  <option value="EXPENSE_PROPOSAL">EXPENSE_PROPOSAL</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Title</label>
                <input required value={draftForm.title} onChange={(e) => setDraftForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Review +5% Price Adjustment on Top Combo" className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-medium mb-1">Verified Factual Basis</label>
                <input required value={draftForm.factual_basis} onChange={(e) => setDraftForm((f) => ({ ...f, factual_basis: e.target.value }))} placeholder="e.g. Contribution Margin > 54%, stable repeat rate" className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-medium mb-1">Recommended Human Action</label>
                <input required value={draftForm.recommended_action} onChange={(e) => setDraftForm((f) => ({ ...f, recommended_action: e.target.value }))} placeholder="Route to CFO pricing queue" className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <button type="submit" disabled={busy} className="w-full inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-slate-900 dark:bg-blue-700 text-white font-semibold rounded">
                <FilePlus2 className="w-3.5 h-3.5" /> Queue Approval Draft
              </button>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Zero autonomous execution — enforced at DB and API layers.
              </div>
            </form>
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Copilot Draft Action Queue" noPadding>
        <DataTable rows={data?.draftActions || []} columns={draftCols} rowKey={(r) => r.id} pageSize={6} />
      </SectionCard>
    </div>
  );
}
