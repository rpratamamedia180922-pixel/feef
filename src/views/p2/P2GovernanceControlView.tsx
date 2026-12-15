import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { UserRole } from '../../types/platform';
import { ShieldCheck, Play, RotateCcw, ClipboardCheck } from 'lucide-react';

interface Props {
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2GovernanceControlView({ onChanged }: Props) {
  const [gov, setGov] = useState<any>(null);
  const [ctrl, setCtrl] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [g, c] = await Promise.all([
        apiFetch<any>('/api/v1/p2/governance/overview'),
        apiFetch<any>('/api/v1/p2/control/overview'),
      ]);
      setGov(g);
      setCtrl(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load AI Governance & Control Center');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRunAudit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/governance/audit', { method: 'POST' });
      setNotice(`Governance audit complete: ${res.modelsChecked} model(s) checked, ${res.alertsGenerated} new drift alert(s).`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Governance audit failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRunTests = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/control/run-tests', { method: 'POST' });
      setNotice(`P2 Acceptance Suite ${res.runCode}: ${res.passed}/${res.total} PASSED in ${res.durationMs}ms.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'P2 test suite failed');
    } finally {
      setBusy(false);
    }
  };

  const handleModelTransition = async (modelCode: string, action: 'PROMOTE_VERSION' | 'ROLLBACK' | 'RETIRE') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/governance/models/${modelCode}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setNotice(`Model ${modelCode} executed ${action}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Model transition blocked (requires SUPER_ADMIN/OWNER)');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewDrift = async (id: number, status: 'REVIEWED' | 'RETRAIN_APPROVED' | 'DISMISSED') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/governance/drift-alerts/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setNotice(`Drift alert #${id} marked ${status}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review update failed');
    } finally {
      setBusy(false);
    }
  };

  const gs = gov?.summary || {};
  const cs = ctrl?.summary || {};

