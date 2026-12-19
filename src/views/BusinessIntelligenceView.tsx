import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type { ManagementIntelligenceResponse, ModelResponse } from '../types/platform';
import { Compass, Eye, Save, SearchCheck, Send, Sparkles, TrendingUp } from 'lucide-react';

interface ActualSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  ebitda: number;
  netIncome: number;
}

const DASHBOARD_CATEGORIES = [
  { id: '01_EXEC', label: '01 · Executive Pulse' },
  { id: '02_REV', label: '02 · Revenue & Traffic' },
  { id: '03_MENU', label: '03 · Margin & AOV' },
  { id: '04_OPS', label: '04 · Store Utilization' },
  { id: '05_INV', label: '05 · Food Cost & Waste' },
  { id: '06_COST', label: '06 · Prime Cost & Opex' },
  { id: '07_GL', label: '07 · Posted GL vs Fcst' },
  { id: '08_WC', label: '08 · Cash & Working Cap' },
  { id: '09_CAP', label: '09 · CapEx & Leverage' },
  { id: '10_TAX', label: '10 · Tax Efficiency' },
  { id: '11_VAL', label: '11 · DCF & IRR Spread' },
  { id: '12_EXP', label: '12 · Multi-Outlet Scale' },
  { id: '13_RISK', label: '13 · Stress & Safety' },
  { id: '14_SCORE', label: '14 · Outlet Scorecard' },
  { id: '15_AUDIT', label: '15 · 09_Model_Check' },
] as const;

