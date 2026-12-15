import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatNum } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator, type StatusKind } from '../../components/ui';
import type { NavModuleId } from '../../types/platform';
import { Play, RefreshCw, ShieldCheck } from 'lucide-react';

interface Props {
  darkMode: boolean;
  onNavigate?: (id: NavModuleId) => void;
  onChanged?: () => void;
}

export function P1ModuleHealthView({ onNavigate, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/health/overview');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load P1 Module Health');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runTests = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/health/run-tests', { method: 'POST' });
      setNotice(`Executed P1 E2E Test Suite (${res.runCode}): ${res.passed}/${res.total} PASSED in ${res.durationMs}ms.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Test suite run failed');
    } finally {
      setRunning(false);
    }
  };

  const s = data?.summary;
  const kindOf = (st: string): StatusKind => (st === 'VERIFIED' ? 'success' : st === 'FUNCTIONAL' ? 'info' : st === 'DEGRADED' ? 'warning' : 'danger');

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M09 MODULE HEALTH & E2E VERIFICATION SUITE"
        title="P1.9 · Operational Excellence Health & Automated Tests (01–10)"
        subtitle="SAVEPOINT-isolated end-to-end verification across all 9 P1 modules, 26-role RBAC enforcement, 5-way food cost math, and SoD expense workflow."
        actions={
          <div className="flex gap-2">
            <button onClick={runTests} disabled={running} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50">
              <Play className="w-3.5 h-3.5" /> {running ? 'Running Tests 01–10...' : 'Run Mandatory Tests (01–10)'}
            </button>
            <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatCard label="Verified P1 Modules" value={`${s?.verifiedModules ?? 0} / ${s?.totalModules ?? 9}`} tone={s?.verifiedModules === 9 ? 'success' : 'primary'} />
        <StatCard label="Mandatory E2E Suite" value={`${s?.latestTestPassed ?? 0} / ${s?.latestTestTotal ?? 10}`} subtext={s?.latestTestRunCode || 'Not yet executed'} tone={s?.allTestsPass ? 'success' : 'warning'} />
        <StatCard label="Enterprise Roles Active" value={formatNum(s?.activeRolesCount ?? 26)} subtext="16 Core + 10 P1 Roles" />
        <StatCard label="Open Operational Alerts" value={formatNum(s?.openOperationalAlerts ?? 0)} />
        <StatCard label="Functional / Degraded" value={`${s?.functionalModules ?? 0} / ${s?.degradedModules ?? 0}`} subtext={`Failed: ${s?.failedModules ?? 0}`} />
      </div>

      <SectionCard title="P1 Module Verification Matrix (M01–M09)">
        <DataTable
          rows={data?.modulesMatrix ?? []}
          rowKey={(r) => r.moduleId}
          columns={[
            { key: 'name', header: 'P1 Module', render: (r: any) => <button onClick={() => onNavigate?.(r.moduleId)} className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline text-left">{r.name}</button> },
            { key: 'tbl', header: 'DB Tables', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.tablesPresent}/{r.tablesExpected} ({formatNum(r.totalRows)} rows)</span> },
            { key: 'tests', header: 'Linked E2E Tests', render: (r: any) => <span className="font-mono text-xs">{(r.linkedTests ?? []).map((t: any) => `${t.testId}:${t.pass ? 'PASS' : 'FAIL'}`).join(', ') || 'Pending Run'}</span> },
            { key: 'status', header: 'Health Status', render: (r: any) => <StatusIndicator kind={kindOf(r.status)} label={r.status} /> },
          ]}
        />
      </SectionCard>

      <SectionCard title="Mandatory Automated E2E Test Suite Evidence (TEST-01 .. TEST-10)">
        <DataTable
          rows={data?.latestTestResults ?? []}
          rowKey={(r) => r.testId}
          emptyTitle="Suite not executed yet"
          emptyDescription="Click 'Run Mandatory Tests (01–10)' above to execute all isolated end-to-end assertions."
          columns={[
            { key: 'id', header: 'Test ID', render: (r: any) => <span className="font-mono text-xs font-bold">{r.testId}</span> },
            { key: 'name', header: 'Scenario', render: (r: any) => <span className="text-xs font-medium">{r.name}</span> },
            { key: 'res', header: 'Result', render: (r: any) => <StatusIndicator kind={r.pass ? 'success' : 'danger'} label={r.pass ? 'PASS' : 'FAIL'} /> },
            { key: 'ms', header: 'Duration', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.durationMs}ms</span> },
            { key: 'det', header: 'Verified Assertion Evidence', render: (r: any) => <span className="text-xs text-slate-600 dark:text-slate-400">{r.detail}</span> },
          ]}
        />
      </SectionCard>

      <SectionCard title="Historical P1 Test Runs" subtitle="Audit trail of test runs executed against live SQLite">
        <DataTable
          rows={data?.history ?? []}
          rowKey={(r) => r.run_code}
          columns={[
            { key: 'code', header: 'Run Code', render: (r: any) => <span className="font-mono text-xs flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {r.run_code}</span> },
            { key: 'by', header: 'Triggered By', render: (r: any) => <span className="text-xs">{r.triggered_by}</span> },
            { key: 'pass', header: 'Score', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.passed_tests}/{r.total_tests}</span> },
            { key: 'ms', header: 'Duration', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.duration_ms}ms</span> },
            { key: 'at', header: 'Timestamp', render: (r: any) => <span className="font-mono text-xs">{r.created_at}</span> },
          ]}
        />
      </SectionCard>
    </div>
  );
}
