import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type {
  ManagementIntelligenceResponse,
  ModelResponse,
  ValuationSensitivityResponse,
} from '../types/platform';
import { Calculator, CheckCircle2, Coins, Landmark, Percent, Save, SlidersHorizontal, TrendingUp } from 'lucide-react';

interface ValuationAssumption {
  id: number;
  param_key: string;
  param_name: string;
  param_value: number;
  unit: string;
}

const VALUATION_KEYS = new Set([
  'risk_free_rate',
  'equity_risk_premium',
  'beta_unlevered',
  'pre_tax_cost_of_debt',
  'target_debt_weight',
  'terminal_growth_rate',
  'initial_cash_equity',
]);

export function InvestmentValuationView({
  data,
  darkMode,
  onChanged,
  onInspectTrace,
}: {
  data: ModelResponse;
  darkMode: boolean;
  onChanged: () => void;
  onInspectTrace?: (key?: string) => void;
}) {
  const { valuation, unitEconomics, annualSummary, kpis, months } = data.model;
  const [sensitivity, setSensitivity] = useState<ValuationSensitivityResponse | null>(null);
  const [intel, setIntel] = useState<ManagementIntelligenceResponse | null>(null);
  const [valAssumptions, setValAssumptions] = useState<ValuationAssumption[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const [decTitle, setDecTitle] = useState('FY26 Capital Allocation & Expansion Approval');
  const [decVerdict, setDecVerdict] = useState<'PROCEED' | 'PROCEED_WITH_CONDITIONS' | 'HOLD' | 'REASSESS' | 'REJECT'>(
    'PROCEED_WITH_CONDITIONS'
  );
  const [decConditions, setDecConditions] = useState(
    'Proceed subject to maintaining cash buffer > IDR 400M and verifying PBJT/PPN rules.'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = async () => {
    const qs = `version=${data.model.version}&scenario=${data.model.scenario}${
      data.model.outletFilterId ? `&outletId=${data.model.outletFilterId}` : ''
    }`;
    const [sens, intelData, allAssumptions] = await Promise.all([
      apiFetch<ValuationSensitivityResponse>(`/api/v1/valuation/sensitivity?${qs}`),
      apiFetch<ManagementIntelligenceResponse>(`/api/v1/intelligence/overview?${qs}`),
      apiFetch<ValuationAssumption[]>('/api/v1/assumptions'),
    ]);
    setSensitivity(sens);
    setIntel(intelData);
    setDecVerdict(intelData.verdict);
    const vList = allAssumptions.filter((a) => VALUATION_KEYS.has(a.param_key));
    setValAssumptions(vList);
    const d: Record<number, string> = {};
    for (const item of vList) d[item.id] = String(item.param_value);
    setDrafts(d);
  };

  useEffect(() => {
    loadAnalytics();
  }, [data.model.version, data.model.scenario, data.model.outletFilterId]);

  const handleSaveAssumption = async (item: ValuationAssumption) => {
    setError(null);
    setNotice(null);
    const val = Number(drafts[item.id]);
    if (!Number.isFinite(val)) {
      setError('Invalid numeric value.');
      return;
    }
    try {
      await apiFetch(`/api/v1/assumptions/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ param_value: val }),
      });
      setNotice(`Updated ${item.param_name} to ${val} ${item.unit} — WACC, DCF EV, Equity Value & Sensitivity updated.`);
      await loadAnalytics();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update valuation parameter');
    }
  };

  const handleRecordDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/decisions', {
        method: 'POST',
        body: JSON.stringify({
          title: decTitle,
          version_evaluated: data.model.version,
          scenario_evaluated: data.model.scenario,
          verdict: decVerdict,
          conditions_summary: decConditions,
        }),
      });
      setNotice('Executive Investment Decision snapshot committed to 122_Investment_Decision register.');
      await loadAnalytics();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record decision');
    }
  };

  // Financial Ratios (99_Financial_Ratios)
  const m12 = months[11] ?? months[0];
  const m36 = months[months.length - 1];
  const grossMargin36 =
    kpis.total36MRevenue > 0
      ? (months.reduce((s, m) => s + m.grossProfit, 0) / kpis.total36MRevenue) * 100
      : 0;
  const netMargin36 = kpis.total36MRevenue > 0 ? (kpis.total36MNetIncome / kpis.total36MRevenue) * 100 : 0;
  const debtToEquity = m12 && m12.totalEquity > 0 ? m12.closingDebt / m12.totalEquity : 0;
  const y1Ebitda = annualSummary[0]?.ebitda ?? 0;
  const y1Interest = months.slice(0, 12).reduce((s, m) => s + m.interestExpense, 0);
  const interestCoverage = y1Interest > 0 ? y1Ebitda / y1Interest : 99;
  const currentRatio =
    m12 && m12.ap + m12.taxPayable > 0
      ? (m12.closingCash + m12.ar + m12.inventory) / (m12.ap + m12.taxPayable)
      : 0;
  const avgMonthlyOpex = months.length > 0 ? months.reduce((s, m) => s + m.totalOpex, 0) / months.length : 1;
  const cashRunwayMonths = avgMonthlyOpex > 0 ? kpis.minCashBalance / avgMonthlyOpex : 0;
  const avgAnnualNi = kpis.total36MNetIncome / 3;
  const roePct = m36 && m36.totalEquity > 0 ? (avgAnnualNi / m36.totalEquity) * 100 : 0;

  const fcffChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['EBITDA', 'CapEx', 'Unlevered FCFF'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 55, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: annualSummary.map((y) => y.label), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(1)}B` } },
    series: [
      { name: 'EBITDA', type: 'bar' as const, data: annualSummary.map((y) => Math.round(y.ebitda)), itemStyle: { color: '#2563EB' } },
      { name: 'CapEx', type: 'bar' as const, data: annualSummary.map((y) => Math.round(-y.capex)), itemStyle: { color: '#D97706' } },
      { name: 'Unlevered FCFF', type: 'line' as const, data: annualSummary.map((y) => Math.round(y.fcff)), itemStyle: { color: '#15803D' }, lineStyle: { width: 2.5 } },
    ],
  };

  const maxBepVol = Math.max(14000, Math.ceil((unitEconomics.breakEvenTxMonth * 2) / 1000) * 1000);
  const stepBep = Math.max(1000, Math.round(maxBepVol / 7 / 500) * 500);
  const volPoints: number[] = [];
  for (let v = 0; v <= maxBepVol; v += stepBep) volPoints.push(v);
  if (volPoints[volPoints.length - 1] !== maxBepVol) volPoints.push(maxBepVol);

  const varCostPerTx = unitEconomics.foodCostPerTx + unitEconomics.packagingPerTx + unitEconomics.channelCostPerTx;
  const breakEvenCurveChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: volPoints.map((v) => `${(v / 1000).toFixed(1)}k`), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1e6)}M` } },
    series: [
      { name: 'Net Revenue', type: 'line' as const, itemStyle: { color: '#059669' }, lineStyle: { width: 2.5 }, data: volPoints.map((v) => Math.round((v * unitEconomics.aov) / 1e6) * 1e6) },
      { name: 'Total Cost (Fixed + Variable)', type: 'line' as const, itemStyle: { color: '#dc2626' }, lineStyle: { width: 2 }, data: volPoints.map((v) => Math.round(unitEconomics.monthlyFixedCostPerOutlet + v * varCostPerTx)) },
      { name: 'Monthly Fixed Opex', type: 'line' as const, itemStyle: { color: '#64748b' }, lineStyle: { type: 'dashed' as const }, data: volPoints.map(() => Math.round(unitEconomics.monthlyFixedCostPerOutlet)) },
    ],
  };

  const valBridgeChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 60, right: 20, top: 20, bottom: 26 },
    xAxis: { type: 'category' as const, data: ['PV Explicit FCFF', 'PV Terminal Value', 'Enterprise Value', '(-) Net Debt', 'Equity Value'], axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(1)}B` } },
    series: [
      {
        name: 'DCF Component',
        type: 'bar' as const,
        data: [
          { value: Math.round(valuation.pvExplicitFcff), itemStyle: { color: '#0284c7' } },
          { value: Math.round(valuation.pvTerminalValue), itemStyle: { color: '#38bdf8' } },
          { value: Math.round(valuation.enterpriseValue), itemStyle: { color: '#1d4ed8' } },
          { value: Math.round(-valuation.netDebt), itemStyle: { color: valuation.netDebt > 0 ? '#dc2626' : '#059669' } },
          { value: Math.round(valuation.equityValue), itemStyle: { color: '#059669' } },
        ],
      },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 11 · Worksheets 85_Initial_Investment – 99_Financial_Ratios & 122_Investment_Decision"
        title="Investment Analysis, WACC Configurator, Ratios Scorecard & DCF Valuation"
        subtitle={valuation.methodologyNote}
        actions={
          onInspectTrace && (
            <button
              type="button"
              onClick={() => onInspectTrace('ENTERPRISE_VALUE')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" /> Trace WACC & EV
            </button>
          )
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* Valuation Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Enterprise Value (DCF)"
          value={formatIDR(valuation.enterpriseValue, true)}
          subtext={`PV FCFF ${formatIDR(valuation.pvExplicitFcff, true)} + PV TV ${formatIDR(valuation.pvTerminalValue, true)}`}
          tone="primary"
        />
        <StatCard
          label="Equity Value (EV − Net Debt)"
          value={formatIDR(valuation.equityValue, true)}
          subtext={`Net Debt ${formatIDR(valuation.netDebt, true)}`}
        />
        <StatCard
          label="WACC (CAPM Blend)"
          value={formatPct(valuation.waccPct, 2)}
          subtext={`Ke ${formatPct(valuation.costOfEquityPct, 2)} · Kd(AT) ${formatPct(valuation.afterTaxCostOfDebtPct, 2)}`}
        />
        <StatCard
          label="IRR / ROIC / Payback"
          value={`${formatPct(valuation.irrPct)} IRR`}
          subtext={`ROIC ${formatPct(valuation.roicPct)} · Payback ${valuation.paybackMonths} mo`}
          tone={valuation.irrPct > valuation.waccPct ? 'success' : 'warning'}
        />
      </div>

      <WorkflowDiagram
        title="DCF Valuation & Investment Gate Workflow (85_Initial_Investment → 122_Investment_Decision)"
        subtitle="Store-level contribution margin and unlevered FCFF are discounted at CAPM-blended WACC to validate capital allocation."
        steps={[
          { id: 'val-1', stepNumber: '01 · UNIT ECON', title: 'Contribution Margin / Tx', subtitle: 'Net AOV minus adjusted food, packaging, and channel MDR.', metric: `${formatIDR(unitEconomics.contributionPerTx)} (${formatPct(unitEconomics.contributionMarginPct)})`, metricNote: `BEP ${formatNum(unitEconomics.breakEvenTxMonth)} tx/mo`, tone: 'primary', icon: <Coins className="w-4 h-4" /> },
          { id: 'val-2', stepNumber: '02 · WACC CAPM', title: 'Discount Rate Blend', subtitle: 'Equity weight × Ke + Debt weight × Kd after corporate tax shield.', metric: formatPct(valuation.waccPct, 2), metricNote: `Ke ${formatPct(valuation.costOfEquityPct, 2)} · Kd(AT) ${formatPct(valuation.afterTaxCostOfDebtPct, 2)}`, tone: 'neutral', icon: <Percent className="w-4 h-4" /> },
          { id: 'val-3', stepNumber: '03 · DCF VALUE', title: 'PV(FCFF) + PV(Terminal)', subtitle: `Explicit 36M cash flows plus Gordon Growth (${formatPct(valuation.terminalGrowthPct)}).`, metric: formatIDR(valuation.enterpriseValue, true), metricNote: `IRR ${formatPct(valuation.irrPct)} · ROIC ${formatPct(valuation.roicPct)}`, tone: 'success', icon: <TrendingUp className="w-4 h-4" /> },
          { id: 'val-4', stepNumber: '04 · EQUITY & IC', title: 'Equity Value & Verdict', subtitle: 'Enterprise Value less Net Debt tested against IC covenants.', metric: formatIDR(valuation.equityValue, true), metricNote: intel ? `IC Verdict: ${intel.verdict}` : `Payback ${valuation.paybackMonths} mo`, tone: valuation.irrPct > valuation.waccPct ? 'success' : 'warning', icon: <Landmark className="w-4 h-4" /> },
        ]}
      />

      {/* Configurable WACC & Valuation Parameters */}
      <SectionCard
        title="Configurable WACC & Valuation Parameters (88_WACC · 90_Terminal_Value)"
        subtitle="Adjust Risk-Free Rate, Equity Risk Premium, Beta, Cost of Debt, Target Debt Weight, or Terminal Growth (g) to recalculate DCF live."
        headerRight={<SlidersHorizontal className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />}
      >
        {valAssumptions.length === 0 ? (
          <EmptyState compact title="No Valuation Assumptions" description="Restore baseline to configure WACC & DCF drivers." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {valAssumptions.map((item) => (
              <div key={item.id} className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-1.5">
                <label htmlFor={`val-asm-${item.id}`} className="block font-medium text-slate-800 dark:text-slate-200">
                  {item.param_name}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id={`val-asm-${item.id}`}
                    type="number"
                    step={item.param_key === 'initial_cash_equity' ? '50000000' : '0.05'}
                    value={drafts[item.id] ?? ''}
                    onChange={(e) => setDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                    className="flex-1 min-h-[32px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono"
                  />
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">{item.unit}</span>
                  <button
                    type="button"
                    onClick={() => handleSaveAssumption(item)}
                    className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium whitespace-nowrap"
                  >
                    <Save className="w-3 h-3" aria-hidden="true" /> Save
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Financial Ratios Scorecard (99_Financial_Ratios) */}
      <SectionCard
        title="Enterprise Financial Ratios Scorecard (99_Financial_Ratios)"
        subtitle="Profitability, Capital Leverage, Liquidity Runway & Return Metrics derived from 36-Month Engine"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider text-[11px]">Profitability</div>
            <div className="flex justify-between"><span>36M Gross Margin</span><span className="font-mono font-semibold">{formatPct(grossMargin36)}</span></div>
            <div className="flex justify-between"><span>36M EBITDA Margin</span><span className="font-mono font-semibold">{formatPct(kpis.avgEbitdaMarginPct)}</span></div>
            <div className="flex justify-between"><span>36M Net Profit Margin</span><span className="font-mono font-semibold">{formatPct(netMargin36)}</span></div>
          </div>
          <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider text-[11px]">Leverage & Coverage</div>
            <div className="flex justify-between"><span>M12 Debt / Equity</span><span className="font-mono font-semibold">{debtToEquity.toFixed(2)}x</span></div>
            <div className="flex justify-between"><span>Y1 Interest Coverage</span><span className="font-mono font-semibold">{interestCoverage >= 90 ? '99x+' : `${interestCoverage.toFixed(1)}x`}</span></div>
            <div className="flex justify-between"><span>Net Debt Position</span><span className="font-mono font-semibold">{formatIDR(valuation.netDebt, true)}</span></div>
          </div>
          <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider text-[11px]">Liquidity & Efficiency</div>
            <div className="flex justify-between"><span>M12 Current Ratio</span><span className="font-mono font-semibold">{currentRatio.toFixed(2)}x</span></div>
            <div className="flex justify-between"><span>Min Cash Opex Runway</span><span className="font-mono font-semibold">{cashRunwayMonths.toFixed(1)} mo</span></div>
            <div className="flex justify-between"><span>BEP Margin of Safety</span><span className="font-mono font-semibold">{formatPct(unitEconomics.marginOfSafetyPct)}</span></div>
          </div>
          <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider text-[11px]">Capital Returns</div>
            <div className="flex justify-between"><span>ROIC (Unlevered)</span><span className="font-mono font-semibold">{formatPct(valuation.roicPct)}</span></div>
            <div className="flex justify-between"><span>ROE (Avg Annual)</span><span className="font-mono font-semibold">{formatPct(roePct)}</span></div>
            <div className="flex justify-between"><span>Customer LTV / CAC</span><span className="font-mono font-semibold">{unitEconomics.ltvCacRatio.toFixed(1)}x</span></div>
          </div>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Per-Transaction Unit Economics & Break-Even (95_Unit_Economics · 97_BreakEven)">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {[
              { k: 'Net Average Order Value (AOV)', v: formatIDR(unitEconomics.aov) },
              { k: '(-) Adjusted Food Cost / Tx', v: `(${formatIDR(unitEconomics.foodCostPerTx)})` },
              { k: '(-) Packaging Cost / Tx', v: `(${formatIDR(unitEconomics.packagingPerTx)})` },
              { k: '(-) Channel & MDR Cost / Tx', v: `(${formatIDR(unitEconomics.channelCostPerTx)})` },
              { k: 'Contribution Margin / Transaction', v: `${formatIDR(unitEconomics.contributionPerTx)} (${formatPct(unitEconomics.contributionMarginPct)})`, bold: true },
              { k: 'Average Outlet Fixed Opex / Month', v: formatIDR(unitEconomics.monthlyFixedCostPerOutlet) },
              { k: 'Break-Even Transactions / Month', v: `${formatNum(unitEconomics.breakEvenTxMonth)} tx (${formatNum(unitEconomics.breakEvenTxDay)} tx/day)`, bold: true },
              { k: 'Break-Even Monthly Revenue / Outlet', v: formatIDR(unitEconomics.breakEvenRevenueMonth) },
              { k: 'Margin of Safety (vs Mature Target)', v: formatPct(unitEconomics.marginOfSafetyPct) },
              { k: 'Customer LTV / CAC Ratio', v: `${formatIDR(unitEconomics.ltvIdr)} / ${formatIDR(unitEconomics.cacIdr)} (${unitEconomics.ltvCacRatio.toFixed(1)}x)` },
            ].map((row) => (
              <div key={row.k} className={`py-2 flex justify-between gap-2 ${row.bold ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                <span>{row.k}</span>
                <span className="font-mono tabular-nums text-right">{row.v}</span>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Annual EBITDA, CapEx & FCFF (86_FCFF)"
          headerRight={<span className="text-xs font-mono text-slate-500 dark:text-slate-400">Initial CapEx {formatIDR(kpis.totalInitialInvestment, true)}</span>}
        >
          <EChartBox option={fcffChart} height={290} darkMode={darkMode} ariaLabel="Annual EBITDA, CapEx, and unlevered free cash flow chart" isEmpty={kpis.total36MRevenue === 0} />
        </SectionCard>
      </div>

      {/* Break-Even Volume Curve & DCF Valuation Bridge */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Per-Outlet Break-Even Volume Curve (97_BreakEven)"
          headerRight={<span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">BEP: {formatNum(unitEconomics.breakEvenTxMonth)} tx/mo</span>}
        >
          <EChartBox option={breakEvenCurveChart} height={250} darkMode={darkMode} ariaLabel="Line chart plotting net revenue, total cost, and fixed opex across monthly outlet transaction volume" isEmpty={unitEconomics.aov === 0} />
        </SectionCard>

        <SectionCard
          title="DCF Valuation Bridge: Enterprise Value to Equity Value (89_DCF)"
          headerRight={<span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">TV Share: {valuation.enterpriseValue > 0 ? formatPct((valuation.pvTerminalValue / valuation.enterpriseValue) * 100) : '0%'}</span>}
        >
          <EChartBox option={valBridgeChart} height={250} darkMode={darkMode} ariaLabel="Bar chart showing present value of FCFF, terminal value, enterprise value, net debt, and equity value" isEmpty={kpis.total36MRevenue === 0} />
        </SectionCard>
      </div>

      {/* Explicit DCF Schedule Table */}
      <SectionCard title="Explicit Forecast DCF & Terminal Value Schedule (89_DCF · 90_Terminal_Value)">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-2 text-left">Period</th>
                <th scope="col" className="py-2 text-right">Net Revenue</th>
                <th scope="col" className="py-2 text-right">EBITDA</th>
                <th scope="col" className="py-2 text-right">CapEx</th>
                <th scope="col" className="py-2 text-right">Unlevered FCFF</th>
                <th scope="col" className="py-2 text-right">Discount Factor</th>
                <th scope="col" className="py-2 text-right">Present Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {annualSummary.map((y, idx) => {
                const t = data.model.version === 'IMPROVED' ? idx + 0.5 : idx + 1;
                const df = 1 / Math.pow(1 + valuation.waccPct / 100, t);
                return (
                  <tr key={y.year}>
                    <td className="py-2 font-sans font-medium">{y.label}</td>
                    <td className="py-2 text-right">{formatIDR(y.revenue, true)}</td>
                    <td className="py-2 text-right">{formatIDR(y.ebitda, true)}</td>
                    <td className="py-2 text-right">{formatIDR(y.capex, true)}</td>
                    <td className="py-2 text-right">{formatIDR(y.fcff, true)}</td>
                    <td className="py-2 text-right">{df.toFixed(4)}x</td>
                    <td className="py-2 text-right font-medium">{formatIDR(y.fcff * df, true)}</td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50/70 dark:bg-slate-800/30 font-semibold">
                <td className="py-2 font-sans">Terminal Value (Gordon Growth {formatPct(valuation.terminalGrowthPct)})</td>
                <td className="py-2 text-right">—</td>
                <td className="py-2 text-right">—</td>
                <td className="py-2 text-right">—</td>
                <td className="py-2 text-right">{formatIDR(valuation.terminalValue, true)}</td>
                <td className="py-2 text-right">{(1 / Math.pow(1 + valuation.waccPct / 100, 3)).toFixed(4)}x</td>
                <td className="py-2 text-right">{formatIDR(valuation.pvTerminalValue, true)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* WACC x Terminal Growth Matrix + Exit Multiple Cross-Check */}
      {sensitivity && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <SectionCard title="WACC × Terminal Growth DCF Sensitivity Matrix (91_Valuation_Sensitivity)" subtitle="Enterprise Value (IDR) across ±2% WACC and ±1% Terminal Growth bands">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left font-sans">WACC \ Growth g</th>
                      {sensitivity.gHeaders.map((g) => (
                        <th key={g} scope="col" className="py-2 text-right">
                          g = {g.toFixed(2)}%
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sensitivity.matrix.map((row, ri) => {
                      const wVal = sensitivity.waccHeaders[ri];
                      return (
                        <tr key={wVal}>
                          <td className="py-2 font-semibold text-slate-700 dark:text-slate-200">WACC {wVal.toFixed(2)}%</td>
                          {row.map((cell) => {
                            const isBase = Math.abs(cell.waccPct - sensitivity.baseWaccPct) < 0.05 && Math.abs(cell.terminalGrowthPct - sensitivity.baseTerminalGrowthPct) < 0.05;
                            return (
                              <td key={`${cell.waccPct}-${cell.terminalGrowthPct}`} className={`py-2 text-right px-2 ${isBase ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold' : ''}`}>
                                {formatIDR(cell.enterpriseValue, true)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>

          <SectionCard title="EV / EBITDA Exit Multiple Cross-Check" subtitle="Year-3 EBITDA exit multiple valuation benchmark">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left font-sans">Exit Multiple</th>
                    <th scope="col" className="py-2 text-right">Enterprise Value</th>
                    <th scope="col" className="py-2 text-right">Equity Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sensitivity.exitMultiples.map((em) => (
                    <tr key={em.multiple}>
                      <td className="py-2 font-semibold">{em.multiple.toFixed(1)}x EBITDA</td>
                      <td className="py-2 text-right">{formatIDR(em.enterpriseValue, true)}</td>
                      <td className="py-2 text-right text-slate-600 dark:text-slate-300">{formatIDR(em.equityValue, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* Multi-Criteria Investment Decision Support (122_Investment_Decision) */}
      {intel && (
        <SectionCard
          title="Investment Decision Scorecard & Committee Sign-Off (122_Investment_Decision)"
          subtitle={`Automated Gate Evaluation: ${intel.gatesSummary}`}
          headerRight={<StatusIndicator kind={intel.verdict === 'PROCEED' ? 'success' : intel.verdict === 'REJECT' ? 'danger' : 'warning'} label={`Verdict: ${intel.verdict}`} />}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Multi-Criteria Gate Thresholds</h3>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Criterion</th>
                    <th scope="col" className="py-2 text-left">Target</th>
                    <th scope="col" className="py-2 text-right">Actual</th>
                    <th scope="col" className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {intel.decisionCriteria.map((dc) => (
                    <tr key={dc.criterion}>
                      <td className="py-2 font-medium">{dc.criterion}</td>
                      <td className="py-2 text-slate-500 dark:text-slate-400">{dc.target}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{dc.actual}</td>
                      <td className="py-2 text-right">
                        <StatusIndicator kind={dc.status === 'PASS' ? 'success' : dc.status === 'FAIL' ? 'danger' : 'warning'} label={dc.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-4">
              <form onSubmit={handleRecordDecision} className="space-y-2.5 text-xs p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">Commit Investment Committee Decision</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="dec-title" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Resolution Title</label>
                    <input id="dec-title" required value={decTitle} onChange={(e) => setDecTitle(e.target.value)} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
                  </div>
                  <div>
                    <label htmlFor="dec-verdict" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Verdict</label>
                    <select id="dec-verdict" value={decVerdict} onChange={(e) => setDecVerdict(e.target.value as typeof decVerdict)} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                      <option value="PROCEED">PROCEED</option>
                      <option value="PROCEED_WITH_CONDITIONS">PROCEED_WITH_CONDITIONS</option>
                      <option value="HOLD">HOLD</option>
                      <option value="REASSESS">REASSESS</option>
                      <option value="REJECT">REJECT</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="dec-cond" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Conditions & Covenants</label>
                  <input id="dec-cond" value={decConditions} onChange={(e) => setDecConditions(e.target.value)} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" />
                </div>
                <button type="submit" className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Commit Decision Snapshot
                </button>
              </form>

              {intel.decisions.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">Decision History Log</div>
                  {intel.decisions.slice(0, 4).map((d) => (
                    <div key={d.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          <span className="font-mono text-slate-500 dark:text-slate-400 mr-1.5">{d.decision_code}</span>
                          {d.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {d.version_evaluated} · {d.scenario_evaluated} · IRR {formatPct(d.irr_pct)} · NPV {formatIDR(d.npv_idr, true)} · by {d.decided_by}
                        </div>
                      </div>
                      <StatusIndicator kind={d.verdict === 'PROCEED' ? 'success' : d.verdict === 'REJECT' ? 'danger' : 'warning'} label={d.verdict} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
