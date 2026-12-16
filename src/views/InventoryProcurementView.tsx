import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { WAREHOUSE_CONTROL_IMAGES } from '../lib/warehouseImages';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { EmptyState, FeedbackBanner, SectionCard, StatusIndicator } from '../components/ui';
import { InventoryOperationsPages } from './inventory/InventoryOperationsPages';
import type { Outlet, WarehouseControlOverview } from '../types/platform';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Layers,
  Package,
  PackageCheck,
  Plus,
  QrCode,
  RefreshCw,
  Scale,
  ShoppingCart,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';

type TowerPageId =
  | 'overview'
  | 'warehouses'
  | 'ledger'
  | 'batches'
  | 'transfers'
  | 'opname'
  | 'reorder'
  | 'waste'
  | 'valuation'
  | 'analytics'
  | 'procurement';

interface LegacyInventoryPayload {
  ingredients: Array<{
    id: number;
    code: string;
    name: string;
    unit: string;
    unit_cost_idr: number;
    current_stock: number;
    reorder_point: number;
    safety_stock: number;
    waste_rate_pct: number;
  }>;
  recipes: Array<{
    id: number;
    product_name: string;
    sku: string;
    ingredient_name: string;
    unit: string;
    qty_per_unit: number;
    yield_pct: number;
    unit_cost_idr: number;
  }>;
  purchaseOrders: Array<{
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
    invoice_number?: string;
    return_amount_idr?: number;
  }>;
  suppliers: Array<{
    id: number;
    code: string;
    name: string;
    category: string;
    lead_time_days: number;
    rating?: number;
    payment_terms_days: number;
  }>;
  products?: Array<{ id: number; sku: string; name: string }>;
}

const TOWER_PAGES: Array<{ id: TowerPageId; label: string; icon: typeof Boxes }> = [
  { id: 'overview', label: '1. Inventory Overview', icon: Boxes },
  { id: 'warehouses', label: '2. Warehouse Mgmt', icon: Warehouse },
  { id: 'ledger', label: '3. Stock Ledger', icon: BookOpen },
  { id: 'batches', label: '4. Batch & Expiry', icon: CalendarClock },
  { id: 'transfers', label: '5. Stock Transfer', icon: ArrowRightLeft },
  { id: 'opname', label: '6. Stock Opname', icon: ClipboardCheck },
  { id: 'reorder', label: '7. Reorder Plan', icon: ShoppingCart },
  { id: 'waste', label: '8. Waste Mgmt', icon: Trash2 },
  { id: 'valuation', label: '9. Valuation & GL', icon: Scale },
  { id: 'analytics', label: '10. Analytics & Tests', icon: BarChart3 },
  { id: 'procurement', label: 'Procurement & BOM', icon: ClipboardList },
];