export function BusinessIntelligenceView({
  data,
  darkMode,
  onChanged,
}: {
  data: ModelResponse;
  darkMode: boolean;
  onChanged?: () => void;
}) {
  const [actual, setActual] = useState<ActualSummary | null>(null);
  const [intel, setIntel] = useState<ManagementIntelligenceResponse | null>(null);
  const [activeCat, setActiveCat] = useState<string>('01_EXEC');
  const [thresholds, setThresholds] = useState({
    healthy_margin_threshold: data.model.scorecardThresholds?.healthyMargin ?? 20.0,
    watch_margin_threshold: data.model.scorecardThresholds?.watchMargin ?? 14.0,
    healthy_bep_threshold: data.model.scorecardThresholds?.healthyBep ?? 115.0,
    watch_bep_threshold: data.model.scorecardThresholds?.watchBep ?? 95.0,
  });

  const [question, setQuestion] = useState(
    'Evaluate our current multi-outlet expansion readiness, cash buffer, and key EBITDA drivers.'
  );
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotAnswer, setCopilotAnswer] = useState<string | null>(null);
  const [copilotMeta, setCopilotMeta] = useState<{ version: string; scenario: string; generatedAt: string } | null>(null);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data.model.scorecardThresholds) {
      setThresholds({
        healthy_margin_threshold: data.model.scorecardThresholds.healthyMargin,
        watch_margin_threshold: data.model.scorecardThresholds.watchMargin,
        healthy_bep_threshold: data.model.scorecardThresholds.healthyBep,
        watch_bep_threshold: data.model.scorecardThresholds.watchBep,
      });
    }
  }, [data.model.scorecardThresholds]);

  useEffect(() => {
    const qs = `version=${data.model.version}&scenario=${data.model.scenario}${
      data.model.outletFilterId ? `&outletId=${data.model.outletFilterId}` : ''
    }`;
    Promise.all([
      apiFetch<{ actualSummary: ActualSummary }>('/api/v1/accounting/overview'),
      apiFetch<ManagementIntelligenceResponse>(`/api/v1/intelligence/overview?${qs}`),
    ]).then(([accRes, intelRes]) => {
      setActual(accRes.actualSummary);
      setIntel(intelRes);
    });
  }, [data.model.version, data.model.scenario, data.model.outletFilterId]);

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/tax/profile', {
        method: 'PATCH',
        body: JSON.stringify(thresholds),
      });
      setNotice('Outlet Scorecard HEALTHY / WATCH / REVIEW thresholds updated and re-scored live.');
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save thresholds');
    }
  };

  const handleAskCopilot = async (e?: React.FormEvent, overrideQ?: string) => {
    e?.preventDefault();
    const q = overrideQ ?? question;
    if (!q.trim()) return;
    setCopilotLoading(true);
    setCopilotError(null);
    try {
      const res = await apiFetch<{
        answer: string;
        citations: { version: string; scenario: string; generatedAt: string };
      }>('/api/v1/copilot/analyze', {
        method: 'POST',
        body: JSON.stringify({
          question: q,
          version: data.model.version,
          scenario: data.model.scenario,
        }),
      });
      setCopilotAnswer(res.answer);
      setCopilotMeta(res.citations);
    } catch (err) {
      setCopilotError(err instanceof Error ? err.message : 'Copilot request failed');
    } finally {
      setCopilotLoading(false);
    }
  };

  const m1Forecast = data.model.months[0];
  const m12Forecast = data.model.months[11] ?? m1Forecast;
  const { annualSummary, kpis, valuation, unitEconomics, outletScorecard } = data.model;

  const costStackOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['COGS', 'Opex', 'EBITDA'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 55, right: 20, top: 34, bottom: 28 },
    xAxis: { type: 'category' as const, data: annualSummary.map((y) => y.label) },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(1)}B` } },
    series: [
      { name: 'COGS', type: 'bar' as const, stack: 'rev', data: annualSummary.map((y) => Math.round(y.cogs)), itemStyle: { color: '#D97706' } },
      { name: 'Opex', type: 'bar' as const, stack: 'rev', data: annualSummary.map((y) => Math.round(y.opex)), itemStyle: { color: '#64748B' } },
      { name: 'EBITDA', type: 'bar' as const, stack: 'rev', data: annualSummary.map((y) => Math.round(y.ebitda)), itemStyle: { color: '#15803D' } },
    ],
  };

  const quickPrompts = [
    'Explain EBITDA margin drivers and Version A vs Version B valuation impact.',
    'Identify highest-margin vs lowest-margin outlets and break-even cushion.',
    'Assess Monte Carlo downside risk and cash buffer sufficiency for expansion.',
    'Review PBJT and PPN tax verification risks and financial impact.',
  ];

  const actualVsFcChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: ['Net Revenue', 'Total COGS', 'Gross Profit', 'Opex', 'EBITDA'], axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` } },
    series: [
      {
        name: 'Actual (Posted GL)',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: actual ? [actual.revenue, actual.cogs, actual.grossProfit, actual.opex, actual.ebitda].map((v) => Math.round(v)) : [],
      },
      {
        name: 'M1 Forecast',
        type: 'bar' as const,
        itemStyle: { color: '#059669' },
        data: m1Forecast ? [m1Forecast.netRevenue, m1Forecast.totalCogs, m1Forecast.grossProfit, m1Forecast.totalOpex, m1Forecast.ebitda].map((v) => Math.round(v)) : [],
      },
    ],
  };

  const passChecks = intel ? intel.reconciliations.filter((r) => r.status === 'PASS').length : 0;

  const getCategoryKpis = (): Array<{ label: string; value: string; note: string }> => {
    switch (activeCat) {
      case '02_REV':
        return [
          { label: '36M Net Revenue', value: formatIDR(kpis.total36MRevenue, true), note: `${data.model.scenario} case` },
          { label: 'Avg Monthly Transactions', value: formatNum(kpis.avgMonthlyTransactions), note: 'Across 36M' },
          { label: 'Weighted Gross AOV', value: formatIDR(kpis.weightedAov), note: 'Blended basket' },
        ];
      case '03_MENU':
        return [
          { label: 'Net AOV / Tx', value: formatIDR(unitEconomics.aov), note: 'After promo discount' },
          { label: 'Contribution Margin / Tx', value: formatIDR(unitEconomics.contributionPerTx), note: formatPct(unitEconomics.contributionMarginPct) },
          { label: 'Customer LTV / CAC', value: `${unitEconomics.ltvCacRatio.toFixed(1)}x`, note: `LTV ${formatIDR(unitEconomics.ltvIdr, true)}` },
        ];
      case '04_OPS':
        return [
          { label: 'Avg Capacity Utilization', value: formatPct(outletScorecard.length ? outletScorecard.reduce((s, o) => s + o.capacityUtilizationPct, 0) / outletScorecard.length : 0), note: 'Kitchen load' },
          { label: 'Store BEP Tx / Mo', value: formatNum(unitEconomics.breakEvenTxMonth), note: `${unitEconomics.breakEvenTxDay} tx/day` },
          { label: 'Active Outlets', value: `${kpis.activeOutletCount} / ${kpis.totalModeledOutlets}`, note: 'Live rollout' },
        ];
      case '05_INV':
      case '06_COST':
        return [
          { label: 'Food Cost % Rev', value: formatPct(kpis.foodCostPct), note: 'Central Kitchen net' },
          { label: 'Labor % Rev', value: formatPct(kpis.laborPct), note: 'Incl. BPJS burden' },
          { label: 'Rent % Rev', value: formatPct(kpis.rentPct), note: 'Fixed lease occupancy' },
        ];
      case '08_WC':
        return [
          { label: 'M12 NWC Balance', value: formatIDR(m12Forecast?.nwc ?? 0, true), note: 'AR + Inv − AP' },
          { label: 'Min Cash Buffer', value: formatIDR(kpis.minCashBalance, true), note: 'Trough liquidity' },
          { label: 'Ending Cash M36', value: formatIDR(kpis.endingCashM36, true), note: 'Cumulative cash' },
        ];
      case '09_CAP':
        return [
          { label: 'Initial CapEx', value: formatIDR(kpis.totalInitialInvestment, true), note: 'Stores + CK' },
          { label: 'Net Debt', value: formatIDR(valuation.netDebt, true), note: 'Debt less cash' },
          { label: 'WACC', value: formatPct(valuation.waccPct, 2), note: `Ke ${formatPct(valuation.costOfEquityPct, 1)}` },
        ];
      case '11_VAL':
      case '12_EXP':
        return [
          { label: 'Enterprise Value', value: formatIDR(valuation.enterpriseValue, true), note: 'DCF EV' },
          { label: 'Equity Value', value: formatIDR(valuation.equityValue, true), note: `IRR ${formatPct(valuation.irrPct)}` },
          { label: 'Payback Horizon', value: `${valuation.paybackMonths} mo`, note: `ROIC ${formatPct(valuation.roicPct)}` },
        ];
      default:
        return [
          { label: '36M Net Revenue', value: formatIDR(kpis.total36MRevenue, true), note: `${kpis.totalModeledOutlets} outlets` },
          { label: '36M EBITDA', value: formatIDR(kpis.total36MEbitda, true), note: `${formatPct(kpis.avgEbitdaMarginPct)} margin` },
          { label: 'Enterprise Value', value: formatIDR(valuation.enterpriseValue, true), note: `IRR ${formatPct(valuation.irrPct)}` },
        ];
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 14 & Part IX · Worksheets 120_Executive_BI – 123_Outlet_Scorecard"
        title="Business Intelligence (15 Categories), Configurable Outlet Scorecard & AI Copilot"
        subtitle="WHAT / WHY / SO WHAT / NOW WHAT · Configurable HEALTHY/WATCH/REVIEW Thresholds · 09_Model_Check · Grounded Copilot"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Management Intelligence Reasoning Loop (WHAT → WHY → SO WHAT → NOW WHAT → IC Decision)"
        subtitle="Synthesizes live operational actuals, 36M DCF projections, and 09_Model_Check audit gates into executive prescriptions."
        steps={[
          { id: 'bi-1', stepNumber: '01 · WHAT', title: 'Performance State', subtitle: '36M EBITDA margin, cash buffer & active store trajectory.', metric: formatIDR(kpis.total36MEbitda, true), metricNote: `Margin ${formatPct(kpis.avgEbitdaMarginPct)}`, tone: 'primary', icon: <Eye className="w-4 h-4" /> },
          { id: 'bi-2', stepNumber: '02 · WHY', title: 'Root Causal Drivers', subtitle: 'Food cost %, channel MDR, labor burden & GL variance checks.', metric: actual ? formatIDR(actual.revenue, true) : 'IDR 0', metricNote: 'Posted GL actual revenue', tone: 'neutral', icon: <SearchCheck className="w-4 h-4" /> },
          { id: 'bi-3', stepNumber: '03 · SO WHAT', title: 'Cross-Module Impact', subtitle: 'Validates valuation IRR/NPV spread and covenant compliance.', metric: intel ? `${passChecks}/${intel.reconciliations.length} Checks PASS` : 'Auditing...', metricNote: '09_Model_Check parity', tone: intel && passChecks === intel.reconciliations.length ? 'success' : 'warning', icon: <TrendingUp className="w-4 h-4" /> },
          { id: 'bi-4', stepNumber: '04 · NOW WHAT', title: 'Executive IC Verdict', subtitle: 'Actionable rollout & working capital directives.', metric: intel ? intel.verdict : 'EVALUATING', metricNote: intel?.gatesSummary ?? 'Gate summary', tone: intel?.verdict === 'PROCEED' ? 'success' : 'warning', icon: <Compass className="w-4 h-4" /> },
        ]}
      />

      {/* 15 BI Dashboard Categories Selector (Mod 14A) */}
      <SectionCard
        title="15-Category Enterprise BI Switcher (120_BI_Dashboard)"
        subtitle="Switch focus across all 15 operational, financial, tax, valuation, risk, and audit analytics categories."
      >
        <div className="flex flex-wrap gap-1.5 mb-4">
          {DASHBOARD_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCat(cat.id)}
              className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                activeCat === cat.id
                  ? 'bg-blue-700 border-blue-700 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {getCategoryKpis().map((k) => (
            <StatCard key={k.label} label={k.label} value={k.value} subtext={k.note} />
          ))}
        </div>
      </SectionCard>

      {/* Outlet Scorecard & Configurable Thresholds (Mod 14C) */}
      <SectionCard
        title="Outlet Performance Scorecard & Configurable Health Thresholds (123_Outlet_Scorecard)"
        subtitle="Adjust EBITDA Margin % and Break-Even Achievement % thresholds to dynamically classify outlets as HEALTHY, WATCH, or REVIEW."
      >
        <form onSubmit={handleSaveThresholds} className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <label htmlFor="th-hm" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Healthy Margin ≥ (%)</label>
            <input id="th-hm" type="number" step="0.5" value={thresholds.healthy_margin_threshold} onChange={(e) => setThresholds({ ...thresholds, healthy_margin_threshold: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <div>
            <label htmlFor="th-wm" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Watch Margin ≥ (%)</label>
            <input id="th-wm" type="number" step="0.5" value={thresholds.watch_margin_threshold} onChange={(e) => setThresholds({ ...thresholds, watch_margin_threshold: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <div>
            <label htmlFor="th-hb" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Healthy BEP ≥ (%)</label>
            <input id="th-hb" type="number" step="1" value={thresholds.healthy_bep_threshold} onChange={(e) => setThresholds({ ...thresholds, healthy_bep_threshold: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <div>
            <label htmlFor="th-wb" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Watch BEP ≥ (%)</label>
            <input id="th-wb" type="number" step="1" value={thresholds.watch_bep_threshold} onChange={(e) => setThresholds({ ...thresholds, watch_bep_threshold: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <button type="submit" className="min-h-[32px] inline-flex items-center justify-center gap-1.5 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium whitespace-nowrap">
            <Save className="w-3.5 h-3.5" aria-hidden="true" /> Apply Thresholds
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th scope="col" className="py-2 text-left">Outlet</th>
                <th scope="col" className="py-2 text-right">Monthly Rev</th>
                <th scope="col" className="py-2 text-right">Food %</th>
                <th scope="col" className="py-2 text-right">Labor %</th>
                <th scope="col" className="py-2 text-right">Store EBITDA %</th>
                <th scope="col" className="py-2 text-right">BEP Ach %</th>
                <th scope="col" className="py-2 text-right">Cap. Util %</th>
                <th scope="col" className="py-2 text-right">Scorecard Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {outletScorecard.map((o) => (
                <tr key={o.outletId}>
                  <td className="py-2 font-sans font-medium">{o.code} · {o.name}</td>
                  <td className="py-2 text-right">{formatIDR(o.monthlyRevenue, true)}</td>
                  <td className="py-2 text-right">{formatPct(o.foodCostPct)}</td>
                  <td className="py-2 text-right">{formatPct(o.laborPct)}</td>
                  <td className="py-2 text-right font-semibold">{formatPct(o.storeEbitdaMarginPct)}</td>
                  <td className="py-2 text-right">{formatPct(o.breakEvenAchievementPct, 0)}</td>
                  <td className="py-2 text-right">{formatPct(o.capacityUtilizationPct, 0)}</td>
                  <td className="py-2 text-right font-sans">
                    <StatusIndicator
                      kind={o.healthStatus === 'HEALTHY' ? 'success' : o.healthStatus === 'WATCH' ? 'warning' : 'danger'}
                      label={o.healthStatus ?? 'WATCH'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Structured Management Intelligence Narrative */}
      {intel && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { tag: 'WHAT · Performance State', body: intel.narrative.what, tone: 'border-slate-200 dark:border-slate-800' },
            { tag: 'WHY · Root Drivers', body: intel.narrative.why, tone: 'border-slate-200 dark:border-slate-800' },
            { tag: 'SO WHAT · Strategic Impact', body: intel.narrative.soWhat, tone: 'border-slate-200 dark:border-slate-800' },
            { tag: 'NOW WHAT · Next Actions', body: intel.narrative.nowWhat, tone: 'border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20' },
          ].map((card) => (
            <div key={card.tag} className={`p-4 rounded-lg border bg-white dark:bg-slate-900 ${card.tone} space-y-1.5`}>
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">{card.tag}</div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* Forecast vs Actual Variance + Revenue Cost Stack */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Actual (Posted GL) vs Month-1 Forecast Comparison">
          {actual && m1Forecast && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Metric</th>
                    <th scope="col" className="py-2 text-right">Actual (GL)</th>
                    <th scope="col" className="py-2 text-right">M1 Forecast</th>
                    <th scope="col" className="py-2 text-right">Realization %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {[
                    { label: 'Net Revenue', act: actual.revenue, fc: m1Forecast.netRevenue },
                    { label: 'Total COGS', act: actual.cogs, fc: m1Forecast.totalCogs },
                    { label: 'Gross Profit', act: actual.grossProfit, fc: m1Forecast.grossProfit },
                    { label: 'Operating Expenses', act: actual.opex, fc: m1Forecast.totalOpex },
                    { label: 'EBITDA', act: actual.ebitda, fc: m1Forecast.ebitda },
                  ].map((r) => (
                    <tr key={r.label}>
                      <td className="py-2.5 font-sans font-medium">{r.label}</td>
                      <td className="py-2.5 text-right">{formatIDR(r.act, true)}</td>
                      <td className="py-2.5 text-right">{formatIDR(r.fc, true)}</td>
                      <td className="py-2.5 text-right">{r.fc !== 0 ? formatPct((r.act / r.fc) * 100) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Annual Revenue Decomposition (COGS + Opex + EBITDA)">
          <EChartBox
            option={costStackOption}
            height={220}
            darkMode={darkMode}
            ariaLabel="Annual revenue decomposition into COGS, Opex, and EBITDA"
            isEmpty={kpis.total36MRevenue === 0}
            highlights={[
              { label: 'Revenue 36M', value: formatIDR(kpis.total36MRevenue, true), tone: 'info' },
              { label: 'EBITDA 36M', value: formatIDR(kpis.total36MEbitda, true), tone: kpis.total36MEbitda >= 0 ? 'positive' : 'negative' },
              { label: 'EBITDA Margin', value: formatPct(kpis.ebitdaMarginPct), tone: kpis.ebitdaMarginPct >= 15 ? 'positive' : kpis.ebitdaMarginPct >= 0 ? 'warning' : 'negative' },
            ]}
            insight={`Dari total revenue 36 bulan ${formatIDR(kpis.total36MRevenue, true)}, porsi terbesar biaya adalah COGS ${formatIDR(kpis.total36MCogs, true)}. EBITDA kumulatif ${formatIDR(kpis.total36MEbitda, true)} (${formatPct(kpis.ebitdaMarginPct)}), jadi fokus kontrol utama ada di COGS dan opex.`}
          />
        </SectionCard>
      </div>

      <SectionCard title="Posted General Ledger Actuals vs Month-1 Forecast Visual Bridge">
        <EChartBox
          option={actualVsFcChart}
          height={220}
          darkMode={darkMode}
          ariaLabel="Grouped bar chart comparing posted general ledger actuals against Month-1 forecast"
          isEmpty={!actual || !m1Forecast || (actual.revenue === 0 && m1Forecast.netRevenue === 0)}
          highlights={actual && m1Forecast ? [
            { label: 'Revenue Realisasi', value: formatIDR(actual.revenue, true), tone: actual.revenue >= m1Forecast.netRevenue ? 'positive' : 'warning' },
            { label: 'Forecast M1', value: formatIDR(m1Forecast.netRevenue, true), tone: 'info' },
            { label: 'Gap Revenue', value: formatPct(m1Forecast.netRevenue !== 0 ? ((actual.revenue / m1Forecast.netRevenue) * 100) : 0), tone: actual.revenue >= m1Forecast.netRevenue ? 'positive' : 'negative' },
          ] : undefined}
          insight={actual && m1Forecast
            ? `Realisasi revenue ${formatIDR(actual.revenue, true)} vs forecast ${formatIDR(m1Forecast.netRevenue, true)} (${m1Forecast.netRevenue !== 0 ? formatPct((actual.revenue / m1Forecast.netRevenue) * 100) : '-'}). Selisih EBITDA ${formatIDR(actual.ebitda - m1Forecast.ebitda, true)}; gunakan gap ini sebagai prioritas review bulan berjalan.`
            : undefined}
        />
      </SectionCard>

      {intel && (
        <SectionCard title="Cross-Module Data Integrity & Model Reconciliation Audit (09_Model_Check)" subtitle="Real-time verification linking Commercial, Inventory/BOM, General Ledger, Tax, Valuation, and Expansion gates">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {intel.reconciliations.map((rec) => (
              <div key={rec.id} className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">{rec.check}</span>
                  <StatusIndicator kind={rec.status === 'PASS' ? 'success' : rec.status === 'FAIL' ? 'danger' : 'warning'} label={rec.status} />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{rec.detail}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* AI Business Copilot */}
      <SectionCard
        title="AI Business Copilot (Read-Only · Grounded in Verified Model Data)"
        subtitle={`Citations locked to ${data.model.version} Engine · ${data.model.scenario} Scenario · Strict 6-Section Executive Format`}
        headerRight={<Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setQuestion(p);
                  handleAskCopilot(undefined, p);
                }}
                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-slate-700 dark:text-slate-200 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => handleAskCopilot(e)} className="flex flex-col sm:flex-row gap-2">
            <label htmlFor="copilot-query" className="sr-only">Ask an executive financial or operational question</label>
            <input
              id="copilot-query"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask an executive financial or operational question..."
              className="flex-1 min-h-[38px] px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <button type="submit" disabled={copilotLoading} className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-md whitespace-nowrap">
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              {copilotLoading ? 'Analyzing...' : 'Run Analysis'}
            </button>
          </form>

          {copilotError && <FeedbackBanner tone="error" message={copilotError} onDismiss={() => setCopilotError(null)} />}

          {copilotAnswer && (
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md space-y-2">
              {copilotMeta && (
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pb-2 border-b border-slate-200 dark:border-slate-800">
                  Source Scope: {copilotMeta.version} · {copilotMeta.scenario} · {new Date(copilotMeta.generatedAt).toLocaleString()}
                </div>
              )}
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-200">{copilotAnswer}</pre>
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
