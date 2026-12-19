export type NavModuleId =
  | 'executive'
  | 'assumptions'
  | 'industry_sim'
  | 'logicflow'
  | 'strategy'
  | 'feasibility'
  | 'commercial'
  | 'product_menu'
  | 'menu_engineering'
  | 'crm'
  | 'promotions'
  | 'sales_channels'
  | 'tx_control'
  | 'operations'
  | 'pos'
  | 'pos_orders'
  | 'pos_payments'
  | 'kds'
  | 'production_plan'
  | 'food_qa'
  | 'inventory'
  | 'warehouse'
  | 'distribution'
  | 'maintenance'
  | 'waste_yield'
  | 'expansion_ops'
  | 'procurement'
  | 'recipe_bom'
  | 'costengine'
  | 'budget'
  | 'expenses'
  | 'food_cost'
  | 'fraud_risk'
  | 'workforce'
  | 'accounting'
  | 'finance'
  | 'treasury'
  | 'statements'
  | 'capital'
  | 'tax'
  | 'valuation'
  | 'expansion'
  | 'risk'
  | 'bi'
  | 'bi_control'
  | 'bi_forecast'
  | 'procure_intel'
  | 'recipe_intel'
  | 'customer_intel'
  | 'workforce_intel'
  | 'ai_copilot'
  | 'module_health'
  | 'system_info'
  | 'approvals'
  | 'reports'
  | 'synthetic'
  | 'admin'
  | 'p1_command'
  | 'p1_production'
  | 'p1_workforce'
  | 'p1_waste'
  | 'p1_food_cost'
  | 'p1_budget_expense'
  | 'p1_benchmarking'
  | 'p1_forecasting'
  | 'p1_health'
  | 'p2_command'
  | 'p2_customer'
  | 'p2_pricing'
  | 'p2_location'
  | 'p2_fraud'
  | 'p2_maintenance'
  | 'p2_sustainability'
  | 'p2_market'
  | 'p2_simulation'
  | 'p2_copilot'
  | 'p2_governance';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'OWNER'
  | 'CEO'
  | 'COO'
  | 'CFO'
  | 'MANAGEMENT'
  | 'FINANCE'
  | 'OPERATIONS_DIRECTOR'
  | 'OPERATIONS_MANAGER'
  | 'REGIONAL_MANAGER'
  | 'OUTLET_MANAGER'
  | 'PRODUCTION_SUPERVISOR'
  | 'KITCHEN_SUPERVISOR'
  | 'HR_MANAGER'
  | 'WORKFORCE_PLANNER'
  | 'INVENTORY_MANAGER'
  | 'FINANCE_MANAGER'
  | 'COST_CONTROLLER'
  | 'PROCUREMENT_MANAGER'
  | 'PROCUREMENT_OFFICER'
  | 'WAREHOUSE_STAFF'
  | 'CASHIER'
  | 'OPERATIONAL_STAFF'
  | 'BUSINESS_ANALYST'
  | 'AUDITOR'
  | 'ANALYST';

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

export type PosOrderChannel = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'DRIVE_THRU' | 'QR_ORDER' | 'THIRD_PARTY';
export type PosOrderStatus = 'CREATED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'HOLD';
export type PosPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'PENDING_OFFLINE_SYNC';

export interface PosModuleSettings {
  id: number;
  tax_code: string;
  tax_rate_pct: number;
  service_charge_pct: number;
  max_cashier_discount_pct: number;
  max_cashier_discount_idr: number;
  max_cashier_refund_idr: number;
  price_override_roles: string;
  allow_partial_payment_channels: string;
  allow_offline_cash: number;
  allow_offline_noncash: number;
  loyalty_earn_per_10k: number;
  loyalty_point_value_idr: number;
}

export interface PosProductVariant {
  id: number;
  product_id: number;
  variant_name: string;
  sku_suffix: string;
  price_delta_idr: number;
  bom_multiplier: number;
}

export interface PosProductModifier {
  id: number;
  product_id: number | null;
  group_name: string;
  modifier_name: string;
  price_delta_idr: number;
  ingredient_id: number | null;
  ingredient_qty: number;
  is_required: number;
}

export interface PosProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  selling_price_idr: number;
  packaging_cost_idr: number;
  barcode: string;
  image_key: string;
  is_combo: number;
  combo_items_json: string;
  available_servings: number;
  variants: PosProductVariant[];
  modifiers: PosProductModifier[];
}

export interface PosPaymentMethod {
  id: number;
  code: string;
  name: string;
  category: 'CASH' | 'QRIS' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'BANK_TRANSFER' | 'DIGITAL_WALLET';
  fee_pct: number;
  flat_fee_idr: number;
  supports_offline: number;
  requires_gateway_verification: number;
  settlement_account_code: string;
  active: number;
}

export interface PosCustomer {
  id: number;
  customer_code: string;
  name: string;
  phone: string;
  email: string;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'CORPORATE';
  loyalty_points: number;
  total_spend_idr: number;
  visits_count: number;
}

export interface PosPromotion {
  id: number;
  name: string;
  channel_code: string;
  discount_pct: number;
  incremental_tx_lift_pct: number;
  promo_cost_monthly_idr: number;
  promo_code: string;
  min_spend_idr: number;
  active: number;
}

export interface PosSession {
  id: number;
  session_code: string;
  outlet_id: number;
  outlet_name?: string;
  cashier_id: number | null;
  cashier_name: string;
  opened_at: string;
  closed_at: string | null;
  opening_cash_idr: number;
  expected_cash_idr: number;
  actual_cash_idr: number | null;
  cash_variance_idr: number | null;
  total_cash_sales_idr: number;
  total_noncash_sales_idr: number;
  total_cash_refunds_idr: number;
  total_orders: number;
  status: 'OPEN' | 'CLOSED' | 'RECONCILED';
  closed_by: string | null;
  closing_notes: string;
}

export interface PosCashMovement {
  id: number;
  session_id: number;
  movement_type: 'OPENING_FLOAT' | 'CASH_IN' | 'CASH_OUT' | 'SAFE_DROP' | 'REFUND_OUT';
  amount_idr: number;
  reason: string;
  actor_name: string;
  created_at: string;
}

export interface PosCatalogResponse {
  settings: PosModuleSettings;
  outlets: Outlet[];
  products: PosProduct[];
  modifiers: PosProductModifier[];
  promotions: PosPromotion[];
  paymentMethods: PosPaymentMethod[];
  customers: PosCustomer[];
  openSessions: PosSession[];
}