export function InventoryProcurementView({
  outlets,
  onChanged,
  darkMode = false,
  initialTab,
}: {
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
  initialTab?: TowerPageId;
}) {
  const [activePage, setActivePage] = useState<TowerPageId>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setActivePage(initialTab);
  }, [initialTab]);
  const [selectedWhId, setSelectedWhId] = useState<number | null>(null);
  const [overview, setOverview] = useState<WarehouseControlOverview | null>(null);
  const [legacyData, setLegacyData] = useState<LegacyInventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Page 2: Warehouse & Location forms
  const [whForm, setWhForm] = useState({
    code: '',
    name: '',
    warehouse_type: 'REGIONAL',
    outlet_id: '' as string,
    city: 'Bandung',
    temperature_band: 'Chilled 2–8°C',
    capacity_units: 6000,
    manager_name: 'Hendra Logistik',
  });
  const [locForm, setLocForm] = useState({
    warehouse_id: 1,
    location_code: '',
    zone_type: 'COLD',
    bin_label: 'Rack B2',
    temp_min_c: 2,
    temp_max_c: 6,
  });

  // Page 3: Ledger movement & filters
  const [ledgerFilter, setLedgerFilter] = useState('ALL');
  const [ledgerForm, setLedgerForm] = useState({
    ingredient_id: 1,
    warehouse_id: 1,
    movement_type: 'PURCHASE_RECEIPT' as 'PURCHASE_RECEIPT' | 'STOCK_ADJUSTMENT' | 'RETURN',
    qty_delta: 15,
    unit_cost_idr: 48000,
    reference_doc: 'MAN-ADJ-01',
    notes: 'Manual receipt / adjustment posted via immutable ledger',
  });

  // Page 4: FEFO Simulator & Batch Recall
  const [pickSimForm, setPickSimForm] = useState<{
    ingredient_id: number;
    warehouse_id: string;
    qty_needed: number;
    override_rule: '' | 'FEFO' | 'FIFO';
  }>({
    ingredient_id: 1,
    warehouse_id: '',
    qty_needed: 40,
    override_rule: '',
  });
  const [pickSimResult, setPickSimResult] = useState<{
    picking_rule: string;
    requested_qty: number;
    allocated_qty: number;
    short_qty: number;
    total_cost_idr: number;
    allocations: Array<{
      batch_number: string;
      warehouse_code: string;
      expiration_date: string | null;
      receiving_date: string;
      allocated_qty: number;
      unit_cost_idr: number;
      batch_status: string;
    }>;
  } | null>(null);

  // Page 5: Transfer Form
  const [trfForm, setTrfForm] = useState({
    from_warehouse_id: 1,
    to_warehouse_id: 4,
    ingredient_id: 1,
    requested_qty: 20,
    notes: 'Inter-warehouse branch replenishment',
  });
  const [receiveDraft, setReceiveDraft] = useState<Record<number, number>>({});

  // Procurement & BOM tab state (preserves legacy PR/PO/Supplier/Recipe)
  const [poForm, setPoForm] = useState({ supplier_id: 1, outlet_id: outlets[0]?.id ?? 1, ingredient_id: 1, qty: 80, status: 'DRAFT' });
  const [supForm, setSupForm] = useState({ code: '', name: '', category: 'Protein & Poultry', lead_time_days: 2, payment_terms_days: 14, rating: 4.8 });
  const [ingForm, setIngForm] = useState({
    code: '',
    name: '',
    unit: 'kg',
    unit_cost_idr: 48000,
    current_stock: 80,
    reorder_point: 40,
    safety_stock: 20,
    waste_rate_pct: 2.5,
    item_category: 'INGREDIENT',
  });
  const [recipeForm, setRecipeForm] = useState({ product_id: 1, ingredient_id: 1, qty_per_unit: 0.15, yield_pct: 97 });
  const [invPoId, setInvPoId] = useState<number | null>(null);
  const [invForm, setInvForm] = useState({ invoice_number: 'INV-SUP-2026-01', return_amount_idr: 0, notes: 'Matched vs GRN' });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [whRes, legRes] = await Promise.all([
        apiFetch<WarehouseControlOverview>(`/api/v1/warehouse/overview${selectedWhId ? `?warehouseId=${selectedWhId}` : ''}`),
        apiFetch<LegacyInventoryPayload>('/api/v1/inventory'),
      ]);
      setOverview(whRes);
      setLegacyData(legRes);
      if (whRes.warehouses.length > 0) {
        setLocForm((f) => (whRes.warehouses.some((w) => w.id === f.warehouse_id) ? f : { ...f, warehouse_id: whRes.warehouses[0].id }));
        setLedgerForm((f) => (whRes.warehouses.some((w) => w.id === f.warehouse_id) ? f : { ...f, warehouse_id: whRes.warehouses[0].id }));
        setTrfForm((f) => ({
          ...f,
          from_warehouse_id: whRes.warehouses.some((w) => w.id === f.from_warehouse_id) ? f.from_warehouse_id : whRes.warehouses[0].id,
          to_warehouse_id:
            whRes.warehouses.some((w) => w.id === f.to_warehouse_id)
              ? f.to_warehouse_id
              : whRes.warehouses[Math.min(3, whRes.warehouses.length - 1)].id,
        }));
      }
      if (whRes.ingredients.length > 0) {
        setPickSimForm((f) => (whRes.ingredients.some((i) => i.id === f.ingredient_id) ? f : { ...f, ingredient_id: whRes.ingredients[0].id }));
        setLedgerForm((f) => (whRes.ingredients.some((i) => i.id === f.ingredient_id) ? f : { ...f, ingredient_id: whRes.ingredients[0].id }));
        setTrfForm((f) => (whRes.ingredients.some((i) => i.id === f.ingredient_id) ? f : { ...f, ingredient_id: whRes.ingredients[0].id }));
      }
      if (legRes.products && legRes.products.length > 0) {
        setRecipeForm((rf) => ({ ...rf, product_id: legRes.products![0].id }));
      }
      if (legRes.suppliers.length > 0) {
        setPoForm((pf) => (legRes.suppliers.some((s) => s.id === pf.supplier_id) ? pf : { ...pf, supplier_id: legRes.suppliers[0].id }));
      }
      if (outlets.length > 0) {
        setPoForm((pf) => (outlets.some((o) => o.id === pf.outlet_id) ? pf : { ...pf, outlet_id: outlets[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Inventory & Warehouse Control Tower');
    } finally {
      setLoading(false);
    }
  }, [selectedWhId, outlets]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const refreshAndNotifyParent = async () => {
    await loadAll();
    onChanged();
  };

  // Action handlers
  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!whForm.name.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/v1/warehouse/warehouses', {
        method: 'POST',
        body: JSON.stringify({
          ...whForm,
          outlet_id: whForm.outlet_id ? Number(whForm.outlet_id) : null,
        }),
      });
      setWhForm({ ...whForm, code: '', name: '' });
      await refreshAndNotifyParent();
      setNotice('Warehouse created with default receiving bin.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create warehouse');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locForm.location_code.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/v1/warehouse/locations', { method: 'POST', body: JSON.stringify(locForm) });
      setLocForm({ ...locForm, location_code: '' });
      await loadAll();
      setNotice('Storage zone/bin registered.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add storage location');
    } finally {
      setBusy(false);
    }
  };

  const handlePostLedgerMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/warehouse/ledger/movements', {
        method: 'POST',
        body: JSON.stringify({
          ...ledgerForm,
          strict_warehouse: true,
        }),
      });
      await refreshAndNotifyParent();
      setNotice('Immutable ledger entry posted & warehouse balance updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ledger transaction rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleRunPickSimulator = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<NonNullable<typeof pickSimResult>>('/api/v1/warehouse/batches/simulate-pick', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: pickSimForm.ingredient_id,
          warehouse_id: pickSimForm.warehouse_id ? Number(pickSimForm.warehouse_id) : null,
          qty_needed: pickSimForm.qty_needed,
          override_rule: pickSimForm.override_rule || undefined,
        }),
      });
      setPickSimResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pick simulation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleExpirySweep = async () => {
    setBusy(true);
    try {
      const r = await apiFetch<{ newlyExpired: number; newlyExpiringSoon: number }>('/api/v1/warehouse/batches/expiry-sweep', { method: 'POST' });
      await loadAll();
      setNotice(`Expiry guard sweep finished: ${r.newlyExpired} expired quarantined, ${r.newlyExpiringSoon} expiring soon flagged.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Expiry sweep failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchStatus = async (batchId: number, status: 'ACTIVE' | 'QUARANTINED' | 'RECALLED') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/warehouse/batches/${batchId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, reason: `Manual ${status} status transition from Batch Control` }),
      });
      await loadAll();
      setNotice(`Batch #${batchId} marked ${status} and excluded from picking.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update batch status');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/warehouse/transfers', {
        method: 'POST',
        body: JSON.stringify({
          from_warehouse_id: trfForm.from_warehouse_id,
          to_warehouse_id: trfForm.to_warehouse_id,
          items: [{ ingredient_id: trfForm.ingredient_id, requested_qty: trfForm.requested_qty }],
          notes: trfForm.notes,
        }),
      });
      await loadAll();
      setNotice('Inter-warehouse stock transfer requested.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer creation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleTransferAction = async (
    trf: WarehouseControlOverview['transfers'][number],
    action: 'APPROVE' | 'DISPATCH' | 'RECEIVE' | 'CANCEL'
  ) => {
    setBusy(true);
    try {
      const receivedItems =
        action === 'RECEIVE'
          ? trf.items.map((it) => ({
              item_id: it.id,
              received_qty: receiveDraft[it.id] !== undefined ? receiveDraft[it.id] : it.dispatched_qty || it.requested_qty,
            }))
          : undefined;
      await apiFetch(`/api/v1/warehouse/transfers/${trf.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action, received_items: receivedItems }),
      });
      await refreshAndNotifyParent();
      setNotice(`Transfer ${trf.transfer_number} -> ${action} completed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer transition failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Loading RasaOps inventory and multi-warehouse controls...
      </div>
    );
  }

  if (!overview || overview.warehouses.length === 0) {
    return (
      <div className="space-y-4">
        {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
        <EmptyState
          icon={<Warehouse className="w-8 h-8" />}
          title="No Warehouses or Inventory Seeded"
          description="Restore the baseline business dataset in Synthetic Data Lab or register a new warehouse to initialize multi-warehouse stock tracking."
        />
      </div>
    );
  }

  const { kpis } = overview;

  return (
    <div className="space-y-5">
      {/* Control Tower Hero Banner (Single-Depth Crisp Surface) */}
      <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
        <img
          src={WAREHOUSE_CONTROL_IMAGES.banner}
          alt="Multi-warehouse logistics & cold storage control tower"
          referrerPolicy="no-referrer"
          className="w-full h-32 sm:h-36 object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-slate-950/60 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-blue-300">
              Module 05 · RasaOps Advanced Inventory & Multi-Warehouse Control Tower
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white mt-0.5">
              Inventory Control Tower
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Real-time batch FEFO traceability, immutable ledger, multi-warehouse transfers, opname & GL 1201 reconciliation
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by warehouse"
              value={selectedWhId ?? ''}
              onChange={(e) => setSelectedWhId(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[36px] px-2.5 text-xs font-medium rounded-md border border-slate-700 bg-slate-900/90 text-white"
            >
              <option value="">All Warehouses ({overview.warehouses.length})</option>
              {overview.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} · {w.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadAll()}
              className="min-h-[36px] px-3 text-xs font-medium rounded-md border border-slate-600 bg-slate-900/90 text-slate-100 hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* 10-Page Navigation Strip + Procurement Compatibility */}
      <div
        role="tablist"
        aria-label="Inventory Control Tower pages"
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {TOWER_PAGES.map((tp) => {
          const Icon = tp.icon;
          const active = activePage === tp.id;
          return (
            <button
              key={tp.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActivePage(tp.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tp.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* PAGE 1: INVENTORY OVERVIEW (CONTROL TOWER)                            */}
      {/* ===================================================================== */}
      {activePage === 'overview' && (
        <div className="space-y-5">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Inventory Value</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {formatIDR(kpis.totalInventoryValueIdr)}
              </div>
              <div className="mt-1 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                {kpis.totalSkus} SKUs · {kpis.totalWarehouses} Warehouses
              </div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Low Stock Items</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                {kpis.lowStockCount} Items
              </div>
              <div className="mt-1 text-[11px] text-slate-500">At or below Reorder Point</div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Out of Stock</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-red-700 dark:text-red-400">
                {kpis.outOfStockCount} Items
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Zero non-expired stock</div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Expiring / Expired</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {kpis.expiringSoonCount} / {kpis.expiredCount} Batches
              </div>
              <div className="mt-1 text-[11px] text-slate-500">FEFO alerts & quarantined</div>
            </div>
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-xs text-slate-500 dark:text-slate-400">Approved Waste Value</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {formatIDR(kpis.wasteValueIdr)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Posted to GL 5103/1201</div>
            </div>
          </div>

          {/* Row 2: Donut Category Chart, Turnover Trend, Real-Time Stock Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4">
              <SectionCard title="Inventory Value by Classification">
                <EChartBox
                  height={230}
                  darkMode={darkMode}
                  isEmpty={overview.valueByCategory.every((c) => c.value_idr === 0)}
                  option={{
                    tooltip: { trigger: 'item' },
                    legend: { bottom: 0, textStyle: { fontSize: 10 } },
                    series: [
                      {
                        type: 'pie',
                        radius: ['46%', '72%'],
                        center: ['50%', '43%'],
                        label: { show: false },
                        data: overview.valueByCategory.map((c) => ({ name: c.label, value: c.value_idr })),
                      },
                    ],
                  }}
                />
              </SectionCard>
            </div>

            <div className="lg:col-span-4">
              <SectionCard
                title="Inventory Turnover Ratio"
                subtitle={`${kpis.annualTurnoverRatio}x annualized stock velocity`}
              >
                <EChartBox
                  height={230}
                  darkMode={darkMode}
                  option={{
                    tooltip: { trigger: 'axis' },
                    grid: { left: 36, right: 16, top: 20, bottom: 26 },
                    xAxis: { type: 'category', data: overview.turnoverTrend.map((t) => t.month) },
                    yAxis: { type: 'value' },
                    series: [
                      {
                        name: 'Turnover (x)',
                        type: 'line',
                        smooth: true,
                        data: overview.turnoverTrend.map((t) => t.ratio),
                        itemStyle: { color: '#1d4ed8' },
                        areaStyle: { color: 'rgba(29,78,216,0.10)' },
                      },
                    ],
                  }}
                />
              </SectionCard>
            </div>

            <div className="lg:col-span-4">
              <SectionCard
                title="Stock Alerts"
                headerRight={
                  <button
                    type="button"
                    onClick={() => setActivePage('batches')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    View All <ArrowRight className="w-3 h-3" />
                  </button>
                }
              >
                <div className="space-y-2.5">
                  {overview.alerts.length === 0 ? (
                    <StatusIndicator kind="success" label="All warehouses & batches within safe thresholds" />
                  ) : (
                    overview.alerts.slice(0, 4).map((al, i) => (
                      <div key={i} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertTriangle
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              al.severity === 'CRITICAL' ? 'text-red-600' : 'text-amber-600'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{al.title}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{al.subtitle}</div>
                          </div>
                        </div>
                        <StatusIndicator
                          kind={al.severity === 'CRITICAL' ? 'danger' : 'warning'}
                          label={al.badge}
                          className="shrink-0"
                        />
                      </div>
                    ))
                  )}
                </div>
              </SectionCard>
            </div>
          </div>

          {/* Row 3: Warehouse Overview, Batch Expiry Preview, Reorder Preview & Mobile Scanner Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4">
              <SectionCard
                title="Warehouse Overview"
                headerRight={
                  <button
                    type="button"
                    onClick={() => setActivePage('warehouses')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    View Details <ArrowRight className="w-3 h-3" />
                  </button>
                }
              >
                <div className="space-y-3">
                  {overview.warehouses.map((w) => {
                    const pct = Math.min(100, Math.round((w.total_units / Math.max(1, w.capacity_units)) * 100));
                    return (
                      <div key={w.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{w.name}</span>
                          <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">{formatIDR(w.total_value_idr, true)}</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.max(8, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SectionCard>
            </div>

            <div className="lg:col-span-4">
              <SectionCard
                title="Batch & Expiry Tracker (FEFO)"
                headerRight={
                  <button
                    type="button"
                    onClick={() => setActivePage('batches')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    View All <ArrowRight className="w-3 h-3" />
                  </button>
                }
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th scope="col" className="py-1.5 text-left">Batch No.</th>
                        <th scope="col" className="py-1.5 text-left">Product</th>
                        <th scope="col" className="py-1.5 text-left">Expiry</th>
                        <th scope="col" className="py-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {overview.batches.slice(0, 5).map((b) => (
                        <tr key={b.id}>
                          <td className="py-1.5 font-mono text-[11px]">{b.batch_number}</td>
                          <td className="py-1.5 truncate max-w-[110px]">{b.ingredient_name}</td>
                          <td className="py-1.5 font-mono text-[11px]">{b.expiration_date}</td>
                          <td className="py-1.5 text-right">
                            <StatusIndicator
                              kind={
                                b.batch_status === 'EXPIRED' || b.batch_status === 'RECALLED'
                                  ? 'danger'
                                  : b.batch_status === 'EXPIRING_SOON' || b.batch_status === 'QUARANTINED'
                                    ? 'warning'
                                    : 'success'
                              }
                              label={b.batch_status}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <SectionCard
                title="Reorder Planning"
                headerRight={
                  <button
                    type="button"
                    onClick={() => setActivePage('reorder')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    View Plan <ArrowRight className="w-3 h-3" />
                  </button>
                }
              >
                <div className="space-y-2">
                  {overview.reorders.slice(0, 3).map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white">{r.ingredient_name}</div>
                        <div className="text-[11px] text-slate-500">DOI: {r.days_of_inventory}d · ETA {r.eta_date}</div>
                      </div>
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {r.suggested_reorder_qty > 0 ? `+${r.suggested_reorder_qty} ${r.unit}` : 'Healthy'}
                      </span>
                    </div>
                  ))}
                </div>
              </SectionCard>

              {/* Mobile Barcode Stock Counting Quick Card */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3">
                <img
                  src={WAREHOUSE_CONTROL_IMAGES.barcodeScan}
                  alt="Barcode Stock Count"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-md object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Stock Counting with Barcode</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Mobile QR/Barcode opname & instant variance approval.
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage('opname')}
                    className="mt-2 px-2.5 py-1 text-[11px] font-medium bg-blue-700 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1"
                  >
                    <QrCode className="w-3 h-3" /> Open Opname Scanner
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* End-to-End Inventory Management Flow Diagram (Interactive Navigation) */}
          <SectionCard title="End-to-End Inventory Management Flow" subtitle="Click any operational stage to inspect or execute transactions.">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {[
                { step: '1. Purchase Receipt', sub: 'GRN -> Batch & 1201', target: 'procurement' as TowerPageId },
                { step: '2. Batch & Expiry', sub: 'FEFO & Quarantine', target: 'batches' as TowerPageId },
                { step: '3. POS/KDS Usage', sub: 'BOM No Double-Count', target: 'ledger' as TowerPageId },
                { step: '4. Stock Transfer', sub: 'Hub -> Outlet Transit', target: 'transfers' as TowerPageId },
                { step: '5. Stock Opname', sub: 'Barcode Blind Count', target: 'opname' as TowerPageId },
                { step: '6. Waste Control', sub: 'Reason & GL 5103', target: 'waste' as TowerPageId },
                { step: '7. Valuation & BI', sub: 'FIFO/WAC & Variance', target: 'analytics' as TowerPageId },
              ].map((node) => (
                <button
                  key={node.step}
                  type="button"
                  onClick={() => setActivePage(node.target)}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{node.step}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{node.sub}</div>
                </button>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGE 2: WAREHOUSE & STORAGE LOCATION MANAGEMENT                       */}
      {/* ===================================================================== */}
      {activePage === 'warehouses' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <SectionCard title="Register New Warehouse (Central, Regional, Outlet, Cold, Dry, Packaging)">
              <form onSubmit={handleCreateWarehouse} className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="wh-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Warehouse Name
                  </label>
                  <input
                    id="wh-name"
                    required
                    placeholder="e.g. Bandung Regional Hub"
                    value={whForm.name}
                    onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="wh-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Warehouse Type
                  </label>
                  <select
                    id="wh-type"
                    value={whForm.warehouse_type}
                    onChange={(e) => setWhForm({ ...whForm, warehouse_type: e.target.value })}
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="CENTRAL">CENTRAL</option>
                    <option value="REGIONAL">REGIONAL</option>
                    <option value="OUTLET">OUTLET</option>
                    <option value="KITCHEN_STORAGE">KITCHEN_STORAGE</option>
                    <option value="COLD_STORAGE">COLD_STORAGE</option>
                    <option value="DRY_STORAGE">DRY_STORAGE</option>
                    <option value="PACKAGING_STORAGE">PACKAGING_STORAGE</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wh-temp" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Temperature Band
                  </label>
                  <input
                    id="wh-temp"
                    value={whForm.temperature_band}
                    onChange={(e) => setWhForm({ ...whForm, temperature_band: e.target.value })}
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    aria-label="City"
                    value={whForm.city}
                    onChange={(e) => setWhForm({ ...whForm, city: e.target.value })}
                    className="flex-1 min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[36px] px-3.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded"
                  >
                    Add Warehouse
                  </button>
                </div>
              </form>
            </SectionCard>

            <SectionCard title="Add Temperature-Controlled Storage Bin / Zone">
              <form onSubmit={handleCreateLocation} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                <div className="sm:col-span-2">
                  <label htmlFor="loc-wh" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Parent Warehouse
                  </label>
                  <select
                    id="loc-wh"
                    value={locForm.warehouse_id}
                    onChange={(e) => setLocForm({ ...locForm, warehouse_id: Number(e.target.value) })}
                    className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {overview.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="loc-code" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bin Code
                  </label>
                  <input
                    id="loc-code"
                    required
                    placeholder="CHILL-02"
                    value={locForm.location_code}
                    onChange={(e) => setLocForm({ ...locForm, location_code: e.target.value })}
                    className="w-full min-h-[36px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <button type="submit" disabled={busy} className="min-h-[36px] px-3 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded">
                  Add Bin
                </button>
              </form>
            </SectionCard>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {overview.warehouses.map((w) => (
              <div key={w.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] text-blue-700 dark:text-blue-400 font-semibold">
                      {w.code} · {w.warehouse_type}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{w.name}</div>
                  </div>
                  <StatusIndicator kind={w.alert_batches > 0 ? 'warning' : 'success'} label={w.alert_batches > 0 ? `${w.alert_batches} Alerts` : 'Healthy'} />
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {w.city} · {w.temperature_band} · Mgr: {w.manager_name}
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs font-mono">
                  <span>{formatNum(w.total_units, 1)} units</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatIDR(w.total_value_idr)}</span>
                </div>
              </div>
            ))}
          </div>

          <SectionCard title="Configured Storage Zones & Temperature Bins">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Bin Code</th>
                    <th scope="col" className="py-2 text-left">Warehouse</th>
                    <th scope="col" className="py-2 text-left">Zone Type</th>
                    <th scope="col" className="py-2 text-left">Label</th>
                    <th scope="col" className="py-2 text-right">Temp Range</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.locations.map((loc) => (
                    <tr key={loc.id}>
                      <td className="py-2 font-mono font-semibold">{loc.location_code}</td>
                      <td className="py-2">{loc.warehouse_name}</td>
                      <td className="py-2 font-mono">{loc.zone_type}</td>
                      <td className="py-2">{loc.bin_label}</td>
                      <td className="py-2 text-right font-mono">{loc.temp_min_c}°C to {loc.temp_max_c}°C</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGE 3: IMMUTABLE TRANSACTION-BASED INVENTORY LEDGER                  */}
      {/* ===================================================================== */}
      {activePage === 'ledger' && (
        <div className="space-y-5">
          <SectionCard
            title="Post Immutable Inventory Ledger Transaction"
            subtitle="Direct manual balance updates are blocked. All stock changes require a ledger movement with batch & user audit trail."
          >
            <form onSubmit={handlePostLedgerMovement} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
              <div>
                <label htmlFor="led-wh" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Warehouse
                </label>
                <select
                  id="led-wh"
                  value={ledgerForm.warehouse_id}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, warehouse_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {overview.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="led-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ingredient
                </label>
                <select
                  id="led-ing"
                  value={ledgerForm.ingredient_id}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, ingredient_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {overview.ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="led-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Movement Type
                </label>
                <select
                  id="led-type"
                  value={ledgerForm.movement_type}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, movement_type: e.target.value as typeof ledgerForm.movement_type })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="PURCHASE_RECEIPT">PURCHASE_RECEIPT (+)</option>
                  <option value="STOCK_ADJUSTMENT">STOCK_ADJUSTMENT (+/-)</option>
                  <option value="RETURN">RETURN (+)</option>
                </select>
              </div>
              <div>
                <label htmlFor="led-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Qty Delta
                </label>
                <input
                  id="led-qty"
                  type="number"
                  step="0.5"
                  value={ledgerForm.qty_delta}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, qty_delta: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="led-ref" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ref Document
                </label>
                <input
                  id="led-ref"
                  value={ledgerForm.reference_doc}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, reference_doc: e.target.value })}
                  className="w-full min-h-[36px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button type="submit" disabled={busy} className="min-h-[36px] px-3 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                Post to Ledger
              </button>
            </form>
          </SectionCard>

          <DataTable
            rows={ledgerFilter === 'ALL' ? overview.ledger : overview.ledger.filter((l) => l.movement_type === ledgerFilter)}
            rowKey={(r) => r.id}
            pageSize={12}
            searchPlaceholder="Search tx code, ref doc, batch, or SKU..."
            searchFilter={(r, q) =>
              r.tx_code.toLowerCase().includes(q) ||
              r.reference_doc.toLowerCase().includes(q) ||
              r.ingredient_name.toLowerCase().includes(q) ||
              (r.batch_number || '').toLowerCase().includes(q)
            }
            toolbarRight={
              <select
                aria-label="Filter movement type"
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value)}
                className="min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                <option value="ALL">All Movement Types</option>
                <option value="PURCHASE_RECEIPT">PURCHASE_RECEIPT</option>
                <option value="SALES_CONSUMPTION">SALES_CONSUMPTION</option>
                <option value="PRODUCTION_CONSUMPTION">PRODUCTION_CONSUMPTION</option>
                <option value="STOCK_TRANSFER">STOCK_TRANSFER</option>
                <option value="STOCK_COUNT">STOCK_COUNT</option>
                <option value="STOCK_ADJUSTMENT">STOCK_ADJUSTMENT</option>
                <option value="WASTE">WASTE</option>
                <option value="RETURN">RETURN</option>
              </select>
            }
            columns={[
              { key: 'tx', header: 'Tx / Ref', render: (r) => <div className="font-mono text-xs"><div className="font-semibold">{r.tx_code}</div><div className="text-[11px] text-slate-500">{r.reference_doc}</div></div> },
              { key: 'type', header: 'Movement Type', render: (r) => <span className="font-mono text-xs font-semibold">{r.movement_type}</span> },
              { key: 'wh', header: 'Warehouse & Batch', render: (r) => <div><div className="font-medium">{r.warehouse_name}</div><div className="text-[11px] font-mono text-slate-500">{r.batch_number || 'Direct'}</div></div> },
              { key: 'ing', header: 'Ingredient', render: (r) => <div className="font-medium">{r.ingredient_code} · {r.ingredient_name}</div> },
              {
                key: 'qty',
                header: 'Qty Delta',
                align: 'right',
                render: (r) => (
                  <span className={`font-mono tabular-nums font-semibold ${r.qty_delta < 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {r.qty_delta > 0 ? '+' : ''}
                    {formatNum(r.qty_delta, 2)} {r.unit}
                  </span>
                ),
              },
              { key: 'bal', header: 'Bal After', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatNum(r.balance_after_qty, 2)}</span> },
              { key: 'val', header: 'Total Cost', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.total_cost_idr)}</span> },
              { key: 'user', header: 'Actor', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.responsible_user}</span> },
            ]}
          />

          <SectionCard title="Configured Unit Conversions (Automated UOM Scaling)">
            <div className="flex flex-wrap gap-2">
              {overview.conversions.slice(0, 12).map((c) => (
                <div key={c.id} className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono">
                  {c.ingredient_code || 'GLOBAL'}: 1 {c.from_unit} = {c.factor} {c.to_unit}
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGE 4: BATCH & EXPIRY MANAGEMENT (FEFO / QUARANTINE / RECALL)        */}
      {/* ===================================================================== */}
      {activePage === 'batches' && (
        <div className="space-y-5">
          <SectionCard
            title="FEFO / FIFO Picking Simulator & Automatic Expiry Quarantine Sweep"
            subtitle="Perishable ingredients default to FEFO (First Expired, First Out); expired, quarantined, and recalled batches are strictly blocked from picking."
            headerRight={
              <button
                type="button"
                disabled={busy}
                onClick={handleExpirySweep}
                className="min-h-[34px] px-3 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded"
              >
                Run Expiry Quarantine Sweep
              </button>
            }
          >
            <form onSubmit={handleRunPickSimulator} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
              <div>
                <label htmlFor="sim-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ingredient
                </label>
                <select
                  id="sim-ing"
                  value={pickSimForm.ingredient_id}
                  onChange={(e) => setPickSimForm({ ...pickSimForm, ingredient_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {overview.ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sim-wh" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Warehouse Scope
                </label>
                <select
                  id="sim-wh"
                  value={pickSimForm.warehouse_id}
                  onChange={(e) => setPickSimForm({ ...pickSimForm, warehouse_id: e.target.value })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="">All Warehouses</option>
                  {overview.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sim-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Pick Qty Needed
                </label>
                <input
                  id="sim-qty"
                  type="number"
                  min={1}
                  value={pickSimForm.qty_needed}
                  onChange={(e) => setPickSimForm({ ...pickSimForm, qty_needed: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="sim-rule" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Rule Override
                </label>
                <select
                  id="sim-rule"
                  value={pickSimForm.override_rule}
                  onChange={(e) => setPickSimForm({ ...pickSimForm, override_rule: e.target.value as '' | 'FEFO' | 'FIFO' })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="">Auto (FEFO Perishable)</option>
                  <option value="FEFO">Force FEFO</option>
                  <option value="FIFO">Force FIFO</option>
                </select>
              </div>
              <button type="submit" disabled={busy} className="min-h-[36px] px-3 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                Simulate Picking
              </button>
            </form>

            {pickSimResult && (
              <div className="mt-4 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">
                    Recommended Sequence ({pickSimResult.picking_rule}): {pickSimResult.allocated_qty} allocated / {pickSimResult.short_qty} short
                  </span>
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                    Total Pick Value: {formatIDR(pickSimResult.total_cost_idr)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {pickSimResult.allocations.map((a, idx) => (
                    <div key={idx} className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        #{idx + 1} · {a.batch_number} ({a.warehouse_code})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Exp: {a.expiration_date || 'N/A'} · Pick: {a.allocated_qty} @ {formatIDR(a.unit_cost_idr)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SectionCard>

          <DataTable
            rows={overview.batches}
            rowKey={(r) => r.id}
            pageSize={12}
            searchPlaceholder="Search batch number, supplier lot, or ingredient..."
            searchFilter={(r, q) =>
              r.batch_number.toLowerCase().includes(q) ||
              r.ingredient_name.toLowerCase().includes(q) ||
              r.supplier_batch.toLowerCase().includes(q)
            }
            columns={[
              {
                key: 'batch',
                header: 'Batch / Supplier Lot',
                render: (r) => (
                  <div>
                    <div className="font-mono font-semibold">{r.batch_number}</div>
                    <div className="text-[11px] font-mono text-slate-500">{r.supplier_batch || r.po_number}</div>
                  </div>
                ),
              },
              {
                key: 'item',
                header: 'Ingredient & Location',
                render: (r) => (
                  <div>
                    <div className="font-medium">{r.ingredient_code} · {r.ingredient_name}</div>
                    <div className="text-[11px] text-slate-500">{r.warehouse_name} ({r.location_code || 'Main'})</div>
                  </div>
                ),
              },
              {
                key: 'dates',
                header: 'Recv -> Expiry',
                render: (r) => (
                  <div className="font-mono text-xs">
                    <div>Recv: {r.receiving_date}</div>
                    <div className={r.batch_status === 'EXPIRED' ? 'text-red-600 font-semibold' : ''}>Exp: {r.expiration_date || '—'}</div>
                  </div>
                ),
              },
              {
                key: 'qty',
                header: 'Available',
                align: 'right',
                sortValue: (r) => r.qty_available,
                render: (r) => (
                  <span className="font-mono tabular-nums font-semibold">
                    {formatNum(r.qty_available, 2)} {r.unit}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Status & Rule',
                render: (r) => (
                  <div>
                    <StatusIndicator
                      kind={
                        r.batch_status === 'EXPIRED' || r.batch_status === 'RECALLED'
                          ? 'danger'
                          : r.batch_status === 'EXPIRING_SOON' || r.batch_status === 'QUARANTINED'
                            ? 'warning'
                            : 'success'
                      }
                      label={r.batch_status}
                    />
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">{r.picking_rule}</div>
                  </div>
                ),
              },
              {
                key: 'act',
                header: 'Traceability Action',
                align: 'right',
                render: (r) => (
                  <div className="flex justify-end gap-1">
                    {r.batch_status !== 'QUARANTINED' && r.batch_status !== 'RECALLED' && (
                      <button
                        type="button"
                        onClick={() => handleBatchStatus(r.id, 'QUARANTINED')}
                        className="px-2 py-1 text-[11px] border border-amber-500 text-amber-700 dark:text-amber-400 rounded"
                      >
                        Quarantine
                      </button>
                    )}
                    {r.batch_status !== 'RECALLED' && (
                      <button
                        type="button"
                        onClick={() => handleBatchStatus(r.id, 'RECALLED')}
                        className="px-2 py-1 text-[11px] border border-red-500 text-red-700 dark:text-red-400 rounded"
                      >
                        Recall
                      </button>
                    )}
                    {(r.batch_status === 'QUARANTINED' || r.batch_status === 'RECALLED') && (
                      <button
                        type="button"
                        onClick={() => handleBatchStatus(r.id, 'ACTIVE')}
                        className="px-2 py-1 text-[11px] border border-emerald-600 text-emerald-700 dark:text-emerald-400 rounded"
                      >
                        Release
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGE 5: INTER-WAREHOUSE STOCK TRANSFERS                               */}
      {/* ===================================================================== */}
      {activePage === 'transfers' && (
        <div className="space-y-5">
          <SectionCard title="Request Inter-Warehouse Stock Transfer (REQUESTED → APPROVED → IN_TRANSIT → RECEIVED)">
            <form onSubmit={handleCreateTransfer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
              <div>
                <label htmlFor="trf-from" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Warehouse
                </label>
                <select
                  id="trf-from"
                  value={trfForm.from_warehouse_id}
                  onChange={(e) => setTrfForm({ ...trfForm, from_warehouse_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {overview.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trf-to" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Destination Warehouse
                </label>
                <select
                  id="trf-to"
                  value={trfForm.to_warehouse_id}
                  onChange={(e) => setTrfForm({ ...trfForm, to_warehouse_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {overview.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trf-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ingredient
                </label>
                <select
                  id="trf-ing"
                  value={trfForm.ingredient_id}
                  onChange={(e) => setTrfForm({ ...trfForm, ingredient_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {overview.ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="trf-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Requested Qty
                </label>
                <input
                  id="trf-qty"
                  type="number"
                  min={1}
                  step="0.5"
                  value={trfForm.requested_qty}
                  onChange={(e) => setTrfForm({ ...trfForm, requested_qty: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button type="submit" disabled={busy} className="min-h-[36px] px-3 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                Request Transfer
              </button>
            </form>
          </SectionCard>

          <div className="space-y-3">
            {overview.transfers.map((trf) => (
              <div key={trf.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {trf.transfer_number} · {trf.from_code} → {trf.to_code}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {trf.from_name} to {trf.to_name} · {trf.notes}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusIndicator
                      kind={
                        trf.status === 'RECEIVED'
                          ? 'success'
                          : trf.status === 'DISCREPANCY' || trf.status === 'CANCELLED'
                            ? 'danger'
                            : 'info'
                      }
                      label={trf.status}
                    />
                    {trf.status === 'REQUESTED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransferAction(trf, 'APPROVE')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-blue-700 text-white rounded"
                      >
                        Approve
                      </button>
                    )}
                    {['REQUESTED', 'APPROVED'].includes(trf.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransferAction(trf, 'DISPATCH')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-amber-600 text-white rounded"
                      >
                        Dispatch Stock
                      </button>
                    )}
                    {trf.status === 'IN_TRANSIT' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransferAction(trf, 'RECEIVE')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded"
                      >
                        Confirm Receipt
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th scope="col" className="py-1.5 text-left">Ingredient</th>
                        <th scope="col" className="py-1.5 text-right">Requested</th>
                        <th scope="col" className="py-1.5 text-right">Dispatched</th>
                        <th scope="col" className="py-1.5 text-right">Received Qty</th>
                        <th scope="col" className="py-1.5 text-right">Discrepancy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {trf.items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-1.5 font-medium">
                            {it.ingredient_code} · {it.ingredient_name}
                          </td>
                          <td className="py-1.5 text-right font-mono">
                            {it.requested_qty} {it.unit}
                          </td>
                          <td className="py-1.5 text-right font-mono">
                            {it.dispatched_qty} {it.unit}
                          </td>
                          <td className="py-1.5 text-right font-mono">
                            {trf.status === 'IN_TRANSIT' ? (
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                aria-label={`Received qty for ${it.ingredient_name}`}
                                value={receiveDraft[it.id] ?? it.dispatched_qty}
                                onChange={(e) => setReceiveDraft({ ...receiveDraft, [it.id]: Number(e.target.value) })}
                                className="w-20 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950"
                              />
                            ) : (
                              `${it.received_qty} ${it.unit}`
                            )}
                          </td>
                          <td className={`py-1.5 text-right font-mono ${it.discrepancy_qty > 0 ? 'text-red-700 font-semibold' : ''}`}>
                            {it.discrepancy_qty} {it.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PAGES 6–10: OPNAME, REORDER, WASTE, VALUATION, ANALYTICS & TESTS      */}
      {/* ===================================================================== */}
      {(activePage === 'opname' ||
        activePage === 'reorder' ||
        activePage === 'waste' ||
        activePage === 'valuation' ||
        activePage === 'analytics') && (
        <InventoryOperationsPages
          page={activePage}
          data={overview}
          darkMode={darkMode}
          onRefresh={refreshAndNotifyParent}
          onNotify={(m) => setNotice(m)}
          onError={(m) => setError(m)}
          onJumpToProcurement={() => setActivePage('procurement')}
        />
      )}

      {/* ===================================================================== */}
      {/* PROCUREMENT, SUPPLIERS, GRN & RECIPE BOM (BACKWARD COMPATIBLE)        */}
      {/* ===================================================================== */}
      {activePage === 'procurement' && legacyData && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Register New Kitchen / Packaging SKU">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    await apiFetch('/api/v1/inventory/ingredients', { method: 'POST', body: JSON.stringify(ingForm) });
                    setIngForm({ ...ingForm, code: '', name: '' });
                    await refreshAndNotifyParent();
                    setNotice('SKU registered and opening receipt posted to Central Warehouse ledger.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to create SKU');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end"
              >
                <div className="col-span-2">
                  <label htmlFor="sku-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Item Name
                  </label>
                  <input
                    id="sku-name"
                    required
                    value={ingForm.name}
                    onChange={(e) => setIngForm({ ...ingForm, name: e.target.value })}
                    placeholder="e.g. Boneless Chicken Thigh"
                    className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="sku-cat" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Classification
                  </label>
                  <select
                    id="sku-cat"
                    value={ingForm.item_category}
                    onChange={(e) => setIngForm({ ...ingForm, item_category: e.target.value })}
                    className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="RAW_MATERIAL">RAW_MATERIAL</option>
                    <option value="INGREDIENT">INGREDIENT</option>
                    <option value="PACKAGING">PACKAGING</option>
                    <option value="SEMI_FINISHED">SEMI_FINISHED</option>
                    <option value="FINISHED_GOOD">FINISHED_GOOD</option>
                  </select>
                </div>
                <button type="submit" disabled={busy} className="min-h-[34px] px-3 text-xs font-medium bg-blue-700 text-white rounded">
                  Add SKU
                </button>
              </form>
            </SectionCard>

            <SectionCard title="Create Purchase Requisition (PR) or Purchase Order (PO)">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    await apiFetch('/api/v1/procurement/purchase-orders', { method: 'POST', body: JSON.stringify(poForm) });
                    await loadAll();
                    setNotice('PR / PO created cleanly.');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to create PO');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end"
              >
                <div>
                  <label htmlFor="pr-sup" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Supplier
                  </label>
                  <select
                    id="pr-sup"
                    value={poForm.supplier_id}
                    onChange={(e) => setPoForm({ ...poForm, supplier_id: Number(e.target.value) })}
                    className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {legacyData.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pr-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ingredient
                  </label>
                  <select
                    id="pr-ing"
                    value={poForm.ingredient_id}
                    onChange={(e) => setPoForm({ ...poForm, ingredient_id: Number(e.target.value) })}
                    className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {legacyData.ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pr-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Qty & Stage
                  </label>
                  <div className="flex gap-1">
                    <input
                      id="pr-qty"
                      type="number"
                      min={1}
                      value={poForm.qty}
                      onChange={(e) => setPoForm({ ...poForm, qty: Number(e.target.value) })}
                      className="w-1/2 min-h-[34px] px-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    />
                    <select
                      aria-label="Stage"
                      value={poForm.status}
                      onChange={(e) => setPoForm({ ...poForm, status: e.target.value })}
                      className="w-1/2 min-h-[34px] px-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="DRAFT">PR</option>
                      <option value="APPROVED">PO</option>
                    </select>
                  </div>
                </div>
                <button type="submit" disabled={busy} className="min-h-[34px] px-3 text-xs font-medium bg-blue-700 text-white rounded inline-flex items-center justify-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Submit
                </button>
              </form>
            </SectionCard>
          </div>

          <SectionCard title="Purchase Orders & Multi-Warehouse Goods Receiving (GRN)">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">PO / PR #</th>
                    <th scope="col" className="py-2 text-left">Item & Vendor</th>
                    <th scope="col" className="py-2 text-right">Total</th>
                    <th scope="col" className="py-2 text-left pl-3">Status</th>
                    <th scope="col" className="py-2 text-left">Invoice</th>
                    <th scope="col" className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {legacyData.purchaseOrders.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-mono">
                        <div>{p.po_number}</div>
                        <div className="text-[10px] text-slate-500">{p.requisition_code || 'PR'}</div>
                      </td>
                      <td className="py-2">
                        <div className="font-medium">
                          {p.qty} {p.unit} {p.ingredient_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.supplier_name} → {p.outlet_name}
                        </div>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{formatIDR(p.total_idr)}</td>
                      <td className="py-2 pl-3">
                        <StatusIndicator kind={p.status === 'RECEIVED' ? 'success' : p.status === 'DRAFT' ? 'warning' : 'info'} label={p.status} />
                      </td>
                      <td className="py-2 font-mono text-[11px]">
                        {invPoId === p.id ? (
                          <div className="flex gap-1">
                            <input
                              aria-label="Invoice"
                              value={invForm.invoice_number}
                              onChange={(e) => setInvForm({ ...invForm, invoice_number: e.target.value })}
                              className="w-24 px-1 py-0.5 border rounded"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/v1/procurement/purchase-orders/${p.id}/invoice-return`, {
                                  method: 'POST',
                                  body: JSON.stringify(invForm),
                                });
                                setInvPoId(null);
                                await loadAll();
                              }}
                              className="text-blue-700 font-semibold"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          p.invoice_number || 'Pending Match'
                        )}
                      </td>
                      <td className="py-2 text-right space-x-2">
                        {p.status === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/v1/procurement/purchase-orders/${p.id}/approve`, { method: 'POST' });
                              await loadAll();
                            }}
                            className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium"
                          >
                            Approve PR
                          </button>
                        )}
                        {p.status !== 'RECEIVED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/v1/procurement/purchase-orders/${p.id}/receive`, { method: 'POST' });
                              await refreshAndNotifyParent();
                              setNotice(`GRN posted for ${p.po_number}: Batch created & GL 1201/2101 updated.`);
                            }}
                            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium"
                          >
                            <PackageCheck className="w-3.5 h-3.5" /> Receive GRN
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvPoId(p.id)}
                          className="text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          Inv
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Approved Suppliers & Lead Times">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/v1/procurement/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
                  setSupForm({ ...supForm, code: '', name: '' });
                  await loadAll();
                }}
                className="flex gap-2 mb-3"
              >
                <input
                  required
                  placeholder="New Supplier Name"
                  value={supForm.name}
                  onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  className="flex-1 min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
                <button type="submit" className="min-h-[34px] px-3 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded">
                  Add Vendor
                </button>
              </form>
              <div className="space-y-1.5 text-xs">
                {legacyData.suppliers.map((s) => (
                  <div key={s.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span className="font-medium">
                      <Truck className="w-3.5 h-3.5 inline mr-1.5 text-slate-400" />
                      {s.name}
                    </span>
                    <span className="font-mono text-slate-500">
                      Lead {s.lead_time_days}d · TOP {s.payment_terms_days}d
                    </span>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Recipe BOM & Portion Yield Master">
              {legacyData.products && legacyData.products.length > 0 && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/api/v1/recipes', { method: 'POST', body: JSON.stringify(recipeForm) });
                    await refreshAndNotifyParent();
                    setNotice('Recipe BOM line saved.');
                  }}
                  className="grid grid-cols-4 gap-2 mb-3 items-end"
                >
                  <select
                    aria-label="Product"
                    value={recipeForm.product_id}
                    onChange={(e) => setRecipeForm({ ...recipeForm, product_id: Number(e.target.value) })}
                    className="min-h-[32px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {legacyData.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Ingredient"
                    value={recipeForm.ingredient_id}
                    onChange={(e) => setRecipeForm({ ...recipeForm, ingredient_id: Number(e.target.value) })}
                    className="min-h-[32px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {legacyData.ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Qty"
                    type="number"
                    step="0.01"
                    value={recipeForm.qty_per_unit}
                    onChange={(e) => setRecipeForm({ ...recipeForm, qty_per_unit: Number(e.target.value) })}
                    className="min-h-[32px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <button type="submit" className="min-h-[32px] px-2.5 text-xs font-medium bg-blue-700 text-white rounded">
                    Save BOM
                  </button>
                </form>
              )}
              <div className="max-h-44 overflow-y-auto text-xs divide-y divide-slate-100 dark:divide-slate-800">
                {legacyData.recipes.slice(0, 12).map((r) => (
                  <div key={r.id} className="py-1.5 flex justify-between">
                    <span>
                      <span className="font-mono font-semibold mr-1.5">{r.sku}</span>
                      {r.ingredient_name}
                    </span>
                    <span className="font-mono">
                      {r.qty_per_unit} {r.unit} ({formatPct(r.yield_pct)})
                    </span>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  );
}
