import { db } from '../../db.ts';

export const P1_ROLES_CATALOG = [
  { role_code: 'OPERATIONS_DIRECTOR', role_name: 'Operations Director', tier: 2, description: 'Multi-region QSR operations director overseeing production, benchmarking & capacity', outlet_scoped: 0 },
  { role_code: 'PRODUCTION_SUPERVISOR', role_name: 'Production & Commissary Supervisor', tier: 4, description: 'Production planning, batch release, kitchen scheduling & yield inspection', outlet_scoped: 1 },
  { role_code: 'KITCHEN_SUPERVISOR', role_name: 'Kitchen Station Supervisor', tier: 4, description: 'Station staffing allocation, kitchen capacity, waste verification & prep tracking', outlet_scoped: 1 },
  { role_code: 'HR_MANAGER', role_name: 'Human Resources Manager', tier: 3, description: 'Workforce policy, overtime approvals, skills certification & payroll readiness', outlet_scoped: 0 },
  { role_code: 'WORKFORCE_PLANNER', role_name: 'Workforce & Roster Planner', tier: 4, description: 'Shift scheduling, AI staffing review, labor hour & utilization planning', outlet_scoped: 0 },
  { role_code: 'INVENTORY_MANAGER', role_name: 'Inventory & Replenishment Manager', tier: 3, description: 'Multi-warehouse stock control, FEFO batch safety, waste approval & replenishment', outlet_scoped: 0 },
  { role_code: 'FINANCE_MANAGER', role_name: 'Finance Manager', tier: 3, description: 'Budget governance, variance review, multi-tier expense approval & GL controls', outlet_scoped: 0 },
  { role_code: 'COST_CONTROLLER', role_name: 'Food Cost & Margin Controller', tier: 3, description: 'Recipe BOM cost audit, 5-way food cost variance decomposition & waste investigation', outlet_scoped: 0 },
  { role_code: 'PROCUREMENT_MANAGER', role_name: 'Procurement Manager', tier: 3, description: 'Vendor contract pricing, RFQ award approval & purchase commitment control', outlet_scoped: 0 },
  { role_code: 'BUSINESS_ANALYST', role_name: 'Operations & Business Analyst', tier: 4, description: 'KPI benchmarking, demand forecast validation & executive operational analytics', outlet_scoped: 0 },
] as const;

export const P1_MODULES_CATALOG = [
  { module_id: 'p1_command', hub_code: 'HUB_P1', label: 'P1.1 · Operational Excellence Command Center' },
  { module_id: 'p1_production', hub_code: 'HUB_P1', label: 'P1.2 · Advanced Production & Capacity' },
  { module_id: 'p1_workforce', hub_code: 'HUB_P1', label: 'P1.3 · Workforce Intelligence & Labor' },
  { module_id: 'p1_waste', hub_code: 'HUB_P1', label: 'P1.4 · Food Waste, Yield & Efficiency' },
  { module_id: 'p1_food_cost', hub_code: 'HUB_P1', label: 'P1.5 · Food Cost Variance Intelligence' },
  { module_id: 'p1_budget_expense', hub_code: 'HUB_P1', label: 'P1.6 · Budget & Expense Cost Control' },
  { module_id: 'p1_benchmarking', hub_code: 'HUB_P1', label: 'P1.7 · Multi-Outlet Benchmarking' },
  { module_id: 'p1_forecasting', hub_code: 'HUB_P1', label: 'P1.8 · AI Demand & Ops Forecasting' },
  { module_id: 'p1_health', hub_code: 'HUB_P1', label: 'P1.9 · P1 Health & E2E Tests' },
] as const;

