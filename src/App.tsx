import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, setApiActor } from './lib/api';
import type {
  CalcVersion,
  ModelResponse,
  NavModuleId,
  Organization,
  Outlet,
  PlatformUser,
  ScenarioType,
  SyntheticSummary,
  UserRole,
} from './types/platform';
import { CommandPalette, type CommandPaletteNavItem } from './components/CommandPalette';
import { FormulaTraceModal } from './components/FormulaTraceModal';
import { FeedbackBanner } from './components/ui';
import { ExecutiveOverviewView } from './views/ExecutiveOverviewView';
import { AssumptionsHubView } from './views/AssumptionsHubView';
import { BusinessLogicWorkflowView } from './views/BusinessLogicWorkflowView';
import { StrategyFoundationView } from './views/StrategyFoundationView';
import { FeasibilityMarketView } from './views/FeasibilityMarketView';
import { CommercialSalesView } from './views/CommercialSalesView';
import { CrmLoyaltyView } from './views/CrmLoyaltyView';
import { MenuEngineeringView } from './views/MenuEngineeringView';
import { OperationsPosView } from './views/OperationsPosView';
import { AdvancedPosView } from './views/AdvancedPosView';
import { KitchenDisplayView } from './views/KitchenDisplayView';
import { InventoryProcurementView } from './views/InventoryProcurementView';
import { ProcurementCenterView } from './views/ProcurementCenterView';
import { RecipeBomView } from './views/RecipeBomView';
import { CostMarginEngineView } from './views/CostMarginEngineView';
import { FoodCostVarianceView } from './views/FoodCostVarianceView';
import { WorkforceManagementView } from './views/WorkforceManagementView';
import { AccountingFinanceView } from './views/AccountingFinanceView';
import { FinanceControlTowerView } from './views/FinanceControlTowerView';
import { FinancialStatementsView } from './views/FinancialStatementsView';
import { CapitalManagementView } from './views/CapitalManagementView';
import { TaxManagementView } from './views/TaxManagementView';
import { InvestmentValuationView } from './views/InvestmentValuationView';
import { ExpansionManagementView } from './views/ExpansionManagementView';
import { ScenarioRiskLabView } from './views/ScenarioRiskLabView';
import { FraudRiskView } from './views/FraudRiskView';
import { BusinessIntelligenceView } from './views/BusinessIntelligenceView';
import { BiControlTowerView } from './views/BiControlTowerView';
import { ReportsDocumentsView } from './views/ReportsDocumentsView';
import { SyntheticDataCenterView } from './views/SyntheticDataCenterView';
import { AdministrationView } from './views/AdministrationView';
import {
  Activity,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Building2,
  Calculator,
  ChefHat,
  Compass,
  CreditCard,
  Database,
  FileSpreadsheet,
  Flame,
  GitBranch,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  Receipt,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Truck,
  Users,
  UtensilsCrossed,
  Workflow,
  X,
} from 'lucide-react';

interface ContextResponse {
  org: Organization;
  users: PlatformUser[];
  outlets: Outlet[];
  wsSummary: { totalSheets: number; totalFormulas: number };
  syntheticSummary?: SyntheticSummary;
}

