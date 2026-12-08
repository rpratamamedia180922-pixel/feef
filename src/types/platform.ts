export type NavModuleId =
  | 'executive'
  | 'assumptions'
  | 'logicflow'
  | 'strategy'
  | 'feasibility'
  | 'commercial'
  | 'operations'
  | 'inventory'
  | 'costengine'
  | 'workforce'
  | 'accounting'
  | 'statements'
  | 'capital'
  | 'tax'
  | 'valuation'
  | 'expansion'
  | 'risk'
  | 'bi'
  | 'reports'
  | 'synthetic'
  | 'admin';

export type UserRole =
  | 'OWNER'
  | 'MANAGEMENT'
  | 'FINANCE'
  | 'OUTLET_MANAGER'
  | 'CASHIER'
  | 'OPERATIONAL_STAFF';

export type CalcVersion = 'ORIGINAL' | 'IMPROVED';
export type ScenarioType = 'BASE' | 'UPSIDE' | 'DOWNSIDE' | 'STRESS' | 'CUSTOM';

export interface Organization {
  id: number;
  name: string;
  legal_entity: string;
  business_category: string;
  restaurant_concept: string;
  currency: string;
  forecast_start_date: string;
  forecast_months: number;
  active_scenario: ScenarioType;
  calculation_version: CalcVersion;
  model_locked?: number;
  reporting_mode?: 'ACTUAL' | 'BUDGET' | 'FORECAST';
  updated_at: string;
}

export interface Outlet {
  id: number;
  code: string;
  name: string;
  city: string;
  opening_month: number;
  status: 'ACTIVE' | 'RAMPING' | 'PLANNED' | 'CLOSED';
  seating_capacity: number;
  table_turnover_rate?: number;
  kitchen_capacity_hourly: number;
  operating_days_month: number;
  operating_hours?: string;
  ramp_up_months: number;
  mature_daily_tx: number;
  base_aov_idr: number;
  monthly_rent_idr: number;
  monthly_utilities_idr: number;
  monthly_marketing_idr: number;
  monthly_maintenance_idr?: number;
  initial_capex_idr: number;
  is_central_kitchen_linked: number;
  manager_name: string;
  address?: string;
}

export interface PlatformUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  outlet_id: number | null;
}

export interface MonthlyStatementRow {
  monthIndex: number;
  periodLabel: string;
  activeOutlets: number;
  transactions: number;
  aov: number;
  grossRevenue: number;
  discounts: number;
  netRevenue: number;
  foodCost: number;
  packagingCost: number;
  channelAndPaymentFees: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPct: number;
  laborCost: number;
  rentCost: number;
  utilitiesCost: number;
  marketingCost: number;
  corporateOpex: number;
  centralKitchenOpex: number;
  totalOpex: number;
  ebitda: number;
  ebitdaMarginPct: number;
  depreciation: number;
  ebit: number;
  interestExpense: number;
  ebt: number;
  incomeTax: number;
  netIncome: number;
  ar: number;
  inventory: number;
  ap: number;
  nwc: number;
  deltaNwc: number;
  capex: number;
  debtDrawdown: number;
  debtRepayment: number;
  equityInjection: number;
  cfo: number;
  cfi: number;
  cff: number;
  netCashChange: number;
  openingCash: number;
  closingCash: number;
  fixedAssetsGross: number;
  accumulatedDepreciation: number;
  fixedAssetsNet: number;
  totalAssets: number;
  closingDebt: number;
  taxPayable: number;
  totalLiabilities: number;
  paidInCapital: number;
  retainedEarnings: number;
  totalEquity: number;
  balanceSheetCheck: number;
  fcff: number;
  fcfe: number;
}

export interface OutletScorecardRow {
  outletId: number;
  code: string;
  name: string;
  city: string;
  status: string;
  openingMonth: number;
  monthlyRevenue: number;
  monthlyTransactions: number;
  aov: number;
  foodCost: number;
  foodCostPct: number;
  laborCost: number;
  laborPct: number;
  rentCost: number;
  rentPct: number;
  storeEbitda: number;
  storeEbitdaMarginPct: number;
  cashContribution: number;
  capacityUtilizationPct: number;
  breakEvenTxMonth: number;
  breakEvenAchievementPct: number;
  paybackMonths: number;
  healthStatus?: 'HEALTHY' | 'WATCH' | 'REVIEW';
  seatingCapacity?: number;
  tableTurnover?: number;
  operatingDays?: number;
  seatingTxCapacityMonth?: number;
  kitchenMaxTxCapacityMonth?: number;
  bottleneck?: 'KITCHEN' | 'SEATING' | 'BALANCED';
  monthlyMaintenance?: number;
}

