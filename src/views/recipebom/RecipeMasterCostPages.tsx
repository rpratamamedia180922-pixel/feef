import { useMemo, useState } from 'react';
import type {
  IngredientMasterRow,
  RecipeBomOverviewResponse,
  RecipeCostingMethod,
  UnitConversionRow,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { ArrowRightLeft, GitCompare, Plus, Save } from 'lucide-react';

// ============================================================================
// PAGE 05 · INGREDIENT MASTER
// ============================================================================
export function IngredientMasterPage({
  overview,
  activeRole,
  onMutated,
}: {
  overview: RecipeBomOverviewResponse;
  activeRole: UserRole;
  onMutated: (msg: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [code, setCode] = useState('ING-10');
  const [name, setName] = useState('');
  const [itemCategory, setItemCategory] = useState('INGREDIENT');
  const [unit, setUnit] = useState('kg');
  const [purchaseUnit, setPurchaseUnit] = useState('kg');
  const [consumptionUnit, setConsumptionUnit] = useState('g');
  const [unitCostIdr, setUnitCostIdr] = useState(25000);
  const [storageReq, setStorageReq] = useState('Chilled 1–4°C');
  const [allergenInfo, setAllergenInfo] = useState('None');
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openEdit = (row: IngredientMasterRow) => {
    setEditingId(row.id);
    setCode(row.code);
    setName(row.name);
    setItemCategory(row.item_category);
    setUnit(row.unit);
    setPurchaseUnit(row.purchase_unit || row.unit);
    setConsumptionUnit(row.consumption_unit || row.unit);
    setUnitCostIdr(row.standard_cost_idr || row.unit_cost_idr);
    setStorageReq(row.storage_requirement || 'Chilled 1–4°C');
    setAllergenInfo(row.allergen_info || 'None');
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setErr(null);
    try {
      await apiFetch('/api/v1/recipe-bom/ingredients', {
        method: 'POST',
        body: JSON.stringify({
          id: editingId,
          code,
          name,
          item_category: itemCategory,
          unit,
          purchase_unit: purchaseUnit,
          consumption_unit: consumptionUnit,
          unit_cost_idr: unitCostIdr,
          standard_cost_idr: unitCostIdr,
          storage_requirement: storageReq,
          allergen_info: allergenInfo,
        }),
      });
      setShowForm(false);
      setEditingId(undefined);
      onMutated(`Saved Ingredient Master record ${code} (${name}).`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to save ingredient');
    } finally {
      setSaving(false);
    }
  };

  const cols: ColumnDef<IngredientMasterRow>[] = [
    {
      key: 'ingredient',
      header: 'Code & Ingredient',
      sortValue: (r) => r.code,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">
            {r.code} · {r.name}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {r.item_category} · {r.storage_requirement}
            {r.allergen_info && r.allergen_info !== 'None' ? ` · Allergen: ${r.allergen_info}` : ''}
            {r.is_sample_template === 1 ? ' · SAMPLE DEMO' : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'units',
      header: 'Base / Purchase / Recipe Units',
      render: (r) => (
        <div className="font-mono text-xs">
          <div>
            Base: <strong>{r.unit}</strong> · Buy: {r.purchase_unit || r.unit}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Consume: {r.consumption_unit || r.unit} · Used in {r.active_recipe_count} recipe(s)
          </div>
        </div>
      ),
    },
    {
      key: 'cost',
      header: 'Standard / WACC / Latest PO',
      align: 'right',
      sortValue: (r) => r.standard_cost_idr,
      render: (r) => (
        <div className="font-mono tabular-nums text-xs">
          <div className="font-semibold text-slate-900 dark:text-white">{formatIDR(r.valuation_costs.STANDARD_COST)}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            WAC {formatIDR(r.valuation_costs.WEIGHTED_AVG)} · PO {formatIDR(r.valuation_costs.LATEST_PURCHASE)}
          </div>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Stock & Expiry Alert',
      align: 'right',
      sortValue: (r) => r.current_stock,
      render: (r) => (
        <div className="space-y-0.5 text-right">
          <div className="font-mono tabular-nums text-xs">
            {formatNum(r.current_stock, 1)} {r.unit} (Min {r.safety_stock})
          </div>
          <StatusIndicator
            kind={r.low_stock_alert || r.expiry_warning_batches > 0 ? 'warning' : 'success'}
            label={
              r.expiry_warning_batches > 0
                ? `${r.expiry_warning_batches} Expiring Batch`
                : r.low_stock_alert
                  ? 'Reorder Point'
                  : 'Stock Healthy'
            }
          />
        </div>
      ),
    },
    {
      key: 'edit',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => openEdit(r)}
          disabled={!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole)}
          className="px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
        >
          Edit
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <SectionCard
        title="Unified Ingredient Master Data"
        subtitle="Single authoritative ingredient registry shared across Inventory, Purchasing, Recipes/BOM, and Food Cost Variance."
        headerRight={
          <button
            type="button"
            onClick={() => {
              setEditingId(undefined);
              setCode(`ING-${overview.ingredients.length + 10}`);
              setName('');
              setShowForm((s) => !s);
            }}
            disabled={!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole)}
            className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {showForm ? 'Close Form' : 'Add Ingredient'}
          </button>
        }
      >
        {showForm && (
          <div className="mb-4 p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Ingredient Code</label>
              <input
                type="text"
                value={code}
                disabled={Boolean(editingId)}
                onChange={(e) => setCode(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Ingredient Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Category</label>
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="INGREDIENT">INGREDIENT</option>
                <option value="RAW_MATERIAL">RAW_MATERIAL</option>
                <option value="SEMI_FINISHED">SEMI_FINISHED</option>
                <option value="PACKAGING">PACKAGING</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Base / Purchase / Recipe Unit</label>
              <div className="grid grid-cols-3 gap-1">
                <input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="min-h-[32px] px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  placeholder="kg"
                />
                <input
                  value={purchaseUnit}
                  onChange={(e) => setPurchaseUnit(e.target.value)}
                  className="min-h-[32px] px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  placeholder="box"
                />
                <input
                  value={consumptionUnit}
                  onChange={(e) => setConsumptionUnit(e.target.value)}
                  className="min-h-[32px] px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  placeholder="g"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Standard Cost (IDR / Base Unit)</label>
              <input
                type="number"
                value={unitCostIdr}
                onChange={(e) => setUnitCostIdr(Number(e.target.value))}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Storage Requirement</label>
              <input
                type="text"
                value={storageReq}
                onChange={(e) => setStorageReq(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Allergens</label>
              <input
                type="text"
                value={allergenInfo}
                onChange={(e) => setAllergenInfo(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !name.trim()}
                className="w-full min-h-[32px] px-3 py-1.5 bg-blue-700 text-white rounded-md font-medium hover:bg-blue-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingId ? 'Update Ingredient' : 'Create Ingredient'}
              </button>
            </div>
          </div>
        )}

        <DataTable
          rows={overview.ingredients}
          columns={cols}
          rowKey={(r) => r.id}
          pageSize={12}
          searchPlaceholder="Search ingredients by code, name, allergen, or storage..."
          searchFilter={(r, q) => `${r.code} ${r.name} ${r.allergen_info} ${r.storage_requirement}`.toLowerCase().includes(q)}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 06 · UNIT CONVERSION & VALIDATOR
// ============================================================================
export function UnitConversionPage({
  overview,
  activeRole,
  onMutated,
}: {
  overview: RecipeBomOverviewResponse;
  activeRole: UserRole;
  onMutated: (msg: string) => void;
}) {
  const [valQty, setValQty] = useState(250);
  const [valFrom, setValFrom] = useState('g');
  const [valTo, setValTo] = useState('kg');
  const [valIngId, setValIngId] = useState<string>('');
  const [valResult, setValResult] = useState<{ ok: boolean; text: string } | null>(null);

  const [newIngId, setNewIngId] = useState<string>('');
  const [newFrom, setNewFrom] = useState('box');
  const [newTo, setNewTo] = useState('pcs');
  const [newFactor, setNewFactor] = useState(24);
  const [newNotes, setNewNotes] = useState('Custom carton pack conversion');
  const [err, setErr] = useState<string | null>(null);

  const runValidate = async () => {
    setValResult(null);
    try {
      const res = await apiFetch<{ convertedQty: number; factor: number; fromUnit: string; toUnit: string; ruleSource: string }>(
        '/api/v1/recipe-bom/conversions/validate',
        {
          method: 'POST',
          body: JSON.stringify({
            qty: valQty,
            from_unit: valFrom,
            to_unit: valTo,
            ingredient_id: valIngId ? Number(valIngId) : null,
          }),
        }
      );
      setValResult({
        ok: true,
        text: `${valQty} ${res.fromUnit} = ${res.convertedQty} ${res.toUnit} (Factor ${res.factor} via ${res.ruleSource})`,
      });
    } catch (e: unknown) {
      setValResult({
        ok: false,
        text: e instanceof Error ? e.message : 'Incompatible unit conversion rejected',
      });
    }
  };

  const handleAddRule = async () => {
    setErr(null);
    try {
      await apiFetch('/api/v1/recipe-bom/conversions', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: newIngId ? Number(newIngId) : null,
          from_unit: newFrom,
          to_unit: newTo,
          factor: newFactor,
          notes: newNotes,
        }),
      });
      onMutated(`Saved validated conversion rule: 1 ${newFrom} = ${newFactor} ${newTo}.`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to save conversion rule');
    }
  };

  const cols: ColumnDef<UnitConversionRow>[] = [
    {
      key: 'scope',
      header: 'Scope / Ingredient',
      sortValue: (r) => r.conversion_scope,
      render: (r) => (
        <div className="text-xs">
          <div className="font-medium text-slate-900 dark:text-white">
            {r.ingredient_id ? `${r.ingredient_code} · ${r.ingredient_name}` : 'GLOBAL STANDARD RULE'}
          </div>
          <div className="text-[11px] text-slate-400">{r.notes}</div>
        </div>
      ),
    },
    {
      key: 'mapping',
      header: 'Conversion Mapping',
      render: (r) => (
        <div className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
          1 {r.from_unit} → {r.factor} {r.to_unit}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Validation',
      align: 'right',
      render: (r) => <StatusIndicator kind={r.is_validated === 1 ? 'success' : 'warning'} label={r.is_validated === 1 ? 'VALIDATED' : 'REVIEW'} />,
    },
  ];

  return (
    <div className="space-y-4">
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Strict Unit Conversion Validator"
          subtitle="Test any conversion pair. Incompatible dimensions (e.g. kg -> ml without item density) are blocked with HTTP 400."
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div>
              <label className="block font-medium mb-1">Quantity</label>
              <input
                type="number"
                value={valQty}
                onChange={(e) => setValQty(Number(e.target.value))}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">From Unit</label>
              <input
                value={valFrom}
                onChange={(e) => setValFrom(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">To Unit</label>
              <input
                value={valTo}
                onChange={(e) => setValTo(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Ingredient Override</label>
              <select
                value={valIngId}
                onChange={(e) => setValIngId(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Global Only</option>
                {overview.ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={runValidate}
              className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded-md inline-flex items-center gap-1.5"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" /> Validate Conversion
            </button>
            <button
              type="button"
              onClick={() => {
                setValFrom('kg');
                setValTo('ml');
              }}
              className="text-xs text-rose-600 dark:text-rose-400 hover:underline"
            >
              Load Invalid (kg → ml)
            </button>
          </div>
          {valResult && (
            <FeedbackBanner
              tone={valResult.ok ? 'success' : 'error'}
              message={valResult.text}
              className="mt-3"
            />
          )}
        </SectionCard>

        <SectionCard title="Register Conversion Rule" subtitle="Define global metric/pack equivalencies or ingredient-specific density overrides.">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="col-span-2">
              <label className="block font-medium mb-1">Ingredient (Optional Override)</label>
              <select
                value={newIngId}
                onChange={(e) => setNewIngId(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Global Standard Rule</option>
                {overview.ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} · {i.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">From Unit</label>
              <input
                value={newFrom}
                onChange={(e) => setNewFrom(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">To Unit</label>
              <input
                value={newTo}
                onChange={(e) => setNewTo(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Factor (1 From = X To)</label>
              <input
                type="number"
                step={0.001}
                value={newFactor}
                onChange={(e) => setNewFactor(Number(e.target.value))}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
              />
            </div>
            <div className="col-span-2">
              <label className="block font-medium mb-1">Notes</label>
              <input
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="w-full min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleAddRule}
                disabled={!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole)}
                className="w-full min-h-[32px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50"
              >
                Save Rule
              </button>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Active Unit Conversion Registry" subtitle="All conversions validated before costing and POS/KDS stock deduction.">
        <DataTable
          rows={overview.conversions}
          columns={cols}
          rowKey={(r) => r.id}
          pageSize={12}
          searchPlaceholder="Filter unit rules..."
          searchFilter={(r, q) => `${r.from_unit} ${r.to_unit} ${r.ingredient_name || ''} ${r.notes}`.toLowerCase().includes(q)}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 07 · PRODUCT COSTING & COSTING POLICIES
// ============================================================================
export function ProductCostingPage({
  overview,
  activeRole,
  darkMode,
  onMutated,
}: {
  overview: RecipeBomOverviewResponse;
  activeRole: UserRole;
  darkMode: boolean;
  onMutated: (msg: string) => void;
}) {
  const [defaultMethod, setDefaultMethod] = useState<RecipeCostingMethod>(overview.policy.default_costing_method);
  const [versionLock, setVersionLock] = useState(overview.policy.apply_pos_recipe_version_lock === 1);
  const [preventDouble, setPreventDouble] = useState(overview.policy.prevent_kds_pos_double_deduct === 1);
  const [refundPolicy, setRefundPolicy] = useState<'RESTOCK_IF_UNOPENED' | 'WASTE_IF_PREPARED'>(overview.policy.refund_restock_policy);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const policyComparisonChart = useMemo(() => {
    const rows = overview.costVariance.recipes;
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { top: 20, left: 56, right: 20, bottom: 50 },
      xAxis: { type: 'category' as const, data: rows.map((r) => r.sku) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `${Math.round(v / 1000)}k` } },
      series: [
        { name: 'Standard Cost', type: 'bar' as const, data: rows.map((r) => r.std_unit_cost_idr), itemStyle: { color: '#1D4ED8' } },
        { name: 'Weighted Avg (WACC)', type: 'bar' as const, data: rows.map((r) => r.wac_unit_cost_idr), itemStyle: { color: '#0EA5E9' } },
        { name: 'FIFO Batch', type: 'bar' as const, data: rows.map((r) => r.fifo_unit_cost_idr), itemStyle: { color: '#16A34A' } },
        { name: 'Latest Purchase', type: 'bar' as const, data: rows.map((r) => r.latest_po_unit_cost_idr), itemStyle: { color: '#D97706' } },
      ],
    };
  }, [overview.costVariance.recipes]);

  const handleSavePolicy = async () => {
    setSaving(true);
    setErr(null);
    try {
      await apiFetch('/api/v1/recipe-bom/policy', {
        method: 'POST',
        body: JSON.stringify({
          default_costing_method: defaultMethod,
          apply_pos_recipe_version_lock: versionLock,
          prevent_kds_pos_double_deduct: preventDouble,
          refund_restock_policy: refundPolicy,
        }),
      });
      onMutated(`Updated Product Costing Policy (${defaultMethod} · Double-Deduction Lock: ${preventDouble ? 'ON' : 'OFF'}).`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to update costing policy');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <StatCard label="Active Recipe Policy" value={overview.policy.default_costing_method} subtext="Explicitly stamped on every calculation" />
        <StatCard label="Inventory Ledger Valuation" value={overview.policy.inventory_valuation_method} subtext={`Picking: ${overview.policy.perishable_picking}`} />
        <StatCard label="POS Version Pinning" value={overview.policy.apply_pos_recipe_version_lock ? 'LOCKED' : 'FLEXIBLE'} subtext="Historical sales keep historical BOM" tone="success" />
        <StatCard label="POS/KDS Double Guard" value={overview.policy.prevent_kds_pos_double_deduct ? 'ENFORCED' : 'DISABLED'} subtext="Idempotent order-item key" tone="success" />
      </div>

      <SectionCard
        title="Multi-Method Product Costing Matrix (No Silent Policy Mixing)"
        subtitle="Side-by-side comparison of Standard Cost vs Weighted Average vs FIFO vs Latest Purchase Price per SKU."
      >
        <EChartBox
          option={policyComparisonChart}
          height={280}
          darkMode={darkMode}
          ariaLabel="Grouped bar chart comparing Standard Cost, Weighted Average, FIFO, and Latest Purchase cost per SKU"
        />
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-2">SKU / Recipe</th>
                <th className="py-2 px-2 text-right">Selling Price</th>
                <th className="py-2 px-2 text-right">Standard Cost</th>
                <th className="py-2 px-2 text-right">Weighted Avg</th>
                <th className="py-2 px-2 text-right">FIFO Cost</th>
                <th className="py-2 px-2 text-right">Latest PO</th>
                <th className="py-2 pl-2 text-right">Std Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {overview.costVariance.recipes.map((r) => {
                const marginPct = r.selling_price_idr > 0 ? ((r.selling_price_idr - r.std_unit_cost_idr) / r.selling_price_idr) * 100 : 0;
                return (
                  <tr key={r.recipe_version_id}>
                    <td className="py-2 pr-2 font-medium text-slate-900 dark:text-white">
                      {r.sku} · {r.recipe_name}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(r.selling_price_idr)}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400">
                      {formatIDR(r.std_unit_cost_idr)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(r.wac_unit_cost_idr)}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(r.fifo_unit_cost_idr)}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(r.latest_po_unit_cost_idr)}</td>
                    <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatPct(marginPct, 1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Costing & Inventory Integration Policy Governance"
        subtitle="Restricted to OWNER, MANAGEMENT, and FINANCE roles."
        headerRight={
          <button
            type="button"
            onClick={handleSavePolicy}
            disabled={saving || !['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole)}
            className="min-h-[32px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" /> {saving ? 'Saving...' : 'Save Policy'}
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Default BOM Costing Policy</label>
            <select
              value={defaultMethod}
              onChange={(e) => setDefaultMethod(e.target.value as RecipeCostingMethod)}
              className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="STANDARD_COST">STANDARD_COST (Approved BOM Baseline)</option>
              <option value="WEIGHTED_AVG">WEIGHTED_AVG (Inventory Balance WACC)</option>
              <option value="FIFO">FIFO (Earliest Active Batch Cost)</option>
              <option value="LATEST_PURCHASE">LATEST_PURCHASE (Latest Received PO)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Refund / Cancellation Inventory Policy</label>
            <select
              value={refundPolicy}
              onChange={(e) => setRefundPolicy(e.target.value as 'RESTOCK_IF_UNOPENED' | 'WASTE_IF_PREPARED')}
              className="w-full min-h-[34px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="RESTOCK_IF_UNOPENED">RESTOCK_IF_UNOPENED (Sealed Items Restocked)</option>
              <option value="WASTE_IF_PREPARED">WASTE_IF_PREPARED (Prepared Food Logged as Waste)</option>
            </select>
          </div>
          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={versionLock} onChange={(e) => setVersionLock(e.target.checked)} />
              <span>Pin POS transactions to historical effective recipe version</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={preventDouble} onChange={(e) => setPreventDouble(e.target.checked)} />
              <span>Enforce idempotent POS + KDS double-deduction guard</span>
            </label>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 08 · RECIPE VERSION HISTORY & SIDE-BY-SIDE DIFF
// ============================================================================
export function RecipeVersionHistoryPage({
  overview,
  initialProductId,
}: {
  overview: RecipeBomOverviewResponse;
  initialProductId: number | null;
}) {
  const [selectedProdId, setSelectedProdId] = useState<number>(
    initialProductId ?? overview.products.find((p) => p.sku === 'SKU-01')?.id ?? overview.products[0]?.id ?? 1
  );

  const productVersions = useMemo(
    () => overview.recipes.filter((r) => r.product_id === selectedProdId),
    [overview.recipes, selectedProdId]
  );

  const [verAId, setVerAId] = useState<number>(() => productVersions[productVersions.length - 1]?.id ?? 0);
  const [verBId, setVerBId] = useState<number>(() => productVersions[0]?.id ?? 0);
  const [diff, setDiff] = useState<{
    unit_cost_delta_idr: number;
    unit_cost_delta_pct: number;
    food_cost_pct_delta: number;
    line_diffs: Array<{
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      status: string;
      qty_a: number;
      qty_b: number;
      qty_delta: number;
      cost_a_idr: number;
      cost_b_idr: number;
      cost_delta_idr: number;
    }>;
  } | null>(null);

  const runCompare = async () => {
    const aId = productVersions.some((v) => v.id === verAId) ? verAId : productVersions[productVersions.length - 1]?.id;
    const bId = productVersions.some((v) => v.id === verBId) ? verBId : productVersions[0]?.id;
    if (!aId || !bId) return;
    const res = await apiFetch<typeof diff>(`/api/v1/recipe-bom/compare?versionAId=${aId}&versionBId=${bId}`);
    setDiff(res);
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Immutable Recipe Version History & Side-by-Side Comparison"
        subtitle="Historical recipe snapshots remain permanently accessible and bound to historical POS and production transactions."
        headerRight={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedProdId}
              onChange={(e) => {
                const pid = Number(e.target.value);
                setSelectedProdId(pid);
                setDiff(null);
              }}
              className="min-h-[32px] px-2.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {overview.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
            {productVersions.length >= 2 && (
              <>
                <select
                  value={verAId}
                  onChange={(e) => setVerAId(Number(e.target.value))}
                  className="min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                >
                  {productVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      Base: {v.version_code} ({v.workflow_stage})
                    </option>
                  ))}
                </select>
                <select
                  value={verBId}
                  onChange={(e) => setVerBId(Number(e.target.value))}
                  className="min-h-[32px] px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                >
                  {productVersions.map((v) => (
                    <option key={v.id} value={v.id}>
                      Target: {v.version_code} ({v.workflow_stage})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={runCompare}
                  className="min-h-[32px] px-3 py-1.5 bg-blue-700 text-white rounded-md font-medium hover:bg-blue-800 inline-flex items-center gap-1.5"
                >
                  <GitCompare className="w-3.5 h-3.5" aria-hidden="true" /> Compare Diff
                </button>
              </>
            )}
          </div>
        }
      >
        <div className="space-y-2 mb-4">
          {productVersions.map((v) => (
            <div
              key={v.id}
              className="p-3 rounded border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">
                  <span className="font-mono mr-2">{v.version_code}</span>
                  {v.recipe_code} · {v.recipe_name}
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Effective: {v.effective_from} → {v.effective_to || 'CURRENT'} · Author: {v.created_by} · Approver: {v.approved_by || 'Pending'}
                </div>
                {v.change_reason && <div className="text-[11px] text-slate-500 mt-0.5">Reason: {v.change_reason}</div>}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right font-mono tabular-nums">
                  <div className="font-semibold">{formatIDR(v.unit_product_cost_idr)}</div>
                  <div className="text-[11px] text-slate-400">{formatPct(v.food_cost_pct, 1)} FC</div>
                </div>
                <StatusIndicator
                  kind={v.workflow_stage === 'APPROVED' ? 'success' : v.workflow_stage === 'ARCHIVED' ? 'neutral' : 'warning'}
                  label={v.workflow_stage}
                />
              </div>
            </div>
          ))}
        </div>

        {diff && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap gap-4 text-xs font-mono tabular-nums">
              <span>
                Unit Cost Delta:{' '}
                <strong className={diff.unit_cost_delta_idr > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                  {diff.unit_cost_delta_idr >= 0 ? '+' : ''}
                  {formatIDR(diff.unit_cost_delta_idr)} ({diff.unit_cost_delta_pct}%)
                </strong>
              </span>
              <span>
                Food Cost % Shift:{' '}
                <strong>
                  {diff.food_cost_pct_delta >= 0 ? '+' : ''}
                  {diff.food_cost_pct_delta}%
                </strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-400">
                    <th className="py-2 pr-2">Ingredient</th>
                    <th className="py-2 px-2">Change Status</th>
                    <th className="py-2 px-2 text-right">Base Qty</th>
                    <th className="py-2 px-2 text-right">Target Qty</th>
                    <th className="py-2 pl-2 text-right">Cost Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {diff.line_diffs.map((ld) => (
                    <tr key={ld.ingredient_code}>
                      <td className="py-2 pr-2 font-medium">
                        {ld.ingredient_code} · {ld.ingredient_name} ({ld.unit})
                      </td>
                      <td className="py-2 px-2">
                        <StatusIndicator
                          kind={ld.status === 'ADDED' ? 'success' : ld.status === 'REMOVED' ? 'danger' : ld.status === 'MODIFIED' ? 'warning' : 'neutral'}
                          label={ld.status}
                        />
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{ld.qty_a}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{ld.qty_b}</td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums font-semibold">
                        {ld.cost_delta_idr >= 0 ? '+' : ''}
                        {formatIDR(ld.cost_delta_idr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Immutable Recipe Change Audit Trail" subtitle="Every draft creation, edit, approval, rejection, and archive event.">
        <div className="space-y-1.5 text-xs">
          {overview.auditLogs.slice(0, 12).map((log) => (
            <div
              key={String(log.id)}
              className="py-1.5 border-b border-slate-100 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 mr-2">{String(log.action)}</span>
                <span className="font-mono text-slate-500 mr-2">{String(log.version_code)}</span>
                <span className="text-slate-700 dark:text-slate-300">{String(log.change_reason || log.new_value)}</span>
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                {String(log.actor_name)} ({String(log.actor_role)}) · {String(log.created_at)}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
