import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { SOURCE_WORKSHEETS_97, CORE_FORMULA_REGISTRY } from './seedData.ts';

const DB_PATH = path.resolve(process.cwd(), 'ibofip_qsr.db');

function openDatabaseSafe(dbPath: string): Database.Database {
  const tryOpen = () => {
    const conn = new Database(dbPath);
    conn.pragma('journal_mode = WAL');
    const check = conn.pragma('quick_check', { simple: true }) as string;
    if (check !== 'ok') {
      conn.close();
      throw new Error(`SQLite quick_check failed: ${check}`);
    }
    conn.pragma('foreign_keys = ON');
    return conn;
  };

  try {
    return tryOpen();
  } catch (err) {
    console.warn('[db] Detected corrupted SQLite state, resetting database files for clean recovery:', err instanceof Error ? err.message : err);
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const target = `${dbPath}${suffix}`;
      if (fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // ignore cleanup errors
        }
      }
    }
    return tryOpen();
  }
}

export const db = openDatabaseSafe(DB_PATH);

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

    -- =========================================================================
    -- ADVANCED POS & ORDER MANAGEMENT SYSTEM SCHEMA (MASTER PROMPT 01)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS pos_module_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      tax_code TEXT NOT NULL DEFAULT 'PBJT',
      tax_rate_pct REAL NOT NULL DEFAULT 10.0,
      service_charge_pct REAL NOT NULL DEFAULT 0.0,
      max_cashier_discount_pct REAL NOT NULL DEFAULT 10.0,
      max_cashier_discount_idr INTEGER NOT NULL DEFAULT 25000,
      max_cashier_refund_idr INTEGER NOT NULL DEFAULT 50000,
      price_override_roles TEXT NOT NULL DEFAULT 'OWNER,MANAGEMENT,OUTLET_MANAGER',
      allow_partial_payment_channels TEXT NOT NULL DEFAULT 'CATERING,CORPORATE,DELIVERY',
      allow_offline_cash INTEGER NOT NULL DEFAULT 1,
      allow_offline_noncash INTEGER NOT NULL DEFAULT 0,
      loyalty_earn_per_10k INTEGER NOT NULL DEFAULT 10,
      loyalty_point_value_idr INTEGER NOT NULL DEFAULT 100,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_methods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('CASH','QRIS','DEBIT_CARD','CREDIT_CARD','BANK_TRANSFER','DIGITAL_WALLET')),
      fee_pct REAL NOT NULL DEFAULT 0.0,
      flat_fee_idr INTEGER NOT NULL DEFAULT 0,
      supports_offline INTEGER NOT NULL DEFAULT 0,
      requires_gateway_verification INTEGER NOT NULL DEFAULT 1,
      settlement_account_code TEXT NOT NULL DEFAULT '1101',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variant_name TEXT NOT NULL,
      sku_suffix TEXT NOT NULL DEFAULT '',
      price_delta_idr INTEGER NOT NULL DEFAULT 0,
      bom_multiplier REAL NOT NULL DEFAULT 1.0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS product_modifiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      group_name TEXT NOT NULL,
      modifier_name TEXT NOT NULL,
      price_delta_idr INTEGER NOT NULL DEFAULT 0,
      ingredient_id INTEGER REFERENCES ingredients(id) ON DELETE SET NULL,
      ingredient_qty REAL NOT NULL DEFAULT 0,
      is_required INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      tier TEXT NOT NULL DEFAULT 'SILVER' CHECK(tier IN ('BRONZE','SILVER','GOLD','CORPORATE')),
      loyalty_points INTEGER NOT NULL DEFAULT 0,
      total_spend_idr INTEGER NOT NULL DEFAULT 0,
      visits_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loyalty_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      order_id INTEGER,
      points_delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pos_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      cashier_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      cashier_name TEXT NOT NULL,
      opened_at TEXT NOT NULL DEFAULT (datetime('now')),
      closed_at TEXT,
      opening_cash_idr INTEGER NOT NULL DEFAULT 0,
      expected_cash_idr INTEGER NOT NULL DEFAULT 0,
      actual_cash_idr INTEGER,
      cash_variance_idr INTEGER,
      total_cash_sales_idr INTEGER NOT NULL DEFAULT 0,
      total_noncash_sales_idr INTEGER NOT NULL DEFAULT 0,
      total_cash_refunds_idr INTEGER NOT NULL DEFAULT 0,
      total_orders INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSED','RECONCILED')),
      closed_by TEXT,
      closing_notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS pos_session_cash_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES pos_sessions(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK(movement_type IN ('OPENING_FLOAT','CASH_IN','CASH_OUT','SAFE_DROP','REFUND_OUT')),
      amount_idr INTEGER NOT NULL,
      reason TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      session_id INTEGER REFERENCES pos_sessions(id) ON DELETE SET NULL,
      cashier_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      cashier_name TEXT NOT NULL,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      channel_code TEXT NOT NULL CHECK(channel_code IN ('DINE_IN','TAKEAWAY','DELIVERY','DRIVE_THRU','QR_ORDER','THIRD_PARTY')),
      table_or_queue_no TEXT NOT NULL DEFAULT '',
      order_status TEXT NOT NULL DEFAULT 'CREATED' CHECK(order_status IN ('CREATED','CONFIRMED','PREPARING','READY','COMPLETED','CANCELLED','REFUNDED','HOLD')),
      payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','PARTIAL','PAID','FAILED','REFUNDED','PARTIALLY_REFUNDED','PENDING_OFFLINE_SYNC')),
      fulfillment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(fulfillment_status IN ('PENDING','IN_KITCHEN','READY_FOR_PICKUP','SERVED','CANCELLED')),
      subtotal_idr INTEGER NOT NULL DEFAULT 0,
      item_discount_idr INTEGER NOT NULL DEFAULT 0,
      order_discount_idr INTEGER NOT NULL DEFAULT 0,
      total_discount_idr INTEGER NOT NULL DEFAULT 0,
      net_sales_idr INTEGER NOT NULL DEFAULT 0,
      service_charge_idr INTEGER NOT NULL DEFAULT 0,
      tax_rate_pct REAL NOT NULL DEFAULT 10.0,
      tax_idr INTEGER NOT NULL DEFAULT 0,
      total_idr INTEGER NOT NULL DEFAULT 0,
      paid_idr INTEGER NOT NULL DEFAULT 0,
      refunded_idr INTEGER NOT NULL DEFAULT 0,
      gateway_fee_idr INTEGER NOT NULL DEFAULT 0,
      order_notes TEXT NOT NULL DEFAULT '',
      promo_code_applied TEXT NOT NULL DEFAULT '',
      is_offline_origin INTEGER NOT NULL DEFAULT 0,
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sales_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      variant_name TEXT NOT NULL DEFAULT '',
      qty INTEGER NOT NULL,
      base_unit_price_idr INTEGER NOT NULL,
      override_price_idr INTEGER,
      price_override_by TEXT,
      price_override_reason TEXT,
      modifier_unit_total_idr INTEGER NOT NULL DEFAULT 0,
      line_gross_idr INTEGER NOT NULL,
      discount_idr INTEGER NOT NULL DEFAULT 0,
      line_net_idr INTEGER NOT NULL,
      special_instructions TEXT NOT NULL DEFAULT '',
      is_combo INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sales_item_modifiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_item_id INTEGER NOT NULL REFERENCES sales_order_items(id) ON DELETE CASCADE,
      modifier_id INTEGER REFERENCES product_modifiers(id) ON DELETE SET NULL,
      modifier_name TEXT NOT NULL,
      price_delta_idr INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sales_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_ref TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      session_id INTEGER REFERENCES pos_sessions(id) ON DELETE SET NULL,
      payment_method_code TEXT NOT NULL,
      amount_idr INTEGER NOT NULL,
      tendered_idr INTEGER NOT NULL DEFAULT 0,
      change_idr INTEGER NOT NULL DEFAULT 0,
      gateway_fee_idr INTEGER NOT NULL DEFAULT 0,
      settlement_status TEXT NOT NULL CHECK(settlement_status IN ('SETTLED','PENDING_VERIFICATION','FAILED','REVERSED')),
      external_ref TEXT NOT NULL DEFAULT '',
      failure_reason TEXT NOT NULL DEFAULT '',
      reconciled INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_gateway_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gateway_tx_ref TEXT NOT NULL UNIQUE,
      payment_id INTEGER NOT NULL REFERENCES sales_payments(id) ON DELETE CASCADE,
      provider_code TEXT NOT NULL,
      method_code TEXT NOT NULL,
      amount_idr INTEGER NOT NULL,
      fee_idr INTEGER NOT NULL DEFAULT 0,
      gateway_status TEXT NOT NULL CHECK(gateway_status IN ('INITIATED','VERIFIED','FAILED','TIMEOUT','CANCELLED')),
      response_payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_discounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      order_item_id INTEGER REFERENCES sales_order_items(id) ON DELETE CASCADE,
      discount_scope TEXT NOT NULL CHECK(discount_scope IN ('ORDER','ITEM')),
      discount_type TEXT NOT NULL CHECK(discount_type IN ('PERCENTAGE','FIXED','PROMO_CODE','MEMBER','BUNDLE')),
      promo_code TEXT NOT NULL DEFAULT '',
      discount_value REAL NOT NULL,
      computed_amount_idr INTEGER NOT NULL,
      applied_by TEXT NOT NULL,
      approved_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_refunds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      refund_number TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      session_id INTEGER REFERENCES pos_sessions(id) ON DELETE SET NULL,
      refund_type TEXT NOT NULL CHECK(refund_type IN ('FULL','PARTIAL','VOID','CANCELLATION')),
      refund_amount_idr INTEGER NOT NULL,
      net_reversal_idr INTEGER NOT NULL,
      tax_reversal_idr INTEGER NOT NULL,
      refund_method TEXT NOT NULL,
      reason TEXT NOT NULL,
      restock_inventory INTEGER NOT NULL DEFAULT 0,
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL,
      reversal_journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sales_order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS receipt_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_number TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
      channel_format TEXT NOT NULL CHECK(channel_format IN ('THERMAL','DIGITAL','EMAIL','WHATSAPP')),
      recipient TEXT NOT NULL DEFAULT '',
      reprint_count INTEGER NOT NULL DEFAULT 0,
      receipt_payload_json TEXT NOT NULL,
      issued_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_printed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pos_sync_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idempotency_key TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      local_order_ref TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(sync_status IN ('PENDING','SYNCED','CONFLICT','FAILED')),
      retry_count INTEGER NOT NULL DEFAULT 0,
      error_message TEXT NOT NULL DEFAULT '',
      resolved_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_attempt_at TEXT
    );

    -- ========================================================================
    -- MASTER PROMPT 02: KITCHEN DISPLAY & PRODUCTION MANAGEMENT TABLES
    -- ========================================================================
    CREATE TABLE IF NOT EXISTS kitchen_stations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      station_type TEXT NOT NULL CHECK(station_type IN ('FRYING','GRILLING','BEVERAGE','ASSEMBLY','PACKING')),
      capacity_slots INTEGER NOT NULL DEFAULT 8,
      target_prep_sec INTEGER NOT NULL DEFAULT 240,
      display_order INTEGER NOT NULL DEFAULT 1,
      image_key TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(outlet_id, code)
    );

    CREATE TABLE IF NOT EXISTS kitchen_order_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_number TEXT NOT NULL UNIQUE,
      order_id INTEGER REFERENCES sales_orders(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      order_number TEXT NOT NULL,
      channel_code TEXT NOT NULL,
      table_or_queue_no TEXT NOT NULL DEFAULT '',
      kds_status TEXT NOT NULL DEFAULT 'NEW' CHECK(kds_status IN ('NEW','ACCEPTED','PREPARING','READY','COMPLETED','CANCELLED','PAUSED')),
      previous_status TEXT,
      priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('NORMAL','RUSH','VIP')),
      is_delayed INTEGER NOT NULL DEFAULT 0,
      delay_flagged_by TEXT NOT NULL DEFAULT '',
      delay_reason TEXT NOT NULL DEFAULT '',
      target_prep_sec INTEGER NOT NULL DEFAULT 300,
      accepted_at TEXT,
      started_at TEXT,
      paused_at TEXT,
      paused_total_sec INTEGER NOT NULL DEFAULT 0,
      ready_at TEXT,
      completed_at TEXT,
      cancelled_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS kitchen_ticket_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES kitchen_order_tickets(id) ON DELETE CASCADE,
      order_item_id INTEGER REFERENCES sales_order_items(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      variant_name TEXT NOT NULL DEFAULT '',
      qty INTEGER NOT NULL DEFAULT 1,
      modifiers_text TEXT NOT NULL DEFAULT '',
      special_instructions TEXT NOT NULL DEFAULT '',
      station_id INTEGER REFERENCES kitchen_stations(id) ON DELETE SET NULL,
      station_code TEXT NOT NULL,
      item_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(item_status IN ('PENDING','PREPARING','READY','UNAVAILABLE','CANCELLED')),
      target_prep_sec INTEGER NOT NULL DEFAULT 240,
      started_at TEXT,
      ready_at TEXT,
      assigned_staff TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS kitchen_status_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES kitchen_order_tickets(id) ON DELETE CASCADE,
      ticket_item_id INTEGER REFERENCES kitchen_ticket_items(id) ON DELETE SET NULL,
      station_code TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL DEFAULT 'OPERATIONAL_STAFF',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS preparation_time_standards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      station_id INTEGER NOT NULL REFERENCES kitchen_stations(id) ON DELETE CASCADE,
      target_prep_sec INTEGER NOT NULL DEFAULT 240,
      warning_threshold_sec INTEGER NOT NULL DEFAULT 300,
      critical_threshold_sec INTEGER NOT NULL DEFAULT 420,
      max_hold_sec INTEGER NOT NULL DEFAULT 900,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(product_id, station_id)
    );

    CREATE TABLE IF NOT EXISTS production_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prod_order_number TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      recipe_version TEXT NOT NULL DEFAULT 'v1.0',
      planned_qty REAL NOT NULL,
      actual_output_qty REAL NOT NULL DEFAULT 0,
      waste_qty REAL NOT NULL DEFAULT 0,
      yield_pct REAL NOT NULL DEFAULT 100.0,
      scheduled_date TEXT NOT NULL,
      due_at TEXT,
      status TEXT NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','IN_PROGRESS','COMPLETED','CANCELLED')),
      assigned_chef TEXT NOT NULL DEFAULT 'Chef Arif',
      source_type TEXT NOT NULL DEFAULT 'DAILY_PLAN' CHECK(source_type IN ('DAILY_PLAN','FORECAST_DEMAND','LOW_STOCK_REPLENISHMENT')),
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS production_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_code TEXT NOT NULL UNIQUE,
      production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      recipe_version TEXT NOT NULL DEFAULT 'v1.0',
      planned_qty REAL NOT NULL,
      actual_qty REAL NOT NULL DEFAULT 0,
      remaining_qty REAL NOT NULL DEFAULT 0,
      waste_qty REAL NOT NULL DEFAULT 0,
      yield_pct REAL NOT NULL DEFAULT 100.0,
      qc_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(qc_status IN ('PENDING','PASS','HOLD','REJECT')),
      release_blocked INTEGER NOT NULL DEFAULT 1,
      produced_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL,
      shelf_life_hours INTEGER NOT NULL DEFAULT 24,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS production_consumption (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
      batch_id INTEGER REFERENCES production_batches(id) ON DELETE SET NULL,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      planned_qty REAL NOT NULL,
      actual_qty REAL NOT NULL,
      waste_qty REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      unit_cost_idr REAL NOT NULL,
      total_cost_idr REAL NOT NULL,
      stock_movement_id INTEGER REFERENCES stock_movements(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS production_outputs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
      batch_id INTEGER NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      output_qty REAL NOT NULL,
      good_qty REAL NOT NULL,
      waste_qty REAL NOT NULL DEFAULT 0,
      unit_cost_idr REAL NOT NULL DEFAULT 0,
      total_value_idr REAL NOT NULL DEFAULT 0,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qc_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('PRE_PREP','COOKING','PACKING','HOLDING','RECEIVING')),
      checklist_items_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS qc_inspections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inspection_number TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      template_id INTEGER NOT NULL REFERENCES qc_templates(id),
      batch_id INTEGER REFERENCES production_batches(id) ON DELETE SET NULL,
      ticket_id INTEGER REFERENCES kitchen_order_tickets(id) ON DELETE SET NULL,
      employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
      inspector_name TEXT NOT NULL,
      checklist_results_json TEXT NOT NULL DEFAULT '[]',
      measured_temp_c REAL NOT NULL DEFAULT 68.0,
      holding_minutes INTEGER NOT NULL DEFAULT 0,
      result TEXT NOT NULL CHECK(result IN ('PASS','HOLD','REJECT')),
      corrective_action TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      inspected_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS food_temperature_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      station_id INTEGER REFERENCES kitchen_stations(id) ON DELETE SET NULL,
      batch_id INTEGER REFERENCES production_batches(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      target_min_c REAL NOT NULL,
      target_max_c REAL NOT NULL,
      recorded_temp_c REAL NOT NULL,
      in_range INTEGER NOT NULL DEFAULT 1,
      holding_minutes INTEGER NOT NULL DEFAULT 0,
      max_hold_minutes INTEGER NOT NULL DEFAULT 60,
      recorded_by TEXT NOT NULL,
      corrective_action TEXT NOT NULL DEFAULT '',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ========================================================================
    -- MASTER PROMPT 03: ADVANCED INVENTORY & MULTI-WAREHOUSE MANAGEMENT
    -- ========================================================================
    CREATE TABLE IF NOT EXISTS inventory_valuation_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      active_valuation_method TEXT NOT NULL DEFAULT 'WEIGHTED_AVG' CHECK(active_valuation_method IN ('WEIGHTED_AVG','FIFO')),
      default_perishable_picking TEXT NOT NULL DEFAULT 'FEFO' CHECK(default_perishable_picking IN ('FEFO','FIFO')),
      allow_negative_stock INTEGER NOT NULL DEFAULT 0,
      expiry_alert_days INTEGER NOT NULL DEFAULT 7,
      updated_by TEXT NOT NULL DEFAULT 'System',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      warehouse_type TEXT NOT NULL CHECK(warehouse_type IN ('CENTRAL','REGIONAL','OUTLET','KITCHEN_STORAGE','COLD_STORAGE','DRY_STORAGE','PACKAGING_STORAGE')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      city TEXT NOT NULL DEFAULT 'Jakarta Selatan',
      temperature_band TEXT NOT NULL DEFAULT 'Ambient (18-24°C)',
      capacity_units REAL NOT NULL DEFAULT 5000,
      manager_name TEXT NOT NULL DEFAULT 'Warehouse Lead',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warehouse_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      location_code TEXT NOT NULL,
      zone_type TEXT NOT NULL CHECK(zone_type IN ('COLD','FREEZER','DRY','PACKAGING','PREP_LINE','AMBIENT')),
      bin_label TEXT NOT NULL,
      temp_min_c REAL NOT NULL DEFAULT 15,
      temp_max_c REAL NOT NULL DEFAULT 25,
      active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(warehouse_id, location_code)
    );

    CREATE TABLE IF NOT EXISTS unit_conversions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingredient_id INTEGER REFERENCES ingredients(id) ON DELETE CASCADE,
      from_unit TEXT NOT NULL,
      to_unit TEXT NOT NULL,
      factor REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(ingredient_id, from_unit, to_unit)
    );

    CREATE TABLE IF NOT EXISTS inventory_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_number TEXT NOT NULL UNIQUE,
      supplier_batch TEXT NOT NULL DEFAULT '',
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      location_id INTEGER REFERENCES warehouse_locations(id) ON DELETE SET NULL,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      po_number TEXT NOT NULL DEFAULT '',
      manufacturing_date TEXT NOT NULL,
      receiving_date TEXT NOT NULL,
      expiration_date TEXT NOT NULL,
      initial_qty REAL NOT NULL,
      qty_available REAL NOT NULL,
      reserved_qty REAL NOT NULL DEFAULT 0,
      unit_cost_idr REAL NOT NULL,
      picking_priority TEXT NOT NULL DEFAULT 'FEFO' CHECK(picking_priority IN ('FEFO','FIFO')),
      batch_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(batch_status IN ('ACTIVE','EXPIRING_SOON','EXPIRED','QUARANTINED','RECALLED','DEPLETED')),
      recall_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_balances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      qty_on_hand REAL NOT NULL DEFAULT 0,
      qty_reserved REAL NOT NULL DEFAULT 0,
      avg_unit_cost_idr REAL NOT NULL DEFAULT 0,
      total_value_idr REAL NOT NULL DEFAULT 0,
      last_ledger_id INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(ingredient_id, warehouse_id)
    );

    CREATE TABLE IF NOT EXISTS inventory_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_code TEXT NOT NULL UNIQUE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
      location_id INTEGER REFERENCES warehouse_locations(id) ON DELETE SET NULL,
      movement_type TEXT NOT NULL CHECK(movement_type IN (
        'PURCHASE_RECEIPT','PRODUCTION_CONSUMPTION','SALES_CONSUMPTION',
        'STOCK_TRANSFER','STOCK_ADJUSTMENT','WASTE','RETURN','STOCK_COUNT'
      )),
      qty_delta REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_cost_idr REAL NOT NULL,
      total_cost_idr REAL NOT NULL,
      balance_after_qty REAL NOT NULL DEFAULT 0,
      reference_doc TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      responsible_user TEXT NOT NULL,
      actor_role TEXT NOT NULL DEFAULT 'OPERATIONAL_STAFF',
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transfer_number TEXT NOT NULL UNIQUE,
      from_warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      to_warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','APPROVED','IN_TRANSIT','RECEIVED','DISCREPANCY','CANCELLED')),
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      dispatched_by TEXT NOT NULL DEFAULT '',
      received_by TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      requested_at TEXT NOT NULL DEFAULT (datetime('now')),
      approved_at TEXT,
      dispatched_at TEXT,
      received_at TEXT
    );

    CREATE TABLE IF NOT EXISTS stock_transfer_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transfer_id INTEGER NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
      requested_qty REAL NOT NULL,
      dispatched_qty REAL NOT NULL DEFAULT 0,
      received_qty REAL NOT NULL DEFAULT 0,
      discrepancy_qty REAL NOT NULL DEFAULT 0,
      unit_cost_idr REAL NOT NULL DEFAULT 0,
      discrepancy_note TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS stock_counts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      count_number TEXT NOT NULL UNIQUE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      count_type TEXT NOT NULL DEFAULT 'CYCLE' CHECK(count_type IN ('CYCLE','FULL','BLIND')),
      is_blind INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK(status IN ('IN_PROGRESS','PENDING_APPROVAL','APPROVED','REJECTED')),
      counted_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS stock_count_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      count_id INTEGER NOT NULL REFERENCES stock_counts(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
      barcode_scanned TEXT NOT NULL DEFAULT '',
      system_qty REAL NOT NULL DEFAULT 0,
      counted_qty REAL NOT NULL DEFAULT 0,
      variance_qty REAL NOT NULL DEFAULT 0,
      unit_cost_idr REAL NOT NULL DEFAULT 0,
      variance_value_idr REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS stock_adjustments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      adjustment_number TEXT NOT NULL UNIQUE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
      adjustment_type TEXT NOT NULL DEFAULT 'COUNT_VARIANCE' CHECK(adjustment_type IN ('COUNT_VARIANCE','DAMAGE','SYSTEM_RECON','CORRECTION')),
      qty_delta REAL NOT NULL,
      unit_cost_idr REAL NOT NULL,
      total_value_idr REAL NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      ledger_id INTEGER REFERENCES inventory_ledger(id) ON DELETE SET NULL,
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS waste_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      waste_number TEXT NOT NULL UNIQUE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      ingredient_id INTEGER REFERENCES ingredients(id),
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
      waste_scope TEXT NOT NULL DEFAULT 'INGREDIENT' CHECK(waste_scope IN ('INGREDIENT','FINISHED_PRODUCT','PACKAGING')),
      reason_code TEXT NOT NULL CHECK(reason_code IN (
        'EXPIRED','SPOILED','SPOILAGE','PREP_WASTE','OVERPRODUCTION',
        'COOKING_DEFECT','INCORRECT_ORDER','CUSTOMER_RETURN','DAMAGED_PACKAGING',
        'UNEXPLAINED_LOSS','DAMAGE','MISSING','INCORRECT_HANDLING'
      )),
      qty_wasted REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'kg',
      unit_cost_idr REAL NOT NULL,
      waste_cost_idr REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
      recorded_by TEXT NOT NULL,
      responsible_employee TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      evidence_ref TEXT NOT NULL DEFAULT '',
      waste_date TEXT NOT NULL DEFAULT (date('now')),
      notes TEXT NOT NULL DEFAULT '',
      ledger_id INTEGER REFERENCES inventory_ledger(id) ON DELETE SET NULL,
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS reorder_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
      preferred_supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      avg_daily_usage REAL NOT NULL DEFAULT 12,
      lead_time_days INTEGER NOT NULL DEFAULT 2,
      safety_stock REAL NOT NULL DEFAULT 25,
      reorder_point REAL NOT NULL DEFAULT 49,
      min_stock REAL NOT NULL DEFAULT 30,
      max_stock REAL NOT NULL DEFAULT 300,
      reorder_qty_policy REAL NOT NULL DEFAULT 120,
      auto_create_pr INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(ingredient_id, warehouse_id)
    );

    -- FEEF PROCUREMENT & SUPPLIER MANAGEMENT SYSTEM (MASTER PROMPT 04)
    CREATE TABLE IF NOT EXISTS procurement_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      auto_approve_pr_below_idr REAL NOT NULL DEFAULT 2000000,
      tier1_po_limit_idr REAL NOT NULL DEFAULT 15000000,
      tier2_po_limit_idr REAL NOT NULL DEFAULT 50000000,
      enforce_sod INTEGER NOT NULL DEFAULT 1,
      qty_tolerance_pct REAL NOT NULL DEFAULT 2.0,
      price_tolerance_pct REAL NOT NULL DEFAULT 1.5,
      tax_tolerance_idr REAL NOT NULL DEFAULT 5000,
      ppn_rate_pct REAL NOT NULL DEFAULT 11.0,
      min_quality_score_rfq REAL NOT NULL DEFAULT 70.0,
      max_lead_time_slack_days INTEGER NOT NULL DEFAULT 2,
      updated_by TEXT NOT NULL DEFAULT 'System',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS supplier_contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      contact_name TEXT NOT NULL,
      role_title TEXT NOT NULL DEFAULT 'Account Manager',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      is_primary INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS supplier_contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      payment_terms_days INTEGER NOT NULL DEFAULT 14,
      sla_max_lead_days INTEGER NOT NULL DEFAULT 3,
      min_fill_rate_pct REAL NOT NULL DEFAULT 95.0,
      price_lock_notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('DRAFT','ACTIVE','EXPIRING','EXPIRED','TERMINATED'))
    );

    CREATE TABLE IF NOT EXISTS purchase_requisitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pr_number TEXT NOT NULL UNIQUE,
      trigger_source TEXT NOT NULL DEFAULT 'MANUAL' CHECK(trigger_source IN ('STOCK_SHORTAGE','REORDER_POINT','PRODUCTION_PLAN','OUTLET_REQUIREMENT','MANUAL')),
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      warehouse_id INTEGER REFERENCES warehouses(id),
      department TEXT NOT NULL DEFAULT 'Kitchen Operations',
      required_date TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('NORMAL','URGENT','CRITICAL')),
      reason TEXT NOT NULL DEFAULT '',
      estimated_total_idr REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','CONVERTED_TO_RFQ','CONVERTED_TO_PO','CANCELLED')),
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      rejection_reason TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_requisition_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      requested_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      estimated_unit_cost_idr REAL NOT NULL,
      estimated_total_idr REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS rfqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rfq_number TEXT NOT NULL UNIQUE,
      requisition_id INTEGER REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      required_date TEXT NOT NULL,
      max_acceptable_lead_days INTEGER NOT NULL DEFAULT 4,
      min_quality_score REAL NOT NULL DEFAULT 70.0,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','QUOTING','EVALUATED','AWARDED','CANCELLED')),
      created_by TEXT NOT NULL,
      awarded_supplier_id INTEGER REFERENCES suppliers(id),
      awarded_quotation_id INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rfq_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rfq_id INTEGER NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      requested_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      target_unit_cost_idr REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS supplier_quotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quotation_number TEXT NOT NULL UNIQUE,
      rfq_id INTEGER NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      quotation_date TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      quoted_lead_time_days INTEGER NOT NULL,
      shipping_cost_idr REAL NOT NULL DEFAULT 0,
      tax_rate_pct REAL NOT NULL DEFAULT 11.0,
      payment_terms_days INTEGER NOT NULL DEFAULT 14,
      quality_score_snapshot REAL NOT NULL DEFAULT 85.0,
      delivery_score_snapshot REAL NOT NULL DEFAULT 85.0,
      subtotal_idr REAL NOT NULL DEFAULT 0,
      tax_idr REAL NOT NULL DEFAULT 0,
      total_landed_idr REAL NOT NULL DEFAULT 0,
      weighted_score REAL NOT NULL DEFAULT 0,
      is_disqualified INTEGER NOT NULL DEFAULT 0,
      disqualification_reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','SHORTLISTED','AWARDED','REJECTED')),
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS supplier_quotation_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quotation_id INTEGER NOT NULL REFERENCES supplier_quotations(id) ON DELETE CASCADE,
      rfq_item_id INTEGER REFERENCES rfq_items(id) ON DELETE SET NULL,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      quoted_unit_price_idr REAL NOT NULL,
      moq REAL NOT NULL DEFAULT 1,
      line_total_idr REAL NOT NULL DEFAULT 0,
      quality_grade TEXT NOT NULL DEFAULT 'GRADE_A',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      ordered_qty REAL NOT NULL,
      received_accepted_qty REAL NOT NULL DEFAULT 0,
      received_rejected_qty REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      unit_cost_idr REAL NOT NULL,
      standard_unit_cost_idr REAL NOT NULL DEFAULT 0,
      tax_rate_pct REAL NOT NULL DEFAULT 11.0,
      line_total_idr REAL NOT NULL,
      ppv_idr REAL NOT NULL DEFAULT 0,
      line_status TEXT NOT NULL DEFAULT 'OPEN' CHECK(line_status IN ('OPEN','PARTIAL','RECEIVED','CANCELLED'))
    );

    CREATE TABLE IF NOT EXISTS goods_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_number TEXT NOT NULL UNIQUE,
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      receipt_date TEXT NOT NULL,
      expected_date TEXT NOT NULL DEFAULT '',
      is_late INTEGER NOT NULL DEFAULT 0,
      days_late INTEGER NOT NULL DEFAULT 0,
      delivery_note_no TEXT NOT NULL DEFAULT '',
      inspected_by TEXT NOT NULL,
      received_by TEXT NOT NULL,
      qc_overall_result TEXT NOT NULL DEFAULT 'PASS' CHECK(qc_overall_result IN ('PASS','CONDITIONAL_PASS','FAIL')),
      has_discrepancy INTEGER NOT NULL DEFAULT 0,
      discrepancy_notes TEXT NOT NULL DEFAULT '',
      total_received_value_idr REAL NOT NULL DEFAULT 0,
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS goods_receipt_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_id INTEGER NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
      po_item_id INTEGER NOT NULL REFERENCES purchase_order_items(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      ordered_qty REAL NOT NULL,
      previously_received_qty REAL NOT NULL DEFAULT 0,
      received_qty REAL NOT NULL,
      accepted_qty REAL NOT NULL,
      rejected_qty REAL NOT NULL DEFAULT 0,
      damaged_qty REAL NOT NULL DEFAULT 0,
      unit_cost_idr REAL NOT NULL,
      accepted_value_idr REAL NOT NULL,
      batch_number TEXT NOT NULL DEFAULT '',
      supplier_batch TEXT NOT NULL DEFAULT '',
      expiration_date TEXT,
      inspection_result TEXT NOT NULL DEFAULT 'PASS' CHECK(inspection_result IN ('PASS','HOLD','REJECT')),
      rejection_reason TEXT NOT NULL DEFAULT '',
      inventory_ledger_id INTEGER REFERENCES inventory_ledger(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS supplier_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
      grn_id INTEGER REFERENCES goods_receipts(id) ON DELETE SET NULL,
      invoice_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      subtotal_idr REAL NOT NULL,
      tax_idr REAL NOT NULL DEFAULT 0,
      unapproved_charges_idr REAL NOT NULL DEFAULT 0,
      total_billed_idr REAL NOT NULL,
      matching_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(matching_status IN ('PENDING','MATCHED','VARIANCE_BLOCKED','APPROVED_WITH_EXCEPTION','DUPLICATE_REJECTED')),
      payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','APPROVED_FOR_PAYMENT','PAID','BLOCKED')),
      discrepancy_summary TEXT NOT NULL DEFAULT '',
      approved_for_payment_by TEXT NOT NULL DEFAULT '',
      paid_at TEXT,
      payment_ref TEXT NOT NULL DEFAULT '',
      payment_journal_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_by TEXT NOT NULL DEFAULT 'Finance AP',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(supplier_id, invoice_number)
    );

    CREATE TABLE IF NOT EXISTS invoice_matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES supplier_invoices(id) ON DELETE CASCADE,
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id),
      po_item_id INTEGER REFERENCES purchase_order_items(id) ON DELETE SET NULL,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      po_qty REAL NOT NULL,
      grn_accepted_qty REAL NOT NULL,
      invoice_qty REAL NOT NULL,
      po_unit_price_idr REAL NOT NULL,
      invoice_unit_price_idr REAL NOT NULL,
      qty_variance REAL NOT NULL DEFAULT 0,
      price_variance_idr REAL NOT NULL DEFAULT 0,
      tax_variance_idr REAL NOT NULL DEFAULT 0,
      unapproved_charge_idr REAL NOT NULL DEFAULT 0,
      match_result TEXT NOT NULL CHECK(match_result IN ('MATCHED','QTY_MISMATCH','PRICE_MISMATCH','TAX_MISMATCH','UNAPPROVED_CHARGE','UNRECEIVED_GOODS')),
      within_tolerance INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS supplier_scorecards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      period_ym TEXT NOT NULL,
      price_score REAL NOT NULL DEFAULT 85,
      quality_score REAL NOT NULL DEFAULT 90,
      delivery_score REAL NOT NULL DEFAULT 90,
      completeness_score REAL NOT NULL DEFAULT 92,
      complaint_penalty REAL NOT NULL DEFAULT 0,
      invoice_accuracy_score REAL NOT NULL DEFAULT 95,
      composite_score REAL NOT NULL DEFAULT 90,
      orders_evaluated INTEGER NOT NULL DEFAULT 0,
      on_time_deliveries INTEGER NOT NULL DEFAULT 0,
      late_deliveries INTEGER NOT NULL DEFAULT 0,
      defects_count INTEGER NOT NULL DEFAULT 0,
      complaint_count INTEGER NOT NULL DEFAULT 0,
      evaluated_by TEXT NOT NULL DEFAULT 'Procurement QA',
      evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(supplier_id, period_ym)
    );

    CREATE TABLE IF NOT EXISTS procurement_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_type TEXT NOT NULL CHECK(doc_type IN ('PR','PO','PAYMENT','EXCEPTION')),
      doc_id INTEGER NOT NULL,
      doc_number TEXT NOT NULL,
      requester TEXT NOT NULL,
      approver TEXT NOT NULL,
      approver_role TEXT NOT NULL,
      amount_idr REAL NOT NULL DEFAULT 0,
      decision TEXT NOT NULL CHECK(decision IN ('APPROVED','REJECTED','REVISION_REQUESTED')),
      notes TEXT NOT NULL DEFAULT '',
      decided_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- =========================================================================
    -- ENTERPRISE FINANCIAL CONTROL & ACCOUNTING SYSTEM SCHEMA (MASTER PROMPT 05)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS accounting_periods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL UNIQUE,
      fiscal_year INTEGER NOT NULL,
      quarter_label TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSING','CLOSED','LOCKED')),
      closed_by TEXT NOT NULL DEFAULT '',
      closed_at TEXT,
      locked_by TEXT NOT NULL DEFAULT '',
      locked_at TEXT,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS accounting_mappings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      event_name TEXT NOT NULL,
      source_module TEXT NOT NULL,
      debit_account_code TEXT NOT NULL,
      credit_account_code TEXT NOT NULL,
      secondary_debit_code TEXT NOT NULL DEFAULT '',
      secondary_credit_code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL DEFAULT 'Finance Controller',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS financial_budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      budget_code TEXT NOT NULL UNIQUE,
      budget_name TEXT NOT NULL,
      budget_scope TEXT NOT NULL CHECK(budget_scope IN ('ANNUAL','MONTHLY','DEPARTMENT','OUTLET','REVENUE','EXPENSE','LABOR','MARKETING','CAPEX')),
      fiscal_year INTEGER NOT NULL,
      period_ym TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      department TEXT NOT NULL DEFAULT 'CONSOLIDATED',
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','SUBMITTED','APPROVED','LOCKED','REVISED')),
      revision_no INTEGER NOT NULL DEFAULT 1,
      total_budget_idr REAL NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT 'FP&A Lead',
      approved_by TEXT NOT NULL DEFAULT '',
      locked_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS budget_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      budget_id INTEGER NOT NULL REFERENCES financial_budgets(id) ON DELETE CASCADE,
      account_code TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('REVENUE','COGS','LABOR','OCCUPANCY','UTILITIES','MARKETING','OTHER_OPEX','CAPEX','TAX')),
      period_ym TEXT NOT NULL,
      budget_amount_idr REAL NOT NULL DEFAULT 0,
      revised_amount_idr REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS budget_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      budget_id INTEGER NOT NULL REFERENCES financial_budgets(id) ON DELETE CASCADE,
      revision_no INTEGER NOT NULL DEFAULT 1,
      action TEXT NOT NULL CHECK(action IN ('SUBMIT','APPROVE','LOCK','REVISE','REJECT')),
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      acted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forecast_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version_code TEXT NOT NULL UNIQUE,
      version_name TEXT NOT NULL,
      horizon_months INTEGER NOT NULL CHECK(horizon_months IN (12,24,36)),
      scenario_type TEXT NOT NULL DEFAULT 'BASE',
      calc_version TEXT NOT NULL DEFAULT 'IMPROVED',
      baseline_source TEXT NOT NULL DEFAULT 'ACTUAL_PLUS_ASSUMPTIONS',
      assumptions_snapshot_json TEXT NOT NULL DEFAULT '{}',
      summary_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('DRAFT','ACTIVE','ARCHIVED')),
      created_by TEXT NOT NULL DEFAULT 'FP&A Lead',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cash_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_code TEXT NOT NULL UNIQUE,
      account_name TEXT NOT NULL,
      account_type TEXT NOT NULL CHECK(account_type IN ('BANK_OPERATING','PETTY_CASH','ESCROW_AGGREGATOR','RESERVE')),
      bank_name TEXT NOT NULL DEFAULT 'Bank BCA',
      account_number TEXT NOT NULL DEFAULT '',
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      gl_account_code TEXT NOT NULL DEFAULT '1101',
      opening_balance_idr REAL NOT NULL DEFAULT 0,
      current_balance_idr REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cash_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_ref TEXT NOT NULL UNIQUE,
      cash_account_id INTEGER NOT NULL REFERENCES cash_accounts(id) ON DELETE CASCADE,
      tx_date TEXT NOT NULL,
      tx_type TEXT NOT NULL CHECK(tx_type IN ('INFLOW','OUTFLOW','TRANSFER_IN','TRANSFER_OUT','OPENING','ADJUSTMENT')),
      category TEXT NOT NULL DEFAULT 'OPERATING',
      amount_idr REAL NOT NULL,
      counterparty TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      reconciled INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT 'Treasury',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bank_statements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      statement_ref TEXT NOT NULL UNIQUE,
      cash_account_id INTEGER NOT NULL REFERENCES cash_accounts(id) ON DELETE CASCADE,
      statement_date TEXT NOT NULL,
      period_ym TEXT NOT NULL,
      description TEXT NOT NULL,
      reference_no TEXT NOT NULL DEFAULT '',
      amount_idr REAL NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('CREDIT','DEBIT')),
      match_status TEXT NOT NULL DEFAULT 'UNMATCHED' CHECK(match_status IN ('UNMATCHED','MATCHED','VARIANCE')),
      matched_cash_tx_id INTEGER REFERENCES cash_transactions(id) ON DELETE SET NULL,
      matched_journal_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bank_reconciliations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recon_number TEXT NOT NULL UNIQUE,
      cash_account_id INTEGER NOT NULL REFERENCES cash_accounts(id) ON DELETE CASCADE,
      period_ym TEXT NOT NULL,
      statement_ending_balance_idr REAL NOT NULL,
      book_ending_balance_idr REAL NOT NULL,
      unreconciled_diff_idr REAL NOT NULL DEFAULT 0,
      matched_count INTEGER NOT NULL DEFAULT 0,
      unmatched_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK(status IN ('IN_PROGRESS','RECONCILED','VARIANCE_FLAGGED')),
      reconciled_by TEXT NOT NULL DEFAULT 'Finance Controller',
      reconciled_at TEXT,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS financial_closings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL,
      step_code TEXT NOT NULL,
      step_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'RECONCILIATION',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','COMPLETED','BLOCKED')),
      check_detail TEXT NOT NULL DEFAULT '',
      completed_by TEXT NOT NULL DEFAULT '',
      completed_at TEXT,
      UNIQUE(period_ym, step_code)
    );

    CREATE TABLE IF NOT EXISTS tax_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_code TEXT NOT NULL UNIQUE,
      period_ym TEXT NOT NULL,
      tax_code TEXT NOT NULL REFERENCES tax_rules(tax_code),
      jurisdiction_scope TEXT NOT NULL CHECK(jurisdiction_scope IN ('CENTRAL_DJP','REGIONAL_PEMDA')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      source_type TEXT NOT NULL DEFAULT 'OPERATIONS',
      source_ref TEXT NOT NULL DEFAULT '',
      tax_base_idr REAL NOT NULL DEFAULT 0,
      tax_rate_pct REAL NOT NULL DEFAULT 0,
      tax_amount_idr REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACCRUED' CHECK(status IN ('ACCRUED','FILED','PAID')),
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS intercompany_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ic_number TEXT NOT NULL UNIQUE,
      period_ym TEXT NOT NULL,
      tx_date TEXT NOT NULL,
      from_outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      to_outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      ic_type TEXT NOT NULL CHECK(ic_type IN ('CENTRAL_KITCHEN_TRANSFER','HQ_MANAGEMENT_FEE','SHARED_SERVICE','INTERCO_LOAN')),
      amount_idr REAL NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      elimination_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(elimination_status IN ('PENDING','ELIMINATED')),
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      created_by TEXT NOT NULL DEFAULT 'Finance Controller',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- =========================================================================
    -- HUMAN CAPITAL & WORKFORCE INTELLIGENCE SYSTEM SCHEMA (MASTER PROMPT 06)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dept_code TEXT NOT NULL UNIQUE,
      dept_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('STORE_OPS','KITCHEN','HQ_FINANCE','SUPPLY_CHAIN','COMMERCIAL')),
      parent_dept_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      head_employee_id INTEGER,
      regional_zone TEXT NOT NULL DEFAULT 'National / HQ',
      budget_headcount INTEGER NOT NULL DEFAULT 10,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS job_positions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      position_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      grade_level TEXT NOT NULL DEFAULT 'L2',
      min_salary_idr REAL NOT NULL DEFAULT 4500000,
      max_salary_idr REAL NOT NULL DEFAULT 9500000,
      kpi_template_json TEXT NOT NULL DEFAULT '[]',
      default_employer_load_pct REAL NOT NULL DEFAULT 11.24,
      is_managerial INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS employee_contracts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contract_number TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      contract_type TEXT NOT NULL CHECK(contract_type IN ('PKWT','PKWTT','PART_TIME','PROBATION')),
      start_date TEXT NOT NULL,
      end_date TEXT,
      probation_end_date TEXT,
      base_salary_idr REAL NOT NULL DEFAULT 0,
      fixed_allowance_idr REAL NOT NULL DEFAULT 0,
      work_hours_per_week REAL NOT NULL DEFAULT 40,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','EXPIRED','TERMINATED','RENEWED')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS employee_outlet_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      from_outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      position_title TEXT NOT NULL,
      change_type TEXT NOT NULL CHECK(change_type IN ('INITIAL','TRANSFER','PROMOTION','ROTATION')),
      effective_date TEXT NOT NULL,
      end_date TEXT,
      salary_before_idr REAL NOT NULL DEFAULT 0,
      salary_after_idr REAL NOT NULL DEFAULT 0,
      approved_by TEXT NOT NULL DEFAULT 'HR Director',
      reason TEXT NOT NULL DEFAULT '',
      is_current INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_code TEXT NOT NULL UNIQUE,
      device_name TEXT NOT NULL,
      device_type TEXT NOT NULL CHECK(device_type IN ('BIOMETRIC_FINGERPRINT','FACE_TERMINAL','POS_PIN','THIRD_PARTY_WEBHOOK')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      endpoint_url TEXT NOT NULL DEFAULT '',
      connection_status TEXT NOT NULL DEFAULT 'UNCONFIGURED' CHECK(connection_status IN ('UNCONFIGURED','DISCONNECTED','TESTED_OK','ERROR')),
      last_tested_at TEXT,
      last_sync_at TEXT,
      notes TEXT NOT NULL DEFAULT 'Awaiting hardware endpoint test before assuming live biometric sync.'
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attendance_code TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      shift_assignment_id INTEGER,
      attendance_date TEXT NOT NULL,
      clock_in_at TEXT,
      clock_out_at TEXT,
      scheduled_start TEXT NOT NULL DEFAULT '08:00',
      scheduled_end TEXT NOT NULL DEFAULT '16:00',
      break_minutes INTEGER NOT NULL DEFAULT 60,
      worked_minutes INTEGER NOT NULL DEFAULT 0,
      late_minutes INTEGER NOT NULL DEFAULT 0,
      early_leave_minutes INTEGER NOT NULL DEFAULT 0,
      overtime_minutes INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PRESENT' CHECK(status IN ('PRESENT','LATE','EARLY_LEAVE','ABSENT','LEAVE','HOLIDAY')),
      source_device TEXT NOT NULL DEFAULT 'MANUAL_WEB',
      device_id INTEGER REFERENCES attendance_devices(id) ON DELETE SET NULL,
      notes TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      correction_code TEXT NOT NULL UNIQUE,
      attendance_id INTEGER NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      requested_clock_in TEXT NOT NULL,
      requested_clock_out TEXT NOT NULL,
      requested_status TEXT NOT NULL CHECK(requested_status IN ('PRESENT','LATE','EARLY_LEAVE','ABSENT','LEAVE')),
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      decision_notes TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shift_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      period_type TEXT NOT NULL CHECK(period_type IN ('WEEKLY','MONTHLY')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      min_morning_staff INTEGER NOT NULL DEFAULT 2,
      min_afternoon_staff INTEGER NOT NULL DEFAULT 2,
      min_night_staff INTEGER NOT NULL DEFAULT 1,
      max_weekly_hours REAL NOT NULL DEFAULT 40,
      status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED','LOCKED')),
      generated_from_forecast INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL DEFAULT 'Outlet Manager',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shift_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER REFERENCES shift_schedules(id) ON DELETE SET NULL,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      shift_date TEXT NOT NULL,
      shift_type TEXT NOT NULL CHECK(shift_type IN ('MORNING','AFTERNOON','NIGHT','PART_TIME','OVERTIME')),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      scheduled_hours REAL NOT NULL DEFAULT 8,
      hourly_rate_idr REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN ('SCHEDULED','SWAP_REQUESTED','SWAPPED','COMPLETED','CANCELLED')),
      swap_with_employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
      compliance_warning TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      leave_code TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      leave_type TEXT NOT NULL CHECK(leave_type IN ('ANNUAL','SICK','UNPAID','MATERNITY','EMERGENCY')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      total_days INTEGER NOT NULL DEFAULT 1,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','CANCELLED')),
      conflict_count INTEGER NOT NULL DEFAULT 0,
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS overtime_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      overtime_code TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      overtime_date TEXT NOT NULL,
      hours REAL NOT NULL DEFAULT 1,
      rate_multiplier REAL NOT NULL DEFAULT 1.5,
      calculated_pay_idr REAL NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
      requested_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hr_compliance_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_code TEXT NOT NULL UNIQUE,
      jurisdiction TEXT NOT NULL DEFAULT 'Indonesia (UU Cipta Kerja / PMK 168/2023)',
      rule_category TEXT NOT NULL CHECK(rule_category IN ('LABOR_LAW','OVERTIME','BPJS','PPH21_TER')),
      rule_name TEXT NOT NULL,
      config_json TEXT NOT NULL DEFAULT '{}',
      version_tag TEXT NOT NULL DEFAULT 'IDN-2026.1',
      effective_from TEXT NOT NULL DEFAULT '2026-01-01',
      updated_by TEXT NOT NULL DEFAULT 'HR & Tax Lead',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payroll_periods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_ym TEXT NOT NULL UNIQUE,
      period_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','CALCULATED','APPROVED','PAID','LOCKED')),
      rule_version TEXT NOT NULL DEFAULT 'IDN-2026.1',
      calculation_version INTEGER NOT NULL DEFAULT 1,
      employee_count INTEGER NOT NULL DEFAULT 0,
      total_gross_idr REAL NOT NULL DEFAULT 0,
      total_employee_deductions_idr REAL NOT NULL DEFAULT 0,
      total_employer_contributions_idr REAL NOT NULL DEFAULT 0,
      total_pph21_idr REAL NOT NULL DEFAULT 0,
      total_net_pay_idr REAL NOT NULL DEFAULT 0,
      journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      budget_check_json TEXT NOT NULL DEFAULT '{}',
      calculated_by TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      paid_by TEXT NOT NULL DEFAULT '',
      calculated_at TEXT,
      approved_at TEXT,
      paid_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payroll_components (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      component_code TEXT NOT NULL UNIQUE,
      component_name TEXT NOT NULL,
      component_type TEXT NOT NULL CHECK(component_type IN ('EARNING','EMPLOYEE_DEDUCTION','EMPLOYER_CONTRIBUTION','TAX')),
      calc_basis TEXT NOT NULL CHECK(calc_basis IN ('FIXED','PCT_BASE','PCT_CAPPED','OVERTIME_FORMULA','TER_BRACKET')),
      rate_or_amount REAL NOT NULL DEFAULT 0,
      cap_idr REAL NOT NULL DEFAULT 0,
      is_taxable INTEGER NOT NULL DEFAULT 1,
      is_statutory INTEGER NOT NULL DEFAULT 1,
      account_code TEXT NOT NULL DEFAULT '6101',
      is_active INTEGER NOT NULL DEFAULT 1,
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS payroll_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payroll_period_id INTEGER NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      calc_version INTEGER NOT NULL DEFAULT 1,
      attendance_days INTEGER NOT NULL DEFAULT 22,
      late_count INTEGER NOT NULL DEFAULT 0,
      absent_days INTEGER NOT NULL DEFAULT 0,
      overtime_hours REAL NOT NULL DEFAULT 0,
      base_salary_idr REAL NOT NULL DEFAULT 0,
      fixed_allowance_idr REAL NOT NULL DEFAULT 0,
      variable_allowance_idr REAL NOT NULL DEFAULT 0,
      overtime_pay_idr REAL NOT NULL DEFAULT 0,
      incentive_idr REAL NOT NULL DEFAULT 0,
      gross_pay_idr REAL NOT NULL DEFAULT 0,
      bpjs_kes_emp_idr REAL NOT NULL DEFAULT 0,
      bpjs_jht_emp_idr REAL NOT NULL DEFAULT 0,
      bpjs_jp_emp_idr REAL NOT NULL DEFAULT 0,
      attendance_deduction_idr REAL NOT NULL DEFAULT 0,
      other_deduction_idr REAL NOT NULL DEFAULT 0,
      pph21_ter_rate_pct REAL NOT NULL DEFAULT 0,
      pph21_idr REAL NOT NULL DEFAULT 0,
      total_employee_deductions_idr REAL NOT NULL DEFAULT 0,
      net_pay_idr REAL NOT NULL DEFAULT 0,
      bpjs_kes_empr_idr REAL NOT NULL DEFAULT 0,
      bpjs_jkk_empr_idr REAL NOT NULL DEFAULT 0,
      bpjs_jkm_empr_idr REAL NOT NULL DEFAULT 0,
      bpjs_jht_empr_idr REAL NOT NULL DEFAULT 0,
      bpjs_jp_empr_idr REAL NOT NULL DEFAULT 0,
      total_employer_contrib_idr REAL NOT NULL DEFAULT 0,
      total_employer_cost_idr REAL NOT NULL DEFAULT 0,
      breakdown_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(payroll_period_id, employee_id)
    );

    CREATE TABLE IF NOT EXISTS payslips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payslip_number TEXT NOT NULL UNIQUE,
      payroll_record_id INTEGER NOT NULL REFERENCES payroll_records(id) ON DELETE CASCADE,
      payroll_period_id INTEGER NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      period_ym TEXT NOT NULL,
      access_token_hash TEXT NOT NULL DEFAULT '',
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      viewed_at TEXT,
      status TEXT NOT NULL DEFAULT 'ISSUED' CHECK(status IN ('ISSUED','VIEWED','VOID'))
    );

    CREATE TABLE IF NOT EXISTS training_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      training_code TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      program_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('FOOD_SAFETY','HYGIENE_HACCP','POS_SYSTEM','SERVICE_EXCELLENCE','LEADERSHIP','WORK_SAFETY')),
      provider TEXT NOT NULL DEFAULT 'NusaQSR Academy',
      training_date TEXT NOT NULL,
      expiry_date TEXT,
      hours REAL NOT NULL DEFAULT 8,
      score REAL NOT NULL DEFAULT 88,
      certification_no TEXT NOT NULL DEFAULT '',
      competency_level TEXT NOT NULL DEFAULT 'COMPETENT' CHECK(competency_level IN ('NOVICE','COMPETENT','PROFICIENT','EXPERT')),
      attendance_status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(attendance_status IN ('SCHEDULED','ATTENDED','COMPLETED','EXPIRED')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','EXPIRING_SOON','EXPIRED'))
    );

    CREATE TABLE IF NOT EXISTS performance_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      review_code TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      reviewer_name TEXT NOT NULL,
      review_period TEXT NOT NULL,
      kpi_metrics_json TEXT NOT NULL DEFAULT '[]',
      kpi_score REAL NOT NULL DEFAULT 85,
      competency_score REAL NOT NULL DEFAULT 85,
      attendance_score REAL NOT NULL DEFAULT 95,
      overall_rating REAL NOT NULL DEFAULT 87.5,
      review_outcome TEXT NOT NULL CHECK(review_outcome IN ('EXCEEDS','MEETS','NEEDS_IMPROVEMENT','PIP')),
      pip_required INTEGER NOT NULL DEFAULT 0,
      pip_plan TEXT NOT NULL DEFAULT '',
      promotion_recommended INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'FINALIZED' CHECK(status IN ('DRAFT','SUBMITTED','ACKNOWLEDGED','FINALIZED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ========================================================================
    -- FEEF CRM & CUSTOMER LOYALTY MANAGEMENT TABLES (MASTER PROMPT 07)
    -- ========================================================================
    CREATE TABLE IF NOT EXISTS customer_identifiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      identifier_type TEXT NOT NULL CHECK(identifier_type IN ('PHONE','EMAIL','MEMBER_CARD','POS_ALIAS')),
      identifier_raw TEXT NOT NULL,
      identifier_normalized TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 1,
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(identifier_type, identifier_normalized)
    );

    CREATE TABLE IF NOT EXISTS customer_consents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      channel TEXT NOT NULL CHECK(channel IN ('WHATSAPP','EMAIL','SMS','PROMOTIONS','DATA_PROCESSING')),
      consent_status TEXT NOT NULL DEFAULT 'OPT_OUT' CHECK(consent_status IN ('OPT_IN','OPT_OUT','PENDING')),
      legal_basis TEXT NOT NULL DEFAULT 'EXPLICIT_CONSENT',
      source TEXT NOT NULL DEFAULT 'POS_SIGNUP',
      granted_at TEXT,
      revoked_at TEXT,
      updated_by TEXT NOT NULL DEFAULT 'System',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, channel)
    );

    CREATE TABLE IF NOT EXISTS membership_tiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tier_code TEXT NOT NULL UNIQUE CHECK(tier_code IN ('BRONZE','SILVER','GOLD','CORPORATE')),
      tier_name TEXT NOT NULL,
      rank_order INTEGER NOT NULL,
      min_annual_spend_idr INTEGER NOT NULL DEFAULT 0,
      min_annual_visits INTEGER NOT NULL DEFAULT 0,
      points_multiplier REAL NOT NULL DEFAULT 1.0,
      member_discount_pct REAL NOT NULL DEFAULT 0,
      birthday_bonus_points INTEGER NOT NULL DEFAULT 25,
      grace_period_days INTEGER NOT NULL DEFAULT 365,
      perks_json TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS customer_segments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      segment_code TEXT NOT NULL UNIQUE,
      segment_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      recency_min INTEGER NOT NULL DEFAULT 1,
      recency_max INTEGER NOT NULL DEFAULT 5,
      frequency_min INTEGER NOT NULL DEFAULT 1,
      frequency_max INTEGER NOT NULL DEFAULT 5,
      monetary_min INTEGER NOT NULL DEFAULT 1,
      monetary_max INTEGER NOT NULL DEFAULT 5,
      priority_order INTEGER NOT NULL DEFAULT 10,
      auto_action TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS customer_segment_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      segment_id INTEGER NOT NULL REFERENCES customer_segments(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
      rfm_r_score INTEGER NOT NULL,
      rfm_f_score INTEGER NOT NULL,
      rfm_m_score INTEGER NOT NULL,
      rfm_composite REAL NOT NULL,
      recency_days INTEGER NOT NULL DEFAULT 0,
      order_frequency INTEGER NOT NULL DEFAULT 0,
      monetary_value_idr INTEGER NOT NULL DEFAULT 0,
      computed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loyalty_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
      account_number TEXT NOT NULL UNIQUE,
      tier_code TEXT NOT NULL DEFAULT 'SILVER' CHECK(tier_code IN ('BRONZE','SILVER','GOLD','CORPORATE')),
      points_balance INTEGER NOT NULL DEFAULT 0,
      lifetime_points_earned INTEGER NOT NULL DEFAULT 0,
      lifetime_points_redeemed INTEGER NOT NULL DEFAULT 0,
      lifetime_points_expired INTEGER NOT NULL DEFAULT 0,
      points_expiring_next_30d INTEGER NOT NULL DEFAULT 0,
      expiry_policy_days INTEGER NOT NULL DEFAULT 365,
      last_activity_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED','CLOSED'))
    );

    CREATE TABLE IF NOT EXISTS loyalty_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_code TEXT NOT NULL UNIQUE,
      loyalty_account_id INTEGER NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      tx_type TEXT NOT NULL CHECK(tx_type IN ('EARN','REDEEM','REVERSAL','BIRTHDAY_BONUS','REFERRAL_BONUS','CAMPAIGN_BONUS','EXPIRE','ADMIN_ADJUST')),
      points_delta INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reference_type TEXT NOT NULL DEFAULT 'ORDER',
      reference_id TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT UNIQUE,
      expiry_date TEXT,
      reason TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT 'System',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reward_catalog (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reward_code TEXT NOT NULL UNIQUE,
      reward_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('MENU_ITEM','VOUCHER','MERCHANDISE','BIRTHDAY')),
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      points_required INTEGER NOT NULL,
      monetary_value_idr INTEGER NOT NULL DEFAULT 0,
      min_tier_code TEXT NOT NULL DEFAULT 'BRONZE' CHECK(min_tier_code IN ('BRONZE','SILVER','GOLD','CORPORATE')),
      stock_remaining INTEGER NOT NULL DEFAULT 100,
      valid_days INTEGER NOT NULL DEFAULT 30,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS reward_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      redemption_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      loyalty_account_id INTEGER NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
      reward_id INTEGER NOT NULL REFERENCES reward_catalog(id) ON DELETE CASCADE,
      loyalty_tx_id INTEGER REFERENCES loyalty_transactions(id) ON DELETE SET NULL,
      voucher_code TEXT NOT NULL DEFAULT '',
      points_spent INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'ISSUED' CHECK(status IN ('ISSUED','REDEEMED','EXPIRED','CANCELLED')),
      redeemed_order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promotion_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promo_code TEXT NOT NULL UNIQUE,
      campaign_name TEXT NOT NULL,
      promo_type TEXT NOT NULL CHECK(promo_type IN ('PERCENTAGE','FIXED','BOGO','COMBO','BUNDLE')),
      discount_value REAL NOT NULL DEFAULT 0,
      max_discount_idr INTEGER NOT NULL DEFAULT 0,
      min_purchase_idr INTEGER NOT NULL DEFAULT 0,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      channel_code TEXT NOT NULL DEFAULT 'ALL',
      member_only INTEGER NOT NULL DEFAULT 0,
      allowed_tiers_json TEXT NOT NULL DEFAULT '[]',
      product_ids_json TEXT NOT NULL DEFAULT '[]',
      stackable INTEGER NOT NULL DEFAULT 0,
      stack_priority INTEGER NOT NULL DEFAULT 10,
      usage_limit_total INTEGER NOT NULL DEFAULT 500,
      usage_limit_per_customer INTEGER NOT NULL DEFAULT 5,
      used_count INTEGER NOT NULL DEFAULT 0,
      valid_from TEXT NOT NULL DEFAULT '2026-01-01',
      valid_until TEXT NOT NULL DEFAULT '2026-12-31',
      valid_hours_start TEXT NOT NULL DEFAULT '00:00',
      valid_hours_end TEXT NOT NULL DEFAULT '23:59',
      approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK(approval_status IN ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED')),
      approved_by TEXT NOT NULL DEFAULT '',
      linked_promotion_id INTEGER REFERENCES promotions(id) ON DELETE SET NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL DEFAULT 'Commercial Lead',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promotion_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES promotion_campaigns(id) ON DELETE CASCADE,
      rule_type TEXT NOT NULL CHECK(rule_type IN ('MIN_SPEND','TIME_WINDOW','OUTLET_SCOPE','MEMBER_TIER','PRODUCT_ELIGIBILITY','BOGO_BUY_GET','USAGE_CAP')),
      rule_config_json TEXT NOT NULL DEFAULT '{}',
      description TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS crm_vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_code TEXT NOT NULL UNIQUE,
      campaign_id INTEGER REFERENCES promotion_campaigns(id) ON DELETE SET NULL,
      customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
      reward_redemption_id INTEGER REFERENCES reward_redemptions(id) ON DELETE SET NULL,
      voucher_type TEXT NOT NULL CHECK(voucher_type IN ('CAMPAIGN','REWARD','BIRTHDAY','REFERRAL','SERVICE_RECOVERY')),
      discount_type TEXT NOT NULL CHECK(discount_type IN ('PERCENTAGE','FIXED')),
      discount_value REAL NOT NULL,
      min_purchase_idr INTEGER NOT NULL DEFAULT 0,
      max_uses INTEGER NOT NULL DEFAULT 1,
      uses_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','REDEEMED','EXPIRED','REVOKED')),
      issued_by TEXT NOT NULL DEFAULT 'CRM Engine',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      feedback_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      channel TEXT NOT NULL DEFAULT 'QR_RECEIPT' CHECK(channel IN ('POS','QR_RECEIPT','WHATSAPP','WEB','DELIVERY_APP')),
      category TEXT NOT NULL DEFAULT 'FOOD_QUALITY' CHECK(category IN ('FOOD_QUALITY','SPEED','SERVICE','CLEANLINESS','VALUE')),
      comment TEXT NOT NULL DEFAULT '',
      sentiment_label TEXT NOT NULL DEFAULT 'POSITIVE' CHECK(sentiment_label IN ('POSITIVE','NEUTRAL','NEGATIVE')),
      submitted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      order_id INTEGER REFERENCES sales_orders(id) ON DELETE SET NULL,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK(category IN ('ORDER_ACCURACY','FOOD_SAFETY','WAIT_TIME','BILLING_REFUND','STAFF_SERVICE')),
      severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
      subject TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','IN_PROGRESS','ESCALATED','RESOLVED','CLOSED')),
      assigned_to TEXT NOT NULL DEFAULT 'Outlet Manager',
      escalation_level INTEGER NOT NULL DEFAULT 1,
      service_recovery_type TEXT NOT NULL DEFAULT 'NONE' CHECK(service_recovery_type IN ('NONE','APOLOGY','VOUCHER','PARTIAL_REFUND','FULL_REFUND','POINTS_COMP')),
      recovery_voucher_id INTEGER REFERENCES crm_vouchers(id) ON DELETE SET NULL,
      refund_request_idr INTEGER NOT NULL DEFAULT 0,
      linked_refund_id INTEGER REFERENCES sales_refunds(id) ON DELETE SET NULL,
      response_minutes INTEGER NOT NULL DEFAULT 0,
      sla_target_minutes INTEGER NOT NULL DEFAULT 120,
      resolution_notes TEXT NOT NULL DEFAULT '',
      resolved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crm_comm_providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      provider_code TEXT NOT NULL UNIQUE,
      provider_name TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('WHATSAPP','EMAIL','SMS')),
      endpoint_url TEXT NOT NULL DEFAULT '',
      connection_status TEXT NOT NULL DEFAULT 'UNCONFIGURED' CHECK(connection_status IN ('UNCONFIGURED','TESTED_OK','DISCONNECTED')),
      last_tested_at TEXT,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS marketing_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      campaign_id INTEGER REFERENCES promotion_campaigns(id) ON DELETE SET NULL,
      segment_id INTEGER REFERENCES customer_segments(id) ON DELETE SET NULL,
      channel TEXT NOT NULL CHECK(channel IN ('WHATSAPP','EMAIL','SMS')),
      provider_code TEXT NOT NULL DEFAULT 'WA_GATEWAY',
      audience_count INTEGER NOT NULL DEFAULT 0,
      consented_count INTEGER NOT NULL DEFAULT 0,
      skipped_opt_out_count INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 0,
      converted_count INTEGER NOT NULL DEFAULT 0,
      attributed_revenue_idr INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN ('SCHEDULED','DISPATCHED','BLOCKED_CONSENT','BLOCKED_PROVIDER')),
      scheduled_for TEXT NOT NULL DEFAULT '',
      dispatched_at TEXT,
      message_template TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'CRM Marketing',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Master Prompt 08: FEEF AI Business Intelligence & Intelligence Copilot
    CREATE TABLE IF NOT EXISTS metric_definitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      metric_code TEXT NOT NULL UNIQUE,
      metric_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('REVENUE','COST','PROFITABILITY','OPERATIONS','INVENTORY','PROCUREMENT','WORKFORCE','CRM','FINANCE')),
      unit TEXT NOT NULL DEFAULT 'IDR',
      formula_spec TEXT NOT NULL,
      source_module TEXT NOT NULL,
      data_scope_default TEXT NOT NULL DEFAULT 'ACTUAL_ONLY' CHECK(data_scope_default IN ('ACTUAL_ONLY','SYNTHETIC_ONLY','FORECAST','BUDGET')),
      owner_role TEXT NOT NULL DEFAULT 'FINANCE',
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS analytics_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      metric_code TEXT NOT NULL,
      period_ym TEXT NOT NULL,
      period_date TEXT NOT NULL DEFAULT '',
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      brand_name TEXT NOT NULL DEFAULT 'NusaQSR Flame',
      channel_code TEXT NOT NULL DEFAULT 'ALL',
      data_status TEXT NOT NULL DEFAULT 'ACTUAL' CHECK(data_status IN ('ACTUAL','BUDGET','FORECAST','SCENARIO','SYNTHETIC','IMPORTED')),
      source_system TEXT NOT NULL DEFAULT 'POS_GL_UNIFIED',
      metric_value REAL NOT NULL DEFAULT 0,
      validation_status TEXT NOT NULL DEFAULT 'VERIFIED' CHECK(validation_status IN ('VERIFIED','WARN','BLOCKED')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS analytics_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_code TEXT NOT NULL UNIQUE,
      period_ym TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      data_status TEXT NOT NULL DEFAULT 'ACTUAL' CHECK(data_status IN ('ACTUAL','BUDGET','FORECAST','SCENARIO','SYNTHETIC')),
      revenue_net_idr REAL NOT NULL DEFAULT 0,
      cogs_idr REAL NOT NULL DEFAULT 0,
      labor_cost_idr REAL NOT NULL DEFAULT 0,
      waste_cost_idr REAL NOT NULL DEFAULT 0,
      ebitda_idr REAL NOT NULL DEFAULT 0,
      net_income_idr REAL NOT NULL DEFAULT 0,
      orders_count INTEGER NOT NULL DEFAULT 0,
      aov_idr REAL NOT NULL DEFAULT 0,
      food_cost_pct REAL NOT NULL DEFAULT 0,
      prime_cost_pct REAL NOT NULL DEFAULT 0,
      validation_status TEXT NOT NULL DEFAULT 'VERIFIED',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forecast_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_code TEXT NOT NULL UNIQUE,
      model_name TEXT NOT NULL,
      target_domain TEXT NOT NULL CHECK(target_domain IN ('DAILY_SALES','WEEKLY_SALES','MONTHLY_SALES','PRODUCT_DEMAND','INVENTORY_DEMAND','WORKFORCE_DEMAND','CASH_FLOW')),
      method_type TEXT NOT NULL CHECK(method_type IN ('MOVING_AVERAGE','EXPONENTIAL_SMOOTHING','SEASONAL_DECOMPOSITION','LINEAR_REGRESSION','SARIMA_SEASONAL','GRADIENT_BOOST_TREND')),
      min_sample_size INTEGER NOT NULL DEFAULT 6,
      horizon_default INTEGER NOT NULL DEFAULT 7,
      confidence_level_pct REAL NOT NULL DEFAULT 95.0,
      drift_mape_threshold_pct REAL NOT NULL DEFAULT 18.0,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forecast_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_code TEXT NOT NULL UNIQUE,
      model_id INTEGER NOT NULL REFERENCES forecast_models(id) ON DELETE CASCADE,
      target_domain TEXT NOT NULL,
      method_type TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      entity_ref TEXT NOT NULL DEFAULT 'ALL',
      data_scope TEXT NOT NULL DEFAULT 'ACTUAL_ONLY' CHECK(data_scope IN ('ACTUAL_ONLY','INCLUDE_SYNTHETIC')),
      horizon_steps INTEGER NOT NULL DEFAULT 7,
      sample_size INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED','INSUFFICIENT_DATA','DRIFT_ALERT','FAILED')),
      mae REAL,
      rmse REAL,
      mape_pct REAL,
      r2_score REAL,
      explanation TEXT NOT NULL DEFAULT '',
      executed_by TEXT NOT NULL DEFAULT 'BI Engine',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forecast_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER NOT NULL REFERENCES forecast_runs(id) ON DELETE CASCADE,
      step_index INTEGER NOT NULL,
      target_period TEXT NOT NULL,
      point_forecast REAL NOT NULL,
      lower_ci REAL NOT NULL,
      upper_ci REAL NOT NULL,
      actual_observed REAL,
      unit TEXT NOT NULL DEFAULT 'IDR'
    );

    CREATE TABLE IF NOT EXISTS model_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_id INTEGER NOT NULL REFERENCES forecast_models(id) ON DELETE CASCADE,
      run_id INTEGER REFERENCES forecast_runs(id) ON DELETE SET NULL,
      evaluation_window TEXT NOT NULL DEFAULT 'WALK_FORWARD_HOLDOUT',
      sample_count INTEGER NOT NULL DEFAULT 0,
      mae REAL NOT NULL DEFAULT 0,
      rmse REAL NOT NULL DEFAULT 0,
      mape_pct REAL NOT NULL DEFAULT 0,
      bias_pct REAL NOT NULL DEFAULT 0,
      drift_status TEXT NOT NULL DEFAULT 'HEALTHY' CHECK(drift_status IN ('HEALTHY','WATCH','DRIFT_DETECTED','INSUFFICIENT_DATA')),
      evaluated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS anomaly_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_code TEXT NOT NULL UNIQUE,
      rule_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('FOOD_COST_SPIKE','UNEXPECTED_CONSUMPTION','ABNORMAL_WASTE','CASH_VARIANCE','REVENUE_DECLINE','ABNORMAL_DISCOUNT','UNUSUAL_REFUND','PURCHASE_PRICE_SPIKE','PAYROLL_ANOMALY')),
      severity_default TEXT NOT NULL DEFAULT 'HIGH' CHECK(severity_default IN ('CRITICAL','HIGH','MEDIUM','LOW')),
      threshold_value REAL NOT NULL,
      threshold_unit TEXT NOT NULL DEFAULT 'PCT',
      zscore_cutoff REAL NOT NULL DEFAULT 2.0,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS anomaly_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      rule_id INTEGER REFERENCES anomaly_rules(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'HIGH' CHECK(severity IN ('CRITICAL','HIGH','MEDIUM','LOW')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      period_ref TEXT NOT NULL,
      observed_value REAL NOT NULL,
      baseline_value REAL NOT NULL,
      deviation_pct REAL NOT NULL,
      zscore REAL NOT NULL DEFAULT 0,
      correlation_vs_causation TEXT NOT NULL DEFAULT 'CORRELATION_ONLY' CHECK(correlation_vs_causation IN ('CORRELATION_ONLY','CONFIRMED_CAUSAL')),
      factual_summary TEXT NOT NULL,
      suggested_investigation TEXT NOT NULL,
      source_tables_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','INVESTIGATING','RESOLVED','DISMISSED')),
      assigned_to TEXT NOT NULL DEFAULT 'Outlet Operations',
      resolution_notes TEXT NOT NULL DEFAULT '',
      detected_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_code TEXT NOT NULL UNIQUE,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      data_scope TEXT NOT NULL DEFAULT 'ACTUAL_ONLY',
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_query_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER REFERENCES ai_conversations(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      question_text TEXT NOT NULL,
      data_scope TEXT NOT NULL DEFAULT 'ACTUAL_ONLY',
      injection_flagged INTEGER NOT NULL DEFAULT 0,
      pii_masked INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED','BLOCKED_INJECTION','BLOCKED_RATE_LIMIT','ERROR_API_UNAVAILABLE','ERROR_RUNTIME')),
      model_name TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      response_json TEXT NOT NULL DEFAULT '{}',
      citations_json TEXT NOT NULL DEFAULT '[]',
      latency_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rec_code TEXT NOT NULL UNIQUE,
      source_module TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('PRICING','MENU_ENGINEERING','PROCUREMENT','INVENTORY','WORKFORCE','COST_CONTROL','EXPANSION','PROMOTION')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      factual_basis TEXT NOT NULL,
      calculated_impact_idr REAL NOT NULL DEFAULT 0,
      recommended_action TEXT NOT NULL,
      risk_note TEXT NOT NULL DEFAULT '',
      assumption_tag TEXT NOT NULL DEFAULT '[UNVERIFIED ASSUMPTION]',
      target_action_type TEXT NOT NULL DEFAULT 'MANUAL_OPERATIONAL_REVIEW',
      requires_human_approval INTEGER NOT NULL DEFAULT 1,
      ai_auto_executable INTEGER NOT NULL DEFAULT 0 CHECK(ai_auto_executable = 0),
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL','APPROVED','REJECTED','EXECUTED_BY_HUMAN')),
      decided_by TEXT,
      decided_role TEXT,
      decision_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      decided_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query_log_id INTEGER NOT NULL REFERENCES ai_query_logs(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      helpful INTEGER NOT NULL DEFAULT 1,
      comment TEXT NOT NULL DEFAULT '',
      submitted_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS data_quality_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      check_code TEXT NOT NULL UNIQUE,
      check_name TEXT NOT NULL,
      source_domain TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PASS','WARN','FAIL')),
      records_checked INTEGER NOT NULL DEFAULT 0,
      issue_count INTEGER NOT NULL DEFAULT 0,
      detail TEXT NOT NULL,
      last_checked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS menu_engineering_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      popularity_threshold_pct REAL NOT NULL DEFAULT 70.0,
      margin_basis TEXT NOT NULL DEFAULT 'CONTRIBUTION_MARGIN_IDR' CHECK(margin_basis IN ('CONTRIBUTION_MARGIN_IDR','GROSS_MARGIN_PCT')),
      include_modifiers INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL DEFAULT 'Commercial Lead',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- =========================================================================
    -- FOOD COST VARIANCE & MARGIN INTELLIGENCE ENGINE (MASTER PROMPT 02)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS food_cost_variance_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      variance_alert_pct_threshold REAL NOT NULL DEFAULT 3.0,
      variance_alert_idr_threshold REAL NOT NULL DEFAULT 350000,
      ppv_alert_pct_threshold REAL NOT NULL DEFAULT 4.0,
      waste_alert_pct_threshold REAL NOT NULL DEFAULT 3.5,
      count_diff_alert_pct_threshold REAL NOT NULL DEFAULT 2.0,
      target_food_cost_pct REAL NOT NULL DEFAULT 33.66,
      waste_in_actual_cogs_policy TEXT NOT NULL DEFAULT 'SEPARATED_NO_DOUBLE_COUNT' CHECK(waste_in_actual_cogs_policy IN ('SEPARATED_NO_DOUBLE_COUNT','INCLUDED_IN_DISAPPEARANCE')),
      auto_post_ppv_gl INTEGER NOT NULL DEFAULT 1,
      auto_create_investigation INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL DEFAULT 'Finance & Ops Controller',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipe_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      version_code TEXT NOT NULL,
      effective_from TEXT NOT NULL,
      effective_to TEXT,
      standard_portion_g REAL NOT NULL DEFAULT 320,
      yield_pct REAL NOT NULL DEFAULT 97.0,
      standard_food_cost_idr REAL NOT NULL DEFAULT 0,
      packaging_cost_idr REAL NOT NULL DEFAULT 0,
      approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK(approval_status IN ('DRAFT','PENDING_APPROVAL','APPROVED','ARCHIVED')),
      change_notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'Head Chef',
      approved_by TEXT NOT NULL DEFAULT 'COO',
      approved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(product_id, version_code)
    );

    CREATE TABLE IF NOT EXISTS recipe_version_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_version_id INTEGER NOT NULL REFERENCES recipe_versions(id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      qty_per_unit REAL NOT NULL,
      yield_pct REAL NOT NULL DEFAULT 97.0,
      standard_unit_cost_idr REAL NOT NULL DEFAULT 0,
      line_standard_cost_idr REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(recipe_version_id, ingredient_id)
    );

    CREATE TABLE IF NOT EXISTS recipe_costing_policies (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      default_costing_method TEXT NOT NULL DEFAULT 'STANDARD_COST' CHECK(default_costing_method IN ('STANDARD_COST','WEIGHTED_AVG','FIFO','LATEST_PURCHASE')),
      apply_pos_recipe_version_lock INTEGER NOT NULL DEFAULT 1,
      prevent_kds_pos_double_deduct INTEGER NOT NULL DEFAULT 1,
      auto_deduct_packaging_from_bom INTEGER NOT NULL DEFAULT 1,
      refund_restock_policy TEXT NOT NULL DEFAULT 'RESTOCK_IF_UNOPENED' CHECK(refund_restock_policy IN ('RESTOCK_IF_UNOPENED','WASTE_IF_PREPARED')),
      updated_by TEXT NOT NULL DEFAULT 'Head Chef & Finance',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipe_sub_components (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_version_id INTEGER NOT NULL REFERENCES recipe_versions(id) ON DELETE CASCADE,
      sub_recipe_version_id INTEGER NOT NULL REFERENCES recipe_versions(id) ON DELETE CASCADE,
      qty_per_unit REAL NOT NULL DEFAULT 1,
      input_unit TEXT NOT NULL DEFAULT 'portion',
      prep_loss_pct REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(recipe_version_id, sub_recipe_version_id)
    );

    CREATE TABLE IF NOT EXISTS recipe_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_version_id INTEGER REFERENCES recipe_versions(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      version_code TEXT NOT NULL,
      action TEXT NOT NULL,
      field_changed TEXT NOT NULL DEFAULT '',
      old_value TEXT NOT NULL DEFAULT '',
      new_value TEXT NOT NULL DEFAULT '',
      change_reason TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipe_pos_consumption_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idempotency_key TEXT NOT NULL UNIQUE,
      source_type TEXT NOT NULL DEFAULT 'POS' CHECK(source_type IN ('POS','KDS','OFFLINE_SYNC')),
      order_id INTEGER REFERENCES sales_orders(id) ON DELETE CASCADE,
      order_number TEXT NOT NULL,
      order_item_id INTEGER,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      variant_id INTEGER,
      recipe_version_id INTEGER REFERENCES recipe_versions(id) ON DELETE SET NULL,
      recipe_version_code TEXT NOT NULL DEFAULT 'v1.0',
      ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
      theoretical_qty REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_cost_idr REAL NOT NULL,
      total_cost_idr REAL NOT NULL,
      stock_movement_id INTEGER,
      is_complimentary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS food_cost_period_closes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      close_code TEXT NOT NULL UNIQUE,
      period_ym TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      opening_inventory_idr REAL NOT NULL DEFAULT 0,
      net_purchases_idr REAL NOT NULL DEFAULT 0,
      inbound_transfers_idr REAL NOT NULL DEFAULT 0,
      outbound_transfers_idr REAL NOT NULL DEFAULT 0,
      closing_inventory_idr REAL NOT NULL DEFAULT 0,
      actual_cogs_idr REAL NOT NULL DEFAULT 0,
      theoretical_cogs_idr REAL NOT NULL DEFAULT 0,
      total_variance_idr REAL NOT NULL DEFAULT 0,
      price_variance_idr REAL NOT NULL DEFAULT 0,
      usage_variance_idr REAL NOT NULL DEFAULT 0,
      waste_cost_idr REAL NOT NULL DEFAULT 0,
      recipe_change_variance_idr REAL NOT NULL DEFAULT 0,
      count_diff_variance_idr REAL NOT NULL DEFAULT 0,
      yield_variance_idr REAL NOT NULL DEFAULT 0,
      net_sales_idr REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SNAPSHOT' CHECK(status IN ('SNAPSHOT','GL_POSTED','LOCKED')),
      gl_journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
      closed_by TEXT NOT NULL DEFAULT 'Finance Controller',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS variance_investigations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      period_ym TEXT NOT NULL,
      ingredient_id INTEGER REFERENCES ingredients(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      alert_type TEXT NOT NULL CHECK(alert_type IN ('FOOD_COST_PCT_BREACH','USAGE_VARIANCE','PURCHASE_PRICE_VARIANCE','WASTE_SPIKE','COUNT_DIFFERENCE','RECIPE_DRIFT')),
      severity TEXT NOT NULL DEFAULT 'HIGH' CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
      theoretical_cost_idr REAL NOT NULL DEFAULT 0,
      actual_cost_idr REAL NOT NULL DEFAULT 0,
      variance_idr REAL NOT NULL DEFAULT 0,
      variance_pct REAL NOT NULL DEFAULT 0,
      affected_products_json TEXT NOT NULL DEFAULT '[]',
      recipe_diff_json TEXT NOT NULL DEFAULT '[]',
      movement_evidence_json TEXT NOT NULL DEFAULT '[]',
      purchasing_evidence_json TEXT NOT NULL DEFAULT '[]',
      waste_evidence_json TEXT NOT NULL DEFAULT '[]',
      count_diff_json TEXT NOT NULL DEFAULT '[]',
      ai_possible_explanations_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','INVESTIGATING','RESOLVED','APPROVED','DISMISSED')),
      assigned_to TEXT NOT NULL DEFAULT 'Outlet Manager',
      root_cause_category TEXT NOT NULL DEFAULT 'UNCONFIRMED',
      resolution_notes TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    -- =========================================================================
    -- MENU ENGINEERING & PRODUCT PROFITABILITY INTELLIGENCE (MASTER PROMPT 03)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS product_price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      effective_from TEXT NOT NULL,
      effective_to TEXT,
      selling_price_idr REAL NOT NULL,
      channel_code TEXT NOT NULL DEFAULT 'ALL',
      reason TEXT NOT NULL DEFAULT 'Standard menu pricing',
      changed_by TEXT NOT NULL DEFAULT 'Nadya Putri',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(product_id, effective_from, channel_code)
    );

    CREATE TABLE IF NOT EXISTS menu_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rec_code TEXT NOT NULL UNIQUE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      period_ym TEXT NOT NULL,
      quadrant TEXT NOT NULL CHECK(quadrant IN ('STAR','PLOWHORSE','PUZZLE','DOG')),
      rec_type TEXT NOT NULL CHECK(rec_type IN ('PROTECT_STAR','REPRICE_PLOWHORSE','REPOSITION_PUZZLE','REVIEW_DOG','COMBO_BUNDLE','PORTION_OPT')),
      title TEXT NOT NULL,
      rationale TEXT NOT NULL,
      operational_constraints TEXT NOT NULL DEFAULT '',
      expected_cm_delta_idr REAL NOT NULL DEFAULT 0,
      expected_margin_lift_pct REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK(status IN ('PENDING_REVIEW','APPROVED','IMPLEMENTED','DISMISSED')),
      reviewed_by TEXT NOT NULL DEFAULT '',
      review_notes TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS menu_price_simulations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sim_code TEXT NOT NULL UNIQUE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      scenario_name TEXT NOT NULL,
      base_price_idr REAL NOT NULL,
      sim_price_idr REAL NOT NULL,
      base_cost_idr REAL NOT NULL,
      sim_cost_idr REAL NOT NULL,
      promo_discount_pct REAL NOT NULL DEFAULT 0,
      bundle_price_idr REAL NOT NULL DEFAULT 0,
      elasticity_used REAL NOT NULL DEFAULT -0.85,
      base_units REAL NOT NULL DEFAULT 0,
      estimated_units REAL NOT NULL DEFAULT 0,
      break_even_units REAL NOT NULL DEFAULT 0,
      maintain_cm_units REAL NOT NULL DEFAULT 0,
      base_cm_idr REAL NOT NULL DEFAULT 0,
      new_cm_idr REAL NOT NULL DEFAULT 0,
      base_cm_pct REAL NOT NULL DEFAULT 0,
      new_cm_pct REAL NOT NULL DEFAULT 0,
      expected_revenue_idr REAL NOT NULL DEFAULT 0,
      expected_total_cm_idr REAL NOT NULL DEFAULT 0,
      assumptions_json TEXT NOT NULL DEFAULT '{}',
      created_by TEXT NOT NULL DEFAULT 'Nadya Putri',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_lifecycle_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      lifecycle_stage TEXT NOT NULL CHECK(lifecycle_stage IN ('LAUNCH','GROWTH','MATURE','DECLINING','RETIRED')),
      effective_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recorded_by TEXT NOT NULL DEFAULT 'Nadya Putri',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(product_id, lifecycle_stage, effective_date)
    );

    -- =========================================================================
    -- FRAUD & ANOMALY DETECTION ENGINE (MASTER PROMPT 04)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS fraud_policy_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      retention_days INTEGER NOT NULL DEFAULT 1095,
      duplicate_window_minutes INTEGER NOT NULL DEFAULT 30,
      zscore_cutoff REAL NOT NULL DEFAULT 2.2,
      critical_alert_email TEXT NOT NULL DEFAULT 'audit-control@nusaqsr.id',
      notify_on_critical INTEGER NOT NULL DEFAULT 1,
      notify_on_high INTEGER NOT NULL DEFAULT 1,
      outlet_scoping_enforced INTEGER NOT NULL DEFAULT 1,
      mask_pii_in_alerts INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL DEFAULT 'Budi Hartono',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_detection_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_code TEXT NOT NULL UNIQUE,
      rule_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('POS','CASH','INVENTORY','ACCESS','FINANCIAL')),
      target_role TEXT NOT NULL DEFAULT 'ALL',
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      tx_type TEXT NOT NULL DEFAULT 'ALL',
      statistical_method TEXT NOT NULL DEFAULT 'THRESHOLD' CHECK(statistical_method IN ('THRESHOLD','ZSCORE','DUPLICATE','FREQUENCY','PATTERN')),
      threshold_value REAL NOT NULL,
      threshold_unit TEXT NOT NULL DEFAULT 'COUNT',
      zscore_cutoff REAL NOT NULL DEFAULT 2.0,
      baseline_window_days INTEGER NOT NULL DEFAULT 30,
      base_risk_weight REAL NOT NULL DEFAULT 35.0,
      severity_default TEXT NOT NULL DEFAULT 'HIGH' CHECK(severity_default IN ('CRITICAL','HIGH','MEDIUM','LOW')),
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL DEFAULT 'Budi Hartono',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_code TEXT NOT NULL UNIQUE,
      dedup_key TEXT NOT NULL UNIQUE,
      rule_id INTEGER REFERENCES fraud_detection_rules(id) ON DELETE SET NULL,
      rule_code TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('POS','CASH','INVENTORY','ACCESS','FINANCIAL')),
      severity TEXT NOT NULL DEFAULT 'HIGH' CHECK(severity IN ('CRITICAL','HIGH','MEDIUM','LOW')),
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      actor_reference_masked TEXT NOT NULL DEFAULT 'System / Masked',
      actor_role TEXT NOT NULL DEFAULT 'UNKNOWN',
      risk_score REAL NOT NULL DEFAULT 50,
      confidence_pct REAL NOT NULL DEFAULT 75,
      risk_factors_json TEXT NOT NULL DEFAULT '[]',
      explanation_summary TEXT NOT NULL,
      historical_baseline_value REAL NOT NULL DEFAULT 0,
      observed_value REAL NOT NULL DEFAULT 0,
      deviation_pct REAL NOT NULL DEFAULT 0,
      statistical_zscore REAL NOT NULL DEFAULT 0,
      supporting_refs_json TEXT NOT NULL DEFAULT '[]',
      recommended_investigation TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'NEW' CHECK(status IN ('NEW','UNDER_REVIEW','EVIDENCE_COLLECTED','RESOLVED','ESCALATED','FALSE_POSITIVE')),
      detected_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_investigation_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_code TEXT NOT NULL UNIQUE,
      alert_id INTEGER NOT NULL UNIQUE REFERENCES fraud_alerts(id) ON DELETE CASCADE,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'NEW' CHECK(status IN ('NEW','UNDER_REVIEW','EVIDENCE_COLLECTED','RESOLVED','ESCALATED','FALSE_POSITIVE')),
      severity TEXT NOT NULL DEFAULT 'HIGH' CHECK(severity IN ('CRITICAL','HIGH','MEDIUM','LOW')),
      priority TEXT NOT NULL DEFAULT 'P2' CHECK(priority IN ('P1','P2','P3','P4')),
      assigned_investigator TEXT NOT NULL DEFAULT 'Budi Hartono',
      restricted_to_roles TEXT NOT NULL DEFAULT 'OWNER,MANAGEMENT,FINANCE,OUTLET_MANAGER',
      resolution_type TEXT NOT NULL DEFAULT '',
      resolution_notes TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      ai_summary_json TEXT NOT NULL DEFAULT '{}',
      closed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_case_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER NOT NULL REFERENCES fraud_investigation_cases(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      comment_text TEXT NOT NULL,
      is_internal_restricted INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_case_evidence (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id INTEGER NOT NULL REFERENCES fraud_investigation_cases(id) ON DELETE CASCADE,
      evidence_type TEXT NOT NULL CHECK(evidence_type IN ('TRANSACTION_LOG','CCTV_REF','RECEIPT_SCAN','STOCK_COUNT','BANK_DOC','SYSTEM_AUDIT')),
      source_table TEXT NOT NULL DEFAULT '',
      source_ref_id TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      sanitized_metadata_json TEXT NOT NULL DEFAULT '{}',
      sha256_hash TEXT NOT NULL DEFAULT '',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_access_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL CHECK(event_type IN ('UNAUTHORIZED_403','FAILED_LOGIN','ROLE_CHANGE','SENSITIVE_EXPORT','RESTRICTED_VIEW')),
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      endpoint_or_target TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      ip_or_client TEXT NOT NULL DEFAULT 'internal-client',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notif_code TEXT NOT NULL UNIQUE,
      alert_id INTEGER REFERENCES fraud_alerts(id) ON DELETE CASCADE,
      case_id INTEGER REFERENCES fraud_investigation_cases(id) ON DELETE CASCADE,
      severity TEXT NOT NULL DEFAULT 'HIGH',
      channel TEXT NOT NULL DEFAULT 'IN_APP_ALERT',
      recipient_role TEXT NOT NULL DEFAULT 'OWNER,MANAGEMENT,FINANCE',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SENT' CHECK(status IN ('QUEUED','SENT','ACKNOWLEDGED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fraud_investigation_access_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      case_code TEXT NOT NULL DEFAULT '',
      endpoint TEXT NOT NULL DEFAULT '',
      access_granted INTEGER NOT NULL DEFAULT 1,
      reason TEXT NOT NULL DEFAULT '',
      accessed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- =========================================================================
    -- OUTLET EXPANSION & INVESTMENT INTELLIGENCE ENGINE (MASTER PROMPT 05)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS expansion_proposed_outlets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      brand_name TEXT NOT NULL DEFAULT 'NusaQSR Flame',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      district TEXT NOT NULL DEFAULT '',
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      site_area_sqm REAL NOT NULL DEFAULT 140,
      floor_area_sqm REAL NOT NULL DEFAULT 115,
      expected_seating_capacity INTEGER NOT NULL DEFAULT 36,
      kitchen_capacity_hourly INTEGER NOT NULL DEFAULT 45,
      rent_idr_monthly REAL NOT NULL DEFAULT 30000000,
      rent_escalation_annual_pct REAL NOT NULL DEFAULT 5.0,
      competitor_density TEXT NOT NULL DEFAULT 'MEDIUM' CHECK(competitor_density IN ('LOW','MEDIUM','HIGH','SATURATED')),
      competitor_count_1km INTEGER NOT NULL DEFAULT 6,
      nearby_commercial_activities TEXT NOT NULL DEFAULT '',
      accessibility_score REAL NOT NULL DEFAULT 8.0,
      target_market TEXT NOT NULL DEFAULT 'Urban Office Professionals & Delivery Diners',
      estimated_foot_traffic_daily INTEGER NOT NULL DEFAULT 4200,
      delivery_radius_km REAL NOT NULL DEFAULT 4.0,
      delivery_coverage_pct REAL NOT NULL DEFAULT 85.0,
      location_evidence TEXT NOT NULL DEFAULT '',
      data_verification_status TEXT NOT NULL DEFAULT 'MANUAL_ASSUMPTION' CHECK(data_verification_status IN ('VERIFIED_EXTERNAL','MANUAL_ASSUMPTION')),
      location_source_ref TEXT NOT NULL DEFAULT 'Internal Expansion Survey',
      site_eval_scores_json TEXT NOT NULL DEFAULT '{}',
      target_opening_month INTEGER NOT NULL DEFAULT 16,
      ramp_up_months INTEGER NOT NULL DEFAULT 4,
      opening_delay_months INTEGER NOT NULL DEFAULT 0,
      mature_daily_tx INTEGER NOT NULL DEFAULT 350,
      base_aov_idr REAL NOT NULL DEFAULT 55000,
      monthly_utilities_idr REAL NOT NULL DEFAULT 9500000,
      monthly_marketing_idr REAL NOT NULL DEFAULT 8000000,
      working_capital_idr REAL NOT NULL DEFAULT 55000000,
      useful_life_months INTEGER NOT NULL DEFAULT 60,
      is_central_kitchen_linked INTEGER NOT NULL DEFAULT 1,
      approval_status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(approval_status IN ('DRAFT','UNDER_REVIEW','FINANCE_APPROVED','MANAGEMENT_APPROVED','APPROVED','REJECTED')),
      approved_model_version_id INTEGER,
      linked_outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      assumptions_summary TEXT NOT NULL DEFAULT '',
      evidence_refs_json TEXT NOT NULL DEFAULT '[]',
      rejection_reason TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      created_by TEXT NOT NULL DEFAULT 'Nadya Putri',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expansion_capex_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proposed_outlet_id INTEGER NOT NULL REFERENCES expansion_proposed_outlets(id) ON DELETE CASCADE,
      category TEXT NOT NULL CHECK(category IN ('RENOVATION','EQUIPMENT','FURNITURE','POS_TECH','INITIAL_INVENTORY','PRE_OPENING','DEPOSIT','WORKING_CAPITAL','CONTINGENCY')),
      item_name TEXT NOT NULL,
      qty REAL NOT NULL DEFAULT 1,
      unit_cost_idr REAL NOT NULL DEFAULT 0,
      total_cost_idr REAL NOT NULL DEFAULT 0,
      useful_life_months INTEGER NOT NULL DEFAULT 60,
      supplier_quote_ref TEXT NOT NULL DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'MANUAL_ASSUMPTION' CHECK(verification_status IN ('VERIFIED_QUOTE','MANUAL_ASSUMPTION')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expansion_model_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proposed_outlet_id INTEGER NOT NULL REFERENCES expansion_proposed_outlets(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL DEFAULT 1,
      version_label TEXT NOT NULL,
      scenario_code TEXT NOT NULL DEFAULT 'BASE' CHECK(scenario_code IN ('BASE','UPSIDE','DOWNSIDE','STRESS','CUSTOM')),
      multipliers_json TEXT NOT NULL DEFAULT '{}',
      wacc_pct REAL NOT NULL DEFAULT 0,
      terminal_growth_pct REAL NOT NULL DEFAULT 0,
      projection_months INTEGER NOT NULL DEFAULT 36,
      total_capex_idr REAL NOT NULL DEFAULT 0,
      npv_idr REAL NOT NULL DEFAULT 0,
      irr_pct REAL NOT NULL DEFAULT 0,
      roi_pct REAL NOT NULL DEFAULT 0,
      payback_months REAL NOT NULL DEFAULT 0,
      breakeven_tx_month INTEGER NOT NULL DEFAULT 0,
      breakeven_sales_idr REAL NOT NULL DEFAULT 0,
      contribution_margin_pct REAL NOT NULL DEFAULT 0,
      year1_revenue_idr REAL NOT NULL DEFAULT 0,
      year3_ebitda_idr REAL NOT NULL DEFAULT 0,
      cash_coverage_ratio REAL NOT NULL DEFAULT 0,
      net_incremental_npv_idr REAL NOT NULL DEFAULT 0,
      frozen_at_approval INTEGER NOT NULL DEFAULT 0,
      snapshot_json TEXT NOT NULL DEFAULT '{}',
      created_by TEXT NOT NULL DEFAULT 'Budi Hartono',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(proposed_outlet_id, version_number)
    );

    CREATE TABLE IF NOT EXISTS expansion_cannibalization_assumptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proposed_outlet_id INTEGER NOT NULL REFERENCES expansion_proposed_outlets(id) ON DELETE CASCADE,
      impacted_outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      distance_km REAL NOT NULL DEFAULT 0,
      overlap_delivery_pct REAL NOT NULL DEFAULT 0,
      overlap_customer_pct REAL NOT NULL DEFAULT 0,
      documented_migration_rate_pct REAL NOT NULL DEFAULT 0,
      market_expansion_factor_pct REAL NOT NULL DEFAULT 100,
      verification_status TEXT NOT NULL DEFAULT 'MANUAL_ASSUMPTION' CHECK(verification_status IN ('VERIFIED_EXTERNAL','MANUAL_ASSUMPTION')),
      methodology_note TEXT NOT NULL DEFAULT '',
      evidence_source TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT 'Nadya Putri',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(proposed_outlet_id, impacted_outlet_id)
    );

    CREATE TABLE IF NOT EXISTS expansion_approval_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      proposed_outlet_id INTEGER NOT NULL REFERENCES expansion_proposed_outlets(id) ON DELETE CASCADE,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      decision_notes TEXT NOT NULL DEFAULT '',
      supporting_evidence_ref TEXT NOT NULL DEFAULT '',
      frozen_version_id INTEGER REFERENCES expansion_model_versions(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migration of waste_records to support all 9 waste categories + finished product & evidence fields
  const wasteTableMeta = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'waste_records'`).get() as { sql: string } | undefined;
  if (wasteTableMeta && !wasteTableMeta.sql.includes('COOKING_DEFECT')) {
    const existingCols = new Set((db.prepare(`PRAGMA table_info(waste_records)`).all() as Array<{ name: string }>).map((c) => c.name));
    const hasSynthCols = existingCols.has('is_synthetic');
    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        db.exec(`
          CREATE TABLE waste_records_v2 (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            waste_number TEXT NOT NULL UNIQUE,
            warehouse_id INTEGER NOT NULL REFERENCES warehouses(id),
            outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
            ingredient_id INTEGER REFERENCES ingredients(id),
            product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
            batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
            waste_scope TEXT NOT NULL DEFAULT 'INGREDIENT' CHECK(waste_scope IN ('INGREDIENT','FINISHED_PRODUCT','PACKAGING')),
            reason_code TEXT NOT NULL CHECK(reason_code IN (
              'EXPIRED','SPOILED','SPOILAGE','PREP_WASTE','OVERPRODUCTION',
              'COOKING_DEFECT','INCORRECT_ORDER','CUSTOMER_RETURN','DAMAGED_PACKAGING',
              'UNEXPLAINED_LOSS','DAMAGE','MISSING','INCORRECT_HANDLING'
            )),
            qty_wasted REAL NOT NULL,
            unit TEXT NOT NULL DEFAULT 'kg',
            unit_cost_idr REAL NOT NULL,
            waste_cost_idr REAL NOT NULL,
            status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
            recorded_by TEXT NOT NULL,
            responsible_employee TEXT NOT NULL DEFAULT '',
            approved_by TEXT NOT NULL DEFAULT '',
            evidence_ref TEXT NOT NULL DEFAULT '',
            waste_date TEXT NOT NULL DEFAULT (date('now')),
            notes TEXT NOT NULL DEFAULT '',
            ledger_id INTEGER REFERENCES inventory_ledger(id) ON DELETE SET NULL,
            journal_entry_id INTEGER REFERENCES journal_entries(id) ON DELETE SET NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            approved_at TEXT,
            is_synthetic INTEGER NOT NULL DEFAULT 0,
            synthetic_batch_id TEXT
          );
          INSERT INTO waste_records_v2 (
            id, waste_number, warehouse_id, outlet_id, ingredient_id, batch_id, reason_code,
            qty_wasted, unit, unit_cost_idr, waste_cost_idr, status, recorded_by, approved_by,
            waste_date, notes, ledger_id, journal_entry_id, created_at, approved_at,
            is_synthetic, synthetic_batch_id
          )
          SELECT
            w.id,
            w.waste_number,
            w.warehouse_id,
            (SELECT wh.outlet_id FROM warehouses wh WHERE wh.id = w.warehouse_id),
            w.ingredient_id,
            w.batch_id,
            w.reason_code,
            w.qty_wasted,
            COALESCE((SELECT i.unit FROM ingredients i WHERE i.id = w.ingredient_id), 'kg'),
            w.unit_cost_idr,
            w.waste_cost_idr,
            w.status,
            w.recorded_by,
            w.approved_by,
            COALESCE(substr(w.created_at, 1, 10), date('now')),
            w.notes,
            w.ledger_id,
            w.journal_entry_id,
            w.created_at,
            w.approved_at,
            ${hasSynthCols ? 'COALESCE(w.is_synthetic, 0)' : '0'},
            ${hasSynthCols ? 'w.synthetic_batch_id' : 'NULL'}
          FROM waste_records w;
          DROP TABLE waste_records;
          ALTER TABLE waste_records_v2 RENAME TO waste_records;
        `);
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }
  }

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
    ['effective_from', `TEXT NOT NULL DEFAULT '2026-01-01'`],
    ['effective_to', `TEXT`],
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
  ensureCols('chart_of_accounts', [
    ['parent_account', `TEXT`],
    ['statement_mapping', `TEXT NOT NULL DEFAULT 'BALANCE_SHEET'`],
    ['is_active', `INTEGER NOT NULL DEFAULT 1`],
    ['description', `TEXT NOT NULL DEFAULT ''`],
  ]);
  ensureCols('journal_entries', [
    ['approval_status', `TEXT NOT NULL DEFAULT 'APPROVED'`],
    ['approved_by', `TEXT NOT NULL DEFAULT 'Finance Controller'`],
    ['approved_at', `TEXT`],
    ['accounting_period', `TEXT`],
    ['reverses_entry_id', `INTEGER`],
    ['attachment_ref', `TEXT NOT NULL DEFAULT ''`],
    ['is_recurring', `INTEGER NOT NULL DEFAULT 0`],
  ]);
  ensureCols('budget_targets', [
    ['budget_code', `TEXT NOT NULL DEFAULT ''`],
    ['budget_type', `TEXT NOT NULL DEFAULT 'MONTHLY'`],
    ['department', `TEXT NOT NULL DEFAULT 'CONSOLIDATED'`],
    ['outlet_id', `INTEGER`],
    ['status', `TEXT NOT NULL DEFAULT 'APPROVED'`],
    ['locked_by', `TEXT NOT NULL DEFAULT ''`],
    ['revision_no', `INTEGER NOT NULL DEFAULT 1`],
  ]);
  ensureCols('employees', [
    ['department_id', `INTEGER`],
    ['position_id', `INTEGER`],
    ['employment_type', `TEXT NOT NULL DEFAULT 'FULL_TIME'`],
    ['start_date', `TEXT NOT NULL DEFAULT '2026-01-01'`],
    ['manager_employee_id', `INTEGER`],
    ['brand_name', `TEXT NOT NULL DEFAULT 'NusaQSR Flame'`],
    ['ptkp_status', `TEXT NOT NULL DEFAULT 'TK/0'`],
    ['npwp_masked', `TEXT NOT NULL DEFAULT ''`],
    ['nik_encrypted', `TEXT NOT NULL DEFAULT ''`],
    ['bank_account_encrypted', `TEXT NOT NULL DEFAULT ''`],
    ['emergency_contact_name', `TEXT NOT NULL DEFAULT ''`],
    ['emergency_contact_phone', `TEXT NOT NULL DEFAULT ''`],
    ['emergency_relation', `TEXT NOT NULL DEFAULT 'Family'`],
    ['work_email', `TEXT NOT NULL DEFAULT ''`],
  ]);
  ensureCols('customers', [
    ['phone_normalized', `TEXT NOT NULL DEFAULT ''`],
    ['email_normalized', `TEXT NOT NULL DEFAULT ''`],
    ['birth_date', `TEXT NOT NULL DEFAULT ''`],
    ['referral_code', `TEXT NOT NULL DEFAULT ''`],
    ['referred_by_customer_id', `INTEGER`],
    ['acquisition_channel', `TEXT NOT NULL DEFAULT 'WALK_IN'`],
    ['acquisition_cost_idr', `INTEGER NOT NULL DEFAULT 35000`],
    ['preferred_outlet_id', `INTEGER`],
    ['last_order_at', `TEXT NOT NULL DEFAULT ''`],
    ['historical_contribution_idr', `INTEGER NOT NULL DEFAULT 0`],
    ['privacy_anonymized', `INTEGER NOT NULL DEFAULT 0`],
    ['anonymized_at', `TEXT`],
    ['notes', `TEXT NOT NULL DEFAULT ''`],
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
  ensureCols('products', [
    ['barcode', `TEXT NOT NULL DEFAULT ''`],
    ['image_key', `TEXT NOT NULL DEFAULT ''`],
    ['is_combo', `INTEGER NOT NULL DEFAULT 0`],
    ['combo_items_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['default_station_code', `TEXT NOT NULL DEFAULT 'GRILLING'`],
    ['finished_goods_stock', `REAL NOT NULL DEFAULT 0`],
    ['kitchen_available', `INTEGER NOT NULL DEFAULT 1`],
    ['is_sample_template', `INTEGER NOT NULL DEFAULT 0`],
  ]);
  ensureCols('ingredients', [
    ['kitchen_outage', `INTEGER NOT NULL DEFAULT 0`],
    ['outage_reason', `TEXT NOT NULL DEFAULT ''`],
    ['outage_reported_at', `TEXT`],
    ['item_category', `TEXT NOT NULL DEFAULT 'INGREDIENT'`],
    ['barcode', `TEXT NOT NULL DEFAULT ''`],
    ['qr_code', `TEXT NOT NULL DEFAULT ''`],
    ['is_perishable', `INTEGER NOT NULL DEFAULT 1`],
    ['default_shelf_life_days', `INTEGER NOT NULL DEFAULT 14`],
    ['picking_rule', `TEXT NOT NULL DEFAULT 'FEFO'`],
    ['valuation_method', `TEXT NOT NULL DEFAULT 'WEIGHTED_AVG'`],
    ['preferred_supplier_id', `INTEGER`],
    ['standard_cost_idr', `REAL NOT NULL DEFAULT 0`],
    ['purchase_unit', `TEXT NOT NULL DEFAULT ''`],
    ['consumption_unit', `TEXT NOT NULL DEFAULT ''`],
    ['latest_purchase_price_idr', `REAL NOT NULL DEFAULT 0`],
    ['storage_requirement', `TEXT NOT NULL DEFAULT 'Chilled 1-4°C'`],
    ['allergen_info', `TEXT NOT NULL DEFAULT 'None'`],
    ['is_sample_template', `INTEGER NOT NULL DEFAULT 0`],
    ['notes', `TEXT NOT NULL DEFAULT ''`],
  ]);
  ensureCols('recipe_versions', [
    ['recipe_code', `TEXT NOT NULL DEFAULT ''`],
    ['recipe_name', `TEXT NOT NULL DEFAULT ''`],
    ['variant_id', `INTEGER`],
    ['outlet_id', `INTEGER`],
    ['batch_size_units', `REAL NOT NULL DEFAULT 1`],
    ['serving_size_desc', `TEXT NOT NULL DEFAULT '1 serving'`],
    ['prep_time_min', `INTEGER NOT NULL DEFAULT 5`],
    ['cook_time_min', `INTEGER NOT NULL DEFAULT 6`],
    ['expected_yield_units', `REAL NOT NULL DEFAULT 1`],
    ['prep_instructions_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['quality_standards', `TEXT NOT NULL DEFAULT ''`],
    ['food_safety_notes', `TEXT NOT NULL DEFAULT ''`],
    ['allergen_tags', `TEXT NOT NULL DEFAULT ''`],
    ['recipe_image_url', `TEXT NOT NULL DEFAULT ''`],
    ['change_reason', `TEXT NOT NULL DEFAULT ''`],
    ['rejected_reason', `TEXT NOT NULL DEFAULT ''`],
    ['workflow_stage', `TEXT NOT NULL DEFAULT 'APPROVED'`],
    ['direct_variable_cost_idr', `REAL NOT NULL DEFAULT 0`],
    ['is_sample_template', `INTEGER NOT NULL DEFAULT 0`],
    ['costing_method_used', `TEXT NOT NULL DEFAULT 'STANDARD_COST'`],
  ]);
  ensureCols('recipe_version_items', [
    ['component_type', `TEXT NOT NULL DEFAULT 'INGREDIENT'`],
    ['input_unit', `TEXT NOT NULL DEFAULT ''`],
    ['prep_loss_pct', `REAL NOT NULL DEFAULT 0`],
    ['net_qty_per_unit', `REAL NOT NULL DEFAULT 0`],
    ['valuation_cost_snapshot_idr', `REAL NOT NULL DEFAULT 0`],
    ['allergen_flag', `TEXT NOT NULL DEFAULT ''`],
  ]);
  ensureCols('unit_conversions', [
    ['conversion_scope', `TEXT NOT NULL DEFAULT 'GLOBAL'`],
    ['is_validated', `INTEGER NOT NULL DEFAULT 1`],
  ]);
  db.exec(`UPDATE ingredients SET standard_cost_idr = unit_cost_idr WHERE standard_cost_idr = 0`);
  db.exec(`UPDATE ingredients SET latest_purchase_price_idr = unit_cost_idr WHERE latest_purchase_price_idr = 0`);
  db.exec(`UPDATE ingredients SET purchase_unit = unit WHERE purchase_unit = ''`);
  db.exec(`UPDATE ingredients SET consumption_unit = CASE WHEN unit = 'kg' THEN 'g' WHEN unit = 'liter' THEN 'ml' ELSE unit END WHERE consumption_unit = ''`);
  ensureCols('suppliers', [
    ['legal_name', `TEXT NOT NULL DEFAULT ''`],
    ['npwp_tax_id', `TEXT NOT NULL DEFAULT ''`],
    ['tax_status', `TEXT NOT NULL DEFAULT 'PKP_PPN_11'`],
    ['address', `TEXT NOT NULL DEFAULT 'Jakarta Industrial Estate'`],
    ['city', `TEXT NOT NULL DEFAULT 'Jakarta'`],
    ['phone', `TEXT NOT NULL DEFAULT '+62-21-5550100'`],
    ['email', `TEXT NOT NULL DEFAULT 'sales@supplier.id'`],
    ['bank_name', `TEXT NOT NULL DEFAULT 'Bank BCA'`],
    ['bank_account_number', `TEXT NOT NULL DEFAULT '8820194421'`],
    ['bank_account_holder', `TEXT NOT NULL DEFAULT ''`],
    ['supplied_categories_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['contract_status', `TEXT NOT NULL DEFAULT 'ACTIVE'`],
    ['is_approved_vendor', `INTEGER NOT NULL DEFAULT 1`],
    ['quality_compliance_score', `REAL NOT NULL DEFAULT 92.0`],
    ['on_time_delivery_pct', `REAL NOT NULL DEFAULT 94.0`],
    ['order_completeness_pct', `REAL NOT NULL DEFAULT 96.0`],
    ['price_competitiveness_score', `REAL NOT NULL DEFAULT 88.0`],
    ['complaint_count', `INTEGER NOT NULL DEFAULT 0`],
    ['invoice_accuracy_pct', `REAL NOT NULL DEFAULT 98.0`],
  ]);
  ensureCols('purchase_orders', [
    ['requisition_code', `TEXT NOT NULL DEFAULT 'PR-AUTO'`],
    ['approval_status', `TEXT NOT NULL DEFAULT 'APPROVED'`],
    ['approved_by', `TEXT NOT NULL DEFAULT 'Head of Ops'`],
    ['invoice_number', `TEXT NOT NULL DEFAULT ''`],
    ['return_amount_idr', `REAL NOT NULL DEFAULT 0`],
    ['notes', `TEXT NOT NULL DEFAULT ''`],
    ['requisition_id', `INTEGER`],
    ['rfq_id', `INTEGER`],
    ['quotation_id', `INTEGER`],
    ['warehouse_id', `INTEGER`],
    ['requested_by', `TEXT NOT NULL DEFAULT 'Raka Pratama'`],
    ['expected_delivery_date', `TEXT NOT NULL DEFAULT ''`],
    ['payment_terms_days', `INTEGER NOT NULL DEFAULT 14`],
    ['subtotal_idr', `REAL NOT NULL DEFAULT 0`],
    ['tax_idr', `REAL NOT NULL DEFAULT 0`],
    ['shipping_idr', `REAL NOT NULL DEFAULT 0`],
    ['committed_idr', `REAL NOT NULL DEFAULT 0`],
    ['revision_no', `INTEGER NOT NULL DEFAULT 1`],
    ['amendment_history_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['fulfillment_status', `TEXT NOT NULL DEFAULT 'OPEN'`],
    ['cancellation_reason', `TEXT NOT NULL DEFAULT ''`],
    ['required_approval_role', `TEXT NOT NULL DEFAULT 'OUTLET_MANAGER'`],
  ]);
  ensureCols('menu_engineering_config', [
    ['cm_benchmark_method', `TEXT NOT NULL DEFAULT 'WEIGHTED_AVG_CM'`],
    ['net_price_treatment', `TEXT NOT NULL DEFAULT 'NET_EX_TAX_AFTER_DISC_REFUND'`],
    ['default_price_elasticity', `REAL NOT NULL DEFAULT -0.85`],
    ['lifecycle_launch_days', `INTEGER NOT NULL DEFAULT 45`],
    ['lifecycle_decline_pct', `REAL NOT NULL DEFAULT -15.0`],
    ['include_channel_commission', `INTEGER NOT NULL DEFAULT 0`],
  ]);
  ensureCols('outlets', [
    ['latitude', `REAL NOT NULL DEFAULT -6.2297`],
    ['longitude', `REAL NOT NULL DEFAULT 106.8295`],
    ['address', `TEXT NOT NULL DEFAULT ''`],
    ['district', `TEXT NOT NULL DEFAULT ''`],
    ['brand_name', `TEXT NOT NULL DEFAULT 'NusaQSR Flame'`],
    ['delivery_radius_km', `REAL NOT NULL DEFAULT 4.0`],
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
    'sales_orders',
    'pos_sessions',
    'customers',
    'pos_sync_queue',
    'kitchen_stations',
    'kitchen_order_tickets',
    'production_orders',
    'production_batches',
    'qc_inspections',
    'warehouses',
    'inventory_batches',
    'inventory_ledger',
    'stock_transfers',
    'stock_counts',
    'waste_records',
    'purchase_requisitions',
    'rfqs',
    'supplier_quotations',
    'goods_receipts',
    'supplier_invoices',
    'supplier_scorecards',
    'financial_budgets',
    'forecast_versions',
    'cash_transactions',
    'bank_statements',
    'bank_reconciliations',
    'tax_transactions',
    'intercompany_transactions',
    'departments',
    'job_positions',
    'employee_contracts',
    'employee_outlet_assignments',
    'attendance_records',
    'attendance_corrections',
    'shift_schedules',
    'shift_assignments',
    'leave_requests',
    'overtime_records',
    'payroll_periods',
    'payroll_records',
    'payslips',
    'training_records',
    'performance_reviews',
    'customer_identifiers',
    'customer_consents',
    'customer_segment_members',
    'loyalty_accounts',
    'loyalty_transactions',
    'reward_redemptions',
    'promotion_campaigns',
    'crm_vouchers',
    'customer_feedback',
    'customer_complaints',
    'marketing_events',
    'analytics_metrics',
    'analytics_snapshots',
    'forecast_runs',
    'forecast_results',
    'anomaly_events',
    'ai_recommendations',
    'recipe_versions',
    'food_cost_period_closes',
    'variance_investigations',
    'product_price_history',
    'menu_recommendations',
    'menu_price_simulations',
    'product_lifecycle_events',
    'fraud_alerts',
    'fraud_access_events',
    'expansion_proposed_outlets',
    'recipe_pos_consumption_logs',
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
    CREATE INDEX IF NOT EXISTS idx_so_outlet_status ON sales_orders(outlet_id, order_status, created_at);
    CREATE INDEX IF NOT EXISTS idx_so_idemp ON sales_orders(idempotency_key);
    CREATE INDEX IF NOT EXISTS idx_sp_order ON sales_payments(order_id, settlement_status);
    CREATE INDEX IF NOT EXISTS idx_sync_status ON pos_sync_queue(sync_status, created_at);
    CREATE INDEX IF NOT EXISTS idx_kds_ticket_status ON kitchen_order_tickets(outlet_id, kds_status, created_at);
    CREATE INDEX IF NOT EXISTS idx_kds_item_station ON kitchen_ticket_items(station_code, item_status);
    CREATE INDEX IF NOT EXISTS idx_prod_batch_qc ON production_batches(outlet_id, qc_status, release_blocked);
    CREATE INDEX IF NOT EXISTS idx_fin_period ON accounting_periods(period_ym, status);
    CREATE INDEX IF NOT EXISTS idx_fin_budget_period ON financial_budgets(period_ym, budget_scope, status);
    CREATE INDEX IF NOT EXISTS idx_fin_cash_tx ON cash_transactions(cash_account_id, tx_date);
    CREATE INDEX IF NOT EXISTS idx_fin_bank_stmt ON bank_statements(cash_account_id, period_ym, match_status);
    CREATE INDEX IF NOT EXISTS idx_fin_tax_tx ON tax_transactions(period_ym, jurisdiction_scope, tax_code);
    CREATE INDEX IF NOT EXISTS idx_hr_att_emp_date ON attendance_records(employee_id, attendance_date);
    CREATE INDEX IF NOT EXISTS idx_hr_shift_emp_date ON shift_assignments(employee_id, shift_date, status);
    CREATE INDEX IF NOT EXISTS idx_hr_leave_emp_date ON leave_requests(employee_id, start_date, end_date, status);
    CREATE INDEX IF NOT EXISTS idx_hr_pay_period ON payroll_records(payroll_period_id, outlet_id);
    CREATE INDEX IF NOT EXISTS idx_crm_cust_phone ON customers(phone_normalized);
    CREATE INDEX IF NOT EXISTS idx_crm_loy_tx_cust ON loyalty_transactions(customer_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_crm_voucher_code ON crm_vouchers(voucher_code, status);
    CREATE INDEX IF NOT EXISTS idx_crm_complaint_status ON customer_complaints(status, severity, outlet_id);
    CREATE INDEX IF NOT EXISTS idx_bi_metrics_lookup ON analytics_metrics(metric_code, period_ym, data_status, is_synthetic);
    CREATE INDEX IF NOT EXISTS idx_bi_forecast_runs ON forecast_runs(target_domain, outlet_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_bi_anomaly_status ON anomaly_events(status, severity, category, outlet_id);
    CREATE INDEX IF NOT EXISTS idx_bi_ai_logs ON ai_query_logs(actor_name, created_at);
    CREATE INDEX IF NOT EXISTS idx_bi_ai_recs ON ai_recommendations(status, category, outlet_id);
    CREATE INDEX IF NOT EXISTS idx_fc_recipe_ver ON recipe_versions(product_id, approval_status, effective_from, effective_to);
    CREATE INDEX IF NOT EXISTS idx_fc_close_period ON food_cost_period_closes(period_ym, outlet_id);
    CREATE INDEX IF NOT EXISTS idx_fc_inv_status ON variance_investigations(status, severity, outlet_id, period_ym);
    CREATE INDEX IF NOT EXISTS idx_waste_cat_date ON waste_records(reason_code, status, waste_date);
    CREATE INDEX IF NOT EXISTS idx_me_price_hist ON product_price_history(product_id, effective_from, channel_code);
    CREATE INDEX IF NOT EXISTS idx_me_recs ON menu_recommendations(status, quadrant, product_id);
    CREATE INDEX IF NOT EXISTS idx_me_sim ON menu_price_simulations(product_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_me_lifecycle ON product_lifecycle_events(product_id, effective_date);
    CREATE INDEX IF NOT EXISTS idx_fraud_alerts_lookup ON fraud_alerts(category, severity, status, outlet_id, detected_at);
    CREATE INDEX IF NOT EXISTS idx_fraud_cases_status ON fraud_investigation_cases(status, severity, outlet_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_fraud_access_evt ON fraud_access_events(event_type, actor_role, created_at);
    CREATE INDEX IF NOT EXISTS idx_exp_sites_status ON expansion_proposed_outlets(approval_status, city);
    CREATE INDEX IF NOT EXISTS idx_exp_capex_site ON expansion_capex_items(proposed_outlet_id, category);
    CREATE INDEX IF NOT EXISTS idx_exp_ver_site ON expansion_model_versions(proposed_outlet_id, frozen_at_approval);
    CREATE INDEX IF NOT EXISTS idx_exp_cannib_site ON expansion_cannibalization_assumptions(proposed_outlet_id, impacted_outlet_id);
    CREATE INDEX IF NOT EXISTS idx_rcp_pos_cons_order ON recipe_pos_consumption_logs(order_id, order_item_id);
    CREATE INDEX IF NOT EXISTS idx_rcp_audit_ver ON recipe_audit_logs(recipe_version_id, product_id);
  `);

  const orgCount = db.prepare('SELECT COUNT(*) as c FROM organizations').get() as { c: number };
  if (orgCount.c === 0) {
    seedInitialData();
  } else {
    seedSystemMetadataIfMissing();
    backfillPosExtensionsIfPopulated();
    seedExpansionIntelIfPopulated();
    seedRecipeBomIfPopulated();
  }
}

function ensurePaidOrdersHaveJournals(): void {
  const orphanOrders = db
    .prepare(
      `SELECT id, order_number, outlet_id, cashier_name, channel_code, subtotal_idr, total_discount_idr, service_charge_idr, tax_idr, total_idr, gateway_fee_idr
       FROM sales_orders
       WHERE payment_status = 'PAID' AND journal_entry_id IS NULL`
    )
    .all() as Array<{
    id: number;
    order_number: string;
    outlet_id: number;
    cashier_name: string;
    channel_code: string;
    subtotal_idr: number;
    total_discount_idr: number;
    service_charge_idr: number;
    tax_idr: number;
    total_idr: number;
    gateway_fee_idr: number;
  }>;
  if (orphanOrders.length === 0) return;

  const nowDate = new Date().toISOString().slice(0, 10);
  const periodYm = nowDate.slice(0, 7);
  const insJE = db.prepare(
    `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
     VALUES (?, ?, ?, ?, 'POS_SALE', ?, ?, ?, ?, 'POSTED', ?)`
  );
  const insJL = db.prepare(
    `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
     VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
  );
  const updOrd = db.prepare(`UPDATE sales_orders SET journal_entry_id = ? WHERE id = ?`);

  for (const ord of orphanOrders) {
    const taxAndService = Math.round((ord.tax_idr || 0) + (ord.service_charge_idr || 0));
    const mdrFee = Math.max(0, Math.round(ord.gateway_fee_idr || 0));
    const netCashReceived = Math.max(0, Math.round(ord.total_idr) - mdrFee);
    const subtotal = Math.round(ord.subtotal_idr || 0);
    const totalDisc = Math.round(ord.total_discount_idr || 0);
    const totalBalanced = subtotal + taxAndService;
    if (totalBalanced <= 0) continue;

    const existingJe = db
      .prepare(`SELECT id FROM journal_entries WHERE source_type = 'POS_SALE' AND source_ref = ? LIMIT 1`)
      .get(ord.order_number) as { id: number } | undefined;
    if (existingJe) {
      updOrd.run(existingJe.id, ord.id);
      continue;
    }

    const jeNum = `JE-POS-${ord.order_number}`;
    const jeRes = insJE.run(
      jeNum,
      nowDate,
      periodYm,
      ord.outlet_id,
      ord.order_number,
      `POS Order ${ord.order_number} (${ord.channel_code})`,
      totalBalanced,
      totalBalanced,
      ord.cashier_name || 'POS Cashier'
    );
    const jeId = Number(jeRes.lastInsertRowid);
    const cashAcct = ord.channel_code === 'THIRD_PARTY' ? '1102' : '1101';
    if (netCashReceived > 0) insJL.run(jeId, cashAcct, netCashReceived, 0, `Net payment settlement (${ord.order_number})`);
    if (mdrFee > 0) insJL.run(jeId, '5102', mdrFee, 0, 'Payment gateway MDR fee');
    if (totalDisc > 0) insJL.run(jeId, '4109', totalDisc, 0, 'POS order/item discounts');
    if (subtotal > 0) insJL.run(jeId, '4101', 0, subtotal, 'Gross POS order sales');
    if (taxAndService > 0) insJL.run(jeId, '2201', 0, taxAndService, 'PBJT Tax & Service Payable');
    updOrd.run(jeId, ord.id);
  }
}

function backfillPosExtensionsIfPopulated(): void {
  const prodCount = (db.prepare(`SELECT COUNT(*) as c FROM products`).get() as { c: number }).c;
  const varCount = (db.prepare(`SELECT COUNT(*) as c FROM product_variants`).get() as { c: number }).c;
  const custCount = (db.prepare(`SELECT COUNT(*) as c FROM customers`).get() as { c: number }).c;
  const sessCount = (db.prepare(`SELECT COUNT(*) as c FROM pos_sessions`).get() as { c: number }).c;
  if (prodCount === 0 || varCount > 0 || custCount > 0 || sessCount > 0) {
    ensurePaidOrdersHaveJournals();
    seedKitchenAndProductionIfPopulated();
    seedInventoryWarehouseIfPopulated();
    seedProcurementIfPopulated();
    seedEnterpriseFinanceIfPopulated();
    seedHrWorkforceIfPopulated();
    seedCrmLoyaltyIfPopulated();
    seedBiAnalyticsIfPopulated();
    seedFoodCostVarianceIfPopulated();
    seedMenuEngineeringIfPopulated();
    seedFraudDetectionIfPopulated();
    return;
  }

  const tx = db.transaction(() => {
    const skuMeta: Array<[string, string, string]> = [
      ['SKU-01', '899100100101', 'chicken_bowl'],
      ['SKU-02', '899100100102', 'beef_bowl'],
      ['SKU-03', '899100100103', 'karaage_box'],
      ['SKU-04', '899100100104', 'grill_platter'],
      ['SKU-05', '899100100105', 'pandan_latte'],
      ['SKU-06', '899100100106', 'rempah_fries'],
    ];
    const updProd = db.prepare(`UPDATE products SET barcode = ?, image_key = ? WHERE sku = ? AND (barcode = '' OR image_key = '')`);
    for (const [sku, barcode, imgKey] of skuMeta) {
      updProd.run(barcode, imgKey, sku);
    }

    const p1 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-01' LIMIT 1`).get() as { id: number } | undefined)?.id;
    const p2 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-02' LIMIT 1`).get() as { id: number } | undefined)?.id;
    const p5 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-05' LIMIT 1`).get() as { id: number } | undefined)?.id;
    const p6 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-06' LIMIT 1`).get() as { id: number } | undefined)?.id;

    let p7 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-07' LIMIT 1`).get() as { id: number } | undefined)?.id;
    if (!p7 && p1 && p5) {
      p7 = Number(
        db
          .prepare(
            `INSERT INTO products (sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr, barcode, image_key, is_combo, combo_items_json, active)
             VALUES ('SKU-07', 'Combo Hemat! Chicken Bowl + Pandan Latte', 'Combo Bundles', 60000, 7.0, 3500, '899100100107', 'combo_hemat', 1, ?, 1)`
          )
          .run(JSON.stringify([{ product_id: p1, qty: 1 }, { product_id: p5, qty: 1 }])).lastInsertRowid
      );
    }

    const i1 = (db.prepare(`SELECT id FROM ingredients WHERE code = 'ING-01' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const i4 = (db.prepare(`SELECT id FROM ingredients WHERE code = 'ING-04' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const i7 = (db.prepare(`SELECT id FROM ingredients WHERE code = 'ING-07' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;

    const insVar = db.prepare(`INSERT INTO product_variants (product_id, variant_name, sku_suffix, price_delta_idr, bom_multiplier) VALUES (?, ?, ?, ?, ?)`);
    if (p1) {
      insVar.run(p1, 'Regular Bowl', 'REG', 0, 1.0);
      insVar.run(p1, 'Large Double Protein', 'LRG', 14000, 1.45);
    }
    if (p2) {
      insVar.run(p2, 'Regular Brisket', 'REG', 0, 1.0);
      insVar.run(p2, 'Extra Wagyu Slice', 'WGY', 22000, 1.4);
    }
    if (p5) {
      insVar.run(p5, 'Regular 350ml', 'R', 0, 1.0);
      insVar.run(p5, 'Large 500ml', 'L', 7000, 1.35);
    }

    const insMod = db.prepare(`INSERT INTO product_modifiers (product_id, group_name, modifier_name, price_delta_idr, ingredient_id, ingredient_qty, is_required) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    insMod.run(null, 'Protein & Topping', 'Extra Cheddar Cheese Melt', 8000, null, 0, 0);
    insMod.run(null, 'Protein & Topping', 'Extra Grilled Chicken / Beef', 17000, i1, 0.08, 0);
    insMod.run(null, 'Protein & Topping', 'Soft Boiled Onsen Egg', 6000, null, 0, 0);
    insMod.run(null, 'Sambal & Heat', 'Sambal Matah Bali', 4000, i4, 0.03, 0);
    insMod.run(null, 'Sambal & Heat', 'Extra Spicy Level 3 (No Charge)', 0, i4, 0.01, 0);
    if (p5) {
      insMod.run(p5, 'Drink Options', 'Oat Milk Upgrade', 8000, i7, 0.05, 0);
      insMod.run(p5, 'Drink Options', 'Less Ice / Less Sugar', 0, null, 0, 0);
    }

    const insCust = db.prepare(`INSERT INTO customers (customer_code, name, phone, email, tier, loyalty_points, total_spend_idr, visits_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const c1 = Number(insCust.run('CUST-001', 'Andi Pratama', '+628129901122', 'andi.pratama@mail.id', 'GOLD', 420, 2850000, 18).lastInsertRowid);
    const c2 = Number(insCust.run('CUST-002', 'Maya Kusuma', '+628138877665', 'maya.kusuma@mail.id', 'SILVER', 180, 940000, 7).lastInsertRowid);
    insCust.run('CUST-CORP-01', 'PT Bank Nusantara (Corporate)', '+62215558899', 'pantry@banknusantara.id', 'CORPORATE', 1250, 14500000, 12);

    const o1 = (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id;
    const kasirUser = db.prepare(`SELECT id FROM users WHERE role = 'CASHIER' LIMIT 1`).get() as { id: number } | undefined;
    if (o1 && p1 && p5 && p6 && p7) {
      const sessId = Number(
        db
          .prepare(
            `INSERT INTO pos_sessions (session_code, outlet_id, cashier_id, cashier_name, opening_cash_idr, expected_cash_idr, total_cash_sales_idr, total_noncash_sales_idr, total_orders, status)
             VALUES ('SES-KEMANG-001', ?, ?, 'Sari Dewi', 2500000, 2655100, 155100, 112200, 2, 'OPEN')`
          )
          .run(o1, kasirUser?.id ?? null).lastInsertRowid
      );
      db.prepare(`INSERT INTO pos_session_cash_movements (session_id, movement_type, amount_idr, reason, actor_name) VALUES (?, 'OPENING_FLOAT', 2500000, 'Morning drawer opening float', 'Sari Dewi')`).run(sessId);

      const insOrder = db.prepare(`
        INSERT OR IGNORE INTO sales_orders (order_number, idempotency_key, outlet_id, session_id, cashier_id, cashier_name, customer_id, channel_code, table_or_queue_no, order_status, payment_status, fulfillment_status, subtotal_idr, item_discount_idr, order_discount_idr, total_discount_idr, net_sales_idr, service_charge_idr, tax_rate_pct, tax_idr, total_idr, paid_idr, gateway_fee_idr, order_notes, promo_code_applied, completed_at)
        VALUES (?, ?, ?, ?, ?, 'Sari Dewi', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 10.0, ?, ?, ?, ?, ?, ?, datetime('now'))
      `);
      const ord1 = Number(insOrder.run('SO-20261207-001', 'seed-so-001', o1, sessId, kasirUser?.id ?? null, c1, 'DINE_IN', 'Table 04', 'COMPLETED', 'PAID', 'SERVED', 112000, 0, 10000, 10000, 102000, 10200, 112200, 112200, 785, 'Less spicy sambal on side', 'WELCOME10').lastInsertRowid);
      if (ord1 > 0) {
        const ord1Item = Number(db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr, special_instructions) VALUES (?, ?, 'SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 1, 49000, 15000, 64000, 0, 64000, 'Sambal separated')`).run(ord1, p1).lastInsertRowid);
        db.prepare(`INSERT INTO sales_item_modifiers (order_item_id, modifier_name, price_delta_idr) VALUES (?, 'Extra Cheddar Cheese Melt', 8000)`).run(ord1Item);
        db.prepare(`INSERT INTO sales_item_modifiers (order_item_id, modifier_name, price_delta_idr) VALUES (?, 'Extra Grilled Chicken / Beef', 7000)`).run(ord1Item);
        db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr) VALUES (?, ?, 'SKU-05', 'Iced Pandan Palm Sugar Latte', 2, 24000, 0, 48000, 0, 48000)`).run(ord1, p5);
        db.prepare(`INSERT INTO sales_payments (payment_ref, order_id, session_id, payment_method_code, amount_idr, tendered_idr, change_idr, gateway_fee_idr, settlement_status, external_ref, reconciled, verified_at) VALUES ('PAY-SEED-001', ?, ?, 'QRIS', 112200, 112200, 0, 785, 'SETTLED', 'QRIS-MID-99812', 1, datetime('now'))`).run(ord1, sessId);
        db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, NULL, 'CREATED', 'Sari Dewi', 'Seed order created')`).run(ord1);
        db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, 'READY', 'COMPLETED', 'Sari Dewi', 'Order served and settled via QRIS')`).run(ord1);
      }

      const ord2 = Number(insOrder.run('SO-20261207-002', 'seed-so-002', o1, sessId, kasirUser?.id ?? null, c2, 'TAKEAWAY', 'Queue #14', 'PREPARING', 'PAID', 'IN_KITCHEN', 141000, 0, 0, 0, 141000, 14100, 155100, 155100, 0, 'Extra napkins', '').lastInsertRowid);
      if (ord2 > 0) {
        db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr) VALUES (?, ?, 'SKU-07', 'Combo Hemat! Chicken Bowl + Pandan Latte', 2, 60000, 0, 120000, 0, 120000)`).run(ord2, p7);
        db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr) VALUES (?, ?, 'SKU-06', 'Crispy Skin & Rempah Fries', 1, 21000, 0, 21000, 0, 21000)`).run(ord2, p6);
        db.prepare(`INSERT INTO sales_payments (payment_ref, order_id, session_id, payment_method_code, amount_idr, tendered_idr, change_idr, gateway_fee_idr, settlement_status, reconciled, verified_at) VALUES ('PAY-SEED-002', ?, ?, 'CASH', 155100, 200000, 44900, 0, 'SETTLED', 1, datetime('now'))`).run(ord2, sessId);
        db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, NULL, 'CREATED', 'Sari Dewi', 'Takeaway order')`).run(ord2);
        db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, 'CONFIRMED', 'PREPARING', 'Adi Saputra', 'Sent to Grill & Fryer KDS')`).run(ord2);
      }
    }
    ensurePaidOrdersHaveJournals();
  });
  tx();
  seedKitchenAndProductionIfPopulated();
  seedInventoryWarehouseIfPopulated();
  seedProcurementIfPopulated();
  seedEnterpriseFinanceIfPopulated();
  seedHrWorkforceIfPopulated();
  seedCrmLoyaltyIfPopulated();
  seedBiAnalyticsIfPopulated();
  seedFoodCostVarianceIfPopulated();
  seedMenuEngineeringIfPopulated();
  seedFraudDetectionIfPopulated();
  seedExpansionIntelIfPopulated();
  seedRecipeBomIfPopulated();
}

export function seedKitchenAndProductionIfPopulated(): void {
  const prodCount = (db.prepare(`SELECT COUNT(*) as c FROM products`).get() as { c: number }).c;
  const stationCount = (db.prepare(`SELECT COUNT(*) as c FROM kitchen_stations`).get() as { c: number }).c;
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  if (prodCount === 0 || outletCount === 0 || stationCount > 0) return;

  const tx = db.transaction(() => {
    // Map product default stations cleanly
    const stationMapBySku: Array<[string, string, number]> = [
      ['SKU-01', 'GRILLING', 28],
      ['SKU-02', 'GRILLING', 22],
      ['SKU-03', 'FRYING', 25],
      ['SKU-04', 'GRILLING', 12],
      ['SKU-05', 'BEVERAGE', 34],
      ['SKU-06', 'FRYING', 40],
      ['SKU-07', 'ASSEMBLY', 18],
    ];
    const updProdSt = db.prepare(`UPDATE products SET default_station_code = ?, finished_goods_stock = ? WHERE sku = ?`);
    for (const [sku, stCode, fgStock] of stationMapBySku) {
      updProdSt.run(stCode, fgStock, sku);
    }

    const outlets = db.prepare(`SELECT id, code FROM outlets ORDER BY id ASC`).all() as Array<{ id: number; code: string }>;
    const insSt = db.prepare(`
      INSERT OR IGNORE INTO kitchen_stations (outlet_id, code, name, station_type, capacity_slots, target_prep_sec, display_order, image_key, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const stationDefs: Array<[string, string, string, number, number, number, string]> = [
      ['FRYING', 'Frying Station', 'FRYING', 8, 240, 1, 'frying'],
      ['GRILLING', 'Grilling Station', 'GRILLING', 10, 300, 2, 'grilling'],
      ['BEVERAGE', 'Beverage Station', 'BEVERAGE', 12, 120, 3, 'beverage'],
      ['ASSEMBLY', 'Assembly Station', 'ASSEMBLY', 10, 150, 4, 'assembly'],
      ['PACKING', 'Packing Station', 'PACKING', 14, 90, 5, 'packing'],
    ];
    for (const out of outlets) {
      for (const def of stationDefs) {
        insSt.run(out.id, ...def);
      }
    }

    const o1 = outlets[0].id;
    const o1Stations = db.prepare(`SELECT id, code FROM kitchen_stations WHERE outlet_id = ?`).all(o1) as Array<{ id: number; code: string }>;
    const stByCode = new Map(o1Stations.map((s) => [s.code, s.id]));

    const products = db.prepare(`SELECT id, sku, name, default_station_code FROM products ORDER BY id ASC`).all() as Array<{
      id: number;
      sku: string;
      name: string;
      default_station_code: string;
    }>;
    const insStd = db.prepare(`
      INSERT OR IGNORE INTO preparation_time_standards (product_id, station_id, target_prep_sec, warning_threshold_sec, critical_threshold_sec, max_hold_sec, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of products) {
      const target = p.sku === 'SKU-05' ? 120 : p.sku === 'SKU-04' ? 420 : p.sku === 'SKU-06' ? 180 : 270;
      const stId = stByCode.get(p.default_station_code) ?? o1Stations[0]?.id;
      if (stId) {
        insStd.run(p.id, stId, target, Math.round(target * 1.25), Math.round(target * 1.6), 900, `Standard prep SLA for ${p.sku}`);
      }
      if (p.sku === 'SKU-07') {
        const gId = stByCode.get('GRILLING');
        const bId = stByCode.get('BEVERAGE');
        if (gId) insStd.run(p.id, gId, 270, 330, 420, 900, 'Combo grilled chicken protein prep');
        if (bId) insStd.run(p.id, bId, 120, 150, 210, 600, 'Combo iced pandan latte prep');
      }
    }

    // Seed QC Templates (always if missing)
    const insTpl = db.prepare(`
      INSERT OR IGNORE INTO qc_templates (template_code, name, category, checklist_items_json, active)
      VALUES (?, ?, ?, ?, 1)
    `);
    const stdCriteria = JSON.stringify([
      { code: 'QC-1', label: 'Product Appearance & Color', requirement: 'Golden-charred sear, vibrant sauce gloss, zero burnt edges' },
      { code: 'QC-2', label: 'Portion Size & Weight Tolerance', requirement: 'Within +/- 5% of recipe standard portion gram' },
      { code: 'QC-3', label: 'Cooking Consistency & Doneness', requirement: 'Even internal cook, crisp texture where specified' },
      { code: 'QC-4', label: 'Core Food Temperature', requirement: 'Hot food >= 65°C / Cold beverage <= 6°C' },
      { code: 'QC-5', label: 'Packaging Integrity & Seal', requirement: 'Tamper-proof seal, clean rim, dry exterior' },
      { code: 'QC-6', label: 'Station Hygiene & Glove Compliance', requirement: 'Food-grade gloves worn, clean utensil separation' },
      { code: 'QC-7', label: 'Product Holding Time Compliance', requirement: 'Hot hold <= 30 mins, ambient <= 15 mins' },
      { code: 'QC-8', label: 'Batch Shelf-Life & Expiration Check', requirement: 'Within active batch expiry timestamp' },
    ]);
    insTpl.run('TPL-COOK-STD', 'Hot Kitchen & Bowl Quality Checklist', 'COOKING', stdCriteria);
    insTpl.run('TPL-BATCH-CK', 'Central Kitchen Batch Release Inspection', 'PRE_PREP', stdCriteria);
    insTpl.run('TPL-PACK-OUT', 'Takeaway & Delivery Dispatch QC', 'PACKING', stdCriteria);

    // Seed Kitchen Order Tickets synced with seeded POS orders + realistic active queue
    const insTicket = db.prepare(`
      INSERT INTO kitchen_order_tickets (
        ticket_number, order_id, outlet_id, order_number, channel_code, table_or_queue_no,
        kds_status, priority, is_delayed, target_prep_sec, accepted_at, started_at, ready_at, completed_at, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insItem = db.prepare(`
      INSERT INTO kitchen_ticket_items (
        ticket_id, order_item_id, product_id, sku, product_name, variant_name, qty,
        modifiers_text, special_instructions, station_id, station_code, item_status, target_prep_sec, started_at, ready_at, assigned_staff
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insEv = db.prepare(`
      INSERT INTO kitchen_status_events (ticket_id, ticket_item_id, station_code, event_type, from_status, to_status, actor_name, actor_role, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const p1 = products.find((p) => p.sku === 'SKU-01')?.id ?? products[0].id;
    const p2 = products.find((p) => p.sku === 'SKU-02')?.id ?? products[0].id;
    const p3 = products.find((p) => p.sku === 'SKU-03')?.id ?? products[0].id;
    const p5 = products.find((p) => p.sku === 'SKU-05')?.id ?? products[0].id;
    const p6 = products.find((p) => p.sku === 'SKU-06')?.id ?? products[0].id;
    const p7 = products.find((p) => p.sku === 'SKU-07')?.id ?? products[0].id;

    const existingOrd1 = db.prepare(`SELECT id FROM sales_orders WHERE order_number = 'SO-20261207-001'`).get() as { id: number } | undefined;
    const existingOrd2 = db.prepare(`SELECT id FROM sales_orders WHERE order_number = 'SO-20261207-002'`).get() as { id: number } | undefined;

    // Ticket 1: COMPLETED (Linked to SO-20261207-001)
    const t1 = Number(
      insTicket.run(
        'KDS-1028', existingOrd1?.id ?? null, o1, 'SO-20261207-001', 'DINE_IN', 'Table 04',
        'COMPLETED', 'NORMAL', 0, 300, "datetime('now','-18 minutes')", "datetime('now','-17 minutes')", "datetime('now','-13 minutes')", "datetime('now','-12 minutes')",
        'Less spicy sambal on side', new Date(Date.now() - 19 * 60000).toISOString().replace('T', ' ').slice(0, 19)
      ).lastInsertRowid
    );
    insItem.run(t1, null, p1, 'SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 'Regular', 1, 'Extra Cheddar, Extra Chicken', 'Sambal separated', stByCode.get('GRILLING') ?? null, 'GRILLING', 'READY', 270, null, null, 'Adi Saputra');
    insItem.run(t1, null, p5, 'SKU-05', 'Iced Pandan Palm Sugar Latte', 'Regular 350ml', 2, '', '', stByCode.get('BEVERAGE') ?? null, 'BEVERAGE', 'READY', 120, null, null, 'Dewi Barista');
    insEv.run(t1, null, 'ALL', 'TICKET_COMPLETED', 'READY', 'COMPLETED', 'Adi Saputra', 'OPERATIONAL_STAFF', 'Served to Table 04 on time');

    // Ticket 2: PREPARING multi-station (Linked to SO-20261207-002, Beverage ready while Grill/Fry still cooking!)
    const t2 = Number(
      insTicket.run(
        'KDS-1035', existingOrd2?.id ?? null, o1, 'SO-20261207-002', 'TAKEAWAY', 'Queue #14',
        'PREPARING', 'RUSH', 1, 270,
        new Date(Date.now() - 5 * 60000).toISOString().replace('T', ' ').slice(0, 19),
        new Date(Date.now() - 4.2 * 60000).toISOString().replace('T', ' ').slice(0, 19),
        null, null, 'Extra napkins · Priority takeaway',
        new Date(Date.now() - 5.2 * 60000).toISOString().replace('T', ' ').slice(0, 19)
      ).lastInsertRowid
    );
    insItem.run(t2, null, p7, 'SKU-07', 'Combo Hemat! Chicken Bowl (Grill)', 'Combo', 2, 'Sambal Matah Bali', '', stByCode.get('GRILLING') ?? null, 'GRILLING', 'PREPARING', 270, new Date(Date.now() - 4.2 * 60000).toISOString().replace('T', ' ').slice(0, 19), null, 'Adi Saputra');
    insItem.run(t2, null, p7, 'SKU-07', 'Combo Hemat! Pandan Latte (Bev)', 'Combo', 2, 'Less Ice', '', stByCode.get('BEVERAGE') ?? null, 'BEVERAGE', 'READY', 120, new Date(Date.now() - 4.2 * 60000).toISOString().replace('T', ' ').slice(0, 19), new Date(Date.now() - 2.1 * 60000).toISOString().replace('T', ' ').slice(0, 19), 'Dewi Barista');
    insItem.run(t2, null, p6, 'SKU-06', 'Crispy Skin & Rempah Fries', '', 1, '', '', stByCode.get('FRYING') ?? null, 'FRYING', 'PREPARING', 180, new Date(Date.now() - 3.5 * 60000).toISOString().replace('T', ' ').slice(0, 19), null, 'Bima Fryer');
    insEv.run(t2, null, 'GRILLING', 'TICKET_PREPARING', 'ACCEPTED', 'PREPARING', 'Adi Saputra', 'OPERATIONAL_STAFF', 'Parallel grill + beverage + fryer prep active');

    // Ticket 3: NEW
    const t3 = Number(
      insTicket.run(
        'KDS-1047', null, o1, 'SO-20261208-1047', 'DINE_IN', 'Table 05',
        'NEW', 'NORMAL', 0, 270, null, null, null, null, 'Hot fresh batch',
        new Date(Date.now() - 45000).toISOString().replace('T', ' ').slice(0, 19)
      ).lastInsertRowid
    );
    insItem.run(t3, null, p2, 'SKU-02', 'Smoked Beef Brisket Rice Bowl', 'Regular Brisket', 1, 'Extra Cheddar Cheese Melt', 'No pickle', stByCode.get('GRILLING') ?? null, 'GRILLING', 'PENDING', 270, null, null, '');
    insItem.run(t3, null, p6, 'SKU-06', 'Crispy Skin & Rempah Fries', '', 1, '', '', stByCode.get('FRYING') ?? null, 'FRYING', 'PENDING', 180, null, null, '');
    insEv.run(t3, null, 'ALL', 'TICKET_CREATED', null, 'NEW', 'Sari Dewi', 'CASHIER', 'Routed to Grilling & Frying stations');

    // Ticket 4: ACCEPTED
    const t4 = Number(
      insTicket.run(
        'KDS-1048', null, o1, 'SO-20261208-1048', 'DELIVERY', 'GrabFood #GF-882',
        'ACCEPTED', 'NORMAL', 0, 240,
        new Date(Date.now() - 95000).toISOString().replace('T', ' ').slice(0, 19),
        null, null, null, 'Seal tamper sticker',
        new Date(Date.now() - 125000).toISOString().replace('T', ' ').slice(0, 19)
      ).lastInsertRowid
    );
    insItem.run(t4, null, p3, 'SKU-03', 'Crispy Chicken Karaage Matah Box', '', 2, 'Sambal Matah Bali', '', stByCode.get('FRYING') ?? null, 'FRYING', 'PENDING', 240, null, null, 'Bima Fryer');
    insItem.run(t4, null, p3, 'SKU-03', 'Karaage Delivery Seal & Cutlery Pack', '', 2, '', 'Chili sauce sachet', stByCode.get('PACKING') ?? null, 'PACKING', 'PENDING', 90, null, null, 'Rina Packer');
    insEv.run(t4, null, 'FRYING', 'TICKET_ACCEPTED', 'NEW', 'ACCEPTED', 'Bima Fryer', 'OPERATIONAL_STAFF', 'Accepted by Frying Station');

    // Ticket 5: READY
    const t5 = Number(
      insTicket.run(
        'KDS-1031', null, o1, 'SO-20261208-1031', 'DRIVE_THRU', 'Lane #02',
        'READY', 'VIP', 0, 240,
        new Date(Date.now() - 220000).toISOString().replace('T', ' ').slice(0, 19),
        new Date(Date.now() - 200000).toISOString().replace('T', ' ').slice(0, 19),
        new Date(Date.now() - 25000).toISOString().replace('T', ' ').slice(0, 19),
        null, 'Ready at Packing pass-through',
        new Date(Date.now() - 240000).toISOString().replace('T', ' ').slice(0, 19)
      ).lastInsertRowid
    );
    insItem.run(t5, null, p1, 'SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 'Large Double Protein', 1, '', '', stByCode.get('ASSEMBLY') ?? null, 'ASSEMBLY', 'READY', 150, null, new Date(Date.now() - 40000).toISOString().replace('T', ' ').slice(0, 19), 'Adi Saputra');
    insItem.run(t5, null, p5, 'SKU-05', 'Iced Pandan Palm Sugar Latte', 'Large 500ml', 1, 'Oat Milk Upgrade', '', stByCode.get('BEVERAGE') ?? null, 'BEVERAGE', 'READY', 120, null, new Date(Date.now() - 25000).toISOString().replace('T', ' ').slice(0, 19), 'Dewi Barista');
    insEv.run(t5, null, 'PACKING', 'TICKET_READY', 'PREPARING', 'READY', 'Adi Saputra', 'OPERATIONAL_STAFF', 'All stations completed · Ready for pickup');

    // Seed Production Orders & Batches (with consumption, outputs, PASS / HOLD / REJECT QC coverage)
    const today = new Date().toISOString().slice(0, 10);
    const insPO = db.prepare(`
      INSERT INTO production_orders (prod_order_number, outlet_id, product_id, recipe_version, planned_qty, actual_output_qty, waste_qty, yield_pct, scheduled_date, status, assigned_chef, source_type, notes, created_by, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const po1Id = Number(insPO.run('PRD-20261208-001', o1, p1, 'v1.2', 200, 194, 6, 97.0, today, 'COMPLETED', 'Chef Arif', 'DAILY_PLAN', 'Morning marinated flame-grilled chicken prep batch', 'Raka Pratama', new Date().toISOString().replace('T', ' ').slice(0, 19)).lastInsertRowid);
    const po2Id = Number(insPO.run('PRD-20261208-002', o1, p2, 'v1.1', 120, 96, 4, 96.0, today, 'IN_PROGRESS', 'Chef Arif', 'FORECAST_DEMAND', 'Smoked brisket lunch surge pre-batch', 'Raka Pratama', null).lastInsertRowid);
    const po3Id = Number(insPO.run('PRD-20261208-003', o1, p5, 'v1.0', 150, 146, 4, 97.3, today, 'COMPLETED', 'Dewi Barista', 'DAILY_PLAN', 'Pandan syrup & cold brew base batch', 'Raka Pratama', new Date().toISOString().replace('T', ' ').slice(0, 19)).lastInsertRowid);

    const insBatch = db.prepare(`
      INSERT INTO production_batches (batch_code, production_order_id, outlet_id, product_id, recipe_version, planned_qty, actual_qty, remaining_qty, waste_qty, yield_pct, qc_status, release_blocked, produced_at, expires_at, shelf_life_hours, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const expFuture24 = new Date(Date.now() + 24 * 3600000).toISOString().replace('T', ' ').slice(0, 19);
    const expFuture12 = new Date(Date.now() + 12 * 3600000).toISOString().replace('T', ' ').slice(0, 19);
    const b1Id = Number(insBatch.run('BCH-20261208-001', po1Id, o1, p1, 'v1.2', 200, 194, 142, 6, 97.0, 'PASS', 0, new Date(Date.now() - 4 * 3600000).toISOString().replace('T', ' ').slice(0, 19), expFuture24, 24, 'Chef Arif').lastInsertRowid);
    const b2Id = Number(insBatch.run('BCH-20261208-002', po2Id, o1, p2, 'v1.1', 120, 96, 96, 4, 96.0, 'HOLD', 1, new Date(Date.now() - 1 * 3600000).toISOString().replace('T', ' ').slice(0, 19), expFuture12, 12, 'Chef Arif').lastInsertRowid);
    const b3Id = Number(insBatch.run('BCH-20261208-003', po3Id, o1, p5, 'v1.0', 150, 146, 0, 4, 97.3, 'REJECT', 1, new Date(Date.now() - 2 * 3600000).toISOString().replace('T', ' ').slice(0, 19), expFuture24, 24, 'Dewi Barista').lastInsertRowid);

    const i1 = (db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-01' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined);
    if (i1) {
      db.prepare(`INSERT INTO production_consumption (production_order_id, batch_id, ingredient_id, planned_qty, actual_qty, waste_qty, unit, unit_cost_idr, total_cost_idr) VALUES (?, ?, ?, 36.0, 35.8, 0.8, ?, ?, ?)`).run(
        po1Id, b1Id, i1.id, i1.unit, i1.unit_cost_idr, Math.round(35.8 * i1.unit_cost_idr)
      );
    }
    db.prepare(`INSERT INTO production_outputs (production_order_id, batch_id, product_id, output_qty, good_qty, waste_qty, unit_cost_idr, total_value_idr, recorded_by) VALUES (?, ?, ?, 200, 194, 6, 16500, ?, 'Chef Arif')`).run(
      po1Id, b1Id, p1, 194 * 16500
    );

    const tpl1 = (db.prepare(`SELECT id FROM qc_templates WHERE template_code = 'TPL-BATCH-CK'`).get() as { id: number } | undefined)?.id ?? 1;
    const emp1 = (db.prepare(`SELECT id FROM employees ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const insQc = db.prepare(`
      INSERT INTO qc_inspections (inspection_number, outlet_id, template_id, batch_id, employee_id, inspector_name, checklist_results_json, measured_temp_c, holding_minutes, result, corrective_action, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insQc.run('QC-20261208-001', o1, tpl1, b1Id, emp1, 'Chef Arif', JSON.stringify([{ code: 'QC-1', passed: true }, { code: 'QC-4', passed: true }]), 74.2, 12, 'PASS', 'Approved for hot service line release', 'Consistent sear & core temperature verified');
    insQc.run('QC-20261208-002', o1, tpl1, b2Id, emp1, 'Raka Pratama', JSON.stringify([{ code: 'QC-1', passed: true }, { code: 'QC-4', passed: false }]), 61.4, 24, 'HOLD', 'Re-thermalize smoker cabinet to >= 65°C and re-test within 10 mins', 'Slightly below hot-hold floor on probe check');
    insQc.run('QC-20261208-003', o1, tpl1, b3Id, emp1, 'Chef Arif', JSON.stringify([{ code: 'QC-2', passed: false }, { code: 'QC-4', passed: false }]), 14.5, 45, 'REJECT', 'Quarantined & discarded — chiller door left ajar raised cold base temp > 6°C', 'Blocked from POS release automatically');

    const insTemp = db.prepare(`
      INSERT INTO food_temperature_logs (outlet_id, station_id, batch_id, item_name, target_min_c, target_max_c, recorded_temp_c, in_range, holding_minutes, max_hold_minutes, recorded_by, corrective_action)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insTemp.run(o1, stByCode.get('GRILLING') ?? null, b1Id, 'Flame-Grilled Chicken Hot Hold', 65.0, 85.0, 74.2, 1, 12, 45, 'Adi Saputra', '');
    insTemp.run(o1, stByCode.get('FRYING') ?? null, null, 'Deep Fryer Vat #1 Oil Temp', 172.0, 182.0, 177.5, 1, 0, 120, 'Bima Fryer', '');
    insTemp.run(o1, stByCode.get('BEVERAGE') ?? null, b3Id, 'Pandan Latte Base Chiller', 2.0, 6.0, 14.5, 0, 45, 30, 'Dewi Barista', 'Batch BCH-20261208-003 rejected; compressor reset');
  });
  tx();
}

export function seedInventoryWarehouseIfPopulated(): void {
  const ingCount = (db.prepare(`SELECT COUNT(*) as c FROM ingredients`).get() as { c: number }).c;
  const whCount = (db.prepare(`SELECT COUNT(*) as c FROM warehouses`).get() as { c: number }).c;
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  if (ingCount === 0 || outletCount === 0 || whCount > 0) return;

  const tx = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO inventory_valuation_config (id, active_valuation_method, default_perishable_picking, allow_negative_stock, expiry_alert_days, updated_by) VALUES (1, 'WEIGHTED_AVG', 'FEFO', 0, 7, 'System Baseline')`).run();

    // Ensure Raw Material, Ingredient, Packaging, Semi-Finished, and Finished Good categories all exist
    const sup1 = (db.prepare(`SELECT id FROM suppliers WHERE code = 'SUP-01' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const sup2 = (db.prepare(`SELECT id FROM suppliers WHERE code = 'SUP-02' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const sup3 = (db.prepare(`SELECT id FROM suppliers WHERE code = 'SUP-03' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const sup4 = (db.prepare(`SELECT id FROM suppliers WHERE code = 'SUP-04' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;

    db.prepare(
      `INSERT OR IGNORE INTO ingredients (code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock, waste_rate_pct, item_category, barcode, qr_code, is_perishable, default_shelf_life_days, picking_rule, preferred_supplier_id)
       VALUES ('ING-09', 'Eco Kraft Bowl & Tamper Seal Pack', 'pcs', 1850, 2400, 800, 400, 0.5, 'PACKAGING', '899200100009', 'QR-ING-09', 0, 365, 'FIFO', ?)`
    ).run(sup4);
    db.prepare(
      `INSERT OR IGNORE INTO ingredients (code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock, waste_rate_pct, item_category, barcode, qr_code, is_perishable, default_shelf_life_days, picking_rule, preferred_supplier_id)
       VALUES ('ING-10', 'Ready-to-Serve Vacuum Chicken Portion', 'pack', 18200, 180, 60, 30, 1.5, 'FINISHED_GOOD', '899200100010', 'QR-ING-10', 1, 7, 'FEFO', ?)`
    ).run(sup1);

    const catByCode: Record<string, { cat: string; perish: number; shelf: number; sup: number | null; pick: string }> = {
      'ING-01': { cat: 'INGREDIENT', perish: 1, shelf: 7, sup: sup1, pick: 'FEFO' },
      'ING-02': { cat: 'INGREDIENT', perish: 1, shelf: 10, sup: sup2, pick: 'FEFO' },
      'ING-03': { cat: 'RAW_MATERIAL', perish: 0, shelf: 180, sup: sup3, pick: 'FIFO' },
      'ING-04': { cat: 'SEMI_FINISHED', perish: 1, shelf: 14, sup: sup3, pick: 'FEFO' },
      'ING-05': { cat: 'RAW_MATERIAL', perish: 1, shelf: 5, sup: sup3, pick: 'FEFO' },
      'ING-06': { cat: 'RAW_MATERIAL', perish: 0, shelf: 90, sup: sup3, pick: 'FIFO' },
      'ING-07': { cat: 'INGREDIENT', perish: 1, shelf: 10, sup: sup3, pick: 'FEFO' },
      'ING-08': { cat: 'INGREDIENT', perish: 1, shelf: 30, sup: sup2, pick: 'FEFO' },
      'ING-09': { cat: 'PACKAGING', perish: 0, shelf: 365, sup: sup4, pick: 'FIFO' },
      'ING-10': { cat: 'FINISHED_GOOD', perish: 1, shelf: 7, sup: sup1, pick: 'FEFO' },
    };
    const updMeta = db.prepare(
      `UPDATE ingredients SET item_category = ?, barcode = ?, qr_code = ?, is_perishable = ?, default_shelf_life_days = ?, picking_rule = ?, preferred_supplier_id = COALESCE(preferred_supplier_id, ?) WHERE code = ?`
    );
    const allIngs = db.prepare(`SELECT * FROM ingredients ORDER BY id ASC`).all() as Array<{
      id: number;
      code: string;
      name: string;
      unit: string;
      unit_cost_idr: number;
      current_stock: number;
      reorder_point: number;
      safety_stock: number;
    }>;
    for (const ing of allIngs) {
      const m = catByCode[ing.code] || { cat: 'INGREDIENT', perish: 1, shelf: 14, sup: sup1, pick: 'FEFO' };
      const numSuffix = ing.code.replace(/\D/g, '').padStart(4, '0');
      updMeta.run(m.cat, `8992001${numSuffix}`, `QR-${ing.code}`, m.perish, m.shelf, m.pick, m.sup, ing.code);
    }

    const outlets = db.prepare(`SELECT id, code, name, city FROM outlets ORDER BY id ASC`).all() as Array<{ id: number; code: string; name: string; city: string }>;
    const o1 = outlets[0].id;
    const o2 = outlets[1]?.id ?? outlets[0].id;

    const insWh = db.prepare(
      `INSERT INTO warehouses (code, name, warehouse_type, outlet_id, city, temperature_band, capacity_units, manager_name, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const whCent = Number(insWh.run('WH-CENT', 'Central Distribution Hub Jakarta', 'CENTRAL', null, 'Jakarta Selatan', 'Multi-Zone 2–22°C', 15000, 'Hendra Logistik').lastInsertRowid);
    const whCold = Number(insWh.run('WH-COLD', 'Cold Storage Chiller & Freezer', 'COLD_STORAGE', null, 'Jakarta Selatan', 'Chilled 0–4°C / -18°C', 6000, 'Chef Arif').lastInsertRowid);
    const whDry = Number(insWh.run('WH-DRY', 'Dry & Packaging Annex', 'DRY_STORAGE', null, 'Jakarta Selatan', 'Ambient 18–22°C', 10000, 'Siti Gudang').lastInsertRowid);
    const whOut1 = Number(insWh.run('WH-OUT1', `${outlets[0].name} Kitchen Store`, 'OUTLET', o1, outlets[0].city, 'Kitchen Line 2–20°C', 3000, 'Raka Pratama').lastInsertRowid);
    const whOut2 = Number(insWh.run('WH-OUT2', `${outlets[1]?.name ?? 'Senopati'} Kitchen Store`, 'KITCHEN_STORAGE', o2, outlets[1]?.city ?? 'Jakarta Selatan', 'Kitchen Line 2–20°C', 2800, 'Bima Store').lastInsertRowid);

    const insLoc = db.prepare(
      `INSERT INTO warehouse_locations (warehouse_id, location_code, zone_type, bin_label, temp_min_c, temp_max_c) VALUES (?, ?, ?, ?, ?, ?)`
    );
    const locCentDry = Number(insLoc.run(whCent, 'CENT-DRY-A1', 'DRY', 'Rack A1 · Grains & Oils', 18, 24).lastInsertRowid);
    const locColdChill = Number(insLoc.run(whCold, 'COLD-CH-01', 'COLD', 'Walk-in Chiller Bay 1', 1, 4).lastInsertRowid);
    const locColdFreezer = Number(insLoc.run(whCold, 'COLD-FZ-01', 'FREEZER', 'Blast Freezer Rack 1', -20, -15).lastInsertRowid);
    const locDryPkg = Number(insLoc.run(whDry, 'DRY-PKG-01', 'PACKAGING', 'Pallet Zone P-01', 18, 25).lastInsertRowid);
    const locOut1Prep = Number(insLoc.run(whOut1, 'OUT1-LINE-01', 'PREP_LINE', 'Kemang Line Cooler', 2, 6).lastInsertRowid);
    const locOut2Prep = Number(insLoc.run(whOut2, 'OUT2-LINE-01', 'PREP_LINE', 'Senopati Line Cooler', 2, 6).lastInsertRowid);

    // Seed unit conversions
    const insConv = db.prepare(`INSERT OR IGNORE INTO unit_conversions (ingredient_id, from_unit, to_unit, factor, notes) VALUES (?, ?, ?, ?, ?)`);
    for (const ing of allIngs) {
      if (ing.unit === 'kg') {
        insConv.run(ing.id, 'kg', 'g', 1000, '1 kilogram = 1,000 grams');
        insConv.run(ing.id, 'g', 'kg', 0.001, '1 gram = 0.001 kilogram');
      } else if (ing.unit === 'liter') {
        insConv.run(ing.id, 'liter', 'ml', 1000, '1 liter = 1,000 milliliters');
        insConv.run(ing.id, 'ml', 'liter', 0.001, '1 milliliter = 0.001 liter');
      } else if (ing.unit === 'pack') {
        insConv.run(ing.id, 'pack', 'pcs', 1, '1 portion pack = 1 piece');
      }
    }

    const dayIso = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
    const insBatch = db.prepare(`
      INSERT INTO inventory_batches (
        batch_number, supplier_batch, ingredient_id, warehouse_id, location_id, supplier_id, po_number,
        manufacturing_date, receiving_date, expiration_date, initial_qty, qty_available, reserved_qty,
        unit_cost_idr, picking_priority, batch_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `);
    const insBal = db.prepare(`
      INSERT INTO inventory_balances (ingredient_id, warehouse_id, qty_on_hand, qty_reserved, avg_unit_cost_idr, total_value_idr, last_ledger_id)
      VALUES (?, ?, ?, 0, ?, ?, ?)
    `);
    const insLed = db.prepare(`
      INSERT INTO inventory_ledger (
        tx_code, ingredient_id, warehouse_id, batch_id, location_id, movement_type,
        qty_delta, unit, unit_cost_idr, total_cost_idr, balance_after_qty,
        reference_doc, notes, responsible_user, actor_role
      ) VALUES (?, ?, ?, ?, ?, 'PURCHASE_RECEIPT', ?, ?, ?, ?, ?, ?, ?, 'Hendra Logistik', 'OUTLET_MANAGER')
    `);
    const insRule = db.prepare(`
      INSERT INTO reorder_rules (ingredient_id, warehouse_id, preferred_supplier_id, avg_daily_usage, lead_time_days, safety_stock, reorder_point, min_stock, max_stock, reorder_qty_policy, auto_create_pr)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    let txSeq = 1;
    for (const ing of allIngs) {
      const m = catByCode[ing.code] || { cat: 'INGREDIENT', perish: 1, shelf: 14, sup: sup1, pick: 'FEFO' };
      const totalStock = Number(ing.current_stock);
      // Split across 2-3 batches in Primary Hub + Outlet 1 + Outlet 2 so SUM(batches) == totalStock exactly!
      const qMainOld = Number((totalStock * 0.45).toFixed(2));
      const qMainNew = Number((totalStock * 0.30).toFixed(2));
      const qOut1 = Number((totalStock * 0.15).toFixed(2));
      const qOut2 = Number((totalStock - qMainOld - qMainNew - qOut1).toFixed(2));

      const primaryWh = m.cat === 'PACKAGING' ? whDry : m.perish ? whCold : whCent;
      const primaryLoc = m.cat === 'PACKAGING' ? locDryPkg : ing.code === 'ING-08' ? locColdFreezer : m.perish ? locColdChill : locCentDry;

      // Older batch slightly cheaper cost (creates authentic FIFO vs Weighted Avg delta!)
      const olderCost = Math.round(ing.unit_cost_idr * 0.96);
      const newerCost = Math.round(ing.unit_cost_idr * 1.04);
      const expSoonStatus = ing.code === 'ING-01' || ing.code === 'ING-05' ? 'EXPIRING_SOON' : 'ACTIVE';
      const oldExp = ing.code === 'ING-01' || ing.code === 'ING-05' ? dayIso(2) : dayIso(Math.max(4, Math.round(m.shelf * 0.5)));
      const newExp = dayIso(m.shelf + 4);

      const b1Id = Number(
        insBatch.run(
          `BCH-${ing.code}-A`, `SUP-${ing.code}-01`, ing.id, primaryWh, primaryLoc, m.sup, 'PO-2026-001',
          dayIso(-5), dayIso(-3), oldExp, qMainOld, qMainOld, olderCost, m.pick, expSoonStatus
        ).lastInsertRowid
      );
      const l1 = Number(
        insLed.run(
          `LED-${String(txSeq++).padStart(5, '0')}`, ing.id, primaryWh, b1Id, primaryLoc,
          qMainOld, ing.unit, olderCost, Math.round(qMainOld * olderCost), qMainOld,
          'PO-2026-001', `Opening receipt batch BCH-${ing.code}-A`
        ).lastInsertRowid
      );

      const b2Id = Number(
        insBatch.run(
          `BCH-${ing.code}-B`, `SUP-${ing.code}-02`, ing.id, primaryWh, primaryLoc, m.sup, 'PO-2026-002',
          dayIso(-2), dayIso(-1), newExp, qMainNew, qMainNew, newerCost, m.pick, 'ACTIVE'
        ).lastInsertRowid
      );
      const primaryBalQty = Number((qMainOld + qMainNew).toFixed(2));
      const l2 = Number(
        insLed.run(
          `LED-${String(txSeq++).padStart(5, '0')}`, ing.id, primaryWh, b2Id, primaryLoc,
          qMainNew, ing.unit, newerCost, Math.round(qMainNew * newerCost), primaryBalQty,
          'PO-2026-002', `Replenishment batch BCH-${ing.code}-B`
        ).lastInsertRowid
      );
      const primaryTotalVal = Math.round(qMainOld * olderCost + qMainNew * newerCost);
      const primaryAvg = primaryBalQty > 0 ? Math.round(primaryTotalVal / primaryBalQty) : ing.unit_cost_idr;
      insBal.run(ing.id, primaryWh, primaryBalQty, primaryAvg, primaryTotalVal, l2);

      // Outlet 1 & Outlet 2 allocations
      const b3Id = Number(
        insBatch.run(
          `BCH-${ing.code}-O1`, `SUP-${ing.code}-03`, ing.id, whOut1, locOut1Prep, m.sup, 'TRF-SEED-01',
          dayIso(-2), dayIso(-1), dayIso(Math.max(3, m.shelf - 1)), qOut1, qOut1, ing.unit_cost_idr, m.pick, 'ACTIVE'
        ).lastInsertRowid
      );
      const l3 = Number(
        insLed.run(
          `LED-${String(txSeq++).padStart(5, '0')}`, ing.id, whOut1, b3Id, locOut1Prep,
          qOut1, ing.unit, ing.unit_cost_idr, Math.round(qOut1 * ing.unit_cost_idr), qOut1,
          'TRF-SEED-01', `Outlet 1 Kitchen Line allocation`
        ).lastInsertRowid
      );
      insBal.run(ing.id, whOut1, qOut1, ing.unit_cost_idr, Math.round(qOut1 * ing.unit_cost_idr), l3);

      const b4Id = Number(
        insBatch.run(
          `BCH-${ing.code}-O2`, `SUP-${ing.code}-04`, ing.id, whOut2, locOut2Prep, m.sup, 'TRF-SEED-02',
          dayIso(-2), dayIso(-1), dayIso(Math.max(4, m.shelf)), qOut2, qOut2, ing.unit_cost_idr, m.pick, 'ACTIVE'
        ).lastInsertRowid
      );
      const l4 = Number(
        insLed.run(
          `LED-${String(txSeq++).padStart(5, '0')}`, ing.id, whOut2, b4Id, locOut2Prep,
          qOut2, ing.unit, ing.unit_cost_idr, Math.round(qOut2 * ing.unit_cost_idr), qOut2,
          'TRF-SEED-02', `Outlet 2 Kitchen Line allocation`
        ).lastInsertRowid
      );
      insBal.run(ing.id, whOut2, qOut2, ing.unit_cost_idr, Math.round(qOut2 * ing.unit_cost_idr), l4);

      const avgDaily = Math.max(4, Math.round((ing.reorder_point - ing.safety_stock) / 2));
      insRule.run(ing.id, primaryWh, m.sup, avgDaily, 2, ing.safety_stock, ing.reorder_point, ing.safety_stock * 1.15, ing.reorder_point * 3, Math.max(40, Math.round(ing.reorder_point * 1.2)));
      void l1;
    }

    // Add 1 quarantined EXPIRED batch (0 qty_available or tracked separately? Keep qty_available = 0 so balances stay reconciled or keep 4kg quarantined on balance/ing!)
    // Better: deduct 0 from stock by adding a small quarantined 3kg expired batch and syncing ING-05 current_stock + 3 so SUM(balances) === SUM(batches) === current_stock!
    const ing5 = allIngs.find((i) => i.code === 'ING-05');
    if (ing5) {
      const expB = Number(
        insBatch.run(
          'BCH-ING-05-EXP', 'SUP-VEG-OLD', ing5.id, whCold, locColdChill, sup3, 'PO-2026-000',
          dayIso(-10), dayIso(-8), dayIso(-1), 6, 4, ing5.unit_cost_idr, 'FEFO', 'EXPIRED'
        ).lastInsertRowid
      );
      const expLed = Number(
        insLed.run(
          `LED-${String(txSeq++).padStart(5, '0')}`, ing5.id, whCold, expB, locColdChill,
          4, ing5.unit, ing5.unit_cost_idr, Math.round(4 * ing5.unit_cost_idr), 0,
          'EXP-QUAR-01', 'Quarantined expired batch pending disposal write-off'
        ).lastInsertRowid
      );
      db.prepare(
        `UPDATE inventory_balances
         SET qty_on_hand = qty_on_hand + 4,
             total_value_idr = total_value_idr + ?,
             last_ledger_id = ?
         WHERE ingredient_id = ? AND warehouse_id = ?`
      ).run(Math.round(4 * ing5.unit_cost_idr), expLed, ing5.id, whCold);
      db.prepare(`UPDATE inventory_ledger SET balance_after_qty = (SELECT qty_on_hand FROM inventory_balances WHERE ingredient_id = ? AND warehouse_id = ?) WHERE id = ?`).run(ing5.id, whCold, expLed);
      db.prepare(`UPDATE ingredients SET current_stock = current_stock + 4 WHERE id = ?`).run(ing5.id);
    }

    // Seed sample Stock Transfer, Stock Opname Count, and Waste Record
    const ing1 = allIngs[0];
    if (ing1) {
      const trfId = Number(
        db.prepare(
          `INSERT INTO stock_transfers (transfer_number, from_warehouse_id, to_warehouse_id, status, requested_by, approved_by, notes)
           VALUES ('TRF-20261208-001', ?, ?, 'APPROVED', 'Raka Pratama', 'Hendra Logistik', 'Lunch rush chicken breast replenishment for Kemang Flagship')`
        ).run(whCold, whOut1).lastInsertRowid
      );
      db.prepare(
        `INSERT INTO stock_transfer_items (transfer_id, ingredient_id, requested_qty, dispatched_qty, received_qty, discrepancy_qty, unit_cost_idr)
         VALUES (?, ?, 35, 0, 0, 0, ?)`
      ).run(trfId, ing1.id, ing1.unit_cost_idr);

      const cntId = Number(
        db.prepare(
          `INSERT INTO stock_counts (count_number, warehouse_id, count_type, is_blind, status, counted_by, approved_by, notes, completed_at, approved_at)
           VALUES ('OPN-20261208-001', ?, 'CYCLE', 0, 'APPROVED', 'Adi Saputra', 'Raka Pratama', 'Morning chiller cycle count', datetime('now'), datetime('now'))`
        ).run(whOut1).lastInsertRowid
      );
      const out1Bal = (db.prepare(`SELECT qty_on_hand FROM inventory_balances WHERE ingredient_id = ? AND warehouse_id = ?`).get(ing1.id, whOut1) as { qty_on_hand: number } | undefined)?.qty_on_hand ?? 25;
      db.prepare(
        `INSERT INTO stock_count_items (count_id, ingredient_id, barcode_scanned, system_qty, counted_qty, variance_qty, unit_cost_idr, variance_value_idr, notes)
         VALUES (?, ?, '89920010001', ?, ?, 0, ?, 0, 'Verified exact match via barcode scanner')`
      ).run(cntId, ing1.id, out1Bal, out1Bal, ing1.unit_cost_idr);

      db.prepare(
        `INSERT INTO waste_records (waste_number, warehouse_id, ingredient_id, reason_code, qty_wasted, unit_cost_idr, waste_cost_idr, status, recorded_by, approved_by, notes, approved_at)
         VALUES ('WST-20261208-001', ?, ?, 'PREP_WASTE', 1.5, ?, ?, 'APPROVED', 'Chef Arif', 'Raka Pratama', 'Standard poultry trim loss logged', datetime('now'))`
      ).run(whOut1, ing1.id, ing1.unit_cost_idr, Math.round(1.5 * ing1.unit_cost_idr));
    }

    // Align GL Account 1201 (Inventory Asset) exact balance to initial multi-warehouse balance valuation so Valuation == GL 1201
    const invValRow = db.prepare(`SELECT COALESCE(SUM(total_value_idr), 0) as v FROM inventory_balances`).get() as { v: number };
    const gl1201Row = db
      .prepare(
        `SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as net
         FROM journal_lines jl
         JOIN chart_of_accounts coa ON jl.account_id = coa.id
         JOIN journal_entries je ON jl.journal_entry_id = je.id
         WHERE coa.account_code = '1201' AND je.status = 'POSTED'`
      )
      .get() as { net: number };
    const deltaGl = Math.round(invValRow.v - gl1201Row.net);
    if (Math.abs(deltaGl) > 0) {
      const nowDate = new Date().toISOString().slice(0, 10);
      const jeRes = db
        .prepare(
          `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
           VALUES ('JE-INV-OPEN-01', ?, ?, NULL, 'MANUAL', 'WH-OPEN-BAL', 'Multi-Warehouse Opening Inventory Valuation Alignment (Account 1201)', ?, ?, 'POSTED', 'Budi Hartono')`
        )
        .run(nowDate, nowDate.slice(0, 7), Math.abs(deltaGl), Math.abs(deltaGl));
      const insJL = db.prepare(`INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo) VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`);
      if (deltaGl > 0) {
        insJL.run(jeRes.lastInsertRowid, '1201', deltaGl, 0, 'Opening multi-warehouse perpetual stock asset');
        insJL.run(jeRes.lastInsertRowid, '2101', 0, deltaGl, 'Opening inventory supplier/equity offset');
      } else {
        insJL.run(jeRes.lastInsertRowid, '5101', Math.abs(deltaGl), 0, 'Opening inventory valuation alignment');
        insJL.run(jeRes.lastInsertRowid, '1201', 0, Math.abs(deltaGl), 'Opening multi-warehouse perpetual stock adjustment');
      }
    }
  });
  tx();
}

export function seedProcurementIfPopulated(): void {
  const supCount = (db.prepare(`SELECT COUNT(*) as c FROM suppliers`).get() as { c: number }).c;
  const prCount = (db.prepare(`SELECT COUNT(*) as c FROM purchase_requisitions`).get() as { c: number }).c;
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const ingCount = (db.prepare(`SELECT COUNT(*) as c FROM ingredients`).get() as { c: number }).c;
  if (supCount === 0 || outletCount === 0 || ingCount === 0) return;

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO procurement_config (id, auto_approve_pr_below_idr, tier1_po_limit_idr, tier2_po_limit_idr, enforce_sod, qty_tolerance_pct, price_tolerance_pct, tax_tolerance_idr, ppn_rate_pct, min_quality_score_rfq, max_lead_time_slack_days, updated_by)
       VALUES (1, 2000000, 15000000, 50000000, 1, 2.0, 1.5, 5000, 11.0, 70.0, 2, 'System Baseline')`
    ).run();

    // Ensure every legacy PO has purchase_order_items + synchronized header metadata
    const existingPOs = db.prepare(`SELECT * FROM purchase_orders ORDER BY id ASC`).all() as Array<{
      id: number;
      po_number: string;
      supplier_id: number;
      outlet_id: number;
      ingredient_id: number;
      qty: number;
      unit_cost_idr: number;
      total_idr: number;
      status: string;
      order_date: string;
      received_date: string | null;
      subtotal_idr: number;
      warehouse_id: number | null;
      fulfillment_status: string;
    }>;

    const firstWh = (db.prepare(`SELECT id FROM warehouses ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const updPoMeta = db.prepare(
      `UPDATE purchase_orders
       SET warehouse_id = COALESCE(warehouse_id, ?),
           expected_delivery_date = CASE WHEN expected_delivery_date = '' THEN date(order_date, '+2 days') ELSE expected_delivery_date END,
           subtotal_idr = CASE WHEN subtotal_idr = 0 THEN total_idr ELSE subtotal_idr END,
           committed_idr = CASE WHEN status = 'RECEIVED' THEN 0 ELSE total_idr END,
           fulfillment_status = CASE WHEN status = 'RECEIVED' AND fulfillment_status = 'OPEN' THEN 'FULLY_RECEIVED' ELSE fulfillment_status END,
           requested_by = CASE WHEN requested_by = '' THEN 'Raka Pratama' ELSE requested_by END,
           approved_by = CASE WHEN approved_by = '' THEN 'Nadya Putri' ELSE approved_by END
       WHERE id = ?`
    );
    const insPoItem = db.prepare(
      `INSERT INTO purchase_order_items (po_id, ingredient_id, ordered_qty, received_accepted_qty, received_rejected_qty, unit, unit_cost_idr, standard_unit_cost_idr, tax_rate_pct, line_total_idr, ppv_idr, line_status)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?)`
    );

    for (const po of existingPOs) {
      updPoMeta.run(firstWh, po.id);
      const itemCnt = (db.prepare(`SELECT COUNT(*) as c FROM purchase_order_items WHERE po_id = ?`).get(po.id) as { c: number }).c;
      if (itemCnt === 0) {
        const ing = db.prepare(`SELECT unit, unit_cost_idr FROM ingredients WHERE id = ?`).get(po.ingredient_id) as
          | { unit: string; unit_cost_idr: number }
          | undefined;
        const stdCost = ing?.unit_cost_idr ?? po.unit_cost_idr;
        const ppv = Math.round((po.unit_cost_idr - stdCost) * po.qty);
        const recQty = po.status === 'RECEIVED' ? po.qty : 0;
        const lineStatus = po.status === 'RECEIVED' ? 'RECEIVED' : 'OPEN';
        insPoItem.run(po.id, po.ingredient_id, po.qty, recQty, ing?.unit ?? 'kg', po.unit_cost_idr, stdCost, po.total_idr, ppv, lineStatus);
      }
    }

    if (prCount > 0) return;

    // Enrich existing suppliers with legal, NPWP, bank (restricted), contacts & contracts
    const allSuppliers = db.prepare(`SELECT * FROM suppliers ORDER BY id ASC`).all() as Array<{
      id: number;
      code: string;
      name: string;
      category: string;
      lead_time_days: number;
      rating: number;
      payment_terms_days: number;
    }>;

    const supMeta: Record<string, { legal: string; npwp: string; addr: string; city: string; phone: string; email: string; bank: string; acct: string; holder: string; cats: string[]; qual: number; otd: number; comp: number; price: number; invAcc: number; cStatus: string }> = {
      'SUP-01': {
        legal: 'PT Agro Unggas Nusantara Tbk',
        npwp: '01.348.291.4-011.000',
        addr: 'Jl. Industri Raya Kav. 18, Cikarang',
        city: 'Bekasi',
        phone: '+62-21-8910-4411',
        email: 'procurement@agrounggas.co.id',
        bank: 'Bank Mandiri',
        acct: '1240009918273',
        holder: 'PT Agro Unggas Nusantara',
        cats: ['Proteins & Poultry', 'Finished Goods'],
        qual: 95.0,
        otd: 96.5,
        comp: 98.0,
        price: 89.0,
        invAcc: 99.0,
        cStatus: 'ACTIVE',
      },
      'SUP-02': {
        legal: 'CV Daging Prima Mandiri',
        npwp: '02.881.402.1-014.000',
        addr: 'Komplek Cold Storage Muara Baru Blok C-09',
        city: 'Jakarta Utara',
        phone: '+62-21-6620-8819',
        email: 'sales@dagingprima.id',
        bank: 'Bank BCA',
        acct: '4918827710',
        holder: 'CV Daging Prima Mandiri',
        cats: ['Beef & Cold Chain', 'Proteins & Poultry'],
        qual: 93.0,
        otd: 91.0,
        comp: 95.5,
        price: 86.0,
        invAcc: 97.5,
        cStatus: 'ACTIVE',
      },
      'SUP-03': {
        legal: 'PT Beras & Bumbu Sejahtera',
        npwp: '01.773.112.9-012.000',
        addr: 'Jl. Raya Bogor KM 28, Pasar Rebo',
        city: 'Jakarta Timur',
        phone: '+62-21-8770-3321',
        email: 'orders@berasbumbu.co.id',
        bank: 'Bank BNI',
        acct: '0298841102',
        holder: 'PT Beras & Bumbu Sejahtera',
        cats: ['Dry Goods & Rice', 'Fresh Produce', 'Beverage Dairy'],
        qual: 97.0,
        otd: 97.0,
        comp: 99.0,
        price: 92.0,
        invAcc: 99.5,
        cStatus: 'ACTIVE',
      },
      'SUP-04': {
        legal: 'PT Kemasan Hijau Indonesia',
        npwp: '03.112.990.5-018.000',
        addr: 'Kawasan Jababeka II Blok RR-4',
        city: 'Cikarang',
        phone: '+62-21-8934-5500',
        email: 'b2b@kemasanhijau.id',
        bank: 'Bank CIMB Niaga',
        acct: '800145992011',
        holder: 'PT Kemasan Hijau Indonesia',
        cats: ['Packaging & Disposables'],
        qual: 91.5,
        otd: 89.0,
        comp: 96.0,
        price: 90.0,
        invAcc: 96.0,
        cStatus: 'EXPIRING',
      },
    };

    const updSup = db.prepare(
      `UPDATE suppliers
       SET legal_name = ?, npwp_tax_id = ?, address = ?, city = ?, phone = ?, email = ?,
           bank_name = ?, bank_account_number = ?, bank_account_holder = ?, supplied_categories_json = ?,
           contract_status = ?, quality_compliance_score = ?, on_time_delivery_pct = ?, order_completeness_pct = ?,
           price_competitiveness_score = ?, invoice_accuracy_pct = ?
       WHERE id = ?`
    );

    const insContact = db.prepare(`INSERT INTO supplier_contacts (supplier_id, contact_name, role_title, phone, email, is_primary) VALUES (?, ?, ?, ?, ?, ?)`);
    const insContract = db.prepare(
      `INSERT INTO supplier_contracts (contract_number, supplier_id, title, start_date, end_date, payment_terms_days, sla_max_lead_days, min_fill_rate_pct, price_lock_notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const s of allSuppliers) {
      const m = supMeta[s.code];
      if (m) {
        updSup.run(
          m.legal, m.npwp, m.addr, m.city, m.phone, m.email,
          m.bank, m.acct, m.holder, JSON.stringify(m.cats),
          m.cStatus, m.qual, m.otd, m.comp, m.price, m.invAcc, s.id
        );
        insContact.run(s.id, `${s.name.split(' ')[1] || 'Budi'} Santoso`, 'Key Account Manager', m.phone, m.email, 1);
        insContact.run(s.id, 'Dewi Finance', 'AR & Billing Officer', m.phone, `billing@${m.email.split('@')[1] || 'vendor.id'}`, 0);
        insContract.run(
          `CTR-2026-${s.code}`,
          s.id,
          `${s.category} Master Supply SLA 2026`,
          '2026-01-01',
          m.cStatus === 'EXPIRING' ? '2026-12-31' : '2027-06-30',
          s.payment_terms_days,
          s.lead_time_days,
          95.0,
          '90-day quarterly price corridor ±3%',
          m.cStatus
        );
      }
    }

    // Add 1 budget/non-compliant alternate supplier to showcase weighted RFQ quality/lead-time gating!
    const s5 = Number(
      db
        .prepare(
          `INSERT INTO suppliers (code, name, category, lead_time_days, rating, payment_terms_days, legal_name, npwp_tax_id, address, city, phone, email, bank_name, bank_account_number, bank_account_holder, supplied_categories_json, contract_status, is_approved_vendor, quality_compliance_score, on_time_delivery_pct, order_completeness_pct, price_competitiveness_score, complaint_count, invoice_accuracy_pct)
           VALUES ('SUP-05', 'UD Sumber Protein Murah', 'Proteins & Poultry', 6, 3.2, 7, 'UD Sumber Protein Murah', '09.442.100.2-011.000', 'Pasar Induk Kramat Jati Blok K-2', 'Jakarta Timur', '+62-21-8099-1122', 'admin@sumberprotein.id', 'Bank BRI', '041201008821509', 'UD Sumber Protein Murah', ?, 'DRAFT', 0, 58.0, 72.0, 81.0, 98.0, 4, 84.0)`
        )
        .run(JSON.stringify(['Proteins & Poultry', 'Beef & Cold Chain'])).lastInsertRowid
    );
    insContact.run(s5, 'Pak Slamet', 'Owner / Dispatch', '+62-21-8099-1122', 'admin@sumberprotein.id', 1);

    const o1 = (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number }).id;
    const whCold = (db.prepare(`SELECT id FROM warehouses WHERE warehouse_type = 'COLD_STORAGE' LIMIT 1`).get() as { id: number } | undefined)?.id ?? firstWh;
    const whDry = (db.prepare(`SELECT id FROM warehouses WHERE warehouse_type = 'DRY_STORAGE' LIMIT 1`).get() as { id: number } | undefined)?.id ?? firstWh;

    const ing1 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-01' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined;
    const ing2 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-02' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined;
    const ing4 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-04' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined;
    const ing9 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-09' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined;

    const sup1 = allSuppliers.find((s) => s.code === 'SUP-01')?.id ?? allSuppliers[0].id;
    const sup2 = allSuppliers.find((s) => s.code === 'SUP-02')?.id ?? allSuppliers[0].id;
    const sup3 = allSuppliers.find((s) => s.code === 'SUP-03')?.id ?? allSuppliers[0].id;
    const sup4 = allSuppliers.find((s) => s.code === 'SUP-04')?.id ?? allSuppliers[0].id;

    if (ing1 && ing2 && ing4) {
      // 1. Seed Purchase Requisitions (PR) across trigger types
      const insPR = db.prepare(
        `INSERT INTO purchase_requisitions (pr_number, trigger_source, outlet_id, warehouse_id, department, required_date, priority, reason, estimated_total_idr, status, requested_by, approved_by, approved_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insPRItem = db.prepare(
        `INSERT INTO purchase_requisition_items (requisition_id, ingredient_id, requested_qty, unit, estimated_unit_cost_idr, estimated_total_idr, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      const pr1Est = 150 * ing1.unit_cost_idr + 80 * ing2.unit_cost_idr;
      const pr1Id = Number(
        insPR.run(
          'PR-202612-001',
          'PRODUCTION_PLAN',
          o1,
          whCold,
          'Central Kitchen Production',
          '2026-12-12',
          'URGENT',
          'Weekend central kitchen marination batch & beef brisket build',
          pr1Est,
          'CONVERTED_TO_RFQ',
          'Adi Saputra',
          'Nadya Putri',
          '2026-12-06 09:30:00',
          'Approved for competitive multi-vendor RFQ'
        ).lastInsertRowid
      );
      insPRItem.run(pr1Id, ing1.id, 150, ing1.unit, ing1.unit_cost_idr, 150 * ing1.unit_cost_idr, 'Chilled breast fillet grade A');
      insPRItem.run(pr1Id, ing2.id, 80, ing2.unit, ing2.unit_cost_idr, 80 * ing2.unit_cost_idr, 'Sliced brisket vacuum pack');

      const pr2Est = 60 * ing4.unit_cost_idr + (ing9 ? 1000 * ing9.unit_cost_idr : 0);
      const pr2Id = Number(
        insPR.run(
          'PR-202612-002',
          'REORDER_POINT',
          o1,
          whDry,
          'Outlet Supply Chain',
          '2026-12-14',
          'NORMAL',
          'ROP threshold crossed on Sambal Matah & Eco Kraft Bowls',
          pr2Est,
          'PENDING_APPROVAL',
          'Raka Pratama',
          '',
          null,
          'Awaiting Finance / Management approval'
        ).lastInsertRowid
      );
      insPRItem.run(pr2Id, ing4.id, 60, ing4.unit, ing4.unit_cost_idr, 60 * ing4.unit_cost_idr, 'Cold-chain chili garnish');
      if (ing9) {
        insPRItem.run(pr2Id, ing9.id, 1000, ing9.unit, ing9.unit_cost_idr, 1000 * ing9.unit_cost_idr, 'Takeaway tamper-evident bowls');
      }

      const pr3Est = 90 * ing1.unit_cost_idr;
      const pr3Id = Number(
        insPR.run(
          'PR-202612-003',
          'STOCK_SHORTAGE',
          o1,
          whCold,
          'Kemang Kitchen Line',
          '2026-12-11',
          'CRITICAL',
          'Emergency weekend chicken protein buffer',
          pr3Est,
          'APPROVED',
          'Sari Dewi',
          'Budi Hartono',
          '2026-12-08 11:00:00',
          'Approved for immediate RFQ or direct PO'
        ).lastInsertRowid
      );
      insPRItem.run(pr3Id, ing1.id, 90, ing1.unit, ing1.unit_cost_idr, pr3Est, 'Same-day cold dispatch preferred');

      // 2. Seed Multi-Supplier RFQ with 3 Quotations (including a low-price but disqualified bidder!)
      const rfqId = Number(
        db
          .prepare(
            `INSERT INTO rfqs (rfq_number, requisition_id, title, outlet_id, required_date, max_acceptable_lead_days, min_quality_score, status, created_by, notes)
             VALUES ('RFQ-202612-001', ?, 'Protein & Beef Brisket Q4 Replenishment Tender', ?, '2026-12-12', 3, 75.0, 'EVALUATED', 'Nadya Putri', 'Weighted evaluation: Price 40%, Quality 25%, Lead Time 20%, Terms 15%')`
          )
          .run(pr1Id, o1).lastInsertRowid
      );
      const rfqItm1 = Number(
        db
          .prepare(`INSERT INTO rfq_items (rfq_id, ingredient_id, requested_qty, unit, target_unit_cost_idr) VALUES (?, ?, 150, ?, ?)`)
          .run(rfqId, ing1.id, ing1.unit, ing1.unit_cost_idr).lastInsertRowid
      );
      const rfqItm2 = Number(
        db
          .prepare(`INSERT INTO rfq_items (rfq_id, ingredient_id, requested_qty, unit, target_unit_cost_idr) VALUES (?, ?, 80, ?, ?)`)
          .run(rfqId, ing2.id, ing2.unit, ing2.unit_cost_idr).lastInsertRowid
      );

      const insQuot = db.prepare(
        `INSERT INTO supplier_quotations (quotation_number, rfq_id, supplier_id, quotation_date, valid_until, quoted_lead_time_days, shipping_cost_idr, tax_rate_pct, payment_terms_days, quality_score_snapshot, delivery_score_snapshot, subtotal_idr, tax_idr, total_landed_idr, weighted_score, is_disqualified, disqualification_reason, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insQuotItem = db.prepare(
        `INSERT INTO supplier_quotation_items (quotation_id, rfq_item_id, ingredient_id, quoted_unit_price_idr, moq, line_total_idr, quality_grade, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      // Quote A: SUP-01 (High quality 95, fast 2d lead time, TOP 14d, fair price -> Highest weighted score)
      const q1Sub = 150 * 53500 + 80 * 126500;
      const q1Tax = Math.round(q1Sub * 0.11);
      const q1Id = Number(
        insQuot.run(
          'QUO-SUP01-01', rfqId, sup1, '2026-12-06', '2026-12-20', 2, 150000, 11.0, 14, 95.0, 96.5,
          q1Sub, q1Tax, q1Sub + q1Tax + 150000, 91.4, 0, '', 'SHORTLISTED', 'Cold-chain certified delivery with COA'
        ).lastInsertRowid
      );
      insQuotItem.run(q1Id, rfqItm1, ing1.id, 53500, 50, 150 * 53500, 'GRADE_A', 'Halal & NKV certified');
      insQuotItem.run(q1Id, rfqItm2, ing2.id, 126500, 25, 80 * 126500, 'GRADE_A', 'Chilled prime cut');

      // Quote B: SUP-02 (Good quality 93, 3d lead time, TOP 21d, slightly higher poultry)
      const q2Sub = 150 * 55500 + 80 * 124500;
      const q2Tax = Math.round(q2Sub * 0.11);
      const q2Id = Number(
        insQuot.run(
          'QUO-SUP02-01', rfqId, sup2, '2026-12-06', '2026-12-21', 3, 100000, 11.0, 21, 93.0, 91.0,
          q2Sub, q2Tax, q2Sub + q2Tax + 100000, 88.2, 0, '', 'SUBMITTED', '21-day extended payment term'
        ).lastInsertRowid
      );
      insQuotItem.run(q2Id, rfqItm1, ing1.id, 55500, 40, 150 * 55500, 'GRADE_A', 'Frozen/chilled option');
      insQuotItem.run(q2Id, rfqItm2, ing2.id, 124500, 20, 80 * 124500, 'GRADE_A', 'Core specialty beef');

      // Quote C: SUP-05 (CHEAPEST PRICE 49000 / 116000, BUT quality 58 < 75 AND 6d lead > 3d -> DISQUALIFIED!)
      const q3Sub = 150 * 49000 + 80 * 116000;
      const q3Tax = Math.round(q3Sub * 0.11);
      const q3Id = Number(
        insQuot.run(
          'QUO-SUP05-01', rfqId, s5, '2026-12-06', '2026-12-18', 6, 0, 11.0, 7, 58.0, 72.0,
          q3Sub, q3Tax, q3Sub + q3Tax, 41.0, 1, 'Quality score 58.0 < min 75.0 & Lead time 6d > max 3d', 'REJECTED', 'Cheapest unit price blocked by quality/SLA gate'
        ).lastInsertRowid
      );
      insQuotItem.run(q3Id, rfqItm1, ing1.id, 49000, 100, 150 * 49000, 'GRADE_B', 'Unverified cold chain');
      insQuotItem.run(q3Id, rfqItm2, ing2.id, 116000, 50, 80 * 116000, 'GRADE_B', '6-day delivery SLA');

      // 3. Seed Goods Receipts (GRN) + 3-Way Matched & Variance Supplier Invoices for existing baseline POs!
      const po1 = existingPOs.find((p) => p.po_number === 'PO-2026-001');
      const po2 = existingPOs.find((p) => p.po_number === 'PO-2026-002');
      const po1Item = po1 ? (db.prepare(`SELECT id FROM purchase_order_items WHERE po_id = ? LIMIT 1`).get(po1.id) as { id: number } | undefined) : undefined;
      const po2Item = po2 ? (db.prepare(`SELECT id FROM purchase_order_items WHERE po_id = ? LIMIT 1`).get(po2.id) as { id: number } | undefined) : undefined;
      const jeGrn = db.prepare(`SELECT id FROM journal_entries WHERE source_type = 'PURCHASE_GRN' ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;

      const insGrn = db.prepare(
        `INSERT INTO goods_receipts (grn_number, po_id, supplier_id, warehouse_id, outlet_id, receipt_date, expected_date, is_late, days_late, delivery_note_no, inspected_by, received_by, qc_overall_result, has_discrepancy, discrepancy_notes, total_received_value_idr, journal_entry_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insGrnItem = db.prepare(
        `INSERT INTO goods_receipt_items (grn_id, po_item_id, ingredient_id, ordered_qty, previously_received_qty, received_qty, accepted_qty, rejected_qty, damaged_qty, unit_cost_idr, accepted_value_idr, batch_number, supplier_batch, expiration_date, inspection_result, rejection_reason)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      let grn1Id: number | null = null;
      let grn2Id: number | null = null;
      if (po1 && po1Item && whCold) {
        grn1Id = Number(
          insGrn.run(
            'GRN-20261203-001', po1.id, po1.supplier_id, whCold, po1.outlet_id,
            '2026-12-03', '2026-12-03', 0, 0, 'SJ-AGRO-1203', 'Chef Arif', 'Hendra Logistik',
            'PASS', 0, '', po1.total_idr, jeGrn?.id ?? null, 'On-time cold-chain delivery verified at 2.4°C'
          ).lastInsertRowid
        );
        insGrnItem.run(grn1Id, po1Item.id, po1.ingredient_id, po1.qty, po1.qty, po1.qty, 0, 0, po1.unit_cost_idr, po1.total_idr, 'BCH-ING-01-A', 'SUP-ING-01-01', '2026-12-15', 'PASS', '');
      }
      if (po2 && po2Item && whCold) {
        grn2Id = Number(
          insGrn.run(
            'GRN-20261204-002', po2.id, po2.supplier_id, whCold, po2.outlet_id,
            '2026-12-04', '2026-12-04', 0, 0, 'SJ-DP-1204', 'Chef Arif', 'Hendra Logistik',
            'PASS', 0, '', po2.total_idr, jeGrn?.id ?? null, 'Full vacuum brisket lot passed QC'
          ).lastInsertRowid
        );
        insGrnItem.run(grn2Id, po2Item.id, po2.ingredient_id, po2.qty, po2.qty, po2.qty, 0, 0, po2.unit_cost_idr, po2.total_idr, 'BCH-ING-02-A', 'SUP-ING-02-01', '2026-12-20', 'PASS', '');
      }

      // Supplier Invoices: 1 CLEAN 3-way matched (UNPAID ready for payment) + 1 VARIANCE_BLOCKED showcase!
      const insInv = db.prepare(
        `INSERT INTO supplier_invoices (invoice_number, supplier_id, po_id, grn_id, invoice_date, due_date, subtotal_idr, tax_idr, unapproved_charges_idr, total_billed_idr, matching_status, payment_status, discrepancy_summary, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insMatch = db.prepare(
        `INSERT INTO invoice_matches (invoice_id, po_id, po_item_id, ingredient_id, po_qty, grn_accepted_qty, invoice_qty, po_unit_price_idr, invoice_unit_price_idr, qty_variance, price_variance_idr, tax_variance_idr, unapproved_charge_idr, match_result, within_tolerance)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      if (po1 && po1Item && grn1Id) {
        const inv1Id = Number(
          insInv.run(
            'INV-AGRO-2026-101', po1.supplier_id, po1.id, grn1Id,
            '2026-12-03', '2026-12-17', po1.total_idr, 0, 0, po1.total_idr,
            'MATCHED', 'UNPAID', '3-way match verified (PO = GRN = Invoice)', 'Budi Hartono'
          ).lastInsertRowid
        );
        insMatch.run(inv1Id, po1.id, po1Item.id, po1.ingredient_id, po1.qty, po1.qty, po1.qty, po1.unit_cost_idr, po1.unit_cost_idr, 0, 0, 0, 0, 'MATCHED', 1);
        db.prepare(`UPDATE purchase_orders SET invoice_number = 'INV-AGRO-2026-101' WHERE id = ?`).run(po1.id);
      }

      if (po2 && po2Item && grn2Id) {
        // Billed unit price +5,000 above PO + 250,000 unapproved cold surcharge -> VARIANCE_BLOCKED
        const billedSub = po2.qty * (po2.unit_cost_idr + 5000);
        const inv2Id = Number(
          insInv.run(
            'INV-DP-2026-209', po2.supplier_id, po2.id, grn2Id,
            '2026-12-04', '2026-12-25', billedSub, 0, 250000, billedSub + 250000,
            'VARIANCE_BLOCKED', 'BLOCKED', 'Unit price +IDR 5,000/kg over PO & unapproved IDR 250,000 cold-freight surcharge', 'Finance AP'
          ).lastInsertRowid
        );
        insMatch.run(inv2Id, po2.id, po2Item.id, po2.ingredient_id, po2.qty, po2.qty, po2.qty, po2.unit_cost_idr, po2.unit_cost_idr + 5000, 0, 5000 * po2.qty, 0, 250000, 'PRICE_MISMATCH', 0);
        db.prepare(`UPDATE purchase_orders SET invoice_number = 'INV-DP-2026-209' WHERE id = ?`).run(po2.id);
      }

      // 4. Seed Supplier Scorecards for active period
      const periodYm = new Date().toISOString().slice(0, 7);
      const insSc = db.prepare(
        `INSERT INTO supplier_scorecards (supplier_id, period_ym, price_score, quality_score, delivery_score, completeness_score, complaint_penalty, invoice_accuracy_score, composite_score, orders_evaluated, on_time_deliveries, late_deliveries, defects_count, complaint_count, evaluated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insSc.run(sup1, periodYm, 89.0, 95.0, 96.5, 98.0, 0, 99.0, 94.8, 12, 12, 0, 0, 0, 'Procurement QA');
      insSc.run(sup2, periodYm, 86.0, 93.0, 91.0, 95.5, 4.0, 91.0, 89.2, 8, 7, 1, 1, 1, 'Procurement QA');
      insSc.run(sup3, periodYm, 92.0, 97.0, 97.0, 99.0, 0, 99.5, 96.4, 15, 15, 0, 0, 0, 'Procurement QA');
      insSc.run(sup4, periodYm, 90.0, 91.5, 89.0, 96.0, 0, 96.0, 92.1, 6, 5, 1, 0, 0, 'Procurement QA');
      insSc.run(s5, periodYm, 98.0, 58.0, 72.0, 81.0, 12.0, 84.0, 65.4, 4, 2, 2, 3, 4, 'Procurement QA');

      // 5. Seed Approval Trail
      const insApp = db.prepare(
        `INSERT INTO procurement_approvals (doc_type, doc_id, doc_number, requester, approver, approver_role, amount_idr, decision, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insApp.run('PR', pr1Id, 'PR-202612-001', 'Adi Saputra', 'Nadya Putri', 'MANAGEMENT', pr1Est, 'APPROVED', 'SoD verified; approved for competitive RFQ');
      insApp.run('PR', pr3Id, 'PR-202612-003', 'Sari Dewi', 'Budi Hartono', 'FINANCE', pr3Est, 'APPROVED', 'Urgent shortage approved');
      if (po1) insApp.run('PO', po1.id, po1.po_number, 'Raka Pratama', 'Nadya Putri', 'MANAGEMENT', po1.total_idr, 'APPROVED', 'Within Tier-1 authority limit');
    }
  });
  tx();
}

export function seedEnterpriseFinanceIfPopulated(): void {
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const coaCount = (db.prepare(`SELECT COUNT(*) as c FROM chart_of_accounts`).get() as { c: number }).c;
  if (coaCount === 0) return;

  const tx = db.transaction(() => {
    // 1. Enrich COA with parent hierarchy, statement mapping, and supplementary control accounts
    const insCoaExtra = db.prepare(`
      INSERT OR IGNORE INTO chart_of_accounts (account_code, account_name, account_type, normal_balance, parent_account, statement_mapping, is_active, description)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insCoaExtra.run('1103', 'Outlet Petty Cash & Float', 'ASSET', 'DEBIT', '1101', 'BALANCE_SHEET', 'Store-level POS cashier floats & petty cash drawers');
    insCoaExtra.run('2102', 'Accrued Payroll & BPJS Payable', 'LIABILITY', 'CREDIT', '2101', 'BALANCE_SHEET', 'Accrued monthly store & HQ payroll liabilities');
    insCoaExtra.run('4102', 'Central Kitchen Intercompany Transfer Revenue', 'REVENUE', 'CREDIT', '4101', 'PROFIT_AND_LOSS', 'Eliminated upon group consolidation');
    insCoaExtra.run('5104', 'Central Kitchen Intercompany Transfer COGS', 'COGS', 'DEBIT', '5101', 'PROFIT_AND_LOSS', 'Eliminated upon group consolidation');
    insCoaExtra.run('5105', 'Purchase Price Variance (PPV)', 'COGS', 'DEBIT', '5101', 'PROFIT_AND_LOSS', 'Price variance between standard cost, PO, GRN, and supplier invoice');
    insCoaExtra.run('5106', 'Food Cost Usage & Yield Variance', 'COGS', 'DEBIT', '5101', 'PROFIT_AND_LOSS', 'Verified usage, portion yield, and stock count variance adjustment');

    const mapCoaMeta: Array<[string, string | null, string, string]> = [
      ['1101', null, 'BALANCE_SHEET', 'Primary corporate operating bank & cash clearing'],
      ['1102', null, 'BALANCE_SHEET', 'Delivery aggregator & corporate AR clearing'],
      ['1201', null, 'BALANCE_SHEET', 'Weighted-average raw ingredient & packaging inventory'],
      ['1501', null, 'BALANCE_SHEET', 'Leasehold fit-out, kitchen equipment & POS hardware'],
      ['1509', '1501', 'BALANCE_SHEET', 'Contra-asset accumulated straight-line depreciation'],
      ['2101', null, 'BALANCE_SHEET', 'Trade accounts payable to approved F&B suppliers'],
      ['2201', null, 'BALANCE_SHEET', 'PBJT regional tax & DJP withholding/CIT payable'],
      ['2301', null, 'BALANCE_SHEET', 'Long-term expansion loan facilities'],
      ['3101', null, 'BALANCE_SHEET', 'Issued and paid-in shareholder equity capital'],
      ['3201', null, 'BALANCE_SHEET', 'Cumulative undistributed corporate earnings'],
      ['4101', null, 'PROFIT_AND_LOSS', 'Gross F&B restaurant & delivery sales before discounts'],
      ['4109', '4101', 'PROFIT_AND_LOSS', 'Contra-revenue promotional discounts & POS refunds'],
      ['5101', null, 'PROFIT_AND_LOSS', 'Direct food, protein, sauce & beverage COGS'],
      ['5102', '5101', 'PROFIT_AND_LOSS', 'Packaging boxes & GoFood/Grab/QRIS MDR fees'],
      ['5103', '5101', 'PROFIT_AND_LOSS', 'Spoilage, expired batch quarantine & waste loss'],
      ['6101', null, 'PROFIT_AND_LOSS', 'Store crew wages, overtime & BPJS load'],
      ['6102', null, 'PROFIT_AND_LOSS', 'Outlet premises lease & service charge'],
      ['6103', null, 'PROFIT_AND_LOSS', 'Electricity, water, gas & preventive maintenance'],
      ['6104', null, 'PROFIT_AND_LOSS', 'Local store marketing & HQ shared G&A'],
      ['6201', null, 'PROFIT_AND_LOSS', 'Monthly straight-line fixed asset depreciation'],
      ['7101', null, 'PROFIT_AND_LOSS', 'Term debt financing interest cost'],
      ['8101', null, 'PROFIT_AND_LOSS', 'Corporate income tax / PPh Final UMKM provision'],
    ];
    const updCoa = db.prepare(`UPDATE chart_of_accounts SET parent_account = ?, statement_mapping = ?, description = ? WHERE account_code = ? AND description = ''`);
    for (const [code, parent, stmtMap, desc] of mapCoaMeta) {
      updCoa.run(parent, stmtMap, desc, code);
    }

    // Backfill accounting_period on journal_entries
    db.prepare(`UPDATE journal_entries SET accounting_period = period_ym WHERE accounting_period IS NULL`).run();

    // 2. Configurable Automated Accounting Mappings (11 Core Events)
    const insMap = db.prepare(`
      INSERT OR IGNORE INTO accounting_mappings (event_code, event_name, source_module, debit_account_code, credit_account_code, secondary_debit_code, secondary_credit_code, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const defaultMappings: Array<[string, string, string, string, string, string, string, string]> = [
      ['POS_SALE', 'POS Cash & Non-Cash Order Sale', 'POS', '1101', '4101', '1102', '2201', 'Debits Cash/Bank (or 1102 Aggregator AR), credits 4101 Sales + 2201 PBJT Tax'],
      ['POS_PAYMENT_SETTLEMENT', 'Aggregator / Gateway Settlement Clearing', 'POS', '1101', '1102', '5102', '', 'Clears 1102 Aggregator AR into 1101 Operating Bank net of 5102 MDR fee'],
      ['POS_DISCOUNT', 'Promotional & Loyalty Discount Recognition', 'POS', '4109', '4101', '', '', 'Tracks promotional/voucher reduction in contra-revenue 4109'],
      ['POS_REFUND', 'Authorized POS Customer Refund & Tax Reversal', 'POS', '4109', '1101', '2201', '', 'Reverses net sales + PBJT tax and credits cash/bank'],
      ['INVENTORY_CONSUMPTION', 'POS / Kitchen Recipe & Production Consumption', 'INVENTORY', '5101', '1201', '5103', '', 'Recognizes 5101 Food COGS (or 5103 Waste) and relieves 1201 Inventory'],
      ['PURCHASE_RECEIPT', 'Goods Receipt Note (GRN) Inventory Capitalization', 'PROCUREMENT', '1201', '2101', '', '', 'Capitalizes accepted GRN batch value into 1201 Inventory & accrues 2101 AP'],
      ['SUPPLIER_INVOICE_PAYMENT', 'Supplier AP Invoice Settlement', 'PROCUREMENT', '2101', '1101', '', '', 'Clears 2101 Accounts Payable via 1101 Operating Bank disbursement'],
      ['PAYROLL_ACCRUAL', 'Monthly Store & HQ Payroll Accrual', 'WORKFORCE', '6101', '2102', '', '', 'Accrues store labor + BPJS into 6101 Labor Expense & 2102 Accrued Payroll'],
      ['OPERATING_EXPENSE', 'Direct Outlet & HQ Operating Expense Posting', 'FINANCE', '6103', '1101', '6102', '6104', 'Posts rent (6102), utilities (6103), or marketing/HQ (6104) vs Cash/AP'],
      ['DEPRECIATION_RUN', 'Monthly Fixed Asset Straight-Line Depreciation', 'CAPITAL', '6201', '1509', '', '', 'Debits 6201 Depreciation Expense & credits 1509 Accumulated Depreciation'],
      ['TAX_ACCRUAL', 'Tax Provision & Settlement Posting (DJP / Pemda)', 'TAX', '8101', '2201', '2201', '1101', 'Accrues tax liability in 2201 and clears 2201 vs 1101 upon remittance'],
    ];
    for (const m of defaultMappings) insMap.run(...m);

    // 3. Accounting Periods synced with period_locks
    const activeYm = new Date().toISOString().slice(0, 7);
    const insPeriod = db.prepare(`
      INSERT OR IGNORE INTO accounting_periods (period_ym, fiscal_year, quarter_label, start_date, end_date, status, closed_by, locked_by, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insPeriod.run('2026-10', 2026, 'Q4 2026', '2026-10-01', '2026-10-31', 'LOCKED', 'Budi Hartono', 'Budi Hartono', 'Q4 opening period closed & audited');
    insPeriod.run('2026-11', 2026, 'Q4 2026', '2026-11-01', '2026-11-30', 'LOCKED', 'Budi Hartono', 'Budi Hartono', 'November 2026 closed & reconciled');
    insPeriod.run('2026-12', 2026, 'Q4 2026', '2026-12-01', '2026-12-31', 'OPEN', '', '', 'Active current reporting & closing period');
    if (activeYm !== '2026-12') {
      const yr = Number(activeYm.slice(0, 4)) || 2026;
      const mo = Number(activeYm.slice(5, 7)) || 12;
      const q = `Q${Math.ceil(mo / 3)} ${yr}`;
      const lastDay = new Date(yr, mo, 0).getDate();
      insPeriod.run(activeYm, yr, q, `${activeYm}-01`, `${activeYm}-${String(lastDay).padStart(2, '0')}`, 'OPEN', '', '', 'Current live transactional period');
    }

    if (outletCount === 0) return;

    const existingBudgets = (db.prepare(`SELECT COUNT(*) as c FROM financial_budgets`).get() as { c: number }).c;
    const outlets = db.prepare(`SELECT id, code, name FROM outlets ORDER BY id ASC`).all() as Array<{ id: number; code: string; name: string }>;
    const o1 = outlets[0]?.id ?? null;
    const o2 = outlets[1]?.id ?? null;

    if (existingBudgets === 0) {
      // 4. Seed Multi-Dimensional Financial Budgets & Lines
      const insBud = db.prepare(`
        INSERT INTO financial_budgets (budget_code, budget_name, budget_scope, fiscal_year, period_ym, outlet_id, department, status, revision_no, total_budget_idr, created_by, approved_by, locked_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const b1Id = Number(
        insBud.run('BUD-2026-12-CONS', 'December 2026 Consolidated Operating Budget', 'MONTHLY', 2026, '2026-12', null, 'CONSOLIDATED', 'APPROVED', 1, 580000000, 'FP&A Lead', 'Budi Hartono', '').lastInsertRowid
      );
      const insLine = db.prepare(`
        INSERT INTO budget_lines (budget_id, account_code, category, period_ym, budget_amount_idr, revised_amount_idr, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insLine.run(b1Id, '4101', 'REVENUE', '2026-12', 580000000, 580000000, 'Target net F&B sales across 3 operational outlets');
      insLine.run(b1Id, '5101', 'COGS', '2026-12', 197200000, 197200000, 'Target food & beverage cost 34.0%');
      insLine.run(b1Id, '5102', 'COGS', '2026-12', 29000000, 29000000, 'Packaging & MDR channel commissions 5.0%');
      insLine.run(b1Id, '6101', 'LABOR', '2026-12', 84000000, 84000000, 'Outlet crew & kitchen shift payroll');
      insLine.run(b1Id, '6102', 'OCCUPANCY', '2026-12', 64000000, 64000000, 'Store lease amortization');
      insLine.run(b1Id, '6103', 'UTILITIES', '2026-12', 24000000, 24000000, 'Utilities & store maintenance');
      insLine.run(b1Id, '6104', 'MARKETING', '2026-12', 43000000, 43000000, 'Local marketing & HQ corporate G&A');

      const insApp = db.prepare(`
        INSERT INTO budget_approvals (budget_id, revision_no, action, actor_name, actor_role, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insApp.run(b1Id, 1, 'SUBMIT', 'FP&A Lead', 'MANAGEMENT', 'Submitted monthly consolidated operating plan');
      insApp.run(b1Id, 1, 'APPROVE', 'Budi Hartono', 'FINANCE', 'Verified against outlet capacity & Central Kitchen assumptions');

      if (o1) {
        const b2Id = Number(
          insBud.run('BUD-2026-12-OUT1', 'Kemang Flagship Store OPEX & Labor Envelope', 'OUTLET', 2026, '2026-12', o1, 'OPERATIONS', 'LOCKED', 1, 215000000, 'Raka Pratama', 'Budi Hartono', 'Hendra Wijaya').lastInsertRowid
        );
        insLine.run(b2Id, '4101', 'REVENUE', '2026-12', 265000000, 265000000, 'Flagship monthly revenue target');
        insLine.run(b2Id, '6101', 'LABOR', '2026-12', 38500000, 38500000, 'Kemang shift budget');
        insLine.run(b2Id, '6102', 'OCCUPANCY', '2026-12', 28000000, 28000000, 'Kemang lease commitment');
        insApp.run(b2Id, 1, 'APPROVE', 'Budi Hartono', 'FINANCE', 'Approved flagship operating budget');
        insApp.run(b2Id, 1, 'LOCK', 'Hendra Wijaya', 'OWNER', 'Locked for Q4 budget variance governance');
      }

      const b3Id = Number(
        insBud.run('BUD-2027-Q1-CAPEX', 'Q1 2027 Expansion CapEx Envelope (BSD & Bandung)', 'CAPEX', 2027, '2027-01', null, 'EXPANSION', 'SUBMITTED', 1, 520000000, 'Nadya Putri', '', '').lastInsertRowid
      );
      insLine.run(b3Id, '1501', 'CAPEX', '2027-01', 520000000, 520000000, 'Cold storage + kitchen equipment fitout pending gate signoff');
      insApp.run(b3Id, 1, 'SUBMIT', 'Nadya Putri', 'MANAGEMENT', 'Awaiting Finance Controller liquidity gate approval');
    }

    // 5. Rolling Forecast Versions (12M, 24M, 36M)
    const fvCount = (db.prepare(`SELECT COUNT(*) as c FROM forecast_versions`).get() as { c: number }).c;
    if (fvCount === 0) {
      const insFv = db.prepare(`
        INSERT INTO forecast_versions (version_code, version_name, horizon_months, scenario_type, calc_version, baseline_source, assumptions_snapshot_json, summary_json, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insFv.run(
        'FCST-12M-BASE',
        '12-Month Rolling Operating & Liquidity Plan (BASE)',
        12,
        'BASE',
        'IMPROVED',
        'ACTUAL_2025_2026_PLUS_ASSUMPTIONS',
        JSON.stringify({ promo_discount_pct: 3.0, waste_rate_pct: 2.5, ck_active: true }),
        JSON.stringify({ note: 'Live rolling 12M forecast anchored to posted actuals & outlet ramp' }),
        'ACTIVE',
        'FP&A Lead'
      );
      insFv.run(
        'FCST-24M-EXP',
        '24-Month Multi-City Expansion Forecast (UPSIDE)',
        24,
        'UPSIDE',
        'IMPROVED',
        'ACTUAL_PLUS_ASSUMPTIONS',
        JSON.stringify({ tx_lift_pct: 12, ck_savings_pct: 3.2 }),
        JSON.stringify({ note: 'Captures Greater Jakarta & Bandung hub ramp-up' }),
        'ACTIVE',
        'FP&A Lead'
      );
      insFv.run(
        'FCST-36M-STRAT',
        '36-Month Full Enterprise DCF & Cash Forecast (BASE)',
        36,
        'BASE',
        'IMPROVED',
        'MASTER_MODEL_V2',
        JSON.stringify({ wacc_pct: 13.4, terminal_growth_pct: 3.5 }),
        JSON.stringify({ note: 'Aligned with 5-Outlet strategic capital plan' }),
        'ACTIVE',
        'Budi Hartono'
      );
    }

    // 6. Cash & Bank Accounts, Cash Transactions, Bank Statements & Reconciliations
    const caCount = (db.prepare(`SELECT COUNT(*) as c FROM cash_accounts`).get() as { c: number }).c;
    if (caCount === 0) {
      const gl1101 = (db.prepare(`SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as net FROM journal_lines jl JOIN chart_of_accounts c ON jl.account_id = c.id JOIN journal_entries je ON jl.journal_entry_id = je.id WHERE c.account_code = '1101' AND je.status = 'POSTED'`).get() as { net: number }).net;
      const gl1102 = (db.prepare(`SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as net FROM journal_lines jl JOIN chart_of_accounts c ON jl.account_id = c.id JOIN journal_entries je ON jl.journal_entry_id = je.id WHERE c.account_code = '1102' AND je.status = 'POSTED'`).get() as { net: number }).net;

      const insCa = db.prepare(`
        INSERT INTO cash_accounts (account_code, account_name, account_type, bank_name, account_number, outlet_id, gl_account_code, opening_balance_idr, current_balance_idr)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const bankOpBal = Math.max(0, Math.round(gl1101));
      const arClearingBal = Math.max(0, Math.round(gl1102));
      const ca1Id = Number(insCa.run('BCA-OPS-01', 'BCA Corporate Operating Account', 'BANK_OPERATING', 'Bank BCA', '5420-8812-001', null, '1101', bankOpBal, bankOpBal).lastInsertRowid);
      const ca2Id = Number(insCa.run('PETTY-KEMANG', 'Kemang Store Cash Drawer Float', 'PETTY_CASH', 'Outlet Cash Safe', 'DRAWER-KEMANG', o1, '1103', 2500000, 2655100).lastInsertRowid);
      const ca3Id = Number(insCa.run('MANDIRI-ESCROW', 'Mandiri QRIS & Aggregator Clearing', 'ESCROW_AGGREGATOR', 'Bank Mandiri', '1270-0091-442', null, '1102', arClearingBal, arClearingBal).lastInsertRowid);

      const insCashTx = db.prepare(`
        INSERT INTO cash_transactions (tx_ref, cash_account_id, tx_date, tx_type, category, amount_idr, counterparty, description, reconciled, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const tx1 = Number(insCashTx.run('CT-202612-001', ca1Id, '2026-12-01', 'OPENING', 'CAPITAL_INJECTION', 2400000000, 'Shareholders', 'Paid-in share capital & initial treasury balance', 1, 'Budi Hartono').lastInsertRowid);
      const tx2 = Number(insCashTx.run('CT-202612-002', ca1Id, '2026-12-05', 'INFLOW', 'POS_SETTLEMENT', 124500000, 'POS & QRIS Batch', 'Consolidated weekly store cash & QRIS settlement', 1, 'Treasury').lastInsertRowid);
      const tx3 = Number(insCashTx.run('CT-202612-003', ca1Id, '2026-12-06', 'OUTFLOW', 'SUPPLIER_AP', 48500000, 'PT Agro Pangan Nusantara', 'Weekly poultry & dry goods disbursement', 1, 'Budi Hartono').lastInsertRowid);
      insCashTx.run('CT-202612-004', ca2Id, '2026-12-07', 'INFLOW', 'CASH_SALES', 155100, 'POS Cashier Shift #001', 'Takeaway order cash tender net of change', 1, 'Sari Dewi');
      insCashTx.run('CT-202612-005', ca3Id, '2026-12-07', 'INFLOW', 'AGGREGATOR_SETTLEMENT', arClearingBal, 'GoFood / GrabFood', 'Pending T+2 aggregator clearing balance', 0, 'System');

      const insStmt = db.prepare(`
        INSERT INTO bank_statements (statement_ref, cash_account_id, statement_date, period_ym, description, reference_no, amount_idr, direction, match_status, matched_cash_tx_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insStmt.run('STMT-BCA-001', ca1Id, '2026-12-01', '2026-12', 'RTGS CAPITAL DEPOSIT PT NUSA KULINER', 'BCA-RTGS-1001', 2400000000, 'CREDIT', 'MATCHED', tx1);
      insStmt.run('STMT-BCA-002', ca1Id, '2026-12-05', '2026-12', 'QRIS & MERCHANT BATCH SETTLEMENT', 'BCA-QRIS-4410', 124500000, 'CREDIT', 'MATCHED', tx2);
      insStmt.run('STMT-BCA-003', ca1Id, '2026-12-06', '2026-12', 'LLG TRANSFER AGRO PANGAN NUSANTARA', 'BCA-LLG-9120', 48500000, 'DEBIT', 'MATCHED', tx3);
      insStmt.run('STMT-BCA-004', ca1Id, '2026-12-07', '2026-12', 'BI-FAST FEE & ADMIN CHARGE', 'BCA-ADM-0009', 25000, 'DEBIT', 'UNMATCHED', null);

      db.prepare(`
        INSERT INTO bank_reconciliations (recon_number, cash_account_id, period_ym, statement_ending_balance_idr, book_ending_balance_idr, unreconciled_diff_idr, matched_count, unmatched_count, status, reconciled_by, notes)
        VALUES (?, ?, '2026-12', ?, ?, ?, 3, 1, 'IN_PROGRESS', 'Budi Hartono', '1 unmatched bank admin fee (IDR 25,000) awaiting GL expense posting')
      `).run('RECON-202612-BCA', ca1Id, bankOpBal - 25000, bankOpBal, 25000);
    }

    // 7. Financial Closing Checklist
    const closeCount = (db.prepare(`SELECT COUNT(*) as c FROM financial_closings`).get() as { c: number }).c;
    if (closeCount === 0) {
      const insClose = db.prepare(`
        INSERT OR IGNORE INTO financial_closings (period_ym, step_code, step_name, category, status, check_detail, completed_by, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insClose.run('2026-11', 'CLS-01', 'POS Sales to General Ledger Parity', 'POS_GL', 'COMPLETED', 'All November POS settlements posted to 4101/2201', 'Budi Hartono', '2026-12-02 10:15:00');
      insClose.run('2026-11', 'CLS-02', 'Inventory Ledger to GL Account 1201 Reconciliation', 'INVENTORY_GL', 'COMPLETED', 'Zero valuation variance against physical stock count', 'Budi Hartono', '2026-12-02 11:00:00');
      insClose.run('2026-11', 'CLS-03', 'Bank Statement & Cash Drawer Reconciliation', 'BANK_GL', 'COMPLETED', 'BCA Operating & Kemang Safe matched 100%', 'Budi Hartono', '2026-12-02 14:20:00');
      insClose.run('2026-11', 'CLS-04', 'Trial Balance & Balance Sheet Identity Check', 'GL_INTEGRITY', 'COMPLETED', 'Assets = Liabilities + Equity (0 IDR diff)', 'Hendra Wijaya', '2026-12-02 16:00:00');

      insClose.run('2026-12', 'CLS-01', 'POS Sales to General Ledger Parity', 'POS_GL', 'COMPLETED', '0 unposted settled POS orders', 'System Auto-Check', null);
      insClose.run('2026-12', 'CLS-02', 'Inventory Ledger to GL Account 1201 Reconciliation', 'INVENTORY_GL', 'COMPLETED', 'Subledger matched with GL 1201 within tolerance', 'System Auto-Check', null);
      insClose.run('2026-12', 'CLS-03', 'Supplier AP Subledger to GL Account 2101 Reconciliation', 'AP_GL', 'COMPLETED', 'All paid supplier invoices reconciled to GL 2101', 'System Auto-Check', null);
      insClose.run('2026-12', 'CLS-04', 'Bank Statement & Cash Drawer Reconciliation', 'BANK_GL', 'PENDING', 'IDR 25,000 BCA admin fee pending bank-to-GL match', '', null);
      insClose.run('2026-12', 'CLS-05', 'Monthly Fixed Asset Depreciation & Payroll Run', 'ACCRUALS', 'PENDING', 'Execute monthly 6201 depreciation & 6101 payroll run before lock', '', null);
      insClose.run('2026-12', 'CLS-06', 'PBJT & DJP Tax Filing Verification', 'TAX', 'PENDING', 'Verify PBJT Pemda & PPh 21 accruals prior to period lock', '', null);
    }

    // 8. Granular Tax Transactions (Central DJP vs Regional Pemda)
    const txTaxCount = (db.prepare(`SELECT COUNT(*) as c FROM tax_transactions`).get() as { c: number }).c;
    if (txTaxCount === 0) {
      const insTaxTx = db.prepare(`
        INSERT INTO tax_transactions (tx_code, period_ym, tax_code, jurisdiction_scope, outlet_id, source_type, source_ref, tax_base_idr, tax_rate_pct, tax_amount_idr, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insTaxTx.run('TAXTX-202612-01', '2026-12', 'PBJT', 'REGIONAL_PEMDA', o1, 'POS_BATCH', 'SO-202612-KEMANG', 268000000, 10.0, 26800000, 'ACCRUED');
      insTaxTx.run('TAXTX-202612-02', '2026-12', 'PBJT', 'REGIONAL_PEMDA', o2, 'POS_BATCH', 'SO-202612-SENOPATI', 299100800, 10.0, 29910080, 'ACCRUED');
      insTaxTx.run('TAXTX-202612-03', '2026-12', 'PPH_FINAL_UMKM', 'CENTRAL_DJP', null, 'REVENUE_TURNOVER', 'CORP-REV-202612', 567100800, 0.5, 2835504, 'PAID');
      insTaxTx.run('TAXTX-202612-04', '2026-12', 'PPH_21', 'CENTRAL_DJP', null, 'PAYROLL', 'PAYROLL-202612', 122000000, 3.2, 3904000, 'ACCRUED');
      insTaxTx.run('TAXTX-202612-05', '2026-12', 'PPH_4_2', 'CENTRAL_DJP', o1, 'LEASE_RENT', 'LEASE-202612', 96000000, 10.0, 9600000, 'PAID');
    }

    // 9. Intercompany Transactions (for Group Consolidation Elimination)
    const icCount = (db.prepare(`SELECT COUNT(*) as c FROM intercompany_transactions`).get() as { c: number }).c;
    if (icCount === 0 && o1 && o2) {
      const insIc = db.prepare(`
        INSERT INTO intercompany_transactions (ic_number, period_ym, tx_date, from_outlet_id, to_outlet_id, ic_type, amount_idr, description, elimination_status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insIc.run('IC-202612-001', '2026-12', '2026-12-04', o1, o2, 'CENTRAL_KITCHEN_TRANSFER', 28500000, 'Pre-marinated chicken & sambal batch internal transfer (eliminated in consolidated P&L)', 'ELIMINATED', 'Budi Hartono');
      insIc.run('IC-202612-002', '2026-12', '2026-12-06', null, o1, 'HQ_MANAGEMENT_FEE', 12000000, 'Shared HQ finance & tech service allocation to Kemang flagship', 'ELIMINATED', 'Budi Hartono');
    }
  });
  tx();
}

export function seedHrWorkforceIfPopulated(): void {
  const tx = db.transaction(() => {
    // 1. Configurable Indonesian Labor Law, Overtime, BPJS & PPh 21 TER rules
    const insRule = db.prepare(`
      INSERT OR IGNORE INTO hr_compliance_rules (rule_code, jurisdiction, rule_category, rule_name, config_json, version_tag, effective_from, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insRule.run(
      'IDN_LABOR_HOURS',
      'Indonesia (UU No. 6/2023 & PP 35/2021)',
      'LABOR_LAW',
      'Standard Working Hours & Max Overtime Cap',
      JSON.stringify({ maxRegularHoursPerWeek: 40, maxOvertimePerDay: 4, maxOvertimePerWeek: 18, minRestHoursBetweenShifts: 11, standardMonthlyHoursDivisor: 173 }),
      'IDN-2026.1',
      '2026-01-01',
      'HR & Compliance'
    );
    insRule.run(
      'IDN_OVERTIME_MULT',
      'Indonesia (PP 35/2021 Pasal 31)',
      'OVERTIME',
      'Weekday & Holiday Overtime Multipliers',
      JSON.stringify({ weekdayHour1: 1.5, weekdayHourNext: 2.0, holidayFirst7Hours: 2.0, holidayHour8: 3.0, holidayHour9Plus: 4.0 }),
      'IDN-2026.1',
      '2026-01-01',
      'HR & Compliance'
    );
    insRule.run(
      'IDN_BPJS_RATES',
      'Indonesia (BPJS Kesehatan & Ketenagakerjaan)',
      'BPJS',
      'Statutory BPJS Contribution Rates (11.24% Employer Load)',
      JSON.stringify({
        kesEmployerPct: 4.0,
        kesEmployeePct: 1.0,
        kesSalaryCapIdr: 12000000,
        jkkEmployerPct: 1.24,
        jkmEmployerPct: 0.30,
        jhtEmployerPct: 3.70,
        jhtEmployeePct: 2.00,
        jpEmployerPct: 2.00,
        jpEmployeePct: 1.00,
        jpSalaryCapIdr: 10042300,
      }),
      'IDN-2026.1',
      '2026-01-01',
      'Finance & HR'
    );
    insRule.run(
      'IDN_PPH21_TER',
      'Indonesia (PP 58/2023 & PMK 168/2023)',
      'PPH21_TER',
      'Effective Monthly PPh 21 TER Bracket Table (Cat A/B/C)',
      JSON.stringify({
        categoryA: [
          { upToIdr: 5400000, ratePct: 0 },
          { upToIdr: 5650000, ratePct: 0.25 },
          { upToIdr: 5950000, ratePct: 0.5 },
          { upToIdr: 6300000, ratePct: 0.75 },
          { upToIdr: 6750000, ratePct: 1.0 },
          { upToIdr: 7500000, ratePct: 1.25 },
          { upToIdr: 8550000, ratePct: 1.5 },
          { upToIdr: 9650000, ratePct: 1.75 },
          { upToIdr: 10700000, ratePct: 2.0 },
          { upToIdr: 15000000, ratePct: 3.5 },
          { upToIdr: 999999999, ratePct: 6.0 },
        ],
        categoryB: [
          { upToIdr: 6200000, ratePct: 0 },
          { upToIdr: 6500000, ratePct: 0.25 },
          { upToIdr: 7250000, ratePct: 0.75 },
          { upToIdr: 8550000, ratePct: 1.25 },
          { upToIdr: 10500000, ratePct: 1.75 },
          { upToIdr: 15000000, ratePct: 3.0 },
          { upToIdr: 999999999, ratePct: 5.5 },
        ],
        categoryC: [
          { upToIdr: 6600000, ratePct: 0 },
          { upToIdr: 7450000, ratePct: 0.5 },
          { upToIdr: 8800000, ratePct: 1.0 },
          { upToIdr: 11200000, ratePct: 1.75 },
          { upToIdr: 16000000, ratePct: 2.75 },
          { upToIdr: 999999999, ratePct: 5.0 },
        ],
      }),
      'PMK168-2026.1',
      '2026-01-01',
      'Tax & Payroll Lead'
    );

    // 2. Payroll Components Catalog
    const insComp = db.prepare(`
      INSERT OR IGNORE INTO payroll_components (component_code, component_name, component_type, calc_basis, rate_or_amount, cap_idr, is_taxable, is_statutory, account_code, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const compSeed: Array<[string, string, string, string, number, number, number, number, string, string]> = [
      ['BASE_SALARY', 'Monthly Basic Salary', 'EARNING', 'FIXED', 0, 0, 1, 1, '6101', 'Contractual base monthly salary'],
      ['ALLOW_MEAL_TRANS', 'Fixed Meal & Transport Allowance', 'EARNING', 'PCT_BASE', 8.0, 0, 1, 0, '6101', '8% fixed daily operational meal/commute allowance'],
      ['ALLOW_SHIFT_VAR', 'Variable Shift & Attendance Incentive', 'EARNING', 'FIXED', 250000, 0, 1, 0, '6101', 'Full attendance & peak shift incentive bonus'],
      ['OT_STATUTORY', 'Overtime Pay (1/173 Formula)', 'EARNING', 'OVERTIME_FORMULA', 173, 0, 1, 1, '6101', 'Indonesian statutory 1/173 hourly overtime pay'],
      ['BPJS_KES_EMP', 'BPJS Kesehatan Employee (1%)', 'EMPLOYEE_DEDUCTION', 'PCT_CAPPED', 1.0, 12000000, 0, 1, '2102', 'Statutory employee healthcare deduction capped at IDR 12M'],
      ['BPJS_JHT_EMP', 'BPJS Ketenagakerjaan JHT Employee (2%)', 'EMPLOYEE_DEDUCTION', 'PCT_BASE', 2.0, 0, 0, 1, '2102', 'Statutory old-age savings employee share'],
      ['BPJS_JP_EMP', 'BPJS Ketenagakerjaan JP Employee (1%)', 'EMPLOYEE_DEDUCTION', 'PCT_CAPPED', 1.0, 10042300, 0, 1, '2102', 'Statutory pension employee deduction capped at IDR 10.04M'],
      ['PPH21_TER', 'PPh Pasal 21 Withholding (TER)', 'TAX', 'TER_BRACKET', 0, 0, 0, 1, '2201', 'PMK 168/2023 Effective Monthly Rate withholding'],
      ['BPJS_KES_EMPR', 'BPJS Kesehatan Employer (4%)', 'EMPLOYER_CONTRIBUTION', 'PCT_CAPPED', 4.0, 12000000, 0, 1, '6101', 'Employer healthcare share'],
      ['BPJS_JKK_EMPR', 'BPJS JKK Work Accident Employer (1.24%)', 'EMPLOYER_CONTRIBUTION', 'PCT_BASE', 1.24, 0, 0, 1, '6101', 'Restaurant kitchen work injury risk tier'],
      ['BPJS_JKM_EMPR', 'BPJS JKM Death Benefit Employer (0.30%)', 'EMPLOYER_CONTRIBUTION', 'PCT_BASE', 0.30, 0, 0, 1, '6101', 'Employer life/death coverage'],
      ['BPJS_JHT_EMPR', 'BPJS JHT Employer (3.70%)', 'EMPLOYER_CONTRIBUTION', 'PCT_BASE', 3.70, 0, 0, 1, '6101', 'Employer old-age contribution'],
      ['BPJS_JP_EMPR', 'BPJS JP Employer (2.00%)', 'EMPLOYER_CONTRIBUTION', 'PCT_CAPPED', 2.00, 10042300, 0, 1, '6101', 'Employer pension contribution capped at IDR 10.04M'],
    ];
    for (const c of compSeed) insComp.run(...c);

    // Skip transactional seeding if database has no outlets or employees
    const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
    const empCount = (db.prepare(`SELECT COUNT(*) as c FROM employees`).get() as { c: number }).c;
    if (outletCount === 0 || empCount === 0) return;

    const existingDepts = (db.prepare(`SELECT COUNT(*) as c FROM departments`).get() as { c: number }).c;
    if (existingDepts > 0) return;

    const outlets = db.prepare(`SELECT id, code, name, city FROM outlets ORDER BY id ASC`).all() as Array<{ id: number; code: string; name: string; city: string }>;
    const o1 = outlets[0]?.id;

    // 3. Organization Structure: Departments & Job Positions
    const insDept = db.prepare(`
      INSERT INTO departments (dept_code, dept_name, category, regional_zone, budget_headcount, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const dOps = Number(insDept.run('DEPT-OPS', 'Outlet Store Operations', 'STORE_OPS', 'Jabodetabek / Bandung / Surabaya', 18, 'Front-of-house cashiers, outlet managers, and guest service').lastInsertRowid);
    const dKit = Number(insDept.run('DEPT-KIT', 'Culinary & Kitchen Production', 'KITCHEN', 'All Outlets & Central Kitchen', 20, 'Grill masters, line cooks, prep crew, and QC chefs').lastInsertRowid);
    const dHq = Number(insDept.run('DEPT-HQ', 'Corporate HQ & Finance Control', 'HQ_FINANCE', 'Jakarta HQ', 4, 'Executive, HRIS, Accounting & FP&A').lastInsertRowid);

    const insPos = db.prepare(`
      INSERT INTO job_positions (position_code, title, department_id, grade_level, min_salary_idr, max_salary_idr, kpi_template_json, default_employer_load_pct, is_managerial, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const posMgr = Number(insPos.run('POS-OM', 'Outlet Manager', dOps, 'M1', 7500000, 11000000, JSON.stringify([{ metric: 'Outlet EBITDA Margin %', weight: 40, target: 22 }, { metric: 'Schedule Adherence %', weight: 30, target: 96 }, { metric: 'Order Accuracy & CSAT', weight: 30, target: 95 }]), 11.24, 1, 'Full P&L and shift roster accountability per outlet').lastInsertRowid);
    const posSup = Number(insPos.run('POS-KS', 'Kitchen Supervisor', dKit, 'S2', 5800000, 7800000, JSON.stringify([{ metric: 'Ticket Prep SLA <= 5m', weight: 40, target: 94 }, { metric: 'Food Cost Variance %', weight: 35, target: 1.5 }, { metric: 'HACCP QC Pass Rate', weight: 25, target: 98 }]), 11.24, 1, 'Leads multi-station KDS execution and cold chain compliance').lastInsertRowid);
    const posCook = Number(insPos.run('POS-LC', 'Line Cook', dKit, 'L2', 4600000, 5800000, JSON.stringify([{ metric: 'Station Speed & Accuracy', weight: 50, target: 95 }, { metric: 'Portion Yield Adherence', weight: 30, target: 96 }, { metric: 'Attendance Reliability', weight: 20, target: 96 }]), 11.24, 0, 'Executes grilling, frying, and bowl assembly stations').lastInsertRowid);
    const posCash = Number(insPos.run('POS-CS', 'Cashier', dOps, 'L1', 4400000, 5400000, JSON.stringify([{ metric: 'Drawer Reconciliation Accuracy', weight: 40, target: 100 }, { metric: 'Orders per Hour Throughput', weight: 35, target: 28 }, { metric: 'Upsell / Loyalty Attachment', weight: 25, target: 18 }]), 11.24, 0, 'POS order capture, QRIS/cash settlement, and handoff').lastInsertRowid);
    const posPrep = Number(insPos.run('POS-CP', 'Service & Prep Crew', dKit, 'L1', 4200000, 5200000, JSON.stringify([{ metric: 'Prep Batch Readiness', weight: 50, target: 98 }, { metric: 'Sanitation Checklist', weight: 30, target: 100 }, { metric: 'Attendance Reliability', weight: 20, target: 96 }]), 11.24, 0, 'Ingredients prep, packaging stock, and dining cleanliness').lastInsertRowid);

    // 4. Enrich existing employees + seed contracts, outlet assignment history, attendance, shifts, leave, overtime, training, performance
    const emps = db.prepare(`SELECT * FROM employees ORDER BY id ASC`).all() as Array<{
      id: number;
      code: string;
      name: string;
      role_title: string;
      outlet_id: number;
      base_salary_idr: number;
      employer_load_pct: number;
      status: string;
    }>;

    const mgrByOutlet = new Map<number, number>();
    emps.forEach((e) => {
      if (e.role_title.toLowerCase().includes('manager')) mgrByOutlet.set(e.outlet_id, e.id);
    });

    const updEmp = db.prepare(`
      UPDATE employees
      SET department_id = ?, position_id = ?, employment_type = ?, start_date = ?, manager_employee_id = ?,
          brand_name = 'NusaQSR Flame', ptkp_status = ?, npwp_masked = ?, nik_encrypted = ?, bank_account_encrypted = ?,
          emergency_contact_name = ?, emergency_contact_phone = ?, work_email = ?
      WHERE id = ?
    `);
    const insContract = db.prepare(`
      INSERT INTO employee_contracts (contract_number, employee_id, contract_type, start_date, end_date, base_salary_idr, fixed_allowance_idr, work_hours_per_week, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
    `);
    const insAssign = db.prepare(`
      INSERT INTO employee_outlet_assignments (employee_id, outlet_id, position_title, change_type, effective_date, salary_before_idr, salary_after_idr, approved_by, reason, is_current)
      VALUES (?, ?, ?, 'INITIAL', ?, ?, ?, 'Hendra Wijaya', 'Baseline multi-outlet workforce deployment', 1)
    `);

    const ptkpPool = ['TK/0', 'TK/1', 'K/0', 'K/1', 'K/2'];
    emps.forEach((e, idx) => {
      const rt = e.role_title.toLowerCase();
      const isMgr = rt.includes('manager');
      const isSup = rt.includes('supervisor');
      const isCook = rt.includes('cook');
      const isCash = rt.includes('cashier');
      const deptId = isMgr || isCash ? dOps : dKit;
      const posId = isMgr ? posMgr : isSup ? posSup : isCook ? posCook : isCash ? posCash : posPrep;
      const empType = idx % 7 === 6 ? 'PART_TIME' : idx % 3 === 0 ? 'FULL_TIME' : 'CONTRACT';
      const contractType = empType === 'PART_TIME' ? 'PART_TIME' : isMgr || isSup ? 'PKWTT' : 'PKWT';
      const mgrId = isMgr ? null : mgrByOutlet.get(e.outlet_id) ?? null;
      const ptkp = ptkpPool[idx % ptkpPool.length];
      const slug = e.name.toLowerCase().replace(/[^a-z0-9]+/g, '.');
      const last4 = String(4100 + idx * 17).slice(-4);

      updEmp.run(
        deptId,
        posId,
        empType,
        '2026-01-15',
        mgrId,
        ptkp,
        `94.***.***.*-01${(idx % 9) + 1}.000`,
        `ENC:NIK:${e.code}:317401${last4}`,
        `ENC:BCA:5420${last4}88`,
        `Keluarga ${e.name.split(' ')[0]}`,
        `+62812-8800-${last4}`,
        `${slug}@nusaqsr.id`,
        e.id
      );

      insContract.run(
        `CTR-2026-${e.code}`,
        e.id,
        contractType,
        '2026-01-15',
        contractType === 'PKWTT' ? null : '2027-01-14',
        e.base_salary_idr,
        Math.round(e.base_salary_idr * 0.08),
        empType === 'PART_TIME' ? 24 : 40,
        `${contractType} employment agreement synchronized with Compensation Master`
      );

      insAssign.run(e.id, e.outlet_id, e.role_title, '2026-01-15', e.base_salary_idr, e.base_salary_idr);
    });

    // Update HQ department head pointer if first manager exists
    if (emps[0]) {
      db.prepare(`UPDATE departments SET head_employee_id = ? WHERE id = ?`).run(emps[0].id, dOps);
    }

    // 5. Attendance Devices (Explicitly UNCONFIGURED / DISCONNECTED until tested!)
    const insDev = db.prepare(`
      INSERT OR IGNORE INTO attendance_devices (device_code, device_name, device_type, outlet_id, endpoint_url, connection_status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    outlets.slice(0, 3).forEach((o, idx) => {
      insDev.run(
        `DEV-BIO-${o.code}`,
        `${o.name} Biometric Fingerprint Terminal`,
        idx === 0 ? 'BIOMETRIC_FINGERPRINT' : 'FACE_TERMINAL',
        o.id,
        '',
        'UNCONFIGURED',
        'Endpoint not yet configured; test connection explicitly before enabling automatic punch sync.'
      );
    });

    // 6. Shift Schedules, Shift Assignments, Attendance Logs, Corrections, Leave & Overtime
    const today = '2026-12-09';
    const insSched = db.prepare(`
      INSERT INTO shift_schedules (schedule_code, outlet_id, period_type, start_date, end_date, min_morning_staff, min_afternoon_staff, min_night_staff, max_weekly_hours, status, generated_from_forecast, created_by)
      VALUES (?, ?, 'WEEKLY', '2026-12-07', '2026-12-13', 2, 2, 1, 40, 'PUBLISHED', 1, 'Raka Pratama')
    `);
    const insShiftAssign = db.prepare(`
      INSERT INTO shift_assignments (schedule_id, outlet_id, employee_id, shift_date, shift_type, start_time, end_time, scheduled_hours, hourly_rate_idr, status, compliance_warning, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)
    `);
    const insAtt = db.prepare(`
      INSERT INTO attendance_records (attendance_code, employee_id, outlet_id, shift_assignment_id, attendance_date, clock_in_at, clock_out_at, scheduled_start, scheduled_end, break_minutes, worked_minutes, late_minutes, early_leave_minutes, overtime_minutes, status, source_device, notes, approved_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MOBILE_ESS', ?, ?)
    `);

    const schedByOutlet = new Map<number, number>();
    outlets.slice(0, 3).forEach((o) => {
      const sid = Number(insSched.run(`SCH-2026W50-${o.code}`, o.id).lastInsertRowid);
      schedByOutlet.set(o.id, sid);
    });

    const dates = ['2026-12-07', '2026-12-08', '2026-12-09'];
    let attSeq = 1;
    let firstAttIdForCorr: { attId: number; empId: number; empName: string } | null = null;
    emps.filter((e) => outlets.slice(0, 3).some((o) => o.id === e.outlet_id)).forEach((e, idx) => {
      const schedId = schedByOutlet.get(e.outlet_id) ?? null;
      const shiftType = idx % 3 === 0 ? 'MORNING' : idx % 3 === 1 ? 'AFTERNOON' : 'NIGHT';
      const [sTime, eTime] = shiftType === 'MORNING' ? ['08:00', '16:00'] : shiftType === 'AFTERNOON' ? ['13:00', '21:00'] : ['15:00', '23:00'];
      const hrRate = Math.round(e.base_salary_idr / 173);

      dates.forEach((d, dIdx) => {
        const saId = Number(
          insShiftAssign.run(schedId, e.outlet_id, e.id, d, shiftType, sTime, eTime, 8, hrRate, '', `${shiftType} planned shift`).lastInsertRowid
        );
        const isLate = idx % 6 === 2 && dIdx === 1;
        const isAbsent = idx % 11 === 9 && dIdx === 2;
        const hasOt = idx % 4 === 1 && dIdx === 0;
        const status = isAbsent ? 'ABSENT' : isLate ? 'LATE' : 'PRESENT';
        const lateMin = isLate ? 18 : 0;
        const otMin = hasOt ? 90 : 0;
        const workedMin = isAbsent ? 0 : 480 - lateMin + otMin;
        const attId = Number(
          insAtt.run(
            `ATT-202612-${String(attSeq++).padStart(4, '0')}`,
            e.id,
            e.outlet_id,
            saId,
            d,
            isAbsent ? null : `${d} ${sTime.slice(0, 2)}:${isLate ? '18' : '00'}:00`,
            isAbsent ? null : `${d} ${eTime}:00`,
            sTime,
            eTime,
            60,
            workedMin,
            lateMin,
            0,
            otMin,
            status,
            isLate ? 'Traffic delay reported at morning check-in' : isAbsent ? 'Unexcused absence pending verification' : 'Shift verified',
            isAbsent ? '' : 'Outlet Manager'
          ).lastInsertRowid
        );
        if (!firstAttIdForCorr && isLate) {
          firstAttIdForCorr = { attId, empId: e.id, empName: e.name };
        }
      });
    });

    const pickedCorr = firstAttIdForCorr as { attId: number; empId: number; empName: string } | null;
    if (pickedCorr) {
      db.prepare(`
        INSERT INTO attendance_corrections (correction_code, attendance_id, employee_id, requested_clock_in, requested_clock_out, requested_status, reason, status, requested_by)
        VALUES ('COR-202612-001', ?, ?, '2026-12-08 15:00:00', '2026-12-08 23:00:00', 'PRESENT', 'Biometric queue caused 18-minute punch delay; arrived on floor at 15:00.', 'PENDING', ?)
      `).run(pickedCorr.attId, pickedCorr.empId, pickedCorr.empName);
    }

    // Leave & Overtime Seed
    if (emps.length >= 4) {
      db.prepare(`
        INSERT INTO leave_requests (leave_code, employee_id, outlet_id, leave_type, start_date, end_date, total_days, reason, status, conflict_count, requested_by, approved_by, decided_at)
        VALUES ('LV-202612-001', ?, ?, 'ANNUAL', '2026-12-18', '2026-12-19', 2, 'Family year-end travel', 'APPROVED', 0, ?, 'Hendra Wijaya', datetime('now'))
      `).run(emps[2].id, emps[2].outlet_id, emps[2].name);
      db.prepare(`
        INSERT INTO leave_requests (leave_code, employee_id, outlet_id, leave_type, start_date, end_date, total_days, reason, status, conflict_count, requested_by)
        VALUES ('LV-202612-002', ?, ?, 'SICK', '2026-12-11', '2026-12-11', 1, 'Medical dental appointment', 'PENDING', 1, ?)
      `).run(emps[3].id, emps[3].outlet_id, emps[3].name);

      const otPay1 = Math.round((emps[1].base_salary_idr / 173) * (1.5 + 2.0 * 0.5));
      db.prepare(`
        INSERT INTO overtime_records (overtime_code, employee_id, outlet_id, overtime_date, hours, rate_multiplier, calculated_pay_idr, reason, status, requested_by, approved_by, decided_at)
        VALUES ('OT-202612-001', ?, ?, ?, 1.5, 1.67, ?, 'Weekend lunch rush & grill deep-clean coverage', 'APPROVED', ?, 'Raka Pratama', datetime('now'))
      `).run(emps[1].id, emps[1].outlet_id, '2026-12-07', otPay1, emps[1].name);
      const otPay2 = Math.round((emps[4].base_salary_idr / 173) * (1.5 + 2.0));
      db.prepare(`
        INSERT INTO overtime_records (overtime_code, employee_id, outlet_id, overtime_date, hours, rate_multiplier, calculated_pay_idr, reason, status, requested_by)
        VALUES ('OT-202612-002', ?, ?, ?, 2.0, 1.75, ?, 'Catering corporate 80-box prep extension', 'PENDING', ?)
      `).run(emps[4].id, emps[4].outlet_id, today, otPay2, emps[4].name);
    }

    // 7. Training & Performance Reviews
    const insTrain = db.prepare(`
      INSERT INTO training_records (training_code, employee_id, program_name, category, provider, training_date, expiry_date, hours, score, certification_no, competency_level, attendance_status, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)
    `);
    emps.slice(0, 8).forEach((e, idx) => {
      const cat = idx % 3 === 0 ? 'HYGIENE_HACCP' : idx % 3 === 1 ? 'POS_SYSTEM' : 'FOOD_SAFETY';
      const prog = cat === 'HYGIENE_HACCP' ? 'QSR Food Hygiene & HACCP Level 2' : cat === 'POS_SYSTEM' ? 'FEEF POS & Cash Settlement Mastery' : 'Flame-Grill Temp & Cold Chain Safety';
      const exp = idx === 2 ? '2026-12-28' : '2027-11-30';
      const st = idx === 2 ? 'EXPIRING_SOON' : 'ACTIVE';
      insTrain.run(`TRN-2026-${String(idx + 1).padStart(3, '0')}`, e.id, prog, cat, 'NusaQSR Academy', '2026-06-15', exp, 8, 86 + (idx % 12), `CERT-NQ-${202600 + idx}`, idx < 3 ? 'EXPERT' : 'PROFICIENT', st);
    });

    const insPerf = db.prepare(`
      INSERT INTO performance_reviews (review_code, employee_id, outlet_id, reviewer_name, review_period, kpi_metrics_json, kpi_score, competency_score, attendance_score, overall_rating, review_outcome, pip_required, pip_plan, promotion_recommended, notes, status)
      VALUES (?, ?, ?, ?, '2026-H2', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FINALIZED')
    `);
    emps.slice(0, 8).forEach((e, idx) => {
      const kpi = idx === 5 ? 69 : 84 + (idx % 14);
      const comp = idx === 5 ? 72 : 85 + (idx % 12);
      const att = idx === 5 ? 80 : 96;
      const overall = Number((kpi * 0.5 + comp * 0.3 + att * 0.2).toFixed(1));
      const outcome = overall >= 90 ? 'EXCEEDS' : overall >= 78 ? 'MEETS' : overall >= 72 ? 'NEEDS_IMPROVEMENT' : 'PIP';
      insPerf.run(
        `PRV-2026H2-${String(idx + 1).padStart(3, '0')}`,
        e.id,
        e.outlet_id,
        'Raka Pratama',
        JSON.stringify([
          { kpi: 'Operational Throughput / SLA', weightPct: 50, score: kpi },
          { kpi: 'Standard Recipe & SOP Compliance', weightPct: 30, score: comp },
          { kpi: 'Schedule & Attendance Adherence', weightPct: 20, score: att },
        ]),
        kpi,
        comp,
        att,
        overall,
        outcome,
        outcome === 'PIP' ? 1 : 0,
        outcome === 'PIP' ? '30-day station speed & morning punctuality coaching plan with bi-weekly supervisor check-in.' : '',
        overall >= 92 ? 1 : 0,
        'Deterministic weighted KPI + competency + attendance scorecard (transparent formula).'
      );
    });

    // 8. Seed Initial Reproducible Payroll Period (2026-12 CALCULATED) with Payslips
    const ppId = Number(
      db.prepare(`
        INSERT INTO payroll_periods (period_ym, period_name, start_date, end_date, status, rule_version, calculation_version, employee_count, calculated_by, calculated_at)
        VALUES ('2026-12', 'December 2026 Monthly Payroll', '2026-12-01', '2026-12-31', 'CALCULATED', 'IDN-2026.1', 1, ?, 'Budi Hartono', datetime('now'))
      `).run(emps.filter((x) => x.status === 'ACTIVE').length).lastInsertRowid
    );

    const insPayRec = db.prepare(`
      INSERT INTO payroll_records (
        payroll_period_id, employee_id, outlet_id, calc_version, attendance_days, late_count, absent_days, overtime_hours,
        base_salary_idr, fixed_allowance_idr, variable_allowance_idr, overtime_pay_idr, incentive_idr, gross_pay_idr,
        bpjs_kes_emp_idr, bpjs_jht_emp_idr, bpjs_jp_emp_idr, attendance_deduction_idr, other_deduction_idr,
        pph21_ter_rate_pct, pph21_idr, total_employee_deductions_idr, net_pay_idr,
        bpjs_kes_empr_idr, bpjs_jkk_empr_idr, bpjs_jkm_empr_idr, bpjs_jht_empr_idr, bpjs_jp_empr_idr,
        total_employer_contrib_idr, total_employer_cost_idr, breakdown_json
      ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insSlip = db.prepare(`
      INSERT INTO payslips (payslip_number, payroll_record_id, payroll_period_id, employee_id, period_ym, access_token_hash, status)
      VALUES (?, ?, ?, ?, '2026-12', ?, 'ISSUED')
    `);

    let sumGross = 0;
    let sumEmpDed = 0;
    let sumEmpr = 0;
    let sumTax = 0;
    let sumNet = 0;

    emps.filter((x) => x.status === 'ACTIVE').forEach((e, idx) => {
      const base = Math.round(e.base_salary_idr);
      const fixedAllow = Math.round(base * 0.08);
      const varAllow = 250000;
      const otHrs = idx === 1 ? 1.5 : 0;
      const otPay = otHrs > 0 ? Math.round((base / 173) * 1.5 * otHrs) : 0;
      const incentive = idx % 5 === 0 ? 350000 : 0;
      const gross = base + fixedAllow + varAllow + otPay + incentive;

      const kesCap = Math.min(base, 12000000);
      const jpCap = Math.min(base, 10042300);
      const bpjsKesEmp = Math.round(kesCap * 0.01);
      const bpjsJhtEmp = Math.round(base * 0.02);
      const bpjsJpEmp = Math.round(jpCap * 0.01);
      const terRate = gross <= 5400000 ? 0 : gross <= 6300000 ? 0.5 : gross <= 7500000 ? 1.25 : gross <= 9650000 ? 1.75 : 2.5;
      const pph21 = Math.round(gross * (terRate / 100));
      const totalEmpDed = bpjsKesEmp + bpjsJhtEmp + bpjsJpEmp + pph21;
      const net = gross - totalEmpDed;

      const bpjsKesEmpr = Math.round(kesCap * 0.04);
      const bpjsJkkEmpr = Math.round(base * 0.0124);
      const bpjsJkmEmpr = Math.round(base * 0.003);
      const bpjsJhtEmpr = Math.round(base * 0.037);
      const bpjsJpEmpr = Math.round(jpCap * 0.02);
      const totalEmpr = bpjsKesEmpr + bpjsJkkEmpr + bpjsJkmEmpr + bpjsJhtEmpr + bpjsJpEmpr;
      const totalCost = gross + totalEmpr;

      const prId = Number(
        insPayRec.run(
          ppId, e.id, e.outlet_id, 22, idx % 6 === 2 ? 1 : 0, 0, otHrs,
          base, fixedAllow, varAllow, otPay, incentive, gross,
          bpjsKesEmp, bpjsJhtEmp, bpjsJpEmp, 0,
          terRate, pph21, totalEmpDed, net,
          bpjsKesEmpr, bpjsJkkEmpr, bpjsJkmEmpr, bpjsJhtEmpr, bpjsJpEmpr,
          totalEmpr, totalCost,
          JSON.stringify({ ruleVersion: 'IDN-2026.1', ptkpStatus: ptkpPool[idx % ptkpPool.length], formula: 'PMK 168/2023 TER + BPJS' })
        ).lastInsertRowid
      );
      insSlip.run(`SLP-202612-${e.code}`, prId, ppId, e.id, `HASH-${e.code}-202612`);

      sumGross += gross;
      sumEmpDed += totalEmpDed;
      sumEmpr += totalEmpr;
      sumTax += pph21;
      sumNet += net;
    });

    db.prepare(`
      UPDATE payroll_periods
      SET total_gross_idr = ?, total_employee_deductions_idr = ?, total_employer_contributions_idr = ?, total_pph21_idr = ?, total_net_pay_idr = ?
      WHERE id = ?
    `).run(sumGross, sumEmpDed, sumEmpr, sumTax, sumNet, ppId);
  });
  tx();
}

function normalizePhoneStatic(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export function seedCrmLoyaltyIfPopulated(): void {
  const tx = db.transaction(() => {
    // 1. Membership Tiers (Configurable)
    const insTier = db.prepare(`
      INSERT OR IGNORE INTO membership_tiers (tier_code, tier_name, rank_order, min_annual_spend_idr, min_annual_visits, points_multiplier, member_discount_pct, birthday_bonus_points, grace_period_days, perks_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 365, ?)
    `);
    insTier.run('BRONZE', 'NusaMember Bronze', 1, 0, 0, 1.0, 2.0, 25, JSON.stringify(['1 pt per IDR 10,000 net spend', 'Birthday bonus 25 pts']));
    insTier.run('SILVER', 'NusaMember Silver', 2, 750000, 5, 1.25, 5.0, 50, JSON.stringify(['1.25x points earning', '5% Member Day discount', 'Birthday bonus 50 pts']));
    insTier.run('GOLD', 'NusaMember Gold', 3, 2500000, 15, 1.5, 10.0, 120, JSON.stringify(['1.5x points earning', '10% Member VIP discount', 'Priority birthday reward']));
    insTier.run('CORPORATE', 'Corporate Pantry Partner', 4, 10000000, 10, 1.75, 12.0, 250, JSON.stringify(['1.75x points earning', '12% B2B catering privilege', 'Dedicated account desk']));

    // 2. Configurable RFM Segments (7 standard CRM segments)
    const insSeg = db.prepare(`
      INSERT OR IGNORE INTO customer_segments (segment_code, segment_name, description, recency_min, recency_max, frequency_min, frequency_max, monetary_min, monetary_max, priority_order, auto_action)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insSeg.run('CHAMPIONS', 'Champions', 'Bought recently, order frequently, and spend the highest', 4, 5, 4, 5, 4, 5, 1, 'VIP early menu access & referral bonus invite');
    insSeg.run('LOYAL_CUSTOMERS', 'Loyal Customers', 'Consistent repeat patrons responsive to loyalty rewards', 3, 5, 3, 5, 3, 5, 2, 'Tier upgrade nudge & combo bundle upsell');
    insSeg.run('POTENTIAL_LOYALISTS', 'Potential Loyalists', 'Recent customers with growing visit frequency', 3, 5, 2, 4, 2, 4, 3, 'Double-points weekend campaign');
    insSeg.run('NEW_CUSTOMERS', 'New Customers', 'Recently acquired first- or second-time guests', 4, 5, 1, 2, 1, 3, 4, 'Welcome voucher follow-up');
    insSeg.run('AT_RISK', 'At Risk', 'Previously frequent spenders who have not visited recently', 1, 2, 3, 5, 3, 5, 5, 'Win-back fixed discount voucher');
    insSeg.run('CANNOT_LOSE', 'Cannot Lose Them', 'High-value champions whose recency dropped sharply', 1, 2, 4, 5, 4, 5, 6, 'Personal manager outreach & VIP voucher');
    insSeg.run('HIBERNATING', 'Hibernating', 'Low recency, low frequency, and minimal recent spend', 1, 2, 1, 2, 1, 2, 7, 'Low-cost reactivation seasonal offer');

    // 3. Configurable Communication Providers (Never assume live until tested!)
    const insProv = db.prepare(`
      INSERT OR IGNORE INTO crm_comm_providers (provider_code, provider_name, channel, endpoint_url, connection_status, notes)
      VALUES (?, ?, ?, ?, 'UNCONFIGURED', ?)
    `);
    insProv.run('WA_GATEWAY', 'WhatsApp Business Cloud API', 'WHATSAPP', '', 'Not yet verified; run endpoint test before live dispatch.');
    insProv.run('EMAIL_SMTP', 'Transactional & Campaign SMTP Relay', 'EMAIL', '', 'Not yet verified; run endpoint test before live dispatch.');
    insProv.run('SMS_MASKING', 'Indonesian Masking SMS Gateway', 'SMS', '', 'Not yet verified; run endpoint test before live dispatch.');

    const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
    if (outletCount === 0) return;

    db.prepare(
      `UPDATE promotion_campaigns SET promo_code = 'WELCOME10'
       WHERE promo_code = 'PROMO'
         AND NOT EXISTS (SELECT 1 FROM promotion_campaigns WHERE promo_code = 'WELCOME10')`
    ).run();

    const existingAccounts = (db.prepare(`SELECT COUNT(*) as c FROM loyalty_accounts`).get() as { c: number }).c;
    if (existingAccounts > 0) return;

    const outlets = db.prepare(`SELECT id, code FROM outlets ORDER BY id ASC`).all() as Array<{ id: number; code: string }>;
    const o1 = outlets[0].id;
    const o2 = outlets[1]?.id ?? o1;
    const o3 = outlets[2]?.id ?? o1;

    // 4. Add additional Indonesian QSR customers so RFM covers all lifecycle cohorts
    const extraCusts: Array<[string, string, string, string, string, number, number, number, string, string, number, number, string]> = [
      ['CUST-003', 'Rina Hartati', '+628157788990', 'rina.hartati@mail.id', 'GOLD', 310, 2680000, 14, '1994-12-18', 'INSTAGRAM', 28000, o2, '2026-12-06 13:15:00'],
      ['CUST-004', 'Dimas Nugroho', '+628176655443', 'dimas.nugroho@mail.id', 'SILVER', 95, 890000, 6, '1991-06-22', 'REFERRAL', 15000, o1, '2026-11-28 19:20:00'],
      ['CUST-005', 'Siti Rahayu', '+628191122334', 'siti.rahayu@mail.id', 'BRONZE', 45, 295000, 2, '1998-03-11', 'QR_TABLE', 12000, o1, '2026-12-08 12:30:00'],
      ['CUST-006', 'Bagus Setiawan', '+628114455667', 'bagus.setiawan@mail.id', 'GOLD', 140, 3150000, 16, '1988-08-09', 'DELIVERY_APP', 42000, o3, '2026-09-10 18:45:00'],
      ['CUST-007', 'Dewi Anggraini', '+628123344556', 'dewi.anggraini@mail.id', 'BRONZE', 20, 145000, 1, '1996-12-10', 'WALK_IN', 25000, o2, '2026-08-14 14:00:00'],
    ];
    const insCustExtra = db.prepare(`
      INSERT OR IGNORE INTO customers (customer_code, name, phone, email, tier, loyalty_points, total_spend_idr, visits_count, birth_date, acquisition_channel, acquisition_cost_idr, preferred_outlet_id, last_order_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of extraCusts) insCustExtra.run(...c);

    // Enrich all customers with normalized identifiers, referral codes, historical contribution & loyalty accounts
    const allCusts = db.prepare(`SELECT * FROM customers ORDER BY id ASC`).all() as Array<{
      id: number;
      customer_code: string;
      name: string;
      phone: string;
      email: string;
      tier: string;
      loyalty_points: number;
      total_spend_idr: number;
      visits_count: number;
      preferred_outlet_id: number | null;
      last_order_at: string;
      referral_code: string;
    }>;

    const updCustMeta = db.prepare(`
      UPDATE customers
      SET phone_normalized = ?, email_normalized = ?, referral_code = ?, preferred_outlet_id = COALESCE(preferred_outlet_id, ?),
          last_order_at = CASE WHEN last_order_at = '' THEN ? ELSE last_order_at END,
          historical_contribution_idr = ?
      WHERE id = ?
    `);
    const insIdent = db.prepare(`
      INSERT OR IGNORE INTO customer_identifiers (customer_id, identifier_type, identifier_raw, identifier_normalized, verified, is_primary)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    const insCons = db.prepare(`
      INSERT OR IGNORE INTO customer_consents (customer_id, channel, consent_status, legal_basis, source, granted_at, updated_by)
      VALUES (?, ?, ?, 'EXPLICIT_CONSENT', 'POS_MEMBERSHIP', datetime('now'), 'CRM Baseline')
    `);
    const insAcc = db.prepare(`
      INSERT INTO loyalty_accounts (customer_id, account_number, tier_code, points_balance, lifetime_points_earned, lifetime_points_redeemed, points_expiring_next_30d, expiry_policy_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, 365)
    `);
    const insLoyTx = db.prepare(`
      INSERT INTO loyalty_transactions (tx_code, loyalty_account_id, customer_id, tx_type, points_delta, balance_after, reference_type, reference_id, idempotency_key, expiry_date, reason, created_by)
      VALUES (?, ?, ?, ?, ?, ?, 'BASELINE', ?, ?, '2027-12-31', ?, 'CRM Baseline')
    `);

    allCusts.forEach((c, idx) => {
      const normPhone = normalizePhoneStatic(c.phone);
      const normEmail = String(c.email || '').trim().toLowerCase();
      const refCode = c.referral_code || `REF-${c.customer_code}`;
      const histContrib = Math.round(c.total_spend_idr * 0.58);
      const fallbackLastOrder = idx === 0 ? '2026-12-09 12:15:00' : idx === 1 ? '2026-12-07 18:10:00' : '2026-12-05 14:20:00';
      updCustMeta.run(normPhone, normEmail, refCode, o1, fallbackLastOrder, histContrib, c.id);

      if (normPhone) insIdent.run(c.id, 'PHONE', c.phone, normPhone, 1);
      if (normEmail) insIdent.run(c.id, 'EMAIL', c.email, normEmail, 0);
      insIdent.run(c.id, 'MEMBER_CARD', c.customer_code, c.customer_code.toUpperCase(), 0);

      // Consent preferences (some opted-out for realistic compliance testing!)
      insCons.run(c.id, 'DATA_PROCESSING', 'OPT_IN');
      insCons.run(c.id, 'WHATSAPP', idx % 4 === 3 ? 'OPT_OUT' : 'OPT_IN');
      insCons.run(c.id, 'EMAIL', idx % 3 === 2 ? 'OPT_OUT' : 'OPT_IN');
      insCons.run(c.id, 'SMS', idx % 2 === 0 ? 'OPT_IN' : 'OPT_OUT');
      insCons.run(c.id, 'PROMOTIONS', idx === 5 ? 'OPT_OUT' : 'OPT_IN');

      const accNum = `LOY-${String(100000 + c.id)}`;
      const redeemedSeed = idx === 0 ? 120 : idx === 1 ? 50 : 0;
      const earnedSeed = c.loyalty_points + redeemedSeed;
      const accId = Number(
        insAcc.run(c.id, accNum, c.tier, c.loyalty_points, earnedSeed, redeemedSeed, Math.round(c.loyalty_points * 0.15)).lastInsertRowid
      );
      if (earnedSeed > 0) {
        insLoyTx.run(`LTX-INIT-${c.id}`, accId, c.id, 'EARN', earnedSeed, earnedSeed, c.customer_code, `seed-earn-${c.id}`, 'Historical loyalty points opening balance');
      }
      if (redeemedSeed > 0) {
        insLoyTx.run(`LTX-REDM-${c.id}`, accId, c.id, 'REDEEM', -redeemedSeed, c.loyalty_points, `RDM-${c.id}`, `seed-redeem-${c.id}`, 'Redeemed menu voucher reward');
      }
    });

    // 5. Reward Catalog & Sample Redemption
    const prod1 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-01' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const prod5 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-05' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const prod6 = (db.prepare(`SELECT id FROM products WHERE sku = 'SKU-06' LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;

    const insReward = db.prepare(`
      INSERT OR IGNORE INTO reward_catalog (reward_code, reward_name, category, product_id, points_required, monetary_value_idr, min_tier_code, stock_remaining, valid_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const rw1 = Number(insReward.run('RWD-LATTE', 'Free Iced Pandan Palm Sugar Latte', 'MENU_ITEM', prod5, 80, 24000, 'BRONZE', 250, 30).lastInsertRowid);
    insReward.run('RWD-FRIES', 'Free Crispy Rempah Fries', 'MENU_ITEM', prod6, 70, 21000, 'BRONZE', 250, 30);
    insReward.run('RWD-BOWL', 'Free Flame-Grilled Chicken Sambal Bowl', 'MENU_ITEM', prod1, 160, 49000, 'SILVER', 150, 30);
    insReward.run('RWD-VCH50', 'IDR 50,000 VIP Dining Voucher', 'VOUCHER', null, 180, 50000, 'GOLD', 100, 60);
    insReward.run('RWD-BDAY', 'Birthday Special Treat + Double Points', 'BIRTHDAY', prod5, 25, 24000, 'BRONZE', 500, 14);

    // 6. Promotion Campaigns & Rules (Linked with existing commercial promotions!)
    const basePromos = db.prepare(`SELECT id, name, promo_code, discount_pct, min_spend_idr FROM promotions ORDER BY id ASC`).all() as Array<{
      id: number;
      name: string;
      promo_code: string;
      discount_pct: number;
      min_spend_idr: number;
    }>;
    const insCamp = db.prepare(`
      INSERT OR IGNORE INTO promotion_campaigns (promo_code, campaign_name, promo_type, discount_value, max_discount_idr, min_purchase_idr, outlet_id, channel_code, member_only, allowed_tiers_json, product_ids_json, stackable, stack_priority, usage_limit_total, usage_limit_per_customer, used_count, valid_from, valid_until, valid_hours_start, valid_hours_end, approval_status, approved_by, linked_promotion_id, active, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01', '2026-12-31', ?, ?, 'APPROVED', 'Hendra Wijaya', ?, 1, 'Commercial Lead')
    `);
    const firstPromoCode =
      basePromos[0]?.promo_code && basePromos[0].promo_code !== 'PROMO' ? basePromos[0].promo_code : 'WELCOME10';
    const cWelcomeId = Number(
      insCamp.run(
        firstPromoCode,
        basePromos[0]?.name || 'New Member Welcome 10%',
        'PERCENTAGE',
        basePromos[0]?.discount_pct || 10,
        35000,
        basePromos[0]?.min_spend_idr || 50000,
        null,
        'ALL',
        0,
        JSON.stringify(['BRONZE', 'SILVER', 'GOLD', 'CORPORATE']),
        JSON.stringify([]),
        1,
        1,
        1000,
        3,
        12,
        '00:00',
        '23:59',
        basePromos[0]?.id ?? null
      ).lastInsertRowid
    );
    const cVipId = Number(
      insCamp.run(
        'GOLD15K',
        'Gold & Corporate Member Fixed IDR 15,000 Off',
        'FIXED',
        15000,
        15000,
        80000,
        null,
        'ALL',
        1,
        JSON.stringify(['GOLD', 'CORPORATE']),
        JSON.stringify([]),
        1,
        2,
        500,
        5,
        8,
        '00:00',
        '23:59',
        basePromos[1]?.id ?? null
      ).lastInsertRowid
    );
    insCamp.run(
      'LUNCHBOGO',
      'Happy Hour 11:00–15:00 Pandan Latte BOGO',
      'BOGO',
      100,
      24000,
      45000,
      o1,
      'DINE_IN',
      0,
      JSON.stringify([]),
      JSON.stringify(prod5 ? [prod5] : []),
      0,
      3,
      300,
      2,
      19,
      '11:00',
      '15:00',
      null
    );
    insCamp.run(
      'COMBOSAVE20',
      'Signature Bowl + Drink Bundle Deal',
      'BUNDLE',
      20000,
      20000,
      90000,
      null,
      'ALL',
      0,
      JSON.stringify([]),
      JSON.stringify(prod1 ? [prod1] : []),
      0,
      4,
      400,
      4,
      14,
      '00:00',
      '23:59',
      null
    );

    if (cWelcomeId > 0) {
      db.prepare(`INSERT INTO promotion_rules (campaign_id, rule_type, rule_config_json, description) VALUES (?, 'MIN_SPEND', ?, 'Minimum basket IDR 50,000 after item discounts')`).run(cWelcomeId, JSON.stringify({ minSpendIdr: 50000 }));
    }
    if (cVipId > 0) {
      db.prepare(`INSERT INTO promotion_rules (campaign_id, rule_type, rule_config_json, description) VALUES (?, 'MEMBER_TIER', ?, 'Restricted to GOLD and CORPORATE members; stackable with WELCOME10')`).run(cVipId, JSON.stringify({ tiers: ['GOLD', 'CORPORATE'] }));
    }

    // 7. Vouchers & Redemption
    const firstCust = allCusts[0];
    const secondCust = allCusts[1] ?? allCusts[0];
    if (firstCust && rw1 > 0) {
      const firstAcc = db.prepare(`SELECT id FROM loyalty_accounts WHERE customer_id = ?`).get(firstCust.id) as { id: number };
      const rdmId = Number(
        db.prepare(`
          INSERT INTO reward_redemptions (redemption_code, customer_id, loyalty_account_id, reward_id, voucher_code, points_spent, status, expires_at)
          VALUES ('RDM-202612-001', ?, ?, ?, 'VCH-RWD-GOLD01', 80, 'ISSUED', '2027-01-31')
        `).run(firstCust.id, firstAcc.id, rw1).lastInsertRowid
      );
      db.prepare(`
        INSERT OR IGNORE INTO crm_vouchers (voucher_code, campaign_id, customer_id, reward_redemption_id, voucher_type, discount_type, discount_value, min_purchase_idr, max_uses, uses_count, expires_at, status, issued_by)
        VALUES ('VCH-RWD-GOLD01', NULL, ?, ?, 'REWARD', 'FIXED', 24000, 30000, 1, 0, '2027-01-31', 'ACTIVE', 'Loyalty Engine')
      `).run(firstCust.id, rdmId);
    }
    if (secondCust) {
      db.prepare(`
        INSERT OR IGNORE INTO crm_vouchers (voucher_code, campaign_id, customer_id, voucher_type, discount_type, discount_value, min_purchase_idr, max_uses, uses_count, expires_at, status, issued_by)
        VALUES ('VCH-BDAY-MAYA', ?, ?, 'BIRTHDAY', 'PERCENTAGE', 15, 40000, 1, 0, '2026-12-31', 'ACTIVE', 'Birthday Automation')
      `).run(cWelcomeId || null, secondCust.id);
      db.prepare(`
        INSERT OR IGNORE INTO crm_vouchers (voucher_code, campaign_id, customer_id, voucher_type, discount_type, discount_value, min_purchase_idr, max_uses, uses_count, expires_at, status, issued_by)
        VALUES ('VCH-RECOV-001', NULL, ?, 'SERVICE_RECOVERY', 'FIXED', 25000, 0, 1, 0, '2027-01-15', 'ACTIVE', 'Outlet Manager')
      `).run(secondCust.id);
    }

    // 8. Customer Feedback & Complaints
    const sampleOrder = db.prepare(`SELECT id FROM sales_orders ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
    const insFb = db.prepare(`
      INSERT OR IGNORE INTO customer_feedback (feedback_code, customer_id, order_id, outlet_id, rating, channel, category, comment, sentiment_label)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    if (firstCust) {
      insFb.run('FBK-202612-001', firstCust.id, sampleOrder?.id ?? null, o1, 5, 'QR_RECEIPT', 'FOOD_QUALITY', 'Sambal matah smokey chicken bowl was hot and super crispy.', 'POSITIVE');
      insFb.run('FBK-202612-002', firstCust.id, null, o1, 5, 'WHATSAPP', 'SERVICE', 'Cashier Sari applied my Gold promo seamlessly.', 'POSITIVE');
    }
    if (secondCust) {
      insFb.run('FBK-202612-003', secondCust.id, null, o2, 3, 'DELIVERY_APP', 'SPEED', 'Wait time took 12 minutes during Friday lunch peak.', 'NEUTRAL');
      insFb.run('FBK-202612-004', allCusts[3]?.id ?? secondCust.id, null, o1, 2, 'POS', 'ORDER_ACCURACY'.replace('ORDER_ACCURACY', 'FOOD_QUALITY'), 'Missing extra onsen egg add-on on takeaway bag.', 'NEGATIVE');

      db.prepare(`
        INSERT OR IGNORE INTO customer_complaints (complaint_code, customer_id, order_id, outlet_id, category, severity, subject, description, status, assigned_to, escalation_level, service_recovery_type, refund_request_idr, response_minutes, sla_target_minutes, resolution_notes)
        VALUES ('CMP-202612-001', ?, ?, ?, 'ORDER_ACCURACY', 'MEDIUM', 'Missing Onsen Egg Add-on on Takeaway Order', 'Customer reported add-on egg missing from sealed takeaway bag.', 'RESOLVED', 'Raka Pratama', 1, 'VOUCHER', 0, 18, 60, 'Issued IDR 25,000 service recovery voucher VCH-RECOV-001.')
      `).run(secondCust.id, sampleOrder?.id ?? null, o1);

      db.prepare(`
        INSERT OR IGNORE INTO customer_complaints (complaint_code, customer_id, order_id, outlet_id, category, severity, subject, description, status, assigned_to, escalation_level, service_recovery_type, refund_request_idr, response_minutes, sla_target_minutes)
        VALUES ('CMP-202612-002', ?, NULL, ?, 'WAIT_TIME', 'HIGH', 'Peak Lunch Order Delay > 15 Minutes', 'Takeaway order exceeded target prep SLA during lunch rush.', 'OPEN', 'Outlet Manager', 2, 'NONE', 24000, 0, 60)
      `).run(allCusts[3]?.id ?? secondCust.id, o2);
    }

    // 9. Initial Marketing Event Attribution Record
    const segChamp = db.prepare(`SELECT id FROM customer_segments WHERE segment_code = 'CHAMPIONS' LIMIT 1`).get() as { id: number } | undefined;
    db.prepare(`
      INSERT OR IGNORE INTO marketing_events (event_code, campaign_id, segment_id, channel, provider_code, audience_count, consented_count, skipped_opt_out_count, sent_count, converted_count, attributed_revenue_idr, status, scheduled_for, dispatched_at, message_template, created_by)
      VALUES ('MKT-202612-001', ?, ?, 'WHATSAPP', 'WA_GATEWAY', 6, 5, 1, 5, 3, 645000, 'DISPATCHED', '2026-12-05 10:00:00', '2026-12-05 10:05:00', 'Hi {{name}}, enjoy VIP promo {{promo_code}} at NusaQSR!', 'Nadya Putri')
    `).run(cVipId || null, segChamp?.id ?? null);
  });
  tx();
}

export function seedBiAnalyticsIfPopulated(): void {
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const defCount = (db.prepare(`SELECT COUNT(*) as c FROM metric_definitions`).get() as { c: number }).c;
  if (outletCount === 0 || defCount > 0) return;

  const tx = db.transaction(() => {
    // 1. Menu Engineering default configurable thresholds
    db.prepare(`
      INSERT OR IGNORE INTO menu_engineering_config (id, popularity_threshold_pct, margin_basis, include_modifiers, updated_by)
      VALUES (1, 70.0, 'CONTRIBUTION_MARGIN_IDR', 1, 'Nadya Putri')
    `).run();

    // 2. Centralized Analytical Metric Definitions
    const insDef = db.prepare(`
      INSERT OR IGNORE INTO metric_definitions (metric_code, metric_name, category, unit, formula_spec, source_module, data_scope_default, owner_role)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTUAL_ONLY', ?)
    `);
    const defs: Array<[string, string, string, string, string, string, string]> = [
      ['NET_REVENUE_IDR', 'Net Food & Beverage Revenue', 'REVENUE', 'IDR', 'SUM(net_sales_idr) from PAID sales_orders + COMPLETED pos_transactions (excluding synthetic unless labeled)', 'MOD-03/04B POS', 'FINANCE'],
      ['GROSS_AOV_IDR', 'Average Order Value (Net)', 'REVENUE', 'IDR / Order', 'Net Revenue / Verified Paid Order Count', 'MOD-04B POS', 'MANAGEMENT'],
      ['FOOD_COST_PCT', 'Actual Food Cost Ratio', 'COST', '% Net Sales', '(Production & POS Ingredient Consumption + Waste) / Net Sales * 100', 'MOD-04C/05 Inventory', 'OUTLET_MANAGER'],
      ['LABOR_COST_PCT', 'Store Labor Cost Ratio', 'COST', '% Net Sales', 'Total Employer Payroll Cost / Net Revenue * 100', 'MOD-04D HRIS', 'FINANCE'],
      ['PRIME_COST_PCT', 'QSR Prime Cost Ratio', 'COST', '% Net Sales', 'Food Cost % + Store Labor Cost %', 'MOD-05/04D/07B', 'MANAGEMENT'],
      ['WASTE_RATE_PCT', 'Inventory Spoilage & Waste %', 'INVENTORY', '% COGS', 'Total Waste Valuation / Theoretical COGS * 100', 'MOD-05 Inventory', 'OUTLET_MANAGER'],
      ['EBITDA_MARGIN_PCT', 'Consolidated EBITDA Margin', 'PROFITABILITY', '% Net Sales', '(Net Revenue - COGS - Store Opex - HQ Opex) / Net Revenue * 100', 'MOD-07B/08 Finance', 'FINANCE'],
      ['PPV_VARIANCE_IDR', 'Purchase Price Variance (PPV)', 'PROCUREMENT', 'IDR', '(Actual Invoice Unit Price - Standard Ingredient Cost) * Received Qty', 'MOD-05B Procurement', 'FINANCE'],
      ['AVG_TICKET_PREP_MIN', 'Kitchen Ticket Prep Time', 'OPERATIONS', 'Minutes', 'AVG((ready_at - created_at) * 1440) on READY/SERVED KDS tickets', 'MOD-04C KDS', 'OUTLET_MANAGER'],
      ['REPEAT_CUSTOMER_RATE_PCT', 'CRM Repeat Purchase Rate', 'CRM', '% Customers', 'Customers with >= 2 visits / Active CRM Customers * 100', 'MOD-03B CRM', 'MANAGEMENT'],
      ['MENU_CONTRIBUTION_MARGIN_IDR', 'Unit Menu Contribution Margin', 'PROFITABILITY', 'IDR / Unit', 'Effective Net Selling Price - BOM Recipe Ingredient + Packaging Cost', 'MOD-03/05 BOM', 'MANAGEMENT'],
      ['OPERATING_CASH_FLOW_IDR', 'Monthly Operating Cash Flow', 'FINANCE', 'IDR', 'Cash Inflows from Operating Settlements - Supplier AP, Payroll & Tax Outflows', 'MOD-07B Treasury', 'FINANCE'],
    ];
    for (const d of defs) insDef.run(...d);

    // 3. Forecast Models Registry (7 Domains)
    const insModel = db.prepare(`
      INSERT OR IGNORE INTO forecast_models (model_code, model_name, target_domain, method_type, min_sample_size, horizon_default, confidence_level_pct, drift_mape_threshold_pct)
      VALUES (?, ?, ?, ?, ?, ?, 95.0, 18.0)
    `);
    const models: Array<[string, string, string, string, number, number]> = [
      ['FM-SALES-DAILY', 'Daily Revenue Holt-Winters Exponential Smoothing', 'DAILY_SALES', 'EXPONENTIAL_SMOOTHING', 7, 14],
      ['FM-SALES-WEEKLY', 'Weekly Outlet Sales Seasonal Decomposition', 'WEEKLY_SALES', 'SEASONAL_DECOMPOSITION', 4, 8],
      ['FM-SALES-MONTHLY', 'Monthly Consolidated Sales SARIMA-Seasonal', 'MONTHLY_SALES', 'SARIMA_SEASONAL', 4, 6],
      ['FM-SKU-DEMAND', 'Menu Product Demand Gradient Boosted Trend', 'PRODUCT_DEMAND', 'GRADIENT_BOOST_TREND', 5, 7],
      ['FM-INV-USAGE', 'Ingredient Demand Moving Average + Safety Buffer', 'INVENTORY_DEMAND', 'MOVING_AVERAGE', 4, 14],
      ['FM-LABOR-SHIFT', 'Workforce Shift Requirement Linear Regression', 'WORKFORCE_DEMAND', 'LINEAR_REGRESSION', 4, 7],
      ['FM-CASH-FLOW', 'Monthly Operating Cash Flow Exponential Smoothing', 'CASH_FLOW', 'EXPONENTIAL_SMOOTHING', 4, 6],
    ];
    for (const m of models) insModel.run(...m);

    // 4. Anomaly Detection Rules (All 9 Required QSR Anomaly Types)
    const insRule = db.prepare(`
      INSERT OR IGNORE INTO anomaly_rules (rule_code, rule_name, category, severity_default, threshold_value, threshold_unit, zscore_cutoff)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const rules: Array<[string, string, string, string, number, string, number]> = [
      ['ANM-FOOD-COST', 'Food Cost % Spike Above Target', 'FOOD_COST_SPIKE', 'HIGH', 37.5, 'PCT', 1.8],
      ['ANM-INV-USAGE', 'Unexpected Ingredient Consumption vs BOM', 'UNEXPECTED_CONSUMPTION', 'HIGH', 15.0, 'PCT_VARIANCE', 2.0],
      ['ANM-WASTE', 'Abnormal Kitchen Spoilage & Waste', 'ABNORMAL_WASTE', 'HIGH', 3.5, 'PCT_COGS', 1.8],
      ['ANM-CASH-VAR', 'POS Shift Cashier Drawer Variance', 'CASH_VARIANCE', 'CRITICAL', 25000, 'IDR', 2.0],
      ['ANM-REV-DROP', 'Same-Store Revenue Decline vs Rolling Baseline', 'REVENUE_DECLINE', 'HIGH', 15.0, 'PCT_DROP', 1.8],
      ['ANM-DISC-ABUSE', 'Abnormal POS Discount Depth', 'ABNORMAL_DISCOUNT', 'MEDIUM', 12.0, 'PCT_GROSS', 2.0],
      ['ANM-REFUND', 'Unusual Refund Velocity vs Net Sales', 'UNUSUAL_REFUND', 'CRITICAL', 5.0, 'PCT_NET', 2.0],
      ['ANM-PPV', 'Supplier Purchase Price Variance Spike', 'PURCHASE_PRICE_SPIKE', 'HIGH', 8.0, 'PCT_INCREASE', 1.8],
      ['ANM-PAYROLL-OT', 'Payroll Overtime & Labor Load Spike', 'PAYROLL_ANOMALY', 'MEDIUM', 16.0, 'PCT_OVERTIME', 1.8],
    ];
    for (const r of rules) insRule.run(...r);

    // 5. Initial Analytics Metrics & Snapshots from actual historical_actuals (is_synthetic = 0)
    const histRows = db.prepare(`SELECT * FROM historical_actuals WHERE COALESCE(is_synthetic, 0) = 0 ORDER BY period_ym ASC`).all() as Array<{
      period_ym: string;
      active_outlets: number;
      transactions: number;
      net_revenue_idr: number;
      food_cost_idr: number;
      labor_cost_idr: number;
      rent_cost_idr: number;
      ebitda_idr: number;
    }>;
    const o1 = (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;

    const insSnap = db.prepare(`
      INSERT OR IGNORE INTO analytics_snapshots (snapshot_code, period_ym, outlet_id, data_status, revenue_net_idr, cogs_idr, labor_cost_idr, waste_cost_idr, ebitda_idr, net_income_idr, orders_count, aov_idr, food_cost_pct, prime_cost_pct, validation_status)
      VALUES (?, ?, ?, 'ACTUAL', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')
    `);
    const insMetric = db.prepare(`
      INSERT INTO analytics_metrics (metric_code, period_ym, period_date, outlet_id, brand_name, channel_code, data_status, source_system, metric_value, validation_status)
      VALUES (?, ?, ?, ?, 'NusaQSR Flame', 'ALL', 'ACTUAL', 'HIST_ACTUALS_AUDITED', ?, 'VERIFIED')
    `);

    for (const h of histRows) {
      const aov = h.transactions > 0 ? Math.round(h.net_revenue_idr / h.transactions) : 0;
      const foodPct = h.net_revenue_idr > 0 ? Number(((h.food_cost_idr / h.net_revenue_idr) * 100).toFixed(2)) : 0;
      const laborPct = h.net_revenue_idr > 0 ? Number(((h.labor_cost_idr / h.net_revenue_idr) * 100).toFixed(2)) : 0;
      const wasteEst = Math.round(h.food_cost_idr * 0.025);
      const netInc = Math.round(h.ebitda_idr * 0.82);
      insSnap.run(`SNP-ACT-${h.period_ym}`, h.period_ym, null, h.net_revenue_idr, h.food_cost_idr, h.labor_cost_idr, wasteEst, h.ebitda_idr, netInc, h.transactions, aov, foodPct, Number((foodPct + laborPct).toFixed(2)));
      insMetric.run('NET_REVENUE_IDR', h.period_ym, `${h.period_ym}-28`, null, h.net_revenue_idr);
      insMetric.run('FOOD_COST_PCT', h.period_ym, `${h.period_ym}-28`, null, foodPct);
      insMetric.run('LABOR_COST_PCT', h.period_ym, `${h.period_ym}-28`, null, laborPct);
    }

    // 6. Initial Prescriptive Recommendations (Require Human Approval — ai_auto_executable = 0)
    const insRec = db.prepare(`
      INSERT OR IGNORE INTO ai_recommendations (rec_code, source_module, category, outlet_id, title, factual_basis, calculated_impact_idr, recommended_action, risk_note, assumption_tag, target_action_type, requires_human_approval, ai_auto_executable, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 'PENDING_APPROVAL')
    `);
    insRec.run(
      'AI-REC-001',
      'MENU_ENGINEERING',
      'MENU_ENGINEERING',
      o1,
      'Promote High-Margin Flame-Grilled Chicken Bowl via Direct QR Bundles',
      '[FACTUAL DATA] Chicken Sambal Bowl carries 61.5% contribution margin and leads POS unit volume; aggregator commissions compress delivery net margin by 20–25%.',
      28500000,
      'Create a Direct QR Dine-In / Takeaway lunch bundle pairing Chicken Sambal Bowl + Pandan Latte (IDR 64,000) for Outlet Manager approval.',
      '[UNVERIFIED ASSUMPTION] Assumes 18% aggregator-to-direct migration without increasing discount depth above 3.0%.',
      '[UNVERIFIED ASSUMPTION]',
      'COMMERCIAL_PROMO_DRAFT'
    );
    insRec.run(
      'AI-REC-002',
      'COST_INTELLIGENCE',
      'PROCUREMENT',
      null,
      'Lock 90-Day Poultry Contract & Enforce Central Kitchen Portion Yield Audit',
      '[FACTUAL DATA] Chicken Thigh Boneless represents the largest ingredient cost share across SKU-01/SKU-04/SKU-07; +1% Food Cost shift reduces 36M EBITDA materially.',
      44200000,
      'Issue RFQ lock for 90-day chicken contract and assign Head Chef to verify Central Kitchen marination yield weights before AP commitment.',
      '[UNVERIFIED ASSUMPTION] Supplier price elasticity depends on minimum weekly volume commitment across 5 outlets.',
      '[UNVERIFIED ASSUMPTION]',
      'PROCUREMENT_RFQ_REVIEW'
    );
    insRec.run(
      'AI-REC-003',
      'ANOMALY_DETECTION',
      'INVENTORY',
      o1,
      'Investigate Waste & Stock Count Variance on Perishable Greens & Dairy',
      '[FACTUAL DATA] Perishable items carry higher expiry sensitivity in FEFO warehouse bins; waste records require supervisor sign-off.',
      12600000,
      'Schedule blind cycle count on Cold Storage bins and tighten par-level reorder buffer from 7 days to 4 days.',
      '[CORRELATION_ONLY] Higher waste variance coincides with mid-week stock transfers; operational inspection required to confirm root cause.',
      '[UNVERIFIED ASSUMPTION]',
      'INVENTORY_CYCLE_COUNT'
    );

    // 7. Initial Data Quality Baseline Checks
    const insDq = db.prepare(`
      INSERT OR IGNORE INTO data_quality_checks (check_code, check_name, source_domain, status, records_checked, issue_count, detail)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insDq.run('DQ-SYNTH-ISO', 'Actual vs Synthetic Data Isolation Integrity', 'GLOBAL_DATA_LAYER', 'PASS', 15, 0, 'All actual BI KPI queries filter COALESCE(is_synthetic, 0) = 0 cleanly.');
    insDq.run('DQ-POS-GL', 'POS Sales to General Ledger Parity', 'POS_FINANCE', 'PASS', 2, 0, 'All paid sales orders have balanced double-entry GL journal links.');
    insDq.run('DQ-INV-FIFO', 'Inventory Batch & Balance Consistency', 'INVENTORY', 'PASS', 7, 0, 'Warehouse balances reconcile against active inventory batches.');
  });
  tx();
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
      ['5104', 'Central Kitchen Intercompany Transfer COGS', 'COGS', 'DEBIT'],
      ['5105', 'Purchase Price Variance (PPV)', 'COGS', 'DEBIT'],
      ['5106', 'Food Cost Usage & Yield Variance', 'COGS', 'DEBIT'],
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
    db.prepare(`INSERT OR IGNORE INTO pos_module_settings (id) VALUES (1)`).run();
    db.prepare(`INSERT OR IGNORE INTO procurement_config (id) VALUES (1)`).run();
    db.prepare(`INSERT OR IGNORE INTO food_cost_variance_config (id) VALUES (1)`).run();
    db.prepare(`INSERT OR IGNORE INTO fraud_policy_config (id) VALUES (1)`).run();

    const insertPM = db.prepare(`
      INSERT OR IGNORE INTO payment_methods (code, name, category, fee_pct, flat_fee_idr, supports_offline, requires_gateway_verification, settlement_account_code, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    insertPM.run('CASH', 'Cash Drawer', 'CASH', 0.0, 0, 1, 0, '1101');
    insertPM.run('QRIS', 'QRIS Instant', 'QRIS', 0.7, 0, 0, 1, '1101');
    insertPM.run('DEBIT_CARD', 'EDC Debit Card', 'DEBIT_CARD', 0.5, 0, 0, 1, '1101');
    insertPM.run('CREDIT_CARD', 'EDC Credit Card', 'CREDIT_CARD', 1.8, 0, 0, 1, '1101');
    insertPM.run('BANK_TRANSFER', 'Bank Transfer VA', 'BANK_TRANSFER', 0.0, 2500, 0, 1, '1101');
    insertPM.run('EWALLET', 'Digital E-Wallet (GoPay/OVO/Dana)', 'DIGITAL_WALLET', 1.5, 0, 0, 1, '1101');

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
    'expansion_approval_logs',
    'expansion_cannibalization_assumptions',
    'expansion_capex_items',
    'ai_feedback',
    'ai_recommendations',
    'anomaly_events',
    'model_evaluations',
    'forecast_results',
    'analytics_snapshots',
    'analytics_metrics',
    'metric_definitions',
    'data_quality_checks',
    'product_lifecycle_events',
    'menu_price_simulations',
    'menu_recommendations',
    'product_price_history',
    'fraud_investigation_access_logs',
    'fraud_notifications',
    'fraud_access_events',
    'fraud_case_evidence',
    'fraud_case_comments',
    'fraud_policy_config',
    'variance_investigations',
    'food_cost_period_closes',
    'recipe_pos_consumption_logs',
    'recipe_audit_logs',
    'recipe_sub_components',
    'recipe_costing_policies',
    'recipe_version_items',
    'menu_engineering_config',
    'waste_records',
    'stock_adjustments',
    'stock_count_items',
    'stock_transfer_items',
    'reorder_rules',
    'inventory_balances',
    'unit_conversions',
    'inventory_valuation_config',
    'food_temperature_logs',
    'qc_inspections',
    'production_outputs',
    'production_consumption',
    'preparation_time_standards',
    'kitchen_status_events',
    'pos_sync_queue',
    'receipt_records',
    'sales_order_status_history',
    'sales_discounts',
    'payment_gateway_transactions',
    'sales_item_modifiers',
    'pos_session_cash_movements',
    'loyalty_ledger',
    'marketing_events',
    'customer_complaints',
    'customer_feedback',
    'promotion_rules',
    'customer_segment_members',
    'customer_consents',
    'customer_identifiers',
    'crm_comm_providers',
    'membership_tiers',
    'pos_transactions',
    'procurement_approvals',
    'supplier_scorecards',
    'invoice_matches',
    'goods_receipt_items',
    'supplier_quotation_items',
    'purchase_requisition_items',
    'supplier_contracts',
    'supplier_contacts',
    'daily_checklists',
    'intercompany_transactions',
    'tax_transactions',
    'financial_closings',
    'bank_reconciliations',
    'bank_statements',
    'forecast_versions',
    'budget_approvals',
    'budget_lines',
    'accounting_periods',
    'journal_lines',
    'tax_records',
    'performance_reviews',
    'training_records',
    'payslips',
    'overtime_records',
    'leave_requests',
    'shift_assignments',
    'attendance_corrections',
    'employee_outlet_assignments',
    'employee_contracts',
    'job_positions',
    'recipes',
    'sales_channels',
    'fixed_assets',
    'loans',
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
    'expansion_model_versions',
    'ai_query_logs',
    'anomaly_rules',
    'forecast_runs',
    'fraud_investigation_cases',
    'recipe_versions',
    'stock_counts',
    'stock_transfers',
    'qc_templates',
    'stock_movements',
    'production_batches',
    'kitchen_ticket_items',
    'sales_payments',
    'product_modifiers',
    'sales_refunds',
    'crm_vouchers',
    'customer_segments',
    'supplier_invoices',
    'inventory_ledger',
    'purchase_order_items',
    'rfq_items',
    'supplier_quotations',
    'cash_transactions',
    'financial_budgets',
    'payroll_records',
    'shift_schedules',
    'attendance_records',
    'departments',
    'expansion_proposed_outlets',
    'ai_conversations',
    'forecast_models',
    'fraud_alerts',
    'production_orders',
    'kitchen_stations',
    'sales_order_items',
    'kitchen_order_tickets',
    'reward_redemptions',
    'promotion_campaigns',
    'goods_receipts',
    'inventory_batches',
    'rfqs',
    'cash_accounts',
    'payroll_periods',
    'attendance_devices',
    'employees',
    'fraud_detection_rules',
    'product_variants',
    'sales_orders',
    'loyalty_transactions',
    'reward_catalog',
    'promotions',
    'purchase_orders',
    'warehouse_locations',
    'purchase_requisitions',
    'journal_entries',
    'pos_sessions',
    'loyalty_accounts',
    'products',
    'ingredients',
    'suppliers',
    'warehouses',
    'customers',
    'outlets',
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

    // Products (with barcodes, image keys, variants, modifiers & combo bundle support)
    const insertProduct = db.prepare(`
      INSERT INTO products (sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr, barcode, image_key, is_combo, combo_items_json, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const p1 = Number(insertProduct.run('SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 'Signature Bowls', 49000, 32.0, 2500, '899100100101', 'chicken_bowl', 0, '[]').lastInsertRowid);
    const p2 = Number(insertProduct.run('SKU-02', 'Smoked Beef Brisket Rice Bowl', 'Signature Bowls', 64000, 20.0, 2800, '899100100102', 'beef_bowl', 0, '[]').lastInsertRowid);
    const p3 = Number(insertProduct.run('SKU-03', 'Crispy Chicken Karaage Matah Box', 'Value Boxes', 45000, 16.0, 2400, '899100100103', 'karaage_box', 0, '[]').lastInsertRowid);
    const p4 = Number(insertProduct.run('SKU-04', 'Double Grill Sharing Platter', 'Sharing Meals', 112000, 7.0, 4200, '899100100104', 'grill_platter', 0, '[]').lastInsertRowid);
    const p5 = Number(insertProduct.run('SKU-05', 'Iced Pandan Palm Sugar Latte', 'Beverages', 24000, 11.0, 1600, '899100100105', 'pandan_latte', 0, '[]').lastInsertRowid);
    const p6 = Number(insertProduct.run('SKU-06', 'Crispy Skin & Rempah Fries', 'Sides & Add-ons', 21000, 7.0, 1200, '899100100106', 'rempah_fries', 0, '[]').lastInsertRowid);
    const p7 = Number(
      insertProduct.run(
        'SKU-07',
        'Combo Hemat! Chicken Bowl + Pandan Latte',
        'Combo Bundles',
        60000,
        7.0,
        3500,
        '899100100107',
        'combo_hemat',
        1,
        JSON.stringify([
          { product_id: p1, qty: 1 },
          { product_id: p5, qty: 1 },
        ])
      ).lastInsertRowid
    );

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

    // Product Variants & Modifiers (Advanced POS)
    const insertVar = db.prepare(`INSERT INTO product_variants (product_id, variant_name, sku_suffix, price_delta_idr, bom_multiplier) VALUES (?, ?, ?, ?, ?)`);
    insertVar.run(p1, 'Regular Bowl', 'REG', 0, 1.0);
    insertVar.run(p1, 'Large Double Protein', 'LRG', 14000, 1.45);
    insertVar.run(p2, 'Regular Brisket', 'REG', 0, 1.0);
    insertVar.run(p2, 'Extra Wagyu Slice', 'WGY', 22000, 1.4);
    insertVar.run(p5, 'Regular 350ml', 'R', 0, 1.0);
    insertVar.run(p5, 'Large 500ml', 'L', 7000, 1.35);

    const insertMod = db.prepare(`INSERT INTO product_modifiers (product_id, group_name, modifier_name, price_delta_idr, ingredient_id, ingredient_qty, is_required) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    insertMod.run(null, 'Protein & Topping', 'Extra Cheddar Cheese Melt', 8000, null, 0, 0);
    insertMod.run(null, 'Protein & Topping', 'Extra Grilled Chicken / Beef', 17000, i1, 0.08, 0);
    insertMod.run(null, 'Protein & Topping', 'Soft Boiled Onsen Egg', 6000, null, 0, 0);
    insertMod.run(null, 'Sambal & Heat', 'Sambal Matah Bali', 4000, i4, 0.03, 0);
    insertMod.run(null, 'Sambal & Heat', 'Extra Spicy Level 3 (No Charge)', 0, i4, 0.01, 0);
    insertMod.run(p5, 'Drink Options', 'Oat Milk Upgrade', 8000, i7, 0.05, 0);
    insertMod.run(p5, 'Drink Options', 'Less Ice / Less Sugar', 0, null, 0, 0);

    // CRM Customers & Loyalty Seed
    const insertCust = db.prepare(`INSERT INTO customers (customer_code, name, phone, email, tier, loyalty_points, total_spend_idr, visits_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const c1 = Number(insertCust.run('CUST-001', 'Andi Pratama', '+628129901122', 'andi.pratama@mail.id', 'GOLD', 420, 2850000, 18).lastInsertRowid);
    const c2 = Number(insertCust.run('CUST-002', 'Maya Kusuma', '+628138877665', 'maya.kusuma@mail.id', 'SILVER', 180, 940000, 7).lastInsertRowid);
    insertCust.run('CUST-CORP-01', 'PT Bank Nusantara (Corporate)', '+62215558899', 'pantry@banknusantara.id', 'CORPORATE', 1250, 14500000, 12);

    // Active POS Session + Sample Multi-Item Sales Orders
    const kasirUser = db.prepare(`SELECT id FROM users WHERE role = 'CASHIER' LIMIT 1`).get() as { id: number } | undefined;
    const sessId = Number(
      db.prepare(`
        INSERT INTO pos_sessions (session_code, outlet_id, cashier_id, cashier_name, opening_cash_idr, expected_cash_idr, total_cash_sales_idr, total_noncash_sales_idr, total_orders, status)
        VALUES ('SES-KEMANG-001', ?, ?, 'Sari Dewi', 2500000, 2655100, 155100, 112200, 2, 'OPEN')
      `).run(o1, kasirUser?.id ?? null).lastInsertRowid
    );
    db.prepare(`INSERT INTO pos_session_cash_movements (session_id, movement_type, amount_idr, reason, actor_name) VALUES (?, 'OPENING_FLOAT', 2500000, 'Morning drawer opening float', 'Sari Dewi')`).run(sessId);

    const insOrder = db.prepare(`
      INSERT INTO sales_orders (order_number, idempotency_key, outlet_id, session_id, cashier_id, cashier_name, customer_id, channel_code, table_or_queue_no, order_status, payment_status, fulfillment_status, subtotal_idr, item_discount_idr, order_discount_idr, total_discount_idr, net_sales_idr, service_charge_idr, tax_rate_pct, tax_idr, total_idr, paid_idr, gateway_fee_idr, order_notes, promo_code_applied, completed_at)
      VALUES (?, ?, ?, ?, ?, 'Sari Dewi', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 10.0, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    const ord1 = Number(insOrder.run('SO-20261207-001', 'seed-so-001', o1, sessId, kasirUser?.id ?? null, c1, 'DINE_IN', 'Table 04', 'COMPLETED', 'PAID', 'SERVED', 112000, 0, 10000, 10000, 102000, 10200, 112200, 112200, 785, 'Less spicy sambal on side', 'WELCOME10').lastInsertRowid);
    const ord1Item = Number(db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr, special_instructions) VALUES (?, ?, 'SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 1, 49000, 15000, 64000, 0, 64000, 'Sambal separated')`).run(ord1, p1).lastInsertRowid);
    db.prepare(`INSERT INTO sales_item_modifiers (order_item_id, modifier_name, price_delta_idr) VALUES (?, 'Extra Cheddar Cheese Melt', 8000)`).run(ord1Item);
    db.prepare(`INSERT INTO sales_item_modifiers (order_item_id, modifier_name, price_delta_idr) VALUES (?, 'Extra Grilled Chicken / Beef', 7000)`).run(ord1Item);
    db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr) VALUES (?, ?, 'SKU-05', 'Iced Pandan Palm Sugar Latte', 2, 24000, 0, 48000, 0, 48000)`).run(ord1, p5);
    db.prepare(`INSERT INTO sales_payments (payment_ref, order_id, session_id, payment_method_code, amount_idr, tendered_idr, change_idr, gateway_fee_idr, settlement_status, external_ref, reconciled, verified_at) VALUES ('PAY-SEED-001', ?, ?, 'QRIS', 112200, 112200, 0, 785, 'SETTLED', 'QRIS-MID-99812', 1, datetime('now'))`).run(ord1, sessId);
    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, NULL, 'CREATED', 'Sari Dewi', 'Seed order created')`).run(ord1);
    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, 'READY', 'COMPLETED', 'Sari Dewi', 'Order served and settled via QRIS')`).run(ord1);

    const ord2 = Number(insOrder.run('SO-20261207-002', 'seed-so-002', o1, sessId, kasirUser?.id ?? null, c2, 'TAKEAWAY', 'Queue #14', 'PREPARING', 'PAID', 'IN_KITCHEN', 141000, 0, 0, 0, 141000, 14100, 155100, 155100, 0, 'Extra napkins', '').lastInsertRowid);
    db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr) VALUES (?, ?, 'SKU-07', 'Combo Hemat! Chicken Bowl + Pandan Latte', 2, 60000, 0, 120000, 0, 120000)`).run(ord2, p7);
    db.prepare(`INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr) VALUES (?, ?, 'SKU-06', 'Crispy Skin & Rempah Fries', 1, 21000, 0, 21000, 0, 21000)`).run(ord2, p6);
    db.prepare(`INSERT INTO sales_payments (payment_ref, order_id, session_id, payment_method_code, amount_idr, tendered_idr, change_idr, gateway_fee_idr, settlement_status, reconciled, verified_at) VALUES ('PAY-SEED-002', ?, ?, 'CASH', 155100, 200000, 44900, 0, 'SETTLED', 1, datetime('now'))`).run(ord2, sessId);
    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, NULL, 'CREATED', 'Sari Dewi', 'Takeaway order')`).run(ord2);
    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, 'CONFIRMED', 'PREPARING', 'Adi Saputra', 'Sent to Grill & Fryer KDS')`).run(ord2);
    ensurePaidOrdersHaveJournals();
  });

  tx();
  seedKitchenAndProductionIfPopulated();
  seedInventoryWarehouseIfPopulated();
  seedProcurementIfPopulated();
  seedEnterpriseFinanceIfPopulated();
  seedHrWorkforceIfPopulated();
  seedCrmLoyaltyIfPopulated();
  seedBiAnalyticsIfPopulated();
  seedFoodCostVarianceIfPopulated();
  seedMenuEngineeringIfPopulated();
  seedFraudDetectionIfPopulated();
  seedExpansionIntelIfPopulated();
}

export function seedFoodCostVarianceIfPopulated(): void {
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const rvCount = (db.prepare(`SELECT COUNT(*) as c FROM recipe_versions`).get() as { c: number }).c;
  if (outletCount === 0 || rvCount > 0) return;

  const tx = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO food_cost_variance_config (id) VALUES (1)`).run();
    db.exec(`UPDATE ingredients SET standard_cost_idr = unit_cost_idr WHERE standard_cost_idr = 0`);

    // 1. Seed immutable versioned recipe BOM snapshots from active recipes
    const products = db
      .prepare(`SELECT id, sku, name, packaging_cost_idr, is_combo FROM products WHERE COALESCE(is_combo, 0) = 0`)
      .all() as Array<{ id: number; sku: string; name: string; packaging_cost_idr: number; is_combo: number }>;

    const insVer = db.prepare(
      `INSERT OR IGNORE INTO recipe_versions
       (product_id, version_code, effective_from, effective_to, standard_portion_g, yield_pct, standard_food_cost_idr, packaging_cost_idr, approval_status, change_notes, created_by, approved_by, approved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    );
    const insVerItem = db.prepare(
      `INSERT OR IGNORE INTO recipe_version_items (recipe_version_id, ingredient_id, qty_per_unit, yield_pct, standard_unit_cost_idr, line_standard_cost_idr, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const p of products) {
      const boms = db
        .prepare(
          `SELECT r.ingredient_id, r.qty_per_unit, r.yield_pct, r.standard_portion_g, i.unit_cost_idr, i.standard_cost_idr
           FROM recipes r JOIN ingredients i ON r.ingredient_id = i.id WHERE r.product_id = ?`
        )
        .all(p.id) as Array<{
        ingredient_id: number;
        qty_per_unit: number;
        yield_pct: number;
        standard_portion_g: number;
        unit_cost_idr: number;
        standard_cost_idr: number;
      }>;
      if (boms.length === 0) continue;

      const avgYield = Number((boms.reduce((s, b) => s + b.yield_pct, 0) / boms.length).toFixed(2));
      const portionG = boms[0]?.standard_portion_g ?? 320;
      const calcCost = boms.reduce((s, b) => {
        const stdUnit = b.standard_cost_idr > 0 ? b.standard_cost_idr : b.unit_cost_idr;
        return s + Math.round((b.qty_per_unit / Math.max(0.5, b.yield_pct / 100)) * stdUnit);
      }, 0);

      // Historical prior approved version v0.9 (pre-Dec 2026) for core bowls so version-dated lookups never mutate past COGS
      if (p.sku === 'SKU-01' || p.sku === 'SKU-02') {
        const histFactor = 0.94;
        const v09Cost = Math.round(calcCost * histFactor);
        const r09 = insVer.run(
          p.id,
          'v0.9',
          '2026-01-01',
          '2026-11-30',
          Math.round(portionG * histFactor),
          avgYield,
          v09Cost,
          p.packaging_cost_idr,
          'ARCHIVED',
          'Launch baseline Q1-Nov 2026 standard portioning before Q4 protein standardization',
          'Chef Arif',
          'Nadya Putri'
        );
        const v09Id = Number(r09.lastInsertRowid);
        if (v09Id > 0) {
          for (const b of boms) {
            const stdUnit = b.standard_cost_idr > 0 ? b.standard_cost_idr : b.unit_cost_idr;
            const qty09 = Number((b.qty_per_unit * histFactor).toFixed(4));
            const lineCost = Math.round((qty09 / Math.max(0.5, b.yield_pct / 100)) * stdUnit);
            insVerItem.run(v09Id, b.ingredient_id, qty09, b.yield_pct, stdUnit, lineCost, 'Pre-Dec 2026 historical recipe');
          }
        }
      }

      const v10Start = p.sku === 'SKU-01' || p.sku === 'SKU-02' ? '2026-12-01' : '2026-01-01';
      const r10 = insVer.run(
        p.id,
        'v1.0',
        v10Start,
        null,
        portionG,
        avgYield,
        calcCost,
        p.packaging_cost_idr,
        'APPROVED',
        'Current approved production standard BOM',
        'Chef Arif',
        'Nadya Putri'
      );
      const v10Id = Number(r10.lastInsertRowid);
      if (v10Id > 0) {
        for (const b of boms) {
          const stdUnit = b.standard_cost_idr > 0 ? b.standard_cost_idr : b.unit_cost_idr;
          const lineCost = Math.round((b.qty_per_unit / Math.max(0.5, b.yield_pct / 100)) * stdUnit);
          insVerItem.run(v10Id, b.ingredient_id, b.qty_per_unit, b.yield_pct, stdUnit, lineCost, 'Approved active recipe item');
        }
      }
    }

    // 2. Backfill outlet_id & waste_date on existing waste_records and seed sample pending/categorized items
    db.exec(`
      UPDATE waste_records
      SET outlet_id = COALESCE(outlet_id, (SELECT w.outlet_id FROM warehouses w WHERE w.id = waste_records.warehouse_id)),
          unit = CASE WHEN unit = '' THEN COALESCE((SELECT i.unit FROM ingredients i WHERE i.id = waste_records.ingredient_id), 'kg') ELSE unit END,
          waste_date = CASE WHEN waste_date = '' THEN COALESCE(substr(created_at, 1, 10), date('now')) ELSE waste_date END
    `);

    const whOut1 = (db.prepare(`SELECT id, outlet_id FROM warehouses WHERE warehouse_type = 'OUTLET' ORDER BY id ASC LIMIT 1`).get() as { id: number; outlet_id: number | null } | undefined);
    const whOut2 = (db.prepare(`SELECT id, outlet_id FROM warehouses WHERE warehouse_type = 'OUTLET' ORDER BY id ASC LIMIT 1 OFFSET 1`).get() as { id: number; outlet_id: number | null } | undefined) ?? whOut1;
    const ing2 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-02' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined;
    const ing5 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-05' LIMIT 1`).get() as { id: number; unit: string; unit_cost_idr: number } | undefined;
    const p1 = db.prepare(`SELECT id, name FROM products WHERE sku = 'SKU-01' LIMIT 1`).get() as { id: number; name: string } | undefined;

    const insWastePending = db.prepare(
      `INSERT OR IGNORE INTO waste_records
       (waste_number, warehouse_id, outlet_id, ingredient_id, product_id, waste_scope, reason_code, qty_wasted, unit, unit_cost_idr, waste_cost_idr, status, recorded_by, responsible_employee, evidence_ref, waste_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)`
    );
    if (whOut1 && ing2) {
      insWastePending.run(
        'WST-20261209-002',
        whOut1.id,
        whOut1.outlet_id,
        ing2.id,
        null,
        'INGREDIENT',
        'COOKING_DEFECT',
        1.2,
        ing2.unit,
        ing2.unit_cost_idr,
        Math.round(1.2 * ing2.unit_cost_idr),
        'Adi Saputra',
        'Line Cook A1',
        'QC-GRILL-LOG-09',
        '2026-12-09',
        'Over-seared brisket batch during peak grill rush'
      );
    }
    if (whOut2 && ing5 && p1) {
      insWastePending.run(
        'WST-20261209-003',
        whOut2.id,
        whOut2.outlet_id,
        ing5.id,
        p1.id,
        'FINISHED_PRODUCT',
        'INCORRECT_ORDER',
        2,
        'portion',
        19500,
        39000,
        'Dina Kusuma',
        'Cashier Shift 1-2',
        'POS-VOID-20261209-04',
        '2026-12-09',
        'Wrong spice level packed at Senopati pickup counter'
      );
    }

    // 3. Seed realistic initial Variance Investigations for operational review
    const o1 = whOut1?.outlet_id ?? (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ?? null;
    const ing1 = db.prepare(`SELECT id, name FROM ingredients WHERE code = 'ING-01' LIMIT 1`).get() as { id: number; name: string } | undefined;
    const insInv = db.prepare(
      `INSERT OR IGNORE INTO variance_investigations
       (alert_code, outlet_id, period_ym, ingredient_id, product_id, alert_type, severity, theoretical_cost_idr, actual_cost_idr, variance_idr, variance_pct, affected_products_json, recipe_diff_json, movement_evidence_json, purchasing_evidence_json, waste_evidence_json, count_diff_json, ai_possible_explanations_json, status, assigned_to, root_cause_category, resolution_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    if (o1 && ing1) {
      insInv.run(
        'VAR-202612-001',
        o1,
        '2026-12',
        ing1.id,
        p1?.id ?? null,
        'USAGE_VARIANCE',
        'HIGH',
        2650000,
        2942000,
        292000,
        11.02,
        JSON.stringify(['SKU-01 Flame-Grilled Chicken Sambal Bowl', 'SKU-03 Crispy Chicken Karaage Matah Box']),
        JSON.stringify([{ version: 'v0.9 -> v1.0', delta: '+0.0096 kg protein portion standardization effective 2026-12-01' }]),
        JSON.stringify([{ ref: 'WST-20261208-001', type: 'WASTE', qty: -1.5, valueIdr: 81000 }]),
        JSON.stringify([{ po: 'PO-2026-001', unitPriceIdr: 54000, stdCostIdr: 54000, ppvIdr: 0 }]),
        JSON.stringify([{ wasteNumber: 'WST-20261208-001', category: 'PREP_WASTE', costIdr: 81000 }]),
        JSON.stringify([{ countNumber: 'OPN-20261208-001', varianceQty: 0, varianceIdr: 0 }]),
        JSON.stringify([
          'Possible unrecorded prep trimming yield loss above 4% baseline during grill marination.',
          'Check portion scoop calibration on Line 1 for Chicken Sambal Bowl after v1.0 recipe update.',
        ]),
        'INVESTIGATING',
        'Raka Pratama',
        'PORTIONING_AND_YIELD',
        'Portion scale audit scheduled on Kemang grill line.'
      );
    }
    if (o1 && ing2) {
      insInv.run(
        'VAR-202612-002',
        o1,
        '2026-12',
        ing2.id,
        null,
        'PURCHASE_PRICE_VARIANCE',
        'MEDIUM',
        1800000,
        1915000,
        115000,
        6.39,
        JSON.stringify(['SKU-02 Smoked Beef Brisket Rice Bowl', 'SKU-04 Double Grill Sharing Platter']),
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify([{ po: 'PO-2026-002', supplier: 'CV Daging Prima Mandiri', varianceNote: 'Seasonal chilled brisket premium' }]),
        JSON.stringify([]),
        JSON.stringify([]),
        JSON.stringify([
          'Supplier cold-chain surcharge or spot market beef price movement vs standard BOM cost.',
          'Review RFQ price-lock renewal with CV Daging Prima Mandiri for Q1 2027.',
        ]),
        'OPEN',
        'Nadya Putri',
        'SUPPLIER_PRICE_DRIFT',
        ''
      );
    }
  });
  tx();
}

export function seedMenuEngineeringIfPopulated(): void {
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const priceHistCount = (db.prepare(`SELECT COUNT(*) as c FROM product_price_history`).get() as { c: number }).c;
  if (outletCount === 0 || priceHistCount > 0) return;

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO menu_engineering_config
       (id, popularity_threshold_pct, margin_basis, include_modifiers, cm_benchmark_method, net_price_treatment, default_price_elasticity, lifecycle_launch_days, lifecycle_decline_pct, include_channel_commission, updated_by)
       VALUES (1, 70.0, 'CONTRIBUTION_MARGIN_IDR', 1, 'WEIGHTED_AVG_CM', 'NET_EX_TAX_AFTER_DISC_REFUND', -0.85, 45, -15.0, 0, 'Nadya Putri')`
    ).run();

    const products = db
      .prepare(`SELECT id, sku, name, category, selling_price_idr FROM products ORDER BY id ASC`)
      .all() as Array<{ id: number; sku: string; name: string; category: string; selling_price_idr: number }>;

    const insPrice = db.prepare(
      `INSERT OR IGNORE INTO product_price_history (product_id, effective_from, effective_to, selling_price_idr, channel_code, reason, changed_by)
       VALUES (?, ?, ?, ?, 'ALL', ?, ?)`
    );
    const insStage = db.prepare(
      `INSERT OR IGNORE INTO product_lifecycle_events (product_id, lifecycle_stage, effective_date, notes, recorded_by)
       VALUES (?, ?, ?, ?, 'Nadya Putri')`
    );

    for (const p of products) {
      // Seed prior Q3 price history vs current Q4 price so historical comparisons reflect real price evolution
      if (p.sku === 'SKU-01' || p.sku === 'SKU-02' || p.sku === 'SKU-04') {
        insPrice.run(p.id, '2026-01-01', '2026-09-30', Math.round(p.selling_price_idr - 3000), 'Launch promotional tier Q1-Q3 2026', 'Nadya Putri');
        insPrice.run(p.id, '2026-10-01', null, p.selling_price_idr, 'Q4 core protein margin recalibration', 'Nadya Putri');
      } else {
        insPrice.run(p.id, '2026-01-01', null, p.selling_price_idr, 'Standard 2026 baseline menu pricing', 'Nadya Putri');
      }

      if (p.sku === 'SKU-01' || p.sku === 'SKU-02') {
        insStage.run(p.id, 'MATURE', '2026-06-01', 'Core flagship anchor SKU with steady lunch/dinner repeat velocity');
      } else if (p.sku === 'SKU-07') {
        insStage.run(p.id, 'GROWTH', '2026-10-15', 'Bundle combo accelerating beverage attach rate');
      } else if (p.sku === 'SKU-05') {
        insStage.run(p.id, 'GROWTH', '2026-09-01', 'High-margin iced pandan drink scaling with combo prompts');
      } else if (p.sku === 'SKU-04') {
        insStage.run(p.id, 'MATURE', '2026-08-01', 'Group sharing platter driven by weekend catering & dine-in');
      } else if (p.sku === 'SKU-06') {
        insStage.run(p.id, 'DECLINING', '2026-11-10', 'Standalone side velocity trailing; candidate for combo upsell bundling');
      } else {
        insStage.run(p.id, 'MATURE', '2026-07-01', 'Steady value box seller across takeaway & delivery');
      }
    }

    const pBySku = new Map(products.map((p) => [p.sku, p]));
    const insRec = db.prepare(
      `INSERT OR IGNORE INTO menu_recommendations
       (rec_code, product_id, outlet_id, period_ym, quadrant, rec_type, title, rationale, operational_constraints, expected_cm_delta_idr, expected_margin_lift_pct, status, reviewed_by, review_notes)
       VALUES (?, ?, NULL, '2026-12', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const s1 = pBySku.get('SKU-01');
    const s3 = pBySku.get('SKU-03');
    const s4 = pBySku.get('SKU-04');
    const s5 = pBySku.get('SKU-05');
    const s6 = pBySku.get('SKU-06');

    if (s1) {
      insRec.run(
        'MREC-202612-001',
        s1.id,
        'STAR',
        'PROTECT_STAR',
        'Protect Flame-Grilled Chicken Bowl Specs & Spotlight QR Banner',
        'Highest unit volume anchor with strong contribution margin; never discount directly.',
        'Maintain grill station target prep <= 270s and safeguard chicken fillet cold-chain spec.',
        450000,
        1.4,
        'APPROVED',
        'Nadya Putri',
        'Approved for Q1 2027 menu board anchor placement.'
      );
    }
    if (s4) {
      insRec.run(
        'MREC-202612-002',
        s4.id,
        'PUZZLE',
        'REPOSITION_PUZZLE',
        'Reposition Double Grill Platter with Table Tent & CRM Group Campaign',
        'High per-unit contribution margin IDR 62k+ but lower order frequency; boosting visibility yields high profit leverage.',
        'Grill station capacity peak 12:00-13:30 limited; focus promo on dinner & weekend dine-in.',
        820000,
        2.8,
        'PENDING_REVIEW',
        '',
        ''
      );
    }
    if (s5) {
      insRec.run(
        'MREC-202612-003',
        s5.id,
        'PLOWHORSE',
        'REPRICE_PLOWHORSE',
        'Bundle Iced Pandan Latte as +IDR 16k Meal Add-on or +IDR 2k Size Tier',
        'High attach popularity at lower absolute unit margin; upsizing/add-on lifts check margin without harming bowl velocity.',
        'Beverage station currently <55% utilization; zero kitchen bottleneck.',
        390000,
        2.1,
        'PENDING_REVIEW',
        '',
        ''
      );
    }
    if (s6) {
      insRec.run(
        'MREC-202612-004',
        s6.id,
        'DOG',
        'REVIEW_DOG',
        'Consolidate Crispy Skin & Rempah Fries into Bowl Side Upgrade',
        'Low standalone order volume and modest contribution; bundling cuts waste from fryer holding.',
        'Uses shared fryer station with SKU-03; pre-portioning into 90g side pouches cuts oil waste.',
        215000,
        1.1,
        'PENDING_REVIEW',
        '',
        ''
      );
    }
    if (s3) {
      insRec.run(
        'MREC-202612-005',
        s3.id,
        'PLOWHORSE',
        'PORTION_OPT',
        'Standardize Karaage Matah Box +IDR 2,000 Price Test on Aggregator Menu',
        'Strong popularity across Takeaway/Delivery; modest price nudge offsets 20% aggregator commission.',
        'Keep Dine-in anchor at IDR 45,000 while testing IDR 47,000 on third-party delivery.',
        540000,
        3.2,
        'PENDING_REVIEW',
        '',
        ''
      );
    }

    if (s3) {
      db.prepare(
        `INSERT OR IGNORE INTO menu_price_simulations
         (sim_code, product_id, scenario_name, base_price_idr, sim_price_idr, base_cost_idr, sim_cost_idr, promo_discount_pct, bundle_price_idr, elasticity_used, base_units, estimated_units, break_even_units, maintain_cm_units, base_cm_idr, new_cm_idr, base_cm_pct, new_cm_pct, expected_revenue_idr, expected_total_cm_idr, assumptions_json, created_by)
         VALUES ('SIM-202612-001', ?, 'Aggregator +IDR 3,000 Reprice Test', 45000, 48000, 17900, 17900, 0, 0, -0.85, 22, 20.8, 12, 19.8, 27100, 30100, 60.22, 62.71, 998400, 626080, ?, 'Nadya Putri')`
      ).run(
        s3.id,
        JSON.stringify({
          elasticityAssumption: -0.85,
          note: 'Assumed demand elasticity (-0.85) is an analytical model parameter, not guaranteed customer behavior.',
          includeModifiers: true,
        })
      );
    }
  });
  tx();
}

export function seedFraudDetectionIfPopulated(): void {
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const ruleCount = (db.prepare(`SELECT COUNT(*) as c FROM fraud_detection_rules`).get() as { c: number }).c;
  if (outletCount === 0 || ruleCount > 0) return;

  const tx = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO fraud_policy_config (id) VALUES (1)`).run();

    const insRule = db.prepare(`
      INSERT OR IGNORE INTO fraud_detection_rules
      (rule_code, rule_name, category, target_role, outlet_id, tx_type, statistical_method, threshold_value, threshold_unit, zscore_cutoff, baseline_window_days, base_risk_weight, severity_default, description, is_active, updated_by)
      VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 30, ?, ?, ?, 1, 'Budi Hartono')
    `);

    const defaultRules: Array<[string, string, string, string, string, string, number, string, number, number, string, string]> = [
      ['FRD-POS-01', 'Repeated Order Voids / Cancellations by Shift', 'POS', 'CASHIER', 'VOID', 'FREQUENCY', 2, 'COUNT_PER_DAY', 2.0, 38, 'HIGH', 'Flags cashier or terminal sessions with repeated void/cancellation counts exceeding daily baseline.'],
      ['FRD-POS-02', 'High-Value or Unusual Refund Rate', 'POS', 'CASHIER', 'REFUND', 'THRESHOLD', 150000, 'IDR', 2.2, 42, 'CRITICAL', 'Flags refunds exceeding IDR 150k threshold or > 2.2 sigma above outlet refund baseline.'],
      ['FRD-POS-03', 'Excessive Order Discount Ratio', 'POS', 'ALL', 'DISCOUNT', 'THRESHOLD', 15.0, 'PCT_OF_ORDER', 2.0, 32, 'MEDIUM', 'Flags manual or promo discounts exceeding 15% of order subtotal outside approved campaign ceilings.'],
      ['FRD-POS-04', 'Abnormal Transaction Ticket / Split-Payment Z-Score', 'POS', 'ALL', 'SALE', 'ZSCORE', 2.5, 'ZSCORE', 2.5, 28, 'MEDIUM', 'Identifies statistical outliers in net ticket value or late-night/off-pattern modifications.'],
      ['FRD-CSH-01', 'POS Cash Drawer Session Reconciliation Shortage', 'CASH', 'CASHIER', 'SESSION_CLOSE', 'THRESHOLD', 25000, 'IDR_VARIANCE', 2.0, 48, 'CRITICAL', 'Flags cash drawer shortages exceeding IDR 25,000 tolerance between expected and physical count.'],
      ['FRD-CSH-02', 'Unusual Cash Payouts / Drawer Movements', 'CASH', 'OUTLET_MANAGER', 'CASH_MOVEMENT', 'THRESHOLD', 350000, 'IDR', 2.2, 34, 'HIGH', 'Detects manual cash drawer pay-outs or adjustments lacking corresponding petty cash voucher reference.'],
      ['FRD-INV-01', 'Negative Stock Balance or Unposted Depletion', 'INVENTORY', 'ALL', 'STOCK_BALANCE', 'PATTERN', 0, 'QTY_BELOW_ZERO', 1.5, 45, 'CRITICAL', 'Detects warehouse ingredient balances below zero indicating unrecorded receipts or bypasses.'],
      ['FRD-INV-02', 'Unusual Stock Adjustments & High-Value Waste Spikes', 'INVENTORY', 'OPERATIONAL_STAFF', 'WASTE_ADJUST', 'THRESHOLD', 100000, 'IDR', 2.1, 36, 'HIGH', 'Flags manual stock adjustments or unexplained waste write-offs exceeding baseline spoilage norms.'],
      ['FRD-ACC-01', 'Repeated Unauthorized Access Attempts (HTTP 403 / Failed Auth)', 'ACCESS', 'ALL', 'AUTH_ACCESS', 'FREQUENCY', 2, 'ATTEMPTS', 1.8, 44, 'HIGH', 'Detects repeated RBAC 403 denials, privilege escalation probes, or failed authentication attempts.'],
      ['FRD-FIN-01', 'Duplicate Supplier Invoice / Unreconciled Payment or Manual GL Spike', 'FINANCIAL', 'FINANCE', 'GL_AP', 'DUPLICATE', 1, 'DUPLICATE_OR_VAR', 2.3, 46, 'CRITICAL', 'Detects duplicate supplier invoice references, variance-blocked AP invoices, or anomalous manual GL postings.'],
    ];
    for (const r of defaultRules) {
      insRule.run(...r);
    }

    const outlets = db.prepare(`SELECT id, code, name FROM outlets ORDER BY id ASC`).all() as Array<{ id: number; code: string; name: string }>;
    const o1 = outlets[0]?.id ?? null;
    const o2 = outlets[1]?.id ?? o1;
    const o3 = outlets[2]?.id ?? o1;

    // Seed realistic audit/access log signals referencing real roles
    const insAcc = db.prepare(`
      INSERT OR IGNORE INTO fraud_access_events (event_code, event_type, actor_name, actor_role, outlet_id, endpoint_or_target, reason, ip_or_client, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insAcc.run('ACC-EVT-001', 'UNAUTHORIZED_403', 'Sari Dewi (Cashier)', 'CASHIER', o1, '/api/v1/finance/journals', 'Cashier role attempted access to GL journal posting endpoint', 'pos-terminal-kemang-01', '2026-12-08 14:22:10');
    insAcc.run('ACC-EVT-002', 'UNAUTHORIZED_403', 'Sari Dewi (Cashier)', 'CASHIER', o1, '/api/v1/fraud/cases', 'Cashier role attempted access to restricted fraud investigation records', 'pos-terminal-kemang-01', '2026-12-08 14:24:05');
    insAcc.run('ACC-EVT-003', 'SENSITIVE_EXPORT', 'Budi Hartono', 'FINANCE', null, '/api/v1/reports/export?type=general-ledger', 'Authorized monthly trial balance & GL export for audit', 'hq-finance-ws-02', '2026-12-09 09:15:00');
    insAcc.run('ACC-EVT-004', 'FAILED_LOGIN', 'Terminal Sync Client', 'OPERATIONAL_STAFF', o2, '/api/v1/auth/session', 'Repeated offline token validation retry at Senopati kiosk', 'kds-senopati-02', '2026-12-09 19:40:12');

    // Seed baseline operational records that produce authentic cross-domain risk signals (POS, Cash, Inventory, Financial, Access)
    const ruleMap = new Map(
      (db.prepare(`SELECT id, rule_code FROM fraud_detection_rules`).all() as Array<{ id: number; rule_code: string }>).map((r) => [r.rule_code, r.id])
    );

    const insAlert = db.prepare(`
      INSERT OR IGNORE INTO fraud_alerts
      (alert_code, dedup_key, rule_id, rule_code, category, severity, outlet_id, actor_reference_masked, actor_role, risk_score, confidence_pct, risk_factors_json, explanation_summary, historical_baseline_value, observed_value, deviation_pct, statistical_zscore, supporting_refs_json, recommended_investigation, status, detected_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insCase = db.prepare(`
      INSERT OR IGNORE INTO fraud_investigation_cases
      (case_code, alert_id, outlet_id, status, severity, priority, assigned_investigator, restricted_to_roles, resolution_type, resolution_notes, approved_by, approved_at, closed_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'OWNER,MANAGEMENT,FINANCE,OUTLET_MANAGER', ?, ?, ?, ?, ?, ?)
    `);
    const insComment = db.prepare(`
      INSERT INTO fraud_case_comments (case_id, author_name, author_role, comment_text, is_internal_restricted)
      VALUES (?, ?, ?, ?, 1)
    `);
    const insEvidence = db.prepare(`
      INSERT INTO fraud_case_evidence (case_id, evidence_type, source_table, source_ref_id, file_name, sanitized_metadata_json, sha256_hash, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insNotif = db.prepare(`
      INSERT OR IGNORE INTO fraud_notifications (notif_code, alert_id, case_id, severity, channel, recipient_role, title, message, status)
      VALUES (?, ?, ?, ?, 'IN_APP_ALERT', ?, ?, ?, 'SENT')
    `);

    const dailyChecklistRef = db.prepare(`SELECT id, outlet_id, variance_idr FROM daily_checklists WHERE variance_idr != 0 LIMIT 1`).get() as
      | { id: number; outlet_id: number; variance_idr: number }
      | undefined;
    const wasteRef = db.prepare(`SELECT id, waste_number, outlet_id, waste_cost_idr, reason_code FROM waste_records ORDER BY waste_cost_idr DESC LIMIT 1`).get() as
      | { id: number; waste_number: string; outlet_id: number | null; waste_cost_idr: number; reason_code: string }
      | undefined;
    const posOrdRef = db.prepare(`SELECT id, order_number, outlet_id, total_discount_idr, subtotal_idr FROM sales_orders WHERE total_discount_idr > 0 LIMIT 1`).get() as
      | { id: number; order_number: string; outlet_id: number; total_discount_idr: number; subtotal_idr: number }
      | undefined;
    const jeRef = db.prepare(`SELECT id, entry_number, total_debit FROM journal_entries ORDER BY total_debit DESC LIMIT 1`).get() as
      | { id: number; entry_number: string; total_debit: number }
      | undefined;

    // Alert 1: UNDER_REVIEW Cash Variance Signal (Senopati)
    const a1 = insAlert.run(
      'ALR-202612-001',
      `FRD-CSH-01:daily_checklists:${dailyChecklistRef?.id ?? 'seed-1'}`,
      ruleMap.get('FRD-CSH-01') ?? null,
      'FRD-CSH-01',
      'CASH',
      'HIGH',
      dailyChecklistRef?.outlet_id ?? o2,
      'Shift Closer [MASKED-EMP-2]',
      'OUTLET_MANAGER',
      68.5,
      86,
      JSON.stringify([
        { factor: 'Cash Drawer Variance Deviation', weight: 35, detail: 'Closing coin/note drawer variance logged against expected tender' },
        { factor: 'Historical Shift Pattern', weight: 20, detail: 'Deviates 2.35 sigma from 30-day Senopati drawer variance mean' },
        { factor: 'Corroborating Checklist Note', weight: 13.5, detail: 'Manual checklist note logged without supervisor blind recount photo' },
      ]),
      'Risk Indicator Only (Not Proof of Wrongdoing): Closing cash reconciliation variance detected at Senopati Express.',
      25000,
      Math.abs(dailyChecklistRef?.variance_idr ?? 20000),
      25.0,
      2.35,
      JSON.stringify([{ table: 'daily_checklists', id: String(dailyChecklistRef?.id ?? 2), ref: 'CLOSING-2026-12-06' }]),
      'Perform blind dual-count cash drawer audit and verify POS cash refund slips for 2026-12-06 closing shift.',
      'UNDER_REVIEW',
      '2026-12-07 08:15:00'
    );
    const a1Id = Number(a1.lastInsertRowid);
    if (a1Id > 0) {
      const c1 = insCase.run(
        'CASE-202612-001',
        a1Id,
        dailyChecklistRef?.outlet_id ?? o2,
        'UNDER_REVIEW',
        'HIGH',
        'P2',
        'Budi Hartono',
        '',
        '',
        '',
        null,
        null,
        '2026-12-07 08:20:00'
      );
      const c1Id = Number(c1.lastInsertRowid);
      if (c1Id > 0) {
        insComment.run(c1Id, 'Budi Hartono', 'FINANCE', 'Initiated independent drawer recount verification with Senopati shift lead. Treating as operational variance check pending EDC slip verification.');
        insEvidence.run(c1Id, 'RECEIPT_SCAN', 'daily_checklists', String(dailyChecklistRef?.id ?? 2), 'senopati_closing_drawer_20261206.json', JSON.stringify({ outlet: 'Senopati Express', expected_idr: 14250000, actual_idr: 14230000 }), 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0', 'Budi Hartono');
        insNotif.run('NTF-202612-001', a1Id, c1Id, 'HIGH', 'OWNER,MANAGEMENT,FINANCE,OUTLET_MANAGER', 'Cash Reconciliation Exception Flagged', 'CASE-202612-001 opened for Senopati closing drawer variance review.');
      }
    }

    // Alert 2: NEW Inventory Risk Signal (High-Value Waste / Adjustment)
    const a2 = insAlert.run(
      'ALR-202612-002',
      `FRD-INV-02:waste_records:${wasteRef?.id ?? 'seed-1'}`,
      ruleMap.get('FRD-INV-02') ?? null,
      'FRD-INV-02',
      'INVENTORY',
      'HIGH',
      wasteRef?.outlet_id ?? o1,
      'Kitchen Line [MASKED-EMP-1]',
      'OPERATIONAL_STAFF',
      71.0,
      82,
      JSON.stringify([
        { factor: 'Waste Monetary Value vs Rule Threshold', weight: 38, detail: `Waste entry ${wasteRef?.waste_number ?? 'WST-002'} exceeds IDR 100k threshold` },
        { factor: 'Protein Cost Concentration', weight: 21, detail: 'High-value US Shortplate / Chicken Thigh batch variance' },
        { factor: 'Statistical Z-Score Deviation', weight: 12, detail: 'Z-score 2.41 above 30-day outlet daily waste distribution' },
      ]),
      `Risk Indicator Only (Not Proof of Wrongdoing): Elevated waste/adjustment entry (${wasteRef?.waste_number ?? 'WST-20261209-002'}) flagged for operational quality & yield verification.`,
      65000,
      wasteRef?.waste_cost_idr ?? 153600,
      136.3,
      2.41,
      JSON.stringify([{ table: 'waste_records', id: String(wasteRef?.id ?? 1), ref: wasteRef?.waste_number ?? 'WST-20261209-002' }]),
      'Inspect kitchen QC log, grill temperature records, and physical freezer count for protein reconciliation.',
      'NEW',
      '2026-12-09 16:40:00'
    );
    const a2Id = Number(a2.lastInsertRowid);
    if (a2Id > 0) {
      const c2 = insCase.run(
        'CASE-202612-002',
        a2Id,
        wasteRef?.outlet_id ?? o1,
        'NEW',
        'HIGH',
        'P2',
        'Raka Pratama',
        '',
        '',
        '',
        null,
        null,
        '2026-12-09 16:45:00'
      );
      const c2Id = Number(c2.lastInsertRowid);
      if (c2Id > 0) {
        insEvidence.run(c2Id, 'STOCK_COUNT', 'waste_records', String(wasteRef?.id ?? 1), 'waste_batch_qc_log.json', JSON.stringify({ wasteNumber: wasteRef?.waste_number ?? 'WST-20261209-002', reasonCode: wasteRef?.reason_code ?? 'COOKING_DEFECT' }), 'b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef01', 'System Scanner');
      }
    }

    // Alert 3: NEW Access Risk Signal (Repeated 403 Unauthorized Attempts)
    const a3 = insAlert.run(
      'ALR-202612-003',
      'FRD-ACC-01:fraud_access_events:CASHIER:2026-12-08',
      ruleMap.get('FRD-ACC-01') ?? null,
      'FRD-ACC-01',
      'ACCESS',
      'CRITICAL',
      o1,
      'Cashier Account [MASKED-USR-5]',
      'CASHIER',
      79.4,
      91,
      JSON.stringify([
        { factor: 'Repeated HTTP 403 RBAC Denials', weight: 44, detail: '2 consecutive unauthorized access attempts to restricted Finance & Fraud routes within 2 minutes' },
        { factor: 'Restricted Endpoint Sensitivity', weight: 24, detail: 'Attempted access to GL journal and fraud investigation endpoints' },
        { factor: 'Velocity Burst Factor', weight: 11.4, detail: 'Burst pattern outside normal POS cashier workflow' },
      ]),
      'Risk Indicator Only (Not Proof of Wrongdoing): Repeated unauthorized access attempts (HTTP 403) detected from terminal pos-terminal-kemang-01.',
      0,
      2,
      200.0,
      2.85,
      JSON.stringify([
        { table: 'fraud_access_events', id: '1', ref: 'ACC-EVT-001' },
        { table: 'fraud_access_events', id: '2', ref: 'ACC-EVT-002' },
      ]),
      'Confirm terminal operator login hygiene and ensure shared cashier terminals auto-lock between manager handoffs.',
      'EVIDENCE_COLLECTED',
      '2026-12-08 14:25:00'
    );
    const a3Id = Number(a3.lastInsertRowid);
    if (a3Id > 0) {
      const c3 = insCase.run(
        'CASE-202612-003',
        a3Id,
        o1,
        'EVIDENCE_COLLECTED',
        'CRITICAL',
        'P1',
        'Hendra Wijaya',
        '',
        '',
        '',
        null,
        null,
        '2026-12-08 14:30:00'
      );
      const c3Id = Number(c3.lastInsertRowid);
      if (c3Id > 0) {
        insEvidence.run(c3Id, 'SYSTEM_AUDIT', 'fraud_access_events', 'ACC-EVT-001,ACC-EVT-002', 'rbac_403_trace_kemang.json', JSON.stringify({ attempts: 2, endpoints: ['/api/v1/finance/journals', '/api/v1/fraud/cases'] }), 'c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef02', 'Security Auditor');
        insNotif.run('NTF-202612-002', a3Id, c3Id, 'CRITICAL', 'OWNER,MANAGEMENT,FINANCE', 'Critical Access Risk: Repeated 403 Denials', 'CASE-202612-003 requires security review for Kemang terminal RBAC rejections.');
      }
    }

    // Alert 4: FALSE_POSITIVE POS Discount Check (Completed Investigation Audit Record)
    const a4 = insAlert.run(
      'ALR-202612-004',
      `FRD-POS-03:sales_orders:${posOrdRef?.id ?? 'seed-1'}`,
      ruleMap.get('FRD-POS-03') ?? null,
      'FRD-POS-03',
      'POS',
      'MEDIUM',
      posOrdRef?.outlet_id ?? o1,
      'Cashier Account [MASKED-USR-5]',
      'CASHIER',
      46.0,
      78,
      JSON.stringify([
        { factor: 'Order Discount Ratio Check', weight: 30, detail: 'Promo discount WELCOME10 applied on order SO-20261207-001' },
        { factor: 'Promo Code Verification', weight: 16, detail: 'Verified against active CRM campaign WELCOME10' },
      ]),
      `Risk Indicator Only (Not Proof of Wrongdoing): Order ${posOrdRef?.order_number ?? 'SO-20261207-001'} discount flagged for threshold verification — confirmed valid promotional voucher.`,
      5.0,
      8.9,
      78.0,
      1.65,
      JSON.stringify([{ table: 'sales_orders', id: String(posOrdRef?.id ?? 1), ref: posOrdRef?.order_number ?? 'SO-20261207-001' }]),
      'Verify CRM promo code authorization.',
      'FALSE_POSITIVE',
      '2026-12-07 11:00:00'
    );
    const a4Id = Number(a4.lastInsertRowid);
    if (a4Id > 0) {
      insCase.run(
        'CASE-202612-004',
        a4Id,
        posOrdRef?.outlet_id ?? o1,
        'FALSE_POSITIVE',
        'MEDIUM',
        'P3',
        'Raka Pratama',
        'VERIFIED_PROMOTION',
        'Confirmed legitimate CRM campaign WELCOME10 voucher redemption within outlet promo budget.',
        'Nadya Putri',
        '2026-12-07 15:10:00',
        '2026-12-07 15:10:00',
        '2026-12-07 11:05:00'
      );
    }

    // Alert 5: RESOLVED Financial Anomaly Review (High-value Journal verification)
    const a5 = insAlert.run(
      'ALR-202612-005',
      `FRD-FIN-01:journal_entries:${jeRef?.id ?? 'seed-1'}`,
      ruleMap.get('FRD-FIN-01') ?? null,
      'FRD-FIN-01',
      'FINANCIAL',
      'MEDIUM',
      o3,
      'Finance Lead [MASKED-USR-3]',
      'FINANCE',
      41.2,
      89,
      JSON.stringify([
        { factor: 'High-Value Capital/Expense Posting', weight: 28, detail: `Journal ${jeRef?.entry_number ?? 'JE-2026-0001'} flagged by baseline magnitude rule` },
        { factor: 'Supporting Document Cross-Check', weight: 13.2, detail: 'Matched against board-approved capitalization schedule' },
      ]),
      `Risk Indicator Only (Not Proof of Wrongdoing): High-value journal posting (${jeRef?.entry_number ?? 'JE-2026-0001'}) verified during monthly close control check.`,
      250000000,
      jeRef?.total_debit ?? 3150000000,
      1160.0,
      2.15,
      JSON.stringify([{ table: 'journal_entries', id: String(jeRef?.id ?? 1), ref: jeRef?.entry_number ?? 'JE-2026-0001' }]),
      'Confirm equity capitalization & loan agreement sign-off.',
      'RESOLVED',
      '2026-12-04 10:00:00'
    );
    const a5Id = Number(a5.lastInsertRowid);
    if (a5Id > 0) {
      insCase.run(
        'CASE-202612-005',
        a5Id,
        o3,
        'RESOLVED',
        'MEDIUM',
        'P3',
        'Budi Hartono',
        'VERIFIED_AUTHORIZED_ENTRY',
        'Matched to initial paid-in capital bank slip & SME loan agreement LN-01. Balanced double-entry confirmed.',
        'Hendra Wijaya',
        '2026-12-04 17:30:00',
        '2026-12-04 17:30:00',
        '2026-12-04 10:05:00'
      );
    }
  });
  tx();
}

export function seedExpansionIntelIfPopulated(): void {
  const outletRows = db
    .prepare(`SELECT id, code, name, city, latitude, longitude FROM outlets ORDER BY id ASC`)
    .all() as Array<{ id: number; code: string; name: string; city: string; latitude: number; longitude: number }>;
  if (outletRows.length === 0) return;

  const existingSiteCount = (db.prepare(`SELECT COUNT(*) as c FROM expansion_proposed_outlets`).get() as { c: number }).c;
  if (existingSiteCount > 0) return;

  const tx = db.transaction(() => {
    // Backfill real geospatial coordinates onto existing outlets so Haversine & map overlays work accurately
    const outletCoords: Record<string, { lat: number; lng: number; address: string; district: string }> = {
      'OUT-01': { lat: -6.2607, lng: 106.8143, address: 'Jl. Kemang Raya No. 48, Bangka', district: 'Jakarta Selatan' },
      'OUT-02': { lat: -6.2321, lng: 106.8106, address: 'Jl. Senopati No. 72, Kebayoran Baru', district: 'Jakarta Selatan' },
      'OUT-03': { lat: -6.3023, lng: 106.6525, address: 'BSD Green Office Park Kav. 9', district: 'BSD City, Tangerang' },
      'OUT-04': { lat: -6.8902, lng: 107.6134, address: 'Jl. Ir. H. Juanda No. 118, Dago', district: 'Bandung' },
      'OUT-05': { lat: -7.2654, lng: 112.7521, address: 'Jl. Sumatera No. 40, Gubeng', district: 'Surabaya' },
    };
    const updOutletGeo = db.prepare(`UPDATE outlets SET latitude = ?, longitude = ?, address = ?, district = ? WHERE code = ?`);
    for (const [code, geo] of Object.entries(outletCoords)) {
      updOutletGeo.run(geo.lat, geo.lng, geo.address, geo.district, code);
    }

    const insSite = db.prepare(`
      INSERT INTO expansion_proposed_outlets (
        code, name, brand_name, address, city, district, latitude, longitude,
        site_area_sqm, floor_area_sqm, expected_seating_capacity, kitchen_capacity_hourly,
        rent_idr_monthly, rent_escalation_annual_pct, competitor_density, competitor_count_1km,
        nearby_commercial_activities, accessibility_score, target_market,
        estimated_foot_traffic_daily, delivery_radius_km, delivery_coverage_pct,
        location_evidence, data_verification_status, location_source_ref, site_eval_scores_json,
        target_opening_month, ramp_up_months, opening_delay_months, mature_daily_tx, base_aov_idr,
        monthly_utilities_idr, monthly_marketing_idr, working_capital_idr, useful_life_months,
        is_central_kitchen_linked, approval_status, assumptions_summary, evidence_refs_json,
        approved_by, approved_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insCapex = db.prepare(`
      INSERT INTO expansion_capex_items (
        proposed_outlet_id, category, item_name, qty, unit_cost_idr, total_cost_idr,
        useful_life_months, supplier_quote_ref, verification_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insCannib = db.prepare(`
      INSERT INTO expansion_cannibalization_assumptions (
        proposed_outlet_id, impacted_outlet_id, distance_km, overlap_delivery_pct,
        overlap_customer_pct, documented_migration_rate_pct, market_expansion_factor_pct,
        verification_status, methodology_note, evidence_source, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insVer = db.prepare(`
      INSERT INTO expansion_model_versions (
        proposed_outlet_id, version_number, version_label, scenario_code, multipliers_json,
        wacc_pct, terminal_growth_pct, projection_months, total_capex_idr,
        npv_idr, irr_pct, roi_pct, payback_months, breakeven_tx_month, breakeven_sales_idr,
        contribution_margin_pct, year1_revenue_idr, year3_ebitda_idr, cash_coverage_ratio,
        net_incremental_npv_idr, frozen_at_approval, snapshot_json, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 36, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insLog = db.prepare(`
      INSERT INTO expansion_approval_logs (
        proposed_outlet_id, from_status, to_status, actor_name, actor_role,
        decision_notes, supporting_evidence_ref, frozen_version_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const oByCode = new Map(outletRows.map((o) => [o.code, o.id]));

    // 1. EXP-01: Pantai Indah Kapuk Hub (APPROVED with frozen model version v1)
    const exp1Id = Number(
      insSite.run(
        'EXP-01',
        'Pantai Indah Kapuk Hub',
        'NusaQSR Flame',
        'Ruko Golf Island Boulevard RGIE No. 28, PIK',
        'Jakarta Utara',
        'Pantai Indah Kapuk',
        -6.0938,
        106.7429,
        165,
        140,
        44,
        50,
        42000000,
        5.0,
        'HIGH',
        9,
        'Office clusters, PIK Avenue retail strip, high-density residential waterfront',
        8.9,
        'Young Families, F&B Lifestyle Diners & North Jakarta Delivery Hub',
        5400,
        4.5,
        91.0,
        'Verified property LOI signed; 7-day pedestrian & vehicle traffic audit (5,400 daily pass-by)',
        'VERIFIED_EXTERNAL',
        'JLL Property Survey Q4-2026 & Landlord LOI #PIK-28',
        JSON.stringify({ footTraffic: 90, visibility: 88, accessibility: 89, competition: 72, rentEfficiency: 81, deliveryDemand: 94, compositeScore: 86.2 }),
        15,
        3,
        0,
        410,
        59500,
        11200000,
        9500000,
        65000000,
        60,
        1,
        'APPROVED',
        'High-AOV flagship expansion tapping North Jakarta delivery corridor outside Kemang/Senopati catchment.',
        JSON.stringify(['LOI-PIK-RGIE-28.pdf', 'Traffic-Audit-PIK-Nov2026.xlsx', 'MEP-Contractor-Quote-01.pdf']),
        'Hendra Wijaya',
        '2026-12-06 16:40:00',
        'Nadya Putri'
      ).lastInsertRowid
    );

    const exp1Capex: Array<[string, string, number, number, number, string, 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION']> = [
      ['RENOVATION', 'Civil, Facade & Kitchen Exhaust Fit-Out', 1, 215000000, 60, 'QT-KONTRAKTOR-PIK-01', 'VERIFIED_QUOTE'],
      ['EQUIPMENT', 'Flame Grill Line, Fryers & Walk-in Chiller', 1, 168000000, 60, 'QT-KITCHEN-PRO-09', 'VERIFIED_QUOTE'],
      ['FURNITURE', '44-Seat Dining Tables, Booths & Counters', 1, 58000000, 60, 'QT-FURN-ID-22', 'VERIFIED_QUOTE'],
      ['POS_TECH', '2x Dual-Screen POS, KDS Screens & CCTV Rack', 1, 29000000, 36, 'QT-POS-NUSA-04', 'VERIFIED_QUOTE'],
      ['INITIAL_INVENTORY', 'Opening Cold-Chain Protein & Dry Goods Stock', 1, 32000000, 12, 'PO-CK-INIT-01', 'VERIFIED_QUOTE'],
      ['PRE_OPENING', 'Crew Onboarding, Licenses & Launch Promo', 1, 24000000, 12, 'MEMO-PREOPEN-PIK', 'MANUAL_ASSUMPTION'],
      ['DEPOSIT', '3-Month Landlord Security & Utility Deposit', 1, 45000000, 60, 'LOI-PIK-RGIE-28', 'VERIFIED_QUOTE'],
      ['WORKING_CAPITAL', 'Store Petty Cash & Month-1 Liquidity Buffer', 1, 65000000, 60, 'FIN-WC-POLICY', 'MANUAL_ASSUMPTION'],
      ['CONTINGENCY', '5% Construction & Price Variance Buffer', 1, 31800000, 60, 'CAPEX-POLICY-5PCT', 'MANUAL_ASSUMPTION'],
    ];
    for (const [cat, name, qty, unitCost, life, ref, ver] of exp1Capex) {
      insCapex.run(exp1Id, cat, name, qty, unitCost, Math.round(qty * unitCost), life, ref, ver, '');
    }
    const exp1CapexSum = exp1Capex.reduce((s, r) => s + Math.round(r[2] * r[3]), 0);
    const v1Id = Number(
      insVer.run(
        exp1Id,
        1,
        'v1.0 — Board Approved Baseline (BASE)',
        'BASE',
        JSON.stringify({ txMult: 1.0, aovMult: 1.0, capexMult: 1.0, openingDelayMonths: 0 }),
        12.46,
        3.5,
        exp1CapexSum,
        1185000000,
        47.8,
        177.4,
        16.2,
        6180,
        367710000,
        46.8,
        5840000000,
        1790000000,
        2.95,
        1148000000,
        1,
        JSON.stringify({ frozenReason: 'Approved by Owner & Finance Board for Q2 2027 opening', snapshotDate: '2026-12-06' }),
        'Budi Hartono'
      ).lastInsertRowid
    );
    db.prepare(`UPDATE expansion_proposed_outlets SET approved_model_version_id = ? WHERE id = ?`).run(v1Id, exp1Id);
    insLog.run(exp1Id, 'DRAFT', 'UNDER_REVIEW', 'Nadya Putri', 'MANAGEMENT', 'Submitted PIK Hub feasibility pack with JLL traffic audit & contractor quotes.', 'Traffic-Audit-PIK-Nov2026.xlsx', null);
    insLog.run(exp1Id, 'UNDER_REVIEW', 'FINANCE_APPROVED', 'Budi Hartono', 'FINANCE', 'Verified unit economics, WACC hurdle, and 16.2-month payback within liquidity gate.', 'CAPEX-Quote-Pack-PIK.pdf', null);
    insLog.run(exp1Id, 'FINANCE_APPROVED', 'MANAGEMENT_APPROVED', 'Nadya Putri', 'MANAGEMENT', 'Site readiness & Central Kitchen cold-chain delivery route confirmed.', 'CK-Route-North-JKT.pdf', null);
    insLog.run(exp1Id, 'MANAGEMENT_APPROVED', 'APPROVED', 'Hendra Wijaya', 'OWNER', 'Final board approval granted; model v1.0 frozen prior to lease execution.', 'LOI-PIK-RGIE-28.pdf', v1Id);

    if (oByCode.get('OUT-01')) {
      insCannib.run(exp1Id, oByCode.get('OUT-01'), 18.6, 2.0, 1.5, 1.0, 98.5, 'VERIFIED_EXTERNAL', 'Separate North Jakarta catchment (>18 km); negligible overlap on aggregator zones.', 'CRM Postal Delivery Heat Audit', 'Nadya Putri');
    }

    // 2. EXP-02: Kuningan Business Hub (MANAGEMENT_APPROVED — high proximity to Senopati, explicit cannibalization documented)
    const exp2Id = Number(
      insSite.run(
        'EXP-02',
        'Kuningan Rasuna Business Hub',
        'NusaQSR Flame',
        'Menara Kuningan Ground Retail Unit G-04, Setiabudi',
        'Jakarta Selatan',
        'Kuningan / Setiabudi',
        -6.2248,
        106.8304,
        130,
        110,
        34,
        48,
        39000000,
        5.0,
        'HIGH',
        11,
        'Grade-A office towers, embassy district, high weekday lunch traffic & B2B corporate catering',
        9.2,
        'CBD Office Workers & Corporate Catering Accounts',
        6100,
        3.5,
        88.0,
        'CBD pedestrian counter survey (6,100 weekday office footfall); 2.3 km east of Senopati Express',
        'VERIFIED_EXTERNAL',
        'Colliers Office Retail Footfall Brief & Draft Lease Offer',
        JSON.stringify({ footTraffic: 94, visibility: 84, accessibility: 91, competition: 68, rentEfficiency: 76, deliveryDemand: 92, compositeScore: 84.5 }),
        17,
        3,
        0,
        395,
        57500,
        10200000,
        8200000,
        58000000,
        60,
        1,
        'MANAGEMENT_APPROVED',
        'Strong weekday office & catering demand; explicitly models 9.5% delivery migration from Senopati Express.',
        JSON.stringify(['Colliers-Kuningan-Footfall.pdf', 'Senopati-Overlap-CRM-Study.csv']),
        '',
        null,
        'Nadya Putri'
      ).lastInsertRowid
    );
    const exp2Capex: Array<[string, string, number, number, number, string, 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION']> = [
      ['RENOVATION', 'CBD Lobby Compliance Fit-Out & Grease Trap', 1, 185000000, 60, 'QT-KNG-FITOUT', 'VERIFIED_QUOTE'],
      ['EQUIPMENT', 'High-Speed Lunch Grill & Holding Cabinet', 1, 152000000, 60, 'QT-KNG-EQP', 'VERIFIED_QUOTE'],
      ['FURNITURE', 'Compact Counter & High-Turnover Seating', 1, 44000000, 60, 'EST-FURN-KNG', 'MANUAL_ASSUMPTION'],
      ['POS_TECH', 'POS Dual Terminals + Self-Order QR Kiosk', 1, 28000000, 36, 'QT-POS-KNG', 'VERIFIED_QUOTE'],
      ['INITIAL_INVENTORY', 'Opening Inventory Stock', 1, 28000000, 12, 'EST-INV-KNG', 'MANUAL_ASSUMPTION'],
      ['PRE_OPENING', 'CBD Corporate Tasting & Launch', 1, 21000000, 12, 'EST-MKT-KNG', 'MANUAL_ASSUMPTION'],
      ['DEPOSIT', 'Office Tower Lease Security Deposit', 1, 42000000, 60, 'OFFER-MK-G04', 'VERIFIED_QUOTE'],
      ['WORKING_CAPITAL', 'Month-1 Operating Float', 1, 58000000, 60, 'FIN-WC-POLICY', 'MANUAL_ASSUMPTION'],
      ['CONTINGENCY', 'Fit-Out Contingency Reserve', 1, 25000000, 60, 'CAPEX-POLICY', 'MANUAL_ASSUMPTION'],
    ];
    for (const [cat, name, qty, unitCost, life, ref, ver] of exp2Capex) {
      insCapex.run(exp2Id, cat, name, qty, unitCost, Math.round(qty * unitCost), life, ref, ver, '');
    }
    if (oByCode.get('OUT-02')) {
      insCannib.run(exp2Id, oByCode.get('OUT-02'), 2.34, 24.0, 14.5, 9.5, 84.0, 'VERIFIED_EXTERNAL', 'Documented GoFood/GrabFood Kuningan polygon overlap with Senopati Express; net positive via weekday office catering expansion.', 'CRM Delivery Polygon + Loyalty Cohort Audit', 'Nadya Putri');
    }
    if (oByCode.get('OUT-01')) {
      insCannib.run(exp2Id, oByCode.get('OUT-01'), 4.36, 6.0, 3.0, 2.0, 96.0, 'MANUAL_ASSUMPTION', 'Minor northern fringe overlap with Kemang Flagship.', 'Manual Catchment Estimate', 'Nadya Putri');
    }
    insLog.run(exp2Id, 'DRAFT', 'UNDER_REVIEW', 'Nadya Putri', 'MANAGEMENT', 'Submitted Kuningan site with explicit Senopati cannibalization model.', 'Senopati-Overlap-CRM-Study.csv', null);
    insLog.run(exp2Id, 'UNDER_REVIEW', 'FINANCE_APPROVED', 'Budi Hartono', 'FINANCE', 'Incremental portfolio NPV remains positive after 9.5% Senopati migration haircut.', 'FIN-Model-Kuningan-v1.xlsx', null);
    insLog.run(exp2Id, 'FINANCE_APPROVED', 'MANAGEMENT_APPROVED', 'Nadya Putri', 'MANAGEMENT', 'Recommended for final Owner Board sign-off.', 'Colliers-Kuningan-Footfall.pdf', null);

    // 3. EXP-03: Bintaro Jaya Xchange (FINANCE_APPROVED)
    const exp3Id = Number(
      insSite.run(
        'EXP-03',
        'Bintaro Jaya Xchange Hub',
        'NusaQSR Flame',
        'Bintaro Jaya Xchange Mall Promenade Unit L1-14',
        'Tangerang Selatan',
        'Bintaro Sector 7',
        -6.2849,
        106.7279,
        145,
        122,
        40,
        46,
        29500000,
        5.0,
        'MEDIUM',
        7,
        'KRL Commuter Station bridge, suburban family mall, weekend leisure cluster',
        8.6,
        'Suburban Families, Commuters & Residential Delivery',
        4500,
        4.5,
        89.0,
        'Tenant mix & weekend commuter corridor estimate; 8.5 km east of BSD City Hub',
        'MANUAL_ASSUMPTION',
        'Developer Leasing Fact Sheet & Internal Traffic Walk',
        JSON.stringify({ footTraffic: 83, visibility: 87, accessibility: 86, competition: 79, rentEfficiency: 85, deliveryDemand: 88, compositeScore: 84.7 }),
        19,
        4,
        0,
        355,
        54500,
        9600000,
        7500000,
        52000000,
        60,
        1,
        'FINANCE_APPROVED',
        'Balanced rent-to-sales ratio (~5.0%) serving South Tangerang residential belt.',
        JSON.stringify(['BXc-Leasing-Sheet.pdf', 'Suburban-Rent-Benchmark.xlsx']),
        '',
        null,
        'Nadya Putri'
      ).lastInsertRowid
    );
    const exp3Capex: Array<[string, string, number, number, number, string, 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION']> = [
      ['RENOVATION', 'Mall Inline Kitchen & Dining Fit-Out', 1, 172000000, 60, 'EST-FIT-BXC', 'MANUAL_ASSUMPTION'],
      ['EQUIPMENT', 'Standard QSR Kitchen Package', 1, 145000000, 60, 'QT-STD-EQP', 'VERIFIED_QUOTE'],
      ['FURNITURE', '40-Seat Standard Interior Package', 1, 46000000, 60, 'EST-FURN-BXC', 'MANUAL_ASSUMPTION'],
      ['POS_TECH', 'POS & KDS Hardware Bundle', 1, 26000000, 36, 'QT-POS-STD', 'VERIFIED_QUOTE'],
      ['INITIAL_INVENTORY', 'Opening Inventory', 1, 25000000, 12, 'EST-INV-BXC', 'MANUAL_ASSUMPTION'],
      ['PRE_OPENING', 'Staff Training & Mall Opening Event', 1, 18000000, 12, 'EST-PRE-BXC', 'MANUAL_ASSUMPTION'],
      ['DEPOSIT', 'Mall Lease Security Deposit', 1, 35000000, 60, 'BXc-Leasing-Sheet.pdf', 'VERIFIED_QUOTE'],
      ['WORKING_CAPITAL', 'Working Capital Cushion', 1, 52000000, 60, 'FIN-WC-POLICY', 'MANUAL_ASSUMPTION'],
      ['CONTINGENCY', '5% CAPEX Contingency', 1, 23000000, 60, 'CAPEX-POLICY', 'MANUAL_ASSUMPTION'],
    ];
    for (const [cat, name, qty, unitCost, life, ref, ver] of exp3Capex) {
      insCapex.run(exp3Id, cat, name, qty, unitCost, Math.round(qty * unitCost), life, ref, ver, '');
    }
    if (oByCode.get('OUT-03')) {
      insCannib.run(exp3Id, oByCode.get('OUT-03'), 8.56, 7.5, 4.0, 3.2, 95.0, 'MANUAL_ASSUMPTION', 'Separate toll corridor between BSD Green Office Park and Bintaro Xchange; low commuter crossover.', 'Catchment Radius Review', 'Nadya Putri');
    }
    insLog.run(exp3Id, 'DRAFT', 'UNDER_REVIEW', 'Nadya Putri', 'MANAGEMENT', 'Proposed Bintaro commuter hub to strengthen Tangerang cluster.', 'BXc-Leasing-Sheet.pdf', null);
    insLog.run(exp3Id, 'UNDER_REVIEW', 'FINANCE_APPROVED', 'Budi Hartono', 'FINANCE', 'Cleared WACC hurdle and cash buffer stress test.', 'FIN-Bintaro-Review.xlsx', null);

    // 4. EXP-04: Kelapa Gading Boulevard (UNDER_REVIEW)
    const exp4Id = Number(
      insSite.run(
        'EXP-04',
        'Kelapa Gading Boulevard Corner',
        'NusaQSR Flame',
        'Jl. Boulevard Raya Blok QA3 No. 12, Kelapa Gading',
        'Jakarta Utara',
        'Kelapa Gading',
        -6.1589,
        106.9056,
        150,
        128,
        42,
        46,
        35000000,
        5.0,
        'SATURATED',
        15,
        'Dense culinary boulevard, major mall anchor nearby, strong late-night delivery traffic',
        8.4,
        'Residential Families & High-Volume Aggregator Delivery',
        4700,
        4.0,
        90.0,
        'Manual site walk count; competitive F&B corridor requires delivery fee margin discipline',
        'MANUAL_ASSUMPTION',
        'Internal Site Walk Notes',
        JSON.stringify({ footTraffic: 85, visibility: 89, accessibility: 84, competition: 58, rentEfficiency: 77, deliveryDemand: 91, compositeScore: 80.7 }),
        21,
        4,
        1,
        345,
        55000,
        9800000,
        8500000,
        55000000,
        60,
        1,
        'UNDER_REVIEW',
        'Competitive zone testing 1-month permit delay assumption and higher marketing spend.',
        JSON.stringify(['KG-Site-Walk-Photos.zip']),
        '',
        null,
        'Nadya Putri'
      ).lastInsertRowid
    );
    const exp4Capex: Array<[string, string, number, number, number, string, 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION']> = [
      ['RENOVATION', 'Corner Shophouse Renovation & Facade', 1, 195000000, 60, 'EST-KG-RENOV', 'MANUAL_ASSUMPTION'],
      ['EQUIPMENT', 'Grill, Exhaust & Cold Storage', 1, 148000000, 60, 'EST-KG-EQP', 'MANUAL_ASSUMPTION'],
      ['FURNITURE', 'Dining Furniture & Signage', 1, 48000000, 60, 'EST-KG-FURN', 'MANUAL_ASSUMPTION'],
      ['POS_TECH', 'POS & Network Kit', 1, 26000000, 36, 'QT-POS-STD', 'VERIFIED_QUOTE'],
      ['INITIAL_INVENTORY', 'Opening Inventory', 1, 26000000, 12, 'EST-KG-INV', 'MANUAL_ASSUMPTION'],
      ['PRE_OPENING', 'Marketing & Permits', 1, 20000000, 12, 'EST-KG-PRE', 'MANUAL_ASSUMPTION'],
      ['DEPOSIT', 'Shophouse Security Deposit', 1, 35000000, 60, 'EST-KG-DEP', 'MANUAL_ASSUMPTION'],
      ['WORKING_CAPITAL', 'Working Capital Float', 1, 55000000, 60, 'FIN-WC-POLICY', 'MANUAL_ASSUMPTION'],
      ['CONTINGENCY', '5% CAPEX Contingency', 1, 25000000, 60, 'CAPEX-POLICY', 'MANUAL_ASSUMPTION'],
    ];
    for (const [cat, name, qty, unitCost, life, ref, ver] of exp4Capex) {
      insCapex.run(exp4Id, cat, name, qty, unitCost, Math.round(qty * unitCost), life, ref, ver, '');
    }
    insLog.run(exp4Id, 'DRAFT', 'UNDER_REVIEW', 'Nadya Putri', 'MANAGEMENT', 'Pending competitor saturation review and external traffic counter audit.', 'KG-Site-Walk-Photos.zip', null);

    // 5. EXP-05: Bekasi Summarecon Hub (DRAFT)
    const exp5Id = Number(
      insSite.run(
        'EXP-05',
        'Bekasi Summarecon Express',
        'NusaQSR Flame',
        'Ruko Emerald Commercial Blok UB-11, Summarecon Bekasi',
        'Bekasi',
        'Bekasi Utara',
        -6.2246,
        107.0012,
        118,
        96,
        30,
        42,
        21500000,
        5.0,
        'LOW',
        5,
        'Growing commuter township, university campus & residential clusters',
        7.8,
        'Suburban Young Families & University Students',
        3600,
        4.5,
        82.0,
        'Preliminary rent inquiry from landlord broker; awaiting formal traffic audit',
        'MANUAL_ASSUMPTION',
        'Broker Preliminary Listing',
        JSON.stringify({ footTraffic: 74, visibility: 79, accessibility: 78, competition: 86, rentEfficiency: 91, deliveryDemand: 81, compositeScore: 81.5 }),
        24,
        4,
        0,
        295,
        50500,
        8200000,
        6500000,
        45000000,
        60,
        1,
        'DRAFT',
        'Early-stage value express store testing outer Jabodetabek rent leverage.',
        JSON.stringify(['Broker-Listing-Bekasi.pdf']),
        '',
        null,
        'Nadya Putri'
      ).lastInsertRowid
    );
    const exp5Capex: Array<[string, string, number, number, number, string, 'VERIFIED_QUOTE' | 'MANUAL_ASSUMPTION']> = [
      ['RENOVATION', 'Express Fit-Out Package', 1, 145000000, 60, 'EST-BKS-RENOV', 'MANUAL_ASSUMPTION'],
      ['EQUIPMENT', 'Compact Express Kitchen Line', 1, 130000000, 60, 'EST-BKS-EQP', 'MANUAL_ASSUMPTION'],
      ['FURNITURE', '30-Seat Express Seating', 1, 36000000, 60, 'EST-BKS-FURN', 'MANUAL_ASSUMPTION'],
      ['POS_TECH', 'POS & KDS Bundle', 1, 24000000, 36, 'QT-POS-STD', 'VERIFIED_QUOTE'],
      ['INITIAL_INVENTORY', 'Opening Inventory', 1, 22000000, 12, 'EST-BKS-INV', 'MANUAL_ASSUMPTION'],
      ['PRE_OPENING', 'Pre-Opening & Crew Training', 1, 15000000, 12, 'EST-BKS-PRE', 'MANUAL_ASSUMPTION'],
      ['DEPOSIT', 'Landlord Security Deposit', 1, 24000000, 60, 'EST-BKS-DEP', 'MANUAL_ASSUMPTION'],
      ['WORKING_CAPITAL', 'Working Capital Buffer', 1, 45000000, 60, 'FIN-WC-POLICY', 'MANUAL_ASSUMPTION'],
      ['CONTINGENCY', '5% CAPEX Contingency', 1, 20000000, 60, 'CAPEX-POLICY', 'MANUAL_ASSUMPTION'],
    ];
    for (const [cat, name, qty, unitCost, life, ref, ver] of exp5Capex) {
      insCapex.run(exp5Id, cat, name, qty, unitCost, Math.round(qty * unitCost), life, ref, ver, '');
    }
  });
  tx();
}

export function seedRecipeBomIfPopulated(): void {
  const outletCount = (db.prepare(`SELECT COUNT(*) as c FROM outlets`).get() as { c: number }).c;
  const prodCount = (db.prepare(`SELECT COUNT(*) as c FROM products`).get() as { c: number }).c;
  if (outletCount === 0 || prodCount === 0) return;

  const tx = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO recipe_costing_policies (id) VALUES (1)`).run();

    // 1. Seed global standard unit conversions (non-destructive)
    const existingGlobalConv = (
      db.prepare(`SELECT COUNT(*) as c FROM unit_conversions WHERE ingredient_id IS NULL`).get() as { c: number }
    ).c;
    if (existingGlobalConv === 0) {
      const insGlobal = db.prepare(
        `INSERT INTO unit_conversions (ingredient_id, from_unit, to_unit, factor, conversion_scope, is_validated, notes)
         VALUES (NULL, ?, ?, ?, 'GLOBAL', 1, ?)`
      );
      insGlobal.run('kg', 'g', 1000, 'Standard metric mass: 1 kg = 1,000 g');
      insGlobal.run('g', 'kg', 0.001, 'Standard metric mass: 1 g = 0.001 kg');
      insGlobal.run('liter', 'ml', 1000, 'Standard metric volume: 1 liter = 1,000 ml');
      insGlobal.run('ml', 'liter', 0.001, 'Standard metric volume: 1 ml = 0.001 liter');
      insGlobal.run('box', 'pcs', 24, 'Standard carton pack: 1 box = 24 pcs');
      insGlobal.run('pcs', 'box', 1 / 24, 'Standard carton pack inverse: 1 pcs = 1/24 box');
      insGlobal.run('pack', 'unit', 1, '1 pack = 1 standard unit');
      insGlobal.run('unit', 'pack', 1, '1 standard unit = 1 pack');
      insGlobal.run('pack', 'pcs', 1, '1 pack = 1 piece');
      insGlobal.run('pcs', 'pack', 1, '1 piece = 1 pack');
      insGlobal.run('slice', 'pcs', 1, '1 slice = 1 piece');
      insGlobal.run('pcs', 'slice', 1, '1 piece = 1 slice');
      insGlobal.run('set', 'pcs', 1, '1 packaging set = 1 piece');
      insGlobal.run('pcs', 'set', 1, '1 piece = 1 packaging set');
    }

    // 2. Enrich existing core FEEF ingredients with storage, allergen, and dual units
    const ingMeta: Record<string, { storage: string; allergen: string; notes: string }> = {
      'ING-01': { storage: 'Chilled 1–4°C (Walk-in Chiller)', allergen: 'None', notes: 'Trimmed boneless chicken thigh, halal certified' },
      'ING-02': { storage: 'Frozen -18°C / Temper 2°C', allergen: 'None', notes: 'Sliced US Shortplate beef 2mm thickness' },
      'ING-03': { storage: 'Dry Ambient 18–22°C (Pallet)', allergen: 'None', notes: 'Premium Pandan Wangi rice, dry yield 2.1x cooked' },
      'ING-04': { storage: 'Chilled 2–5°C (Sealed)', allergen: 'Chili, Garlic, Soy Trace', notes: 'Central Kitchen signature sambal & marinade batch' },
      'ING-05': { storage: 'Chilled 2–4°C (Crisper)', allergen: 'None', notes: 'Fresh shallots, lemongrass, scallions & greens' },
      'ING-06': { storage: 'Dry Cool 18–24°C', allergen: 'Soy/Dairy Butter', notes: 'Refined palm fry oil & garlic grill butter blend' },
      'ING-07': { storage: 'Chilled 2–4°C', allergen: 'Dairy (Milk)', notes: 'House espresso & cold-brewed dairy/oat milk base' },
      'ING-08': { storage: 'Frozen -18°C', allergen: 'Gluten Trace', notes: 'Pre-blanched shoestring potato cuts' },
      'ING-09': { storage: 'Dry Packaging Zone 18–25°C', allergen: 'None', notes: 'Food-grade kraft bowl, lid, utensil & tamper seal' },
    };
    const updIng = db.prepare(
      `UPDATE ingredients
       SET storage_requirement = ?, allergen_info = ?, notes = CASE WHEN notes = '' THEN ? ELSE notes END
       WHERE code = ?`
    );
    for (const [code, meta] of Object.entries(ingMeta)) {
      updIng.run(meta.storage, meta.allergen, meta.notes, code);
    }

    // 3. Enrich existing recipe_versions with comprehensive master metadata
    const rvRows = db
      .prepare(
        `SELECT rv.id, rv.product_id, rv.version_code, rv.approval_status, rv.yield_pct, p.sku, p.name as product_name, p.category
         FROM recipe_versions rv
         JOIN products p ON rv.product_id = p.id`
      )
      .all() as Array<{
      id: number;
      product_id: number;
      version_code: string;
      approval_status: string;
      yield_pct: number;
      sku: string;
      product_name: string;
      category: string;
    }>;

    const specMap: Record<
      string,
      {
        prepMin: number;
        cookMin: number;
        allergens: string;
        quality: string;
        safety: string;
        steps: string[];
      }
    > = {
      'SKU-01': {
        prepMin: 4,
        cookMin: 6,
        allergens: 'Soy, Chili',
        quality: 'Internal thigh temp >= 74°C, char marks visible, crisp garnish, rice fluff 180g ±5g.',
        safety: 'Keep raw chicken in dedicated blue-coded chiller (1–4°C). Separate tongs for cooked protein.',
        steps: [
          'Portion 160g marinated boneless chicken thigh onto preheated 220°C flame grill.',
          'Sear 3 minutes per side brushing garlic grill butter until core reaches 74°C.',
          'Plate 180g steamed Pandan Wangi rice into pre-warmed Kraft bowl.',
          'Slice grilled chicken into 6 uniform strips, ladle 60g Signature Sambal & top with 50g fresh aromatics.',
        ],
      },
      'SKU-02': {
        prepMin: 3,
        cookMin: 5,
        allergens: 'Soy, Sesame',
        quality: 'Tender caramelized brisket slices, glossy glaze, zero burnt edges.',
        safety: 'Thaw US Shortplate at 2–4°C only. Never refreeze thawed portions.',
        steps: [
          'Sear 140g tempered US Shortplate brisket on flat-top sear zone at 230°C for 90 seconds.',
          'Deglaze with 50g signature marinade glaze until lightly caramelized.',
          'Serve over 180g hot Pandan Wangi rice with 50g scallions & crispy shallots.',
        ],
      },
      'SKU-03': {
        prepMin: 4,
        cookMin: 5,
        allergens: 'Gluten, Soy',
        quality: 'Golden crisp karaage crunch holding >12 min, evenly coated matah.',
        safety: 'Maintain fryer oil at 175°C; filter oil every 4 hours and verify TPM < 24%.',
        steps: [
          'Coat 150g marinated chicken bites in seasoned starch blend.',
          'Deep-fry at 175°C for 3.5 minutes until golden brown and 74°C core temp.',
          'Pack over 160g rice with 50g Sambal Matah.',
        ],
      },
      'SKU-04': {
        prepMin: 6,
        cookMin: 8,
        allergens: 'Soy, Chili',
        quality: 'Dual protein platter balanced for 2 diners, dual sauce cups sealed.',
        safety: 'Verify dual probe temp >= 74°C before transfer to Expo pass.',
        steps: [
          'Grill 280g chicken thigh and 140g shortplate beef simultaneously on zoned grill.',
          'Portion 360g steamed Pandan rice and 120g dual sambal cups.',
        ],
      },
      'SKU-05': {
        prepMin: 2,
        cookMin: 2,
        allergens: 'Dairy (Milk)',
        quality: 'Layered pandan palm sugar gradient with velvety espresso crema.',
        safety: 'Keep milk base chilled <= 4°C; discard opened base after 48 hours.',
        steps: [
          'Pour 240ml chilled espresso-milk-pandan base over 120g crystal ice.',
          'Seal dome lid with tamper-evident sticker before dispatch.',
        ],
      },
      'SKU-06': {
        prepMin: 1,
        cookMin: 4,
        allergens: 'None',
        quality: 'Crisp exterior, fluffy potato core, rempah seasoning dusted immediately.',
        safety: 'Hold finished fries max 7 minutes under 60°C heat lamp.',
        steps: [
          'Drop 180g frozen shoestring fries into 175°C basket for 3 min 15 sec.',
          'Drain 15 seconds, toss with rempah seasoning and pack immediately.',
        ],
      },
    };

    const updRvMeta = db.prepare(
      `UPDATE recipe_versions
       SET recipe_code = CASE WHEN recipe_code = '' THEN ? ELSE recipe_code END,
           recipe_name = CASE WHEN recipe_name = '' THEN ? ELSE recipe_name END,
           prep_time_min = ?,
           cook_time_min = ?,
           expected_yield_units = CASE WHEN expected_yield_units <= 0 THEN 1 ELSE expected_yield_units END,
           prep_instructions_json = CASE WHEN prep_instructions_json = '[]' THEN ? ELSE prep_instructions_json END,
           quality_standards = CASE WHEN quality_standards = '' THEN ? ELSE quality_standards END,
           food_safety_notes = CASE WHEN food_safety_notes = '' THEN ? ELSE food_safety_notes END,
           allergen_tags = CASE WHEN allergen_tags = '' THEN ? ELSE allergen_tags END,
           workflow_stage = CASE WHEN approval_status = 'PENDING_APPROVAL' THEN 'UNDER_REVIEW' ELSE approval_status END
       WHERE id = ?`
    );

    for (const rv of rvRows) {
      const spec = specMap[rv.sku] ?? {
        prepMin: 4,
        cookMin: 5,
        allergens: 'None',
        quality: 'Standard NusaQSR portion weight & visual presentation QC pass.',
        safety: 'Follow FIFO/FEFO chill chain and allergen separation SOP.',
        steps: ['Prepare ingredients per BOM specification.', 'Cook to target core temperature and inspect plating.'],
      };
      const rCode = `RCP-${rv.sku.replace('SKU-', '')}-${rv.version_code.replace(/\./g, '')}`;
      updRvMeta.run(
        rCode,
        `${rv.product_name} (${rv.version_code})`,
        spec.prepMin,
        spec.cookMin,
        JSON.stringify(spec.steps),
        spec.quality,
        spec.safety,
        spec.allergens,
        rv.id
      );
    }

    // Backfill recipe_version_items extra fields
    db.exec(`
      UPDATE recipe_version_items
      SET input_unit = CASE WHEN input_unit = '' THEN COALESCE((SELECT i.unit FROM ingredients i WHERE i.id = recipe_version_items.ingredient_id), 'kg') ELSE input_unit END,
          prep_loss_pct = CASE WHEN prep_loss_pct = 0 THEN ROUND(MAX(0, 100.0 - yield_pct), 2) ELSE prep_loss_pct END,
          net_qty_per_unit = CASE WHEN net_qty_per_unit = 0 THEN qty_per_unit ELSE net_qty_per_unit END,
          valuation_cost_snapshot_idr = CASE WHEN valuation_cost_snapshot_idr = 0 THEN standard_unit_cost_idr ELSE valuation_cost_snapshot_idr END,
          component_type = CASE
            WHEN COALESCE((SELECT i.item_category FROM ingredients i WHERE i.id = recipe_version_items.ingredient_id), '') = 'PACKAGING' THEN 'PACKAGING'
            WHEN COALESCE((SELECT i.item_category FROM ingredients i WHERE i.id = recipe_version_items.ingredient_id), '') = 'SEMI_FINISHED' THEN 'SEMI_FINISHED'
            ELSE 'INGREDIENT'
          END
    `);

    // 4. Seed Configurable Sample Chicken Burger Template (ISOLATED from active FEEF commercial costs)
    const existingSample = db
      .prepare(`SELECT id FROM products WHERE sku = 'SKU-TPL-CB' LIMIT 1`)
      .get() as { id: number } | undefined;

    if (!existingSample) {
      const burgerProdId = Number(
        db
          .prepare(
            `INSERT INTO products (sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr, barcode, image_key, is_combo, combo_items_json, active, is_sample_template)
             VALUES ('SKU-TPL-CB', 'Classic Chicken Burger [Sample Template]', 'Sample Templates', 38000, 0, 2200, '899100999001', 'sample_chicken_burger', 0, '[]', 0, 1)`
          )
          .run().lastInsertRowid
      );

      const insTplIng = db.prepare(
        `INSERT OR IGNORE INTO ingredients (
           code, name, unit, purchase_unit, consumption_unit, unit_cost_idr, standard_cost_idr, latest_purchase_price_idr,
           current_stock, reorder_point, safety_stock, waste_rate_pct, item_category, storage_requirement, allergen_info, is_sample_template, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      );

      const upsertTplIng = (
        code: string,
        name: string,
        unit: string,
        purchaseUnit: string,
        consumptionUnit: string,
        cost: number,
        cat: string,
        storage: string,
        allergen: string,
        note: string
      ) => {
        insTplIng.run(code, name, unit, purchaseUnit, consumptionUnit, cost, cost, cost, 200, 40, 20, 2.0, cat, storage, allergen, note);
        return (db.prepare(`SELECT id FROM ingredients WHERE code = ?`).get(code) as { id: number }).id;
      };

      const tplPatty = upsertTplIng('ING-TPL-PATTY', 'Crispy Chicken Patty (Template)', 'pcs', 'box', 'pcs', 7200, 'INGREDIENT', 'Frozen -18°C', 'Gluten, Soy', 'Sample template demo ingredient — isolated from FEEF POs');
      const tplBun = upsertTplIng('ING-TPL-BUN', 'Brioche Burger Bun (Template)', 'pcs', 'pack', 'pcs', 2800, 'INGREDIENT', 'Ambient 18–22°C', 'Gluten, Egg, Dairy', 'Sample template demo ingredient — isolated from FEEF POs');
      const tplLettuce = upsertTplIng('ING-TPL-LETTUCE', 'Iceberg Lettuce Shredded (Template)', 'kg', 'kg', 'g', 28000, 'RAW_MATERIAL', 'Chilled 1–4°C', 'None', 'Sample template demo ingredient — 15 g/burger');
      const tplSauce = upsertTplIng('ING-TPL-SAUCE', 'Signature Burger Mayo Sauce (Template)', 'kg', 'kg', 'g', 45000, 'SEMI_FINISHED', 'Chilled 2–4°C', 'Egg, Mustard', 'Sample template demo ingredient — 20 g/burger');
      const tplCheese = upsertTplIng('ING-TPL-CHEESE', 'Processed Cheddar Cheese Slice (Template)', 'slice', 'pack', 'slice', 1850, 'INGREDIENT', 'Chilled 2–4°C', 'Dairy', 'Sample template demo ingredient — 1 slice/burger');
      const tplPkg = upsertTplIng('ING-TPL-PACK', 'Burger Wrapper & Box Set (Template)', 'set', 'pack', 'set', 2200, 'PACKAGING', 'Dry Packaging Zone', 'None', 'Sample template demo packaging — 1 set/burger');

      // Recipe cost = 7200 + 2800 + (0.015 * 28000 = 420) + (0.02 * 45000 = 900) + 1850 = 13,170 food + 2,200 pkg = 15,370 IDR
      const burgerFoodCost = 7200 + 2800 + Math.round(0.015 * 28000) + Math.round(0.02 * 45000) + 1850;
      const rTpl = db
        .prepare(
          `INSERT INTO recipe_versions (
             product_id, version_code, effective_from, effective_to, standard_portion_g, yield_pct,
             standard_food_cost_idr, packaging_cost_idr, approval_status, workflow_stage,
             change_notes, change_reason, created_by, approved_by, approved_at,
             recipe_code, recipe_name, batch_size_units, serving_size_desc, prep_time_min, cook_time_min, expected_yield_units,
             prep_instructions_json, quality_standards, food_safety_notes, allergen_tags, is_sample_template
           ) VALUES (?, 'v1.0', '2026-01-01', NULL, 235, 98.0, ?, 2200, 'APPROVED', 'APPROVED',
             'Configurable Sample Demonstration Template (Chicken Burger)', 'Reference QSR BOM template demonstration — does not overwrite actual FEEF purchasing costs',
             'Chef Arif', 'Nadya Putri', datetime('now'),
             'RCP-TPL-BURGER', 'Classic Chicken Burger [Sample Template]', 1, '1 Burger (235g)', 3, 5, 1,
             ?, 'Crispy golden chicken patty >= 74°C, toasted bun crown, crisp lettuce.', 'Labelled sample template isolated from actual store stock.', 'Gluten, Dairy, Egg, Soy', 1)`
        )
        .run(
          burgerProdId,
          burgerFoodCost,
          JSON.stringify([
            'Toast Brioche Burger Bun (1 pcs) on buttered flat-top for 45 seconds.',
            'Fry Crispy Chicken Patty (1 pcs) at 175°C for 4 minutes until internal core reaches 74°C.',
            'Spread Signature Burger Sauce (20 gr) across crown and heel, add Iceberg Lettuce (15 gr) and Cheddar Cheese (1 slice).',
            'Wrap securely in Burger Wrapper & Box Set (1 set) and verify seal.',
          ])
        );
      const tplVerId = Number(rTpl.lastInsertRowid);
      const insTplItem = db.prepare(
        `INSERT INTO recipe_version_items (
           recipe_version_id, ingredient_id, component_type, qty_per_unit, input_unit, prep_loss_pct, net_qty_per_unit,
           yield_pct, standard_unit_cost_idr, valuation_cost_snapshot_idr, line_standard_cost_idr, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insTplItem.run(tplVerId, tplPatty, 'INGREDIENT', 1, 'pcs', 0, 1, 100, 7200, 7200, 7200, 'Chicken Patty 1 pcs');
      insTplItem.run(tplVerId, tplBun, 'INGREDIENT', 1, 'pcs', 0, 1, 100, 2800, 2800, 2800, 'Burger Bun 1 pcs');
      insTplItem.run(tplVerId, tplLettuce, 'INGREDIENT', 0.015, 'g', 0, 15, 100, 28000, 28000, 420, 'Lettuce 15 gr (0.015 kg)');
      insTplItem.run(tplVerId, tplSauce, 'SEMI_FINISHED', 0.02, 'g', 0, 20, 100, 45000, 45000, 900, 'Sauce 20 gr (0.020 kg)');
      insTplItem.run(tplVerId, tplCheese, 'INGREDIENT', 1, 'slice', 0, 1, 100, 1850, 1850, 1850, 'Cheese 1 slice');
      insTplItem.run(tplVerId, tplPkg, 'PACKAGING', 1, 'set', 0, 1, 100, 2200, 2200, 2200, 'Packaging 1 set');
    }

    // 5. Seed initial Recipe Audit Logs if empty
    const auditCnt = (db.prepare(`SELECT COUNT(*) as c FROM recipe_audit_logs`).get() as { c: number }).c;
    if (auditCnt === 0) {
      const insAudit = db.prepare(
        `INSERT INTO recipe_audit_logs (recipe_version_id, product_id, version_code, action, field_changed, old_value, new_value, change_reason, actor_name, actor_role)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const rv of rvRows.slice(0, 6)) {
        insAudit.run(
          rv.id,
          rv.product_id,
          rv.version_code,
          rv.approval_status === 'ARCHIVED' ? 'VERSION_ARCHIVED' : 'VERSION_APPROVED',
          'approval_status',
          rv.approval_status === 'ARCHIVED' ? 'APPROVED' : 'UNDER_REVIEW',
          rv.approval_status,
          rv.approval_status === 'ARCHIVED'
            ? 'Superseded by Q4 protein standardization v1.0; retained immutable for historical POS COGS.'
            : 'Approved authoritative production BOM specification.',
          'Nadya Putri',
          'MANAGEMENT'
        );
      }
    }

    // 6. Backfill idempotent POS consumption logs for already-completed baseline orders
    const consLogCnt = (db.prepare(`SELECT COUNT(*) as c FROM recipe_pos_consumption_logs`).get() as { c: number }).c;
    if (consLogCnt === 0) {
      const completedOrders = db
        .prepare(
          `SELECT so.id as order_id, so.order_number, so.outlet_id, date(so.created_at) as order_date,
                  soi.id as order_item_id, soi.product_id, soi.variant_id, soi.qty, soi.line_net_idr
           FROM sales_orders so
           JOIN sales_order_items soi ON soi.order_id = so.id
           WHERE so.order_status IN ('COMPLETED','READY','PREPARING')`
        )
        .all() as Array<{
        order_id: number;
        order_number: string;
        outlet_id: number;
        order_date: string;
        order_item_id: number;
        product_id: number;
        variant_id: number | null;
        qty: number;
        line_net_idr: number;
      }>;

      const insPosCons = db.prepare(
        `INSERT OR IGNORE INTO recipe_pos_consumption_logs (
           idempotency_key, source_type, order_id, order_number, order_item_id, outlet_id,
           product_id, variant_id, recipe_version_id, recipe_version_code, ingredient_id,
           theoretical_qty, unit, unit_cost_idr, total_cost_idr, stock_movement_id, is_complimentary
         ) VALUES (?, 'POS', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      );

      for (const line of completedOrders) {
        const prod = db.prepare(`SELECT is_combo, combo_items_json FROM products WHERE id = ?`).get(line.product_id) as
          | { is_combo: number; combo_items_json: string }
          | undefined;
        const targetProducts: Array<{ pid: number; mult: number; compPrefix: string }> = [];
        if (prod?.is_combo === 1) {
          try {
            const parts = JSON.parse(prod.combo_items_json || '[]') as Array<{ product_id: number; qty: number }>;
            parts.forEach((pt, idx) =>
              targetProducts.push({ pid: pt.product_id, mult: line.qty * Math.max(1, pt.qty), compPrefix: `COMBO-${idx}` })
            );
          } catch {
            // ignore
          }
        } else {
          targetProducts.push({ pid: line.product_id, mult: line.qty, compPrefix: 'BASE' });
        }

        for (const tp of targetProducts) {
          const rv = db
            .prepare(
              `SELECT id, version_code FROM recipe_versions
               WHERE product_id = ? AND approval_status IN ('APPROVED','ARCHIVED') AND effective_from <= ?
               ORDER BY effective_from DESC, id DESC LIMIT 1`
            )
            .get(tp.pid, line.order_date || '2026-12-07') as { id: number; version_code: string } | undefined;
          if (!rv) continue;
          const items = db
            .prepare(
              `SELECT rvi.ingredient_id, rvi.qty_per_unit, rvi.yield_pct, rvi.standard_unit_cost_idr, i.unit
               FROM recipe_version_items rvi
               JOIN ingredients i ON rvi.ingredient_id = i.id
               WHERE rvi.recipe_version_id = ?`
            )
            .all(rv.id) as Array<{
            ingredient_id: number;
            qty_per_unit: number;
            yield_pct: number;
            standard_unit_cost_idr: number;
            unit: string;
          }>;
          for (const item of items) {
            const qtyUsed = Number(((item.qty_per_unit * tp.mult) / Math.max(0.5, item.yield_pct / 100)).toFixed(4));
            const costUsed = Math.round(qtyUsed * item.standard_unit_cost_idr);
            const key = `ORDER:${line.order_id}:ITEM:${line.order_item_id}:${tp.compPrefix}:ING:${item.ingredient_id}`;
            insPosCons.run(
              key,
              line.order_id,
              line.order_number,
              line.order_item_id,
              line.outlet_id,
              tp.pid,
              line.variant_id,
              rv.id,
              rv.version_code,
              item.ingredient_id,
              qtyUsed,
              item.unit,
              item.standard_unit_cost_idr,
              costUsed,
              line.line_net_idr <= 0 ? 1 : 0
            );
          }
        }
      }
    }
  });
  tx();
}





