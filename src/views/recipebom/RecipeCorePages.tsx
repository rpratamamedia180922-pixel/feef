import { useEffect, useMemo, useState } from 'react';
import type {
  BomCalculationPreview,
  BomComponentType,
  RecipeBomAcceptanceSuiteResponse,
  RecipeBomHealthResponse,
  RecipeBomOverviewResponse,
  RecipeBomVersionRecord,
  RecipeCostingMethod,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { resolvePosProductImage } from '../../lib/posImages';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { EmptyState, FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { CheckCircle2, Copy, Download, FileCheck2, Flame, Layers, Play, Plus, Sparkles, Trash2 } from 'lucide-react';

function ProductThumb({ imageKey, sku, name, size = 'md' }: { imageKey?: string; sku?: string; name: string; size?: 'sm' | 'md' | 'lg' }) {
  const imgSrc = resolvePosProductImage(imageKey, sku);
  const boxCls = size === 'lg' ? 'w-20 h-20' : size === 'sm' ? 'w-9 h-9' : 'w-12 h-12';
  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={name}
        className={`${boxCls} rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${boxCls} rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex flex-col items-center justify-center shrink-0 text-amber-700 dark:text-amber-300`}
      aria-label={name}
    >
      <Flame className={size === 'lg' ? 'w-7 h-7' : 'w-4 h-4'} aria-hidden="true" />
      {size === 'lg' && <span className="text-[9px] font-mono uppercase mt-1">Template</span>}
    </div>
  );
}

// ============================================================================
// PAGE 01 · RECIPE OVERVIEW
// ============================================================================
export function RecipeOverviewPage({
  overview,
  health,
  activeRole,
  darkMode,
  onOpenBuilder,
  onOpenCatalog,
  onOpenApproval,
}: {
  overview: RecipeBomOverviewResponse;
  health: RecipeBomHealthResponse | null;
  activeRole: UserRole;
  darkMode: boolean;
  onOpenBuilder: (recipe?: RecipeBomVersionRecord) => void;
  onOpenCatalog: () => void;
  onOpenApproval: () => void;
}) {
  const [suiteRes, setSuiteRes] = useState<RecipeBomAcceptanceSuiteResponse | null>(null);
  const [runningSuite, setRunningSuite] = useState(false);
  const [suiteErr, setSuiteErr] = useState<string | null>(null);

  const activeProductionRecipes = useMemo(
    () => overview.recipes.filter((r) => r.workflow_stage === 'APPROVED' && r.is_sample_template === 0),
    [overview.recipes]
  );

  const sampleTemplate = useMemo(
    () => overview.recipes.find((r) => r.is_sample_template === 1) ?? null,
    [overview.recipes]
  );

  const costMarginChart = useMemo(() => {
    const list = activeProductionRecipes;
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 20, left: 56, right: 20, bottom: 50 },
      xAxis: {
        type: 'category' as const,
        data: list.map((r) => r.sku),
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value' as const,
        axisLabel: { formatter: (v: number) => `${Math.round(v / 1000)}k`, fontSize: 10 },
      },
      series: [
        {
          name: 'Unit Food Cost (IDR)',
          type: 'bar' as const,
          stack: 'price',
          data: list.map((r) => r.unit_food_cost_idr),
          itemStyle: { color: '#1D4ED8' },
        },
        {
          name: 'Packaging Cost (IDR)',
          type: 'bar' as const,
          stack: 'price',
          data: list.map((r) => r.unit_product_cost_idr - r.unit_food_cost_idr),
          itemStyle: { color: '#64748B' },
        },
        {
          name: 'Contribution Margin (IDR)',
          type: 'bar' as const,
          stack: 'price',
          data: list.map((r) => r.contribution_margin_idr),
          itemStyle: { color: '#16A34A' },
        },
      ],
    };
  }, [activeProductionRecipes]);

  const foodCostPctChart = useMemo(() => {
    const list = activeProductionRecipes;
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { top: 20, left: 48, right: 24, bottom: 36 },
      xAxis: { type: 'category' as const, data: list.map((r) => r.sku), axisLabel: { fontSize: 11 } },
      yAxis: { type: 'value' as const, max: 60, axisLabel: { formatter: '{value}%', fontSize: 10 } },
      series: [
        {
          name: 'Theoretical Food Cost %',
          type: 'bar' as const,
          data: list.map((r) => ({
            value: r.food_cost_pct,
            itemStyle: { color: r.food_cost_pct > 35 ? '#DC2626' : r.food_cost_pct > 30 ? '#D97706' : '#16A34A' },
          })),
          label: { show: true, position: 'top' as const, formatter: '{c}%', fontSize: 10 },
        },
      ],
    };
  }, [activeProductionRecipes]);

  const handleRunAcceptance = async () => {
    setRunningSuite(true);
    setSuiteErr(null);
    try {
      const res = await apiFetch<RecipeBomAcceptanceSuiteResponse>('/api/v1/recipe-bom/run-acceptance-tests', {
        method: 'POST',
      });
      setSuiteRes(res);
    } catch (e: unknown) {
      setSuiteErr(e instanceof Error ? e.message : 'Acceptance suite execution failed');
    } finally {
      setRunningSuite(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          label="Active Approved Recipes"
          value={String(overview.kpis.approvedActiveCount)}
          subtext={`${overview.kpis.totalRecipes} total versions incl. archived`}
          tone="success"
        />
        <StatCard
          label="Pending Review / Draft"
          value={`${overview.kpis.pendingApprovalCount} / ${overview.kpis.draftCount}`}
          subtext="Governance workflow queue"
          tone={overview.kpis.pendingApprovalCount > 0 ? 'warning' : 'default'}
        />
        <StatCard
          label="Avg Theoretical Food Cost"
          value={formatPct(overview.kpis.avgFoodCostPct, 2)}
          subtext={`Policy: ${overview.policy.default_costing_method}`}
        />
        <StatCard
          label="Avg Contribution Margin"
          value={formatPct(overview.kpis.avgCmPct, 2)}
          subtext="Net of food + packaging"
          tone="success"
        />
        <StatCard
          label="Production Batch Yield"
          value={formatPct(overview.kpis.avgProductionYieldPct, 1)}
          subtext={`${overview.yieldAnalysis.summary.completedCount} completed CK batches`}
        />
        <StatCard
          label="Ingredient & Unit Rules"
          value={`${overview.kpis.ingredientsCount} / ${overview.kpis.unitConversionsCount}`}
          subtext={`${overview.kpis.posConsumptionLogsCount} idempotent POS logs`}
        />
      </div>

      {sampleTemplate && (
        <SectionCard
          title="Sample Demonstration Recipe Template (Isolated From Actual Purchasing Costs)"
          subtitle="Reference Chicken Burger BOM template demonstrating pcs, slice, gram-to-kg conversion, and packaging set without altering live store PO/COGS actuals."
          headerRight={
            <button
              type="button"
              onClick={() => onOpenBuilder(sampleTemplate)}
              className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Open in Recipe Builder
            </button>
          }
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ProductThumb imageKey={sampleTemplate.image_key} sku={sampleTemplate.sku} name={sampleTemplate.recipe_name} size="lg" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {sampleTemplate.recipe_code} · {sampleTemplate.recipe_name}
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Demo Template Only · Version {sampleTemplate.version_code} · Yield {sampleTemplate.yield_pct}% · Prep {sampleTemplate.prep_time_min}m / Cook {sampleTemplate.cook_time_min}m
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {sampleTemplate.items.map((it) => `${it.ingredient_name.replace(' (Template)', '')}: ${it.net_qty_per_unit} ${it.input_unit}`).join(' · ')}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 pt-3 lg:pt-0 lg:pl-4 shrink-0 text-right">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Unit Food Cost</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                  {formatIDR(sampleTemplate.unit_food_cost_idr)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Total BOM + Pkg</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-blue-700 dark:text-blue-400">
                  {formatIDR(sampleTemplate.unit_product_cost_idr)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Demo Food Cost %</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatPct(sampleTemplate.food_cost_pct, 1)}
                </div>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Unit Cost & Contribution Margin Stack by Menu SKU"
          subtitle="Approved production recipes (Food Cost + Packaging + Margin = Selling Price)"
          headerRight={
            <button
              type="button"
              onClick={onOpenCatalog}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Open Full Catalog →
            </button>
          }
        >
          <EChartBox
            option={costMarginChart}
            height={270}
            darkMode={darkMode}
            ariaLabel="Stacked bar chart of food cost, packaging cost, and contribution margin per menu SKU"
          />
        </SectionCard>

        <SectionCard
          title="Theoretical Food Cost % Against 35% QSR Guardrail"
          subtitle="Computed from authoritative approved recipe_versions BOM specifications"
          headerRight={
            <button
              type="button"
              onClick={onOpenApproval}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Governance Queue →
            </button>
          }
        >
          <EChartBox
            option={foodCostPctChart}
            height={270}
            darkMode={darkMode}
            ariaLabel="Bar chart of theoretical food cost percentage by product SKU"
          />
        </SectionCard>
      </div>

      <SectionCard
        title="Recipe Engine Health & 12-Point Acceptance Test Suite"
        subtitle="Non-destructive SQLite SAVEPOINT verification across BOM math, unit conversions, historical pinning, POS/KDS idempotency, yield, GL, and RBAC."
        headerRight={
          <div className="flex items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`Sync Status: ${health.status}`}
              />
            )}
            <button
              type="button"
              onClick={handleRunAcceptance}
              disabled={runningSuite || !['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole)}
              className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded-md hover:bg-slate-800 dark:hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {runningSuite ? 'Running 12 Checks...' : 'Run 12-Test Acceptance Suite'}
            </button>
          </div>
        }
      >
        {suiteErr && <FeedbackBanner tone="error" message={suiteErr} className="mb-3" />}
        {health && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3 text-xs">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Inventory Balance Sync</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5 text-slate-900 dark:text-white">
                {health.checks.inventoryBalanceSyncMismatch} mismatches
              </div>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Active SKUs Without Recipe</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5 text-slate-900 dark:text-white">
                {health.checks.activeProductsMissingApprovedRecipe} missing
              </div>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Duplicate POS Deductions</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5 text-slate-900 dark:text-white">
                {health.checks.duplicatePosConsumptionKeys} duplicates
              </div>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500 dark:text-slate-400">Negative Stock Items</div>
              <div className="font-mono tabular-nums font-semibold mt-0.5 text-slate-900 dark:text-white">
                {health.checks.negativeStockIngredients} below zero
              </div>
            </div>
          </div>
        )}

        {suiteRes && (
          <div className="space-y-2">
            <FeedbackBanner
              tone={suiteRes.allPassed ? 'success' : 'error'}
              message={`${suiteRes.runCode}: ${suiteRes.passedTests}/${suiteRes.totalTests} automated acceptance checks passed.`}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {suiteRes.results.map((r) => (
                <div
                  key={r.testId}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono mr-1.5">{r.testId}</span>
                      {r.name}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5 break-words">{r.details}</div>
                  </div>
                  <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={r.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 02 · RECIPE CATALOG
// ============================================================================
export function RecipeCatalogPage({
  overview,
  onEditInBuilder,
  onOpenVersions,
}: {
  overview: RecipeBomOverviewResponse;
  onEditInBuilder: (recipe: RecipeBomVersionRecord) => void;
  onOpenVersions: (productId: number) => void;
}) {
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [showTemplates, setShowTemplates] = useState(true);

  const filteredRows = useMemo(() => {
    return overview.recipes.filter((r) => {
      if (!showTemplates && r.is_sample_template === 1) return false;
      if (stageFilter !== 'ALL' && r.workflow_stage !== stageFilter) return false;
      return true;
    });
  }, [overview.recipes, stageFilter, showTemplates]);

  const cols: ColumnDef<RecipeBomVersionRecord>[] = [
    {
      key: 'recipe',
      header: 'Recipe & Product',
      sortValue: (r) => r.recipe_code,
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <ProductThumb imageKey={r.image_key} sku={r.sku} name={r.recipe_name} size="sm" />
          <div className="min-w-0">
            <div className="font-medium text-slate-900 dark:text-white truncate">
              {r.recipe_code} · {r.recipe_name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {r.sku} · {r.product_category}
              {r.outlet_code ? ` · Override: ${r.outlet_code}` : ' · All Outlets'}
              {r.is_sample_template === 1 ? ' · SAMPLE TEMPLATE' : ''}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'version',
      header: 'Version / Stage',
      sortValue: (r) => r.version_code,
      render: (r) => (
        <div className="space-y-0.5">
          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
            {r.version_code} · Eff. {r.effective_from}
          </div>
          <StatusIndicator
            kind={
              r.workflow_stage === 'APPROVED'
                ? 'success'
                : r.workflow_stage === 'UNDER_REVIEW'
                  ? 'warning'
                  : r.workflow_stage === 'REJECTED'
                    ? 'danger'
                    : 'neutral'
            }
            label={r.workflow_stage}
          />
        </div>
      ),
    },
    {
      key: 'yield',
      header: 'Batch / Yield',
      align: 'right',
      sortValue: (r) => r.yield_pct,
      render: (r) => (
        <div className="font-mono tabular-nums text-xs">
          <div>
            {r.expected_yield_units} / {r.batch_size_units} units
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Yield {formatPct(r.yield_pct, 1)} · {r.prep_time_min + r.cook_time_min}m
          </div>
        </div>
      ),
    },
    {
      key: 'cost',
      header: 'Unit Cost',
      align: 'right',
      sortValue: (r) => r.unit_product_cost_idr,
      render: (r) => (
        <div className="font-mono tabular-nums text-xs">
          <div className="font-semibold text-slate-900 dark:text-white">{formatIDR(r.unit_product_cost_idr)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Food {formatIDR(r.unit_food_cost_idr)} · {r.item_count} lines
          </div>
        </div>
      ),
    },
    {
      key: 'margin',
      header: 'Food Cost % / CM',
      align: 'right',
      sortValue: (r) => r.food_cost_pct,
      render: (r) => (
        <div className="font-mono tabular-nums text-xs">
          <div
            className={
              r.food_cost_pct > 36
                ? 'font-semibold text-rose-600 dark:text-rose-400'
                : 'font-semibold text-emerald-700 dark:text-emerald-400'
            }
          >
            {formatPct(r.food_cost_pct, 1)} FC
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">CM {formatIDR(r.contribution_margin_idr)}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => onEditInBuilder(r)}
            className="px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap inline-flex items-center gap-1"
          >
            <Copy className="w-3 h-3" aria-hidden="true" /> Clone / Edit
          </button>
          <button
            type="button"
            onClick={() => onOpenVersions(r.product_id)}
            className="px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded hover:bg-blue-50 dark:hover:bg-blue-950/30 whitespace-nowrap"
          >
            Versions
          </button>
        </div>
      ),
    },
  ];

  return (
    <SectionCard
      title="Authoritative Recipe Master Catalog"
      subtitle="Unified specifications linked directly to RasaOps products, inventory ingredients, central kitchen production, and POS/kitchen display."
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showTemplates}
              onChange={(e) => setShowTemplates(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show Sample Templates
          </label>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="min-h-[32px] px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            aria-label="Filter recipes by approval stage"
          >
            <option value="ALL">All Stages</option>
            <option value="APPROVED">APPROVED</option>
            <option value="UNDER_REVIEW">UNDER_REVIEW</option>
            <option value="DRAFT">DRAFT</option>
            <option value="ARCHIVED">ARCHIVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <a
            href="/api/v1/recipe-bom/export"
            className="min-h-[32px] px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export XLSX
          </a>
        </div>
      }
    >
      <DataTable
        rows={filteredRows}
        columns={cols}
        rowKey={(r) => r.id}
        pageSize={10}
        searchPlaceholder="Search by recipe code, SKU, product name, or allergen..."
        searchFilter={(r, q) =>
          `${r.recipe_code} ${r.recipe_name} ${r.sku} ${r.product_name} ${r.allergen_tags}`.toLowerCase().includes(q)
        }
        emptyTitle="No Matching Recipes"
        emptyDescription="Create a new recipe version in the Recipe Builder or relax status filters."
      />
    </SectionCard>
  );
}

// ============================================================================
// PAGE 03 · INTERACTIVE RECIPE BUILDER (LIVE COSTING + PRODUCT PREVIEW)
// ============================================================================
interface BuilderLineState {
  ingredient_id: number;
  component_type: BomComponentType;
  required_qty: number;
  input_unit: string;
  prep_loss_pct: number;
  notes: string;
}

export function RecipeBuilderPage({
  overview,
  initialRecipe,
  activeRole,
  onSaved,
}: {
  overview: RecipeBomOverviewResponse;
  initialRecipe: RecipeBomVersionRecord | null;
  activeRole: UserRole;
  onSaved: (msg: string) => void;
}) {
  const defaultProduct = overview.products[0];
  const [productId, setProductId] = useState<number>(initialRecipe?.product_id ?? defaultProduct?.id ?? 1);
  const [variantId, setVariantId] = useState<number | null>(initialRecipe?.variant_id ?? null);
  const [outletId, setOutletId] = useState<number | null>(initialRecipe?.outlet_id ?? null);
  const [versionCode, setVersionCode] = useState<string>(initialRecipe ? `${initialRecipe.version_code}-next` : 'v1.1');
  const [recipeCode, setRecipeCode] = useState<string>(initialRecipe?.recipe_code ? `${initialRecipe.recipe_code}-NEW` : '');
  const [recipeName, setRecipeName] = useState<string>(initialRecipe?.recipe_name ?? '');
  const [effectiveFrom, setEffectiveFrom] = useState<string>(new Date().toISOString().slice(0, 10));
  const [batchSizeUnits, setBatchSizeUnits] = useState<number>(initialRecipe?.batch_size_units ?? 1);
  const [expectedYieldUnits, setExpectedYieldUnits] = useState<number>(initialRecipe?.expected_yield_units ?? 1);
  const [prepTimeMin, setPrepTimeMin] = useState<number>(initialRecipe?.prep_time_min ?? 4);
  const [cookTimeMin, setCookTimeMin] = useState<number>(initialRecipe?.cook_time_min ?? 6);
  const [directVarCost, setDirectVarCost] = useState<number>(initialRecipe?.direct_variable_cost_idr ?? 0);
  const [costingMethod, setCostingMethod] = useState<RecipeCostingMethod>(overview.policy.default_costing_method);
  const [qualityStandards, setQualityStandards] = useState<string>(
    initialRecipe?.quality_standards || 'Core temp >= 74°C, portion tolerance ±3%, visual garnish QC pass.'
  );
  const [foodSafetyNotes, setFoodSafetyNotes] = useState<string>(
    initialRecipe?.food_safety_notes || 'Follow FEFO chilled storage (1–4°C) and separate allergen utensils.'
  );
  const [allergenTags, setAllergenTags] = useState<string>(initialRecipe?.allergen_tags || 'Soy, Chili');
  const [prepStepsText, setPrepStepsText] = useState<string>(
    (initialRecipe?.prep_instructions ?? ['Portion ingredients per BOM.', 'Cook to target temperature and plate.']).join('\n')
  );
  const [changeReason, setChangeReason] = useState<string>('Portion optimization & supplier cost update');

  const [lines, setLines] = useState<BuilderLineState[]>(() => {
    if (initialRecipe && initialRecipe.items.length > 0) {
      return initialRecipe.items.map((it) => ({
        ingredient_id: it.ingredient_id,
        component_type: it.component_type,
        required_qty: it.net_qty_per_unit || it.qty_per_unit,
        input_unit: it.input_unit || it.base_unit,
        prep_loss_pct: it.prep_loss_pct ?? Math.max(0, Number((100 - it.yield_pct).toFixed(2))),
        notes: it.notes || '',
      }));
    }
    const firstIng = overview.ingredients[0];
    return firstIng
      ? [{ ingredient_id: firstIng.id, component_type: 'INGREDIENT', required_qty: 0.16, input_unit: firstIng.unit, prep_loss_pct: 4, notes: '' }]
      : [];
  });

  useEffect(() => {
    if (!initialRecipe) return;
    setProductId(initialRecipe.product_id);
    setVariantId(initialRecipe.variant_id ?? null);
    setOutletId(initialRecipe.outlet_id ?? null);
    setVersionCode(`${initialRecipe.version_code}-r${Math.floor(1 + Math.random() * 9)}`);
    setRecipeCode('');
    setRecipeName(`${initialRecipe.product_name}`);
    setBatchSizeUnits(initialRecipe.batch_size_units || 1);
    setExpectedYieldUnits(initialRecipe.expected_yield_units || 1);
    setPrepTimeMin(initialRecipe.prep_time_min || 4);
    setCookTimeMin(initialRecipe.cook_time_min || 6);
    setDirectVarCost(initialRecipe.direct_variable_cost_idr || 0);
    setQualityStandards(initialRecipe.quality_standards || '');
    setFoodSafetyNotes(initialRecipe.food_safety_notes || '');
    setAllergenTags(initialRecipe.allergen_tags || '');
    setPrepStepsText((initialRecipe.prep_instructions || []).join('\n'));
    if (initialRecipe.items.length > 0) {
      setLines(
        initialRecipe.items.map((it) => ({
          ingredient_id: it.ingredient_id,
          component_type: it.component_type,
          required_qty: it.net_qty_per_unit || it.qty_per_unit,
          input_unit: it.input_unit || it.base_unit,
          prep_loss_pct: it.prep_loss_pct ?? Math.max(0, Number((100 - it.yield_pct).toFixed(2))),
          notes: it.notes || '',
        }))
      );
    }
  }, [initialRecipe]);

  const [preview, setPreview] = useState<BomCalculationPreview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedProduct = useMemo(
    () => overview.products.find((p) => p.id === productId) ?? overview.products[0],
    [overview.products, productId]
  );

  // Live backend BOM cost recalculation whenever any ingredient, qty, unit, loss, yield, or costing method changes
  useEffect(() => {
    if (!productId || lines.length === 0) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setPreviewErr(null);
      try {
        const res = await apiFetch<BomCalculationPreview>('/api/v1/recipe-bom/calculate-preview', {
          method: 'POST',
          body: JSON.stringify({
            product_id: productId,
            batch_size_units: batchSizeUnits,
            expected_yield_units: expectedYieldUnits,
            direct_variable_cost_idr: directVarCost,
            costing_method: costingMethod,
            items: lines.map((l) => ({
              ingredient_id: l.ingredient_id,
              component_type: l.component_type,
              required_qty: l.required_qty,
              input_unit: l.input_unit,
              prep_loss_pct: l.prep_loss_pct,
              notes: l.notes,
            })),
          }),
        });
        if (!cancelled) setPreview(res);
      } catch (e: unknown) {
        if (!cancelled) {
          setPreviewErr(e instanceof Error ? e.message : 'Invalid BOM calculation input');
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [productId, batchSizeUnits, expectedYieldUnits, directVarCost, costingMethod, lines]);

  const loadTemplateIntoBuilder = (skuCode: string) => {
    const match = overview.recipes.find((r) => r.sku === skuCode && r.workflow_stage === 'APPROVED') ?? overview.recipes.find((r) => r.sku === skuCode);
    if (!match) return;
    setProductId(match.product_id);
    setRecipeName(`${match.product_name} (Custom Copy)`);
    setVersionCode(`${match.version_code}-b${Math.floor(10 + Math.random() * 89)}`);
    setBatchSizeUnits(match.batch_size_units || 1);
    setExpectedYieldUnits(match.expected_yield_units || 1);
    setPrepTimeMin(match.prep_time_min);
    setCookTimeMin(match.cook_time_min);
    setQualityStandards(match.quality_standards);
    setFoodSafetyNotes(match.food_safety_notes);
    setAllergenTags(match.allergen_tags);
    setPrepStepsText(match.prep_instructions.join('\n'));
    setLines(
      match.items.map((it) => ({
        ingredient_id: it.ingredient_id,
        component_type: it.component_type,
        required_qty: it.net_qty_per_unit || it.qty_per_unit,
        input_unit: it.input_unit || it.base_unit,
        prep_loss_pct: it.prep_loss_pct,
        notes: it.notes,
      }))
    );
  };

  const addLine = () => {
    const usedIds = new Set(lines.map((l) => l.ingredient_id));
    const nextIng = overview.ingredients.find((i) => !usedIds.has(i.id)) ?? overview.ingredients[0];
    if (!nextIng) return;
    setLines((prev) => [
      ...prev,
      {
        ingredient_id: nextIng.id,
        component_type:
          nextIng.item_category === 'PACKAGING' ? 'PACKAGING' : nextIng.item_category === 'SEMI_FINISHED' ? 'SEMI_FINISHED' : 'INGREDIENT',
        required_qty: nextIng.unit === 'kg' ? 0.05 : 1,
        input_unit: nextIng.unit,
        prep_loss_pct: 2,
        notes: '',
      },
    ]);
  };

  const handleSaveRecipe = async (submitForReview: boolean) => {
    setSaving(true);
    setPreviewErr(null);
    try {
      const steps = prepStepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ recipe: RecipeBomVersionRecord }>('/api/v1/recipe-bom/recipes', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId,
          variant_id: variantId,
          outlet_id: outletId,
          recipe_code: recipeCode || undefined,
          recipe_name: recipeName || `${selectedProduct?.name ?? 'Recipe'} (${versionCode})`,
          version_code: versionCode,
          effective_from: effectiveFrom,
          batch_size_units: batchSizeUnits,
          expected_yield_units: expectedYieldUnits,
          prep_time_min: prepTimeMin,
          cook_time_min: cookTimeMin,
          direct_variable_cost_idr: directVarCost,
          costing_method: costingMethod,
          quality_standards: qualityStandards,
          food_safety_notes: foodSafetyNotes,
          allergen_tags: allergenTags,
          prep_instructions: steps,
          change_reason: changeReason,
          submit_for_review: submitForReview,
          items: lines,
        }),
      });
      onSaved(
        `Saved ${res.recipe.recipe_code} (${res.recipe.version_code}) as ${res.recipe.workflow_stage} — Unit Cost ${formatIDR(res.recipe.unit_product_cost_idr)}.`
      );
    } catch (e: unknown) {
      setPreviewErr(e instanceof Error ? e.message : 'Failed to save recipe');
    } finally {
      setSaving(false);
    }
  };

  const availableVariants = overview.variants.filter((v) => v.product_id === productId);

  return (
    <div className="space-y-4">
      {previewErr && <FeedbackBanner tone="error" message={previewErr} onDismiss={() => setPreviewErr(null)} />}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left 2 cols: Interactive Builder Form & BOM Lines */}
        <div className="xl:col-span-2 space-y-4">
          <SectionCard
            title="Recipe Specification & Header"
            subtitle="Changes recalculate BOM costs, unit conversions, food cost %, and contribution margin in real time."
            headerRight={
              <button
                type="button"
                onClick={() => loadTemplateIntoBuilder('SKU-TPL-CB')}
                className="min-h-[30px] px-2.5 py-1 text-xs font-medium border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Load Sample Chicken Burger
              </button>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Menu Product / SKU</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(Number(e.target.value))}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {overview.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name} {p.is_sample_template === 1 ? '[DEMO TEMPLATE]' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Version Code</label>
                <input
                  type="text"
                  value={versionCode}
                  onChange={(e) => setVersionCode(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  placeholder="v1.1"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Effective Date</label>
                <input
                  type="date"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Costing Method Policy</label>
                <select
                  value={costingMethod}
                  onChange={(e) => setCostingMethod(e.target.value as RecipeCostingMethod)}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="STANDARD_COST">Standard Recipe Cost</option>
                  <option value="WEIGHTED_AVG">Weighted Average (WACC)</option>
                  <option value="FIFO">FIFO Batch Cost</option>
                  <option value="LATEST_PURCHASE">Latest Purchase Price</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Outlet Scope (Optional Override)</label>
                <select
                  value={outletId ?? ''}
                  onChange={(e) => setOutletId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">All Outlets (Global Standard)</option>
                  {overview.outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} · {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Variant Scope</label>
                <select
                  value={variantId ?? ''}
                  onChange={(e) => setVariantId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">Base Product Recipe</option>
                  {availableVariants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.variant_name} ({v.bom_multiplier}x)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Batch Size (Units)</label>
                <input
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={batchSizeUnits}
                  onChange={(e) => setBatchSizeUnits(Math.max(0.1, Number(e.target.value)))}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Expected Yield (Servings)</label>
                <input
                  type="number"
                  min={0.1}
                  step={0.5}
                  value={expectedYieldUnits}
                  onChange={(e) => setExpectedYieldUnits(Math.max(0.1, Number(e.target.value)))}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Direct Variable Overhead (IDR/Batch)</label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={directVarCost}
                  onChange={(e) => setDirectVarCost(Math.max(0, Number(e.target.value)))}
                  className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Bill of Materials (BOM) Line Items"
            subtitle="Supports multi-unit entry (g -> kg, ml -> liter, slice/set/pcs) with automated yield adjustment."
            headerRight={
              <button
                type="button"
                onClick={addLine}
                className="min-h-[30px] px-2.5 py-1 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Ingredient Line
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-2">Ingredient</th>
                    <th className="py-2 px-2">Type</th>
                    <th className="py-2 px-2 text-right">Qty</th>
                    <th className="py-2 px-2">Unit</th>
                    <th className="py-2 px-2 text-right">Prep Loss %</th>
                    <th className="py-2 px-2 text-right">Ext. Cost</th>
                    <th className="py-2 pl-2 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {lines.map((line, idx) => {
                    const calcLine = preview?.items[idx];
                    return (
                      <tr key={idx}>
                        <td className="py-2 pr-2 min-w-[200px]">
                          <select
                            value={line.ingredient_id}
                            onChange={(e) => {
                              const nextId = Number(e.target.value);
                              const ing = overview.ingredients.find((i) => i.id === nextId);
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        ingredient_id: nextId,
                                        input_unit: ing?.unit ?? r.input_unit,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="w-full min-h-[30px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {overview.ingredients.map((ing) => (
                              <option key={ing.id} value={ing.id}>
                                {ing.code} · {ing.name} ({ing.unit})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            value={line.component_type}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, component_type: e.target.value as BomComponentType } : r))
                              )
                            }
                            className="min-h-[30px] px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="INGREDIENT">INGREDIENT</option>
                            <option value="SEMI_FINISHED">SEMI_FINISHED</option>
                            <option value="PACKAGING">PACKAGING</option>
                          </select>
                        </td>
                        <td className="py-2 px-2 w-24">
                          <input
                            type="number"
                            min={0.001}
                            step={0.01}
                            value={line.required_qty}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, required_qty: Math.max(0.0001, Number(e.target.value)) } : r))
                              )
                            }
                            className="w-full min-h-[30px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-2 w-24">
                          <select
                            value={line.input_unit}
                            onChange={(e) =>
                              setLines((prev) => prev.map((r, i) => (i === idx ? { ...r, input_unit: e.target.value } : r)))
                            }
                            className="w-full min-h-[30px] px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                          >
                            {['kg', 'g', 'liter', 'ml', 'pcs', 'box', 'pack', 'slice', 'set', 'unit'].map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2 w-20">
                          <input
                            type="number"
                            min={0}
                            max={80}
                            step={0.5}
                            value={line.prep_loss_pct}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, prep_loss_pct: Math.max(0, Math.min(80, Number(e.target.value))) } : r))
                              )
                            }
                            className="w-full min-h-[30px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {calcLine ? formatIDR(calcLine.extended_cost_idr) : '—'}
                          {calcLine && (
                            <div className="text-[10px] font-normal text-slate-400">
                              {calcLine.effective_qty_base.toFixed(3)} {calcLine.base_unit} · {calcLine.cost_share_pct}%
                            </div>
                          )}
                        </td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                            disabled={lines.length <= 1}
                            aria-label="Remove BOM ingredient line"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 disabled:opacity-30"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard title="Preparation Steps, Quality & Food Safety SOP" subtitle="Captured in immutable version history upon approval.">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Preparation Instructions (1 step per line)</label>
                <textarea
                  rows={4}
                  value={prepStepsText}
                  onChange={(e) => setPrepStepsText(e.target.value)}
                  className="w-full p-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Quality & Plating Standards</label>
                  <input
                    type="text"
                    value={qualityStandards}
                    onChange={(e) => setQualityStandards(e.target.value)}
                    className="w-full min-h-[32px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Food Safety & Allergens</label>
                  <input
                    type="text"
                    value={`${foodSafetyNotes} | Allergens: ${allergenTags}`}
                    onChange={(e) => setFoodSafetyNotes(e.target.value)}
                    className="w-full min-h-[32px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Version Change Reason</label>
                  <input
                    type="text"
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                    className="w-full min-h-[32px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>
          </SectionCard>
        </div>

        {/* Right col: Live Product Preview & Financial Economics */}
        <div className="space-y-4">
          <SectionCard title="Live Product Preview & Unit Economics" subtitle="Real-time costing preview before saving">
            {selectedProduct && (
              <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <ProductThumb
                  imageKey={selectedProduct.sku === 'SKU-TPL-CB' ? 'sample_chicken_burger' : undefined}
                  sku={selectedProduct.sku}
                  name={selectedProduct.name}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">{selectedProduct.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedProduct.sku} · {versionCode}
                  </div>
                  <div className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400 mt-1">
                    Selling Price: {formatIDR(selectedProduct.selling_price_idr)}
                  </div>
                </div>
              </div>
            )}

            {preview ? (
              <div className="mt-3 space-y-2.5 text-xs">
                {preview.is_sample_template && (
                  <FeedbackBanner
                    tone="warning"
                    message="Sample demonstration template — isolated from actual purchasing costs."
                  />
                )}
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Ingredient & Semi-Finished Cost</span>
                  <span className="font-mono tabular-nums font-medium">{formatIDR(preview.food_cost_batch_idr)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Packaging Cost ({preview.packaging_source === 'BOM_LINE_ITEMS_NO_DOUBLE_COUNT' ? 'From BOM' : 'Standard SKU'})</span>
                  <span className="font-mono tabular-nums font-medium">{formatIDR(preview.packaging_cost_batch_idr)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Total Batch Recipe Cost</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatIDR(preview.batch_recipe_cost_idr)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 bg-slate-50 dark:bg-slate-900/70 px-2 rounded">
                  <span className="font-semibold text-slate-900 dark:text-white">Unit Product Cost (/ Serving)</span>
                  <span className="font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400">
                    {formatIDR(preview.unit_product_cost_idr)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] uppercase text-slate-400">Food Cost %</div>
                    <div
                      className={`font-mono tabular-nums text-base font-bold ${
                        preview.food_cost_pct > 36 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatPct(preview.food_cost_pct, 2)}
                    </div>
                  </div>
                  <div className="p-2 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] uppercase text-slate-400">Contribution Margin</div>
                    <div className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400">
                      {formatIDR(preview.contribution_margin_idr)}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  CM %: <span className="font-mono tabular-nums font-semibold">{formatPct(preview.cm_pct, 1)}</span> · Method:{' '}
                  <span className="font-mono">{preview.costing_method}</span>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">Add valid BOM ingredients to preview cost.</div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleSaveRecipe(false)}
                disabled={saving || Boolean(previewErr) || !preview || activeRole === 'CASHIER'}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                Save Version as DRAFT
              </button>
              <button
                type="button"
                onClick={() => handleSaveRecipe(true)}
                disabled={saving || Boolean(previewErr) || !preview || activeRole === 'CASHIER'}
                className="w-full min-h-[36px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" /> Save & Submit for Review
              </button>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 04 · BOM EDITOR & INGREDIENT REQUIREMENT PLANNING (MRP)
// ============================================================================
export function RecipeBomEditorPage({
  overview,
  onOpenBuilder,
}: {
  overview: RecipeBomOverviewResponse;
  onOpenBuilder: (recipe: RecipeBomVersionRecord) => void;
}) {
  const activeMenuProducts = useMemo(
    () => overview.products.filter((p) => p.active === 1 && p.is_sample_template === 0),
    [overview.products]
  );

  const [plannedMap, setPlannedMap] = useState<Record<number, number>>(() => {
    const init: Record<number, number> = {};
    activeMenuProducts.forEach((p, idx) => {
      init[p.id] = idx === 0 ? 120 : idx === 1 ? 80 : 50;
    });
    return init;
  });

  const [mrpRes, setMrpRes] = useState<{
    totalIngredients: number;
    reorderAlerts: number;
    totalEstPurchaseIdr: number;
    lines: Array<Record<string, unknown>>;
  } | null>(null);
  const [loadingMrp, setLoadingMrp] = useState(false);

  const runMrp = async () => {
    setLoadingMrp(true);
    try {
      const plans = Object.entries(plannedMap).map(([pid, qty]) => ({ product_id: Number(pid), planned_qty: Number(qty) }));
      const res = await apiFetch<typeof mrpRes>('/api/v1/recipe-bom/mrp', {
        method: 'POST',
        body: JSON.stringify({ plans }),
      });
      setMrpRes(res);
    } finally {
      setLoadingMrp(false);
    }
  };

  useEffect(() => {
    runMrp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const approvedActive = overview.recipes.filter((r) => r.workflow_stage === 'APPROVED' && r.is_sample_template === 0);

  return (
    <div className="space-y-4">
      <SectionCard
        title="Active BOM Matrix Across Production Products"
        subtitle="Click any approved recipe to fork a new draft revision in the Recipe Builder without mutating historical records."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">SKU / Recipe</th>
                <th className="py-2 px-2">Version</th>
                <th className="py-2 px-2">BOM Components</th>
                <th className="py-2 px-2 text-right">Food Cost</th>
                <th className="py-2 pl-2 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {approvedActive.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                    {r.sku} · {r.product_name}
                  </td>
                  <td className="py-2.5 px-2 font-mono">{r.version_code}</td>
                  <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                    {r.items
                      .map((it) => `${it.ingredient_name}: ${it.net_qty_per_unit} ${it.input_unit} (${formatIDR(it.line_standard_cost_idr)})`)
                      .join(' · ')}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold">
                    {formatIDR(r.unit_food_cost_idr)}
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <button
                      type="button"
                      onClick={() => onOpenBuilder(r)}
                      className="px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded hover:bg-blue-50 dark:hover:bg-blue-950/30 whitespace-nowrap"
                    >
                      New Revision
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="BOM Explosion & Ingredient Requirement Planning (MRP)"
        subtitle="Explodes planned production or sales demand through approved BOMs, combo bundles, and purchase unit conversions."
        headerRight={
          <button
            type="button"
            onClick={runMrp}
            disabled={loadingMrp}
            className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            {loadingMrp ? 'Exploding BOMs...' : 'Recalculate MRP Requirements'}
          </button>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-4">
          {activeMenuProducts.map((p) => (
            <div key={p.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-xs">
              <div className="font-mono text-[10px] text-slate-400">{p.sku}</div>
              <div className="font-medium truncate mb-1" title={p.name}>
                {p.name}
              </div>
              <input
                type="number"
                min={0}
                value={plannedMap[p.id] ?? 0}
                onChange={(e) => setPlannedMap((prev) => ({ ...prev, [p.id]: Math.max(0, Number(e.target.value)) }))}
                className="w-full min-h-[28px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-right"
              />
            </div>
          ))}
        </div>

        {mrpRes ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Exploded Ingredients: <strong className="font-mono tabular-nums">{mrpRes.totalIngredients}</strong>
              </span>
              <span>
                Reorder Alerts: <strong className="font-mono tabular-nums">{mrpRes.reorderAlerts}</strong>
              </span>
              <span>
                Est. Replenishment Value: <strong className="font-mono tabular-nums">{formatIDR(mrpRes.totalEstPurchaseIdr)}</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-2">Ingredient</th>
                    <th className="py-2 px-2 text-right">BOM Required</th>
                    <th className="py-2 px-2 text-right">Current Stock</th>
                    <th className="py-2 px-2 text-right">Expiring Soon</th>
                    <th className="py-2 px-2 text-right">Rec. Purchase</th>
                    <th className="py-2 pl-2 text-right">MRP Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {mrpRes.lines.map((l) => (
                    <tr key={String(l.ingredient_id)}>
                      <td className="py-2 pr-2">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {String(l.ingredient_code)} · {String(l.ingredient_name)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {String(l.supplier_name)} · Lead {String(l.lead_time_days)}d
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatNum(Number(l.required_qty), 2)} {String(l.base_unit)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatNum(Number(l.current_stock), 1)} {String(l.base_unit)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {formatNum(Number(l.expiring_soon_qty), 1)} {String(l.base_unit)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">
                        {formatNum(Number(l.recommended_purchase_qty), 2)} {String(l.purchase_unit)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <StatusIndicator
                          kind={l.status === 'REORDER_REQUIRED' ? 'danger' : l.status === 'SAFETY_BUFFER_LOW' ? 'warning' : 'success'}
                          label={String(l.status)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
            title="No MRP Demand"
            description="Enter planned menu units above to calculate ingredient requirements."
          />
        )}
      </SectionCard>
    </div>
  );
}
