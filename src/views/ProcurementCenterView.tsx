import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import {
  EmptyState,
  FeedbackBanner,
  PageHeader,
  SectionCard,
  StatCard,
  StatusIndicator,
} from '../components/ui';
import { ProcurementSourcingPages } from './procurement/ProcurementSourcingPages';
import { ProcurementExecutionPages } from './procurement/ProcurementExecutionPages';
import type {
  Outlet,
  ProcurementOverviewResponse,
  UserRole,
  WarehouseControlOverview,
} from '../types/platform';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  FileText,
  Layers,
  PackageCheck,
  RefreshCw,
  Scale,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Truck,
} from 'lucide-react';

export type ProcurementPageId =
  | 'overview'
  | 'requisitions'
  | 'suppliers'
  | 'rfq'
  | 'comparison'
  | 'purchase_orders'
  | 'receiving'
  | 'matching'
  | 'scorecard'
  | 'analytics';

const PROCUREMENT_PAGES: Array<{ id: ProcurementPageId; label: string; icon: typeof Layers }> = [
  { id: 'overview', label: '1. Overview', icon: Layers },
  { id: 'requisitions', label: '2. Requisitions (PR)', icon: ClipboardList },
  { id: 'suppliers', label: '3. Suppliers', icon: Building2 },
  { id: 'rfq', label: '4. RFQ Management', icon: FileText },
  { id: 'comparison', label: '5. Quote Compare', icon: Scale },
  { id: 'purchase_orders', label: '6. Purchase Orders', icon: ShoppingCart },
  { id: 'receiving', label: '7. Goods Receiving', icon: PackageCheck },
  { id: 'matching', label: '8. 3-Way Match & Pay', icon: FileCheck2 },
  { id: 'scorecard', label: '9. Vendor Scorecard', icon: Award },
  { id: 'analytics', label: '10. Analytics & Tests', icon: BarChart3 },
];

const P2P_PIPELINE_STAGES = [
  { step: '01', label: 'Purchase Requisition', target: 'requisitions' as ProcurementPageId },
  { step: '02', label: 'PR Approval (SoD)', target: 'requisitions' as ProcurementPageId },
  { step: '03', label: 'RFQ Tender', target: 'rfq' as ProcurementPageId },
  { step: '04', label: 'Weighted Compare', target: 'comparison' as ProcurementPageId },
  { step: '05', label: 'Purchase Order', target: 'purchase_orders' as ProcurementPageId },
  { step: '06', label: 'Goods Receiving', target: 'receiving' as ProcurementPageId },
  { step: '07', label: 'QC Inspection', target: 'receiving' as ProcurementPageId },
  { step: '08', label: '3-Way Match', target: 'matching' as ProcurementPageId },
  { step: '09', label: 'Payment Approval', target: 'matching' as ProcurementPageId },
  { step: '10', label: 'GL Posting', target: 'analytics' as ProcurementPageId },
];

interface LegacyIngredientLookup {
  id: number;
  code: string;
  name: string;
  unit: string;
  unit_cost_idr: number;
}

