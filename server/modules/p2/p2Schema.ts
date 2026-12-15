import { db } from '../../db.ts';

export const P2_MODULES_CATALOG = [
  { module_id: 'p2_command', hub_code: 'HUB_P2', label: 'P2.0 · P2 Intelligence Command Center' },
  { module_id: 'p2_customer', hub_code: 'HUB_P2', label: 'P2.1 · Churn Prediction & CLV Intelligence' },
  { module_id: 'p2_pricing', hub_code: 'HUB_P2', label: 'P2.2 · Dynamic Pricing & Revenue Optimization' },
  { module_id: 'p2_location', hub_code: 'HUB_P2', label: 'P2.3 · Location & Expansion Intelligence' },
  { module_id: 'p2_fraud', hub_code: 'HUB_P2', label: 'P2.4 · Advanced Fraud, Anomaly & Risk' },
  { module_id: 'p2_maintenance', hub_code: 'HUB_P2', label: 'P2.5 · Predictive Maintenance & Equipment' },
  { module_id: 'p2_sustainability', hub_code: 'HUB_P2', label: 'P2.6 · Sustainability, ESG & Waste' },
  { module_id: 'p2_market', hub_code: 'HUB_P2', label: 'P2.7 · Competitive & Market Intelligence' },
  { module_id: 'p2_simulation', hub_code: 'HUB_P2', label: 'P2.8 · Scenario Simulation & Optimization' },
  { module_id: 'p2_copilot', hub_code: 'HUB_P2', label: 'P2.9 · AI Operations Copilot' },
  { module_id: 'p2_governance', hub_code: 'HUB_P2', label: 'P2.10 · AI Governance & Model Monitoring' },
] as const;

function ensureColumn(table: string, column: string, alterSql: string) {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(alterSql);
  }
}

