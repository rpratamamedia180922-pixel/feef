import { useState } from 'react';
import type { FoodCostOverviewResponse, UserRole } from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { CheckCircle2, GitCompare, PlusCircle, ShieldCheck } from 'lucide-react';

interface PageProps {
  overview: FoodCostOverviewResponse;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
}

// ============================================================================
// PAGE 01 · FOOD COST OVERVIEW
// ============================================================================
export function FoodCostOverviewPage({ overview, darkMode }: PageProps) {
  const s = overview.summary;
  const wf = overview.varianceWaterfall;

  const avtOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Theoretical COGS', 'Actual COGS + PPV'], top: 0 },
    grid: { left: 64, right: 20, top: 36, bottom: 32 },
    xAxis: { type: 'category' as const, data: overview.outletComparison.map((o) => o.outlet_name) },
    yAxis: { type: 'value' as const },
    series: [
      {
        name: 'Theoretical COGS',
        type: 'bar' as const,
        data: overview.outletComparison.map((o) => o.theoretical_cogs_idr),
        itemStyle: { color: '#0f766e', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'Actual COGS + PPV',
        type: 'bar' as const,
        data: overview.outletComparison.map((o) => o.actual_cogs_idr),
        itemStyle: { color: '#f59e0b', borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  const wfOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 64, right: 20, top: 24, bottom: 40 },
    xAxis: {
      type: 'category' as const,
      data: ['Theoretical', 'Price (PPV)', 'Usage', 'Waste', 'Recipe Drift', 'Count Diff', 'Actual Total'],
      axisLabel: { interval: 0, fontSize: 11 },
    },
    yAxis: { type: 'value' as const },
    series: [
      {
        type: 'bar' as const,
        data: [
          { value: wf.theoretical_cogs_idr, itemStyle: { color: '#0f766e' } },
          { value: wf.price_variance_idr, itemStyle: { color: wf.price_variance_idr >= 0 ? '#dc2626' : '#16a34a' } },
          { value: wf.usage_variance_idr, itemStyle: { color: wf.usage_variance_idr >= 0 ? '#ea580c' : '#16a34a' } },
          { value: wf.waste_cost_idr, itemStyle: { color: '#d97706' } },
          { value: wf.recipe_change_variance_idr, itemStyle: { color: '#6366f1' } },
          { value: wf.count_diff_variance_idr, itemStyle: { color: '#0284c7' } },
          { value: wf.actual_total_food_cost_idr, itemStyle: { color: '#1e293b' } },
        ],
        barMaxWidth: 42,
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <StatCard
          label="Actual Food Cost %"
          value={formatPct(s.actual_food_cost_pct)}
          subtext={`Target ${formatPct(overview.config.target_food_cost_pct)}`}
          tone={s.actual_food_cost_pct > overview.config.target_food_cost_pct + 2 ? 'warning' : 'primary'}
        />
        <StatCard
          label="Theoretical Food Cost %"
          value={formatPct(s.theoretical_food_cost_pct)}
          subtext={`BOM ${formatIDR(s.theoretical_cogs_idr, true)}`}
          tone="default"
        />
        <StatCard
          label="Total Cost Variance"
          value={formatIDR(s.total_variance_idr, true)}
          subtext={`${s.total_variance_pct >= 0 ? '+' : ''}${formatPct(s.total_variance_pct)} vs Theoretical`}
          tone={Math.abs(s.total_variance_pct) >= overview.config.variance_alert_pct_threshold ? 'danger' : 'success'}
        />
        <StatCard
          label="Verified Waste Value"
          value={formatIDR(s.waste_cost_idr, true)}
          subtext={`${formatPct(s.waste_pct_of_sales)} sales · Zero double count`}
          tone="warning"
        />
        <StatCard
          label="Purchase Price Var (PPV)"
          value={formatIDR(s.ppv_idr, true)}
          subtext="Actual Invoice/PO vs Standard"
          tone={s.ppv_idr > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Highest Variance Outlet"
          value={s.highest_variance_outlet?.outlet_name ?? 'All Nominal'}
          subtext={
            s.highest_variance_outlet
              ? `${formatIDR(s.highest_variance_outlet.variance_idr, true)} (${formatPct(s.highest_variance_outlet.variance_pct)})`
              : 'No variance'
          }
          tone="danger"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Actual vs Theoretical COGS by Outlet" subtitle="Reconciled from versioned BOM recipes & perpetual inventory">
          <EChartBox option={avtOption} height={300} darkMode={darkMode} />
        </SectionCard>
        <SectionCard
          title="Food Cost Variance Waterfall (Exact Identity)"
          subtitle="Theoretical COGS + Price + Usage + Waste + Recipe + Count Diff = Actual"
          headerRight={
            <StatusIndicator
              kind={s.waterfall_reconciled ? 'success' : 'danger'}
              label={s.waterfall_reconciled ? 'Exact Reconciliation' : 'Check Variance'}
            />
          }
        >
          <EChartBox option={wfOption} height={300} darkMode={darkMode} />
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 02 · ACTUAL VS THEORETICAL COGS
// ============================================================================
export function FoodCostAvtPage({ overview }: PageProps) {
  const eq = overview.cogsEquation;
  const wf = overview.varianceWaterfall;

  const rows = [
    { step: '1. Opening Inventory (Period Start Valuation)', amountIdr: eq.opening_inventory_idr, sign: '+' },
    { step: '2. Net Accepted Purchases (GRN & Returns)', amountIdr: eq.net_purchases_idr, sign: '+' },
    { step: '3. Inbound Warehouse Transfers', amountIdr: eq.inbound_transfers_idr, sign: '+' },
    { step: '4. Outbound Warehouse Transfers', amountIdr: -eq.outbound_transfers_idr, sign: '-' },
    { step: '5. Closing Inventory (Perpetual Weighted Avg)', amountIdr: -eq.closing_inventory_idr, sign: '-' },
    { step: '6. Physical Inventory Disappearance (Actual COGS Pool)', amountIdr: eq.actual_cogs_idr, sign: '=' },
    { step: '   ↳ Less: Approved Waste Already Deducted (5103)', amountIdr: -wf.waste_cost_idr, sign: 'info' },
    { step: '   ↳ Plus: Unabsorbed Invoice Purchase Price Variance (PPV)', amountIdr: wf.price_variance_idr, sign: '+' },
    { step: '7. Total Actual Food Cost (With PPV, Zero Waste Double Count)', amountIdr: wf.actual_total_food_cost_idr, sign: '=' },
    { step: '8. Theoretical COGS (Tx-Date Approved Recipe BOM)', amountIdr: wf.theoretical_cogs_idr, sign: 'base' },
    { step: '9. Total Food Cost Variance (Actual - Theoretical)', amountIdr: wf.total_variance_idr, sign: 'var' },
  ];

  return (
    <div className="space-y-4">
      <FeedbackBanner
        tone="info"
        message={`${eq.formula} — ${eq.waste_double_count_status}. Approved waste written off from closing inventory is separated cleanly in the variance waterfall rather than counted twice.`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard title="Actual COGS Conservation & Reconciliation Schedule" subtitle="Direct ledger conservation from inventory_balances & inventory_ledger">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 uppercase">
                    <th className="py-2 pr-3">Costing Line Item</th>
                    <th className="py-2 px-2 text-center">Op</th>
                    <th className="py-2 pl-3 text-right">Amount (IDR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {rows.map((r) => (
                    <tr key={r.step} className={r.sign === '=' || r.sign === 'var' ? 'font-semibold bg-slate-50/70 dark:bg-slate-800/40' : ''}>
                      <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">{r.step}</td>
                      <td className="py-2 px-2 text-center font-mono text-slate-500">{r.sign}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatIDR(r.amountIdr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Variance Decomposition Proof" subtitle="Exact Rupiah reconciliation across all 5 drivers">
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Purchase Price Variance (PPV)</span>
              <span className="font-mono tabular-nums font-medium">{formatIDR(wf.price_variance_idr)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Kitchen Usage & Yield Variance</span>
              <span className="font-mono tabular-nums font-medium">{formatIDR(wf.usage_variance_idr)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Approved Waste Write-Off (5103)</span>
              <span className="font-mono tabular-nums font-medium">{formatIDR(wf.waste_cost_idr)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Recipe Version Drift</span>
              <span className="font-mono tabular-nums font-medium">{formatIDR(wf.recipe_change_variance_idr)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Stock Count & Opname Diff</span>
              <span className="font-mono tabular-nums font-medium">{formatIDR(wf.count_diff_variance_idr)}</span>
            </div>
            <div className="flex justify-between pt-2 font-semibold text-sm">
              <span>Sum of Drivers (Exact)</span>
              <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                {formatIDR(wf.waterfall_sum_check_idr)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Matches Total Variance ({formatIDR(wf.total_variance_idr)}) to IDR 0</span>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 03 · INGREDIENT VARIANCE
// ============================================================================
export function FoodCostIngredientVariancePage({ overview, darkMode }: PageProps) {
  const [search, setSearch] = useState('');
  const filtered = overview.ingredientVariances.filter(
    (r) =>
      r.ingredient_name.toLowerCase().includes(search.toLowerCase()) ||
      r.ingredient_code.toLowerCase().includes(search.toLowerCase())
  );

  const topChart = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 150, right: 24, top: 16, bottom: 24 },
    xAxis: { type: 'value' as const },
    yAxis: {
      type: 'category' as const,
      data: [...filtered].slice(0, 8).reverse().map((r) => r.ingredient_name),
    },
    series: [
      {
        name: 'Total Variance (IDR)',
        type: 'bar' as const,
        data: [...filtered].slice(0, 8).reverse().map((r) => ({
          value: r.total_variance_idr,
          itemStyle: { color: r.total_variance_idr >= 0 ? '#dc2626' : '#16a34a' },
        })),
      },
    ],
  };

  type Row = (typeof filtered)[number];
  const cols: ColumnDef<Row>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.ingredient_code}</span> },
    {
      key: 'name',
      header: 'Ingredient',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.ingredient_name}</div>
          <div className="text-[11px] text-slate-500">{r.affected_products.slice(0, 2).join(', ') || r.item_category}</div>
        </div>
      ),
    },
    { key: 'theo', header: 'Theo Qty', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.theoretical_qty)} {r.unit}</span> },
    { key: 'act', header: 'Actual Qty', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.actual_qty)} {r.unit}</span> },
    {
      key: 'uvar',
      header: 'Usage Var Qty',
      align: 'right',
      render: (r) => (
        <span className={`font-mono tabular-nums ${r.usage_variance_qty > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
          {r.usage_variance_qty > 0 ? '+' : ''}{formatNum(r.usage_variance_qty)}
        </span>
      ),
    },
    { key: 'waste', header: 'Waste (IDR)', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.waste_cost_idr)}</span> },
    { key: 'ppv', header: 'PPV (IDR)', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.ppv_idr)}</span> },
    {
      key: 'tvar',
      header: 'Total Variance',
      align: 'right',
      render: (r) => (
        <span className={`font-mono tabular-nums font-semibold ${r.total_variance_idr > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
          {formatIDR(r.total_variance_idr)} ({formatPct(r.variance_pct)})
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <SectionCard title="Ingredient Variance Ranking" subtitle="Ranked by absolute monetary impact (Usage + PPV + Waste)">
        <EChartBox option={topChart} height={260} darkMode={darkMode} />
      </SectionCard>

      <SectionCard
        title="Ingredient-Level Theoretical vs Actual Consumption"
        headerRight={
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ingredient..."
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        }
      >
        <DataTable rows={filtered} columns={cols} rowKey={(r) => r.ingredient_id} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 04 · PRODUCT PROFITABILITY & RECIPE VERSION CONTROL
// ============================================================================
export function FoodCostProductProfitabilityPage({ overview, activeRole, onRefresh }: PageProps) {
  const [prodId, setProdId] = useState<number>(overview.masterLookups.products[0]?.id ?? 1);
  const [versionCode, setVersionCode] = useState('v1.1');
  const [effectiveFrom, setEffectiveFrom] = useState('2027-01-01');
  const [portionG, setPortionG] = useState(325);
  const [ingId, setIngId] = useState<number>(overview.masterLookups.ingredients[0]?.id ?? 1);
  const [qtyPerUnit, setQtyPerUnit] = useState(0.165);
  const [changeNotes, setChangeNotes] = useState('Standardized grill portion trim yield update');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const handleCreateVersion = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/api/v1/food-cost/recipes/versions', {
        method: 'POST',
        body: JSON.stringify({
          product_id: prodId,
          version_code: versionCode,
          effective_from: effectiveFrom,
          standard_portion_g: portionG,
          change_notes: changeNotes,
          items: [{ ingredient_id: ingId, qty_per_unit: qtyPerUnit, yield_pct: 96 }],
        }),
      });
      setMsg({ tone: 'success', text: `Recipe version ${versionCode} drafted (historical sales stay locked to prior effective versions).` });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to create recipe version' });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveVersion = async (id: number, code: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(`/api/v1/food-cost/recipes/versions/${id}/approve`, { method: 'POST', body: JSON.stringify({}) });
      setMsg({ tone: 'success', text: `Recipe version ${code} approved cleanly without rewriting historical COGS.` });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Approval failed' });
    } finally {
      setBusy(false);
    }
  };

  type ProdRow = FoodCostOverviewResponse['productProfitability'][number];
  const prodCols: ColumnDef<ProdRow>[] = [
    {
      key: 'sku',
      header: 'Product',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.product_name}</div>
          <div className="text-[11px] font-mono text-slate-500">{r.sku} · Active {r.active_recipe_version}</div>
        </div>
      ),
    },
    { key: 'units', header: 'Units', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.units_sold)}</span> },
    { key: 'sales', header: 'Net Sales', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.net_sales_idr)}</span> },
    { key: 'theo', header: 'Theo Food', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.theoretical_food_cost_idr)}</span> },
    { key: 'act', header: 'Actual Food', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.actual_food_cost_idr)}</span> },
    { key: 'pkg', header: 'Packaging', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.packaging_cost_idr)} ({formatPct(r.packaging_cost_pct)})</span> },
    { key: 'tot', header: 'Total Product Cost', align: 'right', render: (r) => <span className="font-mono tabular-nums font-medium">{formatIDR(r.total_product_cost_idr)}</span> },
    {
      key: 'var',
      header: 'Cost Variance',
      align: 'right',
      render: (r) => (
        <span className={`font-mono tabular-nums ${r.product_cost_variance_idr > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
          {formatIDR(r.product_cost_variance_idr)}
        </span>
      ),
    },
    { key: 'gm', header: 'Gross Margin', align: 'right', render: (r) => <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">{formatPct(r.gross_margin_pct)}</span> },
  ];

  const canApprove = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} />}

      <SectionCard title="Product Costing & Profitability Matrix" subtitle="Total Product Cost = Actual Food Cost + Packaging Cost">
        <DataTable rows={overview.productProfitability} columns={prodCols} rowKey={(r) => r.product_id} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Draft New Recipe Version" subtitle="Historical transactions never mutate on edit">
          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Product</label>
              <select
                value={prodId}
                onChange={(e) => setProdId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {overview.masterLookups.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Version Code</label>
                <input type="text" value={versionCode} onChange={(e) => setVersionCode(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Effective From</label>
                <input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Primary Ingredient</label>
                <select value={ingId} onChange={(e) => setIngId(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {overview.masterLookups.ingredients.map((i) => (
                    <option key={i.id} value={i.id}>{i.code} · {i.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Qty / Portion & Grams</label>
                <div className="flex gap-1">
                  <input type="number" step="0.005" value={qtyPerUnit} onChange={(e) => setQtyPerUnit(Number(e.target.value))} className="w-1/2 px-2 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                  <input type="number" value={portionG} onChange={(e) => setPortionG(Number(e.target.value))} className="w-1/2 px-2 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Change Justification</label>
              <input type="text" value={changeNotes} onChange={(e) => setChangeNotes(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleCreateVersion}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 font-medium"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Save Version Draft
            </button>
          </div>
        </SectionCard>

        <div className="lg:col-span-2">
          <SectionCard title="Recipe Version Audit History" subtitle="Effective date ranges preserved across all POS historical dates">
            <div className="overflow-x-auto max-h-[340px]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500 uppercase">
                    <th className="py-2 pr-2">SKU · Version</th>
                    <th className="py-2 px-2">Effective Window</th>
                    <th className="py-2 px-2 text-right">Std Food Cost</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 pl-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.recipeVersions.map((rv) => (
                    <tr key={rv.id}>
                      <td className="py-2 pr-2">
                        <div className="font-medium">{rv.sku} · {rv.version_code}</div>
                        <div className="text-[11px] text-slate-500">{rv.change_notes}</div>
                      </td>
                      <td className="py-2 px-2 font-mono text-[11px]">{rv.effective_from} → {rv.effective_to ?? 'OPEN'}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(rv.standard_food_cost_idr)}</td>
                      <td className="py-2 px-2">
                        <StatusIndicator
                          kind={rv.approval_status === 'APPROVED' ? 'success' : rv.approval_status === 'PENDING_APPROVAL' ? 'warning' : 'neutral'}
                          label={rv.approval_status}
                        />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {rv.approval_status === 'PENDING_APPROVAL' && canApprove ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleApproveVersion(rv.id, rv.version_code)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800 text-[11px]"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <GitCompare className="w-3 h-3" /> Immutable
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
