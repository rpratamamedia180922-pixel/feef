import React, { useEffect, useState } from 'react';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import type {
  CannibalizationBreakdownRow,
  ExpansionApprovalStatus,
  ExpansionIntelOverviewResponse,
  ModelResponse,
  Outlet,
  OutletScorecardRow,
  ProposedOutletRow,
  SiteFeasibilityEvaluation,
  UserRole,
} from '../../types/platform';
import { Edit3, Lock, Rocket, Save, ShieldCheck } from 'lucide-react';

interface ExpansionGateRow {
  id: number;
  gate_name: string;
  metric_key: string;
  threshold_desc: string;
  min_value: number;
}

export function ExpansionCannibalizationSubView({
  selectedSite,
  selectedEval,
  onMutated,
  onError,
  activeRole,
  darkMode = false,
}: {
  selectedSite: ProposedOutletRow | null;
  selectedEval: SiteFeasibilityEvaluation | null;
  onMutated: (msg: string) => void;
  onError: (msg: string) => void;
  activeRole: UserRole;
  darkMode?: boolean;
}) {
  const [editingRow, setEditingRow] = useState<CannibalizationBreakdownRow | null>(null);
  const [saving, setSaving] = useState(false);

  if (!selectedSite || !selectedEval) return null;

  const { cannibalization } = selectedEval;
  const canEdit = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole);
  const proximityFlags = cannibalization.perOutletBreakdown.filter((r) => r.proximityAdvisory === 'PROXIMITY_REVIEW_REQUIRED').length;

  const handleSaveCannib = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/expansion-intel/sites/${selectedSite.id}/cannibalization`, {
        method: 'POST',
        body: JSON.stringify({
          impacted_outlet_id: editingRow.impactedOutletId,
          overlap_delivery_pct: editingRow.overlapDeliveryPct,
          overlap_customer_pct: editingRow.overlapCustomerPct,
          documented_migration_rate_pct: editingRow.documentedMigrationRatePct,
          market_expansion_factor_pct: editingRow.marketExpansionFactorPct,
          verification_status: editingRow.verificationStatus,
          methodology_note: editingRow.methodologyNote,
          evidence_source: editingRow.evidenceSource,
        }),
      });
      setEditingRow(null);
      onMutated(`Documented cannibalization & market expansion factors vs ${editingRow.outletCode}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save cannibalization factor');
    } finally {
      setSaving(false);
    }
  };

  const bridgeChartOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 64, right: 24, top: 28, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: ['Gross Site 36M Rev', 'Documented Migration', 'Net Incremental 36M Rev'],
    },
    yAxis: { type: 'value' as const, name: 'IDR (B)', axisLabel: { fontSize: 10, formatter: '{value}B' } },
    series: [
      {
        name: 'Revenue Impact (B IDR)',
        type: 'bar' as const,
        barMaxWidth: 58,
        itemStyle: {
          color: (p: { dataIndex: number }) => (p.dataIndex === 1 ? '#d97706' : p.dataIndex === 2 ? '#059669' : '#1d4ed8'),
        },
        label: { show: true, position: 'top' as const, formatter: '{c}B' },
        data: [
          Number((cannibalization.grossIncremental36MRevenueIdr / 1e9).toFixed(2)),
          Number((cannibalization.migratedExisting36MRevenueIdr / 1e9).toFixed(2)),
          Number((cannibalization.netIncremental36MRevenueIdr / 1e9).toFixed(2)),
        ],
      },
    ],
  };

  const cols: ColumnDef<CannibalizationBreakdownRow>[] = [
    {
      key: 'outlet',
      header: 'Existing Outlet',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.outletCode} · {r.outletName}</div>
          <div className="text-[11px] text-slate-500">{r.city} · {r.crmLoyaltyMembers} CRM loyalty members</div>
        </div>
      ),
    },
    { key: 'dist', header: 'Distance', align: 'right', render: (r) => `${r.distanceKm} km` },
    { key: 'ovDel', header: 'Delivery Overlap', align: 'right', render: (r) => `${r.overlapDeliveryPct}%` },
    { key: 'ovCust', header: 'CRM Overlap', align: 'right', render: (r) => `${r.overlapCustomerPct}%` },
    { key: 'mig', header: 'Documented Migration', align: 'right', render: (r) => `${r.documentedMigrationRatePct}%` },
    { key: 'exp', header: 'New Market Growth', align: 'right', render: (r) => `${r.marketExpansionFactorPct}%` },
    { key: 'impact', header: 'Est. Migrated / Mo', align: 'right', render: (r) => formatIDR(r.estMigratedMonthlyIdr, true) },
    {
      key: 'adv',
      header: 'Status',
      render: (r) => (
        <StatusIndicator
          kind={r.proximityAdvisory === 'PROXIMITY_REVIEW_REQUIRED' ? 'warning' : r.proximityAdvisory === 'DOCUMENTED' ? 'success' : 'neutral'}
          label={r.proximityAdvisory === 'PROXIMITY_REVIEW_REQUIRED' ? 'NEEDS REVIEW' : r.proximityAdvisory}
        />
      ),
    },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (r) =>
        canEdit ? (
          <button type="button" onClick={() => setEditingRow(r)} className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline">
            Document Study
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <FeedbackBanner
        tone={proximityFlags > 0 ? 'warning' : 'info'}
        title="Evidence-Only Cannibalization Policy"
        message={
          proximityFlags > 0
            ? `${proximityFlags} existing outlet(s) fall within combined delivery radius and have not been studied yet (0% migration assumed until documented). Proximity alone never auto-deducts revenue.`
            : 'All delivery zone overlaps are explicitly documented with CRM customer overlap and market-expansion factors.'
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Nearest Existing Outlet" value={`${cannibalization.nearestOutletKm} km`} subtext="Haversine Distance" />
        <StatCard label="Gross Incremental 36M Rev" value={formatIDR(cannibalization.grossIncremental36MRevenueIdr, true)} subtext="Before Migration" />
        <StatCard label="Documented Migration (36M)" value={formatIDR(cannibalization.migratedExisting36MRevenueIdr, true)} subtext="Evidence-Based Haircut" tone="warning" />
        <StatCard label="Net Incremental NPV" value={formatIDR(cannibalization.netIncrementalNpvIdr, true)} subtext={`Net Rev: ${formatIDR(cannibalization.netIncremental36MRevenueIdr, true)}`} tone={cannibalization.netIncrementalNpvIdr > 0 ? 'success' : 'danger'} />
      </div>

      {editingRow && (
        <SectionCard
          title={`Document Cannibalization Assumption: ${selectedSite.code} vs ${editingRow.outletCode} (${editingRow.distanceKm} km)`}
          headerRight={
            <button type="button" onClick={() => setEditingRow(null)} className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded">
              Cancel
            </button>
          }
        >
          <form onSubmit={handleSaveCannib} className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Delivery Polygon Overlap (%)</label>
              <input type="number" min={0} max={100} value={editingRow.overlapDeliveryPct} onChange={(e) => setEditingRow({ ...editingRow, overlapDeliveryPct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">CRM Customer Overlap (%)</label>
              <input type="number" min={0} max={100} value={editingRow.overlapCustomerPct} onChange={(e) => setEditingRow({ ...editingRow, overlapCustomerPct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Documented Migration Rate (%)</label>
              <input type="number" min={0} max={60} step="0.5" value={editingRow.documentedMigrationRatePct} onChange={(e) => setEditingRow({ ...editingRow, documentedMigrationRatePct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Market Expansion Factor (%)</label>
              <input type="number" min={20} max={100} value={editingRow.marketExpansionFactorPct} onChange={(e) => setEditingRow({ ...editingRow, marketExpansionFactorPct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">Evidence Source</label>
              <input value={editingRow.evidenceSource} onChange={(e) => setEditingRow({ ...editingRow, evidenceSource: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">Methodology Note</label>
              <input value={editingRow.methodologyNote} onChange={(e) => setEditingRow({ ...editingRow, methodologyNote: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="col-span-2 sm:col-span-4 flex justify-end">
              <button type="submit" disabled={saving} className="min-h-[34px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> {saving ? 'Saving...' : 'Save Documented Factor'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5">
          <SectionCard title="Gross vs Migrated vs Net Incremental Revenue (36M)">
            <EChartBox option={bridgeChartOption} height={260} darkMode={darkMode} ariaLabel="Bar chart bridging gross incremental revenue, migrated revenue, and net incremental revenue" />
          </SectionCard>
        </div>
        <div className="lg:col-span-7">
          <SectionCard title="Existing Network Proximity & Overlap Matrix">
            <DataTable rows={cannibalization.perOutletBreakdown} columns={cols} rowKey={(r) => r.impactedOutletId} pageSize={8} />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

const APPROVAL_STAGES: ExpansionApprovalStatus[] = [
  'DRAFT',
  'UNDER_REVIEW',
  'FINANCE_APPROVED',
  'MANAGEMENT_APPROVED',
  'APPROVED',
];

export function ExpansionApprovalSubView({
  overview,
  selectedSite,
  onMutated,
  onError,
  activeRole,
}: {
  overview: ExpansionIntelOverviewResponse;
  selectedSite: ProposedOutletRow | null;
  onMutated: (msg: string) => void;
  onError: (msg: string) => void;
  activeRole: UserRole;
}) {
  const [notes, setNotes] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [busy, setBusy] = useState(false);

  if (!selectedSite) return null;

  const versions = overview.selectedSiteVersions;
  const logs = overview.selectedSiteApprovalLogs;

  const handleTransition = async (targetStatus: ExpansionApprovalStatus) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/expansion-intel/sites/${selectedSite.id}/approval`, {
        method: 'POST',
        body: JSON.stringify({
          targetStatus,
          decisionNotes: notes || `Transitioned to ${targetStatus} via Executive Governance`,
          supportingEvidenceRef: evidenceRef || selectedSite.location_source_ref,
        }),
      });
      setNotes('');
      onMutated(
        targetStatus === 'APPROVED'
          ? `Site ${selectedSite.code} APPROVED by Owner & immutable financial snapshot frozen.`
          : `Site ${selectedSite.code} transitioned to ${targetStatus}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Approval workflow transition blocked');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishLive = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/expansion-intel/sites/${selectedSite.id}/publish-to-portfolio`, { method: 'POST' });
      onMutated(`Published APPROVED site ${selectedSite.code} (${selectedSite.name}) into active Outlets table.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to publish site to portfolio');
    } finally {
      setBusy(false);
    }
  };

  const nextActionMap: Record<ExpansionApprovalStatus, Array<{ target: ExpansionApprovalStatus; label: string; tone: string }>> = {
    DRAFT: [{ target: 'UNDER_REVIEW', label: 'Submit for Review', tone: 'bg-blue-700 text-white' }],
    UNDER_REVIEW: [
      { target: 'FINANCE_APPROVED', label: 'Finance Approve', tone: 'bg-blue-700 text-white' },
      { target: 'REJECTED', label: 'Reject Site', tone: 'bg-rose-600 text-white' },
    ],
    FINANCE_APPROVED: [
      { target: 'MANAGEMENT_APPROVED', label: 'Management Approve', tone: 'bg-indigo-700 text-white' },
      { target: 'REJECTED', label: 'Reject Site', tone: 'bg-rose-600 text-white' },
    ],
    MANAGEMENT_APPROVED: [
      { target: 'APPROVED', label: 'Owner Final Approve & Freeze Model', tone: 'bg-emerald-700 text-white' },
      { target: 'REJECTED', label: 'Reject Site', tone: 'bg-rose-600 text-white' },
    ],
    APPROVED: [],
    REJECTED: [{ target: 'DRAFT', label: 'Re-open as Draft', tone: 'bg-slate-800 text-white' }],
  };

  const actions = nextActionMap[selectedSite.approval_status] ?? [];

  return (
    <div className="space-y-5">
      <SectionCard
        title={`5-Stage Investment Approval Workflow: ${selectedSite.code} · ${selectedSite.name}`}
        subtitle={`Current Active Role: ${activeRole} · Every approval gate checks itemized CAPEX & supporting evidence before advancing.`}
        headerRight={
          <StatusIndicator
            kind={selectedSite.approval_status === 'APPROVED' ? 'success' : selectedSite.approval_status === 'REJECTED' ? 'danger' : 'info'}
            label={selectedSite.approval_status}
          />
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
          {APPROVAL_STAGES.map((stage, i) => {
            const currentIdx = APPROVAL_STAGES.indexOf(selectedSite.approval_status);
            const passed = selectedSite.approval_status !== 'REJECTED' && currentIdx >= i;
            const active = selectedSite.approval_status === stage;
            return (
              <div
                key={stage}
                className={`p-2.5 rounded border text-xs ${
                  active
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-semibold'
                    : passed
                      ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                }`}
              >
                <div className="font-mono text-[10px]">STAGE 0{i + 1}</div>
                <div className="mt-0.5 truncate">{stage.replace(/_/g, ' ')}</div>
              </div>
            );
          })}
        </div>

        {actions.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-3 border-t border-slate-100 dark:border-slate-800 items-end">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Decision Notes / Committee Rationale</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Required for rejections or conditions..."
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Supporting Evidence Doc Ref</label>
              <input
                value={evidenceRef}
                onChange={(e) => setEvidenceRef(e.target.value)}
                placeholder={selectedSite.location_source_ref || 'LOI-REF / Survey-ID'}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              {actions.map((act) => (
                <button
                  key={act.target}
                  type="button"
                  disabled={busy}
                  onClick={() => handleTransition(act.target)}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded font-medium ${act.tone} disabled:opacity-50`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> {act.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {selectedSite.approval_status === 'APPROVED' && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium">
              <Lock className="w-4 h-4" aria-hidden="true" />
              Approved by {selectedSite.approved_by || 'Owner'} · Immutable Snapshot #{selectedSite.approved_model_version_id} Locked
            </div>
            {selectedSite.linked_outlet_id ? (
              <StatusIndicator kind="success" label={`Published to Live Outlet #${selectedSite.linked_outlet_id}`} />
            ) : (
              ['OWNER', 'MANAGEMENT'].includes(activeRole) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePublishLive}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-medium"
                >
                  <Rocket className="w-3.5 h-3.5" aria-hidden="true" /> Publish Approved Site to Live Portfolio
                </button>
              )
            )}
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Saved & Frozen Model Versions">
          {versions.length === 0 ? (
            <p className="text-xs text-slate-500">No saved model snapshots yet. Save one from Scenario Simulator or reach Owner Approval to freeze automatically.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {versions.map((v) => (
                <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold flex items-center gap-1.5">
                      <span>{v.version_label}</span>
                      {v.frozen_at_approval === 1 && <StatusIndicator kind="success" label="FROZEN" />}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      NPV {formatIDR(v.npv_idr, true)} · IRR {formatPct(v.irr_pct)} · Payback {v.payback_months}m · By {v.created_by}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">{v.created_at.slice(0, 10)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Governance Approval Audit Trail">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">No workflow transitions recorded for this site yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold font-mono text-[11px]">{l.from_status} → {l.to_status}</span>
                    <span className="text-[11px] text-slate-500">{l.actor_name} ({l.actor_role})</span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{l.decision_notes}</div>
                  {l.supporting_evidence_ref && <div className="font-mono text-[10px] text-slate-400">Ref: {l.supporting_evidence_ref}</div>}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

export function ExpansionPortfolioPerformanceSubView({
  overview,
  data,
  outlets,
  onChanged,
  onMutated,
  onError,
  darkMode = false,
}: {
  overview: ExpansionIntelOverviewResponse;
  data: ModelResponse;
  outlets: Outlet[];
  onChanged: () => void;
  onMutated: (msg: string) => void;
  onError: (msg: string) => void;
  darkMode?: boolean;
}) {
  const { centralKitchen, model } = data;
  const { expansionGates, outletScorecard, kpis, valuation } = model;
  const { baseline, withApprovedPipeline, withFullPipeline } = overview.portfolioComparison;

  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [gatesDb, setGatesDb] = useState<ExpansionGateRow[]>([]);
  const [gateDrafts, setGateDrafts] = useState<Record<number, { minVal: string; desc: string }>>({});
  const [ckForm, setCkForm] = useState({
    active: centralKitchen.active === 1,
    capex_idr: centralKitchen.capex_idr,
    monthly_opex_idr: centralKitchen.monthly_opex_idr,
    food_cost_savings_pct: centralKitchen.food_cost_savings_pct,
    production_capacity_units: centralKitchen.production_capacity_units,
    allocation_method: centralKitchen.allocation_method,
  });

  const loadGates = async () => {
    const res = await apiFetch<ExpansionGateRow[]>('/api/v1/expansion/gates');
    setGatesDb(res);
    const d: Record<number, { minVal: string; desc: string }> = {};
    for (const g of res) d[g.id] = { minVal: String(g.min_value), desc: g.threshold_desc };
    setGateDrafts(d);
  };

  useEffect(() => {
    loadGates();
  }, []);

  useEffect(() => {
    setCkForm({
      active: centralKitchen.active === 1,
      capex_idr: centralKitchen.capex_idr,
      monthly_opex_idr: centralKitchen.monthly_opex_idr,
      food_cost_savings_pct: centralKitchen.food_cost_savings_pct,
      production_capacity_units: centralKitchen.production_capacity_units,
      allocation_method: centralKitchen.allocation_method,
    });
  }, [centralKitchen]);

  const handleSaveOutletEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOutlet) return;
    try {
      await apiFetch(`/api/v1/outlets/${editingOutlet.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editingOutlet),
      });
      setEditingOutlet(null);
      onChanged();
      onMutated(`Saved live economics for ${editingOutlet.code} · ${editingOutlet.name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update live outlet');
    }
  };

  const handleSaveCk = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/expansion/central-kitchen', {
        method: 'PATCH',
        body: JSON.stringify(ckForm),
      });
      onChanged();
      onMutated(`Central Kitchen updated (${ckForm.active ? 'ACTIVE' : 'INACTIVE'}).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update Central Kitchen');
    }
  };

  const handleSaveGate = async (id: number) => {
    const d = gateDrafts[id];
    if (!d) return;
    try {
      await apiFetch(`/api/v1/expansion/gates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ min_value: Number(d.minVal), threshold_desc: d.desc }),
      });
      await loadGates();
      onChanged();
      onMutated('Expansion readiness gate saved and re-evaluated.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update gate threshold');
    }
  };

  const portfolioChartOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 48, top: 34, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: [baseline.label, withApprovedPipeline.label, withFullPipeline.label],
      axisLabel: { fontSize: 10 },
    },
    yAxis: [
      { type: 'value' as const, name: 'IDR (B)', axisLabel: { fontSize: 10, formatter: '{value}B' } },
      { type: 'value' as const, name: 'IRR %', axisLabel: { fontSize: 10, formatter: '{value}%' } },
    ],
    series: [
      {
        name: '36M Revenue (B IDR)',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: [
          Number((baseline.revenue36M / 1e9).toFixed(2)),
          Number((withApprovedPipeline.revenue36M / 1e9).toFixed(2)),
          Number((withFullPipeline.revenue36M / 1e9).toFixed(2)),
        ],
      },
      {
        name: '36M EBITDA (B IDR)',
        type: 'bar' as const,
        itemStyle: { color: '#059669' },
        data: [
          Number((baseline.ebitda36M / 1e9).toFixed(2)),
          Number((withApprovedPipeline.ebitda36M / 1e9).toFixed(2)),
          Number((withFullPipeline.ebitda36M / 1e9).toFixed(2)),
        ],
      },
      {
        name: 'Portfolio IRR %',
        type: 'line' as const,
        yAxisIndex: 1,
        itemStyle: { color: '#d97706' },
        lineStyle: { width: 2.5 },
        data: [Number(baseline.irrPct.toFixed(1)), Number(withApprovedPipeline.irrPct.toFixed(1)), Number(withFullPipeline.irrPct.toFixed(1))],
      },
    ],
  };

  const scorecardCols: ColumnDef<OutletScorecardRow>[] = [
    { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
    {
      key: 'name',
      header: 'Live Outlet',
      render: (r) => (
        <div>
          <div className="font-medium text-xs">{r.name}</div>
          <div className="text-[11px] text-slate-500">{r.city} · M{r.openingMonth} · {r.status}</div>
        </div>
      ),
    },
    { key: 'tx', header: 'Tx/Mo', align: 'right', render: (r) => formatNum(r.monthlyTransactions) },
    { key: 'rev', header: 'Rev/Mo', align: 'right', render: (r) => formatIDR(r.monthlyRevenue, true) },
    { key: 'ebitda', header: 'EBITDA/Mo', align: 'right', render: (r) => formatIDR(r.storeEbitda, true) },
    { key: 'margin', header: 'EBITDA %', align: 'right', render: (r) => formatPct(r.storeEbitdaMarginPct) },
    { key: 'payback', header: 'Payback', align: 'right', render: (r) => `${r.paybackMonths} mo` },
    {
      key: 'edit',
      header: 'Edit',
      align: 'right',
      render: (r) => {
        const raw = outlets.find((o) => o.id === r.outletId);
        return raw ? (
          <button type="button" onClick={() => setEditingOutlet(raw)} className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline">
            <Edit3 className="w-3 h-3" aria-hidden="true" /> Edit Econ
          </button>
        ) : null;
      },
    },
  ];

  const passingGates = expansionGates.filter((g) => g.status === 'PASS').length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StatCard label={baseline.label} value={formatIDR(baseline.revenue36M, true)} subtext={`NPV ${formatIDR(baseline.npv, true)} · IRR ${formatPct(baseline.irrPct)}`} />
        <StatCard label={withApprovedPipeline.label} value={formatIDR(withApprovedPipeline.revenue36M, true)} subtext={`NPV ${formatIDR(withApprovedPipeline.npv, true)} · Min Cash ${formatIDR(withApprovedPipeline.minCash, true)}`} tone="success" />
        <StatCard label={withFullPipeline.label} value={formatIDR(withFullPipeline.revenue36M, true)} subtext={`NPV ${formatIDR(withFullPipeline.npv, true)} · Min Cash ${formatIDR(withFullPipeline.minCash, true)}`} />
      </div>

      <SectionCard
        title="Consolidated Portfolio Rollout Scale Impact (Untouched Live Baseline vs Expansion Cohorts)"
        subtitle="Existing outlet performance remains untouched during planning until explicit board-approved publication."
      >
        <EChartBox option={portfolioChartOption} height={260} darkMode={darkMode} ariaLabel="Consolidated portfolio comparison chart across live baseline, approved expansion, and full pipeline" />
      </SectionCard>

      {editingOutlet && (
        <SectionCard
          title={`Edit Live Outlet Economics: ${editingOutlet.code} · ${editingOutlet.name}`}
          headerRight={<button type="button" onClick={() => setEditingOutlet(null)} className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded">Cancel</button>}
        >
          <form onSubmit={handleSaveOutletEdit} className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs items-end">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Status</label>
              <select value={editingOutlet.status} onChange={(e) => setEditingOutlet({ ...editingOutlet, status: e.target.value as Outlet['status'] })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="ACTIVE">ACTIVE</option>
                <option value="RAMPING">RAMPING</option>
                <option value="PLANNED">PLANNED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Mature Daily Tx</label>
              <input type="number" value={editingOutlet.mature_daily_tx} onChange={(e) => setEditingOutlet({ ...editingOutlet, mature_daily_tx: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Base AOV (IDR)</label>
              <input type="number" value={editingOutlet.base_aov_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, base_aov_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Monthly Rent (IDR)</label>
              <input type="number" value={editingOutlet.monthly_rent_idr} onChange={(e) => setEditingOutlet({ ...editingOutlet, monthly_rent_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="submit" className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Live Store
            </button>
          </form>
        </SectionCard>
      )}

      <SectionCard title="Active & Live Outlet Scorecard (103_Multi_Outlet_PnL)">
        <DataTable rows={outletScorecard} columns={scorecardCols} rowKey={(r) => r.outletId} pageSize={10} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Central Kitchen Commissary Configurator (104_Central_Kitchen)"
          headerRight={<StatusIndicator kind={ckForm.active ? 'success' : 'neutral'} label={ckForm.active ? 'ACTIVE' : 'INACTIVE'} />}
        >
          <form onSubmit={handleSaveCk} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Status</label>
                <select value={ckForm.active ? '1' : '0'} onChange={(e) => setCkForm({ ...ckForm, active: e.target.value === '1' })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  <option value="1">ACTIVE (Commissary Enabled)</option>
                  <option value="0">INACTIVE (Store-Direct)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Allocation Method</label>
                <select value={ckForm.allocation_method} onChange={(e) => setCkForm({ ...ckForm, allocation_method: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  <option value="REVENUE_PROPORTIONAL">REVENUE_PROPORTIONAL</option>
                  <option value="TX_PROPORTIONAL">TX_PROPORTIONAL</option>
                  <option value="EQUAL_SPLIT">EQUAL_SPLIT</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Facility CapEx (IDR)</label>
                <input type="number" value={ckForm.capex_idr} onChange={(e) => setCkForm({ ...ckForm, capex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Monthly Opex (IDR)</label>
                <input type="number" value={ckForm.monthly_opex_idr} onChange={(e) => setCkForm({ ...ckForm, monthly_opex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">COGS Savings (%)</label>
                <input type="number" step="0.1" value={ckForm.food_cost_savings_pct} onChange={(e) => setCkForm({ ...ckForm, food_cost_savings_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Capacity (Units/Mo)</label>
                <input type="number" value={ckForm.production_capacity_units} onChange={(e) => setCkForm({ ...ckForm, production_capacity_units: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="min-h-[34px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Central Kitchen Config
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Configurable Expansion Readiness Gates (105_Expansion_Gates)"
          headerRight={<StatusIndicator kind={passingGates === expansionGates.length ? 'success' : 'warning'} label={`${passingGates}/${expansionGates.length} PASS`} />}
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {gatesDb.map((g, idx) => {
              const liveGate = expansionGates[idx];
              const d = gateDrafts[g.id] ?? { minVal: String(g.min_value), desc: g.threshold_desc };
              return (
                <div key={g.id} className="py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">{g.gate_name}</div>
                      <div className="text-[11px] text-slate-500">Current Actual: <span className="font-mono font-semibold">{liveGate?.currentValueFormatted ?? '—'}</span></div>
                    </div>
                    {liveGate && (
                      <StatusIndicator kind={liveGate.status === 'PASS' ? 'success' : liveGate.status === 'CONDITIONAL' ? 'warning' : 'danger'} label={liveGate.status} />
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="number" value={d.minVal} onChange={(e) => setGateDrafts((p) => ({ ...p, [g.id]: { ...d, minVal: e.target.value } }))} className="w-24 min-h-[30px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    <input value={d.desc} onChange={(e) => setGateDrafts((p) => ({ ...p, [g.id]: { ...d, desc: e.target.value } }))} className="flex-1 min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    <button type="button" onClick={() => handleSaveGate(g.id)} className="min-h-[30px] px-2.5 py-1 bg-slate-900 dark:bg-blue-700 text-white rounded font-medium">Save</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex justify-between">
            <span>Consolidated 36M Rev: {formatIDR(kpis.total36MRevenue, true)}</span>
            <span>EV: {formatIDR(valuation.enterpriseValue, true)} · IRR: {formatPct(valuation.irrPct)}</span>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
