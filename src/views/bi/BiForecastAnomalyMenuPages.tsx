import { useState } from 'react';
import type { BiDataScope, BiMenuEngineeringItem, BiOverviewResponse } from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { AlertTriangle, LineChart, RefreshCw, ShieldAlert } from 'lucide-react';

interface SubProps {
  overview: BiOverviewResponse;
  scope: BiDataScope;
  outletId: number | null;
  darkMode: boolean;
  onRefresh: () => void;
}

interface ForecastRunOutput {
  runCode: string;
  domain: string;
  method: string;
  sampleSize: number;
  metrics: { mae: number; rmse: number; mapePct: number; r2Score: number; driftStatus: string };
  historicalSeries: Array<{ period: string; value: number }>;
  predictions: Array<{ stepIndex: number; targetPeriod: string; pointForecast: number; lowerCi: number; upperCi: number; unit: string }>;
  reorderInsights: Array<{
    ingredient_id: number;
    code: string;
    name: string;
    unit: string;
    warehouse_name: string;
    qty_on_hand: number;
    avg_daily_usage: number;
    lead_time_days: number;
    safety_stock: number;
    reorder_point: number;
    reorder_qty_policy: number;
    supplier_name: string | null;
  }>;
  explanation: string;
}

export function BiDemandForecastPage({ overview, scope, outletId, darkMode, onRefresh }: SubProps) {
  const [domain, setDomain] = useState('MONTHLY_SALES');
  const [method, setMethod] = useState('EXPONENTIAL_SMOOTHING');
  const [horizon, setHorizon] = useState(6);
  const [entityRef, setEntityRef] = useState('ALL');
  const [running, setRunning] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error' | 'warning'; msg: string } | null>(null);
  const [activeRun, setActiveRun] = useState<ForecastRunOutput | null>(null);

  const handleRunForecast = async () => {
    setRunning(true);
    setBanner(null);
    try {
      const res = await apiFetch<ForecastRunOutput>('/api/v1/bi/forecasts/run', {
        method: 'POST',
        body: JSON.stringify({ domain, method, scope, outletId, entityRef, horizonSteps: horizon }),
      });
      setActiveRun(res);
      setBanner({ tone: 'success', msg: `${res.runCode} completed (${res.sampleSize} observations · MAPE ${res.metrics.mapePct}% · Drift: ${res.metrics.driftStatus}).` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'warning', msg: err instanceof Error ? err.message : 'Forecast guard triggered.' });
      onRefresh();
    } finally {
      setRunning(false);
    }
  };

  const chartLabels = activeRun
    ? [...activeRun.historicalSeries.map((h) => h.period), ...activeRun.predictions.map((p) => p.targetPeriod)]
    : overview.forecasting.latestResults.map((r) => r.target_period);
  const chartPoints = activeRun
    ? [
        ...activeRun.historicalSeries.map((h) => h.value),
        ...activeRun.predictions.map((p) => p.pointForecast),
      ]
    : overview.forecasting.latestResults.map((r) => r.point_forecast);

  const option = {
    tooltip: { trigger: 'axis' as const },
    legend: { data: ['Point Forecast / Observed', 'Upper 95% CI', 'Lower 95% CI'], top: 0 },
    grid: { left: 60, right: 20, top: 36, bottom: 28 },
    xAxis: { type: 'category' as const, data: chartLabels },
    yAxis: { type: 'value' as const },
    series: [
      { name: 'Point Forecast / Observed', type: 'line' as const, smooth: true, data: chartPoints, itemStyle: { color: '#0f766e' } },
      ...(activeRun
        ? [
            {
              name: 'Upper 95% CI',
              type: 'line' as const,
              lineStyle: { type: 'dashed' as const },
              data: [...activeRun.historicalSeries.map(() => null), ...activeRun.predictions.map((p) => p.upperCi)],
              itemStyle: { color: '#94a3b8' },
            },
            {
              name: 'Lower 95% CI',
              type: 'line' as const,
              lineStyle: { type: 'dashed' as const },
              data: [...activeRun.historicalSeries.map(() => null), ...activeRun.predictions.map((p) => p.lowerCi)],
              itemStyle: { color: '#94a3b8' },
            },
          ]
        : []),
    ],
  };

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} message={banner.msg} onDismiss={() => setBanner(null)} />}
      <SectionCard title="Statistical Forecasting Workbench" subtitle="Walk-forward backtest + 95% CI + strict insufficient-data guard (HTTP 422 when sample below minimum)">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-4">
          <select value={domain} onChange={(e) => setDomain(e.target.value)} className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="MONTHLY_SALES">Monthly Consolidated Sales</option>
            <option value="DAILY_SALES">Daily POS Revenue</option>
            <option value="WEEKLY_SALES">Weekly Outlet Sales</option>
            <option value="PRODUCT_DEMAND">Product SKU Demand</option>
            <option value="INVENTORY_DEMAND">Ingredient Inventory Usage</option>
            <option value="WORKFORCE_DEMAND">Workforce Shift Demand</option>
            <option value="CASH_FLOW">Operating Cash Flow</option>
          </select>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="EXPONENTIAL_SMOOTHING">Exponential Smoothing</option>
            <option value="MOVING_AVERAGE">Moving Average</option>
            <option value="SEASONAL_DECOMPOSITION">Seasonal Decomposition</option>
            <option value="LINEAR_REGRESSION">Linear Regression</option>
            <option value="SARIMA_SEASONAL">SARIMA-Seasonal</option>
            <option value="GRADIENT_BOOST_TREND">Gradient Boosted Trend</option>
          </select>
          <input
            value={entityRef}
            onChange={(e) => setEntityRef(e.target.value)}
            placeholder="Entity filter (ALL or SKU/ING)"
            className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            min={1}
            max={30}
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <button
            onClick={handleRunForecast}
            disabled={running}
            className="px-3 py-2 rounded bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-1.5"
          >
            <LineChart className="w-3.5 h-3.5" /> {running ? 'Computing...' : 'Run Backtest & Forecast'}
          </button>
        </div>

        <EChartBox
          option={option}
          height={280}
          darkMode={darkMode}
          isEmpty={chartLabels.length === 0}
          emptyMessage="Run a statistical forecast above (domains with fewer than required historical periods are safely blocked by the no-fabrication guard)."
        />

        {activeRun && (
          <div className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs">
            <p className="font-semibold text-slate-900 dark:text-slate-100">{activeRun.explanation}</p>
            <div className="flex flex-wrap gap-4 mt-1 font-mono text-slate-600 dark:text-slate-400">
              <span>MAE: {formatNum(activeRun.metrics.mae, 2)}</span>
              <span>RMSE: {formatNum(activeRun.metrics.rmse, 2)}</span>
              <span>MAPE: {formatPct(activeRun.metrics.mapePct, 2)}</span>
              <span>R²: {activeRun.metrics.r2Score}</span>
              <span>Status: {activeRun.metrics.driftStatus}</span>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recent Forecast Execution Ledger" subtitle="Full backtest metrics & insufficient-data logs">
        <DataTable
          rows={overview.forecasting.runs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Run Code', render: (r) => <span className="font-mono text-xs">{r.run_code}</span> },
            { key: 'domain', header: 'Domain', render: (r) => r.target_domain },
            { key: 'method', header: 'Method', render: (r) => r.method_type },
            { key: 'samples', header: 'Samples', align: 'right', render: (r) => String(r.sample_size) },
            { key: 'mape', header: 'MAPE %', align: 'right', render: (r) => (r.mape_pct !== null ? formatPct(r.mape_pct, 2) : '—') },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <StatusIndicator
                  kind={r.status === 'COMPLETED' ? 'success' : r.status === 'INSUFFICIENT_DATA' ? 'warning' : 'danger'}
                  label={r.status}
                />
              ),
            },
          ]}
        />
      </SectionCard>
    </div>
  );
}