export interface ModelResponse {
  model: {
    version: CalcVersion;
    scenario: ScenarioType;
    outletFilterId: number | null;
    months: MonthlyStatementRow[];
    annualSummary: Array<{
      year: number;
      label: string;
      revenue: number;
      cogs: number;
      grossProfit: number;
      opex: number;
      ebitda: number;
      ebitdaMarginPct: number;
      netIncome: number;
      capex: number;
      fcff: number;
      endingCash: number;
    }>;
    kpis: {
      total36MRevenue: number;
      total36MEbitda: number;
      avgEbitdaMarginPct: number;
      total36MNetIncome: number;
      endingCashM36: number;
      minCashBalance: number;
      totalInitialInvestment: number;
      avgMonthlyTransactions: number;
      weightedAov: number;
      foodCostPct: number;
      laborPct: number;
      rentPct: number;
      breakEvenTxPerOutletMonth: number;
      activeOutletCount: number;
      totalModeledOutlets: number;
    };
    valuation: {
      waccPct: number;
      costOfEquityPct: number;
      afterTaxCostOfDebtPct: number;
      terminalGrowthPct: number;
      pvExplicitFcff: number;
      terminalValue: number;
      pvTerminalValue: number;
      enterpriseValue: number;
      netDebt: number;
      equityValue: number;
      npv: number;
      irrPct: number;
      roicPct: number;
      roiPct: number;
      paybackMonths: number;
      methodologyNote: string;
    };
    unitEconomics: {
      aov: number;
      foodCostPerTx: number;
      packagingPerTx: number;
      channelCostPerTx: number;
      contributionPerTx: number;
      contributionMarginPct: number;
      monthlyFixedCostPerOutlet: number;
      breakEvenTxMonth: number;
      breakEvenTxDay: number;
      breakEvenRevenueMonth: number;
      marginOfSafetyPct: number;
      cacIdr: number;
      ltvIdr: number;
      ltvCacRatio: number;
    };
    outletScorecard: OutletScorecardRow[];
    integrityChecks: Array<{
      checkName: string;
      sheetRef: string;
      expected: string;
      actual: string;
      variance: number;
      status: 'PASS' | 'FAIL' | 'WARN';
    }>;
    expansionGates: Array<{
      gateName: string;
      thresholdDesc: string;
      currentValueFormatted: string;
      status: 'PASS' | 'CONDITIONAL' | 'FAIL';
    }>;
    scorecardThresholds?: {
      healthyMargin: number;
      watchMargin: number;
      healthyBep: number;
      watchBep: number;
    };
  };
  comparison: {
    original: {
      revenue36M: number;
      ebitda36M: number;
      netIncome36M: number;
      enterpriseValue: number;
      equityValue: number;
      waccPct: number;
    };
    improved: {
      revenue36M: number;
      ebitda36M: number;
      netIncome36M: number;
      enterpriseValue: number;
      equityValue: number;
      waccPct: number;
    };
  };
  centralKitchen: {
    id: number;
    active: number;
    capex_idr: number;
    monthly_opex_idr: number;
    food_cost_savings_pct: number;
    production_capacity_units: number;
    allocation_method: string;
  };
  fixedAssets: Array<{
    id: number;
    asset_code: string;
    outlet_name: string;
    name: string;
    category: string;
    acquisition_cost_idr: number;
    useful_life_months: number;
    acquisition_date: string;
    status: string;
  }>;
  loans: Array<{
    id: number;
    loan_code: string;
    lender: string;
    principal_idr: number;
    annual_interest_rate_pct: number;
    tenor_months: number;
    start_month: number;
    status: string;
  }>;
  shareholders?: Array<{
    id: number;
    shareholder_name: string;
    investor_type: string;
    ownership_pct: number;
    paid_in_capital_idr: number;
    dividend_policy_pct: number;
    entry_date: string;
  }>;
}

export interface FormulaTraceNode {
  traceKey: string;
  formulaId: string;
  metricName: string;
  worksheetRef: string;
  expression: string;
  periodScope: string;
  originalValue: number;
  improvedValue: number;
  deltaValue: number;
  unit: string;
  inputs: Array<{ label: string; value: string; source: string }>;
  methodologyDiff: string;
  calculatedAt: string;
}

export interface FormulaTraceResponse {
  activeVersion: CalcVersion;
  scenario: ScenarioType;
  calculatedAt: string;
  traces: FormulaTraceNode[];
}

export interface ValuationSensitivityResponse {
  baseWaccPct: number;
  baseTerminalGrowthPct: number;
  waccHeaders: number[];
  gHeaders: number[];
  matrix: Array<
    Array<{
      waccPct: number;
      terminalGrowthPct: number;
      enterpriseValue: number;
      equityValue: number;
    }>
  >;
  exitMultiples: Array<{
    multiple: number;
    terminalValue: number;
    enterpriseValue: number;
    equityValue: number;
  }>;
}

