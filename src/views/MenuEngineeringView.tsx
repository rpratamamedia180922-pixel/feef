import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  MenuDataScope,
  MenuEngineeringHealthResponse,
  MenuEngineeringOverviewResponse,
  Outlet,
  UserRole,
} from '../types/platform';
import { apiFetch } from '../lib/api';
import { FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import {
  MenuCategoryAnalysisPage,
  MenuMatrixInteractivePage,
  MenuOverviewPage,
  MenuProductProfitabilityPage,
} from './menu/MenuMatrixOverviewPages';
import {
  MenuPriceSimulatorPage,
  MenuProductPerformanceComboPage,
  MenuPromotionImpactPage,
} from './menu/MenuSimCombinationPages';
import {
  MenuHistoricalComparisonPage,
  MenuLifecyclePage,
  MenuRecommendationsPage,
} from './menu/MenuStrategyLifecyclePages';

interface MenuEngineeringViewProps {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

const MENU_TABS = [
  { id: 'overview', label: '01 · Menu Overview' },
  { id: 'profitability', label: '02 · Product Profitability' },
  { id: 'matrix', label: '03 · Menu Matrix' },
  { id: 'categories', label: '04 · Category Analysis' },
  { id: 'performance', label: '05 · Product & Combos' },
  { id: 'simulator', label: '06 · Price Simulator' },
  { id: 'promotions', label: '07 · Promotion Impact' },
  { id: 'recommendations', label: '08 · Strategy Queue' },
  { id: 'lifecycle', label: '09 · Product Lifecycle' },
  { id: 'comparison', label: '10 · History & Tests' },
] as const;

export function MenuEngineeringView({
  outlets,
  outletId: globalOutletId,
  activeRole,
  darkMode,
  onChanged,
}: MenuEngineeringViewProps) {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [localOutletId, setLocalOutletId] = useState<number | null>(globalOutletId);
  const [category, setCategory] = useState<string>('ALL');
  const [channel, setChannel] = useState<string>('ALL');
  const [productFilterId, setProductFilterId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState<string>('2026-01-01');
  const [endDate, setEndDate] = useState<string>('2099-12-31');
  const [scope, setScope] = useState<MenuDataScope>('ACTUAL_ONLY');

  const [overview, setOverview] = useState<MenuEngineeringOverviewResponse | null>(null);
  const [health, setHealth] = useState<MenuEngineeringHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setLocalOutletId(globalOutletId);
  }, [globalOutletId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({ scope, startDate, endDate });
      if (localOutletId) qs.set('outletId', String(localOutletId));
      if (category !== 'ALL') qs.set('category', category);
      if (channel !== 'ALL') qs.set('channel', channel);
      if (productFilterId) qs.set('productId', String(productFilterId));

      const [ov, hl] = await Promise.all([
        apiFetch<MenuEngineeringOverviewResponse>(`/api/v1/menu-engineering/overview?${qs.toString()}`),
        apiFetch<MenuEngineeringHealthResponse>('/api/v1/menu-engineering/health'),
      ]);
      setOverview(ov);
      setHealth(hl);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to load Menu Engineering analytics');
    } finally {
      setLoading(false);
    }
  }, [localOutletId, category, channel, productFilterId, startDate, endDate, scope]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRefresh = () => {
    loadAll();
    onChanged?.();
  };

  const availableCategories = useMemo(
    () => (overview ? overview.categories.map((c) => c.category) : []),
    [overview]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="03C · Menu Engineering & Product Profitability Intelligence"
        subtitle="Four-quadrant contribution margin matrix, approved recipe BOM costing, attach-rate combos, price elasticity simulator & lifecycle governance"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' && health.posReconciled ? 'success' : 'warning'}
                label={`Engine: ${health.status}`}
              />
            )}
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as MenuDataScope)}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Menu Engineering Data Scope"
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

      {/* Multi-Dimensional Filter Strip (Category, Channel, Date Window, Product) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5">
          <label htmlFor="me-cat" className="text-slate-500 font-medium">Category:</label>
          <select
            id="me-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[30px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="ALL">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="me-chan" className="text-slate-500 font-medium">Channel:</label>
          <select
            id="me-chan"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="min-h-[30px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="ALL">All Sales Channels</option>
            <option value="DINE_IN">Dine-In</option>
            <option value="TAKEAWAY">Takeaway</option>
            <option value="QR_ORDER">QR Table Order</option>
            <option value="DELIVERY">Own Delivery</option>
            <option value="THIRD_PARTY">3P Aggregator</option>
            <option value="DRIVE_THRU">Drive-Thru</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="me-prod" className="text-slate-500 font-medium">Product:</label>
          <select
            id="me-prod"
            value={productFilterId ?? ''}
            onChange={(e) => setProductFilterId(e.target.value ? Number(e.target.value) : null)}
            className="min-h-[30px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 max-w-[190px]"
          >
            <option value="">All Menu SKUs</option>
            {overview?.items.map((i) => (
              <option key={i.product_id} value={i.product_id}>
                {i.sku} · {i.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <label htmlFor="me-start" className="text-slate-500 font-medium">From:</label>
          <input
            id="me-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="min-h-[30px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
          />
          <label htmlFor="me-end" className="text-slate-500 font-medium">To:</label>
          <input
            id="me-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="min-h-[30px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
          />
        </div>

        {(category !== 'ALL' || channel !== 'ALL' || productFilterId !== null) && (
          <button
            type="button"
            onClick={() => {
              setCategory('ALL');
              setChannel('ALL');
              setProductFilterId(null);
            }}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline ml-auto"
          >
            Reset Filters
          </button>
        )}
      </div>

      {scope !== 'ACTUAL_ONLY' && (
        <FeedbackBanner
          tone="warning"
          message={`Data Scope Notice: Displaying ${scope.replace(/_/g, ' ')}. Switch back to "Actual Data Only (Audited)" for GAAP/IFRS margin decisions.`}
        />
      )}

      {err && <FeedbackBanner tone="error" message={err} />}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {MENU_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white'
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
          Computing Menu Matrix, Effective-Date BOM Costs & Combination Intelligence...
        </div>
      ) : (
        overview && (
          <>
            {activeTab === 'overview' && (
              <MenuOverviewPage
                overview={overview}
                darkMode={darkMode}
                activeRole={activeRole}
                onRefresh={handleRefresh}
                onSelectSubPage={setActiveTab}
              />
            )}
            {activeTab === 'profitability' && (
              <MenuProductProfitabilityPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'matrix' && (
              <MenuMatrixInteractivePage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'categories' && (
              <MenuCategoryAnalysisPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'performance' && (
              <MenuProductPerformanceComboPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'simulator' && (
              <MenuPriceSimulatorPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'promotions' && (
              <MenuPromotionImpactPage overview={overview} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'recommendations' && (
              <MenuRecommendationsPage overview={overview} health={health} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'lifecycle' && (
              <MenuLifecyclePage overview={overview} health={health} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
            {activeTab === 'comparison' && (
              <MenuHistoricalComparisonPage overview={overview} health={health} darkMode={darkMode} activeRole={activeRole} onRefresh={handleRefresh} />
            )}
          </>
        )
      )}
    </div>
  );
}
