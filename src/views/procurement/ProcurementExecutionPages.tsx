import React, { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { EmptyState, FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type {
  Outlet,
  ProcurementGrnRow,
  ProcurementInvoiceRow,
  ProcurementOverviewResponse,
  ProcurementPurchaseOrderRow,
} from '../../types/platform';
import {
  Activity,
  AlertTriangle,
  Award,
  ClipboardCheck,
  CreditCard,
  Edit3,
  FileCheck2,
  PackageCheck,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';

export type ExecutionPageId = 'purchase_orders' | 'receiving' | 'matching' | 'scorecard' | 'analytics';

interface Props {
  page: ExecutionPageId;
  data: ProcurementOverviewResponse;
  outlets: Outlet[];
  ingredients: Array<{ id: number; code: string; name: string; unit: string; unit_cost_idr: number }>;
  warehouses: Array<{ id: number; code: string; name: string }>;
  darkMode: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ProcurementExecutionPages({
  page,
  data,
  outlets,
  ingredients,
  warehouses,
  darkMode,
  onRefresh,
  onNotify,
  onError,
}: Props) {
  const [busy, setBusy] = useState(false);

  // Page 6: Multi-Item PO Create + Revision Modal State
  const [poForm, setPoForm] = useState({
    supplier_id: data.suppliers.find((s) => s.is_approved_vendor === 1)?.id ?? data.suppliers[0]?.id ?? 1,
    outlet_id: outlets[0]?.id ?? 1,
    warehouse_id: warehouses[0]?.id ?? 1,
    expected_delivery_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    tax_rate_pct: 11,
    shipping_idr: 50000,
    notes: 'Multi-item scheduled replenishment',
  });
  const [poLines, setPoLines] = useState<Array<{ ingredient_id: number; ordered_qty: number; unit_cost_idr: number }>>([
    { ingredient_id: ingredients[0]?.id ?? 1, ordered_qty: 60, unit_cost_idr: ingredients[0]?.unit_cost_idr ?? 54000 },
  ]);
  const [revisingPo, setRevisingPo] = useState<ProcurementPurchaseOrderRow | null>(null);
  const [revNotes, setRevNotes] = useState('Adjusted quantity / locked unit price per vendor confirmation');
  const [revDrafts, setRevDrafts] = useState<Record<number, { qty: number; cost: number }>>({});

  // Page 7: Partial/QC GRN Form
  const openReceivablePos = useMemo(
    () => data.purchaseOrders.filter((p) => p.status === 'APPROVED' && p.fulfillment_status !== 'FULLY_RECEIVED' && p.fulfillment_status !== 'CANCELLED'),
    [data.purchaseOrders]
  );
  const [selectedPoForGrn, setSelectedPoForGrn] = useState<number>(openReceivablePos[0]?.id ?? 0);
  const activeGrnPo = useMemo(
    () => openReceivablePos.find((p) => p.id === selectedPoForGrn) ?? openReceivablePos[0],
    [openReceivablePos, selectedPoForGrn]
  );
  const [grnWarehouseId, setGrnWarehouseId] = useState<number>(warehouses[0]?.id ?? 1);
  const [grnDate, setGrnDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [grnDeliveryNote, setGrnDeliveryNote] = useState('SJ-2026-01');
  const [grnLineDrafts, setGrnLineDrafts] = useState<
    Record<number, { received_qty: number; accepted_qty: number; rejected_qty: number; damaged_qty: number; inspection_result: 'PASS' | 'HOLD' | 'REJECT'; rejection_reason: string }>
  >({});

  // Page 8: Supplier Invoice & 3-Way Match Form
  const [invPoId, setInvPoId] = useState<number>(data.purchaseOrders[0]?.id ?? 0);
  const activeInvPo = useMemo(
    () => data.purchaseOrders.find((p) => p.id === invPoId) ?? data.purchaseOrders[0],
    [data.purchaseOrders, invPoId]
  );
  const [invForm, setInvForm] = useState({
    invoice_number: '',
    tax_idr: 0,
    unapproved_charges_idr: 0,
    billed_qty: 0,
    billed_unit_price_idr: 0,
  });
  const [overrideReasonByInv, setOverrideReasonByInv] = useState<Record<number, string>>({});

  // Page 9: Complaint Log
  const [complaintSupId, setComplaintSupId] = useState<number>(data.suppliers[0]?.id ?? 1);
  const [complaintNote, setComplaintNote] = useState('Cold-chain temperature spike on arrival');

  // Page 10: Config + Health + Tests
  const [cfgDraft, setCfgDraft] = useState(data.config);
  const [health, setHealth] = useState<{ module: string; status: string; checks: Record<string, number | boolean> } | null>(null);
  const [testRun, setTestRun] = useState<{
    passed: number;
    failed: number;
    total: number;
    results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }>;
  } | null>(null);

  // ============================================================================
  // PAGE 6: PURCHASE ORDERS (MULTI-ITEM, REVISIONS, APPROVALS, COMMITMENTS)
  // ============================================================================
  if (page === 'purchase_orders') {
    const poCols: ColumnDef<ProcurementPurchaseOrderRow>[] = [
      {
        key: 'po_number',
        header: 'PO # / Rev',
        sortValue: (r) => r.po_number,
        render: (r) => (
          <div>
            <div className="font-mono font-bold text-slate-900 dark:text-white">
              {r.po_number} <span className="text-[11px] font-normal text-slate-500">v{r.revision_no}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {r.requisition_code} · Req: {r.requested_by}
            </div>
          </div>
        ),
      },
      {
        key: 'vendor',
        header: 'Supplier & Destination',
        render: (r) => (
          <div>
            <div className="font-medium text-slate-800 dark:text-slate-200">{r.supplier_name}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {r.outlet_name} · ETA {r.expected_delivery_date || r.order_date}
            </div>
          </div>
        ),
      },
      {
        key: 'items',
        header: 'Line Items & Fulfillment',
        render: (r) => (
          <div className="text-xs space-y-0.5">
            {r.items.map((it) => (
              <div key={it.id} className="font-mono tabular-nums">
                {formatNum(it.received_accepted_qty, 1)}/{formatNum(it.ordered_qty, 1)} {it.unit} {it.ingredient_name}
              </div>
            ))}
          </div>
        ),
      },
      {
        key: 'total',
        header: 'Total / Committed',
        align: 'right',
        sortValue: (r) => r.total_idr,
        render: (r) => (
          <div>
            <div className="font-mono tabular-nums font-semibold">{formatIDR(r.total_idr)}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Open: {formatIDR(r.committed_idr)}</div>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Approval & Fulfillment',
        render: (r) => (
          <div className="space-y-0.5">
            <StatusIndicator
              kind={
                r.fulfillment_status === 'CANCELLED'
                  ? 'danger'
                  : r.fulfillment_status === 'FULLY_RECEIVED'
                    ? 'success'
                    : r.status === 'DRAFT'
                      ? 'warning'
                      : 'info'
              }
              label={`${r.status} · ${r.fulfillment_status}`}
            />
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {r.status === 'DRAFT' ? `Needs: ${r.required_approval_role}` : `Approved by ${r.approved_by}`}
            </div>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (r) => (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {r.status === 'DRAFT' && r.fulfillment_status !== 'CANCELLED' && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await apiFetch(`/api/v1/procurement/purchase-orders/${r.id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ decision: 'APPROVE' }),
                    });
                    await onRefresh();
                    onNotify(`Approved ${r.po_number}. Ready for Goods Receiving.`);
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'PO approval failed');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 whitespace-nowrap"
              >
                Approve
              </button>
            )}
            {r.fulfillment_status !== 'FULLY_RECEIVED' && r.fulfillment_status !== 'CANCELLED' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRevisingPo(r);
                    const drafts: Record<number, { qty: number; cost: number }> = {};
                    r.items.forEach((it) => {
                      drafts[it.id] = { qty: it.ordered_qty, cost: it.unit_cost_idr };
                    });
                    setRevDrafts(drafts);
                  }}
                  className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" /> Revise
                </button>
                {r.fulfillment_status === 'OPEN' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await apiFetch(`/api/v1/procurement/purchase-orders/${r.id}/cancel`, {
                          method: 'POST',
                          body: JSON.stringify({ reason: 'Cancelled before delivery' }),
                        });
                        await onRefresh();
                        onNotify(`Cancelled ${r.po_number} and released committed budget.`);
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Cancellation failed');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-2 py-1 text-[11px] font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded"
                  >
                    Cancel
                  </button>
                )}
              </>
            )}
          </div>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <SectionCard
          title="Issue Multi-Item Purchase Order"
          subtitle={`Authority tiers: ≤ ${formatIDR(data.config.tier1_po_limit_idr)} (Outlet Manager) · ≤ ${formatIDR(data.config.tier2_po_limit_idr)} (Finance/Mgmt) · Above (Owner). SoD prevents self-approval.`}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const po = (await apiFetch('/api/v1/procurement/purchase-orders', {
                  method: 'POST',
                  body: JSON.stringify({ ...poForm, items: poLines }),
                })) as { po_number: string };
                await onRefresh();
                onNotify(`Created multi-item PO ${po.po_number}.`);
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to create PO');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Supplier</label>
                <select
                  value={poForm.supplier_id}
                  onChange={(e) => setPoForm({ ...poForm, supplier_id: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {data.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Outlet</label>
                <select
                  value={poForm.outlet_id}
                  onChange={(e) => setPoForm({ ...poForm, outlet_id: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} · {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Warehouse</label>
                <select
                  value={poForm.warehouse_id}
                  onChange={(e) => setPoForm({ ...poForm, warehouse_id: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Expected Delivery</label>
                <input
                  type="date"
                  value={poForm.expected_delivery_date}
                  onChange={(e) => setPoForm({ ...poForm, expected_delivery_date: e.target.value })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Tax % / Shipping</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    aria-label="Tax Rate %"
                    value={poForm.tax_rate_pct}
                    onChange={(e) => setPoForm({ ...poForm, tax_rate_pct: Number(e.target.value) })}
                    className="w-1/3 min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    aria-label="Shipping IDR"
                    value={poForm.shipping_idr}
                    onChange={(e) => setPoForm({ ...poForm, shipping_idr: Number(e.target.value) })}
                    className="w-2/3 min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold">Order Line Items</span>
                <button
                  type="button"
                  onClick={() => {
                    const ing = ingredients[0];
                    setPoLines((prev) => [...prev, { ingredient_id: ing?.id ?? 1, ordered_qty: 20, unit_cost_idr: ing?.unit_cost_idr ?? 25000 }]);
                  }}
                  className="text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add PO Line
                </button>
              </div>
              {poLines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                  <select
                    aria-label={`PO line ${idx + 1} SKU`}
                    value={l.ingredient_id}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      const ing = ingredients.find((x) => x.id === id);
                      setPoLines((prev) => prev.map((p, i) => (i === idx ? { ...p, ingredient_id: id, unit_cost_idr: ing?.unit_cost_idr ?? p.unit_cost_idr } : p)));
                    }}
                    className="col-span-5 min-h-[32px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.code} · {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    aria-label={`PO line ${idx + 1} qty`}
                    value={l.ordered_qty}
                    onChange={(e) => setPoLines((prev) => prev.map((p, i) => (i === idx ? { ...p, ordered_qty: Number(e.target.value) } : p)))}
                    className="col-span-2 min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    min="1"
                    aria-label={`PO line ${idx + 1} unit cost`}
                    value={l.unit_cost_idr}
                    onChange={(e) => setPoLines((prev) => prev.map((p, i) => (i === idx ? { ...p, unit_cost_idr: Number(e.target.value) } : p)))}
                    className="col-span-3 min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <div className="col-span-2 text-right font-mono tabular-nums">{formatIDR(l.ordered_qty * l.unit_cost_idr)}</div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="min-h-[34px] px-4 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800"
              >
                Create Purchase Order
              </button>
            </div>
          </form>
        </SectionCard>

        {revisingPo && (
          <SectionCard
            title={`Revise Purchase Order ${revisingPo.po_number} (Current Rev v${revisingPo.revision_no})`}
            subtitle="Revisions increment version number, append immutable amendment history, and trigger re-approval."
            headerRight={
              <button type="button" onClick={() => setRevisingPo(null)} className="text-xs text-slate-500 hover:underline">
                Close
              </button>
            }
          >
            <div className="space-y-3 text-xs">
              {revisingPo.items.map((it) => (
                <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-5 font-medium">
                    {it.ingredient_code} · {it.ingredient_name} (Rec: {it.received_accepted_qty})
                  </div>
                  <input
                    type="number"
                    min={it.received_accepted_qty || 1}
                    value={revDrafts[it.id]?.qty ?? it.ordered_qty}
                    onChange={(e) =>
                      setRevDrafts({ ...revDrafts, [it.id]: { qty: Number(e.target.value), cost: revDrafts[it.id]?.cost ?? it.unit_cost_idr } })
                    }
                    className="col-span-3 min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    min="1"
                    value={revDrafts[it.id]?.cost ?? it.unit_cost_idr}
                    onChange={(e) =>
                      setRevDrafts({ ...revDrafts, [it.id]: { qty: revDrafts[it.id]?.qty ?? it.ordered_qty, cost: Number(e.target.value) } })
                    }
                    className="col-span-4 min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              ))}
              <input
                value={revNotes}
                onChange={(e) => setRevNotes(e.target.value)}
                placeholder="Revision reason"
                className="w-full min-h-[32px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await apiFetch(`/api/v1/procurement/purchase-orders/${revisingPo.id}/revise`, {
                        method: 'POST',
                        body: JSON.stringify({
                          revision_reason: revNotes,
                          items: revisingPo.items.map((it) => ({
                            item_id: it.id,
                            ordered_qty: revDrafts[it.id]?.qty ?? it.ordered_qty,
                            unit_cost_idr: revDrafts[it.id]?.cost ?? it.unit_cost_idr,
                          })),
                        }),
                      });
                      setRevisingPo(null);
                      await onRefresh();
                      onNotify(`PO ${revisingPo.po_number} revised & queued for re-approval.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Revision failed');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-4 py-1.5 bg-blue-700 text-white rounded font-medium"
                >
                  Save Revision & Re-Approve
                </button>
              </div>
            </div>
          </SectionCard>
        )}

        <SectionCard title="Purchase Order Ledger & Commitments" noPadding>
          <DataTable
            rows={data.purchaseOrders}
            columns={poCols}
            rowKey={(r) => r.id}
            searchPlaceholder="Search PO #, vendor, or item..."
            searchFilter={(r, q) =>
              r.po_number.toLowerCase().includes(q) ||
              r.supplier_name.toLowerCase().includes(q) ||
              r.items.some((it) => it.ingredient_name.toLowerCase().includes(q))
            }
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 7: GOODS RECEIVING (GRN) & QC INSPECTION
  // ============================================================================
  if (page === 'receiving') {
    const grnCols: ColumnDef<ProcurementGrnRow>[] = [
      {
        key: 'grn',
        header: 'GRN / PO #',
        render: (r) => (
          <div>
            <div className="font-mono font-bold text-slate-900 dark:text-white">{r.grn_number}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {r.po_number} · SJ: {r.delivery_note_no}
            </div>
          </div>
        ),
      },
      {
        key: 'supplier',
        header: 'Supplier & Warehouse',
        render: (r) => (
          <div>
            <div className="font-medium">{r.supplier_name}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {r.warehouse_name} · Rec {r.receipt_date} {r.is_late === 1 ? `(+${r.days_late}d LATE)` : '(On Time)'}
            </div>
          </div>
        ),
      },
      {
        key: 'items',
        header: 'Accepted / Rejected',
        render: (r) => (
          <div className="text-xs font-mono tabular-nums space-y-0.5">
            {r.items.map((it) => (
              <div key={it.id}>
                Acc {formatNum(it.accepted_qty, 1)} / Rej {formatNum(it.rejected_qty, 1)} {it.unit} · {it.ingredient_name}
              </div>
            ))}
          </div>
        ),
      },
      {
        key: 'val',
        header: 'Accepted Value',
        align: 'right',
        render: (r) => <span className="font-mono tabular-nums font-semibold">{formatIDR(r.total_received_value_idr)}</span>,
      },
      {
        key: 'qc',
        header: 'QC & Discrepancy',
        render: (r) => (
          <div>
            <StatusIndicator
              kind={r.qc_overall_result === 'PASS' && !r.has_discrepancy ? 'success' : r.qc_overall_result === 'FAIL' ? 'danger' : 'warning'}
              label={`${r.qc_overall_result}${r.has_discrepancy ? ' · DISC' : ''}`}
            />
            {r.discrepancy_notes && <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">{r.discrepancy_notes}</div>}
          </div>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <SectionCard
          title="Record Goods Receipt Note (GRN) & QC Inspection"
          subtitle="Supports partial deliveries across multiple GRNs, accepted/rejected/damaged quantities, batch creation, and atomic Inventory + GL 1201/2101 sync."
        >
          {activeGrnPo ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const itemsPayload = activeGrnPo.items
                    .filter((it) => it.ordered_qty - it.received_accepted_qty > 0.001)
                    .map((it) => {
                      const rem = Number((it.ordered_qty - it.received_accepted_qty).toFixed(2));
                      const d = grnLineDrafts[it.id] || {
                        received_qty: rem,
                        accepted_qty: rem,
                        rejected_qty: 0,
                        damaged_qty: 0,
                        inspection_result: 'PASS' as const,
                        rejection_reason: '',
                      };
                      return { po_item_id: it.id, ...d };
                    });
                  const res = (await apiFetch(`/api/v1/procurement/purchase-orders/${activeGrnPo.id}/receive`, {
                    method: 'POST',
                    body: JSON.stringify({
                      warehouse_id: grnWarehouseId,
                      receipt_date: grnDate,
                      delivery_note_no: grnDeliveryNote,
                      items: itemsPayload,
                    }),
                  })) as { grn: { grn_number: string } };
                  await onRefresh();
                  onNotify(`Posted ${res.grn.grn_number}: accepted stock synced to Warehouse Ledger & GL 1201/2101.`);
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'GRN receiving failed');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Approved Open PO</label>
                  <select
                    value={activeGrnPo.id}
                    onChange={(e) => setSelectedPoForGrn(Number(e.target.value))}
                    className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {openReceivablePos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.po_number} · {p.supplier_name} ({p.fulfillment_status})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Receiving Warehouse</label>
                  <select
                    value={grnWarehouseId}
                    onChange={(e) => setGrnWarehouseId(Number(e.target.value))}
                    className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} · {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Actual Delivery Date (ETA: {activeGrnPo.expected_delivery_date})</label>
                  <input
                    type="date"
                    value={grnDate}
                    onChange={(e) => setGrnDate(e.target.value)}
                    className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Delivery Note (Surat Jalan)</label>
                  <input
                    value={grnDeliveryNote}
                    onChange={(e) => setGrnDeliveryNote(e.target.value)}
                    className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-2">
                {activeGrnPo.items
                  .filter((it) => it.ordered_qty - it.received_accepted_qty > 0.001)
                  .map((it) => {
                    const rem = Number((it.ordered_qty - it.received_accepted_qty).toFixed(2));
                    const d = grnLineDrafts[it.id] || {
                      received_qty: rem,
                      accepted_qty: rem,
                      rejected_qty: 0,
                      damaged_qty: 0,
                      inspection_result: 'PASS' as const,
                      rejection_reason: '',
                    };
                    return (
                      <div key={it.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                        <div className="col-span-4">
                          <div className="font-semibold">{it.ingredient_name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            Open: {rem} {it.unit} of {it.ordered_qty}
                          </div>
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] text-slate-500">Rec Qty</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={d.received_qty}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setGrnLineDrafts({ ...grnLineDrafts, [it.id]: { ...d, received_qty: v, accepted_qty: Math.max(0, v - d.rejected_qty) } });
                            }}
                            className="w-full min-h-[30px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] text-slate-500">Accepted</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={d.accepted_qty}
                            onChange={(e) => {
                              const acc = Number(e.target.value);
                              setGrnLineDrafts({
                                ...grnLineDrafts,
                                [it.id]: { ...d, accepted_qty: acc, rejected_qty: Math.max(0, d.received_qty - acc) },
                              });
                            }}
                            className="w-full min-h-[30px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] text-slate-500">Rejected</label>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={d.rejected_qty}
                            onChange={(e) => {
                              const rej = Number(e.target.value);
                              setGrnLineDrafts({
                                ...grnLineDrafts,
                                [it.id]: { ...d, rejected_qty: rej, accepted_qty: Math.max(0, d.received_qty - rej) },
                              });
                            }}
                            className="w-full min-h-[30px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[10px] text-slate-500">QC Result</label>
                          <select
                            value={d.inspection_result}
                            onChange={(e) =>
                              setGrnLineDrafts({ ...grnLineDrafts, [it.id]: { ...d, inspection_result: e.target.value as 'PASS' | 'HOLD' | 'REJECT' } })
                            }
                            className="w-full min-h-[30px] px-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                          >
                            <option value="PASS">PASS</option>
                            <option value="HOLD">HOLD</option>
                            <option value="REJECT">REJECT</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[34px] px-4 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 inline-flex items-center gap-1.5"
                >
                  <PackageCheck className="w-3.5 h-3.5" /> Post GRN & Update Stock Ledger
                </button>
              </div>
            </form>
          ) : (
            <EmptyState
              icon={<PackageCheck className="w-8 h-8" />}
              title="No Approved Open POs"
              description="Approve a DRAFT Purchase Order or raise a new order before recording a Goods Receipt."
            />
          )}
        </SectionCard>

        <SectionCard title="Goods Receipt Notes (GRN) & Inspection Log" noPadding>
          <DataTable
            rows={data.goodsReceipts}
            columns={grnCols}
            rowKey={(r) => r.id}
            searchPlaceholder="Search GRN #, PO #, or supplier..."
            searchFilter={(r, q) => r.grn_number.toLowerCase().includes(q) || r.po_number.toLowerCase().includes(q) || r.supplier_name.toLowerCase().includes(q)}
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 8: THREE-WAY INVOICE MATCHING & PAYMENT APPROVAL
  // ============================================================================
  if (page === 'matching') {
    const invCols: ColumnDef<ProcurementInvoiceRow>[] = [
      {
        key: 'inv',
        header: 'Invoice / PO / GRN',
        render: (r) => (
          <div>
            <div className="font-mono font-bold text-slate-900 dark:text-white">{r.invoice_number}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {r.po_number} · {r.grn_number || 'No GRN'}
            </div>
          </div>
        ),
      },
      {
        key: 'supplier',
        header: 'Supplier & Dates',
        render: (r) => (
          <div>
            <div className="font-medium">{r.supplier_name}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Due: {r.due_date}</div>
          </div>
        ),
      },
      {
        key: 'billed',
        header: 'Total Billed',
        align: 'right',
        render: (r) => (
          <div>
            <div className="font-mono tabular-nums font-semibold">{formatIDR(r.total_billed_idr)}</div>
            {r.unapproved_charges_idr > 0 && (
              <div className="text-[10px] font-mono text-red-600">Extra: {formatIDR(r.unapproved_charges_idr)}</div>
            )}
          </div>
        ),
      },
      {
        key: 'match',
        header: '3-Way Match Status',
        render: (r) => (
          <div>
            <StatusIndicator
              kind={
                r.matching_status === 'MATCHED' || r.matching_status === 'APPROVED_WITH_EXCEPTION'
                  ? 'success'
                  : r.matching_status === 'VARIANCE_BLOCKED'
                    ? 'danger'
                    : 'warning'
              }
              label={r.matching_status}
            />
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[260px] truncate">{r.discrepancy_summary}</div>
          </div>
        ),
      },
      {
        key: 'pay',
        header: 'Payment & GL',
        render: (r) => (
          <div>
            <StatusIndicator
              kind={r.payment_status === 'PAID' ? 'success' : r.payment_status === 'BLOCKED' ? 'danger' : 'info'}
              label={r.payment_status}
            />
            {r.payment_ref && <div className="text-[10px] font-mono text-slate-500 mt-0.5">{r.payment_ref}</div>}
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Payment Action',
        align: 'right',
        render: (r) => (
          <div className="flex flex-col items-end gap-1">
            {r.payment_status !== 'PAID' && r.matching_status !== 'VARIANCE_BLOCKED' && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await apiFetch(`/api/v1/procurement/invoices/${r.id}/pay`, {
                      method: 'POST',
                      body: JSON.stringify({ execute_payment: true }),
                    });
                    await onRefresh();
                    onNotify(`Invoice ${r.invoice_number} settled via AP GL (DR 2101 / CR 1101).`);
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Payment settlement rejected');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <CreditCard className="w-3 h-3" /> Approve & Pay
              </button>
            )}
            {r.matching_status === 'VARIANCE_BLOCKED' && (
              <div className="flex items-center gap-1">
                <input
                  placeholder="Override justification..."
                  value={overrideReasonByInv[r.id] || ''}
                  onChange={(e) => setOverrideReasonByInv({ ...overrideReasonByInv, [r.id]: e.target.value })}
                  className="w-32 px-1.5 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await apiFetch(`/api/v1/procurement/invoices/${r.id}/pay`, {
                        method: 'POST',
                        body: JSON.stringify({
                          exception_override: true,
                          override_reason: overrideReasonByInv[r.id] || '',
                          execute_payment: true,
                        }),
                      });
                      await onRefresh();
                      onNotify(`Authorized exception payment posted for ${r.invoice_number}.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Exception override denied');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2 py-1 text-[11px] font-medium bg-amber-700 text-white rounded hover:bg-amber-800 whitespace-nowrap"
                >
                  Override & Pay
                </button>
              </div>
            )}
          </div>
        ),
      },
    ];

    const firstPoItem = activeInvPo?.items[0];
    return (
      <div className="space-y-4">
        <SectionCard
          title="Submit Supplier Invoice & Run Automated 3-Way Match (PO vs GRN vs Invoice)"
          subtitle={`Tolerances: Qty ±${data.config.qty_tolerance_pct}% · Price ±${data.config.price_tolerance_pct}% · Tax ±${formatIDR(data.config.tax_tolerance_idr)}. Duplicate invoice numbers per vendor are strictly blocked.`}
        >
          {activeInvPo && firstPoItem ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const invQty = invForm.billed_qty > 0 ? invForm.billed_qty : firstPoItem.received_accepted_qty || firstPoItem.ordered_qty;
                  const invPrice = invForm.billed_unit_price_idr > 0 ? invForm.billed_unit_price_idr : firstPoItem.unit_cost_idr;
                  const created = (await apiFetch('/api/v1/procurement/invoices', {
                    method: 'POST',
                    body: JSON.stringify({
                      invoice_number: invForm.invoice_number,
                      supplier_id: activeInvPo.supplier_id,
                      po_id: activeInvPo.id,
                      tax_idr: invForm.tax_idr,
                      unapproved_charges_idr: invForm.unapproved_charges_idr,
                      items: [
                        {
                          po_item_id: firstPoItem.id,
                          ingredient_id: firstPoItem.ingredient_id,
                          billed_qty: invQty,
                          billed_unit_price_idr: invPrice,
                        },
                      ],
                    }),
                  })) as { invoice_number: string; matching_status: string };
                  await onRefresh();
                  onNotify(`Submitted ${created.invoice_number}: 3-way match result = ${created.matching_status}.`);
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Invoice matching rejected');
                } finally {
                  setBusy(false);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">PO to Match</label>
                <select
                  value={activeInvPo.id}
                  onChange={(e) => {
                    const po = data.purchaseOrders.find((p) => p.id === Number(e.target.value));
                    setInvPoId(Number(e.target.value));
                    if (po?.items[0]) {
                      setInvForm((f) => ({
                        ...f,
                        tax_idr: po.tax_idr,
                        billed_qty: po.items[0].received_accepted_qty || po.items[0].ordered_qty,
                        billed_unit_price_idr: po.items[0].unit_cost_idr,
                      }));
                    }
                  }}
                  className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {data.purchaseOrders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.po_number} · {p.supplier_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Supplier Invoice #</label>
                <input
                  required
                  placeholder="INV-2026-..."
                  value={invForm.invoice_number}
                  onChange={(e) => setInvForm({ ...invForm, invoice_number: e.target.value })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Billed Qty (GRN: {firstPoItem.received_accepted_qty})</label>
                <input
                  type="number"
                  step="0.1"
                  value={invForm.billed_qty || firstPoItem.received_accepted_qty || firstPoItem.ordered_qty}
                  onChange={(e) => setInvForm({ ...invForm, billed_qty: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Billed Price (PO: {formatIDR(firstPoItem.unit_cost_idr)})</label>
                <input
                  type="number"
                  value={invForm.billed_unit_price_idr || firstPoItem.unit_cost_idr}
                  onChange={(e) => setInvForm({ ...invForm, billed_unit_price_idr: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Unapproved Charges</label>
                <input
                  type="number"
                  min="0"
                  value={invForm.unapproved_charges_idr}
                  onChange={(e) => setInvForm({ ...invForm, unapproved_charges_idr: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[34px] px-3 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <FileCheck2 className="w-3.5 h-3.5" /> Match Invoice
              </button>
            </form>
          ) : (
            <EmptyState icon={<Receipt className="w-8 h-8" />} title="No Purchase Orders" description="Create a PO to match invoices." />
          )}
        </SectionCard>

        <SectionCard title="Supplier Invoice 3-Way Match & Payment Queue" noPadding>
          <DataTable
            rows={data.supplierInvoices}
            columns={invCols}
            rowKey={(r) => r.id}
            searchPlaceholder="Search invoice #, PO #, or status..."
            searchFilter={(r, q) =>
              r.invoice_number.toLowerCase().includes(q) || r.po_number.toLowerCase().includes(q) || r.supplier_name.toLowerCase().includes(q)
            }
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 9: SUPPLIER SCORECARD & PERFORMANCE
  // ============================================================================
  if (page === 'scorecard') {
    const scoreChart = {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Composite Score', 'Quality', 'Delivery SLA'], textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 } },
      grid: { left: 40, right: 20, top: 32, bottom: 32 },
      xAxis: {
        type: 'category' as const,
        data: data.scorecards.map((s) => s.supplier_code),
        axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 11 },
      },
      yAxis: { type: 'value' as const, max: 100, axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 11 } },
      series: [
        { name: 'Composite Score', type: 'bar' as const, data: data.scorecards.map((s) => s.composite_score), itemStyle: { color: '#1d4ed8' } },
        { name: 'Quality', type: 'line' as const, data: data.scorecards.map((s) => s.quality_score), itemStyle: { color: '#16a34a' } },
        { name: 'Delivery SLA', type: 'line' as const, data: data.scorecards.map((s) => s.delivery_score), itemStyle: { color: '#d97706' } },
      ],
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <SectionCard title="Supplier Performance Scorecard Matrix" subtitle="Composite rating across Price, Quality, On-Time Delivery, Fill Completeness, Invoice Accuracy & Complaints.">
              <EChartBox option={scoreChart} height={260} />
            </SectionCard>
          </div>

          <SectionCard title="Log Supplier Complaint / Incident" subtitle="Automatically updates vendor complaint penalty and composite scorecard.">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await apiFetch(`/api/v1/procurement/suppliers/${complaintSupId}/complaints`, {
                    method: 'POST',
                    body: JSON.stringify({ note: complaintNote }),
                  });
                  await onRefresh();
                  onNotify('Supplier complaint logged and scorecard recalculated.');
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Failed to log complaint');
                } finally {
                  setBusy(false);
                }
              }}
              className="space-y-3"
            >
              <select
                aria-label="Supplier for complaint"
                value={complaintSupId}
                onChange={(e) => setComplaintSupId(Number(e.target.value))}
                className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                {data.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                value={complaintNote}
                onChange={(e) => setComplaintNote(e.target.value)}
                className="w-full p-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[34px] px-3 text-xs font-medium bg-amber-700 text-white rounded hover:bg-amber-800"
              >
                Log Incident & Recalculate
              </button>
            </form>
          </SectionCard>
        </div>

        <SectionCard title="Detailed Supplier Scorecard Breakdown">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left">Supplier</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">Quality</th>
                  <th className="py-2 text-right">Delivery SLA</th>
                  <th className="py-2 text-right">Completeness</th>
                  <th className="py-2 text-right">Invoice Acc</th>
                  <th className="py-2 text-right">Complaints</th>
                  <th className="py-2 text-right">Composite</th>
                  <th className="py-2 text-right">Refresh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.scorecards.map((sc) => (
                  <tr key={sc.id}>
                    <td className="py-2">
                      <span className="font-mono font-semibold mr-1.5">{sc.supplier_code}</span>
                      <span className="font-medium">{sc.supplier_name}</span>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">{sc.price_score.toFixed(1)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{sc.quality_score.toFixed(1)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{sc.delivery_score.toFixed(1)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{sc.completeness_score.toFixed(1)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{sc.invoice_accuracy_score.toFixed(1)}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-red-600">{sc.complaint_count}</td>
                    <td className="py-2 text-right font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400">
                      {sc.composite_score.toFixed(1)}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await apiFetch(`/api/v1/procurement/suppliers/${sc.supplier_id}/recalculate-scorecard`, { method: 'POST' });
                            await onRefresh();
                            onNotify(`Recalculated scorecard for ${sc.supplier_name}.`);
                          } catch (err) {
                            onError(err instanceof Error ? err.message : 'Recalculation failed');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                      >
                        Recalc
                      </button>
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
  // PAGE 10: PURCHASE ANALYTICS (PPV, CONCENTRATION RISK, CONFIG & ACCEPTANCE)
  // ============================================================================
  const runHealthAndTests = async () => {
    setBusy(true);
    try {
      const [h, t] = await Promise.all([
        apiFetch<{ module: string; status: string; checks: Record<string, number | boolean> }>('/api/v1/procurement/health'),
        apiFetch<{
          passed: number;
          failed: number;
          total: number;
          results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }>;
        }>('/api/v1/procurement/run-acceptance-tests', { method: 'POST' }),
      ]);
      setHealth(h);
      setTestRun(t);
      onNotify(`Procurement Acceptance Suite completed: ${t.passed}/${t.total} passed.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to run procurement tests');
    } finally {
      setBusy(false);
    }
  };

  const spendChart = {
    tooltip: { trigger: 'item' as const },
    series: [
      {
        name: 'Supplier Spend',
        type: 'pie' as const,
        radius: ['42%', '70%'],
        label: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11, formatter: '{b}: {d}%' },
        data: data.analytics.spend_by_supplier
          .filter((s) => s.total_spend_idr > 0)
          .map((s) => ({ name: s.supplier_code, value: s.total_spend_idr })),
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Purchase Price Variance (PPV)"
          value={formatIDR(data.analytics.total_ppv_idr)}
          subtext="Actual vs Standard SKU cost"
          tone={data.analytics.total_ppv_idr <= 0 ? 'success' : 'warning'}
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <StatCard
          label="Purchasing Efficiency"
          value={formatPct(data.analytics.purchasing_efficiency_pct)}
          subtext={`Std ${formatIDR(data.analytics.total_standard_spend_idr)}`}
          tone="primary"
          icon={<Award className="w-4 h-4" />}
        />
        <StatCard
          label="Top Supplier Share"
          value={formatPct(data.analytics.top_supplier_share_pct)}
          subtext={`HHI ${data.analytics.hhi_index} · ${data.analytics.concentration_risk_level}`}
          tone={data.analytics.concentration_risk_level === 'HIGH' ? 'danger' : data.analytics.concentration_risk_level === 'MODERATE' ? 'warning' : 'success'}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <StatCard
          label="Procurement Health"
          value={health ? health.status : 'Ready'}
          subtext={`${data.kpis.open_pos} Open POs · ${data.kpis.invoice_mismatches} Blocked`}
          tone={health?.status === 'HEALTHY' ? 'success' : 'primary'}
          icon={<Activity className="w-4 h-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Purchase Price Variance (PPV) by Ingredient" subtitle="PPV = (Actual Purchase Price - Standard Purchase Price) × Purchased Qty">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left">Material</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Std Spend</th>
                  <th className="py-2 text-right">Actual Spend</th>
                  <th className="py-2 text-right">PPV (IDR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.analytics.ppv_by_item.map((r) => (
                  <tr key={r.ingredient_id}>
                    <td className="py-2">
                      <span className="font-mono font-semibold mr-1.5">{r.ingredient_code}</span>
                      {r.ingredient_name}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {formatNum(r.purchased_qty, 1)} {r.unit}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatIDR(r.standard_spend_idr)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatIDR(r.actual_spend_idr)}</td>
                    <td className={`py-2 text-right font-mono tabular-nums font-bold ${r.ppv_idr > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                      {r.ppv_idr > 0 ? '+' : ''}
                      {formatIDR(r.ppv_idr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Supplier Spend Distribution & Concentration Risk" subtitle={`Herfindahl-Hirschman Index: ${data.analytics.hhi_index} (${data.analytics.concentration_risk_level})`}>
          <EChartBox option={spendChart} height={240} />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Approval Hierarchy, SoD & 3-Way Match Tolerances">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await apiFetch('/api/v1/procurement/config', { method: 'PATCH', body: JSON.stringify(cfgDraft) });
                await onRefresh();
                onNotify('Updated procurement governance thresholds & tolerances.');
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Config update failed');
              } finally {
                setBusy(false);
              }
            }}
            className="grid grid-cols-2 gap-3 text-xs"
          >
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Tier-1 PO Limit (IDR)</label>
              <input
                type="number"
                value={cfgDraft.tier1_po_limit_idr}
                onChange={(e) => setCfgDraft({ ...cfgDraft, tier1_po_limit_idr: Number(e.target.value) })}
                className="w-full min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Tier-2 PO Limit (IDR)</label>
              <input
                type="number"
                value={cfgDraft.tier2_po_limit_idr}
                onChange={(e) => setCfgDraft({ ...cfgDraft, tier2_po_limit_idr: Number(e.target.value) })}
                className="w-full min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Qty Match Tolerance (%)</label>
              <input
                type="number"
                step="0.5"
                value={cfgDraft.qty_tolerance_pct}
                onChange={(e) => setCfgDraft({ ...cfgDraft, qty_tolerance_pct: Number(e.target.value) })}
                className="w-full min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Price Match Tolerance (%)</label>
              <input
                type="number"
                step="0.5"
                value={cfgDraft.price_tolerance_pct}
                onChange={(e) => setCfgDraft({ ...cfgDraft, price_tolerance_pct: Number(e.target.value) })}
                className="w-full min-h-[32px] px-2 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <label className="col-span-2 flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={cfgDraft.enforce_sod === 1}
                onChange={(e) => setCfgDraft({ ...cfgDraft, enforce_sod: e.target.checked ? 1 : 0 })}
              />
              Enforce Segregation of Duties (Requester cannot approve PR / PO / Payment)
            </label>
            <div className="col-span-2 flex justify-end">
              <button type="submit" disabled={busy} className="px-3 py-1.5 bg-slate-900 dark:bg-blue-700 text-white rounded font-medium">
                Save Policy Rules
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Module Health & Automated Acceptance Tests (§O)"
          subtitle="Savepoint-isolated verification of PR, RFQ gates, PO revisions, partial GRN, 3-way match, duplicate invoice block, and GL sync."
          headerRight={
            <button
              type="button"
              disabled={busy}
              onClick={runHealthAndTests}
              className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Run Acceptance Suite
            </button>
          }
        >
          {testRun ? (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Result: {testRun.passed}/{testRun.total} Tests Passed
                </span>
                {health && <StatusIndicator kind={health.status === 'HEALTHY' ? 'success' : 'warning'} label={`${health.module}: ${health.status}`} />}
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {testRun.results.map((r) => (
                  <div key={r.id} className="py-1.5 flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold mr-1.5">{r.id}</span>
                      <span className="font-medium">{r.name}</span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.detail}</div>
                    </div>
                    <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={r.status} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<ClipboardCheck className="w-8 h-8" />}
              title="Ready to Verify Procurement Controls"
              description="Click 'Run Acceptance Suite' to validate every procure-to-pay control under SQLite savepoint isolation."
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
