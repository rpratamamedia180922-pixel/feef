import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type { EChartsOption } from 'echarts';
import { EChartBox } from '../components/EChartBox';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type { NavModuleId, SyntheticActiveJob, SyntheticScenario } from '../types/platform';
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  FileCheck2,
  GitCompare,
  Layers,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';

type SimTabKey =
  | 'templates'
  | 'profile'
  | 'configure'
  | 'monitor'
  | 'coverage'
  | 'quality'
  | 'explorer'
  | 'versions'
  | 'export'
  | 'tests';

type GenerationMode =
  | 'FULL_BUSINESS'
  | 'MASTER_ONLY'
  | 'TRANSACTIONAL_ONLY'
  | 'SELECTED_HUBS'
  | 'PERFORMANCE_STRESS'
  | 'CUSTOM_SCENARIO';

interface TemplateItem {
  id: number;
  template_id: string;
  template_name: string;
  industry_category: string;
  business_concept: string;
  concepts_supported: string[];
  description: string;
  version: string;
  currency: string;
  country: string;
  is_custom: boolean;
  validation_status: 'VALID' | 'INVALID';
  productCount: number;
  ingredientCount: number;
  recipeCount: number;
  defaultOutletCount: number;
  definition: Record<string, any>;
}

interface CustomShock {
  shock_name: string;
  start_date: string;
  end_date: string;
  affected_domain:
    | 'INGREDIENT_COST'
    | 'SALES_VOLUME'
    | 'PAYROLL'
    | 'DELIVERY_COMMISSION'
    | 'WASTE_RATE'
    | 'OUTLET_DOWNTIME';
  impact_magnitude_pct: number;
  recovery_behavior: 'IMMEDIATE' | 'GRADUAL_LINEAR' | 'PERSISTENT';
}

interface BatchRecord {
  id: number;
  batch_id: string;
  dataset_name: string;
  dataset_version: number;
  template_id: string;
  template_version: string;
  business_concept: string;
  scenario: string;
  seed: number;
  generation_mode: string;
  simulation_period: string;
  outlet_count: number;
  target_primary_tx: number;
  actual_primary_tx: number;
  total_db_rows: number;
  job_status: string;
  quality_score: number | null;
  rows_per_sec: number | null;
  created_at: string;
  hubCounts: Record<string, number>;
  reconciliation: Record<string, any>;
}

interface ImpactEstimate {
  templateId: string;
  templateName: string;
  generationMode: string;
  estimatedPrimaryTx: number;
  estimatedTotalDbRows: number;
  estimatedMasterRows: number;
  estimatedTransactionalRows: number;
  estimatedGlLines: number;
  estimatedRuntimeSec: number;
  estimatedDbSizeKb: number;
  outletsPlanned: number;
  monthsSpan: number;
}

const TAB_ITEMS: Array<{ key: SimTabKey; label: string }> = [
  { key: 'templates', label: '01 · Templates' },
  { key: 'profile', label: '02 · Business Profile' },
  { key: 'configure', label: '03 · Configure Sim' },
  { key: 'monitor', label: '04 · Run & Monitor' },
  { key: 'coverage', label: '05 · Module Coverage' },
  { key: 'quality', label: '06 · Quality & Recon' },
  { key: 'explorer', label: '07 · Explorer' },
  { key: 'versions', label: '08 · Version Compare' },
  { key: 'export', label: '09 · Export & Cleanup' },
  { key: 'tests', label: '10 · Tests (01–20)' },
];

const VOLUME_PRESETS = [1000, 5000, 10000, 50000, 100000, 250000];
const HUB_CHOICES = [
  { id: 'ASSUMPTION_HUB', label: 'Assumption Hub (MOD-00..14)' },
  { id: 'POS_COMMERCIAL', label: 'POS & Sales Orders' },
  { id: 'KDS_KITCHEN', label: 'Kitchen Display (KDS)' },
  { id: 'INVENTORY_BOM', label: 'Inventory & BOM Depletion' },
  { id: 'PROCUREMENT', label: 'Procurement (PO & GRN)' },
  { id: 'WORKFORCE_PAYROLL', label: 'Workforce & Payroll' },
  { id: 'FINANCE_GL', label: 'Balanced Double-Entry GL' },
  { id: 'TAX_TREASURY', label: 'Tax & Cash Treasury' },
  { id: 'CRM_LOYALTY', label: 'Customer 360 & Loyalty' },
  { id: 'BI_FORECAST', label: 'BI Metrics & Forecast' },
];

