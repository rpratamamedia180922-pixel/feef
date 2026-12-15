import React, { useState } from 'react';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { EmptyState, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import type {
  ExpansionAcceptanceSuiteResponse,
  ExpansionIntelOverviewResponse,
  PipelineRankingRow,
  ProposedOutletRow,
  UserRole,
} from '../../types/platform';
import { CheckCircle2, Edit3, FlaskConical, MapPin, Plus, ShieldCheck, Store } from 'lucide-react';

interface OverviewProps {
  overview: ExpansionIntelOverviewResponse;
  selectedSiteId: number | null;
  onSelectSite: (id: number) => void;
  onNavigateTab: (tab: string) => void;
  onRefresh: () => void;
  activeRole: UserRole;
  darkMode?: boolean;
}

export function ExpansionOverviewSubView({
  overview,
  selectedSiteId,
  onSelectSite,
  onNavigateTab,
  activeRole,
  darkMode = false,
}: OverviewProps) {
  const { summaryKpis, pipelineRankings, selectedSiteEvaluation } = overview;
  const [acceptanceResult, setAcceptanceResult] = useState<ExpansionAcceptanceSuiteResponse | null>(null);
  const [runningSuite, setRunningSuite] = useState(false);
  const [suiteError, setSuiteError] = useState<string | null>(null);

  const runSuite = async () => {
    setRunningSuite(true);
    setSuiteError(null);
    try {
      const res = await apiFetch<ExpansionAcceptanceSuiteResponse>('/api/v1/expansion-intel/run-acceptance-tests', {
        method: 'POST',
      });
      setAcceptanceResult(res);
    } catch (e) {
      setSuiteError(e instanceof Error ? e.message : 'Failed to run acceptance suite');
    } finally {
      setRunningSuite(false);
    }
  };

  // Chart: NPV Comparison Across Proposed Sites
  const npvChartOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 20, top: 34, bottom: 32 },
    xAxis: {
      type: 'category' as const,
      data: pipelineRankings.map((r) => r.code),
      axisLabel: { fontSize: 10 },
    },
    yAxis: {
      type: 'value' as const,
      name: 'IDR (M)',
      axisLabel: { fontSize: 10, formatter: '{value}M' },
    },
    series: [
      {
        name: 'Standalone NPV (M IDR)',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: pipelineRankings.map((r) => Number((r.npvIdr / 1e6).toFixed(1))),
      },
      {
        name: 'Net Incremental NPV (M IDR)',
        type: 'bar' as const,
        itemStyle: { color: '#059669' },
        data: pipelineRankings.map((r) => Number((r.netIncrementalNpvIdr / 1e6).toFixed(1))),
      },
    ],
  };

  // Chart: IRR Ranking Across Proposed Sites
  const irrRanked = [...pipelineRankings].sort((a, b) => a.irrPct - b.irrPct);
  const irrChartOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 115, right: 40, top: 24, bottom: 28 },
    xAxis: {
      type: 'value' as const,
      name: 'IRR (%)',
      axisLabel: { fontSize: 10, formatter: '{value}%' },
    },
    yAxis: {
      type: 'category' as const,
      data: irrRanked.map((r) => `${r.code} · ${r.city.replace('Jakarta ', 'Jkt ')}`),
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        name: 'Annualized IRR %',
        type: 'bar' as const,
        barMaxWidth: 22,
        itemStyle: {
          color: (p: { value?: unknown }) => {
            const v = Number(p.value ?? 0);
            return v >= 25 ? '#059669' : v >= 14 ? '#2563eb' : '#d97706';
          },
        },
        label: { show: true, position: 'right' as const, formatter: '{c}%', fontSize: 10 },
        data: irrRanked.map((r) => Number(r.irrPct.toFixed(1))),
      },
    ],
  };

  const rankingCols: ColumnDef<PipelineRankingRow>[] = [
    {
      key: 'code',
      header: 'Site',
      render: (r) => (
        <button
          type="button"
          onClick={() => {
            onSelectSite(r.id);
            onNavigateTab('feasibility');
          }}
          className={`text-left hover:underline ${
            r.id === selectedSiteId ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
          }`}
        >
          <div className="font-mono text-xs">{r.code}</div>
          <div className="text-xs font-medium">{r.name}</div>
        </button>
      ),
    },
    { key: 'city', header: 'City / District', render: (r) => <span className="text-xs">{r.district}, {r.city}</span> },
    {
      key: 'prov',
      header: 'Data Source',
      render: (r) => (
        <StatusIndicator
          kind={r.verificationStatus === 'VERIFIED_EXTERNAL' ? 'success' : 'warning'}
          label={r.verificationStatus === 'VERIFIED_EXTERNAL' ? 'VERIFIED EXT' : 'MANUAL EST'}
        />
      ),
    },
    { key: 'capex', header: 'CAPEX', align: 'right', render: (r) => formatIDR(r.totalCapexIdr, true) },
    { key: 'npv', header: 'Standalone NPV', align: 'right', render: (r) => formatIDR(r.npvIdr, true) },
    { key: 'irr', header: 'IRR %', align: 'right', render: (r) => formatPct(r.irrPct) },
    { key: 'payback', header: 'Payback', align: 'right', render: (r) => `${r.paybackMonths} mo` },
    {
      key: 'status',
      header: 'Stage',
      render: (r) => (
        <StatusIndicator
          kind={
            r.approvalStatus === 'APPROVED'
              ? 'success'
              : r.approvalStatus === 'REJECTED'
                ? 'danger'
                : r.approvalStatus === 'DRAFT'
                  ? 'neutral'
                  : 'info'
          }
          label={r.approvalStatus}
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <StatCard
          label="Proposed Pipeline"
          value={`${summaryKpis.totalProposedSites} Sites`}
          subtext={`${summaryKpis.approvedCount} Approved · ${summaryKpis.inReviewCount} Review`}
        />
        <StatCard
          label="Total Pipeline CAPEX"
          value={formatIDR(summaryKpis.totalPipelineCapexIdr, true)}
          subtext={`${summaryKpis.existingOutletsCount} Existing Outlets Untouched`}
        />
        <StatCard
          label="Cumulative Pipeline NPV"
          value={formatIDR(summaryKpis.totalPipelineNpvIdr, true)}
          subtext={`Nominal WACC ${selectedSiteEvaluation?.discountingMethodology.waccPct ?? 12.1}%`}
          tone="success"
        />
        <StatCard
          label="Average Pipeline IRR"
          value={formatPct(summaryKpis.avgPipelineIrrPct)}
          subtext="Bisection Verified (|NPV|<100)"
          tone="success"
        />
        <StatCard
          label="Baseline Min Cash"
          value={formatIDR(summaryKpis.baselineMinCashIdr, true)}
          subtext="Live Network Liquidity"
        />
        <StatCard
          label="Approved Plan Min Cash"
          value={formatIDR(summaryKpis.approvedPlanMinCashIdr, true)}
          subtext="Post-Approved Rollout"
          tone={summaryKpis.approvedPlanMinCashIdr >= 450e6 ? 'success' : 'warning'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="NPV Comparison: Standalone vs Net Incremental NPV (IDR M)"
          subtitle="Net Incremental NPV reflects only explicitly documented cannibalization assumptions — never auto-penalized by distance."
        >
          <EChartBox
            option={npvChartOption}
            height={250}
            darkMode={darkMode}
            ariaLabel="Bar chart comparing standalone NPV and net incremental NPV across proposed expansion sites"
            isEmpty={pipelineRankings.length === 0}
          />
        </SectionCard>

        <SectionCard
          title="Annualized IRR Ranking Across Proposed Expansion Sites (%)"
          subtitle="Discounted at Nominal WACC with pre-opening rent carry & itemized CAPEX timing."
        >
          <EChartBox
            option={irrChartOption}
            height={250}
            darkMode={darkMode}
            ariaLabel="Horizontal bar chart ranking proposed expansion sites by annualized IRR percentage"
            isEmpty={pipelineRankings.length === 0}
          />
        </SectionCard>
      </div>

      <SectionCard
        title="Proposed Expansion Pipeline Investment Ranking"
        subtitle="Click any site code to inspect its full 36-month Financial Feasibility & Sensitivity Matrix."
        headerRight={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('map')}
              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" /> Open Location Map
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('pipeline')}
              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Manage Pipeline
            </button>
          </div>
        }
      >
        <DataTable
          rows={pipelineRankings}
          columns={rankingCols}
          rowKey={(r) => r.id}
          pageSize={8}
          emptyTitle="No Proposed Expansion Outlets"
          emptyDescription="Add a proposed expansion site in the Location Pipeline tab."
        />
      </SectionCard>

      <SectionCard
        title="Expansion & Investment Governance Audit Suite (EXP-01 to EXP-10)"
        subtitle="Runs real isolated SQLite SAVEPOINT verification across CAPEX math, Bisection IRR accuracy, cannibalization guard, and RBAC locks."
        headerRight={
          ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole) ? (
            <button
              type="button"
              disabled={runningSuite}
              onClick={runSuite}
              className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded disabled:opacity-50"
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              {runningSuite ? 'Running Suite...' : 'Run 10 Acceptance Tests'}
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">Executive/Finance role required to run suite</span>
          )
        }
      >
        {suiteError && <p className="text-xs text-rose-600 mb-2">{suiteError}</p>}
        {!acceptanceResult ? (
          <EmptyState
            compact
            title="Ready to Verify Expansion Controls"
            description="Run the automated 10-point EXP suite to validate WACC/IRR convergence, zero portfolio overwrite, and frozen snapshot locks."
          />
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              <span>
                Passed {acceptanceResult.passed}/{acceptanceResult.total} Expansion Verification Checks
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {acceptanceResult.results.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-[11px] mr-1.5">{r.id}</span>
                      {r.name}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{r.detail}</div>
                  </div>
                  <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={r.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

interface PipelineProps {
  overview: ExpansionIntelOverviewResponse;
  selectedSiteId: number | null;
  onSelectSite: (id: number) => void;
  onMutated: (msg: string, newSiteId?: number) => void;
  onError: (msg: string) => void;
  activeRole: UserRole;
}

export function ExpansionPipelineSubView({
  overview,
  selectedSiteId,
  onSelectSite,
  onMutated,
  onError,
  activeRole,
}: PipelineProps) {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [editingSite, setEditingSite] = useState<ProposedOutletRow | null>(null);
  const [saving, setSaving] = useState(false);

  const [newForm, setNewForm] = useState({
    name: '',
    address: '',
    city: 'Jakarta Selatan',
    district: 'Senopati',
    latitude: -6.2345,
    longitude: 106.8095,
    site_area_sqm: 145,
    floor_area_sqm: 120,
    expected_seating_capacity: 40,
    kitchen_capacity_hourly: 48,
    rent_idr_monthly: 29000000,
    competitor_density: 'MEDIUM' as 'LOW' | 'MEDIUM' | 'HIGH' | 'SATURATED',
    competitor_count_1km: 6,
    nearby_commercial_activities: 'Office towers, residential clusters, transit stop',
    accessibility_score: 8.4,
    target_market: 'Young Professionals & Delivery Diners',
    estimated_foot_traffic_daily: 4800,
    delivery_radius_km: 4.0,
    delivery_coverage_pct: 88,
    data_verification_status: 'MANUAL_ASSUMPTION' as 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION',
    location_source_ref: 'Broker Site Proposal Sheet',
    location_evidence: '',
    target_opening_month: 20,
    ramp_up_months: 4,
    mature_daily_tx: 360,
    base_aov_idr: 55000,
  });

  const canCreate = ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(activeRole);
  const canEdit = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  const filtered = overview.sites.filter((s) => {
    const matchesStage = stageFilter === 'ALL' || s.approval_status === stageFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.code.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q) ||
      s.district.toLowerCase().includes(q);
    return matchesStage && matchesSearch;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiFetch<ProposedOutletRow>('/api/v1/expansion-intel/sites', {
        method: 'POST',
        body: JSON.stringify(newForm),
      });
      setShowCreate(false);
      onSelectSite(created.id);
      onMutated(`Registered proposed site ${created.code} · ${created.name} with default 9-category CAPEX template.`, created.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create proposed site');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/expansion-intel/sites/${editingSite.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingSite.name,
          address: editingSite.address,
          city: editingSite.city,
          district: editingSite.district,
          latitude: editingSite.latitude,
          longitude: editingSite.longitude,
          site_area_sqm: editingSite.site_area_sqm,
          floor_area_sqm: editingSite.floor_area_sqm,
          expected_seating_capacity: editingSite.expected_seating_capacity,
          rent_idr_monthly: editingSite.rent_idr_monthly,
          estimated_foot_traffic_daily: editingSite.estimated_foot_traffic_daily,
          target_opening_month: editingSite.target_opening_month,
          mature_daily_tx: editingSite.mature_daily_tx,
          base_aov_idr: editingSite.base_aov_idr,
          data_verification_status: editingSite.data_verification_status,
          location_source_ref: editingSite.location_source_ref,
          location_evidence: editingSite.location_evidence,
        }),
      });
      setEditingSite(null);
      onMutated(`Updated registry & economics for ${editingSite.code} · ${editingSite.name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update proposed site');
    } finally {
      setSaving(false);
    }
  };

  const cols: ColumnDef<ProposedOutletRow>[] = [
    {
      key: 'code',
      header: 'Site Registry',
      render: (s) => (
        <button type="button" onClick={() => onSelectSite(s.id)} className="text-left hover:underline">
          <div className="font-mono text-xs text-blue-700 dark:text-blue-400 font-semibold">{s.code}</div>
          <div className="font-medium text-xs">{s.name}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">{s.address}</div>
        </button>
      ),
    },
    {
      key: 'specs',
      header: 'Area & Seating',
      render: (s) => (
        <div className="text-xs font-mono tabular-nums">
          <div>{s.site_area_sqm} m² site / {s.floor_area_sqm} m²</div>
          <div className="text-[11px] text-slate-500">{s.expected_seating_capacity} seats · {s.delivery_radius_km}km</div>
        </div>
      ),
    },
    {
      key: 'rent',
      header: 'Monthly Rent',
      align: 'right',
      render: (s) => formatIDR(s.rent_idr_monthly, true),
    },
    {
      key: 'traffic',
      header: 'Foot Traffic / Day',
      align: 'right',
      render: (s) => formatNum(s.estimated_foot_traffic_daily),
    },
    {
      key: 'provenance',
      header: 'Evidence Type',
      render: (s) => (
        <div>
          <StatusIndicator
            kind={s.data_verification_status === 'VERIFIED_EXTERNAL' ? 'success' : 'warning'}
            label={s.data_verification_status === 'VERIFIED_EXTERNAL' ? 'VERIFIED EXT' : 'MANUAL'}
          />
          <div className="text-[10px] text-slate-500 mt-0.5 max-w-[160px] truncate">{s.location_source_ref}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Approval',
      render: (s) => (
        <StatusIndicator
          kind={s.approval_status === 'APPROVED' ? 'success' : s.approval_status === 'REJECTED' ? 'danger' : 'info'}
          label={s.approval_status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (s) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onSelectSite(s.id)}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            {s.id === selectedSiteId ? 'Selected' : 'Select'}
          </button>
          {canEdit && s.approval_status !== 'APPROVED' && (
            <button
              type="button"
              onClick={() => setEditingSite(s)}
              className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:underline"
            >
              <Edit3 className="w-3 h-3" aria-hidden="true" /> Edit
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search site code, name, district..."
            className="min-h-[34px] px-3 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 w-64"
          />
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filter pipeline by approval stage"
            className="min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          >
            <option value="ALL">All Stages ({overview.sites.length})</option>
            <option value="DRAFT">DRAFT</option>
            <option value="UNDER_REVIEW">UNDER_REVIEW</option>
            <option value="FINANCE_APPROVED">FINANCE_APPROVED</option>
            <option value="MANAGEMENT_APPROVED">MANAGEMENT_APPROVED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded"
          >
            <Store className="w-3.5 h-3.5" aria-hidden="true" /> {showCreate ? 'Close New Site Form' : 'Register Proposed Site'}
          </button>
        )}
      </div>

      {showCreate && (
        <SectionCard title="Register New Proposed Expansion Site" subtitle="Creates an isolated pipeline candidate without altering active live outlets.">
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Site Name *</label>
              <input required value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} placeholder="e.g. Senopati Flagship" className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Address *</label>
              <input required value={newForm.address} onChange={(e) => setNewForm({ ...newForm, address: e.target.value })} placeholder="Jl. Senopati Raya No. 45" className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">City *</label>
              <input required value={newForm.city} onChange={(e) => setNewForm({ ...newForm, city: e.target.value })} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">District</label>
              <input value={newForm.district} onChange={(e) => setNewForm({ ...newForm, district: e.target.value })} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Latitude</label>
              <input type="number" step="0.0001" value={newForm.latitude} onChange={(e) => setNewForm({ ...newForm, latitude: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Longitude</label>
              <input type="number" step="0.0001" value={newForm.longitude} onChange={(e) => setNewForm({ ...newForm, longitude: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Monthly Rent (IDR)</label>
              <input type="number" value={newForm.rent_idr_monthly} onChange={(e) => setNewForm({ ...newForm, rent_idr_monthly: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Mature Daily Tx</label>
              <input type="number" value={newForm.mature_daily_tx} onChange={(e) => setNewForm({ ...newForm, mature_daily_tx: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Data Provenance</label>
              <select value={newForm.data_verification_status} onChange={(e) => setNewForm({ ...newForm, data_verification_status: e.target.value as 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION' })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="MANUAL_ASSUMPTION">MANUAL_ASSUMPTION</option>
                <option value="VERIFIED_EXTERNAL">VERIFIED_EXTERNAL</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Source Reference</label>
              <input value={newForm.location_source_ref} onChange={(e) => setNewForm({ ...newForm, location_source_ref: e.target.value })} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">Location Evidence Notes</label>
              <input value={newForm.location_evidence} onChange={(e) => setNewForm({ ...newForm, location_evidence: e.target.value })} placeholder="Attach broker term sheet, foot traffic survey ref..." className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> {saving ? 'Saving...' : 'Create Pipeline Candidate'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {editingSite && (
        <SectionCard
          title={`Edit Registry: ${editingSite.code} · ${editingSite.name}`}
          headerRight={
            <button type="button" onClick={() => setEditingSite(null)} className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded">
              Cancel
            </button>
          }
        >
          <form onSubmit={handleSaveEdit} className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Site Name</label>
              <input value={editingSite.name} onChange={(e) => setEditingSite({ ...editingSite, name: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Monthly Rent (IDR)</label>
              <input type="number" value={editingSite.rent_idr_monthly} onChange={(e) => setEditingSite({ ...editingSite, rent_idr_monthly: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Mature Daily Tx</label>
              <input type="number" value={editingSite.mature_daily_tx} onChange={(e) => setEditingSite({ ...editingSite, mature_daily_tx: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Base AOV (IDR)</label>
              <input type="number" value={editingSite.base_aov_idr} onChange={(e) => setEditingSite({ ...editingSite, base_aov_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Foot Traffic / Day</label>
              <input type="number" value={editingSite.estimated_foot_traffic_daily} onChange={(e) => setEditingSite({ ...editingSite, estimated_foot_traffic_daily: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Provenance</label>
              <select value={editingSite.data_verification_status} onChange={(e) => setEditingSite({ ...editingSite, data_verification_status: e.target.value as 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION' })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="VERIFIED_EXTERNAL">VERIFIED_EXTERNAL</option>
                <option value="MANUAL_ASSUMPTION">MANUAL_ASSUMPTION</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-end justify-end">
              <button type="submit" disabled={saving} className="min-h-[34px] px-4 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                {saving ? 'Saving...' : 'Save Site Changes'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard title="Proposed Outlet Registry" subtitle="Full pipeline candidates with explicit Verified External Data vs Manual Assumption tagging.">
        <DataTable
          rows={filtered}
          columns={cols}
          rowKey={(r) => r.id}
          pageSize={10}
          emptyTitle="No Matching Proposed Outlets"
          emptyDescription="Adjust filters or register a new candidate location above."
        />
      </SectionCard>
    </div>
  );
}
