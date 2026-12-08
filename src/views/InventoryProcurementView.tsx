import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import type { Outlet } from '../types/platform';
import { ArrowDownUp, CheckCircle2, ClipboardList, PackageCheck, Plus, Truck, Warehouse } from 'lucide-react';

interface IngredientRow {
  id: number;
  code: string;
  name: string;
  unit: string;
  unit_cost_idr: number;
  current_stock: number;
  reorder_point: number;
  safety_stock: number;
  waste_rate_pct: number;
}

interface RecipeRow {
  id: number;
  product_name: string;
  sku: string;
  ingredient_name: string;
  unit: string;
  qty_per_unit: number;
  yield_pct: number;
  unit_cost_idr: number;
  version_tag?: string;
}

interface PoRow {
  id: number;
  po_number: string;
  requisition_code?: string;
  supplier_name: string;
  outlet_name: string;
  ingredient_name: string;
  unit: string;
  qty: number;
  total_idr: number;
  status: string;
  approval_status?: string;
  invoice_number?: string;
  return_amount_idr?: number;
  order_date: string;
}

interface SupplierRow {
  id: number;
  code: string;
  name: string;
  category: string;
  lead_time_days: number;
  rating?: number;
  payment_terms_days: number;
}

interface MovementRow {
  id: number;
  outlet_name: string;
  ingredient_name: string;
  unit: string;
  movement_type: string;
  qty_delta: number;
  total_value_idr: number;
  reference_id: string;
  notes: string;
  created_at: string;
}

