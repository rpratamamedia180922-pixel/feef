import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { IndustrySimulationCenterView } from './views/IndustrySimulationCenterView';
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
import { MaintenanceView } from './views/MaintenanceView';
import { ExpenseManagementView } from './views/ExpenseManagementView';
import { ExpansionOpsView } from './views/ExpansionOpsView';
import { ApprovalCenterView } from './views/ApprovalCenterView';
import { ModuleHealthControlCenterView } from './views/ModuleHealthControlCenterView';
import { P1CommandCenterView } from './views/p1/P1CommandCenterView';
import { P1ProductionView } from './views/p1/P1ProductionView';
import { P1WorkforceView } from './views/p1/P1WorkforceView';
import { P1WasteYieldView } from './views/p1/P1WasteYieldView';
import { P1FoodCostView } from './views/p1/P1FoodCostView';
import { P1BudgetExpenseView } from './views/p1/P1BudgetExpenseView';
import { P1BenchmarkingView } from './views/p1/P1BenchmarkingView';
import { P1ForecastingView } from './views/p1/P1ForecastingView';
import { P1ModuleHealthView } from './views/p1/P1ModuleHealthView';
import { P2CommandCenterView } from './views/p2/P2CommandCenterView';
import { P2CustomerIntelView } from './views/p2/P2CustomerIntelView';
import { P2PricingIntelView } from './views/p2/P2PricingIntelView';
import { P2LocationIntelView } from './views/p2/P2LocationIntelView';
import { P2FraudIntelView } from './views/p2/P2FraudIntelView';
import { P2MaintenanceIntelView } from './views/p2/P2MaintenanceIntelView';
import { P2SustainabilityView } from './views/p2/P2SustainabilityView';
import { P2MarketIntelView } from './views/p2/P2MarketIntelView';
import { P2SimulationOptView } from './views/p2/P2SimulationOptView';
import { P2CopilotView } from './views/p2/P2CopilotView';
import { P2GovernanceControlView } from './views/p2/P2GovernanceControlView';
import {
  Activity,
  ArrowRightLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  Building2,
  Calculator,
  CheckCheck,
  ChefHat,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  CreditCard,
  Database,
  FileSpreadsheet,
  Flame,
  GitBranch,
  HeartHandshake,
  Landmark,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  Receipt,
  Rocket,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Sun,
  Trash2,
  TrendingUp,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  Warehouse,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';

interface ContextResponse {
  org: Organization;
  users: PlatformUser[];
  outlets: Outlet[];
  wsSummary: { totalSheets: number; totalFormulas: number };
  syntheticSummary?: SyntheticSummary;
}

interface NotificationRow {
  id: number;
  notification_code: string;
  hub_code: string;
  module_id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
  title: string;
  message: string;
  target_role: string;
  is_read: number;
  created_at: string;
}

interface NavGroup {
  hubCode: string;
  title: string;
  items: Array<{ id: NavModuleId; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    hubCode: 'HUB_01',
    title: 'HUB 01 · Business Command Center',
    items: [
      { id: 'executive', label: '01.1 · Executive Dashboard', icon: LayoutDashboard },
      { id: 'strategy', label: '01.2 · Strategic Management', icon: Compass },
      { id: 'feasibility', label: '01.3 · Business Feasibility', icon: BarChart3 },
      { id: 'commercial', label: '01.4 · Commercial Performance', icon: ShoppingBag },
      { id: 'risk', label: '01.5 · Scenario & Risk Lab', icon: Activity },
      { id: 'bi', label: '01.6 · Corporate Governance & BI', icon: Building2 },
      { id: 'assumptions', label: '00 · Assumptions Input Hub', icon: SlidersHorizontal },
      { id: 'industry_sim', label: '00A · Industry Template & Sim', icon: Layers },
      { id: 'logicflow', label: '00B · Business Logic & Flow', icon: Workflow },
    ],
  },
  {
    hubCode: 'HUB_P1',
    title: 'OPERATIONAL EXCELLENCE (P1)',
    items: [
      { id: 'p1_command', label: 'P1.1 · OpEx Command Center', icon: LayoutDashboard },
      { id: 'p1_production', label: 'P1.2 · Production & Capacity', icon: Clock },
      { id: 'p1_workforce', label: 'P1.3 · Workforce Productivity', icon: Users },
      { id: 'p1_waste', label: 'P1.4 · Food Waste & Yield', icon: Trash2 },
      { id: 'p1_food_cost', label: 'P1.5 · Food Cost Variance', icon: Flame },
      { id: 'p1_budget_expense', label: 'P1.6 · Budget & Expense Ctrl', icon: Wallet },
      { id: 'p1_benchmarking', label: 'P1.7 · Multi-Outlet Benchmark', icon: Award },
      { id: 'p1_forecasting', label: 'P1.8 · AI Demand Forecasting', icon: BrainCircuit },
      { id: 'p1_health', label: 'P1.9 · P1 Health & E2E Tests', icon: ShieldCheck },
    ],
  },
  {
    hubCode: 'HUB_P2',
    title: 'ENTERPRISE INTELLIGENCE (P2)',
    items: [
      { id: 'p2_command', label: 'P2.0 · Intelligence Command', icon: LayoutDashboard },
      { id: 'p2_customer', label: 'P2.1 · Customer Churn & CLV', icon: HeartHandshake },
      { id: 'p2_pricing', label: 'P2.2 · Dynamic Pricing Engine', icon: TrendingUp },
      { id: 'p2_location', label: 'P2.3 · Location & Expansion', icon: Compass },
      { id: 'p2_fraud', label: 'P2.4 · Fraud & Anomaly Risk', icon: ShieldAlert },
      { id: 'p2_maintenance', label: 'P2.5 · Predictive Maintenance', icon: Wrench },
      { id: 'p2_sustainability', label: 'P2.6 · Sustainability & ESG', icon: Activity },
      { id: 'p2_market', label: 'P2.7 · Market Intelligence', icon: BarChart3 },
      { id: 'p2_simulation', label: 'P2.8 · Scenario & Optimizer', icon: SlidersHorizontal },
      { id: 'p2_copilot', label: 'P2.9 · AI Operations Copilot', icon: BrainCircuit },
      { id: 'p2_governance', label: 'P2.10 · AI Governance & Tests', icon: ShieldCheck },
    ],
  },
  {
    hubCode: 'HUB_02',
    title: 'HUB 02 · Commercial, POS & CX',
    items: [
      { id: 'pos', label: '02.1 · POS & Cashier Terminal', icon: CreditCard },
      { id: 'pos_orders', label: '02.2 · Order Management', icon: Receipt },
      { id: 'product_menu', label: '02.3 · Product & Menu Catalog', icon: UtensilsCrossed },
      { id: 'pos_payments', label: '02.4 · Payment & Settlement', icon: Wallet },
      { id: 'promotions', label: '02.5 · Promotion & Campaign', icon: Award },
      { id: 'crm', label: '02.6 · Customer 360 & Loyalty', icon: HeartHandshake },
      { id: 'sales_channels', label: '02.7 · Sales Channel Sync', icon: ArrowRightLeft },
      { id: 'tx_control', label: '02.8 · Void & Discount Control', icon: ShieldAlert },
    ],
  },
  {
    hubCode: 'HUB_03',
    title: 'HUB 03 · Operations & Supply Chain',
    items: [
      { id: 'operations', label: '03.1 · Outlet Management', icon: Building2 },
      { id: 'workforce', label: '03.2 · Workforce & Payroll', icon: Users },
      { id: 'kds', label: '03.3 · Kitchen Display (KDS)', icon: Flame },
      { id: 'production_plan', label: '03.4 · Production Planning', icon: Clock },
      { id: 'recipe_bom', label: '03.5 · Recipe & BOM Master', icon: ChefHat },
      { id: 'inventory', label: '03.6 · Inventory Control', icon: Package },
      { id: 'warehouse', label: '03.7 · Warehouse & Multi-Loc', icon: Warehouse },
      { id: 'procurement', label: '03.8 · Procurement & P2P', icon: Truck },
      { id: 'food_qa', label: '03.9 · Food Safety & QA', icon: ShieldCheck },
      { id: 'distribution', label: '03.10 · Distribution & Transfer', icon: ArrowRightLeft },
      { id: 'maintenance', label: '03.11 · Equipment Maintenance', icon: Wrench },
      { id: 'waste_yield', label: '03.12 · Waste & Yield Control', icon: Trash2 },
      { id: 'expansion_ops', label: '03.13 · Expansion Launch Ops', icon: Rocket },
    ],
  },
  {
    hubCode: 'HUB_04',
    title: 'HUB 04 · Finance & Accounting',
    items: [
      { id: 'costengine', label: '04.1 · Cost & Margin Engine', icon: Calculator },
      { id: 'budget', label: '04.2 · Budget Control', icon: SlidersHorizontal },
      { id: 'expenses', label: '04.3 · Operational Expenses', icon: Receipt },
      { id: 'accounting', label: '04.4 · General Ledger & COA', icon: BookOpen },
      { id: 'finance', label: '04.4B · Finance Control Tower', icon: Landmark },
      { id: 'statements', label: '04.5 · Financial Statements', icon: FileSpreadsheet },
      { id: 'treasury', label: '04.6 · Treasury & Bank Recon', icon: Wallet },
      { id: 'capital', label: '04.7 · CapEx, Assets & Debt', icon: Building2 },
      { id: 'tax', label: '04.8 · Tax Management', icon: Scale },
      { id: 'valuation', label: '04.9 · Investment & DCF', icon: TrendingUp },
    ],
  },
  {
    hubCode: 'HUB_05',
    title: 'HUB 05 · AI & Business Intelligence',
    items: [
      { id: 'bi_forecast', label: '05.1 · AI Demand Forecasting', icon: TrendingUp },
      { id: 'food_cost', label: '05.2 · Food Cost Variance AI', icon: Flame },
      { id: 'menu_engineering', label: '05.3 · Menu Engineering Matrix', icon: UtensilsCrossed },
      { id: 'fraud_risk', label: '05.4 · Fraud & Anomaly Engine', icon: ShieldAlert },
      { id: 'expansion', label: '05.5 · Expansion Intelligence', icon: GitBranch },
      { id: 'procure_intel', label: '05.6 · Procurement Intelligence', icon: Truck },
      { id: 'recipe_intel', label: '05.7 · Recipe Variance Intel', icon: ChefHat },
      { id: 'customer_intel', label: '05.8 · Customer RFM & Churn', icon: HeartHandshake },
      { id: 'workforce_intel', label: '05.9 · Workforce Productivity', icon: Users },
      { id: 'bi_control', label: '05.10 · Executive BI Tower', icon: BrainCircuit },
      { id: 'ai_copilot', label: '05.11 · AI Operations Copilot', icon: BrainCircuit },
    ],
  },
  {
    hubCode: 'SHARED',
    title: 'Shared Platform Services',
    items: [
      { id: 'module_health', label: 'S.1 · Module Health Center', icon: Activity },
      { id: 'approvals', label: 'S.2 · Unified Approval Center', icon: ClipboardCheck },
      { id: 'admin', label: 'S.3 · RBAC, Audit & Backups', icon: ShieldCheck },
      { id: 'synthetic', label: 'S.4 · Synthetic Data Lab', icon: Database },
      { id: 'reports', label: 'S.5 · Reports & Export Center', icon: FileSpreadsheet },
    ],
  },
];

const ALL_ROLES: Array<{ code: UserRole; label: string }> = [
  { code: 'SUPER_ADMIN', label: 'SUPER_ADMIN' },
  { code: 'OWNER', label: 'OWNER' },
  { code: 'CEO', label: 'CEO' },
  { code: 'COO', label: 'COO' },
  { code: 'CFO', label: 'CFO' },
  { code: 'MANAGEMENT', label: 'MANAGEMENT' },
  { code: 'FINANCE', label: 'FINANCE' },
  { code: 'OPERATIONS_DIRECTOR', label: 'OPERATIONS_DIRECTOR' },
  { code: 'OPERATIONS_MANAGER', label: 'OPERATIONS_MANAGER' },
  { code: 'REGIONAL_MANAGER', label: 'REGIONAL_MANAGER' },
  { code: 'OUTLET_MANAGER', label: 'OUTLET_MANAGER' },
  { code: 'PRODUCTION_SUPERVISOR', label: 'PRODUCTION_SUPERVISOR' },
  { code: 'KITCHEN_SUPERVISOR', label: 'KITCHEN_SUPERVISOR' },
  { code: 'HR_MANAGER', label: 'HR_MANAGER' },
  { code: 'WORKFORCE_PLANNER', label: 'WORKFORCE_PLANNER' },
  { code: 'INVENTORY_MANAGER', label: 'INVENTORY_MANAGER' },
  { code: 'FINANCE_MANAGER', label: 'FINANCE_MANAGER' },
  { code: 'COST_CONTROLLER', label: 'COST_CONTROLLER' },
  { code: 'PROCUREMENT_MANAGER', label: 'PROCUREMENT_MANAGER' },
  { code: 'PROCUREMENT_OFFICER', label: 'PROCUREMENT_OFFICER' },
  { code: 'WAREHOUSE_STAFF', label: 'WAREHOUSE_STAFF' },
  { code: 'CASHIER', label: 'CASHIER' },
  { code: 'OPERATIONAL_STAFF', label: 'OPERATIONAL_STAFF' },
  { code: 'BUSINESS_ANALYST', label: 'BUSINESS_ANALYST' },
  { code: 'AUDITOR', label: 'AUDITOR' },
  { code: 'ANALYST', label: 'ANALYST' },
];

const FAVORITES_KEY = 'feef_favorite_modules_v1';
const RECENTS_KEY = 'feef_recent_modules_v1';

export default function App() {
  const [activeNav, setActiveNav] = useState<NavModuleId>('executive');
  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [traceInitialKey, setTraceInitialKey] = useState<string | undefined>(undefined);
  const [notifOpen, setNotifOpen] = useState(false);
  const [collapsedHubs, setCollapsedHubs] = useState<Record<string, boolean>>({});

  const [favorites, setFavorites] = useState<NavModuleId[]>(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as NavModuleId[]) : ['executive', 'module_health', 'approvals', 'pos'];
    } catch {
      return ['executive', 'module_health', 'approvals', 'pos'];
    }
  });

  const [recents, setRecents] = useState<NavModuleId[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENTS_KEY);
      return raw ? (JSON.parse(raw) as NavModuleId[]) : ['executive'];
    } catch {
      return ['executive'];
    }
  });

  const [ctx, setCtx] = useState<ContextResponse | null>(null);
  const [modelData, setModelData] = useState<ModelResponse | null>(null);
  const [version, setVersion] = useState<CalcVersion>('IMPROVED');
  const [scenario, setScenario] = useState<ScenarioType>('BASE');
  const [outletId, setOutletId] = useState<number | null>(null);
  const [activeRole, setActiveRole] = useState<UserRole>('OWNER');
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const navigateTo = useCallback((id: NavModuleId) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
    setRecents((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, 6);
      try {
        window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const toggleFavorite = (id: NavModuleId) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev].slice(0, 8);
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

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
      } else if (e.key === 'Escape') {
        if (mobileMenuOpen) setMobileMenuOpen(false);
        if (notifOpen) setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [mobileMenuOpen, notifOpen]);

  const loadNotificationsAndApprovals = useCallback(async () => {
    try {
      const [nRes, aRes] = await Promise.all([
        apiFetch<{ unreadCount: number; notifications: NotificationRow[] }>('/api/v1/platform/notifications'),
        apiFetch<{ totalPending: number }>('/api/v1/platform/approvals'),
      ]);
      setNotifications(nRes.notifications);
      setUnreadCount(nRes.unreadCount);
      setPendingApprovalsCount(aRes.totalPending);
    } catch {
      // non-blocking telemetry refresh
    }
  }, []);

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
      await loadNotificationsAndApprovals();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load platform data');
    } finally {
      setLoading(false);
    }
  }, [version, scenario, outletId, loadNotificationsAndApprovals]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Real-time platform WebSocket listener (/ws/platform)
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/platform`;
    let closed = false;
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onmessage = () => {
        if (!closed) {
          loadNotificationsAndApprovals();
        }
      };
      ws.onerror = () => {
        // fallback cleanly to manual/fetch refresh
      };
    } catch {
      // ignore ws errors in restricted environments
    }
    return () => {
      closed = true;
      wsRef.current?.close();
    };
  }, [loadNotificationsAndApprovals]);

  const handleRoleChange = (role: UserRole) => {
    setActiveRole(role);
    const matchedUser = ctx?.users.find((u) => u.role === role);
    setApiActor(matchedUser?.name ?? `${role} Actor`, role);
    loadNotificationsAndApprovals();
  };

  const handleMarkNotificationsRead = async (ids?: number[]) => {
    try {
      await apiFetch('/api/v1/platform/notifications/mark-read', {
        method: 'POST',
        body: JSON.stringify(ids ? { ids } : { all: true }),
      });
      await loadNotificationsAndApprovals();
    } catch {
      // ignore
    }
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

  const navMap = useMemo(() => {
    const map = new Map<NavModuleId, CommandPaletteNavItem>();
    for (const item of flatNavItems) map.set(item.id, item);
    return map;
  }, [flatNavItems]);

  const activeNavMeta = navMap.get(activeNav) ?? flatNavItems[0];
  const isFavorited = favorites.includes(activeNav);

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

      {/* Sidebar Navigation (276px Desktop + Mobile Drawer) */}
      <aside
        aria-label="Primary Sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-[276px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
              FEEF · NusaQSR
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {ctx
                ? `5 Hubs · ${ctx.wsSummary.totalFormulas.toLocaleString()} Formulas`
                : 'Enterprise QSR Platform'}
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

        <nav aria-label="Platform modules" className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
          {NAV_GROUPS.map((group) => {
            const hasActive = group.items.some((i) => i.id === activeNav);
            const isCollapsed = Boolean(collapsedHubs[group.hubCode]) && !hasActive;
            return (
              <div key={group.hubCode} className="border-b border-slate-100 dark:border-slate-800/70 pb-2.5 last:border-b-0">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedHubs((prev) => ({
                      ...prev,
                      [group.hubCode]: !prev[group.hubCode],
                    }))
                  }
                  className="w-full px-2.5 py-1 mb-1 flex items-center justify-between text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <span className="truncate">{group.title}</span>
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                {!isCollapsed && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeNav === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => navigateTo(item.id)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-blue-700 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.id === 'approvals' && pendingApprovalsCount > 0 && (
                            <span
                              className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                                active
                                  ? 'bg-white/20 text-white'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {pendingApprovalsCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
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

        {/* Top Bar Contract */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0 relative">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-700 dark:text-slate-300 hidden md:inline truncate">
                {activeNavMeta.group}
              </span>
              <span className="mx-1 hidden md:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-900 dark:text-white font-semibold truncate">{activeNavMeta.label}</span>
              <button
                type="button"
                onClick={() => toggleFavorite(activeNav)}
                title={isFavorited ? 'Remove from favorites' : 'Pin to favorites'}
                aria-label={isFavorited ? 'Remove module from favorites' : 'Pin module to favorites'}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    isFavorited ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                  }`}
                />
              </button>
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

            {/* Real-Time Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open Platform Notifications"
                className="relative min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white font-mono text-[10px] leading-4 text-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label="Platform Notifications"
                  className="absolute right-0 mt-2 w-[360px] max-w-[92vw] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl z-50 overflow-hidden"
                >
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Real-Time Event Center
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {unreadCount} unread notifications
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationsRead()}
                      className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No platform alerts recorded.
                      </div>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (n.is_read === 0) handleMarkNotificationsRead([n.id]);
                            if (n.module_id && navMap.has(n.module_id as NavModuleId)) {
                              navigateTo(n.module_id as NavModuleId);
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                            n.is_read === 0 ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                              {n.hub_code} · {n.severity}
                            </span>
                            <span className="text-slate-400 font-mono">{n.created_at.slice(0, 16)}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                            {n.title}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {n.message}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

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
              onClick={() => navigateTo('module_health')}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded-md hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Module Health
            </button>
          </div>
        </header>

        {/* Workspace Context Toolbar */}
        <div className="bg-white/80 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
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

          {/* Active 16-Role RBAC Switcher */}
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
              {ALL_ROLES.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Favorites & Recent Quick-Access Bar */}
        <div className="bg-slate-100/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-1.5 flex items-center gap-4 overflow-x-auto text-[11px]">
          <div className="flex items-center gap-1.5 shrink-0">
            <Star className="w-3 h-3 text-amber-500" />
            <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Pinned:</span>
            {favorites.map((id) => {
              const meta = navMap.get(id);
              if (!meta) return null;
              return (
                <button
                  key={`fav-${id}`}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`px-2 py-0.5 rounded border whitespace-nowrap transition-colors ${
                    activeNav === id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
          {recents.length > 1 && (
            <div className="hidden md:flex items-center gap-1.5 shrink-0 pl-3 border-l border-slate-200 dark:border-slate-800">
              <Clock className="w-3 h-3 text-slate-400" />
              <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Recent:</span>
              {recents
                .filter((id) => !favorites.includes(id))
                .slice(0, 3)
                .map((id) => {
                  const meta = navMap.get(id);
                  if (!meta) return null;
                  return (
                    <button
                      key={`rec-${id}`}
                      type="button"
                      onClick={() => navigateTo(id)}
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-400 whitespace-nowrap"
                    >
                      {meta.label}
                    </button>
                  );
                })}
            </div>
          )}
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
                  onClick={() => navigateTo('synthetic')}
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
                  onClick={() => navigateTo('synthetic')}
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
              {/* HUB 01 · Business Command Center */}
              {activeNav === 'executive' && (
                <ExecutiveOverviewView
                  data={modelData}
                  darkMode={darkMode}
                  onNavigate={navigateTo}
                  onOpenCopilot={() => navigateTo('ai_copilot')}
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
                  onNavigate={navigateTo}
                />
              )}
              {activeNav === 'industry_sim' && (
                <IndustrySimulationCenterView
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigate={navigateTo}
                />
              )}
              {activeNav === 'logicflow' && (
                <BusinessLogicWorkflowView
                  data={modelData}
                  darkMode={darkMode}
                  onNavigate={navigateTo}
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
              {(activeNav === 'commercial' || activeNav === 'product_menu') && (
                <CommercialSalesView darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'risk' && <ScenarioRiskLabView darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'bi' && <BusinessIntelligenceView data={modelData} darkMode={darkMode} onChanged={fetchAll} />}

              {/* HUB P1 · Operational Excellence & Intelligent Operations Management */}
              {activeNav === 'p1_command' && (
                <P1CommandCenterView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onNavigate={navigateTo}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'p1_production' && (
                <P1ProductionView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_workforce' && (
                <P1WorkforceView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_waste' && (
                <P1WasteYieldView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_food_cost' && (
                <P1FoodCostView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_budget_expense' && (
                <P1BudgetExpenseView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_benchmarking' && (
                <P1BenchmarkingView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_forecasting' && (
                <P1ForecastingView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p1_health' && (
                <P1ModuleHealthView darkMode={darkMode} onNavigate={navigateTo} onChanged={fetchAll} />
              )}

              {/* HUB P2 · Advanced Enterprise Intelligence */}
              {activeNav === 'p2_command' && (
                <P2CommandCenterView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onNavigate={navigateTo} />
              )}
              {activeNav === 'p2_customer' && (
                <P2CustomerIntelView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p2_pricing' && (
                <P2PricingIntelView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p2_location' && (
                <P2LocationIntelView outlets={ctx.outlets} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p2_fraud' && (
                <P2FraudIntelView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p2_maintenance' && (
                <P2MaintenanceIntelView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p2_sustainability' && (
                <P2SustainabilityView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} />
              )}
              {activeNav === 'p2_market' && (
                <P2MarketIntelView activeRole={activeRole} darkMode={darkMode} />
              )}
              {activeNav === 'p2_simulation' && (
                <P2SimulationOptView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'p2_copilot' && (
                <P2CopilotView outlets={ctx.outlets} outletId={outletId} activeRole={activeRole} darkMode={darkMode} />
              )}
              {activeNav === 'p2_governance' && (
                <P2GovernanceControlView activeRole={activeRole} darkMode={darkMode} onChanged={fetchAll} />
              )}

              {/* HUB 02 · Commercial, POS & Customer Experience */}
              {activeNav === 'pos' && (
                <AdvancedPosView
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="terminal"
                />
              )}
              {activeNav === 'pos_orders' && (
                <AdvancedPosView
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="orders"
                />
              )}
              {activeNav === 'pos_payments' && (
                <AdvancedPosView
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="payments"
                />
              )}
              {activeNav === 'sales_channels' && (
                <AdvancedPosView
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="sync"
                />
              )}
              {activeNav === 'promotions' && (
                <CrmLoyaltyView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="campaigns"
                />
              )}
              {activeNav === 'crm' && (
                <CrmLoyaltyView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="overview"
                />
              )}
              {activeNav === 'tx_control' && (
                <FraudRiskView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="pos"
                />
              )}

              {/* HUB 03 · Operations & Supply Chain */}
              {activeNav === 'operations' && (
                <OperationsPosView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'workforce' && (
                <WorkforceManagementView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="overview"
                />
              )}
              {activeNav === 'kds' && (
                <KitchenDisplayView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="board"
                />
              )}
              {activeNav === 'production_plan' && (
                <KitchenDisplayView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="production"
                />
              )}
              {activeNav === 'food_qa' && (
                <KitchenDisplayView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onNavigateAdminOrSynthetic={() => navigateTo('synthetic')}
                  initialTab="qc"
                />
              )}
              {activeNav === 'recipe_bom' && (
                <RecipeBomView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="overview"
                />
              )}
              {activeNav === 'inventory' && (
                <InventoryProcurementView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} initialTab="overview" />
              )}
              {activeNav === 'warehouse' && (
                <InventoryProcurementView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} initialTab="warehouses" />
              )}
              {activeNav === 'distribution' && (
                <InventoryProcurementView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} initialTab="transfers" />
              )}
              {activeNav === 'waste_yield' && (
                <InventoryProcurementView outlets={ctx.outlets} darkMode={darkMode} onChanged={fetchAll} initialTab="waste" />
              )}
              {activeNav === 'procurement' && (
                <ProcurementCenterView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="overview"
                />
              )}
              {activeNav === 'maintenance' && (
                <MaintenanceView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'expansion_ops' && <ExpansionOpsView onChanged={fetchAll} />}

              {/* HUB 04 · Finance & Accounting */}
              {activeNav === 'costengine' && (
                <CostMarginEngineView data={modelData} darkMode={darkMode} onChanged={fetchAll} />
              )}
              {activeNav === 'budget' && (
                <FinanceControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="budgets"
                />
              )}
              {activeNav === 'expenses' && (
                <ExpenseManagementView
                  outlets={ctx.outlets}
                  outletId={outletId}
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
                  initialTab="overview"
                />
              )}
              {activeNav === 'treasury' && (
                <FinanceControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="bank_recon"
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

              {/* HUB 05 · AI & Business Intelligence */}
              {activeNav === 'bi_forecast' && (
                <BiControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="forecast"
                />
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
              {activeNav === 'menu_engineering' && (
                <MenuEngineeringView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'fraud_risk' && (
                <FraudRiskView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="overview"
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
              {activeNav === 'procure_intel' && (
                <ProcurementCenterView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="analytics"
                />
              )}
              {activeNav === 'recipe_intel' && (
                <RecipeBomView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="variance"
                />
              )}
              {activeNav === 'customer_intel' && (
                <CrmLoyaltyView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="rfm"
                />
              )}
              {activeNav === 'workforce_intel' && (
                <WorkforceManagementView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="analytics"
                />
              )}
              {activeNav === 'bi_control' && (
                <BiControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="executive"
                />
              )}
              {activeNav === 'ai_copilot' && (
                <BiControlTowerView
                  outlets={ctx.outlets}
                  outletId={outletId}
                  version={version}
                  scenario={scenario}
                  activeRole={activeRole}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  initialTab="copilot"
                />
              )}

              {/* Shared Platform Services */}
              {activeNav === 'module_health' && (
                <ModuleHealthControlCenterView darkMode={darkMode} onNavigate={navigateTo} />
              )}
              {activeNav === 'approvals' && <ApprovalCenterView onChanged={fetchAll} />}
              {activeNav === 'admin' && <AdministrationView darkMode={darkMode} onChanged={fetchAll} />}
              {activeNav === 'synthetic' && (
                <SyntheticDataCenterView
                  syntheticSummary={ctx.syntheticSummary}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'reports' && <ReportsDocumentsView data={modelData} />}
            </>
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navItems={flatNavItems}
        activeNav={activeNav}
        onSelectNav={navigateTo}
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
