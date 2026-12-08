import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import { Plus, Save } from 'lucide-react';

interface MarketRow {
  id: number;
  segment_name: string;
  tam_idr: number;
  sam_idr: number;
  som_idr: number;
  market_growth_pct: number;
  penetration_pct: number;
  avg_order_value: number;
  purchase_freq_monthly: number;
  cac_idr: number;
  repeat_rate_pct: number;
  ltv_idr: number;
  feasibility_status: string;
  geographic_market?: string;
  target_market?: string;
  source_ref?: string;
  data_owner?: string;
  reliability_score?: number;
  validation_status?: string;
}

interface LocationRow {
  id: number;
  location_name: string;
  city_zone: string;
  est_daily_foot_traffic: number;
  conversion_rate_pct: number;
  accessibility_score: number;
  target_density_score: number;
  competitor_proximity_score: number;
  monthly_rent_idr: number;
  capex_estimate_idr: number;
  composite_score: number;
  decision_status: string;
}

interface BenchmarkRow {
  id: number;
  metric_name: string;
  category: string;
  industry_benchmark: number;
  market_benchmark: number;
  historical_benchmark?: number;
  target_value: number;
  unit: string;
  source_ref: string;
  validation_status?: string;
}

export function FeasibilityMarketView({ darkMode }: { darkMode: boolean }) {
  const [subTab, setSubTab] = useState<'market' | 'customer' | 'benchmark' | 'locations' | 'sources'>('market');
  const [markets, setMarkets] = useState<MarketRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Market segment edit/add
  const [editingMktId, setEditingMktId] = useState<number | null>(null);
  const [mktEdit, setMktEdit] = useState({
    tam_idr: 0,
    sam_idr: 0,
    som_idr: 0,
    market_growth_pct: 10,
    avg_order_value: 52000,
    purchase_freq_monthly: 2.5,
    cac_idr: 35000,
    repeat_rate_pct: 60,
    source_ref: '',
    data_owner: '',
    validation_status: 'VERIFIED',
  });
  const [showAddMkt, setShowAddMkt] = useState(false);
  const [newMkt, setNewMkt] = useState({
    segment_name: '',
    geographic_market: 'Greater Jakarta',
    target_market: 'Urban Young Professionals',
    tam_idr: 1500000000000,
    sam_idr: 350000000000,
    som_idr: 25000000000,
    market_growth_pct: 12.5,
    avg_order_value: 54000,
    purchase_freq_monthly: 2.6,
    cac_idr: 32000,
    repeat_rate_pct: 64,
    source_ref: 'Euromonitor & Footfall Study 2026',
    data_owner: 'Commercial Intelligence',
  });

  // Location add & edit
  const [showAddLoc, setShowAddLoc] = useState(false);
  const [editingLocId, setEditingLocId] = useState<number | null>(null);
  const [locEdit, setLocEdit] = useState({
    est_daily_foot_traffic: 4000,
    conversion_rate_pct: 7.5,
    accessibility_score: 8.5,
    target_density_score: 8.5,
    competitor_proximity_score: 8.0,
    monthly_rent_idr: 28000000,
    decision_status: 'PIPELINE',
  });
  const [locForm, setLocForm] = useState({
    location_name: '',
    city_zone: 'Jakarta Barat',
    est_daily_foot_traffic: 4200,
    conversion_rate_pct: 7.5,
    accessibility_score: 8.5,
    target_density_score: 8.8,
    competitor_proximity_score: 8.0,
    monthly_rent_idr: 29000000,
    capex_estimate_idr: 510000000,
  });

  // Benchmark add & edit
  const [editingBenchId, setEditingBenchId] = useState<number | null>(null);
  const [benchEdit, setBenchEdit] = useState({
    industry_benchmark: 0,
    market_benchmark: 0,
    historical_benchmark: 0,
    target_value: 0,
    source_ref: '',
  });
  const [newBench, setNewBench] = useState({
    metric_name: '',
    category: 'Operations',
    industry_benchmark: 34,
    market_benchmark: 33,
    historical_benchmark: 34.5,
    target_value: 31,
    unit: '%',
    source_ref: 'QSR Benchmark Consortium 2026',
  });

  const load = async () => {
    const [m, l, b] = await Promise.all([
      apiFetch<MarketRow[]>('/api/v1/feasibility/market-size'),
      apiFetch<LocationRow[]>('/api/v1/feasibility/locations'),
      apiFetch<BenchmarkRow[]>('/api/v1/feasibility/benchmark'),
    ]);
    setMarkets(m);
    setLocations(l);
    setBenchmarks(b);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/feasibility/market-size', { method: 'POST', body: JSON.stringify(newMkt) });
      setShowAddMkt(false);
      setNewMkt({ ...newMkt, segment_name: '' });
      setNotice('Market segment & Customer LTV model created.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create segment');
    }
  };

  const handleSaveMarket = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/feasibility/market-size/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(mktEdit),
      });
      setEditingMktId(null);
      setNotice('Market segment, LTV/CAC & source traceability updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update market segment');
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locForm.location_name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/feasibility/locations', {
        method: 'POST',
        body: JSON.stringify(locForm),
      });
      setShowAddLoc(false);
      setLocForm({ ...locForm, location_name: '' });
      setNotice('Candidate location scored and added to feasibility matrix.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to score location');
    }
  };

  const handleSaveLocation = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/feasibility/locations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(locEdit),
      });
      setEditingLocId(null);
      setNotice('Location feasibility score & status recalculated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update location');
    }
  };

  const handleAddBenchmark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBench.metric_name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/feasibility/benchmark', {
        method: 'POST',
        body: JSON.stringify(newBench),
      });
      setNewBench({ ...newBench, metric_name: '' });
      setNotice('Industry & historical benchmark added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add benchmark');
    }
  };

  const handleSaveBenchmark = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/feasibility/benchmark/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(benchEdit),
      });
      setEditingBenchId(null);
      setNotice('Benchmark targets updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update benchmark');
    }
  };

  const totalTam = markets.reduce((s, m) => s + m.tam_idr, 0);
  const totalSam = markets.reduce((s, m) => s + m.sam_idr, 0);
  const totalSom = markets.reduce((s, m) => s + m.som_idr, 0);
  const avgLtvCac =
    markets.length > 0
      ? markets.reduce((s, m) => s + (m.cac_idr > 0 ? m.ltv_idr / m.cac_idr : 0), 0) / markets.length
      : 0;

  const marketChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['SAM (Scaled /10)', 'SOM Target'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 55, right: 20, top: 34, bottom: 28 },
    xAxis: { type: 'category' as const, data: markets.map((m) => m.segment_name.split(' ')[0]), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(0)}B` } },
    series: [
      { name: 'SAM (Scaled /10)', type: 'bar' as const, data: markets.map((m) => Math.round(m.sam_idr / 10)), itemStyle: { color: '#94A3B8' } },
      { name: 'SOM Target', type: 'bar' as const, data: markets.map((m) => Math.round(m.som_idr)), itemStyle: { color: '#1D4ED8' } },
    ],
  };

  const locationChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Composite Score', 'Monthly Rent (IDR M)'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 48, top: 34, bottom: 32 },
    xAxis: { type: 'category' as const, data: locations.map((l) => l.location_name.slice(0, 14)), axisLabel: { fontSize: 10 } },
    yAxis: [
      { type: 'value' as const, max: 100, axisLabel: { fontSize: 10 } },
      { type: 'value' as const, splitLine: { show: false }, axisLabel: { fontSize: 10, formatter: (v: number) => `${v}M` } },
    ],
    series: [
      {
        name: 'Composite Score',
        type: 'bar' as const,
        data: locations.map((l) => ({
          value: Number(l.composite_score.toFixed(1)),
          itemStyle: { color: l.composite_score >= 82 ? '#15803D' : '#2563EB' },
        })),
      },
      {
        name: 'Monthly Rent (IDR M)',
        type: 'line' as const,
        yAxisIndex: 1,
        data: locations.map((l) => Number((l.monthly_rent_idr / 1e6).toFixed(1))),
        itemStyle: { color: '#D97706' },
        lineStyle: { width: 2 },
      },
    ],
  };

  const benchmarkChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Industry Avg', 'Market Avg', 'NusaQSR Target'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 34, bottom: 36 },
    xAxis: { type: 'category' as const, data: benchmarks.map((b) => b.metric_name.slice(0, 16)), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10 } },
    series: [
      { name: 'Industry Avg', type: 'bar' as const, data: benchmarks.map((b) => b.industry_benchmark), itemStyle: { color: '#94A3B8' } },
      { name: 'Market Avg', type: 'bar' as const, data: benchmarks.map((b) => b.market_benchmark), itemStyle: { color: '#64748B' } },
      { name: 'NusaQSR Target', type: 'bar' as const, data: benchmarks.map((b) => b.target_value), itemStyle: { color: '#1D4ED8' } },
    ],
  };

  const locCols: ColumnDef<LocationRow>[] = [
    {
      key: 'loc',
      header: 'Candidate Location',
      sortValue: (r) => r.location_name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{r.location_name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{r.city_zone}</div>
        </div>
      ),
    },
    {
      key: 'traffic',
      header: 'Foot Traffic / Day',
      align: 'right',
      sortValue: (r) => r.est_daily_foot_traffic,
      render: (r) =>
        editingLocId === r.id ? (
          <input
            aria-label={`Traffic for ${r.location_name}`}
            type="number"
            value={locEdit.est_daily_foot_traffic}
            onChange={(e) => setLocEdit({ ...locEdit, est_daily_foot_traffic: Number(e.target.value) })}
            className="w-20 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
          />
        ) : (
          formatNum(r.est_daily_foot_traffic)
        ),
    },
    {
      key: 'conv',
      header: 'Conv %',
      align: 'right',
      sortValue: (r) => r.conversion_rate_pct,
      render: (r) =>
        editingLocId === r.id ? (
          <input
            aria-label={`Conversion for ${r.location_name}`}
            type="number"
            step="0.5"
            value={locEdit.conversion_rate_pct}
            onChange={(e) => setLocEdit({ ...locEdit, conversion_rate_pct: Number(e.target.value) })}
            className="w-16 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
          />
        ) : (
          formatPct(r.conversion_rate_pct)
        ),
    },
    {
      key: 'rent',
      header: 'Rent / Mo',
      align: 'right',
      sortValue: (r) => r.monthly_rent_idr,
      render: (r) =>
        editingLocId === r.id ? (
          <input
            aria-label={`Rent for ${r.location_name}`}
            type="number"
            value={locEdit.monthly_rent_idr}
            onChange={(e) => setLocEdit({ ...locEdit, monthly_rent_idr: Number(e.target.value) })}
            className="w-24 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
          />
        ) : (
          formatIDR(r.monthly_rent_idr, true)
        ),
    },
    {
      key: 'scores',
      header: 'Acc / Dens / Comp',
      align: 'right',
      render: (r) =>
        editingLocId === r.id ? (
          <div className="inline-flex gap-1">
            <input aria-label="Accessibility" type="number" step="0.5" max={10} value={locEdit.accessibility_score} onChange={(e) => setLocEdit({ ...locEdit, accessibility_score: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <input aria-label="Density" type="number" step="0.5" max={10} value={locEdit.target_density_score} onChange={(e) => setLocEdit({ ...locEdit, target_density_score: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <input aria-label="Competitor" type="number" step="0.5" max={10} value={locEdit.competitor_proximity_score} onChange={(e) => setLocEdit({ ...locEdit, competitor_proximity_score: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
          </div>
        ) : (
          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
            {r.accessibility_score} / {r.target_density_score} / {r.competitor_proximity_score}
          </span>
        ),
    },
    {
      key: 'score',
      header: 'Composite',
      align: 'right',
      sortValue: (r) => r.composite_score,
      render: (r) => <span className="font-semibold text-blue-700 dark:text-blue-400">{r.composite_score.toFixed(1)}</span>,
    },
    {
      key: 'dec',
      header: 'Decision',
      render: (r) =>
        editingLocId === r.id ? (
          <select
            aria-label={`Decision status for ${r.location_name}`}
            value={locEdit.decision_status}
            onChange={(e) => setLocEdit({ ...locEdit, decision_status: e.target.value })}
            className="px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950"
          >
            <option value="SELECTED">SELECTED</option>
            <option value="PIPELINE">PIPELINE</option>
            <option value="REVIEW">REVIEW</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        ) : (
          <StatusIndicator kind={r.decision_status === 'SELECTED' ? 'success' : r.decision_status === 'REJECTED' ? 'danger' : 'warning'} label={r.decision_status} />
        ),
    },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (r) =>
        editingLocId === r.id ? (
          <div className="inline-flex gap-1.5">
            <button type="button" onClick={() => handleSaveLocation(r.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
              Save
            </button>
            <button type="button" onClick={() => setEditingLocId(null)} className="text-slate-500">
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingLocId(r.id);
              setLocEdit({
                est_daily_foot_traffic: r.est_daily_foot_traffic,
                conversion_rate_pct: r.conversion_rate_pct,
                accessibility_score: r.accessibility_score,
                target_density_score: r.target_density_score,
                competitor_proximity_score: r.competitor_proximity_score,
                monthly_rent_idr: r.monthly_rent_idr,
                decision_status: r.decision_status,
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
        eyebrow="Module 02 · Worksheets 20_Market_Size, 21_Customer_Model, 06_Industry_Benchmark"
        title="Business Feasibility & Market Intelligence"
        subtitle="Configurable TAM/SAM/SOM sizing, customer LTV/CAC economics, benchmark comparisons, site scoring, and source traceability"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAddMkt((v) => !v)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddMkt ? 'Close Segment Form' : 'Add Market Segment'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddLoc((v) => !v);
                setSubTab('locations');
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddLoc ? 'Close Location Form' : 'Score New Location'}
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Market Validation & Site Selection Gate Workflow"
        subtitle="Sequential commercial feasibility screening from macro market sizing to traceable assumptions"
        steps={[
          {
            id: 'fs-1',
            stepNumber: 'A · TAM/SAM',
            title: 'Addressable Market Sizing',
            subtitle: 'Macro QSR urban demand across dining & aggregator corridors',
            metric: formatIDR(totalTam, true),
            metricNote: `SAM ${formatIDR(totalSam, true)}`,
            tone: 'primary',
          },
          {
            id: 'fs-2',
            stepNumber: 'B · SOM/LTV',
            title: 'Customer Intelligence & LTV',
            subtitle: 'Target SOM revenue validated against LTV / CAC > 3.0x threshold',
            metric: formatIDR(totalSom, true),
            metricNote: `Avg LTV/CAC ${avgLtvCac.toFixed(1)}x`,
            tone: avgLtvCac >= 3 ? 'success' : 'warning',
          },
          {
            id: 'fs-3',
            stepNumber: 'C · Benchmark',
            title: 'Industry & Historical Fit',
            subtitle: 'Target Food%, Labor%, Rent%, and Payback vs industry norms',
            metric: `${benchmarks.length} KPIs`,
            metricNote: 'Editable Targets',
            tone: 'neutral',
          },
          {
            id: 'fs-4',
            stepNumber: 'D · Site Score',
            title: 'Location & Source Audit',
            subtitle: 'Weighted site scores and full assumption source provenance',
            metric: `${locations.length} Sites`,
            metricNote: `${markets.filter((m) => m.validation_status === 'VERIFIED').length}/${markets.length} Verified`,
            tone: 'success',
          },
        ]}
      />

      {/* Submodule Tabs */}
      <div
        role="tablist"
        aria-label="Feasibility submodules"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'market', label: 'A. Market Research (TAM/SAM/SOM)' },
          { id: 'customer', label: 'B. Customer Intelligence & LTV/CAC' },
          { id: 'benchmark', label: 'C. Benchmark Management' },
          { id: 'locations', label: 'D. Location Scoring Matrix' },
          { id: 'sources', label: 'E. Assumption & Source Traceability' },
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

      {showAddMkt && (
        <SectionCard title="Add Market Segment & Customer Intelligence Profile">
          <form onSubmit={handleAddMarket} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="nm-seg" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Segment Name
              </label>
              <input id="nm-seg" required value={newMkt.segment_name} onChange={(e) => setNewMkt({ ...newMkt, segment_name: e.target.value })} placeholder="e.g. Corporate B2B Lunch" className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="nm-geo" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Geographic Market
              </label>
              <input id="nm-geo" value={newMkt.geographic_market} onChange={(e) => setNewMkt({ ...newMkt, geographic_market: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="nm-som" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                SOM Target (IDR)
              </label>
              <input id="nm-som" type="number" value={newMkt.som_idr} onChange={(e) => setNewMkt({ ...newMkt, som_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="nm-src" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Source Evidence Ref
              </label>
              <input id="nm-src" value={newMkt.source_ref} onChange={(e) => setNewMkt({ ...newMkt, source_ref: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddMkt(false)} className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded">
                Cancel
              </button>
              <button type="submit" className="px-3.5 py-1.5 text-xs bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                Save Market Segment
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {subTab === 'market' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard className="lg:col-span-2" title="Market Research — Editable TAM, SAM, SOM & Growth (20_Market_Size)">
            {markets.length === 0 ? (
              <EmptyState compact title="No Market Segments Defined" description="Restore baseline or add a market segment above." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Segment & Geography</th>
                      <th scope="col" className="py-2 text-right">TAM</th>
                      <th scope="col" className="py-2 text-right">SAM</th>
                      <th scope="col" className="py-2 text-right">SOM</th>
                      <th scope="col" className="py-2 text-right">Penetration</th>
                      <th scope="col" className="py-2 text-right">Growth %</th>
                      <th scope="col" className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {markets.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{m.segment_name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {m.geographic_market || 'Indonesia Metro'} · {m.target_market || 'Urban QSR'}
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {editingMktId === m.id ? (
                            <input aria-label="TAM" type="number" value={mktEdit.tam_idr} onChange={(e) => setMktEdit({ ...mktEdit, tam_idr: Number(e.target.value) })} className="w-28 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            formatIDR(m.tam_idr, true)
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {editingMktId === m.id ? (
                            <input aria-label="SAM" type="number" value={mktEdit.sam_idr} onChange={(e) => setMktEdit({ ...mktEdit, sam_idr: Number(e.target.value) })} className="w-28 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            formatIDR(m.sam_idr, true)
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {editingMktId === m.id ? (
                            <input aria-label="SOM" type="number" value={mktEdit.som_idr} onChange={(e) => setMktEdit({ ...mktEdit, som_idr: Number(e.target.value) })} className="w-24 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            formatIDR(m.som_idr, true)
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formatPct(m.penetration_pct, 2)}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {editingMktId === m.id ? (
                            <input aria-label="Growth %" type="number" step="0.5" value={mktEdit.market_growth_pct} onChange={(e) => setMktEdit({ ...mktEdit, market_growth_pct: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            formatPct(m.market_growth_pct)
                          )}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {editingMktId === m.id ? (
                            <div className="inline-flex gap-1.5">
                              <button type="button" onClick={() => handleSaveMarket(m.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
                                Save
                              </button>
                              <button type="button" onClick={() => setEditingMktId(null)} className="text-slate-500">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMktId(m.id);
                                setMktEdit({
                                  tam_idr: m.tam_idr,
                                  sam_idr: m.sam_idr,
                                  som_idr: m.som_idr,
                                  market_growth_pct: m.market_growth_pct,
                                  avg_order_value: m.avg_order_value,
                                  purchase_freq_monthly: m.purchase_freq_monthly,
                                  cac_idr: m.cac_idr,
                                  repeat_rate_pct: m.repeat_rate_pct,
                                  source_ref: m.source_ref ?? '',
                                  data_owner: m.data_owner ?? '',
                                  validation_status: m.validation_status ?? 'VERIFIED',
                                });
                              }}
                              className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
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
            )}
          </SectionCard>

          <SectionCard title="SOM vs Scaled SAM">
            <EChartBox
              option={marketChart}
              height={240}
              darkMode={darkMode}
              ariaLabel="Market sizing SOM versus scaled SAM comparison chart"
              isEmpty={markets.length === 0}
            />
          </SectionCard>
        </div>
      )}

      {subTab === 'customer' && (
        <SectionCard title="Customer Intelligence — Cohort Economics, Purchase Frequency, CAC & LTV (21_Customer_Model)">
          {markets.length === 0 ? (
            <EmptyState compact title="No Customer Segments Configured" description="Add a segment or restore baseline to configure customer economics." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Customer Segment</th>
                    <th scope="col" className="py-2 text-right">AOV</th>
                    <th scope="col" className="py-2 text-right">Freq / Mo</th>
                    <th scope="col" className="py-2 text-right">Repeat %</th>
                    <th scope="col" className="py-2 text-right">CAC</th>
                    <th scope="col" className="py-2 text-right">Computed LTV</th>
                    <th scope="col" className="py-2 text-right">LTV / CAC</th>
                    <th scope="col" className="py-2 text-left pl-3">Fit</th>
                    <th scope="col" className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {markets.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 font-medium">{m.segment_name}</td>
                      <td className="py-2.5 text-right font-mono">
                        {editingMktId === m.id ? (
                          <input aria-label="AOV" type="number" value={mktEdit.avg_order_value} onChange={(e) => setMktEdit({ ...mktEdit, avg_order_value: Number(e.target.value) })} className="w-20 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          formatIDR(m.avg_order_value)
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {editingMktId === m.id ? (
                          <input aria-label="Freq" type="number" step="0.1" value={mktEdit.purchase_freq_monthly} onChange={(e) => setMktEdit({ ...mktEdit, purchase_freq_monthly: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          `${m.purchase_freq_monthly.toFixed(1)}x`
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {editingMktId === m.id ? (
                          <input aria-label="Repeat %" type="number" step="1" value={mktEdit.repeat_rate_pct} onChange={(e) => setMktEdit({ ...mktEdit, repeat_rate_pct: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          formatPct(m.repeat_rate_pct)
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {editingMktId === m.id ? (
                          <input aria-label="CAC" type="number" value={mktEdit.cac_idr} onChange={(e) => setMktEdit({ ...mktEdit, cac_idr: Number(e.target.value) })} className="w-20 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          formatIDR(m.cac_idr)
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold">{formatIDR(m.ltv_idr)}</td>
                      <td className="py-2.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {m.cac_idr > 0 ? `${(m.ltv_idr / m.cac_idr).toFixed(1)}x` : '—'}
                      </td>
                      <td className="py-2.5 pl-3">
                        <StatusIndicator kind={m.feasibility_status === 'FEASIBLE' ? 'success' : 'warning'} label={m.feasibility_status} />
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {editingMktId === m.id ? (
                          <div className="inline-flex gap-1.5">
                            <button type="button" onClick={() => handleSaveMarket(m.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
                              Save
                            </button>
                            <button type="button" onClick={() => setEditingMktId(null)} className="text-slate-500">
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMktId(m.id);
                              setMktEdit({
                                tam_idr: m.tam_idr,
                                sam_idr: m.sam_idr,
                                som_idr: m.som_idr,
                                market_growth_pct: m.market_growth_pct,
                                avg_order_value: m.avg_order_value,
                                purchase_freq_monthly: m.purchase_freq_monthly,
                                cac_idr: m.cac_idr,
                                repeat_rate_pct: m.repeat_rate_pct,
                                source_ref: m.source_ref ?? '',
                                data_owner: m.data_owner ?? '',
                                validation_status: m.validation_status ?? 'VERIFIED',
                              });
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                          >
                            Edit Cohort
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {subTab === 'benchmark' && (
        <div className="space-y-4">
          <SectionCard title="Industry & Market Benchmark Alignment" subtitle="NusaQSR operating targets vs industry, market, and historical averages">
            <EChartBox
              option={benchmarkChart}
              height={240}
              darkMode={darkMode}
              ariaLabel="NusaQSR targets compared against industry and market benchmarks"
              isEmpty={benchmarks.length === 0}
            />
          </SectionCard>

          <SectionCard title="Benchmark Register — Add & Configure Targets (06_Industry_Benchmark · 07_Market_Benchmark)">
            <form onSubmit={handleAddBenchmark} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="col-span-2">
                <label htmlFor="nb-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Benchmark Metric
                </label>
                <input id="nb-name" required placeholder="e.g. Packaging Cost %" value={newBench.metric_name} onChange={(e) => setNewBench({ ...newBench, metric_name: e.target.value })} className="w-full min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="nb-ind" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Industry Avg
                </label>
                <input id="nb-ind" type="number" step="0.1" value={newBench.industry_benchmark} onChange={(e) => setNewBench({ ...newBench, industry_benchmark: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="nb-mkt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Market Avg
                </label>
                <input id="nb-mkt" type="number" step="0.1" value={newBench.market_benchmark} onChange={(e) => setNewBench({ ...newBench, market_benchmark: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="nb-tgt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Our Target ({newBench.unit})
                </label>
                <input id="nb-tgt" type="number" step="0.1" value={newBench.target_value} onChange={(e) => setNewBench({ ...newBench, target_value: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <button type="submit" className="min-h-[32px] px-3 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                Add Benchmark
              </button>
            </form>

            {benchmarks.length === 0 ? (
              <EmptyState compact title="No Benchmarks Loaded" description="Restore baseline or add a benchmark above." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Metric & Source</th>
                      <th scope="col" className="py-2 text-right">Industry</th>
                      <th scope="col" className="py-2 text-right">Competitor/Market</th>
                      <th scope="col" className="py-2 text-right">Historical</th>
                      <th scope="col" className="py-2 text-right">Target</th>
                      <th scope="col" className="py-2 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {benchmarks.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2 font-sans">
                          <div className="font-medium">{b.metric_name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{b.category} · {b.source_ref}</div>
                        </td>
                        <td className="py-2 text-right">
                          {editingBenchId === b.id ? (
                            <input aria-label="Industry benchmark" type="number" step="0.1" value={benchEdit.industry_benchmark} onChange={(e) => setBenchEdit({ ...benchEdit, industry_benchmark: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${b.industry_benchmark}${b.unit}`
                          )}
                        </td>
                        <td className="py-2 text-right">
                          {editingBenchId === b.id ? (
                            <input aria-label="Market benchmark" type="number" step="0.1" value={benchEdit.market_benchmark} onChange={(e) => setBenchEdit({ ...benchEdit, market_benchmark: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${b.market_benchmark}${b.unit}`
                          )}
                        </td>
                        <td className="py-2 text-right">
                          {editingBenchId === b.id ? (
                            <input aria-label="Historical benchmark" type="number" step="0.1" value={benchEdit.historical_benchmark} onChange={(e) => setBenchEdit({ ...benchEdit, historical_benchmark: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${b.historical_benchmark ?? b.market_benchmark}${b.unit}`
                          )}
                        </td>
                        <td className="py-2 text-right font-semibold text-blue-700 dark:text-blue-400">
                          {editingBenchId === b.id ? (
                            <input aria-label="Target value" type="number" step="0.1" value={benchEdit.target_value} onChange={(e) => setBenchEdit({ ...benchEdit, target_value: Number(e.target.value) })} className="w-16 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${b.target_value}${b.unit}`
                          )}
                        </td>
                        <td className="py-2 text-right font-sans">
                          {editingBenchId === b.id ? (
                            <div className="inline-flex gap-1.5">
                              <button type="button" onClick={() => handleSaveBenchmark(b.id)} className="text-blue-700 dark:text-blue-400 font-medium">
                                <Save className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => setEditingBenchId(null)} className="text-slate-500">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBenchId(b.id);
                                setBenchEdit({
                                  industry_benchmark: b.industry_benchmark,
                                  market_benchmark: b.market_benchmark,
                                  historical_benchmark: b.historical_benchmark ?? b.market_benchmark,
                                  target_value: b.target_value,
                                  source_ref: b.source_ref,
                                });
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
            )}
          </SectionCard>
        </div>
      )}

      {subTab === 'locations' && (
        <div className="space-y-4">
          {showAddLoc && (
            <SectionCard title="Score Candidate Outlet Location">
              <form onSubmit={handleAddLocation} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="loc-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Location Name
                  </label>
                  <input id="loc-name" required value={locForm.location_name} onChange={(e) => setLocForm({ ...locForm, location_name: e.target.value })} placeholder="e.g. Puri Indah Hub" className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="loc-zone" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    City / Zone
                  </label>
                  <input id="loc-zone" value={locForm.city_zone} onChange={(e) => setLocForm({ ...locForm, city_zone: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="loc-traffic" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Daily Foot Traffic
                  </label>
                  <input id="loc-traffic" type="number" value={locForm.est_daily_foot_traffic} onChange={(e) => setLocForm({ ...locForm, est_daily_foot_traffic: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label htmlFor="loc-rent" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Monthly Rent (IDR)
                  </label>
                  <input id="loc-rent" type="number" value={locForm.monthly_rent_idr} onChange={(e) => setLocForm({ ...locForm, monthly_rent_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
                </div>
                <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setShowAddLoc(false)} className="min-h-[34px] px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded">
                    Cancel
                  </button>
                  <button type="submit" className="min-h-[34px] px-3.5 py-1.5 text-xs bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                    Calculate Feasibility & Save
                  </button>
                </div>
              </form>
            </SectionCard>
          )}

          <SectionCard title="Location Score vs Monthly Rent Comparison" subtitle="Candidate site composite score (0–100) vs rent load">
            <EChartBox
              option={locationChart}
              height={230}
              darkMode={darkMode}
              ariaLabel="Location composite feasibility score versus monthly rent chart"
              isEmpty={locations.length === 0}
            />
          </SectionCard>

          <DataTable
            rows={locations}
            columns={locCols}
            rowKey={(r) => r.id}
            pageSize={8}
            emptyTitle="No candidate locations scored"
            emptyDescription="Use Score New Location above to evaluate a site."
          />
        </div>
      )}

      {subTab === 'sources' && (
        <SectionCard title="Assumption & Source Traceability Audit Register (Every Feasibility Assumption Linked to Source)">
          {markets.length === 0 ? (
            <EmptyState compact title="No Feasibility Sources" description="Restore baseline to view source provenance." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Segment / Assumption</th>
                    <th scope="col" className="py-2 text-left">Source Document / URL</th>
                    <th scope="col" className="py-2 text-left">Data Owner</th>
                    <th scope="col" className="py-2 text-right">Reliability</th>
                    <th scope="col" className="py-2 text-left pl-3">Validation Status</th>
                    <th scope="col" className="py-2 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {markets.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 font-medium">{m.segment_name}</td>
                      <td className="py-2.5">
                        {editingMktId === m.id ? (
                          <input aria-label="Source ref" value={mktEdit.source_ref} onChange={(e) => setMktEdit({ ...mktEdit, source_ref: e.target.value })} className="w-full px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">{m.source_ref || 'BPS & Internal POS Cohort Audit 2026'}</span>
                        )}
                      </td>
                      <td className="py-2.5">
                        {editingMktId === m.id ? (
                          <input aria-label="Data owner" value={mktEdit.data_owner} onChange={(e) => setMktEdit({ ...mktEdit, data_owner: e.target.value })} className="w-28 px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          m.data_owner || 'Strategy Lead'
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono">{m.reliability_score ?? 88}%</td>
                      <td className="py-2.5 pl-3">
                        {editingMktId === m.id ? (
                          <select aria-label="Validation status" value={mktEdit.validation_status} onChange={(e) => setMktEdit({ ...mktEdit, validation_status: e.target.value })} className="px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950">
                            <option value="VERIFIED">VERIFIED</option>
                            <option value="ESTIMATED">ESTIMATED</option>
                            <option value="NEEDS_REVIEW">NEEDS_REVIEW</option>
                          </select>
                        ) : (
                          <StatusIndicator kind={m.validation_status === 'VERIFIED' ? 'success' : 'warning'} label={m.validation_status ?? 'VERIFIED'} />
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        {editingMktId === m.id ? (
                          <div className="inline-flex gap-1.5">
                            <button type="button" onClick={() => handleSaveMarket(m.id)} className="text-blue-700 dark:text-blue-400 font-medium">
                              Save
                            </button>
                            <button type="button" onClick={() => setEditingMktId(null)} className="text-slate-500">
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMktId(m.id);
                              setMktEdit({
                                tam_idr: m.tam_idr,
                                sam_idr: m.sam_idr,
                                som_idr: m.som_idr,
                                market_growth_pct: m.market_growth_pct,
                                avg_order_value: m.avg_order_value,
                                purchase_freq_monthly: m.purchase_freq_monthly,
                                cac_idr: m.cac_idr,
                                repeat_rate_pct: m.repeat_rate_pct,
                                source_ref: m.source_ref ?? 'BPS & Internal Audit',
                                data_owner: m.data_owner ?? 'Strategy Lead',
                                validation_status: m.validation_status ?? 'VERIFIED',
                              });
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            Edit Source
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