export interface SalesOrderSummary {
  id: number;
  order_number: string;
  idempotency_key: string | null;
  outlet_id: number;
  outlet_name: string;
  session_id: number | null;
  cashier_name: string;
  customer_id: number | null;
  customer_name: string | null;
  customer_tier: string | null;
  channel_code: PosOrderChannel;
  table_or_queue_no: string;
  order_status: PosOrderStatus;
  payment_status: PosPaymentStatus;
  fulfillment_status: string;
  subtotal_idr: number;
  item_discount_idr: number;
  order_discount_idr: number;
  total_discount_idr: number;
  net_sales_idr: number;
  service_charge_idr: number;
  tax_rate_pct: number;
  tax_idr: number;
  total_idr: number;
  paid_idr: number;
  refunded_idr: number;
  gateway_fee_idr: number;
  order_notes: string;
  promo_code_applied: string;
  is_offline_origin: number;
  journal_entry_id: number | null;
  item_count?: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface SalesOrderItemDetail {
  id: number;
  order_id: number;
  product_id: number;
  variant_id: number | null;
  sku: string;
  product_name: string;
  variant_name: string;
  qty: number;
  base_unit_price_idr: number;
  override_price_idr: number | null;
  price_override_by: string | null;
  price_override_reason: string;
  modifier_unit_total_idr: number;
  line_gross_idr: number;
  discount_idr: number;
  line_net_idr: number;
  special_instructions: string;
  is_combo: number;
  modifiers: Array<{ id: number; modifier_id: number | null; modifier_name: string; price_delta_idr: number }>;
}

export interface SalesPaymentRow {
  id: number;
  payment_ref: string;
  order_id: number;
  order_number?: string;
  channel_code?: string;
  outlet_name?: string;
  order_total_idr?: number;
  session_id: number | null;
  payment_method_code: string;
  amount_idr: number;
  tendered_idr: number;
  change_idr: number;
  gateway_fee_idr: number;
  settlement_status: 'SETTLED' | 'PENDING_VERIFICATION' | 'FAILED' | 'REVERSED';
  external_ref: string;
  failure_reason: string;
  reconciled: number;
  verified_at: string | null;
  created_at: string;
}

export interface PaymentGatewayTxRow {
  id: number;
  gateway_tx_ref: string;
  payment_id: number;
  provider_code: string;
  method_code: string;
  amount_idr: number;
  fee_idr: number;
  gateway_status: string;
  response_payload_json: string;
  created_at: string;
}

export interface SalesRefundRow {
  id: number;
  refund_number: string;
  order_id: number;
  order_number?: string;
  outlet_name?: string;
  refund_type: 'FULL' | 'PARTIAL' | 'VOID' | 'CANCELLATION';
  refund_amount_idr: number;
  net_reversal_idr: number;
  tax_reversal_idr: number;
  refund_method: string;
  reason: string;
  restock_inventory: number;
  requested_by: string;
  approved_by: string;
  reversal_journal_entry_id: number | null;
  created_at: string;
}

export interface ReceiptRecord {
  id: number;
  receipt_number: string;
  order_id: number;
  channel_format: 'THERMAL' | 'DIGITAL' | 'EMAIL' | 'WHATSAPP';
  recipient: string;
  reprint_count: number;
  receipt_payload_json: string;
  issued_by: string;
  created_at: string;
  last_printed_at: string | null;
}

export interface SalesOrderDetail extends SalesOrderSummary {
  outlet_code: string;
  outlet_city: string;
  customer_code: string | null;
  customer_points: number | null;
  items: SalesOrderItemDetail[];
  payments: SalesPaymentRow[];
  discounts: Array<{
    id: number;
    discount_scope: string;
    discount_type: string;
    promo_code: string;
    discount_value: number;
    computed_amount_idr: number;
    applied_by: string;
  }>;
  refunds: SalesRefundRow[];
  history: Array<{
    id: number;
    from_status: string | null;
    to_status: string;
    changed_by: string;
    note: string;
    created_at: string;
  }>;
  receipts: ReceiptRecord[];
}

export interface PosSyncQueueRow {
  id: number;
  idempotency_key: string;
  outlet_id: number;
  outlet_name?: string;
  local_order_ref: string;
  payload_json: string;
  sync_status: 'PENDING' | 'SYNCED' | 'CONFLICT' | 'FAILED';
  retry_count: number;
  error_message: string;
  resolved_order_id: number | null;
  created_at: string;
  last_attempt_at: string | null;
}

export interface PosAnalyticsResponse {
  kpis: {
    total_orders: number;
    completed_orders: number;
    active_orders: number;
    held_orders: number;
    void_refund_orders: number;
    gross_sales_idr: number;
    total_discounts_idr: number;
    total_refunds_idr: number;
    net_sales_before_refunds_idr: number;
    net_sales_idr: number;
    total_tax_idr: number;
    total_gateway_fees_idr: number;
    aov_idr: number;
  };
  byChannel: Array<{ channel_code: string; order_count: number; net_sales_idr: number; total_idr: number }>;
  byPaymentMethod: Array<{ payment_method_code: string; tx_count: number; settled_idr: number; fees_idr: number }>;
  topItems: Array<{ sku: string; product_name: string; total_qty: number; net_sales_idr: number }>;
}

export interface PosHealthResponse {
  module: string;
  checkedAt: string;
  overallStatus: 'HEALTHY' | 'ATTENTION' | 'DEGRADED';
  checks: Array<{
    id: string;
    name: string;
    status: 'PASS' | 'WARN' | 'FAIL';
    detail: string;
  }>;
}

export interface PosAcceptanceResponse {
  executedAt: string;
  passed: number;
  total: number;
  results: Array<{
    testId: string;
    name: string;
    status: 'PASS' | 'FAIL';
    durationMs: number;
    details: string;
  }>;
}

export interface OfflineQueuedOrderPayload {
  idempotency_key: string;
  local_order_ref: string;
  created_at: string;
  total_estimated_idr: number;
  outlet_name: string;
  order: {
    outlet_id: number;
    session_id?: number | null;
    cashier_name?: string;
    customer_id?: number | null;
    channel_code: PosOrderChannel;
    table_or_queue_no?: string;
    items: Array<{
      product_id: number;
      variant_id?: number | null;
      qty: number;
      modifier_ids?: number[];
      override_price_idr?: number | null;
      price_override_reason?: string;
      item_discount_idr?: number;
      special_instructions?: string;
    }>;
    order_discount_type?: 'NONE' | 'PERCENTAGE' | 'FIXED' | 'PROMO_CODE' | 'MEMBER' | 'BUNDLE';
    order_discount_value?: number;
    promo_code?: string;
    order_notes?: string;
  };
  payments?: Array<{
    payment_method_code: string;
    amount_idr: number;
    tendered_idr?: number;
  }>;
  complete_immediately?: boolean;
}

// ============================================================================
// MASTER PROMPT 02: FEEF KITCHEN DISPLAY & PRODUCTION MANAGEMENT TYPES
// ============================================================================
export type KdsTicketStatus = 'NEW' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'PAUSED';
export type KdsItemStatus = 'PENDING' | 'PREPARING' | 'READY' | 'UNAVAILABLE' | 'CANCELLED';

export interface KitchenStationRow {
  id: number;
  outlet_id: number;
  outlet_name: string;
  code: 'FRYING' | 'GRILLING' | 'BEVERAGE' | 'ASSEMBLY' | 'PACKING' | string;
  name: string;
  station_type: string;
  capacity_slots: number;
  target_prep_sec: number;
  display_order: number;
  image_key: string;
  active: number;
  queue_length: number;
  utilization_pct: number;
  avg_processing_sec: number;
  completed_items_today: number;
}

export interface KitchenTicketItemRow {
  id: number;
  ticket_id: number;
  order_item_id: number | null;
  product_id: number;
  sku: string;
  product_name: string;
  variant_name: string;
  qty: number;
  modifiers_text: string;
  special_instructions: string;
  station_id: number | null;
  station_code: string;
  station_name?: string;
  image_key?: string;
  item_status: KdsItemStatus;
  target_prep_sec: number;
  started_at: string | null;
  ready_at: string | null;
  assigned_staff: string;
  notes: string;
  outage_ingredient_count?: number;
}

export interface KitchenOrderTicket {
  id: number;
  ticket_number: string;
  order_id: number | null;
  outlet_id: number;
  outlet_name?: string;
  outlet_code?: string;
  order_number: string;
  channel_code: string;
  table_or_queue_no: string;
  kds_status: KdsTicketStatus;
  previous_status?: string | null;
  priority: 'NORMAL' | 'RUSH' | 'VIP';
  is_delayed: number;
  delay_flagged_by: string;
  delay_reason: string;
  target_prep_sec: number;
  elapsed_sec: number;
  is_sla_breached: boolean;
  ready_items_count: number;
  total_items_count: number;
  all_items_ready: boolean;
  accepted_at: string | null;
  started_at: string | null;
  paused_at: string | null;
  paused_total_sec: number;
  ready_at: string | null;
  completed_at: string | null;
  notes: string;
  created_at: string;
  items: KitchenTicketItemRow[];
  events?: Array<{
    id: number;
    station_code: string;
    event_type: string;
    from_status: string | null;
    to_status: string;
    actor_name: string;
    notes: string;
    created_at: string;
  }>;
}

export interface KdsOverviewResponse {
  kpis: {
    totalTickets: number;
    activeQueue: number;
    newCount: number;
    acceptedCount: number;
    preparingCount: number;
    readyCount: number;
    completedCount: number;
    cancelledCount: number;
    avgPrepSec: number;
    medianPrepSec: number;
    avgWaitSec: number;
    delayedCount: number;
    delayedRatePct: number;
    onTimeRatePct: number;
    stationUtilizationPct: number;
    ordersPerHour: number;
    lowStockCount: number;
  };
  stations: KitchenStationRow[];
  bottleneckStation: KitchenStationRow | null;
  tickets: KitchenOrderTicket[];
  prepStandards: Array<{
    id: number;
    product_id: number;
    station_id: number;
    sku: string;
    product_name: string;
    station_code: string;
    station_name: string;
    target_prep_sec: number;
    warning_threshold_sec: number;
    critical_threshold_sec: number;
    max_hold_sec: number;
  }>;
  lowStockIngredients: Array<{
    id: number;
    code: string;
    name: string;
    unit: string;
    current_stock: number;
    reorder_point: number;
    kitchen_outage: number;
    outage_reason: string;
  }>;
  recommendations: Array<{
    area: string;
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    recommendation: string;
    impact: string;
  }>;
  realtime: {
    wsAttached: boolean;
    activeClients: number;
    recentEvents: Array<{
      eventId: string;
      type: string;
      timestamp: string;
    }>;
  };
}

export interface ProductionDashboardResponse {
  summary: {
    totalOrders: number;
    completedOrders: number;
    activeOrders: number;
    totalPlanned: number;
    totalActual: number;
    totalWaste: number;
    avgYieldPct: number;
    blockedBatches: number;
    rejectedBatches: number;
  };
  orders: Array<{
    id: number;
    prod_order_number: string;
    outlet_id: number;
    outlet_name: string;
    product_id: number;
    sku: string;
    product_name: string;
    recipe_version: string;
    planned_qty: number;
    actual_output_qty: number;
    waste_qty: number;
    yield_pct: number;
    scheduled_date: string;
    status: string;
    assigned_chef: string;
    source_type: string;
    notes: string;
    created_at: string;
  }>;
  batches: Array<{
    id: number;
    batch_code: string;
    production_order_id: number;
    prod_order_number: string;
    outlet_id: number;
    outlet_name: string;
    product_id: number;
    sku: string;
    product_name: string;
    recipe_version: string;
    planned_qty: number;
    actual_qty: number;
    remaining_qty: number;
    waste_qty: number;
    yield_pct: number;
    qc_status: 'PENDING' | 'PASS' | 'HOLD' | 'REJECT';
    release_blocked: number;
    produced_at: string;
    expires_at: string;
    shelf_life_hours: number;
    created_by: string;
  }>;
  consumption: Array<{
    id: number;
    prod_order_number: string;
    batch_code: string | null;
    ingredient_code: string;
    ingredient_name: string;
    planned_qty: number;
    actual_qty: number;
    waste_qty: number;
    unit: string;
    total_cost_idr: number;
    stock_movement_id: number | null;
    created_at: string;
  }>;
  outputs: Array<{
    id: number;
    prod_order_number: string;
    batch_code: string;
    sku: string;
    product_name: string;
    output_qty: number;
    good_qty: number;
    waste_qty: number;
    total_value_idr: number;
    recorded_by: string;
    created_at: string;
  }>;
  recipes: Array<{
    id: number;
    product_id: number;
    sku: string;
    product_name: string;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    qty_per_unit: number;
    unit: string;
    yield_pct: number;
    recipe_version: string;
    standard_portion_g: number;
    effective_from: string;
    effective_to: string | null;
    current_stock: number;
  }>;
}

export interface QcDashboardResponse {
  summary: {
    totalInspections: number;
    passedCount: number;
    holdCount: number;
    rejectCount: number;
    passRatePct: number;
    outOfRangeTemps: number;
  };
  templates: Array<{
    id: number;
    template_code: string;
    name: string;
    category: string;
    items: Array<{ code: string; label: string; requirement: string }>;
  }>;
  inspections: Array<{
    id: number;
    inspection_number: string;
    outlet_name: string;
    template_name: string;
    batch_id: number | null;
    batch_code: string | null;
    product_name: string | null;
    ticket_number: string | null;
    inspector_name: string;
    measured_temp_c: number;
    holding_minutes: number;
    result: 'PASS' | 'HOLD' | 'REJECT';
    corrective_action: string;
    notes: string;
    inspected_at: string;
  }>;
  tempLogs: Array<{
    id: number;
    station_name: string | null;
    batch_code: string | null;
    item_name: string;
    target_min_c: number;
    target_max_c: number;
    recorded_temp_c: number;
    in_range: number;
    holding_minutes: number;
    max_hold_minutes: number;
    recorded_by: string;
    corrective_action: string;
    recorded_at: string;
  }>;
}

export interface WarehouseControlOverview {
  kpis: {
    totalInventoryValueIdr: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiringSoonCount: number;
    expiredCount: number;
    wasteValueIdr: number;
    annualTurnoverRatio: number;
    totalSkus: number;
    totalWarehouses: number;
  };
  valueByCategory: Array<{ category: string; label: string; value_idr: number }>;
  turnoverTrend: Array<{ month: string; ratio: number }>;
  alerts: Array<{ severity: 'CRITICAL' | 'WARNING' | 'INFO'; title: string; subtitle: string; badge: string }>;
  warehouses: Array<{
    id: number;
    code: string;
    name: string;
    warehouse_type: string;
    outlet_id: number | null;
    outlet_name: string | null;
    city: string;
    temperature_band: string;
    capacity_units: number;
    manager_name: string;
    active: number;
    total_units: number;
    total_value_idr: number;
    alert_batches: number;
  }>;
  locations: Array<{
    id: number;
    warehouse_id: number;
    warehouse_code: string;
    warehouse_name: string;
    location_code: string;
    zone_type: string;
    bin_label: string;
    temp_min_c: number;
    temp_max_c: number;
  }>;
  ingredients: Array<{
    id: number;
    code: string;
    name: string;
    unit: string;
    item_category: string;
    current_stock: number;
    reorder_point: number;
    safety_stock: number;
    unit_cost_idr: number;
    barcode: string;
    qr_code: string;
    picking_rule: string;
  }>;
  batches: Array<{
    id: number;
    batch_number: string;
    supplier_batch: string;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    is_perishable: number;
    picking_rule: string;
    warehouse_id: number;
    warehouse_code: string;
    warehouse_name: string;
    location_code: string | null;
    bin_label: string | null;
    supplier_name: string | null;
    po_number: string;
    manufacturing_date: string;
    receiving_date: string;
    expiration_date: string | null;
    initial_qty: number;
    qty_available: number;
    unit_cost_idr: number;
    batch_status: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'QUARANTINED' | 'RECALLED' | 'DEPLETED';
  }>;
  ledger: Array<{
    id: number;
    tx_code: string;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    warehouse_id: number;
    warehouse_code: string;
    warehouse_name: string;
    batch_number: string | null;
    movement_type: string;
    qty_delta: number;
    unit: string;
    unit_cost_idr: number;
    total_cost_idr: number;
    balance_after_qty: number;
    reference_doc: string;
    notes: string;
    responsible_user: string;
    actor_role: string;
    created_at: string;
  }>;
  transfers: Array<{
    id: number;
    transfer_number: string;
    from_warehouse_id: number;
    to_warehouse_id: number;
    from_code: string;
    from_name: string;
    to_code: string;
    to_name: string;
    status: string;
    requested_by: string;
    approved_by: string;
    received_by: string;
    discrepancy_notes: string;
    notes: string;
    created_at: string;
    items: Array<{
      id: number;
      ingredient_id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      requested_qty: number;
      dispatched_qty: number;
      received_qty: number;
      discrepancy_qty: number;
      unit_cost_idr: number;
    }>;
  }>;
  counts: Array<{
    id: number;
    count_number: string;
    warehouse_id: number;
    warehouse_code: string;
    warehouse_name: string;
    count_type: 'CYCLE' | 'FULL' | 'BLIND';
    is_blind: number;
    status: 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
    counted_by: string;
    approved_by: string;
    notes: string;
    created_at: string;
    items: Array<{
      id: number;
      ingredient_id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      barcode: string;
      qr_code: string;
      barcode_scanned: string;
      system_qty: number;
      counted_qty: number | null;
      variance_qty: number;
      unit_cost_idr: number;
      variance_value_idr: number;
      notes: string;
    }>;
  }>;
  wasteRecords: Array<{
    id: number;
    waste_number: string;
    warehouse_id: number;
    warehouse_code: string;
    warehouse_name: string;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    batch_number: string | null;
    reason_code: string;
    qty_wasted: number;
    unit_cost_idr: number;
    waste_cost_idr: number;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    recorded_by: string;
    approved_by: string;
    notes: string;
    recorded_at: string;
  }>;
  reorders: Array<{
    id: number;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    item_category: string;
    warehouse_id: number;
    warehouse_code: string;
    warehouse_name: string;
    supplier_name: string | null;
    avg_daily_usage: number;
    lead_time_days: number;
    safety_stock: number;
    calculated_rop: number;
    max_stock: number;
    qty_on_hand: number;
    days_of_inventory: number;
    needs_reorder: boolean;
    suggested_reorder_qty: number;
    est_order_value_idr: number;
    eta_date: string;
    urgency: 'STOCKOUT' | 'CRITICAL' | 'REORDER_NOW' | 'HEALTHY';
  }>;
  valuation: {
    config: {
      active_valuation_method: 'FIFO' | 'WEIGHTED_AVG';
      default_perishable_picking: 'FEFO' | 'FIFO';
      allow_negative_stock: number;
      expiry_alert_days: number;
      updated_by: string;
      updated_at: string;
    };
    totals: {
      weighted_avg_total_idr: number;
      fifo_total_idr: number;
      active_valuation_total_idr: number;
      policy_spread_idr: number;
      gl_account_1201_idr: number;
      gl_reconciliation_diff_idr: number;
      gl_reconciled: boolean;
    };
    lines: Array<{
      id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      item_category: string;
      picking_rule: string;
      warehouse_code: string;
      warehouse_name: string;
      qty_on_hand: number;
      avg_unit_cost_idr: number;
      weighted_avg_value_idr: number;
      fifo_value_idr: number;
      active_value_idr: number;
      method_delta_idr: number;
    }>;
  };
  varianceReport: {
    summary: {
      theoretical_cost_idr: number;
      actual_cost_idr: number;
      variance_cost_idr: number;
      variance_pct: number;
      eligible_orders_count: number;
    };
    rows: Array<{
      ingredient_id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      item_category: string;
      unit_cost_idr: number;
      theoretical_qty: number;
      sales_consumption_qty: number;
      production_consumption_qty: number;
      waste_qty: number;
      adjustment_qty: number;
      return_restock_qty: number;
      actual_usage_qty: number;
      variance_qty: number;
      variance_pct: number;
      variance_cost_idr: number;
      double_count_prevented: boolean;
    }>;
  };
  conversions: Array<{
    id: number;
    ingredient_code: string | null;
    ingredient_name: string | null;
    from_unit: string;
    to_unit: string;
    factor: number;
    notes: string;
  }>;
  auditMatrix: Array<{ feature: string; status: string; detail: string }>;
}

export interface ProcurementConfig {
  id: number;
  auto_approve_pr_below_idr: number;
  tier1_po_limit_idr: number;
  tier2_po_limit_idr: number;
  enforce_sod: number;
  qty_tolerance_pct: number;
  price_tolerance_pct: number;
  tax_tolerance_idr: number;
  ppn_rate_pct: number;
  min_quality_score_rfq: number;
  max_lead_time_slack_days: number;
  updated_by: string;
  updated_at: string;
}

export interface ProcurementSupplierRow {
  id: number;
  code: string;
  name: string;
  legal_name: string;
  category: string;
  npwp_tax_id: string;
  tax_status: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  lead_time_days: number;
  rating: number;
  payment_terms_days: number;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  bank_details_restricted: boolean;
  supplied_categories: string[];
  contract_status: string;
  is_approved_vendor: number;
  quality_compliance_score: number;
  on_time_delivery_pct: number;
  order_completeness_pct: number;
  price_competitiveness_score: number;
  complaint_count: number;
  invoice_accuracy_pct: number;
  contacts: Array<{
    id: number;
    contact_name: string;
    role_title: string;
    phone: string;
    email: string;
    is_primary: number;
  }>;
  contracts: Array<{
    id: number;
    contract_number: string;
    title: string;
    start_date: string;
    end_date: string;
    payment_terms_days: number;
    sla_max_lead_days: number;
    min_fill_rate_pct: number;
    price_lock_notes: string;
    status: string;
  }>;
  latest_scorecard: {
    composite_score: number;
    period_ym: string;
  } | null;
}

export interface ProcurementRequisitionRow {
  id: number;
  pr_number: string;
  trigger_source: 'STOCK_SHORTAGE' | 'REORDER_POINT' | 'PRODUCTION_PLAN' | 'OUTLET_REQUIREMENT' | 'MANUAL';
  outlet_id: number;
  outlet_name: string;
  warehouse_id: number | null;
  warehouse_name: string | null;
  department: string;
  required_date: string;
  priority: 'NORMAL' | 'URGENT' | 'CRITICAL';
  reason: string;
  estimated_total_idr: number;
  status: string;
  requested_by: string;
  approved_by: string;
  approved_at: string | null;
  rejection_reason: string;
  notes: string;
  created_at: string;
  items: Array<{
    id: number;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    requested_qty: number;
    unit: string;
    estimated_unit_cost_idr: number;
    estimated_total_idr: number;
  }>;
}

export interface ProcurementRfqRow {
  id: number;
  rfq_number: string;
  requisition_id: number | null;
  pr_number: string | null;
  title: string;
  outlet_id: number;
  outlet_name: string;
  required_date: string;
  max_acceptable_lead_days: number;
  min_quality_score: number;
  status: string;
  created_by: string;
  awarded_supplier_id: number | null;
  awarded_supplier_name?: string | null;
  awarded_quotation_id: number | null;
  notes: string;
  items: Array<{
    id: number;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    requested_qty: number;
    unit: string;
    target_unit_cost_idr: number;
  }>;
  quotations: Array<{
    id: number;
    quotation_number: string;
    rfq_id: number;
    supplier_id: number;
    supplier_code: string;
    supplier_name: string;
    is_approved_vendor: number;
    quotation_date: string;
    valid_until: string;
    quoted_lead_time_days: number;
    shipping_cost_idr: number;
    tax_rate_pct: number;
    payment_terms_days: number;
    quality_score_snapshot: number;
    delivery_score_snapshot: number;
    subtotal_idr: number;
    tax_idr: number;
    total_landed_idr: number;
    weighted_score: number;
    is_disqualified: number;
    disqualification_reason: string;
    status: string;
    notes: string;
    items: Array<{
      id: number;
      ingredient_id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      quoted_unit_price_idr: number;
      moq: number;
      line_total_idr: number;
      quality_grade: string;
    }>;
  }>;
}

export interface ProcurementPurchaseOrderRow {
  id: number;
  po_number: string;
  requisition_code: string;
  supplier_id: number;
  supplier_code: string;
  supplier_name: string;
  outlet_id: number;
  outlet_name: string;
  warehouse_id: number | null;
  warehouse_name: string | null;
  requested_by: string;
  approved_by: string;
  approval_status: string;
  status: string;
  fulfillment_status: string;
  fulfillment_pct: number;
  order_date: string;
  expected_delivery_date: string;
  received_date: string | null;
  payment_terms_days: number;
  subtotal_idr: number;
  tax_idr: number;
  shipping_idr: number;
  total_idr: number;
  committed_idr: number;
  revision_no: number;
  required_approval_role: string;
  invoice_number: string;
  cancellation_reason: string;
  notes: string;
  amendments: Array<{
    revision_no: number;
    changed_at: string;
    changed_by: string;
    previous_total_idr?: number;
    new_total_idr?: number;
    change_summary: string;
  }>;
  items: Array<{
    id: number;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    ordered_qty: number;
    received_accepted_qty: number;
    received_rejected_qty: number;
    unit: string;
    unit_cost_idr: number;
    standard_unit_cost_idr: number;
    line_total_idr: number;
    ppv_idr: number;
    line_status: string;
  }>;
}

export interface ProcurementGrnRow {
  id: number;
  grn_number: string;
  po_id: number;
  po_number: string;
  supplier_id: number;
  supplier_name: string;
  warehouse_id: number;
  warehouse_name: string;
  outlet_id: number;
  outlet_name: string;
  receipt_date: string;
  expected_date: string;
  is_late: number;
  days_late: number;
  delivery_note_no: string;
  inspected_by: string;
  received_by: string;
  qc_overall_result: string;
  has_discrepancy: number;
  discrepancy_notes: string;
  total_received_value_idr: number;
  journal_entry_id: number | null;
  notes: string;
  items: Array<{
    id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    ordered_qty: number;
    received_qty: number;
    accepted_qty: number;
    rejected_qty: number;
    damaged_qty: number;
    unit_cost_idr: number;
    accepted_value_idr: number;
    batch_number: string;
    inspection_result: string;
    rejection_reason: string;
  }>;
}

export interface ProcurementInvoiceRow {
  id: number;
  invoice_number: string;
  supplier_id: number;
  supplier_code: string;
  supplier_name: string;
  po_id: number;
  po_number: string;
  grn_id: number | null;
  grn_number: string | null;
  invoice_date: string;
  due_date: string;
  subtotal_idr: number;
  tax_idr: number;
  unapproved_charges_idr: number;
  total_billed_idr: number;
  matching_status: string;
  payment_status: string;
  discrepancy_summary: string;
  approved_for_payment_by: string;
  paid_at: string | null;
  payment_ref: string;
  payment_journal_id: number | null;
  created_by: string;
  matches: Array<{
    id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    po_qty: number;
    grn_accepted_qty: number;
    invoice_qty: number;
    po_unit_price_idr: number;
    invoice_unit_price_idr: number;
    qty_variance: number;
    price_variance_idr: number;
    tax_variance_idr: number;
    unapproved_charge_idr: number;
    match_result: string;
    within_tolerance: number;
  }>;
}

export interface ProcurementOverviewResponse {
  config: ProcurementConfig;
  actorRole: string;
  bankDetailsMasked: boolean;
  kpis: {
    total_purchase_value_idr: number;
    committed_po_value_idr: number;
    pending_requisitions: number;
    pending_approvals: number;
    open_pos: number;
    late_deliveries: number;
    receiving_discrepancies: number;
    invoice_mismatches: number;
    avg_supplier_score: number;
    budget_cogs_idr: number;
    budget_commitment_pct: number;
  };
  auditMatrix: Array<{
    feature: string;
    classification: string;
    existingAsset: string;
    enhancement: string;
  }>;
  suppliers: ProcurementSupplierRow[];
  requisitions: ProcurementRequisitionRow[];
  rfqs: ProcurementRfqRow[];
  purchaseOrders: ProcurementPurchaseOrderRow[];
  goodsReceipts: ProcurementGrnRow[];
  supplierInvoices: ProcurementInvoiceRow[];
  scorecards: Array<{
    id: number;
    supplier_id: number;
    supplier_code: string;
    supplier_name: string;
    period_ym: string;
    price_score: number;
    quality_score: number;
    delivery_score: number;
    completeness_score: number;
    complaint_penalty: number;
    invoice_accuracy_score: number;
    composite_score: number;
    orders_evaluated: number;
    on_time_deliveries: number;
    late_deliveries: number;
    defects_count: number;
    complaint_count: number;
    evaluated_by: string;
    evaluated_at: string;
  }>;
  approvals: Array<{
    id: number;
    doc_type: string;
    doc_number: string;
    requester: string;
    approver: string;
    approver_role: string;
    amount_idr: number;
    decision: string;
    notes: string;
    decided_at: string;
  }>;
  analytics: {
    total_ppv_idr: number;
    total_actual_spend_idr: number;
    total_standard_spend_idr: number;
    purchasing_efficiency_pct: number;
    ppv_by_item: Array<{
      ingredient_id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      standard_cost_idr: number;
      purchased_qty: number;
      actual_spend_idr: number;
      standard_spend_idr: number;
      ppv_idr: number;
    }>;
    spend_by_supplier: Array<{
      supplier_id: number;
      supplier_code: string;
      supplier_name: string;
      po_count: number;
      total_spend_idr: number;
      share_pct: number;
    }>;
    hhi_index: number;
    top_supplier_share_pct: number;
    concentration_risk_level: string;
    price_trends: Array<{
      order_date: string;
      po_number: string;
      ingredient_code: string;
      ingredient_name: string;
      unit_cost_idr: number;
      standard_unit_cost_idr: number;
      supplier_name: string;
    }>;
  };
}

export type FinanceStatementGranularity = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'YTD' | 'CUSTOM';

export interface FinanceCoaAccount {
  id: number;
  account_code: string;
  account_name: string;
  account_type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'COGS' | 'OPEX' | 'TAX';
  normal_balance: 'DEBIT' | 'CREDIT';
  parent_account: string | null;
  statement_mapping: string;
  is_active: number;
  description: string;
}

export interface FinanceAccountingMapping {
  id: number;
  event_code: string;
  event_name: string;
  source_module: string;
  debit_account_code: string;
  credit_account_code: string;
  secondary_debit_code: string;
  secondary_credit_code: string;
  description: string;
  is_active: number;
  updated_by: string;
}

export interface FinanceAccountingPeriod {
  id: number;
  period_ym: string;
  fiscal_year: number;
  quarter_label: string;
  start_date: string;
  end_date: string;
  status: 'OPEN' | 'CLOSING' | 'CLOSED' | 'LOCKED';
  closed_by: string;
  closed_at: string | null;
  locked_by: string;
  locked_at: string | null;
  notes: string;
}

export interface FinanceBudgetRecord {
  id: number;
  budget_code: string;
  budget_name: string;
  budget_scope: string;
  fiscal_year: number;
  period_ym: string;
  outlet_id: number | null;
  outlet_name: string | null;
  department: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'LOCKED' | 'REVISED';
  revision_no: number;
  total_budget_idr: number;
  created_by: string;
  approved_by: string;
  locked_by: string;
  totalBudgetedExpense: number;
  totalActualExpense: number;
  utilizationPct: number;
  lines: Array<{
    id: number;
    budget_id: number;
    account_code: string;
    category: string;
    period_ym: string;
    budget_amount_idr: number;
    revised_amount_idr: number;
    actual_idr: number;
    variance_idr: number;
    variance_pct: number;
    notes: string;
  }>;
}

export interface FinanceControlOverviewResponse {
  filter: {
    granularity: FinanceStatementGranularity;
    startDate: string;
    endDate: string;
    periodYm: string;
    label: string;
  };
  provenanceBreakdown: {
    actualGlJournals: number;
    budgetPlans: number;
    forecastVersions: number;
    activeScenario: ScenarioType;
    calcVersion: CalcVersion;
    syntheticGlCount: number;
  };
  kpis: {
    revenue: number;
    grossProfit: number;
    ebitda: number;
    netIncome: number;
    cashPosition: number;
    budgetUtilizationPct: number;
    workingCapitalNwc: number;
    outstandingPayables: number;
  };
  auditMatrix: Array<{
    feature: string;
    status: string;
    detail: string;
  }>;
  accounts: FinanceCoaAccount[];
  accountingMappings: FinanceAccountingMapping[];
  accountingPeriods: FinanceAccountingPeriod[];
  journals: Array<{
    id: number;
    entry_number: string;
    entry_date: string;
    period_ym: string;
    outlet_id: number | null;
    outlet_name: string | null;
    source_type: string;
    source_ref: string;
    description: string;
    total_debit: number;
    total_credit: number;
    status: 'DRAFT' | 'POSTED' | 'REVERSED';
    approval_status: string;
    approved_by: string;
    created_by: string;
    is_synthetic?: number;
  }>;
  journalLines: Array<{
    id: number;
    journal_entry_id: number;
    account_id: number;
    account_code: string;
    account_name: string;
    debit_idr: number;
    credit_idr: number;
    memo: string;
  }>;
  trialBalance: Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
    statement_mapping: string;
    period_debit: number;
    period_credit: number;
  }>;
  cumulativeTrialBalance: Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
    statement_mapping: string;
    total_debit: number;
    total_credit: number;
  }>;
  trialBalanceTotals: {
    totalDebit: number;
    totalCredit: number;
    variance: number;
    isBalanced: boolean;
  };
  financialStatements: {
    periodLabel: string;
    profitAndLoss: {
      grossSales: number;
      discountsRefunds: number;
      netRevenue: number;
      foodCogs: number;
      packagingAndCommissions: number;
      wasteLoss: number;
      totalCogs: number;
      grossProfit: number;
      grossMarginPct: number;
      laborOpex: number;
      rentOpex: number;
      utilitiesOpex: number;
      marketingHqOpex: number;
      totalOpex: number;
      ebitda: number;
      ebitdaMarginPct: number;
      depreciation: number;
      ebit: number;
      interestExpense: number;
      ebt: number;
      incomeTax: number;
      netIncome: number;
    };
    balanceSheet: {
      cashAndBank: number;
      accountsReceivable: number;
      inventory: number;
      fixedAssetsGross: number;
      accumulatedDepreciation: number;
      fixedAssetsNet: number;
      totalAssets: number;
      accountsPayable: number;
      taxPayable: number;
      termLoanDebt: number;
      totalLiabilities: number;
      paidInCapital: number;
      retainedEarningsPrior: number;
      currentEarnings: number;
      totalEquity: number;
      bsVariance: number;
      isBalanced: boolean;
    };
    cashFlow: {
      operatingNetIncome: number;
      addBackDepreciation: number;
      cfo: number;
      cfi: number;
      cff: number;
      netCashChange: number;
      endingCashBalance: number;
    };
    accountsReceivableLedger: Array<{
      ref: string;
      doc_date: string;
      counterparty: string;
      total_idr: number;
      paid_idr: number;
      open_balance_idr: number;
      payment_status: string;
    }>;
    accountsPayableLedger: Array<{
      id: number;
      invoice_number: string;
      supplier_name: string;
      invoice_date: string;
      due_date: string;
      total_billed_idr: number;
      matching_status: string;
      payment_status: string;
      days_overdue: number;
    }>;
    equityChanges: Array<{
      id: number;
      shareholder_name: string;
      investor_type: string;
      ownership_pct: number;
      paid_in_capital_idr: number;
      dividend_policy_pct: number;
      entry_date: string;
    }>;
  };
  budgets: FinanceBudgetRecord[];
  budgetApprovals: Array<{
    id: number;
    budget_id: number;
    revision_no: number;
    action: string;
    actor_name: string;
    actor_role: string;
    notes: string;
    acted_at: string;
  }>;
  rollingForecast: {
    horizonSummary: Array<{
      horizonMonths: 12 | 24 | 36;
      revenue: number;
      cogs: number;
      labor: number;
      opex: number;
      ebitda: number;
      capex: number;
      cfo: number;
      endingCash: number;
    }>;
    versions: Array<{
      id: number;
      version_code: string;
      version_name: string;
      horizon_months: number;
      scenario_type: string;
      calc_version: string;
      baseline_source: string;
      summary_json: string;
      status: string;
      created_by: string;
      created_at: string;
    }>;
    monthlySeries: MonthlyStatementRow[];
    historicalActuals: Array<{
      id: number;
      period_ym: string;
      active_outlets: number;
      transactions: number;
      net_revenue_idr: number;
      food_cost_idr: number;
      labor_cost_idr: number;
      rent_cost_idr: number;
      ebitda_idr: number;
      data_source: string;
    }>;
  };
  treasury: {
    totalCashPosition: number;
    cashAccounts: Array<{
      id: number;
      account_code: string;
      account_name: string;
      account_type: string;
      bank_name: string;
      account_number: string;
      outlet_id: number | null;
      outlet_name: string | null;
      gl_account_code: string;
      opening_balance_idr: number;
      current_balance_idr: number;
    }>;
    cashTransactions: Array<{
      id: number;
      tx_ref: string;
      cash_account_id: number;
      account_code: string;
      account_name: string;
      tx_date: string;
      tx_type: string;
      category: string;
      amount_idr: number;
      counterparty: string;
      description: string;
      journal_entry_id: number | null;
      reconciled: number;
      created_by: string;
    }>;
    bankStatements: Array<{
      id: number;
      statement_ref: string;
      cash_account_id: number;
      account_code: string;
      account_name: string;
      statement_date: string;
      period_ym: string;
      description: string;
      reference_no: string;
      amount_idr: number;
      direction: 'CREDIT' | 'DEBIT';
      match_status: 'UNMATCHED' | 'MATCHED' | 'VARIANCE';
      matched_cash_tx_id: number | null;
      matched_journal_id: number | null;
    }>;
    bankReconciliations: Array<{
      id: number;
      recon_number: string;
      cash_account_id: number;
      account_code: string;
      account_name: string;
      period_ym: string;
      statement_ending_balance_idr: number;
      book_ending_balance_idr: number;
      unreconciled_diff_idr: number;
      matched_count: number;
      unmatched_count: number;
      status: string;
      reconciled_by: string;
      notes: string;
    }>;
    posCashClosings: Array<{
      session_code: string;
      outlet_name: string;
      cashier_name: string;
      opened_at: string;
      closed_at: string | null;
      opening_cash_idr: number;
      expected_cash_idr: number;
      actual_cash_idr: number | null;
      cash_variance_idr: number | null;
      status: string;
    }>;
    paymentSchedule: Array<{
      id: number;
      invoice_number: string;
      supplier_name: string;
      due_date: string;
      total_billed_idr: number;
      matching_status: string;
      payment_status: string;
      days_overdue: number;
    }>;
  };
  outletProfitability: Array<{
    outletId: number;
    code: string;
    name: string;
    city: string;
    status: string;
    dataSource: string;
    grossSales: number;
    netSales: number;
    cogs: number;
    deliveryFees: number;
    grossProfit: number;
    labor: number;
    occupancy: number;
    utilities: number;
    marketing: number;
    otherOpex: number;
    ebitda: number;
    ebitdaMarginPct: number;
    netIncome: number;
  }>;
  consolidation: {
    preElimRevenue: number;
    preElimCogs: number;
    intercompanyEliminated: number;
    consolidatedRevenue: number;
    consolidatedCogs: number;
    consolidatedEbitda: number;
    intercompanyTransactions: Array<{
      id: number;
      ic_number: string;
      period_ym: string;
      tx_date: string;
      from_outlet_name: string | null;
      to_outlet_name: string | null;
      ic_type: string;
      amount_idr: number;
      description: string;
      elimination_status: string;
    }>;
  };
  workingCapital: {
    dsoDays: number;
    dioDays: number;
    dpoDays: number;
    cashConversionCycleDays: number;
    netWorkingCapital: number;
    inventoryValuationIdr: number;
    inventoryFundingRequirementIdr: number;
    openPayablesIdr: number;
  };
  taxControl: {
    rules: Array<{
      id: number;
      tax_code: string;
      tax_name: string;
      jurisdiction: string;
      rate_pct: number;
      applicability_status: string;
      regulatory_source: string;
    }>;
    transactions: Array<{
      id: number;
      tx_code: string;
      period_ym: string;
      tax_code: string;
      tax_name: string;
      jurisdiction_scope: 'CENTRAL_DJP' | 'REGIONAL_PEMDA';
      outlet_name: string | null;
      source_ref: string;
      tax_base_idr: number;
      tax_rate_pct: number;
      tax_amount_idr: number;
      status: string;
    }>;
    records: Array<{
      id: number;
      period_ym: string;
      tax_code: string;
      tax_name: string;
      jurisdiction: string;
      rate_pct: number;
      tax_base_idr: number;
      calculated_tax_idr: number;
      paid_amount_idr: number;
      verification_status: string;
      payment_status: string;
    }>;
    calendar: Array<{
      id: number;
      period_ym: string;
      tax_code: string;
      due_day: number;
      filing_status: string;
      payment_status: string;
      notes: string;
    }>;
    fiscalReconciliations: Array<{
      id: number;
      fiscal_year: number;
      commercial_ebt_idr: number;
      positive_corrections_idr: number;
      negative_corrections_idr: number;
      taxable_income_idr: number;
      tax_regime: string;
      effective_rate_pct: number;
      calculated_cit_idr: number;
      tax_credits_idr: number;
      net_tax_payable_idr: number;
      notes: string;
    }>;
  };
  closings: Array<{
    id: number;
    period_ym: string;
    step_code: string;
    step_name: string;
    category: string;
    status: 'PENDING' | 'COMPLETED' | 'BLOCKED';
    check_detail: string;
    completed_by: string;
    completed_at: string | null;
  }>;
  auditLogs: Array<{
    id: number;
    actor_name: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    details_json: string;
    created_at: string;
  }>;
}

