import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type { EChartsOption } from 'echarts';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type {
  AutomatedTestResult,
  SchemaAuditResponse,
  SyntheticActiveJob,
  SyntheticDatasetRow,
  SyntheticDomain,
  SyntheticScenario,
  SyntheticSummary,
  SyntheticTestRunRow,
  SyntheticValidationReport,
} from '../types/platform';
import {
  AlertTriangle,
  Database,
  Download,
  FileCheck2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';

interface SyntheticOverviewResponse {
  summary: {
    totalPos: number;
    syntheticPos: number;
    realPos: number;
    syntheticJournals: number;
    syntheticStockMoves: number;
    syntheticPOs: number;
    syntheticChecklists: number;
    totalSyntheticRows: number;
    qualityAvg: number;
    datasetCount: number;
  };
  datasets: SyntheticDatasetRow[];
  runningJobs: SyntheticActiveJob[];
  latestTestRun: SyntheticTestRunRow | null;
  testHistory: SyntheticTestRunRow[];
}

const SIZE_PRESETS = [1000, 5000, 10000, 50000, 100000, 500000, 1000000];

const DOMAIN_OPTIONS: Array<{ value: SyntheticDomain; label: string }> = [
  { value: 'ALL_MODULES', label: 'All Enterprise Modules (POS + GL + Inventory + Ops)' },
  { value: 'SALES_POS', label: 'Sales & POS Transactions + GL Revenue' },
  { value: 'FINANCE_ACCOUNTING', label: 'Finance & Double-Entry General Ledger' },
  { value: 'INVENTORY_SUPPLY', label: 'Inventory, PO & Stock Movements' },
  { value: 'WORKFORCE_HR', label: 'Workforce & Outlet Daily Shift Audits' },
  { value: 'MULTIOUTLET_OPERATIONS', label: 'Multi-Outlet Operations & Capacity Stress' },
];

const SCENARIO_OPTIONS: Array<{ value: SyntheticScenario; label: string; desc: string }> = [
  { value: 'BASE', label: 'BASE', desc: 'Realistic weekly & payday seasonality with organic drift' },
  { value: 'BULL', label: 'BULL', desc: 'High volume (+24%), higher AOV (+7%), low waste' },
  { value: 'BEAR', label: 'BEAR', desc: 'Compressed demand (-18%), heavy promo discounting' },
  { value: 'STRESS', label: 'STRESS', desc: 'Mid-period 42% shock drop + elevated COGS waste' },
  { value: 'RECOVERY', label: 'RECOVERY', desc: 'Early trough (-30%) followed by +18% rebound curve' },
];

export function SyntheticDataCenterView({
  syntheticSummary,
  darkMode = false,
  onChanged,
}: {
  syntheticSummary?: SyntheticSummary;
  darkMode?: boolean;
  onChanged: () => void;
}) {
  const [subTab, setSubTab] = useState<'datasets' | 'audit' | 'tests'>('datasets');
  const [overview, setOverview] = useState<SyntheticOverviewResponse | null>(null);
  const [audit, setAudit] = useState<SchemaAuditResponse | null>(null);
  const [activeJob, setActiveJob] = useState<SyntheticActiveJob | null>(null);
  const [selectedReport, setSelectedReport] = useState<SyntheticValidationReport | null>(null);

  const [domain, setDomain] = useState<SyntheticDomain>('ALL_MODULES');
  const [targetRecords, setTargetRecords] = useState<number>(10000);
  const [seed, setSeed] = useState<number>(202607);
  const [scenario, setScenario] = useState<SyntheticScenario>('BASE');
  const [startDate, setStartDate] = useState<string>('2026-01-01');
  const [endDate, setEndDate] = useState<string>('2026-12-31');
  const [mode, setMode] = useState<'APPEND' | 'REPLACE_SYNTHETIC'>('APPEND');
  const [seasonalityStrength, setSeasonalityStrength] = useState<number>(0.75);
  const [outletCountIfEmpty, setOutletCountIfEmpty] = useState<number>(5);

  const [importFormat, setImportFormat] = useState<'json' | 'csv'>('json');
  const [importText, setImportText] = useState<string>('');
  const [showImport, setShowImport] = useState<boolean>(false);

  const [runningTests, setRunningTests] = useState<boolean>(false);
  const [activeTestRun, setActiveTestRun] = useState<SyntheticTestRunRow | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [resetConfirmInput, setResetConfirmInput] = useState<string>('');

  const loadOverview = useCallback(async () => {
    const res = await apiFetch<SyntheticOverviewResponse>('/api/v1/synthetic/overview');
    setOverview(res);
    if (res.runningJobs && res.runningJobs.length > 0 && !activeJob) {
      setActiveJob(res.runningJobs[0]);
    }
    if (res.latestTestRun && !activeTestRun) {
      setActiveTestRun(res.latestTestRun);
    }
  }, [activeJob, activeTestRun]);

  const loadAudit = useCallback(async () => {
    const res = await apiFetch<SchemaAuditResponse>('/api/v1/synthetic/audit');
    setAudit(res);
  }, []);

  useEffect(() => {
    loadOverview();
    loadAudit();
  }, [loadOverview, loadAudit]);

  useEffect(() => {
    if (!resetModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResetModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resetModalOpen]);

  // Poll active batch job progress
  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'RUNNING' && activeJob.status !== 'PAUSED')) {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const job = await apiFetch<SyntheticActiveJob>(`/api/v1/synthetic/jobs/${activeJob.batchId}`);
        setActiveJob(job);
        if (job.status === 'COMPLETED' || job.status === 'CANCELLED' || job.status === 'FAILED') {
          window.clearInterval(timer);
          await loadOverview();
          await loadAudit();
          onChanged();
          if (job.status === 'COMPLETED') {
            setNotice(
              `Batch ${job.batchId} completed: ${formatNum(job.generatedRecords)} records at ${formatNum(job.rowsPerSec)} rows/sec.`
            );
          }
        }
      } catch {
        window.clearInterval(timer);
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [activeJob, loadOverview, loadAudit, onChanged]);

  const handleGenerate = async (overrideMode?: 'APPEND' | 'REPLACE_SYNTHETIC') => {
    setError(null);
    setNotice(null);
    setBusyAction('generate');
    try {
      const job = await apiFetch<SyntheticActiveJob>('/api/v1/synthetic/generate', {
        method: 'POST',
        body: JSON.stringify({
          domain,
          targetRecords,
          seed,
          scenario,
          startDate,
          endDate,
          mode: overrideMode ?? mode,
          seasonalityStrength,
          outletCountIfEmpty,
        }),
      });
      setActiveJob(job);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start synthetic data generation');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJobControl = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!activeJob) return;
    setError(null);
    try {
      const res = await apiFetch<{ job: SyntheticActiveJob }>(`/api/v1/synthetic/jobs/${activeJob.batchId}/${action}`, {
        method: 'POST',
      });
      setActiveJob(res.job);
      if (action === 'cancel') {
        await loadOverview();
        onChanged();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : `Failed to ${action} job`);
    }
  };

  const handleResetSyntheticOnly = async () => {
    setError(null);
    setNotice(null);
    setBusyAction('reset-synth');
    try {
      await apiFetch('/api/v1/synthetic/reset-synthetic', { method: 'POST' });
      setActiveJob(null);
      setSelectedReport(null);
      setNotice('All synthetic datasets removed. Real & baseline operational data preserved intact.');
      await loadOverview();
      await loadAudit();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to reset synthetic data');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmResetAllEmpty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetConfirmInput.trim() !== 'RESET') return;
    setError(null);
    setNotice(null);
    setBusyAction('reset-all');
    try {
      await apiFetch('/api/v1/admin/reset-all', {
        method: 'POST',
        body: JSON.stringify({ confirmText: 'RESET' }),
      });
      setResetModalOpen(false);
      setResetConfirmInput('');
      setActiveJob(null);
      setSelectedReport(null);
      setNotice('All business, transactional, financial, and synthetic data has been cleared to 0 rows (Kosong Semua).');
      await loadOverview();
      await loadAudit();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreBaseline = async () => {
    setError(null);
    setNotice(null);
    setBusyAction('restore');
    try {
      await apiFetch('/api/v1/admin/restore-baseline', { method: 'POST' });
      setNotice('Initial 5-outlet NusaQSR baseline dataset restored.');
      await loadOverview();
      await loadAudit();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Baseline restoration failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleValidateBatch = async (batchId: string) => {
    setError(null);
    try {
      const report = await apiFetch<SyntheticValidationReport>(`/api/v1/synthetic/datasets/${batchId}/validate`, {
        method: 'POST',
      });
      setSelectedReport(report);
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Validation failed');
    }
  };

  const handleDeleteBatch = async (batchId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/synthetic/datasets/${batchId}`, { method: 'DELETE' });
      if (selectedReport?.batchId === batchId) setSelectedReport(null);
      setNotice(`Batch ${batchId} removed.`);
      await loadOverview();
      await loadAudit();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete batch');
    }
  };

  const handleInspectDatasetReport = (ds: SyntheticDatasetRow) => {
    if (ds.validation_json) {
      try {
        setSelectedReport(JSON.parse(ds.validation_json) as SyntheticValidationReport);
        return;
      } catch {
        // Fallback to live validate
      }
    }
    handleValidateBatch(ds.batch_id);
  };

  const handleDownloadExport = (batchId: string, format: 'csv' | 'json' | 'xlsx') => {
    const link = document.createElement('a');
    link.href = `/api/v1/synthetic/datasets/${batchId}/export?format=${format}`;
    link.download = `${batchId}.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setError(null);
    setNotice(null);
    setBusyAction('import');
    try {
      const res = await apiFetch<{ batchId: string; importedCount: number; validation: SyntheticValidationReport }>(
        '/api/v1/synthetic/import',
        {
          method: 'POST',
          body: JSON.stringify({ format: importFormat, data: importText, scenario }),
        }
      );
      setSelectedReport(res.validation);
      setShowImport(false);
      setImportText('');
      setNotice(`Imported ${formatNum(res.importedCount)} synthetic rows under batch ${res.batchId}.`);
      await loadOverview();
      await loadAudit();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportFormat(file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json');
    setImportText(text);
  };

  const handleRunTests = async () => {
    setError(null);
    setNotice(null);
    setRunningTests(true);
    setSubTab('tests');
    try {
      const res = await apiFetch<SyntheticTestRunRow>('/api/v1/synthetic/run-tests', { method: 'POST' });
      setActiveTestRun(res);
      const passed = res.passedTests ?? res.passed_tests ?? 0;
      const total = res.totalTests ?? res.total_tests ?? 15;
      setNotice(
        `Verification suite finished: ${passed}/${total} tests passed in ${res.totalDurationMs ?? res.total_duration_ms} ms.`
      );
      await loadOverview();
      await loadAudit();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Automated test run failed');
    } finally {
      setRunningTests(false);
    }
  };

  const parsedTestResults = useMemo<AutomatedTestResult[]>(() => {
    if (!activeTestRun) return [];
    if (activeTestRun.results) return activeTestRun.results;
    if (activeTestRun.results_json) {
      try {
        return JSON.parse(activeTestRun.results_json) as AutomatedTestResult[];
      } catch {
        return [];
      }
    }
    return [];
  }, [activeTestRun]);

  const progressPct =
    activeJob && activeJob.targetRecords > 0
      ? Math.min(100, Math.round((activeJob.generatedRecords / activeJob.targetRecords) * 100))
      : 0;

  const isRunningOrPaused = activeJob?.status === 'RUNNING' || activeJob?.status === 'PAUSED';
  const hasSyntheticData = (overview?.summary.totalSyntheticRows ?? syntheticSummary?.totalSyntheticRows ?? 0) > 0;
  const isEmptyDb = syntheticSummary?.isEmptyDatabase ?? false;

  const footprintChartOption = useMemo<EChartsOption>(() => {
    const s = overview?.summary;
    const rows = [
      { name: 'POS Orders', value: s?.syntheticPos ?? 0, color: '#1d4ed8' },
      { name: 'GL Journals', value: s?.syntheticJournals ?? 0, color: '#059669' },
      { name: 'Stock Moves', value: s?.syntheticStockMoves ?? 0, color: '#d97706' },
      { name: 'Purchase Orders', value: s?.syntheticPOs ?? 0, color: '#7c3aed' },
      { name: 'Shift Audits', value: s?.syntheticChecklists ?? 0, color: '#0284c7' },
    ];
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 16, right: 24, top: 18, bottom: 26, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.name),
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          fontSize: 11,
          formatter: (val: number) => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : `${val}`),
        },
      },
      series: [
        {
          name: 'Synthetic Rows',
          type: 'bar',
          barMaxWidth: 44,
          data: rows.map((r) => ({ value: r.value, itemStyle: { color: r.color, borderRadius: [4, 4, 0, 0] } })),
        },
      ],
    };
  }, [overview]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Data Lab & Simulation · Seeded PRNG Engine"
        title="Universal Enterprise Synthetic Data & Simulation Engine"
        subtitle="Deterministic Seeded PRNG · Log-Normal, Normal, Poisson & Pareto Distributions · Async Batch Streaming up to 1,000,000+ Records"
        actions={
          <>
            <button
              type="button"
              onClick={handleRunTests}
              disabled={runningTests || isRunningOrPaused}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-md border border-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
              {runningTests ? 'Running TEST 1–15...' : 'Run Automated Suite (TEST 1–15)'}
            </button>
            <button
              type="button"
              onClick={handleRestoreBaseline}
              disabled={busyAction !== null || isRunningOrPaused}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restore Baseline
            </button>
            <button
              type="button"
              onClick={() => {
                setResetConfirmInput('');
                setResetModalOpen(true);
              }}
              disabled={busyAction !== null || isRunningOrPaused}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Reset All Data Empty
            </button>
          </>
        }
      />

      {hasSyntheticData && (
        <FeedbackBanner
          tone="warning"
          title="SYNTHETIC DATA — NOT REAL BUSINESS DATA"
          message={
            <span>
              <span className="font-mono font-semibold">{formatNum(overview?.summary.totalSyntheticRows ?? 0)}</span>{' '}
              simulated records tagged (`is_synthetic = 1`) across POS, GL, Inventory & Ops.
            </span>
          }
          action={
            <button
              type="button"
              onClick={handleResetSyntheticOnly}
              disabled={busyAction !== null || isRunningOrPaused}
              className="font-semibold underline hover:no-underline whitespace-nowrap"
            >
              Clear Synthetic Only (Keep Real Data)
            </button>
          }
        />
      )}

      {isEmptyDb && (
        <FeedbackBanner
          tone="info"
          title="Empty Database (0 Business Rows)"
          message="Add records manually in any module, generate a deterministic synthetic simulation below, or restore the 5-outlet baseline."
        />
      )}

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total POS Rows (Real / Synth)"
          value={formatNum(overview?.summary.totalPos ?? 0)}
          subtext={`Real ${formatNum(overview?.summary.realPos ?? 0)} · Synth ${formatNum(overview?.summary.syntheticPos ?? 0)}`}
        />
        <StatCard
          label="Relational Synth Footprint"
          value={formatNum(overview?.summary.totalSyntheticRows ?? 0)}
          subtext={`GL ${formatNum(overview?.summary.syntheticJournals ?? 0)} · PO ${formatNum(
            overview?.summary.syntheticPOs ?? 0
          )} · Stock ${formatNum(overview?.summary.syntheticStockMoves ?? 0)}`}
        />
        <StatCard
          label="Data Quality Score"
          value={formatPct(overview?.summary.qualityAvg ?? 100, 1)}
          subtext={`${formatNum(overview?.summary.datasetCount ?? 0)} versioned dataset batches`}
          tone="success"
        />
        <StatCard
          label="Latest Benchmark Throughput"
          value={overview?.datasets[0]?.rows_per_sec ? `${formatNum(overview.datasets[0].rows_per_sec)}/s` : 'Ready'}
          subtext={`Active Seed: ${seed} · Scenario: ${scenario}`}
          tone="primary"
        />
      </div>

      {/* Deterministic Synthetic Pipeline Workflow + Footprint Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <WorkflowDiagram
            title="Deterministic Enterprise Data Generation & Isolation Pipeline"
            subtitle="Seeded statistical distributions guarantee reproducible stress-testing without corrupting real master records."
            steps={[
              {
                id: 'audit',
                stepNumber: '01',
                title: 'Schema & FK Audit',
                subtitle: 'Inspects SQLite tables, PK/FK constraints, and existing outlets/SKUs',
                metric: audit ? `${audit.tables.length} tables` : 'SQLite Schema',
                metricNote: audit ? `${formatNum(audit.architecture.totalRealRows)} real rows` : 'Read-only scan',
                tone: 'neutral',
                onClick: () => setSubTab('audit'),
              },
              {
                id: 'prng',
                stepNumber: '02',
                title: 'Seeded PRNG Stream',
                subtitle: 'Mulberry32 + Log-Normal AOV, Poisson arrival & weekly payday curve',
                metric: `Seed ${seed}`,
                metricNote: `${scenario} · ${formatNum(targetRecords)} target`,
                tone: 'primary',
              },
              {
                id: 'batch',
                stepNumber: '03',
                title: 'Tagged Batch Insert',
                subtitle: 'Atomic WAL transactions tag synthetic rows (is_synthetic = 1)',
                metric: `${formatNum(overview?.summary.totalSyntheticRows ?? 0)} rows`,
                metricNote: `${formatNum(overview?.summary.datasetCount ?? 0)} batches`,
                tone: hasSyntheticData ? 'warning' : 'neutral',
                onClick: () => setSubTab('datasets'),
              },
              {
                id: 'verify',
                stepNumber: '04',
                title: 'QA & Safe Isolation',
                subtitle: '15-point GL balance, Pareto 80/20 & clean synthetic-only or full reset',
                metric: formatPct(overview?.summary.qualityAvg ?? 100, 1),
                metricNote: activeTestRun
                  ? `Suite ${activeTestRun.passedTests ?? activeTestRun.passed_tests}/${activeTestRun.totalTests ?? activeTestRun.total_tests}`
                  : 'TEST 1–15 ready',
                tone: 'success',
                onClick: () => setSubTab('tests'),
              },
            ]}
          />
        </div>
        <div className="xl:col-span-5">
          <SectionCard
            title="Synthetic Relational Footprint by Table"
            subtitle="Live breakdown of generated synthetic records tagged across transactional modules."
          >
            <EChartBox
              height={210}
              darkMode={darkMode}
              option={footprintChartOption}
              isEmpty={!hasSyntheticData}
              emptyMessage="No synthetic batches active. Configure a seed above and run generation to inspect relational row distribution."
              ariaLabel="Synthetic relational footprint bar chart across POS, GL, Stock, PO, and Shift Audits"
            />
          </SectionCard>
        </div>
      </div>

      {/* Generation Configuration */}
      <SectionCard
        title="Generation Configuration & Deterministic Parameters"
        subtitle="Same seed + scenario + date window guarantees 100% reproducible statistical output across SQLite batches."
        headerRight={
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            {showImport ? 'Hide Import' : 'Import JSON / CSV'}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="lg:col-span-2">
              <label htmlFor="synth-domain" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Target Application Domain
              </label>
              <select
                id="synth-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as SyntheticDomain)}
                className="w-full min-h-[38px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-medium"
              >
                {DOMAIN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="synth-scenario" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Scenario Simulation Mode
              </label>
              <select
                id="synth-scenario"
                value={scenario}
                onChange={(e) => setScenario(e.target.value as SyntheticScenario)}
                className="w-full min-h-[38px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-medium"
              >
                {SCENARIO_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label} — {s.desc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="synth-seed" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Deterministic Seed
              </label>
              <div className="flex gap-1.5">
                <input
                  id="synth-seed"
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setSeed(Math.floor(100000 + Math.random() * 899999))}
                  className="min-h-[38px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  aria-label="Randomize Seed"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="synth-size" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Dataset Size (100 to 1,500,000 rows)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  id="synth-size"
                  type="number"
                  min={100}
                  max={1500000}
                  step={500}
                  value={targetRecords}
                  onChange={(e) => setTargetRecords(Number(e.target.value))}
                  className="w-36 min-h-[34px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono font-semibold"
                />
                {SIZE_PRESETS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTargetRecords(sz)}
                    className={`min-h-[34px] px-2.5 py-1.5 rounded border font-mono text-[11px] transition-colors ${
                      targetRecords === sz
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {sz >= 1000000 ? '1M' : `${sz / 1000}k`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="synth-start" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Start Date
              </label>
              <input
                id="synth-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>

            <div>
              <label htmlFor="synth-end" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                End Date
              </label>
              <input
                id="synth-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>

            <div>
              <label htmlFor="synth-mode" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Batch Mode
              </label>
              <select
                id="synth-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as 'APPEND' | 'REPLACE_SYNTHETIC')}
                className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                <option value="APPEND">Append Versioned Batch</option>
                <option value="REPLACE_SYNTHETIC">Replace Prior Synthetic Data</option>
              </select>
            </div>

            <div>
              <label htmlFor="synth-season" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Seasonality Strength ({Math.round(seasonalityStrength * 100)}%)
              </label>
              <input
                id="synth-season"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={seasonalityStrength}
                onChange={(e) => setSeasonalityStrength(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>

            <div>
              <label htmlFor="synth-outlets" className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                Auto-Bootstrap Outlets (if empty)
              </label>
              <input
                id="synth-outlets"
                type="number"
                min={1}
                max={25}
                value={outletCountIfEmpty}
                onChange={(e) => setOutletCountIfEmpty(Number(e.target.value))}
                className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => handleGenerate()}
                disabled={busyAction !== null || isRunningOrPaused}
                className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Generate {formatNum(targetRecords)} Records
              </button>
            </div>
          </div>

          {/* Active Batch Progress */}
          {activeJob && (
            <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-mono">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{activeJob.batchId}</span>
                  <span className="text-slate-400">·</span>
                  <StatusIndicator
                    kind={
                      activeJob.status === 'COMPLETED'
                        ? 'success'
                        : activeJob.status === 'FAILED' || activeJob.status === 'CANCELLED'
                          ? 'danger'
                          : 'info'
                    }
                    label={activeJob.status}
                  />
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-400 font-sans">{activeJob.currentPhase}</span>
                </div>

                <div className="flex items-center gap-2">
                  {activeJob.status === 'RUNNING' && (
                    <button
                      type="button"
                      onClick={() => handleJobControl('pause')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-white dark:hover:bg-slate-900"
                    >
                      <Pause className="w-3 h-3" aria-hidden="true" /> Pause
                    </button>
                  )}
                  {activeJob.status === 'PAUSED' && (
                    <button
                      type="button"
                      onClick={() => handleJobControl('resume')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-blue-700 text-white rounded"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" /> Resume
                    </button>
                  )}
                  {isRunningOrPaused && (
                    <button
                      type="button"
                      onClick={() => handleJobControl('cancel')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 rounded hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Square className="w-3 h-3" aria-hidden="true" /> Cancel
                    </button>
                  )}
                  {!isRunningOrPaused && (
                    <button
                      type="button"
                      onClick={() => handleGenerate('REPLACE_SYNTHETIC')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded hover:bg-white dark:hover:bg-slate-900"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" /> Regenerate Same Seed
                    </button>
                  )}
                </div>
              </div>

              <div
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Synthetic generation progress"
                className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-sm overflow-hidden"
              >
                <div
                  className={`h-full transition-all duration-200 ${
                    activeJob.status === 'FAILED'
                      ? 'bg-red-600'
                      : activeJob.status === 'COMPLETED'
                        ? 'bg-emerald-600'
                        : 'bg-blue-600'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span>
                  {formatNum(activeJob.generatedRecords)} / {formatNum(activeJob.targetRecords)} rows ({progressPct}%)
                </span>
                <span>
                  Elapsed: {(activeJob.elapsedMs / 1000).toFixed(2)}s · Throughput: {formatNum(activeJob.rowsPerSec)} rows/sec
                </span>
              </div>
            </div>
          )}

          {/* Import Panel */}
          {showImport && (
            <form onSubmit={handleImportSubmit} className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="synth-import-text" className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Import Synthetic POS Records (JSON Array or CSV)
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <label htmlFor="synth-import-fmt" className="sr-only">
                    Import format
                  </label>
                  <select
                    id="synth-import-fmt"
                    value={importFormat}
                    onChange={(e) => setImportFormat(e.target.value as 'json' | 'csv')}
                    className="min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
                  >
                    <option value="json">JSON</option>
                    <option value="csv">CSV</option>
                  </select>
                  <label className="cursor-pointer px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800">
                    Upload File
                    <input type="file" accept=".json,.csv" onChange={handleImportFile} className="hidden" />
                  </label>
                </div>
              </div>
              <textarea
                id="synth-import-text"
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder='[{"tx_date":"2026-06-15","qty":2,"unit_price_idr":48000,"discount_idr":0,"channel_code":"DINE_IN","payment_method":"QRIS"}]'
                className="w-full p-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImport(false)}
                  className="min-h-[32px] px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'import' || !importText.trim()}
                  className="min-h-[32px] px-3.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded disabled:opacity-50"
                >
                  Import & Tag Synthetic
                </button>
              </div>
            </form>
          )}
        </div>
      </SectionCard>

      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label="Synthetic data workbench views"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'datasets', label: `Datasets & Quality Validation (${overview?.datasets.length ?? 0})` },
          { id: 'audit', label: `Application Schema Audit (${audit?.architecture.totalTables ?? 0} Tables)` },
          { id: 'tests', label: 'Automated Verification Suite (TEST 1–15)' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={subTab === t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Dataset History + Validation Report */}
      {subTab === 'datasets' && (
        <div className="space-y-4">
          <SectionCard
            title="Synthetic Dataset Versioning & Export History"
            headerRight={
              hasSyntheticData ? (
                <button
                  type="button"
                  onClick={handleResetSyntheticOnly}
                  className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline"
                >
                  Clear All Synthetic Batches
                </button>
              ) : undefined
            }
          >
            {!overview || overview.datasets.length === 0 ? (
              <EmptyState
                compact
                icon={<Database className="w-5 h-5" aria-hidden="true" />}
                title="No Synthetic Batches Generated Yet"
                description="Configure a deterministic seed and record count above and click Generate."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Batch ID</th>
                      <th scope="col" className="py-2 text-left">Domain & Scenario</th>
                      <th scope="col" className="py-2 text-right">Seed</th>
                      <th scope="col" className="py-2 text-right">Records</th>
                      <th scope="col" className="py-2 text-right">Speed</th>
                      <th scope="col" className="py-2 text-right">Quality</th>
                      <th scope="col" className="py-2 text-left pl-3">Status</th>
                      <th scope="col" className="py-2 text-right">Actions & Export</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {overview.datasets.map((d) => (
                      <tr key={d.batch_id}>
                        <td className="py-2.5 font-mono font-medium">
                          <div>{d.batch_id}</div>
                          <div className="text-[11px] text-slate-400">
                            v{d.dataset_version} · {d.start_date}..{d.end_date}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <div className="font-medium">{d.domain}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Scenario: {d.scenario}</div>
                        </td>
                        <td className="py-2.5 text-right font-mono">{d.seed}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {formatNum(d.generated_records)} / {formatNum(d.target_records)}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">
                          {d.rows_per_sec ? `${formatNum(d.rows_per_sec)}/s` : '—'}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {d.quality_score !== null ? `${d.quality_score.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2.5 pl-3">
                          <StatusIndicator
                            kind={d.status === 'COMPLETED' ? 'success' : d.status === 'FAILED' ? 'danger' : 'info'}
                            label={d.status}
                          />
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleInspectDatasetReport(d)}
                              className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              Validate
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadExport(d.batch_id, 'csv')}
                              className="inline-flex items-center gap-0.5 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" /> CSV
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadExport(d.batch_id, 'json')}
                              className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              JSON
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadExport(d.batch_id, 'xlsx')}
                              className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              XLSX
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBatch(d.batch_id)}
                              className="p-1 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                              aria-label={`Delete batch ${d.batch_id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          {selectedReport && (
            <SectionCard
              title={`Data Quality & Statistical Distribution Report · ${selectedReport.batchId}`}
              subtitle={`Validated at ${selectedReport.validatedAt} · ${selectedReport.passedCount}/${selectedReport.totalChecks} checks passed (${selectedReport.qualityScore.toFixed(1)}%)`}
              headerRight={
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  className="text-xs text-slate-500 hover:underline"
                >
                  Dismiss
                </button>
              }
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs font-mono tabular-nums">
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Sampled Rows</div>
                    <div className="font-semibold mt-0.5">{formatNum(selectedReport.stats.recordCount)}</div>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Mean Net Tx</div>
                    <div className="font-semibold mt-0.5">{formatIDR(selectedReport.stats.meanNetIdr)}</div>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Std Dev (σ)</div>
                    <div className="font-semibold mt-0.5">{formatIDR(selectedReport.stats.stdDevNetIdr)}</div>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Min / Max</div>
                    <div className="font-semibold mt-0.5">
                      {formatIDR(selectedReport.stats.minNetIdr, true)} / {formatIDR(selectedReport.stats.maxNetIdr, true)}
                    </div>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Log-Normal Skew</div>
                    <div className="font-semibold mt-0.5">{selectedReport.stats.skewness.toFixed(2)}</div>
                  </div>
                  <div className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Top 20% Pareto</div>
                    <div className="font-semibold mt-0.5">{selectedReport.stats.paretoTop20SharePct.toFixed(1)}%</div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th scope="col" className="py-2 text-left">Category</th>
                        <th scope="col" className="py-2 text-left">Validation Rule</th>
                        <th scope="col" className="py-2 text-left">Expected</th>
                        <th scope="col" className="py-2 text-left">Actual</th>
                        <th scope="col" className="py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedReport.checks.map((c, idx) => (
                        <tr key={idx}>
                          <td className="py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">{c.category}</td>
                          <td className="py-2 font-medium">{c.name}</td>
                          <td className="py-2 font-mono text-slate-500 dark:text-slate-400">{c.expected}</td>
                          <td className="py-2 font-mono">{c.actual}</td>
                          <td className="py-2 text-right">
                            <StatusIndicator
                              kind={c.status === 'PASS' ? 'success' : c.status === 'WARN' ? 'warning' : 'danger'}
                              label={c.status}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* Tab 2: Application Schema Audit */}
      {subTab === 'audit' && audit && (
        <div className="space-y-4">
          <SectionCard title="Live Application & Database Schema Inventory">
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Architecture: </span>
                  <span className="font-medium">{audit.architecture.stack}</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Database Engine: </span>
                  <span className="font-medium">{audit.architecture.databaseEngine}</span>
                </div>
                <div className="font-mono">
                  Total Rows: {formatNum(audit.architecture.totalRows)} (Real {formatNum(audit.architecture.totalRealRows)} /
                  Synth {formatNum(audit.architecture.totalSyntheticRows)})
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400 mb-1 font-medium">Enforced Business Invariants:</div>
                <ul className="list-disc pl-4 space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  {audit.architecture.businessRules.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </SectionCard>

          <SectionCard>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Table</th>
                    <th scope="col" className="py-2 text-left">Primary Key</th>
                    <th scope="col" className="py-2 text-left">Foreign Keys</th>
                    <th scope="col" className="py-2 text-right">Cols</th>
                    <th scope="col" className="py-2 text-right">Real Rows</th>
                    <th scope="col" className="py-2 text-right">Synthetic Rows</th>
                    <th scope="col" className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {audit.tables.map((t) => (
                    <tr key={t.tableName}>
                      <td className="py-2 font-semibold text-slate-900 dark:text-slate-100">{t.tableName}</td>
                      <td className="py-2 text-slate-500 dark:text-slate-400">{t.primaryKeys.join(', ') || '—'}</td>
                      <td className="py-2 text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                        {t.foreignKeys.length > 0
                          ? t.foreignKeys.map((f) => `${f.from}→${f.referencesTable}`).join(', ')
                          : '—'}
                      </td>
                      <td className="py-2 text-right">{t.columnCount}</td>
                      <td className="py-2 text-right">{formatNum(t.realRows)}</td>
                      <td
                        className={`py-2 text-right ${
                          t.syntheticRows > 0 ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {formatNum(t.syntheticRows)}
                      </td>
                      <td className="py-2 text-right font-semibold">{formatNum(t.totalRows)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* Tab 3: Automated 15-Test Verification Suite */}
      {subTab === 'tests' && (
        <SectionCard
          title="Automated 15-Test Quality, Scale & Reset Isolation Suite"
          subtitle="Executes TEST 1–TEST 15 against live SQLite (1k, 10k, 50k throughput, PK/FK, GL math reconciliation, exports, scenario diff, reset isolation, and empty-DB safety)."
          headerRight={
            <button
              type="button"
              onClick={handleRunTests}
              disabled={runningTests || isRunningOrPaused}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              {runningTests ? 'Executing Suite...' : 'Execute TEST 1–15 Now'}
            </button>
          }
        >
          {activeTestRun ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                <span>
                  Run: <strong>{activeTestRun.runCode ?? activeTestRun.run_code}</strong>
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  Passed: {activeTestRun.passedTests ?? activeTestRun.passed_tests} /{' '}
                  {activeTestRun.totalTests ?? activeTestRun.total_tests}
                </span>
                <span
                  className={
                    (activeTestRun.failedTests ?? activeTestRun.failed_tests ?? 0) > 0
                      ? 'text-red-700 dark:text-red-400 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  Failed: {activeTestRun.failedTests ?? activeTestRun.failed_tests ?? 0}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Total Duration: {formatNum(activeTestRun.totalDurationMs ?? activeTestRun.total_duration_ms ?? 0)} ms
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">ID</th>
                      <th scope="col" className="py-2 text-left">Verification Case</th>
                      <th scope="col" className="py-2 text-left">Measured Metric</th>
                      <th scope="col" className="py-2 text-right">Time</th>
                      <th scope="col" className="py-2 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {parsedTestResults.map((t) => (
                      <tr key={t.testId}>
                        <td className="py-2.5 font-mono font-semibold whitespace-nowrap">{t.testId}</td>
                        <td className="py-2.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{t.name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.details}</div>
                        </td>
                        <td className="py-2.5 font-mono text-xs">{t.metric}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {t.durationMs} ms
                        </td>
                        <td className="py-2.5 text-right">
                          <StatusIndicator kind={t.status === 'PASS' ? 'success' : 'danger'} label={t.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState
              compact
              title="Ready to Run Automated Verification"
              description='Click "Execute TEST 1–15 Now" to benchmark and verify all data invariants end-to-end.'
            />
          )}
        </SectionCard>
      )}

      {/* Confirmation Modal for Reset All Data Empty */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setResetModalOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="synth-reset-title"
            onSubmit={handleConfirmResetAllEmpty}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 id="synth-reset-title" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Reset All Application Data to Empty (Kosong Semua)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  This clears all outlets, POS transactions, products, inventory, employees, journal entries, budgets, assumptions, risks, Monte Carlo runs, and synthetic datasets to 0 rows. Chart of Accounts, Worksheets, and User Roles remain intact.
                </p>
              </div>
            </div>

            <div className="text-xs">
              <label htmlFor="synth-reset-input" className="block text-slate-600 dark:text-slate-300 mb-1">
                Type <span className="font-mono font-bold text-red-600">RESET</span> to confirm:
              </label>
              <input
                id="synth-reset-input"
                autoFocus
                value={resetConfirmInput}
                onChange={(e) => setResetConfirmInput(e.target.value)}
                placeholder="RESET"
                className="w-full min-h-[38px] px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="min-h-[34px] px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetConfirmInput.trim() !== 'RESET' || busyAction === 'reset-all'}
                className="min-h-[34px] px-4 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded disabled:opacity-40"
              >
                {busyAction === 'reset-all' ? 'Clearing...' : 'Confirm Reset All Empty'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
