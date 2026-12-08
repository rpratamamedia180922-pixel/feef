import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import { Activity, Dice5, Flame, Play, Plus, Save, ShieldAlert, Sliders } from 'lucide-react';

interface TornadoItem {
  driver: string;
  lowLabel: string;
  highLabel: string;
  lowDeltaNpv: number;
  highDeltaNpv: number;
  swingNpv: number;
}

interface CustomScenarioConfig {
  tx_mult: number;
  aov_mult: number;
  food_cost_delta_pct: number;
  labor_mult: number;
  rent_mult: number;
  capex_mult: number;
  wacc_delta_pct: number;
  notes: string;
}

interface StressResult {
  base: { ebitda: number; fcff: number; npv: number; minCash: number; irrPct: number };
  stressed: { ebitda: number; fcff: number; npv: number; minCash: number; irrPct: number };
  deltas: { ebitdaDelta: number; fcffDelta: number; npvDelta: number; cashShortfallMonths: number; cashShortfallAmount: number };
}

interface RiskRow {
  id: number;
  risk_code: string;
  risk_title: string;
  category: string;
  owner: string;
  probability_1_5: number;
  impact_1_5: number;
  mitigation: string;
  action_plan: string;
  due_date: string;
  status: string;
  residual_score: number;
}

interface RiskOverview {
  sensitivity: {
    txScales: number[];
    foodDeltas: number[];
    matrix: Array<Array<{ txMult: number; foodDelta: number; ebitda: number; equityValue: number }>>;
  };
  tornado?: { baseNpv: number; baseEbitda: number; items: TornadoItem[] };
  customConfig?: CustomScenarioConfig;
  scenarios: Array<{
    scenario: string;
    revenue36M: number;
    ebitda36M: number;
    ebitdaMarginPct: number;
    netIncome36M: number;
    minCash: number;
    endingCash: number;
    enterpriseValue: number;
    equityValue: number;
    irrPct: number;
  }>;
  risks: RiskRow[];
  monteCarloRuns: Array<{
    id: number;
    run_name: string;
    is_source_snapshot: number;
    simulation_count: number;
    seed: number;
    distribution_type?: string;
    correlation_strength?: number;
    p5_npv: number;
    p10_npv: number;
    p25_npv: number;
    median_npv: number;
    p75_npv: number;
    p90_npv: number;
    p95_npv: number;
    prob_npv_below_zero: number;
    prob_cash_shortfall: number;
    mean_irr: number;
    histogram_json: string;
    created_at: string;
  }>;
}