export interface HrHealthResponse {
  module: string;
  status: 'HEALTHY' | 'WARN' | 'ERROR';
  checkedAt: string;
  metrics: {
    activeEmployees: number;
    employeesMissingDepartment: number;
    activeLeaveShiftConflicts: number;
    payrollPeriodsCount: number;
    payslipsCount: number;
    payrollMathMismatches: number;
    complianceRulesConfigured: number;
    untestedBiometricPunches: number;
  };
}

export interface HrWorkforceOverviewResponse {
  access: {
    actorRole: string;
    canViewPayroll: boolean;
    canUnmaskPii: boolean;
    canManageStaff: boolean;
  };
  kpis: {
    activeEmployees: number;
    attendanceRatePct: number;
    lateArrivals: number;
    absenceRatePct: number;
    monthlyLaborCostIdr: number;
    overtimeHours: number;
    overtimeCostIdr: number;
    overtimeRatioPct: number;
    salesPerLaborHourIdr: number;
    ordersPerEmployee: number;
    laborCostPct: number;
    scheduleAdherencePct: number;
    laborUtilizationPct: number;
    staffingShortages: number;
  };
  outlets: Outlet[];
  departments: Array<{
    id: number;
    dept_code: string;
    dept_name: string;
    category: string;
    regional_zone: string;
    budget_headcount: number;
    head_name: string | null;
    active_count: number;
    description: string;
  }>;
  positions: Array<{
    id: number;
    position_code: string;
    title: string;
    dept_name: string | null;
    grade_level: string;
    min_salary_idr: number;
    max_salary_idr: number;
    default_employer_load_pct: number;
    is_managerial: number;
    kpi_template_json: string;
  }>;
  employees: Array<{
    id: number;
    code: string;
    name: string;
    role_title: string;
    outlet_id: number;
    outlet_name: string;
    outlet_code: string;
    dept_name: string | null;
    position_title: string | null;
    manager_name: string | null;
    employment_type: string;
    start_date: string;
    brand_name: string;
    ptkp_status: string;
    base_salary_idr: number | null;
    employer_load_pct: number;
    status: string;
    nik_display: string;
    bank_account_display: string;
    emergency_contact_name: string;
    emergency_contact_phone: string;
    work_email: string;
  }>;
  contracts: Array<{
    id: number;
    contract_number: string;
    employee_id: number;
    employee_name: string;
    employee_code: string;
    contract_type: string;
    start_date: string;
    end_date: string | null;
    base_salary_idr: number;
    fixed_allowance_idr: number;
    work_hours_per_week: number;
    status: string;
  }>;
  assignments: Array<{
    id: number;
    employee_id: number;
    employee_name: string;
    outlet_name: string;
    from_outlet_name: string | null;
    position_title: string;
    change_type: string;
    effective_date: string;
    salary_before_idr: number;
    salary_after_idr: number;
    approved_by: string;
    reason: string;
    is_current: number;
  }>;
  devices: Array<{
    id: number;
    device_code: string;
    device_name: string;
    device_type: string;
    outlet_id: number | null;
    outlet_name: string | null;
    endpoint_url: string;
    connection_status: 'UNCONFIGURED' | 'DISCONNECTED' | 'TESTED_OK' | 'ERROR';
    last_tested_at: string | null;
    notes: string;
  }>;
  attendanceRecords: Array<{
    id: number;
    attendance_code: string;
    employee_id: number;
    employee_name: string;
    employee_code: string;
    role_title: string;
    outlet_name: string;
    attendance_date: string;
    clock_in_at: string | null;
    clock_out_at: string | null;
    scheduled_start: string;
    scheduled_end: string;
    break_minutes: number;
    worked_minutes: number;
    late_minutes: number;
    early_leave_minutes: number;
    overtime_minutes: number;
    status: string;
    source_device: string;
    notes: string;
  }>;
  attendanceCorrections: Array<{
    id: number;
    correction_code: string;
    attendance_id: number;
    employee_name: string;
    attendance_date: string;
    current_status: string;
    requested_clock_in: string;
    requested_clock_out: string;
    requested_status: string;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    requested_by: string;
    approved_by: string;
  }>;
  shiftSchedules: Array<{
    id: number;
    schedule_code: string;
    outlet_id: number;
    outlet_name: string;
    period_type: string;
    start_date: string;
    end_date: string;
    min_morning_staff: number;
    min_afternoon_staff: number;
    min_night_staff: number;
    max_weekly_hours: number;
    status: string;
  }>;
  shiftAssignments: Array<{
    id: number;
    outlet_id: number;
    outlet_name: string;
    employee_id: number;
    employee_name: string;
    role_title: string;
    shift_date: string;
    shift_type: string;
    start_time: string;
    end_time: string;
    scheduled_hours: number;
    status: string;
    compliance_warning: string;
    notes: string;
  }>;
  leaveRequests: Array<{
    id: number;
    leave_code: string;
    employee_id: number;
    employee_name: string;
    role_title: string;
    outlet_name: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    total_days: number;
    reason: string;
    status: string;
    conflict_count: number;
    requested_by: string;
    approved_by: string;
  }>;
  overtimeRecords: Array<{
    id: number;
    overtime_code: string;
    employee_id: number;
    employee_name: string;
    role_title: string;
    outlet_name: string;
    overtime_date: string;
    hours: number;
    rate_multiplier: number;
    calculated_pay_idr: number;
    reason: string;
    status: string;
    requested_by: string;
    approved_by: string;
  }>;
  complianceRules: Array<{
    id: number;
    rule_code: string;
    jurisdiction: string;
    rule_category: string;
    rule_name: string;
    config_json: string;
    version_tag: string;
  }>;
  payrollPeriods: Array<{
    id: number;
    period_ym: string;
    period_name: string;
    start_date: string;
    end_date: string;
    status: 'DRAFT' | 'CALCULATED' | 'APPROVED' | 'PAID' | 'LOCKED';
    rule_version: string;
    calculation_version: number;
    employee_count: number;
    total_gross_idr: number;
    total_employee_deductions_idr: number;
    total_employer_contributions_idr: number;
    total_pph21_idr: number;
    total_net_pay_idr: number;
    journal_entry_id: number | null;
    budget_check_json: string;
    calculated_by: string;
    approved_by: string;
    paid_by: string;
  }>;
  activePayrollPeriod: {
    id: number;
    period_ym: string;
    period_name: string;
    status: 'DRAFT' | 'CALCULATED' | 'APPROVED' | 'PAID' | 'LOCKED';
    rule_version: string;
    calculation_version: number;
    employee_count: number;
    total_gross_idr: number;
    total_employee_deductions_idr: number;
    total_employer_contributions_idr: number;
    total_pph21_idr: number;
    total_net_pay_idr: number;
    journal_entry_id: number | null;
    budget_check_json: string;
    calculated_by: string;
    approved_by: string;
    paid_by: string;
  } | null;
  payrollComponents: Array<{
    id: number;
    component_code: string;
    component_name: string;
    component_type: string;
    calc_basis: string;
    rate_or_amount: number;
    cap_idr: number;
    account_code: string;
    description: string;
  }>;
  payrollRecords: Array<{
    id: number;
    employee_id: number;
    employee_code: string;
    employee_name: string;
    role_title: string;
    ptkp_status: string;
    outlet_name: string;
    attendance_days: number;
    late_count: number;
    absent_days: number;
    overtime_hours: number;
    base_salary_idr: number;
    fixed_allowance_idr: number;
    variable_allowance_idr: number;
    overtime_pay_idr: number;
    incentive_idr: number;
    gross_pay_idr: number;
    bpjs_kes_emp_idr: number;
    bpjs_jht_emp_idr: number;
    bpjs_jp_emp_idr: number;
    attendance_deduction_idr: number;
    pph21_ter_rate_pct: number;
    pph21_idr: number;
    total_employee_deductions_idr: number;
    net_pay_idr: number;
    bpjs_kes_empr_idr: number;
    bpjs_jkk_empr_idr: number;
    bpjs_jkm_empr_idr: number;
    bpjs_jht_empr_idr: number;
    bpjs_jp_empr_idr: number;
    total_employer_contrib_idr: number;
    total_employer_cost_idr: number;
  }>;
  payslips: Array<{
    id: number;
    payslip_number: string;
    employee_id: number;
    employee_code: string;
    employee_name: string;
    role_title: string;
    period_ym: string;
    gross_pay_idr: number;
    net_pay_idr: number;
    pph21_idr: number;
    total_employer_contrib_idr: number;
    status: string;
  }>;
  trainingRecords: Array<{
    id: number;
    training_code: string;
    employee_id: number;
    employee_name: string;
    role_title: string;
    outlet_name: string;
    program_name: string;
    category: string;
    provider: string;
    training_date: string;
    expiry_date: string | null;
    hours: number;
    score: number;
    certification_no: string;
    competency_level: string;
    status: string;
  }>;
  performanceReviews: Array<{
    id: number;
    review_code: string;
    employee_id: number;
    employee_name: string;
    role_title: string;
    outlet_name: string;
    reviewer_name: string;
    review_period: string;
    kpi_score: number;
    competency_score: number;
    attendance_score: number;
    overall_rating: number;
    review_outcome: string;
    pip_required: number;
    pip_plan: string;
    promotion_recommended: number;
    notes: string;
    status: string;
  }>;
  staffingRecommendations: Array<{
    outletId: number;
    outletCode: string;
    outletName: string;
    forecastDailyTx: number;
    peakOrdersPerHour: number;
    recommendedHeadcountPerShift: number;
    activeRosterCount: number;
    avgScheduledDailyShifts: number;
    shortageCount: number;
    monthlyRevenueIdr: number;
    monthlyLaborCostIdr: number;
    laborCostPct: number;
    salesPerLaborHourIdr: number;
    ordersPerEmployee: number;
  }>;
}