interface NavGroup {
  title: string;
  items: Array<{ id: NavModuleId; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Executive & Strategy',
    items: [
      { id: 'executive', label: 'Executive Overview', icon: LayoutDashboard },
      { id: 'assumptions', label: '00 · Assumptions Input Hub', icon: SlidersHorizontal },
      { id: 'logicflow', label: '00B · Business Logic & Workflow', icon: Workflow },
      { id: 'strategy', label: '01 · Business Strategy', icon: Compass },
      { id: 'feasibility', label: '02 · Feasibility & Market', icon: BarChart3 },
    ],
  },
  {
    title: 'Commercial & Operations',
    items: [
      { id: 'commercial', label: '03 · Commercial & Sales', icon: ShoppingBag },
      { id: 'crm', label: '03B · CRM & Loyalty', icon: HeartHandshake },
      { id: 'menu_engineering', label: '03C · Menu Engineering', icon: UtensilsCrossed },
      { id: 'operations', label: '04 · Daily Operations', icon: Receipt },
      { id: 'pos', label: '04B · POS & Order System', icon: CreditCard },
      { id: 'kds', label: '04C · Kitchen & Production', icon: Flame },
      { id: 'inventory', label: '05 · Inventory & Supply', icon: Package },
      { id: 'procurement', label: '05B · Procurement & Suppliers', icon: Truck },
      { id: 'recipe_bom', label: '05C · Recipe & BOM Costing', icon: ChefHat },
      { id: 'costengine', label: '06 · Cost & Margin Engine', icon: Calculator },
      { id: 'food_cost', label: '06B · Food Cost Variance', icon: Flame },
      { id: 'workforce', label: '04D · HRIS & Workforce', icon: Users },
    ],
  },
  {
    title: 'Finance, Capital & Valuation',
    items: [
      { id: 'accounting', label: '07 · Accounting & GL', icon: BookOpen },
      { id: 'finance', label: '07B · Enterprise Finance Control', icon: Landmark },
      { id: 'statements', label: '08 · Financial Statements', icon: Landmark },
      { id: 'capital', label: '09 · CapEx, Debt & Equity', icon: Building2 },
      { id: 'tax', label: '10 · Tax Management', icon: Scale },
      { id: 'valuation', label: '11 · Investment & DCF', icon: Calculator },
    ],
  },
  {
    title: 'Expansion, Risk & BI',
    items: [
      { id: 'expansion', label: '12 · Expansion Mgmt', icon: GitBranch },
      { id: 'risk', label: '13 · Scenario & Risk Lab', icon: Activity },
      { id: 'fraud_risk', label: '13B · Fraud & Anomaly Control', icon: ShieldAlert },
      { id: 'bi', label: '14 · Business Intelligence', icon: Building2 },
      { id: 'bi_control', label: '14B · AI Intelligence Tower', icon: BrainCircuit },
      { id: 'reports', label: '14D · Reports & Exports', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'Data Lab & Governance',
    items: [
      { id: 'synthetic', label: 'Synthetic Data Lab', icon: Database },
      { id: 'admin', label: 'Administration', icon: ShieldCheck },
    ],
  },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavModuleId>('executive');
  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [traceInitialKey, setTraceInitialKey] = useState<string | undefined>(undefined);

  const [ctx, setCtx] = useState<ContextResponse | null>(null);
  const [modelData, setModelData] = useState<ModelResponse | null>(null);
  const [version, setVersion] = useState<CalcVersion>('IMPROVED');
  const [scenario, setScenario] = useState<ScenarioType>('BASE');
  const [outletId, setOutletId] = useState<number | null>(null);
  const [activeRole, setActiveRole] = useState<UserRole>('OWNER');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (e.key === 'Escape' && mobileMenuOpen) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [mobileMenuOpen]);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [cRes, mRes] = await Promise.all([
        apiFetch<ContextResponse>('/api/v1/context'),
        apiFetch<ModelResponse>(
          `/api/v1/models/calculate?version=${version}&scenario=${scenario}${outletId ? `&outletId=${outletId}` : ''}`
        ),
      ]);
      setCtx(cRes);
      setModelData(mRes);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load platform data');
    } finally {
      setLoading(false);
    }
  }, [version, scenario, outletId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleRoleChange = (role: UserRole) => {
    setActiveRole(role);
    const matchedUser = ctx?.users.find((u) => u.role === role);
    setApiActor(matchedUser?.name ?? 'Authorized User', role);
  };

  const flatNavItems = useMemo<CommandPaletteNavItem[]>(
    () =>
      NAV_GROUPS.flatMap((group) =>
        group.items.map((item) => ({
          id: item.id,
          label: item.label,
          group: group.title,
        }))
      ),
    []
  );

  const activeNavMeta = flatNavItems.find((n) => n.id === activeNav) ?? flatNavItems[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-blue-700 focus:text-white focus:rounded-md focus:text-xs focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation (260px Desktop + Mobile Drawer) */}
      <aside
        aria-label="Primary Sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-[260px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
              NusaQSR Intelligence
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {ctx
                ? `${ctx.wsSummary.totalSheets} Sheets · ${ctx.wsSummary.totalFormulas.toLocaleString()} Formulas`
                : 'IBOFIP-QSR-001'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Platform modules" className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {mapsQuotaExceeded && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
          >
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        {/* Top Bar Contract (3 clean zones, compact 56px height) */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-700 dark:text-slate-300 hidden sm:inline">
                {ctx?.org.name ?? 'NusaQSR Group'}
              </span>
              <span className="mx-2 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-900 dark:text-white font-semibold">{activeNavMeta.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open quick command palette (Ctrl+K)"
              className="min-h-[36px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="hidden sm:inline">Quick Jump</span>
              <kbd className="hidden md:inline-block font-mono text-[10px] text-slate-400 border border-slate-300 dark:border-slate-700 rounded px-1">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                setTraceInitialKey(undefined);
                setTraceOpen(true);
              }}
              aria-label="Inspect Formula Traceability"
              className="min-h-[36px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Calculator className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span className="hidden md:inline">Formula Trace</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveNav('reports')}
              className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded-md hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Export Center
            </button>
          </div>
        </header>

        {/* Workspace Context Toolbar (Non-sticky to preserve mobile viewport) */}
        <div className="bg-white/80 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Calculation Version Segmented Switch */}
            <div
              role="group"
              aria-label="Calculation version"
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                aria-pressed={version === 'ORIGINAL'}
                onClick={() => setVersion('ORIGINAL')}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  version === 'ORIGINAL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Original (vA)
              </button>
              <button
                type="button"
                aria-pressed={version === 'IMPROVED'}
                onClick={() => setVersion('IMPROVED')}
                className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                  version === 'IMPROVED'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Improved (vB)
              </button>
            </div>

            {/* Scenario Selector */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="ctx-scenario" className="text-slate-500 dark:text-slate-400 font-medium">
                Scenario:
              </label>
              <select
                id="ctx-scenario"
                value={scenario}
                onChange={(e) => setScenario(e.target.value as ScenarioType)}
                className="min-h-[30px] px-2 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="BASE">BASE</option>
                <option value="UPSIDE">UPSIDE</option>
                <option value="DOWNSIDE">DOWNSIDE</option>
                <option value="STRESS">STRESS</option>
                <option value="CUSTOM">CUSTOM</option>
              </select>
            </div>

            {/* Outlet Scope Selector */}
            <div className="flex items-center gap-1.5">
              <label htmlFor="ctx-outlet" className="text-slate-500 dark:text-slate-400 font-medium">
                Outlet Scope:
              </label>
              <select
                id="ctx-outlet"
                value={outletId ?? ''}
                onChange={(e) => setOutletId(e.target.value ? Number(e.target.value) : null)}
                className="min-h-[30px] px-2 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 max-w-[230px]"
              >
                <option value="">Consolidated ({ctx?.outlets.length ?? 0} Outlets)</option>
                {ctx?.outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code} · {o.name}
                  </option>
                ))}
              </select>
            </div>

            {ctx?.org && (
              <div className="hidden xl:flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 pl-2 border-l border-slate-200 dark:border-slate-800">
                <span>
                  Horizon: {ctx.org.forecast_months}M ({ctx.org.forecast_start_date.slice(0, 7)})
                </span>
                {ctx.org.model_locked === 1 && (
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">[LOCKED]</span>
                )}
              </div>
            )}
          </div>

          {/* Active RBAC Role Switcher */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="ctx-role" className="text-slate-500 dark:text-slate-400 font-medium">
              Active Role:
            </label>
            <select
              id="ctx-role"
              value={activeRole}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="min-h-[30px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="OWNER">OWNER</option>
              <option value="MANAGEMENT">MANAGEMENT</option>
              <option value="FINANCE">FINANCE</option>
              <option value="OUTLET_MANAGER">OUTLET_MANAGER</option>
              <option value="CASHIER">CASHIER</option>
              <option value="OPERATIONAL_STAFF">OPERATIONAL_STAFF</option>
            </select>
          </div>
        </div>

        {/* Main Viewport */}
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto focus:outline-none">
          {ctx?.syntheticSummary?.hasSyntheticData && (
            <FeedbackBanner
              tone="warning"
              className="mb-4"
              title="SYNTHETIC DATA — NOT REAL BUSINESS DATA"
              message={
                <span>
                  <span className="font-mono tabular-nums font-semibold">
                    {ctx.syntheticSummary.totalSyntheticRows.toLocaleString()}
                  </span>{' '}
                  tagged synthetic records active in current database.
                </span>
              }
              action={
                <button
                  type="button"
                  onClick={() => setActiveNav('synthetic')}
                  className="font-semibold underline hover:no-underline whitespace-nowrap"
                >
                  Manage in Synthetic Data Lab
                </button>
              }
            />
          )}

          {ctx?.syntheticSummary?.isEmptyDatabase && activeNav !== 'synthetic' && activeNav !== 'admin' && (
            <FeedbackBanner
              tone="info"
              className="mb-4"
              title="Empty Workspace"
              message="Database is currently empty (0 outlets, 0 transactions, 0 assumptions)."
              action={
                <button
                  type="button"
                  onClick={() => setActiveNav('synthetic')}
                  className="font-semibold underline hover:no-underline whitespace-nowrap"
                >
                  Open Synthetic Data Lab / Restore Baseline
                </button>
              }
            />
          )}

          {error && (
            <FeedbackBanner
              tone="error"
              className="mb-4"
              title="Platform Data Error"
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {loading || !modelData || !ctx ? (
            <div className="space-y-4" aria-busy="true" aria-label="Loading workspace data">
              <div className="h-8 w-72 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {activeNav === 'executive' && (
                <ExecutiveOverviewView
                  data={modelData}
                  darkMode={darkMode}
                  onNavigate={setActiveNav}
                  onOpenCopilot={() => setActiveNav('bi')}
                  onInspectTrace={(key) => {
                    setTraceInitialKey(key);
                    setTraceOpen(true);
                  }}
                />
              )}
              {activeNav === 'assumptions' && (
                <AssumptionsHubView
                  modelData={modelData}
                  onChanged={fetchAll}
                  onNavigate={setActiveNav}
                />
              )}
              {activeNav === 'logicflow' && (
                <BusinessLogicWorkflowView
                  data={modelData}
                  darkMode={darkMode}
                  onNavigate={setActiveNav}
                  onInspectTrace={(key) => {
                    setTraceInitialKey(key);
                    setTraceOpen(true);
                  }}
                />
              )}
              {activeNav === 'strategy' && (
                <StrategyFoundationView
                  org={ctx.org}
                  data={modelData}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onInspectTrace={(key) => {
                    setTraceInitialKey(key);
                    setTraceOpen(true);
                  }}
                />
              )}
              {activeNav === 'feasibility' && <FeasibilityMarketView darkMode={darkMode} />}
              {activeNav === 'commercial' && <CommercialSalesView darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'crm' && (
                <CrmLoyaltyView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'menu_engineering' && (
                <MenuEngineeringView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'operations' && (
                <OperationsPosView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'pos' && (
                <AdvancedPosView
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => setActiveNav('synthetic')}
                />
              )}
              {activeNav === 'kds' && (
                <KitchenDisplayView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => setActiveNav('synthetic')}
                />
              )}
              {activeNav === 'inventory' && (
                <InventoryProcurementView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'procurement' && (
                <ProcurementCenterView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'recipe_bom' && (
                <RecipeBomView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'costengine' && (
                <CostMarginEngineView data={modelData} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'food_cost' && (
                <FoodCostVarianceView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'workforce' && (
                <WorkforceManagementView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'accounting' && <AccountingFinanceView darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'finance' && (
                <FinanceControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'statements' && (
                <FinancialStatementsView data={modelData} outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'capital' && (
                <CapitalManagementView data={modelData} outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'tax' && <TaxManagementView darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'valuation' && (
                <InvestmentValuationView
                  data={modelData}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onInspectTrace={(key) => {
                    setTraceInitialKey(key);
                    setTraceOpen(true);
                  }}
                />
              )}
              {activeNav === 'expansion' && (
                <ExpansionManagementView
                  data={modelData}
                  outlets={ctx.outlets}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'risk' && <ScenarioRiskLabView darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'fraud_risk' && (
                <FraudRiskView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'bi' && <BusinessIntelligenceView data={modelData} darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'bi_control' && (
                <BiControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'reports' && <ReportsDocumentsView data={modelData} />}
              {activeNav === 'synthetic' && (
                <SyntheticDataCenterView
                  syntheticSummary={ctx.syntheticSummary}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'admin' && <AdministrationView darkMode={darkMode} onChanged={fetchAll} />}
            </>
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navItems={flatNavItems}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        version={version}
        onSetVersion={setVersion}
        scenario={scenario}
        onSetScenario={setScenario}
      />

      <FormulaTraceModal
        open={traceOpen}
        onClose={() => setTraceOpen(false)}
        version={version}
        scenario={scenario}
        outletId={outletId}
        initialKey={traceInitialKey}
      />
    </div>
  );
}