  const modelCols: ColumnDef<any>[] = [
    { key: 'model_code', header: 'Model', render: (r) => <span className="font-mono text-xs font-semibold">{r.model_code}</span> },
    { key: 'domain', header: 'Domain', render: (r) => <span className="text-xs">{r.domain}</span> },
    { key: 'version', header: 'Active / Prev Version', render: (r) => <span className="font-mono text-xs">{r.active_version} (prev: {r.previous_version || '—'})</span> },
    { key: 'metric', header: 'Metric', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.primary_metric_name}: {r.primary_metric_value}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusIndicator kind={r.deployment_status === 'ACTIVE' ? 'success' : 'warning'} label={r.deployment_status} /> },
    {
      key: 'ops',
      header: 'Governance Controls',
      render: (r) => (
        <div className="flex gap-1.5">
          <button type="button" disabled={busy} onClick={() => handleModelTransition(r.model_code, 'PROMOTE_VERSION')} className="px-2 py-0.5 text-[11px] bg-blue-700 text-white rounded">Bump Ver</button>
          <button type="button" disabled={busy} onClick={() => handleModelTransition(r.model_code, 'ROLLBACK')} className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded">
            <RotateCcw className="w-3 h-3" /> Rollback
          </button>
        </div>
      ),
    },
  ];

  const moduleMatrixCols: ColumnDef<any>[] = [
    { key: 'name', header: 'P2 Module', render: (r) => <span className="text-xs font-semibold">{r.name}</span> },
    { key: 'tables', header: 'DB Tables', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.tablesPresent}/{r.tablesExpected}</span> },
    { key: 'rows', header: 'Total Rows', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.totalRows}</span> },
    { key: 'status', header: 'Verification Status', render: (r) => <StatusIndicator kind={r.status === 'VERIFIED' ? 'success' : r.status === 'FUNCTIONAL' ? 'info' : 'danger'} label={r.status} /> },
  ];

  const testCols: ColumnDef<any>[] = [
    { key: 'testId', header: 'ID', render: (r) => <span className="font-mono text-xs font-semibold">{r.testId}</span> },
    { key: 'domain', header: 'Domain', render: (r) => <span className="text-xs">{r.domain}</span> },
    { key: 'name', header: 'Verification Case', render: (r) => <span className="text-xs">{r.name}</span> },
    { key: 'durationMs', header: 'Time', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.durationMs}ms</span> },
    { key: 'pass', header: 'Result', render: (r) => <StatusIndicator kind={r.pass ? 'success' : 'danger'} label={r.pass ? 'PASS' : 'FAIL'} /> },
    { key: 'detail', header: 'Evidence', render: (r) => <div className="text-xs max-w-md text-slate-600 dark:text-slate-300">{r.detail}</div> },
  ];

  const driftCols: ColumnDef<any>[] = [
    { key: 'alert_code', header: 'Alert', render: (r) => <span className="font-mono text-xs">{r.alert_code}</span> },
    { key: 'model_code', header: 'Model', render: (r) => <span className="font-mono text-xs">{r.model_code}</span> },
    { key: 'detail', header: 'Detail', render: (r) => <div className="text-xs max-w-md">{r.detail}</div> },
    {
      key: 'review_status',
      header: 'Review',
      render: (r) =>
        r.review_status === 'OPEN' ? (
          <div className="flex gap-1.5">
            <button type="button" disabled={busy} onClick={() => handleReviewDrift(r.id, 'REVIEWED')} className="px-2 py-0.5 text-[11px] bg-blue-700 text-white rounded">Acknowledge</button>
            <button type="button" disabled={busy} onClick={() => handleReviewDrift(r.id, 'RETRAIN_APPROVED')} className="px-2 py-0.5 text-[11px] bg-emerald-700 text-white rounded">Approve Retrain</button>
          </div>
        ) : (
          <StatusIndicator kind="success" label={r.review_status} />
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M10 · AI GOVERNANCE & P2 CONTROL CENTER"
        title="Enterprise Intelligence Governance, Model Monitoring & Verification"
        subtitle="Model version lifecycle & rollback controls, drift alerts, data quality audits, and isolated SAVEPOINT-backed P2-T01–P2-T10 end-to-end test execution."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleRunAudit} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
              <ClipboardCheck className="w-3.5 h-3.5" /> Run Governance Audit
            </button>
            <button type="button" onClick={handleRunTests} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800">
              <Play className="w-3.5 h-3.5" /> Run P2 Tests (P2-T01–T10)
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Governance Block" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Governance Executed" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Governed Models" value={`${gs.activeModels ?? 0} / ${gs.totalModels ?? 0}`} subtext={`${gs.healthyModels ?? 0} healthy status`} tone="primary" icon={<ShieldCheck className="w-4 h-4" />} />
        <StatCard label="Open Drift Alerts" value={gs.openDriftAlerts ?? 0} subtext="Monitored against baseline" tone={(gs.openDriftAlerts ?? 0) > 0 ? 'warning' : 'success'} />
        <StatCard label="P2 Modules Verified" value={`${cs.verifiedCount ?? 0} / ${cs.totalModules ?? 10}`} subtext={`${cs.degradedCount ?? 0} degraded · ${cs.failedCount ?? 0} failed`} tone="success" />
        <StatCard label="Latest Test Suite" value={cs.latestTestRun ? `${cs.latestTestRun.passed}/${cs.latestTestRun.total}` : 'Not Run'} subtext={cs.latestTestRun ? `${cs.latestTestRun.runCode} (${cs.latestTestRun.durationMs}ms)` : 'Click Run P2 Tests'} tone="default" />
      </div>

      <SectionCard title="P2 Enterprise Intelligence Model Registry" subtitle="Promote or rollback versions (admin permission required)" noPadding>
        <DataTable rows={gov?.models || []} columns={modelCols} rowKey={(r) => r.model_code} pageSize={10} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <SectionCard title="P2 Module Verification Matrix" noPadding>
            <DataTable rows={ctrl?.modulesMatrix || []} columns={moduleMatrixCols} rowKey={(r) => r.moduleId} pageSize={10} />
          </SectionCard>
        </div>
        <div className="lg:col-span-7">
          <SectionCard title="Latest P2 Acceptance Results (P2-T01 to P2-T10)" noPadding>
            <DataTable rows={ctrl?.latestTestResults || []} columns={testCols} rowKey={(r) => r.testId} pageSize={10} />
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Model Drift & Data Quality Alerts" noPadding>
        <DataTable rows={gov?.driftAlerts || []} columns={driftCols} rowKey={(r) => r.id} pageSize={6} />
      </SectionCard>
    </div>
  );
}