export function ProcurementCenterView({
  outlets,
  outletId,
  activeRole,
  darkMode = false,
  onChanged,
  initialTab,
}: {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode?: boolean;
  onChanged: () => void;
  initialTab?: ProcurementPageId;
}) {
  const [activePage, setActivePage] = useState<ProcurementPageId>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setActivePage(initialTab);
  }, [initialTab]);
  const [data, setData] = useState<ProcurementOverviewResponse | null>(null);
  const [ingredients, setIngredients] = useState<LegacyIngredientLookup[]>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: number; code: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [procRes, invRes, whRes] = await Promise.all([
        apiFetch<ProcurementOverviewResponse>(
          `/api/v1/procurement/overview${outletId ? `?outletId=${outletId}` : ''}`
        ),
        apiFetch<{ ingredients: LegacyIngredientLookup[] }>('/api/v1/inventory'),
        apiFetch<WarehouseControlOverview>('/api/v1/warehouse/overview'),
      ]);
      setData(procRes);
      setIngredients(invRes.ingredients || []);
      setWarehouses((whRes.warehouses || []).map((w) => ({ id: w.id, code: w.code, name: w.name })));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load procurement workspace');
    } finally {
      setLoading(false);
    }
  }, [outletId, activeRole]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRefresh = useCallback(async () => {
    await loadAll();
    onChanged();
  }, [loadAll, onChanged]);

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading Procurement & Supplier Management">
        <div className="h-8 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Procure-to-Pay Control Center"
        title="Procurement & Supplier Management"
        subtitle="End-to-end requisitions, weighted RFQ tender compliance, multi-item PO commitments, QC goods receiving, 3-way invoice matching, and AP GL settlement."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePage('requisitions')}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
              Raise PR
            </button>
            <button
              type="button"
              onClick={loadAll}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Sync Ledger
            </button>
          </div>
        }
      />

      {notice && (
        <FeedbackBanner
          tone="success"
          title="Procurement Update"
          message={notice}
          onDismiss={() => setNotice(null)}
        />
      )}
      {error && (
        <FeedbackBanner
          tone="error"
          title="Governance / Action Notice"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* 10-Page Module Navigation Tabs */}
      <nav
        aria-label="Procurement module sections"
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {PROCUREMENT_PAGES.map((tab) => {
          const Icon = tab.icon;
          const active = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActivePage(tab.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {!data ? (
        <EmptyState
          icon={<Truck className="w-8 h-8" />}
          title="No Procurement Records Available"
          description="Seed baseline operational data or create your first supplier and purchase requisition."
        />
      ) : activePage === 'overview' ? (
        <div className="space-y-4">
          {/* 8 Executive KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              label="Total Purchase Value"
              value={formatIDR(data.kpis.total_purchase_value_idr)}
              subtext={`${data.purchaseOrders.length} active/historical POs`}
              tone="primary"
              icon={<ShoppingBag className="w-4 h-4" />}
            />
            <StatCard
              label="Open Commitments"
              value={formatIDR(data.kpis.committed_po_value_idr)}
              subtext={`${formatPct(data.kpis.budget_commitment_pct)} of COGS budget`}
              tone={data.kpis.budget_commitment_pct > 85 ? 'warning' : 'default'}
              icon={<TrendingUp className="w-4 h-4" />}
            />
            <StatCard
              label="Pending Requisitions"
              value={data.kpis.pending_requisitions}
              subtext={`${data.requisitions.length} total PR requests`}
              tone={data.kpis.pending_requisitions > 0 ? 'warning' : 'success'}
              icon={<ClipboardList className="w-4 h-4" />}
            />
            <StatCard
              label="Pending Approvals"
              value={data.kpis.pending_approvals}
              subtext="PRs + DRAFT POs awaiting SoD sign-off"
              tone={data.kpis.pending_approvals > 0 ? 'warning' : 'success'}
              icon={<Clock className="w-4 h-4" />}
            />
            <StatCard
              label="Open Purchase Orders"
              value={data.kpis.open_pos}
              subtext="Awaiting partial or full GRN"
              tone="primary"
              icon={<ShoppingCart className="w-4 h-4" />}
            />
            <StatCard
              label="Late Deliveries"
              value={data.kpis.late_deliveries}
              subtext={`${data.kpis.receiving_discrepancies} GRN discrepancies logged`}
              tone={data.kpis.late_deliveries > 0 ? 'danger' : 'success'}
              icon={<AlertTriangle className="w-4 h-4" />}
            />
            <StatCard
              label="3-Way Invoice Mismatches"
              value={data.kpis.invoice_mismatches}
              subtext="Payment blocked pending override"
              tone={data.kpis.invoice_mismatches > 0 ? 'danger' : 'success'}
              icon={<FileCheck2 className="w-4 h-4" />}
            />
            <StatCard
              label="Avg Supplier Scorecard"
              value={`${formatNum(data.kpis.avg_supplier_score, 1)} / 100`}
              subtext={`${data.suppliers.length} suppliers · Bank ${data.bankDetailsMasked ? 'Masked' : 'Authorized'}`}
              tone={data.kpis.avg_supplier_score >= 85 ? 'success' : 'warning'}
              icon={<Award className="w-4 h-4" />}
            />
          </div>

          {/* 10-Stage Procure-to-Pay Workflow Strip */}
          <SectionCard
            title="End-to-End Procure-to-Pay Workflow"
            subtitle="Click any stage to jump directly to its operational control view. All inventory receipts and AP settlements sync atomically with Inventory Ledger and General Ledger."
          >
            <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
              {P2P_PIPELINE_STAGES.map((stage) => (
                <button
                  key={stage.step}
                  type="button"
                  onClick={() => setActivePage(stage.target)}
                  className="text-left p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 dark:hover:border-blue-500 transition-colors"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>{stage.step}</span>
                    <ArrowRight className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  </div>
                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 mt-1 leading-tight">
                    {stage.label}
                  </div>
                </button>
              ))}
            </div>
          </SectionCard>

          {/* Budget Commitment vs COGS Budget + Recent Approvals */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard
              title="Purchase Commitments vs COGS Budget"
              subtitle="Live check comparing unreceived PO commitments against allocated period budget_targets COGS."
            >
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Allocated COGS Budget Pool</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatIDR(data.kpis.budget_cogs_idr)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Open Committed PO Exposure</span>
                  <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400">
                    {formatIDR(data.kpis.committed_po_value_idr)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      data.kpis.budget_commitment_pct > 85 ? 'bg-amber-600' : 'bg-blue-700'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(2, data.kpis.budget_commitment_pct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Utilization: {formatPct(data.kpis.budget_commitment_pct)}</span>
                  <span>
                    Remaining Headroom:{' '}
                    <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      {formatIDR(Math.max(0, data.kpis.budget_cogs_idr - data.kpis.committed_po_value_idr))}
                    </span>
                  </span>
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActivePage('comparison')}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded hover:bg-slate-800"
                  >
                    Compare RFQ Quotations
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('receiving')}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Post Partial GRN / QC
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePage('matching')}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Verify 3-Way Match ({data.kpis.invoice_mismatches} Blocked)
                  </button>
                </div>
              </div>
            </SectionCard>

            <SectionCard
              title="Segregation of Duties & Approval Audit Log"
              subtitle="Every PR approval, PO authorization tier, and exception payment override recorded immutably."
            >
              {data.approvals.length === 0 ? (
                <div className="text-xs text-slate-400 py-4">No approval events logged yet.</div>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {data.approvals.slice(0, 12).map((ap) => (
                    <div key={ap.id} className="py-2 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">{ap.doc_number}</span>
                          <span className="text-slate-400" aria-hidden="true">·</span>
                          <span className="text-[11px] font-mono text-slate-500">{ap.doc_type}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Req: {ap.requester} → App: {ap.approver} ({ap.approver_role})
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <StatusIndicator
                          kind={ap.decision.includes('REJECT') ? 'danger' : ap.decision.includes('OVERRIDE') ? 'warning' : 'success'}
                          label={ap.decision}
                        />
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {formatIDR(ap.amount_idr)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>

          {/* Initial Repository Audit & Gap Analysis Matrix (§B) */}
          <SectionCard
            title="Repository Procurement Audit & Integration Matrix"
            subtitle="Preserves existing suppliers, purchase_orders, inventory_ledger, and accounting GL tables without duplicating master entities."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 text-left">Procurement Capability</th>
                    <th className="py-2 text-left">Audit Classification</th>
                    <th className="py-2 text-left">Existing RasaOps asset</th>
                    <th className="py-2 text-left">Integrated P2P Enhancement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.auditMatrix.map((row) => (
                    <tr key={row.feature} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-white">{row.feature}</td>
                      <td className="py-2.5">
                        <StatusIndicator
                          kind={
                            row.classification === 'EXISTING'
                              ? 'success'
                              : row.classification === 'PARTIAL' || row.classification === 'NEEDS INTEGRATION'
                                ? 'info'
                                : 'warning'
                          }
                          label={row.classification}
                        />
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">{row.existingAsset}</td>
                      <td className="py-2.5 text-slate-700 dark:text-slate-300">{row.enhancement}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              Bank access for <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{activeRole}</span>:{' '}
              {data.bankDetailsMasked ? 'Masked (Protected)' : 'Authorized Unmasked'}
            </span>
            <button
              type="button"
              onClick={() => setActivePage('analytics')}
              className="text-blue-700 dark:text-blue-400 font-medium hover:underline"
            >
              Open PPV, HHI Concentration & Acceptance Suite →
            </button>
          </div>
        </div>
      ) : activePage === 'requisitions' || activePage === 'suppliers' || activePage === 'rfq' || activePage === 'comparison' ? (
        <ProcurementSourcingPages
          page={activePage}
          data={data}
          outlets={outlets}
          ingredients={ingredients}
          warehouses={warehouses}
          activeRole={activeRole}
          darkMode={darkMode}
          onRefresh={handleRefresh}
          onNavigatePage={setActivePage}
          onNotify={setNotice}
          onError={setError}
        />
      ) : (
        <ProcurementExecutionPages
          page={activePage}
          data={data}
          outlets={outlets}
          ingredients={ingredients}
          warehouses={warehouses}
          darkMode={darkMode}
          onRefresh={handleRefresh}
          onNotify={setNotice}
          onError={setError}
        />
      )}
    </div>
  );
}