export function ScenarioRiskLabView({ darkMode, onChanged }: { darkMode: boolean; onChanged?: () => void }) {
  const [data, setData] = useState<RiskOverview | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<number | null>(null);
  const [runningMc, setRunningMc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [customCfg, setCustomCfg] = useState<CustomScenarioConfig>({
    tx_mult: 1.0,
    aov_mult: 1.0,
    food_cost_delta_pct: 0,
    labor_mult: 1.0,
    rent_mult: 1.0,
    capex_mult: 1.0,
    wacc_delta_pct: 0,
    notes: 'Custom management scenario',
  });

  const [stressForm, setStressForm] = useState({
    salesDeclinePct: 25,
    foodSpikePct: 3.5,
    rentHikePct: 12,
    waccHikePct: 2.0,
  });
  const [stressRes, setStressRes] = useState<StressResult | null>(null);

  const [mcForm, setMcForm] = useState({
    runName: 'Live Stress Calibration Run',
    simulationCount: 1000,
    seed: 2026,
    txVol: 0.14,
    aovVol: 0.06,
    foodVol: 0.05,
    rentVol: 0.04,
    capexVol: 0.08,
    distribution_type: 'NORMAL',
    correlation_strength: 0.25,
  });

  const [riskDrafts, setRiskDrafts] = useState<Record<number, { prob: string; imp: string; status: string; owner: string }>>({});
  const [newRisk, setNewRisk] = useState({
    risk_code: '',
    risk_title: '',
    category: 'Supply Chain',
    owner: 'Head of Ops',
    probability_1_5: 3,
    impact_1_5: 4,
    mitigation: '',
    action_plan: '',
    due_date: '2027-03-31',
  });

  const load = async () => {
    const res = await apiFetch<RiskOverview>('/api/v1/risk/overview');
    setData(res);
    if (res.customConfig) setCustomCfg(res.customConfig);
    if (!selectedRunId && res.monteCarloRuns.length > 0) setSelectedRunId(res.monteCarloRuns[0].id);
    const rd: Record<number, { prob: string; imp: string; status: string; owner: string }> = {};
    for (const r of res.risks) {
      rd[r.id] = { prob: String(r.probability_1_5), imp: String(r.impact_1_5), status: r.status, owner: r.owner };
    }
    setRiskDrafts(rd);
  };

  const runStress = async (payload = stressForm) => {
    const res = await apiFetch<StressResult>('/api/v1/risk/stress-test', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStressRes(res);
  };

  useEffect(() => {
    load();
    runStress();
  }, []);

  const handleSaveCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/risk/custom-scenario', {
        method: 'PUT',
        body: JSON.stringify(customCfg),
      });
      setNotice('Custom Scenario parameters saved — switch top toolbar Scenario to CUSTOM to inspect full 36M statements.');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save custom scenario');
    }
  };

  const handleRunMc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRunningMc(true);
    try {
      const created = await apiFetch<{ id: number }>('/api/v1/risk/monte-carlo', {
        method: 'POST',
        body: JSON.stringify(mcForm),
      });
      await load();
      setSelectedRunId(created.id);
      setNotice(`Completed ${mcForm.simulationCount} Monte Carlo iterations (Seed ${mcForm.seed}, ${mcForm.distribution_type}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Monte Carlo failed');
    } finally {
      setRunningMc(false);
    }
  };

  const handleUpdateRisk = async (id: number) => {
    const d = riskDrafts[id];
    if (!d) return;
    setError(null);
    try {
      const prob = Math.min(5, Math.max(1, Number(d.prob)));
      const imp = Math.min(5, Math.max(1, Number(d.imp)));
      await apiFetch(`/api/v1/risk/register/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          probability_1_5: prob,
          impact_1_5: imp,
          status: d.status,
          owner: d.owner,
          residual_score: Math.max(1, Math.round(prob * imp * 0.6)),
        }),
      });
      setNotice('Updated enterprise risk score & control status.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update risk');
    }
  };

  const handleAddRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/risk/register', { method: 'POST', body: JSON.stringify(newRisk) });
      setNotice(`Added risk ${newRisk.risk_code} to Enterprise Risk Register.`);
      setNewRisk({ risk_code: '', risk_title: '', category: 'Supply Chain', owner: 'Head of Ops', probability_1_5: 3, impact_1_5: 4, mitigation: '', action_plan: '', due_date: '2027-03-31' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create risk');
    }
  };

  if (!data) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-8 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
      </div>
    );
  }

  const activeRun = data.monteCarloRuns.find((r) => r.id === selectedRunId) ?? data.monteCarloRuns[0];
  let histBins: Array<{ bin: string; count: number }> = [];
  if (activeRun) {
    try {
      histBins = JSON.parse(activeRun.histogram_json);
    } catch {
      histBins = [];
    }
  }

  const mcHistOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 48, right: 20, top: 24, bottom: 30 },
    xAxis: { type: 'category' as const, data: histBins.map((b) => b.bin), axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10 } },
    series: [
      {
        name: 'Simulations',
        type: 'bar' as const,
        data: histBins.map((b) => ({ value: b.count, itemStyle: { color: b.bin.startsWith('<') ? '#DC2626' : '#1D4ED8' } })),
        barWidth: '58%',
      },
    ],
  };

  const scenarioCompareOption = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['36M EBITDA', 'Equity Value'], top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 55, right: 20, top: 34, bottom: 28 },
    xAxis: { type: 'category' as const, data: data.scenarios.map((s) => s.scenario), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(1)}B` } },
    series: [
      { name: '36M EBITDA', type: 'bar' as const, data: data.scenarios.map((s) => Math.round(s.ebitda36M)), itemStyle: { color: '#2563EB' } },
      { name: 'Equity Value', type: 'bar' as const, data: data.scenarios.map((s) => Math.round(s.equityValue)), itemStyle: { color: '#15803D' } },
    ],
  };

  const tornadoItems = [...(data.tornado?.items ?? [])].reverse();
  const tornadoChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 175, right: 24, top: 32, bottom: 26 },
    xAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e9).toFixed(1)}B` } },
    yAxis: { type: 'category' as const, data: tornadoItems.map((i) => i.driver), axisLabel: { fontSize: 10 } },
    series: [
      { name: 'Downside Shock (Δ NPV)', type: 'bar' as const, stack: 'tornado', itemStyle: { color: '#dc2626' }, data: tornadoItems.map((i) => Math.round(i.lowDeltaNpv)) },
      { name: 'Upside Shock (Δ NPV)', type: 'bar' as const, stack: 'tornado', itemStyle: { color: '#059669' }, data: tornadoItems.map((i) => Math.round(i.highDeltaNpv)) },
    ],
  };

  const hasScenarioRevenue = data.scenarios.some((s) => s.revenue36M > 0);
  const highRiskCount = data.risks.filter((r) => r.probability_1_5 * r.impact_1_5 >= 12).length;

  const riskMatrixOption = {
    tooltip: {
      trigger: 'item' as const,
      formatter: (params: unknown) => {
        const p = params as { data?: { code: string; title: string; owner: string; score: number; value: [number, number, number] } };
        if (!p.data) return '';
        return `${p.data.code}: ${p.data.title}<br/>Prob ${p.data.value[0]}/5 · Impact ${p.data.value[1]}/5 · Score ${p.data.score}<br/>Owner: ${p.data.owner}`;
      },
    },
    grid: { left: 52, right: 24, top: 24, bottom: 38 },
    xAxis: { type: 'value' as const, name: 'Probability (1–5)', nameLocation: 'middle' as const, nameGap: 22, min: 0.5, max: 5.5, interval: 1, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, name: 'Impact (1–5)', min: 0.5, max: 5.5, interval: 1, axisLabel: { fontSize: 10 } },
    series: [
      {
        type: 'scatter' as const,
        symbolSize: (val: number[]) => 16 + (val[2] ?? 10) * 1.1,
        data: data.risks.map((r, idx) => {
          const score = r.probability_1_5 * r.impact_1_5;
          const jitter = ((idx % 3) - 1) * 0.08;
          return {
            code: r.risk_code,
            title: r.risk_title,
            owner: r.owner,
            score,
            value: [Number((r.probability_1_5 + jitter).toFixed(2)), Number((r.impact_1_5 - jitter).toFixed(2)), score],
            itemStyle: { color: score >= 15 ? '#dc2626' : score >= 9 ? '#d97706' : '#059669', opacity: 0.88 },
          };
        }),
        markLine: { silent: true, lineStyle: { type: 'dashed' as const, color: '#94a3b8' }, data: [{ xAxis: 3 }, { yAxis: 3 }] },
      },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 13 · Worksheets 110_Scenario_Engine – 114_Monte_Carlo"
        title="Scenario Engine, Custom Drivers, Tornado Sensitivity, Stress Test & Monte Carlo Lab"
        subtitle="Full Scenario Configurator (incl. CUSTOM Regime), Interactive Stress Shock Runner, Editable Risk Register & Stochastic Simulator"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Stochastic Risk & Scenario Modeling Workflow (110_Scenario_Engine → 114_Monte_Carlo)"
        subtitle="Deterministic shocks (Base/Upside/Downside/Stress/Custom), Tornado driver ranking, and seeded Monte Carlo runs quantify tail risk."
        steps={[
          { id: 'rsk-1', stepNumber: '01 · SCENARIOS', title: '5-Regime + Custom Suite', subtitle: 'Evaluates Base, Upside, Downside, Stress & Custom P&L/DCF.', metric: `${data.scenarios.length} Scenarios`, metricNote: 'Full 36M DCF revaluation', tone: 'primary', icon: <Sliders className="w-4 h-4" /> },
          { id: 'rsk-2', stepNumber: '02 · TORNADO & STRESS', title: 'Shock Break-Point Lab', subtitle: 'Ranks highest-leverage NPV drivers and tests liquidity survival.', metric: stressRes ? `${stressRes.deltas.cashShortfallMonths} Shortfall Mo` : 'Ready', metricNote: stressRes ? `NPV Δ ${formatIDR(stressRes.deltas.npvDelta, true)}` : 'Run stress shock', tone: stressRes && stressRes.deltas.cashShortfallMonths > 0 ? 'danger' : 'warning', icon: <Flame className="w-4 h-4" /> },
          { id: 'rsk-3', stepNumber: '03 · MONTE CARLO', title: 'Seeded Stochastic Engine', subtitle: 'Configurable distribution & correlation across N iterations.', metric: activeRun ? `${formatNum(activeRun.simulation_count)} Sims` : 'Ready', metricNote: activeRun ? `Median NPV ${formatIDR(activeRun.median_npv, true)}` : 'Run simulation below', tone: 'neutral', icon: <Dice5 className="w-4 h-4" /> },
          { id: 'rsk-4', stepNumber: '04 · RISK REGISTER', title: 'Editable Risk Controls', subtitle: 'Interactive P×I scoring and owner accountability controls.', metric: `${data.risks.length} Active Risks`, metricNote: `${highRiskCount} high-severity (P×I ≥ 12)`, tone: highRiskCount > 0 ? 'warning' : 'success', icon: <ShieldAlert className="w-4 h-4" /> },
        ]}
      />

      {/* Custom Scenario Configurator + Interactive Stress Tester */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Custom Scenario Configurator (CUSTOM Mode)" subtitle="Configure multipliers below and select CUSTOM in the top toolbar to run all statements under your custom case.">
          <form onSubmit={handleSaveCustom} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label htmlFor="cs-tx" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tx Volume Mult</label>
              <input id="cs-tx" type="number" step="0.02" value={customCfg.tx_mult} onChange={(e) => setCustomCfg({ ...customCfg, tx_mult: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="cs-aov" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">AOV Mult</label>
              <input id="cs-aov" type="number" step="0.02" value={customCfg.aov_mult} onChange={(e) => setCustomCfg({ ...customCfg, aov_mult: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="cs-fc" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Food Cost Δ (pp)</label>
              <input id="cs-fc" type="number" step="0.2" value={customCfg.food_cost_delta_pct} onChange={(e) => setCustomCfg({ ...customCfg, food_cost_delta_pct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="cs-lab" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Labor Mult</label>
              <input id="cs-lab" type="number" step="0.02" value={customCfg.labor_mult} onChange={(e) => setCustomCfg({ ...customCfg, labor_mult: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="cs-rent" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Rent Mult</label>
              <input id="cs-rent" type="number" step="0.02" value={customCfg.rent_mult} onChange={(e) => setCustomCfg({ ...customCfg, rent_mult: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="cs-capex" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">CapEx Mult</label>
              <input id="cs-capex" type="number" step="0.02" value={customCfg.capex_mult} onChange={(e) => setCustomCfg({ ...customCfg, capex_mult: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="cs-wacc" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">WACC Δ (pp)</label>
              <input id="cs-wacc" type="number" step="0.25" value={customCfg.wacc_delta_pct} onChange={(e) => setCustomCfg({ ...customCfg, wacc_delta_pct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="flex items-end">
              <button type="submit" className="w-full min-h-[32px] inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Custom
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Interactive Multi-Shock Stress Test Runner (112_Stress_Test)">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runStress();
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label htmlFor="st-sales" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Sales Drop %</label>
                <input id="st-sales" type="number" step="1" value={stressForm.salesDeclinePct} onChange={(e) => setStressForm({ ...stressForm, salesDeclinePct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="st-food" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Food Spike (+pp)</label>
                <input id="st-food" type="number" step="0.5" value={stressForm.foodSpikePct} onChange={(e) => setStressForm({ ...stressForm, foodSpikePct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="st-rent" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Rent Hike %</label>
                <input id="st-rent" type="number" step="1" value={stressForm.rentHikePct} onChange={(e) => setStressForm({ ...stressForm, rentHikePct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="st-wacc" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">WACC Shock (+pp)</label>
                <input id="st-wacc" type="number" step="0.25" value={stressForm.waccHikePct} onChange={(e) => setStressForm({ ...stressForm, waccHikePct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              {stressRes ? (
                <div className="flex flex-wrap gap-4 font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-500">Stressed EBITDA</div>
                    <div className="font-semibold">{formatIDR(stressRes.stressed.ebitda, true)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Stressed Min Cash</div>
                    <div className={`font-semibold ${stressRes.stressed.minCash < 0 ? 'text-red-600' : ''}`}>{formatIDR(stressRes.stressed.minCash, true)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">NPV Shock Δ</div>
                    <div className="font-semibold text-red-600">{formatIDR(stressRes.deltas.npvDelta, true)}</div>
                  </div>
                </div>
              ) : (
                <span>Ready</span>
              )}
              <button type="submit" className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 bg-slate-900 dark:bg-blue-700 text-white rounded font-medium whitespace-nowrap">
                <Activity className="w-3.5 h-3.5" aria-hidden="true" /> Run Stress Test
              </button>
            </div>
          </form>
        </SectionCard>
      </div>

      {/* Scenario Comparison Table & Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard className="lg:col-span-2" title="Scenario Comparison Matrix (BASE · UPSIDE · DOWNSIDE · STRESS · CUSTOM)">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Scenario</th>
                  <th scope="col" className="py-2 text-right">36M Revenue</th>
                  <th scope="col" className="py-2 text-right">36M EBITDA</th>
                  <th scope="col" className="py-2 text-right">Margin %</th>
                  <th scope="col" className="py-2 text-right">Min Cash</th>
                  <th scope="col" className="py-2 text-right">Equity Value</th>
                  <th scope="col" className="py-2 text-right">IRR %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {data.scenarios.map((s) => (
                  <tr key={s.scenario}>
                    <td className="py-2.5 font-sans font-semibold">{s.scenario}</td>
                    <td className="py-2.5 text-right">{formatIDR(s.revenue36M, true)}</td>
                    <td className="py-2.5 text-right">{formatIDR(s.ebitda36M, true)}</td>
                    <td className="py-2.5 text-right">{formatPct(s.ebitdaMarginPct)}</td>
                    <td className={`py-2.5 text-right ${s.minCash < 0 ? 'text-red-700 dark:text-red-400 font-semibold' : ''}`}>{formatIDR(s.minCash, true)}</td>
                    <td className="py-2.5 text-right font-medium">{formatIDR(s.equityValue, true)}</td>
                    <td className="py-2.5 text-right">{formatPct(s.irrPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Scenario Valuation Impact">
          <EChartBox option={scenarioCompareOption} height={220} darkMode={darkMode} ariaLabel="Scenario 36M EBITDA and Equity Value comparison chart" isEmpty={!hasScenarioRevenue} />
        </SectionCard>
      </div>

      {/* Tornado Chart & 2-Way Sensitivity Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="One-Way Tornado Sensitivity Chart (Impact on Enterprise NPV)">
          <EChartBox
            option={tornadoChart}
            height={260}
            darkMode={darkMode}
            ariaLabel="Horizontal tornado sensitivity bar chart showing upside and downside NPV swing per financial driver"
            isEmpty={tornadoItems.length === 0 || !hasScenarioRevenue}
          />
        </SectionCard>

        <SectionCard title="2-Way Sensitivity Matrix: Equity Value (111_Sensitivity)" subtitle="Rows: Food Cost Δ (pp) · Columns: Transaction Volume Multiplier">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left font-sans">Food Cost Δ \ Tx Mult</th>
                  {data.sensitivity.txScales.map((tx) => (
                    <th key={tx} scope="col" className="py-2 text-right">{(tx * 100).toFixed(0)}%</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.sensitivity.matrix.map((row, rIdx) => (
                  <tr key={rIdx}>
                    <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                      {data.sensitivity.foodDeltas[rIdx] > 0 ? `+${data.sensitivity.foodDeltas[rIdx]}` : data.sensitivity.foodDeltas[rIdx]}pp
                    </td>
                    {row.map((cell) => {
                      const isBase = cell.txMult === 1 && cell.foodDelta === 0;
                      return (
                        <td
                          key={`${cell.txMult}-${cell.foodDelta}`}
                          className={`py-2 text-right px-1.5 ${
                            isBase ? 'bg-blue-50 dark:bg-blue-950/60 font-semibold text-blue-700 dark:text-blue-300' : cell.equityValue < 4e9 ? 'text-red-700 dark:text-red-400' : ''
                          }`}
                        >
                          {formatIDR(cell.equityValue, true)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {/* Executable Monte Carlo Simulator + Preserved Source Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Execute Seeded Monte Carlo Engine">
          <form onSubmit={handleRunMc} className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="col-span-2">
                <label htmlFor="mc-label" className="block text-slate-500 dark:text-slate-400 mb-1">Run Label</label>
                <input id="mc-label" value={mcForm.runName} onChange={(e) => setMcForm({ ...mcForm, runName: e.target.value })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="mc-sims" className="block text-slate-500 dark:text-slate-400 mb-1">Simulations</label>
                <input id="mc-sims" type="number" min={100} max={2500} value={mcForm.simulationCount} onChange={(e) => setMcForm({ ...mcForm, simulationCount: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label htmlFor="mc-seed" className="block text-slate-500 dark:text-slate-400 mb-1">Random Seed</label>
                <input id="mc-seed" type="number" value={mcForm.seed} onChange={(e) => setMcForm({ ...mcForm, seed: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label htmlFor="mc-dist" className="block text-slate-500 dark:text-slate-400 mb-1">Distribution</label>
                <select id="mc-dist" value={mcForm.distribution_type} onChange={(e) => setMcForm({ ...mcForm, distribution_type: e.target.value })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  <option value="NORMAL">NORMAL</option>
                  <option value="LOGNORMAL">LOGNORMAL</option>
                  <option value="TRIANGULAR">TRIANGULAR</option>
                </select>
              </div>
              <div>
                <label htmlFor="mc-corr" className="block text-slate-500 dark:text-slate-400 mb-1">Correlation (ρ)</label>
                <input id="mc-corr" type="number" step="0.05" min={0} max={0.9} value={mcForm.correlation_strength} onChange={(e) => setMcForm({ ...mcForm, correlation_strength: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label htmlFor="mc-txv" className="block text-slate-500 dark:text-slate-400 mb-1">Tx Vol (σ)</label>
                <input id="mc-txv" type="number" step="0.01" value={mcForm.txVol} onChange={(e) => setMcForm({ ...mcForm, txVol: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label htmlFor="mc-foodv" className="block text-slate-500 dark:text-slate-400 mb-1">Food Vol (σ)</label>
                <input id="mc-foodv" type="number" step="0.01" value={mcForm.foodVol} onChange={(e) => setMcForm({ ...mcForm, foodVol: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
              </div>
            </div>
            <button type="submit" disabled={runningMc} className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-50">
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {runningMc ? 'Running Simulation...' : 'Run Monte Carlo Simulation'}
            </button>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Saved Simulation History</div>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {data.monteCarloRuns.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRunId(r.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-xs border transition-colors ${
                      activeRun?.id === r.id ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-medium truncate">{r.run_name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {r.is_source_snapshot ? 'Original Snapshot' : `${r.distribution_type ?? 'NORMAL'} · Seed ${r.seed}`} · {formatNum(r.simulation_count)} sims
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </form>
        </SectionCard>

        <SectionCard className="lg:col-span-2">
          {activeRun ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{activeRun.run_name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeRun.is_source_snapshot ? 'Preserved Source Snapshot (114_Monte_Carlo)' : `${activeRun.distribution_type ?? 'NORMAL'} · Seed ${activeRun.seed} · ρ=${activeRun.correlation_strength ?? 0.25}`}{' '}
                    · {formatNum(activeRun.simulation_count)} iterations
                  </p>
                </div>
                <div className="flex gap-4 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">P(NPV &lt; 0): </span>
                    <span className="font-semibold text-red-700 dark:text-red-400">{formatPct(activeRun.prob_npv_below_zero)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">P(Cash Shortfall): </span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400">{formatPct(activeRun.prob_cash_shortfall)}</span>
                  </div>
                </div>
              </div>
              <EChartBox option={mcHistOption} height={220} darkMode={darkMode} ariaLabel="Monte Carlo NPV distribution histogram" isEmpty={histBins.length === 0} />
              <div className="grid grid-cols-4 md:grid-cols-7 gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-mono tabular-nums">
                {[
                  ['P5', activeRun.p5_npv],
                  ['P10', activeRun.p10_npv],
                  ['P25', activeRun.p25_npv],
                  ['Median', activeRun.median_npv],
                  ['P75', activeRun.p75_npv],
                  ['P90', activeRun.p90_npv],
                  ['P95', activeRun.p95_npv],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)}>
                    <div className="text-slate-500 dark:text-slate-400 text-[11px]">{lbl}</div>
                    <div className="font-medium">{formatIDR(Number(val), true)}</div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <EmptyState title="No Monte Carlo Simulation Runs Stored" description="Configure simulation iterations and seed on the left and click Run Monte Carlo Simulation, or restore baseline." />
          )}
        </SectionCard>
      </div>

      {/* Editable Risk Register & 5x5 Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="5×5 Enterprise Risk Heatmap (P × I)">
          <EChartBox option={riskMatrixOption} height={270} darkMode={darkMode} ariaLabel="5 by 5 enterprise risk matrix scatter plot of probability vs impact" isEmpty={data.risks.length === 0} />
        </SectionCard>

        <SectionCard className="lg:col-span-2" title="Editable Enterprise Risk Register (113_Risk_Analysis)">
          <form onSubmit={handleAddRisk} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end mb-4 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <label htmlFor="nr-rcode" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Code</label>
              <input id="nr-rcode" required value={newRisk.risk_code} onChange={(e) => setNewRisk({ ...newRisk, risk_code: e.target.value })} placeholder="RSK-08" className="w-full min-h-[30px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="nr-rtitle" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Risk Event</label>
              <input id="nr-rtitle" required value={newRisk.risk_title} onChange={(e) => setNewRisk({ ...newRisk, risk_title: e.target.value })} placeholder="Cold-Chain Power Disruption" className="w-full min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="nr-rowner" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Owner</label>
              <input id="nr-rowner" value={newRisk.owner} onChange={(e) => setNewRisk({ ...newRisk, owner: e.target.value })} className="w-full min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="nr-rmit" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Mitigation</label>
              <input id="nr-rmit" required value={newRisk.mitigation} onChange={(e) => setNewRisk({ ...newRisk, mitigation: e.target.value })} placeholder="Backup genset + FIFO" className="w-full min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="submit" className="min-h-[30px] inline-flex items-center justify-center gap-1 px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Risk
            </button>
          </form>

          {data.risks.length === 0 ? (
            <EmptyState compact title="No Risks Registered" description="Restore baseline to populate the QSR enterprise risk register." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Code & Risk</th>
                    <th scope="col" className="py-2 text-left">Owner</th>
                    <th scope="col" className="py-2 text-right">Prob (1–5)</th>
                    <th scope="col" className="py-2 text-right">Imp (1–5)</th>
                    <th scope="col" className="py-2 text-right">Score</th>
                    <th scope="col" className="py-2 text-left pl-3">Status</th>
                    <th scope="col" className="py-2 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.risks.map((r) => {
                    const d = riskDrafts[r.id] ?? { prob: String(r.probability_1_5), imp: String(r.impact_1_5), status: r.status, owner: r.owner };
                    const score = Number(d.prob) * Number(d.imp);
                    return (
                      <tr key={r.id}>
                        <td className="py-2">
                          <div className="font-medium">
                            <span className="font-mono text-slate-500 dark:text-slate-400 mr-1.5">{r.risk_code}</span>
                            {r.risk_title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.mitigation}</div>
                        </td>
                        <td className="py-2">
                          <label htmlFor={`rk-o-${r.id}`} className="sr-only">Owner for {r.risk_code}</label>
                          <input id={`rk-o-${r.id}`} value={d.owner} onChange={(e) => setRiskDrafts((p) => ({ ...p, [r.id]: { ...d, owner: e.target.value } }))} className="w-28 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                        </td>
                        <td className="py-2 text-right">
                          <label htmlFor={`rk-p-${r.id}`} className="sr-only">Probability for {r.risk_code}</label>
                          <input id={`rk-p-${r.id}`} type="number" min={1} max={5} value={d.prob} onChange={(e) => setRiskDrafts((p) => ({ ...p, [r.id]: { ...d, prob: e.target.value } }))} className="w-12 px-1.5 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                        </td>
                        <td className="py-2 text-right">
                          <label htmlFor={`rk-i-${r.id}`} className="sr-only">Impact for {r.risk_code}</label>
                          <input id={`rk-i-${r.id}`} type="number" min={1} max={5} value={d.imp} onChange={(e) => setRiskDrafts((p) => ({ ...p, [r.id]: { ...d, imp: e.target.value } }))} className="w-12 px-1.5 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                        </td>
                        <td className="py-2 text-right font-mono font-semibold">
                          <StatusIndicator kind={score >= 15 ? 'danger' : score >= 9 ? 'warning' : 'success'} label={`${score}`} />
                        </td>
                        <td className="py-2 pl-3">
                          <label htmlFor={`rk-s-${r.id}`} className="sr-only">Status for {r.risk_code}</label>
                          <select id={`rk-s-${r.id}`} value={d.status} onChange={(e) => setRiskDrafts((p) => ({ ...p, [r.id]: { ...d, status: e.target.value } }))} className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                            <option value="ACTIVE">ACTIVE</option>
                            <option value="MITIGATED">MITIGATED</option>
                            <option value="MONITORING">MONITORING</option>
                          </select>
                        </td>
                        <td className="py-2 text-right">
                          <button type="button" onClick={() => handleUpdateRisk(r.id)} className="px-2 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded text-[11px] font-medium">
                            Save
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