export const P1_KPI_SEED = [
  {
    kpi_code: 'KPI-OPS-001',
    domain: 'BUSINESS_OPERATIONS',
    kpi_name: 'Total Net Sales',
    definition: 'Completed net POS revenue net of discounts and refunds across selected outlets and period.',
    formula_text: 'SUM(sales_orders.net_sales_idr - refunded_idr) + SUM(pos_transactions.net_amount_idr)',
    unit: 'IDR',
    data_source: 'sales_orders, pos_transactions',
    frequency: 'REALTIME',
    aggregation_method: 'SUM',
    target_value: 250000000,
    warning_threshold: 180000000,
    critical_threshold: 120000000,
    higher_is_better: 1,
    owner_role: 'CEO',
  },
  {
    kpi_code: 'KPI-OPS-002',
    domain: 'BUSINESS_OPERATIONS',
    kpi_name: 'Order Fulfillment Rate',
    definition: 'Percentage of non-cancelled orders completed within kitchen SLA target.',
    formula_text: '(Orders Completed Within SLA / Total Completed Orders) * 100',
    unit: '%',
    data_source: 'sales_orders, kitchen_order_tickets',
    frequency: 'REALTIME',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 95,
    warning_threshold: 90,
    critical_threshold: 82,
    higher_is_better: 1,
    owner_role: 'OPERATIONS_MANAGER',
  },
  {
    kpi_code: 'KPI-PRD-001',
    domain: 'PRODUCTION',
    kpi_name: 'Production Plan Adherence',
    definition: 'Percentage of scheduled production volume achieved without shortage or unapproved overproduction.',
    formula_text: '(SUM(good_output_qty) / NULLIF(SUM(planned_qty), 0)) * 100',
    unit: '%',
    data_source: 'p1_production_plan_items, production_orders, production_batches',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 96,
    warning_threshold: 90,
    critical_threshold: 82,
    higher_is_better: 1,
    owner_role: 'PRODUCTION_SUPERVISOR',
  },
  {
    kpi_code: 'KPI-PRD-002',
    domain: 'PRODUCTION',
    kpi_name: 'Station Capacity Utilization',
    definition: 'Kitchen station scheduled workload vs available slot capacity.',
    formula_text: '(Scheduled Station Minutes / Available Station Capacity Minutes) * 100',
    unit: '%',
    data_source: 'kitchen_stations, p1_production_schedules',
    frequency: 'HOURLY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 78,
    warning_threshold: 85,
    critical_threshold: 95,
    higher_is_better: 0,
    owner_role: 'KITCHEN_SUPERVISOR',
  },
  {
    kpi_code: 'KPI-WKF-001',
    domain: 'WORKFORCE',
    kpi_name: 'Sales per Labor Hour',
    definition: 'Net revenue generated per scheduled/worked labor hour.',
    formula_text: 'SUM(Net Sales IDR) / NULLIF(SUM(Labor Hours Worked), 0)',
    unit: 'IDR/LH',
    data_source: 'sales_orders, attendance_records, shift_assignments',
    frequency: 'SHIFT',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 285000,
    warning_threshold: 220000,
    critical_threshold: 165000,
    higher_is_better: 1,
    owner_role: 'WORKFORCE_PLANNER',
  },
  {
    kpi_code: 'KPI-WKF-002',
    domain: 'WORKFORCE',
    kpi_name: 'Labor Cost % of Net Sales',
    definition: 'Total employer labor cost (base, allowances, BPJS, overtime) as a share of net sales.',
    formula_text: '(SUM(Total Employer Labor Cost) / NULLIF(SUM(Net Sales), 0)) * 100',
    unit: '%',
    data_source: 'payroll_records, shift_assignments, sales_orders',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 19,
    warning_threshold: 22,
    critical_threshold: 26,
    higher_is_better: 0,
    owner_role: 'HR_MANAGER',
  },
  {
    kpi_code: 'KPI-WST-001',
    domain: 'INVENTORY_WASTE',
    kpi_name: 'Waste % of Food Consumption',
    definition: 'Approved food & preparation waste cost divided by total food consumption value.',
    formula_text: '(SUM(Approved Waste IDR) / NULLIF(SUM(Total Ingredient Consumption IDR), 0)) * 100',
    unit: '%',
    data_source: 'waste_records, inventory_ledger',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 2.0,
    warning_threshold: 3.0,
    critical_threshold: 4.5,
    higher_is_better: 0,
    owner_role: 'INVENTORY_MANAGER',
  },
  {
    kpi_code: 'KPI-WST-002',
    domain: 'INVENTORY_WASTE',
    kpi_name: 'Kitchen Yield Efficiency %',
    definition: 'Measured actual yield weight/portions compared against standard recipe BOM yield.',
    formula_text: '(SUM(Actual Output Weight or Units) / NULLIF(SUM(Expected Standard Output), 0)) * 100',
    unit: '%',
    data_source: 'p1_yield_measurements, production_batches',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 97,
    warning_threshold: 93,
    critical_threshold: 88,
    higher_is_better: 1,
    owner_role: 'PRODUCTION_SUPERVISOR',
  },
  {
    kpi_code: 'KPI-CST-001',
    domain: 'COST_FINANCIAL',
    kpi_name: 'Actual Food Cost %',
    definition: 'Actual COGS (Opening + Net Purchases + Inbound - Outbound - Closing) divided by Net Sales.',
    formula_text: '(Actual COGS Conservation IDR / NULLIF(Net Sales IDR, 0)) * 100',
    unit: '%',
    data_source: 'foodCostEngine, inventory_ledger, sales_orders',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 33.5,
    warning_threshold: 36.0,
    critical_threshold: 39.0,
    higher_is_better: 0,
    owner_role: 'COST_CONTROLLER',
  },
  {
    kpi_code: 'KPI-CST-002',
    domain: 'COST_FINANCIAL',
    kpi_name: 'Budget Utilization % (Committed + Posted)',
    definition: 'Approved expense & PO commitments plus posted actual opex divided by approved budget.',
    formula_text: '((Committed IDR + Actual Posted IDR) / NULLIF(Approved Budget IDR, 0)) * 100',
    unit: '%',
    data_source: 'financial_budgets, p1_budget_commitments, expense_requests',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 90,
    warning_threshold: 95,
    critical_threshold: 100,
    higher_is_better: 0,
    owner_role: 'FINANCE_MANAGER',
  },
  {
    kpi_code: 'KPI-FCT-001',
    domain: 'FORECASTING',
    kpi_name: 'Demand Forecast WAPE',
    definition: 'Weighted Absolute Percentage Error across demand forecast horizons (zero-safe metric).',
    formula_text: '(SUM(|Actual - Forecast|) / NULLIF(SUM(Actual), 0)) * 100',
    unit: '%',
    data_source: 'forecast_runs, model_evaluations',
    frequency: 'DAILY',
    aggregation_method: 'RATIO_OF_AGGREGATES',
    target_value: 10,
    warning_threshold: 15,
    critical_threshold: 22,
    higher_is_better: 0,
    owner_role: 'BUSINESS_ANALYST',
  },
  {
    kpi_code: 'KPI-BNC-001',
    domain: 'BUSINESS_OPERATIONS',
    kpi_name: 'Composite Operational Excellence Score',
    definition: 'Weighted normalized outlet performance score across Sales, Ops, Food Cost, Labor, Waste & Inventory.',
    formula_text: 'SUM(Normalized_Metric_i * Weight_i)',
    unit: 'pts',
    data_source: 'p1_outlet_kpi_snapshots, p1_benchmark_weights',
    frequency: 'DAILY',
    aggregation_method: 'WEIGHTED_AVG',
    target_value: 82,
    warning_threshold: 70,
    critical_threshold: 58,
    higher_is_better: 1,
    owner_role: 'OPERATIONS_DIRECTOR',
  },
];

function ensureColumn(table: string, colName: string, alterSql: string) {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === colName)) {
    db.exec(alterSql);
  }
}

