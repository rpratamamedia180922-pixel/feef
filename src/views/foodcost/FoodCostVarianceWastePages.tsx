import { useState } from 'react';
import type { FoodCostOverviewResponse, UserRole } from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { CheckCircle2, Trash2, XCircle } from 'lucide-react';

interface PageProps {
  overview: FoodCostOverviewResponse;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
}

// ============================================================================
// PAGE 05 · WASTE ANALYSIS (9 CATEGORIES + PARETO CHART + LOGGING/APPROVAL)
// ============================================================================
export function FoodCostWasteAnalysisPage({ overview, darkMode, activeRole, onRefresh }: PageProps) {
  const [whId, setWhId] = useState<number>(
    overview.masterLookups.warehouses.find((w) => w.warehouse_type === 'OUTLET_STORE')?.id ??
      overview.masterLookups.warehouses[0]?.id ??
      1
  );
  const [wasteScope, setWasteScope] = useState<'INGREDIENT' | 'FINISHED_PRODUCT' | 'PACKAGING'>('INGREDIENT');
  const [ingId, setIngId] = useState<number>(overview.masterLookups.ingredients[0]?.id ?? 1);
  const [prodId, setProdId] = useState<number>(overview.masterLookups.products[0]?.id ?? 1);
  const [reasonCode, setReasonCode] = useState<string>('COOKING_DEFECT');
  const [qty, setQty] = useState<number>(1.0);
  const [evidenceRef, setEvidenceRef] = useState('QC-SHIFT-LOG-10');
  const [notes, setNotes] = useState('Line waste inspection record');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const canDecide = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  const handleLogWaste = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch('/api/v1/food-cost/waste', {
        method: 'POST',
        body: JSON.stringify({
          warehouse_id: whId,
          waste_scope: wasteScope,
          ingredient_id: wasteScope === 'FINISHED_PRODUCT' ? null : ingId,
          product_id: wasteScope === 'FINISHED_PRODUCT' ? prodId : null,
          reason_code: reasonCode,
          qty_wasted: qty,
          evidence_ref: evidenceRef,
          notes,
        }),
      });
      setMsg({ tone: 'success', text: `Waste incident (${reasonCode}) logged as PENDING supervisor approval.` });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to record waste' });
    } finally {
      setBusy(false);
    }
  };

  const handleDecideWaste = async (id: number, action: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(`/api/v1/food-cost/waste/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setMsg({
        tone: 'success',
        text:
          action === 'APPROVE'
            ? 'Waste approved, inventory deducted in ledger, and balanced DR 5103 / CR 1201 journal posted.'
            : 'Waste entry rejected without deducting warehouse inventory.',
      });
      onRefresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Decision failed' });
    } finally {
      setBusy(false);
    }
  };

  const paretoOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Waste Cost (IDR)', 'Cumulative %'], top: 0 },
    grid: { left: 60, right: 48, top: 36, bottom: 52 },
    xAxis: {
      type: 'category' as const,
      data: overview.wastePareto.map((w) => w.category),
      axisLabel: { rotate: 24, fontSize: 10 },
    },
    yAxis: [
      { type: 'value' as const, name: 'IDR' },
      { type: 'value' as const, name: 'Cum %', max: 100 },
    ],
    series: [
      {
        name: 'Waste Cost (IDR)',
        type: 'bar' as const,
        data: overview.wastePareto.map((w) => w.total_cost_idr),
        itemStyle: { color: '#d97706', borderRadius: [4, 4, 0, 0] },
      },
      {
        name: 'Cumulative %',
        type: 'line' as const,
        yAxisIndex: 1,
        smooth: true,
        data: overview.wastePareto.map((w) => w.cumulative_pct),
        itemStyle: { color: '#dc2626' },
      },
    ],
  };

  type WRow = FoodCostOverviewResponse['wasteRecords'][number];
  const wasteCols: ColumnDef<WRow>[] = [
    {
      key: 'num',
      header: 'Waste Doc',
      render: (r) => (
        <div>
          <div className="font-mono font-medium text-xs">{r.waste_number}</div>
          <div className="text-[11px] text-slate-500">{r.waste_date} · {r.warehouse_name}</div>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Item / Scope',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">
            {r.waste_scope === 'FINISHED_PRODUCT' ? r.product_name : r.ingredient_name}
          </div>
          <div className="text-[11px] text-slate-500">{r.waste_scope} · Ref: {r.evidence_ref || 'N/A'}</div>
        </div>
      ),
    },
    { key: 'cat', header: 'Category', render: (r) => <span className="font-mono text-xs">{r.reason_code}</span> },
    { key: 'qty', header: 'Qty', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.qty_wasted)} {r.unit}</span> },
    { key: 'cost', header: 'Cost (IDR)', align: 'right', render: (r) => <span className="font-mono tabular-nums font-medium">{formatIDR(r.waste_cost_idr)}</span> },
    {
      key: 'st',
      header: 'Status',
      render: (r) => (
        <StatusIndicator
          kind={r.status === 'APPROVED' ? 'success' : r.status === 'PENDING' ? 'warning' : 'danger'}
          label={r.status}
        />
      ),
    },
    {
      key: 'act',
      header: 'Supervisor Action',
      align: 'right',
      render: (r) =>
        r.status === 'PENDING' && canDecide ? (
          <div className="inline-flex gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecideWaste(r.id, 'APPROVE')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800 text-[11px]"
            >
              <CheckCircle2 className="w-3 h-3" /> Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecideWaste(r.id, 'REJECT')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-700 text-white hover:bg-rose-800 text-[11px]"
            >
              <XCircle className="w-3 h-3" /> Reject
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">{r.approved_by || r.recorded_by}</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone={msg.tone} message={msg.text} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard title="9-Category Waste Pareto Analysis" subtitle="Covers Expired, Spoiled, Prep Waste, Overproduction, Defects, Wrong Orders, Returns, Packaging & Unexplained">
            <EChartBox option={paretoOption} height={300} darkMode={darkMode} />
          </SectionCard>
        </div>

        <SectionCard title="Log Kitchen or Packaging Waste" subtitle="Feeds inventory_ledger + GL 5103 upon approval">
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Warehouse</label>
                <select value={whId} onChange={(e) => setWhId(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {overview.masterLookups.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Target Type</label>
                <select value={wasteScope} onChange={(e) => setWasteScope(e.target.value as typeof wasteScope)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="INGREDIENT">Raw Ingredient</option>
                  <option value="FINISHED_PRODUCT">Finished Product</option>
                  <option value="PACKAGING">Packaging Item</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                {wasteScope === 'FINISHED_PRODUCT' ? 'Menu Product (BOM Costed)' : 'Ingredient / Material'}
              </label>
              {wasteScope === 'FINISHED_PRODUCT' ? (
                <select value={prodId} onChange={(e) => setProdId(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {overview.masterLookups.products.map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                  ))}
                </select>
              ) : (
                <select value={ingId} onChange={(e) => setIngId(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {overview.masterLookups.ingredients.map((i) => (
                    <option key={i.id} value={i.id}>{i.code} · {i.name}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Waste Category</label>
                <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                  {overview.masterLookups.wasteCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">Quantity Wasted</label>
                <input type="number" step="0.1" min="0.01" value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-full px-2 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
              </div>
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Supporting Evidence Ref</label>
              <input type="text" value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} className="w-full px-2 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">Incident Notes</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleLogWaste}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" /> Submit Waste Log
            </button>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Waste Ledger & Supervisor Approval Queue" subtitle="Pending items require OUTLET_MANAGER / FINANCE approval before stock & GL write-off">
        <DataTable rows={overview.wasteRecords} columns={wasteCols} rowKey={(r) => r.id} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 06 · PURCHASE PRICE VARIANCE (PPV)
// ============================================================================
export function FoodCostPpvPage({ overview }: PageProps) {
  type PpvRow = FoodCostOverviewResponse['ppvDetails'][number];
  const cols: ColumnDef<PpvRow>[] = [
    {
      key: 'po',
      header: 'PO / GRN / Invoice',
      render: (r) => (
        <div>
          <div className="font-mono font-medium text-xs">{r.po_number}</div>
          <div className="text-[11px] text-slate-500">{r.grn_number} · {r.invoice_number}</div>
        </div>
      ),
    },
    { key: 'sup', header: 'Supplier', render: (r) => <span className="text-slate-800 dark:text-slate-200">{r.supplier_name}</span> },
    {
      key: 'ing',
      header: 'Ingredient',
      render: (r) => (
        <div>
          <div className="font-medium">{r.ingredient_name}</div>
          <div className="text-[11px] text-slate-500">{r.outlet_name} · {r.order_date}</div>
        </div>
      ),
    },
    { key: 'qty', header: 'Actual Qty', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.actual_qty_purchased)} {r.unit}</span> },
    { key: 'std', header: 'Std Cost/Unit', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.standard_unit_price_idr)}</span> },
    { key: 'poP', header: 'PO Unit Price', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.po_unit_price_idr)}</span> },
    { key: 'invP', header: 'Actual Price', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.actual_invoice_unit_price_idr)}</span> },
    {
      key: 'ppv',
      header: 'PPV (IDR & %)',
      align: 'right',
      render: (r) => (
        <span className={`font-mono tabular-nums font-semibold ${r.ppv_idr > 0 ? 'text-rose-600' : r.ppv_idr < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
          {r.ppv_idr > 0 ? '+' : ''}{formatIDR(r.ppv_idr)} ({formatPct(r.ppv_pct)})
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatCard
          label="Total Purchase Price Variance"
          value={formatIDR(overview.summary.ppv_idr)}
          subtext="Formula: (Actual Price - Standard Cost) × Actual Qty"
          tone={overview.summary.ppv_idr > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="PO / Invoice Lines Audited"
          value={String(overview.ppvDetails.length)}
          subtext="Linked across Procurement & Inventory"
          tone="primary"
        />
        <StatCard
          label="Favorable / Zero Variance Lines"
          value={String(overview.ppvDetails.filter((d) => d.ppv_idr <= 0).length)}
          subtext="Within contracted standard cost"
          tone="success"
        />
      </div>

      <SectionCard title="Procurement Unit Cost & Purchase Price Variance Audit" subtitle="Tracks PO price vs GRN acceptance vs Supplier Invoice against ingredient standard cost">
        <DataTable rows={overview.ppvDetails} columns={cols} rowKey={(r) => r.po_item_id} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 07 · OUTLET COMPARISON & HEATMAP
// ============================================================================
export function FoodCostOutletComparisonPage({ overview, darkMode }: PageProps) {
  const outletRows = overview.outletComparison;
  const metrics = ['Theo Food %', 'Actual Food %', 'Variance %', 'Waste %'];

  const heatValues: Array<[number, number, number]> = [];
  outletRows.forEach((o, yIdx) => {
    heatValues.push([0, yIdx, o.theoretical_food_cost_pct]);
    heatValues.push([1, yIdx, o.actual_food_cost_pct]);
    heatValues.push([2, yIdx, o.variance_pct]);
    heatValues.push([3, yIdx, o.waste_pct]);
  });

  const heatmapOption = {
    tooltip: { position: 'top' as const },
    grid: { left: 135, right: 32, top: 20, bottom: 38 },
    xAxis: { type: 'category' as const, data: metrics, splitArea: { show: true } },
    yAxis: { type: 'category' as const, data: outletRows.map((o) => o.outlet_name), splitArea: { show: true } },
    visualMap: {
      min: 0,
      max: 45,
      calculable: true,
      orient: 'horizontal' as const,
      left: 'center',
      bottom: 0,
      inRange: { color: ['#dcfce7', '#fde68a', '#f87171'] },
    },
    series: [
      {
        name: 'Outlet % Metric',
        type: 'heatmap' as const,
        data: heatValues,
        label: { show: true, formatter: '{@[2]}%' },
      },
    ],
  };

  type ORow = (typeof outletRows)[number];
  const cols: ColumnDef<ORow>[] = [
    { key: 'name', header: 'Outlet', render: (r) => <div><div className="font-medium">{r.outlet_name}</div><div className="text-[11px] text-slate-500">{r.outlet_code} · {r.city}</div></div> },
    { key: 'sales', header: 'Net Sales', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.net_sales_idr)}</span> },
    { key: 'theo', header: 'Theo %', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatPct(r.theoretical_food_cost_pct)}</span> },
    { key: 'act', header: 'Actual %', align: 'right', render: (r) => <span className="font-mono tabular-nums font-medium">{formatPct(r.actual_food_cost_pct)}</span> },
    { key: 'var', header: 'Variance (IDR)', align: 'right', render: (r) => <span className={`font-mono tabular-nums font-semibold ${r.variance_idr > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{formatIDR(r.variance_idr)}</span> },
    { key: 'wst', header: 'Waste (IDR)', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.waste_cost_idr)}</span> },
    { key: 'st', header: 'Benchmark Status', render: (r) => <StatusIndicator kind={r.status === 'ON_TARGET' ? 'success' : r.status === 'WATCH' ? 'warning' : 'danger'} label={r.status} /> },
  ];

  return (
    <div className="space-y-4">
      <SectionCard title="Multi-Outlet Food Cost & Variance Heatmap" subtitle="Side-by-side store margin and waste efficiency intensity">
        <EChartBox option={heatmapOption} height={300} darkMode={darkMode} />
      </SectionCard>
      <SectionCard title="Outlet Performance & Cost Benchmarking">
        <DataTable rows={outletRows} columns={cols} rowKey={(r) => r.outlet_id} />
      </SectionCard>
    </div>
  );
}
