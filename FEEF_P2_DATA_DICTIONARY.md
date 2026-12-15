# FEEF P2 — Database Data Dictionary (`server/modules/p2/p2Schema.ts`)

All `p2_*` tables reside inside `ibofip_qsr.db` (`better-sqlite3`) alongside core and `p1_*` tables. Foreign keys enforce referential integrity to `customers`, `products`, `outlets`, `maintenance_equipment`, and `p2_ai_model_registry`.

## 1. M01 — Customer Intelligence Tables
- **`p2_customer_churn_predictions`**: Cohort-calibrated multi-horizon churn scores.
  - Key columns: `prediction_code` (UNIQUE), `customer_id` (FK `customers.id`), `cohort_label`, `model_version`, `recency_days`, `avg_interpurchase_days`, `prob_7d`, `prob_30d`, `prob_60d`, `prob_90d`, `risk_tier` (`LOW|MEDIUM|HIGH|CRITICAL`), `confidence_pct`, `contributing_factors_json`, `baseline_comparison_json`, `predicted_at`.
- **`p2_customer_clv_snapshots`**: Separates gross revenue CLV from net contribution-margin CLV.
  - Key columns: `customer_id` (FK), `historical_revenue_clv_idr`, `historical_cm_clv_idr`, `predicted_revenue_clv_idr`, `predicted_cm_clv_idr`, `retention_adjusted_clv_idr`, `acquisition_cost_idr`, `net_customer_profit_idr`, `computed_at`.
- **`p2_customer_nba_recommendations`**: Approval-gated retention & upsell proposals.
  - Key columns: `rec_code` (UNIQUE), `customer_id`, `segment_code`, `business_objective`, `action_type`, `suggested_action`, `expected_conversion_pct`, `estimated_cost_idr`, `expected_cm_idr`, `over_discount_risk`, `success_metric`, `status` (`PENDING_APPROVAL|APPROVED|REJECTED|DISPATCHED`), `decided_by`, `decided_role`, `decided_at`.
- **`p2_campaign_experiments`**: Treatment vs holdout campaign incrementality & ROMI tracker.
  - Key columns: `experiment_code` (UNIQUE), `campaign_name`, `segment_code`, `channel`, `treatment_count`, `holdout_count`, `treatment_conv_pct`, `holdout_conv_pct`, `incremental_revenue_idr`, `incremental_gp_idr`, `cannibalization_est_idr`, `campaign_cost_idr`, `romi_pct`, `status`.

## 2. M02 — Dynamic Pricing Intelligence Tables
- **`p2_price_elasticity_models`**: Per-SKU elasticity parameters with evidence classification.
  - Key columns: `product_id` (UNIQUE FK `products.id`), `model_version`, `elasticity_coeff`, `evidence_type` (`OBSERVED_CORRELATION|CONTROLLED_EXPERIMENT|POLICY_ASSUMPTION`), `confidence_interval_low`, `confidence_interval_high`, `r2_fit`, `substitute_sku`, `seasonality_factor`, `sample_observations`.
- **`p2_pricing_rules`**: Commercial margin floor and price-change guardrails.
  - Key columns: `rule_code` (UNIQUE), `rule_name`, `scope_type` (`OUTLET|CHANNEL|TIME_WINDOW|PROMOTION|INVENTORY_SENSITIVE|DEMAND_BASED`), `scope_value`, `min_margin_floor_pct`, `max_price_change_pct`, `require_approval` (`1` mandatory), `active`, `updated_by`.
- **`p2_pricing_recommendations`**: Human-gated SKU pricing proposals.
  - Key columns: `rec_code` (UNIQUE), `product_id` (FK), `outlet_id` (FK nullable), `channel_code`, `objective`, `current_price_idr`, `recommended_price_idr`, `price_change_pct`, `expected_units`, `expected_revenue_idr`, `expected_cm_idr`, `confidence_interval`, `assumptions_json`, `rationale`, `status` (`PENDING_APPROVAL|APPROVED|REJECTED|APPLIED`), `decided_by`, `decided_role`, `decision_notes`, `decided_at`.

## 3. M03 — Location & Expansion Intelligence Tables
- **`p2_location_score_weights`**: Re-weightable scoring model criteria (enforced sum = 100%).
  - Key columns: `criterion_key` (UNIQUE), `criterion_label`, `weight_pct`, `updated_by`, `updated_at`.
