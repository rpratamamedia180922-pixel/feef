import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { ModuleFlowCard } from './components/diagrams/ModuleFlowCard';
import { FormulaTraceModal } from './components/FormulaTraceModal';
import { FeedbackBanner } from './components/ui';
import { canReadModule, type ModuleReadPermission } from './lib/moduleAccess';
import { DESKTOP_NAV_MIN_WIDTH, isMobileNavigationViewport } from './lib/responsiveLayout';
const ExecutiveOverviewView = lazy(() => import('./views/ExecutiveOverviewView').then(({ ExecutiveOverviewView }) => ({ default: ExecutiveOverviewView })));
const AssumptionsHubView = lazy(() => import('./views/AssumptionsHubView').then(({ AssumptionsHubView }) => ({ default: AssumptionsHubView })));
const IndustrySimulationCenterView = lazy(() => import('./views/IndustrySimulationCenterView').then(({ IndustrySimulationCenterView }) => ({ default: IndustrySimulationCenterView })));
const BusinessArchitectureView = lazy(() => import('./views/BusinessArchitectureView').then(({ BusinessArchitectureView }) => ({ default: BusinessArchitectureView })));
const StrategyFoundationView = lazy(() => import('./views/StrategyFoundationView').then(({ StrategyFoundationView }) => ({ default: StrategyFoundationView })));
const FeasibilityMarketView = lazy(() => import('./views/FeasibilityMarketView').then(({ FeasibilityMarketView }) => ({ default: FeasibilityMarketView })));
const CommercialSalesView = lazy(() => import('./views/CommercialSalesView').then(({ CommercialSalesView }) => ({ default: CommercialSalesView })));
const CrmLoyaltyView = lazy(() => import('./views/CrmLoyaltyView').then(({ CrmLoyaltyView }) => ({ default: CrmLoyaltyView })));
const MenuEngineeringView = lazy(() => import('./views/MenuEngineeringView').then(({ MenuEngineeringView }) => ({ default: MenuEngineeringView })));
const OperationsPosView = lazy(() => import('./views/OperationsPosView').then(({ OperationsPosView }) => ({ default: OperationsPosView })));
const AdvancedPosView = lazy(() => import('./views/AdvancedPosView').then(({ AdvancedPosView }) => ({ default: AdvancedPosView })));
const KitchenDisplayView = lazy(() => import('./views/KitchenDisplayView').then(({ KitchenDisplayView }) => ({ default: KitchenDisplayView })));
const InventoryProcurementView = lazy(() => import('./views/InventoryProcurementView').then(({ InventoryProcurementView }) => ({ default: InventoryProcurementView })));
const ProcurementCenterView = lazy(() => import('./views/ProcurementCenterView').then(({ ProcurementCenterView }) => ({ default: ProcurementCenterView })));
const RecipeBomView = lazy(() => import('./views/RecipeBomView').then(({ RecipeBomView }) => ({ default: RecipeBomView })));
const CostMarginEngineView = lazy(() => import('./views/CostMarginEngineView').then(({ CostMarginEngineView }) => ({ default: CostMarginEngineView })));
const FoodCostVarianceView = lazy(() => import('./views/FoodCostVarianceView').then(({ FoodCostVarianceView }) => ({ default: FoodCostVarianceView })));
const WorkforceManagementView = lazy(() => import('./views/WorkforceManagementView').then(({ WorkforceManagementView }) => ({ default: WorkforceManagementView })));
const AccountingFinanceView = lazy(() => import('./views/AccountingFinanceView').then(({ AccountingFinanceView }) => ({ default: AccountingFinanceView })));
const FinanceControlTowerView = lazy(() => import('./views/FinanceControlTowerView').then(({ FinanceControlTowerView }) => ({ default: FinanceControlTowerView })));
const FinancialStatementsView = lazy(() => import('./views/FinancialStatementsView').then(({ FinancialStatementsView }) => ({ default: FinancialStatementsView })));
const CapitalManagementView = lazy(() => import('./views/CapitalManagementView').then(({ CapitalManagementView }) => ({ default: CapitalManagementView })));
const TaxManagementView = lazy(() => import('./views/TaxManagementView').then(({ TaxManagementView }) => ({ default: TaxManagementView })));
const InvestmentValuationView = lazy(() => import('./views/InvestmentValuationView').then(({ InvestmentValuationView }) => ({ default: InvestmentValuationView })));
const ExpansionManagementView = lazy(() => import('./views/ExpansionManagementView').then(({ ExpansionManagementView }) => ({ default: ExpansionManagementView })));
const ScenarioRiskLabView = lazy(() => import('./views/ScenarioRiskLabView').then(({ ScenarioRiskLabView }) => ({ default: ScenarioRiskLabView })));
const FraudRiskView = lazy(() => import('./views/FraudRiskView').then(({ FraudRiskView }) => ({ default: FraudRiskView })));
const BusinessIntelligenceView = lazy(() => import('./views/BusinessIntelligenceView').then(({ BusinessIntelligenceView }) => ({ default: BusinessIntelligenceView })));
const BiControlTowerView = lazy(() => import('./views/BiControlTowerView').then(({ BiControlTowerView }) => ({ default: BiControlTowerView })));
const ReportsDocumentsView = lazy(() => import('./views/ReportsDocumentsView').then(({ ReportsDocumentsView }) => ({ default: ReportsDocumentsView })));
const SyntheticDataCenterView = lazy(() => import('./views/SyntheticDataCenterView').then(({ SyntheticDataCenterView }) => ({ default: SyntheticDataCenterView })));
const AdministrationView = lazy(() => import('./views/AdministrationView').then(({ AdministrationView }) => ({ default: AdministrationView })));
const SystemInformationView = lazy(() => import('./views/SystemInformationView').then(({ SystemInformationView }) => ({ default: SystemInformationView })));
const MaintenanceView = lazy(() => import('./views/MaintenanceView').then(({ MaintenanceView }) => ({ default: MaintenanceView })));
const ExpenseManagementView = lazy(() => import('./views/ExpenseManagementView').then(({ ExpenseManagementView }) => ({ default: ExpenseManagementView })));
const ExpansionOpsView = lazy(() => import('./views/ExpansionOpsView').then(({ ExpansionOpsView }) => ({ default: ExpansionOpsView })));
const ApprovalCenterView = lazy(() => import('./views/ApprovalCenterView').then(({ ApprovalCenterView }) => ({ default: ApprovalCenterView })));
const ModuleHealthControlCenterView = lazy(() => import('./views/ModuleHealthControlCenterView').then(({ ModuleHealthControlCenterView }) => ({ default: ModuleHealthControlCenterView })));
const P1CommandCenterView = lazy(() => import('./views/p1/P1CommandCenterView').then(({ P1CommandCenterView }) => ({ default: P1CommandCenterView })));
const P1ProductionView = lazy(() => import('./views/p1/P1ProductionView').then(({ P1ProductionView }) => ({ default: P1ProductionView })));
const P1WorkforceView = lazy(() => import('./views/p1/P1WorkforceView').then(({ P1WorkforceView }) => ({ default: P1WorkforceView })));
const P1WasteYieldView = lazy(() => import('./views/p1/P1WasteYieldView').then(({ P1WasteYieldView }) => ({ default: P1WasteYieldView })));
const P1FoodCostView = lazy(() => import('./views/p1/P1FoodCostView').then(({ P1FoodCostView }) => ({ default: P1FoodCostView })));
const P1BudgetExpenseView = lazy(() => import('./views/p1/P1BudgetExpenseView').then(({ P1BudgetExpenseView }) => ({ default: P1BudgetExpenseView })));
const P1BenchmarkingView = lazy(() => import('./views/p1/P1BenchmarkingView').then(({ P1BenchmarkingView }) => ({ default: P1BenchmarkingView })));
const P1ForecastingView = lazy(() => import('./views/p1/P1ForecastingView').then(({ P1ForecastingView }) => ({ default: P1ForecastingView })));
const P1ModuleHealthView = lazy(() => import('./views/p1/P1ModuleHealthView').then(({ P1ModuleHealthView }) => ({ default: P1ModuleHealthView })));
const P2CommandCenterView = lazy(() => import('./views/p2/P2CommandCenterView').then(({ P2CommandCenterView }) => ({ default: P2CommandCenterView })));
const P2CustomerIntelView = lazy(() => import('./views/p2/P2CustomerIntelView').then(({ P2CustomerIntelView }) => ({ default: P2CustomerIntelView })));
const P2PricingIntelView = lazy(() => import('./views/p2/P2PricingIntelView').then(({ P2PricingIntelView }) => ({ default: P2PricingIntelView })));
const P2LocationIntelView = lazy(() => import('./views/p2/P2LocationIntelView').then(({ P2LocationIntelView }) => ({ default: P2LocationIntelView })));
const P2FraudIntelView = lazy(() => import('./views/p2/P2FraudIntelView').then(({ P2FraudIntelView }) => ({ default: P2FraudIntelView })));
const P2MaintenanceIntelView = lazy(() => import('./views/p2/P2MaintenanceIntelView').then(({ P2MaintenanceIntelView }) => ({ default: P2MaintenanceIntelView })));
const P2SustainabilityView = lazy(() => import('./views/p2/P2SustainabilityView').then(({ P2SustainabilityView }) => ({ default: P2SustainabilityView })));
const P2MarketIntelView = lazy(() => import('./views/p2/P2MarketIntelView').then(({ P2MarketIntelView }) => ({ default: P2MarketIntelView })));
const P2SimulationOptView = lazy(() => import('./views/p2/P2SimulationOptView').then(({ P2SimulationOptView }) => ({ default: P2SimulationOptView })));
const P2CopilotView = lazy(() => import('./views/p2/P2CopilotView').then(({ P2CopilotView }) => ({ default: P2CopilotView })));
const P2GovernanceControlView = lazy(() => import('./views/p2/P2GovernanceControlView').then(({ P2GovernanceControlView }) => ({ default: P2GovernanceControlView })));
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
  Network,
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

