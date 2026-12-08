import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { InteractiveDriverTree } from '../components/diagrams/InteractiveDriverTree';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type { ModelResponse, Organization } from '../types/platform';
import { BookOpen, Edit3, GitCommitHorizontal, Lock, Plus, Save, Unlock } from 'lucide-react';

interface AssumptionRow {
  id: number;
  param_key: string;
  param_name: string;
  param_value: number;
  unit: string;
  source_classification: string;
  category: string;
  effective_period: string;
  responsible_user: string;
  verification_status: string;
  version_number: number;
}

interface CanvasBlock {
  id: number;
  block_key: string;
  block_title: string;
  items_json: string;
}

interface InitiativeRow {
  id: number;
  code: string;
  problem_title: string;
  root_cause: string;
  affected_area: string;
  financial_impact_idr: number;
  solution_title: string;
  owner: string;
  target_kpi: string;
  expected_lift_desc: string;
  priority: string;
  status: string;
}

interface KpiRow {
  id: number;
  kpi_code: string;
  kpi_name: string;
  category: string;
  unit: string;
  target_value: number;
  warning_threshold: number;
  critical_threshold: number;
  direction: string;
  formula_ref: string;
  owner: string;
  current_value: number;
  status: 'ON_TRACK' | 'WARNING' | 'CRITICAL';
}

interface HistoricalRow {
  id: number;
  period_ym: string;
  active_outlets: number;
  transactions: number;
  net_revenue_idr: number;
  food_cost_idr: number;
  labor_cost_idr: number;
  rent_cost_idr: number;
  ebitda_idr: number;
  data_source: string;
}

interface DataSourceRow {
  id: number;
  source_code: string;
  source_name: string;
  category: string;
  refresh_cadence: string;
  owner: string;
  verification_status: string;
  source_url?: string;
  reliability_level?: string;
  data_type?: string;
}

interface BusinessModelDesign {
  id: number;
  pricing_philosophy: string;
  revenue_model_type: string;
  operating_archetype: string;
  target_ebitda_margin_pct: number;
  primary_channel_strategy: string;
  expansion_cadence: string;
  notes: string;
}

interface LifecyclePhaseRow {
  id: number;
  phase_code: string;
  phase_name: string;
  start_month: number;
  end_month: number;
  strategic_focus: string;
  gate_metric: string;
  target_margin_pct: number;
}

interface StrategyFoundationViewProps {
  org: Organization;
  data?: ModelResponse;
  darkMode?: boolean;
  onInspectTrace?: (key?: string) => void;
  onChanged: () => void;
}