export interface CrmHealthResponse {
  module: string;
  status: 'HEALTHY' | 'WARN' | 'DEGRADED';
  checkedAt: string;
  metrics: {
    totalCustomers: number;
    duplicatePhoneCount: number;
    accountBalanceMismatches: number;
    ledgerMismatches: number;
    activeSegments: number;
    openHighComplaints: number;
  };
}

export interface CrmCustomerRow {
  id: number;
  customer_code: string;
  name: string;
  phone_display: string;
  email_display: string;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'CORPORATE';
  loyalty_points: number;
  total_spend_idr: number;
  visits_count: number;
  birth_date: string;
  referral_code: string;
  acquisition_channel: string;
  acquisition_cost_idr: number;
  preferred_outlet_id: number | null;
  preferred_outlet_name: string | null;
  last_order_at: string;
  historical_contribution_idr: number;
  privacy_anonymized: number;
  active: number;
  created_at: string;
  segment_code: string | null;
  segment_name: string | null;
  rfm_r_score: number | null;
  rfm_f_score: number | null;
  rfm_m_score: number | null;
  rfm_composite: number | null;
  recency_days: number | null;
  aov_idr: number;
  estimated_future_clv_idr: number;
}

export interface CrmOverviewResponse {
  access: {
    actorRole: string;
    canUnmask: boolean;
    canManagePromos: boolean;
    canAdminister: boolean;
  };
  kpis: {
    totalCustomers: number;
    activeCustomers: number;
    repeatPurchaseRatePct: number;
    avgOrderValueIdr: number;
    retentionRatePct: number;
    churnRiskCount: number;
    churnRatePct: number;
    loyaltyPointsOutstanding: number;
    campaignConversionPct: number;
    redemptionRatePct: number;
    totalHistoricalContributionIdr: number;
    totalEstimatedClvIdr: number;
  };
  customers: CrmCustomerRow[];
  segments: Array<{
    id: number;
    segment_code: string;
    segment_name: string;
    description: string;
    recency_min: number;
    recency_max: number;
    frequency_min: number;
    frequency_max: number;
    monetary_min: number;
    monetary_max: number;
    auto_action: string;
    priority_order: number;
    active: number;
    member_count: number;
    total_monetary_idr: number;
  }>;
  membershipTiers: Array<{
    id: number;
    tier_code: string;
    tier_name: string;
    rank_order: number;
    min_annual_spend_idr: number;
    min_annual_visits: number;
    points_multiplier: number;
    birthday_bonus_points: number;
    perks_summary: string;
    active: number;
  }>;
  loyaltyTransactions: Array<{
    id: number;
    tx_code: string;
    loyalty_account_id: number;
    customer_id: number;
    customer_name: string;
    customer_code: string;
    tx_type: string;
    points_delta: number;
    balance_after: number;
    reference_type: string;
    reference_id: string;
    idempotency_key: string | null;
    expiry_date: string | null;
    reason: string;
    created_by: string;
    created_at: string;
  }>;
  rewardCatalog: Array<{
    id: number;
    reward_code: string;
    reward_name: string;
    category: string;
    points_required: number;
    monetary_value_idr: number;
    min_tier_code: string;
    product_id: number | null;
    product_name: string | null;
    stock_remaining: number;
    valid_days: number;
    active: number;
    description: string;
  }>;
  rewardRedemptions: Array<{
    id: number;
    redemption_code: string;
    customer_id: number;
    customer_name: string;
    reward_id: number;
    reward_name: string;
    voucher_code: string;
    points_spent: number;
    status: string;
    expires_at: string;
    created_at: string;
  }>;
  promotionCampaigns: Array<{
    id: number;
    promo_code: string;
    campaign_name: string;
    promo_type: 'PERCENTAGE' | 'FIXED' | 'BOGO' | 'COMBO' | 'BUNDLE';
    discount_value: number;
    max_discount_idr: number;
    min_purchase_idr: number;
    outlet_id: number | null;
    outlet_name: string | null;
    channel_code: string;
    member_only: number;
    allowed_tiers_json: string;
    product_ids_json: string;
    stackable: number;
    stack_priority: number;
    usage_limit_total: number;
    usage_limit_per_customer: number;
    used_count: number;
    valid_from: string;
    valid_until: string;
    valid_hours_start: string;
    valid_hours_end: string;
    approval_status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
    approved_by: string;
    active: number;
    created_by: string;
  }>;
  vouchers: Array<{
    id: number;
    voucher_code: string;
    campaign_id: number | null;
    customer_id: number | null;
    customer_name: string | null;
    customer_code: string | null;
    voucher_type: string;
    discount_type: string;
    discount_value: number;
    min_purchase_idr: number;
    max_uses: number;
    uses_count: number;
    expires_at: string;
    status: string;
    issued_by: string;
    created_at: string;
  }>;
  feedback: Array<{
    id: number;
    feedback_code: string;
    customer_id: number | null;
    customer_name: string | null;
    order_id: number | null;
    outlet_id: number;
    outlet_name: string;
    rating: number;
    channel: string;
    category: string;
    comment: string;
    sentiment_label: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
    created_at: string;
  }>;
  complaints: Array<{
    id: number;
    complaint_code: string;
    customer_id: number | null;
    customer_name: string | null;
    order_id: number | null;
    outlet_id: number;
    outlet_name: string;
    category: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    subject: string;
    description: string;
    status: 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
    assigned_to: string;
    escalation_level: number;
    service_recovery_type: string;
    recovery_voucher_id: number | null;
    recovery_voucher_code: string | null;
    refund_request_idr: number;
    sla_target_minutes: number;
    response_minutes: number | null;
    resolution_notes: string;
    created_at: string;
    resolved_at: string | null;
  }>;
  commProviders: Array<{
    id: number;
    provider_code: string;
    provider_name: string;
    channel: 'WHATSAPP' | 'EMAIL' | 'SMS';
    endpoint_url: string;
    connection_status: 'UNCONFIGURED' | 'DISCONNECTED' | 'TESTED_OK' | 'ERROR';
    last_tested_at: string | null;
    notes: string;
  }>;
  marketingEvents: Array<{
    id: number;
    event_code: string;
    campaign_id: number | null;
    promo_code: string | null;
    campaign_name: string | null;
    segment_id: number | null;
    segment_name: string | null;
    channel: string;
    provider_code: string;
    audience_count: number;
    consented_count: number;
    skipped_opt_out_count: number;
    sent_count: number;
    converted_count: number;
    attributed_revenue_idr: number;
    status: string;
    dispatched_at: string | null;
    message_template: string;
    created_by: string;
  }>;
  consents: Array<{
    id: number;
    customer_id: number;
    customer_name: string;
    customer_code: string;
    channel: string;
    consent_status: 'OPT_IN' | 'OPT_OUT';
    legal_basis: string;
    source: string;
    updated_at: string;
  }>;
  outlets: Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    status: string;
  }>;
}