export function initP2Schema() {
  db.exec(`
    -- M01: Customer Churn Prediction, CLV, NBA & Holdout Experiments
    CREATE TABLE IF NOT EXISTS p2_customer_churn_predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      prediction_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      cohort_label TEXT NOT NULL DEFAULT 'REGULAR_DINE_IN',
      model_version TEXT NOT NULL DEFAULT 'churn-cohort-v1.2',
      recency_days INTEGER NOT NULL DEFAULT 0,
      avg_interpurchase_days REAL NOT NULL DEFAULT 14,
      prob_7d REAL NOT NULL DEFAULT 0,
      prob_30d REAL NOT NULL DEFAULT 0,
      prob_60d REAL NOT NULL DEFAULT 0,
      prob_90d REAL NOT NULL DEFAULT 0,
      risk_tier TEXT NOT NULL DEFAULT 'LOW' CHECK(risk_tier IN ('LOW','MEDIUM','HIGH','CRITICAL')),
      confidence_pct REAL NOT NULL DEFAULT 75,
      contributing_factors_json TEXT NOT NULL DEFAULT '[]',
      baseline_comparison_json TEXT NOT NULL DEFAULT '{}',
      predicted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_customer_clv_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      historical_revenue_clv_idr REAL NOT NULL DEFAULT 0,
      historical_cm_clv_idr REAL NOT NULL DEFAULT 0,
      predicted_revenue_clv_idr REAL NOT NULL DEFAULT 0,
      predicted_cm_clv_idr REAL NOT NULL DEFAULT 0,
      retention_adjusted_clv_idr REAL NOT NULL DEFAULT 0,
      acquisition_cost_idr REAL NOT NULL DEFAULT 0,
      net_customer_profit_idr REAL NOT NULL DEFAULT 0,
      computed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_customer_nba_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      rec_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
      segment_code TEXT NOT NULL,
      business_objective TEXT NOT NULL,
      action_type TEXT NOT NULL,
      suggested_action TEXT NOT NULL,
      expected_conversion_pct REAL NOT NULL DEFAULT 0,
      estimated_cost_idr REAL NOT NULL DEFAULT 0,
      expected_cm_idr REAL NOT NULL DEFAULT 0,
      over_discount_risk TEXT NOT NULL DEFAULT 'LOW',
      success_metric TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL','APPROVED','REJECTED','DISPATCHED')),
      decided_by TEXT NOT NULL DEFAULT '',
      decided_role TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_campaign_experiments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      experiment_code TEXT NOT NULL UNIQUE,
      campaign_name TEXT NOT NULL,
      segment_code TEXT NOT NULL,
      channel TEXT NOT NULL,
      treatment_count INTEGER NOT NULL DEFAULT 0,
      holdout_count INTEGER NOT NULL DEFAULT 0,
      treatment_conv_pct REAL NOT NULL DEFAULT 0,
      holdout_conv_pct REAL NOT NULL DEFAULT 0,
      incremental_revenue_idr REAL NOT NULL DEFAULT 0,
      incremental_gp_idr REAL NOT NULL DEFAULT 0,
      cannibalization_est_idr REAL NOT NULL DEFAULT 0,
      campaign_cost_idr REAL NOT NULL DEFAULT 0,
      romi_pct REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M02: Dynamic Pricing, Elasticity, Rules & Approval-Gated Recommendations
    CREATE TABLE IF NOT EXISTS p2_price_elasticity_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      product_id INTEGER NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
      model_version TEXT NOT NULL DEFAULT 'elast-panel-v1.1',
      elasticity_coeff REAL NOT NULL DEFAULT -1.15,
      evidence_type TEXT NOT NULL DEFAULT 'OBSERVED_CORRELATION' CHECK(evidence_type IN ('OBSERVED_CORRELATION','CONTROLLED_EXPERIMENT','POLICY_ASSUMPTION')),
      confidence_interval_low REAL NOT NULL DEFAULT -1.45,
      confidence_interval_high REAL NOT NULL DEFAULT -0.85,
      r2_fit REAL NOT NULL DEFAULT 0.62,
      substitute_sku TEXT NOT NULL DEFAULT '',
      seasonality_factor REAL NOT NULL DEFAULT 1.0,
      sample_observations INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_pricing_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      rule_code TEXT NOT NULL UNIQUE,
      rule_name TEXT NOT NULL,
      scope_type TEXT NOT NULL CHECK(scope_type IN ('OUTLET','CHANNEL','TIME_WINDOW','PROMOTION','INVENTORY_SENSITIVE','DEMAND_BASED')),
      scope_value TEXT NOT NULL DEFAULT 'ALL',
      min_margin_floor_pct REAL NOT NULL DEFAULT 42.0,
      max_price_change_pct REAL NOT NULL DEFAULT 12.0,
      require_approval INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL DEFAULT 'Commercial Lead',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_pricing_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      rec_code TEXT NOT NULL UNIQUE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      channel_code TEXT NOT NULL DEFAULT 'ALL',
      objective TEXT NOT NULL DEFAULT 'MAX_CONTRIBUTION_MARGIN',
      current_price_idr REAL NOT NULL,
      recommended_price_idr REAL NOT NULL,
      price_change_pct REAL NOT NULL,
      expected_units REAL NOT NULL,
      expected_revenue_idr REAL NOT NULL,
      expected_cm_idr REAL NOT NULL,
      confidence_interval TEXT NOT NULL DEFAULT '90% CI',
      assumptions_json TEXT NOT NULL DEFAULT '{}',
      rationale TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL','APPROVED','REJECTED','APPLIED')),
      decided_by TEXT NOT NULL DEFAULT '',
      decided_role TEXT NOT NULL DEFAULT '',
      decision_notes TEXT NOT NULL DEFAULT '',
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M03: Location Scoring Weights & Geospatial Competitors
    CREATE TABLE IF NOT EXISTS p2_location_score_weights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      criterion_key TEXT NOT NULL UNIQUE,
      criterion_label TEXT NOT NULL,
      weight_pct REAL NOT NULL,
      updated_by TEXT NOT NULL DEFAULT 'Expansion Lead',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_location_competitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      competitor_code TEXT NOT NULL UNIQUE,
      brand_name TEXT NOT NULL,
      city TEXT NOT NULL,
      district TEXT NOT NULL DEFAULT '',
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      category TEXT NOT NULL,
      price_tier TEXT NOT NULL DEFAULT 'MID',
      public_rating REAL NOT NULL DEFAULT 4.2,
      opening_hours TEXT NOT NULL DEFAULT '10:00-22:00',
      source_provenance TEXT NOT NULL,
      observation_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M05: Predictive Maintenance Telemetry & Failure Predictions
    CREATE TABLE IF NOT EXISTS p2_equipment_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      equipment_id INTEGER NOT NULL REFERENCES maintenance_equipment(id) ON DELETE CASCADE,
      operating_hours REAL NOT NULL DEFAULT 0,
      temperature_c REAL,
      energy_kwh REAL,
      vibration_index REAL,
      sensor_source TEXT NOT NULL DEFAULT 'MANUAL_LOG' CHECK(sensor_source IN ('TELEMETRY_SENSOR','MANUAL_LOG','ALLOCATED_ESTIMATE')),
      recorded_by TEXT NOT NULL DEFAULT 'Maintenance Crew',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_maintenance_predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      prediction_code TEXT NOT NULL UNIQUE,
      equipment_id INTEGER NOT NULL REFERENCES maintenance_equipment(id) ON DELETE CASCADE,
      failure_probability_pct REAL NOT NULL DEFAULT 0,
      maintenance_priority TEXT NOT NULL DEFAULT 'LOW' CHECK(maintenance_priority IN ('LOW','MEDIUM','HIGH','CRITICAL')),
      rul_hours_estimate REAL,
      rul_supported_by_sensors INTEGER NOT NULL DEFAULT 0,
      disruption_risk_idr REAL NOT NULL DEFAULT 0,
      recommended_strategy TEXT NOT NULL DEFAULT 'PREVENTIVE_MAINTAIN' CHECK(recommended_strategy IN ('PREVENTIVE_MAINTAIN','REPAIR_NOW','REPLACE_ASSET')),
      tco_maintain_idr REAL NOT NULL DEFAULT 0,
      tco_replace_idr REAL NOT NULL DEFAULT 0,
      rationale TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','WORK_ORDER_CREATED','DISMISSED')),
      linked_wo_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M06: Sustainability, ESG, Packaging, Energy & Water + Emission Factors
    CREATE TABLE IF NOT EXISTS p2_emission_factors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      factor_code TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('ELECTRICITY','FUEL','REFRIGERATION','WASTE','PACKAGING','TRANSPORT','INGREDIENTS')),
      factor_name TEXT NOT NULL,
      kg_co2e_per_unit REAL NOT NULL,
      unit TEXT NOT NULL,
      source_reference TEXT NOT NULL,
      uncertainty_pct REAL NOT NULL DEFAULT 10,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_sustainability_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      log_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL REFERENCES outlets(id) ON DELETE CASCADE,
      period_ym TEXT NOT NULL,
      resource_type TEXT NOT NULL CHECK(resource_type IN ('ELECTRICITY','WATER','FUEL','PACKAGING','REFRIGERATION','TRANSPORT')),
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      cost_idr REAL NOT NULL DEFAULT 0,
      is_reusable INTEGER NOT NULL DEFAULT 0,
      is_recyclable INTEGER NOT NULL DEFAULT 0,
      data_basis TEXT NOT NULL DEFAULT 'MEASURED' CHECK(data_basis IN ('MEASURED','ALLOCATED_ESTIMATE')),
      factor_code TEXT NOT NULL,
      estimated_co2e_kg REAL NOT NULL DEFAULT 0,
      recorded_by TEXT NOT NULL DEFAULT 'Outlet Manager',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M07: Competitive & Market Intelligence
    CREATE TABLE IF NOT EXISTS p2_market_competitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      competitor_code TEXT NOT NULL UNIQUE,
      brand_name TEXT NOT NULL,
      market_segment TEXT NOT NULL,
      city TEXT NOT NULL,
      outlet_count INTEGER NOT NULL DEFAULT 1,
      price_range_idr TEXT NOT NULL,
      public_rating REAL NOT NULL DEFAULT 4.3,
      active_promotions TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      observation_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_market_price_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      competitor_id INTEGER NOT NULL REFERENCES p2_market_competitors(id) ON DELETE CASCADE,
      comparable_product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      competitor_item_name TEXT NOT NULL,
      portion_grams REAL,
      dine_in_price_idr REAL NOT NULL,
      delivery_price_idr REAL NOT NULL,
      promo_note TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      observation_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_market_trends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      trend_code TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('CONSUMER','COMMODITY','LABOR','REGULATORY','INDUSTRY')),
      title TEXT NOT NULL,
      impact_direction TEXT NOT NULL CHECK(impact_direction IN ('OPPORTUNITY','COST_PRESSURE','RISK','NEUTRAL')),
      summary TEXT NOT NULL,
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL,
      observation_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_market_opportunities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      opp_code TEXT NOT NULL UNIQUE,
      opp_type TEXT NOT NULL,
      title TEXT NOT NULL,
      target_segment TEXT NOT NULL,
      estimated_annual_value_idr REAL NOT NULL DEFAULT 0,
      confidence_pct REAL NOT NULL DEFAULT 70,
      evidence_note TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'EVALUATING' CHECK(status IN ('EVALUATING','APPROVED','IMPLEMENTED','DISMISSED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M08: Scenario Simulation & Constrained Optimization
    CREATE TABLE IF NOT EXISTS p2_simulation_scenarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      scenario_code TEXT NOT NULL UNIQUE,
      scenario_type TEXT NOT NULL CHECK(scenario_type IN ('BASE','BULL','BEAR','MANAGEMENT','CUSTOM')),
      scenario_name TEXT NOT NULL,
      outlet_id INTEGER REFERENCES outlets(id) ON DELETE SET NULL,
      assumptions_json TEXT NOT NULL DEFAULT '{}',
      financial_results_json TEXT NOT NULL DEFAULT '{}',
      operational_results_json TEXT NOT NULL DEFAULT '{}',
      decision_impact_json TEXT NOT NULL DEFAULT '{}',
      approval_status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(approval_status IN ('DRAFT','SUBMITTED','APPROVED','REJECTED')),
      created_by TEXT NOT NULL,
      approved_by TEXT NOT NULL DEFAULT '',
      approved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_optimization_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      run_code TEXT NOT NULL UNIQUE,
      objective_function TEXT NOT NULL CHECK(objective_function IN ('MAX_CM','MIN_WASTE','MIN_OPEX','MIN_STOCKOUT','MAX_CAPACITY')),
      target_domain TEXT NOT NULL,
      constraints_json TEXT NOT NULL DEFAULT '{}',
      baseline_metric REAL NOT NULL DEFAULT 0,
      optimized_metric REAL NOT NULL DEFAULT 0,
      improvement_pct REAL NOT NULL DEFAULT 0,
      allocation_plan_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'PROPOSED' CHECK(status IN ('PROPOSED','APPROVED','REJECTED')),
      created_by TEXT NOT NULL,
      decided_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- M10: Enterprise AI Model Registry, Evaluations & Drift Alerts
    CREATE TABLE IF NOT EXISTS p2_ai_model_registry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      model_code TEXT NOT NULL UNIQUE,
      model_name TEXT NOT NULL,
      domain TEXT NOT NULL,
      model_type TEXT NOT NULL CHECK(model_type IN ('FORECASTING','CLASSIFICATION','ANOMALY_DETECTION','OPTIMIZATION','REGRESSION','LLM_COPILOT')),
      active_version TEXT NOT NULL DEFAULT 'v1.0.0',
      previous_version TEXT NOT NULL DEFAULT '',
      purpose TEXT NOT NULL,
      training_period TEXT NOT NULL,
      features_json TEXT NOT NULL DEFAULT '[]',
      primary_metric_name TEXT NOT NULL,
      primary_metric_value REAL NOT NULL DEFAULT 0,
      metrics_json TEXT NOT NULL DEFAULT '{}',
      deployment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(deployment_status IN ('STAGING','APPROVED','ACTIVE','ROLLED_BACK','RETIRED')),
      drift_status TEXT NOT NULL DEFAULT 'HEALTHY' CHECK(drift_status IN ('HEALTHY','WATCH','DRIFT_DETECTED')),
      owner_role TEXT NOT NULL DEFAULT 'BUSINESS_ANALYST',
      approved_by TEXT NOT NULL DEFAULT 'OWNER',
      last_executed_at TEXT,
      deployed_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_ai_drift_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL DEFAULT 1,
      alert_code TEXT NOT NULL UNIQUE,
      model_code TEXT NOT NULL REFERENCES p2_ai_model_registry(model_code) ON DELETE CASCADE,
      drift_type TEXT NOT NULL CHECK(drift_type IN ('DATA_DRIFT','PREDICTION_DRIFT','CONCEPT_DRIFT','STALE_DATA','DATA_QUALITY')),
      severity TEXT NOT NULL CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
      observed_metric REAL NOT NULL DEFAULT 0,
      baseline_metric REAL NOT NULL DEFAULT 0,
      detail TEXT NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'OPEN' CHECK(review_status IN ('OPEN','REVIEWED','RETRAIN_APPROVED','DISMISSED')),
      reviewed_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS p2_test_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_code TEXT NOT NULL UNIQUE,
      triggered_by TEXT NOT NULL,
      passed_tests INTEGER NOT NULL,
      total_tests INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureColumn('menu_recommendations', 'p2_rationale_json', `ALTER TABLE menu_recommendations ADD COLUMN p2_rationale_json TEXT NOT NULL DEFAULT '{}'`);
  ensureColumn('ai_recommendations', 'p2_module_id', `ALTER TABLE ai_recommendations ADD COLUMN p2_module_id TEXT NOT NULL DEFAULT ''`);

  seedP2RbacMatrix();
  seedP2Baselines();
}

function seedP2RbacMatrix() {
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
      for (const m of P2_MODULES_CATALOG) {
        let canRead = 1;
        let canCreate = 0;
        let canUpdate = 0;
        let canApprove = 0;
        let canAdmin = 0;

        if (['SUPER_ADMIN', 'OWNER', 'CEO'].includes(code)) {
          canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1; canAdmin = 1;
        } else if (['COO', 'OPERATIONS_DIRECTOR', 'MANAGEMENT'].includes(code)) {
          canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1;
          canAdmin = ['p2_command', 'p2_location', 'p2_maintenance', 'p2_sustainability', 'p2_simulation'].includes(m.module_id) ? 1 : 0;
        } else if (['CFO', 'FINANCE', 'FINANCE_MANAGER'].includes(code)) {
          canRead = 1;
          canCreate = ['p2_command', 'p2_pricing', 'p2_location', 'p2_fraud', 'p2_simulation', 'p2_copilot', 'p2_governance'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p2_pricing', 'p2_location', 'p2_fraud', 'p2_simulation'].includes(m.module_id) ? 1 : 0;
          canAdmin = m.module_id === 'p2_governance' ? 1 : 0;
        } else if (code === 'COST_CONTROLLER') {
          canRead = 1;
          canCreate = ['p2_pricing', 'p2_sustainability', 'p2_simulation', 'p2_copilot'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p2_sustainability'].includes(m.module_id) ? 1 : 0;
        } else if (['OPERATIONS_MANAGER', 'REGIONAL_MANAGER'].includes(code)) {
          canRead = 1;
          canCreate = ['p2_command', 'p2_customer', 'p2_pricing', 'p2_location', 'p2_fraud', 'p2_maintenance', 'p2_sustainability', 'p2_simulation', 'p2_copilot'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['p2_customer', 'p2_maintenance', 'p2_sustainability', 'p2_fraud'].includes(m.module_id) ? 1 : 0;
        } else if (code === 'OUTLET_MANAGER') {
          canRead = 1;
          canCreate = ['p2_customer', 'p2_maintenance', 'p2_sustainability', 'p2_copilot'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = m.module_id === 'p2_maintenance' ? 1 : 0;
        } else if (['ANALYST', 'BUSINESS_ANALYST'].includes(code)) {
          canRead = 1;
          canCreate = ['p2_command', 'p2_customer', 'p2_pricing', 'p2_location', 'p2_market', 'p2_simulation', 'p2_copilot', 'p2_governance'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = 0;
        } else if (code === 'AUDITOR') {
          canRead = 1;
          canCreate = m.module_id === 'p2_fraud' || m.module_id === 'p2_copilot' ? 1 : 0;
          canUpdate = m.module_id === 'p2_fraud' ? 1 : 0;
          canApprove = 0;
        } else if (['HR_MANAGER', 'WORKFORCE_PLANNER', 'INVENTORY_MANAGER', 'PROCUREMENT_MANAGER', 'PROCUREMENT_OFFICER'].includes(code)) {
          canRead = ['p2_command', 'p2_fraud', 'p2_sustainability', 'p2_maintenance', 'p2_simulation', 'p2_copilot'].includes(m.module_id) ? 1 : 0;
          canCreate = m.module_id === 'p2_copilot' || m.module_id === 'p2_sustainability' ? 1 : 0;
        } else if (['PRODUCTION_SUPERVISOR', 'KITCHEN_SUPERVISOR'].includes(code)) {
          canRead = ['p2_command', 'p2_maintenance', 'p2_sustainability', 'p2_copilot'].includes(m.module_id) ? 1 : 0;
          canCreate = m.module_id === 'p2_maintenance' || m.module_id === 'p2_sustainability' ? 1 : 0;
        } else if (['CASHIER', 'OPERATIONAL_STAFF', 'WAREHOUSE_STAFF'].includes(code)) {
          canRead = ['p2_sustainability', 'p2_maintenance'].includes(m.module_id) ? 1 : 0;
          canCreate = 0;
          canUpdate = 0;
          canApprove = 0;
        }

        insPerm.run(code, m.hub_code, m.module_id, canRead, canCreate, canUpdate, canApprove, canAdmin, scope);
      }
    }
  })();
}

function seedP2Baselines() {
  const today = new Date().toISOString().slice(0, 10);

  // Location score weights (must sum to 100%)
  const locWCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_location_score_weights`).get() as { c: number }).c;
  if (locWCnt === 0) {
    const insW = db.prepare(`INSERT INTO p2_location_score_weights (criterion_key, criterion_label, weight_pct) VALUES (?, ?, ?)`);
    insW.run('market_potential', 'Market Potential & Catchment', 22);
    insW.run('accessibility_traffic', 'Accessibility & Foot/Vehicle Traffic', 18);
    insW.run('competition_balance', 'Competitive Density Balance', 15);
    insW.run('rent_efficiency', 'Rent-to-Sales Efficiency', 15);
    insW.run('delivery_potential', 'Delivery & Digital Catchment', 12);
    insW.run('financial_return', 'Projected EBITDA / IRR Feasibility', 18);
  }

  // Verified Location Competitors (with provenance & observation date)
  const locCompCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_location_competitors`).get() as { c: number }).c;
  if (locCompCnt === 0) {
    const insLC = db.prepare(`
      INSERT INTO p2_location_competitors (competitor_code, brand_name, city, district, latitude, longitude, category, price_tier, public_rating, opening_hours, source_provenance, observation_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insLC.run('LCOMP-01', 'Ayam Bakar Nusantara Express', 'Jakarta', 'SCBD / Senopati', -6.2285, 106.8091, 'Grilled & Rice Bowls', 'MID', 4.4, '10:00-22:00', 'Public Store Directory Survey (Manual Field Audit)', '2026-12-01');
    insLC.run('LCOMP-02', 'Katsu & Karaage Bar', 'Jakarta', 'Kemang', -6.2612, 106.8152, 'Fried Chicken QSR', 'MID_HIGH', 4.5, '10:30-22:30', 'Public Store Directory Survey (Manual Field Audit)', '2026-12-01');
    insLC.run('LCOMP-03', 'Wok & Bowl Urban', 'Tangerang', 'BSD City', -6.3018, 106.6524, 'Asian Fast Casual', 'MID', 4.2, '10:00-21:30', 'Mall Tenant Registry & Field Check', '2026-12-03');
    insLC.run('LCOMP-04', 'Flame Grill Burger Co', 'Bandung', 'Dago', -6.8891, 107.6132, 'Grill QSR', 'VALUE', 4.1, '11:00-23:00', 'Municipal Trade Registry & Field Check', '2026-12-04');
  }

  // Price Elasticity Baselines (explicitly tagged OBSERVED_CORRELATION vs POLICY_ASSUMPTION)
  const prodRows = db.prepare(`SELECT id, sku FROM products WHERE active = 1 ORDER BY id ASC`).all() as Array<{ id: number; sku: string }>;
  const insEl = db.prepare(`
    INSERT OR IGNORE INTO p2_price_elasticity_models (product_id, model_version, elasticity_coeff, evidence_type, confidence_interval_low, confidence_interval_high, r2_fit, substitute_sku, seasonality_factor, sample_observations)
    VALUES (?, 'elast-panel-v1.1', ?, 'OBSERVED_CORRELATION', ?, ?, ?, ?, ?, ?)
  `);
  prodRows.forEach((p, idx) => {
    const coeff = idx % 3 === 0 ? -0.92 : idx % 3 === 1 ? -1.24 : -1.08;
    const altSku = prodRows[(idx + 1) % Math.max(1, prodRows.length)]?.sku ?? '';
    insEl.run(p.id, coeff, Number((coeff - 0.28).toFixed(2)), Number((coeff + 0.25).toFixed(2)), 0.68, altSku, 1.04, 42 + idx * 7);
  });

  // Dynamic Pricing Rules (approval mandatory)
  const ruleCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_pricing_rules`).get() as { c: number }).c;
  if (ruleCnt === 0) {
    const insR = db.prepare(`
      INSERT INTO p2_pricing_rules (rule_code, rule_name, scope_type, scope_value, min_margin_floor_pct, max_price_change_pct, require_approval, active)
      VALUES (?, ?, ?, ?, ?, ?, 1, 1)
    `);
    insR.run('PR-RULE-01', 'Contribution Margin Guardrail (Min 42% CM)', 'CHANNEL', 'ALL', 42.0, 10.0);
    insR.run('PR-RULE-02', 'Aggregator Commission Pass-Through Cap', 'CHANNEL', 'GRABFOOD', 38.0, 12.0);
    insR.run('PR-RULE-03', 'Off-Peak Afternoon Bundle Incentive', 'TIME_WINDOW', '14:00-17:00', 40.0, 15.0);
    insR.run('PR-RULE-04', 'Perishable Batch Clearance Cap (Inventory Sensitive)', 'INVENTORY_SENSITIVE', 'EXPIRED_RISK', 32.0, 20.0);
  }

  // Emission Factors (Documented Indonesian / GHG Protocol factors)
  const efCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_emission_factors`).get() as { c: number }).c;
  if (efCnt === 0) {
    const insEf = db.prepare(`
      INSERT INTO p2_emission_factors (factor_code, category, factor_name, kg_co2e_per_unit, unit, source_reference, uncertainty_pct)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insEf.run('EF-ELEC-ID', 'ELECTRICITY', 'Indonesia Jamali Grid Electricity Factor', 0.87, 'kWh', 'KESDM / IESR National Grid Emission Factor', 8);
    insEf.run('EF-LPG-QSR', 'FUEL', 'Commercial LPG Cooking Combustion', 2.98, 'kg', 'IPCC 2006 Stationary Combustion Vol. 2', 5);
    insEf.run('EF-WATER-MUN', 'TRANSPORT', 'Municipal Water Treatment & Pumping', 0.34, 'm3', 'DEFRA Water Supply Factor', 12);
    insEf.run('EF-WASTE-ORG', 'WASTE', 'Food Waste Landfill Methane Factor', 2.54, 'kg', 'EPA WARM / GHG Protocol Food Waste', 18);
    insEf.run('EF-PKG-PAP', 'PACKAGING', 'Recycled Paper Food Box Cradle-to-Gate', 0.92, 'kg', 'Ecoinvent Packaging Reference', 15);
    insEf.run('EF-REFRIG-HFC', 'REFRIGERATION', 'Commercial Chiller Refrigerant Leakage Estimate', 1.43, 'kg_eq', 'IPCC AR5 Leakage Default', 25);
  }

  // Seed sustainability resource consumption baseline across active outlets
  const susCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_sustainability_logs`).get() as { c: number }).c;
  if (susCnt === 0) {
    const outlets = db.prepare(`SELECT id, code FROM outlets ORDER BY id ASC LIMIT 4`).all() as Array<{ id: number; code: string }>;
    const periodYm = today.slice(0, 7);
    const insSus = db.prepare(`
      INSERT INTO p2_sustainability_logs (log_code, outlet_id, period_ym, resource_type, quantity, unit, cost_idr, is_reusable, is_recyclable, data_basis, factor_code, estimated_co2e_kg, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    outlets.forEach((o, i) => {
      const kwh = 3200 + i * 350;
      const water = 42 + i * 5;
      const pkgKg = 110 + i * 18;
      insSus.run(`SUS-EL-${o.code}`, o.id, periodYm, 'ELECTRICITY', kwh, 'kWh', kwh * 1445, 0, 0, 'MEASURED', 'EF-ELEC-ID', Number((kwh * 0.87).toFixed(2)), 'Outlet Utility Meter');
      insSus.run(`SUS-WT-${o.code}`, o.id, periodYm, 'WATER', water, 'm3', water * 12500, 0, 0, 'ALLOCATED_ESTIMATE', 'EF-WATER-MUN', Number((water * 0.34).toFixed(2)), 'Facility Allocation');
      insSus.run(`SUS-PK-${o.code}`, o.id, periodYm, 'PACKAGING', pkgKg, 'kg', pkgKg * 26000, 0, 1, 'MEASURED', 'EF-PKG-PAP', Number((pkgKg * 0.92).toFixed(2)), 'Warehouse Issuance');
    });
  }

  // Seed equipment readings baseline if empty
  const eqReadCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_equipment_readings`).get() as { c: number }).c;
  if (eqReadCnt === 0) {
    const eqs = db.prepare(`SELECT id, category FROM maintenance_equipment ORDER BY id ASC`).all() as Array<{ id: number; category: string }>;
    const insER = db.prepare(`
      INSERT INTO p2_equipment_readings (equipment_id, operating_hours, temperature_c, energy_kwh, vibration_index, sensor_source, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    eqs.forEach((e, idx) => {
      const hrs = 2100 + idx * 850;
      const temp = e.category === 'REFRIGERATION' ? 4.8 + idx * 0.9 : 178 + idx * 4;
      insER.run(e.id, hrs, temp, 42 + idx * 14, 1.8 + idx * 0.55, idx === 0 ? 'TELEMETRY_SENSOR' : 'MANUAL_LOG', 'Facilities Engineer');
    });
  }

  // Seed Market Intelligence Competitors, Price Observations & Trends (with strict provenance)
  const mktCompCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_market_competitors`).get() as { c: number }).c;
  if (mktCompCnt === 0) {
    const c1 = Number(
      db.prepare(`
        INSERT INTO p2_market_competitors (competitor_code, brand_name, market_segment, city, outlet_count, price_range_idr, public_rating, active_promotions, source_name, source_url, observation_date)
        VALUES ('MKT-C1', 'Jagoan Bakar Express', 'Urban Rice Bowl QSR', 'Jakarta', 14, 'Rp 32,000 - Rp 58,000', 4.4, 'Lunch Combo -15% 11:00-14:00', 'Public Store Menu Audit', 'https://example.org/market-audit/jagoan-bakar', ?)
      `).run(today).lastInsertRowid
    );
    const c2 = Number(
      db.prepare(`
        INSERT INTO p2_market_competitors (competitor_code, brand_name, market_segment, city, outlet_count, price_range_idr, public_rating, active_promotions, source_name, source_url, observation_date)
        VALUES ('MKT-C2', 'Crispy Nation ID', 'Fried Chicken & Bento', 'Tangerang', 22, 'Rp 29,000 - Rp 54,000', 4.3, 'Free Ice Tea on Bundle >= Rp 65k', 'Public Store Menu Audit', 'https://example.org/market-audit/crispy-nation', ?)
      `).run(today).lastInsertRowid
    );

    const p1 = prodRows[0]?.id ?? null;
    const p2 = prodRows[1]?.id ?? p1;
    const insObs = db.prepare(`
      INSERT INTO p2_market_price_observations (competitor_id, comparable_product_id, competitor_item_name, portion_grams, dine_in_price_idr, delivery_price_idr, promo_note, source_name, source_url, observation_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insObs.run(c1, p1, 'Charcoal Chicken Sambal Bowl (Regular)', 340, 38000, 44000, 'Weekday lunch 15% off', 'Public Store Menu Audit', 'https://example.org/market-audit/jagoan-bakar', today);
    insObs.run(c2, p2, 'Smoky Beef Bento Box', 360, 49000, 56000, 'Bundle add-on tea +Rp 4,000', 'Public Store Menu Audit', 'https://example.org/market-audit/crispy-nation', today);

    const insTr = db.prepare(`
      INSERT INTO p2_market_trends (trend_code, category, title, impact_direction, summary, source_name, source_url, observation_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insTr.run('TRD-01', 'COMMODITY', 'Broiler Chicken Wholesale Price Stabilization', 'OPPORTUNITY', 'Greater Jakarta wholesale boneless thigh pricing cooled ~3.2% MoM after Q4 supply normalization.', 'PIHPS Nasional Commodity Bulletin', 'https://example.org/pihps/poultry-2026', today);
    insTr.run('TRD-02', 'CONSUMER', 'High-Protein Rice Bowls & Iced Specialty Lattes Driving Afternoon Daypart', 'OPPORTUNITY', 'Urban QSR diners show 18% faster ticket growth in 14:00-17:00 snack/beverage combos.', 'Indonesia Foodservice Market Monitor', 'https://example.org/foodservice-2026/daypart', today);
    insTr.run('TRD-03', 'REGULATORY', 'UU No. 27/2022 PDP Enforcement & Recyclable Food-Contact Packaging Push', 'RISK', 'Strict PII consent/masking compliance and rising municipal packaging sustainability standards.', 'Bappenas / UU PDP 2022 Guidance', 'https://example.org/uupdp-2022-compliance', today);

    db.prepare(`
      INSERT INTO p2_market_opportunities (opp_code, opp_type, title, target_segment, estimated_annual_value_idr, confidence_pct, evidence_note, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'EVALUATING')
    `).run(
      'OPP-01',
      'BUNDLING_PRICING',
      'Afternoon Snack + Pandan Latte Combo (14:00-17:00)',
      'POTENTIAL_LOYALIST & OFFICE WORKERS',
      185000000,
      78,
      'Competitor pricing gap of Rp 4,500 vs Jagoan Bakar on afternoon beverage pairing with 58%+ incremental CM.',
    );
  }

  // Seed AI Model Registry (10 governed models covering P2 domains with domain-appropriate metrics)
  const modCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_ai_model_registry`).get() as { c: number }).c;
  if (modCnt === 0) {
    const insMod = db.prepare(`
      INSERT INTO p2_ai_model_registry (model_code, model_name, domain, model_type, active_version, purpose, training_period, features_json, primary_metric_name, primary_metric_value, metrics_json, deployment_status, drift_status, owner_role, last_executed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'HEALTHY', ?, datetime('now'))
    `);
    insMod.run('P2-MOD-CHURN', 'Cohort-Calibrated Customer Churn Predictor', 'CUSTOMER_INTELLIGENCE', 'CLASSIFICATION', 'v1.2.0', 'Predict 7/30/60/90d inactivity risk per customer purchase cadence', '2026-01 to 2026-12', JSON.stringify(['recency_days', 'interpurchase_ratio', 'visit_frequency', 'spend_trend', 'complaint_flag']), 'ROC_AUC', 0.84, JSON.stringify({ precision: 0.81, recall: 0.78, f1Score: 0.79, rocAuc: 0.84, calibrationBrier: 0.14 }), 'BUSINESS_ANALYST');
    insMod.run('P2-MOD-CLV', 'Retention-Adjusted Contribution Margin CLV', 'CUSTOMER_INTELLIGENCE', 'REGRESSION', 'v1.1.0', 'Separate gross revenue CLV vs net contribution-margin CLV', '2026-01 to 2026-12', JSON.stringify(['aov_idr', 'monthly_freq', 'gross_margin_pct', 'survival_prob', 'cac_idr']), 'MAE_IDR', 145000, JSON.stringify({ maeIdr: 145000, r2: 0.76 }), 'FINANCE_MANAGER');
    insMod.run('P2-MOD-ELAST', 'Menu Price Elasticity & Margin Optimizer', 'PRICING_INTELLIGENCE', 'REGRESSION', 'v1.1.0', 'Estimate volume sensitivity and contribution margin lift under policy guardrails', '2026-01 to 2026-12', JSON.stringify(['price_delta_pct', 'channel_code', 'day_of_week', 'promo_flag', 'substitute_price']), 'R2_FIT', 0.68, JSON.stringify({ r2: 0.68, rmseUnits: 4.2, approvalAdoptionPct: 82 }), 'COST_CONTROLLER');
    insMod.run('P2-MOD-LOC', 'Geospatial Site Scoring & Cannibalization Model', 'LOCATION_INTELLIGENCE', 'OPTIMIZATION', 'v1.0.4', 'Multi-criteria outlet location scoring and radius overlap cannibalization', '2025-12 to 2026-12', JSON.stringify(['population_proxy', 'accessibility', 'competitor_density', 'rent_ratio', 'haversine_overlap']), 'CALIBRATION_CORR', 0.79, JSON.stringify({ rankCorrelation: 0.79, capexErrPct: 6.5 }), 'OPERATIONS_DIRECTOR');
    insMod.run('P2-MOD-FRAUD', 'Cross-Domain Anomaly & Z-Score Risk Engine', 'FRAUD_INTELLIGENCE', 'ANOMALY_DETECTION', 'v2.0.1', 'Detect POS, inventory, procurement, GL, and workforce statistical anomalies', 'Rolling 90d Baseline', JSON.stringify(['void_rate_z', 'stock_adj_z', 'ppv_pct', 'duplicate_invoice', 'ot_ratio_z']), 'ALERT_PRECISION', 0.86, JSON.stringify({ alertPrecision: 0.86, falsePositiveRate: 0.14, confirmedRate: 0.72, latencyMs: 38 }), 'AUDITOR');
    insMod.run('P2-MOD-MAINT', 'Equipment Failure Probability & TCO Estimator', 'MAINTENANCE_INTELLIGENCE', 'CLASSIFICATION', 'v1.0.2', 'Score breakdown risk using operating hours, thermal drift & PM overdue gap', 'Equipment Lifecycle', JSON.stringify(['operating_hours', 'pm_overdue_days', 'temp_deviation', 'prior_wo_count', 'vibration_index']), 'F1_SCORE', 0.80, JSON.stringify({ precision: 0.82, recall: 0.78, f1Score: 0.80 }), 'OPERATIONS_MANAGER');
    insMod.run('P2-MOD-ESG', 'ESG Carbon & Resource Intensity Estimator', 'SUSTAINABILITY', 'REGRESSION', 'v1.0.0', 'Calculate waste, packaging, utility CO2e intensity separating measured vs allocated', 'Monthly Ledger', JSON.stringify(['kwh_usage', 'water_m3', 'waste_kg', 'packaging_kg', 'emission_factor']), 'DATA_COMPLETENESS_PCT', 88.5, JSON.stringify({ dataCompletenessPct: 88.5, factorUncertaintyPct: 11.2 }), 'COST_CONTROLLER');
    insMod.run('P2-MOD-SIM', 'QSR Financial & Operational Constrained Optimizer', 'SCENARIO_SIMULATION', 'OPTIMIZATION', 'v1.3.0', 'Simulate P&L/CF scenarios and optimize mix, capacity & staffing constraints', 'Historical + Live POS', JSON.stringify(['price_pct', 'volume_pct', 'food_cost_pct', 'labor_hours', 'kitchen_cap']), 'SOLVER_FEASIBILITY_PCT', 100.0, JSON.stringify({ feasibilityPct: 100, constraintViolations: 0 }), 'CFO');
    insMod.run('P2-MOD-COPILOT', 'FEEF Grounded Semantic Decision Copilot', 'AI_COPILOT', 'LLM_COPILOT', 'v2.0.0', 'Answer natural-language cross-HUB queries grounded in SQL + Gemini 4 Hydrogen', 'Real-Time Grounded', JSON.stringify(['rbac_role', 'outlet_scope', 'injection_shield', 'semantic_sql', 'citations']), 'GROUNDING_FIDELITY_PCT', 100.0, JSON.stringify({ groundingFidelityPct: 100, injectionBlockRatePct: 100, piiMaskingRatePct: 100 }), 'SUPER_ADMIN');
  }
}