export function BiInventoryForecastPage({ overview, scope, outletId, onRefresh }: SubProps) {
  const [invRun, setInvRun] = useState<ForecastRunOutput | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const runInv = async () => {
    setMsg(null);
    try {
      const res = await apiFetch<ForecastRunOutput>('/api/v1/bi/forecasts/run', {
        method: 'POST',
        body: JSON.stringify({ domain: 'INVENTORY_DEMAND', method: 'MOVING_AVERAGE', scope, outletId, horizonSteps: 7 }),
      });
      setInvRun(res);
      onRefresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Insufficient inventory usage observations.');
    }
  };

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone="warning" message={msg} onDismiss={() => setMsg(null)} />}
      <SectionCard
        title="Ingredient Demand & Supplier Reorder Intelligence"
        subtitle="Connects historical inventory ledger consumption with supplier lead times & safety stock buffers"
        headerRight={
          <button onClick={runInv} className="px-3 py-1.5 rounded bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800">
            Run 7-Day Usage Forecast
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <StatCard label="Reorder Alerts Active" value={String(overview.operationsIntelligence.lowStockReorderCount)} subtext="Below warehouse reorder point" tone="warning" />
          <StatCard label="Waste Valuation" value={formatIDR(overview.executiveSummary.wasteCostIdr)} subtext="Approved & pending waste records" />
          <StatCard label="Forecast Horizon" value={invRun ? `${invRun.predictions.length} days` : 'Ready'} subtext={invRun ? `MAPE ${formatPct(invRun.metrics.mapePct)}` : 'Click Run to evaluate'} tone="primary" />
        </div>

        {invRun && invRun.reorderInsights.length > 0 && (
          <DataTable
            rows={invRun.reorderInsights}
            rowKey={(r) => `${r.ingredient_id}-${r.warehouse_name}`}
            columns={[
              { key: 'code', header: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
              { key: 'name', header: 'Ingredient', render: (r) => r.name },
              { key: 'wh', header: 'Warehouse', render: (r) => r.warehouse_name },
              { key: 'onhand', header: 'On Hand', align: 'right', render: (r) => `${formatNum(r.qty_on_hand, 1)} ${r.unit}` },
              { key: 'rop', header: 'Reorder Pt', align: 'right', render: (r) => formatNum(r.reorder_point, 1) },
              { key: 'lt', header: 'Lead Time', align: 'right', render: (r) => `${r.lead_time_days}d` },
              { key: 'sup', header: 'Preferred Supplier', render: (r) => r.supplier_name || 'Unassigned' },
            ]}
          />
        )}
      </SectionCard>
    </div>
  );
}

