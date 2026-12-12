import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  MenuEngineeringHealthResponse,
  MenuEngineeringOverviewResponse,
  MenuPeriodCompareResponse,
  ProductLifecycleStageType,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import {
  CheckCircle2,
  FlaskConical,
  GitCompare,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface PageProps {
  overview: MenuEngineeringOverviewResponse;
  health: MenuEngineeringHealthResponse | null;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
}

// ============================================================================
// PAGE 08 · MENU RECOMMENDATIONS & STRATEGY ENGINE
// ============================================================================
export function MenuRecommendationsPage({ overview, activeRole, onRefresh }: PageProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [noteById, setNoteById] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const canReview = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  const handleGenerate = async () => {
    setGenerating(true);
    setMsg(null);
    try {
      const r = await apiFetch<{ createdCount: number; periodYm: string }>('/api/v1/menu-engineering/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ outletId: overview.filters.outletId, category: overview.filters.category === 'ALL' ? null : overview.filters.category }),
      });
      setMsg({
        tone: 'success',
        text: r.createdCount > 0 ? `Generated ${r.createdCount} new strategy recommendations for ${r.periodYm}.` : 'All current quadrant recommendations are already up to date.',
      });
      onRefresh();
    } catch (e: unknown) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Failed to generate recommendations' });
    } finally {
      setGenerating(false);
    }
  };

  const handleDecide = async (id: number, action: 'APPROVE' | 'IMPLEMENT' | 'DISMISS' | 'REOPEN') => {
    setBusyId(id);
    setMsg(null);
    try {
      await apiFetch(`/api/v1/menu-engineering/recommendations/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ action, review_notes: noteById[id] || '' }),
      });
      setMsg({ tone: 'success', text: `Recommendation updated (${action}). Audit trail recorded.` });
      onRefresh();
    } catch (e: unknown) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Decision failed' });
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = overview.recommendations.filter((r) => r.status === 'PENDING_REVIEW').length;
  const approvedCount = overview.recommendations.filter((r) => r.status === 'APPROVED').length;
  const implCount = overview.recommendations.filter((r) => r.status === 'IMPLEMENTED').length;
  const potentialCm = overview.recommendations
    .filter((r) => r.status !== 'DISMISSED')
    .reduce((s, r) => s + r.expected_cm_delta_idr, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Pending Review" value={pendingCount} tone={pendingCount > 0 ? 'warning' : 'success'} />
        <StatCard label="Approved Queue" value={approvedCount} tone="primary" />
        <StatCard label="Implemented Actions" value={implCount} tone="success" />
        <StatCard label="Est. Monthly CM Opportunity" value={formatIDR(potentialCm, true)} tone="success" />
      </div>

      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} onDismiss={() => setMsg(null)} />}

      <SectionCard
        title="Quadrant Strategy Playbook & Operational Guardrails"
        subtitle="Recommendations combine Menu Matrix positioning with live recipe availability & stock constraints"
        headerRight={
          <button
            type="button"
            disabled={generating || !canReview}
            onClick={handleGenerate}
            className="min-h-[34px] px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{generating ? 'Refreshing...' : 'Generate Fresh Playbook'}</span>
          </button>
        }
      >
        <div className="space-y-3">
          {overview.recommendations.map((rec) => {
            const statusKind =
              rec.status === 'IMPLEMENTED' || rec.status === 'APPROVED'
                ? 'success'
                : rec.status === 'DISMISSED'
                  ? 'neutral'
                  : 'warning';
            return (
              <div
                key={rec.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{rec.rec_code}</span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{rec.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                      {rec.sku} · {rec.product_name} · Quadrant: {rec.quadrant} · Est. Impact: +{formatIDR(rec.expected_cm_delta_idr)} CM (+{formatPct(rec.expected_margin_lift_pct, 1)} margin)
                    </div>
                  </div>
                  <StatusIndicator kind={statusKind} label={rec.status.replace('_', ' ')} />
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{rec.rationale}</p>
                <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded px-2.5 py-1.5">
                  <strong>Operational Constraint:</strong> {rec.operational_constraints}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <input
                    type="text"
                    placeholder={rec.review_notes || 'Optional review / implementation note...'}
                    value={noteById[rec.id] ?? ''}
                    onChange={(e) => setNoteById((prev) => ({ ...prev, [rec.id]: e.target.value }))}
                    className="flex-1 min-w-[200px] min-h-[30px] px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec.status === 'PENDING_REVIEW' && (
                      <button
                        type="button"
                        disabled={!canReview || busyId === rec.id}
                        onClick={() => handleDecide(rec.id, 'APPROVE')}
                        className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium disabled:opacity-40"
                      >
                        Approve
                      </button>
                    )}
                    {rec.status !== 'IMPLEMENTED' && (
                      <button
                        type="button"
                        disabled={!canReview || busyId === rec.id}
                        onClick={() => handleDecide(rec.id, 'IMPLEMENT')}
                        className="px-2.5 py-1 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium disabled:opacity-40"
                      >
                        Mark Implemented
                      </button>
                    )}
                    {rec.status !== 'DISMISSED' ? (
                      <button
                        type="button"
                        disabled={!canReview || busyId === rec.id}
                        onClick={() => handleDecide(rec.id, 'DISMISS')}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                      >
                        Dismiss
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canReview || busyId === rec.id}
                        onClick={() => handleDecide(rec.id, 'REOPEN')}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium disabled:opacity-40"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 09 · PRODUCT LIFECYCLE & PRICE HISTORY
// ============================================================================
export function MenuLifecyclePage({ overview, activeRole, onRefresh }: PageProps) {
  const [prodId, setProdId] = useState<number>(overview.items[0]?.product_id ?? 1);
  const [stage, setStage] = useState<ProductLifecycleStageType>('GROWTH');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const canEdit = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  const submitLifecycle = async () => {
    setSaving(true);
    setMsg(null);
    try {
      await apiFetch('/api/v1/menu-engineering/lifecycle', {
        method: 'POST',
        body: JSON.stringify({ product_id: prodId, lifecycle_stage: stage, notes }),
      });
      setMsg({ tone: 'success', text: `Lifecycle stage updated to ${stage}.` });
      setNotes('');
      onRefresh();
    } catch (e: unknown) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Lifecycle update failed' });
    } finally {
      setSaving(false);
    }
  };

  type LifeRow = MenuEngineeringOverviewResponse['lifecycleEvents'][number];
  const lifeCols: ColumnDef<LifeRow>[] = [
    { key: 'sku', header: 'Item', render: (r) => <span className="font-medium">{r.sku} · {r.product_name}</span> },
    {
      key: 'stage',
      header: 'Lifecycle Stage',
      render: (r) => (
        <StatusIndicator
          kind={r.lifecycle_stage === 'GROWTH' ? 'success' : r.lifecycle_stage === 'DECLINING' || r.lifecycle_stage === 'RETIRED' ? 'danger' : 'info'}
          label={r.lifecycle_stage}
        />
      ),
    },
    { key: 'date', header: 'Effective Date', render: (r) => <span className="font-mono text-xs">{r.effective_date}</span> },
    { key: 'notes', header: 'Notes', render: (r) => r.notes },
    { key: 'by', header: 'Recorded By', render: (r) => r.recorded_by },
  ];

  type PriceRow = MenuEngineeringOverviewResponse['priceHistory'][number];
  const priceCols: ColumnDef<PriceRow>[] = [
    { key: 'sku', header: 'Item', render: (r) => <span className="font-medium">{r.sku} · {r.product_name}</span> },
    { key: 'chan', header: 'Channel', render: (r) => <span className="font-mono text-xs">{r.channel_code}</span> },
    { key: 'price', header: 'Selling Price', align: 'right', render: (r) => formatIDR(r.selling_price_idr) },
    { key: 'from', header: 'Effective From', render: (r) => <span className="font-mono text-xs">{r.effective_from}</span> },
    { key: 'to', header: 'Effective To', render: (r) => <span className="font-mono text-xs">{r.effective_to || 'ACTIVE'}</span> },
    { key: 'reason', header: 'Change Rationale', render: (r) => r.reason },
  ];

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} onDismiss={() => setMsg(null)} />}

      <SectionCard title="Update Product Lifecycle Classification" subtitle="Track menu items across Launch → Growth → Maturity → Decline → Retirement">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
          <div>
            <label htmlFor="life-sku" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Menu SKU</label>
            <select
              id="life-sku"
              value={prodId}
              onChange={(e) => setProdId(Number(e.target.value))}
              className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {overview.items.map((i) => (
                <option key={i.product_id} value={i.product_id}>
                  {i.sku} · {i.name} ({i.lifecycle_stage})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="life-stage" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Lifecycle Stage</label>
            <select
              id="life-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as ProductLifecycleStageType)}
              className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="LAUNCH">LAUNCH</option>
              <option value="GROWTH">GROWTH</option>
              <option value="MATURE">MATURE</option>
              <option value="DECLINING">DECLINING</option>
              <option value="RETIRED">RETIRED</option>
            </select>
          </div>
          <div>
            <label htmlFor="life-note" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Transition Notes</label>
            <input
              id="life-note"
              type="text"
              placeholder="e.g. Seasonal review or margin trigger"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <button
              type="button"
              disabled={!canEdit || saving}
              onClick={submitLifecycle}
              className="w-full min-h-[34px] px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-800 text-white font-medium disabled:opacity-45"
            >
              {saving ? 'Recording...' : 'Record Lifecycle Stage'}
            </button>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Product Lifecycle Event Timeline" noPadding>
        <DataTable rows={overview.lifecycleEvents} columns={lifeCols} rowKey={(r) => String(r.id)} pageSize={10} />
      </SectionCard>

      <SectionCard title="Historical Selling Price Ledger (Effective-Date Audit)" noPadding>
        <DataTable rows={overview.priceHistory} columns={priceCols} rowKey={(r) => String(r.id)} pageSize={10} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 10 · HISTORICAL COMPARISON, HEALTH & ACCEPTANCE TEST SUITE
// ============================================================================
export function MenuHistoricalComparisonPage({ overview, health, darkMode, activeRole }: PageProps) {
  const [periodAStart, setPeriodAStart] = useState('2026-01-01');
  const [periodAEnd, setPeriodAEnd] = useState('2026-12-08');
  const [periodBStart, setPeriodBStart] = useState('2026-12-09');
  const [periodBEnd, setPeriodBEnd] = useState('2026-12-31');
  const [cmpData, setCmpData] = useState<MenuPeriodCompareResponse | null>(null);
  const [cmpLoading, setCmpLoading] = useState(false);

  const [suiteResult, setSuiteResult] = useState<{
    totalTests: number;
    passed: number;
    failed: number;
    results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }>;
  } | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadComparison = useCallback(async () => {
    setCmpLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({
        periodAStart,
        periodAEnd,
        periodBStart,
        periodBEnd,
        scope: overview.scope,
      });
      if (overview.filters.outletId) qs.set('outletId', String(overview.filters.outletId));
      if (overview.filters.category !== 'ALL') qs.set('category', overview.filters.category);
      const res = await apiFetch<MenuPeriodCompareResponse>(`/api/v1/menu-engineering/compare-periods?${qs.toString()}`);
      setCmpData(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to compare periods');
    } finally {
      setCmpLoading(false);
    }
  }, [periodAStart, periodAEnd, periodBStart, periodBEnd, overview.scope, overview.filters.outletId, overview.filters.category]);

  useEffect(() => {
    loadComparison();
  }, [loadComparison]);

  const runTests = async () => {
    setRunningTests(true);
    setErr(null);
    try {
      const res = await apiFetch<{
        totalTests: number;
        passed: number;
        failed: number;
        results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }>;
      }>('/api/v1/menu-engineering/run-acceptance-tests', { method: 'POST' });
      setSuiteResult(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Acceptance suite failed');
    } finally {
      setRunningTests(false);
    }
  };

  const cmpChartOption = useMemo(() => {
    if (!cmpData) return {};
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Period A Net Revenue', 'Period B Net Revenue'], top: 0 },
      grid: { left: 64, right: 20, top: 36, bottom: 28 },
      xAxis: { type: 'category' as const, data: cmpData.items.map((i) => i.sku) },
      yAxis: { type: 'value' as const },
      series: [
        { name: 'Period A Net Revenue', type: 'bar' as const, data: cmpData.items.map((i) => i.periodA.netRevenueIdr), itemStyle: { color: '#94a3b8' } },
        { name: 'Period B Net Revenue', type: 'bar' as const, data: cmpData.items.map((i) => i.periodB.netRevenueIdr), itemStyle: { color: '#2563eb' } },
      ],
    };
  }, [cmpData]);

  type CmpRow = MenuPeriodCompareResponse['items'][number];
  const cmpCols: ColumnDef<CmpRow>[] = [
    { key: 'sku', header: 'Menu Item', render: (r) => <span className="font-medium">{r.sku} · {r.name}</span> },
    { key: 'ua', header: 'Period A Units / Rev', align: 'right', render: (r) => `${formatNum(r.periodA.units)} · ${formatIDR(r.periodA.netRevenueIdr, true)}` },
    { key: 'ub', header: 'Period B Units / Rev', align: 'right', render: (r) => `${formatNum(r.periodB.units)} · ${formatIDR(r.periodB.netRevenueIdr, true)}` },
    {
      key: 'cm_delta',
      header: 'Unit CM Δ',
      align: 'right',
      render: (r) => (
        <span className={r.deltas.cmDeltaIdr >= 0 ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-red-700 dark:text-red-400 font-semibold'}>
          {r.deltas.cmDeltaIdr >= 0 ? '+' : ''}
          {formatIDR(r.deltas.cmDeltaIdr)} ({r.deltas.cmPctDelta >= 0 ? '+' : ''}{r.deltas.cmPctDelta}pp)
        </span>
      ),
    },
    {
      key: 'shift',
      header: 'Quadrant Migration',
      render: (r) => (
        <span className={`font-mono text-xs font-semibold ${r.deltas.quadrantShift.includes('→') ? 'text-blue-700 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'}`}>
          {r.deltas.quadrantShift}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <SectionCard
        title="Historical Period Comparison & Quadrant Migration"
        subtitle="Compare menu velocity, contribution margin, and quadrant shifts between two custom date ranges"
        headerRight={
          <button
            type="button"
            disabled={cmpLoading}
            onClick={loadComparison}
            className="min-h-[32px] px-3 py-1 rounded bg-slate-900 dark:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cmpLoading ? 'animate-spin' : ''}`} />
            <span>Compare Periods</span>
          </button>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4 text-xs">
          <div>
            <label htmlFor="cmp-a-start" className="block text-slate-500 mb-1">Period A Start</label>
            <input id="cmp-a-start" type="date" value={periodAStart} onChange={(e) => setPeriodAStart(e.target.value)} className="w-full min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label htmlFor="cmp-a-end" className="block text-slate-500 mb-1">Period A End</label>
            <input id="cmp-a-end" type="date" value={periodAEnd} onChange={(e) => setPeriodAEnd(e.target.value)} className="w-full min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label htmlFor="cmp-b-start" className="block text-slate-500 mb-1">Period B Start</label>
            <input id="cmp-b-start" type="date" value={periodBStart} onChange={(e) => setPeriodBStart(e.target.value)} className="w-full min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label htmlFor="cmp-b-end" className="block text-slate-500 mb-1">Period B End</label>
            <input id="cmp-b-end" type="date" value={periodBEnd} onChange={(e) => setPeriodBEnd(e.target.value)} className="w-full min-h-[32px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>

        <EChartBox
          option={cmpChartOption}
          height={250}
          darkMode={darkMode}
          isEmpty={!cmpData || cmpData.items.length === 0}
          ariaLabel="Historical period comparison chart"
        />
      </SectionCard>

      {cmpData && (
        <SectionCard title="SKU Quadrant Migration & Margin Deltas" noPadding>
          <DataTable rows={cmpData.items} columns={cmpCols} rowKey={(r) => String(r.product_id)} pageSize={10} />
        </SectionCard>
      )}

      {/* Health & 10-Test Savepoint Verification Runner */}
      <SectionCard
        title="Menu Engineering Integrity Diagnostics & Acceptance Suite (ME-01 – ME-10)"
        subtitle="Savepoint-isolated verification of CM arithmetic, POS net parity, recipe BOM explosion, threshold mutability, refunds & RBAC"
        headerRight={
          <div className="flex items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`${health.status} · POS Diff ${formatIDR(health.posReconciliationDiffIdr)}`}
              />
            )}
            <button
              type="button"
              disabled={runningTests || !['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole)}
              onClick={runTests}
              className="min-h-[34px] px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>{runningTests ? 'Running Suite...' : 'Run 10 Acceptance Tests'}</span>
            </button>
          </div>
        }
      >
        {suiteResult ? (
          <div className="space-y-2.5">
            <div className="text-xs font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>
                Passed {suiteResult.passed} / {suiteResult.totalTests} tests ({suiteResult.failed} failed)
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {suiteResult.results.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {r.id} · {r.name}
                    </span>
                    <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={`${r.status} (${r.durationMs}ms)`} />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono">{r.detail}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click &ldquo;Run 10 Acceptance Tests&rdquo; (requires OWNER, MANAGEMENT, or FINANCE role) to execute full transactional validation safely inside SQLite SAVEPOINTs without altering live records.
          </p>
        )}
      </SectionCard>
    </div>
  );
}