export interface ManagementIntelligenceResponse {
  version: CalcVersion;
  scenario: ScenarioType;
  verdict: 'PROCEED' | 'PROCEED_WITH_CONDITIONS' | 'HOLD' | 'REASSESS' | 'REJECT';
  gatesSummary: string;
  decisionCriteria: Array<{
    criterion: string;
    target: string;
    actual: string;
    status: 'PASS' | 'WARN' | 'FAIL';
  }>;
  narrative: {
    what: string;
    why: string;
    soWhat: string;
    nowWhat: string;
  };
  reconciliations: Array<{
    id: string;
    check: string;
    status: string;
    detail: string;
  }>;
  decisions: Array<{
    id: number;
    decision_code: string;
    title: string;
    version_evaluated: string;
    scenario_evaluated: string;
    npv_idr: number;
    irr_pct: number;
    wacc_pct: number;
    payback_months: number;
    verdict: string;
    conditions_summary: string;
    decided_by: string;
    created_at: string;
  }>;
}

export interface SyntheticSummary {
  hasSyntheticData: boolean;
  totalSyntheticRows: number;
  syntheticPosRows: number;
  syntheticJournalRows: number;
  datasetCount: number;
  activeJobsCount: number;
  isEmptyDatabase: boolean;
}

export type SyntheticDomain =
  | 'ALL_MODULES'
  | 'SALES_POS'
  | 'FINANCE_ACCOUNTING'
  | 'INVENTORY_SUPPLY'
  | 'WORKFORCE_HR'
  | 'MULTIOUTLET_OPERATIONS';

export type SyntheticScenario = 'BASE' | 'BULL' | 'BEAR' | 'STRESS' | 'RECOVERY';
export type SyntheticJobStatus = 'RUNNING' | 'PAUSED' | 'CANCELLED' | 'COMPLETED' | 'FAILED';

export interface SyntheticActiveJob {
  batchId: string;
  status: SyntheticJobStatus;
  pauseRequested: boolean;
  cancelRequested: boolean;
  targetRecords: number;
  generatedRecords: number;
  currentPhase: string;
  elapsedMs: number;
  rowsPerSec: number;
  errorMessage?: string;
}

export interface SyntheticDatasetRow {
  id: number;
  batch_id: string;
  dataset_version: number;
  domain: SyntheticDomain;
  module: string;
  scenario: SyntheticScenario;
  seed: number;
  target_records: number;
  generated_records: number;
  start_date: string;
  end_date: string;
  status: SyntheticJobStatus;
  generation_ms: number;
  insertion_ms: number;
  rows_per_sec: number;
  quality_score: number | null;
  validation_json: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface SyntheticValidationCheck {
  category: 'STRUCTURAL' | 'STATISTICAL' | 'BUSINESS_LOGIC' | 'TEMPORAL' | 'RECONCILIATION';
  name: string;
  expected: string;
  actual: string;
  status: 'PASS' | 'FAIL' | 'WARN';
}

export interface SyntheticValidationReport {
  batchId: string;
  validatedAt: string;
  qualityScore: number;
  passedCount: number;
  totalChecks: number;
  stats: {
    recordCount: number;
    meanNetIdr: number;
    stdDevNetIdr: number;
    minNetIdr: number;
    maxNetIdr: number;
    skewness: number;
    paretoTop20SharePct: number;
  };
  checks: SyntheticValidationCheck[];
}

export interface AutomatedTestResult {
  testId: string;
  name: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  metric: string;
  details: string;
}

export interface SyntheticTestRunRow {
  id?: number;
  run_code?: string;
  runCode?: string;
  total_tests?: number;
  totalTests?: number;
  passed_tests?: number;
  passedTests?: number;
  failed_tests?: number;
  failedTests?: number;
  total_duration_ms?: number;
  totalDurationMs?: number;
  results_json?: string;
  results?: AutomatedTestResult[];
  created_at?: string;
}

export interface SchemaTableAudit {
  tableName: string;
  primaryKeys: string[];
  columnCount: number;
  foreignKeys: Array<{ from: string; referencesTable: string; to: string }>;
  indexes: string[];
  supportsSyntheticTag: boolean;
  totalRows: number;
  realRows: number;
  syntheticRows: number;
}

export interface SchemaAuditResponse {
  auditedAt: string;
  architecture: {
    stack: string;
    databaseEngine: string;
    totalTables: number;
    totalRows: number;
    totalRealRows: number;
    totalSyntheticRows: number;
    supportedDomains: string[];
    businessRules: string[];
  };
  tables: SchemaTableAudit[];
}