- **`p2_location_competitors`**: Lawfully sourced competitor coordinates for Haversine overlap analysis.
  - Key columns: `competitor_code` (UNIQUE), `brand_name`, `city`, `district`, `latitude`, `longitude`, `category`, `price_tier`, `public_rating`, `opening_hours`, `source_provenance`, `observation_date`.

## 4. M05 — Predictive Maintenance Tables
- **`p2_equipment_readings`**: Equipment runtime & sensor logs.
  - Key columns: `equipment_id` (FK `maintenance_equipment.id`), `operating_hours`, `temperature_c`, `energy_kwh`, `vibration_index`, `sensor_source` (`TELEMETRY_SENSOR|MANUAL_LOG|ALLOCATED_ESTIMATE`), `recorded_by`, `recorded_at`.
- **`p2_maintenance_predictions`**: Failure scores, sensor-gated RUL, and 24-month Maintain vs Replace TCO.
  - Key columns: `prediction_code` (UNIQUE), `equipment_id` (FK), `failure_probability_pct`, `maintenance_priority` (`LOW|MEDIUM|HIGH|CRITICAL`), `rul_hours_estimate` (nullable unless `TELEMETRY_SENSOR`), `rul_supported_by_sensors`, `disruption_risk_idr`, `recommended_strategy` (`PREVENTIVE_MAINTAIN|REPAIR_NOW|REPLACE_ASSET`), `tco_maintain_idr`, `tco_replace_idr`, `rationale`, `status` (`OPEN|WORK_ORDER_CREATED|DISMISSED`), `linked_wo_id`.

## 5. M06 — Sustainability & ESG Tables
- **`p2_emission_factors`**: Reference CO2e conversion factors with uncertainty bounds.
  - Key columns: `factor_code` (UNIQUE), `category` (`ELECTRICITY|FUEL|REFRIGERATION|WASTE|PACKAGING|TRANSPORT|INGREDIENTS`), `factor_name`, `kg_co2e_per_unit`, `unit`, `source_reference`, `uncertainty_pct`.
- **`p2_sustainability_logs`**: Monthly utility & packaging records with strict measurement provenance.
  - Key columns: `log_code` (UNIQUE), `outlet_id` (FK `outlets.id`), `period_ym`, `resource_type` (`ELECTRICITY|WATER|FUEL|PACKAGING|REFRIGERATION|TRANSPORT`), `quantity`, `unit`, `cost_idr`, `is_reusable`, `is_recyclable`, `data_basis` (`MEASURED|ALLOCATED_ESTIMATE`), `factor_code`, `estimated_co2e_kg`, `recorded_by`.

## 6. M07 — Market Intelligence Tables
- **`p2_market_competitors`**: Attributable competitor profiles (`source_name`, `source_url`, `observation_date`).
- **`p2_market_price_observations`**: Comparable SKU price benchmarks with portion weight and dine-in vs delivery comparison.
- **`p2_market_trends`**: Commodity, consumer, labor, and regulatory signals (`OPPORTUNITY|COST_PRESSURE|RISK|NEUTRAL`).
- **`p2_market_opportunities`**: Quantified commercial opportunities with estimated annual value and confidence %.

## 7. M08 — Simulation & Optimization Tables
- **`p2_simulation_scenarios`**: Saved multi-lever P&L, cash flow, IRR/NPV, and kitchen capacity scenarios (`approval_status`: `DRAFT|SUBMITTED|APPROVED|REJECTED`).
- **`p2_optimization_runs`**: Constrained optimization allocation outputs (`MAX_CM|MIN_WASTE|MIN_OPEX|MIN_STOCKOUT|MAX_CAPACITY`) with constraint metadata.

## 8. M10 & Acceptance Testing Tables + Existing Extensions
- **`p2_ai_model_registry`**: Governed model inventory (`P2-MOD-CHURN`, `P2-MOD-CLV`, `P2-MOD-ELAST`, `P2-MOD-LOC`, `P2-MOD-FRAUD`, `P2-MOD-MAINT`, `P2-MOD-ESG`, `P2-MOD-SIM`, `P2-MOD-COPILOT`) with version history and metrics JSON.
- **`p2_ai_drift_alerts`**: Drift & data quality alert log (`OPEN|REVIEWED|RETRAIN_APPROVED|DISMISSED`).
- **`p2_test_runs`**: Persistent execution history for the P2 acceptance suite (`P2-T01`–`P2-T10`).
- **Schema Extensions on Existing Tables:**
  - `menu_recommendations.p2_rationale_json`
  - `ai_recommendations.p2_module_id`
