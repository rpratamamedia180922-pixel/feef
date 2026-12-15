import { useCallback, useEffect, useState } from 'react';
import type {
  Outlet,
  RecipeBomHealthResponse,
  RecipeBomOverviewResponse,
  RecipeBomVersionRecord,
  UserRole,
} from '../types/platform';
import { apiFetch } from '../lib/api';
import { FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import {
  RecipeBomEditorPage,
  RecipeBuilderPage,
  RecipeCatalogPage,
  RecipeOverviewPage,
} from './recipebom/RecipeCorePages';
import {
  IngredientMasterPage,
  ProductCostingPage,
  RecipeVersionHistoryPage,
  UnitConversionPage,
} from './recipebom/RecipeMasterCostPages';
import {
  BatchTraceabilityPage,
  ProductionYieldPage,
  RecipeApprovalPage,
  RecipeCostVariancePage,
} from './recipebom/RecipeOpsGovPages';
import { Download, RefreshCw } from 'lucide-react';

interface RecipeBomViewProps {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
  initialTab?: RecipeTabId;
}

const RECIPE_BOM_TABS = [
  { id: 'overview', label: '01 · Overview' },
  { id: 'catalog', label: '02 · Recipe Catalog' },
  { id: 'builder', label: '03 · Recipe Builder' },
  { id: 'bom_editor', label: '04 · BOM & MRP' },
  { id: 'ingredients', label: '05 · Ingredient Master' },
  { id: 'conversions', label: '06 · Unit Conversions' },
  { id: 'costing', label: '07 · Costing & Policies' },
  { id: 'versions', label: '08 · Version History & Diff' },
  { id: 'yield', label: '09 · Production Yield' },
  { id: 'variance', label: '10 · Cost Variance & POS' },
  { id: 'traceability', label: '11 · Batch Traceability' },
  { id: 'approval', label: '12 · Approval & RBAC' },
] as const;

type RecipeTabId = (typeof RECIPE_BOM_TABS)[number]['id'];

export function RecipeBomView({
  outlets,
  outletId: globalOutletId,
  activeRole,
  darkMode,
  onChanged,
  initialTab,
}: RecipeBomViewProps) {
  const [activeTab, setActiveTab] = useState<RecipeTabId>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [localOutletId, setLocalOutletId] = useState<number | null>(globalOutletId);
  const [overview, setOverview] = useState<RecipeBomOverviewResponse | null>(null);
  const [health, setHealth] = useState<RecipeBomHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [builderRecipe, setBuilderRecipe] = useState<RecipeBomVersionRecord | null>(null);
  const [historyProductId, setHistoryProductId] = useState<number | null>(null);

  useEffect(() => {
    setLocalOutletId(globalOutletId);
  }, [globalOutletId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = localOutletId ? `?outletId=${localOutletId}` : '';
      const [ov, hl] = await Promise.all([
        apiFetch<RecipeBomOverviewResponse>(`/api/v1/recipe-bom/overview${qs}`),
        apiFetch<RecipeBomHealthResponse>('/api/v1/recipe-bom/health'),
      ]);
      setOverview(ov);
      setHealth(hl);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to load Recipe & BOM Engine');
    } finally {
      setLoading(false);
    }
  }, [localOutletId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleMutated = (message: string) => {
    setNotice(message);
    loadAll();
    onChanged?.();
  };

  const openInBuilder = (recipe?: RecipeBomVersionRecord) => {
    setBuilderRecipe(recipe ?? null);
    setActiveTab('builder');
  };

  const openVersionHistory = (productId: number) => {
    setHistoryProductId(productId);
    setActiveTab('versions');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="05C · Recipe Management, Bill of Materials & Product Costing"
        subtitle="Authoritative versioned BOM specifications, strict unit conversion validator, multi-policy costing, idempotent POS/KDS deduction & batch traceability"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`BOM Engine: ${health.status}`}
              />
            )}
            <select
              value={localOutletId ?? ''}
              onChange={(e) => setLocalOutletId(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              aria-label="Outlet Scope Filter"
            >
              <option value="">All Outlets (Consolidated)</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>
            <a
              href="/api/v1/recipe-bom/export"
              className="min-h-[34px] px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export XLSX
            </a>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="min-h-[34px] px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
            </button>
          </div>
        }
      />

      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}
      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}

      <div
        role="tablist"
        aria-label="Recipe and BOM Costing sections"
        className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2.5"
      >
        {RECIPE_BOM_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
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
        <div className="space-y-3" aria-busy="true" aria-label="Loading Recipe and BOM engine">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
            ))}
          </div>
          <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
        </div>
      ) : (
        overview && (
          <>
            {activeTab === 'overview' && (
              <RecipeOverviewPage
                overview={overview}
                health={health}
                activeRole={activeRole}
                darkMode={darkMode}
                onOpenBuilder={openInBuilder}
                onOpenCatalog={() => setActiveTab('catalog')}
                onOpenApproval={() => setActiveTab('approval')}
              />
            )}
            {activeTab === 'catalog' && (
              <RecipeCatalogPage
                overview={overview}
                onEditInBuilder={openInBuilder}
                onOpenVersions={openVersionHistory}
              />
            )}
            {activeTab === 'builder' && (
              <RecipeBuilderPage
                overview={overview}
                initialRecipe={builderRecipe}
                activeRole={activeRole}
                onSaved={(msg) => {
                  handleMutated(msg);
                  setActiveTab('catalog');
                }}
              />
            )}
            {activeTab === 'bom_editor' && (
              <RecipeBomEditorPage overview={overview} onOpenBuilder={openInBuilder} />
            )}
            {activeTab === 'ingredients' && (
              <IngredientMasterPage overview={overview} activeRole={activeRole} onMutated={handleMutated} />
            )}
            {activeTab === 'conversions' && (
              <UnitConversionPage overview={overview} activeRole={activeRole} onMutated={handleMutated} />
            )}
            {activeTab === 'costing' && (
              <ProductCostingPage
                overview={overview}
                activeRole={activeRole}
                darkMode={darkMode}
                onMutated={handleMutated}
              />
            )}
            {activeTab === 'versions' && (
              <RecipeVersionHistoryPage overview={overview} initialProductId={historyProductId} />
            )}
            {activeTab === 'yield' && <ProductionYieldPage overview={overview} darkMode={darkMode} />}
            {activeTab === 'variance' && <RecipeCostVariancePage overview={overview} darkMode={darkMode} />}
            {activeTab === 'traceability' && <BatchTraceabilityPage />}
            {activeTab === 'approval' && (
              <RecipeApprovalPage overview={overview} activeRole={activeRole} onMutated={handleMutated} />
            )}
          </>
        )
      )}
    </div>
  );
}
