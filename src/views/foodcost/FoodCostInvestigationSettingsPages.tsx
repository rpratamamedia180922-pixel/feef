import { useState } from 'react';
import type { FoodCostOverviewResponse, UserRole } from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { BookCheck, CheckCircle2, Play, Radar, SearchCheck, Sparkles } from 'lucide-react';

interface PageProps {
  overview: FoodCostOverviewResponse;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
}

function safeJsonArray<T = unknown>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

// ============================================================================
// PAGE 08 · VARIANCE INVESTIGATION WORKFLOW & EVIDENCE PACKS
// ============================================================================
export function FoodCostInvestigationPage({ overview, activeRole, onRefresh }: PageProps) {
  const [selectedId, setSelectedId] = useState<number | null>(overview.investigations[0]?.id ?? null);
  const [assignedTo, setAssignedTo] = useState('Raka Pratama');
  const [rootCause, setRootCause] = useState('PORTIONING_AND_YIELD');
  const [resNotes, setResNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null);

  const selected = overview.investigations.find((i) => i.id === selectedId) ?? overview.investigations[0] ?? null;
  const canAct = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  const handleScan = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ scannedIngredients: number; createdCount: number }>('/api/v1/food-cost/investigations/scan', {
        method: 'POST',
        body: JSON.stringify({ outletId: overview.periodFilter.outletId }),
      });
      setMsg({
        tone: 'success',
        text: `Threshold scan audited ${res.scannedIngredients} ingredients and opened ${res.createdCount} new variance investigation(s).`,
      });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Scan failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleAiExplain = async (id: number) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ summary: string }>(`/api/v1/food-cost/investigations/${id}/ai-explain`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setMsg({ tone: 'success', text: `AI operational hypotheses generated: ${res.summary}` });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'warning', text: err instanceof Error ? err.message : 'AI explanation unavailable' });
    } finally {
      setBusy(false);
    }
  };

  const handleDecide = async (status: 'INVESTIGATING' | 'RESOLVED' | 'APPROVED' | 'DISMISSED') => {
    if (!selected) return;
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(`/api/v1/food-cost/investigations/${selected.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          assigned_to: assignedTo,
          root_cause_category: rootCause,
          resolution_notes: resNotes || `Updated to ${status}`,
        }),
      });
      setMsg({ tone: 'success', text: `Investigation ${selected.alert_code} updated to ${status}.` });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} />}

      <FeedbackBanner
        tone="info"
        message="Governance Policy: Variance alerts present factual evidence packs and operational hypotheses requiring physical verification. Statistical variance never establishes employee theft or misconduct."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard
          title="Automated Threshold Alerts"
          subtitle="Click an alert to inspect cross-module evidence"
          headerRight={
            canAct ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleScan}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-teal-700 text-white hover:bg-teal-800 text-xs font-medium"
              >
                <Radar className="w-3.5 h-3.5" /> Scan Breaches
              </button>
            ) : undefined
          }
        >
          <div className="space-y-2 max-h-[520px] overflow-y-auto">
            {overview.investigations.map((inv) => {
              const active = selected?.id === inv.id;
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(inv.id);
                    setAssignedTo(inv.assigned_to);
                    setRootCause(inv.root_cause_category);
                    setResNotes(inv.resolution_notes);
                  }}
                  className={`w-full text-left p-3 rounded border transition-colors ${
                    active
                      ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold">{inv.alert_code}</span>
                    <StatusIndicator
                      kind={inv.severity === 'CRITICAL' ? 'danger' : inv.severity === 'HIGH' ? 'warning' : 'info'}
                      label={`${inv.severity} · ${inv.status}`}
                    />
                  </div>
                  <div className="text-xs font-medium mt-1 text-slate-900 dark:text-white">
                    {inv.ingredient_name ?? inv.alert_type} · {inv.outlet_name ?? 'Consolidated'}
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                    <span>{inv.alert_type}</span>
                    <span className="text-rose-600 font-semibold">
                      {formatIDR(inv.variance_idr)} ({formatPct(inv.variance_pct)})
                    </span>
                  </div>
                </button>
              );
            })}
            {overview.investigations.length === 0 && (
              <div className="text-xs text-slate-500 py-6 text-center">No active variance alerts. Run Scan Breaches above.</div>
            )}
          </div>
        </SectionCard>

        <div className="lg:col-span-2">
          {selected ? (
            <SectionCard
              title={`Evidence Pack · ${selected.alert_code} (${selected.ingredient_name ?? selected.alert_type})`}
              subtitle={`Assigned to ${selected.assigned_to} · Period ${selected.period_ym}`}
              headerRight={
                canAct ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAiExplain(selected.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-teal-700 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-medium"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Generate AI Hypotheses
                  </button>
                ) : undefined
              }
            >
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Theoretical Cost</div>
                    <div className="font-mono tabular-nums text-sm font-semibold">{formatIDR(selected.theoretical_cost_idr)}</div>
                  </div>
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Actual Cost</div>
                    <div className="font-mono tabular-nums text-sm font-semibold">{formatIDR(selected.actual_cost_idr)}</div>
                  </div>
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500">Net Variance</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-rose-600">
                      {formatIDR(selected.variance_idr)} ({formatPct(selected.variance_pct)})
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">Affected Menu Products</div>
                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400">
                      {safeJsonArray<string>(selected.affected_products_json).map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                      {safeJsonArray(selected.affected_products_json).length === 0 && <li>All outlet menu BOM usages</li>}
                    </ul>
                  </div>

                  <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">Possible Operational Explanations (Verify Physically)</div>
                    <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400">
                      {safeJsonArray<string>(selected.ai_possible_explanations_json).map((ex, idx) => (
                        <li key={idx}>{ex}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px]">
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold">Recipe Changes</div>
                    <div className="text-slate-500 mt-0.5">{safeJsonArray(selected.recipe_diff_json).length} version event(s)</div>
                  </div>
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold">Stock Movements</div>
                    <div className="text-slate-500 mt-0.5">{safeJsonArray(selected.movement_evidence_json).length} ledger record(s)</div>
                  </div>
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold">PO / GRN Pricing</div>
                    <div className="text-slate-500 mt-0.5">{safeJsonArray(selected.purchasing_evidence_json).length} purchasing doc(s)</div>
                  </div>
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold">Waste & Opname</div>
                    <div className="text-slate-500 mt-0.5">
                      {safeJsonArray(selected.waste_evidence_json).length} waste · {safeJsonArray(selected.count_diff_json).length} count
                    </div>
                  </div>
                </div>

                {canAct && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-slate-500 mb-1">Assign Owner</label>
                        <input type="text" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                      </div>
                      <div>
                        <label className="block text-slate-500 mb-1">Confirmed Root Cause</label>
                        <select value={rootCause} onChange={(e) => setRootCause(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                          <option value="PORTIONING_AND_YIELD">Portioning & Kitchen Yield</option>
                          <option value="SUPPLIER_PRICE_DRIFT">Supplier Price Drift (PPV)</option>
                          <option value="UNRECORDED_SPOILAGE">Unrecorded Spoilage / Prep Trim</option>
                          <option value="RECIPE_STANDARD_UPDATE">Recipe Version Change</option>
                          <option value="OPNAME_TIMING_DIFF">Stock Count Timing Cutoff</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-500 mb-1">Resolution Notes</label>
                        <input type="text" value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="Action verified..." className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => handleDecide('INVESTIGATING')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                        <SearchCheck className="w-3.5 h-3.5 inline mr-1" /> Mark Investigating
                      </button>
                      <button type="button" disabled={busy} onClick={() => handleDecide('RESOLVED')} className="px-3 py-1.5 rounded bg-teal-700 text-white hover:bg-teal-800">
                        <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Resolve Finding
                      </button>
                      <button type="button" disabled={busy} onClick={() => handleDecide('APPROVED')} className="px-3 py-1.5 rounded bg-emerald-700 text-white hover:bg-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Sign-Off & Close
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>
          ) : (
            <SectionCard title="Evidence Inspector">
              <div className="text-xs text-slate-500 py-8 text-center">Select a variance alert to view full cross-module evidence.</div>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 09 · COST TRENDS & GL PERIOD POSTING
// ============================================================================
export function FoodCostTrendsPage({ overview, darkMode, activeRole, onRefresh }: PageProps) {
  const [periodYm, setPeriodYm] = useState('2026-12');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const canPostGl = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole);

  const handlePostGl = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ close_code: string }>('/api/v1/food-cost/post-gl', {
        method: 'POST',
        body: JSON.stringify({ periodYm, outletId: overview.periodFilter.outletId }),
      });
      setMsg({ tone: 'success', text: `Food cost variance close ${res.close_code} posted cleanly to General Ledger (Accounts 5105/5106/5101).` });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'GL posting failed' });
    } finally {
      setBusy(false);
    }
  };

  const trendOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Theoretical Food Cost %', 'Actual Food Cost %'], top: 0 },
    grid: { left: 48, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: overview.costTrends.map((t) => t.period_ym) },
    yAxis: { type: 'value' as const, min: 25, max: 45 },
    series: [
      {
        name: 'Theoretical Food Cost %',
        type: 'line' as const,
        smooth: true,
        data: overview.costTrends.map((t) => t.theoretical_food_cost_pct),
        itemStyle: { color: '#0f766e' },
      },
      {
        name: 'Actual Food Cost %',
        type: 'line' as const,
        smooth: true,
        data: overview.costTrends.map((t) => t.actual_food_cost_pct),
        itemStyle: { color: '#dc2626' },
      },
    ],
  };

  type CloseRow = FoodCostOverviewResponse['periodCloses'][number];
  const closeCols: ColumnDef<CloseRow>[] = [
    { key: 'code', header: 'Close Code', render: (r) => <span className="font-mono font-medium">{r.close_code}</span> },
    { key: 'per', header: 'Period', render: (r) => <span className="font-mono">{r.period_ym}</span> },
    { key: 'theo', header: 'Theo COGS', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.theoretical_cogs_idr)}</span> },
    { key: 'act', header: 'Actual COGS', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.actual_cogs_idr)}</span> },
    { key: 'var', header: 'Total Variance', align: 'right', render: (r) => <span className="font-mono tabular-nums font-semibold">{formatIDR(r.total_variance_idr)}</span> },
    { key: 'je', header: 'GL Journal', render: (r) => <span className="font-mono text-xs">{r.journal_entry_number ?? 'Balanced Zero'}</span> },
    { key: 'st', header: 'Status', render: (r) => <StatusIndicator kind="success" label={r.status} /> },
  ];

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} />}

      <SectionCard
        title="Longitudinal Food Cost % Trend (Actual vs Theoretical)"
        subtitle="Tracked across audited monthly periods"
        headerRight={
          canPostGl ? (
            <div className="flex items-center gap-2">
              <input type="month" value={periodYm} onChange={(e) => setPeriodYm(e.target.value)} className="px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <button
                type="button"
                disabled={busy}
                onClick={handlePostGl}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-teal-700 text-white hover:bg-teal-800 text-xs font-medium"
              >
                <BookCheck className="w-3.5 h-3.5" /> Post Period Variances to GL
              </button>
            </div>
          ) : undefined
        }
      >
        <EChartBox option={trendOption} height={300} darkMode={darkMode} />
      </SectionCard>

      <SectionCard title="Posted Food Cost Period Closes & GL Journals" subtitle="Idempotent period guard prevents duplicate accounting postings">
        <DataTable rows={overview.periodCloses} columns={closeCols} rowKey={(r) => r.id} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 10 · COST SETTINGS & LIVE ACCEPTANCE TEST SUITE
