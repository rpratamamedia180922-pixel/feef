import React, { useState } from 'react';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import type {
  ExpansionCustomShock,
  ExpansionIntelOverviewResponse,
  ProposedOutletRow,
  SiteFeasibilityEvaluation,
  SiteFeasibilityMonthlyRow,
  UserRole,
} from '../../types/platform';
import { Download, Play, Save, SlidersHorizontal } from 'lucide-react';

export function ExpansionFeasibilitySubView({
  selectedSite,
  selectedEval,
  darkMode = false,
}: {
  selectedSite: ProposedOutletRow | null;
  selectedEval: SiteFeasibilityEvaluation | null;
  darkMode?: boolean;
}) {
  if (!selectedSite || !selectedEval) return null;

  const { metrics, discountingMethodology, monthlySeries } = selectedEval;

  // Required Chart 1: Revenue Projection (36M Net Revenue & EBITDA)
  const revenueProjectionChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 56, right: 20, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthlySeries.map((m) => m.periodLabel), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, name: 'IDR (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      {
        name: 'Monthly Net Revenue (M (Rp))',
        type: 'bar' as const,
        itemStyle: { color: '#2563eb', opacity: 0.8 },
        data: monthlySeries.map((m) => Number((m.netRevenue / 1e6).toFixed(1))),
      },
      {
        name: 'Store EBITDA (M (Rp))',
        type: 'line' as const,
        smooth: true,
        itemStyle: { color: '#059669' },
        lineStyle: { width: 2.5 },
        data: monthlySeries.map((m) => Number((m.ebitda / 1e6).toFixed(1))),
      },
    ],
  };

  // Required Chart 2: Cash Flow Curve (Monthly CFO & Operating FCFF)
  const cashFlowCurveChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 56, right: 20, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: monthlySeries.map((m) => m.periodLabel), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, name: 'IDR (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      {
        name: 'Operating Cash Flow CFO (M)',
        type: 'line' as const,
        smooth: true,
        itemStyle: { color: '#0284c7' },
        data: monthlySeries.map((m) => Number((m.cfo / 1e6).toFixed(1))),
      },
      {
        name: 'Monthly Operating FCFF (M)',
        type: 'line' as const,
        smooth: true,
        areaStyle: { opacity: 0.14 },
        itemStyle: { color: '#059669' },
        data: monthlySeries.map((m) => Number((m.fcff / 1e6).toFixed(1))),
      },
    ],
  };

  // Required Chart 6: Break-even Timeline (Cumulative Cash Position from -CAPEX to +NPV payback)
  const breakevenTimelineChart = {
    tooltip: { trigger: 'axis' as const },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 20, top: 34, bottom: 26 },
    xAxis: {
      type: 'category' as const,
      data: ['M0 (CAPEX)', ...monthlySeries.map((m) => m.periodLabel)],
      axisLabel: { fontSize: 10 },
    },
    yAxis: { type: 'value' as const, name: 'Cum. FCFF (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    series: [
      {
        name: 'Cumulative Cash Recovery (M (Rp))',
        type: 'line' as const,
        smooth: false,
        areaStyle: { opacity: 0.18 },
        itemStyle: { color: '#7c3aed' },
        lineStyle: { width: 2.5 },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#dc2626', type: 'dashed' as const },
          data: [{ yAxis: 0, name: 'Break-Even Line' }],
        },
        data: [
          Number((-metrics.totalCapexIdr / 1e6).toFixed(1)),
          ...monthlySeries.map((m) => Number((m.cumulativeFcff / 1e6).toFixed(1))),
        ],
      },
    ],
  };

  const monthCols: ColumnDef<SiteFeasibilityMonthlyRow>[] = [
    { key: 'period', header: 'Period', render: (m) => <span className="font-mono text-xs">{m.periodLabel}{m.isPreOpeningDelay ? ' (Delay)' : ''}</span> },
    { key: 'tx', header: 'Tx', align: 'right', render: (m) => formatNum(Math.round(m.transactions)) },
    { key: 'rev', header: 'Net Revenue', align: 'right', render: (m) => formatIDR(m.netRevenue, true) },
    { key: 'cogs', header: 'Total COGS', align: 'right', render: (m) => formatIDR(m.totalCogs, true) },
    { key: 'opex', header: 'Store Opex', align: 'right', render: (m) => formatIDR(m.totalOpex, true) },
    { key: 'ebitda', header: 'EBITDA', align: 'right', render: (m) => formatIDR(m.ebitda, true) },
    { key: 'margin', header: 'EBITDA %', align: 'right', render: (m) => formatPct(m.ebitdaMarginPct) },
    { key: 'fcff', header: 'Op FCFF', align: 'right', render: (m) => formatIDR(m.fcff, true) },
    { key: 'cum', header: 'Cum. Cash Recovery', align: 'right', render: (m) => formatIDR(m.cumulativeFcff, true) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <StatusIndicator
            kind={
              metrics.feasibilityVerdict === 'HIGHLY_FEASIBLE' || metrics.feasibilityVerdict === 'FEASIBLE'
                ? 'success'
                : metrics.feasibilityVerdict === 'MARGINAL'
                  ? 'warning'
                  : 'danger'
            }
            label={metrics.feasibilityVerdict}
          />
          <span className="font-mono">
            Nominal WACC: {discountingMethodology.waccPct}% · Bisection IRR Verification Residual: {discountingMethodology.irrCrossCheck.npvAtIrrIdr} IDR
          </span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/v1/reports/export?type=expansion-site-feasibility&format=xlsx&siteId=${selectedSite.id}&scenario=${selectedEval.scenario}`}
            className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export 36M Feasibility XLSX
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <StatCard label="Standalone NPV" value={formatIDR(metrics.npvIdr, true)} subtext={`EV: ${formatIDR(metrics.enterpriseValueIdr, true)}`} tone={metrics.npvIdr > 0 ? 'success' : 'danger'} />
        <StatCard label="Annualized IRR" value={formatPct(metrics.irrPct)} subtext={`Spread vs WACC: +${(metrics.irrPct - discountingMethodology.waccPct).toFixed(1)}%`} tone={metrics.irrPct > discountingMethodology.waccPct ? 'success' : 'danger'} />
        <StatCard label="36M Net ROI" value={formatPct(metrics.roiPct)} subtext={`36M Net Inc: ${formatIDR(metrics.total36MNetIncomeIdr, true)}`} />
        <StatCard label="Payback Period" value={`${metrics.paybackMonths} mo`} subtext={metrics.paybackAchievedWithin36M ? 'Within 36M Horizon' : '> 36M Horizon'} tone={metrics.paybackMonths <= 24 ? 'success' : 'warning'} />
        <StatCard label="Break-Even Sales / Mo" value={formatIDR(metrics.breakEvenSalesIdr, true)} subtext={`${formatNum(metrics.breakEvenTxMonth)} Tx/Mo · CM ${metrics.contributionMarginPct}%`} />
        <StatCard label="Cash Coverage Ratio" value={`${metrics.cashCoverageRatio}x`} subtext={`Safety Margin: ${metrics.marginOfSafetyPct}%`} tone={metrics.cashCoverageRatio >= 1.2 ? 'success' : 'warning'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="36-Month Revenue & Store EBITDA Projection (Rp M)" subtitle="Reuses the RasaOps financial calculation engine, outlet maturity curve, and store cost ratios.">
          <EChartBox option={revenueProjectionChart} height={250} darkMode={darkMode} ariaLabel="Chart showing 36-month projected net revenue bars and EBITDA curve" />
        </SectionCard>

        <SectionCard title="Monthly Cash Flow Curve (CFO vs Operating FCFF)" subtitle="Includes pre-opening lease delay carry when applicable & working capital dynamics.">
          <EChartBox option={cashFlowCurveChart} height={250} darkMode={darkMode} ariaLabel="Line chart showing monthly CFO and operating free cash flow" />
        </SectionCard>
      </div>

      <SectionCard
        title={`Break-Even & Capital Recovery Timeline (Payback: ${metrics.paybackMonths} Months)`}
        subtitle={`Initial outlay of -${formatIDR(metrics.totalCapexIdr, true)} at t=0 crossing cumulative zero at Month ${metrics.paybackMonths}.`}
      >
        <EChartBox option={breakevenTimelineChart} height={260} darkMode={darkMode} ariaLabel="Cumulative FCFF break-even curve from negative initial CAPEX through positive cumulative payback" />
      </SectionCard>

      <SectionCard title="36-Month Store P&L & Cash Flow Schedule">
        <DataTable rows={monthlySeries} columns={monthCols} rowKey={(m) => m.monthIndex} pageSize={12} />
      </SectionCard>
    </div>
  );
}

export function ExpansionScenarioSimulatorSubView({
  overview,
  selectedSite,
  selectedEval,
  onMutated,
  onError,
  activeRole,
  darkMode = false,
}: {
  overview: ExpansionIntelOverviewResponse;
  selectedSite: ProposedOutletRow | null;
  selectedEval: SiteFeasibilityEvaluation | null;
  onMutated: (msg: string) => void;
  onError: (msg: string) => void;
  activeRole: UserRole;
  darkMode?: boolean;
}) {
  const [shocks, setShocks] = useState<ExpansionCustomShock>({
    txMult: 1.0,
    aovMult: 1.0,
    capexMult: 1.0,
    rentMult: 1.0,
    foodCostDeltaPct: 0,
    openingDelayMonths: selectedSite?.opening_delay_months ?? 0,
    competitorImpactPct: 0,
  });
  const [simEval, setSimEval] = useState<SiteFeasibilityEvaluation | null>(null);
  const [versionLabel, setVersionLabel] = useState('');
  const [running, setRunning] = useState(false);

  if (!selectedSite || !selectedEval) return null;

  const activeSim = simEval && simEval.siteId === selectedSite.id ? simEval : selectedEval;
  const canSimulate = ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole);

  const runCustomSimulation = async (saveVersion = false) => {
    setRunning(true);
    try {
      const res = await apiFetch<{ evaluation: SiteFeasibilityEvaluation }>(
        `/api/v1/expansion-intel/sites/${selectedSite.id}/simulate`,
        {
          method: 'POST',
          body: JSON.stringify({
            scenario: 'CUSTOM',
            customShocks: shocks,
            saveVersion,
            versionLabel: versionLabel.trim() || undefined,
          }),
        }
      );
      setSimEval(res.evaluation);
      if (saveVersion) {
        setVersionLabel('');
        onMutated(`Saved new simulated model snapshot for ${selectedSite.code}.`);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setRunning(false);
    }
  };

  const scenarioBarOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 56, right: 48, top: 34, bottom: 26 },
    xAxis: {
      type: 'category' as const,
      data: [...overview.selectedSiteScenarioComparison.map((s) => s.scenario), 'CUSTOM SHOCK'],
    },
    yAxis: [
      { type: 'value' as const, name: 'NPV (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
      { type: 'value' as const, name: 'IRR (%)', axisLabel: { fontSize: 10, formatter: '{value}%' } },
    ],
    series: [
      {
        name: 'Standalone NPV (M (Rp))',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: [
          ...overview.selectedSiteScenarioComparison.map((s) => Number((s.npvIdr / 1e6).toFixed(1))),
          Number((activeSim.metrics.npvIdr / 1e6).toFixed(1)),
        ],
      },
      {
        name: 'IRR %',
        type: 'line' as const,
        yAxisIndex: 1,
        itemStyle: { color: '#059669' },
        lineStyle: { width: 2.5 },
        data: [
          ...overview.selectedSiteScenarioComparison.map((s) => Number(s.irrPct.toFixed(1))),
          Number(activeSim.metrics.irrPct.toFixed(1)),
        ],
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5">
          <SectionCard
            title="Interactive Stress & Custom Shock Controls"
            subtitle="Non-destructive simulation — existing outlets & baseline tables stay isolated."
          >
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1"><span>Tx Volume Multiplier</span><span className="font-mono font-semibold">{Math.round((shocks.txMult ?? 1) * 100)}%</span></div>
                <input type="range" min={0.65} max={1.35} step={0.05} value={shocks.txMult ?? 1} onChange={(e) => setShocks({ ...shocks, txMult: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>Average Order Value (AOV)</span><span className="font-mono font-semibold">{Math.round((shocks.aovMult ?? 1) * 100)}%</span></div>
                <input type="range" min={0.8} max={1.25} step={0.05} value={shocks.aovMult ?? 1} onChange={(e) => setShocks({ ...shocks, aovMult: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>CAPEX Overrun Factor</span><span className="font-mono font-semibold">{Math.round((shocks.capexMult ?? 1) * 100)}%</span></div>
                <input type="range" min={0.85} max={1.5} step={0.05} value={shocks.capexMult ?? 1} onChange={(e) => setShocks({ ...shocks, capexMult: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>Opening Delay (Months Carry Cost)</span><span className="font-mono font-semibold">+{shocks.openingDelayMonths ?? 0} mo</span></div>
                <input type="range" min={0} max={8} step={1} value={shocks.openingDelayMonths ?? 0} onChange={(e) => setShocks({ ...shocks, openingDelayMonths: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>Monthly Rent Change</span><span className="font-mono font-semibold">{Math.round((shocks.rentMult ?? 1) * 100)}%</span></div>
                <input type="range" min={0.8} max={1.4} step={0.05} value={shocks.rentMult ?? 1} onChange={(e) => setShocks({ ...shocks, rentMult: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>Food Cost % Shift (pp)</span><span className="font-mono font-semibold">{(shocks.foodCostDeltaPct ?? 0) >= 0 ? `+${shocks.foodCostDeltaPct}` : shocks.foodCostDeltaPct} pp</span></div>
                <input type="range" min={-3} max={6} step={0.5} value={shocks.foodCostDeltaPct ?? 0} onChange={(e) => setShocks({ ...shocks, foodCostDeltaPct: Number(e.target.value) })} className="w-full" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><span>New Competitor Impact (-Tx %)</span><span className="font-mono font-semibold">-{shocks.competitorImpactPct ?? 0}%</span></div>
                <input type="range" min={0} max={30} step={2} value={shocks.competitorImpactPct ?? 0} onChange={(e) => setShocks({ ...shocks, competitorImpactPct: Number(e.target.value) })} className="w-full" />
              </div>

              {canSimulate && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => runCustomSimulation(false)}
                      className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" /> {running ? 'Simulating...' : 'Run Stress Shock'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShocks({ txMult: 1, aovMult: 1, capexMult: 1, rentMult: 1, foodCostDeltaPct: 0, openingDelayMonths: 0, competitorImpactPct: 0 });
                        setSimEval(null);
                      }}
                      className="min-h-[34px] px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={versionLabel}
                      onChange={(e) => setVersionLabel(e.target.value)}
                      placeholder="Snapshot label (optional)..."
                      className="flex-1 min-h-[32px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => runCustomSimulation(true)}
                      className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 bg-slate-900 dark:bg-slate-800 text-white rounded font-medium"
                    >
                      <Save className="w-3 h-3" aria-hidden="true" /> Save Version
                    </button>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Shocked NPV" value={formatIDR(activeSim.metrics.npvIdr, true)} subtext={`vs Base ${formatIDR(selectedEval.metrics.npvIdr, true)}`} tone={activeSim.metrics.npvIdr > 0 ? 'success' : 'danger'} />
            <StatCard label="Shocked IRR" value={formatPct(activeSim.metrics.irrPct)} subtext={`WACC ${activeSim.discountingMethodology.waccPct}%`} tone={activeSim.metrics.irrPct > activeSim.discountingMethodology.waccPct ? 'success' : 'danger'} />
            <StatCard label="Shocked Payback" value={`${activeSim.metrics.paybackMonths} mo`} subtext={`CAPEX ${formatIDR(activeSim.metrics.totalCapexIdr, true)}`} />
            <StatCard label="Verdict" value={activeSim.metrics.feasibilityVerdict} subtext={`EBITDA Margin ${formatPct(activeSim.metrics.avgEbitdaMarginPct)}`} />
          </div>

          <SectionCard title="Scenario Comparison: BASE · UPSIDE · DOWNSIDE · STRESS vs Custom Shock">
            <EChartBox option={scenarioBarOption} height={240} darkMode={darkMode} ariaLabel="Chart comparing NPV and IRR across standard scenarios and the custom simulated shock" />
          </SectionCard>

          <SectionCard title="Standard 4-Scenario Feasibility Summary Table">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-2 text-left">Scenario</th>
                    <th className="py-2 px-2 text-right">36M Revenue</th>
                    <th className="py-2 px-2 text-right">EBITDA %</th>
                    <th className="py-2 px-2 text-right">NPV</th>
                    <th className="py-2 px-2 text-right">IRR %</th>
                    <th className="py-2 px-2 text-right">Payback</th>
                    <th className="py-2 px-2 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {overview.selectedSiteScenarioComparison.map((row) => (
                    <tr key={row.scenario}>
                      <td className="py-2 px-2 font-semibold">{row.scenario}</td>
                      <td className="py-2 px-2 text-right">{formatIDR(row.revenue36MIdr, true)}</td>
                      <td className="py-2 px-2 text-right">{formatPct(row.ebitdaMarginPct)}</td>
                      <td className="py-2 px-2 text-right">{formatIDR(row.npvIdr, true)}</td>
                      <td className="py-2 px-2 text-right">{formatPct(row.irrPct)}</td>
                      <td className="py-2 px-2 text-right">{row.paybackMonths} mo</td>
                      <td className="py-2 px-2 text-right">
                        <StatusIndicator kind={row.verdict === 'NOT_FEASIBLE' ? 'danger' : row.verdict === 'MARGINAL' ? 'warning' : 'success'} label={row.verdict} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

export function ExpansionSensitivitySubView({
  overview,
  darkMode = false,
}: {
  overview: ExpansionIntelOverviewResponse;
  darkMode?: boolean;
}) {
  const [matrixMode, setMatrixMode] = useState<'tx_capex' | 'food_rent'>('tx_capex');
  const sensitivity = overview.selectedSiteSensitivity;
  if (!sensitivity) return null;

  const xLabels =
    matrixMode === 'tx_capex'
      ? sensitivity.txScales.map((t) => `${Math.round(t * 100)}% Tx`)
      : sensitivity.rentScales.map((r) => `${Math.round(r * 100)}% Rent`);
  const yLabels =
    matrixMode === 'tx_capex'
      ? sensitivity.capexOverruns.map((c) => `+${Math.round((c - 1) * 100)}% CAPEX`)
      : sensitivity.foodDeltas.map((f) => `${f >= 0 ? `+${f}` : f}pp Food`);

  const heatmapData: Array<[number, number, number]> = [];
  let minVal = Infinity;
  let maxVal = -Infinity;

  if (matrixMode === 'tx_capex') {
    sensitivity.txVsCapexMatrix.forEach((row, yIdx) => {
      row.forEach((cell, xIdx) => {
        const valM = Number((cell.npvIdr / 1e6).toFixed(0));
        minVal = Math.min(minVal, valM);
        maxVal = Math.max(maxVal, valM);
        heatmapData.push([xIdx, yIdx, valM]);
      });
    });
  } else {
    sensitivity.foodVsRentMatrix.forEach((row, yIdx) => {
      row.forEach((cell, xIdx) => {
        const valM = Number((cell.npvIdr / 1e6).toFixed(0));
        minVal = Math.min(minVal, valM);
        maxVal = Math.max(maxVal, valM);
        heatmapData.push([xIdx, yIdx, valM]);
      });
    });
  }

  // Required Chart 7: Scenario Sensitivity Heatmap
  const heatmapOption = {
    tooltip: {
      position: 'top' as const,
      formatter: (p: unknown) => {
        const val = (p as { value?: [number, number, number] })?.value ?? [0, 0, 0];
        return `${xLabels[val[0]]} × ${yLabels[val[1]]}<br/><b>NPV: IDR ${val[2]}M</b>`;
      },
    },
    grid: { left: 100, right: 32, top: 20, bottom: 52 },
    xAxis: { type: 'category' as const, data: xLabels, splitArea: { show: true }, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'category' as const, data: yLabels, splitArea: { show: true }, axisLabel: { fontSize: 10 } },
    visualMap: {
      min: minVal,
      max: maxVal,
      calculable: true,
      orient: 'horizontal' as const,
      left: 'center' as const,
      bottom: 0,
      inRange: { color: ['#dc2626', '#f59e0b', '#10b981', '#047857'] },
    },
    series: [
      {
        name: 'NPV (M (Rp))',
        type: 'heatmap' as const,
        data: heatmapData,
        label: {
          show: true,
          formatter: (p: unknown) => {
            const val = (p as { value?: [number, number, number] })?.value;
            return `${val?.[2] ?? 0}M`;
          },
          fontSize: 11,
        },
      },
    ],
  };

  // Tornado NPV Sensitivity Chart
  const tornadoSorted = [...sensitivity.tornado].reverse();
  const tornadoOption = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 165, right: 28, top: 32, bottom: 26 },
    xAxis: { type: 'value' as const, name: 'NPV Swing vs Base (M)', axisLabel: { fontSize: 10, formatter: '{value}M' } },
    yAxis: { type: 'category' as const, data: tornadoSorted.map((t) => t.driver), axisLabel: { fontSize: 10 } },
    series: [
      {
        name: 'Downside Impact (M)',
        type: 'bar' as const,
        stack: 'tornado',
        itemStyle: { color: '#dc2626' },
        data: tornadoSorted.map((t) => Number((t.lowDeltaNpvIdr / 1e6).toFixed(1))),
      },
      {
        name: 'Upside Impact (M)',
        type: 'bar' as const,
        stack: 'tornado',
        itemStyle: { color: '#059669' },
        data: tornadoSorted.map((t) => Number((t.highDeltaNpvIdr / 1e6).toFixed(1))),
      },
    ],
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-2 font-mono text-slate-600 dark:text-slate-300">
          <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
          Base Case Standalone NPV: <span className="font-semibold text-slate-900 dark:text-white">{formatIDR(sensitivity.baseNpvIdr, true)}</span>
        </div>
        <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setMatrixMode('tx_capex')}
            className={`px-3 py-1 rounded text-xs font-medium ${matrixMode === 'tx_capex' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Tx Volume × CAPEX Overrun
          </button>
          <button
            type="button"
            onClick={() => setMatrixMode('food_rent')}
            className={`px-3 py-1 rounded text-xs font-medium ${matrixMode === 'food_rent' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Food Cost Δpp × Lease Rent
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Scenario Sensitivity Heatmap (Two-Way NPV Matrix, Rp M)"
          subtitle="Visualizes feasibility tipping points across simultaneous cost & revenue stress."
        >
          <EChartBox option={heatmapOption} height={310} darkMode={darkMode} ariaLabel="2D sensitivity heatmap showing NPV across scenario dimensions" />
        </SectionCard>

        <SectionCard
          title="Tornado Driver Sensitivity Ranking (NPV Impact Swing)"
          subtitle="Ranks financial drivers by single-factor NPV sensitivity vs Base Case."
        >
          <EChartBox option={tornadoOption} height={310} darkMode={darkMode} ariaLabel="Tornado horizontal bar chart ranking NPV sensitivity drivers" />
        </SectionCard>
      </div>
    </div>
  );
}
