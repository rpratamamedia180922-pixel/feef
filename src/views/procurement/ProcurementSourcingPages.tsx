import React, { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { EmptyState, FeedbackBanner, SectionCard, StatusIndicator } from '../../components/ui';
import type {
  Outlet,
  ProcurementOverviewResponse,
  ProcurementRequisitionRow,
  ProcurementRfqRow,
  ProcurementSupplierRow,
  UserRole,
} from '../../types/platform';
import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  FilePlus2,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';

export type SourcingPageId = 'requisitions' | 'suppliers' | 'rfq' | 'comparison';

interface Props {
  page: SourcingPageId;
  data: ProcurementOverviewResponse;
  outlets: Outlet[];
  ingredients: Array<{ id: number; code: string; name: string; unit: string; unit_cost_idr: number }>;
  warehouses: Array<{ id: number; code: string; name: string }>;
  activeRole: UserRole;
  darkMode: boolean;
  onRefresh: () => Promise<void>;
  onNavigatePage: (page: 'overview' | 'requisitions' | 'suppliers' | 'rfq' | 'comparison' | 'purchase_orders' | 'receiving' | 'matching' | 'scorecard' | 'analytics') => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function ProcurementSourcingPages({
  page,
  data,
  outlets,
  ingredients,
  warehouses,
  activeRole,
  darkMode,
  onRefresh,
  onNavigatePage,
  onNotify,
  onError,
}: Props) {
  const [busy, setBusy] = useState(false);

  // Page 2: Purchase Requisition Form
  const [prForm, setPrForm] = useState({
    trigger_source: 'STOCK_SHORTAGE' as ProcurementRequisitionRow['trigger_source'],
    outlet_id: outlets[0]?.id ?? 1,
    warehouse_id: warehouses[0]?.id ?? 1,
    department: 'Kitchen Operations',
    required_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    priority: 'URGENT' as 'NORMAL' | 'URGENT' | 'CRITICAL',
    reason: 'Replenish safety stock buffer ahead of peak service',
  });
  const [prLines, setPrLines] = useState<Array<{ ingredient_id: number; requested_qty: number }>>([
    { ingredient_id: ingredients[0]?.id ?? 1, requested_qty: 60 },
  ]);

  // Page 3: Supplier Directory + Bank Details / Inspection
  const [selectedSupId, setSelectedSupId] = useState<number>(data.suppliers[0]?.id ?? 0);
  const [supForm, setSupForm] = useState({
    name: '',
    legal_name: '',
    category: 'Proteins & Poultry',
    npwp_tax_id: '',
    city: 'Jakarta',
    phone: '+62-21-5550199',
    email: 'vendor@supply.id',
    lead_time_days: 2,
    payment_terms_days: 14,
    bank_name: 'Bank Mandiri',
    bank_account_number: '',
    bank_account_holder: '',
    contact_name: '',
  });
  const [bankEditForm, setBankEditForm] = useState({ bank_name: '', bank_account_number: '', bank_account_holder: '' });

  // Page 4: RFQ & Quotation Submission
  const [rfqForm, setRfqForm] = useState({
    requisition_id: '',
    title: 'Multi-Vendor Ingredient Quotation Tender',
    outlet_id: outlets[0]?.id ?? 1,
    required_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    max_acceptable_lead_days: 3,
    min_quality_score: 75,
    ingredient_id: ingredients[0]?.id ?? 1,
    requested_qty: 100,
  });
  const [selectedRfqId, setSelectedRfqId] = useState<number>(data.rfqs[0]?.id ?? 0);
  const activeRfq = useMemo<ProcurementRfqRow | undefined>(
    () => data.rfqs.find((r) => r.id === selectedRfqId) ?? data.rfqs[0],
    [data.rfqs, selectedRfqId]
  );
  const [quoteForm, setQuoteForm] = useState({
    supplier_id: data.suppliers[0]?.id ?? 1,
    quoted_lead_time_days: 2,
    shipping_cost_idr: 100000,
    payment_terms_days: 14,
    valid_until: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    notes: '',
    unitPrices: {} as Record<number, number>,
  });

  const selectedSupplier = useMemo<ProcurementSupplierRow | undefined>(
    () => data.suppliers.find((s) => s.id === selectedSupId) ?? data.suppliers[0],
    [data.suppliers, selectedSupId]
  );

  // ============================================================================
  // PAGE 2: PURCHASE REQUISITION
  // ============================================================================
  if (page === 'requisitions') {
    const prCols: ColumnDef<ProcurementRequisitionRow>[] = [
      {
        key: 'pr_number',
        header: 'PR Number',
        sortValue: (r) => r.pr_number,
        render: (r) => (
          <div>
            <div className="font-mono font-semibold text-slate-900 dark:text-white">{r.pr_number}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{r.trigger_source}</div>
          </div>
        ),
      },
      {
        key: 'dept',
        header: 'Outlet & Dept',
        render: (r) => (
          <div>
            <div className="font-medium text-slate-800 dark:text-slate-200">{r.outlet_name}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.department} · by {r.requested_by}</div>
          </div>
        ),
      },
      {
        key: 'items',
        header: 'Items Requested',
        render: (r) => (
          <div className="text-xs space-y-0.5">
            {r.items.map((it) => (
              <div key={it.id} className="font-mono tabular-nums">
                {formatNum(it.requested_qty, 1)} {it.unit} · {it.ingredient_name}
              </div>
            ))}
          </div>
        ),
      },
      {
        key: 'est',
        header: 'Est. Value',
        align: 'right',
        sortValue: (r) => r.estimated_total_idr,
        render: (r) => <span className="font-mono tabular-nums font-semibold">{formatIDR(r.estimated_total_idr)}</span>,
      },
      {
        key: 'priority',
        header: 'Priority / Need By',
        render: (r) => (
          <div className="text-xs">
            <StatusIndicator kind={r.priority === 'CRITICAL' ? 'danger' : r.priority === 'URGENT' ? 'warning' : 'neutral'} label={r.priority} />
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{r.required_date}</div>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Approval Status',
        render: (r) => (
          <div>
            <StatusIndicator
              kind={
                r.status === 'APPROVED' || r.status === 'CONVERTED_TO_PO'
                  ? 'success'
                  : r.status === 'REJECTED'
                    ? 'danger'
                    : r.status === 'CONVERTED_TO_RFQ'
                      ? 'info'
                      : 'warning'
              }
              label={r.status}
            />
            {r.approved_by && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Approved by {r.approved_by}</div>
            )}
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Workflow Actions',
        align: 'right',
        render: (r) => (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {(r.status === 'PENDING_APPROVAL' || r.status === 'DRAFT') && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await apiFetch(`/api/v1/procurement/requisitions/${r.id}/decide`, {
                        method: 'POST',
                        body: JSON.stringify({ decision: 'APPROVE' }),
                      });
                      await onRefresh();
                      onNotify(`Requisition ${r.pr_number} approved with Segregation of Duties verification.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'PR approval blocked');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 whitespace-nowrap"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await apiFetch(`/api/v1/procurement/requisitions/${r.id}/decide`, {
                        method: 'POST',
                        body: JSON.stringify({ decision: 'REJECT', reason: 'Deferred by budget control' }),
                      });
                      await onRefresh();
                      onNotify(`Requisition ${r.pr_number} rejected.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Rejection failed');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2 py-1 text-[11px] font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                >
                  Reject
                </button>
              </>
            )}
            {r.status === 'APPROVED' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const created = (await apiFetch('/api/v1/procurement/rfqs', {
                        method: 'POST',
                        body: JSON.stringify({
                          requisition_id: r.id,
                          title: `RFQ for ${r.pr_number} (${r.department})`,
                          outlet_id: r.outlet_id,
                          required_date: r.required_date,
                        }),
                      })) as { id: number; rfq_number: string };
                      await onRefresh();
                      setSelectedRfqId(created.id);
                      onNavigatePage('rfq');
                      onNotify(`Generated ${created.rfq_number} from ${r.pr_number}.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Failed to convert PR to RFQ');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2 py-1 text-[11px] font-medium bg-blue-700 text-white rounded hover:bg-blue-800 whitespace-nowrap"
                >
                  Create RFQ
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const supId = data.suppliers.find((s) => s.is_approved_vendor === 1)?.id ?? data.suppliers[0]?.id;
                      if (!supId) throw new Error('No approved supplier available');
                      await apiFetch('/api/v1/procurement/purchase-orders', {
                        method: 'POST',
                        body: JSON.stringify({
                          supplier_id: supId,
                          outlet_id: r.outlet_id,
                          warehouse_id: r.warehouse_id,
                          requisition_id: r.id,
                          requisition_code: r.pr_number,
                          expected_delivery_date: r.required_date,
                          notes: `Direct PO converted from ${r.pr_number}`,
                          items: r.items.map((it) => ({
                            ingredient_id: it.ingredient_id,
                            ordered_qty: it.requested_qty,
                            unit_cost_idr: it.estimated_unit_cost_idr,
                          })),
                        }),
                      });
                      await onRefresh();
                      onNavigatePage('purchase_orders');
                      onNotify(`Converted ${r.pr_number} directly to Purchase Order.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Direct PO conversion failed');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Direct PO
                </button>
              </>
            )}
          </div>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <SectionCard
          title="Raise Multi-Item Purchase Requisition (PR)"
          subtitle={`Triggers: Stock Shortage, Reorder Point (ROP), Production Plan, Outlet Requirement, or Manual · Auto-approve threshold: ${formatIDR(data.config.auto_approve_pr_below_idr)}`}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await apiFetch('/api/v1/procurement/requisitions', {
                  method: 'POST',
                  body: JSON.stringify({ ...prForm, items: prLines }),
                });
                await onRefresh();
                onNotify('Purchase Requisition submitted to approval workflow.');
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to submit PR');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Trigger Source</label>
                <select
                  value={prForm.trigger_source}
                  onChange={(e) => setPrForm({ ...prForm, trigger_source: e.target.value as ProcurementRequisitionRow['trigger_source'] })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="STOCK_SHORTAGE">STOCK_SHORTAGE</option>
                  <option value="REORDER_POINT">REORDER_POINT</option>
                  <option value="PRODUCTION_PLAN">PRODUCTION_PLAN</option>
                  <option value="OUTLET_REQUIREMENT">OUTLET_REQUIREMENT</option>
                  <option value="MANUAL">MANUAL</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Requesting Outlet</label>
                <select
                  value={prForm.outlet_id}
                  onChange={(e) => setPrForm({ ...prForm, outlet_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} · {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Receiving Warehouse</label>
                <select
                  value={prForm.warehouse_id}
                  onChange={(e) => setPrForm({ ...prForm, warehouse_id: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Required Date</label>
                <input
                  type="date"
                  value={prForm.required_date}
                  onChange={(e) => setPrForm({ ...prForm, required_date: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Priority</label>
                <select
                  value={prForm.priority}
                  onChange={(e) => setPrForm({ ...prForm, priority: e.target.value as 'NORMAL' | 'URGENT' | 'CRITICAL' })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="NORMAL">NORMAL</option>
                  <option value="URGENT">URGENT</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Requesting Department</label>
                <input
                  value={prForm.department}
                  onChange={(e) => setPrForm({ ...prForm, department: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Business Justification / Reason</label>
                <input
                  required
                  value={prForm.reason}
                  onChange={(e) => setPrForm({ ...prForm, reason: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Requested Material Lines</span>
                <button
                  type="button"
                  onClick={() => setPrLines((prev) => [...prev, { ingredient_id: ingredients[0]?.id ?? 1, requested_qty: 25 }])}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Material Line
                </button>
              </div>
              <div className="space-y-2">
                {prLines.map((line, idx) => {
                  const ing = ingredients.find((x) => x.id === line.ingredient_id);
                  return (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        aria-label={`Line ${idx + 1} ingredient`}
                        value={line.ingredient_id}
                        onChange={(e) =>
                          setPrLines((prev) => prev.map((p, i) => (i === idx ? { ...p, ingredient_id: Number(e.target.value) } : p)))
                        }
                        className="col-span-6 min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      >
                        {ingredients.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.code} · {i.name} ({formatIDR(i.unit_cost_idr)}/{i.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        aria-label={`Line ${idx + 1} qty`}
                        value={line.requested_qty}
                        onChange={(e) =>
                          setPrLines((prev) => prev.map((p, i) => (i === idx ? { ...p, requested_qty: Number(e.target.value) } : p)))
                        }
                        className="col-span-2 min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                      <div className="col-span-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {formatIDR((ing?.unit_cost_idr ?? 0) * line.requested_qty)}
                      </div>
                      <div className="col-span-1 text-right">
                        {prLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setPrLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-red-600"
                            aria-label="Remove line"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="min-h-[36px] px-4 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" /> Submit Purchase Requisition
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Purchase Requisition Queue" subtitle="Enforces Segregation of Duties (requester cannot approve own PR)." noPadding>
          <DataTable
            rows={data.requisitions}
            columns={prCols}
            rowKey={(r) => r.id}
            searchPlaceholder="Search PR #, department, or item..."
            searchFilter={(r, q) =>
              r.pr_number.toLowerCase().includes(q) ||
              r.department.toLowerCase().includes(q) ||
              r.trigger_source.toLowerCase().includes(q) ||
              r.items.some((it) => it.ingredient_name.toLowerCase().includes(q))
            }
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 3: SUPPLIER DIRECTORY (LEGAL, CONTRACTS, BANK ACCESS RESTRICTION)
  // ============================================================================
  if (page === 'suppliers') {
    const supCols: ColumnDef<ProcurementSupplierRow>[] = [
      {
        key: 'code',
        header: 'Supplier',
        sortValue: (r) => r.code,
        render: (r) => (
          <div>
            <div className="font-semibold text-slate-900 dark:text-white">{r.name}</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {r.code} · {r.legal_name || r.name}
            </div>
          </div>
        ),
      },
      {
        key: 'tax',
        header: 'Tax / NPWP',
        render: (r) => (
          <div className="text-xs">
            <div className="font-mono text-slate-700 dark:text-slate-300">{r.npwp_tax_id || 'Unregistered'}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.tax_status}</div>
          </div>
        ),
      },
      {
        key: 'bank',
        header: 'Settlement Bank',
        render: (r) => (
          <div className="text-xs">
            <div className="font-medium text-slate-800 dark:text-slate-200">{r.bank_name}</div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
              {r.bank_details_restricted ? <Lock className="w-3 h-3 text-amber-600" /> : <Unlock className="w-3 h-3 text-emerald-600" />}
              {r.bank_account_number}
            </div>
          </div>
        ),
      },
      {
        key: 'sla',
        header: 'Lead / Terms',
        align: 'right',
        render: (r) => (
          <span className="font-mono tabular-nums text-xs">
            {r.lead_time_days}d · TOP {r.payment_terms_days}d
          </span>
        ),
      },
      {
        key: 'contract',
        header: 'Vendor Status',
        render: (r) => (
          <StatusIndicator
            kind={r.is_approved_vendor === 1 && r.contract_status === 'ACTIVE' ? 'success' : r.is_approved_vendor === 1 ? 'warning' : 'danger'}
            label={r.is_approved_vendor === 1 ? r.contract_status : 'UNAPPROVED'}
          />
        ),
      },
      {
        key: 'inspect',
        header: 'Profile',
        align: 'right',
        render: (r) => (
          <button
            type="button"
            onClick={() => {
              setSelectedSupId(r.id);
              setBankEditForm({
                bank_name: r.bank_name,
                bank_account_number: r.bank_details_restricted ? '' : r.bank_account_number,
                bank_account_holder: r.bank_details_restricted ? '' : r.bank_account_holder,
              });
            }}
            className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Inspect
          </button>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <FeedbackBanner
          tone={data.bankDetailsMasked ? 'warning' : 'info'}
          title={data.bankDetailsMasked ? `Bank Details Masked for Role: ${activeRole}` : `Full Settlement Bank Access Granted (${activeRole})`}
          message={
            data.bankDetailsMasked
              ? 'Settlement account numbers and beneficiary names are restricted to OWNER, FINANCE, and MANAGEMENT roles per Segregation of Duties policy.'
              : 'You have full visibility over supplier settlement accounts. Only OWNER and FINANCE may edit bank routing details (logged to Audit Trail).'
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <SectionCard title="Approved & Alternate Supplier Master" subtitle="Legal entity, NPWP tax status, bank security, and SLA contracts." noPadding>
              <DataTable
                rows={data.suppliers}
                columns={supCols}
                rowKey={(r) => r.id}
                searchPlaceholder="Search vendor name, code, category..."
                searchFilter={(r, q) =>
                  r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)
                }
              />
            </SectionCard>
          </div>

          <SectionCard
            title={selectedSupplier ? `${selectedSupplier.code} · ${selectedSupplier.name}` : 'Supplier Profile'}
            subtitle={selectedSupplier?.legal_name || 'Select a supplier row to inspect contacts & contracts'}
          >
            {selectedSupplier ? (
              <div className="space-y-4 text-xs">
                <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Address</span>
                    <span className="text-right font-medium">{selectedSupplier.address}, {selectedSupplier.city}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">NPWP / Tax</span>
                    <span className="font-mono">{selectedSupplier.npwp_tax_id || 'Pending'} ({selectedSupplier.tax_status})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Bank Settlement</span>
                    <span className="font-mono font-semibold">
                      {selectedSupplier.bank_name} · {selectedSupplier.bank_account_number}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Account Holder</span>
                    <span>{selectedSupplier.bank_account_holder}</span>
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Contacts</div>
                  {selectedSupplier.contacts.length === 0 ? (
                    <div className="text-slate-400">No contacts registered</div>
                  ) : (
                    <div className="space-y-1">
                      {selectedSupplier.contacts.map((c) => (
                        <div key={c.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                          <span>
                            <span className="font-medium">{c.contact_name}</span> ({c.role_title})
                          </span>
                          <span className="font-mono text-slate-500">{c.phone}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Active Contracts</div>
                  {selectedSupplier.contracts.length === 0 ? (
                    <div className="text-slate-400">No active contract on file</div>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedSupplier.contracts.map((ct) => (
                        <div key={ct.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                          <div className="flex justify-between font-mono font-semibold">
                            <span>{ct.contract_number}</span>
                            <StatusIndicator kind={ct.status === 'ACTIVE' ? 'success' : 'warning'} label={ct.status} />
                          </div>
                          <div className="mt-0.5 text-slate-600 dark:text-slate-300">{ct.title}</div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            Valid {ct.start_date} → {ct.end_date} · Min Fill {formatPct(ct.min_fill_rate_pct)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      await apiFetch(`/api/v1/procurement/suppliers/${selectedSupplier.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify(bankEditForm),
                      });
                      await onRefresh();
                      onNotify(`Updated bank settlement details for ${selectedSupplier.name}.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Bank update rejected');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" /> Update Settlement Bank (OWNER / FINANCE Only)
                  </div>
                  <input
                    placeholder="Bank Name"
                    value={bankEditForm.bank_name}
                    onChange={(e) => setBankEditForm({ ...bankEditForm, bank_name: e.target.value })}
                    className="w-full min-h-[32px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    placeholder="Account Number"
                    value={bankEditForm.bank_account_number}
                    onChange={(e) => setBankEditForm({ ...bankEditForm, bank_account_number: e.target.value })}
                    className="w-full min-h-[32px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    placeholder="Account Holder Name"
                    value={bankEditForm.bank_account_holder}
                    onChange={(e) => setBankEditForm({ ...bankEditForm, bank_account_holder: e.target.value })}
                    className="w-full min-h-[32px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[32px] px-3 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded hover:bg-slate-800"
                  >
                    Save Bank Details
                  </button>
                </form>
              </div>
            ) : (
              <EmptyState icon={<Building2 className="w-8 h-8" />} title="No supplier selected" description="Add a supplier or select a row." />
            )}
          </SectionCard>
        </div>

        <SectionCard title="Onboard New Supplier">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await apiFetch('/api/v1/procurement/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
                setSupForm({ ...supForm, name: '', legal_name: '', npwp_tax_id: '', bank_account_number: '', contact_name: '' });
                await onRefresh();
                onNotify('New supplier onboarded into Supplier Master.');
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Supplier creation failed');
              } finally {
                setBusy(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <input
              required
              placeholder="Supplier Display Name *"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              className="min-h-[34px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <input
              placeholder="Category (e.g. Dry Goods)"
              value={supForm.category}
              onChange={(e) => setSupForm({ ...supForm, category: e.target.value })}
              className="min-h-[34px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <input
              placeholder="NPWP Tax ID"
              value={supForm.npwp_tax_id}
              onChange={(e) => setSupForm({ ...supForm, npwp_tax_id: e.target.value })}
              className="min-h-[34px] px-2.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <input
              placeholder="Primary Contact Name"
              value={supForm.contact_name}
              onChange={(e) => setSupForm({ ...supForm, contact_name: e.target.value })}
              className="min-h-[34px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <input
              placeholder="Bank Name"
              value={supForm.bank_name}
              onChange={(e) => setSupForm({ ...supForm, bank_name: e.target.value })}
              className="min-h-[34px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <input
              placeholder="Bank Account #"
              value={supForm.bank_account_number}
              onChange={(e) => setSupForm({ ...supForm, bank_account_number: e.target.value })}
              className="min-h-[34px] px-2.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                placeholder="Lead d"
                value={supForm.lead_time_days}
                onChange={(e) => setSupForm({ ...supForm, lead_time_days: Number(e.target.value) })}
                className="w-1/2 min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
              <input
                type="number"
                min="0"
                placeholder="TOP d"
                value={supForm.payment_terms_days}
                onChange={(e) => setSupForm({ ...supForm, payment_terms_days: Number(e.target.value) })}
                className="w-1/2 min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[34px] px-3 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Supplier
            </button>
          </form>
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 4: RFQ MANAGEMENT
  // ============================================================================
  if (page === 'rfq') {
    const approvedPrs = data.requisitions.filter((p) => p.status === 'APPROVED');

    return (
      <div className="space-y-4">
        <SectionCard title="Issue Request for Quotation (RFQ)" subtitle="Enforces quality & delivery SLA gates so low quality cannot auto-win on price alone.">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const payload = rfqForm.requisition_id
                  ? {
                      requisition_id: Number(rfqForm.requisition_id),
                      title: rfqForm.title,
                      outlet_id: rfqForm.outlet_id,
                      required_date: rfqForm.required_date,
                      max_acceptable_lead_days: rfqForm.max_acceptable_lead_days,
                      min_quality_score: rfqForm.min_quality_score,
                    }
                  : {
                      title: rfqForm.title,
                      outlet_id: rfqForm.outlet_id,
                      required_date: rfqForm.required_date,
                      max_acceptable_lead_days: rfqForm.max_acceptable_lead_days,
                      min_quality_score: rfqForm.min_quality_score,
                      items: [{ ingredient_id: rfqForm.ingredient_id, requested_qty: rfqForm.requested_qty }],
                    };
                const created = (await apiFetch('/api/v1/procurement/rfqs', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                })) as { id: number; rfq_number: string };
                await onRefresh();
                setSelectedRfqId(created.id);
                onNotify(`Issued ${created.rfq_number}. Submit vendor quotations below.`);
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to create RFQ');
              } finally {
                setBusy(false);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Source Approved PR (Optional)</label>
              <select
                value={rfqForm.requisition_id}
                onChange={(e) => setRfqForm({ ...rfqForm, requisition_id: e.target.value })}
                className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                <option value="">Standalone RFQ</option>
                {approvedPrs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pr_number} · {formatIDR(p.estimated_total_idr)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">RFQ Title</label>
              <input
                required
                value={rfqForm.title}
                onChange={(e) => setRfqForm({ ...rfqForm, title: e.target.value })}
                className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex gap-2">
              <div className="w-1/2">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Max Lead (d)</label>
                <input
                  type="number"
                  min="1"
                  value={rfqForm.max_acceptable_lead_days}
                  onChange={(e) => setRfqForm({ ...rfqForm, max_acceptable_lead_days: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="w-1/2">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Min Quality</label>
                <input
                  type="number"
                  min="50"
                  max="100"
                  value={rfqForm.min_quality_score}
                  onChange={(e) => setRfqForm({ ...rfqForm, min_quality_score: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            {!rfqForm.requisition_id ? (
              <div className="flex gap-2">
                <select
                  aria-label="RFQ Item"
                  value={rfqForm.ingredient_id}
                  onChange={(e) => setRfqForm({ ...rfqForm, ingredient_id: Number(e.target.value) })}
                  className="w-2/3 min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  aria-label="RFQ Qty"
                  value={rfqForm.requested_qty}
                  onChange={(e) => setRfqForm({ ...rfqForm, requested_qty: Number(e.target.value) })}
                  className="w-1/3 min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">Uses line items from selected PR</div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="min-h-[34px] px-3 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 whitespace-nowrap"
            >
              Launch RFQ Tender
            </button>
          </form>
        </SectionCard>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Active RFQ Tenders" subtitle="Select an RFQ to inspect bids or submit a new supplier quote.">
            <div className="space-y-2">
              {data.rfqs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRfqId(r.id)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    activeRfq?.id === r.id
                      ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">{r.rfq_number}</span>
                    <StatusIndicator kind={r.status === 'AWARDED' ? 'success' : r.status === 'EVALUATED' ? 'info' : 'warning'} label={r.status} />
                  </div>
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1">{r.title}</div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                    {r.quotations.length} Quotes · Min Qual {r.min_quality_score} · Max Lead {r.max_acceptable_lead_days}d
                  </div>
                </button>
              ))}
            </div>
          </SectionCard>

          <div className="lg:col-span-2">
            <SectionCard
              title={activeRfq ? `Submit Supplier Quotation for ${activeRfq.rfq_number}` : 'Select an RFQ'}
              headerRight={
                activeRfq && (
                  <button
                    type="button"
                    onClick={() => onNavigatePage('comparison')}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded hover:bg-slate-800 whitespace-nowrap"
                  >
                    Compare & Award Winner →
                  </button>
                )
              }
            >
              {activeRfq ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    try {
                      await apiFetch(`/api/v1/procurement/rfqs/${activeRfq.id}/quotations`, {
                        method: 'POST',
                        body: JSON.stringify({
                          supplier_id: quoteForm.supplier_id,
                          quoted_lead_time_days: quoteForm.quoted_lead_time_days,
                          shipping_cost_idr: quoteForm.shipping_cost_idr,
                          payment_terms_days: quoteForm.payment_terms_days,
                          valid_until: quoteForm.valid_until,
                          notes: quoteForm.notes,
                          items: activeRfq.items.map((it) => ({
                            ingredient_id: it.ingredient_id,
                            quoted_unit_price_idr: quoteForm.unitPrices[it.ingredient_id] ?? it.target_unit_cost_idr,
                            moq: 10,
                          })),
                        }),
                      });
                      await onRefresh();
                      onNotify(`Submitted quotation for ${activeRfq.rfq_number} & recalculated weighted comparison.`);
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Failed to submit quotation');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Supplier Bidding</label>
                      <select
                        value={quoteForm.supplier_id}
                        onChange={(e) => setQuoteForm({ ...quoteForm, supplier_id: Number(e.target.value) })}
                        className="w-full min-h-[34px] px-2 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      >
                        {data.suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name} (Qual {s.quality_compliance_score}, Lead {s.lead_time_days}d)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Quoted Lead (d)</label>
                      <input
                        type="number"
                        min="1"
                        value={quoteForm.quoted_lead_time_days}
                        onChange={(e) => setQuoteForm({ ...quoteForm, quoted_lead_time_days: Number(e.target.value) })}
                        className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Shipping (IDR)</label>
                      <input
                        type="number"
                        min="0"
                        value={quoteForm.shipping_cost_idr}
                        onChange={(e) => setQuoteForm({ ...quoteForm, shipping_cost_idr: Number(e.target.value) })}
                        className="w-full min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-2">
                    {activeRfq.items.map((it) => (
                      <div key={it.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                        <div className="col-span-6">
                          <span className="font-mono font-semibold mr-1.5">{it.ingredient_code}</span>
                          {it.ingredient_name} ({formatNum(it.requested_qty, 0)} {it.unit})
                        </div>
                        <div className="col-span-3 text-slate-500 font-mono">Target: {formatIDR(it.target_unit_cost_idr)}</div>
                        <div className="col-span-3">
                          <input
                            type="number"
                            min="1"
                            aria-label={`Price for ${it.ingredient_name}`}
                            value={quoteForm.unitPrices[it.ingredient_id] ?? it.target_unit_cost_idr}
                            onChange={(e) =>
                              setQuoteForm({
                                ...quoteForm,
                                unitPrices: { ...quoteForm.unitPrices, [it.ingredient_id]: Number(e.target.value) },
                              })
                            }
                            className="w-full min-h-[32px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[34px] px-4 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800"
                    >
                      Record Supplier Quotation
                    </button>
                  </div>
                </form>
              ) : (
                <EmptyState icon={<Sparkles className="w-8 h-8" />} title="No RFQs yet" description="Issue a new RFQ tender above." />
              )}
            </SectionCard>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // PAGE 5: WEIGHTED QUOTATION COMPARISON & COMPLIANCE AWARD
  // ============================================================================
  const quotes = activeRfq?.quotations ?? [];
  const comparisonChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Weighted Score', 'Quality Score'], textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 } },
    grid: { left: 40, right: 20, top: 32, bottom: 32 },
    xAxis: {
      type: 'category' as const,
      data: quotes.map((q) => q.supplier_code),
      axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 11 },
    },
    yAxis: { type: 'value' as const, max: 100, axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 11 } },
    series: [
      {
        name: 'Weighted Score',
        type: 'bar' as const,
        data: quotes.map((q) => ({
          value: q.weighted_score,
          itemStyle: { color: q.is_disqualified ? '#dc2626' : '#1d4ed8' },
        })),
      },
      {
        name: 'Quality Score',
        type: 'bar' as const,
        data: quotes.map((q) => q.quality_score_snapshot),
        itemStyle: { color: '#16a34a' },
      },
    ],
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="Weighted Supplier Quotation Comparison Matrix"
        subtitle="Weights: 40% Landed Cost · 25% Quality Compliance · 20% Lead Time & Delivery · 15% Payment Terms. Lowest price is blocked when quality or SLA thresholds fail."
        headerRight={
          <select
            aria-label="Select RFQ to Compare"
            value={activeRfq?.id ?? ''}
            onChange={(e) => setSelectedRfqId(Number(e.target.value))}
            className="min-h-[34px] px-2.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
          >
            {data.rfqs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.rfq_number} · {r.title}
              </option>
            ))}
          </select>
        }
      >
        {activeRfq && quotes.length > 0 ? (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left">Supplier & Bid #</th>
                    <th className="py-2 text-right">Subtotal</th>
                    <th className="py-2 text-right">Shipping + Tax</th>
                    <th className="py-2 text-right">Total Landed</th>
                    <th className="py-2 text-right">Lead / TOP</th>
                    <th className="py-2 text-right">Quality</th>
                    <th className="py-2 text-right">Weighted Score</th>
                    <th className="py-2 text-left pl-3">Gate Eligibility</th>
                    <th className="py-2 text-right">Award PO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {quotes.map((q) => (
                    <tr key={q.id} className={q.is_disqualified ? 'bg-red-50/40 dark:bg-red-950/20' : ''}>
                      <td className="py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-white">{q.supplier_name}</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{q.quotation_number}</div>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(q.subtotal_idr)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">{formatIDR(q.shipping_cost_idr + q.tax_idr)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold">{formatIDR(q.total_landed_idr)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {q.quoted_lead_time_days}d / {q.payment_terms_days}d
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{q.quality_score_snapshot.toFixed(1)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400">
                        {q.weighted_score.toFixed(1)} / 100
                      </td>
                      <td className="py-2.5 pl-3">
                        {q.is_disqualified ? (
                          <div>
                            <StatusIndicator kind="danger" label="DISQUALIFIED" />
                            <div className="text-[11px] text-red-700 dark:text-red-400 mt-0.5">{q.disqualification_reason}</div>
                          </div>
                        ) : q.status === 'AWARDED' ? (
                          <StatusIndicator kind="success" label="AWARDED" />
                        ) : q.status === 'SHORTLISTED' ? (
                          <StatusIndicator kind="info" label="RECOMMENDED" />
                        ) : (
                          <StatusIndicator kind="neutral" label={q.status} />
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        {activeRfq.status !== 'AWARDED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                const po = (await apiFetch(`/api/v1/procurement/rfqs/${activeRfq.id}/award`, {
                                  method: 'POST',
                                  body: JSON.stringify({ quotation_id: q.id }),
                                })) as { po_number: string };
                                await onRefresh();
                                onNavigatePage('purchase_orders');
                                onNotify(`Awarded ${q.quotation_number} -> Created Purchase Order ${po.po_number}.`);
                              } catch (err) {
                                onError(err instanceof Error ? err.message : 'Award blocked by compliance gate');
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded inline-flex items-center gap-1 whitespace-nowrap ${
                              q.is_disqualified
                                ? 'border border-red-300 text-red-700 dark:border-red-800 dark:text-red-400'
                                : 'bg-blue-700 text-white hover:bg-blue-800'
                            }`}
                          >
                            {q.is_disqualified ? <ShieldAlert className="w-3 h-3" /> : <Award className="w-3 h-3" />}
                            {q.is_disqualified ? 'Blocked' : 'Award -> PO'}
                          </button>
                        )}
                        {q.status === 'AWARDED' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Winner
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {quotes.some((q) => q.is_disqualified === 1) && (
              <FeedbackBanner
                tone="warning"
                title="Non-Price Compliance Gate Active"
                message="One or more lowest-price bids failed minimum food safety quality or delivery lead-time requirements and cannot be auto-selected or awarded."
              />
            )}

            <EChartBox option={comparisonChart} height={260} />
          </div>
        ) : (
          <EmptyState
            icon={<AlertTriangle className="w-8 h-8" />}
            title="No Quotations to Compare"
            description="Create an RFQ and submit at least two supplier quotations to evaluate weighted bids."
          />
        )}
      </SectionCard>
    </div>
  );
}
