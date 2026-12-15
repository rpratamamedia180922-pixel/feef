import { useCallback, useEffect, useState } from 'react';
import type {
  FoodCostHealthResponse,
  FoodCostOverviewResponse,
  FoodCostScope,
  Outlet,
  UserRole,
} from '../types/platform';
import { apiFetch } from '../lib/api';
import { FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import {
  FoodCostAvtPage,
  FoodCostIngredientVariancePage,
  FoodCostOverviewPage,
  FoodCostProductProfitabilityPage,
} from './foodcost/FoodCostOverviewPages';
import {
  FoodCostOutletComparisonPage,
  FoodCostPpvPage,
  FoodCostWasteAnalysisPage,
} from './foodcost/FoodCostVarianceWastePages';
import {
  FoodCostInvestigationPage,
  FoodCostSettingsPage,
  FoodCostTrendsPage,
} from './foodcost/FoodCostInvestigationSettingsPages';

interface FoodCostVarianceViewProps {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
  initialTab?: string;
}

const FOOD_COST_TABS = [
  { id: 'overview', label: '01 · Food Cost Overview' },
  { id: 'avt_cogs', label: '02 · Actual vs Theoretical COGS' },
  { id: 'ingredient_var', label: '03 · Ingredient Variance' },
  { id: 'product_profit', label: '04 · Product Profitability & Recipes' },
  { id: 'waste', label: '05 · Waste Analysis' },
  { id: 'ppv', label: '06 · Purchase Price Variance' },
  { id: 'outlets', label: '07 · Outlet Comparison' },
  { id: 'investigations', label: '08 · Variance Investigation' },
  { id: 'trends', label: '09 · Cost Trends & GL Close' },
  { id: 'settings', label: '10 · Cost Settings & Suite' },
] as const;

export function FoodCostVarianceView({
  outlets,
  outletId: globalOutletId,
  activeRole,
  darkMode,
  onChanged,
  initialTab,
}: FoodCostVarianceViewProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [localOutletId, setLocalOutletId] = useState<number | null>(globalOutletId);
  const [scope, setScope] = useState<FoodCostScope>('ACTUAL_ONLY');
  const [overview, setOverview] = useState<FoodCostOverviewResponse | null>(null);
  const [health, setHealth] = useState<FoodCostHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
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
        apiFetch<FoodCostOverviewResponse>(`/api/v1/food-cost/overview?${qs.toString()}`),
        apiFetch<FoodCostHealthResponse>('/api/v1/food-cost/health'),
      ]);
      setOverview(ov);
      setHealth(hl);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to load Food Cost Variance Engine');
    } finally {
      setLoading(false);
    }
  }, [localOutletId, scope]);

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
        title="06B · Food Cost Variance & Margin Intelligence"
        subtitle="Theoretical vs Actual COGS conservation, versioned recipe BOMs, 9-category waste tracking, PPV & variance waterfall reconciliation"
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
              onChange={(e) => setScope(e.target.value as FoodCostScope)}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Food Cost Data Scope"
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
          </div>
        }
      />

      {scope !== 'ACTUAL_ONLY' && (
        <FeedbackBanner
          tone="warning"
          message={`Data Scope Notice: Displaying ${scope.replace(/_/g, ' ')}. Switch back to "Actual Data Only (Audited)" for GAAP/IFRS actual margin reporting.`}
        />
      )}

      {err && <FeedbackBanner tone="error" message={err} />}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {FOOD_COST_TABS.map((t) => {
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
        <div className="p-8 text-center text-xs text-slate-500">Computing Actual vs Theoretical COGS & Variance Waterfall...</div>
      ) : (
        overview && (
          <>
            {activeTab === 'overview' && (
              <FoodCostOverviewPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'avt_cogs' && (
              <FoodCostAvtPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'ingredient_var' && (
              <FoodCostIngredientVariancePage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'product_profit' && (
              <FoodCostProductProfitabilityPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'waste' && (
              <FoodCostWasteAnalysisPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'ppv' && (
              <FoodCostPpvPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'outlets' && (
              <FoodCostOutletComparisonPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'investigations' && (
              <FoodCostInvestigationPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'trends' && (
              <FoodCostTrendsPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'settings' && (
              <FoodCostSettingsPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
          </>
        )
      )}
    </div>
  );
}