export interface CrmCustomer360Response {
  profile: CrmCustomerRow & { notes?: string; anonymized_at?: string | null };
  clvSummary: {
    historical_spend_idr: number;
    historical_contribution_idr: number;
    aov_idr: number;
    predicted_monthly_freq: number;
    predicted_retention_months: number;
    estimated_future_clv_idr: number;
    acquisition_cost_idr: number;
    ltv_to_cac_ratio: number;
    note: string;
  };
  segment: {
    segment_code: string;
    segment_name: string;
    auto_action: string;
    rfm_r_score: number;
    rfm_f_score: number;
    rfm_m_score: number;
    rfm_composite: number;
    recency_days: number;
  } | null;
  consents: Array<{
    id: number;
    channel: 'WHATSAPP' | 'EMAIL' | 'SMS' | 'PROMOTIONS' | 'DATA_PROCESSING';
    consent_status: 'OPT_IN' | 'OPT_OUT';
    legal_basis: string;
    updated_by: string;
    updated_at: string;
  }>;
  orders: Array<{
    id: number;
    order_number: string;
    channel_code: string;
    order_status: string;
    payment_status: string;
    total_idr: number;
    total_discount_idr: number;
    outlet_name: string;
    created_at: string;
  }>;
  favoriteProducts: Array<{
    sku: string;
    product_name: string;
    total_qty: number;
    total_spend_idr: number;
  }>;
  loyaltyTx: CrmOverviewResponse['loyaltyTransactions'];
  vouchers: CrmOverviewResponse['vouchers'];
  feedback: CrmOverviewResponse['feedback'];
  complaints: CrmOverviewResponse['complaints'];
}

export type BiDataScope = 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC' | 'SYNTHETIC_ONLY';

export interface BiMenuEngineeringItem {
  productId: number;
  sku: string;
  name: string;
  category: string;
  sellingPriceIdr: number;
  bomFoodCostIdr: number;
  packagingCostIdr: number;
  unitTotalCostIdr: number;
  contributionMarginIdr: number;
  grossMarginPct: number;
  observedUnits: number;
  observedRevenueIdr: number;
  popularityPct: number;
  popularityBasis: string;
  quadrant: 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG';
  recommendation: string;
}

export interface BiOverviewResponse {
  dataScope: BiDataScope;
  syntheticWarningBanner: string;
  executiveSummary: {
    actualTotalRevenueIdr: number;
    actualEbitdaIdr: number;
    actualEbitdaMarginPct: number;
    actualFoodCostPct: number;
    actualLaborCostPct: number;
    actualPrimeCostPct: number;
    actualOrders: number;
    actualAovIdr: number;
    sameStoreSalesGrowthPct: number;
    wasteCostIdr: number;
    ppvVarianceIdr: number;
    livePosRevenueIdr: number;
    livePosOrders: number;
    livePosDiscountsIdr: number;
    modelM1ForecastRevenueIdr: number;
    modelTotal36MRevenueIdr: number;
    modelTotal36MEbitdaIdr: number;
    openAnomaliesCount: number;
    pendingApprovalsCount: number;
  };
  historicalPeriods: Array<{
    period_ym: string;
    active_outlets: number;
    transactions: number;
    net_revenue_idr: number;
    food_cost_idr: number;
    labor_cost_idr: number;
    rent_cost_idr: number;
    ebitda_idr: number;
    data_source: string;
  }>;
  channelsIntelligence: Array<{
    code: string;
    name: string;
    observedOrders: number;
    observedNetRevenueIdr: number;
    observedSharePct: number;
    baselineMixPct: number;
    commissionPct: number;
    netTakeRatePct: number;
  }>;
  outletPerformance: Array<{
    outletId: number;
    code: string;
    name: string;
    city: string;
    status: string;
    actualPosOrders: number;
    actualPosRevenueIdr: number;
    actualPayrollCostIdr: number;
    actualWasteCostIdr: number;
    modelAnnualRevenueIdr: number;
    modelEbitdaMarginPct: number;
    modelFoodCostPct: number;
    modelLaborPct: number;
    modelPaybackMonths: number;
  }>;
  operationsIntelligence: {
    kdsTotalTickets: number;
    kdsDelayedTickets: number;
    avgKitchenPrepMin: number;
    lowStockReorderCount: number;
    payrollOvertimePayIdr: number;
    crmActiveCustomers: number;
    crmRepeatRatePct: number;
  };
  menuEngineering: {
    config: {
      popularityThresholdPct: number;
      marginBasis: 'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT';
      includeModifiers: boolean;
      popularityCutoffPct: number;
      avgMarginBenchmark: number;
      updatedBy: string;
    };
    dataBasis: string;
    items: BiMenuEngineeringItem[];
    summaryCounts: { STAR: number; PLOWHORSE: number; PUZZLE: number; DOG: number };
    comboInsights: Array<{ pair: string; coOccurrenceCount: number; note: string }>;
  };
  forecasting: {
    models: Array<{
      id: number;
      model_code: string;
      model_name: string;
      target_domain: string;
      method_type: string;
      min_sample_size: number;
      horizon_default: number;
      drift_mape_threshold_pct: number;
      is_active: number;
    }>;
    runs: Array<{
      id: number;
      run_code: string;
      model_code: string;
      model_name: string;
      target_domain: string;
      method_type: string;
      data_scope: string;
      horizon_steps: number;
      sample_size: number;
      status: string;
      mae: number | null;
      rmse: number | null;
      mape_pct: number | null;
      r2_score: number | null;
      explanation: string;
      created_at: string;
    }>;
    latestResults: Array<{
      id: number;
      run_code: string;
      target_domain: string;
      step_index: number;
      target_period: string;
      point_forecast: number;
      lower_ci: number;
      upper_ci: number;
      unit: string;
    }>;
    evaluations: Array<{
      id: number;
      model_code: string;
      model_name: string;
      target_domain: string;
      sample_count: number;
      mae: number;
      rmse: number;
      mape_pct: number;
      bias_pct: number;
      drift_status: string;
      evaluated_at: string;
    }>;
  };
  anomalies: {
    rules: Array<{
      id: number;
      rule_code: string;
      rule_name: string;
      category: string;
      severity_default: string;
      threshold_value: number;
      threshold_unit: string;
      zscore_cutoff: number;
    }>;
    events: Array<{
      id: number;
      event_code: string;
      category: string;
      severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
      outlet_id: number | null;
      outlet_name?: string | null;
      period_ref: string;
      observed_value: number;
      baseline_value: number;
      deviation_pct: number;
      zscore: number;
      correlation_vs_causation: 'CORRELATION_ONLY' | 'CONFIRMED_CAUSAL';
      factual_summary: string;
      suggested_investigation: string;
      source_tables_json: string;
      status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'DISMISSED';
      assigned_to: string;
      resolution_notes: string;
      detected_at: string;
    }>;
  };
  recommendations: Array<{
    id: number;
    rec_code: string;
    source_module: string;
    category: string;
    outlet_id: number | null;
    outlet_name?: string | null;
    title: string;
    factual_basis: string;
    calculated_impact_idr: number;
    recommended_action: string;
    risk_note: string;
    assumption_tag: string;
    target_action_type: string;
    requires_human_approval: number;
    ai_auto_executable: number;
    status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'EXECUTED_BY_HUMAN';
    decided_by: string | null;
    decided_role: string | null;
    decision_notes: string;
    created_at: string;
  }>;
  copilotGovernance: {
    queryLogs: Array<{
      id: number;
      actor_name: string;
      actor_role: string;
      question_text: string;
      data_scope: string;
      injection_flagged: number;
      pii_masked: number;
      status: string;
      model_name: string;
      latency_ms: number;
      created_at: string;
    }>;
    geminiConfigured: boolean;
  };
  dataQuality: {
    checks: Array<{
      id: number;
      check_code: string;
      check_name: string;
      source_domain: string;
      status: 'PASS' | 'WARN' | 'FAIL';
      records_checked: number;
      issue_count: number;
      detail: string;
      last_checked_at: string;
    }>;
    metricDefinitions: Array<{
      id: number;
      metric_code: string;
      metric_name: string;
      category: string;
      unit: string;
      formula_spec: string;
      source_module: string;
      data_scope_default: string;
      owner_role: string;
    }>;
  };
}

export interface BiScenarioResponse {
  engineSource: string;
  version: CalcVersion;
  scenario: ScenarioType;
  base: {
    total36MRevenue: number;
    total36MEbitda: number;
    ebitdaMarginPct: number;
    total36MNetIncome: number;
    minCashBalance: number;
    npv: number;
    irrPct: number;
    breakEvenTxMonth: number;
  };
  simulated: {
    total36MRevenue: number;
    total36MEbitda: number;
    ebitdaMarginPct: number;
    total36MNetIncome: number;
    minCashBalance: number;
    npv: number;
    irrPct: number;
    breakEvenTxMonth: number;
  };
  deltas: {
    revenueDeltaIdr: number;
    ebitdaDeltaIdr: number;
    netIncomeDeltaIdr: number;
    npvDeltaIdr: number;
    minCashDeltaIdr: number;
    breakEvenTxDelta: number;
  };
  monthlyComparison: Array<{
    periodLabel: string;
    baseRevenue: number;
    simRevenue: number;
    baseEbitda: number;
    simEbitda: number;
  }>;
}

export interface BiCopilotResponse {
  queryLogId: number;
  conversationId: number;
  dataScope: BiDataScope;
  modelName: string;
  latencyMs: number;
  rateLimitRemaining: number;
  humanApprovalRequiredForActions: boolean;
  structuredResponse: {
    executiveSummary: string;
    factualData: string[];
    calculatedResults: string[];
    potentialExplanations: string[];
    recommendations: string[];
    unverifiedAssumptions: string[];
    riskImpact: string;
    citations: string[];
    chartSuggestion?: {
      title: string;
      labels: string[];
      values: number[];
      unit: string;
    };
  };
}

export interface BiHealthResponse {
  module: string;
  status: 'HEALTHY' | 'DEGRADED';
  timestamp: string;
  metrics: {
    metricDefinitionsCount: number;
    forecastModelsCount: number;
    anomalyRulesCount: number;
    recommendationsCount: number;
    autoExecuteViolations: number;
    syntheticIsolationLeakCount: number;
    geminiConfigured: boolean;
  };
}

// ============================================================================
// MASTER PROMPT 02: FOOD COST VARIANCE & MARGIN INTELLIGENCE ENGINE
// ============================================================================
export type FoodCostScope = 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC' | 'SYNTHETIC_ONLY';

export interface FoodCostConfig {
  id: number;
  variance_alert_pct_threshold: number;
  variance_alert_idr_threshold: number;
  ppv_alert_pct_threshold: number;
  waste_alert_pct_threshold: number;
  count_diff_alert_pct_threshold: number;
  target_food_cost_pct: number;
  waste_in_actual_cogs_policy: 'SEPARATED_NO_DOUBLE_COUNT' | 'INCLUDED_IN_DISAPPEARANCE';
  auto_post_ppv_gl: number;
  auto_create_investigation: number;
  updated_by: string;
  updated_at: string;
}

export interface RecipeVersionRecord {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  category: string;
  selling_price_idr: number;
  version_code: string;
  effective_from: string;
  effective_to: string | null;
  standard_portion_g: number;
  yield_pct: number;
  standard_food_cost_idr: number;
  packaging_cost_idr: number;
  total_standard_cost_idr: number;
  approval_status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'ARCHIVED';
  change_notes: string;
  created_by: string;
  approved_by: string;
  approved_at: string | null;
  items: Array<{
    id: number;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    qty_per_unit: number;
    yield_pct: number;
    standard_unit_cost_idr: number;
    line_standard_cost_idr: number;
    notes: string;
  }>;
}

