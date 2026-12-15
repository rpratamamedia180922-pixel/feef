import { useCallback, useEffect, useState } from 'react';
import type {
  BiDataScope,
  BiHealthResponse,
  BiOverviewResponse,
  CalcVersion,
  Outlet,
  ScenarioType,
  UserRole,
} from '../types/platform';
import { apiFetch } from '../lib/api';
import { FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import {
  BiCostIntelligencePage,
  BiExecutivePage,
  BiProfitabilityAnalyticsPage,
  BiRevenueAnalyticsPage,
} from './bi/BiExecutivePages';
import {
  BiAnomalyDetectionPage,
  BiDemandForecastPage,
  BiInventoryForecastPage,
  BiMenuEngineeringPage,
} from './bi/BiForecastAnomalyMenuPages';
import {
  BiCopilotAndApprovalsPage,
  BiDataQualityAndGovernancePage,
  BiModelMonitoringPage,
  BiScenarioSimulatorPage,
} from './bi/BiCopilotGovernancePages';

interface BiControlTowerViewProps {
  outlets: Outlet[];
  outletId: number | null;
  version: CalcVersion;
  scenario: ScenarioType;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
  initialTab?: string;
}

const BI_TABS = [
  { id: 'executive', label: '01 · Executive Intelligence' },
  { id: 'revenue', label: '02 · Revenue Analytics' },
  { id: 'cost', label: '03 · Cost Intelligence' },
  { id: 'profitability', label: '04 · Profitability' },
  { id: 'forecast', label: '05 · Demand Forecasting' },
  { id: 'inv_forecast', label: '06 · Inventory Forecasting' },
  { id: 'anomalies', label: '07 · Anomaly Detection' },
  { id: 'menu_eng', label: '08 · Menu Engineering' },
  { id: 'simulator', label: '09 · Scenario Simulator' },
  { id: 'copilot', label: '10 · AI Copilot & Queue' },
  { id: 'models', label: '11 · Model Monitoring' },
  { id: 'quality', label: '12 · Data Quality & Suite' },
] as const;

export function BiControlTowerView({
  outlets,
  outletId: globalOutletId,
  version,
  scenario,
  activeRole,
  darkMode,
  onChanged,
  initialTab,
}: BiControlTowerViewProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? 'executive');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [scope, setScope] = useState<BiDataScope>('ACTUAL_ONLY');
  const [localOutletId, setLocalOutletId] = useState<number | null>(globalOutletId);
  const [overview, setOverview] = useState<BiOverviewResponse | null>(null);
  const [health, setHealth] = useState<BiHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setLocalOutletId(globalOutletId);
  }, [globalOutletId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({ scope, version, scenario });
      if (localOutletId) qs.set('outletId', String(localOutletId));
      const [ov, hl] = await Promise.all([
        apiFetch<BiOverviewResponse>(`/api/v1/bi/overview?${qs.toString()}`),
        apiFetch<BiHealthResponse>('/api/v1/bi/health'),
      ]);
      setOverview(ov);
      setHealth(hl);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to load AI Intelligence Control Tower');
    } finally {
      setLoading(false);
    }
  }, [scope, localOutletId, version, scenario]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRefresh = () => {
    loadAll();
    onChanged?.();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="14B · AI Intelligence & Business Copilot Control Tower"
        subtitle="Centralized cross-module analytics, statistical forecasting, 9-detector anomaly radar, what-if simulator & grounded Gemini Copilot"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`Module: ${health.status}`}
              />
            )}
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as BiDataScope)}
              className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
              aria-label="BI Data Isolation Scope"
            >
              <option value="ACTUAL_ONLY">ACTUAL_ONLY (Quarantine Synthetic)</option>
              <option value="INCLUDE_SYNTHETIC">INCLUDE_SYNTHETIC (Labeled Mixed)</option>
              <option value="SYNTHETIC_ONLY">SYNTHETIC_ONLY (Lab Audit)</option>
            </select>
            <select
              value={localOutletId ?? ''}
              onChange={(e) => setLocalOutletId(e.target.value ? Number(e.target.value) : null)}
              className="px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Filter BI Outlet"
            >
              <option value="">All Outlets (Consolidated)</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>{o.code} · {o.name}</option>
              ))}
            </select>
            <button
              onClick={handleRefresh}
              className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold hover:opacity-90"
            >
              Refresh
            </button>
          </div>
        }
      />

      {overview && (
        <FeedbackBanner
          tone={scope === 'ACTUAL_ONLY' ? 'info' : 'warning'}
          message={overview.syntheticWarningBanner}
        />
      )}

      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {BI_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              activeTab === t.id
                ? 'bg-teal-700 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !overview ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading AI Business Intelligence Control Tower...</div>
      ) : overview ? (
        <>
          {activeTab === 'executive' && (
            <BiExecutivePage overview={overview} darkMode={darkMode} onNavigateTab={setActiveTab} />
          )}
          {activeTab === 'revenue' && <BiRevenueAnalyticsPage overview={overview} darkMode={darkMode} />}
          {activeTab === 'cost' && <BiCostIntelligencePage overview={overview} darkMode={darkMode} />}
          {activeTab === 'profitability' && <BiProfitabilityAnalyticsPage overview={overview} />}
          {activeTab === 'forecast' && (
            <BiDemandForecastPage overview={overview} scope={scope} outletId={localOutletId} darkMode={darkMode} onRefresh={handleRefresh} />
          )}
          {activeTab === 'inv_forecast' && (
            <BiInventoryForecastPage overview={overview} scope={scope} outletId={localOutletId} darkMode={darkMode} onRefresh={handleRefresh} />
          )}
          {activeTab === 'anomalies' && (
            <BiAnomalyDetectionPage overview={overview} scope={scope} outletId={localOutletId} darkMode={darkMode} onRefresh={handleRefresh} />
          )}
          {activeTab === 'menu_eng' && (
            <BiMenuEngineeringPage overview={overview} scope={scope} outletId={localOutletId} darkMode={darkMode} onRefresh={handleRefresh} />
          )}
          {activeTab === 'simulator' && (
            <BiScenarioSimulatorPage outletId={localOutletId} version={version} scenario={scenario} darkMode={darkMode} />
          )}
          {activeTab === 'copilot' && (
            <BiCopilotAndApprovalsPage
              overview={overview}
              health={health}
              scope={scope}
              outletId={localOutletId}
              version={version}
              scenario={scenario}
              activeRole={activeRole}
              darkMode={darkMode}
              onRefresh={handleRefresh}
            />
          )}
          {activeTab === 'models' && <BiModelMonitoringPage overview={overview} />}
          {activeTab === 'quality' && (
            <BiDataQualityAndGovernancePage overview={overview} health={health} onRefresh={handleRefresh} />
          )}
        </>
      ) : null}
    </div>
  );
}