export function BiAnomalyDetectionPage({ overview, scope, outletId, onRefresh }: SubProps) {
  const [scanning, setScanning] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const handleScan = async () => {
    setScanning(true);
    setBanner(null);
    try {
      const res = await apiFetch<{ evaluatedCount: number; newlyInsertedCount: number }>('/api/v1/bi/anomalies/scan', {
        method: 'POST',
        body: JSON.stringify({ scope, outletId }),
      });
      setBanner({ tone: 'success', msg: `9-detector scan completed: ${res.evaluatedCount} conditions checked, ${res.newlyInsertedCount} new anomalies logged.` });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', msg: err instanceof Error ? err.message : 'Anomaly scan failed' });
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmCausal = async (id: number, decision: 'RESOLVED' | 'INVESTIGATING') => {
    try {
      await apiFetch(`/api/v1/bi/anomalies/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          status: decision,
          correlationVsCausation: decision === 'RESOLVED' ? 'CONFIRMED_CAUSAL' : 'CORRELATION_ONLY',
          resolutionNotes: decision === 'RESOLVED' ? 'Verified via physical operational investigation.' : 'Under active manager investigation.',
        }),
      });
      onRefresh();
    } catch (err: unknown) {
      setBanner({ tone: 'error', msg: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} message={banner.msg} onDismiss={() => setBanner(null)} />}
      <SectionCard
        title="9-Detector Operational & Financial Anomaly Radar"
        subtitle="Flags statistical signals strictly as CORRELATION_ONLY until human investigation confirms causal root cause"
        headerRight={
          <button
            onClick={handleScan}
            disabled={scanning}
            className="px-3 py-1.5 rounded bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {scanning ? 'Scanning...' : 'Run 9-Detector Scan'}
          </button>
        }
      >
        <DataTable
          rows={overview.anomalies.events}
          rowKey={(r) => r.id}
          emptyTitle="No anomalies detected"
          emptyDescription="Run a 9-detector scan across actual POS, Inventory, Procurement, Cash, and Payroll data."
          columns={[
            { key: 'code', header: 'Event', render: (r) => <span className="font-mono text-xs">{r.event_code}</span> },
            { key: 'cat', header: 'Detector', render: (r) => <span className="font-semibold text-xs">{r.category}</span> },
            { key: 'sev', header: 'Severity', render: (r) => <StatusIndicator kind={r.severity === 'CRITICAL' ? 'danger' : r.severity === 'HIGH' ? 'warning' : 'info'} label={r.severity} /> },
            { key: 'causal', header: 'Epistemic Tag', render: (r) => <StatusIndicator kind={r.correlation_vs_causation === 'CONFIRMED_CAUSAL' ? 'success' : 'neutral'} label={r.correlation_vs_causation} /> },
            { key: 'summary', header: 'Factual Observation & Investigation', render: (r) => <div className="text-xs max-w-md"><p>{r.factual_summary}</p><p className="text-slate-500 mt-0.5">{r.suggested_investigation}</p></div> },
            {
              key: 'act',
              header: 'Investigate',
              render: (r) =>
                r.status === 'OPEN' || r.status === 'INVESTIGATING' ? (
                  <div className="flex gap-1">
                    <button onClick={() => handleConfirmCausal(r.id, 'RESOLVED')} className="px-2 py-1 rounded bg-emerald-700 text-white text-[11px] hover:bg-emerald-800">
                      Confirm Causal
                    </button>
                  </div>
                ) : (
                  <StatusIndicator kind="success" label={r.status} />
                ),
            },
          ]}
        />
      </SectionCard>

      <SectionCard title="Configured Detection Rules (9 QSR Risk Vectors)" subtitle="Configurable threshold & Z-score cutoffs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          {overview.anomalies.rules.map((rule) => (
            <div key={rule.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> {rule.rule_name}
                </div>
                <div className="text-slate-500 font-mono mt-0.5">{rule.rule_code} · Cutoff {rule.threshold_value} {rule.threshold_unit}</div>
              </div>
              <StatusIndicator kind={rule.severity_default === 'CRITICAL' ? 'danger' : 'warning'} label={rule.severity_default} />
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

export function BiMenuEngineeringPage({ overview, darkMode, onRefresh }: SubProps) {
  const me = overview.menuEngineering;
  const [popThresh, setPopThresh] = useState(me.config.popularityThresholdPct);
  const [marginBasis, setMarginBasis] = useState<'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT'>(me.config.marginBasis);
  const [msg, setMsg] = useState<string | null>(null);

  const saveConfig = async () => {
    try {
      await apiFetch('/api/v1/bi/menu-engineering/config', {
        method: 'POST',
        body: JSON.stringify({
          popularityThresholdPct: popThresh,
          marginBasis,
          includeModifiers: me.config.includeModifiers,
        }),
      });
      setMsg('Menu Engineering matrix thresholds saved and recomputed.');
      onRefresh();
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'Failed to update config');
    }
  };

  const scatterOption = {
    tooltip: { trigger: 'item' as const },
    grid: { left: 60, right: 24, top: 24, bottom: 40 },
    xAxis: { type: 'value' as const, name: 'Popularity %' },
    yAxis: { type: 'value' as const, name: marginBasis === 'GROSS_MARGIN_PCT' ? 'Margin %' : 'CM (IDR)' },
    series: [
      {
        type: 'scatter' as const,
        symbolSize: 16,
        data: me.items.map((it) => ({
          name: `${it.sku} (${it.quadrant})`,
          value: [it.popularityPct, marginBasis === 'GROSS_MARGIN_PCT' ? it.grossMarginPct : it.contributionMarginIdr],
        })),
        itemStyle: { color: '#0f766e' },
      },
    ],
  };

  const cols: ColumnDef<BiMenuEngineeringItem>[] = [
    { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono font-semibold">{r.sku}</span> },
    { key: 'name', header: 'Product', render: (r) => r.name },
    { key: 'quad', header: 'Quadrant', render: (r) => <StatusIndicator kind={r.quadrant === 'STAR' ? 'success' : r.quadrant === 'PLOWHORSE' ? 'info' : r.quadrant === 'PUZZLE' ? 'warning' : 'danger'} label={r.quadrant} /> },
    { key: 'pop', header: 'Pop %', align: 'right', render: (r) => formatPct(r.popularityPct) },
    { key: 'cm', header: 'Contrib. Margin', align: 'right', render: (r) => formatIDR(r.contributionMarginIdr) },
    { key: 'gm', header: 'Margin %', align: 'right', render: (r) => formatPct(r.grossMarginPct) },
    { key: 'rec', header: 'Action Guidance', render: (r) => <span className="text-xs">{r.recommendation}</span> },
  ];

  return (
    <div className="space-y-4">
      {msg && <FeedbackBanner tone="info" message={msg} onDismiss={() => setMsg(null)} />}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Stars (High Pop & Margin)" value={String(me.summaryCounts.STAR)} tone="success" />
        <StatCard label="Plowhorses (High Pop)" value={String(me.summaryCounts.PLOWHORSE)} tone="primary" />
        <StatCard label="Puzzles (High Margin)" value={String(me.summaryCounts.PUZZLE)} tone="warning" />
        <StatCard label="Dogs (Re-Engineer)" value={String(me.summaryCounts.DOG)} tone="danger" />
      </div>

      <SectionCard title="Configurable Menu Engineering Matrix" subtitle={`Popularity Cutoff: ${me.config.popularityCutoffPct}% · Benchmark Margin: ${formatNum(me.config.avgMarginBenchmark)} · Basis: ${me.dataBasis}`}>
        <div className="flex flex-wrap items-center gap-3 mb-4 text-xs">
          <label className="flex items-center gap-1.5">
            <span>Popularity Cutoff (% of Avg Share):</span>
            <input type="number" value={popThresh} onChange={(e) => setPopThresh(Number(e.target.value))} className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </label>
          <select value={marginBasis} onChange={(e) => setMarginBasis(e.target.value as 'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="CONTRIBUTION_MARGIN_IDR">Contribution Margin (IDR)</option>
            <option value="GROSS_MARGIN_PCT">Gross Margin (%)</option>
          </select>
          <button onClick={saveConfig} className="px-3 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white font-semibold hover:opacity-90">
            Apply Thresholds
          </button>
        </div>

        <EChartBox option={scatterOption} height={250} darkMode={darkMode} isEmpty={me.items.length === 0} />
      </SectionCard>

      <SectionCard title="SKU Quadrant Classification & Combo Co-Occurrence">
        <DataTable rows={me.items} columns={cols} rowKey={(r) => r.productId} />
        {me.comboInsights.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="font-semibold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-teal-600" /> Observed Basket Co-Occurrence Pairs</div>
            {me.comboInsights.map((c, idx) => (
              <div key={idx} className="text-slate-600 dark:text-slate-300">
                <span className="font-medium">{c.pair}</span> — {c.coOccurrenceCount} co-orders · {c.note}
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
