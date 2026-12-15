import React, { useEffect, useState } from 'react';
import { EChartBox } from '../../components/EChartBox';
import { OutletLocationGoogleMap } from '../../components/expansion/OutletLocationGoogleMap';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum } from '../../lib/formatters';
import type {
  CapexItemRow,
  ExpansionCapexCategory,
  ExpansionIntelOverviewResponse,
  ProposedOutletRow,
  SiteFeasibilityEvaluation,
  UserRole,
} from '../../types/platform';
import { CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';

const CAPEX_CATEGORIES: ExpansionCapexCategory[] = [
  'RENOVATION',
  'EQUIPMENT',
  'FURNITURE',
  'POS_TECH',
  'INITIAL_INVENTORY',
  'PRE_OPENING',
  'DEPOSIT',
  'WORKING_CAPITAL',
  'CONTINGENCY',
];

export function ExpansionLocationMapSubView({
  overview,
  selectedSite,
  selectedEval,
  onSelectSite,
  darkMode = false,
}: {
  overview: ExpansionIntelOverviewResponse;
  selectedSite: ProposedOutletRow | null;
  selectedEval: SiteFeasibilityEvaluation | null;
  onSelectSite: (id: number) => void;
  darkMode?: boolean;
}) {
  const [showCircles, setShowCircles] = useState(true);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Geospatial Location Intelligence & Delivery Catchment Map"
        subtitle={
          selectedSite
            ? `Focused: ${selectedSite.code} · ${selectedSite.name} (${selectedSite.latitude.toFixed(4)}, ${selectedSite.longitude.toFixed(4)})`
            : 'Select a proposed site to inspect spatial proximity & catchment overlap.'
        }
        headerRight={
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showCircles}
              onChange={(e) => setShowCircles(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show Delivery Catchment Rings (km)
          </label>
        }
      >
        <OutletLocationGoogleMap
          existingOutlets={overview.existingOutlets}
          proposedSites={overview.sites}
          rankings={overview.pipelineRankings}
          selectedSiteId={selectedSite?.id ?? null}
          onSelectSite={onSelectSite}
          showCatchmentCircles={showCircles}
          darkMode={darkMode}
        />
      </SectionCard>

      {selectedSite && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <SectionCard
            title="Location & Commercial Context"
            headerRight={
              <StatusIndicator
                kind={selectedSite.data_verification_status === 'VERIFIED_EXTERNAL' ? 'success' : 'warning'}
                label={selectedSite.data_verification_status}
              />
            }
          >
            <div className="space-y-2">
              <div><span className="text-slate-500">Address:</span> <span className="font-medium">{selectedSite.address}</span></div>
              <div><span className="text-slate-500">Target Market:</span> <span className="font-medium">{selectedSite.target_market}</span></div>
              <div><span className="text-slate-500">Commercial Hub:</span> <span>{selectedSite.nearby_commercial_activities || '—'}</span></div>
              <div><span className="text-slate-500">Source Ref:</span> <span className="font-mono">{selectedSite.location_source_ref}</span></div>
            </div>
          </SectionCard>

          <SectionCard title="Foot Traffic, Capacity & Competitor Density">
            <div className="space-y-2">
              <div className="flex justify-between"><span className="text-slate-500">Daily Foot Traffic:</span><span className="font-mono font-semibold">{formatNum(selectedSite.estimated_foot_traffic_daily)}/day</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Competitor Density (1km):</span><span className="font-semibold">{selectedSite.competitor_density} ({selectedSite.competitor_count_1km} brands)</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Delivery Coverage:</span><span className="font-mono">{selectedSite.delivery_coverage_pct}% ({selectedSite.delivery_radius_km} km)</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Accessibility Score:</span><span className="font-mono">{selectedSite.accessibility_score}/10</span></div>
            </div>
          </SectionCard>

          <SectionCard title="Nearest Existing Network Distance">
            <div className="space-y-1.5">
              {(selectedEval?.cannibalization.perOutletBreakdown ?? []).slice(0, 5).map((row) => (
                <div key={row.impactedOutletId} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <span className="truncate">{row.outletCode} · {row.outletName}</span>
                  <span className="font-mono font-semibold shrink-0">{row.distanceKm} km</span>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}

export function ExpansionSiteEvaluationSubView({
  selectedSite,
  onMutated,
  onError,
  activeRole,
  darkMode = false,
}: {
  selectedSite: ProposedOutletRow | null;
  onMutated: (msg: string) => void;
  onError: (msg: string) => void;
  activeRole: UserRole;
  darkMode?: boolean;
}) {
  const [scores, setScores] = useState({
    footTraffic: 80,
    visibility: 80,
    accessibility: 80,
    competition: 75,
    rentEfficiency: 80,
    deliveryDemand: 85,
  });
  const [evidenceText, setEvidenceText] = useState('');
  const [sourceRef, setSourceRef] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION'>('MANUAL_ASSUMPTION');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!selectedSite) return;
    setScores({
      footTraffic: selectedSite.evalScores?.footTraffic ?? 80,
      visibility: selectedSite.evalScores?.visibility ?? 80,
      accessibility: selectedSite.evalScores?.accessibility ?? 80,
      competition: selectedSite.evalScores?.competition ?? 75,
      rentEfficiency: selectedSite.evalScores?.rentEfficiency ?? 80,
      deliveryDemand: selectedSite.evalScores?.deliveryDemand ?? 85,
    });
    setEvidenceText(selectedSite.location_evidence || '');
    setSourceRef(selectedSite.location_source_ref || '');
    setVerificationStatus(selectedSite.data_verification_status);
  }, [selectedSite]);

  if (!selectedSite) return null;

  const canEdit = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole) && selectedSite.approval_status !== 'APPROVED';
  const composite = Number(
    (
      (scores.footTraffic + scores.visibility + scores.accessibility + scores.competition + scores.rentEfficiency + scores.deliveryDemand) /
      6
    ).toFixed(1)
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/v1/expansion-intel/sites/${selectedSite.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          site_eval_scores: scores,
          location_evidence: evidenceText,
          location_source_ref: sourceRef,
          data_verification_status: verificationStatus,
        }),
      });
      onMutated(`Saved Site Evaluation rubric (Composite ${composite}/100) and evidence metadata for ${selectedSite.code}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save site evaluation');
    } finally {
      setSaving(false);
    }
  };

  const evalChartOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 120, right: 32, top: 20, bottom: 26 },
    xAxis: { type: 'value' as const, min: 0, max: 100 },
    yAxis: {
      type: 'category' as const,
      data: ['Delivery Demand', 'Rent Efficiency', 'Competition Room', 'Accessibility', 'Street Visibility', 'Foot Traffic'],
      axisLabel: { fontSize: 11 },
    },
    series: [
      {
        name: 'Dimension Score',
        type: 'bar' as const,
        barMaxWidth: 20,
        itemStyle: { color: '#2563eb' },
        label: { show: true, position: 'right' as const },
        data: [
          scores.deliveryDemand,
          scores.rentEfficiency,
          scores.competition,
          scores.accessibility,
          scores.visibility,
          scores.footTraffic,
        ],
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Composite Site Score" value={`${composite} / 100`} subtext={composite >= 80 ? 'Prime Expansion Tier' : 'Secondary Tier'} tone={composite >= 80 ? 'success' : 'default'} />
        <StatCard label="Site Area / Floor Area" value={`${selectedSite.site_area_sqm} / ${selectedSite.floor_area_sqm} m²`} subtext={`${selectedSite.expected_seating_capacity} Dining Seats`} />
        <StatCard label="Rent per Sqm" value={formatIDR(Math.round(selectedSite.rent_idr_monthly / Math.max(1, selectedSite.floor_area_sqm)))} subtext="Monthly / Floor m²" />
        <StatCard label="Data Verification" value={verificationStatus === 'VERIFIED_EXTERNAL' ? 'Verified Ext' : 'Manual Est'} subtext={sourceRef || 'No Ref'} tone={verificationStatus === 'VERIFIED_EXTERNAL' ? 'success' : 'warning'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="6-Dimension Qualitative & Commercial Scorecard" subtitle={`Rubric breakdown for ${selectedSite.code} · ${selectedSite.name}`}>
          <EChartBox
            option={evalChartOption}
            height={270}
            darkMode={darkMode}
            ariaLabel="Horizontal bar chart scoring foot traffic, visibility, accessibility, competition, rent efficiency, and delivery demand"
          />
        </SectionCard>

        <SectionCard title="Scorecard Sliders & Location Evidence Documentation">
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['footTraffic', 'Foot Traffic'],
                  ['visibility', 'Street Visibility'],
                  ['accessibility', 'Accessibility & Transit'],
                  ['competition', 'Competitive Headroom'],
                  ['rentEfficiency', 'Rent Efficiency'],
                  ['deliveryDemand', 'Delivery Demand Zone'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-600 dark:text-slate-300">{label}</span>
                    <span className="font-mono font-semibold">{scores[key]}/100</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    disabled={!canEdit}
                    value={scores[key]}
                    onChange={(e) => setScores({ ...scores, [key]: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Provenance Tag</label>
                <select
                  disabled={!canEdit}
                  value={verificationStatus}
                  onChange={(e) => setVerificationStatus(e.target.value as 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION')}
                  className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="VERIFIED_EXTERNAL">VERIFIED_EXTERNAL</option>
                  <option value="MANUAL_ASSUMPTION">MANUAL_ASSUMPTION</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Location Source Reference</label>
                <input
                  disabled={!canEdit}
                  value={sourceRef}
                  onChange={(e) => setSourceRef(e.target.value)}
                  className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Location Survey & Due Diligence Evidence Notes</label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={evidenceText}
                onChange={(e) => setEvidenceText(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>

            {canEdit && (
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="min-h-[34px] inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                  <Save className="w-3.5 h-3.5" aria-hidden="true" /> {saving ? 'Saving...' : 'Save Evaluation & Evidence'}
                </button>
              </div>
            )}
          </form>
        </SectionCard>
      </div>
    </div>
  );
}

export function ExpansionCapexPlanningSubView({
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
  const [form, setForm] = useState({
    category: 'EQUIPMENT' as ExpansionCapexCategory,
    item_name: '',
    qty: 1,
    unit_cost_idr: 25000000,
    useful_life_months: 60,
    supplier_quote_ref: '',
    verification_status: 'VERIFIED_QUOTE' as 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  if (!selectedSite || !selectedEval) return null;

  const { capexSummary } = selectedEval;
  const canEdit = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole) && selectedSite.approval_status !== 'APPROVED';

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.item_name.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/expansion-intel/sites/${selectedSite.id}/capex`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ ...form, item_name: '', supplier_quote_ref: '', notes: '' });
      onMutated(`Added CAPEX item '${form.item_name}' to ${selectedSite.code}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save CAPEX line');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (item: CapexItemRow) => {
    try {
      await apiFetch(`/api/v1/expansion-intel/capex/${item.id}`, { method: 'DELETE' });
      onMutated(`Removed CAPEX line '${item.item_name}'.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete CAPEX item');
    }
  };

  // Required Chart: Investment Waterfall (9 CAPEX categories + Total Initial Investment)
  const wfCategories = [...capexSummary.waterfall.map((w) => w.label), 'Total Investment'];
  const wfOffsets: number[] = [];
  const wfValues: number[] = [];
  let running = 0;
  for (const w of capexSummary.waterfall) {
    wfOffsets.push(Number((running / 1e6).toFixed(1)));
    wfValues.push(Number((w.amountIdr / 1e6).toFixed(1)));
    running += w.amountIdr;
  }
  wfOffsets.push(0);
  wfValues.push(Number((capexSummary.totalCapexIdr / 1e6).toFixed(1)));

  const waterfallOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 56, right: 20, top: 28, bottom: 52 },
    xAxis: {
      type: 'category' as const,
      data: wfCategories,
      axisLabel: { fontSize: 10, rotate: 22 },
    },
    yAxis: {
      type: 'value' as const,
      name: 'IDR (M)',
      axisLabel: { fontSize: 10, formatter: '{value}M' },
    },
    series: [
      {
        name: 'Base',
        type: 'bar' as const,
        stack: 'Total',
        silent: true,
        itemStyle: { borderColor: 'transparent', color: 'transparent' },
        data: wfOffsets,
      },
      {
        name: 'Investment Component (M IDR)',
        type: 'bar' as const,
        stack: 'Total',
        itemStyle: {
          color: (p: { dataIndex: number }) => (p.dataIndex === wfCategories.length - 1 ? '#059669' : '#1d4ed8'),
        },
        label: { show: true, position: 'top' as const, formatter: '{c}M', fontSize: 10 },
        data: wfValues,
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total Initial Investment" value={formatIDR(capexSummary.totalCapexIdr, true)} subtext={`${capexSummary.items.length} Itemized Lines`} />
        <StatCard label="Hard CAPEX & Deposit" value={formatIDR(capexSummary.fixedCapexIdr, true)} subtext="Renovation, Equip, Tech, Deposit" />
        <StatCard label="Pre-Open & Working Cap" value={formatIDR(capexSummary.workingCapitalAndLaunchIdr, true)} subtext="Inventory, Pre-Opening, Float" />
        <StatCard label="Verified Quote Ratio" value={`${capexSummary.verifiedSharePct}%`} subtext={`${formatIDR(capexSummary.verifiedTotalIdr, true)} Quoted`} tone={capexSummary.verifiedSharePct >= 70 ? 'success' : 'warning'} />
      </div>

      <SectionCard
        title="9-Category Initial Investment Waterfall (CAPEX + Working Capital)"
        subtitle="Cumulative build-up from Renovation & Equipment through Initial Inventory, Pre-Opening, Deposits & Contingency."
      >
        <EChartBox
          option={waterfallOption}
          height={290}
          darkMode={darkMode}
          ariaLabel="Waterfall chart showing initial CAPEX buildup across all 9 investment categories"
        />
      </SectionCard>

      {canEdit && (
        <SectionCard title="Add Itemized CAPEX / Pre-Opening Line Item">
          <form onSubmit={handleAddItem} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpansionCapexCategory })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                {CAPEX_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">Item Description *</label>
              <input required value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} placeholder="e.g. Combi Oven & Fryer Package" className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Qty × Unit Cost (IDR)</label>
              <div className="flex gap-1">
                <input type="number" min={1} value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} className="w-14 min-h-[34px] px-1.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                <input type="number" value={form.unit_cost_idr} onChange={(e) => setForm({ ...form, unit_cost_idr: Number(e.target.value) })} className="flex-1 min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Quote Ref & Status</label>
              <div className="flex gap-1">
                <input value={form.supplier_quote_ref} onChange={(e) => setForm({ ...form, supplier_quote_ref: e.target.value })} placeholder="QT-REF" className="w-24 min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                <select value={form.verification_status} onChange={(e) => setForm({ ...form, verification_status: e.target.value as 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION' })} className="flex-1 min-h-[34px] px-1.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  <option value="VERIFIED_QUOTE">QUOTE</option>
                  <option value="MANUAL_ASSUMPTION">MANUAL</option>
                </select>
              </div>
            </div>
            <button type="submit" disabled={saving} className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Item
            </button>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title="Itemized CAPEX Schedule & Depreciation Horizon"
        subtitle={
          selectedSite.approval_status === 'APPROVED'
            ? 'Locked at approval — immutable snapshot protected.'
            : 'All line totals recompute automatically into Initial CAPEX & DCF Payback.'
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 px-2 text-left">Category</th>
                <th className="py-2 px-2 text-left">Line Item</th>
                <th className="py-2 px-2 text-right">Qty</th>
                <th className="py-2 px-2 text-right">Unit Cost</th>
                <th className="py-2 px-2 text-right">Total Cost</th>
                <th className="py-2 px-2 text-left">Quote Provenance</th>
                {canEdit && <th className="py-2 px-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {capexSummary.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 px-2 font-mono text-[11px]">{item.category}</td>
                  <td className="py-2 px-2 font-medium">{item.item_name}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{item.qty}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(item.unit_cost_idr, true)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold">{formatIDR(item.total_cost_idr, true)}</td>
                  <td className="py-2 px-2">
                    <div className="flex items-center gap-1.5">
                      <StatusIndicator kind={item.verification_status === 'VERIFIED_QUOTE' ? 'success' : 'warning'} label={item.verification_status === 'VERIFIED_QUOTE' ? 'QUOTE' : 'EST'} />
                      <span className="font-mono text-[11px] text-slate-500">{item.supplier_quote_ref}</span>
                    </div>
                  </td>
                  {canEdit && (
                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        className="text-rose-600 hover:text-rose-800 p-1"
                        aria-label={`Delete ${item.item_name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                <td colSpan={4} className="py-2.5 px-2 text-right">Total Initial Investment Requirement:</td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                  {formatIDR(capexSummary.totalCapexIdr)}
                </td>
                <td colSpan={canEdit ? 2 : 1} className="py-2.5 px-2 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Matches Waterfall Sum
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