export function initP1Schema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS p1_kpi_definitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      kpi_code TEXT NOT NULL UNIQUE,
      domain TEXT NOT NULL,
      kpi_name TEXT NOT NULL,
      definition TEXT NOT NULL,
      formula_text TEXT NOT NULL,
      unit TEXT NOT NULL,
      data_source TEXT NOT NULL,
      frequency TEXT NOT NULL,
      aggregation_method TEXT NOT NULL,
      target_value REAL NOT NULL,
      warning_threshold REAL NOT NULL,
      critical_threshold REAL NOT NULL,
      higher_is_better INTEGER NOT NULL DEFAULT 1,
      owner_role TEXT NOT NULL DEFAULT 'OPERATIONS_MANAGER',
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_operational_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      alert_code TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'HIGH',
      domain TEXT NOT NULL,
      outlet_id INTEGER,
      entity_type TEXT NOT NULL DEFAULT '',
      entity_id TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      metric_name TEXT NOT NULL DEFAULT '',
      observed_value REAL NOT NULL DEFAULT 0,
      threshold_value REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'NEW',
      assigned_role TEXT NOT NULL DEFAULT 'OUTLET_MANAGER',
      assigned_to TEXT NOT NULL DEFAULT '',
      recommended_action TEXT NOT NULL DEFAULT '',
      resolution_notes TEXT NOT NULL DEFAULT '',
      verification_notes TEXT NOT NULL DEFAULT '',
      due_at TEXT,
      acknowledged_at TEXT,
      resolved_at TEXT,
      verified_at TEXT,
      created_by TEXT NOT NULL DEFAULT 'Alert Scanner',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_p1_alerts_status ON p1_operational_alerts(status, severity, outlet_id);

    CREATE TABLE IF NOT EXISTS p1_alert_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id INTEGER NOT NULL,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_management_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      action_code TEXT NOT NULL UNIQUE,
      alert_id INTEGER,
      domain TEXT NOT NULL,
      outlet_id INTEGER,
      title TEXT NOT NULL,
      action_type TEXT NOT NULL DEFAULT 'CORRECTIVE',
      owner_name TEXT NOT NULL,
      owner_role TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'HIGH',
      status TEXT NOT NULL DEFAULT 'OPEN',
      due_date TEXT NOT NULL,
      kpi_code TEXT NOT NULL DEFAULT '',
      baseline_metric_value REAL,
      target_metric_value REAL,
      after_metric_value REAL,
      outcome_summary TEXT NOT NULL DEFAULT '',
      verified_by TEXT NOT NULL DEFAULT '',
      verified_at TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_p1_actions_status ON p1_management_actions(status, outlet_id);

    CREATE TABLE IF NOT EXISTS p1_production_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      plan_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      plan_date TEXT NOT NULL,
      shift_type TEXT NOT NULL DEFAULT 'ALL_DAY',
      demand_horizon TEXT NOT NULL DEFAULT 'NEXT_DAY',
      forecast_run_id INTEGER,
      safety_buffer_pct REAL NOT NULL DEFAULT 10,
      consumption_policy TEXT NOT NULL DEFAULT 'AT_PRODUCTION_EXECUTION',
      status TEXT NOT NULL DEFAULT 'DRAFT',
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_role TEXT NOT NULL DEFAULT 'PRODUCTION_SUPERVISOR',
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      released_by TEXT NOT NULL DEFAULT '',
      released_at TEXT,
      completed_at TEXT,
      closed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_p1_prod_plans_outlet_date ON p1_production_plans(outlet_id, plan_date, status);

    CREATE TABLE IF NOT EXISTS p1_production_plan_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      station_code TEXT NOT NULL DEFAULT 'ASSEMBLY',
      forecast_demand_qty REAL NOT NULL DEFAULT 0,
      backlog_qty REAL NOT NULL DEFAULT 0,
      target_closing_fg_qty REAL NOT NULL DEFAULT 0,
      available_fg_qty REAL NOT NULL DEFAULT 0,
      recommended_qty REAL NOT NULL DEFAULT 0,
      manager_adjusted_qty REAL NOT NULL DEFAULT 0,
      produced_good_qty REAL NOT NULL DEFAULT 0,
      rejected_qty REAL NOT NULL DEFAULT 0,
      production_order_id INTEGER,
      status TEXT NOT NULL DEFAULT 'DRAFT',
      efficiency_pct REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS p1_production_plan_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      plan_item_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      previous_qty REAL NOT NULL,
      new_qty REAL NOT NULL,
      reason TEXT NOT NULL,
      adjusted_by TEXT NOT NULL,
      adjusted_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_production_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      schedule_code TEXT NOT NULL UNIQUE,
      plan_id INTEGER,
      outlet_id INTEGER NOT NULL,
      schedule_date TEXT NOT NULL,
      hour_slot TEXT NOT NULL,
      shift_type TEXT NOT NULL,
      station_code TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      batch_size_qty REAL NOT NULL,
      est_prep_minutes REAL NOT NULL,
      station_capacity_minutes REAL NOT NULL DEFAULT 60,
      utilization_pct REAL NOT NULL DEFAULT 0,
      is_bottleneck INTEGER NOT NULL DEFAULT 0,
      assigned_staff TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_shift_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      template_code TEXT NOT NULL UNIQUE,
      template_name TEXT NOT NULL,
      shift_type TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      paid_hours REAL NOT NULL,
      break_minutes INTEGER NOT NULL DEFAULT 30,
      min_crew_count INTEGER NOT NULL DEFAULT 4,
      station_coverage_json TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS p1_employee_station_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      employee_id INTEGER NOT NULL,
      station_code TEXT NOT NULL,
      skill_level INTEGER NOT NULL DEFAULT 3,
      certified INTEGER NOT NULL DEFAULT 1,
      certified_at TEXT NOT NULL DEFAULT (date('now')),
      max_hourly_units REAL NOT NULL DEFAULT 25,
      UNIQUE(employee_id, station_code)
    );

    CREATE TABLE IF NOT EXISTS p1_staffing_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      rec_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      target_date TEXT NOT NULL,
      shift_type TEXT NOT NULL,
      station_code TEXT NOT NULL,
      forecast_orders REAL NOT NULL DEFAULT 0,
      prep_workload_minutes REAL NOT NULL DEFAULT 0,
      recommended_headcount INTEGER NOT NULL,
      scheduled_headcount INTEGER NOT NULL,
      variance_headcount INTEGER NOT NULL,
      estimated_labor_cost_idr REAL NOT NULL DEFAULT 0,
      explanation TEXT NOT NULL,
      decision_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      final_headcount INTEGER,
      decided_by TEXT NOT NULL DEFAULT '',
      decided_role TEXT NOT NULL DEFAULT '',
      decision_reason TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_labor_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      outlet_id INTEGER NOT NULL,
      allocation_date TEXT NOT NULL,
      shift_type TEXT NOT NULL,
      station_code TEXT NOT NULL,
      employee_id INTEGER NOT NULL,
      allocated_hours REAL NOT NULL DEFAULT 8,
      hourly_rate_idr REAL NOT NULL DEFAULT 28000,
      units_processed REAL NOT NULL DEFAULT 0,
      orders_served REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ASSIGNED',
      assigned_by TEXT NOT NULL DEFAULT 'Workforce Planner',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_yield_measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      measurement_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      stage TEXT NOT NULL,
      product_id INTEGER,
      ingredient_id INTEGER,
      production_batch_id INTEGER,
      measurement_date TEXT NOT NULL,
      input_qty REAL NOT NULL,
      expected_output_qty REAL NOT NULL,
      actual_output_qty REAL NOT NULL,
      loss_qty REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'kg',
      standard_yield_pct REAL NOT NULL,
      actual_yield_pct REAL NOT NULL,
      yield_variance_pct REAL NOT NULL,
      variance_cost_idr REAL NOT NULL DEFAULT 0,
      recorded_by TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_waste_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      insight_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER,
      waste_group TEXT NOT NULL,
      title TEXT NOT NULL,
      factual_observation TEXT NOT NULL,
      hypothesis_text TEXT NOT NULL,
      evidence_status TEXT NOT NULL DEFAULT 'HYPOTHESIS',
      recommended_action TEXT NOT NULL,
      estimated_monthly_savings_idr REAL NOT NULL DEFAULT 0,
      measured_savings_idr REAL,
      confirmed_by TEXT NOT NULL DEFAULT '',
      confirmed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_food_cost_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      snapshot_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER,
      period_ym TEXT NOT NULL,
      net_sales_idr REAL NOT NULL,
      theoretical_cogs_idr REAL NOT NULL,
      actual_cogs_idr REAL NOT NULL,
      total_variance_idr REAL NOT NULL,
      price_variance_idr REAL NOT NULL,
      quantity_variance_idr REAL NOT NULL,
      yield_variance_idr REAL NOT NULL,
      waste_variance_idr REAL NOT NULL,
      mix_variance_idr REAL NOT NULL,
      created_by TEXT NOT NULL DEFAULT 'Cost Engine',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_budget_commitments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      commitment_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      period_ym TEXT NOT NULL,
      category_code TEXT NOT NULL,
      account_code TEXT NOT NULL DEFAULT '6103',
      source_type TEXT NOT NULL,
      source_id INTEGER NOT NULL,
      source_ref TEXT NOT NULL,
      committed_idr REAL NOT NULL DEFAULT 0,
      actual_posted_idr REAL NOT NULL DEFAULT 0,
      paid_idr REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'COMMITTED',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_expense_approval_matrix (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      rule_code TEXT NOT NULL UNIQUE,
      category_code TEXT NOT NULL DEFAULT 'ALL',
      min_amount_idr REAL NOT NULL DEFAULT 0,
      max_amount_idr REAL NOT NULL DEFAULT 9999999999,
      required_approver_role TEXT NOT NULL,
      payment_authorizer_role TEXT NOT NULL DEFAULT 'FINANCE_MANAGER',
      require_document INTEGER NOT NULL DEFAULT 1,
      enforce_sod INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS p1_benchmark_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      group_code TEXT NOT NULL UNIQUE,
      group_name TEXT NOT NULL,
      criteria_desc TEXT NOT NULL DEFAULT '',
      outlet_ids_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS p1_benchmark_weights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      metric_key TEXT NOT NULL UNIQUE,
      metric_label TEXT NOT NULL,
      weight_pct REAL NOT NULL,
      higher_is_better INTEGER NOT NULL DEFAULT 1,
      min_bound REAL NOT NULL DEFAULT 0,
      max_bound REAL NOT NULL DEFAULT 100,
      updated_by TEXT NOT NULL DEFAULT 'Admin',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_outlet_kpi_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      snapshot_code TEXT NOT NULL,
      outlet_id INTEGER NOT NULL,
      period_ym TEXT NOT NULL,
      composite_score REAL NOT NULL,
      rank_position INTEGER NOT NULL,
      sales_idr REAL NOT NULL,
      sales_per_hour_idr REAL NOT NULL,
      food_cost_pct REAL NOT NULL,
      labor_cost_pct REAL NOT NULL,
      waste_pct REAL NOT NULL,
      opex_ratio_pct REAL NOT NULL,
      fulfillment_rate_pct REAL NOT NULL,
      sales_per_labor_hour_idr REAL NOT NULL,
      stockout_rate_pct REAL NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_outlet_improvement_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      plan_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      weak_kpi_code TEXT NOT NULL,
      target_gap_desc TEXT NOT NULL,
      initiative_title TEXT NOT NULL,
      action_steps TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      owner_role TEXT NOT NULL DEFAULT 'OUTLET_MANAGER',
      baseline_value REAL NOT NULL DEFAULT 0,
      target_value REAL NOT NULL DEFAULT 0,
      current_value REAL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
      created_by TEXT NOT NULL DEFAULT 'Operations Director',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_forecast_operational_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      ops_plan_code TEXT NOT NULL UNIQUE,
      forecast_run_id INTEGER,
      outlet_id INTEGER NOT NULL,
      horizon_code TEXT NOT NULL DEFAULT 'NEXT_7D',
      target_start_date TEXT NOT NULL,
      predicted_demand_units REAL NOT NULL,
      recommended_prod_qty REAL NOT NULL,
      recommended_labor_hours REAL NOT NULL,
      net_replenishment_cost_idr REAL NOT NULL,
      conversion_payload_json TEXT NOT NULL DEFAULT '{}',
      original_recommendation_json TEXT NOT NULL DEFAULT '{}',
      manager_decision_json TEXT NOT NULL DEFAULT '{}',
      decision_status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
      decided_by TEXT NOT NULL DEFAULT '',
      decided_role TEXT NOT NULL DEFAULT '',
      decision_notes TEXT NOT NULL DEFAULT '',
      linked_production_plan_id INTEGER,
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_test_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_code TEXT NOT NULL UNIQUE,
      triggered_by TEXT NOT NULL,
      passed_tests INTEGER NOT NULL,
      total_tests INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p1_ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      rec_code TEXT NOT NULL UNIQUE,
      domain TEXT NOT NULL,
      outlet_id INTEGER,
      title TEXT NOT NULL,
      observed_fact TEXT NOT NULL,
      calculated_metric TEXT NOT NULL,
      statistical_anomaly TEXT NOT NULL DEFAULT '',
      ai_hypothesis TEXT NOT NULL,
      proposed_action TEXT NOT NULL,
      expected_impact_idr REAL NOT NULL DEFAULT 0,
      measured_impact_idr REAL,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
      decided_by TEXT NOT NULL DEFAULT '',
      decided_role TEXT NOT NULL DEFAULT '',
      decision_notes TEXT NOT NULL DEFAULT '',
      outcome_status TEXT NOT NULL DEFAULT 'NOT_EVALUATED',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      decided_at TEXT
    );
  `);

  // Safe extensions to existing tables
  ensureColumn('outlets', 'region', `ALTER TABLE outlets ADD COLUMN region TEXT NOT NULL DEFAULT 'Jabodetabek'`);
  ensureColumn('outlets', 'floor_area_sqm', `ALTER TABLE outlets ADD COLUMN floor_area_sqm REAL NOT NULL DEFAULT 95`);
  ensureColumn('expense_requests', 'invoice_number', `ALTER TABLE expense_requests ADD COLUMN invoice_number TEXT NOT NULL DEFAULT ''`);
  ensureColumn('expense_requests', 'workflow_stage', `ALTER TABLE expense_requests ADD COLUMN workflow_stage TEXT NOT NULL DEFAULT 'EXPENSE_REQUEST'`);
  ensureColumn('expense_requests', 'paid_at', `ALTER TABLE expense_requests ADD COLUMN paid_at TEXT DEFAULT ''`);
  ensureColumn('expense_requests', 'paid_by', `ALTER TABLE expense_requests ADD COLUMN paid_by TEXT DEFAULT ''`);
  ensureColumn('expense_requests', 'reconciled_at', `ALTER TABLE expense_requests ADD COLUMN reconciled_at TEXT DEFAULT ''`);
  ensureColumn('expense_requests', 'reconciled_by', `ALTER TABLE expense_requests ADD COLUMN reconciled_by TEXT DEFAULT ''`);

  // Update existing outlets regions if unset
  db.prepare(`UPDATE outlets SET region = CASE WHEN city IN ('Jakarta', 'Tangerang', 'Bekasi', 'Depok', 'Bogor') THEN 'Jabodetabek' WHEN city IN ('Bandung') THEN 'West Java' ELSE 'Java Regional' END WHERE region = 'Jabodetabek' AND city NOT IN ('Jakarta', 'Tangerang')`).run();

  seedP1Rbac();
  seedP1Baselines();
}

function seedP1Rbac() {
  const insRole = db.prepare(`
    INSERT OR IGNORE INTO rbac_roles (role_code, role_name, tier, description, outlet_scoped, is_system, active)
    VALUES (?, ?, ?, ?, ?, 1, 1)
  `);
  for (const r of P1_ROLES_CATALOG) {
    insRole.run(r.role_code, r.role_name, r.tier, r.description, r.outlet_scoped);
  }

  const allRoles = db.prepare(`SELECT role_code, outlet_scoped FROM rbac_roles WHERE active = 1`).all() as Array<{
    role_code: string;
    outlet_scoped: number;
  }>;

  const insPerm = db.prepare(`
    INSERT INTO rbac_permissions (role_code, hub_code, module_id, can_read, can_create, can_update, can_approve, can_admin, outlet_scope)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(role_code, module_id) DO UPDATE SET
      can_read = excluded.can_read,
      can_create = excluded.can_create,
      can_update = excluded.can_update,
      can_approve = excluded.can_approve,
      can_admin = excluded.can_admin,
      outlet_scope = excluded.outlet_scope
  `);

  db.transaction(() => {
    for (const r of allRoles) {
      const code = r.role_code;
      const scope = r.outlet_scoped ? 'ASSIGNED_OUTLET' : 'ALL';
      for (const m of P1_MODULES_CATALOG) {
        let canRead = 1;
        let canCreate = 0;
        let canUpdate = 0;
        let canApprove = 0;
        let canAdmin = 0;

        if (['SUPER_ADMIN', 'OWNER', 'CEO'].includes(code)) {
          canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1; canAdmin = 1;
        } else if (['COO', 'OPERATIONS_DIRECTOR', 'MANAGEMENT'].includes(code)) {
          canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1;
          canAdmin = ['p1_command', 'p1_production', 'p1_benchmarking', 'p1_health'].includes(m.module_id) ? 1 : 0;
        } else if (['CFO', 'FINANCE', 'FINANCE_MANAGER'].includes(code)) {
          canRead = 1;
          canCreate = ['p1_command', 'p1_food_cost', 'p1_budget_expense', 'p1_benchmarking', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p1_budget_expense', 'p1_food_cost', 'p1_command'].includes(m.module_id) ? 1 : 0;
          canAdmin = m.module_id === 'p1_budget_expense' ? 1 : 0;
        } else if (code === 'COST_CONTROLLER') {
          canRead = 1;
          canCreate = ['p1_command', 'p1_waste', 'p1_food_cost'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p1_waste', 'p1_food_cost'].includes(m.module_id) ? 1 : 0;
        } else if (['OPERATIONS_MANAGER', 'REGIONAL_MANAGER'].includes(code)) {
          canRead = 1;
          canCreate = 1;
          canUpdate = 1;
          canApprove = ['p1_command', 'p1_production', 'p1_workforce', 'p1_waste', 'p1_benchmarking', 'p1_forecasting', 'p1_budget_expense'].includes(m.module_id) ? 1 : 0;
        } else if (code === 'OUTLET_MANAGER') {
          canRead = 1;
          canCreate = ['p1_command', 'p1_production', 'p1_workforce', 'p1_waste', 'p1_budget_expense', 'p1_benchmarking', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p1_production', 'p1_workforce', 'p1_waste', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
        } else if (['PRODUCTION_SUPERVISOR', 'KITCHEN_SUPERVISOR'].includes(code)) {
          canRead = ['p1_command', 'p1_production', 'p1_workforce', 'p1_waste', 'p1_food_cost', 'p1_forecasting', 'p1_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['p1_command', 'p1_production', 'p1_workforce', 'p1_waste'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = m.module_id === 'p1_production' ? 1 : 0;
        } else if (['HR_MANAGER', 'WORKFORCE_PLANNER'].includes(code)) {
          canRead = ['p1_command', 'p1_workforce', 'p1_benchmarking', 'p1_forecasting', 'p1_budget_expense', 'p1_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['p1_command', 'p1_workforce', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = m.module_id === 'p1_workforce' ? 1 : 0;
        } else if (code === 'INVENTORY_MANAGER') {
          canRead = ['p1_command', 'p1_production', 'p1_waste', 'p1_food_cost', 'p1_forecasting', 'p1_benchmarking', 'p1_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['p1_command', 'p1_waste', 'p1_food_cost', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p1_waste', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
        } else if (['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(code)) {
          canRead = ['p1_command', 'p1_food_cost', 'p1_budget_expense', 'p1_forecasting', 'p1_waste', 'p1_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['p1_budget_expense', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = code === 'PROCUREMENT_MANAGER' && ['p1_budget_expense', 'p1_forecasting'].includes(m.module_id) ? 1 : 0;
        } else if (['WAREHOUSE_STAFF', 'OPERATIONAL_STAFF'].includes(code)) {
          canRead = ['p1_command', 'p1_production', 'p1_waste', 'p1_workforce', 'p1_health'].includes(m.module_id) ? 1 : 0;
          canCreate = m.module_id === 'p1_waste' ? 1 : 0;
          canUpdate = code === 'OPERATIONAL_STAFF' && m.module_id === 'p1_production' ? 1 : 0;
          canApprove = 0;
          canAdmin = 0;
        } else if (code === 'CASHIER') {
          canRead = ['p1_command', 'p1_waste', 'p1_workforce', 'p1_health'].includes(m.module_id) ? 1 : 0;
          canCreate = 0;
          canUpdate = 0;
          canApprove = 0;
          canAdmin = 0;
        } else if (code === 'AUDITOR') {
          canRead = 1;
          canCreate = m.module_id === 'p1_command' ? 1 : 0;
          canUpdate = m.module_id === 'p1_command' ? 1 : 0;
          canApprove = 0;
        } else if (['ANALYST', 'BUSINESS_ANALYST'].includes(code)) {
          canRead = 1;
          canCreate = ['p1_command', 'p1_forecasting', 'p1_benchmarking', 'p1_food_cost'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
        }

        insPerm.run(code, m.hub_code, m.module_id, canRead, canCreate, canUpdate, canApprove, canAdmin, scope);
      }
    }

    // Also grant newly added roles baseline permissions on existing HUB modules so existing pages stay usable
    const baseModules = db.prepare(`SELECT DISTINCT hub_code, module_id FROM rbac_permissions WHERE hub_code != 'HUB_P1'`).all() as Array<{
      hub_code: string;
      module_id: string;
    }>;
    for (const r of P1_ROLES_CATALOG) {
      const scope = r.outlet_scoped ? 'ASSIGNED_OUTLET' : 'ALL';
      for (const m of baseModules) {
        const isDir = r.role_code === 'OPERATIONS_DIRECTOR';
        const isFin = r.role_code === 'FINANCE_MANAGER' || r.role_code === 'COST_CONTROLLER';
        const isInv = r.role_code === 'INVENTORY_MANAGER';
        const isHr = r.role_code === 'HR_MANAGER' || r.role_code === 'WORKFORCE_PLANNER';
        const canRead = 1;
        const canCreate = isDir || (isFin && m.hub_code === 'HUB_04') || (isInv && ['inventory', 'warehouse', 'waste_yield', 'procurement'].includes(m.module_id)) || (isHr && m.module_id === 'workforce') ? 1 : 0;
        const canUpdate = canCreate;
        const canApprove = isDir || (r.role_code === 'FINANCE_MANAGER' && m.hub_code === 'HUB_04') || (r.role_code === 'HR_MANAGER' && m.module_id === 'workforce') ? 1 : 0;
        insPerm.run(r.role_code, m.hub_code, m.module_id, canRead, canCreate, canUpdate, canApprove, 0, scope);
      }
    }
  })();
}

function seedP1Baselines() {
  const kpiCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_kpi_definitions`).get() as { c: number }).c;
  if (kpiCnt === 0) {
    const insKpi = db.prepare(`
      INSERT INTO p1_kpi_definitions (kpi_code, domain, kpi_name, definition, formula_text, unit, data_source, frequency, aggregation_method, target_value, warning_threshold, critical_threshold, higher_is_better, owner_role)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const k of P1_KPI_SEED) {
      insKpi.run(
        k.kpi_code,
        k.domain,
        k.kpi_name,
        k.definition,
        k.formula_text,
        k.unit,
        k.data_source,
        k.frequency,
        k.aggregation_method,
        k.target_value,
        k.warning_threshold,
        k.critical_threshold,
        k.higher_is_better,
        k.owner_role
      );
    }
  }

  const outlets = db.prepare(`SELECT id, code, name FROM outlets ORDER BY id ASC LIMIT 5`).all() as Array<{
    id: number;
    code: string;
    name: string;
  }>;
  if (outlets.length === 0) return;
  const o1 = outlets[0].id;
  const o2 = outlets[1]?.id ?? o1;
  const today = new Date().toISOString().slice(0, 10);

  // Shift templates
  const shiftTplCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_shift_templates`).get() as { c: number }).c;
  if (shiftTplCnt === 0) {
    const insTpl = db.prepare(`
      INSERT INTO p1_shift_templates (template_code, template_name, shift_type, start_time, end_time, paid_hours, break_minutes, min_crew_count, station_coverage_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insTpl.run('SHF-MORN', 'Opening & Lunch Prep Shift', 'MORNING', '08:00', '16:00', 7.5, 30, 5, JSON.stringify({ FRYING: 1, GRILLING: 1, BEVERAGE: 1, ASSEMBLY: 1, PACKING: 1 }));
    insTpl.run('SHF-AFTN', 'Peak Dinner Service Shift', 'AFTERNOON', '13:00', '21:00', 7.5, 30, 6, JSON.stringify({ FRYING: 2, GRILLING: 1, BEVERAGE: 1, ASSEMBLY: 1, PACKING: 1 }));
    insTpl.run('SHF-NGHT', 'Late Evening & Closing Clean', 'NIGHT', '15:00', '23:00', 7.5, 30, 4, JSON.stringify({ FRYING: 1, GRILLING: 1, BEVERAGE: 1, ASSEMBLY: 1 }));
    insTpl.run('SHF-PART', 'Peak Rush Part-Time Booster', 'PART_TIME', '17:00', '21:00', 4.0, 0, 2, JSON.stringify({ ASSEMBLY: 1, PACKING: 1 }));
  }

  // Employee station skills
  const skillCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_employee_station_skills`).get() as { c: number }).c;
  if (skillCnt === 0) {
    const emps = db.prepare(`SELECT id, role_title FROM employees WHERE status = 'ACTIVE' ORDER BY id ASC LIMIT 25`).all() as Array<{
      id: number;
      role_title: string;
    }>;
    const stations = ['FRYING', 'GRILLING', 'BEVERAGE', 'ASSEMBLY', 'PACKING'];
    const insSkill = db.prepare(`
      INSERT OR IGNORE INTO p1_employee_station_skills (employee_id, station_code, skill_level, certified, max_hourly_units)
      VALUES (?, ?, ?, 1, ?)
    `);
    emps.forEach((e, idx) => {
      const primary = stations[idx % stations.length];
      const secondary = stations[(idx + 2) % stations.length];
      insSkill.run(e.id, primary, 4 + (idx % 2), 28 + (idx % 6) * 2);
      insSkill.run(e.id, secondary, 3, 20 + (idx % 4) * 2);
    });
  }

  // Expense approval matrix
  const matCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_expense_approval_matrix`).get() as { c: number }).c;
  if (matCnt === 0) {
    const insMat = db.prepare(`
      INSERT INTO p1_expense_approval_matrix (rule_code, category_code, min_amount_idr, max_amount_idr, required_approver_role, payment_authorizer_role, require_document, enforce_sod)
      VALUES (?, ?, ?, ?, ?, ?, 1, 1)
    `);
    insMat.run('APR-TIER-1', 'ALL', 0, 2500000, 'OUTLET_MANAGER', 'FINANCE_MANAGER');
    insMat.run('APR-TIER-2', 'ALL', 2500001, 15000000, 'FINANCE_MANAGER', 'CFO');
    insMat.run('APR-TIER-3', 'ALL', 15000001, 9999999999, 'CFO', 'OWNER');
  }

  // Benchmark peer groups & weights
  const grpCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_benchmark_groups`).get() as { c: number }).c;
  if (grpCnt === 0) {
    const allIds = outlets.map((o) => o.id);
    db.prepare(`INSERT INTO p1_benchmark_groups (group_code, group_name, criteria_desc, outlet_ids_json) VALUES (?, ?, ?, ?)`).run(
      'PEER-FLAGSHIP',
      'High-Traffic Urban Flagship Stores',
      'Tier-1 metropolitan malls & prime dine-in hubs (>280 tx/day capacity)',
      JSON.stringify(allIds.slice(0, Math.max(2, Math.ceil(allIds.length / 2))))
    );
    db.prepare(`INSERT INTO p1_benchmark_groups (group_code, group_name, criteria_desc, outlet_ids_json) VALUES (?, ?, ?, ?)`).run(
      'PEER-EXPRESS',
      'Compact & Delivery-Heavy Stores',
      'Express storefronts & residential hubs optimized for takeaway/delivery',
      JSON.stringify(allIds.slice(Math.max(1, Math.floor(allIds.length / 2))))
    );
  }

  const wCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_benchmark_weights`).get() as { c: number }).c;
  if (wCnt === 0) {
    const insW = db.prepare(`
      INSERT INTO p1_benchmark_weights (metric_key, metric_label, weight_pct, higher_is_better, min_bound, max_bound)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insW.run('sales_growth_score', 'Sales & Throughput Score', 20, 1, 0, 100);
    insW.run('gross_margin_score', 'Gross Margin & Pricing Discipline', 20, 1, 45, 72);
    insW.run('food_cost_pct', 'Food Cost Control (%)', 15, 0, 26, 42);
    insW.run('labor_cost_pct', 'Labor Efficiency (%)', 15, 0, 12, 30);
    insW.run('fulfillment_rate_pct', 'Operational SLA & Fulfillment (%)', 15, 1, 75, 100);
    insW.run('waste_pct', 'Food Waste Control (%)', 10, 0, 0.5, 6.0);
    insW.run('stock_accuracy_pct', 'Inventory Accuracy & Availability (%)', 5, 1, 80, 100);
  }

  // Seed initial improvement plan if empty
  const impCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_outlet_improvement_plans`).get() as { c: number }).c;
  if (impCnt === 0) {
    db.prepare(`
      INSERT INTO p1_outlet_improvement_plans (plan_code, outlet_id, weak_kpi_code, target_gap_desc, initiative_title, action_steps, owner_name, owner_role, baseline_value, target_value, current_value, due_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN_PROGRESS')
    `).run(
      'OIP-2026-001',
      o2,
      'KPI-WST-001',
      'Preparation & frying waste 1.1 pts above top-quartile flagship benchmark',
      'Standardize Pre-Rush Batch Sizing & FEFO Chiller Labeling',
      '1) Switch afternoon pre-fry batch from 24 to 16 units; 2) Enforce prep stage weighing; 3) Daily manager sign-off on yield log.',
      'Andi Pratama',
      'OUTLET_MANAGER',
      3.4,
      2.1,
      2.8,
      '2027-01-31'
    );
  }

  // Seed initial yield measurements & waste insight hypotheses if empty
  const yldCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_yield_measurements`).get() as { c: number }).c;
  if (yldCnt === 0) {
    const prod = db.prepare(`SELECT id, name FROM products ORDER BY id ASC LIMIT 1`).get() as { id: number; name: string } | undefined;
    const ing = db.prepare(`SELECT id, name, unit FROM ingredients ORDER BY id ASC LIMIT 1`).get() as { id: number; name: string; unit: string } | undefined;
    if (prod && ing) {
      const insY = db.prepare(`
        INSERT INTO p1_yield_measurements (measurement_code, outlet_id, stage, product_id, ingredient_id, measurement_date, input_qty, expected_output_qty, actual_output_qty, loss_qty, unit, standard_yield_pct, actual_yield_pct, yield_variance_pct, variance_cost_idr, recorded_by, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insY.run('YLD-2026-001', o1, 'PREPARATION', prod.id, ing.id, today, 25, 22.5, 21.8, 3.2, ing.unit, 90, 87.2, -2.8, 38500, 'Chef Budi', 'Trimming loss slightly higher on incoming batch');
      insY.run('YLD-2026-002', o1, 'COOKING', prod.id, ing.id, today, 21.8, 19.6, 19.3, 2.5, ing.unit, 90, 88.5, -1.5, 16500, 'Chef Budi', 'Fryer moisture loss within tolerance');
      insY.run('YLD-2026-003', o2, 'FINISHED_PRODUCT', prod.id, ing.id, today, 40, 39, 37.5, 2.5, 'portion', 97.5, 93.75, -3.75, 52000, 'Chef Sari', '2 portions rejected for crust scorching during dinner peak');
    }
  }

  const insCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_waste_insights`).get() as { c: number }).c;
  if (insCnt === 0) {
    db.prepare(`
      INSERT INTO p1_waste_insights (insight_code, outlet_id, waste_group, title, factual_observation, hypothesis_text, evidence_status, recommended_action, estimated_monthly_savings_idr)
      VALUES (?, ?, ?, ?, ?, ?, 'HYPOTHESIS', ?, ?)
    `).run(
      'WST-INS-001',
      o1,
      'PRODUCTION',
      'Late-Shift Fried Protein Overproduction Risk',
      '[OBSERVED FACT] Highest rejected portions occur after 20:00 when batch size exceeds remaining hourly demand.',
      '[AI HYPOTHESIS — UNVERIFIED] Reducing final evening batch size by 25% between 19:30–21:00 could eliminate ~65% of end-of-day discard.',
      'Configure hourly production schedule step-down after 19:30 and require kitchen supervisor review.',
      1850000
    );
  }

  // Seed initial staffing recommendations from live demand signals
  const staffRecCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_staffing_recommendations`).get() as { c: number }).c;
  if (staffRecCnt === 0) {
    db.prepare(`
      INSERT INTO p1_staffing_recommendations (rec_code, outlet_id, target_date, shift_type, station_code, forecast_orders, prep_workload_minutes, recommended_headcount, scheduled_headcount, variance_headcount, estimated_labor_cost_idr, explanation, decision_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW')
    `).run(
      'STF-REC-001',
      o1,
      today,
      'AFTERNOON',
      'FRYING',
      145,
      360,
      3,
      2,
      1,
      245000,
      '[CALCULATED RECOMMENDATION] Afternoon peak forecast (145 orders, 360 prep min) exceeds 2-crew FRYING station capacity; adding 1 certified crew prevents >5m ticket queue.'
    );
  }

  // Seed initial P1 AI recommendation
  const p1AiCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_ai_recommendations`).get() as { c: number }).c;
  if (p1AiCnt === 0) {
    db.prepare(`
      INSERT INTO p1_ai_recommendations (rec_code, domain, outlet_id, title, observed_fact, calculated_metric, statistical_anomaly, ai_hypothesis, proposed_action, expected_impact_idr, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL')
    `).run(
      'P1-REC-001',
      'COST_FINANCIAL',
      o1,
      'Mitigate Frying Yield Drift & Late-Shift Prep Loss',
      'Observed frying yield at 87.2% vs 90.0% recipe standard across recent cooking logs.',
      'Yield variance cost equates to -2.8% efficiency gap against recipe baseline.',
      'Minor late-shift batch hold time exceedance correlated with oil temperature drift.',
      '[HYPOTHESIS] Tightening fryer batch triggers to 15-unit micro-batches during 19:00–21:30 and verifying chiller coil maintenance will restore yield to >=90%.',
      'Create Production Schedule adjustment + trigger Maintenance check on Fryer thermostat.',
      2400000
    );
  }
}