export function InventoryProcurementView({
  outlets,
  onChanged,
  darkMode = false,
}: {
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
}) {
  const [subTab, setSubTab] = useState<'stock' | 'procurement' | 'recipes' | 'waste'>('stock');
  const [ingredients, setIngredients] = useState<IngredientRow[]>([]);
  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [pos, setPos] = useState<PoRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Ingredient add & edit
  const [showAddIng, setShowAddIng] = useState(false);
  const [ingForm, setIngForm] = useState({
    code: '',
    name: '',
    unit: 'kg',
    unit_cost_idr: 48000,
    current_stock: 120,
    reorder_point: 50,
    safety_stock: 25,
    waste_rate_pct: 2.5,
  });
  const [editingIngId, setEditingIngId] = useState<number | null>(null);
  const [ingEdit, setIngEdit] = useState({ unit_cost_idr: 0, reorder_point: 0, safety_stock: 0, waste_rate_pct: 0 });

  // Supplier add & edit
  const [supForm, setSupForm] = useState({ code: '', name: '', category: 'Protein & Poultry', lead_time_days: 2, payment_terms_days: 14, rating: 4.8 });
  const [editingSupId, setEditingSupId] = useState<number | null>(null);
  const [supEdit, setSupEdit] = useState({ lead_time_days: 2, payment_terms_days: 14, rating: 4.5 });

  // PO & Invoice/Return
  const [poForm, setPoForm] = useState({ supplier_id: 1, outlet_id: outlets[0]?.id ?? 1, ingredient_id: 1, qty: 100, status: 'DRAFT' });
  const [invPoId, setInvPoId] = useState<number | null>(null);
  const [invForm, setInvForm] = useState({ invoice_number: 'INV-SUP-2026-01', return_amount_idr: 0, notes: 'Verified vs GRN' });

  const [wasteForm, setWasteForm] = useState({
    outlet_id: outlets[0]?.id ?? 1,
    ingredient_id: 1,
    movement_type: 'WASTE',
    qty_abs: 5,
    notes: 'Prep trim & spoilage',
  });
  const [products, setProducts] = useState<Array<{ id: number; sku: string; name: string }>>([]);
  const [recipeForm, setRecipeForm] = useState({
    product_id: 1,
    ingredient_id: 1,
    qty_per_unit: 0.15,
    yield_pct: 97,
  });

  const load = async () => {
    const res = await apiFetch<{
      ingredients: IngredientRow[];
      recipes: RecipeRow[];
      purchaseOrders: PoRow[];
      suppliers: SupplierRow[];
      movements: MovementRow[];
      products?: Array<{ id: number; sku: string; name: string }>;
    }>('/api/v1/inventory');
    setIngredients(res.ingredients);
    setRecipes(res.recipes);
    setPos(res.purchaseOrders);
    setSuppliers(res.suppliers);
    setMovements(res.movements);
    if (res.products) {
      setProducts(res.products);
      if (res.products.length > 0) setRecipeForm((rf) => ({ ...rf, product_id: res.products![0].id }));
    }
    if (res.ingredients.length > 0) setRecipeForm((rf) => ({ ...rf, ingredient_id: res.ingredients[0].id }));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (outlets.length > 0 && !outlets.some((o) => o.id === poForm.outlet_id)) {
      setPoForm((f) => ({ ...f, outlet_id: outlets[0].id }));
    }
    if (outlets.length > 0 && !outlets.some((o) => o.id === wasteForm.outlet_id)) {
      setWasteForm((f) => ({ ...f, outlet_id: outlets[0].id }));
    }
  }, [outlets, poForm.outlet_id, wasteForm.outlet_id]);

  useEffect(() => {
    if (suppliers.length > 0 && !suppliers.some((s) => s.id === poForm.supplier_id)) {
      setPoForm((f) => ({ ...f, supplier_id: suppliers[0].id }));
    }
  }, [suppliers, poForm.supplier_id]);

  useEffect(() => {
    if (ingredients.length > 0 && !ingredients.some((i) => i.id === poForm.ingredient_id)) {
      setPoForm((f) => ({ ...f, ingredient_id: ingredients[0].id }));
    }
    if (ingredients.length > 0 && !ingredients.some((i) => i.id === wasteForm.ingredient_id)) {
      setWasteForm((f) => ({ ...f, ingredient_id: ingredients[0].id }));
    }
  }, [ingredients, poForm.ingredient_id, wasteForm.ingredient_id]);

  const handleAddIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingForm.name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/inventory/ingredients', { method: 'POST', body: JSON.stringify(ingForm) });
      setShowAddIng(false);
      setIngForm({ ...ingForm, code: '', name: '' });
      setNotice('Ingredient SKU added to warehouse master.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add ingredient');
    }
  };

  const handleSaveIngredient = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/inventory/ingredients/${id}`, { method: 'PATCH', body: JSON.stringify(ingEdit) });
      setEditingIngId(null);
      setNotice('Ingredient unit cost, ROP, safety stock & waste % updated.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ingredient');
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/procurement/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
      setSupForm({ ...supForm, code: '', name: '' });
      setNotice('Approved vendor added to supplier catalog.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add supplier');
    }
  };

  const handleSaveSupplier = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/procurement/suppliers/${id}`, { method: 'PATCH', body: JSON.stringify(supEdit) });
      setEditingSupId(null);
      setNotice('Supplier SLA lead time & payment terms updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update supplier');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/procurement/purchase-orders', { method: 'POST', body: JSON.stringify(poForm) });
      setNotice(poForm.status === 'DRAFT' ? 'Purchase Requisition (DRAFT) created for approval.' : 'Purchase Order approved and queued for GRN.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PO');
    }
  };

  const handleApprovePo = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/procurement/purchase-orders/${id}/approve`, { method: 'POST' });
      setNotice('Purchase Requisition approved and converted to active PO.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    }
  };

  const handleReceivePo = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/procurement/purchase-orders/${id}/receive`, { method: 'POST' });
      setNotice('Goods Receipt Note posted: Stock increased & Journal (DR Inventory / CR AP) recorded.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GRN failed');
    }
  };

  const handleSaveInvoiceReturn = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/procurement/purchase-orders/${id}/invoice-return`, {
        method: 'POST',
        body: JSON.stringify(invForm),
      });
      setInvPoId(null);
      setNotice('Supplier invoice & return credit recorded on PO.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invoice/return failed');
    }
  };

  const handleWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/inventory/movements', { method: 'POST', body: JSON.stringify(wasteForm) });
      setNotice('Stock adjustment / waste logged and posted to General Journal.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock movement failed');
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/recipes', { method: 'POST', body: JSON.stringify(recipeForm) });
      setNotice('Recipe BOM line saved and linked to POS depletion & menu engineering cost.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save BOM');
    }
  };

  const totalInvValue = ingredients.reduce((s, i) => s + i.current_stock * i.unit_cost_idr, 0);
  const lowStockCount = ingredients.filter((i) => i.current_stock <= i.reorder_point).length;
  const pendingPoCount = pos.filter((p) => p.status !== 'RECEIVED').length;
  const theoreticalWastePct =
    ingredients.length > 0 ? ingredients.reduce((s, i) => s + i.waste_rate_pct, 0) / ingredients.length : 2.5;
  const actualWasteVal = movements
    .filter((m) => m.movement_type === 'WASTE' || m.movement_type === 'OPNAME_ADJ')
    .reduce((s, m) => s + Math.abs(m.total_value_idr), 0);

  const stockRatioRows = [...ingredients].slice(0, 10);
  const stockChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 130, right: 20, top: 34, bottom: 24 },
    xAxis: { type: 'value' as const, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'category' as const, data: stockRatioRows.map((i) => `${i.name} (${i.unit})`), axisLabel: { fontSize: 10 } },
    series: [
      { name: 'On Hand', type: 'bar' as const, itemStyle: { color: '#059669' }, data: stockRatioRows.map((i) => Number(i.current_stock.toFixed(1))) },
      { name: 'Reorder Pt', type: 'bar' as const, itemStyle: { color: '#d97706' }, data: stockRatioRows.map((i) => Number(i.reorder_point.toFixed(1))) },
      { name: 'Safety Stock', type: 'bar' as const, itemStyle: { color: '#dc2626' }, data: stockRatioRows.map((i) => Number(i.safety_stock.toFixed(1))) },
    ],
  };

  const skuBomMap = new Map<string, number>();
  for (const r of recipes) {
    const cost = (r.qty_per_unit / (r.yield_pct / 100)) * r.unit_cost_idr;
    skuBomMap.set(r.sku, (skuBomMap.get(r.sku) ?? 0) + cost);
  }
  const skuBomEntries = Array.from(skuBomMap.entries()).sort((a, b) => b[1] - a[1]);
  const bomChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 72, right: 20, top: 20, bottom: 26 },
    xAxis: { type: 'category' as const, data: skuBomEntries.map(([s]) => s), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1000)}k` } },
    series: [{ name: 'Yield-Adjusted BOM Cost (IDR)', type: 'bar' as const, itemStyle: { color: '#1d4ed8' }, data: skuBomEntries.map(([, v]) => Math.round(v)) }],
  };

  const ingCols: ColumnDef<IngredientRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    { key: 'name', header: 'Ingredient', sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
    {
      key: 'stock',
      header: 'On Hand',
      align: 'right',
      sortValue: (r) => r.current_stock,
      render: (r) => (
        <span className={r.current_stock <= r.reorder_point ? 'text-amber-700 dark:text-amber-400 font-semibold' : ''}>
          {formatNum(r.current_stock, 1)} {r.unit}
        </span>
      ),
    },
    {
      key: 'rop',
      header: 'ROP / Safety',
      align: 'right',
      render: (r) =>
        editingIngId === r.id ? (
          <div className="inline-flex gap-1">
            <input aria-label="Reorder pt" type="number" value={ingEdit.reorder_point} onChange={(e) => setIngEdit({ ...ingEdit, reorder_point: Number(e.target.value) })} className="w-14 px-1 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
            <input aria-label="Safety stock" type="number" value={ingEdit.safety_stock} onChange={(e) => setIngEdit({ ...ingEdit, safety_stock: Number(e.target.value) })} className="w-14 px-1 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
          </div>
        ) : (
          `${formatNum(r.reorder_point)} / ${formatNum(r.safety_stock)} ${r.unit}`
        ),
    },
    {
      key: 'cost',
      header: 'Unit Cost',
      align: 'right',
      render: (r) =>
        editingIngId === r.id ? (
          <input aria-label="Unit cost" type="number" value={ingEdit.unit_cost_idr} onChange={(e) => setIngEdit({ ...ingEdit, unit_cost_idr: Number(e.target.value) })} className="w-20 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
        ) : (
          formatIDR(r.unit_cost_idr)
        ),
    },
    { key: 'val', header: 'Valuation', align: 'right', sortValue: (r) => r.current_stock * r.unit_cost_idr, render: (r) => formatIDR(r.current_stock * r.unit_cost_idr) },
    {
      key: 'waste',
      header: 'Waste %',
      align: 'right',
      render: (r) =>
        editingIngId === r.id ? (
          <input aria-label="Waste %" type="number" step="0.1" value={ingEdit.waste_rate_pct} onChange={(e) => setIngEdit({ ...ingEdit, waste_rate_pct: Number(e.target.value) })} className="w-14 px-1 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
        ) : (
          formatPct(r.waste_rate_pct)
        ),
    },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (r) =>
        editingIngId === r.id ? (
          <div className="inline-flex gap-1.5">
            <button type="button" onClick={() => handleSaveIngredient(r.id)} className="text-blue-700 dark:text-blue-400 font-medium">
              Save
            </button>
            <button type="button" onClick={() => setEditingIngId(null)} className="text-slate-500">
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingIngId(r.id);
              setIngEdit({
                unit_cost_idr: r.unit_cost_idr,
                reorder_point: r.reorder_point,
                safety_stock: r.safety_stock,
                waste_rate_pct: r.waste_rate_pct,
              });
            }}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            Edit
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 05 · Worksheets 36_Inventory_Model – 39_Waste_Shrinkage"
        title="Inventory, Procurement, Recipe BOM & Food Cost Intelligence"
        subtitle={`Stock Valuation: ${formatIDR(totalInvValue)} · Avg Waste: ${formatPct(theoreticalWastePct)} · ${ingredients.length} Ingredients`}
        actions={
          <button
            type="button"
            onClick={() => {
              setShowAddIng((v) => !v);
              setSubTab('stock');
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {showAddIng ? 'Close Ingredient Form' : 'Add Ingredient'}
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Procure-to-Consume & Food Cost Intelligence Flow (PR → PO → GRN → BOM → Waste → COGS)"
        subtitle="End-to-end food cost pipeline linking supplier pricing, receiving, theoretical recipe yields, and actual variance."
        steps={[
          {
            id: 'inv-1',
            stepNumber: '01 · SUPPLIERS',
            title: 'Approved Vendor Catalog',
            subtitle: 'Contracted protein, grain, and packaging suppliers with SLA terms.',
            metric: `${suppliers.length} Vendors`,
            metricNote: 'Configurable SLA & terms',
            tone: 'neutral',
            icon: <Truck className="w-4 h-4" />,
          },
          {
            id: 'inv-2',
            stepNumber: '02 · PR/PO/GRN',
            title: 'Requisition to Receiving',
            subtitle: 'PR Draft -> Approve -> PO -> GRN -> Supplier Invoice/Return.',
            metric: `${pos.length} POs (${pendingPoCount} open)`,
            metricNote: 'DR Inventory / CR AP',
            tone: pendingPoCount > 0 ? 'warning' : 'primary',
            icon: <ClipboardList className="w-4 h-4" />,
          },
          {
            id: 'inv-3',
            stepNumber: '03 · WAREHOUSE',
            title: 'Perpetual Stock Valuation',
            subtitle: 'Live ingredient stock vs Min/Max/ROP & Safety buffers.',
            metric: formatIDR(totalInvValue, true),
            metricNote: `${lowStockCount} SKU at/below ROP`,
            tone: lowStockCount > 0 ? 'warning' : 'success',
            icon: <Warehouse className="w-4 h-4" />,
          },
          {
            id: 'inv-4',
            stepNumber: '04 · BOM & WASTE',
            title: 'Theoretical vs Actual',
            subtitle: 'Recipe BOM yield depletion + waste/opname variance to COGS.',
            metric: `${recipes.length} BOM Lines`,
            metricNote: `Waste logged: ${formatIDR(actualWasteVal, true)}`,
            tone: 'success',
            icon: <ArrowDownUp className="w-4 h-4" />,
          },
        ]}
      />

      {/* Submodule Tabs */}
      <div
        role="tablist"
        aria-label="Inventory & procurement submodules"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'stock', label: 'A. Ingredient Master & Warehouse Stock' },
          { id: 'procurement', label: 'B. Suppliers, PR → PO → GRN & Invoices' },
          { id: 'recipes', label: 'C. Recipe BOM & Theoretical Variance' },
          { id: 'waste', label: 'D. Waste, Shrinkage & Stock Opname' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={subTab === t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'stock' && (
        <div className="space-y-4">
          {showAddIng && (
            <SectionCard title="Register New Kitchen Ingredient SKU">
              <form onSubmit={handleAddIngredient} className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                <div className="col-span-2">
                  <label htmlFor="ing-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ingredient Name
                  </label>
                  <input id="ing-name" required placeholder="e.g. Boneless Chicken Thigh" value={ingForm.name} onChange={(e) => setIngForm({ ...ingForm, name: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="ing-unit" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Unit & Cost
                  </label>
                  <div className="flex gap-1">
                    <input id="ing-unit" value={ingForm.unit} onChange={(e) => setIngForm({ ...ingForm, unit: e.target.value })} className="w-14 min-h-[34px] px-1.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    <input aria-label="Unit cost" type="number" value={ingForm.unit_cost_idr} onChange={(e) => setIngForm({ ...ingForm, unit_cost_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                </div>
                <div>
                  <label htmlFor="ing-stk" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Opening Stock
                  </label>
                  <input id="ing-stk" type="number" value={ingForm.current_stock} onChange={(e) => setIngForm({ ...ingForm, current_stock: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="ing-rop" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    ROP / Safety
                  </label>
                  <div className="flex gap-1">
                    <input id="ing-rop" type="number" value={ingForm.reorder_point} onChange={(e) => setIngForm({ ...ingForm, reorder_point: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    <input aria-label="Safety stock" type="number" value={ingForm.safety_stock} onChange={(e) => setIngForm({ ...ingForm, safety_stock: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                </div>
                <button type="submit" className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                  Save SKU
                </button>
              </form>
            </SectionCard>
          )}

          <SectionCard title="Ingredient Stock On-Hand vs Reorder & Safety Thresholds">
            <EChartBox
              option={stockChart}
              height={260}
              darkMode={darkMode}
              ariaLabel="Horizontal bar chart comparing ingredient on-hand stock against reorder point and safety stock"
              isEmpty={stockRatioRows.length === 0}
            />
          </SectionCard>

          <DataTable
            rows={ingredients}
            columns={ingCols}
            rowKey={(r) => r.id}
            pageSize={10}
            emptyTitle="No ingredients registered"
            emptyDescription="Add an ingredient above or restore baseline to populate kitchen ingredient stock."
          />
        </div>
      )}

      {subTab === 'procurement' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Create Purchase Requisition (PR) or Approved Purchase Order (PO)">
              <form onSubmit={handleCreatePo} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="po-supplier" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Supplier
                    </label>
                    <select id="po-supplier" value={poForm.supplier_id} onChange={(e) => setPoForm({ ...poForm, supplier_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="po-outlet" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Destination Outlet
                    </label>
                    <select id="po-outlet" value={poForm.outlet_id} onChange={(e) => setPoForm({ ...poForm, outlet_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="po-ingredient" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ingredient
                    </label>
                    <select id="po-ingredient" value={poForm.ingredient_id} onChange={(e) => setPoForm({ ...poForm, ingredient_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      {ingredients.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="po-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Qty & Workflow Stage
                    </label>
                    <div className="flex gap-1">
                      <input id="po-qty" type="number" min={1} value={poForm.qty} onChange={(e) => setPoForm({ ...poForm, qty: Number(e.target.value) })} className="w-1/2 min-h-[36px] px-2 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
                      <select aria-label="PO stage" value={poForm.status} onChange={(e) => setPoForm({ ...poForm, status: e.target.value })} className="w-1/2 min-h-[36px] px-2 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                        <option value="DRAFT">PR Draft</option>
                        <option value="APPROVED">Direct PO</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={outlets.length === 0 || suppliers.length === 0 || ingredients.length === 0} className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded disabled:opacity-40">
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Submit PR / PO
                  </button>
                </div>
              </form>
            </SectionCard>

            <SectionCard title="Approved Supplier Master & SLA Terms">
              <form onSubmit={handleAddSupplier} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end mb-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="col-span-2">
                  <label htmlFor="sup-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Supplier Name
                  </label>
                  <input id="sup-name" required placeholder="e.g. PT Pangan Segar Nusantara" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="w-full min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="sup-lead" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Lead (Days)
                  </label>
                  <input id="sup-lead" type="number" min={1} value={supForm.lead_time_days} onChange={(e) => setSupForm({ ...supForm, lead_time_days: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="sup-terms" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    TOP (Days)
                  </label>
                  <input id="sup-terms" type="number" min={0} value={supForm.payment_terms_days} onChange={(e) => setSupForm({ ...supForm, payment_terms_days: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <button type="submit" className="min-h-[32px] px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded">
                  Add Vendor
                </button>
              </form>
              <div className="overflow-x-auto max-h-48">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-1.5 text-left">Vendor</th>
                      <th scope="col" className="py-1.5 text-right">Lead</th>
                      <th scope="col" className="py-1.5 text-right">TOP</th>
                      <th scope="col" className="py-1.5 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {suppliers.map((s) => (
                      <tr key={s.id}>
                        <td className="py-1.5 font-medium">
                          {s.name} <span className="text-[11px] text-slate-500 dark:text-slate-400">({s.category})</span>
                        </td>
                        <td className="py-1.5 text-right font-mono">
                          {editingSupId === s.id ? (
                            <input aria-label="Lead days" type="number" value={supEdit.lead_time_days} onChange={(e) => setSupEdit({ ...supEdit, lead_time_days: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${s.lead_time_days}d`
                          )}
                        </td>
                        <td className="py-1.5 text-right font-mono">
                          {editingSupId === s.id ? (
                            <input aria-label="TOP days" type="number" value={supEdit.payment_terms_days} onChange={(e) => setSupEdit({ ...supEdit, payment_terms_days: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${s.payment_terms_days}d`
                          )}
                        </td>
                        <td className="py-1.5 text-right">
                          {editingSupId === s.id ? (
                            <button type="button" onClick={() => handleSaveSupplier(s.id)} className="text-blue-700 dark:text-blue-400 font-medium">
                              Save
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSupId(s.id);
                                setSupEdit({ lead_time_days: s.lead_time_days, payment_terms_days: s.payment_terms_days, rating: s.rating ?? 4.5 });
                              }}
                              className="text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Purchase Orders, PR Approvals, Goods Receiving & Supplier Invoice / Return Matching">
            {pos.length === 0 ? (
              <EmptyState compact title="No Purchase Orders" description="Create a PR or PO above to queue goods receipts." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">PO / PR #</th>
                      <th scope="col" className="py-2 text-left">Item & Supplier</th>
                      <th scope="col" className="py-2 text-right">Total</th>
                      <th scope="col" className="py-2 text-left pl-3">Status</th>
                      <th scope="col" className="py-2 text-left">Invoice / Return</th>
                      <th scope="col" className="py-2 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pos.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 font-mono">
                          <div>{p.po_number}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">{p.requisition_code || 'PR-AUTO'}</div>
                        </td>
                        <td className="py-2">
                          <div className="font-medium">
                            {p.qty} {p.unit} {p.ingredient_name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {p.supplier_name} → {p.outlet_name}
                          </div>
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(p.total_idr)}</td>
                        <td className="py-2 pl-3">
                          <StatusIndicator kind={p.status === 'RECEIVED' ? 'success' : p.status === 'DRAFT' ? 'warning' : 'info'} label={p.status} />
                        </td>
                        <td className="py-2 font-mono text-[11px]">
                          {invPoId === p.id ? (
                            <div className="flex flex-wrap gap-1 items-center">
                              <input aria-label="Invoice #" value={invForm.invoice_number} onChange={(e) => setInvForm({ ...invForm, invoice_number: e.target.value })} className="w-24 px-1.5 py-0.5 border border-blue-500 rounded bg-white dark:bg-slate-950" />
                              <input aria-label="Return IDR" type="number" value={invForm.return_amount_idr} onChange={(e) => setInvForm({ ...invForm, return_amount_idr: Number(e.target.value) })} className="w-20 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                              <button type="button" onClick={() => handleSaveInvoiceReturn(p.id)} className="text-blue-700 dark:text-blue-400 font-semibold">
                                Save
                              </button>
                            </div>
                          ) : p.invoice_number ? (
                            <span>
                              {p.invoice_number} {(p.return_amount_idr ?? 0) > 0 ? `(Ret: ${formatIDR(p.return_amount_idr!, true)})` : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400">Pending Match</span>
                          )}
                        </td>
                        <td className="py-2 text-right space-x-2 whitespace-nowrap">
                          {p.status === 'DRAFT' && (
                            <button type="button" onClick={() => handleApprovePo(p.id)} className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve PR
                            </button>
                          )}
                          {p.status !== 'RECEIVED' && (
                            <button type="button" onClick={() => handleReceivePo(p.id)} className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium">
                              <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" /> Receive GRN
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setInvPoId(p.id);
                              setInvForm({
                                invoice_number: p.invoice_number || `INV-${p.po_number.slice(-4)}`,
                                return_amount_idr: p.return_amount_idr ?? 0,
                                notes: 'Matched to GRN',
                              });
                            }}
                            className="text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Inv/Ret
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {subTab === 'recipes' && (
        <div className="space-y-4">
          <SectionCard title="Yield-Adjusted Recipe BOM Cost by Menu SKU">
            <EChartBox
              option={bomChart}
              height={250}
              darkMode={darkMode}
              ariaLabel="Bar chart of recipe bill of materials cost per menu SKU"
              isEmpty={skuBomEntries.length === 0}
            />
          </SectionCard>

          <SectionCard title="Recipe Bill of Materials, Portion Yield & Theoretical Variance (37_Recipe_BOM)">
            {products.length > 0 && ingredients.length > 0 && (
              <form onSubmit={handleSaveRecipe} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end mb-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="sm:col-span-2">
                  <label htmlFor="bom-sku" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Menu SKU
                  </label>
                  <select id="bom-sku" value={recipeForm.product_id} onChange={(e) => setRecipeForm({ ...recipeForm, product_id: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bom-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ingredient
                  </label>
                  <select id="bom-ing" value={recipeForm.ingredient_id} onChange={(e) => setRecipeForm({ ...recipeForm, ingredient_id: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bom-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Qty / Yield%
                  </label>
                  <div className="flex gap-1">
                    <input id="bom-qty" type="number" step="0.01" min={0.01} value={recipeForm.qty_per_unit} onChange={(e) => setRecipeForm({ ...recipeForm, qty_per_unit: Number(e.target.value) })} className="w-full min-h-[32px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    <input aria-label="Yield %" type="number" min={50} max={100} value={recipeForm.yield_pct} onChange={(e) => setRecipeForm({ ...recipeForm, yield_pct: Number(e.target.value) })} className="w-14 min-h-[32px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                </div>
                <button type="submit" className="min-h-[32px] px-2.5 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                  Save BOM
                </button>
              </form>
            )}
            {recipes.length === 0 ? (
              <EmptyState compact title="No Recipe BOM Lines" description="Restore baseline to view portion BOM yields and costs." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">SKU</th>
                      <th scope="col" className="py-2 text-left">Ingredient</th>
                      <th scope="col" className="py-2 text-right">Qty/Portion</th>
                      <th scope="col" className="py-2 text-right">Yield %</th>
                      <th scope="col" className="py-2 text-right">Theoretical BOM Cost</th>
                      <th scope="col" className="py-2 text-right">Est. Actual w/ Waste</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recipes.map((r) => {
                      const theoretical = r.qty_per_unit * r.unit_cost_idr;
                      const yieldAdj = (r.qty_per_unit / (r.yield_pct / 100)) * r.unit_cost_idr;
                      return (
                        <tr key={r.id}>
                          <td className="py-2 font-medium">{r.sku}</td>
                          <td className="py-2">{r.ingredient_name}</td>
                          <td className="py-2 text-right font-mono">
                            {r.qty_per_unit} {r.unit}
                          </td>
                          <td className="py-2 text-right font-mono">{r.yield_pct}%</td>
                          <td className="py-2 text-right font-mono tabular-nums">{formatIDR(theoretical)}</td>
                          <td className="py-2 text-right font-mono tabular-nums font-medium text-blue-700 dark:text-blue-400">{formatIDR(yieldAdj)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {subTab === 'waste' && (
        <div className="space-y-4">
          <SectionCard title="Record Waste, Shrinkage & Stock Opname Variance (Posts to COGS GL)">
            <form onSubmit={handleWaste} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label htmlFor="waste-outlet" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Outlet
                </label>
                <select id="waste-outlet" value={wasteForm.outlet_id} onChange={(e) => setWasteForm({ ...wasteForm, outlet_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="waste-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ingredient
                </label>
                <select id="waste-ing" value={wasteForm.ingredient_id} onChange={(e) => setWasteForm({ ...wasteForm, ingredient_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="waste-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Movement & Qty
                </label>
                <div className="flex gap-1">
                  <select id="waste-type" value={wasteForm.movement_type} onChange={(e) => setWasteForm({ ...wasteForm, movement_type: e.target.value })} className="w-1/2 min-h-[36px] px-1.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                    <option value="WASTE">WASTE</option>
                    <option value="OPNAME_ADJ">OPNAME_ADJ</option>
                    <option value="TRANSFER">TRANSFER</option>
                  </select>
                  <input aria-label="Qty" type="number" step="0.1" min={0.1} value={wasteForm.qty_abs} onChange={(e) => setWasteForm({ ...wasteForm, qty_abs: Number(e.target.value) })} className="w-1/2 min-h-[36px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
              </div>
              <div>
                <label htmlFor="waste-reason" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Reason & Responsible Staff
                </label>
                <input id="waste-reason" value={wasteForm.notes} onChange={(e) => setWasteForm({ ...wasteForm, notes: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <button type="submit" disabled={outlets.length === 0 || ingredients.length === 0} className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded disabled:opacity-40">
                Post Adjustment
              </button>
            </form>
          </SectionCard>

          <SectionCard title="Inventory Ledger Movements & Waste Audit Log">
            {movements.length === 0 ? (
              <EmptyState compact title="No Stock Movements" description="Issue a GRN, post POS sales, or record waste to see inventory movements." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Ref</th>
                      <th scope="col" className="py-2 text-left">Type</th>
                      <th scope="col" className="py-2 text-left">Outlet</th>
                      <th scope="col" className="py-2 text-left">Ingredient & Notes</th>
                      <th scope="col" className="py-2 text-right">Qty Delta</th>
                      <th scope="col" className="py-2 text-right">Value Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {movements.slice(0, 16).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 font-mono">{m.reference_id}</td>
                        <td className="py-2 font-medium">{m.movement_type}</td>
                        <td className="py-2">{m.outlet_name}</td>
                        <td className="py-2">
                          {m.ingredient_name} <span className="text-[11px] text-slate-500 dark:text-slate-400">· {m.notes}</span>
                        </td>
                        <td className={`py-2 text-right font-mono tabular-nums ${m.qty_delta < 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {m.qty_delta > 0 ? '+' : ''}
                          {formatNum(m.qty_delta, 2)} {m.unit}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(m.total_value_idr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}
