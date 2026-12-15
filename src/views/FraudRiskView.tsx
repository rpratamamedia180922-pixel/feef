import { useCallback, useEffect, useState } from 'react';
import type {
  FraudDataScope,
  FraudHealthResponse,
  FraudOverviewResponse,
  Outlet,
  UserRole,
} from '../types/platform';
import { apiFetch } from '../lib/api';
import { FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import { Radar, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  FraudLiveMonitoringPage,
  FraudPosAnomalyPage,
  FraudRiskOverviewPage,
} from './fraud/FraudOverviewMonitoringPages';
import {
  FraudAccessRiskPage,
  FraudCashVariancePage,
  FraudFinancialAnomalyPage,
  FraudInventoryRiskPage,
} from './fraud/FraudDomainRiskPages';
import {
  FraudAuditSuitePage,
  FraudInvestigationCenterPage,
  FraudRulesConfigPage,
} from './fraud/FraudInvestigationRulesPages';

interface FraudRiskViewProps {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
  initialTab?: string;
}

const FRAUD_TABS = [
  { id: 'overview', label: '01 · Risk Overview' },
  { id: 'live', label: '02 · Live Transaction Monitoring' },
  { id: 'pos', label: '03 · POS Anomaly Analysis' },
  { id: 'cash', label: '04 · Cash Variance' },
  { id: 'inventory', label: '05 · Inventory Risk' },
  { id: 'access', label: '06 · Access Risk' },
  { id: 'financial', label: '07 · Financial Anomaly' },
  { id: 'cases', label: '08 · Investigation Center' },
  { id: 'rules', label: '09 · Risk Rules Configuration' },
  { id: 'audit', label: '10 · Audit History & Suite' },
] as const;

export function FraudRiskView({
  outlets,
  outletId: globalOutletId,
  activeRole,
  darkMode,
  onChanged,
  initialTab,
}: FraudRiskViewProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [localOutletId, setLocalOutletId] = useState<number | null>(globalOutletId);
  const [scope, setScope] = useState<FraudDataScope>('ACTUAL_ONLY');
  const [overview, setOverview] = useState<FraudOverviewResponse | null>(null);
  const [health, setHealth] = useState<FraudHealthResponse | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setLocalOutletId(globalOutletId);
  }, [globalOutletId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({ scope });
      if (localOutletId) qs.set('outletId', String(localOutletId));
      const [ov, hl] = await Promise.all([
        apiFetch<FraudOverviewResponse>(`/api/v1/fraud/overview?${qs.toString()}`),
        apiFetch<FraudHealthResponse>('/api/v1/fraud/health'),
      ]);
      setOverview(ov);
      setHealth(hl);
      if (ov.cases.length > 0 && !selectedCaseId) {
        setSelectedCaseId(ov.cases[0].id);
      }
    } catch (e: unknown) {
      setOverview(null);
      setErr(e instanceof Error ? e.message : 'Failed to load Fraud & Anomaly Control Engine');
    } finally {
      setLoading(false);
    }
  }, [localOutletId, scope, activeRole]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRefresh = () => {
    loadAll();
    onChanged?.();
  };

  const handleRunScan = async () => {
    setScanning(true);
    setScanMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{
        scannedCandidates: number;
        insertedAlerts: number;
        deduplicatedSkipped: number;
      }>('/api/v1/fraud/scan', {
        method: 'POST',
        body: JSON.stringify({ scope, outletId: localOutletId }),
      });
      setScanMsg(
        `Scan complete: ${res.scannedCandidates} candidate patterns evaluated, ${res.insertedAlerts} new alert(s) created, ${res.deduplicatedSkipped} existing alert(s) deduplicated.`
      );
      handleRefresh();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Fraud detection scan failed');
    } finally {
      setScanning(false);
    }
  };

  const handleOpenCase = (caseId: number) => {
    setSelectedCaseId(caseId);
    setActiveTab('cases');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="13B · Fraud Risk & Anomaly Control"
        subtitle="Explainable statistical anomaly detection, cash & inventory internal controls, RBAC access monitoring & audit investigation dossiers"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`Engine: ${health.status}`}
              />
            )}
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as FraudDataScope)}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Fraud Risk Data Scope"
            >
              <option value="ACTUAL_ONLY">Actual Data Only (Audited)</option>
              <option value="INCLUDE_SYNTHETIC">Include Synthetic Data</option>
              <option value="SYNTHETIC_ONLY">Synthetic Lab Only</option>
            </select>
            <select
              value={localOutletId ?? ''}
              onChange={(e) => setLocalOutletId(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Outlet Filter"
            >
              <option value="">All Outlets (Consolidated)</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRunScan}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-50"
            >
              {scanning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Radar className="w-3.5 h-3.5" />}
              {scanning ? 'Scanning...' : 'Run Risk Scan'}
            </button>
          </div>
        }
      />

      <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          {overview?.nonAccusationNotice ||
            'Risk Indicator Only — Risk scores and anomaly flags support human audit verification and are never proof of employee wrongdoing or grounds for automated punitive action.'}
        </span>
      </div>

      {scope !== 'ACTUAL_ONLY' && (
        <FeedbackBanner
          tone="warning"
          message={`Data Scope Notice: Displaying ${scope.replace(/_/g, ' ')}. Switch back to "Actual Data Only (Audited)" for production risk governance.`}
        />
      )}

      {scanMsg && <FeedbackBanner tone="success" message={scanMsg} onDismiss={() => setScanMsg(null)} />}
      {err && <FeedbackBanner tone="error" message={err} />}

      {overview?.access.isOutletScoped && (
        <FeedbackBanner
          tone="info"
          message={`Outlet Scoping Active (${activeRole}): Restricted to assigned outlet #${overview.access.assignedOutletId}. Cross-outlet risk records require Owner, Management, or Finance access.`}
        />
      )}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {FRAUD_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {loading && !overview ? (
        <div className="p-8 text-center text-xs text-slate-500">
          Evaluating POS, Cash, Inventory, Access &amp; Financial anomaly baselines...
        </div>
      ) : (
        overview && (
          <>
            {activeTab === 'overview' && (
              <FraudRiskOverviewPage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'live' && (
              <FraudLiveMonitoringPage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'pos' && (
              <FraudPosAnomalyPage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'cash' && (
              <FraudCashVariancePage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'inventory' && (
              <FraudInventoryRiskPage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'access' && (
              <FraudAccessRiskPage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'financial' && (
              <FraudFinancialAnomalyPage
                overview={overview}
                scope={scope}
                outletId={localOutletId}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onOpenCase={handleOpenCase}
              />
            )}
            {activeTab === 'cases' && (
              <FraudInvestigationCenterPage
                overview={overview}
                activeRole={activeRole}
                selectedCaseId={selectedCaseId}
                onSelectCase={(id) => setSelectedCaseId(id)}
                onRefresh={handleRefresh}
              />
            )}
            {activeTab === 'rules' && (
              <FraudRulesConfigPage overview={overview} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'audit' && (
              <FraudAuditSuitePage overview={overview} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
          </>
        )
      )}
    </div>
  );
}
