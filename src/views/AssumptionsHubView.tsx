import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatPct } from '../lib/formatters';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard } from '../components/ui';
import type { ModelResponse, NavModuleId } from '../types/platform';
import {
  ArrowUpRight,
  Calculator,
  Download,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';

interface HubAssumptionRow {
  id: number;
  param_key: string;
  param_name: string;
  param_value: number;
  unit: string;
  source_classification: string;
  category: string;
  module_code: string;
  submodule_name: string;
  effective_period: string;
  responsible_user: string;
  verification_status: string;
  source_ref: string;
  notes: string;
  version_number: number;
  updated_at: string;
}

interface ModuleCatalogItem {
  moduleCode: string;
  title: string;
  navId: NavModuleId;
  submodules: string[];
}

interface AssumptionsHubPayload {
  org: {
    id: number;
    name: string;
    legal_entity: string;
    restaurant_concept: string;
    currency: string;
    forecast_start_date: string;
    forecast_months: number;
    active_scenario: string;
    calculation_version: string;
    model_locked?: number;
    reporting_mode?: string;
  } | null;
  assumptions: HubAssumptionRow[];
  moduleCatalog: ModuleCatalogItem[];
  modules: {
    businessModel: {
      pricing_philosophy: string;
      revenue_model_type: string;
      operating_archetype: string;
      target_ebitda_margin_pct: number;
      primary_channel_strategy: string;
      expansion_cadence: string;
      notes: string;
    } | null;
    kpis: Array<{
      id: number;
      kpi_code: string;
      kpi_name: string;
      unit: string;
      target_value: number;
      warning_threshold: number;
      critical_threshold: number;
      direction: string;
    }>;
    markets: Array<{
      id: number;
      segment_name: string;
      tam_idr: number;
      sam_idr: number;
      som_idr: number;
      market_growth_pct: number;
      avg_order_value: number;
      purchase_freq_monthly: number;
      cac_idr: number;
      repeat_rate_pct: number;
    }>;
    benchmarks: Array<{
      id: number;
      metric_name: string;
      category: string;
      industry_benchmark: number;
      market_benchmark: number;
      historical_benchmark: number;
      target_value: number;
      unit: string;
    }>;
    products: Array<{
      id: number;
      sku: string;
      name: string;
      category: string;
      selling_price_idr: number;
      product_mix_pct: number;
      packaging_cost_idr: number;
    }>;
    channels: Array<{
      id: number;
      code: string;
      name: string;
      mix_pct: number;
      commission_pct: number;
      payment_fee_pct: number;
      delivery_fee_idr: number;
    }>;
    outlets: Array<{
      id: number;
      code: string;
      name: string;
      city: string;
      opening_month: number;
      status: string;
      seating_capacity: number;
      table_turnover: number;
      kitchen_capacity_hourly: number;
      operating_days_month: number;
      ramp_up_months: number;
      mature_daily_tx: number;
      base_aov_idr: number;
      monthly_rent_idr: number;
      monthly_utilities_idr: number;
      monthly_marketing_idr: number;
      monthly_maintenance_idr: number;
      initial_capex_idr: number;
    }>;
    employees: Array<{
      id: number;
      code: string;
      name: string;
      role_title: string;
      outlet_id: number;
      base_salary_idr: number;
      employer_load_pct: number;
    }>;
    ingredients: Array<{
      id: number;
      code: string;
      name: string;
      unit: string;
      unit_cost_idr: number;
      reorder_point: number;
      safety_stock: number;
      waste_rate_pct: number;
    }>;
    suppliers: Array<{
      id: number;
      code: string;
      name: string;
      lead_time_days: number;
      payment_terms_days: number;
    }>;
    costConfig: {
      variable_labor_share_pct: number;
      variable_util_share_pct: number;
      marketing_variable_pct: number;
      maintenance_monthly_per_outlet_idr: number;
      promo_discount_cap_pct: number;
    } | null;
    periodLocks: Array<{
      id: number;
      period_ym: string;
      is_locked: number;
      locked_by: string;
      notes: string;
    }>;
    budgets: Array<{
      id: number;
      period_ym: string;
      budget_revenue_idr: number;
      budget_cogs_idr: number;
      budget_opex_idr: number;
      budget_ebitda_idr: number;
    }>;
    loans: Array<{
      id: number;
      loan_code: string;
      lender: string;
      principal_idr: number;
      annual_interest_rate_pct: number;
      tenor_months: number;
      start_month: number;
    }>;
    shareholders: Array<{
      id: number;
      shareholder_name: string;
      investor_type: string;
      ownership_pct: number;
      paid_in_capital_idr: number;
      dividend_policy_pct: number;
    }>;
    taxProfile: {
      npwp: string;
      legal_name: string;
      pkp_status: string;
      active_tax_regime: string;
      turnover_threshold_idr: number;
      fiscal_year_start_month: number;
      healthy_margin_threshold: number;
      watch_margin_threshold: number;
      healthy_bep_threshold: number;
      watch_bep_threshold: number;
    } | null;
    taxRules: Array<{
      id: number;
      tax_code: string;
      tax_name: string;
      rate_pct: number;
      applicability_status: string;
    }>;
    centralKitchen: {
      active: number;
      capex_idr: number;
      monthly_opex_idr: number;
      food_cost_savings_pct: number;
      production_capacity_units: number;
      allocation_method: string;
    } | null;
    expansionGates: Array<{
      id: number;
      gate_name: string;
      metric_key: string;
      threshold_desc: string;
      min_value: number;
    }>;
    customScenario: {
      tx_mult: number;
      aov_mult: number;
      food_cost_delta_pct: number;
      labor_mult: number;
      rent_mult: number;
      capex_mult: number;
      wacc_delta_pct: number;
      notes: string;
    } | null;
    dataSources: Array<{
      id: number;
      source_code: string;
      source_name: string;
      refresh_cadence: string;
      owner: string;
      reliability_level: string;
      verification_status: string;
    }>;
  };
}

export function AssumptionsHubView({
  modelData,
  onChanged,
  onNavigate,
}: {
  modelData: ModelResponse;
  onChanged: () => void;
  onNavigate: (nav: NavModuleId) => void;
}) {
  const [hub, setHub] = useState<AssumptionsHubPayload | null>(null);
  const [selectedModule, setSelectedModule] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Draft state dictionaries keyed by row ID
  const [assumptionDrafts, setAssumptionDrafts] = useState<Record<number, Partial<HubAssumptionRow>>>({});
  const [orgDraft, setOrgDraft] = useState<Record<string, unknown>>({});
  const [bmDraft, setBmDraft] = useState<Record<string, unknown>>({});
  const [costDraft, setCostDraft] = useState<Record<string, unknown>>({});
  const [taxProfileDraft, setTaxProfileDraft] = useState<Record<string, unknown>>({});
  const [ckDraft, setCkDraft] = useState<Record<string, unknown>>({});
  const [csDraft, setCsDraft] = useState<Record<string, unknown>>({});
  const [productDrafts, setProductDrafts] = useState<Record<number, Record<string, number>>>({});
  const [channelDrafts, setChannelDrafts] = useState<Record<number, Record<string, number>>>({});
  const [outletDrafts, setOutletDrafts] = useState<Record<number, Record<string, unknown>>>({});
  const [gateDrafts, setGateDrafts] = useState<Record<number, { min_value?: number; threshold_desc?: string }>>({});
  const [kpiDrafts, setKpiDrafts] = useState<Record<number, Record<string, number>>>({});
  const [taxRuleDrafts, setTaxRuleDrafts] = useState<Record<number, { rate_pct?: number; applicability_status?: string }>>({});
  const [ingDrafts, setIngDrafts] = useState<Record<number, Record<string, number>>>({});
  const [supDrafts, setSupDrafts] = useState<Record<number, Record<string, number>>>({});
  const [loanDrafts, setLoanDrafts] = useState<Record<number, Record<string, number>>>({});
  const [shDrafts, setShDrafts] = useState<Record<number, Record<string, number>>>({});
  const [benchDrafts, setBenchDrafts] = useState<Record<number, Record<string, number>>>({});
  const [empDrafts, setEmpDrafts] = useState<Record<number, Record<string, number>>>({});

  // New Assumption Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newForm, setNewForm] = useState({
    module_code: 'MOD-03',
    submodule_name: '3.1 Foot Traffic & Conversion',
    param_key: '',
    param_name: '',
    param_value: 0,
    unit: '%',
    category: 'Commercial',
    source_classification: 'ASSUMPTION',
    effective_period: 'M1-M36',
    responsible_user: 'FP&A Lead',
    source_ref: 'User Input',
    notes: '',
  });

  const clearAllDrafts = () => {
    setAssumptionDrafts({});
    setOrgDraft({});
    setBmDraft({});
    setCostDraft({});
    setTaxProfileDraft({});
    setCkDraft({});
    setCsDraft({});
    setProductDrafts({});
    setChannelDrafts({});
    setOutletDrafts({});
    setGateDrafts({});
    setKpiDrafts({});
    setTaxRuleDrafts({});
    setIngDrafts({});
    setSupDrafts({});
    setLoanDrafts({});
    setShDrafts({});
    setBenchDrafts({});
    setEmpDrafts({});
  };

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AssumptionsHubPayload>('/api/v1/assumptions-hub');
      setHub(res);
      clearAllDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Central Assumptions Hub');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  const draftCount = useMemo(() => {
    return (
      Object.keys(assumptionDrafts).length +
      (Object.keys(orgDraft).length > 0 ? 1 : 0) +
      (Object.keys(bmDraft).length > 0 ? 1 : 0) +
      (Object.keys(costDraft).length > 0 ? 1 : 0) +
      (Object.keys(taxProfileDraft).length > 0 ? 1 : 0) +
      (Object.keys(ckDraft).length > 0 ? 1 : 0) +
      (Object.keys(csDraft).length > 0 ? 1 : 0) +
      Object.keys(productDrafts).length +
      Object.keys(channelDrafts).length +
      Object.keys(outletDrafts).length +
      Object.keys(gateDrafts).length +
      Object.keys(kpiDrafts).length +
      Object.keys(taxRuleDrafts).length +
      Object.keys(ingDrafts).length +
      Object.keys(supDrafts).length +
      Object.keys(loanDrafts).length +
      Object.keys(shDrafts).length +
      Object.keys(benchDrafts).length +
      Object.keys(empDrafts).length
    );
  }, [
    assumptionDrafts,
    orgDraft,
    bmDraft,
    costDraft,
    taxProfileDraft,
    ckDraft,
    csDraft,
    productDrafts,
    channelDrafts,
    outletDrafts,
    gateDrafts,
    kpiDrafts,
    taxRuleDrafts,
    ingDrafts,
    supDrafts,
    loanDrafts,
    shDrafts,
    benchDrafts,
    empDrafts,
  ]);

  const filteredAssumptions = useMemo(() => {
    if (!hub) return [];
    const q = searchQuery.trim().toLowerCase();
    return hub.assumptions.filter((a) => {
      if (selectedModule !== 'ALL' && a.module_code !== selectedModule) return false;
      if (!q) return true;
      return (
        a.param_name.toLowerCase().includes(q) ||
        a.param_key.toLowerCase().includes(q) ||
        a.submodule_name.toLowerCase().includes(q) ||
        a.module_code.toLowerCase().includes(q) ||
        a.responsible_user.toLowerCase().includes(q) ||
        a.source_ref.toLowerCase().includes(q)
      );
    });
  }, [hub, selectedModule, searchQuery]);

  const moduleCounts = useMemo(() => {
    const map: Record<string, number> = {};
    if (!hub) return map;
    for (const a of hub.assumptions) {
      map[a.module_code] = (map[a.module_code] ?? 0) + 1;
    }
    return map;
  }, [hub]);

  const handleBulkSave = async () => {
    if (draftCount === 0) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        org: Object.keys(orgDraft).length > 0 ? orgDraft : undefined,
        assumptions: Object.entries(assumptionDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        businessModel: Object.keys(bmDraft).length > 0 ? bmDraft : undefined,
        costConfig: Object.keys(costDraft).length > 0 ? costDraft : undefined,
        taxProfile: Object.keys(taxProfileDraft).length > 0 ? taxProfileDraft : undefined,
        centralKitchen: Object.keys(ckDraft).length > 0 ? ckDraft : undefined,
        customScenario: Object.keys(csDraft).length > 0 ? csDraft : undefined,
        products: Object.entries(productDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        channels: Object.entries(channelDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        outlets: Object.entries(outletDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        expansionGates: Object.entries(gateDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        kpis: Object.entries(kpiDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        taxRules: Object.entries(taxRuleDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        ingredients: Object.entries(ingDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        suppliers: Object.entries(supDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        loans: Object.entries(loanDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        shareholders: Object.entries(shDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        benchmarks: Object.entries(benchDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
        employees: Object.entries(empDrafts).map(([id, d]) => ({ id: Number(id), ...d })),
      };

      const res = await apiFetch<{ updatedCount: number; kpis: ModelResponse['model']['kpis']; valuation: ModelResponse['model']['valuation'] }>(
        '/api/v1/assumptions-hub/bulk-save',
        { method: 'POST', body: JSON.stringify(payload) }
      );
      setNotice(
        `Saved ${res.updatedCount} assumption update(s). Model recalculated — 36M EBITDA: ${formatIDR(res.kpis.total36MEbitda, true)}, NPV: ${formatIDR(res.valuation.npv, true)} (IRR ${formatPct(res.valuation.irrPct)}).`
      );
      await loadHub();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save assumptions batch');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAssumption = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/assumptions', {
        method: 'POST',
        body: JSON.stringify(newForm),
      });
      setNotice(`Added assumption "${newForm.param_name}" under ${newForm.module_code} (${newForm.submodule_name}).`);
      setShowAddForm(false);
      setNewForm({ ...newForm, param_key: '', param_name: '', param_value: 0, notes: '' });
      await loadHub();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create assumption');
    }
  };

  const handleToggleLock = async () => {
    if (!hub?.org) return;
    setError(null);
    const nextLocked = hub.org.model_locked === 1 ? 0 : 1;
    try {
      await apiFetch('/api/v1/business', {
        method: 'PATCH',
        body: JSON.stringify({ model_locked: nextLocked }),
      });
      setNotice(nextLocked === 1 ? 'Global Model Control Panel locked.' : 'Global Model Control Panel unlocked for editing.');
      await loadHub();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle model lock');
    }
  };

  const handleTogglePeriodLock = async (periodYm: string, currentLocked: number) => {
    setError(null);
    try {
      await apiFetch('/api/v1/accounting/period-locks', {
        method: 'POST',
        body: JSON.stringify({
          period_ym: periodYm,
          is_locked: currentLocked === 1 ? 0 : 1,
          notes: currentLocked === 1 ? 'Unlocked from Assumptions Hub' : 'Locked from Assumptions Hub',
        }),
      });
      setNotice(`Period ${periodYm} ${currentLocked === 1 ? 'unlocked' : 'locked'}.`);
      await loadHub();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update period lock');
    }
  };

  const handleExportJson = () => {
    if (!hub) return;
    const blob = new Blob([JSON.stringify(hub, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nusaqsr-assumptions-hub-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !hub) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
      </div>
    );
  }

  const isLocked = hub.org?.model_locked === 1;
  const activeCatalogMeta = hub.moduleCatalog.find((m) => m.moduleCode === selectedModule);
  const showModuleSection = (code: string) => selectedModule === 'ALL' || selectedModule === code;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 00 · Master Assumptions Input & Driver Control Center"
        title="Central Assumptions Hub (All 14 Modules & Submodules)"
        subtitle="Configure every parametric driver, escalation rate, unit economics assumption, and module control across Modules 01–14 from one unified workspace"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('industry_sim')}
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Industry Template &amp; Sim</span>
            </button>
            <button
              type="button"
              onClick={handleToggleLock}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {isLocked ? <Unlock className="w-3.5 h-3.5 text-amber-600" /> : <Lock className="w-3.5 h-3.5 text-slate-500" />}
              <span>{isLocked ? 'Unlock Model' : 'Lock Model'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((s) => !s)}
              disabled={isLocked}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Assumption</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={handleBulkSave}
              disabled={draftCount === 0 || saving || isLocked}
              className="min-h-[36px] px-4 py-1.5 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Recalculating...' : `Save All Changes (${draftCount})`}</span>
            </button>
          </div>
        }
      />

      {isLocked && (
        <FeedbackBanner
          tone="warning"
          title="Model Locked in Global Control Panel"
          message="Unlock the model before editing global parameters or module assumptions."
        />
      )}
      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Master Assumptions Registry"
          value={hub.assumptions.length}
          subtext={`Across ${hub.moduleCatalog.length} modules & submodules`}
          icon={<SlidersHorizontal className="w-4 h-4" />}
        />
        <StatCard
          label="Unsaved Draft Changes"
          value={draftCount}
          tone={draftCount > 0 ? 'warning' : 'success'}
          subtext={draftCount > 0 ? 'Click Save All Changes to propagate' : 'All modules synchronized'}
        />
        <StatCard
          label="Live 36M EBITDA"
          value={formatIDR(modelData.model.kpis.total36MEbitda, true)}
          subtext={`Margin ${formatPct(modelData.model.kpis.avgEbitdaMarginPct)} · ${modelData.model.kpis.activeOutletCount} outlets`}
          tone="primary"
        />
        <StatCard
          label="DCF Enterprise Value / NPV"
          value={formatIDR(modelData.model.valuation.enterpriseValue, true)}
          subtext={`NPV ${formatIDR(modelData.model.valuation.npv, true)} · IRR ${formatPct(modelData.model.valuation.irrPct)}`}
          tone={modelData.model.valuation.npv >= 0 ? 'success' : 'danger'}
          icon={<Calculator className="w-4 h-4" />}
        />
      </div>

      <WorkflowDiagram
        title="Unified Assumption Propagation Flow (MOD-00 → MOD-14)"
        subtitle="Changes saved in this hub flow deterministically into the 36-month Financial Engine, Tax Banding, DCF Valuation, and Expansion Gates"
        steps={[
          {
            id: 'ah-1',
            stepNumber: '01 · GLOBAL & STRATEGY',
            title: 'Horizon, Model & Market',
            subtitle: 'MOD-00 Control · MOD-01 KPIs · MOD-02 TAM/SAM & Benchmarks',
            metric: `${hub.org?.forecast_months ?? 36}M · ${hub.org?.calculation_version ?? 'IMPROVED'}`,
            tone: 'primary',
          },
          {
            id: 'ah-2',
            stepNumber: '02 · COMMERCIAL & OPS',
            title: 'Revenue, SKU & Outlets',
            subtitle: 'MOD-03 Pricing & Mix · MOD-04 Store Cap & Payroll · MOD-05 BOM',
            metric: `${hub.modules.outlets.length} Outlets · ${hub.modules.products.length} SKUs`,
            tone: 'neutral',
          },
          {
            id: 'ah-3',
            stepNumber: '03 · COST, TAX & CAPITAL',
            title: 'COGS, NWC, Debt & Tax',
            subtitle: 'MOD-06 Cost Split · MOD-08 DSO/DIO/DPO · MOD-09/10 CapEx & Tax',
            metric: `WACC ${formatPct(modelData.model.valuation.waccPct)}`,
            tone: 'warning',
          },
          {
            id: 'ah-4',
            stepNumber: '04 · DCF, EXPANSION & RISK',
            title: 'Valuation, Gates & Risk',
            subtitle: 'MOD-11 DCF · MOD-12 CK & Gates · MOD-13 Custom · MOD-14 BI',
            metric: formatIDR(modelData.model.valuation.npv, true),
            metricNote: 'Net Present Value',
            tone: 'success',
          },
        ]}
      />

      {/* Add New Custom Module Assumption Drawer */}
      {showAddForm && (
        <SectionCard title="Register New Parametric Assumption for Any Module / Submodule">
          <form onSubmit={handleCreateAssumption} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label htmlFor="new-mod" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Target Module</label>
              <select
                id="new-mod"
                value={newForm.module_code}
                onChange={(e) => {
                  const mod = hub.moduleCatalog.find((m) => m.moduleCode === e.target.value);
                  setNewForm({
                    ...newForm,
                    module_code: e.target.value,
                    submodule_name: mod?.submodules[0] ?? 'General',
                  });
                }}
                className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                {hub.moduleCatalog.map((m) => (
                  <option key={m.moduleCode} value={m.moduleCode}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-sub" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Target Submodule</label>
              <input
                id="new-sub"
                type="text"
                required
                value={newForm.submodule_name}
                onChange={(e) => setNewForm({ ...newForm, submodule_name: e.target.value })}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="new-key" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Parameter Key (unique)</label>
              <input
                id="new-key"
                type="text"
                required
                placeholder="e.g. delivery_promo_rebate_pct"
                value={newForm.param_key}
                onChange={(e) => setNewForm({ ...newForm, param_key: e.target.value })}
                className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="new-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Assumption Label</label>
              <input
                id="new-name"
                type="text"
                required
                placeholder="e.g. Direct Delivery Promo Rebate"
                value={newForm.param_name}
                onChange={(e) => setNewForm({ ...newForm, param_name: e.target.value })}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="new-val" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Numeric Value</label>
              <input
                id="new-val"
                type="number"
                step="any"
                required
                value={newForm.param_value}
                onChange={(e) => setNewForm({ ...newForm, param_value: Number(e.target.value) })}
                className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="new-unit" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Unit & Source Ref</label>
              <div className="flex gap-2">
                <input
                  id="new-unit"
                  type="text"
                  value={newForm.unit}
                  onChange={(e) => setNewForm({ ...newForm, unit: e.target.value })}
                  className="w-24 min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
                <input
                  type="text"
                  aria-label="Source Reference"
                  placeholder="Source ref"
                  value={newForm.source_ref}
                  onChange={(e) => setNewForm({ ...newForm, source_ref: e.target.value })}
                  className="flex-1 min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="md:col-span-3 flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowAddForm(false)} className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 rounded bg-blue-700 hover:bg-blue-800 text-white font-medium">
                Save New Assumption
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Main Split Workspace: Left Module Rail + Right Assumptions Matrix & Submodule Editors */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Module Selector (3 cols) */}
        <aside className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
          <div className="px-2 py-1 text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-between">
            <span>Modules & Submodules</span>
            <span className="font-mono text-[11px] text-slate-500">{hub.moduleCatalog.length}</span>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedModule('ALL')}
              className={`w-full text-left px-2.5 py-2 rounded-md text-xs font-medium flex items-center justify-between transition-colors ${
                selectedModule === 'ALL'
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>All Modules (00–14)</span>
              <span className="font-mono text-[11px] opacity-80">{hub.assumptions.length}</span>
            </button>
            {hub.moduleCatalog.map((m) => {
              const active = selectedModule === m.moduleCode;
              const cnt = moduleCounts[m.moduleCode] ?? 0;
              return (
                <button
                  key={m.moduleCode}
                  type="button"
                  onClick={() => setSelectedModule(m.moduleCode)}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-blue-700 text-white font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{m.title}</span>
                  <span className="font-mono text-[11px] shrink-0 opacity-80">{cnt}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Workspace (9 cols) */}
        <div className="lg:col-span-9 space-y-5 min-w-0">
          {/* Search + Active Module Submodule Overview + Batch Save Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assumption key, submodule, owner, or source..."
                  aria-label="Search assumptions"
                  className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {draftCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAllDrafts}
                    className="min-h-[34px] px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Discard ({draftCount})</span>
                  </button>
                )}
                {activeCatalogMeta && (
                  <button
                    type="button"
                    onClick={() => onNavigate(activeCatalogMeta.navId)}
                    className="min-h-[34px] px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Open Full Module View</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {activeCatalogMeta && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white mr-2">Covered Submodules:</span>
                <span>{activeCatalogMeta.submodules.join(' · ')}</span>
              </div>
            )}
          </div>

          {/* 1. Master Parametric Assumptions Table */}
          <SectionCard
            title={`Parametric Model Assumptions (${filteredAssumptions.length})`}
            subtitle="Edit numeric values, verification status, effective periods, or sources across all modules — changes recalculate the entire 36-month engine on save"
          >
            {filteredAssumptions.length === 0 ? (
              <EmptyState
                compact
                title="No Parametric Assumptions Match Filter"
                description="Add a new assumption for this module or clear the search filter."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 pr-3 text-left">Module / Submodule</th>
                      <th scope="col" className="py-2 pr-3 text-left">Assumption Parameter</th>
                      <th scope="col" className="py-2 px-2 text-right">Value</th>
                      <th scope="col" className="py-2 px-2 text-left">Unit</th>
                      <th scope="col" className="py-2 px-2 text-left">Period / Owner</th>
                      <th scope="col" className="py-2 px-2 text-left">Source & Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAssumptions.map((a) => {
                      const d = assumptionDrafts[a.id];
                      const currentVal = d?.param_value ?? a.param_value;
                      const currentStatus = d?.verification_status ?? a.verification_status;
                      const currentPeriod = d?.effective_period ?? a.effective_period;
                      const currentSource = d?.source_ref ?? a.source_ref;
                      const isDirty = Boolean(d);
                      return (
                        <tr
                          key={a.id}
                          className={isDirty ? 'bg-amber-50/60 dark:bg-amber-950/20' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'}
                        >
                          <td className="py-2 pr-3 align-top">
                            <div className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                              {a.module_code}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[175px]">
                              {a.submodule_name}
                            </div>
                          </td>
                          <td className="py-2 pr-3 align-top">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {a.param_name}
                              {isDirty && <span className="ml-2 text-[10px] font-semibold text-amber-700 dark:text-amber-400">Modified</span>}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {a.param_key} · {a.source_classification} · v{a.version_number}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right align-top">
                            <input
                              type="number"
                              step="any"
                              disabled={isLocked}
                              aria-label={`${a.param_name} value`}
                              value={currentVal}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setAssumptionDrafts((prev) => ({
                                  ...prev,
                                  [a.id]: { ...prev[a.id], param_value: val },
                                }));
                              }}
                              className="w-28 px-2 py-1 text-right font-mono tabular-nums border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 disabled:opacity-60"
                            />
                          </td>
                          <td className="py-2 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap align-top">
                            {a.unit}
                          </td>
                          <td className="py-2 px-2 align-top">
                            <input
                              type="text"
                              disabled={isLocked}
                              aria-label={`${a.param_name} period`}
                              value={currentPeriod}
                              onChange={(e) =>
                                setAssumptionDrafts((prev) => ({
                                  ...prev,
                                  [a.id]: { ...prev[a.id], effective_period: e.target.value },
                                }))
                              }
                              className="w-20 px-1.5 py-0.5 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                            />
                            <div className="text-[10px] text-slate-500 mt-0.5">{a.responsible_user}</div>
                          </td>
                          <td className="py-2 px-2 align-top">
                            <div className="flex items-center gap-1.5">
                              <select
                                disabled={isLocked}
                                aria-label={`${a.param_name} verification`}
                                value={currentStatus}
                                onChange={(e) =>
                                  setAssumptionDrafts((prev) => ({
                                    ...prev,
                                    [a.id]: { ...prev[a.id], verification_status: e.target.value },
                                  }))
                                }
                                className="px-1.5 py-0.5 text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                              >
                                <option value="VERIFIED">VERIFIED</option>
                                <option value="ESTIMATED">ESTIMATED</option>
                                <option value="PENDING">PENDING</option>
                              </select>
                              <input
                                type="text"
                                disabled={isLocked}
                                aria-label={`${a.param_name} source reference`}
                                value={currentSource}
                                onChange={(e) =>
                                  setAssumptionDrafts((prev) => ({
                                    ...prev,
                                    [a.id]: { ...prev[a.id], source_ref: e.target.value },
                                  }))
                                }
                                className="w-28 px-1.5 py-0.5 text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {/* MODULE 00: GLOBAL CONTROL PANEL */}
          {showModuleSection('MOD-00') && hub.org && (
            <SectionCard title="MOD-00 · Global Model Horizon, Scenario & Version Control" subtitle="Controls forecast timeframe, active version, currency, and model lock">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Organization Name</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={String(orgDraft.name ?? hub.org.name)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, name: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Legal Entity</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={String(orgDraft.legal_entity ?? hub.org.legal_entity)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, legal_entity: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Forecast Start Date</label>
                  <input
                    type="date"
                    disabled={isLocked}
                    value={String(orgDraft.forecast_start_date ?? hub.org.forecast_start_date)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, forecast_start_date: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Forecast Horizon (12–60 Months)</label>
                  <input
                    type="number"
                    min={12}
                    max={60}
                    disabled={isLocked}
                    value={Number(orgDraft.forecast_months ?? hub.org.forecast_months)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, forecast_months: Number(e.target.value) })}
                    className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Default Calculation Version</label>
                  <select
                    disabled={isLocked}
                    value={String(orgDraft.calculation_version ?? hub.org.calculation_version)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, calculation_version: e.target.value })}
                    className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="ORIGINAL">ORIGINAL (vA)</option>
                    <option value="IMPROVED">IMPROVED (vB)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Default Scenario</label>
                  <select
                    disabled={isLocked}
                    value={String(orgDraft.active_scenario ?? hub.org.active_scenario)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, active_scenario: e.target.value })}
                    className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="BASE">BASE</option>
                    <option value="UPSIDE">UPSIDE</option>
                    <option value="DOWNSIDE">DOWNSIDE</option>
                    <option value="STRESS">STRESS</option>
                    <option value="CUSTOM">CUSTOM</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Reporting Mode</label>
                  <select
                    disabled={isLocked}
                    value={String(orgDraft.reporting_mode ?? hub.org.reporting_mode ?? 'FORECAST')}
                    onChange={(e) => setOrgDraft({ ...orgDraft, reporting_mode: e.target.value })}
                    className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="FORECAST">FORECAST</option>
                    <option value="BUDGET">BUDGET</option>
                    <option value="ACTUAL">ACTUAL</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Currency</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={String(orgDraft.currency ?? hub.org.currency)}
                    onChange={(e) => setOrgDraft({ ...orgDraft, currency: e.target.value })}
                    className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            </SectionCard>
          )}

          {/* MODULE 01: STRATEGY & KPI THRESHOLDS */}
          {showModuleSection('MOD-01') && (
            <SectionCard title="MOD-01 · Business Model Designer & KPI Thresholds" subtitle="Submodules 1.2 Business Model Designer & 1.7 KPI Library">
              <div className="space-y-4">
                {hub.modules.businessModel && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Pricing Philosophy</label>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={String(bmDraft.pricing_philosophy ?? hub.modules.businessModel.pricing_philosophy)}
                        onChange={(e) => setBmDraft({ ...bmDraft, pricing_philosophy: e.target.value })}
                        className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Operating Archetype</label>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={String(bmDraft.operating_archetype ?? hub.modules.businessModel.operating_archetype)}
                        onChange={(e) => setBmDraft({ ...bmDraft, operating_archetype: e.target.value })}
                        className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Target Consolidated EBITDA (%)</label>
                      <input
                        type="number"
                        step="0.5"
                        disabled={isLocked}
                        value={Number(bmDraft.target_ebitda_margin_pct ?? hub.modules.businessModel.target_ebitda_margin_pct)}
                        onChange={(e) => setBmDraft({ ...bmDraft, target_ebitda_margin_pct: Number(e.target.value) })}
                        className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                )}

                {hub.modules.kpis.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">KPI</th>
                          <th className="py-1.5 text-right">Target</th>
                          <th className="py-1.5 text-right">Warning</th>
                          <th className="py-1.5 text-right">Critical</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.kpis.map((k) => {
                          const d = kpiDrafts[k.id] ?? {};
                          return (
                            <tr key={k.id}>
                              <td className="py-1.5 font-medium">
                                <span className="font-mono text-slate-400 mr-1.5">{k.kpi_code}</span>
                                {k.kpi_name} ({k.unit})
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="any" disabled={isLocked} value={d.target_value ?? k.target_value} onChange={(e) => setKpiDrafts((p) => ({ ...p, [k.id]: { ...p[k.id], target_value: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="any" disabled={isLocked} value={d.warning_threshold ?? k.warning_threshold} onChange={(e) => setKpiDrafts((p) => ({ ...p, [k.id]: { ...p[k.id], warning_threshold: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="any" disabled={isLocked} value={d.critical_threshold ?? k.critical_threshold} onChange={(e) => setKpiDrafts((p) => ({ ...p, [k.id]: { ...p[k.id], critical_threshold: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 02: BENCHMARKS & MARKET */}
          {showModuleSection('MOD-02') && hub.modules.benchmarks.length > 0 && (
            <SectionCard title="MOD-02 · Industry, Competitor & Historical Benchmarks" subtitle="Submodules 2C Benchmark Management & 2A/2B Market Feasibility">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-1.5 text-left">Benchmark Metric</th>
                      <th className="py-1.5 text-right">Industry</th>
                      <th className="py-1.5 text-right">Market</th>
                      <th className="py-1.5 text-right">Historical</th>
                      <th className="py-1.5 text-right">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {hub.modules.benchmarks.map((b) => {
                      const d = benchDrafts[b.id] ?? {};
                      return (
                        <tr key={b.id}>
                          <td className="py-1.5 font-medium">{b.metric_name} ({b.unit})</td>
                          <td className="py-1.5 text-right">
                            <input type="number" step="0.1" disabled={isLocked} value={d.industry_benchmark ?? b.industry_benchmark} onChange={(e) => setBenchDrafts((p) => ({ ...p, [b.id]: { ...p[b.id], industry_benchmark: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                          </td>
                          <td className="py-1.5 text-right">
                            <input type="number" step="0.1" disabled={isLocked} value={d.market_benchmark ?? b.market_benchmark} onChange={(e) => setBenchDrafts((p) => ({ ...p, [b.id]: { ...p[b.id], market_benchmark: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                          </td>
                          <td className="py-1.5 text-right">
                            <input type="number" step="0.1" disabled={isLocked} value={d.historical_benchmark ?? b.historical_benchmark} onChange={(e) => setBenchDrafts((p) => ({ ...p, [b.id]: { ...p[b.id], historical_benchmark: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                          </td>
                          <td className="py-1.5 text-right">
                            <input type="number" step="0.1" disabled={isLocked} value={d.target_value ?? b.target_value} onChange={(e) => setBenchDrafts((p) => ({ ...p, [b.id]: { ...p[b.id], target_value: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {/* MODULE 03: COMMERCIAL — SKU PRICING & CHANNELS */}
          {showModuleSection('MOD-03') && (hub.modules.products.length > 0 || hub.modules.channels.length > 0) && (
            <SectionCard title="MOD-03 · Product Pricing, Sales Mix & Channel Commissions" subtitle="Submodules 3.5 SKU Pricing, 3.7 Menu Engineering & 3.12 Channel Revenue Allocation">
              <div className="space-y-4">
                {hub.modules.products.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">SKU & Menu Item</th>
                          <th className="py-1.5 text-right">Selling Price (IDR)</th>
                          <th className="py-1.5 text-right">Sales Mix (%)</th>
                          <th className="py-1.5 text-right">Packaging (IDR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.products.map((pr) => {
                          const d = productDrafts[pr.id] ?? {};
                          return (
                            <tr key={pr.id}>
                              <td className="py-1.5 font-medium">
                                <span className="font-mono text-slate-400 mr-1.5">{pr.sku}</span>
                                {pr.name}
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="500" disabled={isLocked} value={d.selling_price_idr ?? pr.selling_price_idr} onChange={(e) => setProductDrafts((p) => ({ ...p, [pr.id]: { ...p[pr.id], selling_price_idr: Number(e.target.value) } }))} className="w-24 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.5" disabled={isLocked} value={d.product_mix_pct ?? pr.product_mix_pct} onChange={(e) => setProductDrafts((p) => ({ ...p, [pr.id]: { ...p[pr.id], product_mix_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="100" disabled={isLocked} value={d.packaging_cost_idr ?? pr.packaging_cost_idr} onChange={(e) => setProductDrafts((p) => ({ ...p, [pr.id]: { ...p[pr.id], packaging_cost_idr: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {hub.modules.channels.length > 0 && (
                  <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Sales Channel</th>
                          <th className="py-1.5 text-right">Mix %</th>
                          <th className="py-1.5 text-right">Commission %</th>
                          <th className="py-1.5 text-right">MDR Fee %</th>
                          <th className="py-1.5 text-right">Delivery / Tx (IDR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.channels.map((ch) => {
                          const d = channelDrafts[ch.id] ?? {};
                          return (
                            <tr key={ch.id}>
                              <td className="py-1.5 font-medium">{ch.name}</td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.5" disabled={isLocked} value={d.mix_pct ?? ch.mix_pct} onChange={(e) => setChannelDrafts((p) => ({ ...p, [ch.id]: { ...p[ch.id], mix_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.5" disabled={isLocked} value={d.commission_pct ?? ch.commission_pct} onChange={(e) => setChannelDrafts((p) => ({ ...p, [ch.id]: { ...p[ch.id], commission_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.1" disabled={isLocked} value={d.payment_fee_pct ?? ch.payment_fee_pct} onChange={(e) => setChannelDrafts((p) => ({ ...p, [ch.id]: { ...p[ch.id], payment_fee_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="500" disabled={isLocked} value={d.delivery_fee_idr ?? ch.delivery_fee_idr} onChange={(e) => setChannelDrafts((p) => ({ ...p, [ch.id]: { ...p[ch.id], delivery_fee_idr: Number(e.target.value) } }))} className="w-24 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 04: OUTLETS & WORKFORCE */}
          {showModuleSection('MOD-04') && hub.modules.outlets.length > 0 && (
            <SectionCard title="MOD-04 · Outlet Throughput, Rent, CapEx & Workforce Assumptions" subtitle="Submodules 4A Outlet Economics & Ramp-Up + 4D Employee Salaries & BPJS Load">
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-1.5 text-left">Outlet</th>
                        <th className="py-1.5 text-right">Open M#</th>
                        <th className="py-1.5 text-right">Mature Tx/d</th>
                        <th className="py-1.5 text-right">Base AOV</th>
                        <th className="py-1.5 text-right">Kitchen/hr</th>
                        <th className="py-1.5 text-right">Monthly Rent</th>
                        <th className="py-1.5 text-right">Initial CapEx</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {hub.modules.outlets.map((o) => {
                        const d = outletDrafts[o.id] ?? {};
                        return (
                          <tr key={o.id}>
                            <td className="py-1.5 font-medium whitespace-nowrap">
                              <span className="font-mono text-slate-400 mr-1.5">{o.code}</span>
                              {o.name}
                            </td>
                            <td className="py-1.5 text-right">
                              <input type="number" min={1} max={36} disabled={isLocked} value={Number(d.opening_month ?? o.opening_month)} onChange={(e) => setOutletDrafts((p) => ({ ...p, [o.id]: { ...p[o.id], opening_month: Number(e.target.value) } }))} className="w-14 px-1 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                            </td>
                            <td className="py-1.5 text-right">
                              <input type="number" step="5" disabled={isLocked} value={Number(d.mature_daily_tx ?? o.mature_daily_tx)} onChange={(e) => setOutletDrafts((p) => ({ ...p, [o.id]: { ...p[o.id], mature_daily_tx: Number(e.target.value) } }))} className="w-16 px-1 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                            </td>
                            <td className="py-1.5 text-right">
                              <input type="number" step="500" disabled={isLocked} value={Number(d.base_aov_idr ?? o.base_aov_idr)} onChange={(e) => setOutletDrafts((p) => ({ ...p, [o.id]: { ...p[o.id], base_aov_idr: Number(e.target.value) } }))} className="w-20 px-1 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                            </td>
                            <td className="py-1.5 text-right">
                              <input type="number" step="1" disabled={isLocked} value={Number(d.kitchen_capacity_hourly ?? o.kitchen_capacity_hourly)} onChange={(e) => setOutletDrafts((p) => ({ ...p, [o.id]: { ...p[o.id], kitchen_capacity_hourly: Number(e.target.value) } }))} className="w-14 px-1 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                            </td>
                            <td className="py-1.5 text-right">
                              <input type="number" step="500000" disabled={isLocked} value={Number(d.monthly_rent_idr ?? o.monthly_rent_idr)} onChange={(e) => setOutletDrafts((p) => ({ ...p, [o.id]: { ...p[o.id], monthly_rent_idr: Number(e.target.value) } }))} className="w-24 px-1 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                            </td>
                            <td className="py-1.5 text-right">
                              <input type="number" step="5000000" disabled={isLocked} value={Number(d.initial_capex_idr ?? o.initial_capex_idr)} onChange={(e) => setOutletDrafts((p) => ({ ...p, [o.id]: { ...p[o.id], initial_capex_idr: Number(e.target.value) } }))} className="w-28 px-1 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {selectedModule === 'MOD-04' && hub.modules.employees.length > 0 && (
                  <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800 max-h-60">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Staff Member & Role</th>
                          <th className="py-1.5 text-right">Base Salary (IDR)</th>
                          <th className="py-1.5 text-right">BPJS & Load (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.employees.slice(0, 15).map((emp) => {
                          const d = empDrafts[emp.id] ?? {};
                          return (
                            <tr key={emp.id}>
                              <td className="py-1.5 font-medium">
                                <span className="font-mono text-slate-400 mr-1.5">{emp.code}</span>
                                {emp.name} · {emp.role_title}
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="100000" disabled={isLocked} value={d.base_salary_idr ?? emp.base_salary_idr} onChange={(e) => setEmpDrafts((p) => ({ ...p, [emp.id]: { ...p[emp.id], base_salary_idr: Number(e.target.value) } }))} className="w-28 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.1" disabled={isLocked} value={d.employer_load_pct ?? emp.employer_load_pct} onChange={(e) => setEmpDrafts((p) => ({ ...p, [emp.id]: { ...p[emp.id], employer_load_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 05: INVENTORY & PROCUREMENT */}
          {showModuleSection('MOD-05') && (hub.modules.ingredients.length > 0 || hub.modules.suppliers.length > 0) && (
            <SectionCard title="MOD-05 · Raw Ingredient Costs, Safety Stock & Supplier Terms" subtitle="Submodules 5.1 Ingredients, 5.5 Safety Stock & 5.7 Supplier Lead Times">
              <div className="space-y-4">
                {hub.modules.ingredients.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Ingredient</th>
                          <th className="py-1.5 text-right">Unit Cost (IDR)</th>
                          <th className="py-1.5 text-right">Reorder Pt</th>
                          <th className="py-1.5 text-right">Safety Stock</th>
                          <th className="py-1.5 text-right">Waste %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.ingredients.map((ing) => {
                          const d = ingDrafts[ing.id] ?? {};
                          return (
                            <tr key={ing.id}>
                              <td className="py-1.5 font-medium">{ing.name} ({ing.unit})</td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="500" disabled={isLocked} value={d.unit_cost_idr ?? ing.unit_cost_idr} onChange={(e) => setIngDrafts((p) => ({ ...p, [ing.id]: { ...p[ing.id], unit_cost_idr: Number(e.target.value) } }))} className="w-24 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="5" disabled={isLocked} value={d.reorder_point ?? ing.reorder_point} onChange={(e) => setIngDrafts((p) => ({ ...p, [ing.id]: { ...p[ing.id], reorder_point: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="5" disabled={isLocked} value={d.safety_stock ?? ing.safety_stock} onChange={(e) => setIngDrafts((p) => ({ ...p, [ing.id]: { ...p[ing.id], safety_stock: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.1" disabled={isLocked} value={d.waste_rate_pct ?? ing.waste_rate_pct} onChange={(e) => setIngDrafts((p) => ({ ...p, [ing.id]: { ...p[ing.id], waste_rate_pct: Number(e.target.value) } }))} className="w-16 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {hub.modules.suppliers.length > 0 && (
                  <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Supplier</th>
                          <th className="py-1.5 text-right">Lead Time (Days)</th>
                          <th className="py-1.5 text-right">Payment Terms (Days)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.suppliers.map((sup) => {
                          const d = supDrafts[sup.id] ?? {};
                          return (
                            <tr key={sup.id}>
                              <td className="py-1.5 font-medium">{sup.name}</td>
                              <td className="py-1.5 text-right">
                                <input type="number" min={1} disabled={isLocked} value={d.lead_time_days ?? sup.lead_time_days} onChange={(e) => setSupDrafts((p) => ({ ...p, [sup.id]: { ...p[sup.id], lead_time_days: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" min={0} disabled={isLocked} value={d.payment_terms_days ?? sup.payment_terms_days} onChange={(e) => setSupDrafts((p) => ({ ...p, [sup.id]: { ...p[sup.id], payment_terms_days: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 06: COST & MARGIN ENGINE */}
          {showModuleSection('MOD-06') && hub.modules.costConfig && (
            <SectionCard title="MOD-06 · Fixed vs Variable Opex Structure & Maintenance Caps" subtitle="Submodule 6.3–6.5 Operating Expense Engine Configuration">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Variable Labor (%)</label>
                  <input type="number" step="1" disabled={isLocked} value={Number(costDraft.variable_labor_share_pct ?? hub.modules.costConfig.variable_labor_share_pct)} onChange={(e) => setCostDraft({ ...costDraft, variable_labor_share_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Variable Utilities (%)</label>
                  <input type="number" step="1" disabled={isLocked} value={Number(costDraft.variable_util_share_pct ?? hub.modules.costConfig.variable_util_share_pct)} onChange={(e) => setCostDraft({ ...costDraft, variable_util_share_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Variable Marketing (%)</label>
                  <input type="number" step="0.5" disabled={isLocked} value={Number(costDraft.marketing_variable_pct ?? hub.modules.costConfig.marketing_variable_pct)} onChange={(e) => setCostDraft({ ...costDraft, marketing_variable_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Default Maint / Store (IDR)</label>
                  <input type="number" step="100000" disabled={isLocked} value={Number(costDraft.maintenance_monthly_per_outlet_idr ?? hub.modules.costConfig.maintenance_monthly_per_outlet_idr)} onChange={(e) => setCostDraft({ ...costDraft, maintenance_monthly_per_outlet_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Promo Discount Cap (%)</label>
                  <input type="number" step="0.5" disabled={isLocked} value={Number(costDraft.promo_discount_cap_pct ?? hub.modules.costConfig.promo_discount_cap_pct)} onChange={(e) => setCostDraft({ ...costDraft, promo_discount_cap_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
              </div>
            </SectionCard>
          )}

          {/* MODULE 07: ACCOUNTING PERIOD LOCKS */}
          {showModuleSection('MOD-07') && hub.modules.periodLocks.length > 0 && (
            <SectionCard title="MOD-07 · Accounting Period Lock Controls" subtitle="Submodule 7D General Ledger Period Close & Posting Guard">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-1.5 text-left">Period (YYYY-MM)</th>
                      <th className="py-1.5 text-left">Status</th>
                      <th className="py-1.5 text-left">Notes</th>
                      <th className="py-1.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {hub.modules.periodLocks.map((pl) => (
                      <tr key={pl.id}>
                        <td className="py-1.5 font-mono font-semibold">{pl.period_ym}</td>
                        <td className="py-1.5 font-medium">
                          {pl.is_locked === 1 ? (
                            <span className="text-amber-700 dark:text-amber-400">LOCKED</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">OPEN</span>
                          )}
                        </td>
                        <td className="py-1.5 text-slate-500">{pl.notes}</td>
                        <td className="py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleTogglePeriodLock(pl.period_ym, pl.is_locked)}
                            className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                          >
                            {pl.is_locked === 1 ? 'Unlock Period' : 'Lock Period'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {/* MODULE 08: FINANCIAL STATEMENTS & WORKING CAPITAL */}
          {showModuleSection('MOD-08') && (
            <SectionCard title="MOD-08 · Working Capital Cycle & Budget Targets Summary" subtitle="Submodules 8.4 Working Capital (DSO/DIO/DPO) & 8.5 Budget Variance Baselines">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">M36 Accounts Receivable (DSO)</div>
                  <div className="font-mono font-bold text-sm mt-1">
                    {formatIDR(modelData.model.months[modelData.model.months.length - 1]?.ar ?? 0, true)}
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">M36 Inventory Balance (DIO)</div>
                  <div className="font-mono font-bold text-sm mt-1">
                    {formatIDR(modelData.model.months[modelData.model.months.length - 1]?.inventory ?? 0, true)}
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">M36 Accounts Payable (DPO)</div>
                  <div className="font-mono font-bold text-sm mt-1">
                    {formatIDR(modelData.model.months[modelData.model.months.length - 1]?.ap ?? 0, true)}
                  </div>
                </div>
              </div>
            </SectionCard>
          )}

          {/* MODULE 09: DEBT & EQUITY CAPITALIZATION */}
          {showModuleSection('MOD-09') && (hub.modules.loans.length > 0 || hub.modules.shareholders.length > 0) && (
            <SectionCard title="MOD-09 · Debt Facilities & Shareholder Capital Assumptions" subtitle="Submodules 9.3 Term Debt Schedules & 9.4 Ownership & Dividend Policy">
              <div className="space-y-4">
                {hub.modules.loans.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Loan Facility</th>
                          <th className="py-1.5 text-right">Principal (IDR)</th>
                          <th className="py-1.5 text-right">Rate (% p.a.)</th>
                          <th className="py-1.5 text-right">Tenor (M)</th>
                          <th className="py-1.5 text-right">Start M#</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.loans.map((ln) => {
                          const d = loanDrafts[ln.id] ?? {};
                          return (
                            <tr key={ln.id}>
                              <td className="py-1.5 font-medium">{ln.loan_code} · {ln.lender}</td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="10000000" disabled={isLocked} value={d.principal_idr ?? ln.principal_idr} onChange={(e) => setLoanDrafts((p) => ({ ...p, [ln.id]: { ...p[ln.id], principal_idr: Number(e.target.value) } }))} className="w-28 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.25" disabled={isLocked} value={d.annual_interest_rate_pct ?? ln.annual_interest_rate_pct} onChange={(e) => setLoanDrafts((p) => ({ ...p, [ln.id]: { ...p[ln.id], annual_interest_rate_pct: Number(e.target.value) } }))} className="w-16 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" min={6} disabled={isLocked} value={d.tenor_months ?? ln.tenor_months} onChange={(e) => setLoanDrafts((p) => ({ ...p, [ln.id]: { ...p[ln.id], tenor_months: Number(e.target.value) } }))} className="w-16 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" min={1} max={36} disabled={isLocked} value={d.start_month ?? ln.start_month} onChange={(e) => setLoanDrafts((p) => ({ ...p, [ln.id]: { ...p[ln.id], start_month: Number(e.target.value) } }))} className="w-14 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {hub.modules.shareholders.length > 0 && (
                  <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Shareholder</th>
                          <th className="py-1.5 text-right">Ownership (%)</th>
                          <th className="py-1.5 text-right">Paid-In Capital (IDR)</th>
                          <th className="py-1.5 text-right">Dividend Policy (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.shareholders.map((sh) => {
                          const d = shDrafts[sh.id] ?? {};
                          return (
                            <tr key={sh.id}>
                              <td className="py-1.5 font-medium">{sh.shareholder_name}</td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.5" disabled={isLocked} value={d.ownership_pct ?? sh.ownership_pct} onChange={(e) => setShDrafts((p) => ({ ...p, [sh.id]: { ...p[sh.id], ownership_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="10000000" disabled={isLocked} value={d.paid_in_capital_idr ?? sh.paid_in_capital_idr} onChange={(e) => setShDrafts((p) => ({ ...p, [sh.id]: { ...p[sh.id], paid_in_capital_idr: Number(e.target.value) } }))} className="w-32 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="1" disabled={isLocked} value={d.dividend_policy_pct ?? sh.dividend_policy_pct} onChange={(e) => setShDrafts((p) => ({ ...p, [sh.id]: { ...p[sh.id], dividend_policy_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 10: TAX PROFILE & RULES */}
          {showModuleSection('MOD-10') && (
            <SectionCard title="MOD-10 · Taxpayer Profile, UMKM Threshold & Tax Rates" subtitle="Submodules 10.1 Taxpayer Profile & 10.2–10.5 Indonesian Tax Rules">
              <div className="space-y-4">
                {hub.modules.taxProfile && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">NPWP</label>
                      <input type="text" disabled={isLocked} value={String(taxProfileDraft.npwp ?? hub.modules.taxProfile.npwp)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, npwp: e.target.value })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">PKP Status</label>
                      <select disabled={isLocked} value={String(taxProfileDraft.pkp_status ?? hub.modules.taxProfile.pkp_status)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, pkp_status: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                        <option value="NON_PKP_PBJT_OBJECT">NON_PKP_PBJT_OBJECT</option>
                        <option value="PKP_MIXED_B2B">PKP_MIXED_B2B</option>
                        <option value="NON_PKP_UMKM">NON_PKP_UMKM</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Active Tax Regime</label>
                      <select disabled={isLocked} value={String(taxProfileDraft.active_tax_regime ?? hub.modules.taxProfile.active_tax_regime)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, active_tax_regime: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                        <option value="AUTO_UMKM_TO_PASAL_31E">AUTO_UMKM_TO_PASAL_31E</option>
                        <option value="PASAL_17_STANDARD_22PCT">PASAL_17_STANDARD_22PCT</option>
                        <option value="PPH_FINAL_UMKM_05PCT">PPH_FINAL_UMKM_05PCT</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">UMKM Turnover Cap (IDR)</label>
                      <input type="number" step="100000000" disabled={isLocked} value={Number(taxProfileDraft.turnover_threshold_idr ?? hub.modules.taxProfile.turnover_threshold_idr)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, turnover_threshold_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                  </div>
                )}

                {hub.modules.taxRules.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Tax Rule</th>
                          <th className="py-1.5 text-right">Rate (%)</th>
                          <th className="py-1.5 text-left pl-3">Applicability Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.taxRules.map((tr) => {
                          const d = taxRuleDrafts[tr.id] ?? {};
                          return (
                            <tr key={tr.id}>
                              <td className="py-1.5 font-medium">{tr.tax_code} · {tr.tax_name}</td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="0.1" disabled={isLocked} value={d.rate_pct ?? tr.rate_pct} onChange={(e) => setTaxRuleDrafts((p) => ({ ...p, [tr.id]: { ...p[tr.id], rate_pct: Number(e.target.value) } }))} className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 pl-3">
                                <select disabled={isLocked} value={d.applicability_status ?? tr.applicability_status} onChange={(e) => setTaxRuleDrafts((p) => ({ ...p, [tr.id]: { ...p[tr.id], applicability_status: e.target.value } }))} className="px-2 py-0.5 text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                                  <option value="VERIFIED_APPLICABLE">VERIFIED_APPLICABLE</option>
                                  <option value="REVIEW_REQUIRED">REVIEW_REQUIRED</option>
                                  <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
                                  <option value="EXEMPT">EXEMPT</option>
                                </select>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 11: WACC & DCF VALUATION */}
          {showModuleSection('MOD-11') && (
            <SectionCard title="MOD-11 · Live WACC & DCF Valuation Output Preview" subtitle="Submodules 11.1–11.4 CAPM Cost of Equity, WACC & Terminal Value (edit Rf, ERP, Beta, Debt Weight in Parametric Grid above)">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">Cost of Equity (CAPM)</div>
                  <div className="font-mono font-bold text-sm mt-1">{formatPct(modelData.model.valuation.costOfEquityPct)}</div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">Blended WACC</div>
                  <div className="font-mono font-bold text-sm mt-1 text-blue-700 dark:text-blue-400">{formatPct(modelData.model.valuation.waccPct)}</div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">Enterprise Value</div>
                  <div className="font-mono font-bold text-sm mt-1">{formatIDR(modelData.model.valuation.enterpriseValue, true)}</div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                  <div className="text-slate-500">Payback / ROIC</div>
                  <div className="font-mono font-bold text-sm mt-1">{modelData.model.valuation.paybackMonths}M · {formatPct(modelData.model.valuation.roicPct)}</div>
                </div>
              </div>
            </SectionCard>
          )}

          {/* MODULE 12: EXPANSION & CENTRAL KITCHEN */}
          {showModuleSection('MOD-12') && (
            <SectionCard title="MOD-12 · Central Kitchen Economics & Expansion Gates" subtitle="Submodules 12.2 Central Kitchen Configurator & 12.4 Expansion Approval Gates">
              <div className="space-y-4">
                {hub.modules.centralKitchen && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Central Kitchen Active</label>
                      <select disabled={isLocked} value={Number(ckDraft.active ?? hub.modules.centralKitchen.active)} onChange={(e) => setCkDraft({ ...ckDraft, active: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                        <option value={1}>Active (vB)</option>
                        <option value={0}>Disabled</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">CK CapEx (IDR)</label>
                      <input type="number" step="10000000" disabled={isLocked} value={Number(ckDraft.capex_idr ?? hub.modules.centralKitchen.capex_idr)} onChange={(e) => setCkDraft({ ...ckDraft, capex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Monthly Opex (IDR)</label>
                      <input type="number" step="1000000" disabled={isLocked} value={Number(ckDraft.monthly_opex_idr ?? hub.modules.centralKitchen.monthly_opex_idr)} onChange={(e) => setCkDraft({ ...ckDraft, monthly_opex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Food Cost Savings (%)</label>
                      <input type="number" step="0.2" disabled={isLocked} value={Number(ckDraft.food_cost_savings_pct ?? hub.modules.centralKitchen.food_cost_savings_pct)} onChange={(e) => setCkDraft({ ...ckDraft, food_cost_savings_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Capacity (Units/mo)</label>
                      <input type="number" step="1000" disabled={isLocked} value={Number(ckDraft.production_capacity_units ?? hub.modules.centralKitchen.production_capacity_units)} onChange={(e) => setCkDraft({ ...ckDraft, production_capacity_units: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                  </div>
                )}

                {hub.modules.expansionGates.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-1.5 text-left">Expansion Gate</th>
                          <th className="py-1.5 text-left">Threshold Description</th>
                          <th className="py-1.5 text-right">Minimum Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hub.modules.expansionGates.map((g) => {
                          const d = gateDrafts[g.id] ?? {};
                          return (
                            <tr key={g.id}>
                              <td className="py-1.5 font-medium">{g.gate_name}</td>
                              <td className="py-1.5">
                                <input type="text" disabled={isLocked} value={d.threshold_desc ?? g.threshold_desc} onChange={(e) => setGateDrafts((p) => ({ ...p, [g.id]: { ...p[g.id], threshold_desc: e.target.value } }))} className="w-full px-2 py-0.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                              <td className="py-1.5 text-right">
                                <input type="number" step="any" disabled={isLocked} value={d.min_value ?? g.min_value} onChange={(e) => setGateDrafts((p) => ({ ...p, [g.id]: { ...p[g.id], min_value: Number(e.target.value) } }))} className="w-32 px-1.5 py-0.5 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {/* MODULE 13: CUSTOM SCENARIO MULTIPLIERS */}
          {showModuleSection('MOD-13') && hub.modules.customScenario && (
            <SectionCard title="MOD-13 · Custom Scenario Multipliers (Scenario = CUSTOM)" subtitle="Submodule 13.1 Custom Scenario Stress Parameters">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Tx Volume (x)</label>
                  <input type="number" step="0.02" disabled={isLocked} value={Number(csDraft.tx_mult ?? hub.modules.customScenario.tx_mult)} onChange={(e) => setCsDraft({ ...csDraft, tx_mult: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">AOV Mult (x)</label>
                  <input type="number" step="0.02" disabled={isLocked} value={Number(csDraft.aov_mult ?? hub.modules.customScenario.aov_mult)} onChange={(e) => setCsDraft({ ...csDraft, aov_mult: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Food Cost Δ (%)</label>
                  <input type="number" step="0.5" disabled={isLocked} value={Number(csDraft.food_cost_delta_pct ?? hub.modules.customScenario.food_cost_delta_pct)} onChange={(e) => setCsDraft({ ...csDraft, food_cost_delta_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Labor Mult (x)</label>
                  <input type="number" step="0.02" disabled={isLocked} value={Number(csDraft.labor_mult ?? hub.modules.customScenario.labor_mult)} onChange={(e) => setCsDraft({ ...csDraft, labor_mult: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Rent Mult (x)</label>
                  <input type="number" step="0.02" disabled={isLocked} value={Number(csDraft.rent_mult ?? hub.modules.customScenario.rent_mult)} onChange={(e) => setCsDraft({ ...csDraft, rent_mult: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">CapEx Mult (x)</label>
                  <input type="number" step="0.02" disabled={isLocked} value={Number(csDraft.capex_mult ?? hub.modules.customScenario.capex_mult)} onChange={(e) => setCsDraft({ ...csDraft, capex_mult: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">WACC Δ (%)</label>
                  <input type="number" step="0.25" disabled={isLocked} value={Number(csDraft.wacc_delta_pct ?? hub.modules.customScenario.wacc_delta_pct)} onChange={(e) => setCsDraft({ ...csDraft, wacc_delta_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
              </div>
            </SectionCard>
          )}

          {/* MODULE 14: BI SCORECARD THRESHOLDS */}
          {showModuleSection('MOD-14') && hub.modules.taxProfile && (
            <SectionCard title="MOD-14 · Outlet Health Scorecard Classification Thresholds" subtitle="Submodules 14A Outlet Scorecard Banding & 14C Data Governance">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">HEALTHY EBITDA Margin (%)</label>
                  <input type="number" step="0.5" disabled={isLocked} value={Number(taxProfileDraft.healthy_margin_threshold ?? hub.modules.taxProfile.healthy_margin_threshold)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, healthy_margin_threshold: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">WATCH EBITDA Margin (%)</label>
                  <input type="number" step="0.5" disabled={isLocked} value={Number(taxProfileDraft.watch_margin_threshold ?? hub.modules.taxProfile.watch_margin_threshold)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, watch_margin_threshold: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">HEALTHY BEP Ratio (%)</label>
                  <input type="number" step="1" disabled={isLocked} value={Number(taxProfileDraft.healthy_bep_threshold ?? hub.modules.taxProfile.healthy_bep_threshold)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, healthy_bep_threshold: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">WATCH BEP Ratio (%)</label>
                  <input type="number" step="1" disabled={isLocked} value={Number(taxProfileDraft.watch_bep_threshold ?? hub.modules.taxProfile.watch_bep_threshold)} onChange={(e) => setTaxProfileDraft({ ...taxProfileDraft, watch_bep_threshold: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                </div>
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  );
}
