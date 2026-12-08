import Database from 'better-sqlite3';
import path from 'path';
import { SOURCE_WORKSHEETS_97, CORE_FORMULA_REGISTRY } from './seedData.ts';

const DB_PATH = path.resolve(process.cwd(), 'ibofip_qsr.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      legal_entity TEXT NOT NULL,
      business_category TEXT NOT NULL,
      restaurant_concept TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'IDR',
      forecast_start_date TEXT NOT NULL DEFAULT '2026-01-01',
      forecast_months INTEGER NOT NULL DEFAULT 36,
      active_scenario TEXT NOT NULL DEFAULT 'BASE',
      calculation_version TEXT NOT NULL DEFAULT 'IMPROVED',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('OWNER','MANAGEMENT','FINANCE','OUTLET_MANAGER','CASHIER','OPERATIONAL_STAFF')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS source_worksheets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sheet_code TEXT NOT NULL UNIQUE,
      sheet_name TEXT NOT NULL,
      module_code TEXT NOT NULL,
      module_name TEXT NOT NULL,
      row_count INTEGER NOT NULL,
      col_count INTEGER NOT NULL,
      non_empty_cells INTEGER NOT NULL,
      formula_count INTEGER NOT NULL,
      status TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS formula_registry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      formula_id TEXT NOT NULL UNIQUE,
      workbook_name TEXT NOT NULL,
      source_sheet TEXT NOT NULL,
      source_cell TEXT NOT NULL,
      original_formula TEXT NOT NULL,
      original_cached_value REAL NOT NULL,
      input_dependencies TEXT NOT NULL,
      output_metric TEXT NOT NULL,
      calculation_category TEXT NOT NULL,
      original_fn TEXT NOT NULL,
      improved_fn TEXT NOT NULL,
      improvement_note TEXT NOT NULL,
      validation_case TEXT NOT NULL,
      expected_result REAL NOT NULL,
      actual_result REAL NOT NULL,
      difference REAL NOT NULL,
      difference_pct REAL NOT NULL,
      migration_status TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      version_number TEXT NOT NULL DEFAULT '1.0',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_assumptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      param_key TEXT NOT NULL UNIQUE,
      param_name TEXT NOT NULL,
      param_value REAL NOT NULL,
      unit TEXT NOT NULL,
      source_classification TEXT NOT NULL,
      category TEXT NOT NULL,
      effective_period TEXT NOT NULL,
      responsible_user TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      version_number INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS strategy_canvas_blocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      block_key TEXT NOT NULL UNIQUE,
      block_title TEXT NOT NULL,
      items_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS market_feasibility (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      segment_name TEXT NOT NULL,
      tam_idr REAL NOT NULL,
      sam_idr REAL NOT NULL,
      som_idr REAL NOT NULL,
      market_growth_pct REAL NOT NULL,
      penetration_pct REAL NOT NULL,
      avg_order_value REAL NOT NULL,
      purchase_freq_monthly REAL NOT NULL,
      cac_idr REAL NOT NULL,
      repeat_rate_pct REAL NOT NULL,
      ltv_idr REAL NOT NULL,
      feasibility_status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS location_candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_name TEXT NOT NULL,
      city_zone TEXT NOT NULL,
      est_daily_foot_traffic INTEGER NOT NULL,
      conversion_rate_pct REAL NOT NULL,
      accessibility_score REAL NOT NULL,
      target_density_score REAL NOT NULL,
      competitor_proximity_score REAL NOT NULL,
      monthly_rent_idr REAL NOT NULL,
      capex_estimate_idr REAL NOT NULL,
      composite_score REAL NOT NULL,
      decision_status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS benchmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      metric_name TEXT NOT NULL,
      category TEXT NOT NULL,
      industry_benchmark REAL NOT NULL,
      market_benchmark REAL NOT NULL,
      target_value REAL NOT NULL,
      unit TEXT NOT NULL,
      source_ref TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outlets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      opening_month INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('ACTIVE','RAMPING','PLANNED','CLOSED')),
      seating_capacity INTEGER NOT NULL,
      kitchen_capacity_hourly INTEGER NOT NULL,
      operating_days_month INTEGER NOT NULL DEFAULT 30,
      ramp_up_months INTEGER NOT NULL DEFAULT 4,
      mature_daily_tx INTEGER NOT NULL,
      base_aov_idr REAL NOT NULL,
      monthly_rent_idr REAL NOT NULL,
      monthly_utilities_idr REAL NOT NULL,
      monthly_marketing_idr REAL NOT NULL,
      initial_capex_idr REAL NOT NULL,
      is_central_kitchen_linked INTEGER NOT NULL DEFAULT 1,
      manager_name TEXT NOT NULL DEFAULT 'Outlet Manager'
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      selling_price_idr REAL NOT NULL,
      product_mix_pct REAL NOT NULL,
      packaging_cost_idr REAL NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sales_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      mix_pct REAL NOT NULL,
      commission_pct REAL NOT NULL,
      payment_fee_pct REAL NOT NULL,
      delivery_fee_idr REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      channel_code TEXT NOT NULL,
      discount_pct REAL NOT NULL,
      incremental_tx_lift_pct REAL NOT NULL,
      promo_cost_monthly_idr REAL NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      base_salary_idr REAL NOT NULL,
      employer_load_pct REAL NOT NULL DEFAULT 11.24,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS daily_checklists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      check_date TEXT NOT NULL,
      shift_type TEXT NOT NULL,
      checklist_type TEXT NOT NULL,
      cash_expected_idr REAL NOT NULL,
      cash_actual_idr REAL NOT NULL,
      variance_idr REAL NOT NULL,
      incidents_note TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT 'Pending',
      status TEXT NOT NULL DEFAULT 'SUBMITTED',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      unit_cost_idr REAL NOT NULL,
      current_stock REAL NOT NULL,
      reorder_point REAL NOT NULL,
      safety_stock REAL NOT NULL,
      waste_rate_pct REAL NOT NULL DEFAULT 2.5
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      qty_per_unit REAL NOT NULL,
      yield_pct REAL NOT NULL DEFAULT 97.0,
      UNIQUE(product_id, ingredient_id)
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      lead_time_days INTEGER NOT NULL,
      rating REAL NOT NULL,
      payment_terms_days INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      qty REAL NOT NULL,
      unit_cost_idr REAL NOT NULL,
      total_idr REAL NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('DRAFT','APPROVED','RECEIVED')),
      order_date TEXT NOT NULL,
      received_date TEXT
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      movement_type TEXT NOT NULL CHECK(movement_type IN ('RECEIVING','POS_CONSUMPTION','WASTE','TRANSFER','OPNAME_ADJ')),
      qty_delta REAL NOT NULL,
      unit_cost_idr REAL NOT NULL,
      total_value_idr REAL NOT NULL,
      reference_id TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pos_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_number TEXT NOT NULL UNIQUE,
      tx_date TEXT NOT NULL,
      period_ym TEXT NOT NULL,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      cashier_name TEXT NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id),
      qty INTEGER NOT NULL,
      unit_price_idr REAL NOT NULL,
      discount_idr REAL NOT NULL DEFAULT 0,
      gross_amount_idr REAL NOT NULL,
      net_amount_idr REAL NOT NULL,
      channel_code TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      tax_classification TEXT NOT NULL DEFAULT 'PBJT_10_REVIEW',
      status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED','REFUNDED','VOIDED')),
      journal_entry_id INTEGER
    );

    CREATE TABLE IF NOT EXISTS chart_of_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_code TEXT NOT NULL UNIQUE,
      account_name TEXT NOT NULL,
      account_type TEXT NOT NULL CHECK(account_type IN ('ASSET','LIABILITY','EQUITY','REVENUE','COGS','OPEX','TAX')),
      normal_balance TEXT NOT NULL CHECK(normal_balance IN ('DEBIT','CREDIT'))
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_number TEXT NOT NULL UNIQUE,
      entry_date TEXT NOT NULL,
      period_ym TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id),
      source_type TEXT NOT NULL,
      source_ref TEXT NOT NULL,
      description TEXT NOT NULL,
      total_debit REAL NOT NULL,
      total_credit REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'POSTED' CHECK(status IN ('DRAFT','POSTED','REVERSED')),
      reversed_by_id INTEGER,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS journal_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
      account_id INTEGER NOT NULL REFERENCES chart_of_accounts(id),
      debit_idr REAL NOT NULL DEFAULT 0,
      credit_idr REAL NOT NULL DEFAULT 0,
      memo TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS fixed_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      acquisition_cost_idr REAL NOT NULL,
      useful_life_months INTEGER NOT NULL,
      acquisition_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_code TEXT NOT NULL UNIQUE,
      lender TEXT NOT NULL,
      principal_idr REAL NOT NULL,
      annual_interest_rate_pct REAL NOT NULL,
      tenor_months INTEGER NOT NULL,
      start_month INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS tax_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tax_code TEXT NOT NULL UNIQUE,
      tax_name TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      taxpayer_type TEXT NOT NULL,
      tax_object TEXT NOT NULL,
      tax_base_desc TEXT NOT NULL,
      rate_pct REAL NOT NULL,
      effective_date TEXT NOT NULL,
      eligibility_condition TEXT NOT NULL,
      applicability_status TEXT NOT NULL CHECK(applicability_status IN ('VERIFIED_APPLICABLE','PENDING_VERIFICATION','REVIEW_REQUIRED','EXEMPT')),
      regulatory_source TEXT NOT NULL,
      rule_version TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tax_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL,
      tax_code TEXT NOT NULL REFERENCES tax_rules(tax_code),
      tax_base_idr REAL NOT NULL,
      calculated_tax_idr REAL NOT NULL,
      paid_amount_idr REAL NOT NULL DEFAULT 0,
      verification_status TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','PARTIAL','PAID'))
    );

    CREATE TABLE IF NOT EXISTS central_kitchen_config (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      active INTEGER NOT NULL DEFAULT 1,
      capex_idr REAL NOT NULL DEFAULT 420000000,
      monthly_opex_idr REAL NOT NULL DEFAULT 32000000,
      food_cost_savings_pct REAL NOT NULL DEFAULT 3.2,
      production_capacity_units INTEGER NOT NULL DEFAULT 85000,
      allocation_method TEXT NOT NULL DEFAULT 'REVENUE_PROPORTIONAL'
    );

    CREATE TABLE IF NOT EXISTS expansion_gates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gate_name TEXT NOT NULL,
      metric_key TEXT NOT NULL UNIQUE,
      threshold_desc TEXT NOT NULL,
      min_value REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS risk_register (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      risk_code TEXT NOT NULL UNIQUE,
      risk_title TEXT NOT NULL,
      category TEXT NOT NULL,
      owner TEXT NOT NULL,
      probability_1_5 INTEGER NOT NULL,
      impact_1_5 INTEGER NOT NULL,
      mitigation TEXT NOT NULL,
      action_plan TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL,
      residual_score INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monte_carlo_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_name TEXT NOT NULL,
      is_source_snapshot INTEGER NOT NULL DEFAULT 0,
      simulation_count INTEGER NOT NULL,
      seed INTEGER NOT NULL,
      tx_vol REAL NOT NULL,
      aov_vol REAL NOT NULL,
      food_vol REAL NOT NULL,
      rent_vol REAL NOT NULL,
      capex_vol REAL NOT NULL,
      p5_npv REAL NOT NULL,
      p10_npv REAL NOT NULL,
      p25_npv REAL NOT NULL,
      median_npv REAL NOT NULL,
      p75_npv REAL NOT NULL,
      p90_npv REAL NOT NULL,
      p95_npv REAL NOT NULL,
      prob_npv_below_zero REAL NOT NULL,
      prob_cash_shortfall REAL NOT NULL,
      mean_irr REAL NOT NULL,
      histogram_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS synthetic_datasets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT NOT NULL UNIQUE,
      dataset_version INTEGER NOT NULL DEFAULT 1,
      domain TEXT NOT NULL,
      module TEXT NOT NULL,
      scenario TEXT NOT NULL,
      seed INTEGER NOT NULL,
      target_records INTEGER NOT NULL,
      generated_records INTEGER NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'RUNNING',
      generation_ms INTEGER NOT NULL DEFAULT 0,
      insertion_ms INTEGER NOT NULL DEFAULT 0,
      rows_per_sec REAL NOT NULL DEFAULT 0,
      quality_score REAL NOT NULL DEFAULT 0,
      validation_json TEXT NOT NULL DEFAULT '{}',
      config_json TEXT NOT NULL DEFAULT '{}',
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS synthetic_test_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_code TEXT NOT NULL UNIQUE,
      total_tests INTEGER NOT NULL,
      passed_tests INTEGER NOT NULL,
      failed_tests INTEGER NOT NULL,
      total_duration_ms INTEGER NOT NULL,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS strategic_initiatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      problem_title TEXT NOT NULL,
      root_cause TEXT NOT NULL,
      affected_area TEXT NOT NULL,
      financial_impact_idr REAL NOT NULL DEFAULT 0,
      solution_title TEXT NOT NULL,
      owner TEXT NOT NULL,
      target_kpi TEXT NOT NULL,
      expected_lift_desc TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'HIGH',
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS'
    );

    CREATE TABLE IF NOT EXISTS kpi_framework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kpi_code TEXT NOT NULL UNIQUE,
      kpi_name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      target_value REAL NOT NULL,
      warning_threshold REAL NOT NULL,
      critical_threshold REAL NOT NULL,
      direction TEXT NOT NULL DEFAULT 'HIGHER_BETTER',
      formula_ref TEXT NOT NULL,
      owner TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shareholders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shareholder_name TEXT NOT NULL,
      investor_type TEXT NOT NULL,
      ownership_pct REAL NOT NULL,
      paid_in_capital_idr REAL NOT NULL,
      dividend_policy_pct REAL NOT NULL DEFAULT 0,
      entry_date TEXT NOT NULL DEFAULT '2026-01-01'
    );

    CREATE TABLE IF NOT EXISTS historical_actuals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL UNIQUE,
      active_outlets INTEGER NOT NULL,
      transactions INTEGER NOT NULL,
      net_revenue_idr REAL NOT NULL,
      food_cost_idr REAL NOT NULL,
      labor_cost_idr REAL NOT NULL,
      rent_cost_idr REAL NOT NULL,
      ebitda_idr REAL NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'POS_HISTORICAL_IMPORT'
    );

    CREATE TABLE IF NOT EXISTS data_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_code TEXT NOT NULL UNIQUE,
      source_name TEXT NOT NULL,
      category TEXT NOT NULL,
      refresh_cadence TEXT NOT NULL,
      owner TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'VERIFIED',
      last_sync_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS budget_targets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL UNIQUE,
      budget_revenue_idr REAL NOT NULL,
      budget_cogs_idr REAL NOT NULL,
      budget_opex_idr REAL NOT NULL,
      budget_ebitda_idr REAL NOT NULL,
      owner TEXT NOT NULL DEFAULT 'FP&A Lead'
    );

    CREATE TABLE IF NOT EXISTS fiscal_reconciliations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year INTEGER NOT NULL UNIQUE,
      commercial_ebt_idr REAL NOT NULL,
      positive_corrections_idr REAL NOT NULL DEFAULT 0,
      negative_corrections_idr REAL NOT NULL DEFAULT 0,
      taxable_income_idr REAL NOT NULL,
      tax_regime TEXT NOT NULL DEFAULT 'PASAL_31E_11PCT',
      effective_rate_pct REAL NOT NULL DEFAULT 11.0,
      calculated_cit_idr REAL NOT NULL,
      tax_credits_idr REAL NOT NULL DEFAULT 0,
      net_tax_payable_idr REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS investment_decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      decision_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      version_evaluated TEXT NOT NULL,
      scenario_evaluated TEXT NOT NULL,
      npv_idr REAL NOT NULL,
      irr_pct REAL NOT NULL,
      wacc_pct REAL NOT NULL,
      payback_months INTEGER NOT NULL,
      verdict TEXT NOT NULL CHECK(verdict IN ('PROCEED','PROCEED_WITH_CONDITIONS','HOLD','REASSESS','REJECT')),
      conditions_summary TEXT NOT NULL,
      decided_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS business_model_design (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      pricing_philosophy TEXT NOT NULL DEFAULT 'Accessible Everyday Value (IDR 45k–65k)',
      revenue_model_type TEXT NOT NULL DEFAULT 'Multi-Channel QSR + Corporate Catering',
      operating_archetype TEXT NOT NULL DEFAULT 'Central Kitchen Commissary + Express Outlets',
      target_ebitda_margin_pct REAL NOT NULL DEFAULT 22.0,
      primary_channel_strategy TEXT NOT NULL DEFAULT 'Direct Dine-In & QR Loyalty (>= 70% Mix)',
      expansion_cadence TEXT NOT NULL DEFAULT 'Staged 3–4 Month Gate-Verified Rollout',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS business_lifecycle_phases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phase_code TEXT NOT NULL UNIQUE,
      phase_name TEXT NOT NULL,
      start_month INTEGER NOT NULL,
      end_month INTEGER NOT NULL,
      strategic_focus TEXT NOT NULL,
      gate_metric TEXT NOT NULL,
      target_margin_pct REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS period_locks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL UNIQUE,
      is_locked INTEGER NOT NULL DEFAULT 0,
      locked_by TEXT NOT NULL DEFAULT 'Finance Controller',
      locked_at TEXT NOT NULL DEFAULT (datetime('now')),
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS taxpayer_profile (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      npwp TEXT NOT NULL DEFAULT '01.234.567.8-019.000',
      legal_name TEXT NOT NULL DEFAULT 'PT Nusa Kuliner Cepat',
      pkp_status TEXT NOT NULL DEFAULT 'NON_PKP_PBJT_OBJECT',
      active_tax_regime TEXT NOT NULL DEFAULT 'AUTO_UMKM_TO_PASAL_31E',
      turnover_threshold_idr REAL NOT NULL DEFAULT 4800000000,
      fiscal_year_start_month INTEGER NOT NULL DEFAULT 1,
      healthy_margin_threshold REAL NOT NULL DEFAULT 20.0,
      watch_margin_threshold REAL NOT NULL DEFAULT 14.0,
      healthy_bep_threshold REAL NOT NULL DEFAULT 115.0,
      watch_bep_threshold REAL NOT NULL DEFAULT 95.0
    );

    CREATE TABLE IF NOT EXISTS tax_calendar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL,
      tax_code TEXT NOT NULL,
      due_day INTEGER NOT NULL,
      filing_status TEXT NOT NULL DEFAULT 'OPEN' CHECK(filing_status IN ('OPEN','FILED','EXTENDED')),
      payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','PAID')),
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(period_ym, tax_code)
    );

    CREATE TABLE IF NOT EXISTS workforce_shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      shift_date TEXT NOT NULL,
      shift_name TEXT NOT NULL,
      scheduled_hours REAL NOT NULL DEFAULT 8.0,
      overtime_hours REAL NOT NULL DEFAULT 0.0,
      attendance_status TEXT NOT NULL DEFAULT 'PRESENT' CHECK(attendance_status IN ('PRESENT','LATE','ABSENT','LEAVE')),
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS custom_scenario_config (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      tx_mult REAL NOT NULL DEFAULT 1.0,
      aov_mult REAL NOT NULL DEFAULT 1.0,
      food_cost_delta_pct REAL NOT NULL DEFAULT 0.0,
      labor_mult REAL NOT NULL DEFAULT 1.0,
      rent_mult REAL NOT NULL DEFAULT 1.0,
      capex_mult REAL NOT NULL DEFAULT 1.0,
      wacc_delta_pct REAL NOT NULL DEFAULT 0.0,
      notes TEXT NOT NULL DEFAULT 'Custom user-configured scenario drivers'
    );

    CREATE TABLE IF NOT EXISTS cost_engine_config (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      variable_labor_share_pct REAL NOT NULL DEFAULT 25.0,
      variable_util_share_pct REAL NOT NULL DEFAULT 45.0,
      marketing_variable_pct REAL NOT NULL DEFAULT 30.0,
      maintenance_monthly_per_outlet_idr REAL NOT NULL DEFAULT 2500000,
      promo_discount_cap_pct REAL NOT NULL DEFAULT 5.0
    );
  `);

  // Ensure organizations control panel columns exist
  const orgCols = new Set((db.prepare(`PRAGMA table_info(organizations)`).all() as Array<{ name: string }>).map((c) => c.name));
  if (!orgCols.has('model_locked')) {
    db.exec(`ALTER TABLE organizations ADD COLUMN model_locked INTEGER NOT NULL DEFAULT 0`);
  }
  if (!orgCols.has('reporting_mode')) {
    db.exec(`ALTER TABLE organizations ADD COLUMN reporting_mode TEXT NOT NULL DEFAULT 'FORECAST'`);
  }

  const faCols = new Set((db.prepare(`PRAGMA table_info(fixed_assets)`).all() as Array<{ name: string }>).map((c) => c.name));
  if (!faCols.has('is_model_incremental')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN is_model_incremental INTEGER NOT NULL DEFAULT 0`);
  }
  if (!faCols.has('opening_month')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN opening_month INTEGER NOT NULL DEFAULT 1`);
  }
  if (!faCols.has('location_name')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN location_name TEXT NOT NULL DEFAULT 'Outlet Floor'`);
  }
  if (!faCols.has('ownership_type')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN ownership_type TEXT NOT NULL DEFAULT 'OWNED'`);
  }
  if (!faCols.has('approval_status')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'APPROVED'`);
  }
  if (!faCols.has('budget_idr')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN budget_idr REAL NOT NULL DEFAULT 0`);
  }
  if (!faCols.has('disposal_status')) {
    db.exec(`ALTER TABLE fixed_assets ADD COLUMN disposal_status TEXT NOT NULL DEFAULT 'IN_SERVICE'`);
  }

  const ensureCols = (table: string, colsToAdd: Array<[string, string]>) => {
    const existing = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name));
    for (const [col, def] of colsToAdd) {
      if (!existing.has(col)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
      }
    }
  };

  ensureCols('market_feasibility', [
    ['geographic_market', `TEXT NOT NULL DEFAULT 'Greater Indonesia Metro'`],
    ['target_market', `TEXT NOT NULL DEFAULT 'Urban Middle-Income QSR Diners'`],
    ['source_ref', `TEXT NOT NULL DEFAULT 'Euromonitor & Internal Foot-Traffic Audit'`],
    ['data_owner', `TEXT NOT NULL DEFAULT 'Strategy & Growth'`],
    ['reliability_score', `REAL NOT NULL DEFAULT 88.0`],
    ['validation_status', `TEXT NOT NULL DEFAULT 'VERIFIED'`],
  ]);
  ensureCols('benchmarks', [
    ['historical_benchmark', `REAL NOT NULL DEFAULT 0`],
    ['data_owner', `TEXT NOT NULL DEFAULT 'FP&A Lead'`],
    ['validation_status', `TEXT NOT NULL DEFAULT 'VERIFIED'`],
  ]);
  ensureCols('location_candidates', [['notes', `TEXT NOT NULL DEFAULT ''`]]);
  ensureCols('outlets', [
    ['operating_hours', `TEXT NOT NULL DEFAULT '10:00 - 22:00 (12h)'`],
    ['table_turnover', `REAL NOT NULL DEFAULT 4.2`],
    ['monthly_maintenance_idr', `REAL NOT NULL DEFAULT 2500000`],
    ['notes', `TEXT NOT NULL DEFAULT ''`],
  ]);
  ensureCols('promotions', [
    ['promo_code', `TEXT NOT NULL DEFAULT 'PROMO'`],
    ['min_spend_idr', `REAL NOT NULL DEFAULT 50000`],
    ['start_date', `TEXT NOT NULL DEFAULT '2026-01-01'`],
    ['end_date', `TEXT NOT NULL DEFAULT '2026-12-31'`],
  ]);
  ensureCols('daily_checklists', [
    ['opening_checklist_pct', `REAL NOT NULL DEFAULT 100`],
    ['closing_checklist_pct', `REAL NOT NULL DEFAULT 100`],
    ['cash_opening_idr', `REAL NOT NULL DEFAULT 2500000`],
    ['daily_tx_count', `INTEGER NOT NULL DEFAULT 0`],
    ['daily_traffic', `INTEGER NOT NULL DEFAULT 0`],
    ['staff_present_count', `INTEGER NOT NULL DEFAULT 6`],
    ['daily_opex_idr', `REAL NOT NULL DEFAULT 0`],
    ['daily_waste_idr', `REAL NOT NULL DEFAULT 0`],
    ['maintenance_log', `TEXT NOT NULL DEFAULT 'All equipment operational'`],
  ]);
  ensureCols('purchase_orders', [
    ['requisition_code', `TEXT NOT NULL DEFAULT 'PR-AUTO'`],
    ['approval_status', `TEXT NOT NULL DEFAULT 'APPROVED'`],
    ['approved_by', `TEXT NOT NULL DEFAULT 'Head of Ops'`],
    ['invoice_number', `TEXT NOT NULL DEFAULT ''`],
    ['return_amount_idr', `REAL NOT NULL DEFAULT 0`],
    ['notes', `TEXT NOT NULL DEFAULT ''`],
  ]);
  ensureCols('recipes', [
    ['recipe_version', `TEXT NOT NULL DEFAULT 'v1.0'`],
    ['standard_portion_g', `REAL NOT NULL DEFAULT 320`],
  ]);
  ensureCols('stock_movements', [
    ['responsible_employee', `TEXT NOT NULL DEFAULT 'Kitchen Crew'`],
    ['waste_reason', `TEXT NOT NULL DEFAULT ''`],
    ['target_outlet_id', `INTEGER`],
  ]);
  ensureCols('pos_transactions', [
    ['customer_code', `TEXT NOT NULL DEFAULT 'WALK-IN'`],
    ['tax_treatment', `TEXT NOT NULL DEFAULT 'PBJT_10'`],
    ['reconciled', `INTEGER NOT NULL DEFAULT 1`],
  ]);
  ensureCols('journal_entries', [
    ['approval_status', `TEXT NOT NULL DEFAULT 'APPROVED'`],
    ['approved_by', `TEXT NOT NULL DEFAULT 'Finance Controller'`],
    ['attachment_ref', `TEXT NOT NULL DEFAULT ''`],
    ['is_recurring', `INTEGER NOT NULL DEFAULT 0`],
  ]);
  ensureCols('data_sources', [
    ['source_url', `TEXT NOT NULL DEFAULT 'internal://ibofip_qsr.db'`],
    ['collection_date', `TEXT NOT NULL DEFAULT '2026-12-01'`],
    ['reliability_level', `TEXT NOT NULL DEFAULT 'HIGH'`],
    ['data_type', `TEXT NOT NULL DEFAULT 'ACTUAL'`],
    ['version_tag', `TEXT NOT NULL DEFAULT 'v1.0'`],
  ]);
  ensureCols('monte_carlo_runs', [
    ['distribution_type', `TEXT NOT NULL DEFAULT 'NORMAL'`],
    ['correlation_strength', `REAL NOT NULL DEFAULT 0.25`],
  ]);
  ensureCols('business_assumptions', [
    ['module_code', `TEXT NOT NULL DEFAULT 'MOD-06'`],
    ['submodule_name', `TEXT NOT NULL DEFAULT 'General'`],
    ['source_ref', `TEXT NOT NULL DEFAULT 'Master Financial Workbook'`],
    ['notes', `TEXT NOT NULL DEFAULT ''`],
  ]);

  // Backfill module_code & submodule_name for baseline assumption keys if uncategorized
  const moduleMapping: Array<[string, string, string]> = [
    ['promo_discount_pct', 'MOD-03', '3.8 Discount Management'],
    ['annual_price_inflation', 'MOD-03', '3.7 Weighted Average Selling Price'],
    ['annual_wage_growth', 'MOD-04', '4D.2 Payroll & Wage Escalation'],
    ['waste_rate_pct', 'MOD-05', '5.8 Waste & Spoilage Control'],
    ['base_food_cost_pct', 'MOD-06', '6.1 COGS Engine'],
    ['packaging_per_tx', 'MOD-06', '6.2 Packaging & Consumables'],
    ['corporate_opex_monthly', 'MOD-06', '6.3 HQ Corporate Opex'],
    ['corporate_opex_growth_annual', 'MOD-06', '6.4 Opex Escalation'],
    ['rent_escalation_annual', 'MOD-06', '6.5 Lease Escalation'],
    ['dso_days', 'MOD-08', '8.4 Working Capital (AR / Aggregator)'],
    ['dio_days', 'MOD-08', '8.4 Working Capital (Inventory)'],
    ['dpo_days', 'MOD-08', '8.4 Working Capital (Supplier AP)'],
    ['initial_cash_equity', 'MOD-09', '9.3 Equity Capitalization'],
    ['useful_life_months', 'MOD-09', '9.2 Straight-Line Depreciation'],
    ['risk_free_rate', 'MOD-11', '11.2 Cost of Equity (CAPM)'],
    ['equity_risk_premium', 'MOD-11', '11.2 Cost of Equity (CAPM)'],
    ['beta_unlevered', 'MOD-11', '11.2 Sector Beta'],
    ['pre_tax_cost_of_debt', 'MOD-11', '11.1 WACC Debt Cost'],
    ['target_debt_weight', 'MOD-11', '11.1 Target Capital Structure'],
    ['terminal_growth_rate', 'MOD-11', '11.3 Terminal Growth Rate (g)'],
  ];
  const updModuleStmt = db.prepare(`UPDATE business_assumptions SET module_code = ?, submodule_name = ? WHERE param_key = ? AND module_code = 'MOD-06' AND submodule_name = 'General'`);
  for (const [key, mod, sub] of moduleMapping) {
    updModuleStmt.run(mod, sub, key);
  }
  const existingAssumpCount = (db.prepare(`SELECT COUNT(*) as c FROM business_assumptions`).get() as { c: number }).c;
  if (existingAssumpCount > 0) {
    const insExtra = db.prepare(`
      INSERT OR IGNORE INTO business_assumptions (param_key, param_name, param_value, unit, source_classification, category, module_code, submodule_name, effective_period, responsible_user, verification_status, source_ref, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const extraDefaults: Array<[string, string, number, string, string, string, string, string, string, string, string, string, string]> = [
      ['target_ebitda_margin_pct', 'Consolidated Target EBITDA Margin', 22.0, '% Net Sales', 'ASSUMPTION', 'Strategy', 'MOD-01', '1.8 Strategic Objective Management', 'M1-M36', 'CEO / Owner', 'VERIFIED', '16_KPI_Framework', 'Long-term consolidated QSR operating margin target'],
      ['market_penetration_target_pct', 'Target SOM Penetration of SAM', 2.25, '% SAM', 'ASSUMPTION', 'Market', 'MOD-02', '2A.6 TAM / SAM / SOM', 'M1-M36', 'Strategy Lead', 'VERIFIED', '08_Market_Sizing', '36-month serviceable obtainable market capture'],
      ['foot_traffic_conversion_pct', 'Walk-In Foot Traffic Conversion Rate', 8.2, '% Footfall', 'ASSUMPTION', 'Commercial', 'MOD-03', '3.2 Customer Conversion Engine', 'M1-M36', 'Commercial Lead', 'VERIFIED', '22_Foot_Traffic', 'Passerby to paying customer conversion'],
      ['ramp_up_floor_pct', 'Outlet Month-1 Ramp-Up Opening Floor', 62.0, '% Mature Tx', 'ASSUMPTION', 'Operations', 'MOD-04', '4A.6 Outlet Ramp-Up Curve', 'M1-M6', 'COO', 'VERIFIED', '31_Outlet_Ramp', 'Initial volume ratio at outlet opening month'],
      ['operating_hours_per_day', 'Standard Outlet Daily Operating Hours', 12.0, 'Hours / Day', 'INPUT', 'Operations', 'MOD-04', '4A.5 Outlet Operating Hours', 'M1-M36', 'Outlet Ops', 'VERIFIED', '30_Outlet_Profile', 'Used for daily kitchen throughput cap'],
      ['safety_stock_cover_days', 'Central Warehouse Safety Stock Cover', 5.0, 'Days', 'INPUT', 'Inventory', 'MOD-05', '5.5 Safety Stock & Reorder', 'M1-M36', 'Supply Chain', 'VERIFIED', '45_Inventory_Control', 'Minimum buffer days before procurement alert'],
      ['cash_variance_tolerance_idr', 'Daily Cashier Drawer Variance Tolerance', 25000, 'IDR / Shift', 'INPUT', 'Accounting', 'MOD-07', '7A.3 Cashier Variance Control', 'M1-M36', 'Finance Controller', 'VERIFIED', '68_Cash_Control', 'Threshold above which shift incident is flagged'],
      ['umkm_turnover_cap_idr', 'PP 55/2022 UMKM Final Tax Turnover Cap', 4800000000, 'IDR / Year', 'SOURCE-DERIVED', 'Tax', 'MOD-10', '10.4 PPh Final UMKM Threshold', 'M1-M36', 'Tax Lead', 'VERIFIED', 'PP No. 55/2022', 'Annual gross revenue cap before Pasal 31E CIT switch'],
      ['expansion_min_cash_gate_idr', 'Minimum Cash Gate Before New Store CapEx', 450000000, 'IDR', 'INPUT', 'Expansion', 'MOD-12', '12.4 Expansion Liquidity Gate', 'M1-M36', 'Finance Controller', 'VERIFIED', '101_Expansion_Gates', 'Minimum cash buffer required to approve new outlet'],
      ['risk_contingency_reserve_pct', 'CapEx & Rollout Risk Contingency Buffer', 2.0, '% CapEx', 'ASSUMPTION', 'Risk', 'MOD-13', '13.4 Risk Mitigation Buffer', 'M1-M36', 'Risk Committee', 'VERIFIED', '110_Risk_Register', 'Advisory contingency reserve for rollout overruns'],
      ['audit_trail_retention_days', 'Audit Log & Financial Record Retention', 1095, 'Days', 'INPUT', 'Governance', 'MOD-14', '14C.2 Audit Trail Governance', 'M1-M36', 'Compliance', 'VERIFIED', '125_Governance', '3-year minimum audit trail retention window'],
    ];
    for (const row of extraDefaults) insExtra.run(...row);
  }

  // Idempotent migration to add synthetic isolation columns on existing business tables
  const taggedTables = [
    'outlets',
    'products',
    'sales_channels',
    'promotions',
    'employees',
    'daily_checklists',
    'ingredients',
    'recipes',
    'suppliers',
    'purchase_orders',
    'stock_movements',
    'pos_transactions',
    'journal_entries',
    'fixed_assets',
    'loans',
    'tax_records',
    'risk_register',
    'monte_carlo_runs',
    'business_assumptions',
    'market_feasibility',
    'location_candidates',
    'benchmarks',
    'strategy_canvas_blocks',
    'strategic_initiatives',
    'kpi_framework',
    'shareholders',
    'historical_actuals',
    'data_sources',
    'budget_targets',
    'fiscal_reconciliations',
    'investment_decisions',
    'business_lifecycle_phases',
    'period_locks',
    'tax_calendar',
    'workforce_shifts',
  ];

  for (const tbl of taggedTables) {
    const cols = db.prepare(`PRAGMA table_info(${tbl})`).all() as Array<{ name: string }>;
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('is_synthetic')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 0`);
    }
    if (!colNames.has('synthetic_batch_id')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN synthetic_batch_id TEXT`);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_pos_tx_synth ON pos_transactions(is_synthetic, synthetic_batch_id, tx_date);
    CREATE INDEX IF NOT EXISTS idx_pos_tx_period ON pos_transactions(period_ym, outlet_id);
    CREATE INDEX IF NOT EXISTS idx_je_synth ON journal_entries(is_synthetic, synthetic_batch_id, entry_date);
    CREATE INDEX IF NOT EXISTS idx_je_status ON journal_entries(status);
    CREATE INDEX IF NOT EXISTS idx_sm_synth ON stock_movements(is_synthetic, synthetic_batch_id);
    CREATE INDEX IF NOT EXISTS idx_po_synth ON purchase_orders(is_synthetic, synthetic_batch_id);
  `);

  const orgCount = db.prepare('SELECT COUNT(*) as c FROM organizations').get() as { c: number };
  if (orgCount.c === 0) {
    seedInitialData();
  } else {
    seedSystemMetadataIfMissing();
  }
}

function seedSystemMetadataIfMissing(): void {
  const tx = db.transaction(() => {
    const orgCount = db.prepare('SELECT COUNT(*) as c FROM organizations').get() as { c: number };
    if (orgCount.c === 0) {
      db.prepare(`
        INSERT INTO organizations (name, legal_entity, business_category, restaurant_concept, currency, forecast_start_date, forecast_months, active_scenario, calculation_version)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'NusaQSR Group',
        'PT Nusa Kuliner Cepat',
        'Quick Service Restaurant (QSR)',
        'Modern Indonesian Flame-Grilled Rice & Chicken Bowl QSR',
        'IDR',
        '2026-01-01',
        36,
        'BASE',
        'IMPROVED'
      );
    }

    const insertSheet = db.prepare(`
      INSERT OR IGNORE INTO source_worksheets (sheet_code, sheet_name, module_code, module_name, row_count, col_count, non_empty_cells, formula_count, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of SOURCE_WORKSHEETS_97) {
      insertSheet.run(s.sheet_code, s.sheet_name, s.module_code, s.module_name, s.row_count, s.col_count, s.non_empty_cells, s.formula_count, s.status, s.notes);
    }

    const insertFormula = db.prepare(`
      INSERT OR IGNORE INTO formula_registry (formula_id, workbook_name, source_sheet, source_cell, original_formula, original_cached_value, input_dependencies, output_metric, calculation_category, original_fn, improved_fn, improvement_note, validation_case, expected_result, actual_result, difference, difference_pct, migration_status, verification_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const f of CORE_FORMULA_REGISTRY) {
      insertFormula.run(
        f.formula_id, f.workbook_name, f.source_sheet, f.source_cell,
        f.original_formula, f.original_cached_value, f.input_dependencies,
        f.output_metric, f.calculation_category, f.original_fn, f.improved_fn,
        f.improvement_note, f.validation_case, f.original_cached_value,
        f.original_cached_value, 0, 0, f.migration_status, 'PASS'
      );
    }

    const insertCoa = db.prepare(`
      INSERT OR IGNORE INTO chart_of_accounts (account_code, account_name, account_type, normal_balance)
      VALUES (?, ?, ?, ?)
    `);
    const coa: Array<[string, string, string, string]> = [
      ['1101', 'Cash & Bank Operating', 'ASSET', 'DEBIT'],
      ['1102', 'Aggregator Accounts Receivable', 'ASSET', 'DEBIT'],
      ['1201', 'Food & Beverage Inventory', 'ASSET', 'DEBIT'],
      ['1501', 'Outlet Fit-Out & Equipment (Fixed Assets)', 'ASSET', 'DEBIT'],
      ['1509', 'Accumulated Depreciation', 'ASSET', 'CREDIT'],
      ['2101', 'Accounts Payable — Suppliers', 'LIABILITY', 'CREDIT'],
      ['2201', 'PBJT & Tax Payable', 'LIABILITY', 'CREDIT'],
      ['2301', 'Term Loan Debt', 'LIABILITY', 'CREDIT'],
      ['3101', 'Paid-In Share Capital', 'EQUITY', 'CREDIT'],
      ['3201', 'Retained Earnings', 'EQUITY', 'CREDIT'],
      ['4101', 'Gross Food & Beverage Sales', 'REVENUE', 'CREDIT'],
      ['4109', 'Sales Discounts & Refunds', 'REVENUE', 'DEBIT'],
      ['5101', 'Food & Ingredient COGS', 'COGS', 'DEBIT'],
      ['5102', 'Packaging & Channel Commissions', 'COGS', 'DEBIT'],
      ['5103', 'Inventory Waste & Shrinkage Loss', 'COGS', 'DEBIT'],
      ['6101', 'Store Labor & Employer Load', 'OPEX', 'DEBIT'],
      ['6102', 'Outlet Lease Rent', 'OPEX', 'DEBIT'],
      ['6103', 'Utilities & Store Maintenance', 'OPEX', 'DEBIT'],
      ['6104', 'Marketing & Corporate Overhead', 'OPEX', 'DEBIT'],
      ['6201', 'Depreciation Expense', 'OPEX', 'DEBIT'],
      ['7101', 'Interest Expense', 'OPEX', 'DEBIT'],
      ['8101', 'Income Tax Expense (PPh Final / CIT)', 'TAX', 'DEBIT'],
    ];
    for (const c of coa) insertCoa.run(...c);

    const insertTaxRule = db.prepare(`
      INSERT OR IGNORE INTO tax_rules (tax_code, tax_name, jurisdiction, taxpayer_type, tax_object, tax_base_desc, rate_pct, effective_date, eligibility_condition, applicability_status, regulatory_source, rule_version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTaxRule.run('PBJT', 'PBJT Makanan & Minuman (Restoran)', 'DKI Jakarta / Kota Madya', 'QSR Operator', 'Dine-in & Takeaway F&B Sales', 'Net F&B Sales Revenue (excl. tax)', 10.0, '2024-01-05', 'Local Pemda Perda verification per outlet municipality required', 'REVIEW_REQUIRED', 'UU HKPD No. 1/2022 & Perda Daerah', 'v2.1');
    insertTaxRule.run('PPN_CHECK', 'PPN (VAT) Applicability Check', 'National (DJP)', 'PKP / Non-PKP', 'Non-PBJT Goods / Catering Threshold', 'Taxable Deliveries outside PBJT Object', 11.0, '2025-01-01', 'F&B served at restaurant is PBJT object (NOT PPN); verify catering/packaged B2B exemptions', 'PENDING_VERIFICATION', 'UU HPP / UU PPN Pasal 4A', 'v1.4');
    insertTaxRule.run('PPH_FINAL_UMKM', 'PPh Final UMKM 0.5%', 'National (DJP)', 'PT / UMKM < IDR 4.8B/yr', 'Gross Business Turnover', 'Gross Revenue up to IDR 4.8B/yr (4-yr PT limit)', 0.5, '2022-12-20', 'Verify cumulative annual gross turnover <= IDR 4.8B and entity eligibility window', 'VERIFIED_APPLICABLE', 'PP No. 55 Tahun 2022', 'v2.0');
    insertTaxRule.run('PPH_21', 'PPh Pasal 21 Karyawan (TER)', 'National (DJP)', 'Employer Withholder', 'Employee Salaries & Allowances', 'Gross Monthly Payroll (TER Category A/B/C)', 3.2, '2024-01-01', 'Applicable to all active outlet & HQ payroll above PTKP', 'VERIFIED_APPLICABLE', 'PP 58/2023 & PMK 168/2023', 'v1.2');
    insertTaxRule.run('PPH_23', 'PPh Pasal 23 Jasa', 'National (DJP)', 'Corporate Withholder', 'Marketing Agency & Maintenance Services', 'Gross Service Fee', 2.0, '2022-01-01', 'Withheld on vendor service invoices', 'VERIFIED_APPLICABLE', 'UU PPh Pasal 23', 'v1.0');
    insertTaxRule.run('PPH_4_2', 'PPh Final Pasal 4(2) Sewa Outlet', 'National (DJP)', 'Corporate Tenant', 'Land & Building Lease Rent', 'Gross Annual/Monthly Lease Payment', 10.0, '2022-01-01', 'Mandatory withholding on commercial outlet leases', 'VERIFIED_APPLICABLE', 'PP No. 34 Tahun 2017', 'v1.0');
    insertTaxRule.run('CORP_TAX', 'PPh Badan (Corporate Income Tax)', 'National (DJP)', 'Corporate Entity > IDR 4.8B', 'Taxable Net Profit (EBT)', '22% Standard / 11% Pasal 31E Discounted Band', 22.0, '2022-01-01', 'Triggers automatically when annual turnover exceeds IDR 4.8B UMKM threshold', 'VERIFIED_APPLICABLE', 'UU HPP Pasal 17 & 31E', 'v1.5');

    const insertGate = db.prepare(`
      INSERT OR IGNORE INTO expansion_gates (gate_name, metric_key, threshold_desc, min_value)
      VALUES (?, ?, ?, ?)
    `);
    insertGate.run('Existing Store EBITDA Margin Stability', 'avg_store_ebitda_margin', '>= 18.0% across active outlets', 18.0);
    insertGate.run('Minimum Cash Liquidity Buffer', 'min_cash_balance_idr', '>= IDR 450,000,000 runway reserve', 450000000);
    insertGate.run('Expansion Incremental NPV', 'expansion_npv_idr', '> IDR 0 positive NPV at WACC', 1);
    insertGate.run('Operating Capacity Utilization', 'avg_capacity_utilization', '>= 65.0% mature store load', 65.0);

    db.prepare(`
      INSERT OR IGNORE INTO central_kitchen_config (id, active, capex_idr, monthly_opex_idr, food_cost_savings_pct, production_capacity_units, allocation_method)
      VALUES (1, 1, 420000000, 32000000, 3.2, 85000, 'REVENUE_PROPORTIONAL')
    `).run();

    db.prepare(`INSERT OR IGNORE INTO business_model_design (id) VALUES (1)`).run();
    db.prepare(`INSERT OR IGNORE INTO taxpayer_profile (id) VALUES (1)`).run();
    db.prepare(`INSERT OR IGNORE INTO custom_scenario_config (id) VALUES (1)`).run();
    db.prepare(`INSERT OR IGNORE INTO cost_engine_config (id) VALUES (1)`).run();

    const insertUser = db.prepare(`INSERT OR IGNORE INTO users (name, email, role, outlet_id) VALUES (?, ?, ?, ?)`);
    insertUser.run('Hendra Wijaya', 'owner@nusaqsr.id', 'OWNER', null);
    insertUser.run('Nadya Putri', 'coo@nusaqsr.id', 'MANAGEMENT', null);
    insertUser.run('Budi Hartono', 'finance@nusaqsr.id', 'FINANCE', null);
    insertUser.run('Raka Pratama', 'raka.kemang@nusaqsr.id', 'OUTLET_MANAGER', null);
    insertUser.run('Sari Dewi', 'kasir.kemang@nusaqsr.id', 'CASHIER', null);
    insertUser.run('Adi Saputra', 'kitchen.kemang@nusaqsr.id', 'OPERATIONAL_STAFF', null);
  });
  tx();
}

export function resetAllBusinessDataToEmpty(): Record<string, number> {
  const tablesToClear = [
    'pos_transactions',
    'stock_movements',
    'purchase_orders',
    'daily_checklists',
    'journal_lines',
    'journal_entries',
    'tax_records',
    'employees',
    'recipes',
    'ingredients',
    'suppliers',
    'products',
    'sales_channels',
    'promotions',
    'fixed_assets',
    'loans',
    'outlets',
    'business_assumptions',
    'strategy_canvas_blocks',
    'market_feasibility',
    'location_candidates',
    'benchmarks',
    'risk_register',
    'monte_carlo_runs',
    'synthetic_datasets',
    'synthetic_test_runs',
    'strategic_initiatives',
    'kpi_framework',
    'shareholders',
    'historical_actuals',
    'data_sources',
    'budget_targets',
    'fiscal_reconciliations',
    'investment_decisions',
    'business_lifecycle_phases',
    'period_locks',
    'tax_calendar',
    'workforce_shifts',
    'audit_logs',
  ];

  const deletedCounts: Record<string, number> = {};
  const tx = db.transaction(() => {
    db.prepare('UPDATE users SET outlet_id = NULL').run();
    for (const tbl of tablesToClear) {
      const info = db.prepare(`DELETE FROM ${tbl}`).run();
      deletedCounts[tbl] = info.changes;
      try {
        db.prepare(`DELETE FROM sqlite_sequence WHERE name = ?`).run(tbl);
      } catch {
        // ignore if sqlite_sequence missing
      }
    }
    db.prepare('UPDATE central_kitchen_config SET active = 0 WHERE id = 1').run();
  });
  tx();
  return deletedCounts;
}

export function restoreBaselineSeedData(): void {
  resetAllBusinessDataToEmpty();
  seedSystemMetadataIfMissing();
  db.prepare('UPDATE central_kitchen_config SET active = 1 WHERE id = 1').run();
  seedBusinessBaselineData();
}

function seedInitialData(): void {
  seedSystemMetadataIfMissing();
  seedBusinessBaselineData();
}

function seedBusinessBaselineData(): void {
  const tx = db.transaction(() => {
    // Business Assumptions (Comprehensive across Modules 01–14)
    const insertAssumption = db.prepare(`
      INSERT INTO business_assumptions (param_key, param_name, param_value, unit, source_classification, category, module_code, submodule_name, effective_period, responsible_user, verification_status, source_ref, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const assumptions: Array<[string, string, number, string, string, string, string, string, string, string, string, string, string]> = [
      ['target_ebitda_margin_pct', 'Consolidated Target EBITDA Margin', 22.0, '% Net Sales', 'ASSUMPTION', 'Strategy', 'MOD-01', '1.8 Strategic Objective Management', 'M1-M36', 'CEO / Owner', 'VERIFIED', '16_KPI_Framework', 'Long-term consolidated QSR operating margin target'],
      ['market_penetration_target_pct', 'Target SOM Penetration of SAM', 2.25, '% SAM', 'ASSUMPTION', 'Market', 'MOD-02', '2A.6 TAM / SAM / SOM', 'M1-M36', 'Strategy Lead', 'VERIFIED', '08_Market_Sizing', '36-month serviceable obtainable market capture'],
      ['promo_discount_pct', 'Promotional Discount Depth', 3.0, '% Gross Sales', 'ASSUMPTION', 'Commercial', 'MOD-03', '3.8 Discount Management', 'M1-M36', 'Commercial Lead', 'VERIFIED', '26_Discount_Engine', 'Blended gross-to-net promotional discount rate'],
      ['annual_price_inflation', 'Menu Price Inflation Rate', 3.5, '% / Year', 'ASSUMPTION', 'Commercial', 'MOD-03', '3.7 Weighted Average Selling Price', 'Y2-Y3', 'Commercial Lead', 'VERIFIED', '25_Pricing_Engine', 'Annualized ASP adjustment across core bowls'],
      ['foot_traffic_conversion_pct', 'Walk-In Foot Traffic Conversion Rate', 8.2, '% Footfall', 'ASSUMPTION', 'Commercial', 'MOD-03', '3.2 Customer Conversion Engine', 'M1-M36', 'Commercial Lead', 'VERIFIED', '22_Foot_Traffic', 'Passerby to paying customer conversion'],
      ['annual_wage_growth', 'Annual Labor Wage Escalation', 6.5, '% / Year', 'ASSUMPTION', 'Workforce', 'MOD-04', '4D.2 Payroll & Wage Escalation', 'Y2-Y3', 'HR Lead', 'VERIFIED', '35_Workforce_Cost', 'Annual provincial UMR & store crew adjustment'],
      ['ramp_up_floor_pct', 'Outlet Month-1 Ramp-Up Opening Floor', 62.0, '% Mature Tx', 'ASSUMPTION', 'Operations', 'MOD-04', '4A.6 Outlet Ramp-Up Curve', 'M1-M6', 'COO', 'VERIFIED', '31_Outlet_Ramp', 'Initial volume ratio at outlet opening month'],
      ['operating_hours_per_day', 'Standard Outlet Daily Operating Hours', 12.0, 'Hours / Day', 'INPUT', 'Operations', 'MOD-04', '4A.5 Outlet Operating Hours', 'M1-M36', 'Outlet Ops', 'VERIFIED', '30_Outlet_Profile', 'Used for daily kitchen throughput cap'],
      ['waste_rate_pct', 'Inventory Shrinkage & Waste Rate', 2.5, '% Food Cost', 'ASSUMPTION', 'Inventory', 'MOD-05', '5.8 Waste & Spoilage Control', 'M1-M36', 'Supply Chain', 'VERIFIED', '47_Waste_Shrinkage', 'Spoilage & portion variance uplift on food cost'],
      ['safety_stock_cover_days', 'Central Warehouse Safety Stock Cover', 5.0, 'Days', 'INPUT', 'Inventory', 'MOD-05', '5.5 Safety Stock & Reorder', 'M1-M36', 'Supply Chain', 'VERIFIED', '45_Inventory_Control', 'Minimum buffer days before procurement alert'],
      ['base_food_cost_pct', 'Theoretical Food Cost Ratio', 33.66, '% Net Sales', 'SOURCE-DERIVED', 'COGS', 'MOD-06', '6.1 COGS Engine', 'M1-M36', 'Head Chef / Ops', 'VERIFIED', '38_Recipe_BOM', 'Weighted BOM theoretical food cost ratio'],
      ['packaging_per_tx', 'Average Packaging Cost per Transaction', 2450, 'IDR / Tx', 'INPUT', 'COGS', 'MOD-06', '6.2 Packaging & Consumables', 'M1-M36', 'Procurement', 'VERIFIED', '41_COGS_Engine', 'Fallback weighted disposable packaging unit cost'],
      ['corporate_opex_monthly', 'Headquarters Corporate Opex', 48000000, 'IDR / Month', 'ASSUMPTION', 'Opex', 'MOD-06', '6.3 HQ Corporate Opex', 'M1-M36', 'Finance Controller', 'VERIFIED', '42_Opex_Engine', 'HQ leadership, ERP, and central admin monthly cost'],
      ['corporate_opex_growth_annual', 'Annual Corporate Opex Escalation', 6.0, '% / Year', 'ASSUMPTION', 'Opex', 'MOD-06', '6.4 Opex Escalation', 'Y2-Y3', 'Finance Controller', 'VERIFIED', '42_Opex_Engine', 'Annual HQ administrative cost growth'],
      ['rent_escalation_annual', 'Annual Lease Rent Escalation', 5.0, '% / Year', 'INPUT', 'Opex', 'MOD-06', '6.5 Lease Escalation', 'Y2-Y3', 'Expansion Lead', 'VERIFIED', '44_Rent_Schedule', 'Annual commercial lease step-up rate'],
      ['cash_variance_tolerance_idr', 'Daily Cashier Drawer Variance Tolerance', 25000, 'IDR / Shift', 'INPUT', 'Accounting', 'MOD-07', '7A.3 Cashier Variance Control', 'M1-M36', 'Finance Controller', 'VERIFIED', '68_Cash_Control', 'Threshold above which shift incident is flagged'],
      ['dso_days', 'Days Sales Outstanding (Aggregator Settlement)', 4.0, 'Days', 'DERIVED', 'Working Capital', 'MOD-08', '8.4 Working Capital (AR / Aggregator)', 'M1-M36', 'Finance Controller', 'VERIFIED', '57_Working_Capital', 'Average aggregator settlement receivable days'],
      ['dio_days', 'Days Inventory Outstanding', 7.5, 'Days', 'DERIVED', 'Working Capital', 'MOD-08', '8.4 Working Capital (Inventory)', 'M1-M36', 'Supply Chain', 'VERIFIED', '57_Working_Capital', 'Average food & packaging inventory holding days'],
      ['dpo_days', 'Days Payable Outstanding (Supplier Terms)', 14.0, 'Days', 'INPUT', 'Working Capital', 'MOD-08', '8.4 Working Capital (Supplier AP)', 'M1-M36', 'Procurement', 'VERIFIED', '57_Working_Capital', 'Average vendor credit settlement days'],
      ['initial_cash_equity', 'Initial Paid-In Equity Capital', 2400000000, 'IDR', 'INPUT', 'Financing', 'MOD-09', '9.3 Equity Capitalization', 'M0', 'Owner', 'VERIFIED', '64_Equity', 'Seed paid-in capital at Month 1 launch'],
      ['useful_life_months', 'Standard Fit-out & Equipment Useful Life', 60, 'Months', 'ASSUMPTION', 'CapEx', 'MOD-09', '9.2 Straight-Line Depreciation', 'M1-M60', 'Finance Controller', 'VERIFIED', '61_Depreciation', 'Straight-line amortization horizon for store CapEx'],
      ['umkm_turnover_cap_idr', 'PP 55/2022 UMKM Final Tax Turnover Cap', 4800000000, 'IDR / Year', 'SOURCE-DERIVED', 'Tax', 'MOD-10', '10.4 PPh Final UMKM Threshold', 'M1-M36', 'Tax Lead', 'VERIFIED', 'PP No. 55/2022', 'Annual gross revenue cap before Pasal 31E CIT switch'],
      ['risk_free_rate', 'Indonesia 10Y Govt Bond Yield (Rf)', 6.75, '%', 'SOURCE-DERIVED', 'Valuation', 'MOD-11', '11.2 Cost of Equity (CAPM)', 'M1-M36', 'FP&A Lead', 'VERIFIED', '88_WACC_Engine', 'Sovereign 10Y IDR bond benchmark yield'],
      ['equity_risk_premium', 'Equity Risk Premium + Small Cap Spread', 8.5, '%', 'ASSUMPTION', 'Valuation', 'MOD-11', '11.2 Cost of Equity (CAPM)', 'M1-M36', 'FP&A Lead', 'VERIFIED', '88_WACC_Engine', 'Indonesian private QSR equity risk premium'],
      ['beta_unlevered', 'QSR Sector Beta', 1.05, 'Ratio', 'PROXY', 'Valuation', 'MOD-11', '11.2 Sector Beta', 'M1-M36', 'FP&A Lead', 'VERIFIED', '88_WACC_Engine', 'Relevered beta in CAPM cost of equity'],
      ['pre_tax_cost_of_debt', 'Commercial Bank Term Loan Cost of Debt', 10.5, '%', 'INPUT', 'Valuation', 'MOD-11', '11.1 WACC Debt Cost', 'M1-M36', 'Treasury', 'VERIFIED', '88_WACC_Engine', 'Blended commercial banking borrowing rate'],
      ['target_debt_weight', 'Target Debt Weight in Capital Structure', 30.0, '%', 'ASSUMPTION', 'Valuation', 'MOD-11', '11.1 Target Capital Structure', 'M1-M36', 'FP&A Lead', 'VERIFIED', '88_WACC_Engine', 'Target debt-to-total-capital ratio in WACC'],
      ['terminal_growth_rate', 'Terminal Perpetuity Growth Rate (g)', 3.5, '%', 'ASSUMPTION', 'Valuation', 'MOD-11', '11.3 Terminal Growth Rate (g)', 'Post-M36', 'FP&A Lead', 'VERIFIED', '89_DCF_Valuation', 'Long-term perpetual FCFF growth post Month 36'],
      ['expansion_min_cash_gate_idr', 'Minimum Cash Gate Before New Store CapEx', 450000000, 'IDR', 'INPUT', 'Expansion', 'MOD-12', '12.4 Expansion Liquidity Gate', 'M1-M36', 'Finance Controller', 'VERIFIED', '101_Expansion_Gates', 'Minimum cash buffer required to approve new outlet'],
      ['risk_contingency_reserve_pct', 'CapEx & Rollout Risk Contingency Buffer', 2.0, '% CapEx', 'ASSUMPTION', 'Risk', 'MOD-13', '13.4 Risk Mitigation Buffer', 'M1-M36', 'Risk Committee', 'VERIFIED', '110_Risk_Register', 'Advisory contingency reserve for rollout overruns'],
      ['audit_trail_retention_days', 'Audit Log & Financial Record Retention', 1095, 'Days', 'INPUT', 'Governance', 'MOD-14', '14C.2 Audit Trail Governance', 'M1-M36', 'Compliance', 'VERIFIED', '125_Governance', '3-year minimum audit trail retention window'],
    ];
    for (const a of assumptions) insertAssumption.run(...a);

    // Strategy Canvas Blocks
    const insertCanvas = db.prepare(`INSERT INTO strategy_canvas_blocks (block_key, block_title, items_json) VALUES (?, ?, ?)`);
    const canvasBlocks: Array<[string, string, string[]]> = [
      ['key_partners', 'Key Partners', ['Poultry & Rice Contract Farms', 'Cold-Chain Logistics Partner', 'GoFood / GrabFood / ShopeeFood', 'Mall & Commercial Landlords']],
      ['key_activities', 'Key Activities', ['Central Kitchen Prep & Marinating', 'High-Throughput Bowl Assembly', 'Multi-Channel Dispatch', 'Recipe Margin & Waste Control']],
      ['value_propositions', 'Value Propositions', ['Sub-3-Minute Flame-Grilled Quality', 'Consistent Standardized Taste Across Outlets', 'Accessible IDR 50k–60k Meal Ticket', 'Seamless Dine-in & Delivery Packaging']],
      ['customer_relationships', 'Customer Relationships', ['WhatsApp & QR Loyalty Ordering', 'Lunch Bundle Corporate Accounts', 'Aggregator Promo Retention']],
      ['customer_segments', 'Customer Segments', ['Urban Office Professionals (22–38)', 'University Students & Young Families', 'Corporate Catering Buyers']],
      ['key_resources', 'Key Resources', ['Central Kitchen Facility', 'Standardized POS & BOM ERP', 'Trained Store Managers', 'High-Footfall Locations']],
      ['channels', 'Channels', ['Dine-in Flagship & Express', 'Takeaway Counter', 'Own Direct Delivery', 'Food Aggregators', 'Corporate Catering']],
      ['cost_structure', 'Cost Structure', ['Food & Packaging COGS (~38-42%)', 'Aggregator & MDR Fees (~6-8%)', 'Outlet Labor & BPJS (~14%)', 'Outlet Lease Rent (~6-8%)']],
      ['revenue_streams', 'Revenue Streams', ['Core Bowl & Grill Meals', 'Beverage & Add-on Upsells', 'Catering Bulk Orders', 'Aggregator Delivery Tickets']],
    ];
    for (const cb of canvasBlocks) insertCanvas.run(cb[0], cb[1], JSON.stringify(cb[2]));

    // Market Feasibility
    const insertMarket = db.prepare(`
      INSERT INTO market_feasibility (segment_name, tam_idr, sam_idr, som_idr, market_growth_pct, penetration_pct, avg_order_value, purchase_freq_monthly, cac_idr, repeat_rate_pct, ltv_idr, feasibility_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMarket.run('Jabodetabek Urban Office QSR', 42000000000000, 6800000000000, 145000000000, 11.4, 2.13, 56500, 3.4, 42000, 46.0, 512000, 'FEASIBLE');
    insertMarket.run('Greater Bandung Campus & Creative Hub', 11500000000000, 2100000000000, 48000000000, 9.8, 2.28, 51000, 3.1, 35000, 43.5, 424000, 'FEASIBLE');
    insertMarket.run('Surabaya Central Business & Residential', 16200000000000, 2950000000000, 62000000000, 10.2, 2.10, 52000, 3.0, 38000, 42.0, 418000, 'FEASIBLE');

    // Location Candidates
    const insertLoc = db.prepare(`
      INSERT INTO location_candidates (location_name, city_zone, est_daily_foot_traffic, conversion_rate_pct, accessibility_score, target_density_score, competitor_proximity_score, monthly_rent_idr, capex_estimate_idr, composite_score, decision_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertLoc.run('Kemang Raya Shophouse', 'South Jakarta', 4800, 8.8, 9.1, 9.4, 7.8, 38000000, 650000000, 89.2, 'SELECTED');
    insertLoc.run('Senopati Compact Express', 'South Jakarta', 5200, 7.0, 8.8, 9.5, 7.2, 32000000, 480000000, 86.5, 'SELECTED');
    insertLoc.run('BSD Green Office Park', 'Tangerang', 4100, 8.3, 9.0, 8.9, 8.4, 26000000, 520000000, 87.4, 'SELECTED');
    insertLoc.run('Dago Commercial Strip', 'Bandung', 3900, 7.9, 8.5, 8.6, 8.1, 22000000, 470000000, 84.1, 'SELECTED');
    insertLoc.run('Gubeng Station Corridor', 'Surabaya', 4400, 7.5, 8.7, 8.3, 8.0, 24000000, 490000000, 83.6, 'SELECTED');
    insertLoc.run('Pantai Indah Kapuk Hub', 'North Jakarta', 5600, 7.6, 8.9, 9.1, 6.8, 45000000, 620000000, 81.9, 'PIPELINE');

    // Benchmarks
    const insertBench = db.prepare(`
      INSERT INTO benchmarks (metric_name, category, industry_benchmark, market_benchmark, target_value, unit, source_ref)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertBench.run('Food Cost % of Net Sales', 'COGS', 36.0, 35.0, 33.5, '%', '06_Industry_Benchmark');
    insertBench.run('Store Labor % of Net Sales', 'Workforce', 16.5, 15.0, 13.5, '%', '06_Industry_Benchmark');
    insertBench.run('Occupancy Rent % of Net Sales', 'Occupancy', 9.0, 8.0, 6.5, '%', '07_Market_Benchmark');
    insertBench.run('Store-Level EBITDA Margin', 'Profitability', 18.0, 20.5, 24.0, '%', '06_Industry_Benchmark');
    insertBench.run('Aggregator Channel Mix', 'Commercial', 35.0, 32.0, 26.0, '%', '07_Market_Benchmark');

    // 5 Modeled Outlets (capture IDs dynamically for FK safety)
    const insertOutlet = db.prepare(`
      INSERT INTO outlets (code, name, city, opening_month, status, seating_capacity, kitchen_capacity_hourly, operating_days_month, ramp_up_months, mature_daily_tx, base_aov_idr, monthly_rent_idr, monthly_utilities_idr, monthly_marketing_idr, initial_capex_idr, is_central_kitchen_linked, manager_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const o1 = Number(insertOutlet.run('OUT-01', 'Kemang Flagship', 'Jakarta Selatan', 1, 'ACTIVE', 48, 52, 30, 3, 420, 58000, 38000000, 11500000, 9500000, 650000000, 1, 'Raka Pratama').lastInsertRowid);
    const o2 = Number(insertOutlet.run('OUT-02', 'Senopati Express', 'Jakarta Selatan', 3, 'ACTIVE', 28, 45, 30, 3, 360, 55000, 32000000, 9200000, 8000000, 480000000, 1, 'Dina Kusuma').lastInsertRowid);
    const o3 = Number(insertOutlet.run('OUT-03', 'BSD City Hub', 'Tangerang', 6, 'ACTIVE', 44, 46, 30, 4, 340, 54000, 26000000, 9800000, 7500000, 520000000, 1, 'Fajar Nugroho').lastInsertRowid);
    const o4 = Number(insertOutlet.run('OUT-04', 'Bandung Dago', 'Bandung', 10, 'RAMPING', 40, 42, 30, 4, 310, 51000, 22000000, 8500000, 7000000, 470000000, 1, 'Sinta Maharani').lastInsertRowid);
    const o5 = Number(insertOutlet.run('OUT-05', 'Surabaya Gubeng', 'Surabaya', 14, 'RAMPING', 42, 44, 30, 4, 330, 52000, 24000000, 9000000, 7500000, 490000000, 1, 'Bagus Santoso').lastInsertRowid);
    const outletIds = [o1, o2, o3, o4, o5];

    db.prepare(`UPDATE users SET outlet_id = ? WHERE role IN ('OUTLET_MANAGER','CASHIER','OPERATIONAL_STAFF')`).run(o1);

    // Products
    const insertProduct = db.prepare(`
      INSERT INTO products (sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    const p1 = Number(insertProduct.run('SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 'Signature Bowls', 49000, 34.0, 2500).lastInsertRowid);
    const p2 = Number(insertProduct.run('SKU-02', 'Smoked Beef Brisket Rice Bowl', 'Signature Bowls', 64000, 22.0, 2800).lastInsertRowid);
    const p3 = Number(insertProduct.run('SKU-03', 'Crispy Chicken Karaage Matah Box', 'Value Boxes', 45000, 18.0, 2400).lastInsertRowid);
    const p4 = Number(insertProduct.run('SKU-04', 'Double Grill Sharing Platter', 'Sharing Meals', 112000, 8.0, 4200).lastInsertRowid);
    const p5 = Number(insertProduct.run('SKU-05', 'Iced Pandan Palm Sugar Latte', 'Beverages', 24000, 11.0, 1600).lastInsertRowid);
    const p6 = Number(insertProduct.run('SKU-06', 'Crispy Skin & Rempah Fries', 'Sides & Add-ons', 21000, 7.0, 1200).lastInsertRowid);

    // Sales Channels
    const insertChannel = db.prepare(`
      INSERT INTO sales_channels (code, name, mix_pct, commission_pct, payment_fee_pct, delivery_fee_idr)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertChannel.run('DINE_IN', 'Dine-in', 42.0, 0.0, 0.7, 0);
    insertChannel.run('TAKEAWAY', 'Takeaway Counter', 20.0, 0.0, 0.7, 0);
    insertChannel.run('OWN_DELIVERY', 'Own Direct Delivery', 8.0, 0.0, 1.0, 4500);
    insertChannel.run('AGGREGATOR', 'Food Aggregators (GoFood/Grab)', 26.0, 20.0, 0.0, 0);
    insertChannel.run('CATERING', 'Corporate Catering', 4.0, 0.0, 0.5, 1500);

    // Promotions
    const insertPromo = db.prepare(`
      INSERT INTO promotions (name, channel_code, discount_pct, incremental_tx_lift_pct, promo_cost_monthly_idr, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    insertPromo.run('Weekday Lunch Bundle 10%', 'DINE_IN', 10.0, 7.5, 4500000);
    insertPromo.run('Aggregator Flash Voucher', 'AGGREGATOR', 12.0, 11.0, 6200000);
    insertPromo.run('Corporate 20-Box Tier', 'CATERING', 8.0, 5.0, 1800000);

    // Employees
    const insertEmp = db.prepare(`
      INSERT INTO employees (code, name, role_title, outlet_id, base_salary_idr, employer_load_pct)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    outletIds.forEach((oid, idx) => {
      const n = idx + 1;
      insertEmp.run(`EMP-${n}01`, `Manager Store ${n}`, 'Outlet Manager', oid, 8500000, 11.24);
      insertEmp.run(`EMP-${n}02`, `Lead Grill ${n}`, 'Kitchen Supervisor', oid, 6200000, 11.24);
      insertEmp.run(`EMP-${n}03`, `Line Cook A${n}`, 'Line Cook', oid, 5100000, 11.24);
      insertEmp.run(`EMP-${n}04`, `Line Cook B${n}`, 'Line Cook', oid, 5100000, 11.24);
      insertEmp.run(`EMP-${n}05`, `Cashier Shift 1-${n}`, 'Cashier', oid, 4800000, 11.24);
      insertEmp.run(`EMP-${n}06`, `Cashier Shift 2-${n}`, 'Cashier', oid, 4800000, 11.24);
      if (idx < 3) {
        insertEmp.run(`EMP-${n}07`, `Crew Prep ${n}`, 'Service & Prep Crew', oid, 4600000, 11.24);
      }
    });

    // Ingredients
    const insertIng = db.prepare(`
      INSERT INTO ingredients (code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock, waste_rate_pct)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const i1 = Number(insertIng.run('ING-01', 'Boneless Chicken Thigh', 'kg', 54000, 680, 220, 120, 3.0).lastInsertRowid);
    const i2 = Number(insertIng.run('ING-02', 'US Shortplate Beef', 'kg', 128000, 240, 90, 50, 2.5).lastInsertRowid);
    const i3 = Number(insertIng.run('ING-03', 'Pandan Wangi Rice', 'kg', 15500, 1450, 400, 200, 1.5).lastInsertRowid);
    const i4 = Number(insertIng.run('ING-04', 'Signature Sambal & Marinade', 'kg', 38000, 320, 100, 50, 2.0).lastInsertRowid);
    const i5 = Number(insertIng.run('ING-05', 'Fresh Aromatics & Vegetables', 'kg', 22000, 210, 80, 40, 4.5).lastInsertRowid);
    const i6 = Number(insertIng.run('ING-06', 'Cooking Oil & Grill Butter', 'liter', 21000, 390, 120, 60, 2.0).lastInsertRowid);
    const i7 = Number(insertIng.run('ING-07', 'Arabica Espresso & Milk Base', 'liter', 32000, 180, 60, 30, 2.2).lastInsertRowid);
    const i8 = Number(insertIng.run('ING-08', 'Shoestring Fries Cut', 'kg', 29000, 260, 90, 45, 2.0).lastInsertRowid);

    // Recipes
    const insertRecipe = db.prepare(`INSERT INTO recipes (product_id, ingredient_id, qty_per_unit, yield_pct) VALUES (?, ?, ?, ?)`);
    insertRecipe.run(p1, i1, 0.16, 96.0);
    insertRecipe.run(p1, i3, 0.18, 98.5);
    insertRecipe.run(p1, i4, 0.06, 97.0);
    insertRecipe.run(p1, i5, 0.05, 94.0);
    insertRecipe.run(p1, i6, 0.02, 98.0);
    insertRecipe.run(p2, i2, 0.14, 97.0);
    insertRecipe.run(p2, i3, 0.18, 98.5);
    insertRecipe.run(p2, i4, 0.05, 97.0);
    insertRecipe.run(p2, i5, 0.05, 94.0);
    insertRecipe.run(p3, i1, 0.15, 96.0);
    insertRecipe.run(p3, i3, 0.16, 98.5);
    insertRecipe.run(p3, i4, 0.05, 97.0);
    insertRecipe.run(p3, i6, 0.03, 98.0);
    insertRecipe.run(p4, i1, 0.28, 96.0);
    insertRecipe.run(p4, i2, 0.14, 97.0);
    insertRecipe.run(p4, i3, 0.36, 98.5);
    insertRecipe.run(p4, i4, 0.12, 97.0);
    insertRecipe.run(p5, i7, 0.24, 97.5);
    insertRecipe.run(p6, i8, 0.18, 97.0);
    insertRecipe.run(p6, i6, 0.04, 98.0);

    // Suppliers
    const insertSup = db.prepare(`INSERT INTO suppliers (code, name, category, lead_time_days, rating, payment_terms_days) VALUES (?, ?, ?, ?, ?, ?)`);
    const s1 = Number(insertSup.run('SUP-01', 'PT Agro Unggas Nusantara', 'Proteins & Poultry', 2, 4.8, 14).lastInsertRowid);
    const s2 = Number(insertSup.run('SUP-02', 'CV Daging Prima Mandiri', 'Beef & Cold Chain', 3, 4.7, 21).lastInsertRowid);
    const s3 = Number(insertSup.run('SUP-03', 'PT Beras & Bumbu Sejahtera', 'Dry Goods & Rice', 2, 4.9, 14).lastInsertRowid);
    insertSup.run('SUP-04', 'PT Kemasan Hijau Indonesia', 'Packaging & Disposables', 4, 4.6, 30);

    // Purchase Orders
    const insertPO = db.prepare(`
      INSERT INTO purchase_orders (po_number, supplier_id, outlet_id, ingredient_id, qty, unit_cost_idr, total_idr, status, order_date, received_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPO.run('PO-2026-001', s1, o1, i1, 250, 54000, 13500000, 'RECEIVED', '2026-12-01', '2026-12-03');
    insertPO.run('PO-2026-002', s2, o1, i2, 120, 128000, 15360000, 'RECEIVED', '2026-12-02', '2026-12-04');
    insertPO.run('PO-2026-003', s3, o2, i3, 400, 15500, 6200000, 'APPROVED', '2026-12-05', null);

    // Journal Entries & Lines
    const insertJE = db.prepare(`
      INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?)
    `);
    const insertJL = db.prepare(`
      INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
      VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)
    `);

    const je1 = insertJE.run('JE-2026-0001', '2026-12-01', '2026-12', null, 'MANUAL', 'CAP-INIT-01', 'Initial Equity Capital & Term Loan Drawdown', 3150000000, 3150000000, 'Budi Hartono');
    insertJL.run(je1.lastInsertRowid, '1101', 3150000000, 0, 'Cash received from equity & term loan');
    insertJL.run(je1.lastInsertRowid, '3101', 0, 2400000000, 'Paid-in capital PT Nusa Kuliner Cepat');
    insertJL.run(je1.lastInsertRowid, '2301', 0, 750000000, 'Bank Mandiri working capital & fitout loan');

    const je2 = insertJE.run('JE-2026-0002', '2026-12-01', '2026-12', o1, 'MANUAL', 'CAPEX-OUT-01', 'Outlet Fit-out & Kitchen Equipment Capitalization', 1650000000, 1650000000, 'Budi Hartono');
    insertJL.run(je2.lastInsertRowid, '1501', 1650000000, 0, 'Outlets 1-3 CapEx capitalization');
    insertJL.run(je2.lastInsertRowid, '1101', 0, 1650000000, 'Cash disbursement for CapEx');

    const je3 = insertJE.run('JE-2026-0003', '2026-12-03', '2026-12', o1, 'PURCHASE_GRN', 'PO-2026-001/002', 'Inventory Stock Receiving (Chicken & Beef)', 28860000, 28860000, 'Raka Pratama');
    insertJL.run(je3.lastInsertRowid, '1201', 28860000, 0, 'GRN stock added to warehouse');
    insertJL.run(je3.lastInsertRowid, '2101', 0, 28860000, 'Supplier payable accrued');

    const je4 = insertJE.run('JE-2026-0004', '2026-12-05', '2026-12', o1, 'PAYROLL', 'OPS-2026-12', 'Actual Outlet Rent, Payroll & Utilities Posting', 248000000, 248000000, 'Budi Hartono');
    insertJL.run(je4.lastInsertRowid, '6101', 122000000, 0, 'Active outlet payroll + BPJS load');
    insertJL.run(je4.lastInsertRowid, '6102', 96000000, 0, 'Active outlet monthly lease');
    insertJL.run(je4.lastInsertRowid, '6103', 30000000, 0, 'Utilities & store maintenance');
    insertJL.run(je4.lastInsertRowid, '1101', 0, 248000000, 'Operating cash disbursement');

    const insertPos = db.prepare(`
      INSERT INTO pos_transactions (tx_number, tx_date, period_ym, outlet_id, cashier_name, product_id, qty, unit_price_idr, discount_idr, gross_amount_idr, net_amount_idr, channel_code, payment_method, tax_classification, status, journal_entry_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PBJT_10_REVIEW', 'COMPLETED', ?)
    `);
    const sampleSales: Array<[string, string, number, string, number, number, number, number, string, string]> = [
      ['POS-20261206-001', '2026-12-06', o1, 'Sari Dewi', p1, 24, 49000, 49000, 'DINE_IN', 'QRIS'],
      ['POS-20261206-002', '2026-12-06', o1, 'Sari Dewi', p2, 16, 64000, 0, 'AGGREGATOR', 'GOPAY_SETTLEMENT'],
      ['POS-20261206-003', '2026-12-06', o2, 'Dina Kusuma', p3, 20, 45000, 0, 'TAKEAWAY', 'QRIS'],
      ['POS-20261206-004', '2026-12-06', o3, 'Fajar Nugroho', p4, 8, 112000, 40000, 'CATERING', 'BANK_TRANSFER'],
    ];
    sampleSales.forEach((s, i) => {
      const gross = s[5] * s[6];
      const net = gross - s[7];
      const cogsEst = Math.round(net * 0.345);
      const je = insertJE.run(
        `JE-2026-010${i + 1}`, s[1], '2026-12', s[2], 'POS_SALE', s[0],
        `POS Sale ${s[0]} (${s[8]})`, gross + cogsEst, gross + cogsEst, s[3]
      );
      const cashAcct = s[8] === 'AGGREGATOR' ? '1102' : '1101';
      insertJL.run(je.lastInsertRowid, cashAcct, net, 0, `Receipt ${s[9]}`);
      if (s[7] > 0) insertJL.run(je.lastInsertRowid, '4109', s[7], 0, 'Promo discount');
      insertJL.run(je.lastInsertRowid, '4101', 0, gross, 'Gross POS revenue');
      insertJL.run(je.lastInsertRowid, '5101', cogsEst, 0, 'BOM theoretical COGS');
      insertJL.run(je.lastInsertRowid, '1201', 0, cogsEst, 'Inventory depletion');

      insertPos.run(s[0], s[1], '2026-12', s[2], s[3], s[4], s[5], s[6], s[7], gross, net, s[8], s[9], je.lastInsertRowid);
    });

    // Daily Checklists
    const insertChecklist = db.prepare(`
      INSERT INTO daily_checklists (outlet_id, check_date, shift_type, checklist_type, cash_expected_idr, cash_actual_idr, variance_idr, incidents_note, approved_by, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertChecklist.run(o1, '2026-12-06', 'MORNING', 'OPENING', 2500000, 2500000, 0, 'Grill hood & chiller temp nominal (3.2°C)', 'Raka Pratama', 'APPROVED');
    insertChecklist.run(o2, '2026-12-06', 'CLOSING', 'CLOSING', 14250000, 14230000, -20000, 'Minor coin drawer variance logged', 'Dina Kusuma', 'APPROVED');

    // Fixed Assets & Loans
    const insertAsset = db.prepare(`
      INSERT INTO fixed_assets (asset_code, outlet_id, name, category, acquisition_cost_idr, useful_life_months, acquisition_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertAsset.run('AST-01', o1, 'Kemang Kitchen Line & Leasehold Fitout', 'Renovation & Kitchen', 650000000, 60, '2026-01-01');
    insertAsset.run('AST-02', o2, 'Senopati Express Fitout & POS', 'Renovation & POS', 480000000, 60, '2026-03-01');
    insertAsset.run('AST-03', o3, 'BSD Hub Buildout & Cold Storage', 'Kitchen & Equipment', 520000000, 60, '2026-06-01');

    db.prepare(`
      INSERT INTO loans (loan_code, lender, principal_idr, annual_interest_rate_pct, tenor_months, start_month)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('LN-01', 'Bank Mandiri SME Expansion Facility', 750000000, 10.5, 36, 1);

    // Initial Tax Records
    const insertTaxRec = db.prepare(`
      INSERT INTO tax_records (period_ym, tax_code, tax_base_idr, calculated_tax_idr, paid_amount_idr, verification_status, payment_status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertTaxRec.run('2026-12', 'PPH_FINAL_UMKM', 567100800, 2835504, 2835504, 'VERIFIED_APPLICABLE', 'PAID');
    insertTaxRec.run('2026-12', 'PBJT', 567100800, 56710080, 0, 'REVIEW_REQUIRED', 'UNPAID');
    insertTaxRec.run('2026-12', 'PPH_21', 122000000, 3904000, 0, 'VERIFIED_APPLICABLE', 'UNPAID');
    insertTaxRec.run('2026-12', 'PPH_4_2', 96000000, 9600000, 9600000, 'VERIFIED_APPLICABLE', 'PAID');

    // 7 Source Risks
    const insertRisk = db.prepare(`
      INSERT INTO risk_register (risk_code, risk_title, category, owner, probability_1_5, impact_1_5, mitigation, action_plan, due_date, status, residual_score)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertRisk.run('RSK-01', 'Low demand / slower ramp-up traffic', 'Commercial', 'Commercial Lead', 3, 5, 'Localized launch promo & corporate lunch bundles', 'Monitor 30-day rolling conversion per outlet', '2027-01-15', 'MITIGATING', 9);
    insertRisk.run('RSK-02', 'Food quality & consistency drift across stores', 'Operations', 'Head Chef', 2, 5, 'Central kitchen pre-marinated batching & daily QC log', 'Mandate twice-daily temperature & tasting checklist', '2026-12-20', 'CONTROLLED', 6);
    insertRisk.run('RSK-03', 'Kitchen & cashier staff turnover', 'Workforce', 'HR Lead', 4, 3, 'Tiered shift attendance bonus & cross-training', 'Deploy structured onboarding scorecard', '2027-01-30', 'ACTIVE', 8);
    insertRisk.run('RSK-04', 'Input price volatility (Chicken / Beef / Oil)', 'Procurement', 'Supply Chain', 4, 4, '90-day forward poultry supply contracts', 'Lock Q1 2027 supplier price corridors', '2026-12-28', 'MITIGATING', 10);
    insertRisk.run('RSK-05', 'Aggregator commission & discount dependency', 'Channel', 'Commercial Lead', 3, 4, 'Shift 8%+ mix to QR direct & takeaway loyalty', 'Launch WhatsApp direct-order zero-fee perks', '2027-02-10', 'MITIGATING', 8);
    insertRisk.run('RSK-06', 'Cash shortage during overlapping outlet openings', 'Liquidity', 'Finance Controller', 2, 5, 'Enforce IDR 450M cash gate before CapEx release', 'Automated cash-gate lock in Expansion Module', '2026-12-15', 'CONTROLLED', 5);
    insertRisk.run('RSK-07', 'Over-expansion ahead of management capacity', 'Strategy', 'COO', 2, 4, 'Stage openings by 3-4 month intervals with store managers certified', 'Require 90-day store stability pass before Gate 4', '2027-03-01', 'CONTROLLED', 6);

    // Original 1,000-Simulation Monte Carlo Snapshot
    const snapshotHist = [
      { bin: '< 0B', count: 42 },
      { bin: '0 - 2B', count: 78 },
      { bin: '2 - 4B', count: 148 },
      { bin: '4 - 6B', count: 224 },
      { bin: '6 - 8B', count: 246 },
      { bin: '8 - 10B', count: 162 },
      { bin: '10 - 12B', count: 74 },
      { bin: '> 12B', count: 26 },
    ];
    db.prepare(`
      INSERT INTO monte_carlo_runs (run_name, is_source_snapshot, simulation_count, seed, tx_vol, aov_vol, food_vol, rent_vol, capex_vol, p5_npv, p10_npv, p25_npv, median_npv, p75_npv, p90_npv, p95_npv, prob_npv_below_zero, prob_cash_shortfall, mean_irr, histogram_json)
      VALUES (?, 1, 1000, 42, 0.12, 0.06, 0.05, 0.04, 0.08, 410000000, 1520000000, 3980000000, 6850000000, 8920000000, 10640000000, 11780000000, 4.2, 6.8, 44.6, ?)
    `).run('Excel Source Snapshot (114_Monte_Carlo, 1,000 Sims)', JSON.stringify(snapshotHist));

    // Strategic Problems & Solutions (12_Business_Problem & 13_Strategic_Solution)
    const insertStrat = db.prepare(`
      INSERT INTO strategic_initiatives (code, problem_title, root_cause, affected_area, financial_impact_idr, solution_title, owner, target_kpi, expected_lift_desc, priority, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertStrat.run('STR-01', 'High Aggregator Commission Compression', '26% sales mix routed via 20%-fee third-party food apps', 'Commercial / Channel', 340000000, 'Direct QR Loyalty & Corporate Lunch Bundles', 'Commercial Lead', 'Aggregator Mix <= 26%', '+2.4% EBITDA margin lift', 'HIGH', 'IN_PROGRESS');
    insertStrat.run('STR-02', 'Store-Level Raw Protein Yield Variance', 'Decentralized outlet butchery & inconsistent portioning', 'Operations / Inventory', 285000000, 'Central Kitchen Pre-Marination & Batch Dispatch', 'COO / Head Chef', 'Food Cost <= 33.5%', '-3.2% Food Cost % reduction', 'CRITICAL', 'COMPLETED');
    insertStrat.run('STR-03', 'UMKM-to-CIT Tax Cliff Beyond IDR 4.8B Turnover', 'Version A workbook held 0.5% flat rate indefinitely', 'Tax & Treasury', 410000000, 'Automated Pasal 31E Tax Band Transition & Reserve', 'Finance Controller', 'Tax Compliance = 100%', 'Eliminates audit under-accrual risk', 'HIGH', 'COMPLETED');

    // KPI Framework (16_KPI_Framework)
    const insertKpi = db.prepare(`
      INSERT INTO kpi_framework (kpi_code, kpi_name, category, unit, target_value, warning_threshold, critical_threshold, direction, formula_ref, owner)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertKpi.run('KPI-01', 'Food Cost % of Net Revenue', 'COGS Control', '%', 33.5, 35.5, 38.0, 'LOWER_BETTER', 'FM-38-001', 'Head Chef');
    insertKpi.run('KPI-02', 'Store Labor % of Net Revenue', 'Workforce', '%', 13.5, 16.0, 18.5, 'LOWER_BETTER', 'FM-35-001', 'HR Lead');
    insertKpi.run('KPI-03', 'Consolidated EBITDA Margin', 'Profitability', '%', 22.0, 18.0, 14.0, 'HIGHER_BETTER', 'FM-54-001', 'COO');
    insertKpi.run('KPI-04', 'Minimum Cash Liquidity Runway', 'Liquidity', 'IDR M', 600, 450, 250, 'HIGHER_BETTER', 'FM-56-001', 'Finance Controller');
    insertKpi.run('KPI-05', 'Kitchen Capacity Utilization', 'Operations', '%', 72.0, 58.0, 45.0, 'HIGHER_BETTER', 'FM-33-001', 'Outlet Managers');

    // Shareholders (64_Equity)
    const insertEquity = db.prepare(`
      INSERT INTO shareholders (shareholder_name, investor_type, ownership_pct, paid_in_capital_idr, dividend_policy_pct, entry_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertEquity.run('Hendra Wijaya (Founder & CEO)', 'FOUNDER_COMMON', 55.0, 1320000000, 15.0, '2026-01-01');
    insertEquity.run('Nusantara Growth Seed Partners', 'SERIES_SEED_PREF', 30.0, 720000000, 0.0, '2026-01-01');
    insertEquity.run('Management & ESOP Pool', 'EMPLOYEE_OPTION', 15.0, 360000000, 0.0, '2026-01-01');

    // Historical Baseline Actuals (05_Historical_Data)
    const insertHist = db.prepare(`
      INSERT INTO historical_actuals (period_ym, active_outlets, transactions, net_revenue_idr, food_cost_idr, labor_cost_idr, rent_cost_idr, ebitda_idr, data_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertHist.run('2025-10', 2, 18400, 1024000000, 358400000, 153600000, 70000000, 179200000, 'POS_BACKFILL_AUDITED');
    insertHist.run('2025-11', 2, 19650, 1098000000, 381000000, 156000000, 70000000, 204500000, 'POS_BACKFILL_AUDITED');
    insertHist.run('2025-12', 3, 25800, 1456000000, 498000000, 208000000, 96000000, 294000000, 'POS_BACKFILL_AUDITED');

    // Data Sources Registry (04_Source_Data)
    const insertDs = db.prepare(`
      INSERT INTO data_sources (source_code, source_name, category, refresh_cadence, owner, verification_status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertDs.run('SRC-POS', 'NusaPOS Live Terminal & Aggregator Webhook', 'Transactional POS', 'Real-Time', 'IT & Outlet Ops', 'VERIFIED');
    insertDs.run('SRC-INV', 'Central Kitchen & Warehouse Stock Ledger', 'Inventory & BOM', 'Per Transaction', 'Supply Chain', 'VERIFIED');
    insertDs.run('SRC-GL', 'Double-Entry General Ledger (ibofip_qsr.db)', 'Accounting GL', 'Real-Time', 'Finance Controller', 'VERIFIED');
    insertDs.run('SRC-XLS', 'Master Excel Financial Workbook (97 Sheets)', 'Model Baseline', 'Versioned Snapshot', 'FP&A Lead', 'VERIFIED');

    // Monthly Budget Targets (Budget vs Actual)
    const insertBudget = db.prepare(`
      INSERT INTO budget_targets (period_ym, budget_revenue_idr, budget_cogs_idr, budget_opex_idr, budget_ebitda_idr, owner)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertBudget.run('2026-12', 580000000, 226200000, 215000000, 138800000, 'FP&A Lead');
    insertBudget.run('2027-01', 1240000000, 483600000, 418000000, 338400000, 'FP&A Lead');

    // Fiscal Tax Reconciliation (77_Corporate_Tax & 80_Tax_Reconciliation)
    db.prepare(`
      INSERT INTO fiscal_reconciliations (fiscal_year, commercial_ebt_idr, positive_corrections_idr, negative_corrections_idr, taxable_income_idr, tax_regime, effective_rate_pct, calculated_cit_idr, tax_credits_idr, net_tax_payable_idr, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(2026, 2150000000, 68000000, 145000000, 2073000000, 'PASAL_31E_11PCT', 11.0, 228030000, 42000000, 186030000, 'Positive correction: non-deductible entertainment & SANKSI; Negative correction: final-taxed UMKM revenue tranche.');

    // Investment Decision Log (122_Investment_Decision)
    db.prepare(`
      INSERT INTO investment_decisions (decision_code, title, version_evaluated, scenario_evaluated, npv_idr, irr_pct, wacc_pct, payback_months, verdict, conditions_summary, decided_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('DEC-2026-01', 'Approve 5-Outlet Greater Java Rollout + Central Kitchen', 'IMPROVED', 'BASE', 6850000000, 44.6, 13.4, 16, 'PROCEED_WITH_CONDITIONS', 'Maintain >= IDR 450M cash buffer prior to Outlet 4 & 5 CapEx drawdown; enforce PBJT municipal registration before opening.', 'Hendra Wijaya');

    // Business Lifecycle Phases (Module 01.9)
    const insertPhase = db.prepare(`
      INSERT INTO business_lifecycle_phases (phase_code, phase_name, start_month, end_month, strategic_focus, gate_metric, target_margin_pct)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertPhase.run('LC-01', 'Foundation & Flagship Validation', 1, 4, 'Validate Kemang & Senopati unit economics, BOM yield, and QR repeat order velocity.', 'Store EBITDA >= 18%', 18.0);
    insertPhase.run('LC-02', 'Central Kitchen & Greater Jakarta Scale', 5, 12, 'Activate Central Kitchen pre-marination and launch BSD City + Bandung Dago outlets.', 'Food Cost <= 33.5% & Cash >= 450M', 21.5);
    insertPhase.run('LC-03', 'Multi-City Maturity & Optimization', 13, 24, 'Stabilize Surabaya Gubeng, optimize aggregator vs direct mix, and scale corporate catering.', 'Consolidated EBITDA >= 23%', 23.0);
    insertPhase.run('LC-04', 'Free Cash Flow Compounding & Debt Paydown', 25, 36, 'Maximize ROIC, complete SME loan amortization, and build expansion cash reserves.', 'ROIC >= 35% & Debt/EBITDA < 0.5x', 24.5);

    // Period Locks & Tax Calendar (Modules 07B & 10.14)
    db.prepare(`INSERT INTO period_locks (period_ym, is_locked, locked_by, notes) VALUES (?, ?, ?, ?)`).run('2026-11', 1, 'Budi Hartono', 'November 2026 closed & reconciled');
    db.prepare(`INSERT INTO period_locks (period_ym, is_locked, locked_by, notes) VALUES (?, ?, ?, ?)`).run('2026-12', 0, 'Budi Hartono', 'Open current active posting period');

    const insertTaxCal = db.prepare(`
      INSERT INTO tax_calendar (period_ym, tax_code, due_day, filing_status, payment_status, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertTaxCal.run('2026-12', 'PBJT', 15, 'OPEN', 'UNPAID', 'Monthly Pemda Restaurant PBJT return & settlement');
    insertTaxCal.run('2026-12', 'PPH_21', 20, 'OPEN', 'UNPAID', 'SPT Masa PPh 21 e-Bupot 21 filing & payment');
    insertTaxCal.run('2026-12', 'PPH_23', 20, 'OPEN', 'UNPAID', 'Service vendor withholding SPT Masa Unifikasi');
    insertTaxCal.run('2026-12', 'PPH_4_2', 15, 'FILED', 'PAID', 'Outlet lease final withholding settled');
    insertTaxCal.run('2026-12', 'PPH_FINAL_UMKM', 15, 'FILED', 'PAID', 'Final UMKM turnover tranche settled');

    // Workforce Shifts (Module 04D)
    const firstEmp = db.prepare('SELECT id FROM employees WHERE outlet_id = ? LIMIT 1').get(o1) as { id: number } | undefined;
    if (firstEmp) {
      db.prepare(`
        INSERT INTO workforce_shifts (outlet_id, employee_id, shift_date, shift_name, scheduled_hours, overtime_hours, attendance_status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(o1, firstEmp.id, '2026-12-06', 'MORNING_PEAK', 8, 1.5, 'PRESENT', 'Weekend lunch surge coverage');
    }
  });

  tx();
}
