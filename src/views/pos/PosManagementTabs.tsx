import React, { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type {
  OfflineQueuedOrderPayload,
  PaymentGatewayTxRow,
  PosAcceptanceResponse,
  PosAnalyticsResponse,
  PosCashMovement,
  PosCatalogResponse,
  PosHealthResponse,
  PosOrderStatus,
  PosSession,
  PosSyncQueueRow,
  SalesOrderDetail,
  SalesOrderSummary,
  SalesPaymentRow,
  SalesRefundRow,
} from '../../types/platform';
import {
  Activity,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  DollarSign,
  Play,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  WifiOff,
  X,
} from 'lucide-react';

// ============================================================================
// TAB 2: ORDERS & KITCHEN DISPLAY SYSTEM (KDS)
// ============================================================================
export function PosOrdersKdsTab({
  orders,
  onChanged,
}: {
  orders: SalesOrderSummary[];
  onChanged: () => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<SalesOrderDetail | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; title: string; message: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.order_status !== statusFilter) return false;
      if (channelFilter !== 'ALL' && o.channel_code !== channelFilter) return false;
      return true;
    });
  }, [orders, statusFilter, channelFilter]);

  const kdsActive = useMemo(
    () => orders.filter((o) => ['CREATED', 'CONFIRMED', 'PREPARING', 'READY'].includes(o.order_status)),
    [orders]
  );

  const loadOrderDetail = async (id: number) => {
    try {
      const d = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${id}`);
      setSelectedOrder(d);
    } catch (err) {
      setNotice({ tone: 'error', title: 'Load Error', message: err instanceof Error ? err.message : 'Unable to fetch order details' });
    }
  };

  const advanceOrder = async (orderId: number, toStatus: PosOrderStatus) => {
    setBusyId(orderId);
    setNotice(null);
    try {
      const updated = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ to_status: toStatus }),
      });
      if (selectedOrder?.id === orderId) setSelectedOrder(updated);
      setNotice({ tone: 'success', title: 'Status Updated', message: `Order #${updated.order_number} -> ${updated.order_status}` });
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Transition Blocked', message: err instanceof Error ? err.message : 'Status update failed' });
    } finally {
      setBusyId(null);
    }
  };

  const nextActionFor = (st: PosOrderStatus): { label: string; to: PosOrderStatus } | null => {
    switch (st) {
      case 'CREATED':
        return { label: 'Confirm', to: 'CONFIRMED' };
      case 'CONFIRMED':
        return { label: 'Start Prep', to: 'PREPARING' };
      case 'PREPARING':
        return { label: 'Mark Ready', to: 'READY' };
      case 'READY':
        return { label: 'Complete', to: 'COMPLETED' };
      default:
        return null;
    }
  };

  const orderCols: ColumnDef<SalesOrderSummary>[] = [
    {
      key: 'order_number',
      header: 'Order #',
      sortValue: (r) => r.order_number,
      render: (r) => (
        <button
          type="button"
          onClick={() => loadOrderDetail(r.id)}
          className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline text-left"
        >
          {r.order_number}
        </button>
      ),
    },
    { key: 'outlet', header: 'Outlet', render: (r) => <span className="text-xs">{r.outlet_name}</span> },
    { key: 'channel', header: 'Channel', render: (r) => <span className="font-mono text-xs">{r.channel_code}</span> },
    { key: 'table', header: 'Table / Queue', render: (r) => <span className="text-xs text-slate-500">{r.table_or_queue_no || '—'}</span> },
    {
      key: 'order_status',
      header: 'Fulfillment',
      render: (r) => (
        <StatusIndicator
          kind={r.order_status === 'COMPLETED' ? 'success' : r.order_status === 'CANCELLED' || r.order_status === 'REFUNDED' ? 'danger' : 'warning'}
          label={r.order_status}
        />
      ),
    },
    {
      key: 'payment_status',
      header: 'Payment',
      render: (r) => (
        <StatusIndicator
          kind={r.payment_status === 'PAID' ? 'success' : r.payment_status === 'FAILED' || r.payment_status === 'REFUNDED' ? 'danger' : 'warning'}
          label={r.payment_status}
        />
      ),
    },
    { key: 'total', header: 'Total (IDR)', align: 'right', sortValue: (r) => r.total_idr, render: (r) => formatIDR(r.total_idr) },
    {
      key: 'action',
      header: 'KDS Action',
      render: (r) => {
        const next = nextActionFor(r.order_status);
        return (
          <div className="flex items-center gap-2">
            {next && (
              <button
                type="button"
                disabled={busyId === r.id}
                onClick={() => advanceOrder(r.id, next.to)}
                className="px-2.5 py-1 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
              >
                {next.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => loadOrderDetail(r.id)}
              className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Inspect
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      {/* Live KDS Kitchen Queue Cards */}
      <SectionCard
        title="Kitchen Display System (KDS) — Live Queue"
        subtitle={`${kdsActive.length} active kitchen / counter orders in pipeline`}
      >
        {kdsActive.length === 0 ? (
          <div className="text-xs text-slate-500 py-4">No active kitchen tickets pending. Create or pay an order in the POS Terminal.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {kdsActive.map((ko) => {
              const next = nextActionFor(ko.order_status);
              return (
                <div key={ko.id} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => loadOrderDetail(ko.id)}
                      className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      {ko.order_number}
                    </button>
                    <StatusIndicator kind={ko.order_status === 'READY' ? 'success' : 'warning'} label={ko.order_status} />
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    {ko.channel_code} · {ko.table_or_queue_no || 'Counter'} · {ko.item_count ?? 1} item(s)
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="font-mono text-xs font-semibold tabular-nums">{formatIDR(ko.total_idr)}</span>
                    {next && (
                      <button
                        type="button"
                        disabled={busyId === ko.id}
                        onClick={() => advanceOrder(ko.id, next.to)}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        {next.label} →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Full Order Management Table */}
      <DataTable
        rows={filtered}
        columns={orderCols}
        rowKey={(r) => r.id}
        searchPlaceholder="Search order number, customer, cashier..."
        searchFilter={(r, q) =>
          r.order_number.toLowerCase().includes(q) ||
          (r.customer_name || '').toLowerCase().includes(q) ||
          r.cashier_name.toLowerCase().includes(q)
        }
        toolbarRight={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            >
              <option value="ALL">All Statuses</option>
              {['CREATED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'HOLD', 'CANCELLED', 'REFUNDED'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            >
              <option value="ALL">All Channels</option>
              {['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'DRIVE_THRU', 'QR_ORDER', 'THIRD_PARTY'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        }
      />

      {/* Order Detail + Immutable Status History Drawer Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-2xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-bold font-mono text-slate-900 dark:text-white">{selectedOrder.order_number}</h4>
                <div className="text-slate-500">
                  {selectedOrder.outlet_name} · {selectedOrder.channel_code} · Cashier: {selectedOrder.cashier_name}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)}><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Order Items</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded p-2.5">
                {selectedOrder.items.map((it) => (
                  <div key={it.id} className="py-1.5 flex justify-between gap-2">
                    <div>
                      <span className="font-semibold">{it.qty}× {it.product_name}</span>
                      {it.variant_name && <span className="text-slate-500"> ({it.variant_name})</span>}
                      {it.modifiers.map((m) => (
                        <div key={m.id} className="text-[11px] text-slate-500">+ {m.modifier_name}</div>
                      ))}
                    </div>
                    <span className="font-mono tabular-nums font-semibold">{formatIDR(it.line_net_idr)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-950 p-3 rounded border border-slate-200 dark:border-slate-800">
              <div><div className="text-slate-500">Subtotal</div><div className="font-mono font-semibold">{formatIDR(selectedOrder.subtotal_idr)}</div></div>
              <div><div className="text-slate-500">Discounts</div><div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">-{formatIDR(selectedOrder.total_discount_idr)}</div></div>
              <div><div className="text-slate-500">Tax</div><div className="font-mono font-semibold">{formatIDR(selectedOrder.tax_idr)}</div></div>
              <div><div className="text-slate-500">Total / Paid</div><div className="font-mono font-bold">{formatIDR(selectedOrder.total_idr)} / {formatIDR(selectedOrder.paid_idr)}</div></div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Immutable Status Timeline</div>
              <div className="space-y-1">
                {selectedOrder.history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70">
                    <div>
                      <span className="font-mono font-semibold">{h.from_status ? `${h.from_status} → ` : ''}{h.to_status}</span>
                      <span className="text-slate-500"> · {h.note} ({h.changed_by})</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">{h.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB 3: PAYMENTS, GATEWAY VERIFICATION, VOID & REFUND LEDGER
// ============================================================================
export function PosPaymentsRefundsTab({
  payments,
  gatewayLogs,
  refunds,
  onChanged,
}: {
  payments: SalesPaymentRow[];
  gatewayLogs: PaymentGatewayTxRow[];
  refunds: SalesRefundRow[];
  onChanged: () => Promise<void>;
}) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; title: string; message: string } | null>(null);

  const handleToggleReconcile = async (pay: SalesPaymentRow, verifyPending = false) => {
    try {
      await apiFetch(`/api/v1/pos/payments/${pay.id}/reconcile`, {
        method: 'PATCH',
        body: JSON.stringify(verifyPending ? { verify_pending: true } : { reconciled: pay.reconciled !== 1 }),
      });
      setNotice({
        tone: 'success',
        title: verifyPending ? 'Offline Non-Cash Payment Verified' : 'Reconciliation Updated',
        message: `Payment ${pay.payment_ref} updated cleanly.`,
      });
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Action Failed', message: err instanceof Error ? err.message : 'Unable to update payment' });
    }
  };

  const payCols: ColumnDef<SalesPaymentRow>[] = [
    { key: 'ref', header: 'Payment Ref', render: (r) => <span className="font-mono text-xs font-semibold">{r.payment_ref}</span> },
    { key: 'order', header: 'Order #', render: (r) => <span className="font-mono text-xs">{r.order_number}</span> },
    { key: 'method', header: 'Method', render: (r) => <span className="font-mono text-xs">{r.payment_method_code}</span> },
    { key: 'amount', header: 'Amount', align: 'right', sortValue: (r) => r.amount_idr, render: (r) => formatIDR(r.amount_idr) },
    { key: 'fee', header: 'MDR Fee', align: 'right', render: (r) => formatIDR(r.gateway_fee_idr) },
    {
      key: 'status',
      header: 'Settlement',
      render: (r) => (
        <StatusIndicator
          kind={r.settlement_status === 'SETTLED' ? 'success' : r.settlement_status === 'FAILED' ? 'danger' : 'warning'}
          label={r.settlement_status}
        />
      ),
    },
    {
      key: 'reconciled',
      header: 'Reconciliation',
      render: (r) =>
        r.settlement_status === 'PENDING_VERIFICATION' ? (
          <button
            type="button"
            onClick={() => handleToggleReconcile(r, true)}
            className="px-2.5 py-1 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
          >
            Verify & Settle
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleToggleReconcile(r, false)}
            className={`px-2 py-1 text-xs font-medium rounded border whitespace-nowrap ${
              r.reconciled === 1
                ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
            }`}
          >
            {r.reconciled === 1 ? 'Reconciled ✓' : 'Mark Reconciled'}
          </button>
        ),
    },
  ];

  const refundCols: ColumnDef<SalesRefundRow>[] = [
    { key: 'num', header: 'Refund #', render: (r) => <span className="font-mono text-xs font-semibold">{r.refund_number}</span> },
    { key: 'order', header: 'Order #', render: (r) => <span className="font-mono text-xs">{r.order_number}</span> },
    { key: 'type', header: 'Type', render: (r) => <span className="font-mono text-xs">{r.refund_type}</span> },
    { key: 'amt', header: 'Refund Amount', align: 'right', render: (r) => formatIDR(r.refund_amount_idr) },
    { key: 'tax', header: 'Tax Reversed', align: 'right', render: (r) => formatIDR(r.tax_reversal_idr) },
    { key: 'reason', header: 'Reason & Approver', render: (r) => <span className="text-xs">{r.reason} ({r.approved_by})</span> },
    { key: 'je', header: 'GL Reversal', render: (r) => <span className="font-mono text-xs">{r.reversal_journal_entry_id ? `JE #${r.reversal_journal_entry_id}` : '—'}</span> },
  ];

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      <SectionCard title="Payment Settlement & Reconciliation Ledger" subtitle="Never marks failed or unverified offline non-cash payments as SETTLED">
        <DataTable
          rows={payments}
          columns={payCols}
          rowKey={(r) => r.id}
          searchPlaceholder="Search payment ref, order #, method..."
          searchFilter={(r, q) =>
            r.payment_ref.toLowerCase().includes(q) ||
            (r.order_number || '').toLowerCase().includes(q) ||
            r.payment_method_code.toLowerCase().includes(q)
          }
        />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Controlled Void & Refund Audit Ledger" subtitle="Immutable refund records linked to balanced GL reversal entries">
          <DataTable rows={refunds} columns={refundCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>

        <SectionCard title="Payment Gateway Verification Log" subtitle="Midtrans QRIS / Xendit EDC / VA verification trail">
          <DataTable
            rows={gatewayLogs}
            rowKey={(r) => r.id}
            pageSize={6}
            columns={[
              { key: 'ref', header: 'Gateway Ref', render: (r) => <span className="font-mono text-xs">{r.gateway_tx_ref}</span> },
              { key: 'prov', header: 'Provider', render: (r) => <span className="text-xs">{r.provider_code}</span> },
              { key: 'amt', header: 'Amount', align: 'right', render: (r) => formatIDR(r.amount_idr) },
              {
                key: 'st',
                header: 'Status',
                render: (r) => (
                  <StatusIndicator
                    kind={r.gateway_status === 'VERIFIED' ? 'success' : r.gateway_status === 'INITIATED' ? 'warning' : 'danger'}
                    label={r.gateway_status}
                  />
                ),
              },
            ]}
          />
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 4: CASHIER SESSIONS & DRAWER RECONCILIATION
// ============================================================================
export function PosSessionsCashTab({
  catalog,
  sessions,
  movements,
  selectedOutletId,
  onChanged,
}: {
  catalog: PosCatalogResponse;
  sessions: PosSession[];
  movements: PosCashMovement[];
  selectedOutletId: number;
  onChanged: () => Promise<void>;
}) {
  const [openingCash, setOpeningCash] = useState('2500000');
  const [cashierName, setCashierName] = useState('Sari Dewi');
  const [moveType, setMoveType] = useState<'CASH_IN' | 'CASH_OUT' | 'SAFE_DROP'>('SAFE_DROP');
  const [moveAmt, setMoveAmt] = useState('500000');
  const [moveReason, setMoveReason] = useState('Mid-shift vault drop');
  const [actualCloseCash, setActualCloseCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('End of shift drawer count verified');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; title: string; message: string } | null>(null);

  const openSession = sessions.find((s) => s.outlet_id === selectedOutletId && s.status === 'OPEN') ?? sessions.find((s) => s.status === 'OPEN') ?? null;

  const handleOpenShift = async () => {
    try {
      await apiFetch('/api/v1/pos/sessions/open', {
        method: 'POST',
        body: JSON.stringify({ outlet_id: selectedOutletId, cashier_name: cashierName, opening_cash_idr: Number(openingCash) }),
      });
      setNotice({ tone: 'success', title: 'Shift Opened', message: `Opening float ${formatIDR(Number(openingCash))} logged.` });
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Open Shift Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const handleCashMovement = async () => {
    if (!openSession) return;
    try {
      await apiFetch(`/api/v1/pos/sessions/${openSession.id}/cash-movement`, {
        method: 'POST',
        body: JSON.stringify({ movement_type: moveType, amount_idr: Number(moveAmt), reason: moveReason }),
      });
      setNotice({ tone: 'success', title: 'Drawer Movement Logged', message: `${moveType} of ${formatIDR(Number(moveAmt))} recorded.` });
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Movement Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const handleCloseShift = async () => {
    if (!openSession) return;
    try {
      const actual = Number(actualCloseCash || openSession.expected_cash_idr);
      const res = await apiFetch<PosSession>(`/api/v1/pos/sessions/${openSession.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ actual_cash_idr: actual, closing_notes: closeNotes }),
      });
      setNotice({
        tone: 'success',
        title: 'Shift Closed & Reconciled',
        message: `Expected ${formatIDR(res.expected_cash_idr)} vs Actual ${formatIDR(res.actual_cash_idr ?? 0)} -> Variance ${formatIDR(res.cash_variance_idr ?? 0)}`,
      });
      setActualCloseCash('');
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Close Shift Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="1. Open New Cashier Shift" subtitle="Initialize shift cash drawer float">
          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Outlet</label>
              <div className="font-semibold text-slate-900 dark:text-white">
                {catalog.outlets.find((o) => o.id === selectedOutletId)?.name ?? 'Selected Outlet'}
              </div>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Cashier Name</label>
              <input type="text" value={cashierName} onChange={(e) => setCashierName(e.target.value)} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Opening Cash Float (IDR)</label>
              <input type="number" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="button" onClick={handleOpenShift} className="w-full py-2 rounded bg-blue-700 text-white font-semibold hover:bg-blue-800">
              Open Cashier Shift
            </button>
          </div>
        </SectionCard>

        <SectionCard title="2. Drawer Cash In / Out / Safe Drop" subtitle={openSession ? `Active: ${openSession.session_code}` : 'No open session'}>
          <div className="space-y-2.5 text-xs">
            <select value={moveType} onChange={(e) => setMoveType(e.target.value as typeof moveType)} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
              <option value="SAFE_DROP">SAFE_DROP (Vault Drop)</option>
              <option value="CASH_IN">CASH_IN (Petty Top-Up)</option>
              <option value="CASH_OUT">CASH_OUT (Drawer Payout)</option>
            </select>
            <input type="number" value={moveAmt} onChange={(e) => setMoveAmt(e.target.value)} placeholder="Amount (IDR)" className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            <input type="text" value={moveReason} onChange={(e) => setMoveReason(e.target.value)} placeholder="Reason / Voucher #" className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            <button type="button" disabled={!openSession} onClick={handleCashMovement} className="w-full py-2 rounded bg-slate-900 dark:bg-blue-700 text-white font-semibold disabled:opacity-40">
              Record Cash Movement
            </button>
          </div>
        </SectionCard>

        <SectionCard title="3. Close & Reconcile Shift" subtitle="Auto-syncs daily_checklists & GL cash variance">
          {openSession ? (
            <div className="space-y-2.5 text-xs">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 font-mono">
                <div className="flex justify-between"><span>Expected Cash:</span><strong>{formatIDR(openSession.expected_cash_idr)}</strong></div>
                <div className="flex justify-between"><span>Cash Sales:</span><span>{formatIDR(openSession.total_cash_sales_idr)}</span></div>
                <div className="flex justify-between"><span>Non-Cash Sales:</span><span>{formatIDR(openSession.total_noncash_sales_idr)}</span></div>
              </div>
              <input type="number" value={actualCloseCash} onChange={(e) => setActualCloseCash(e.target.value)} placeholder={`Actual counted cash (e.g. ${openSession.expected_cash_idr})`} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              <input type="text" value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} placeholder="Closing verification notes" className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              <button type="button" onClick={handleCloseShift} className="w-full py-2 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800">
                Close & Reconcile Shift
              </button>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">Open a shift first to reconcile closing cash.</div>
          )}
        </SectionCard>
      </div>

      <DataTable
        rows={sessions}
        rowKey={(r) => r.id}
        columns={[
          { key: 'code', header: 'Session', render: (r) => <span className="font-mono text-xs font-bold">{r.session_code}</span> },
          { key: 'outlet', header: 'Outlet', render: (r) => <span className="text-xs">{r.outlet_name}</span> },
          { key: 'cashier', header: 'Cashier', render: (r) => <span className="text-xs">{r.cashier_name}</span> },
          { key: 'exp', header: 'Expected Cash', align: 'right', render: (r) => formatIDR(r.expected_cash_idr) },
          { key: 'act', header: 'Actual Cash', align: 'right', render: (r) => (r.actual_cash_idr !== null ? formatIDR(r.actual_cash_idr) : '—') },
          {
            key: 'var',
            header: 'Variance',
            align: 'right',
            render: (r) =>
              r.cash_variance_idr !== null ? (
                <span className={r.cash_variance_idr < 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400'}>
                  {formatIDR(r.cash_variance_idr)}
                </span>
              ) : (
                '—'
              ),
          },
          { key: 'st', header: 'Status', render: (r) => <StatusIndicator kind={r.status === 'RECONCILED' ? 'success' : 'warning'} label={r.status} /> },
        ]}
      />

      <SectionCard title="Cash Drawer Movement Audit Trail" subtitle="Opening floats, safe drops, cash-in/out & cash refund payouts">
        <DataTable
          rows={movements}
          rowKey={(r) => r.id}
          pageSize={6}
          columns={[
            { key: 'type', header: 'Movement Type', render: (r) => <span className="font-mono text-xs font-semibold">{r.movement_type}</span> },
            { key: 'amt', header: 'Amount', align: 'right', render: (r) => formatIDR(r.amount_idr) },
            { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs">{r.reason}</span> },
            { key: 'actor', header: 'Actor', render: (r) => <span className="text-xs">{r.actor_name}</span> },
            { key: 'time', header: 'Timestamp', render: (r) => <span className="font-mono text-[11px] text-slate-400">{r.created_at}</span> },
          ]}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// TAB 5: OFFLINE POS SYNC CENTER
// ============================================================================
export function PosOfflineSyncTab({
  localQueue,
  serverQueue,
  onSyncAllLocal,
  onClearSyncedLocal,
  onChanged,
}: {
  localQueue: OfflineQueuedOrderPayload[];
  serverQueue: PosSyncQueueRow[];
  onSyncAllLocal: () => Promise<void>;
  onClearSyncedLocal: () => void;
  onChanged: () => Promise<void>;
}) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'error'; title: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRetryServerRow = async (id: number) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ result: { status: string; message: string } }>(`/api/v1/pos/sync-queue/${id}/retry`, {
        method: 'POST',
      });
      setNotice({
        tone: res.result.status === 'SYNCED' || res.result.status === 'DUPLICATE_SKIPPED' ? 'success' : 'warning',
        title: `Retry Result: ${res.result.status}`,
        message: res.result.message,
      });
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Retry Failed', message: err instanceof Error ? err.message : 'Retry failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestDuplicate = async () => {
    if (serverQueue.length === 0) {
      setNotice({ tone: 'warning', title: 'No Sync History Yet', message: 'Queue and sync an offline order first to test duplicate idempotency protection.' });
      return;
    }
    const target = serverQueue[0];
    setBusy(true);
    try {
      const parsed = JSON.parse(target.payload_json);
      const res = await apiFetch<{ results: Array<{ status: string; message: string }> }>('/api/v1/pos/sync', {
        method: 'POST',
        body: JSON.stringify({ items: [parsed] }),
      });
      setNotice({
        tone: 'success',
        title: `Idempotency Check: ${res.results[0]?.status}`,
        message: res.results[0]?.message || 'Duplicate blocked cleanly.',
      });
    } catch (err) {
      setNotice({ tone: 'error', title: 'Test Failed', message: err instanceof Error ? err.message : 'Error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      <SectionCard
        title="Browser Local Offline Queue (localStorage)"
        subtitle="Orders created while offline persist across browser reloads and sync idempotently when connection returns"
        headerRight={
          <div className="flex items-center gap-2">
            {localQueue.length > 0 && (
              <button
                type="button"
                onClick={onClearSyncedLocal}
                className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Clear Local Queue
              </button>
            )}
            <button
              type="button"
              disabled={localQueue.length === 0 || busy}
              onClick={onSyncAllLocal}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync All ({localQueue.length})</span>
            </button>
          </div>
        }
      >
        {localQueue.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
            <WifiOff className="w-5 h-5 opacity-60" />
            <span>No pending orders in browser offline cache. Toggle &ldquo;Offline Mode&rdquo; in POS Terminal to create offline orders.</span>
          </div>
        ) : (
          <DataTable
            rows={localQueue}
            rowKey={(r) => r.idempotency_key}
            columns={[
              { key: 'ref', header: 'Local Ref', render: (r) => <span className="font-mono text-xs font-bold">{r.local_order_ref}</span> },
              { key: 'outlet', header: 'Outlet', render: (r) => <span className="text-xs">{r.outlet_name}</span> },
              { key: 'ch', header: 'Channel', render: (r) => <span className="font-mono text-xs">{r.order.channel_code}</span> },
              { key: 'est', header: 'Est. Total', align: 'right', render: (r) => formatIDR(r.total_estimated_idr) },
              { key: 'idemp', header: 'Idempotency Key', render: (r) => <span className="font-mono text-[11px] text-slate-500">{r.idempotency_key}</span> },
            ]}
          />
        )}
      </SectionCard>

      <SectionCard
        title="Server Offline Sync Log & Conflict Dashboard"
        subtitle="Audit log of synced, conflicted, and retried offline POS submissions"
        headerRight={
          <button
            type="button"
            disabled={busy}
            onClick={handleTestDuplicate}
            className="px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Test Duplicate Idempotency
          </button>
        }
      >
        <DataTable
          rows={serverQueue}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ref', header: 'Local Ref', render: (r) => <span className="font-mono text-xs font-semibold">{r.local_order_ref}</span> },
            { key: 'idemp', header: 'Idempotency Key', render: (r) => <span className="font-mono text-[11px]">{r.idempotency_key}</span> },
            {
              key: 'st',
              header: 'Sync Status',
              render: (r) => <StatusIndicator kind={r.sync_status === 'SYNCED' ? 'success' : r.sync_status === 'PENDING' ? 'warning' : 'danger'} label={r.sync_status} />,
            },
            { key: 'retries', header: 'Retries', align: 'right', render: (r) => formatNum(r.retry_count) },
            { key: 'err', header: 'Error / Resolution', render: (r) => <span className="text-xs text-slate-500">{r.error_message || (r.resolved_order_id ? `Order ID #${r.resolved_order_id}` : '—')}</span> },
            {
              key: 'act',
              header: 'Action',
              render: (r) =>
                r.sync_status !== 'SYNCED' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRetryServerRow(r.id)}
                    className="px-2.5 py-1 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800"
                  >
                    Retry Sync
                  </button>
                ) : (
                  <span className="text-xs text-emerald-700 dark:text-emerald-400">Clean</span>
                ),
            },
          ]}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// TAB 6: ANALYTICS, CONFIGURABLE SETTINGS, HEALTH MONITOR & 11 ACCEPTANCE TESTS
// ============================================================================
export function PosAnalyticsHealthTab({
  catalog,
  analytics,
  health,
  darkMode,
  onChanged,
}: {
  catalog: PosCatalogResponse;
  analytics: PosAnalyticsResponse | null;
  health: PosHealthResponse | null;
  darkMode: boolean;
  onChanged: () => Promise<void>;
}) {
  const [settingsForm, setSettingsForm] = useState({
    tax_code: catalog.settings.tax_code,
    tax_rate_pct: catalog.settings.tax_rate_pct,
    service_charge_pct: catalog.settings.service_charge_pct,
    max_cashier_discount_pct: catalog.settings.max_cashier_discount_pct,
    max_cashier_discount_idr: catalog.settings.max_cashier_discount_idr,
    max_cashier_refund_idr: catalog.settings.max_cashier_refund_idr,
    allow_offline_noncash: catalog.settings.allow_offline_noncash === 1,
  });
  const [testSuite, setTestSuite] = useState<PosAcceptanceResponse | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; title: string; message: string } | null>(null);

  const handleSaveSettings = async () => {
    try {
      await apiFetch('/api/v1/pos/settings', {
        method: 'PATCH',
        body: JSON.stringify(settingsForm),
      });
      setNotice({ tone: 'success', title: 'POS Settings Saved', message: 'Tax, discount threshold, refund approval & offline rules updated.' });
      await onChanged();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Save Error', message: err instanceof Error ? err.message : 'Unable to save settings' });
    }
  };

  const handleRunTests = async () => {
    setRunningTests(true);
    setNotice(null);
    try {
      const res = await apiFetch<PosAcceptanceResponse>('/api/v1/pos/run-acceptance-tests', { method: 'POST' });
      setTestSuite(res);
      setNotice({
        tone: res.passed === res.total ? 'success' : 'error',
        title: `Acceptance Suite: ${res.passed}/${res.total} Passed`,
        message: 'Executed inside isolated SQLite SAVEPOINT without polluting operational ledger.',
      });
    } catch (err) {
      setNotice({ tone: 'error', title: 'Test Runner Error', message: err instanceof Error ? err.message : 'Failed to run tests' });
    } finally {
      setRunningTests(false);
    }
  };

  const channelChartOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 48, right: 16, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: (analytics?.byChannel ?? []).map((c) => c.channel_code) },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Net Sales (IDR)',
          type: 'bar' as const,
          data: (analytics?.byChannel ?? []).map((c) => c.net_sales_idr),
          itemStyle: { color: '#1d4ed8', borderRadius: [4, 4, 0, 0] },
        },
      ],
    }),
    [analytics]
  );

  const paymentChartOpt = useMemo(
    () => ({
      tooltip: { trigger: 'item' as const },
      series: [
        {
          name: 'Settled Volume',
          type: 'pie' as const,
          radius: ['42%', '72%'],
          data: (analytics?.byPaymentMethod ?? []).map((p) => ({ name: p.payment_method_code, value: p.settled_idr })),
        },
      ],
    }),
    [analytics]
  );

  const gapAuditRows = [
    { area: 'POS Terminal Cart, Variants, Modifiers & Combo BOM', classification: 'UPGRADED', detail: 'Extended legacy single-SKU pos_transactions into multi-item sales_orders + product_variants + product_modifiers + combo_items_json.' },
    { area: 'Order Lifecycle & Kitchen Display (KDS)', classification: 'NEW_MODULE', detail: 'Added HOLD -> CREATED -> CONFIRMED -> PREPARING -> READY -> COMPLETED + CANCELLED/REFUNDED state machine & immutable history.' },
    { area: 'Split, Partial & Gateway Verification', classification: 'NEW_MODULE', detail: 'Added payment_methods MDR fees, split/partial payments, and strict gateway VERIFIED/FAILED/TIMEOUT settlement guard.' },
    { area: 'Cashier Sessions & Cash Variance GL', classification: 'INTEGRATED', detail: 'Added pos_sessions + cash movements synced to existing daily_checklists & balanced POS_VARIANCE journal_entries.' },
    { area: 'Offline POS Queue & Idempotent Sync', classification: 'NEW_MODULE', detail: 'Added localStorage persistent offline cart queue + pos_sync_queue idempotency deduplication & non-cash verification hold.' },
    { area: 'Inventory BOM & Accounting Double-Entry', classification: 'INTEGRATED', detail: 'Reused recipes, ingredients, stock_movements, journal_entries, tax_records, and Management Intelligence REC-07/REC-08.' },
  ];

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      {/* KPI Row */}
      {analytics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Net POS Sales (After Refunds)" value={formatIDR(analytics.kpis.net_sales_idr, true)} subtext={`Gross ${formatIDR(analytics.kpis.gross_sales_idr, true)}`} tone="primary" icon={<DollarSign className="w-4 h-4" />} />
          <StatCard label="Completed / Active Orders" value={`${analytics.kpis.completed_orders} / ${analytics.kpis.active_orders}`} subtext={`Held: ${analytics.kpis.held_orders} · Void/Ref: ${analytics.kpis.void_refund_orders}`} tone="success" icon={<ClipboardCheck className="w-4 h-4" />} />
          <StatCard label="Average Order Value (AOV)" value={formatIDR(analytics.kpis.aov_idr)} subtext={`Discounts: ${formatIDR(analytics.kpis.total_discounts_idr, true)}`} tone="default" icon={<Activity className="w-4 h-4" />} />
          <StatCard label="PBJT Tax & Gateway MDR" value={formatIDR(analytics.kpis.total_tax_idr, true)} subtext={`Gateway Fees: ${formatIDR(analytics.kpis.total_gateway_fees_idr)}`} tone="warning" icon={<ShieldCheck className="w-4 h-4" />} />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Net Sales by Order Channel" subtitle="Dine-In, Takeaway, Delivery, Drive-Thru, QR & Third-Party">
          <EChartBox option={channelChartOpt} height={260} darkMode={darkMode} isEmpty={!analytics?.byChannel.length} />
        </SectionCard>
        <SectionCard title="Settled Payment Mix" subtitle="Verified Cash, QRIS, Card, Transfer & E-Wallet">
          <EChartBox option={paymentChartOpt} height={260} darkMode={darkMode} isEmpty={!analytics?.byPaymentMethod.length} />
        </SectionCard>
      </div>

      {/* Top SKUs & Module Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Top Selling POS Menu Items" subtitle="Ranked by net sales contribution">
          <DataTable
            rows={analytics?.topItems ?? []}
            rowKey={(r) => r.sku}
            pageSize={6}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs font-semibold">{r.sku}</span> },
              { key: 'name', header: 'Item', render: (r) => <span className="text-xs">{r.product_name}</span> },
              { key: 'qty', header: 'Units', align: 'right', render: (r) => formatNum(r.total_qty) },
              { key: 'rev', header: 'Net Sales', align: 'right', render: (r) => formatIDR(r.net_sales_idr) },
            ]}
          />
        </SectionCard>

        <SectionCard title="POS Tax, Discount, Refund & Offline Policy" subtitle="Persisted in pos_module_settings (RBAC-enforced)">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Tax Rate % ({settingsForm.tax_code})</label>
              <input type="number" step="0.5" value={settingsForm.tax_rate_pct} onChange={(e) => setSettingsForm((p) => ({ ...p, tax_rate_pct: Number(e.target.value) }))} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Service Charge %</label>
              <input type="number" step="0.5" value={settingsForm.service_charge_pct} onChange={(e) => setSettingsForm((p) => ({ ...p, service_charge_pct: Number(e.target.value) }))} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Cashier Max Discount %</label>
              <input type="number" value={settingsForm.max_cashier_discount_pct} onChange={(e) => setSettingsForm((p) => ({ ...p, max_cashier_discount_pct: Number(e.target.value) }))} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Cashier Max Refund (IDR)</label>
              <input type="number" value={settingsForm.max_cashier_refund_idr} onChange={(e) => setSettingsForm((p) => ({ ...p, max_cashier_refund_idr: Number(e.target.value) }))} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 mt-3 cursor-pointer">
            <input type="checkbox" checked={settingsForm.allow_offline_noncash} onChange={(e) => setSettingsForm((p) => ({ ...p, allow_offline_noncash: e.target.checked }))} />
            <span>Allow offline non-cash auto-settlement (recommended OFF for strict gateway verification)</span>
          </label>
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={handleSaveSettings} className="px-4 py-1.5 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Save POS Policy
            </button>
          </div>
        </SectionCard>
      </div>

      {/* Live Module Health + 11 Acceptance Tests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="POS Module Health Monitor"
          subtitle={health ? `Overall: ${health.overallStatus} · Checked ${new Date(health.checkedAt).toLocaleTimeString()}` : 'Checking...'}
        >
          <div className="space-y-2 text-xs">
            {health?.checks.map((chk) => (
              <div key={chk.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{chk.name}</div>
                  <div className="text-[11px] text-slate-500">{chk.detail}</div>
                </div>
                <StatusIndicator kind={chk.status === 'PASS' ? 'success' : chk.status === 'WARN' ? 'warning' : 'danger'} label={chk.status} />
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Automated Acceptance Test Suite (11 Cases)"
          subtitle="Runs isolated SAVEPOINT verification of orders, modifiers, split/fail payments, void/refund, offline idempotency, BOM, GL & cash variance"
          headerRight={
            <button
              type="button"
              disabled={runningTests}
              onClick={handleRunTests}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningTests ? 'Running...' : 'Run 11 Acceptance Tests'}</span>
            </button>
          }
        >
          {!testSuite ? (
            <div className="py-6 text-center text-xs text-slate-500">Click &ldquo;Run 11 Acceptance Tests&rdquo; to execute full verification suite.</div>
          ) : (
            <div className="space-y-1.5 text-xs max-h-72 overflow-y-auto">
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 pb-1">
                Passed {testSuite.passed} / {testSuite.total} tests
              </div>
              {testSuite.results.map((t) => (
                <div key={t.testId} className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      <span className="font-mono text-blue-700 dark:text-blue-400">{t.testId}</span> · {t.name}
                    </div>
                    <div className="text-[11px] text-slate-500">{t.details}</div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-400">{t.durationMs}ms</span>
                    <StatusIndicator kind={t.status === 'PASS' ? 'success' : 'danger'} label={t.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Gap Analysis & Quick User Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Repository Audit & Integration Summary" subtitle="Mapped against the existing RasaOps schema and calculation engines">
          <div className="space-y-2 text-xs">
            {gapAuditRows.map((g) => (
              <div key={g.area} className="py-1.5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{g.area}</span>
                  <span className="font-mono text-[11px] text-blue-700 dark:text-blue-400">{g.classification}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{g.detail}</div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="POS Operator Quick Guide" subtitle="Daily cashier, kitchen & manager workflow">
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            <li><strong>Open Shift</strong> in Cashier Sessions with opening cash float before taking counter cash orders.</li>
            <li><strong>Build Order</strong> by tapping menu cards, scanning barcodes (`Enter`), selecting variants/modifiers, or adding Combo Hemat!</li>
            <li><strong>Shortcuts</strong>: Press <kbd className="font-mono px-1 border rounded">F2</kbd> Hold, <kbd className="font-mono px-1 border rounded">F3</kbd> Discount, <kbd className="font-mono px-1 border rounded">F4</kbd> Void Unpaid, <kbd className="font-mono px-1 border rounded">F5</kbd> Refund Paid.</li>
            <li><strong>Checkout & Receipt</strong>: Select Cash, QRIS, Card, Transfer, E-Wallet, or Split Pay; settled orders deplete BOM inventory and post GL automatically.</li>
            <li><strong>Offline Resilience</strong>: Orders saved in Offline Mode queue in browser storage and sync idempotently without duplicates; offline non-cash payments await manual verification.</li>
          </ol>
        </SectionCard>
      </div>
    </div>
  );
}
