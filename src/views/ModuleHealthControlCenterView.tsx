import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type { NavModuleId } from '../types/platform';
import { Activity, AlertTriangle, CheckCircle2, Play, ShieldCheck } from 'lucide-react';

interface ModuleHealthRow {
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  hubCode: string;
  hubName: string;
  navTarget: NavModuleId;
  dbTablesPresent: number;
  dbTablesExpected: number;
  totalTableRows: number;
  healthStatus: 'HEALTHY' | 'WARNING' | 'ERROR';
  lastTestPassed: number | null;
  lastTestTotal: number | null;
  lifecycleStatus: string;
  remediationNote: string;
}

interface HubScoreRow {
  hubCode: string;
  hubName: string;
  total: number;
  verified: number;
  functional: number;
  degraded: number;
  failed: number;
  healthScorePct: number;
}

interface ScenarioRow {
  scenarioId: string;
  title: string;
  hubsInvolved: string;
  pass: boolean;
  durationMs: number;
  detail: string;
}

interface SuiteRow {
  suiteKey: string;
  suiteName: string;
  passed: number;
  total: number;
  allPassed: boolean;
  durationMs: number;
}

interface ModuleHealthDashboardResponse {
  summary: {
    overallHealthScorePct: number;
    totalModules: number;
    verifiedModules: number;
    functionalModules: number;
    degradedModules: number;
    failedModules: number;
    lastRunCode: string | null;
    lastRunAt: string | null;
  };
  integrity: {
    integrityStatus: string;
    sqliteIntegrity: string;
    foreignKeyViolations: number;
    unbalancedPostedJournals: number;
    tableCount: number;
  };
  hubScores: HubScoreRow[];
  matrix: ModuleHealthRow[];
  lastSuites: SuiteRow[];
  lastScenarios: ScenarioRow[];
  history: Array<{
    id: number;
    run_code: string;
    triggered_by: string;
    overall_score_pct: number;
    verified_modules: number;
    total_modules: number;
    scenarios_passed: number;
    scenarios_total: number;
    duration_ms: number;
    created_at: string;
  }>;
}

