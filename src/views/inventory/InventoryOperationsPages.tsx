import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum } from '../../lib/formatters';
import { WAREHOUSE_CONTROL_IMAGES } from '../../lib/warehouseImages';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { EmptyState, SectionCard, StatusIndicator } from '../../components/ui';
import type { WarehouseControlOverview } from '../../types/platform';
import {
  CheckCircle2,
  ClipboardCheck,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from 'lucide-react';

interface OperationsPagesProps {
  page: 'opname' | 'reorder' | 'waste' | 'valuation' | 'analytics';
  data: WarehouseControlOverview;
  darkMode?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onJumpToProcurement?: () => void;
}

export function InventoryOperationsPages({
  page,
  data,
  darkMode = false,
  onRefresh,
  onNotify,
  onError,
  onJumpToProcurement,
}: OperationsPagesProps) {
  const [busy, setBusy] = useState(false);

  // Page 6: Stock Opname & Mobile Barcode Scanner
  const [countForm, setCountForm] = useState<{
    warehouse_id: number;
    count_type: 'CYCLE' | 'FULL' | 'BLIND';
    notes: string;
  }>({
    warehouse_id: data.warehouses[0]?.id ?? 1,
    count_type: 'CYCLE',
    notes: 'Scheduled cycle count',
  });
  const [activeCountId, setActiveCountId] = useState<number>(data.counts[0]?.id ?? 0);
  const [scanInput, setScanInput] = useState('89920010001');
  const [scanResult, setScanResult] = useState<{
    found: boolean;
    ingredient: { id: number; code: string; name: string; unit: string; barcode: string } | null;
    warehouse_qty_on_hand: number | null;
  } | null>(null);
  const [countedQty, setCountedQty] = useState<number>(20);

  // Page 7: Reorder Rule edit
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleEdit, setRuleEdit] = useState({ avg_daily_usage: 10, lead_time_days: 2, safety_stock: 25, max_stock: 150 });

  // Page 8: Waste Form
  const [wasteForm, setWasteForm] = useState<{
    warehouse_id: number;
    ingredient_id: number;
    reason_code: 'SPOILAGE' | 'EXPIRED' | 'PREP_WASTE' | 'OVERPRODUCTION' | 'DAMAGE' | 'MISSING' | 'INCORRECT_HANDLING';
    qty_wasted: number;
    notes: string;
    auto_approve: boolean;
  }>({
    warehouse_id: data.warehouses[0]?.id ?? 1,
    ingredient_id: data.ingredients[0]?.id ?? 1,
    reason_code: 'SPOILAGE',
    qty_wasted: 2,
    notes: 'Daily kitchen prep waste / chiller inspection',
    auto_approve: false,
  });

  // Page 10: Health & Acceptance Tests
  const [health, setHealth] = useState<{
    module: string;
    status: string;
    checks: Record<string, number | boolean>;
  } | null>(null);
  const [testRun, setTestRun] = useState<{
    passed: number;
    failed: number;
    total: number;
    results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }>;
  } | null>(null);

  const selectedCount = data.counts.find((c) => c.id === activeCountId) ?? data.counts[0] ?? null;

  const handleCreateCount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await apiFetch<{ id: number; count_number: string }>('/api/v1/warehouse/stock-counts', {
        method: 'POST',
        body: JSON.stringify(countForm),
      });
      setActiveCountId(created.id);
      await onRefresh();
      onNotify(`Stock Opname ${created.count_number} started (${countForm.count_type}).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to start stock count');
    } finally {
      setBusy(false);
    }
  };

  const handleScanLookup = async (codeOverride?: string) => {
    const code = (codeOverride ?? scanInput).trim();
    if (!code) return;
    setScanInput(code);
    try {
      const whId = selectedCount?.warehouse_id ?? countForm.warehouse_id;
      const res = await apiFetch<{
        found: boolean;
        ingredient: { id: number; code: string; name: string; unit: string; barcode: string } | null;
        warehouse_qty_on_hand: number | null;
      }>(`/api/v1/warehouse/scan?code=${encodeURIComponent(code)}&warehouseId=${whId}`);
      setScanResult(res);
      if (res.found && res.warehouse_qty_on_hand !== null) {
        setCountedQty(Number(res.warehouse_qty_on_hand));
      }
      if (!res.found) {
        onError(`No SKU or Batch matched code "${code}".`);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Scan lookup failed');
    }
  };

  const handleConfirmScannedCount = async () => {
    if (!selectedCount) {
      onError('Create or select an IN_PROGRESS Stock Count session first.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/v1/warehouse/stock-counts/${selectedCount.id}/scan-line`, {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: scanResult?.ingredient?.id,
          scan_code: scanInput,
          counted_qty: countedQty,
          notes: `Mobile barcode scan (${scanInput})`,
        }),
      });
      await onRefresh();
      onNotify(`Recorded physical count of ${countedQty} for ${scanResult?.ingredient?.name ?? scanInput}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save count item');
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionCount = async (countId: number, action: 'SUBMIT' | 'APPROVE') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/warehouse/stock-counts/${countId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await onRefresh();
      onNotify(action === 'APPROVE' ? 'Stock count approved and variance posted to Ledger + GL 1201/5103.' : 'Stock count submitted for approval.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Stock count action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRule = async (id: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/warehouse/reorder/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(ruleEdit),
      });
      setEditingRuleId(null);
      await onRefresh();
      onNotify('Reorder point & safety stock parameters updated.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update reorder rule');
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerPr = async (rule: WarehouseControlOverview['reorders'][number]) => {
    setBusy(true);
    try {
      const qty = Math.max(10, rule.suggested_reorder_qty || Math.round(rule.max_stock - rule.qty_on_hand) || 40);
      const po = await apiFetch<{ po_number: string; requisition_code: string }>('/api/v1/warehouse/reorder/trigger-pr', {
        method: 'POST',
        body: JSON.stringify({
          rule_id: rule.id,
          ingredient_id: rule.ingredient_id,
          warehouse_id: rule.warehouse_id,
          qty,
        }),
      });
      await onRefresh();
      onNotify(`Draft Requisition ${po.requisition_code} (${po.po_number}) created for ${qty} ${rule.unit} of ${rule.ingredient_name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to trigger auto-PR');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/warehouse/waste', {
        method: 'POST',
        body: JSON.stringify(wasteForm),
      });
      await onRefresh();
      onNotify(wasteForm.auto_approve ? 'Waste recorded, approved, and posted to GL 5103/1201.' : 'Waste entry logged as PENDING approval.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to record waste');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveWaste = async (wasteId: number, action: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/warehouse/waste/${wasteId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await onRefresh();
      onNotify(`Waste record ${action === 'APPROVE' ? 'approved & written off to GL 5103' : 'rejected'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update waste status');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePolicy = async (patch: {
    active_valuation_method?: 'FIFO' | 'WEIGHTED_AVG';
    default_perishable_picking?: 'FEFO' | 'FIFO';
  }) => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/warehouse/valuation/config', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await onRefresh();
      onNotify(
        patch.active_valuation_method
          ? `Financial valuation method switched to ${patch.active_valuation_method} (physical FEFO picking preserved).`
          : `Default perishable picking updated to ${patch.default_perishable_picking}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update valuation configuration');
    } finally {
      setBusy(false);
    }
  };

  const runHealthAndTests = async () => {
    setBusy(true);
    try {
      const [h, t] = await Promise.all([
        apiFetch<{ module: string; status: string; checks: Record<string, number | boolean> }>('/api/v1/warehouse/health'),
        apiFetch<{
          passed: number;
          failed: number;
          total: number;
          results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }>;
        }>('/api/v1/warehouse/run-acceptance-tests', { method: 'POST' }),
      ]);
      setHealth(h);
      setTestRun(t);
      onNotify(`Inventory Acceptance Suite completed: ${t.passed}/${t.total} passed.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to run acceptance suite');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // PAGE 6: STOCK OPNAME & MOBILE BARCODE/QR COUNTING SCREEN
  // ============================================================================
  if (page === 'opname') {
    const countCols: ColumnDef<WarehouseControlOverview['counts'][number]>[] = [
      {
        key: 'count_number',
        header: 'Opname #',
        sortValue: (r) => r.count_number,
        render: (r) => <span className="font-mono font-semibold text-slate-900 dark:text-white">{r.count_number}</span>,
      },
      {
        key: 'warehouse',
        header: 'Warehouse',
        render: (r) => (
          <div>
            <div className="font-medium">{r.warehouse_name}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{r.warehouse_code}</div>
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Count Mode',
        render: (r) => (
          <span className="font-mono text-xs">
            {r.count_type} {r.is_blind === 1 ? '(Blind)' : ''}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (r) => (
          <StatusIndicator
            kind={r.status === 'APPROVED' ? 'success' : r.status === 'PENDING_APPROVAL' ? 'info' : 'warning'}
            label={r.status}
          />
        ),
      },
      {
        key: 'actions',
        header: 'Action',
        align: 'right',
        render: (r) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCountId(r.id)}
              className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Inspect
            </button>
            {r.status === 'IN_PROGRESS' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransitionCount(r.id, 'SUBMIT')}
                className="px-2 py-1 text-[11px] font-medium bg-blue-700 text-white rounded hover:bg-blue-800"
              >
                Submit
              </button>
            )}
            {r.status !== 'APPROVED' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransitionCount(r.id, 'APPROVE')}
                className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800"
              >
                Approve & Post
              </button>
            )}
          </div>
        ),
      },
    ];

    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          <SectionCard title="Start Stock Opname Session (Cycle, Full, or Blind Count)">
            <form onSubmit={handleCreateCount} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label htmlFor="opn-wh" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Warehouse
                </label>
                <select
                  id="opn-wh"
                  value={countForm.warehouse_id}
                  onChange={(e) => setCountForm({ ...countForm, warehouse_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {data.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="opn-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Count Method
                </label>
                <select
                  id="opn-type"
                  value={countForm.count_type}
                  onChange={(e) => setCountForm({ ...countForm, count_type: e.target.value as 'CYCLE' | 'FULL' | 'BLIND' })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="CYCLE">Cycle Count</option>
                  <option value="FULL">Full Warehouse Count</option>
                  <option value="BLIND">Blind Count (Hide System Qty)</option>
                </select>
              </div>
              <div>
                <label htmlFor="opn-notes" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Audit Notes
                </label>
                <input
                  id="opn-notes"
                  value={countForm.notes}
                  onChange={(e) => setCountForm({ ...countForm, notes: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[36px] px-3.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded inline-flex items-center justify-center gap-1.5"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Create Opname
              </button>
            </form>
          </SectionCard>

          <DataTable
            rows={data.counts}
            columns={countCols}
            rowKey={(r) => r.id}
            pageSize={6}
            searchPlaceholder="Search opname number or warehouse..."
            searchFilter={(r, q) => r.count_number.toLowerCase().includes(q) || r.warehouse_name.toLowerCase().includes(q)}
          />

          {selectedCount && (
            <SectionCard
              title={`Variance Review — ${selectedCount.count_number} (${selectedCount.warehouse_name})`}
              subtitle={
                selectedCount.is_blind === 1 && selectedCount.status === 'IN_PROGRESS'
                  ? 'BLIND COUNT ACTIVE: System quantities masked until count is submitted.'
                  : 'Approving posts variance delta directly to Inventory Ledger (STOCK_COUNT) & GL Account 5103/1201.'
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">SKU / Barcode</th>
                      <th scope="col" className="py-2 text-left">Ingredient</th>
                      <th scope="col" className="py-2 text-right">System Qty</th>
                      <th scope="col" className="py-2 text-right">Counted Qty</th>
                      <th scope="col" className="py-2 text-right">Variance</th>
                      <th scope="col" className="py-2 text-right">Value Impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedCount.items.map((it) => {
                      const maskSystem = selectedCount.is_blind === 1 && selectedCount.status === 'IN_PROGRESS';
                      return (
                        <tr key={it.id}>
                          <td className="py-2 font-mono">
                            <div className="font-semibold">{it.ingredient_code}</div>
                            <div className="text-[11px] text-slate-500">{it.barcode || it.barcode_scanned}</div>
                          </td>
                          <td className="py-2 font-medium">{it.ingredient_name}</td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {maskSystem ? 'BLIND' : `${formatNum(it.system_qty, 2)} ${it.unit}`}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            {it.counted_qty !== null ? `${formatNum(it.counted_qty, 2)} ${it.unit}` : 'Pending'}
                          </td>
                          <td
                            className={`py-2 text-right font-mono tabular-nums font-semibold ${
                              it.variance_qty < 0
                                ? 'text-red-700 dark:text-red-400'
                                : it.variance_qty > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {maskSystem ? '—' : `${it.variance_qty > 0 ? '+' : ''}${formatNum(it.variance_qty, 2)}`}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">{maskSystem ? '—' : formatIDR(it.variance_value_idr)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </div>

        {/* Mobile-Friendly Barcode / QR Stock Counting Terminal */}
        <div className="xl:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white">Mobile Barcode & QR Scanner</span>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {selectedCount ? selectedCount.count_number : 'No Active Count'}
            </span>
          </div>
          <div className="p-4 space-y-4">
            <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 h-44 bg-slate-950">
              <img
                src={WAREHOUSE_CONTROL_IMAGES.barcodeScan}
                alt="Stock counting barcode scanner"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/30 p-3 flex flex-col justify-between">
                <div className="flex justify-between items-center text-[11px] font-mono text-emerald-300">
                  <span>SCANNER READY</span>
                  <span>{selectedCount?.warehouse_code ?? 'WH-CENT'}</span>
                </div>
                <div className="border border-emerald-400/70 rounded px-2.5 py-1.5 bg-slate-950/80 text-white text-xs">
                  {scanResult?.found && scanResult.ingredient ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-emerald-300">{scanResult.ingredient.name}</div>
                        <div className="font-mono text-[11px] text-slate-300">{scanResult.ingredient.barcode}</div>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    </div>
                  ) : (
                    <div className="text-slate-300">Enter or tap a SKU barcode / QR code below</div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                aria-label="Barcode or QR input"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Barcode / QR / Batch #"
                className="flex-1 min-h-[36px] px-2.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => handleScanLookup()}
                className="min-h-[36px] px-3 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded"
              >
                Scan
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {data.ingredients.slice(0, 6).map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => handleScanLookup(i.barcode || i.code)}
                  className="px-2 py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {i.code}
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">Physical Quantity Counted</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease counted quantity"
                  onClick={() => setCountedQty((q) => Math.max(0, Number((q - 1).toFixed(2))))}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  step="0.1"
                  aria-label="Counted quantity"
                  value={countedQty}
                  onChange={(e) => setCountedQty(Math.max(0, Number(e.target.value)))}
                  className="flex-1 min-h-[38px] text-center font-mono text-base font-bold border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 tabular-nums"
                />
                <button
                  type="button"
                  aria-label="Increase counted quantity"
                  onClick={() => setCountedQty((q) => Number((q + 1).toFixed(2)))}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                disabled={busy || !selectedCount || selectedCount.status !== 'IN_PROGRESS'}
                onClick={handleConfirmScannedCount}
                className="w-full min-h-[40px] px-4 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded disabled:opacity-40"
              >
                Confirm Count Line ({selectedCount?.status === 'IN_PROGRESS' ? selectedCount.count_number : 'Start New Opname First'})
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // PAGE 7: REORDER PLANNING & AUTO-PR ENGINE
  // ============================================================================
  if (page === 'reorder') {
    const reorderCols: ColumnDef<WarehouseControlOverview['reorders'][number]>[] = [
      {
        key: 'ingredient',
        header: 'Item & Warehouse',
        sortValue: (r) => r.ingredient_code,
        render: (r) => (
          <div>
            <div className="font-medium text-slate-900 dark:text-white">
              {r.ingredient_code} · {r.ingredient_name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {r.warehouse_name} · Supplier: {r.supplier_name || 'Default'}
            </div>
          </div>
        ),
      },
      {
        key: 'on_hand',
        header: 'On Hand vs ROP',
        align: 'right',
        sortValue: (r) => r.qty_on_hand - r.calculated_rop,
        render: (r) => (
          <div className="font-mono tabular-nums">
            <div className="font-semibold">
              {formatNum(r.qty_on_hand, 1)} {r.unit}
            </div>
            <div className="text-[11px] text-slate-500">ROP {formatNum(r.calculated_rop, 1)}</div>
          </div>
        ),
      },
      {
        key: 'doi',
        header: 'DOI (Days)',
        align: 'right',
        sortValue: (r) => r.days_of_inventory,
        render: (r) => <span className="font-mono tabular-nums">{r.days_of_inventory}d</span>,
      },
      {
        key: 'formula',
        header: 'Daily · LT · Safety',
        align: 'right',
        render: (r) =>
          editingRuleId === r.id ? (
            <div className="flex items-center justify-end gap-1">
              <input
                aria-label="Daily usage"
                type="number"
                value={ruleEdit.avg_daily_usage}
                onChange={(e) => setRuleEdit({ ...ruleEdit, avg_daily_usage: Number(e.target.value) })}
                className="w-12 px-1 py-0.5 text-xs font-mono border rounded bg-white dark:bg-slate-950"
              />
              <input
                aria-label="Lead time days"
                type="number"
                value={ruleEdit.lead_time_days}
                onChange={(e) => setRuleEdit({ ...ruleEdit, lead_time_days: Number(e.target.value) })}
                className="w-10 px-1 py-0.5 text-xs font-mono border rounded bg-white dark:bg-slate-950"
              />
              <input
                aria-label="Safety stock"
                type="number"
                value={ruleEdit.safety_stock}
                onChange={(e) => setRuleEdit({ ...ruleEdit, safety_stock: Number(e.target.value) })}
                className="w-12 px-1 py-0.5 text-xs font-mono border rounded bg-white dark:bg-slate-950"
              />
            </div>
          ) : (
            <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
              {r.avg_daily_usage}/d · {r.lead_time_days}d · SS {r.safety_stock}
            </span>
          ),
      },
      {
        key: 'rec',
        header: 'Suggested PR / ETA',
        align: 'right',
        render: (r) => (
          <div className="font-mono tabular-nums">
            <div className="font-semibold text-blue-700 dark:text-blue-400">
              {r.suggested_reorder_qty > 0 ? `${r.suggested_reorder_qty} ${r.unit}` : 'Sufficient'}
            </div>
            <div className="text-[11px] text-slate-500">ETA {r.eta_date}</div>
          </div>
        ),
      },
      {
        key: 'urgency',
        header: 'Status',
        render: (r) => (
          <StatusIndicator
            kind={
              r.urgency === 'STOCKOUT' || r.urgency === 'CRITICAL'
                ? 'danger'
                : r.urgency === 'REORDER_NOW'
                  ? 'warning'
                  : 'success'
            }
            label={r.urgency.replace('_', ' ')}
          />
        ),
      },
      {
        key: 'action',
        header: 'Actions',
        align: 'right',
        render: (r) => (
          <div className="flex items-center justify-end gap-1.5">
            {editingRuleId === r.id ? (
              <button
                type="button"
                onClick={() => handleSaveRule(r.id)}
                className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded"
              >
                Save
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingRuleId(r.id);
                  setRuleEdit({
                    avg_daily_usage: r.avg_daily_usage,
                    lead_time_days: r.lead_time_days,
                    safety_stock: r.safety_stock,
                    max_stock: r.max_stock,
                  });
                }}
                className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Tune ROP
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => handleTriggerPr(r)}
              className="px-2.5 py-1 text-[11px] font-medium bg-blue-700 hover:bg-blue-800 text-white rounded inline-flex items-center gap-1"
            >
              <ShoppingCart className="w-3 h-3" />
              Create PR
            </button>
          </div>
        ),
      },
    ];

    return (
      <div className="space-y-5">
        <SectionCard
          title="Automatic Reorder Point Engine (ROP = Avg Daily Usage × Lead Time + Safety Stock)"
          subtitle="Calculates Days of Inventory Remaining (DOI), lead-time ETA, and dispatches draft Purchase Requisitions straight into Procurement."
          headerRight={
            onJumpToProcurement ? (
              <button
                type="button"
                onClick={onJumpToProcurement}
                className="min-h-[34px] px-3 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Open Procurement POs
              </button>
            ) : undefined
          }
        >
          <DataTable
            rows={data.reorders}
            columns={reorderCols}
            rowKey={(r) => r.id}
            pageSize={10}
            searchPlaceholder="Search SKU, warehouse, or supplier..."
            searchFilter={(r, q) =>
              r.ingredient_name.toLowerCase().includes(q) ||
              r.ingredient_code.toLowerCase().includes(q) ||
              r.warehouse_name.toLowerCase().includes(q)
            }
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 8: WASTE & SHRINKAGE MANAGEMENT
  // ============================================================================
  if (page === 'waste') {
    const byReason = new Map<string, number>();
    for (const w of data.wasteRecords) {
      byReason.set(w.reason_code, (byReason.get(w.reason_code) ?? 0) + w.waste_cost_idr);
    }
    const reasonSeries = Array.from(byReason.entries()).map(([name, value]) => ({ name, value }));

    const wasteCols: ColumnDef<WarehouseControlOverview['wasteRecords'][number]>[] = [
      {
        key: 'waste_number',
        header: 'Waste Ref',
        sortValue: (r) => r.waste_number,
        render: (r) => <span className="font-mono font-semibold">{r.waste_number}</span>,
      },
      {
        key: 'item',
        header: 'Warehouse & Ingredient',
        render: (r) => (
          <div>
            <div className="font-medium">
              {r.ingredient_code} · {r.ingredient_name}
            </div>
            <div className="text-[11px] text-slate-500">
              {r.warehouse_name} {r.batch_number ? `· Batch ${r.batch_number}` : ''}
            </div>
          </div>
        ),
      },
      {
        key: 'reason',
        header: 'Reason Code',
        render: (r) => <span className="font-mono text-xs font-medium">{r.reason_code}</span>,
      },
      {
        key: 'qty',
        header: 'Wasted Qty',
        align: 'right',
        render: (r) => (
          <span className="font-mono tabular-nums">
            {formatNum(r.qty_wasted, 2)} {r.unit}
          </span>
        ),
      },
      {
        key: 'cost',
        header: 'Waste Cost',
        align: 'right',
        sortValue: (r) => r.waste_cost_idr,
        render: (r) => <span className="font-mono tabular-nums font-semibold text-red-700 dark:text-red-400">{formatIDR(r.waste_cost_idr)}</span>,
      },
      {
        key: 'status',
        header: 'Approval',
        render: (r) => (
          <StatusIndicator
            kind={r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'}
            label={r.status}
          />
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (r) =>
          r.status === 'PENDING' ? (
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApproveWaste(r.id, 'APPROVE')}
                className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleApproveWaste(r.id, 'REJECT')}
                className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Reject
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 font-mono">{r.approved_by || 'Recorded'}</span>
          ),
      },
    ];

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <SectionCard title="Record Waste & Shrinkage (Posts to Ledger WASTE & GL Account 5103 / 1201)">
              <form onSubmit={handleCreateWaste} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
                <div>
                  <label htmlFor="wst-wh" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Warehouse
                  </label>
                  <select
                    id="wst-wh"
                    value={wasteForm.warehouse_id}
                    onChange={(e) => setWasteForm({ ...wasteForm, warehouse_id: Number(e.target.value) })}
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {data.warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wst-ing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ingredient
                  </label>
                  <select
                    id="wst-ing"
                    value={wasteForm.ingredient_id}
                    onChange={(e) => setWasteForm({ ...wasteForm, ingredient_id: Number(e.target.value) })}
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {data.ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.code} · {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wst-reason" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Reason Code
                  </label>
                  <select
                    id="wst-reason"
                    value={wasteForm.reason_code}
                    onChange={(e) =>
                      setWasteForm({
                        ...wasteForm,
                        reason_code: e.target.value as typeof wasteForm.reason_code,
                      })
                    }
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="SPOILAGE">SPOILAGE</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="PREP_WASTE">PREP_WASTE</option>
                    <option value="OVERPRODUCTION">OVERPRODUCTION</option>
                    <option value="DAMAGE">DAMAGE</option>
                    <option value="MISSING">MISSING</option>
                    <option value="INCORRECT_HANDLING">INCORRECT_HANDLING</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wst-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Wasted Quantity
                  </label>
                  <input
                    id="wst-qty"
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={wasteForm.qty_wasted}
                    onChange={(e) => setWasteForm({ ...wasteForm, qty_wasted: Number(e.target.value) })}
                    className="w-full min-h-[36px] px-2.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="wst-notes" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Notes
                  </label>
                  <input
                    id="wst-notes"
                    value={wasteForm.notes}
                    onChange={(e) => setWasteForm({ ...wasteForm, notes: e.target.value })}
                    className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={wasteForm.auto_approve}
                      onChange={(e) => setWasteForm({ ...wasteForm, auto_approve: e.target.checked })}
                    />
                    Auto-approve
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[36px] px-3.5 text-xs font-medium bg-red-700 hover:bg-red-800 text-white rounded inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Log Waste
                  </button>
                </div>
              </form>
            </SectionCard>
          </div>
          <SectionCard title="Waste Cost by Reason">
            <EChartBox
              height={190}
              darkMode={darkMode}
              isEmpty={reasonSeries.length === 0}
              option={{
                tooltip: { trigger: 'item' },
                series: [
                  {
                    type: 'pie',
                    radius: ['45%', '72%'],
                    label: { fontSize: 11 },
                    data: reasonSeries,
                  },
                ],
              }}
            />
          </SectionCard>
        </div>

        <DataTable
          rows={data.wasteRecords}
          columns={wasteCols}
          rowKey={(r) => r.id}
          pageSize={8}
          searchPlaceholder="Search waste code, SKU, or reason..."
          searchFilter={(r, q) =>
            r.waste_number.toLowerCase().includes(q) ||
            r.ingredient_name.toLowerCase().includes(q) ||
            r.reason_code.toLowerCase().includes(q)
          }
        />
      </div>
    );
  }

  // ============================================================================
  // PAGE 9: CONFIGURABLE INVENTORY VALUATION & GL 1201 RECONCILIATION
  // ============================================================================
  if (page === 'valuation') {
    const valCols: ColumnDef<WarehouseControlOverview['valuation']['lines'][number]>[] = [
      {
        key: 'sku',
        header: 'SKU / Ingredient',
        sortValue: (r) => r.ingredient_code,
        render: (r) => (
          <div>
            <div className="font-medium">
              {r.ingredient_code} · {r.ingredient_name}
            </div>
            <div className="text-[11px] text-slate-500">
              {r.warehouse_name} · Pick: {r.picking_rule}
            </div>
          </div>
        ),
      },
      {
        key: 'qty',
        header: 'Qty On Hand',
        align: 'right',
        render: (r) => (
          <span className="font-mono tabular-nums">
            {formatNum(r.qty_on_hand, 2)} {r.unit}
          </span>
        ),
      },
      {
        key: 'wac_unit',
        header: 'Weighted Unit Cost',
        align: 'right',
        render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.avg_unit_cost_idr)}</span>,
      },
      {
        key: 'wac_val',
        header: 'Weighted Avg Value',
        align: 'right',
        sortValue: (r) => r.weighted_avg_value_idr,
        render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.weighted_avg_value_idr)}</span>,
      },
      {
        key: 'fifo_val',
        header: 'FIFO Layer Value',
        align: 'right',
        sortValue: (r) => r.fifo_value_idr,
        render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.fifo_value_idr)}</span>,
      },
      {
        key: 'delta',
        header: 'Policy Spread',
        align: 'right',
        render: (r) => (
          <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
            {r.method_delta_idr >= 0 ? '+' : ''}
            {formatIDR(r.method_delta_idr)}
          </span>
        ),
      },
    ];

    const { config, totals } = data.valuation;
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Active Policy ({config.active_valuation_method})</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatIDR(totals.active_valuation_total_idr)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">Physical Picking: {config.default_perishable_picking}</div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">Weighted Average Valuation</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(totals.weighted_avg_total_idr)}</div>
            <div className="mt-1 text-[11px] text-slate-500">Moving average perpetual cost</div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">FIFO Layer Valuation</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(totals.fifo_total_idr)}</div>
            <div className="mt-1 text-[11px] text-blue-700 dark:text-blue-400 font-mono">
              Spread vs WAC: {totals.policy_spread_idr >= 0 ? '+' : ''}
              {formatIDR(totals.policy_spread_idr)}
            </div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">GL Account 1201 Reconciliation</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(totals.gl_account_1201_idr)}</div>
            <div className="mt-1">
              <StatusIndicator
                kind={totals.gl_reconciled ? 'success' : 'danger'}
                label={totals.gl_reconciled ? `Reconciled (Δ ${formatIDR(totals.gl_reconciliation_diff_idr)})` : `Diff ${formatIDR(totals.gl_reconciliation_diff_idr)}`}
              />
            </div>
          </div>
        </div>

        <SectionCard
          title="Valuation & Physical Picking Decoupling Policy"
          subtitle="Switch financial inventory valuation between FIFO and Weighted Average Cost without disturbing physical FEFO batch rotation for perishables."
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Financial Costing Policy:</span>
              <div className="inline-flex p-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleTogglePolicy({ active_valuation_method: 'WEIGHTED_AVG' })}
                  className={`px-3 py-1.5 text-xs font-medium rounded ${
                    config.active_valuation_method === 'WEIGHTED_AVG'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Weighted Average Cost
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleTogglePolicy({ active_valuation_method: 'FIFO' })}
                  className={`px-3 py-1.5 text-xs font-medium rounded ${
                    config.active_valuation_method === 'FIFO'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  FIFO Layers
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Perishable Physical Picking:</span>
              <div className="inline-flex p-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleTogglePolicy({ default_perishable_picking: 'FEFO' })}
                  className={`px-3 py-1.5 text-xs font-medium rounded ${
                    config.default_perishable_picking === 'FEFO'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  FEFO (Default Perishable)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleTogglePolicy({ default_perishable_picking: 'FIFO' })}
                  className={`px-3 py-1.5 text-xs font-medium rounded ${
                    config.default_perishable_picking === 'FIFO'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  FIFO
                </button>
              </div>
            </div>
          </div>
        </SectionCard>

        <DataTable
          rows={data.valuation.lines}
          columns={valCols}
          rowKey={(r) => r.id}
          pageSize={10}
          searchPlaceholder="Filter SKU or warehouse valuation..."
          searchFilter={(r, q) =>
            r.ingredient_name.toLowerCase().includes(q) ||
            r.ingredient_code.toLowerCase().includes(q) ||
            r.warehouse_name.toLowerCase().includes(q)
          }
        />
      </div>
    );
  }

  // ============================================================================
  // PAGE 10: INVENTORY ANALYTICS (THEORETICAL VS ACTUAL, AUDIT & 11 ACCEPTANCE TESTS)
  // ============================================================================
  const { summary, rows: varRows } = data.varianceReport;
  const varCols: ColumnDef<WarehouseControlOverview['varianceReport']['rows'][number]>[] = [
    {
      key: 'ingredient',
      header: 'SKU & Ingredient',
      sortValue: (r) => r.ingredient_code,
      render: (r) => (
        <div>
          <div className="font-medium">
            {r.ingredient_code} · {r.ingredient_name}
          </div>
          <div className="text-[11px] text-slate-500">{r.item_category}</div>
        </div>
      ),
    },
    {
      key: 'theo',
      header: 'Theoretical BOM',
      align: 'right',
      render: (r) => (
        <span className="font-mono tabular-nums">
          {formatNum(r.theoretical_qty, 2)} {r.unit}
        </span>
      ),
    },
    {
      key: 'streams',
      header: 'Sales / Prod / Waste',
      align: 'right',
      render: (r) => (
        <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
          {formatNum(r.sales_consumption_qty, 1)} / {formatNum(r.production_consumption_qty, 1)} / {formatNum(r.waste_qty, 1)}
        </span>
      ),
    },
    {
      key: 'actual',
      header: 'Net Actual Usage',
      align: 'right',
      render: (r) => (
        <span className="font-mono tabular-nums font-semibold">
          {formatNum(r.actual_usage_qty, 2)} {r.unit}
        </span>
      ),
    },
    {
      key: 'variance',
      header: 'Variance (Qty / %)',
      align: 'right',
      sortValue: (r) => Math.abs(r.variance_cost_idr),
      render: (r) => (
        <span
          className={`font-mono tabular-nums font-semibold ${
            r.variance_qty > 0.05 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {r.variance_qty > 0 ? '+' : ''}
          {formatNum(r.variance_qty, 2)} ({r.variance_pct}%)
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Variance Cost',
      align: 'right',
      render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.variance_cost_idr)}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Theoretical BOM Usage Cost</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(summary.theoretical_cost_idr)}</div>
          <div className="mt-1 text-[11px] text-slate-500">{summary.eligible_orders_count} eligible order lines</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Actual Recorded Stock Usage</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(summary.actual_cost_idr)}</div>
          <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">Double-count guard active</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Cost Variance</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {summary.variance_cost_idr >= 0 ? '+' : ''}
            {formatIDR(summary.variance_cost_idr)}
          </div>
          <div className="mt-1 text-[11px] font-mono">{summary.variance_pct}% vs recipe standard</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Module Health & QA Verification</div>
            <div className="mt-1 text-sm font-semibold">{health ? health.status : 'Ready to verify'}</div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={runHealthAndTests}
            className="mt-2 min-h-[34px] px-3 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded inline-flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Run 11 Acceptance Tests
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard title="Theoretical vs Actual Consumption by SKU" subtitle="Separates POS Sales Consumption vs KDS Production Pre-Batching to prevent double-counting.">
          <EChartBox
            height={250}
            darkMode={darkMode}
            isEmpty={varRows.length === 0}
            option={{
              tooltip: { trigger: 'axis' },
              legend: { top: 0, textStyle: { fontSize: 11 } },
              grid: { left: 45, right: 20, top: 36, bottom: 32 },
              xAxis: { type: 'category', data: varRows.slice(0, 8).map((r) => r.ingredient_code) },
              yAxis: { type: 'value' },
              series: [
                { name: 'Theoretical Qty', type: 'bar', data: varRows.slice(0, 8).map((r) => r.theoretical_qty), itemStyle: { color: '#1d4ed8' } },
                { name: 'Actual Usage Qty', type: 'bar', data: varRows.slice(0, 8).map((r) => r.actual_usage_qty), itemStyle: { color: '#0ea5e9' } },
                { name: 'Waste Qty', type: 'bar', data: varRows.slice(0, 8).map((r) => r.waste_qty), itemStyle: { color: '#f59e0b' } },
              ],
            }}
          />
        </SectionCard>

        <SectionCard title="RasaOps Repository Audit & Architecture Matrix">
          <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
            {data.auditMatrix.map((row, idx) => (
              <div key={idx} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{row.feature}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{row.detail}</div>
                </div>
                <StatusIndicator
                  kind={row.status.includes('INTEGRATED') ? 'info' : row.status.includes('EXTENDED') ? 'warning' : 'success'}
                  label={row.status}
                  className="shrink-0"
                />
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <DataTable
        rows={varRows}
        columns={varCols}
        rowKey={(r) => r.ingredient_id}
        pageSize={10}
        searchPlaceholder="Search theoretical vs actual SKU..."
        searchFilter={(r, q) => r.ingredient_name.toLowerCase().includes(q) || r.ingredient_code.toLowerCase().includes(q)}
      />

      {testRun && (
        <SectionCard
          title={`Automated Inventory Acceptance Test Suite — ${testRun.passed}/${testRun.total} PASSED`}
          subtitle={
            health
              ? `Module ${health.module}: ${health.status} · GL 1201 Reconciled (${health.checks.gl1201Reconciled ? 'PASS' : 'FAIL'}) · Batch Parity Mismatches: ${health.checks.batchBalanceMismatches}`
              : undefined
          }
          headerRight={<ShieldCheck className="w-5 h-5 text-emerald-600" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {testRun.results.map((t) => (
              <div key={t.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    <span className="font-mono text-blue-700 dark:text-blue-400 mr-1.5">{t.id}</span>
                    {t.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t.detail}</div>
                </div>
                <StatusIndicator kind={t.status === 'PASS' ? 'success' : 'danger'} label={t.status} className="shrink-0" />
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
