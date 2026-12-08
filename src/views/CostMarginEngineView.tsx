import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard } from '../components/ui';
import type { ModelResponse } from '../types/platform';
import { Activity, DollarSign, Layers, Sliders, TrendingDown } from 'lucide-react';

interface CostIntelResponse {
  config: {
    variable_labor_share_pct: number;
    variable_util_share_pct: number;
    marketing_variable_pct: number;
    maintenance_monthly_per_outlet_idr: number;
    promo_discount_cap_pct: number;
  };
  total36MRevenue: number;
  total36MCost: number;
  revGrowthMult: number;
  costLines: Array<{
    name: string;
    m1: number;
    m36: number;
    total36M: number;
    pctRev: number;
    driverType: string;
  }>;
  answers: {
    risingCostDriver: string;
    highestCostOutlet: string;
    volumeVsPriceSplit: string;
    ebitdaSensitivityPer1PctCogs: number;
    breakEvenShiftPer1PctCogs: number;
    correctiveActions: string[];
  };
}

interface AssumptionItem {
  id: number;
  param_key: string;
  param_name: string;
  param_value: number;
  unit: string;
  category: string;
}

export function CostMarginEngineView({
  data,
  darkMode,
  onChanged,
}: {
  data: ModelResponse;
  darkMode: boolean;
  onChanged: () => void;
}) {
  const [intel, setIntel] = useState<CostIntelResponse | null>(null);
  const [assumptions, setAssumptions] = useState<AssumptionItem[]>([]);
  const [cfgForm, setCfgForm] = useState({
    variable_labor_share_pct: 35,
    variable_util_share_pct: 45,
    marketing_variable_pct: 1.5,
    maintenance_monthly_per_outlet_idr: 2500000,
    promo_discount_cap_pct: 8.0,
  });
  const [editingDriverId, setEditingDriverId] = useState<number | null>(null);
  const [driverVal, setDriverVal] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [ci, strat] = await Promise.all([
      apiFetch<CostIntelResponse>('/api/v1/cost/intelligence'),
      apiFetch<{ assumptions: AssumptionItem[] }>('/api/v1/strategy/overview'),
    ]);
    setIntel(ci);
    if (ci.config) setCfgForm(ci.config);
    setAssumptions(strat.assumptions.filter((a) => a.category === 'Cost' || a.category === 'Commercial' || a.category === 'Macro'));
  };

  useEffect(() => {
    load();
  }, [data.model.kpis.total36MRevenue]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/cost/config', {
        method: 'PATCH',
        body: JSON.stringify(cfgForm),
      });
      setNotice('Operating Expense fixed/variable structure & maintenance rates saved.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save cost engine configuration');
    }
  };

  const handleSaveAssumption = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/assumptions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ param_value: driverVal }),
      });
      setEditingDriverId(null);
      setNotice('Cost/Revenue engine driver updated and propagated across 36M P&L.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver');
    }
  };

  const months = data.model.months;
  const totalGrossRev = months.reduce((s, m) => s + m.grossRevenue, 0);
  const totalDiscounts = months.reduce((s, m) => s + m.discounts, 0);
  const totalNetRev = data.model.kpis.total36MRevenue;
  const totalCogs = months.reduce((s, m) => s + m.totalCogs, 0);
  const totalOpex = months.reduce((s, m) => s + m.totalOpex, 0);

  const costStructureChart = intel
    ? {
        tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 72, right: 20, top: 34, bottom: 38 },
        xAxis: { type: 'category' as const, data: intel.costLines.map((c) => c.name.split(' ')[0]), axisLabel: { fontSize: 10 } },
        yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e6).toFixed(0)}M` } },
        series: [
          { name: 'Month 1', type: 'bar' as const, itemStyle: { color: '#94A3B8' }, data: intel.costLines.map((c) => Math.round(c.m1)) },
          { name: 'Month 36', type: 'bar' as const, itemStyle: { color: '#1D4ED8' }, data: intel.costLines.map((c) => Math.round(c.m36)) },
        ],
      }
    : {};

  const marginTrendChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: months.map((m) => `M${m.monthIndex}`), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: '{value}%' } },
    series: [
      {
        name: 'COGS % of Net Rev',
        type: 'line' as const,
        data: months.map((m) => Number((m.netRevenue > 0 ? (m.totalCogs / m.netRevenue) * 100 : 0).toFixed(1))),
        itemStyle: { color: '#D97706' },
      },
      {
        name: 'Opex % of Net Rev',
        type: 'line' as const,
        data: months.map((m) => Number((m.netRevenue > 0 ? (m.totalOpex / m.netRevenue) * 100 : 0).toFixed(1))),
        itemStyle: { color: '#DC2626' },
      },
      {
        name: 'EBITDA Margin %',
        type: 'line' as const,
        data: months.map((m) => Number(m.ebitdaMarginPct.toFixed(1))),
        itemStyle: { color: '#059669' },
        lineStyle: { width: 2.5 },
      },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 06 · Worksheets 40_Revenue_Engine – 49_Operating_Expense"
        title="Revenue, COGS, Operating Expense & Cost Intelligence Engine"
        subtitle="Configure fixed/variable cost split, wage & rent escalations, channel fees, and diagnose cost-to-margin variance"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Revenue → COGS → Operating Expense → EBITDA Margin Waterfall"
        subtitle="36-Month cumulative economic flow across all active and scheduled outlets"
        steps={[
          {
            id: 'ce-1',
            stepNumber: '01 · GROSS TO NET',
            title: 'Revenue Engine',
            subtitle: `Gross ${formatIDR(totalGrossRev, true)} less ${formatIDR(totalDiscounts, true)} discounts`,
            metric: formatIDR(totalNetRev, true),
            metricNote: '36M Net Revenue',
            tone: 'primary',
            icon: <DollarSign className="w-4 h-4" />,
          },
          {
            id: 'ce-2',
            stepNumber: '02 · COGS ENGINE',
            title: 'Food + Pkg + Channel',
            subtitle: 'Recipe BOM, packaging, aggregator commissions & MDR',
            metric: formatIDR(totalCogs, true),
            metricNote: totalNetRev > 0 ? `${((totalCogs / totalNetRev) * 100).toFixed(1)}% of Net Rev` : '0%',
            tone: 'warning',
            icon: <Layers className="w-4 h-4" />,
          },
          {
            id: 'ce-3',
            stepNumber: '03 · OPEX ENGINE',
            title: 'Store + HQ + CK Opex',
            subtitle: 'Labor, rent, utilities, marketing, maintenance & HQ',
            metric: formatIDR(totalOpex, true),
            metricNote: totalNetRev > 0 ? `${((totalOpex / totalNetRev) * 100).toFixed(1)}% of Net Rev` : '0%',
            tone: 'neutral',
            icon: <Sliders className="w-4 h-4" />,
          },
          {
            id: 'ce-4',
            stepNumber: '04 · EBITDA MARGIN',
            title: 'Operating Cash Profit',
            subtitle: 'Pre-D&A cash earnings feeding DCF valuation',
            metric: formatIDR(data.model.kpis.total36MEbitda, true),
            metricNote: formatPct(data.model.kpis.avgEbitdaMarginPct),
            tone: 'success',
            icon: <Activity className="w-4 h-4" />,
          },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Food Cost % (36M Avg)" value={formatPct(data.model.kpis.foodCostPct)} tone={data.model.kpis.foodCostPct <= 35 ? 'success' : 'warning'} />
        <StatCard label="Labor Cost % (36M Avg)" value={formatPct(data.model.kpis.laborPct)} tone="default" />
        <StatCard label="Occupancy / Rent %" value={formatPct(data.model.kpis.rentPct)} tone="default" />
        <StatCard
          label="EBITDA Impact per +1% COGS"
          value={intel ? formatIDR(intel.answers.ebitdaSensitivityPer1PctCogs, true) : '—'}
          subtext={intel ? `+${Math.round(intel.answers.breakEvenShiftPer1PctCogs)} BEP tx/mo` : undefined}
          tone="danger"
        />
      </div>

      {/* Cost Intelligence Engine: 6 Diagnostic Questions */}
      {intel && (
        <SectionCard
          title="Cost Intelligence Diagnostic Engine (6 Executive Cost Questions Answered)"
          headerRight={<TrendingDown className="w-4 h-4 text-amber-600" aria-hidden="true" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
              <div className="font-semibold text-slate-900 dark:text-white">1. Fastest Rising Cost Line (M1 → M36)</div>
              <div className="text-blue-700 dark:text-blue-400 font-medium mt-1">{intel.answers.risingCostDriver}</div>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Revenue scaled {intel.revGrowthMult.toFixed(1)}x from M1 to M36 across expansion phases.</p>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
              <div className="font-semibold text-slate-900 dark:text-white">2. Highest Prime + Rent Cost Outlet</div>
              <div className="text-amber-700 dark:text-amber-400 font-medium mt-1">{intel.answers.highestCostOutlet}</div>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Flagged for lease renegotiation or shift roster optimization.</p>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
              <div className="font-semibold text-slate-900 dark:text-white">3. Volume vs Price Variance Attribution</div>
              <p className="text-slate-600 dark:text-slate-300 mt-1">{intel.answers.volumeVsPriceSplit}</p>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md">
              <div className="font-semibold text-slate-900 dark:text-white">4. Margin Sensitivity (+1% Food Cost)</div>
              <div className="font-mono font-semibold text-red-700 dark:text-red-400 mt-1">{formatIDR(intel.answers.ebitdaSensitivityPer1PctCogs, true)} (36M EBITDA)</div>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Raises store break-even by {formatNum(intel.answers.breakEvenShiftPer1PctCogs)} tx/mo.</p>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded-md md:col-span-2">
              <div className="font-semibold text-slate-900 dark:text-white">5–6. Recommended Cost Containment & Margin Protection Actions</div>
              <ul className="mt-1 space-y-1 text-slate-600 dark:text-slate-300">
                {intel.answers.correctiveActions.map((act) => (
                  <li key={act}>· {act}</li>
                ))}
              </ul>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="M1 vs M36 Cost Structure Expansion">
          <EChartBox
            option={costStructureChart}
            height={250}
            darkMode={darkMode}
            ariaLabel="Grouped bar chart comparing Month 1 vs Month 36 costs by category"
            isEmpty={!intel || intel.costLines.length === 0}
          />
        </SectionCard>
        <SectionCard title="Operating Leverage: COGS %, Opex % & EBITDA Margin % (M1–M36)">
          <EChartBox
            option={marginTrendChart}
            height={250}
            darkMode={darkMode}
            ariaLabel="Line chart of COGS percentage, Opex percentage, and EBITDA margin across 36 months"
            isEmpty={months.length === 0}
          />
        </SectionCard>
      </div>

      {/* Configurable Cost Engine Settings & Engine Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Operating Expense Engine Configuration (Fixed vs Variable Split & Maintenance)">
          <form onSubmit={handleSaveConfig} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ce-labor" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Variable Labor Share (%)
              </label>
              <input id="ce-labor" type="number" step="1" value={cfgForm.variable_labor_share_pct} onChange={(e) => setCfgForm({ ...cfgForm, variable_labor_share_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ce-util" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Variable Utilities Share (%)
              </label>
              <input id="ce-util" type="number" step="1" value={cfgForm.variable_util_share_pct} onChange={(e) => setCfgForm({ ...cfgForm, variable_util_share_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ce-mkt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Variable Marketing (% Rev)
              </label>
              <input id="ce-mkt" type="number" step="0.1" value={cfgForm.marketing_variable_pct} onChange={(e) => setCfgForm({ ...cfgForm, marketing_variable_pct: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="ce-maint" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Default Maintenance / Outlet (IDR)
              </label>
              <input id="ce-maint" type="number" step="100000" value={cfgForm.maintenance_monthly_per_outlet_idr} onChange={(e) => setCfgForm({ ...cfgForm, maintenance_monthly_per_outlet_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2 flex justify-end pt-1">
              <button type="submit" className="min-h-[34px] px-4 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
                Save Cost Engine Config
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Revenue, COGS & Escalation Drivers (Live Engine Assumptions)">
          {assumptions.length === 0 ? (
            <EmptyState compact title="No Cost Drivers Loaded" description="Restore baseline to configure escalation drivers." />
          ) : (
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-1.5 text-left">Driver</th>
                    <th scope="col" className="py-1.5 text-right">Value</th>
                    <th scope="col" className="py-1.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {assumptions.map((a) => (
                    <tr key={a.id}>
                      <td className="py-1.5">
                        <span className="font-medium">{a.param_name}</span>{' '}
                        <span className="text-[10px] text-slate-400">({a.category})</span>
                      </td>
                      <td className="py-1.5 text-right font-mono">
                        {editingDriverId === a.id ? (
                          <input aria-label={a.param_name} type="number" step="any" value={driverVal} onChange={(e) => setDriverVal(Number(e.target.value))} className="w-24 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          `${formatNum(a.param_value, a.param_value % 1 === 0 ? 0 : 2)} ${a.unit}`
                        )}
                      </td>
                      <td className="py-1.5 text-right">
                        {editingDriverId === a.id ? (
                          <button type="button" onClick={() => handleSaveAssumption(a.id)} className="text-blue-700 dark:text-blue-400 font-medium">
                            Save
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDriverId(a.id);
                              setDriverVal(a.param_value);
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
    </div>
  );
}
