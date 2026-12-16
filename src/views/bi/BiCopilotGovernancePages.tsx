import { useState } from 'react';
import type {
  BiCopilotResponse,
  BiDataScope,
  BiHealthResponse,
  BiOverviewResponse,
  BiScenarioResponse,
  CalcVersion,
  ScenarioType,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable } from '../../components/DataTable';
import { BookOpen, CheckCircle2, Play, ShieldCheck, Sliders, Sparkles, XCircle } from 'lucide-react';

interface GovernanceProps {
  overview: BiOverviewResponse;
  health: BiHealthResponse | null;
  scope: BiDataScope;
  outletId: number | null;
  version: CalcVersion;
  scenario: ScenarioType;
  activeRole: UserRole;
  darkMode: boolean;
  onRefresh: () => void;
}

export function BiScenarioSimulatorPage({
  outletId,
  version,
  scenario,
  darkMode,
}: Pick<GovernanceProps, 'outletId' | 'version' | 'scenario' | 'darkMode'>) {
  const [preset, setPreset] = useState<ScenarioType>(scenario);
  const [ingDelta, setIngDelta] = useState(0);
  const [volDelta, setVolDelta] = useState(0);
  const [priceDelta, setPriceDelta] = useState(0);
  const [laborDelta, setLaborDelta] = useState(0);
  const [rentDelta, setRentDelta] = useState(0);
  const [promoDelta, setPromoDelta] = useState(0);
  const [capexDelta, setCapexDelta] = useState(0);
  const [supplierSave, setSupplierSave] = useState(0);
  const [sim, setSim] = useState<BiScenarioResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const runSim = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<BiScenarioResponse>('/api/v1/bi/simulate', {
        method: 'POST',
        body: JSON.stringify({
          scenario: preset,
          version,
          outletId,
          ingredientPriceDeltaPct: ingDelta,
          salesVolumeDeltaPct: volDelta,
          sellingPriceDeltaPct: priceDelta,
          laborWageDeltaPct: laborDelta,
          rentDeltaPct: rentDelta,
          promoDiscountDeltaPct: promoDelta,
          newOutletCapexDeltaPct: capexDelta,
          supplierSwitchSavingsPct: supplierSave,
        }),
      });
      setSim(res);
    } finally {
      setBusy(false);
    }
  };

  const simChartOption = sim
    ? {
        tooltip: { trigger: 'axis' as const },
        legend: { data: ['Base EBITDA', 'Simulated EBITDA'], top: 0 },
        grid: { left: 56, right: 20, top: 36, bottom: 28 },
        xAxis: { type: 'category' as const, data: sim.monthlyComparison.map((m) => m.periodLabel) },
        yAxis: { type: 'value' as const },
        series: [
          { name: 'Base EBITDA', type: 'line' as const, data: sim.monthlyComparison.map((m) => m.baseEbitda), itemStyle: { color: '#64748b' } },
          { name: 'Simulated EBITDA', type: 'line' as const, data: sim.monthlyComparison.map((m) => m.simEbitda), itemStyle: { color: '#0f766e' } },
        ],
      }
    : {};

  return (
    <div className="space-y-4">
      <SectionCard
        title="Enterprise Scenario & What-If Simulator"
        subtitle="Powered directly by server/calculationEngine.ts:runFinancialModelEngine (single calculation truth)"
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs mb-4">
          <label className="space-y-1">
            <span className="text-slate-500">Scenario Preset</span>
            <select value={preset} onChange={(e) => setPreset(e.target.value as ScenarioType)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="BASE">BASE</option>
              <option value="UPSIDE">UPSIDE</option>
              <option value="DOWNSIDE">DOWNSIDE</option>
              <option value="STRESS">STRESS</option>
              <option value="CUSTOM">CUSTOM</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Ingredient Price Δ %</span>
            <input type="number" value={ingDelta} onChange={(e) => setIngDelta(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Sales Volume Δ %</span>
            <input type="number" value={volDelta} onChange={(e) => setVolDelta(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Menu Selling Price Δ %</span>
            <input type="number" value={priceDelta} onChange={(e) => setPriceDelta(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Labor Wage Δ %</span>
            <input type="number" value={laborDelta} onChange={(e) => setLaborDelta(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Outlet Lease Rent Δ %</span>
            <input type="number" value={rentDelta} onChange={(e) => setRentDelta(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Supplier Switch Savings %</span>
            <input type="number" value={supplierSave} onChange={(e) => setSupplierSave(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">CapEx Δ % / Promo pp</span>
            <div className="flex gap-1.5">
              <input type="number" value={capexDelta} onChange={(e) => setCapexDelta(Number(e.target.value))} title="CapEx %" className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <input type="number" value={promoDelta} onChange={(e) => setPromoDelta(Number(e.target.value))} title="Promo pp" className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
          </label>
        </div>

        <button onClick={runSim} disabled={busy} className="px-4 py-2 rounded bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5" /> {busy ? 'Simulating...' : 'Simulate Financial & Valuation Impact'}
        </button>

        {sim && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatCard label="Simulated 36M Revenue" value={formatIDR(sim.simulated.total36MRevenue, true)} subtext={`Δ ${formatIDR(sim.deltas.revenueDeltaIdr, true)}`} tone="primary" />
              <StatCard label="Simulated 36M EBITDA" value={formatIDR(sim.simulated.total36MEbitda, true)} subtext={`Margin ${formatPct(sim.simulated.ebitdaMarginPct)} (Δ ${formatIDR(sim.deltas.ebitdaDeltaIdr, true)})`} tone={sim.deltas.ebitdaDeltaIdr >= 0 ? 'success' : 'danger'} />
              <StatCard label="Simulated NPV" value={formatIDR(sim.simulated.npv, true)} subtext={`IRR ${formatPct(sim.simulated.irrPct)} · Δ ${formatIDR(sim.deltas.npvDeltaIdr, true)}`} tone="success" />
              <StatCard label="Min Cash & BEP" value={formatIDR(sim.simulated.minCashBalance, true)} subtext={`BEP ${formatNum(sim.simulated.breakEvenTxMonth)} tx/mo (Δ ${sim.deltas.breakEvenTxDelta})`} tone={sim.simulated.minCashBalance < 0 ? 'danger' : 'default'} />
            </div>
            <EChartBox option={simChartOption} height={260} darkMode={darkMode} />
          </div>
        )}
      </SectionCard>
    </div>
  );
}

export function BiCopilotAndApprovalsPage({ overview, scope, outletId, activeRole, darkMode, onRefresh }: GovernanceProps) {
  const [question, setQuestion] = useState('Analyze current actual revenue, prime cost ratio, and open operational anomalies. What actions require management approval?');
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState<BiCopilotResponse | null>(null);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'warning' | 'info'; msg: string } | null>(null);

  const handleAsk = async () => {
    setAsking(true);
    setBanner(null);
    try {
      const res = await apiFetch<BiCopilotResponse>('/api/v1/bi/copilot/query', {
        method: 'POST',
        body: JSON.stringify({ question, scope, outletId }),
      });
      setReply(res);
      setBanner({ tone: 'success', msg: `Gemini ${res.modelName} grounded analysis ready (${res.latencyMs} ms · ${res.rateLimitRemaining} queries remaining this min).` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'warning', msg: err instanceof Error ? err.message : 'Copilot unavailable.' });
      onRefresh();
    } finally {
      setAsking(false);
    }
  };

  const handleFeedback = async (helpful: boolean) => {
    if (!reply) return;
    await apiFetch('/api/v1/bi/copilot/feedback', {
      method: 'POST',
      body: JSON.stringify({ queryLogId: reply.queryLogId, rating: helpful ? 5 : 2, helpful }),
    });
    setBanner({ tone: 'info', msg: 'Thank you — analyst feedback logged to AI governance telemetry.' });
  };

  const handleRecDecision = async (id: number, decision: 'APPROVED' | 'REJECTED') => {
    setBanner(null);
    try {
      await apiFetch(`/api/v1/bi/recommendations/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          decisionNotes: `${decision} by ${activeRole} in AI Control Tower`,
        }),
      });
      setBanner({ tone: 'success', msg: `Recommendation #${id} marked ${decision} by human authority (${activeRole}).` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', msg: err instanceof Error ? err.message : 'Decision blocked by RBAC.' });
    }
  };

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} message={banner.msg} onDismiss={() => setBanner(null)} />}

      <SectionCard
        title="AI Management Copilot (Grounded Read-Only Advisor)"
        subtitle={`Gemini Model: gemini-4-hydrogen · Active Scope: ${scope} · PII Masked & Prompt-Injection Protected · API Status: ${overview.copilotGovernance.geminiConfigured ? 'CONFIGURED' : 'SECRET NOT SET (503 SAFE)'}`}
      >
        <div className="flex flex-wrap gap-2 mb-3">
          {[
            'Which outlets or channels are compressing EBITDA margin right now?',
            'Summarize open operational anomalies and distinguish correlation vs confirmed causation.',
            'What menu engineering & procurement changes yield the highest safe cash impact?',
          ].map((presetQ) => (
            <button
              key={presetQ}
              onClick={() => setQuestion(presetQ)}
              className="text-[11px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {presetQ}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask an executive business question grounded strictly in verified operational and financial tables..."
            className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            onClick={handleAsk}
            disabled={asking}
            className="px-4 py-2 rounded bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0"
          >
            <Sparkles className="w-4 h-4" /> {asking ? 'Analyzing...' : 'Ask Grounded Copilot'}
          </button>
        </div>

        {reply && (
          <div className="mt-4 space-y-3 p-4 rounded-lg border border-teal-200 dark:border-teal-900/60 bg-teal-50/40 dark:bg-teal-950/20 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-teal-800 dark:text-teal-300">Structured 9-Section Executive Synthesis</span>
              <div className="flex items-center gap-2">
                <button onClick={() => handleFeedback(true)} className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[11px]">Helpful</button>
                <button onClick={() => handleFeedback(false)} className="px-2 py-0.5 rounded bg-slate-600 text-white text-[11px]">Needs Tuning</button>
              </div>
            </div>
            <p className="text-slate-900 dark:text-slate-100 font-medium">{reply.structuredResponse.executiveSummary}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-emerald-700 mb-1">[FACTUAL DATA]</div>
                <ul className="list-disc pl-4 space-y-1">{reply.structuredResponse.factualData.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-blue-700 mb-1">[CALCULATED RESULT]</div>
                <ul className="list-disc pl-4 space-y-1">{reply.structuredResponse.calculatedResults.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-amber-700 mb-1">[POTENTIAL EXPLANATION]</div>
                <ul className="list-disc pl-4 space-y-1">{reply.structuredResponse.potentialExplanations.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
              <div className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-teal-700 mb-1">[RECOMMENDATION]</div>
                <ul className="list-disc pl-4 space-y-1">{reply.structuredResponse.recommendations.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            </div>

            <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <div className="font-bold text-amber-800 dark:text-amber-300">[UNVERIFIED ASSUMPTION] & Risk Impact</div>
              <p className="mt-0.5">{reply.structuredResponse.riskImpact}</p>
              <ul className="list-disc pl-4 mt-1">{reply.structuredResponse.unverifiedAssumptions.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>

            <div className="text-[11px] text-slate-500">
              Citations: {reply.structuredResponse.citations.join(' · ')}
            </div>

            {reply.structuredResponse.chartSuggestion && reply.structuredResponse.chartSuggestion.labels.length > 0 && (
              <EChartBox
                height={200}
                darkMode={darkMode}
                option={{
                  title: { text: reply.structuredResponse.chartSuggestion.title, textStyle: { fontSize: 12 } },
                  tooltip: { trigger: 'axis' as const },
                  xAxis: { type: 'category' as const, data: reply.structuredResponse.chartSuggestion.labels },
                  yAxis: { type: 'value' as const },
                  series: [{ type: 'bar' as const, data: reply.structuredResponse.chartSuggestion.values, itemStyle: { color: '#0f766e' } }],
                }}
              />
            )}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Prescriptive Decision Queue (Human-in-the-Loop Enforcement)"
        subtitle="AI recommends — authorized human managers approve or reject. AI never executes journals, payments, refunds, payroll, or POs."
      >
        <DataTable
          rows={overview.recommendations}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.rec_code}</span> },
            { key: 'cat', header: 'Domain', render: (r) => <span className="text-xs font-semibold">{r.category}</span> },
            {
              key: 'title',
              header: 'Prescriptive Proposal & Grounding',
              render: (r) => (
                <div className="text-xs max-w-md space-y-0.5">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{r.title}</div>
                  <div className="text-slate-600 dark:text-slate-400">{r.factual_basis}</div>
                  <div className="text-amber-700 dark:text-amber-400">{r.risk_note}</div>
                </div>
              ),
            },
            { key: 'impact', header: 'Est. Impact', align: 'right', render: (r) => formatIDR(r.calculated_impact_idr, true) },
            {
              key: 'status',
              header: 'Human Approval',
              render: (r) =>
                r.status === 'PENDING_APPROVAL' ? (
                  <div className="flex gap-1.5">
                    <button onClick={() => handleRecDecision(r.id, 'APPROVED')} className="px-2 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Approve
                    </button>
                    <button onClick={() => handleRecDecision(r.id, 'REJECTED')} className="px-2 py-1 rounded bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800 flex items-center gap-1">
                      <XCircle className="w-3 h-3" /> Reject
                    </button>
                  </div>
                ) : (
                  <div className="text-xs">
                    <StatusIndicator kind={r.status === 'APPROVED' ? 'success' : 'danger'} label={r.status} />
                    <div className="text-[10px] text-slate-400 mt-0.5">{r.decided_by} ({r.decided_role})</div>
                  </div>
                ),
            },
          ]}
        />
      </SectionCard>
    </div>
  );
}

export function BiModelMonitoringPage({ overview }: { overview: BiOverviewResponse }) {
  return (
    <div className="space-y-4">
      <SectionCard title="Forecast Model Registry & Walk-Forward Drift Monitor" subtitle="Tracks MAE, RMSE, MAPE, Bias %, and insufficient-data safety blocks">
        <DataTable
          rows={overview.forecasting.evaluations}
          rowKey={(r) => r.id}
          emptyTitle="No model evaluations recorded yet"
          emptyDescription="Run any forecast in Demand Forecasting to populate backtest accuracy metrics."
          columns={[
            { key: 'code', header: 'Model', render: (r) => <span className="font-mono text-xs">{r.model_code}</span> },
            { key: 'dom', header: 'Domain', render: (r) => r.target_domain },
            { key: 'n', header: 'Samples', align: 'right', render: (r) => String(r.sample_count) },
            { key: 'mae', header: 'MAE', align: 'right', render: (r) => formatNum(r.mae, 2) },
            { key: 'rmse', header: 'RMSE', align: 'right', render: (r) => formatNum(r.rmse, 2) },
            { key: 'mape', header: 'MAPE %', align: 'right', render: (r) => formatPct(r.mape_pct, 2) },
            {
              key: 'drift',
              header: 'Drift Status',
              render: (r) => (
                <StatusIndicator
                  kind={r.drift_status === 'HEALTHY' ? 'success' : r.drift_status === 'DRIFT_DETECTED' ? 'danger' : 'warning'}
                  label={r.drift_status}
                />
              ),
            },
          ]}
        />
      </SectionCard>

      <SectionCard title="AI Copilot Audit, Security & Rate-Limit Log" subtitle="Every prompt injection block, API status, and latency trace">
        <DataTable
          rows={overview.copilotGovernance.queryLogs}
          rowKey={(r) => r.id}
          emptyTitle="No Copilot queries logged yet"
          columns={[
            { key: 'actor', header: 'Actor', render: (r) => `${r.actor_name} (${r.actor_role})` },
            { key: 'q', header: 'Question', render: (r) => <span className="text-xs line-clamp-2 max-w-md">{r.question_text}</span> },
            { key: 'scope', header: 'Scope', render: (r) => <span className="font-mono text-xs">{r.data_scope}</span> },
            { key: 'inj', header: 'Injection Guard', render: (r) => <StatusIndicator kind={r.injection_flagged ? 'danger' : 'success'} label={r.injection_flagged ? 'BLOCKED' : 'CLEAN'} /> },
            { key: 'status', header: 'Status', render: (r) => r.status },
            { key: 'lat', header: 'Latency', align: 'right', render: (r) => `${r.latency_ms} ms` },
          ]}
        />
      </SectionCard>
    </div>
  );
}

export function BiDataQualityAndGovernancePage({ overview, health, onRefresh }: Pick<GovernanceProps, 'overview' | 'health' | 'onRefresh'>) {
  const [suiteOut, setSuiteOut] = useState<{
    status: string;
    passedCount: number;
    totalTests: number;
    results: Array<{ id: string; testName: string; status: 'PASS' | 'FAIL'; detail: string }>;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const runQualityScan = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/bi/quality/scan', { method: 'POST', body: JSON.stringify({}) });
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const runTests = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<typeof suiteOut>('/api/v1/bi/run-acceptance-tests', { method: 'POST', body: JSON.stringify({}) });
      setSuiteOut(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="BI Control Health"
          value={health?.status ?? 'LOADING'}
          subtext="Module RASAOPS_BI_COPILOT"
          tone={health?.status === 'HEALTHY' ? 'success' : 'warning'}
        />
        <StatCard label="KPI Governance Metrics" value={String(health?.metrics.metricDefinitionsCount ?? 0)} subtext="Centralized definitions" tone="primary" />
        <StatCard label="Synthetic Leaks" value={String(health?.metrics.syntheticIsolationLeakCount ?? 0)} subtext="Must strictly equal 0" tone={(health?.metrics.syntheticIsolationLeakCount ?? 0) === 0 ? 'success' : 'danger'} />
        <StatCard label="Auto-Execute Violations" value={String(health?.metrics.autoExecuteViolations ?? 0)} subtext="Read-only AI guard" tone={(health?.metrics.autoExecuteViolations ?? 0) === 0 ? 'success' : 'danger'} />
      </div>

      <SectionCard
        title="Data Quality & Cross-Module Integrity Center"
        subtitle="Verifies POS-to-GL parity, BOM completeness, warehouse stock consistency, and actual vs synthetic isolation"
        headerRight={
          <div className="flex gap-2">
            <button onClick={runQualityScan} disabled={busy} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold hover:opacity-90">
              Re-Scan Data Quality
            </button>
            <button onClick={runTests} disabled={busy} className="px-3 py-1.5 rounded bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 flex items-center gap-1">
              <Play className="w-3.5 h-3.5" /> Run 11-Test BI Suite
            </button>
          </div>
        }
      >
        <DataTable
          rows={overview.dataQuality.checks}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Check Code', render: (r) => <span className="font-mono text-xs">{r.check_code}</span> },
            { key: 'name', header: 'Control Rule', render: (r) => <span className="font-semibold text-xs">{r.check_name}</span> },
            { key: 'dom', header: 'Domain', render: (r) => r.source_domain },
            { key: 'status', header: 'Result', render: (r) => <StatusIndicator kind={r.status === 'PASS' ? 'success' : r.status === 'WARN' ? 'warning' : 'danger'} label={r.status} /> },
            { key: 'detail', header: 'Audit Detail', render: (r) => <span className="text-xs">{r.detail}</span> },
          ]}
        />

        {suiteOut && (
          <div className="mt-4 p-3 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20">
            <div className="font-bold text-xs flex items-center justify-between mb-2">
              <span className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4" /> Savepoint-Isolated BI & Copilot Acceptance Suite ({suiteOut.passedCount}/{suiteOut.totalTests} {suiteOut.status})
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {suiteOut.results.map((t) => (
                <div key={t.id} className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between font-semibold">
                    <span>{t.id} · {t.testName}</span>
                    <StatusIndicator kind={t.status === 'PASS' ? 'success' : 'danger'} label={t.status} />
                  </div>
                  <p className="text-slate-500 mt-0.5">{t.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Centralized KPI Semantic Dictionary" subtitle="Single governed metric definitions across RasaOps modules">
        <DataTable
          rows={overview.dataQuality.metricDefinitions}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Metric Code', render: (r) => <span className="font-mono text-xs">{r.metric_code}</span> },
            { key: 'name', header: 'Name', render: (r) => <span className="font-semibold text-xs">{r.metric_name}</span> },
            { key: 'src', header: 'Source Module', render: (r) => r.source_module },
            { key: 'formula', header: 'Formula Specification', render: (r) => <span className="text-xs">{r.formula_spec}</span> },
          ]}
        />
      </SectionCard>

      <SectionCard title="Architecture, Model, API & Security Reference" subtitle="Production governance documentation">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold flex items-center gap-1"><BookOpen className="w-3.5 h-3.5 text-teal-700" /> Data Isolation & Financial Engine</div>
            <p className="text-slate-600 dark:text-slate-400">
              All BI actual KPIs filter <code className="font-mono">COALESCE(is_synthetic, 0) = 0</code>. Synthetic data requires explicit <code className="font-mono">INCLUDE_SYNTHETIC</code> scope toggle. Scenario simulation delegates 100% to <code className="font-mono">runFinancialModelEngine</code>.
            </p>
          </div>
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-bold flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-teal-700" /> Security, RBAC & Copilot API</div>
            <p className="text-slate-600 dark:text-slate-400">
              Endpoints under <code className="font-mono">/api/v1/bi/*</code> enforce role authorization, 15/min sliding rate limits, prompt-injection rejection (HTTP 403), PII masking, and strict read-only AI boundaries (human approval mandatory).
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