export function StrategyFoundationView({
  org,
  data,
  darkMode = false,
  onInspectTrace,
  onChanged,
}: StrategyFoundationViewProps) {
  const [subTab, setSubTab] = useState<'control' | 'strategy' | 'kpis' | 'readme'>('control');
  const [assumptions, setAssumptions] = useState<AssumptionRow[]>([]);
  const [canvas, setCanvas] = useState<CanvasBlock[]>([]);
  const [initiatives, setInitiatives] = useState<InitiativeRow[]>([]);
  const [kpis, setKpis] = useState<KpiRow[]>([]);
  const [historical, setHistorical] = useState<HistoricalRow[]>([]);
  const [dataSources, setDataSources] = useState<DataSourceRow[]>([]);
  const [lifecyclePhases, setLifecyclePhases] = useState<LifecyclePhaseRow[]>([]);

  const [bmForm, setBmForm] = useState({
    pricing_philosophy: 'Value-Anchored Everyday QSR Pricing',
    revenue_model_type: 'Multi-Channel Store + Aggregator + Corporate Catering',
    operating_archetype: 'Hub-and-Spoke Central Kitchen + Compact Express Stores',
    target_ebitda_margin_pct: 22.0,
    primary_channel_strategy: '45% Dine-In / 25% Takeaway / 30% Delivery & Catering',
    expansion_cadence: '1 Flagship + 1-2 Satellite Outlets / Quarter',
    notes: '',
  });

  // Inline editors
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editVal, setEditVal] = useState<string>('');
  const [editOwner, setEditOwner] = useState<string>('');
  const [editPeriod, setEditPeriod] = useState<string>('');
  const [editClass, setEditClass] = useState<string>('ASSUMPTION');
  const [showAddAssumption, setShowAddAssumption] = useState(false);
  const [newAssumption, setNewAssumption] = useState({
    param_key: '',
    param_name: '',
    param_value: 0,
    unit: '%',
    category: 'Commercial',
    source_classification: 'ASSUMPTION',
    effective_period: 'M1-M36',
    responsible_user: 'CFO',
  });

  const [editingBlock, setEditingBlock] = useState<string | null>(null);
  const [blockItemsText, setBlockItemsText] = useState('');

  const [editingInitId, setEditingInitId] = useState<number | null>(null);
  const [initEditImpact, setInitEditImpact] = useState<number>(0);
  const [initEditOwner, setInitEditOwner] = useState<string>('');
  const [initEditKpi, setInitEditKpi] = useState<string>('');

  const [editingKpiId, setEditingKpiId] = useState<number | null>(null);
  const [kpiEditForm, setKpiEditForm] = useState({ target_value: 0, warning_threshold: 0, critical_threshold: 0, owner: '' });

  const [editingLifecycleId, setEditingLifecycleId] = useState<number | null>(null);
  const [lcEditForm, setLcEditForm] = useState({ phase_name: '', start_month: 1, end_month: 12, strategic_focus: '', gate_metric: '', target_margin_pct: 20 });
  const [newLifecycle, setNewLifecycle] = useState({
    phase_name: '',
    start_month: 25,
    end_month: 36,
    strategic_focus: 'Franchise & Regional Scale',
    gate_metric: 'EBITDA >= 24%, Cash > 2.5B',
    target_margin_pct: 24,
  });

  const [newSource, setNewSource] = useState({
    source_name: '',
    category: 'Market Research',
    refresh_cadence: 'Quarterly',
    owner: 'Strategy Lead',
    source_url: 'internal://docs/survey',
    reliability_level: 'HIGH',
    data_type: 'ESTIMATED',
  });

  const [ctrlForm, setCtrlForm] = useState({
    name: org.name,
    legal_entity: org.legal_entity,
    business_category: org.business_category,
    restaurant_concept: org.restaurant_concept,
    forecast_months: org.forecast_months,
    forecast_start_date: org.forecast_start_date,
    reporting_mode: org.reporting_mode ?? 'FORECAST',
  });

  const [initForm, setInitForm] = useState({
    problem_title: '',
    root_cause: '',
    affected_area: 'Commercial / Channel',
    financial_impact_idr: 150000000,
    solution_title: '',
    owner: 'COO',
    target_kpi: 'EBITDA Margin >= 22%',
    expected_lift_desc: '+1.5% Store EBITDA lift',
    priority: 'HIGH',
  });

  const [histForm, setHistForm] = useState({
    period_ym: '2026-01',
    active_outlets: 3,
    transactions: 26500,
    net_revenue_idr: 1495000000,
    food_cost_idr: 508000000,
    labor_cost_idr: 212000000,
    rent_cost_idr: 96000000,
    ebitda_idr: 304000000,
  });

  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<{
      assumptions: AssumptionRow[];
      canvas: CanvasBlock[];
      initiatives: InitiativeRow[];
      kpis: KpiRow[];
      historical: HistoricalRow[];
      dataSources: DataSourceRow[];
      businessModel?: BusinessModelDesign;
      lifecyclePhases?: LifecyclePhaseRow[];
    }>('/api/v1/strategy/overview');
    setAssumptions(res.assumptions);
    setCanvas(res.canvas);
    setInitiatives(res.initiatives);
    setKpis(res.kpis);
    setHistorical(res.historical);
    setDataSources(res.dataSources);
    setLifecyclePhases(res.lifecyclePhases ?? []);
    if (res.businessModel) {
      setBmForm({
        pricing_philosophy: res.businessModel.pricing_philosophy,
        revenue_model_type: res.businessModel.revenue_model_type,
        operating_archetype: res.businessModel.operating_archetype,
        target_ebitda_margin_pct: res.businessModel.target_ebitda_margin_pct,
        primary_channel_strategy: res.businessModel.primary_channel_strategy,
        expansion_cadence: res.businessModel.expansion_cadence,
        notes: res.businessModel.notes ?? '',
      });
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    setCtrlForm({
      name: org.name,
      legal_entity: org.legal_entity,
      business_category: org.business_category,
      restaurant_concept: org.restaurant_concept,
      forecast_months: org.forecast_months,
      forecast_start_date: org.forecast_start_date,
      reporting_mode: org.reporting_mode ?? 'FORECAST',
    });
  }, [org]);

  const handleSaveControlPanel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    try {
      await apiFetch('/api/v1/business', {
        method: 'PATCH',
        body: JSON.stringify(ctrlForm),
      });
      setSavedMsg('Business Profile & Control Panel configuration saved and propagated to engine.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Control Panel');
    }
  };

  const handleSaveBusinessModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/strategy/business-model', {
        method: 'PUT',
        body: JSON.stringify(bmForm),
      });
      setSavedMsg('Business Model Designer configuration saved.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Business Model Designer');
    }
  };

  const handleToggleLock = async () => {
    setError(null);
    setSavedMsg(null);
    try {
      const nextLock = org.model_locked === 1 ? 0 : 1;
      await apiFetch('/api/v1/business', {
        method: 'PATCH',
        body: JSON.stringify({ model_locked: nextLock }),
      });
      setSavedMsg(nextLock === 1 ? 'Model parameters locked (Governance protection active).' : 'Model parameters unlocked for editing.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle lock');
    }
  };

  const handleSaveAssumption = async (row: AssumptionRow) => {
    setError(null);
    setSavedMsg(null);
    try {
      const numeric = Number(editVal);
      if (!isFinite(numeric)) throw new Error('Enter a valid numeric value');
      await apiFetch(`/api/v1/assumptions/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          param_value: numeric,
          responsible_user: editOwner,
          effective_period: editPeriod,
          source_classification: editClass,
        }),
      });
      setEditingId(null);
      setSavedMsg(`Updated '${row.param_name}' (v${row.version_number + 1}) and recalculated downstream financial statements.`);
      await load();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const handleCreateAssumption = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/assumptions', {
        method: 'POST',
        body: JSON.stringify(newAssumption),
      });
      setShowAddAssumption(false);
      setNewAssumption({ ...newAssumption, param_key: '', param_name: '' });
      setSavedMsg('New business assumption added to Assumption Register.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create assumption');
    }
  };

  const handleSaveCanvasBlock = async (blockKey: string) => {
    setError(null);
    try {
      const items = blockItemsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch(`/api/v1/strategy/canvas/${blockKey}`, {
        method: 'PUT',
        body: JSON.stringify({ items }),
      });
      setEditingBlock(null);
      setSavedMsg('Business Model Canvas block updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update canvas');
    }
  };

  const handleAddInitiative = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/strategy/initiatives', {
        method: 'POST',
        body: JSON.stringify(initForm),
      });
      setInitForm({ ...initForm, problem_title: '', root_cause: '', solution_title: '' });
      setSavedMsg('Strategic problem & causal financial initiative added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create initiative');
    }
  };

  const handleSaveInitiativeEdit = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/strategy/initiatives/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          financial_impact_idr: initEditImpact,
          owner: initEditOwner,
          target_kpi: initEditKpi,
        }),
      });
      setEditingInitId(null);
      setSavedMsg('Strategic initiative causal impact updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update initiative');
    }
  };

  const handleToggleInitiativeStatus = async (row: InitiativeRow) => {
    const next = row.status === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED';
    await apiFetch(`/api/v1/strategy/initiatives/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    await load();
  };

  const handleSaveKpiEdit = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/strategy/kpis/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(kpiEditForm),
      });
      setEditingKpiId(null);
      setSavedMsg('KPI targets and alert thresholds updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update KPI');
    }
  };

  const handleAddLifecycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLifecycle.phase_name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/strategy/lifecycle', {
        method: 'POST',
        body: JSON.stringify(newLifecycle),
      });
      setNewLifecycle({ ...newLifecycle, phase_name: '' });
      setSavedMsg('Business lifecycle phase added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add lifecycle phase');
    }
  };

  const handleSaveLifecycleEdit = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/strategy/lifecycle/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(lcEditForm),
      });
      setEditingLifecycleId(null);
      setSavedMsg('Lifecycle phase updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update lifecycle phase');
    }
  };

  const handleAddDataSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSource.source_name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/strategy/data-sources', {
        method: 'POST',
        body: JSON.stringify(newSource),
      });
      setNewSource({ ...newSource, source_name: '' });
      setSavedMsg('Data source & assumption evidence registered.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register source');
    }
  };

  const handleAddHistorical = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/strategy/historical', {
        method: 'POST',
        body: JSON.stringify(histForm),
      });
      setSavedMsg(`Historical actuals recorded for period ${histForm.period_ym}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save historical record');
    }
  };

  const cols: ColumnDef<AssumptionRow>[] = [
    { key: 'cat', header: 'Category', sortValue: (r) => r.category, render: (r) => <span className="text-xs font-medium">{r.category}</span> },
    {
      key: 'name',
      header: 'Parameter & Metadata',
      sortValue: (r) => r.param_name,
      render: (r) =>
        editingId === r.id ? (
          <div className="space-y-1">
            <div className="font-medium text-xs">{r.param_name}</div>
            <div className="flex flex-wrap gap-1">
              <input
                aria-label="Effective period"
                value={editPeriod}
                onChange={(e) => setEditPeriod(e.target.value)}
                className="w-20 px-1.5 py-0.5 text-[11px] font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                aria-label="Owner"
                value={editOwner}
                onChange={(e) => setEditOwner(e.target.value)}
                className="w-24 px-1.5 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <select
                aria-label="Classification"
                value={editClass}
                onChange={(e) => setEditClass(e.target.value)}
                className="px-1.5 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="ASSUMPTION">ASSUMPTION</option>
                <option value="HISTORICAL">HISTORICAL</option>
                <option value="BENCHMARK">BENCHMARK</option>
                <option value="REGULATORY">REGULATORY</option>
              </select>
            </div>
          </div>
        ) : (
          <div>
            <div className="font-medium text-slate-900 dark:text-slate-100">{r.param_name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {r.effective_period} · Owner: {r.responsible_user} · v{r.version_number}
            </div>
          </div>
        ),
    },
    {
      key: 'val',
      header: 'Value',
      align: 'right',
      sortValue: (r) => r.param_value,
      render: (r) =>
        editingId === r.id ? (
          <div className="inline-flex items-center gap-1.5">
            <label htmlFor={`edit-param-${r.id}`} className="sr-only">
              Edit value for {r.param_name}
            </label>
            <input
              id={`edit-param-${r.id}`}
              type="number"
              step="any"
              value={editVal}
              onChange={(e) => setEditVal(e.target.value)}
              className="w-28 min-h-[30px] px-2 py-1 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={() => handleSaveAssumption(r)}
              aria-label={`Save ${r.param_name}`}
              className="min-h-[30px] px-2 py-1 text-xs bg-blue-700 text-white rounded hover:bg-blue-800"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <span className="font-mono tabular-nums font-medium">
            {formatNum(r.param_value, r.param_value % 1 === 0 ? 0 : 2)}
          </span>
        ),
    },
    { key: 'unit', header: 'Unit', render: (r) => <span className="text-xs text-slate-500 dark:text-slate-400">{r.unit}</span> },
    {
      key: 'class',
      header: 'Classification',
      sortValue: (r) => r.source_classification,
      render: (r) => <span className="text-xs font-mono text-slate-600 dark:text-slate-300">{r.source_classification}</span>,
    },
    {
      key: 'status',
      header: 'Verification',
      render: (r) => (
        <StatusIndicator
          kind={r.verification_status === 'VERIFIED' ? 'success' : 'info'}
          label={r.verification_status}
        />
      ),
    },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      render: (r) =>
        editingId === r.id ? (
          <button type="button" onClick={() => setEditingId(null)} className="text-xs text-slate-500 hover:underline">
            Cancel
          </button>
        ) : (
          <button
            type="button"
            disabled={org.model_locked === 1}
            onClick={() => {
              setEditingId(r.id);
              setEditVal(String(r.param_value));
              setEditOwner(r.responsible_user);
              setEditPeriod(r.effective_period);
              setEditClass(r.source_classification);
            }}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline disabled:opacity-40"
          >
            {org.model_locked === 1 ? 'Locked' : 'Edit Driver'}
          </button>
        ),
    },
  ];

  const totalCausalImpact = initiatives.reduce((s, i) => s + i.financial_impact_idr, 0);
  const completedImpact = initiatives.filter((i) => i.status === 'COMPLETED').reduce((s, i) => s + i.financial_impact_idr, 0);

  const initiativeChart = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 110, right: 24, top: 20, bottom: 28 },
    xAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e6).toFixed(0)}M` },
    },
    yAxis: {
      type: 'category' as const,
      data: initiatives.map((i) => `${i.code} (${i.status})`),
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        name: 'Expected Financial Impact (IDR)',
        type: 'bar' as const,
        data: initiatives.map((i) => ({
          value: Math.round(i.financial_impact_idr),
          itemStyle: { color: i.status === 'COMPLETED' ? '#15803D' : '#2563EB' },
        })),
        barWidth: '52%',
      },
    ],
  };

  const kpiChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Current', 'Target'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 55, right: 20, top: 34, bottom: 32 },
    xAxis: { type: 'category' as const, data: kpis.map((k) => k.kpi_code), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10 } },
    series: [
      { name: 'Current', type: 'bar' as const, data: kpis.map((k) => k.current_value), itemStyle: { color: '#2563EB' } },
      { name: 'Target', type: 'bar' as const, data: kpis.map((k) => k.target_value), itemStyle: { color: '#94A3B8' } },
    ],
  };

  const histChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Net Revenue', 'EBITDA'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 55, right: 20, top: 34, bottom: 28 },
    xAxis: { type: 'category' as const, data: [...historical].reverse().map((h) => h.period_ym), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e6).toFixed(0)}M` } },
    series: [
      { name: 'Net Revenue', type: 'bar' as const, data: [...historical].reverse().map((h) => Math.round(h.net_revenue_idr)), itemStyle: { color: '#1D4ED8' } },
      { name: 'EBITDA', type: 'line' as const, data: [...historical].reverse().map((h) => Math.round(h.ebitda_idr)), itemStyle: { color: '#15803D' }, lineStyle: { width: 2.5 } },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 01 · Business Strategy, Model Architecture & KPI Governance"
        title="Business Strategy, Business Model Designer & Driver Governance"
        subtitle={`${org.legal_entity} (${org.restaurant_concept}) · ${assumptions.length} Model Drivers · ${initiatives.length} Causal Initiatives`}
        actions={
          <button
            type="button"
            onClick={handleToggleLock}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap ${
              org.model_locked === 1
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {org.model_locked === 1 ? (
              <>
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" /> Model Locked (Click to Unlock)
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Lock Model Parameters
              </>
            )}
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {savedMsg && <FeedbackBanner tone="success" message={savedMsg} onDismiss={() => setSavedMsg(null)} />}

      {/* Submodule Tabs */}
      <div
        role="tablist"
        aria-label="Foundation submodules"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'control', label: 'Profile, Model Designer & Assumptions' },
          { id: 'strategy', label: 'Strategy Causal Map, Driver Tree, BMC & Lifecycle' },
          { id: 'kpis', label: 'KPI Library, Historical Actuals & Sources' },
          { id: 'readme', label: 'Architecture Flow & Governance' },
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

      {subTab === 'control' && (
        <>
          <WorkflowDiagram
            title="Parameter Governance & Calculation Cascade Workflow"
            subtitle="Changes in Business Profile, Control Panel, or Assumption Register propagate automatically across the Dual Engine"
            steps={[
              {
                id: 'cp-1',
                stepNumber: 'Step 01',
                title: 'Business Profile & Lock',
                subtitle: 'Set entity identity, forecast horizon (12–60M), and lock governance',
                metric: `${org.forecast_months}M Horizon`,
                metricNote: org.model_locked === 1 ? 'LOCKED' : 'EDITABLE',
                tone: org.model_locked === 1 ? 'warning' : 'primary',
              },
              {
                id: 'cp-2',
                stepNumber: 'Step 02',
                title: 'Assumption Register',
                subtitle: 'Versioned inflation, WACC, DSO/DIO/DPO, tax rates, and capacity caps',
                metric: `${assumptions.length} Drivers`,
                metricNote: 'Full CRUD & Versioning',
                tone: 'neutral',
              },
              {
                id: 'cp-3',
                stepNumber: 'Step 03',
                title: 'Dual Engine (vA & vB)',
                subtitle: 'Recomputes 36M P&L, Balance Sheet, Cash Flow, and Store P&L',
                metric: data ? formatIDR(data.model.kpis.total36MEbitda, true) : 'Live Engine',
                metricNote: '36M EBITDA',
                tone: 'success',
              },
              {
                id: 'cp-4',
                stepNumber: 'Step 04',
                title: 'DCF & Risk Gates',
                subtitle: 'Updates Enterprise Value, WACC sensitivity, and Expansion gates',
                metric: data ? formatIDR(data.model.valuation.enterpriseValue, true) : 'Live DCF',
                metricNote: 'Enterprise Value',
                tone: 'primary',
              },
            ]}
          />

          <SectionCard title="1. Business Profile & Global Control Panel (00_Cover · 02_Control_Panel)">
            <form onSubmit={handleSaveControlPanel} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label htmlFor="ctrl-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Business Name
                </label>
                <input
                  id="ctrl-name"
                  disabled={org.model_locked === 1}
                  value={ctrlForm.name}
                  onChange={(e) => setCtrlForm({ ...ctrlForm, name: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="ctrl-legal" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Legal Entity
                </label>
                <input
                  id="ctrl-legal"
                  disabled={org.model_locked === 1}
                  value={ctrlForm.legal_entity}
                  onChange={(e) => setCtrlForm({ ...ctrlForm, legal_entity: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ctrl-concept" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  QSR Concept & Positioning
                </label>
                <input
                  id="ctrl-concept"
                  disabled={org.model_locked === 1}
                  value={ctrlForm.restaurant_concept}
                  onChange={(e) => setCtrlForm({ ...ctrlForm, restaurant_concept: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="ctrl-horizon" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Forecast Horizon
                </label>
                <select
                  id="ctrl-horizon"
                  disabled={org.model_locked === 1}
                  value={ctrlForm.forecast_months}
                  onChange={(e) => setCtrlForm({ ...ctrlForm, forecast_months: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                >
                  <option value={12}>12 Months (1 Yr)</option>
                  <option value={24}>24 Months (2 Yrs)</option>
                  <option value={36}>36 Months (3 Yrs)</option>
                  <option value={48}>48 Months (4 Yrs)</option>
                  <option value={60}>60 Months (5 Yrs)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={org.model_locked === 1}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded disabled:opacity-40 whitespace-nowrap"
              >
                Save Profile
              </button>
            </form>
          </SectionCard>

          <SectionCard title="2. Business Model Designer (Architecture & Economics Blueprint)">
            <form onSubmit={handleSaveBusinessModel} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label htmlFor="bm-pricing" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Pricing Philosophy
                </label>
                <input
                  id="bm-pricing"
                  value={bmForm.pricing_philosophy}
                  onChange={(e) => setBmForm({ ...bmForm, pricing_philosophy: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bm-rev" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Revenue Model Type
                </label>
                <input
                  id="bm-rev"
                  value={bmForm.revenue_model_type}
                  onChange={(e) => setBmForm({ ...bmForm, revenue_model_type: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bm-arch" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Operating Archetype
                </label>
                <input
                  id="bm-arch"
                  value={bmForm.operating_archetype}
                  onChange={(e) => setBmForm({ ...bmForm, operating_archetype: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bm-chan" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Primary Channel Mix Strategy
                </label>
                <input
                  id="bm-chan"
                  value={bmForm.primary_channel_strategy}
                  onChange={(e) => setBmForm({ ...bmForm, primary_channel_strategy: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bm-cadence" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Expansion Cadence & Target EBITDA %
                </label>
                <div className="flex gap-2">
                  <input
                    id="bm-cadence"
                    value={bmForm.expansion_cadence}
                    onChange={(e) => setBmForm({ ...bmForm, expansion_cadence: e.target.value })}
                    className="flex-1 min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    aria-label="Target EBITDA Margin %"
                    type="number"
                    step="0.5"
                    value={bmForm.target_ebitda_margin_pct}
                    onChange={(e) => setBmForm({ ...bmForm, target_ebitda_margin_pct: Number(e.target.value) })}
                    className="w-20 min-h-[36px] px-2 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 text-white rounded whitespace-nowrap"
              >
                Save Business Model Design
              </button>
            </form>
          </SectionCard>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                3. Master Assumption Register & Documentation (03_Assumption_Register)
              </h2>
              <button
                type="button"
                disabled={org.model_locked === 1}
                onClick={() => setShowAddAssumption((v) => !v)}
                className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {showAddAssumption ? 'Close Form' : 'Add Custom Assumption'}
              </button>
            </div>

            {showAddAssumption && (
              <SectionCard title="Register New Business Assumption">
                <form onSubmit={handleCreateAssumption} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                  <div>
                    <label htmlFor="na-key" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Param Key (snake_case)
                    </label>
                    <input
                      id="na-key"
                      required
                      placeholder="e.g. promo_lift_cap"
                      value={newAssumption.param_key}
                      onChange={(e) => setNewAssumption({ ...newAssumption, param_key: e.target.value })}
                      className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="na-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Parameter Label
                    </label>
                    <input
                      id="na-name"
                      required
                      placeholder="e.g. Loyalty Program Repeat Lift %"
                      value={newAssumption.param_name}
                      onChange={(e) => setNewAssumption({ ...newAssumption, param_name: e.target.value })}
                      className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="na-val" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Value & Unit
                    </label>
                    <div className="flex gap-1">
                      <input
                        id="na-val"
                        type="number"
                        step="any"
                        value={newAssumption.param_value}
                        onChange={(e) => setNewAssumption({ ...newAssumption, param_value: Number(e.target.value) })}
                        className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                      <input
                        aria-label="Unit"
                        value={newAssumption.unit}
                        onChange={(e) => setNewAssumption({ ...newAssumption, unit: e.target.value })}
                        className="w-16 min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="na-cat" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Category
                    </label>
                    <select
                      id="na-cat"
                      value={newAssumption.category}
                      onChange={(e) => setNewAssumption({ ...newAssumption, category: e.target.value })}
                      className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="Commercial">Commercial</option>
                      <option value="Macro">Macro</option>
                      <option value="Cost">Cost</option>
                      <option value="Working Capital">Working Capital</option>
                      <option value="Valuation">Valuation</option>
                      <option value="Tax">Tax</option>
                    </select>
                  </div>
                  <button type="submit" className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded whitespace-nowrap">
                    Register Driver
                  </button>
                </form>
              </SectionCard>
            )}

            <DataTable
              rows={assumptions}
              columns={cols}
              rowKey={(r) => r.id}
              searchFilter={(r, q) => r.param_name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q) || r.param_key.toLowerCase().includes(q)}
              searchPlaceholder="Filter assumptions by name, key, or category..."
              pageSize={12}
              emptyTitle="No assumptions registered"
              emptyDescription="Restore baseline or generate synthetic assumptions to populate driver inputs."
            />
          </div>
        </>
      )}

      {subTab === 'strategy' && (
        <>
          {/* Full Interactive Value Driver Tree */}
          {data ? (
            <InteractiveDriverTree data={data} onInspectTrace={onInspectTrace} />
          ) : (
            <SectionCard title="Value Driver Tree Decomposition (15_Value_Driver_Tree)">
              <p className="text-xs text-slate-500 dark:text-slate-400">Loading live Value Driver Tree...</p>
            </SectionCard>
          )}

          {/* Causal Strategy -> Financial Impact Banner */}
          <SectionCard
            title="Causal Strategy-to-Financial Impact Bridge"
            headerRight={<GitCommitHorizontal className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                <div className="text-slate-500 dark:text-slate-400">Total Strategic EBITDA Uplift Pipeline</div>
                <div className="text-lg font-mono font-bold text-slate-900 dark:text-white mt-0.5">{formatIDR(totalCausalImpact, true)} / yr</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Realized ({formatIDR(completedImpact, true)}) across {initiatives.filter((i) => i.status === 'COMPLETED').length} completed initiatives
                </div>
              </div>
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                <div className="text-slate-500 dark:text-slate-400">Target Business Model EBITDA % vs Current</div>
                <div className="text-lg font-mono font-bold text-blue-700 dark:text-blue-400 mt-0.5">
                  {formatPct(bmForm.target_ebitda_margin_pct)} Target · {data ? formatPct(data.model.kpis.avgEbitdaMarginPct) : '—'} Live
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Linked directly to {bmForm.operating_archetype}
                </div>
              </div>
              <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
                <div className="text-slate-500 dark:text-slate-400">Causal Value Bridge to Enterprise Value</div>
                <div className="text-lg font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {data ? `+${formatIDR(totalCausalImpact * 3.5, true)}` : '—'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Illustrative DCF uplift from strategic initiative execution
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Problem & Strategic Solution Register + Impact Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard
              className="lg:col-span-2"
              title="Business Problem & Strategic Solution Mapping (12_Business_Problem · 13_Strategic_Solution)"
            >
              <form onSubmit={handleAddInitiative} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <label htmlFor="prob-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Diagnosed Problem
                  </label>
                  <input
                    id="prob-title"
                    required
                    placeholder="e.g. Late-night shift labor under-utilization"
                    value={initForm.problem_title}
                    onChange={(e) => setInitForm({ ...initForm, problem_title: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="prob-cause" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Root Cause
                  </label>
                  <input
                    id="prob-cause"
                    placeholder="Static shift roster vs peak hours"
                    value={initForm.root_cause}
                    onChange={(e) => setInitForm({ ...initForm, root_cause: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="sol-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Strategic Solution
                  </label>
                  <input
                    id="sol-title"
                    required
                    placeholder="Split peak-hour part-time crew schedule"
                    value={initForm.solution_title}
                    onChange={(e) => setInitForm({ ...initForm, solution_title: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="sol-impact" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Financial Impact (IDR)
                  </label>
                  <input
                    id="sol-impact"
                    type="number"
                    value={initForm.financial_impact_idr}
                    onChange={(e) => setInitForm({ ...initForm, financial_impact_idr: Number(e.target.value) })}
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Initiative
                </button>
              </form>

              {initiatives.length === 0 ? (
                <EmptyState compact title="No Strategic Initiatives Logged" description="Add a business problem and strategic initiative above." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th scope="col" className="py-2 text-left">Code</th>
                        <th scope="col" className="py-2 text-left">Problem & Root Cause</th>
                        <th scope="col" className="py-2 text-left">Solution, KPI & Owner</th>
                        <th scope="col" className="py-2 text-right">Impact</th>
                        <th scope="col" className="py-2 text-left pl-3">Status</th>
                        <th scope="col" className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {initiatives.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 font-mono">{row.code}</td>
                          <td className="py-2.5 max-w-xs">
                            <div className="font-medium text-slate-900 dark:text-slate-100">{row.problem_title}</div>
                            <div className="text-slate-500 dark:text-slate-400">{row.root_cause}</div>
                          </td>
                          <td className="py-2.5 max-w-xs">
                            <div className="font-medium">{row.solution_title}</div>
                            {editingInitId === row.id ? (
                              <div className="flex gap-1 mt-1">
                                <input
                                  aria-label="Target KPI"
                                  value={initEditKpi}
                                  onChange={(e) => setInitEditKpi(e.target.value)}
                                  className="w-28 px-1.5 py-0.5 text-[11px] border border-blue-500 rounded bg-white dark:bg-slate-950"
                                />
                                <input
                                  aria-label="Owner"
                                  value={initEditOwner}
                                  onChange={(e) => setInitEditOwner(e.target.value)}
                                  className="w-20 px-1.5 py-0.5 text-[11px] border border-blue-500 rounded bg-white dark:bg-slate-950"
                                />
                              </div>
                            ) : (
                              <div className="text-slate-500 dark:text-slate-400">
                                {row.target_kpi || row.expected_lift_desc} · Owner: {row.owner}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {editingInitId === row.id ? (
                              <input
                                aria-label="Impact IDR"
                                type="number"
                                value={initEditImpact}
                                onChange={(e) => setInitEditImpact(Number(e.target.value))}
                                className="w-28 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
                              />
                            ) : (
                              formatIDR(row.financial_impact_idr, true)
                            )}
                          </td>
                          <td className="py-2.5 pl-3">
                            <StatusIndicator kind={row.status === 'COMPLETED' ? 'success' : 'info'} label={row.status} />
                          </td>
                          <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                            {editingInitId === row.id ? (
                              <>
                                <button type="button" onClick={() => handleSaveInitiativeEdit(row.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
                                  Save
                                </button>
                                <button type="button" onClick={() => setEditingInitId(null)} className="text-slate-500 hover:underline">
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingInitId(row.id);
                                    setInitEditImpact(row.financial_impact_idr);
                                    setInitEditOwner(row.owner);
                                    setInitEditKpi(row.target_kpi || row.expected_lift_desc);
                                  }}
                                  className="text-slate-600 dark:text-slate-300 hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleInitiativeStatus(row)}
                                  className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                                >
                                  {row.status === 'COMPLETED' ? 'Reopen' : 'Complete'}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Initiative Value Impact" subtitle="Estimated annualized EBITDA lift per initiative">
              <EChartBox
                option={initiativeChart}
                height={260}
                darkMode={darkMode}
                ariaLabel="Strategic initiative expected financial impact chart"
                isEmpty={initiatives.length === 0}
              />
            </SectionCard>
          </div>

          {/* Business Lifecycle Mapping */}
          <SectionCard title="Business Lifecycle Mapping & Stage Gates (Launch → Scale → Regional Consolidation)">
            <form onSubmit={handleAddLifecycle} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="lc-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Phase Name
                </label>
                <input
                  id="lc-name"
                  required
                  placeholder="e.g. Phase 4 · Regional Franchise"
                  value={newLifecycle.phase_name}
                  onChange={(e) => setNewLifecycle({ ...newLifecycle, phase_name: e.target.value })}
                  className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="lc-months" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Start / End Month
                </label>
                <div className="flex gap-1">
                  <input
                    id="lc-months"
                    type="number"
                    min={1}
                    value={newLifecycle.start_month}
                    onChange={(e) => setNewLifecycle({ ...newLifecycle, start_month: Number(e.target.value) })}
                    className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    aria-label="End month"
                    type="number"
                    min={1}
                    value={newLifecycle.end_month}
                    onChange={(e) => setNewLifecycle({ ...newLifecycle, end_month: Number(e.target.value) })}
                    className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="lc-focus" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Strategic Focus
                </label>
                <input
                  id="lc-focus"
                  value={newLifecycle.strategic_focus}
                  onChange={(e) => setNewLifecycle({ ...newLifecycle, strategic_focus: e.target.value })}
                  className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="lc-gate" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Stage Gate Metric
                </label>
                <input
                  id="lc-gate"
                  value={newLifecycle.gate_metric}
                  onChange={(e) => setNewLifecycle({ ...newLifecycle, gate_metric: e.target.value })}
                  className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="lc-margin" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Target EBITDA %
                </label>
                <input
                  id="lc-margin"
                  type="number"
                  step="0.5"
                  value={newLifecycle.target_margin_pct}
                  onChange={(e) => setNewLifecycle({ ...newLifecycle, target_margin_pct: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button type="submit" className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded whitespace-nowrap">
                Add Phase
              </button>
            </form>

            {lifecyclePhases.length === 0 ? (
              <EmptyState compact title="No Lifecycle Phases Defined" description="Add a phase above or restore baseline." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {lifecyclePhases.map((p) => (
                  <div key={p.id} className="p-3 border border-slate-200 dark:border-slate-800 rounded-md space-y-2 text-xs">
                    {editingLifecycleId === p.id ? (
                      <div className="space-y-2">
                        <input
                          aria-label="Phase name"
                          value={lcEditForm.phase_name}
                          onChange={(e) => setLcEditForm({ ...lcEditForm, phase_name: e.target.value })}
                          className="w-full px-2 py-1 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950"
                        />
                        <div className="flex gap-1">
                          <input
                            aria-label="Start month"
                            type="number"
                            value={lcEditForm.start_month}
                            onChange={(e) => setLcEditForm({ ...lcEditForm, start_month: Number(e.target.value) })}
                            className="w-1/3 px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                          />
                          <input
                            aria-label="End month"
                            type="number"
                            value={lcEditForm.end_month}
                            onChange={(e) => setLcEditForm({ ...lcEditForm, end_month: Number(e.target.value) })}
                            className="w-1/3 px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                          />
                          <input
                            aria-label="Target Margin %"
                            type="number"
                            step="0.5"
                            value={lcEditForm.target_margin_pct}
                            onChange={(e) => setLcEditForm({ ...lcEditForm, target_margin_pct: Number(e.target.value) })}
                            className="w-1/3 px-2 py-1 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                          />
                        </div>
                        <input
                          aria-label="Strategic focus"
                          value={lcEditForm.strategic_focus}
                          onChange={(e) => setLcEditForm({ ...lcEditForm, strategic_focus: e.target.value })}
                          className="w-full px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                        />
                        <input
                          aria-label="Gate metric"
                          value={lcEditForm.gate_metric}
                          onChange={(e) => setLcEditForm({ ...lcEditForm, gate_metric: e.target.value })}
                          className="w-full px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                        />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditingLifecycleId(null)} className="text-slate-500">
                            Cancel
                          </button>
                          <button type="button" onClick={() => handleSaveLifecycleEdit(p.id)} className="px-2 py-1 bg-blue-700 text-white rounded">
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                            {p.phase_code} · M{p.start_month}–M{p.end_month}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLifecycleId(p.id);
                              setLcEditForm({
                                phase_name: p.phase_name,
                                start_month: p.start_month,
                                end_month: p.end_month,
                                strategic_focus: p.strategic_focus,
                                gate_metric: p.gate_metric,
                                target_margin_pct: p.target_margin_pct,
                              });
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" /> Edit
                          </button>
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white">{p.phase_name}</div>
                        <p className="text-slate-600 dark:text-slate-300">{p.strategic_focus}</p>
                        <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex justify-between font-mono text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">Gate: {p.gate_metric}</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{p.target_margin_pct}% EBITDA</span>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Interactive Business Model Canvas */}
          <div className="space-y-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Interactive Business Model Canvas (14_Business_Model_Canvas)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {canvas.map((b) => {
                let items: string[] = [];
                try {
                  items = JSON.parse(b.items_json);
                } catch {
                  items = [];
                }
                const isEditing = editingBlock === b.block_key;
                return (
                  <SectionCard
                    key={b.id}
                    title={b.block_title}
                    headerRight={
                      !isEditing ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBlock(b.block_key);
                            setBlockItemsText(items.join('\n'));
                          }}
                          className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          Edit
                        </button>
                      ) : null
                    }
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <label htmlFor={`bmc-${b.block_key}`} className="sr-only">
                          Edit {b.block_title} items (one per line)
                        </label>
                        <textarea
                          id={`bmc-${b.block_key}`}
                          rows={4}
                          value={blockItemsText}
                          onChange={(e) => setBlockItemsText(e.target.value)}
                          className="w-full p-2 text-xs border border-blue-500 rounded bg-slate-50 dark:bg-slate-950"
                        />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setEditingBlock(null)} className="text-xs text-slate-500">
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveCanvasBlock(b.block_key)}
                            className="px-2.5 py-1 text-xs font-medium bg-blue-700 text-white rounded"
                          >
                            Save Block
                          </button>
                        </div>
                      </div>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {items.map((item) => (
                          <li key={item}>· {item}</li>
                        ))}
                      </ul>
                    )}
                  </SectionCard>
                );
              })}
            </div>
          </div>
        </>
      )}

      {subTab === 'kpis' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard className="lg:col-span-2" title="Enterprise KPI Library & Editable Governance Thresholds (16_KPI_Framework)">
              {kpis.length === 0 ? (
                <EmptyState compact title="No KPIs Configured" description="Restore baseline to monitor KPI targets and thresholds." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th scope="col" className="py-2 text-left">KPI</th>
                        <th scope="col" className="py-2 text-left">Owner & Ref</th>
                        <th scope="col" className="py-2 text-right">Current</th>
                        <th scope="col" className="py-2 text-right">Target</th>
                        <th scope="col" className="py-2 text-right">Warn / Crit</th>
                        <th scope="col" className="py-2 text-left pl-3">Status</th>
                        <th scope="col" className="py-2 text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {kpis.map((k) => (
                        <tr key={k.id}>
                          <td className="py-2.5 font-medium">
                            {k.kpi_code} · {k.kpi_name}
                          </td>
                          <td className="py-2.5 text-slate-500 dark:text-slate-400">
                            {editingKpiId === k.id ? (
                              <input
                                aria-label="KPI owner"
                                value={kpiEditForm.owner}
                                onChange={(e) => setKpiEditForm({ ...kpiEditForm, owner: e.target.value })}
                                className="w-24 px-1.5 py-0.5 text-xs border border-blue-500 rounded bg-white dark:bg-slate-950"
                              />
                            ) : (
                              `${k.category} · ${k.owner}`
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                            {formatNum(k.current_value, 1)} {k.unit}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {editingKpiId === k.id ? (
                              <input
                                aria-label="KPI target"
                                type="number"
                                step="any"
                                value={kpiEditForm.target_value}
                                onChange={(e) => setKpiEditForm({ ...kpiEditForm, target_value: Number(e.target.value) })}
                                className="w-16 px-1.5 py-0.5 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
                              />
                            ) : (
                              `${formatNum(k.target_value, 1)} ${k.unit}`
                            )}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {editingKpiId === k.id ? (
                              <div className="inline-flex gap-1">
                                <input
                                  aria-label="Warning threshold"
                                  type="number"
                                  step="any"
                                  value={kpiEditForm.warning_threshold}
                                  onChange={(e) => setKpiEditForm({ ...kpiEditForm, warning_threshold: Number(e.target.value) })}
                                  className="w-14 px-1 py-0.5 text-right text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                                />
                                <input
                                  aria-label="Critical threshold"
                                  type="number"
                                  step="any"
                                  value={kpiEditForm.critical_threshold}
                                  onChange={(e) => setKpiEditForm({ ...kpiEditForm, critical_threshold: Number(e.target.value) })}
                                  className="w-14 px-1 py-0.5 text-right text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                                />
                              </div>
                            ) : (
                              `${formatNum(k.warning_threshold, 1)} / ${formatNum(k.critical_threshold, 1)}`
                            )}
                          </td>
                          <td className="py-2.5 pl-3">
                            <StatusIndicator
                              kind={k.status === 'ON_TRACK' ? 'success' : k.status === 'WARNING' ? 'warning' : 'danger'}
                              label={k.status}
                            />
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            {editingKpiId === k.id ? (
                              <div className="inline-flex gap-1.5">
                                <button type="button" onClick={() => handleSaveKpiEdit(k.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
                                  Save
                                </button>
                                <button type="button" onClick={() => setEditingKpiId(null)} className="text-slate-500">
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingKpiId(k.id);
                                  setKpiEditForm({
                                    target_value: k.target_value,
                                    warning_threshold: k.warning_threshold,
                                    critical_threshold: k.critical_threshold,
                                    owner: k.owner,
                                  });
                                }}
                                className="text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                Edit Target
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

            <SectionCard title="KPI Attainment vs Target">
              <EChartBox
                option={kpiChart}
                height={250}
                darkMode={darkMode}
                ariaLabel="KPI current value versus target attainment chart"
                isEmpty={kpis.length === 0}
              />
            </SectionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Historical Actuals Database & Trend (05_Historical_Data)">
              <form onSubmit={handleAddHistorical} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <label htmlFor="hist-ym" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Period (YYYY-MM)
                  </label>
                  <input
                    id="hist-ym"
                    required
                    value={histForm.period_ym}
                    onChange={(e) => setHistForm({ ...histForm, period_ym: e.target.value })}
                    className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="hist-rev" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Net Revenue
                  </label>
                  <input
                    id="hist-rev"
                    type="number"
                    value={histForm.net_revenue_idr}
                    onChange={(e) => setHistForm({ ...histForm, net_revenue_idr: Number(e.target.value) })}
                    className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="hist-ebitda" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    EBITDA
                  </label>
                  <input
                    id="hist-ebitda"
                    type="number"
                    value={histForm.ebitda_idr}
                    onChange={(e) => setHistForm({ ...histForm, ebitda_idr: Number(e.target.value) })}
                    className="w-full min-h-[32px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <button type="submit" className="min-h-[32px] px-3 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                  Save Period
                </button>
              </form>

              {historical.length > 0 && (
                <div className="mb-4">
                  <EChartBox
                    option={histChart}
                    height={190}
                    darkMode={darkMode}
                    ariaLabel="Historical monthly net revenue and EBITDA trend"
                  />
                </div>
              )}

              {historical.length === 0 ? (
                <EmptyState compact title="No Historical Actuals" description="Log prior period actuals above or restore baseline." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th scope="col" className="py-2 text-left">Period</th>
                        <th scope="col" className="py-2 text-right">Outlets</th>
                        <th scope="col" className="py-2 text-right">Tx</th>
                        <th scope="col" className="py-2 text-right">Revenue</th>
                        <th scope="col" className="py-2 text-right">EBITDA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {historical.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 font-medium">{h.period_ym}</td>
                          <td className="py-2 text-right">{h.active_outlets}</td>
                          <td className="py-2 text-right">{formatNum(h.transactions)}</td>
                          <td className="py-2 text-right">{formatIDR(h.net_revenue_idr, true)}</td>
                          <td className="py-2 text-right text-emerald-700 dark:text-emerald-400">{formatIDR(h.ebitda_idr, true)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Source Data Governance & Evidence Registry (04_Source_Data)">
              <form onSubmit={handleAddDataSource} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="sm:col-span-2">
                  <label htmlFor="ds-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Source / Document Name
                  </label>
                  <input
                    id="ds-name"
                    required
                    placeholder="e.g. Jakarta F&B Footfall Audit 2026"
                    value={newSource.source_name}
                    onChange={(e) => setNewSource({ ...newSource, source_name: e.target.value })}
                    className="w-full min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="ds-rel" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Reliability / Type
                  </label>
                  <select
                    id="ds-rel"
                    value={newSource.reliability_level}
                    onChange={(e) => setNewSource({ ...newSource, reliability_level: e.target.value })}
                    className="w-full min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>
                <button type="submit" className="min-h-[32px] px-3 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                  Add Source
                </button>
              </form>

              {dataSources.length === 0 ? (
                <EmptyState compact title="No Data Sources" description="Restore baseline to inspect registered data sources." />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {dataSources.map((ds) => (
                    <div key={ds.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          <span className="font-mono text-slate-500 dark:text-slate-400 mr-1.5">{ds.source_code}</span>
                          {ds.source_name}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {ds.category} · {ds.refresh_cadence} · Owner: {ds.owner} · {ds.reliability_level ?? 'HIGH'}
                        </div>
                      </div>
                      <StatusIndicator kind="success" label={ds.verification_status} />
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {subTab === 'readme' && (
        <div className="space-y-4">
          <WorkflowDiagram
            title="97-Worksheet Cross-Module System Lineage (00_Cover → 124_Charts)"
            subtitle="Complete data flow from master inputs through dual calculation engines and accounting ledgers"
            steps={[
              {
                id: 'arch-1',
                stepNumber: 'Modules 01–03',
                title: 'Foundation, Market & Sales',
                subtitle: '00–27: Control Panel, BMC, Driver Tree, TAM/SAM/SOM, Menu & Channels',
                tone: 'primary',
              },
              {
                id: 'arch-2',
                stepNumber: 'Modules 04–06',
                title: 'Operations, BOM, Labor & Costs',
                subtitle: '30–49: Outlet Capacity, Recipe BOM, Stock Movements, Payroll & Opex',
                tone: 'neutral',
              },
              {
                id: 'arch-3',
                stepNumber: 'Modules 07–10',
                title: 'ERP GL, 3-Stmt, CapEx & Tax',
                subtitle: '50–80: POS/GRN Journals, P&L/BS/CF, CapEx/Debt, PBJT/PPN/CIT',
                tone: 'success',
              },
              {
                id: 'arch-4',
                stepNumber: 'Modules 11–14',
                title: 'DCF, Expansion, Risk & BI',
                subtitle: '85–124: WACC/FCFF, Rollout Gates, Monte Carlo, Copilot & 15 Reports',
                tone: 'warning',
              },
            ]}
          />

          <SectionCard
            title="System Architecture, Calculation Governance & User Guide (01_ReadMe)"
            headerRight={<BookOpen className="w-4 h-4 text-slate-400" aria-hidden="true" />}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">1. Dual Calculation Integrity (Version A vs Version B)</h3>
                <p>
                  Version A (Original) preserves the baseline workbook formulas: end-of-year FCFF discounting (t=1,2,3), flat 0.5% UMKM tax, uncapped outlet transactions, and no Central Kitchen allocation. Version B (Improved) activates mid-year discounting (t=0.5,1.5,2.5), hourly kitchen throughput constraints, Central Kitchen bulk food cost savings, and automatic Pasal 31E CIT transition above IDR 4.8B annual turnover.
                </p>
                <h3 className="font-semibold text-slate-900 dark:text-white pt-2">2. Integrated ERP Flow (POS → BOM → GL → Valuation)</h3>
                <p>
                  Every POS sale automatically depletes recipe BOM ingredients and posts balanced double-entry journals (Debit Cash/Aggregator AR, Credit Gross Sales, Debit COGS, Credit Inventory). Goods Receipt Notes (GRN), Waste adjustments, and Tax settlements post directly to the immutable General Ledger.
                </p>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">3. Synthetic Data Isolation & Empty State Safety</h3>
                <p>
                  All records generated via the Synthetic Data Lab (up to 1,000,000+ rows via deterministic seeded streaming batches) carry <code className="font-mono">is_synthetic=1</code> and a batch identifier so real production books remain isolated and cleanable. Resetting to empty (<code className="font-mono">Kosong Semua</code>) clears all business rows while preserving Chart of Accounts, 97-worksheet metadata, and RBAC rules.
                </p>
                <h3 className="font-semibold text-slate-900 dark:text-white pt-2">4. Formula Traceability</h3>
                <p>
                  Use the <span className="font-medium text-slate-900 dark:text-white">Formula Trace</span> inspector in the top toolbar at any time to inspect live expressions, parameter inputs, and Original vs Improved deltas across all 97 mapped worksheets.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