// ============================================================================
export function FoodCostSettingsPage({ overview, activeRole, onRefresh }: PageProps) {
  const cfg = overview.config;
  const [varPct, setVarPct] = useState(cfg.variance_alert_pct_threshold);
  const [varIdr, setVarIdr] = useState(cfg.variance_alert_idr_threshold);
  const [ppvPct, setPpvPct] = useState(cfg.ppv_alert_pct_threshold);
  const [wastePct, setWastePct] = useState(cfg.waste_alert_pct_threshold);
  const [targetPct, setTargetPct] = useState(cfg.target_food_cost_pct);
  const [policy, setPolicy] = useState(cfg.waste_in_actual_cogs_policy);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [suiteRes, setSuiteRes] = useState<{
    totalTests: number;
    passed: number;
    failed: number;
    results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }>;
  } | null>(null);

  const canSave = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);
  const canRunTests = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole);

  const handleSave = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/api/v1/food-cost/config', {
        method: 'POST',
        body: JSON.stringify({
          variance_alert_pct_threshold: varPct,
          variance_alert_idr_threshold: varIdr,
          ppv_alert_pct_threshold: ppvPct,
          waste_alert_pct_threshold: wastePct,
          target_food_cost_pct: targetPct,
          waste_in_actual_cogs_policy: policy,
        }),
      });
      setMsg({ tone: 'success', text: 'Food cost variance thresholds and accounting policies saved.' });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleRunSuite = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiFetch<NonNullable<typeof suiteRes>>('/api/v1/food-cost/run-acceptance-tests', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setSuiteRes(res);
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Acceptance suite failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Variance Alert & Accounting Policy Settings" subtitle={`Last updated by ${cfg.updated_by}`}>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Variance Alert Threshold (%)</label>
                <input type="number" step="0.5" value={varPct} onChange={(e) => setVarPct(Number(e.target.value))} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Variance Alert Floor (IDR)</label>
                <input type="number" step="50000" value={varIdr} onChange={(e) => setVarIdr(Number(e.target.value))} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">PPV Alert Threshold (%)</label>
                <input type="number" step="0.5" value={ppvPct} onChange={(e) => setPpvPct(Number(e.target.value))} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Waste Alert Threshold (% Sales)</label>
                <input type="number" step="0.5" value={wastePct} onChange={(e) => setWastePct(Number(e.target.value))} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Target Theoretical Food Cost %</label>
                <input type="number" step="0.1" value={targetPct} onChange={(e) => setTargetPct(Number(e.target.value))} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Waste Accounting Policy</label>
                <select value={policy} onChange={(e) => setPolicy(e.target.value as typeof policy)} className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="SEPARATED_NO_DOUBLE_COUNT">SEPARATED_NO_DOUBLE_COUNT (Recommended)</option>
                  <option value="INCLUDED_IN_DISAPPEARANCE">INCLUDED_IN_DISAPPEARANCE</option>
                </select>
              </div>
            </div>
            {canSave && (
              <button type="button" disabled={busy} onClick={handleSave} className="px-4 py-2 rounded bg-teal-700 text-white hover:bg-teal-800 font-medium">
                Save Policy Configuration
              </button>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Live Acceptance & Reconciliation Suite"
          subtitle="Runs 10 savepoint-isolated verification checks against real engine formulas"
          headerRight={
            canRunTests ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleRunSuite}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-900 dark:bg-teal-700 text-white hover:opacity-90 text-xs font-medium"
              >
                <Play className="w-3.5 h-3.5" /> Run 10 Acceptance Tests
              </button>
            ) : undefined
          }
        >
          {suiteRes ? (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <StatCard label="Total Checks" value={String(suiteRes.totalTests)} tone="primary" />
                <StatCard label="Passed" value={String(suiteRes.passed)} tone="success" />
                <StatCard label="Failed" value={String(suiteRes.failed)} tone={suiteRes.failed > 0 ? 'danger' : 'success'} />
              </div>
              <div className="max-h-[240px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {suiteRes.results.map((r) => (
                  <div key={r.id} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{r.id} · {r.name}</div>
                      <div className="text-[11px] text-slate-500">{r.detail}</div>
                    </div>
                    <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={r.status} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              Click "Run 10 Acceptance Tests" to verify recipe immutability, zero waste double-counting, waterfall parity, PPV, 9 waste categories, GL balance, and synthetic isolation.
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
