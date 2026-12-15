# FEEF P2 — Cross-HUB Integration Matrix

`HUB_P2` acts as an intelligence overlay across `HUB_01` through `HUB_05`, `SHARED`, and `HUB_P1`, consuming live operational records and dispatching governed events back into platform workflows.

| P2 Module | Upstream Read Dependencies (`HUB_01`–`HUB_P1`) | Downstream Write / Workflow Integration | Real-Time Event / Approval Path |
|---|---|---|---|
| **P2.0 Command Center** | All 10 P2 services + `outlets` + `p2_ai_model_registry` | Read-only executive synthesis & JSON telemetry export | Reads outlet-scoped aggregations (`?outletId=`) |
| **P2.1 Customer Intel** | `customers`, `crm_segments`, `crmEngine.getCustomer360`, POS orders | `p2_customer_nba_recommendations`, `p2_campaign_experiments` | `P2_CUSTOMER_NBA_DECIDED` -> `platform_events` |
| **P2.2 Dynamic Pricing** | `menuEngineeringEngine` (BOM costs & margins), `getMenuCombinationIntelligence` | `p2_pricing_recommendations` (no live `products` mutation until approved) | Human approval gate (`APPROVED`/`REJECTED`/`APPLIED`) + `audit_logs` |
| **P2.3 Location Intel** | `expansionEngine.getExpansionIntelOverview`, `evaluateProposedOutletFeasibility`, `outlets` | `p2_location_score_weights`, `p2_location_competitors`, expansion approval transitions | `expansionEngine.transitionExpansionApproval` + `audit_logs` |
| **P2.4 Fraud Intel** | `fraudEngine`, `overtime_records`, `outlets`, `fraud_access_events` | `fraud_alerts` (correlation-tagged workforce alerts), `fraud_cases` | `transitionFraudCase` lifecycle + `audit_logs` |
| **P2.5 Predictive Maint.** | `maintenanceEngine.getMaintenanceOverview`, `maintenance_work_orders` | `p2_equipment_readings`, `p2_maintenance_predictions`, real `maintenance_work_orders` | Spawns WO directly into `HUB_03` / `HUB_P1` Maintenance Ops |
| **P2.6 Sustainability & ESG** | `foodCostEngine`, `waste_records`, `outlets`, `pos_transactions` | `p2_sustainability_logs`, `p2_emission_factors` | `audit_logs` on new measurement logs |
| **P2.7 Market Intel** | `products` (comparable SKU pricing & margins) | `p2_market_competitors`, `p2_market_price_observations`, `p2_market_trends`, `p2_market_opportunities` | Stale observation detection (`> 30` days) |
| **P2.8 Scenario Sim** | `calculationEngine.runFinancialModelEngine`, `menuEngineeringEngine` | `p2_simulation_scenarios`, `p2_optimization_runs` | Finance/Management approval workflow (`DRAFT` -> `APPROVED`/`REJECTED`) |
| **P2.9 AI Copilot** | Cross-HUB SQL (`sales_orders`, `pos_transactions`, `outlets`, `foodCostEngine`, `forecast_runs`, `crmEngine`, `maintenanceEngine`, `calculationEngine`) | `ai_conversations`, `ai_query_logs`, `ai_recommendations` (`p2_module_id = 'p2_copilot'`) | Drafts flow into `ApprovalCenterView` (`PENDING_APPROVAL`, human-gated) |
| **P2.10 AI Governance** | `biEngine.scanBiDataQuality`, `forecast_runs`, `moduleHealthEngine` | `p2_ai_model_registry`, `p2_ai_drift_alerts`, `p2_test_runs` | `moduleHealthEngine` aggregates `p2_suite` into 72-module scorecard |