export interface FoodCostOverviewResponse {
  scope: FoodCostScope;
  periodFilter: { outletId: number | null; startDate: string; endDate: string };
  config: FoodCostConfig;
  summary: {
    net_sales_idr: number;
    theoretical_cogs_idr: number;
    actual_cogs_conservation_idr: number;
    actual_cogs_with_ppv_idr: number;
    theoretical_food_cost_pct: number;
    actual_food_cost_pct: number;
    packaging_cost_idr: number;
    packaging_cost_pct: number;
    total_variance_idr: number;
    total_variance_pct: number;
    waste_cost_idr: number;
    pending_waste_cost_idr: number;
    waste_pct_of_sales: number;
    ppv_idr: number;
    yield_variance_idr: number;
    highest_variance_outlet: {
      outlet_id: number;
      outlet_name: string;
      variance_idr: number;
      variance_pct: number;
    } | null;
    double_count_prevented: boolean;
    waterfall_reconciled: boolean;
  };
  cogsEquation: {
    opening_inventory_idr: number;
    net_purchases_idr: number;
    inbound_transfers_idr: number;
    outbound_transfers_idr: number;
    closing_inventory_idr: number;
    actual_cogs_idr: number;
    formula: string;
    waste_double_count_status: string;
  };
  varianceWaterfall: {
    theoretical_cogs_idr: number;
    price_variance_idr: number;
    usage_variance_idr: number;
    waste_cost_idr: number;
    recipe_change_variance_idr: number;
    count_diff_variance_idr: number;
    total_variance_idr: number;
    waterfall_sum_check_idr: number;
    actual_total_food_cost_idr: number;
  };
  ingredientVariances: Array<{
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    item_category: string;
    standard_unit_cost_idr: number;
    theoretical_qty: number;
    actual_qty: number;
    usage_variance_qty: number;
    waste_qty: number;
    count_diff_qty: number;
    theoretical_cost_idr: number;
    actual_cost_idr: number;
    usage_variance_idr: number;
    waste_cost_idr: number;
    count_diff_cost_idr: number;
    ppv_idr: number;
    total_variance_idr: number;
    variance_pct: number;
    affected_products: string[];
  }>;
  productProfitability: Array<{
    product_id: number;
    sku: string;
    product_name: string;
    category: string;
    active_recipe_version: string;
    units_sold: number;
    selling_price_idr: number;
    net_sales_idr: number;
    theoretical_food_cost_idr: number;
    actual_food_cost_idr: number;
    packaging_cost_idr: number;
    total_product_cost_idr: number;
    product_cost_variance_idr: number;
    recipe_version_drift_idr: number;
    food_cost_pct: number;
    packaging_cost_pct: number;
    gross_margin_idr: number;
    gross_margin_pct: number;
  }>;
  wastePareto: Array<{
    category: string;
    incidents: number;
    total_qty: number;
    total_cost_idr: number;
    approved_cost_idr: number;
    pending_cost_idr: number;
    share_pct: number;
    cumulative_pct: number;
  }>;
  wasteRecords: Array<{
    id: number;
    waste_number: string;
    warehouse_id: number;
    warehouse_name: string;
    resolved_outlet_id: number | null;
    ingredient_id: number | null;
    ingredient_code: string | null;
    ingredient_name: string | null;
    product_id: number | null;
    product_sku: string | null;
    product_name: string | null;
    waste_scope: string;
    reason_code: string;
    qty_wasted: number;
    unit: string;
    unit_cost_idr: number;
    waste_cost_idr: number;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    recorded_by: string;
    responsible_employee: string;
    approved_by: string;
    evidence_ref: string;
    waste_date: string;
    notes: string;
  }>;
  ppvDetails: Array<{
    po_item_id: number;
    po_number: string;
    grn_number: string;
    invoice_number: string;
    outlet_id: number;
    outlet_name: string;
    order_date: string;
    supplier_name: string;
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    actual_qty_purchased: number;
    standard_unit_price_idr: number;
    po_unit_price_idr: number;
    actual_invoice_unit_price_idr: number;
    ppv_idr: number;
    ppv_pct: number;
  }>;
  outletComparison: Array<{
    outlet_id: number;
    outlet_code: string;
    outlet_name: string;
    city: string;
    net_sales_idr: number;
    theoretical_cogs_idr: number;
    actual_cogs_idr: number;
    variance_idr: number;
    variance_pct: number;
    theoretical_food_cost_pct: number;
    actual_food_cost_pct: number;
    waste_cost_idr: number;
    waste_pct: number;
    ppv_idr: number;
    status: 'ON_TARGET' | 'WATCH' | 'BREACH';
  }>;
  costTrends: Array<{
    period_ym: string;
    data_source: string;
    net_sales_idr: number;
    theoretical_cogs_idr: number;
    actual_cogs_idr: number;
    variance_idr: number;
    theoretical_food_cost_pct: number;
    actual_food_cost_pct: number;
    waste_est_idr: number;
  }>;
  recipeVersions: RecipeVersionRecord[];
  investigations: Array<{
    id: number;
    alert_code: string;
    outlet_id: number | null;
    outlet_name: string | null;
    period_ym: string;
    ingredient_id: number | null;
    ingredient_code: string | null;
    ingredient_name: string | null;
    alert_type: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    theoretical_cost_idr: number;
    actual_cost_idr: number;
    variance_idr: number;
    variance_pct: number;
    affected_products_json: string;
    recipe_diff_json: string;
    movement_evidence_json: string;
    purchasing_evidence_json: string;
    waste_evidence_json: string;
    count_diff_json: string;
    ai_possible_explanations_json: string;
    status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'APPROVED' | 'DISMISSED';
    assigned_to: string;
    root_cause_category: string;
    resolution_notes: string;
    approved_by: string;
    created_at: string;
    resolved_at: string | null;
  }>;
  periodCloses: Array<{
    id: number;
    close_code: string;
    period_ym: string;
    outlet_id: number | null;
    outlet_name: string | null;
    actual_cogs_idr: number;
    theoretical_cogs_idr: number;
    total_variance_idr: number;
    price_variance_idr: number;
    usage_variance_idr: number;
    waste_cost_idr: number;
    status: string;
    journal_entry_number: string | null;
    closed_by: string;
    created_at: string;
  }>;
  countVariances: Array<{
    count_number: string;
    warehouse_name: string;
    ingredient_code: string;
    ingredient_name: string;
    system_qty: number;
    counted_qty: number;
    variance_qty: number;
    variance_value_idr: number;
    approved_at: string | null;
  }>;
  masterLookups: {
    outlets: Array<{ id: number; code: string; name: string }>;
    warehouses: Array<{ id: number; code: string; name: string; warehouse_type: string; outlet_id: number | null }>;
    ingredients: Array<{ id: number; code: string; name: string; unit: string; standard_cost_idr: number }>;
    products: Array<{ id: number; sku: string; name: string }>;
    wasteCategories: string[];
  };
}

export interface FoodCostHealthResponse {
  module: string;
  status: 'HEALTHY' | 'DEGRADED';
  recipe_versions_tracked: number;
  waste_records_actual: number;
  variance_investigations: number;
  theoretical_cogs_idr: number;
  actual_cogs_with_ppv_idr: number;
  total_variance_idr: number;
  double_count_prevented: boolean;
  waterfall_reconciled: boolean;
}

// ============================================================================
// MENU ENGINEERING & PRODUCT PROFITABILITY INTELLIGENCE (MASTER PROMPT 03)
// ============================================================================
export type MenuDataScope = 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC' | 'SYNTHETIC_ONLY';
export type MenuQuadrantType = 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG';
export type ProductLifecycleStageType = 'LAUNCH' | 'GROWTH' | 'MATURE' | 'DECLINING' | 'RETIRED';

export interface MenuEngineeringConfig {
  id: number;
  popularity_threshold_pct: number;
  margin_basis: 'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT';
  include_modifiers: number;
  cm_benchmark_method: 'WEIGHTED_AVG_CM' | 'SIMPLE_AVG_CM';
  net_price_treatment: 'NET_EX_TAX_AFTER_DISC_REFUND' | 'NET_AFTER_CHANNEL_COMM';
  default_price_elasticity: number;
  lifecycle_launch_days: number;
  lifecycle_decline_pct: number;
  include_channel_commission: number;
  updated_by: string;
  updated_at: string;
}

export interface MenuMatrixItemRow {
  product_id: number;
  sku: string;
  name: string;
  category: string;
  image_key: string;
  is_combo: boolean;
  active: boolean;
  kitchen_available: boolean;
  available_servings: number;
  catalog_price_idr: number;
  net_selling_price_idr: number;
  units_sold: number;
  gross_revenue_idr: number;
  discounts_idr: number;
  refunds_idr: number;
  modifier_revenue_idr: number;
  channel_fees_idr: number;
  net_revenue_idr: number;
  food_cost_unit_idr: number;
  packaging_cost_unit_idr: number;
  variable_cost_unit_idr: number;
  total_variable_cost_idr: number;
  contribution_margin_idr: number;
  cm_pct: number;
  total_contribution_idr: number;
  category_mix_pct: number;
  portfolio_mix_pct: number;
  popularity_index_pct: number;
  recipe_version_code: string;
  ingredient_count: number;
  quadrant: MenuQuadrantType;
  category_quadrant: MenuQuadrantType;
  lifecycle_stage: ProductLifecycleStageType;
  strategy_action: string;
  operational_constraint: string;
  popularity_basis: 'OBSERVED_POS_UNITS' | 'BASELINE_MENU_MIX';
}

export interface MenuEngineeringOverviewResponse {
  scope: MenuDataScope;
  filters: {
    outletId: number | null;
    category: string;
    channel: string;
    productId: number | null;
    startDate: string;
    endDate: string;
  };
  config: MenuEngineeringConfig;
  thresholds: {
    scopeLabel: string;
    popularityMethod: string;
    popularityCutoffPct: number;
    cmMethod: string;
    cmBenchmarkIdr: number;
    cmPctBenchmark: number;
    marginBasis: 'CONTRIBUTION_MARGIN_IDR' | 'GROSS_MARGIN_PCT';
    includeModifiers: boolean;
    includeChannelCommission: boolean;
    netPriceTreatment: string;
    taxTreatmentNote: string;
  };
  summary: {
    totalSkus: number;
    totalUnitsSold: number;
    grossRevenueIdr: number;
    discountsIdr: number;
    refundsIdr: number;
    channelFeesIdr: number;
    netRevenueIdr: number;
    variableCostIdr: number;
    totalContributionIdr: number;
    avgCmPct: number;
    weightedAvgCmIdr: number;
    quadrantCounts: { STAR: number; PLOWHORSE: number; PUZZLE: number; DOG: number };
    posReconciliation: {
      posSourceNetTotalIdr: number;
      menuEngineNetTotalIdr: number;
      diffIdr: number;
      reconciled: boolean;
    };
  };
  items: MenuMatrixItemRow[];
  categories: Array<{
    category: string;
    itemCount: number;
    unitsSold: number;
    netRevenueIdr: number;
    variableCostIdr: number;
    totalCmIdr: number;
    avgCmPct: number;
    popularityCutoffPct: number;
    cmBenchmarkIdr: number;
    cmPctBenchmark: number;
  }>;
  combinations: {
    totalOrdersAnalyzed: number;
    frequentPairs: Array<{
      pairKey: string;
      skuA: string;
      nameA: string;
      skuB: string;
      nameB: string;
      pairOrders: number;
      attachRatePct: number;
      basketSharePct: number;
      pairNetRevenueIdr: number;
      combinedUnitCostIdr: number;
      upsellOpportunity: string;
    }>;
    modifierPerformance: Array<{
      modifierName: string;
      attachCount: number;
      attachRateOfOrdersPct: number;
      revenueIdr: number;
      estCostIdr: number;
      contributionIdr: number;
      cmPct: number;
    }>;
    comboProfitability: Array<{
      productId: number;
      sku: string;
      name: string;
      componentsSummary: string;
      unbundledListPriceIdr: number;
      comboPriceIdr: number;
      bundleDiscountIdr: number;
      comboVariableCostIdr: number;
      comboCmIdr: number;
      comboCmPct: number;
    }>;
    crmCampaignLinks: Array<{
      promo_code: string;
      campaign_name: string;
      promo_type: string;
      discount_value: number;
      used_count: number;
      channel_code: string;
      approval_status: string;
    }>;
    substitutions: Array<{
      fromSku: string;
      fromName: string;
      toSku: string;
      toName: string;
      reason: string;
      cmDeltaIdr: number;
    }>;
  };
  promotionImpact: {
    posPromoBreakdown: Array<{
      promo_code: string;
      orders_count: number;
      gross_subtotal_idr: number;
      discount_given_idr: number;
      net_sales_idr: number;
      refunded_idr: number;
    }>;
    campaigns: Array<{
      id: number;
      name: string;
      promoCode: string;
      channelCode: string;
      discountPct: number;
      expectedTxLiftPct: number;
      monthlyBudgetIdr: number;
      observedOrders: number;
      observedNetSalesIdr: number;
      observedDiscountIdr: number;
      estimatedContributionAfterPromoIdr: number;
      roiPct: number;
      active: boolean;
    }>;
    crmCampaigns: Array<{
      id: number;
      promo_code: string;
      campaign_name: string;
      promo_type: string;
      discount_value: number;
      used_count: number;
      channel_code: string;
      approval_status: string;
    }>;
  };
  recommendations: Array<{
    id: number;
    rec_code: string;
    product_id: number;
    sku: string;
    product_name: string;
    category: string;
    selling_price_idr: number;
    outlet_id: number | null;
    outlet_name: string | null;
    period_ym: string;
    quadrant: MenuQuadrantType;
    rec_type: string;
    title: string;
    rationale: string;
    operational_constraints: string;
    expected_cm_delta_idr: number;
    expected_margin_lift_pct: number;
    status: 'PENDING_REVIEW' | 'APPROVED' | 'IMPLEMENTED' | 'DISMISSED';
    reviewed_by: string;
    review_notes: string;
    reviewed_at: string | null;
    created_at: string;
  }>;
  priceHistory: Array<{
    id: number;
    product_id: number;
    sku: string;
    product_name: string;
    category: string;
    effective_from: string;
    effective_to: string | null;
    selling_price_idr: number;
    channel_code: string;
    reason: string;
    changed_by: string;
  }>;
  lifecycleEvents: Array<{
    id: number;
    product_id: number;
    sku: string;
    product_name: string;
    category: string;
    lifecycle_stage: ProductLifecycleStageType;
    effective_date: string;
    notes: string;
    recorded_by: string;
  }>;
  savedSimulations: Array<{
    id: number;
    sim_code: string;
    product_id: number;
    sku: string;
    product_name: string;
    category: string;
    scenario_name: string;
    base_price_idr: number;
    sim_price_idr: number;
    base_cost_idr: number;
    sim_cost_idr: number;
    promo_discount_pct: number;
    bundle_price_idr: number;
    elasticity_used: number;
    base_units: number;
    estimated_units: number;
    break_even_units: number;
    maintain_cm_units: number;
    base_cm_idr: number;
    new_cm_idr: number;
    base_cm_pct: number;
    new_cm_pct: number;
    expected_revenue_idr: number;
    expected_total_cm_idr: number;
    assumptions_json: string;
    created_by: string;
    created_at: string;
  }>;
}

export interface MenuSimulationResult {
  product: { id: number; sku: string; name: string; category: string };
  baseline: {
    priceIdr: number;
    variableCostIdr: number;
    cmIdr: number;
    cmPct: number;
    units: number;
    revenueIdr: number;
    totalCmIdr: number;
  };
  simulated: {
    priceIdr: number;
    variableCostIdr: number;
    cmIdr: number;
    cmPct: number;
    estimatedUnits: number;
    breakEvenUnits: number;
    maintainCmUnits: number;
    expectedRevenueIdr: number;
    expectedTotalCmIdr: number;
    totalCmDeltaIdr: number;
    marginPctDelta: number;
  };
  assumptions: {
    elasticity_assumed: number;
    price_change_pct: number;
    ingredient_cost_change_pct: number;
    promo_discount_pct: number;
    allocated_fixed_cost_basis_idr: number;
    disclaimer: string;
  };
}

export interface MenuPeriodCompareResponse {
  periodA: { start: string; end: string; summary: MenuEngineeringOverviewResponse['summary'] };
  periodB: { start: string; end: string; summary: MenuEngineeringOverviewResponse['summary'] };
  items: Array<{
    product_id: number;
    sku: string;
    name: string;
    category: string;
    periodA: { units: number; netRevenueIdr: number; cmIdr: number; cmPct: number; variableCostIdr: number; quadrant: MenuQuadrantType };
    periodB: { units: number; netRevenueIdr: number; cmIdr: number; cmPct: number; variableCostIdr: number; quadrant: MenuQuadrantType };
    deltas: { unitsDelta: number; netRevenueDeltaIdr: number; cmDeltaIdr: number; cmPctDelta: number; quadrantShift: string };
  }>;
}

export interface MenuEngineeringHealthResponse {
  module: string;
  status: 'HEALTHY' | 'DEGRADED';
  totalSkusAnalyzed: number;
  quadrantCounts: { STAR: number; PLOWHORSE: number; PUZZLE: number; DOG: number };
  posReconciled: boolean;
  posReconciliationDiffIdr: number;
  popularityThresholdPct: number;
  cmBenchmarkMethod: string;
  pendingRecommendations: number;
  approvedRecommendations: number;
  savedSimulations: number;
}