export function ModuleHealthControlCenterView({
  darkMode = false,
  onNavigate,
}: {
  darkMode?: boolean;
  onNavigate?: (id: NavModuleId) => void;
}) {
  const [data, setData] = useState<ModuleHealthDashboardResponse | null>(null);
  const [hubFilter, setHubFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<ModuleHealthDashboardResponse>('/api/v1/module-health/overview');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Module Health telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunFullSuite = async () => {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        runCode: string;
        durationMs: number;
        summary: ModuleHealthDashboardResponse['summary'];
        crossHubScenarios: ScenarioRow[];
      }>('/api/v1/module-health/run-all', { method: 'POST' });
      const scenPass = res.crossHubScenarios.filter((s) => s.pass).length;
      setNotice(
        `Verification Run ${res.runCode} completed in ${res.durationMs}ms: ${res.summary.verifiedModules}/${res.summary.totalModules} modules VERIFIED, ${scenPass}/${res.crossHubScenarios.length} Cross-Hub Scenarios passed.`
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to execute verification suite');
    } finally {
      setRunning(false);
    }
  };

  const matrixCols: ColumnDef<ModuleHealthRow>[] = [
    {
      key: 'moduleCode',
      header: 'Module',
      render: (r) => (
        <button
          type="button"
          onClick={() => onNavigate?.(r.navTarget)}
          className="text-left group"
        >
          <div className="font-medium text-blue-700 dark:text-blue-400 group-hover:underline">
            {r.moduleCode} · {r.moduleName}
          </div>
          <div className="text-[11px] font-mono text-slate-500">{r.hubCode}</div>
        </button>
      ),
    },
    {
      key: 'tables',
      header: 'DB Tables & Rows',
      align: 'right',
      render: (r) => (
        <span className="font-mono tabular-nums text-xs">
          {r.dbTablesPresent}/{r.dbTablesExpected} ({formatNum(r.totalTableRows)} rows)
        </span>
      ),
    },
    {
      key: 'healthStatus',
      header: 'Runtime Probe',
      render: (r) => (
        <StatusIndicator
          kind={r.healthStatus === 'HEALTHY' ? 'success' : r.healthStatus === 'WARNING' ? 'warning' : 'danger'}
          label={r.healthStatus}
        />
      ),
    },
    {
      key: 'tests',
      header: 'Live Suite Score',
      align: 'right',
      render: (r) => (
        <span className="font-mono tabular-nums text-xs">
          {r.lastTestTotal !== null ? `${r.lastTestPassed}/${r.lastTestTotal}` : 'Not Run'}
        </span>
      ),
    },
    {
      key: 'lifecycleStatus',
      header: 'Lifecycle Status',
      render: (r) => (
        <StatusIndicator
          kind={
            r.lifecycleStatus === 'VERIFIED'
              ? 'success'
              : r.lifecycleStatus === 'FUNCTIONAL'
                ? 'info'
                : r.lifecycleStatus === 'DEGRADED'
                  ? 'warning'
                  : 'danger'
          }
          label={r.lifecycleStatus}
        />
      ),
    },
    {
      key: 'remediationNote',
      header: 'Diagnostics / Notes',
      render: (r) => <span className="text-xs text-slate-500">{r.remediationNote || 'All checks nominal'}</span>,
    },
  ];

  const summary = data?.summary;
  const visibleMatrix =
    !data ? [] : hubFilter === 'ALL' ? data.matrix : data.matrix.filter((m) => m.hubCode === hubFilter);
  const issueRows = (data?.matrix ?? []).filter((m) => m.lifecycleStatus === 'DEGRADED' || m.lifecycleStatus === 'FAILED');

  return (
    <div className="space-y-5">
      <PageHeader
        title="S.1 · RasaOps Module Health & Integration Control Center"
        subtitle="Real-time automated verification across all 5 Enterprise Hubs, 19 engine suites, SQLite schema/FK integrity, and Cross-Hub Scenarios A–I."
        eyebrow="LIVE TELEMETRY · NO MOCK STATUS"
        actions={
          <button
            type="button"
            disabled={running}
            onClick={handleRunFullSuite}
            className="min-h-[36px] px-4 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 disabled:opacity-60 inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running Live Verification Suite...' : 'Run Full Verification Suite (19 Engines + A–I)'}
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" title="Verification Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Live Verification Complete" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard
          label="Overall Platform Health"
          value={formatPct(summary?.overallHealthScorePct ?? 0)}
          tone={(summary?.overallHealthScorePct ?? 0) >= 90 ? 'success' : 'warning'}
          icon={<Activity className="w-4 h-4" />}
        />
        <StatCard
          label="Verified Modules"
          value={`${summary?.verifiedModules ?? 0} / ${summary?.totalModules ?? 0}`}
          subtext={summary?.lastRunCode ? `Run ${summary.lastRunCode}` : 'Click Run Suite to certify'}
          tone={(summary?.verifiedModules ?? 0) > 0 ? 'success' : 'primary'}
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
        <StatCard
          label="Degraded / Failed"
          value={`${summary?.degradedModules ?? 0} / ${summary?.failedModules ?? 0}`}
          tone={(summary?.failedModules ?? 0) > 0 ? 'danger' : (summary?.degradedModules ?? 0) > 0 ? 'warning' : 'success'}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <StatCard
          label="SQLite Integrity & Tables"
          value={data?.integrity.integrityStatus ?? 'OK'}
          subtext={`${data?.integrity.tableCount ?? 0} tables · ${data?.integrity.unbalancedPostedJournals ?? 0} unbalanced JE`}
          tone={data?.integrity.integrityStatus === 'OK' ? 'success' : 'danger'}
          icon={<ShieldCheck className="w-4 h-4" />}
        />
        <StatCard
          label="Cross-Hub Scenarios"
          value={
            data?.lastScenarios.length
              ? `${data.lastScenarios.filter((s) => s.pass).length} / ${data.lastScenarios.length}`
              : 'Pending'
          }
          subtext="Scenarios A–I (SAVEPOINT isolated)"
        />
      </div>

      {loading || !data ? (
        <div className="h-64 bg-slate-100 dark:bg-slate-900 rounded-lg animate-pulse" />
      ) : (
        <div className="space-y-5">
          {/* HUB Health Scores */}
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {data.hubScores.map((h) => (
              <button
                key={h.hubCode}
                type="button"
                onClick={() => setHubFilter(hubFilter === h.hubCode ? 'ALL' : h.hubCode)}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  hubFilter === h.hubCode
                    ? 'border-blue-700 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-mono text-slate-500">{h.hubCode}</div>
                <div className="text-xl font-bold font-mono tabular-nums mt-0.5">{formatPct(h.healthScorePct)}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                  {h.verified} verified · {h.functional} functional
                </div>
              </button>
            ))}
          </div>

          {issueRows.length > 0 && (
            <SectionCard title="Remediation Alerts (Degraded or Failed Modules)">
              <div className="space-y-2 text-xs">
                {issueRows.map((row) => (
                  <div key={row.moduleId} className="flex items-center justify-between gap-3 p-2.5 rounded border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20">
                    <div>
                      <span className="font-semibold">{row.moduleCode} · {row.moduleName}</span>
                      <span className="mx-2 text-slate-400">—</span>
                      <span>{row.remediationNote}</span>
                    </div>
                    <StatusIndicator kind={row.lifecycleStatus === 'FAILED' ? 'danger' : 'warning'} label={row.lifecycleStatus} />
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {/* Cross-Hub Scenarios + Engine Suites */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <SectionCard title="Cross-Hub End-to-End Scenarios (A–I)">
              {data.lastScenarios.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">
                  Click "Run Full Verification Suite" above to execute live SAVEPOINT-isolated Cross-Hub Scenarios A–I.
                </div>
              ) : (
                <DataTable
                  rows={data.lastScenarios}
                  rowKey={(r) => r.scenarioId}
                  columns={[
                    { key: 'scenarioId', header: 'ID', render: (r) => <span className="font-mono font-semibold">{r.scenarioId}</span> },
                    {
                      key: 'title',
                      header: 'Workflow',
                      render: (r) => (
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">{r.title}</div>
                          <div className="text-[11px] font-mono text-slate-500">{r.hubsInvolved}</div>
                        </div>
                      ),
                    },
                    { key: 'pass', header: 'Result', render: (r) => <StatusIndicator kind={r.pass ? 'success' : 'danger'} label={r.pass ? 'PASS' : 'FAIL'} /> },
                    { key: 'detail', header: 'Evidence', render: (r) => <span className="text-xs">{r.detail}</span> },
                  ]}
                />
              )}
            </SectionCard>

            <SectionCard title="Hub Health Score Distribution">
              <EChartBox
                darkMode={darkMode}
                height={280}
                option={{
                  tooltip: { trigger: 'axis' },
                  xAxis: { type: 'category', data: data.hubScores.map((h) => h.hubCode) },
                  yAxis: { type: 'value', max: 100 },
                  series: [
                    {
                      type: 'bar',
                      data: data.hubScores.map((h) => h.healthScorePct),
                      itemStyle: { color: '#15803d' },
                    },
                  ],
                }}
              />
            </SectionCard>
          </div>

          <SectionCard
            title={`Enterprise Module Health Matrix (${visibleMatrix.length} Modules)`}
            headerRight={
              hubFilter !== 'ALL' ? (
                <button
                  type="button"
                  onClick={() => setHubFilter('ALL')}
                  className="text-xs text-blue-700 dark:text-blue-400 underline"
                >
                  Show All Hubs
                </button>
              ) : undefined
            }
          >
            <DataTable rows={visibleMatrix} columns={matrixCols} rowKey={(r) => r.moduleId} />
          </SectionCard>

          {data.history.length > 0 && (
            <SectionCard title="Verification Execution History">
              <DataTable
                rows={data.history}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'run_code', header: 'Run Code', render: (r) => <span className="font-mono font-semibold">{r.run_code}</span> },
                  { key: 'triggered_by', header: 'Triggered By', render: (r) => <span className="text-xs">{r.triggered_by}</span> },
                  { key: 'overall_score_pct', header: 'Score', align: 'right', render: (r) => <span className="font-mono">{formatPct(r.overall_score_pct)}</span> },
                  { key: 'verified_modules', header: 'Verified', align: 'right', render: (r) => <span className="font-mono">{r.verified_modules}/{r.total_modules}</span> },
                  { key: 'scenarios_passed', header: 'Scenarios', align: 'right', render: (r) => <span className="font-mono">{r.scenarios_passed}/{r.scenarios_total}</span> },
                  { key: 'duration_ms', header: 'Duration', align: 'right', render: (r) => <span className="font-mono">{r.duration_ms}ms</span> },
                  { key: 'created_at', header: 'Timestamp', render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
                ]}
              />
            </SectionCard>
          )}
        </div>
      )}
    </div>
  );
}
