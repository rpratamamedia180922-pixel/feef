import { useEffect, useMemo, useState } from 'react';
import type { RecipeBomOverviewResponse, RecipeBomVersionRecord, RecipeWorkflowStage, UserRole } from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { EChartBox } from '../../components/EChartBox';
import { EmptyState, FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { CheckCircle2, Search, ShieldAlert, XCircle } from 'lucide-react';

// ============================================================================
// PAGE 09 · PRODUCTION YIELD ANALYSIS
// ============================================================================
export function ProductionYieldPage({
  overview,
  darkMode,
}: {
  overview: RecipeBomOverviewResponse;
  darkMode: boolean;
}) {
  const { summary, batches } = overview.yieldAnalysis;

  const yieldChart = useMemo(() => {
    const list = batches.slice(0, 12).reverse();
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 20, left: 48, right: 20, bottom: 50 },
      xAxis: { type: 'category' as const, data: list.map((b) => String(b.batch_code)) },
      yAxis: { type: 'value' as const, min: 70, max: 105, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: 'Actual Yield %',
          type: 'line' as const,
          smooth: true,
          data: list.map((b) => Number(b.yield_pct || 100)),
          itemStyle: { color: '#16A34A' },
          markLine: { data: [{ yAxis: 97, name: 'Standard Target 97%' }] },
        },
      ],
    };
  }, [batches]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Average Batch Yield %" value={formatPct(summary.avgYieldPct, 2)} subtext="Actual Good / Expected Output" tone="success" />
        <StatCard label="Planned vs Actual Output" value={`${formatNum(summary.totalActualUnits)} / ${formatNum(summary.totalPlannedUnits)}`} subtext="Units across completed batches" />
        <StatCard label="Yield Variance Units" value={`${summary.overallYieldVarianceUnits >= 0 ? '+' : ''}${summary.overallYieldVarianceUnits}`} subtext="Deviation from standard yield" tone={summary.overallYieldVarianceUnits < 0 ? 'warning' : 'success'} />
        <StatCard label="Production Prep/Cook Waste" value={`${formatNum(summary.totalWasteUnits)} units`} subtext={`${summary.batchCount} tracked batches`} tone={summary.totalWasteUnits > 0 ? 'warning' : 'default'} />
      </div>

      <SectionCard title="Central Kitchen Production Batch Yield Trend" subtitle="Formula: Yield % = Actual Good Output / Expected Output × 100%">
        <EChartBox
          option={yieldChart}
          height={250}
          darkMode={darkMode}
          ariaLabel="Line chart tracking production batch yield percentage against 97% standard target"
        />
      </SectionCard>

      <SectionCard title="Batch Yield & Unit Cost Variance Ledger" subtitle="Connected to production_orders, production_batches, and qc_inspections.">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-2">Batch / Product</th>
                <th className="py-2 px-2">Recipe Ver.</th>
                <th className="py-2 px-2 text-right">Planned / Actual</th>
                <th className="py-2 px-2 text-right">Waste</th>
                <th className="py-2 px-2 text-right">Yield %</th>
                <th className="py-2 px-2 text-right">Actual Unit Cost</th>
                <th className="py-2 pl-2 text-right">QC Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {batches.map((b) => (
                <tr key={String(b.id)}>
                  <td className="py-2 pr-2">
                    <div className="font-medium text-slate-900 dark:text-white">
                      {String(b.batch_code)} · {String(b.product_name)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {String(b.outlet_code)} · {String(b.prod_order_number)} · {String(b.assigned_chef)}
                    </div>
                  </td>
                  <td className="py-2 px-2 font-mono">{String(b.recipe_version)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {String(b.planned_qty)} / {String(b.actual_qty)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                    {String(b.waste_qty)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">
                    {formatPct(Number(b.yield_pct || 100), 1)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {formatIDR(Number(b.unit_actual_cost_idr || 0))}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <StatusIndicator
                      kind={b.qc_status === 'PASS' ? 'success' : b.qc_status === 'REJECT' ? 'danger' : 'warning'}
                      label={String(b.qc_status)}
                    />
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

// ============================================================================
// PAGE 10 · RECIPE COST VARIANCE & IDEMPOTENT POS CONSUMPTION TRAIL
// ============================================================================
export function RecipeCostVariancePage({
  overview,
  darkMode,
}: {
  overview: RecipeBomOverviewResponse;
  darkMode: boolean;
}) {
  const { recipes, glReconciliation } = overview.costVariance;

  const varChart = useMemo(() => {
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 20, left: 56, right: 20, bottom: 50 },
      xAxis: { type: 'category' as const, data: recipes.map((r) => r.sku) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `${Math.round(v / 1000)}k` } },
      series: [
        { name: 'WACC vs Standard Variance (IDR)', type: 'bar' as const, data: recipes.map((r) => r.wac_variance_idr), itemStyle: { color: '#1D4ED8' } },
        { name: 'Latest PO vs Standard Variance (IDR)', type: 'bar' as const, data: recipes.map((r) => r.latest_po_variance_idr), itemStyle: { color: '#D97706' } },
      ],
    };
  }, [recipes]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatCard
          label="GL Account 1201 (Inventory)"
          value={formatIDR(glReconciliation.glInventory1201BalanceIdr, true)}
          subtext={`Physical Balances: ${formatIDR(glReconciliation.physicalBalancesValueIdr, true)}`}
        />
        <StatCard
          label="GL Posted Food COGS (5101–5106)"
          value={formatIDR(glReconciliation.glNetFoodCogsIdr, true)}
          subtext="Reconciled against stock movements"
          tone="success"
        />
        <StatCard
          label="Idempotent POS Consumption Logs"
          value={String(overview.posConsumptionLogs.length)}
          subtext="Zero duplicate KDS/POS deductions"
          tone="success"
        />
      </div>

      <SectionCard
        title="Recipe Unit Cost Variance (Standard BOM vs Valuation Drift)"
        subtitle="Highlights supplier price inflation or FIFO/WACC divergence against approved standard recipes."
      >
        <EChartBox
          option={varChart}
          height={250}
          darkMode={darkMode}
          ariaLabel="Bar chart of recipe unit cost variances comparing WACC and Latest Purchase costs against standard BOM"
        />
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-400">
                <th className="py-2 pr-2">SKU / Recipe</th>
                <th className="py-2 px-2 text-right">Std Unit Cost</th>
                <th className="py-2 px-2 text-right">WACC Drift</th>
                <th className="py-2 px-2 text-right">Latest PO Drift</th>
                <th className="py-2 px-2 text-right">POS Orders</th>
                <th className="py-2 pl-2 text-right">POS Deducted COGS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {recipes.map((r) => (
                <tr key={r.recipe_version_id}>
                  <td className="py-2 pr-2 font-medium text-slate-900 dark:text-white">
                    {r.sku} · {r.recipe_name}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(r.std_unit_cost_idr)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {r.wac_variance_idr >= 0 ? '+' : ''}
                    {formatIDR(r.wac_variance_idr)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {r.latest_po_variance_idr >= 0 ? '+' : ''}
                    {formatIDR(r.latest_po_variance_idr)} ({r.latest_po_variance_pct}%)
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{r.pos_orders_deducted}</td>
                  <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold">{formatIDR(r.pos_actual_cogs_idr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Idempotent POS & KDS Consumption Audit Trail"
        subtitle="Every order-item ingredient deduction pins its effective recipe_version_code and unique idempotency_key."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-400">
                <th className="py-2 pr-2">Order / Source</th>
                <th className="py-2 px-2">SKU / Pinned Version</th>
                <th className="py-2 px-2">Ingredient</th>
                <th className="py-2 px-2 text-right">Theoretical Qty</th>
                <th className="py-2 pl-2 text-right">Cost (IDR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {overview.posConsumptionLogs.slice(0, 20).map((log) => (
                <tr key={String(log.id)}>
                  <td className="py-1.5 pr-2">
                    <div className="font-mono font-medium">
                      {String(log.order_number)} · {String(log.source_type)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">{String(log.idempotency_key)}</div>
                  </td>
                  <td className="py-1.5 px-2">
                    {String(log.sku)} · <span className="font-mono font-semibold">{String(log.recipe_version_code)}</span>
                  </td>
                  <td className="py-1.5 px-2">
                    {String(log.ingredient_code)} · {String(log.ingredient_name)}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                    {String(log.theoretical_qty)} {String(log.unit)}
                  </td>
                  <td className="py-1.5 pl-2 text-right font-mono tabular-nums font-semibold">
                    {formatIDR(Number(log.total_cost_idr || 0))}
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

// ============================================================================
// PAGE 11 · FORWARD & BACKWARD BATCH TRACEABILITY (RECALL ENGINE)
// ============================================================================
export function BatchTraceabilityPage() {
  const [query, setQuery] = useState('');
  const [trace, setTrace] = useState<{
    ingredientBatches: Array<Record<string, unknown>>;
    productionBatches: Array<
      Record<string, unknown> & {
        consumed_ingredients: Array<Record<string, unknown>>;
        qc_inspections: Array<Record<string, unknown>>;
        temperature_logs: Array<Record<string, unknown>>;
      }
    >;
    posConsumptionTraces: Array<Record<string, unknown>>;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const runTrace = async (qVal = query) => {
    setLoading(true);
    try {
      const res = await apiFetch<typeof trace>(`/api/v1/recipe-bom/traceability?q=${encodeURIComponent(qVal)}`);
      setTrace(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runTrace('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <SectionCard
        title="Forward & Backward Batch Recall Traceability"
        subtitle="Trace from Supplier & Raw Ingredient Lot → Central Kitchen Production Batch & QC Logs → Finished Product & POS Order."
        headerRight={
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search batch code, supplier lot, SKU, or order..."
              className="min-h-[32px] w-64 px-2.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={() => runTrace()}
              disabled={loading}
              className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" /> {loading ? 'Tracing...' : 'Trace Chain'}
            </button>
          </div>
        }
      >
        {trace ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1. Raw Ingredient & Supplier Batches ({trace.ingredientBatches.length})
              </div>
              {trace.ingredientBatches.slice(0, 8).map((ib) => (
                <div key={String(ib.id)} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">{String(ib.batch_number)}</span>
                    <StatusIndicator
                      kind={
                        ib.batch_status === 'ACTIVE'
                          ? 'success'
                          : ib.batch_status === 'EXPIRING_SOON'
                            ? 'warning'
                            : 'danger'
                      }
                      label={String(ib.batch_status)}
                    />
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                    {String(ib.ingredient_code)} · {String(ib.ingredient_name)} ({String(ib.qty_available)} {String(ib.unit)} avail)
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Supplier Lot: {String(ib.supplier_batch || 'N/A')} · Vendor: {String(ib.supplier_name || 'N/A')} · Exp: {String(ib.expiration_date)}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                2. Central Kitchen Production Batches & QC ({trace.productionBatches.length})
              </div>
              {trace.productionBatches.slice(0, 6).map((pb) => (
                <div key={String(pb.id)} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {String(pb.batch_code)} → {String(pb.sku)} ({String(pb.recipe_version)})
                    </span>
                    <StatusIndicator kind={pb.qc_status === 'PASS' ? 'success' : 'warning'} label={`QC: ${String(pb.qc_status)}`} />
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    Output: {String(pb.actual_qty)} units · Yield {String(pb.yield_pct)}% · Outlet {String(pb.outlet_code)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Inputs:{' '}
                    {pb.consumed_ingredients
                      .map((ci) => `${String(ci.ingredient_name)} (${String(ci.actual_qty)}; Lots: ${String(ci.candidate_ingredient_batches || 'Linked')})`)
                      .join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<Search className="w-5 h-5" aria-hidden="true" />}
            title="Enter Recall Query"
            description="Search by ingredient batch number or production batch code."
          />
        )}
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 12 · RECIPE APPROVAL & RBAC GOVERNANCE
// ============================================================================
export function RecipeApprovalPage({
  overview,
  activeRole,
  onMutated,
}: {
  overview: RecipeBomOverviewResponse;
  activeRole: UserRole;
  onMutated: (msg: string) => void;
}) {
  const [reasonMap, setReasonMap] = useState<Record<number, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const actionable = useMemo(
    () =>
      overview.recipes.filter(
        (r) => r.workflow_stage === 'UNDER_REVIEW' || r.workflow_stage === 'DRAFT' || r.workflow_stage === 'APPROVED'
      ),
    [overview.recipes]
  );

  const transition = async (recipe: RecipeBomVersionRecord, targetStage: RecipeWorkflowStage) => {
    setBusyId(recipe.id);
    setErr(null);
    try {
      await apiFetch(`/api/v1/recipe-bom/recipes/${recipe.id}/workflow`, {
        method: 'POST',
        body: JSON.stringify({
          targetStage,
          reason: reasonMap[recipe.id] || `Governance decision: ${targetStage} by ${activeRole}`,
        }),
      });
      onMutated(`Recipe ${recipe.recipe_code} (${recipe.version_code}) transitioned to ${targetStage}.`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Workflow transition failed');
    } finally {
      setBusyId(null);
    }
  };

  const canApprove = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole);

  return (
    <div className="space-y-4">
      {!canApprove && (
        <FeedbackBanner
          tone="warning"
          message={`Active Role '${activeRole}' has read/draft permissions only. Recipe APPROVAL, REJECTION, and ARCHIVING require OWNER, MANAGEMENT, or FINANCE role (enforced server-side with HTTP 403).`}
        />
      )}
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <SectionCard
        title="Recipe Approval & Lifecycle Governance"
        subtitle="Workflow: DRAFT → UNDER_REVIEW → APPROVED / REJECTED / ARCHIVED. Approving a version automatically archives the prior active version without altering historical data."
      >
        <div className="space-y-2.5">
          {actionable.map((r) => (
            <div
              key={r.id}
              className="p-3 rounded border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {r.recipe_code} · {r.recipe_name}
                  </span>
                  <span className="font-mono text-slate-500">{r.version_code}</span>
                  <StatusIndicator
                    kind={r.workflow_stage === 'APPROVED' ? 'success' : r.workflow_stage === 'UNDER_REVIEW' ? 'warning' : 'neutral'}
                    label={r.workflow_stage}
                  />
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  SKU {r.sku} · Effective {r.effective_from} · Unit Cost {formatIDR(r.unit_product_cost_idr)} · Food Cost {formatPct(r.food_cost_pct, 1)} · Created by {r.created_by}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={reasonMap[r.id] ?? ''}
                  onChange={(e) => setReasonMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Approval / review note..."
                  className="min-h-[30px] w-44 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                {r.workflow_stage === 'DRAFT' && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => transition(r, 'UNDER_REVIEW')}
                    className="min-h-[30px] px-2.5 py-1 bg-amber-600 text-white rounded font-medium hover:bg-amber-700 disabled:opacity-50"
                  >
                    Submit Review
                  </button>
                )}
                {(r.workflow_stage === 'UNDER_REVIEW' || r.workflow_stage === 'DRAFT') && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => transition(r, 'APPROVED')}
                      className="min-h-[30px] px-2.5 py-1 bg-emerald-700 text-white rounded font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => transition(r, 'REJECTED')}
                      className="min-h-[30px] px-2.5 py-1 bg-rose-700 text-white rounded font-medium hover:bg-rose-800 disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Reject
                    </button>
                  </>
                )}
                {r.workflow_stage === 'APPROVED' && r.is_sample_template === 0 && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => transition(r, 'ARCHIVED')}
                    className="min-h-[30px] px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" /> Archive
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