export type FraudDataScope = 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC' | 'SYNTHETIC_ONLY';
export type FraudCategoryType = 'POS' | 'CASH' | 'INVENTORY' | 'ACCESS' | 'FINANCIAL';
export type FraudSeverityType = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type FraudCaseStatusType =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'EVIDENCE_COLLECTED'
  | 'RESOLVED'
  | 'ESCALATED'
  | 'FALSE_POSITIVE';

export interface FraudAlertRow {
  id: number;
  alert_code: string;
  dedup_key: string;
  rule_id: number | null;
  rule_code: string;
  category: FraudCategoryType;
  severity: FraudSeverityType;
  outlet_id: number | null;
  outlet_name: string | null;
  outlet_code: string | null;
  actor_reference_masked: string;
  actor_role: string;
  risk_score: number;
  confidence_pct: number;
  risk_factors_json: string;
  explanation_summary: string;
  historical_baseline_value: number;
  observed_value: number;
  deviation_pct: number;
  statistical_zscore: number;
  supporting_refs_json: string;
  recommended_investigation: string;
  status: FraudCaseStatusType;
  detected_at: string;
  case_id: number | null;
  case_code: string | null;
  priority: string | null;
  assigned_investigator: string | null;
  resolution_type: string | null;
  resolution_notes: string | null;
  approved_by: string | null;
  closed_at: string | null;
}

export interface FraudCaseRow {
  id: number;
  case_code: string;
  alert_id: number;
  alert_code: string;
  rule_code: string;
  category: FraudCategoryType;
  outlet_id: number | null;
  outlet_name: string | null;
  outlet_code: string | null;
  status: FraudCaseStatusType;
  severity: FraudSeverityType;
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  assigned_investigator: string;
  restricted_to_roles: string;
  resolution_type: string;
  resolution_notes: string;
  approved_by: string;
  approved_at: string | null;
  ai_summary_json: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  risk_score: number;
  confidence_pct: number;
  explanation_summary: string;
  actor_reference_masked: string;
  observed_value: number;
  historical_baseline_value: number;
  statistical_zscore: number;
  risk_factors_json: string;
  supporting_refs_json: string;
  recommended_investigation: string;
  detected_at: string;
  comment_count: number;
  evidence_count: number;
}

export interface FraudRuleRow {
  id: number;
  rule_code: string;
  rule_name: string;
  category: FraudCategoryType;
  target_role: string;
  outlet_id: number | null;
  outlet_name: string | null;
  tx_type: string;
  statistical_method: 'THRESHOLD' | 'ZSCORE' | 'DUPLICATE' | 'FREQUENCY' | 'PATTERN';
  threshold_value: number;
  threshold_unit: string;
  zscore_cutoff: number;
  baseline_window_days: number;
  base_risk_weight: number;
  severity_default: FraudSeverityType;
  description: string;
  is_active: number;
  updated_by: string;
  updated_at: string;
}

export interface FraudPolicyConfig {
  id: number;
  retention_days: number;
  duplicate_window_minutes: number;
  zscore_cutoff: number;
  critical_alert_email: string;
  notify_on_critical: number;
  notify_on_high: number;
  outlet_scoping_enforced: number;
  mask_pii_in_alerts: number;
  updated_by: string;
  updated_at: string;
}

export interface FraudLiveFeedRow {
  id: number;
  order_number: string;
  outlet_id: number;
  outlet_name: string;
  cashier_masked: string;
  channel_code: string;
  order_status: string;
  payment_status: string;
  subtotal_idr: number;
  total_discount_idr: number;
  discount_pct: number;
  total_idr: number;
  created_at: string;
  risk_flag: string | null;
  risk_score: number;
  risk_severity: string;
}

export interface FraudCaseDetailResponse {
  case: FraudCaseRow;
  comments: Array<{
    id: number;
    case_id: number;
    author_name: string;
    author_role: string;
    comment_text: string;
    is_internal_restricted: number;
    created_at: string;
  }>;
  evidence: Array<{
    id: number;
    case_id: number;
    evidence_type: string;
    source_table: string;
    source_ref_id: string;
    file_name: string;
    sanitized_metadata_json: string;
    sha256_hash: string;
    uploaded_by: string;
    created_at: string;
  }>;
  nonAccusationNotice: string;
}

export interface FraudOverviewResponse {
  access: {
    actorRole: string;
    isOutletScoped: boolean;
    assignedOutletId: number | null;
    canEditPolicy: boolean;
    canInvestigate: boolean;
  };
  nonAccusationNotice: string;
  scope: FraudDataScope;
  kpis: {
    openAlerts: number;
    criticalAlerts: number;
    totalAlerts: number;
    cashVarianceIdr: number;
    suspiciousRefundsIdr: number;
    unusualDiscountsIdr: number;
    inventoryExceptionsCount: number;
    avgInvestigationHours: number;
    falsePositiveCount: number;
    resolvedCount: number;
  };
  charts: {
    riskTrendSeries: Array<{
      date: string;
      alertCount: number;
      avgRiskScore: number;
      criticalCount: number;
    }>;
    severityDistribution: Array<{ severity: FraudSeverityType; count: number }>;
    outletRiskRanking: Array<{
      outletId: number;
      code: string;
      name: string;
      totalAlerts: number;
      openAlerts: number;
      criticalAlerts: number;
      compositeRiskIndex: number;
      maxRiskScore: number;
    }>;
    categoryHeatmap: Array<{
      outletName: string;
      category: FraudCategoryType;
      alertCount: number;
      maxScore: number;
    }>;
    investigationAging: Array<{ bucket: string; count: number }>;
    anomalyTimeline: Array<{
      alert_code: string;
      category: FraudCategoryType;
      severity: FraudSeverityType;
      risk_score: number;
      outlet_name: string;
      status: FraudCaseStatusType;
      detected_at: string;
      explanation_summary: string;
    }>;
  };
  alerts: FraudAlertRow[];
  cases: FraudCaseRow[];
  posAnalysis: {
    metrics: {
      void_cancel_count: number;
      void_cancel_idr: number;
      total_discounts_idr: number;
      high_discount_orders: number;
      unusual_discounts_idr: number;
    };
    refunds: Array<{
      id: number;
      refund_number: string;
      refund_type: string;
      refund_amount_idr: number;
      refund_method: string;
      reason: string;
      processed_by: string;
      created_at: string;
      order_number: string;
      outlet_id: number;
      outlet_name: string;
    }>;
    abnormalOrders: Array<{
      id: number;
      order_number: string;
      outlet_name: string;
      cashier_name: string;
      order_status: string;
      subtotal_idr: number;
      total_discount_idr: number;
      total_idr: number;
      promo_code_applied: string;
      created_at: string;
    }>;
  };
  cashAnalysis: {
    sessions: Array<{
      id: number;
      session_code: string;
      outlet_id: number;
      outlet_name: string;
      cashier_name: string;
      opening_cash_idr: number;
      expected_cash_idr: number;
      actual_cash_idr: number | null;
      cash_variance_idr: number | null;
      status: string;
      opened_at: string;
      closed_at: string | null;
    }>;
    checklists: Array<{
      id: number;
      outlet_id: number;
      outlet_name: string;
      check_date: string;
      shift_type: string;
      cash_expected_idr: number;
      cash_actual_idr: number;
      variance_idr: number;
      incidents_note: string;
      approved_by: string;
      status: string;
    }>;
    cashMovements: Array<{
      id: number;
      session_id: number;
      session_code: string;
      outlet_name: string;
      movement_type: string;
      amount_idr: number;
      reason: string;
      actor_name: string;
      created_at: string;
    }>;
    totalCashVarianceIdr: number;
  };
  inventoryAnalysis: {
    wasteExceptions: Array<{
      id: number;
      waste_number: string;
      outlet_id: number | null;
      outlet_name: string | null;
      reason_code: string;
      qty_wasted: number;
      unit: string;
      waste_cost_idr: number;
      status: string;
      recorded_by: string;
      waste_date: string;
      ingredient_name: string | null;
    }>;
    stockAdjustments: Array<{
      id: number;
      adjustment_number: string;
      outlet_name: string | null;
      warehouse_name: string;
      ingredient_name: string | null;
      reason_code: string;
      qty_delta: number;
      value_delta_idr: number;
      created_by: string;
      created_at: string;
    }>;
    negativeStockItems: Array<{
      id: number;
      outlet_name: string | null;
      warehouse_name: string;
      code: string;
      ingredient_name: string;
      qty_on_hand: number;
      unit_cost_idr: number;
    }>;
    varianceInvestigations: Array<{
      id: number;
      alert_code: string;
      outlet_name: string | null;
      period_ym: string;
      alert_type: string;
      severity: string;
      variance_idr: number;
      variance_pct: number;
      status: string;
      ingredient_name: string | null;
    }>;
  };
  accessAnalysis: {
    events: Array<{
      id: number;
      event_code: string;
      event_type: string;
      actor_name: string;
      actor_role: string;
      outlet_id: number | null;
      outlet_name: string | null;
      endpoint_or_target: string;
      reason: string;
      ip_or_client: string;
      created_at: string;
    }>;
    unauthorized403Count: number;
    failedLoginCount: number;
    roleChangeCount: number;
  };
  financialAnalysis: {
    invoiceAnomalies: Array<{
      id: number;
      invoice_number: string;
      supplier_name: string;
      po_number: string;
      outlet_name: string | null;
      invoice_date: string;
      total_billed_idr: number;
      matching_status: string;
      payment_status: string;
      discrepancy_summary: string;
    }>;
    journalAnomalies: Array<{
      id: number;
      entry_number: string;
      entry_date: string;
      period_ym: string;
      outlet_name: string | null;
      source_type: string;
      description: string;
      total_debit: number;
      total_credit: number;
      status: string;
      created_by: string;
    }>;
    bankRecons: Array<{
      id: number;
      recon_number: string;
      account_name: string;
      bank_name: string;
      period_ym: string;
      statement_ending_balance_idr: number;
      book_ending_balance_idr: number;
      unreconciled_diff_idr: number;
      status: string;
      reconciled_by: string;
    }>;
  };
  rules: FraudRuleRow[];
  policy: FraudPolicyConfig;
  notifications: Array<{
    id: number;
    notif_code: string;
    alert_id: number | null;
    case_id: number | null;
    severity: FraudSeverityType;
    channel: string;
    recipient_role: string;
    title: string;
    message: string;
    status: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: number;
    actor_name: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    details_json: string;
    created_at: string;
  }>;
  investigationAccessLogs: Array<{
    id: number;
    actor_name: string;
    actor_role: string;
    action: string;
    case_code: string;
    endpoint: string;
    access_granted: number;
    reason: string;
    accessed_at: string;
  }>;
  outlets: Array<{ id: number; code: string; name: string; city: string }>;
}

export interface FraudHealthResponse {
  module: string;
  status: 'HEALTHY' | 'DEGRADED';
  checkedAt: string;
  metrics: {
    activeRules: number;
    totalAlerts: number;
    openAlerts: number;
    duplicateDedupKeys: number;
    orphanAlertsWithoutCase: number;
    closedWithoutResolutionNotes: number;
  };
}

export interface FraudAcceptanceSuiteResponse {
  suite: string;
  executedAt: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  status: string;
  results: Array<{ id: string; name: string; passed: boolean; detail: string }>;
}

// ============================================================================
// MASTER PROMPT 05 — OUTLET EXPANSION & INVESTMENT INTELLIGENCE ENGINE
// ============================================================================
export type ExpansionApprovalStatus =
  | 'DRAFT'
  | 'UNDER_REVIEW'
  | 'FINANCE_APPROVED'
  | 'MANAGEMENT_APPROVED'
  | 'APPROVED'
  | 'REJECTED';

export type ExpansionCapexCategory =
  | 'RENOVATION'
  | 'EQUIPMENT'
  | 'FURNITURE'
  | 'POS_TECH'
  | 'INITIAL_INVENTORY'
  | 'PRE_OPENING'
  | 'DEPOSIT'
  | 'WORKING_CAPITAL'
  | 'CONTINGENCY';

export interface ExpansionCustomShock {
  txMult?: number;
  aovMult?: number;
  foodCostDeltaPct?: number;
  laborMult?: number;
  rentMult?: number;
  capexMult?: number;
  waccDeltaPct?: number;
  openingDelayMonths?: number;
  competitorImpactPct?: number;
}

export interface ProposedOutletRow {
  id: number;
  code: string;
  name: string;
  brand_name: string;
  address: string;
  city: string;
  district: string;
  latitude: number;
  longitude: number;
  site_area_sqm: number;
  floor_area_sqm: number;
  expected_seating_capacity: number;
  kitchen_capacity_hourly: number;
  rent_idr_monthly: number;
  rent_escalation_annual_pct: number;
  competitor_density: 'LOW' | 'MEDIUM' | 'HIGH' | 'SATURATED';
  competitor_count_1km: number;
  nearby_commercial_activities: string;
  accessibility_score: number;
  target_market: string;
  estimated_foot_traffic_daily: number;
  delivery_radius_km: number;
  delivery_coverage_pct: number;
  location_evidence: string;
  data_verification_status: 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION';
  location_source_ref: string;
  site_eval_scores_json: string;
  evalScores: Record<string, number>;
  evidenceRefs: string[];
  target_opening_month: number;
  ramp_up_months: number;
  opening_delay_months: number;
  mature_daily_tx: number;
  base_aov_idr: number;
  monthly_utilities_idr: number;
  monthly_marketing_idr: number;
  working_capital_idr: number;
  useful_life_months: number;
  is_central_kitchen_linked: number;
  approval_status: ExpansionApprovalStatus;
  approved_model_version_id: number | null;
  linked_outlet_id: number | null;
  assumptions_summary: string;
  evidence_refs_json: string;
  rejection_reason: string;
  approved_by: string;
  approved_at: string | null;
  created_by: string;
  is_synthetic: number;
  created_at: string;
  updated_at: string;
}

export interface CapexItemRow {
  id: number;
  proposed_outlet_id: number;
  category: ExpansionCapexCategory;
  item_name: string;
  qty: number;
  unit_cost_idr: number;
  total_cost_idr: number;
  useful_life_months: number;
  supplier_quote_ref: string;
  verification_status: 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION';
  notes: string;
  created_at: string;
}

export interface CapexWaterfallRow {
  category: ExpansionCapexCategory;
  label: string;
  amountIdr: number;
  sharePct: number;
}

export interface CapexSummary {
  items: CapexItemRow[];
  totalCapexIdr: number;
  fixedCapexIdr: number;
  workingCapitalAndLaunchIdr: number;
  verifiedTotalIdr: number;
  manualTotalIdr: number;
  verifiedSharePct: number;
  byCategory: Record<ExpansionCapexCategory, number>;
  waterfall: CapexWaterfallRow[];
}

export interface CannibalizationBreakdownRow {
  impactedOutletId: number;
  outletCode: string;
  outletName: string;
  city: string;
  distanceKm: number;
  crmLoyaltyMembers: number;
  overlapDeliveryPct: number;
  overlapCustomerPct: number;
  documentedMigrationRatePct: number;
  marketExpansionFactorPct: number;
  estMigratedMonthlyIdr: number;
  verificationStatus: 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION';
  methodologyNote: string;
  evidenceSource: string;
  proximityAdvisory: 'PROXIMITY_REVIEW_REQUIRED' | 'DOCUMENTED' | 'NO_OVERLAP';
}