interface RbacRoleOption {
  role_code: UserRole;
  role_name: string;
}

interface NavGroup {
  hubCode: string;
  title: string;
  items: Array<{ id: NavModuleId; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    hubCode: 'overview',
    title: 'Overview',
    items: [
      { id: 'executive', label: 'Business overview', icon: LayoutDashboard },
      { id: 'p1_command', label: 'Store operations', icon: Activity },
      { id: 'p2_command', label: 'Pantauan manajemen', icon: Activity },
      { id: 'module_health', label: 'System health', icon: ShieldCheck },
      { id: 'system_info', label: 'Informasi sistem', icon: Network },
    ],
  },
  {
    hubCode: 'sales',
    title: 'Sales & guest experience',
    items: [
      { id: 'commercial', label: 'Sales performance', icon: ShoppingBag },
      { id: 'pos', label: 'Point of sale', icon: CreditCard },
      { id: 'pos_orders', label: 'Orders', icon: Receipt },
      { id: 'pos_payments', label: 'Payments & settlement', icon: Wallet },
      { id: 'sales_channels', label: 'Sales channels', icon: ArrowRightLeft },
      { id: 'tx_control', label: 'Voids & discounts', icon: ShieldAlert },
      { id: 'promotions', label: 'Promotions', icon: Award },
      { id: 'crm', label: 'Customer relationships', icon: HeartHandshake },
    ],
  },
  {
    hubCode: 'menu',
    title: 'Menu & pricing',
    items: [
      { id: 'product_menu', label: 'Product & menu catalog', icon: UtensilsCrossed },
      { id: 'menu_engineering', label: 'Menu engineering', icon: BarChart3 },
      { id: 'p2_pricing', label: 'Pricing intelligence', icon: TrendingUp },
      { id: 'p2_customer', label: 'Customer intelligence', icon: HeartHandshake },
      { id: 'customer_intel', label: 'Customer segments', icon: Users },
    ],
  },
  {
    hubCode: 'kitchen',
    title: 'Kitchen & food quality',
    items: [
      { id: 'operations', label: 'Store operations', icon: Building2 },
      { id: 'kds', label: 'Kitchen display', icon: Flame },
      { id: 'production_plan', label: 'Production planning', icon: Clock },
      { id: 'p1_production', label: 'Production & capacity', icon: Clock },
      { id: 'food_qa', label: 'Food safety & quality', icon: ShieldCheck },
      { id: 'recipe_bom', label: 'Recipes & ingredients', icon: ChefHat },
      { id: 'recipe_intel', label: 'Recipe variance', icon: Calculator },
      { id: 'p1_waste', label: 'Waste & yield', icon: Trash2 },
      { id: 'waste_yield', label: 'Waste controls', icon: Trash2 },
    ],
  },
  {
    hubCode: 'supply',
    title: 'Inventory & procurement',
    items: [
      { id: 'inventory', label: 'Inventory control', icon: Package },
      { id: 'warehouse', label: 'Warehouse', icon: Warehouse },
      { id: 'distribution', label: 'Stock transfers', icon: ArrowRightLeft },
      { id: 'procurement', label: 'Procurement', icon: Truck },
      { id: 'procure_intel', label: 'Procurement insights', icon: Truck },
      { id: 'maintenance', label: 'Equipment maintenance', icon: Wrench },
      { id: 'p2_maintenance', label: 'Maintenance intelligence', icon: Wrench },
    ],
  },
  {
    hubCode: 'people',
    title: 'People & payroll',
    items: [
      { id: 'workforce', label: 'Workforce & payroll', icon: Users },
      { id: 'p1_workforce', label: 'Workforce productivity', icon: Users },
      { id: 'workforce_intel', label: 'Labor insights', icon: TrendingUp },
    ],
  },
  {
    hubCode: 'finance',
    title: 'Finance & accounting',
    items: [
      { id: 'costengine', label: 'Cost & margin', icon: Calculator },
      { id: 'budget', label: 'Budget control', icon: SlidersHorizontal },
      { id: 'p1_budget_expense', label: 'Budget & expenses', icon: Wallet },
      { id: 'expenses', label: 'Operating expenses', icon: Receipt },
      { id: 'accounting', label: 'General ledger', icon: BookOpen },
      { id: 'finance', label: 'Finance overview', icon: Landmark },
      { id: 'statements', label: 'Financial statements', icon: FileSpreadsheet },
      { id: 'treasury', label: 'Treasury & reconciliation', icon: Wallet },
      { id: 'capital', label: 'Capital & assets', icon: Building2 },
      { id: 'tax', label: 'Tax management', icon: Scale },
      { id: 'valuation', label: 'Investment valuation', icon: TrendingUp },
    ],
  },
  {
    hubCode: 'planning',
    title: 'Planning & expansion',
    items: [
      { id: 'strategy', label: 'Strategy & assumptions', icon: Compass },
      { id: 'assumptions', label: 'Model assumptions', icon: SlidersHorizontal },
      { id: 'feasibility', label: 'Market feasibility', icon: BarChart3 },
      { id: 'expansion', label: 'Expansion portfolio', icon: GitBranch },
      { id: 'expansion_ops', label: 'New-store launch', icon: Rocket },
      { id: 'p2_location', label: 'Location intelligence', icon: Compass },
      { id: 'industry_sim', label: 'Industry simulation', icon: Layers },
    ],
  },
  {
    hubCode: 'insights',
    title: 'Insights & risk',
    items: [
      { id: 'risk', label: 'Scenario & risk', icon: Activity },
      { id: 'bi', label: 'Analitik bisnis', icon: BarChart3 },
      { id: 'bi_control', label: 'Analitik eksekutif', icon: LayoutDashboard },
      { id: 'bi_forecast', label: 'Peramalan permintaan', icon: TrendingUp },
      { id: 'p1_benchmarking', label: 'Benchmark outlet', icon: Award },
      { id: 'p1_forecasting', label: 'Peramalan operasi', icon: TrendingUp },
      { id: 'food_cost', label: 'Analitik food cost', icon: Flame },
      { id: 'fraud_risk', label: 'Risiko fraud & anomali', icon: ShieldAlert },
      { id: 'p2_fraud', label: 'Analisis fraud', icon: ShieldAlert },
      { id: 'p2_market', label: 'Analisis pasar', icon: BarChart3 },
      { id: 'p2_sustainability', label: 'Keberlanjutan', icon: Activity },
      { id: 'p2_simulation', label: 'Optimasi skenario', icon: SlidersHorizontal },
      { id: 'p2_copilot', label: 'Asisten operasional', icon: BrainCircuit },
      { id: 'ai_copilot', label: 'Asisten bisnis', icon: BrainCircuit },
    ],
  },
  {
    hubCode: 'governance',
    title: 'Governance & reporting',
    items: [
      { id: 'logicflow', label: 'Business architecture', icon: Workflow },
      { id: 'p1_health', label: 'Operational controls', icon: ShieldCheck },
      { id: 'p2_governance', label: 'Tata kelola AI', icon: BookOpen },
      { id: 'approvals', label: 'Approval center', icon: ClipboardCheck },
      { id: 'admin', label: 'Access & system settings', icon: ShieldCheck },
      { id: 'synthetic', label: 'Data workspace', icon: Database },
      { id: 'reports', label: 'Reports & exports', icon: FileSpreadsheet },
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
  const [roleLandingPreference, setRoleLandingPreference] = useState<NavModuleId | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && isMobileNavigationViewport(window.innerWidth),
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [traceOpen, setTraceOpen] = useState(false);
  const [traceInitialKey, setTraceInitialKey] = useState<string | undefined>(undefined);
  const [notifOpen, setNotifOpen] = useState(false);
  const [collapsedHubs, setCollapsedHubs] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NAV_GROUPS.map((group) => [group.hubCode, group.hubCode !== 'overview'])),
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const mobileDrawerRef = useRef<HTMLElement | null>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);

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
  const [rbacRoles, setRbacRoles] = useState<RbacRoleOption[]>([]);
  const [rolePermissions, setRolePermissions] = useState<ModuleReadPermission[]>([]);
  const [rbacLoading, setRbacLoading] = useState(true);
  const [rbacError, setRbacError] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const visibleNavGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => canReadModule(activeRole, item.id, rolePermissions)),
      })).filter((group) => group.items.length > 0),
    [activeRole, rolePermissions],
  );
  const accessibleModuleIds = useMemo(
    () => new Set(visibleNavGroups.flatMap((group) => group.items.map((item) => item.id))),
    [visibleNavGroups],
  );

  const navigateTo = useCallback(
    (id: NavModuleId) => {
      if (!accessibleModuleIds.has(id)) {
        setPermissionNotice(`The ${activeRole.replaceAll('_', ' ')} preview does not include ${id.replaceAll('_', ' ')}.`);
        return;
      }
      setPermissionNotice(null);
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
    },
    [accessibleModuleIds, activeRole],
  );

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

  const refreshRbac = useCallback(async () => {
    setRbacLoading(true);
    try {
      const response = await apiFetch<{
        roles: RbacRoleOption[];
        permissions: ModuleReadPermission[];
      }>('/api/v1/platform/rbac');
      setRbacRoles(response.roles);
      setRolePermissions(response.permissions);
      setRbacError(null);
    } catch (e) {
      setRbacError(e instanceof Error ? e.message : 'Role permissions could not be loaded.');
    } finally {
      setRbacLoading(false);
    }
  }, []);

  useEffect(() => {
    if (roleLandingPreference && accessibleModuleIds.has(roleLandingPreference)) {
      if (activeNav !== roleLandingPreference) setActiveNav(roleLandingPreference);
      setRoleLandingPreference(null);
      return;
    }
    if (accessibleModuleIds.has(activeNav)) return;
    const firstAvailable = accessibleModuleIds.values().next().value as NavModuleId | undefined;
    if (firstAvailable) setActiveNav(firstAvailable);
  }, [accessibleModuleIds, activeNav, roleLandingPreference]);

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

  useEffect(() => {
    void refreshRbac();
  }, [refreshRbac]);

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
    setPermissionNotice(null);
    if (role === 'CASHIER') {
      const cashierLanding = canReadModule(role, 'pos', rolePermissions)
        ? 'pos'
        : canReadModule(role, 'operations', rolePermissions)
          ? 'operations'
          : null;
      setRoleLandingPreference(cashierLanding);
      if (cashierLanding) setActiveNav(cashierLanding);
    } else {
      setRoleLandingPreference(null);
    }
    const matchedUser = ctx?.users.find((u) => u.role === role);
    setApiActor(matchedUser?.name ?? `${role} Actor`, role);
    loadNotificationsAndApprovals();
  };

  useEffect(() => {
    const mediaQuery = window.matchMedia(`(min-width: ${DESKTOP_NAV_MIN_WIDTH}px)`);
    const updateViewport = () => setIsMobileViewport(isMobileNavigationViewport(window.innerWidth));
    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen || !isMobileViewport) return;

    const drawer = mobileDrawerRef.current;
    const opener = mobileMenuTriggerRef.current;
    if (!drawer) return;

    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusableElements = () =>
      Array.from(drawer.querySelectorAll<HTMLElement>(focusableSelector)).filter((element) => {
        const style = window.getComputedStyle(element);
        return element.getClientRects().length > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      });
    focusableElements()[0]?.focus();

    const handleDrawerKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMobileMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const elements = focusableElements();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first || !last) {
        event.preventDefault();
        drawer.focus();
      } else if (!drawer.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        event.stopPropagation();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        event.stopPropagation();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDrawerKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleDrawerKeyDown, true);
      if (window.matchMedia('(max-width: 1023px)').matches && opener?.isConnected) opener.focus();
    };
  }, [isMobileViewport, mobileMenuOpen]);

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
      visibleNavGroups.flatMap((group) =>
        group.items.map((item) => ({
          id: item.id,
          label: item.label,
          group: group.title,
        }))
      ),
    [visibleNavGroups]
  );

  const navMap = useMemo(() => {
    const map = new Map<NavModuleId, CommandPaletteNavItem>();
    for (const item of flatNavItems) map.set(item.id, item);
    return map;
  }, [flatNavItems]);

  const activeNavMeta = navMap.get(activeNav) ?? flatNavItems[0] ?? {
    id: 'executive' as NavModuleId,
    label: 'Business overview',
    group: 'Overview',
  };
  const availableRoles = rbacRoles.length > 0
    ? rbacRoles
    : ALL_ROLES.map(({ code, label }) => ({ role_code: code, role_name: label }));
  const isFavorited = favorites.includes(activeNav);

  return (
    <div className={`feef-app min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex overflow-x-hidden ${sidebarCollapsed ? 'feef-app--nav-collapsed' : ''}`}>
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

      <aside
        ref={mobileDrawerRef}
        aria-label="Primary navigation"
        aria-hidden={isMobileViewport && !mobileMenuOpen}
        inert={isMobileViewport && !mobileMenuOpen}
        className={`feef-sidebar fixed inset-y-0 left-0 z-40 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        tabIndex={-1}
      >
        <div className="feef-sidebar-brand h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img className="feef-brand-mark" src="/brand/rasaops-mark.svg" width="32" height="32" alt="" />
            <div className="min-w-0">
              <div className="font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
                RasaOps
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Manajemen bisnis restoran
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            className="feef-icon-button hidden lg:inline-flex"
            aria-label={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
            title={sidebarCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            <ChevronRight className={`w-4 h-4 transition-transform ${sidebarCollapsed ? '' : 'rotate-180'}`} />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="feef-icon-button lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Restaurant business areas" className="feef-navigation flex-1 overflow-y-auto px-3 py-3 space-y-3">
          {visibleNavGroups.map((group) => {
            const hasActive = group.items.some((i) => i.id === activeNav);
            const isCollapsed = !sidebarCollapsed && Boolean(collapsedHubs[group.hubCode]) && !hasActive;
            return (
              <div key={group.hubCode} className="feef-nav-group border-b border-slate-100 dark:border-slate-800/70 pb-2.5 last:border-b-0">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedHubs((prev) => ({
                      ...prev,
                      [group.hubCode]: !prev[group.hubCode],
                    }))
                  }
                  className="feef-nav-group-toggle w-full px-2.5 py-1 mb-1 flex items-center justify-between text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <span className="truncate">{sidebarCollapsed ? group.title.charAt(0) : group.title}</span>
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
                          title={sidebarCollapsed ? item.label : undefined}
                          className={`feef-nav-link w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            active ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                          </span>
                          {!sidebarCollapsed && item.id === 'approvals' && pendingApprovalsCount > 0 && (
                            <span
                              className={`feef-nav-count text-[10px] font-mono tabular-nums px-1.5 py-0.5 ${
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
        <div className="feef-sidebar-footer border-t border-slate-200 dark:border-slate-800 px-3 py-3">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="feef-icon-button mx-auto"
              aria-label="Expand navigation"
              title="Expand navigation"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {!sidebarCollapsed && (
            <>
              <div className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">Role preview</div>
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                {activeRole.replaceAll('_', ' ')}
              </div>
            </>
          )}
        </div>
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
        <header className="feef-topbar h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0 relative">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-medium text-slate-500 dark:text-slate-400 hidden md:inline truncate">
                {activeNavMeta.group}
              </span>
              <span className="mx-1 hidden md:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                ›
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
              className="feef-search-trigger min-h-[36px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="sr-only sm:hidden">Quick Jump</span>
              <span className="hidden sm:inline">Quick Jump</span>
              <kbd className="hidden md:inline-block font-mono text-[10px] text-slate-400 border border-slate-300 dark:border-slate-700 rounded px-1">
                Ctrl K
              </kbd>
            </button>

            {accessibleModuleIds.has('logicflow') && <button
              type="button"
              onClick={() => {
                setTraceInitialKey(undefined);
                setTraceOpen(true);
              }}
              aria-label="Rincian perhitungan"
              className="min-h-[36px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Calculator className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span className="hidden md:inline">Rincian Perhitungan</span>
            </button>}

            {/* Real-Time Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount > 9 ? '9+' : unreadCount} unread` : ''}`}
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
                        Notifikasi
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {unreadCount} belum dibaca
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
              className="feef-icon-button min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {accessibleModuleIds.has('module_health') && <button
              type="button"
              onClick={() => navigateTo('module_health')}
              className="feef-primary-button min-h-[36px] px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded-md hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              System health
            </button>}
          </div>
        </header>

        {/* Workspace Context Toolbar */}
        <div className="feef-contextbar bg-white/80 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Calculation Mode Switch */}
            <div
              role="group"
              aria-label="Mode perhitungan"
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
                Standar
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
                Optimasi
              </button>
            </div>

            {/* Scenario Selector */}
            <div className="feef-context-control flex items-center gap-1.5">
              <label htmlFor="ctx-scenario" className="text-slate-500 dark:text-slate-400 font-medium">
                Scenario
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
            <div className="feef-context-control flex items-center gap-1.5">
              <label htmlFor="ctx-outlet" className="text-slate-500 dark:text-slate-400 font-medium">
                Outlet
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
              <div className="hidden min-[1400px]:flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 pl-2 border-l border-slate-200 dark:border-slate-800">
                <span>
                  Forecast: {ctx.org.forecast_months} months · {ctx.org.forecast_start_date.slice(0, 7)}
                </span>
                {ctx.org.model_locked === 1 && (
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">[LOCKED]</span>
                )}
              </div>
            )}
          </div>

          <div className="feef-context-control flex items-center gap-1.5">
            <label htmlFor="ctx-role" className="text-slate-500 dark:text-slate-400 font-medium">
              Preview role
            </label>
            <select
              id="ctx-role"
              value={activeRole}
              disabled={rbacLoading}
              aria-describedby="role-simulation-note"
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="min-h-[30px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {availableRoles.map((role) => (
                <option key={role.role_code} value={role.role_code}>
                  {role.role_name || role.role_code.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div id="role-simulation-note" className="feef-simulation-notice px-4 lg:px-6 py-2 text-xs" role="note">
          <strong>UI-only access preview</strong>
          <span> This role selector filters screens for demonstration; it does not authenticate users or secure the local API.</span>
          {rbacError && <span className="feef-rbac-warning"> Permission matrix unavailable: {rbacError}</span>}
        </div>

        {/* Favorites & Recent Quick-Access Bar */}
        <div className="feef-favorites-bar bg-slate-100/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 px-3 lg:px-6 py-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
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
                  className={`px-2 py-0.5 rounded border text-left transition-colors ${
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
            <div className="hidden md:flex min-w-0 flex-wrap items-center gap-1.5 md:pl-3 md:border-l border-slate-200 dark:border-slate-800">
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
                      className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-400 text-left"
                    >
                      {meta.label}
                    </button>
                  );
                })}
            </div>
          )}
        </div>

        {/* Main Viewport */}
        <main id="main-content" tabIndex={-1} className="feef-main-content flex-1 p-4 lg:p-6 max-w-[1680px] w-full mx-auto focus:outline-none">
          {permissionNotice && (
            <FeedbackBanner
              tone="warning"
              className="mb-4"
              title="Module not available in this role preview"
              message={permissionNotice}
              onDismiss={() => setPermissionNotice(null)}
            />
          )}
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
            <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading workspace data" className="space-y-4">
              <div className="h-8 w-72 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
            </div>
          ) : !accessibleModuleIds.has(activeNav) ? (
            <section className="feef-permission-state" aria-labelledby="access-state-title" role="status">
              <ShieldCheck className="w-6 h-6 text-slate-500 dark:text-slate-400 mb-3" aria-hidden="true" />
              <h1 id="access-state-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                No modules assigned to this preview
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                Choose another preview role or ask the workspace owner to grant module access in Settings.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-3">
                This is UI-only role simulation, not an authenticated access control.
              </p>
            </section>
          ) : (
            <Suspense
              fallback={
                <div role="status" aria-live="polite" aria-busy="true" className="space-y-3">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Memuat modul...</p>
                  <div className="h-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
                </div>
              }
            >
            <>
              <ModuleFlowCard moduleId={activeNav} />
              {/* Business Command Center */}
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
                  availableModules={accessibleModuleIds}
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
                <BusinessArchitectureView
                  data={modelData}
                  darkMode={darkMode}
                  onNavigate={navigateTo}
                  availableModules={accessibleModuleIds}
                  activeRole={activeRole}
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
              {activeNav === 'system_info' && <SystemInformationView />}
              {activeNav === 'approvals' && <ApprovalCenterView onChanged={fetchAll} />}
              {activeNav === 'admin' && (
                <AdministrationView
                  darkMode={darkMode}
                  onChanged={fetchAll}
                  onPermissionMatrixChanged={refreshRbac}
                />
              )}
              {activeNav === 'synthetic' && (
                <SyntheticDataCenterView
                  syntheticSummary={ctx.syntheticSummary}
                  darkMode={darkMode}
                  onChanged={fetchAll}
                />
              )}
              {activeNav === 'reports' && <ReportsDocumentsView data={modelData} />}
            </>
            </Suspense>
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