export function IndustrySimulationCenterView({
  darkMode = false,
  onChanged,
  onNavigate,
}: {
  darkMode?: boolean;
  onChanged: () => void;
  onNavigate: (nav: NavModuleId) => void;
}) {
  const [activeTab, setActiveTab] = useState<SimTabKey>('templates');
  const [categoryFilter, setCategoryFilter] = useState<string>('All Industries');
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [selectedTplId, setSelectedTplId] = useState<string>('INDUSTRY_KOREAN');
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string>('');

  // Simulation Config state
  const [datasetName, setDatasetName] = useState<string>('');
  const [generationMode, setGenerationMode] = useState<GenerationMode>('FULL_BUSINESS');
  const [selectedHubs, setSelectedHubs] = useState<string[]>(HUB_CHOICES.map((h) => h.id));
  const [targetPrimaryTx, setTargetPrimaryTx] = useState<number>(5000);
  const [startDate, setStartDate] = useState<string>('2026-01-01');
  const [endDate, setEndDate] = useState<string>('2026-06-30');
  const [outletCount, setOutletCount] = useState<number>(5);
  const [centralKitchenEnabled, setCentralKitchenEnabled] = useState<boolean>(true);
  const [scenario, setScenario] = useState<SyntheticScenario>('BASE');
  const [seed, setSeed] = useState<number>(202608);
  const [seasonalityStrength, setSeasonalityStrength] = useState<number>(0.75);
  const [enableShocks, setEnableShocks] = useState<boolean>(false);
  const [customShocks, setCustomShocks] = useState<CustomShock[]>([
    {
      shock_name: 'Protein Price Spike +18%',
      start_date: '2026-03-01',
      end_date: '2026-03-25',
      affected_domain: 'INGREDIENT_COST',
      impact_magnitude_pct: 18,
      recovery_behavior: 'GRADUAL_LINEAR',
    },
  ]);
  const [applyProfileToOrg, setApplyProfileToOrg] = useState<boolean>(false);
  const [estimate, setEstimate] = useState<ImpactEstimate | null>(null);

  // Job & Monitoring
  const [activeJob, setActiveJob] = useState<SyntheticActiveJob | null>(null);
  const [coverage, setCoverage] = useState<any>(null);
  const [validationReport, setValidationReport] = useState<any>(null);

  // Explorer
  const [explorerTable, setExplorerTable] = useState<string>('pos_transactions');
  const [explorerBatch, setExplorerBatch] = useState<string>('');
  const [explorerPage, setExplorerPage] = useState<number>(1);
  const [explorerData, setExplorerData] = useState<any>(null);

  // Version comparison
  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');
  const [compareResult, setCompareResult] = useState<any>(null);

  // Custom Template Modal / Editor
  const [showCustomEditor, setShowCustomEditor] = useState<boolean>(false);
  const [customJsonText, setCustomJsonText] = useState<string>('');

  // Tests
  const [testRun, setTestRun] = useState<any>(null);
  const [testHistory, setTestHistory] = useState<any[]>([]);
  const [runningTests, setRunningTests] = useState<boolean>(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.template_id === selectedTplId) || templates[0] || null,
    [templates, selectedTplId]
  );

  const loadCore = useCallback(async () => {
    const [tplRes, batchRes, testRes] = await Promise.all([
      apiFetch<{ templates: TemplateItem[] }>(`/api/v1/industry-sim/templates?category=${encodeURIComponent(categoryFilter)}`),
      apiFetch<{ batches: BatchRecord[] }>('/api/v1/industry-sim/batches'),
      apiFetch<{ runs: any[] }>('/api/v1/industry-sim/test-runs'),
    ]);
    setTemplates(tplRes.templates);
    setBatches(batchRes.batches);
    setTestHistory(testRes.runs || []);
    if (testRes.runs?.length > 0 && !testRun) {
      setTestRun(testRes.runs[0]);
    }
    const latestBatch = batchRes.batches[0]?.batch_id || '';
    if (!activeBatchId && latestBatch) {
      setActiveBatchId(latestBatch);
      setExplorerBatch(latestBatch);
      setCompareA(latestBatch);
      if (batchRes.batches[1]) setCompareB(batchRes.batches[1].batch_id);
    }
  }, [categoryFilter, activeBatchId, testRun]);

  useEffect(() => {
    loadCore().catch((e) => setError(e instanceof Error ? e.message : 'Failed to load simulation workspace'));
  }, [loadCore]);

  const refreshEstimate = useCallback(async () => {
    if (!selectedTplId) return;
    try {
      const est = await apiFetch<ImpactEstimate>('/api/v1/industry-sim/estimate', {
        method: 'POST',
        body: JSON.stringify({
          templateId: selectedTplId,
          generationMode,
          selectedHubs,
          targetPrimaryTx,
          startDate,
          endDate,
          outletCount,
          centralKitchenEnabled,
          scenario,
          seed,
        }),
      });
      setEstimate(est);
    } catch {
      // ignore invalid date estimate
    }
  }, [selectedTplId, generationMode, selectedHubs, targetPrimaryTx, startDate, endDate, outletCount, centralKitchenEnabled, scenario, seed]);

  useEffect(() => {
    refreshEstimate();
  }, [refreshEstimate]);

  // Poll active job progress
  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'RUNNING' && activeJob.status !== 'PAUSED')) return;
    const t = setInterval(async () => {
      try {
        const res = await apiFetch<{ job: SyntheticActiveJob }>(`/api/v1/industry-sim/jobs/${activeJob.batchId}`);
        setActiveJob(res.job);
        if (res.job.status === 'COMPLETED' || res.job.status === 'CANCELLED' || res.job.status === 'FAILED') {
          clearInterval(t);
          setActiveBatchId(res.job.batchId);
          setExplorerBatch(res.job.batchId);
          await loadCore();
          onChanged();
          if (res.job.status === 'COMPLETED') {
            setNotice(`Simulation ${res.job.batchId} completed: ${res.job.currentPhase}`);
          }
        }
      } catch {
        clearInterval(t);
      }
    }, 650);
    return () => clearInterval(t);
  }, [activeJob, loadCore, onChanged]);

  const loadCoverage = useCallback(async (bId?: string) => {
    const q = bId ? `?batchId=${encodeURIComponent(bId)}` : '';
    const res = await apiFetch(`/api/v1/industry-sim/coverage${q}`);
    setCoverage(res);
  }, []);

  const loadValidation = useCallback(async (bId: string) => {
    if (!bId) return;
    const res = await apiFetch(`/api/v1/industry-sim/batches/${encodeURIComponent(bId)}/validate`);
    setValidationReport(res);
  }, []);

  const loadExplorer = useCallback(async () => {
    const qs = new URLSearchParams({
      tableName: explorerTable,
      page: String(explorerPage),
      pageSize: '25',
      syntheticOnly: 'true',
    });
    if (explorerBatch) qs.set('batchId', explorerBatch);
    const res = await apiFetch(`/api/v1/industry-sim/explorer?${qs.toString()}`);
    setExplorerData(res);
  }, [explorerTable, explorerBatch, explorerPage]);

  useEffect(() => {
    if (activeTab === 'coverage') loadCoverage(activeBatchId || undefined).catch(() => undefined);
    if (activeTab === 'quality' && activeBatchId) loadValidation(activeBatchId).catch(() => undefined);
    if (activeTab === 'explorer') loadExplorer().catch(() => undefined);
  }, [activeTab, activeBatchId, loadCoverage, loadValidation, loadExplorer]);

  const handleStartSimulation = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    setBusy('simulate');
    try {
      const res = await apiFetch<{ job: SyntheticActiveJob }>('/api/v1/industry-sim/simulate', {
        method: 'POST',
        body: JSON.stringify({
          templateId: selectedTplId,
          datasetName: datasetName.trim() || undefined,
          generationMode,
          selectedHubs,
          targetPrimaryTx,
          startDate,
          endDate,
          outletCount,
          centralKitchenEnabled,
          scenario,
          seed,
          seasonalityStrength,
          enableShocks,
          customShocks: enableShocks ? customShocks : [],
          applyProfileToOrg,
        }),
      });
      setActiveJob(res.job);
      setActiveTab('monitor');
      setNotice(`Started chunked multi-hub simulation ${res.job.batchId} (${selectedTplId}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start simulation');
    } finally {
      setBusy(null);
    }
  };

  const handleJobControl = async (action: 'pause' | 'resume' | 'cancel') => {
    if (!activeJob) return;
    try {
      const res = await apiFetch<{ job: SyntheticActiveJob }>(`/api/v1/industry-sim/jobs/${activeJob.batchId}/${action}`, {
        method: 'POST',
      });
      setActiveJob(res.job);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} job`);
    }
  };

  const handleApplyPeriodPreset = (months: number) => {
    const start = new Date(`${startDate}T00:00:00Z`);
    const base = isNaN(start.getTime()) ? new Date('2026-01-01T00:00:00Z') : start;
    const end = new Date(base);
    end.setUTCMonth(end.getUTCMonth() + months);
    end.setUTCDate(end.getUTCDate() - 1);
    setEndDate(end.toISOString().slice(0, 10));
  };

  const handleSaveCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('save-tpl');
    try {
      const parsed = JSON.parse(customJsonText);
      const res = await apiFetch<{ template: any }>('/api/v1/industry-sim/templates', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      setShowCustomEditor(false);
      setSelectedTplId(res.template.template_id);
      setNotice(`Custom template '${res.template.template_name}' validated & saved.`);
      await loadCore();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid custom template JSON');
    } finally {
      setBusy(null);
    }
  };

  const handleCompare = async () => {
    if (!compareA || !compareB) return;
    setError(null);
    try {
      const res = await apiFetch(`/api/v1/industry-sim/compare?batchA=${encodeURIComponent(compareA)}&batchB=${encodeURIComponent(compareB)}`);
      setCompareResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed');
    }
  };

  const handleExport = async (format: 'json' | 'csv' | 'xlsx', scope: 'complete' | 'table' | 'validation' | 'metadata') => {
    if (!activeBatchId) return;
    setError(null);
    setBusy(`exp-${format}`);
    try {
      const res = await apiFetch<{ filename: string; mimeType: string; content: string; isBinary: boolean }>(
        '/api/v1/industry-sim/export',
        {
          method: 'POST',
          body: JSON.stringify({ batchId: activeBatchId, format, scope, tableName: explorerTable }),
        }
      );
      let blob: Blob;
      if (res.isBinary) {
        const bin = atob(res.content);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        blob = new Blob([bytes], { type: res.mimeType });
      } else {
        blob = new Blob([res.content], { type: res.mimeType });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
      setNotice(`Exported ${res.filename} cleanly.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteBatch = async (bId: string) => {
    setError(null);
    setBusy(`del-${bId}`);
    try {
      const res = await apiFetch<{ totalDeleted: number }>(`/api/v1/industry-sim/batches/${encodeURIComponent(bId)}`, {
        method: 'DELETE',
      });
      setNotice(`Safely deleted ${res.totalDeleted.toLocaleString()} synthetic rows for ${bId}. Real business data untouched.`);
      if (activeBatchId === bId) setActiveBatchId('');
      await loadCore();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch delete failed (Admin/Owner role required)');
    } finally {
      setBusy(null);
    }
  };

  const handleResetAllSynthetic = async () => {
    setError(null);
    setBusy('reset-all');
    try {
      const res = await apiFetch<{ batchesDeleted: number; deletedRows: number }>('/api/v1/industry-sim/reset-synthetic', {
        method: 'POST',
      });
      setNotice(`Cleared ${res.batchesDeleted} synthetic simulation batches (${res.deletedRows.toLocaleString()} rows). Real business data preserved.`);
      setActiveBatchId('');
      setValidationReport(null);
      await loadCore();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset synthetic failed');
    } finally {
      setBusy(null);
    }
  };

  const handleRunTests = async () => {
    setError(null);
    setRunningTests(true);
    try {
      const res = await apiFetch('/api/v1/industry-sim/run-tests', {
        method: 'POST',
        body: JSON.stringify({ skip50kBenchmark: false }),
      });
      setTestRun(res);
      setNotice(`Automated Suite completed: ${(res as any).passed}/${(res as any).total} tests passed in ${(res as any).durationMs}ms.`);
      await loadCore();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Automated test suite failed');
    } finally {
      setRunningTests(false);
    }
  };

  const channelChartOption = useMemo<EChartsOption | null>(() => {
    if (!validationReport?.statistics?.channelMix?.length) return null;
    const mix = validationReport.statistics.channelMix as Array<{ channel: string; revenueIdr: number }>;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 60, right: 20, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: mix.map((m) => m.channel),
        axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: darkMode ? '#94a3b8' : '#475569',
          formatter: (v: number) => `${(v / 1_000_000).toFixed(0)}M`,
        },
      },
      series: [
        {
          type: 'bar',
          data: mix.map((m) => m.revenueIdr),
          itemStyle: { color: '#1d4ed8', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [validationReport, darkMode]);

  const totalSynRowsAllBatches = useMemo(
    () => batches.reduce((s, b) => s + Number(b.total_db_rows || 0), 0),
    [batches]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="00A · Universal Industry Template & Synthetic Simulation Engine"
        subtitle="Multi-industry F&B template registry, dependency-aware enterprise data generator, BOM reconciliation & 20-case verification suite"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('assumptions')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Back to Assumptions Hub
            </button>
            <button
              type="button"
              onClick={() => handleStartSimulation()}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              Run Selected Template ({formatNum(targetPrimaryTx)} tx)
            </button>
          </div>
        }
      />

      {notice && (
        <FeedbackBanner tone="success" title="Simulation Engine Update" message={notice} onDismiss={() => setNotice(null)} />
      )}
      {error && <FeedbackBanner tone="error" title="Simulation Engine Error" message={error} onDismiss={() => setError(null)} />}

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Industry Templates"
          value={`${templates.length} Active`}
          subtext="Korean, Japanese, Western, Indo, Coffee, Italian, Beverage"
          tone="primary"
          icon={<Layers className="w-4 h-4" />}
        />
        <StatCard
          label="Active Simulation Template"
          value={selectedTemplate?.template_id.replace('INDUSTRY_', '') || '—'}
          subtext={selectedTemplate ? `${selectedTemplate.productCount} SKUs · ${selectedTemplate.ingredientCount} Ingredients · 100% BOM` : 'Select a template'}
          tone="neutral"
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
        <StatCard
          label="Simulated Batches & Rows"
          value={`${batches.length} Batches`}
          subtext={`${formatNum(totalSynRowsAllBatches)} tagged synthetic DB rows`}
          tone="warning"
          icon={<Database className="w-4 h-4" />}
        />
        <StatCard
          label="Verification Status"
          value={testRun ? `${testRun.passed_count ?? testRun.passed}/${testRun.total_count ?? testRun.total} PASS` : 'Ready'}
          subtext={activeBatchId ? `Inspecting ${activeBatchId.slice(0, 18)}` : 'Run TEST 01–20 to benchmark'}
          tone={testRun && (testRun.passed_count ?? testRun.passed) === 20 ? 'success' : 'neutral'}
          icon={<ShieldCheck className="w-4 h-4" />}
        />
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        {TAB_ITEMS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === t.key
                ? 'bg-blue-700 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 01: INDUSTRY TEMPLATE LIBRARY */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {['All Industries', 'Restaurant', 'Fast Food', 'Coffee & Bakery', 'Beverage', 'Custom'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                    categoryFilter === cat
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (selectedTemplate) {
                  const clone = {
                    ...selectedTemplate.definition,
                    template_id: `CUSTOM_${selectedTemplate.template_id.replace('INDUSTRY_', '')}_V2`,
                    template_name: `${selectedTemplate.template_name} (Custom Clone)`,
                    industry_category: 'Custom',
                  };
                  setCustomJsonText(JSON.stringify(clone, null, 2));
                }
                setShowCustomEditor((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              {showCustomEditor ? 'Close Custom Template Editor' : 'New / Clone Custom Template'}
            </button>
          </div>

          {showCustomEditor && (
            <SectionCard title="Custom Industry Template JSON Builder & Schema Validator">
              <form onSubmit={handleSaveCustomTemplate} className="space-y-3">
                <textarea
                  value={customJsonText}
                  onChange={(e) => setCustomJsonText(e.target.value)}
                  rows={12}
                  className="w-full font-mono text-xs p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={busy === 'save-tpl'}
                    className="px-4 py-1.5 rounded bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    Validate & Save Custom Template
                  </button>
                </div>
              </form>
            </SectionCard>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {templates.map((tpl) => {
              const isSelected = tpl.template_id === selectedTplId;
              return (
                <div
                  key={tpl.template_id}
                  className={`rounded-lg border p-4 transition-colors flex flex-col justify-between ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono text-blue-700 dark:text-blue-400 font-semibold">
                          {tpl.template_id} · v{tpl.version}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{tpl.template_name}</h3>
                      </div>
                      <StatusIndicator label={tpl.validation_status} tone={tpl.validation_status === 'VALID' ? 'success' : 'danger'} />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tpl.description}</p>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Menu SKUs</div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{tpl.productCount}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Ingredients</div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{tpl.ingredientCount}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">BOM Links</div>
                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {tpl.recipeCount}/{tpl.productCount}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-4 mt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTplId(tpl.template_id);
                        setOutletCount(tpl.defaultOutletCount || 5);
                        setActiveTab('profile');
                      }}
                      className="flex-1 py-1.5 px-2.5 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Inspect Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTplId(tpl.template_id);
                        setOutletCount(tpl.defaultOutletCount || 5);
                        setActiveTab('configure');
                      }}
                      className={`flex-1 py-1.5 px-2.5 rounded text-xs font-semibold ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-900 dark:bg-slate-700 text-white hover:bg-blue-700'
                      }`}
                    >
                      {isSelected ? 'Selected · Configure' : 'Use Template'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 02: BUSINESS PROFILE GENERATOR */}
      {activeTab === 'profile' && selectedTemplate && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Generated Company & Operating Profile" className="lg:col-span-1">
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <dt className="text-slate-500">Company</dt>
                <dd className="font-semibold text-right">{selectedTemplate.definition.business_profile.company_name}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <dt className="text-slate-500">Legal Entity</dt>
                <dd className="font-medium text-right">{selectedTemplate.definition.business_profile.legal_entity}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <dt className="text-slate-500">Concept</dt>
                <dd className="font-medium text-right">{selectedTemplate.business_concept}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <dt className="text-slate-500">Tax Assumption</dt>
                <dd className="font-medium text-right">{selectedTemplate.definition.default_tax_profile}</dd>
              </div>
              <div className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <dt className="text-slate-500">Base AOV / Daily Tx</dt>
                <dd className="font-mono tabular-nums">
                  {formatIDR(selectedTemplate.definition.simulation_defaults.base_aov_idr)} ·{' '}
                  {selectedTemplate.definition.simulation_defaults.default_daily_tx}/day
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Target EBITDA</dt>
                <dd className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatPct(selectedTemplate.definition.financial.target_ebitda_margin_pct)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyProfileToOrg}
                  onChange={(e) => setApplyProfileToOrg(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Temporarily apply this industry profile name & category to Organization header when running simulation (snapshot-backed; automatically restored on batch deletion).
                </span>
              </label>
            </div>
          </SectionCard>

          <SectionCard title={`Template Menu Catalog (${selectedTemplate.productCount} SKUs)`} className="lg:col-span-2">
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">Product Name</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Station</th>
                    <th className="py-2 pr-3 text-right">Price</th>
                    <th className="py-2 text-right">Mix %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedTemplate.definition.commercial.products.map((p: any) => (
                    <tr key={p.sku}>
                      <td className="py-1.5 pr-3 font-mono text-[11px] text-slate-500">{p.sku}</td>
                      <td className="py-1.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{p.name}</td>
                      <td className="py-1.5 pr-3 text-slate-600 dark:text-slate-400">{p.category}</td>
                      <td className="py-1.5 pr-3 font-mono text-[11px]">{p.default_station}</td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{formatIDR(p.selling_price_idr)}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{p.product_mix_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 03: SIMULATION CONFIGURATION & IMPACT ESTIMATOR */}
      {activeTab === 'configure' && (
        <form onSubmit={handleStartSimulation} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <SectionCard title="1. Volume, Horizon & Outlet Configuration" className="lg:col-span-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Industry Template</label>
                <select
                  value={selectedTplId}
                  onChange={(e) => setSelectedTplId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {templates.map((t) => (
                    <option key={t.template_id} value={t.template_id}>
                      {t.template_id} · {t.template_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Generation Mode</label>
                <select
                  value={generationMode}
                  onChange={(e) => setGenerationMode(e.target.value as GenerationMode)}
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="FULL_BUSINESS">Full Business Simulation (All 15 Modules)</option>
                  <option value="MASTER_ONLY">Master Data & Assumption Hub Only</option>
                  <option value="TRANSACTIONAL_ONLY">Transactional Only (POS + GL + Ops)</option>
                  <option value="SELECTED_HUBS">Selected Hubs Only</option>
                  <option value="PERFORMANCE_STRESS">Performance Stress Mode (High Volume)</option>
                  <option value="CUSTOM_SCENARIO">Custom Scenario & Shocks</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Primary Transactions Volume Preset or Custom (100 – 500,000)
                </label>
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  {VOLUME_PRESETS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setTargetPrimaryTx(v)}
                      className={`px-2.5 py-1 rounded border text-xs font-mono tabular-nums ${
                        targetPrimaryTx === v
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {formatNum(v)}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={100}
                    max={500000}
                    value={targetPrimaryTx}
                    onChange={(e) => setTargetPrimaryTx(Number(e.target.value))}
                    className="w-28 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">End Date (Period Presets)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                  {[1, 3, 6, 12, 24, 36].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleApplyPeriodPreset(m)}
                      className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-mono hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {m}M
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Multi-Outlet Count (1 – 100)</label>
                <div className="flex items-center gap-1.5">
                  {[1, 3, 5, 10, 25, 50].map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setOutletCount(o)}
                      className={`px-2 py-1.5 rounded border text-xs font-mono ${
                        outletCount === o
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {o}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={outletCount}
                    onChange={(e) => setOutletCount(Number(e.target.value))}
                    className="w-16 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Economic Scenario & Seed</label>
                <div className="flex items-center gap-2">
                  <select
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as SyntheticScenario)}
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="BASE">BASE</option>
                    <option value="BULL">BULL (+24% Vol)</option>
                    <option value="BEAR">BEAR (-22% Vol)</option>
                    <option value="STRESS">STRESS (Shock + Waste)</option>
                    <option value="RECOVERY">RECOVERY (Rebound)</option>
                  </select>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value))}
                    aria-label="Deterministic seed"
                    className="w-24 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Dataset Label (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Q1–Q2 Korean Chain Stress Run"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="flex items-center gap-4 pt-5">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={centralKitchenEnabled}
                    onChange={(e) => setCentralKitchenEnabled(e.target.checked)}
                  />
                  <span>Central Kitchen Warehouse</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableShocks}
                    onChange={(e) => setEnableShocks(e.target.checked)}
                  />
                  <span>Inject Custom Shocks</span>
                </label>
              </div>
            </div>

            {generationMode === 'SELECTED_HUBS' && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold mb-2">Active Hub Modules</div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                  {HUB_CHOICES.map((h) => (
                    <label key={h.id} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedHubs.includes(h.id)}
                        onChange={(e) => {
                          setSelectedHubs((prev) =>
                            e.target.checked ? [...prev, h.id] : prev.filter((x) => x !== h.id)
                          );
                        }}
                      />
                      <span>{h.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {enableShocks && (
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Time-Window Custom Shocks</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomShocks((prev) => [
                        ...prev,
                        {
                          shock_name: 'Rainy Season Traffic Drop -20%',
                          start_date: startDate,
                          end_date: endDate,
                          affected_domain: 'SALES_VOLUME',
                          impact_magnitude_pct: -20,
                          recovery_behavior: 'GRADUAL_LINEAR',
                        },
                      ])
                    }
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    + Add Shock Event
                  </button>
                </div>
                {customShocks.map((sh, idx) => (
                  <div key={idx} className="grid grid-cols-2 md:grid-cols-6 gap-2 items-center p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <input
                      value={sh.shock_name}
                      onChange={(e) =>
                        setCustomShocks((prev) => prev.map((x, i) => (i === idx ? { ...x, shock_name: e.target.value } : x)))
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <select
                      value={sh.affected_domain}
                      onChange={(e) =>
                        setCustomShocks((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, affected_domain: e.target.value as any } : x))
                        )
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="INGREDIENT_COST">INGREDIENT_COST</option>
                      <option value="SALES_VOLUME">SALES_VOLUME</option>
                      <option value="WASTE_RATE">WASTE_RATE</option>
                      <option value="PAYROLL">PAYROLL</option>
                      <option value="OUTLET_DOWNTIME">OUTLET_DOWNTIME</option>
                    </select>
                    <input
                      type="date"
                      value={sh.start_date}
                      onChange={(e) =>
                        setCustomShocks((prev) => prev.map((x, i) => (i === idx ? { ...x, start_date: e.target.value } : x)))
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <input
                      type="date"
                      value={sh.end_date}
                      onChange={(e) =>
                        setCustomShocks((prev) => prev.map((x, i) => (i === idx ? { ...x, end_date: e.target.value } : x)))
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <input
                      type="number"
                      value={sh.impact_magnitude_pct}
                      onChange={(e) =>
                        setCustomShocks((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, impact_magnitude_pct: Number(e.target.value) } : x))
                        )
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomShocks((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-600 text-xs font-medium hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Pre-Execution Impact Estimator */}
          <SectionCard title="2. Pre-Execution Impact Preview" className="lg:col-span-1">
            {estimate ? (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Primary POS Tx Target</span>
                    <span className="font-mono font-semibold">{formatNum(estimate.estimatedPrimaryTx)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Predicted Total DB Rows</span>
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                      ~{formatNum(estimate.estimatedTotalDbRows)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Master + Hub Rows</span>
                    <span className="font-mono">{formatNum(estimate.estimatedMasterRows)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Estimated Runtime</span>
                    <span className="font-mono">~{estimate.estimatedRuntimeSec}s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Estimated DB Footprint</span>
                    <span className="font-mono">~{formatNum(estimate.estimatedDbSizeKb)} KB</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  All records are stamped with <span className="font-mono">is_synthetic = 1</span> and a unique{' '}
                  <span className="font-mono">synthetic_batch_id</span>. Real business data (<span className="font-mono">is_synthetic = 0</span>) is strictly isolated.
                </p>
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full py-2.5 px-4 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4" />
                  Launch Full Multi-Hub Simulation
                </button>
              </div>
            ) : (
              <EmptyState title="Estimator Unavailable" description="Verify start and end date configuration." />
            )}
          </SectionCard>
        </form>
      )}

      {/* TAB 04: DATASET GENERATION & JOB MONITOR */}
      {activeTab === 'monitor' && (
        <div className="space-y-4">
          {activeJob && (
            <SectionCard title={`Active Job Monitor · ${activeJob.batchId}`}>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <StatusIndicator
                      label={activeJob.status}
                      tone={
                        activeJob.status === 'COMPLETED'
                          ? 'success'
                          : activeJob.status === 'FAILED' || activeJob.status === 'CANCELLED'
                            ? 'danger'
                            : 'info'
                      }
                    />
                    <span className="text-slate-600 dark:text-slate-300">{activeJob.currentPhase}</span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-500">
                    {formatNum(activeJob.generatedRecords)} / {formatNum(activeJob.targetRecords)} primary tx ·{' '}
                    {formatNum(activeJob.rowsPerSec)} rows/sec
                  </div>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        activeJob.targetRecords > 0
                          ? Math.round((activeJob.generatedRecords / activeJob.targetRecords) * 100)
                          : 100
                      )}%`,
                    }}
                  />
                </div>
                {(activeJob.status === 'RUNNING' || activeJob.status === 'PAUSED') && (
                  <div className="flex gap-2">
                    {activeJob.status === 'RUNNING' ? (
                      <button
                        type="button"
                        onClick={() => handleJobControl('pause')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium"
                      >
                        <Pause className="w-3.5 h-3.5" /> Pause
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleJobControl('resume')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded bg-blue-700 text-white text-xs font-medium"
                      >
                        <Play className="w-3.5 h-3.5" /> Resume
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleJobControl('cancel')}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded border border-rose-300 text-rose-700 text-xs font-medium"
                    >
                      <Square className="w-3.5 h-3.5" /> Cancel
                    </button>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          <SectionCard title="Provenance Registry & Executed Batches">
            {batches.length === 0 ? (
              <EmptyState
                title="No Universal Simulation Batches Yet"
                description="Choose an industry template in Tab 01 or Tab 03 and launch a simulation run."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Batch ID</th>
                      <th className="py-2 pr-3">Template / Scenario</th>
                      <th className="py-2 pr-3">Period</th>
                      <th className="py-2 pr-3 text-right">Outlets</th>
                      <th className="py-2 pr-3 text-right">Primary Tx</th>
                      <th className="py-2 pr-3 text-right">Total DB Rows</th>
                      <th className="py-2 pr-3 text-right">Quality</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {batches.map((b) => (
                      <tr key={b.batch_id} className={activeBatchId === b.batch_id ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                        <td className="py-2 pr-3 font-mono text-[11px]">{b.batch_id}</td>
                        <td className="py-2 pr-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{b.template_id}</div>
                          <div className="text-[11px] text-slate-500">
                            {b.scenario} · Seed {b.seed} · {b.generation_mode}
                          </div>
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px]">{b.simulation_period}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{b.outlet_count}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatNum(b.actual_primary_tx)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold">{formatNum(b.total_db_rows)}</td>
                        <td className="py-2 pr-3 text-right">
                          {b.quality_score !== null ? (
                            <StatusIndicator
                              label={`${b.quality_score.toFixed(1)}%`}
                              tone={b.quality_score >= 85 ? 'success' : b.quality_score >= 60 ? 'warning' : 'danger'}
                            />
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveBatchId(b.batch_id);
                              setExplorerBatch(b.batch_id);
                              setActiveTab('quality');
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                          >
                            Validate
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBatch(b.batch_id)}
                            className="text-rose-600 hover:underline font-medium"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* TAB 05: LIVE CROSS-MODULE COVERAGE MATRIX */}
      {activeTab === 'coverage' && (
        <SectionCard
          title="Live Cross-Module Coverage Matrix (Real SQLite Row Verification)"
          actions={
            <div className="flex items-center gap-2 text-xs">
              <select
                value={activeBatchId}
                onChange={(e) => {
                  setActiveBatchId(e.target.value);
                  loadCoverage(e.target.value || undefined);
                }}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              >
                <option value="">All Synthetic Batches</option>
                {batches.map((b) => (
                  <option key={b.batch_id} value={b.batch_id}>
                    {b.batch_id} ({b.template_id})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => loadCoverage(activeBatchId || undefined)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
          }
        >
          {coverage ? (
            <div className="space-y-3">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Connected Domains: <span className="font-mono font-semibold">{coverage.connectedDomains}/{coverage.totalDomains}</span> ·
                Verified PASS: <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">{coverage.passedDomains}/{coverage.totalDomains}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">RasaOps Domain / Module</th>
                      <th className="py-2 pr-3">Hub</th>
                      <th className="py-2 pr-3 text-right">Synthetic Rows</th>
                      <th className="py-2 pr-3 text-right">Real Rows</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Live DB Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {coverage.modules.map((m: any) => (
                      <tr key={m.moduleCode}>
                        <td className="py-2 pr-3 font-mono font-semibold">{m.moduleCode}</td>
                        <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">{m.moduleName}</td>
                        <td className="py-2 pr-3 text-slate-500">{m.hubGroup}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold">{formatNum(m.syntheticRowCount)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-500">{formatNum(m.realRowCount)}</td>
                        <td className="py-2 pr-3">
                          <StatusIndicator
                            label={m.status}
                            tone={
                              m.status === 'PASS'
                                ? 'success'
                                : m.status === 'FAILED' || m.status === 'NOT CONNECTED'
                                  ? 'danger'
                                  : m.status === 'WARNING'
                                    ? 'warning'
                                    : 'neutral'
                            }
                          />
                        </td>
                        <td className="py-2 text-[11px] text-slate-500">{m.integrityDetail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState title="Select or Run a Batch" description="Run a simulation batch to inspect real database coverage." />
          )}
        </SectionCard>
      )}

      {/* TAB 06: DATA QUALITY & FINANCIAL RECONCILIATION */}
      {activeTab === 'quality' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={activeBatchId}
              onChange={(e) => {
                setActiveBatchId(e.target.value);
                loadValidation(e.target.value);
              }}
              className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
            >
              <option value="">Select Batch to Validate</option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  {b.batch_id} · {b.template_id}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => activeBatchId && loadValidation(activeBatchId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-700 text-white text-xs font-semibold"
            >
              <FileCheck2 className="w-3.5 h-3.5" /> Re-Run Financial Reconciliation
            </button>
          </div>

          {validationReport ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard
                  label="Validation Quality Score"
                  value={`${validationReport.qualityScore.toFixed(1)}%`}
                  subtext={`${validationReport.passedCount}/${validationReport.totalChecks} checks passed`}
                  tone={validationReport.qualityScore >= 85 ? 'success' : 'danger'}
                />
                <StatCard
                  label="POS Net vs GL Net Revenue"
                  value={formatIDR(validationReport.reconciliationSummary.posNetRevenueIdr, true)}
                  subtext={`GL: ${formatIDR(validationReport.reconciliationSummary.glNetRevenueIdr, true)}`}
                  tone="primary"
                />
                <StatCard
                  label="GL COGS vs BOM Depletion"
                  value={formatIDR(validationReport.reconciliationSummary.glCogsIdr, true)}
                  subtext={`Inventory: ${formatIDR(validationReport.reconciliationSummary.inventoryConsumptionIdr, true)}`}
                  tone="neutral"
                />
                <StatCard
                  label="Ticket Spread (Mean / P95)"
                  value={formatIDR(validationReport.statistics.meanNetIdr)}
                  subtext={`Median ${formatIDR(validationReport.statistics.medianNetIdr)} · Skew ${validationReport.statistics.skewness}`}
                  tone="neutral"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <SectionCard title="Reconciliation & Structural Checks" className="lg:col-span-2">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Category</th>
                          <th className="py-2 pr-3">Check</th>
                          <th className="py-2 pr-3">Expected</th>
                          <th className="py-2 pr-3">Actual</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {validationReport.checks.map((c: any, idx: number) => (
                          <tr key={idx}>
                            <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">{c.category}</td>
                            <td className="py-2 pr-3 font-medium">{c.name}</td>
                            <td className="py-2 pr-3 text-slate-500">{c.expected}</td>
                            <td className="py-2 pr-3 font-mono text-[11px]">{c.actual}</td>
                            <td className="py-2">
                              <StatusIndicator label={c.status} tone={c.status === 'PASS' ? 'success' : c.status === 'WARN' ? 'warning' : 'danger'} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>

                <SectionCard title="Simulated Channel Revenue Mix" className="lg:col-span-1">
                  {channelChartOption ? (
                    <EChartBox option={channelChartOption} height={260} />
                  ) : (
                    <EmptyState title="No Channel Metrics" description="Requires COMPLETED POS transactions." />
                  )}
                </SectionCard>
              </div>
            </>
          ) : (
            <EmptyState title="No Validation Report Loaded" description="Select a synthetic batch above to run reconciliation checks." />
          )}
        </div>
      )}

      {/* TAB 07: PAGINATED DATASET EXPLORER */}
      {activeTab === 'explorer' && (
        <SectionCard
          title="Paginated Synthetic Dataset Explorer"
          actions={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={explorerTable}
                onChange={(e) => {
                  setExplorerTable(e.target.value);
                  setExplorerPage(1);
                }}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              >
                {(explorerData?.availableTables || [{ key: 'pos_transactions', label: 'POS Transactions' }]).map((t: any) => (
                  <option key={t.key} value={t.key}>
                    {t.label} ({t.key})
                  </option>
                ))}
              </select>
              <select
                value={explorerBatch}
                onChange={(e) => {
                  setExplorerBatch(e.target.value);
                  setExplorerPage(1);
                }}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.batch_id} value={b.batch_id}>
                    {b.batch_id}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {explorerData?.rows?.length ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing page {explorerData.page} of {explorerData.totalPages} ({formatNum(explorerData.total)} matching rows)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={explorerPage <= 1}
                    onClick={() => setExplorerPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={explorerPage >= explorerData.totalPages}
                    onClick={() => setExplorerPage((p) => p + 1)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-800 uppercase text-slate-500">
                    <tr>
                      {explorerData.columns.slice(0, 10).map((col: string) => (
                        <th key={col} className="py-1.5 pr-3 font-mono whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {explorerData.rows.map((row: any, idx: number) => (
                      <tr key={idx}>
                        {explorerData.columns.slice(0, 10).map((col: string) => (
                          <td key={col} className="py-1.5 pr-3 font-mono whitespace-nowrap max-w-[200px] truncate">
                            {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState title="No Matching Rows" description="Try selecting another table or running a synthetic simulation batch." />
          )}
        </SectionCard>
      )}

      {/* TAB 08: DATASET VERSION CONTROL & COMPARISON */}
      {activeTab === 'versions' && (
        <SectionCard title="Dataset Version Control & Side-by-Side Comparison">
          <div className="flex flex-wrap items-center gap-3 mb-4 text-xs">
            <select
              value={compareA}
              onChange={(e) => setCompareA(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            >
              <option value="">Baseline Batch A</option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  v{b.dataset_version} · {b.template_id} ({b.scenario})
                </option>
              ))}
            </select>
            <select
              value={compareB}
              onChange={(e) => setCompareB(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            >
              <option value="">Comparison Batch B</option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  v{b.dataset_version} · {b.template_id} ({b.scenario})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCompare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-700 text-white font-semibold"
            >
              <GitCompare className="w-3.5 h-3.5" /> Compare Versions
            </button>
          </div>
          {compareResult ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {[
                { title: `Batch A · ${compareResult.batchA.templateId}`, d: compareResult.batchA },
                { title: `Batch B · ${compareResult.batchB.templateId}`, d: compareResult.batchB },
              ].map((card) => (
                <div key={card.title} className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-2 tabular-nums">
                  <div className="font-semibold text-sm">{card.title}</div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Scenario / Seed</span>
                    <span className="font-mono">{card.d.scenario} · {card.d.seed}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Net Revenue</span>
                    <span className="font-mono font-semibold">{formatIDR(card.d.netRevenueIdr, true)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">BOM COGS</span>
                    <span className="font-mono">{formatIDR(card.d.cogsIdr, true)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Gross Margin</span>
                    <span className="font-mono">{formatPct(card.d.grossMarginPct)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total DB Rows</span>
                    <span className="font-mono">{formatNum(card.d.totalDbRows)}</span>
                  </div>
                </div>
              ))}
              <div className="p-3 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 space-y-2 tabular-nums">
                <div className="font-semibold text-sm">Variance (B vs A)</div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Net Revenue Delta</span>
                  <span className="font-mono font-semibold">
                    {formatIDR(compareResult.deltas.netRevenueDeltaIdr, true)} ({compareResult.deltas.netRevenueDeltaPct}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">AOV Delta</span>
                  <span className="font-mono">{formatIDR(compareResult.deltas.aovDeltaIdr)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Margin Delta</span>
                  <span className="font-mono">{compareResult.deltas.grossMarginDeltaPts} pts</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">DB Row Delta</span>
                  <span className="font-mono">{formatNum(compareResult.deltas.totalDbRowsDelta)}</span>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState title="Compare Any Two Batches" description="Select two simulated dataset versions to compare revenue, margin, AOV, and row counts." />
          )}
        </SectionCard>
      )}

      {/* TAB 09: EXPORT, RESET & SAFE CLEANUP */}
      {activeTab === 'export' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SectionCard title="Export Simulated Batch (JSON / CSV / XLSX)">
            <div className="space-y-3 text-xs">
              <select
                value={activeBatchId}
                onChange={(e) => setActiveBatchId(e.target.value)}
                className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              >
                <option value="">Select Batch to Export</option>
                {batches.map((b) => (
                  <option key={b.batch_id} value={b.batch_id}>
                    {b.batch_id} · {b.template_id}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!activeBatchId || busy !== null}
                  onClick={() => handleExport('xlsx', 'complete')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-700 text-white font-semibold disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> Export Multi-Sheet Excel (.xlsx)
                </button>
                <button
                  type="button"
                  disabled={!activeBatchId || busy !== null}
                  onClick={() => handleExport('json', 'complete')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                >
                  <Download className="w-3.5 h-3.5" /> Complete JSON
                </button>
                <button
                  type="button"
                  disabled={!activeBatchId || busy !== null}
                  onClick={() => handleExport('csv', 'table')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                >
                  <Download className="w-3.5 h-3.5" /> Current Explorer Table CSV
                </button>
                <button
                  type="button"
                  disabled={!activeBatchId || busy !== null}
                  onClick={() => handleExport('json', 'validation')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                >
                  <Download className="w-3.5 h-3.5" /> Validation Report JSON
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Safe Synthetic-Only Cleanup & Isolation Controls">
            <div className="space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Cleanup targets exclusively rows stamped with <span className="font-mono">is_synthetic = 1</span>. Real business data (<span className="font-mono">is_synthetic = 0</span>) and baseline QSR models are never deleted or mutated.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!activeBatchId || busy !== null}
                  onClick={() => activeBatchId && handleDeleteBatch(activeBatchId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-amber-300 text-amber-800 dark:text-amber-300 font-semibold disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Selected Batch
                </button>
                <button
                  type="button"
                  disabled={batches.length === 0 || busy !== null}
                  onClick={handleResetAllSynthetic}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-semibold disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Reset All Universal Synthetic Batches
                </button>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {/* TAB 10: AUTOMATED ACCEPTANCE TESTS (TEST 01 - TEST 20) */}
      {activeTab === 'tests' && (
        <SectionCard
          title="Automated Simulation & Reconciliation Test Suite (TEST 01 – TEST 20)"
          actions={
            <button
              type="button"
              disabled={runningTests}
              onClick={handleRunTests}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5" />
              {runningTests ? 'Running All 20 Tests (incl. 50k Benchmark)...' : 'Run All 20 Automated Tests'}
            </button>
          }
        >
          {testRun?.cases?.length ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <StatusIndicator
                  label={`${testRun.passed_count ?? testRun.passed}/${testRun.total_count ?? testRun.total} PASSED`}
                  tone={(testRun.passed_count ?? testRun.passed) === (testRun.total_count ?? testRun.total) ? 'success' : 'danger'}
                />
                <span className="font-mono text-slate-500">
                  Run: {testRun.run_code || testRun.runCode} · Duration: {testRun.duration_ms ?? testRun.durationMs} ms
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Test Case</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Duration</th>
                      <th className="py-2">Measured Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {testRun.cases.map((c: any) => (
                      <tr key={c.testId}>
                        <td className="py-2 pr-3 font-mono font-semibold">{c.testId}</td>
                        <td className="py-2 pr-3 font-medium">{c.name}</td>
                        <td className="py-2 pr-3">
                          <StatusIndicator label={c.pass ? 'PASS' : 'FAIL'} tone={c.pass ? 'success' : 'danger'} />
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-500">{c.durationMs}ms</td>
                        <td className="py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">{c.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {testHistory.length > 1 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                  Recent test runs recorded: {testHistory.length} runs logged in <span className="font-mono">synthetic_test_runs</span>.
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              title="No Automated Test Runs Recorded Yet"
              description="Click 'Run All 20 Automated Tests' above to execute template, BOM, POS, KDS, Inventory, Payroll, GL reconciliation, isolation, determinism & 50k throughput checks."
            />
          )}
        </SectionCard>
      )}
    </div>
  );
}