export interface SiteFeasibilityMonthlyRow {
  monthIndex: number;
  periodLabel: string;
  isPreOpeningDelay: boolean;
  transactions: number;
  netRevenue: number;
  foodCost: number;
  packagingCost: number;
  channelFees: number;
  totalCogs: number;
  grossProfit: number;
  laborCost: number;
  rentCost: number;
  utilitiesCost: number;
  marketingCost: number;
  totalOpex: number;
  ebitda: number;
  ebitdaMarginPct: number;
  depreciation: number;
  ebit: number;
  incomeTax: number;
  netIncome: number;
  cfo: number;
  capex: number;
  fcff: number;
  cumulativeFcff: number;
  closingCash: number;
}

export interface SiteFeasibilityEvaluation {
  siteId: number;
  siteCode: string;
  siteName: string;
  scenario: ScenarioType;
  multipliers: {
    txMult: number;
    aovMult: number;
    foodCostDeltaPct: number;
    laborMult: number;
    rentMult: number;
    capexMult: number;
    waccDeltaPct: number;
  };
  openingDelayMonths: number;
  capexSummary: CapexSummary;
  discountingMethodology: {
    basis: string;
    waccPct: number;
    costOfEquityPct: number;
    afterTaxCostOfDebtPct: number;
    terminalGrowthPct: number;
    timingConvention: string;
    irrCrossCheck: {
      irrAnnualPct: number;
      npvAtIrrIdr: number;
      converged: boolean;
    };
  };
  metrics: {
    totalCapexIdr: number;
    year1RevenueIdr: number;
    year2RevenueIdr: number;
    year3RevenueIdr: number;
    total36MRevenueIdr: number;
    total36MEbitdaIdr: number;
    avgEbitdaMarginPct: number;
    year3EbitdaIdr: number;
    total36MNetIncomeIdr: number;
    pvExplicitFcffIdr: number;
    terminalValueIdr: number;
    pvTerminalValueIdr: number;
    enterpriseValueIdr: number;
    npvIdr: number;
    irrPct: number;
    roiPct: number;
    paybackMonths: number;
    paybackAchievedWithin36M: boolean;
    contributionMarginPct: number;
    contributionPerTxIdr: number;
    breakEvenTxMonth: number;
    breakEvenSalesIdr: number;
    matureMonthlyRevenueIdr: number;
    marginOfSafetyPct: number;
    cashCoverageRatio: number;
    feasibilityVerdict: 'HIGHLY_FEASIBLE' | 'FEASIBLE' | 'MARGINAL' | 'NOT_FEASIBLE';
  };
  monthlySeries: SiteFeasibilityMonthlyRow[];
  cannibalization: {
    nearestOutletKm: number;
    grossIncremental36MRevenueIdr: number;
    migratedExisting36MRevenueIdr: number;
    netIncremental36MRevenueIdr: number;
    netIncremental36MEbitdaIdr: number;
    netIncrementalNpvIdr: number;
    portfolioMinCashWithSiteIdr: number;
    portfolioBaselineMinCashIdr: number;
    perOutletBreakdown: CannibalizationBreakdownRow[];
  };
}

export interface PipelineRankingRow {
  id: number;
  code: string;
  name: string;
  city: string;
  district: string;
  approvalStatus: ExpansionApprovalStatus;
  verificationStatus: 'VERIFIED_EXTERNAL' | 'MANUAL_ASSUMPTION';
  linkedOutletId: number | null;
  targetOpeningMonth: number;
  openingDelayMonths: number;
  compositeSiteScore: number;
  totalCapexIdr: number;
  npvIdr: number;
  netIncrementalNpvIdr: number;
  irrPct: number;
  roiPct: number;
  paybackMonths: number;
  year1RevenueIdr: number;
  avgEbitdaMarginPct: number;
  nearestOutletKm: number;
  feasibilityVerdict: 'HIGHLY_FEASIBLE' | 'FEASIBLE' | 'MARGINAL' | 'NOT_FEASIBLE';
}

export interface SiteSensitivityAnalysis {
  baseNpvIdr: number;
  txScales: number[];
  capexOverruns: number[];
  txVsCapexMatrix: Array<
    Array<{
      txMult: number;
      capexMult: number;
      capexOverrunPct: number;
      npvIdr: number;
      irrPct: number;
      paybackMonths: number;
      verdict: string;
    }>
  >;
  foodDeltas: number[];
  rentScales: number[];
  foodVsRentMatrix: Array<
    Array<{
      foodCostDeltaPct: number;
      rentMult: number;
      npvIdr: number;
      irrPct: number;
      ebitdaMarginPct: number;
      verdict: string;
    }>
  >;
  tornado: Array<{
    driver: string;
    lowLabel: string;
    highLabel: string;
    lowNpvIdr: number;
    highNpvIdr: number;
    lowDeltaNpvIdr: number;
    highDeltaNpvIdr: number;
    swingNpvIdr: number;
  }>;
}

export interface ExpansionModelVersionRow {
  id: number;
  proposed_outlet_id: number;
  version_number: number;
  version_label: string;
  scenario_code: ScenarioType;
  multipliers_json: string;
  wacc_pct: number;
  terminal_growth_pct: number;
  projection_months: number;
  total_capex_idr: number;
  npv_idr: number;
  irr_pct: number;
  roi_pct: number;
  payback_months: number;
  breakeven_tx_month: number;
  breakeven_sales_idr: number;
  contribution_margin_pct: number;
  year1_revenue_idr: number;
  year3_ebitda_idr: number;
  cash_coverage_ratio: number;
  net_incremental_npv_idr: number;
  frozen_at_approval: number;
  snapshot_json: string;
  created_by: string;
  created_at: string;
}

export interface ExpansionApprovalLogRow {
  id: number;
  proposed_outlet_id: number;
  from_status: string;
  to_status: string;
  actor_name: string;
  actor_role: string;
  decision_notes: string;
  supporting_evidence_ref: string;
  frozen_version_id: number | null;
  created_at: string;
}

export interface PortfolioComparisonTier {
  label: string;
  outlets: number;
  revenue36M: number;
  ebitda36M: number;
  npv: number;
  irrPct: number;
  minCash: number;
  endingCashM36: number;
}

export interface ExpansionIntelOverviewResponse {
  scenario: ScenarioType;
  summaryKpis: {
    totalProposedSites: number;
    approvedCount: number;
    inReviewCount: number;
    draftCount: number;
    totalPipelineCapexIdr: number;
    totalPipelineNpvIdr: number;
    avgPipelineIrrPct: number;
    existingOutletsCount: number;
    baselineMinCashIdr: number;
    approvedPlanMinCashIdr: number;
  };
  sites: ProposedOutletRow[];
  existingOutlets: Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    district: string;
    address: string;
    latitude: number;
    longitude: number;
    status: string;
    opening_month: number;
    seating_capacity: number;
    kitchen_capacity_hourly: number;
    mature_daily_tx: number;
    base_aov_idr: number;
    monthly_rent_idr: number;
    initial_capex_idr: number;
    delivery_radius_km: number;
  }>;
  pipelineRankings: PipelineRankingRow[];
  selectedSiteEvaluation: SiteFeasibilityEvaluation | null;
  selectedSiteScenarioComparison: Array<{
    scenario: ScenarioType;
    totalCapexIdr: number;
    revenue36MIdr: number;
    ebitda36MIdr: number;
    ebitdaMarginPct: number;
    npvIdr: number;
    irrPct: number;
    roiPct: number;
    paybackMonths: number;
    verdict: string;
  }>;
  selectedSiteSensitivity: SiteSensitivityAnalysis | null;
  selectedSiteVersions: ExpansionModelVersionRow[];
  selectedSiteApprovalLogs: ExpansionApprovalLogRow[];
  portfolioComparison: {
    baseline: PortfolioComparisonTier;
    withApprovedPipeline: PortfolioComparisonTier;
    withFullPipeline: PortfolioComparisonTier;
  };
}

export interface ExpansionAcceptanceSuiteResponse {
  suite: string;
  passed: number;
  total: number;
  results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }>;
}

export type RecipeCostingMethod = 'STANDARD_COST' | 'WEIGHTED_AVG' | 'FIFO' | 'LATEST_PURCHASE';
export type RecipeWorkflowStage = 'DRAFT' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
export type BomComponentType = 'INGREDIENT' | 'PACKAGING' | 'SEMI_FINISHED';

export interface RecipeBomItemRow {
  id: number;
  recipe_version_id: number;
  ingredient_id: number;
  ingredient_code: string;
  ingredient_name: string;
  component_type: BomComponentType;
  base_unit: string;
  input_unit: string;
  qty_per_unit: number;
  net_qty_per_unit: number;
  prep_loss_pct: number;
  yield_pct: number;
  standard_unit_cost_idr: number;
  valuation_cost_snapshot_idr: number;
  line_standard_cost_idr: number;
  notes: string;
  allergen_info?: string;
  storage_requirement?: string;
}

export interface RecipeBomVersionRecord {
  id: number;
  product_id: number;
  sku: string;
  product_name: string;
  product_category: string;
  selling_price_idr: number;
  image_key?: string;
  recipe_code: string;
  recipe_name: string;
  version_code: string;
  effective_from: string;
  effective_to: string | null;
  variant_id: number | null;
  variant_name?: string | null;
  outlet_id: number | null;
  outlet_code?: string | null;
  outlet_name?: string | null;
  batch_size_units: number;
  expected_yield_units: number;
  serving_size_desc: string;
  prep_time_min: number;
  cook_time_min: number;
  standard_portion_g: number;
  yield_pct: number;
  standard_food_cost_idr: number;
  packaging_cost_idr: number;
  direct_variable_cost_idr: number;
  unit_food_cost_idr: number;
  unit_product_cost_idr: number;
  food_cost_pct: number;
  total_cost_pct: number;
  contribution_margin_idr: number;
  cm_pct: number;
  approval_status: string;
  workflow_stage: RecipeWorkflowStage;
  change_notes: string;
  change_reason: string;
  rejected_reason?: string;
  created_by: string;
  approved_by: string;
  approved_at: string | null;
  quality_standards: string;
  food_safety_notes: string;
  allergen_tags: string;
  prep_instructions: string[];
  is_sample_template: number;
  costing_method_used: RecipeCostingMethod;
  item_count: number;
  items: RecipeBomItemRow[];
  sub_components: Array<{
    id: number;
    sub_recipe_version_id: number;
    sub_recipe_code: string;
    sub_recipe_name: string;
    qty_per_unit: number;
    input_unit: string;
    prep_loss_pct: number;
  }>;
}

export interface IngredientMasterRow {
  id: number;
  code: string;
  name: string;
  item_category: string;
  unit: string;
  purchase_unit: string;
  consumption_unit: string;
  unit_cost_idr: number;
  standard_cost_idr: number;
  latest_purchase_price_idr: number;
  current_stock: number;
  reorder_point: number;
  safety_stock: number;
  waste_rate_pct: number;
  supplier_name?: string | null;
  supplier_code?: string | null;
  preferred_supplier_id?: number | null;
  storage_requirement: string;
  default_shelf_life_days: number;
  allergen_info: string;
  is_sample_template: number;
  notes: string;
  active_recipe_count: number;
  expiry_warning_batches: number;
  low_stock_alert: boolean;
  valuation_costs: Record<RecipeCostingMethod, number>;
}

export interface UnitConversionRow {
  id: number;
  ingredient_id: number | null;
  ingredient_code?: string | null;
  ingredient_name?: string | null;
  base_unit?: string | null;
  from_unit: string;
  to_unit: string;
  factor: number;
  conversion_scope: string;
  is_validated: number;
  notes: string;
}

export interface BomCalculationPreview {
  product_id: number;
  sku: string;
  product_name: string;
  is_sample_template: boolean;
  costing_method: RecipeCostingMethod;
  batch_size_units: number;
  expected_yield_units: number;
  packaging_source: string;
  ingredient_cost_idr: number;
  semi_finished_cost_idr: number;
  food_cost_batch_idr: number;
  packaging_cost_batch_idr: number;
  direct_variable_cost_idr: number;
  batch_recipe_cost_idr: number;
  unit_food_cost_idr: number;
  unit_packaging_cost_idr: number;
  unit_product_cost_idr: number;
  selling_price_idr: number;
  food_cost_pct: number;
  total_product_cost_pct: number;
  contribution_margin_idr: number;
  cm_pct: number;
  items: Array<{
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    component_type: BomComponentType;
    base_unit: string;
    input_unit: string;
    required_qty_input: number;
    converted_net_qty_base: number;
    conversion_factor: number;
    conversion_rule: string;
    prep_loss_pct: number;
    yield_pct: number;
    effective_qty_base: number;
    unit_cost_idr: number;
    valuation_source: string;
    extended_cost_idr: number;
    cost_share_pct: number;
    notes: string;
  }>;
  sub_components: Array<{
    sub_recipe_version_id: number;
    sub_recipe_code: string;
    sub_recipe_name: string;
    qty_per_unit: number;
    sub_unit_cost_idr: number;
    extended_cost_idr: number;
  }>;
}

export interface RecipeBomOverviewResponse {
  kpis: {
    totalRecipes: number;
    approvedActiveCount: number;
    pendingApprovalCount: number;
    draftCount: number;
    ingredientsCount: number;
    unitConversionsCount: number;
    avgFoodCostPct: number;
    avgCmPct: number;
    avgProductionYieldPct: number;
    posConsumptionLogsCount: number;
    missingRecipeProducts: number;
  };
  policy: {
    id: number;
    default_costing_method: RecipeCostingMethod;
    apply_pos_recipe_version_lock: number;
    prevent_kds_pos_double_deduct: number;
    auto_deduct_packaging_from_bom: number;
    refund_restock_policy: 'RESTOCK_IF_UNOPENED' | 'WASTE_IF_PREPARED';
    inventory_valuation_method: string;
    perishable_picking: string;
    allow_negative_stock: number;
    expiry_alert_days: number;
    updated_by: string;
    updated_at: string;
  };
  recipes: RecipeBomVersionRecord[];
  ingredients: IngredientMasterRow[];
  conversions: UnitConversionRow[];
  products: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    selling_price_idr: number;
    packaging_cost_idr: number;
    is_combo: number;
    active: number;
    is_sample_template: number;
  }>;
  variants: Array<{ id: number; product_id: number; variant_name: string; sku_suffix: string; bom_multiplier: number }>;
  outlets: Array<{ id: number; code: string; name: string }>;
  yieldAnalysis: {
    summary: {
      batchCount: number;
      completedCount: number;
      avgYieldPct: number;
      totalPlannedUnits: number;
      totalActualUnits: number;
      totalWasteUnits: number;
      overallYieldVarianceUnits: number;
    };
    batches: Array<Record<string, unknown>>;
  };
  costVariance: {
    recipes: Array<{
      recipe_version_id: number;
      recipe_code: string;
      recipe_name: string;
      sku: string;
      version_code: string;
      selling_price_idr: number;
      std_unit_cost_idr: number;
      wac_unit_cost_idr: number;
      fifo_unit_cost_idr: number;
      latest_po_unit_cost_idr: number;
      wac_variance_idr: number;
      latest_po_variance_idr: number;
      latest_po_variance_pct: number;
      pos_orders_deducted: number;
      pos_actual_cogs_idr: number;
    }>;
    glReconciliation: {
      glNetFoodCogsIdr: number;
      glInventory1201BalanceIdr: number;
      physicalBalancesValueIdr: number;
    };
  };
  posConsumptionLogs: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
}

export interface RecipeBomHealthResponse {
  status: 'HEALTHY' | 'WARNING';
  checks: {
    inventoryBalanceSyncMismatch: number;
    activeProductsMissingApprovedRecipe: number;
    duplicatePosConsumptionKeys: number;
    negativeStockIngredients: number;
  };
  checkedAt: string;
}

export interface RecipeBomAcceptanceSuiteResponse {
  runCode: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  allPassed: boolean;
  results: Array<{
    testId: string;
    name: string;
    status: 'PASS' | 'FAIL';
    durationMs: number;
    details: string;
  }>;
}












