# FEEF — FEATURE INVENTORY

**Scope:** Verified catalog of all existing features, submodules, frontend views, backend endpoints, and database tables discovered in the FEEF repository.

---

## Inventory Classification Key
- **HUB:** Target 5-Hub Enterprise Domain (`HUB 01`–`HUB 05`, `SHARED`)
- **Lifecycle:** Current audited status (`FUNCTIONAL`, `PARTIALLY INTEGRATED`, `DUPLICATED`, `MISSING`)

---

## 1. HUB 01 — Business Command Center
| Module ID | Feature / Module | Frontend Location | Backend Engine & APIs | Key Tables | Audited Status |
|---|---|---|---|---|---|
| `01.1` | **Executive Dashboard** | `ExecutiveOverviewView.tsx` | `calculationEngine.ts`, `/api/v1/models/calculate`, `/api/v1/context` | `organizations`, `outlets`, `business_assumptions` | `FUNCTIONAL` |
| `01.2` | **Strategic Management** | `StrategyFoundationView.tsx`, `AssumptionsHubView.tsx`, `BusinessLogicWorkflowView.tsx` | `server.ts` `/api/v1/strategy/*`, `/api/v1/assumptions-hub/*` | `business_model_design`, `strategy_canvas_blocks`, `strategic_initiatives`, `kpi_framework` | `FUNCTIONAL` |
| `01.3` | **Business Feasibility** | `FeasibilityMarketView.tsx` | `server.ts` `/api/v1/feasibility/*` | `market_feasibility`, `location_candidates`, `benchmarks` | `FUNCTIONAL` |
| `01.4` | **Commercial Performance** | `CommercialSalesView.tsx` (Revenue Intelligence section) | `/api/v1/commercial`, `/api/v1/commercial/revenue-intelligence` | `sales_channels`, `products`, `pos_transactions` | `PARTIALLY INTEGRATED` (needs Hub 01 routing alignment + real POS `sales_orders` linkage) |
| `01.5` | **Scenario & Risk** | `ScenarioRiskLabView.tsx` | `calculationEngine.ts`, `/api/v1/risk/*` | `custom_scenario_config`, `monte_carlo_runs`, `risk_register` | `FUNCTIONAL` |
| `01.6` | **Corporate Governance & BI** | `BusinessIntelligenceView.tsx`, `ReportsDocumentsView.tsx`, `AdministrationView.tsx` | `/api/v1/intelligence/overview`, `/api/v1/reports/export`, `/api/v1/migration/*` | `formula_registry`, `source_worksheets`, `audit_logs` | `PARTIALLY INTEGRATED` (split across Admin/BI; `audit_logs` under-populated) |

## 2. HUB 02 — Commercial, POS & Customer Experience
| Module ID | Feature / Module | Frontend Location | Backend Engine & APIs | Key Tables | Audited Status |
|---|---|---|---|---|---|
| `02.1` | **POS & Cashier** | `AdvancedPosView.tsx` (+ `pos/*`), `OperationsPosView.tsx` | `posEngine.ts` (`/api/v1/pos/*`), legacy `/api/v1/transactions` | `pos_sessions`, `pos_session_cash_movements`, `sales_orders` | `DUPLICATED` (legacy `OperationsPosView` + `pos_transactions` alongside `AdvancedPosView`) |
| `02.2` | **Order Management** | `AdvancedPosView.tsx` (Orders & Hold Queue tab) | `/api/v1/pos/orders`, `/api/v1/pos/orders/:id/resume`, `/status` | `sales_orders`, `sales_order_items`, `sales_order_status_history` | `PARTIALLY INTEGRATED` (embedded tab only; no direct Hub 02.2 route) |
| `02.3` | **Product & Menu** | `CommercialSalesView.tsx`, `MenuEngineeringView.tsx` | `/api/v1/products`, `/api/v1/pos/catalog`, `/api/v1/menu-engineering/*` | `products`, `product_variants`, `product_modifiers`, `product_price_history` | `FUNCTIONAL` |
| `02.4` | **Payment & Settlement** | `AdvancedPosView.tsx` (Payments & Settlement tab) | `/api/v1/pos/payments`, `/reconcile`, `/api/v1/pos/receipts` | `sales_payments`, `payment_methods`, `payment_gateway_transactions`, `receipt_records` | `PARTIALLY INTEGRATED` (embedded tab only; gateway & receipt tables currently 0 rows) |
| `02.5` | **Promotion & Campaign** | `CommercialSalesView.tsx`, `CrmLoyaltyView.tsx` | `crmEngine.ts` (`/api/v1/crm/promotions`, `/vouchers`, `/marketing/dispatch`), `/api/v1/promotions` | `promotion_campaigns`, `promotions`, `promotion_rules`, `crm_vouchers` | `DUPLICATED` (`promotions` legacy vs `promotion_campaigns` CRM) |
| `02.6` | **Customer 360** | `CrmLoyaltyView.tsx` (`crm/*`) | `crmEngine.ts` (`/api/v1/crm/customers*`, `/loyalty/*`, `/rfm/*`, `/feedback`, `/complaints`) | `customers`, `customer_identifiers`, `loyalty_accounts`, `loyalty_transactions`, `customer_consents` | `FUNCTIONAL` |
| `02.7` | **Sales Channels** | `CommercialSalesView.tsx`, `AdvancedPosView.tsx` | `/api/v1/sales/channels/:id`, `/api/v1/pos/sync*` | `sales_channels`, `pos_sync_queue` | `PARTIALLY INTEGRATED` |
| `02.8` | **Transaction Control** | `AdvancedPosView.tsx` (Void/Refund), `FraudRiskView.tsx` | `/api/v1/pos/orders/:id/void`, `/refund`, `/api/v1/fraud/*` | `sales_refunds`, `sales_discounts`, `fraud_alerts` | `PARTIALLY INTEGRATED` (requires direct Hub 02.8 access) |

## 3. HUB 03 — Operations & Supply Chain
| Module ID | Feature / Module | Frontend Location | Backend Engine & APIs | Key Tables | Audited Status |
|---|---|---|---|---|---|
| `03.1` | **Outlet Management** | `OperationsPosView.tsx` (Outlets & Checklists) | `/api/v1/outlets*`, `/api/v1/operations/*` | `outlets`, `daily_checklists` | `FUNCTIONAL` |
| `03.2` | **Workforce** | `WorkforceManagementView.tsx` (`hr/*`) | `hrEngine.ts` (`/api/v1/hr/*`), legacy `/api/v1/workforce/*` | `employees`, `employee_contracts`, `attendance_records`, `shift_assignments`, `payroll_records`, `leave_requests` | `FUNCTIONAL` |
| `03.3` | **Kitchen Display (KDS)** | `KitchenDisplayView.tsx` (`kds/*`) | `kdsEngine.ts`, `kdsRealtime.ts` (`/api/v1/kds/*`, `/ws/kds`) | `kitchen_order_tickets`, `kitchen_ticket_items`, `kitchen_stations`, `kitchen_status_events` | `FUNCTIONAL` |
| `03.4` | **Production Planning** | `KitchenDisplayView.tsx` (Production Orders & Batches tab) | `kdsEngine.ts` (`/api/v1/kds/production*`), `recipeBomEngine.ts` (`/api/v1/recipe-bom/mrp`) | `production_orders`, `production_batches`, `production_consumption`, `production_outputs` | `PARTIALLY INTEGRATED` (needs Hub 03.4 direct navigation) |
| `03.5` | **Recipe & BOM** | `RecipeBomView.tsx` (`recipebom/*`) | `recipeBomEngine.ts` (`/api/v1/recipe-bom/*`) | `recipes`, `recipe_versions`, `recipe_version_items`, `unit_conversions`, `recipe_costing_policies` | `FUNCTIONAL` |
| `03.6` | **Inventory** | `InventoryProcurementView.tsx` (`inventory/*`) | `inventoryEngine.ts` (`/api/v1/warehouse/*`), legacy `/api/v1/inventory*` | `inventory_balances`, `inventory_batches`, `inventory_ledger`, `stock_counts`, `reorder_rules` | `DUPLICATED` (`stock_movements` legacy vs `inventory_ledger` authoritative) |
| `03.7` | **Warehouse** | `InventoryProcurementView.tsx` (Warehouses & Transfers tabs) | `inventoryEngine.ts` (`/api/v1/warehouse/warehouses`, `/locations`, `/transfers*`, `/scan`) | `warehouses`, `warehouse_locations`, `stock_transfers`, `stock_transfer_items` | `PARTIALLY INTEGRATED` (embedded sub-tabs) |
| `03.8` | **Procurement & Supplier** | `ProcurementCenterView.tsx` (`procurement/*`) | `procurementEngine.ts` (`/api/v1/procurement/*`) | `suppliers`, `purchase_requisitions`, `rfqs`, `purchase_orders`, `goods_receipts`, `supplier_invoices`, `supplier_scorecards` | `FUNCTIONAL` |
| `03.9` | **Food Safety & QA** | `KitchenDisplayView.tsx` (QC & Temperature Logs tab) | `kdsEngine.ts` (`/api/v1/kds/qc*`) | `qc_templates`, `qc_inspections`, `food_temperature_logs` | `PARTIALLY INTEGRATED` (embedded sub-tab) |
| `03.10` | **Distribution** | `InventoryProcurementView.tsx` (Transfers), `ExpansionManagementView.tsx` (Central Kitchen) | `inventoryEngine.ts` (`/api/v1/warehouse/transfers*`), `/api/v1/expansion/central-kitchen` | `stock_transfers`, `central_kitchen_config` | `PARTIALLY INTEGRATED` |
| `03.11` | **Maintenance Management** | *None* (only text note in `daily_checklists`) | *None* | *None* | **`MISSING`** |
| `03.12` | **Waste & Yield** | `InventoryProcurementView.tsx` (Waste), `FoodCostVarianceView.tsx`, `RecipeBomView.tsx` (Yield) | `/api/v1/warehouse/waste*`, `/api/v1/food-cost/waste*`, `/api/v1/recipe-bom/yield` | `waste_records`, `production_outputs` | `PARTIALLY INTEGRATED` (split across 3 modules; needs unified Waste & Yield entry + GL check) |
| `03.13` | **Outlet Expansion Operations** | *None* (only strategic `ExpansionManagementView.tsx`) | *None* (no pre-opening readiness checklist or commissioning workflow) | *None* | **`MISSING`** |

## 4. HUB 04 — Finance & Accounting
| Module ID | Feature / Module | Frontend Location | Backend Engine & APIs | Key Tables | Audited Status |
|---|---|---|---|---|---|
| `04.1` | **Cost & Margin** | `CostMarginEngineView.tsx` | `/api/v1/cost/intelligence`, `/api/v1/cost/config` | `cost_engine_config`, `business_assumptions` | `FUNCTIONAL` |
| `04.2` | **Budget** | `AccountingFinanceView.tsx`, `FinanceControlTowerView.tsx` (`finance/*`) | `financeEngine.ts` (`/api/v1/finance/budgets*`, `/api/v1/accounting/budgets`) | `financial_budgets`, `budget_lines`, `budget_approvals`, `budget_targets` | `PARTIALLY INTEGRATED` (requires direct Hub 04.2 route) |
| `04.3` | **Expense Management** | *None* (only generic cash tx / supplier invoice) | *None* (no expense request, approval, recurring opex, budget gate) | *None* | **`MISSING`** |
| `04.4` | **Accounting & GL** | `AccountingFinanceView.tsx`, `FinanceControlTowerView.tsx` | `financeEngine.ts` (`/api/v1/finance/coa`, `/mappings`, `/journals*`, `/auto-post`, `/closings/action`) | `chart_of_accounts`, `journal_entries`, `journal_lines`, `accounting_mappings`, `period_locks`, `financial_closings` | `FUNCTIONAL` |
| `04.5` | **Financial Statements** | `FinancialStatementsView.tsx`, `FinanceControlTowerView.tsx` | `calculationEngine.ts`, `financeEngine.ts` (`/api/v1/finance/overview`) | `journal_lines`, `chart_of_accounts`, `accounting_periods` | `FUNCTIONAL` |
| `04.6` | **Treasury & Cash** | `FinanceControlTowerView.tsx` (Cash & Bank Recon tab) | `financeEngine.ts` (`/api/v1/finance/cash-transactions`, `/bank-statements`, `/bank-reconciliations/*`) | `cash_accounts`, `cash_transactions`, `bank_statements`, `bank_reconciliations` | `PARTIALLY INTEGRATED` (embedded sub-tab) |
| `04.7` | **CAPEX, Fixed Assets, Debt & Equity** | `CapitalManagementView.tsx` | `/api/v1/capital/*` | `fixed_assets`, `loans`, `shareholders` | `FUNCTIONAL` |
| `04.8` | **Tax** | `TaxManagementView.tsx`, `FinanceControlTowerView.tsx` | `/api/v1/tax/*`, `/api/v1/finance/tax-transactions` | `tax_rules`, `tax_records`, `tax_transactions`, `tax_calendar`, `fiscal_reconciliations`, `taxpayer_profile` | `FUNCTIONAL` |
| `04.9` | **Investment & Valuation** | `InvestmentValuationView.tsx` | `/api/v1/models/calculate`, `/api/v1/valuation/sensitivity`, `/api/v1/decisions` | `investment_decisions`, `business_assumptions` | `FUNCTIONAL` |

## 5. HUB 05 — AI & Business Intelligence
| Module ID | Feature / Module | Frontend Location | Backend Engine & APIs | Key Tables | Audited Status |
|---|---|---|---|---|---|
| `05.1` | **AI Demand Forecasting** | `BiControlTowerView.tsx` (Forecasting tab) | `biEngine.ts` (`/api/v1/bi/forecasts/run`) | `forecast_models`, `forecast_runs`, `forecast_results` | `PARTIALLY INTEGRATED` (0 forecast_runs executed yet) |
| `05.2` | **Food Cost Variance Intelligence** | `FoodCostVarianceView.tsx` (`foodcost/*`) | `foodCostEngine.ts` (`/api/v1/food-cost/*`) | `food_cost_variance_config`, `variance_investigations`, `food_cost_period_closes` | `FUNCTIONAL` |
| `05.3` | **Menu Engineering Intelligence** | `MenuEngineeringView.tsx` (`menu/*`) | `menuEngineeringEngine.ts` (`/api/v1/menu-engineering/*`) | `menu_engineering_config`, `menu_price_simulations`, `menu_recommendations` | `FUNCTIONAL` |
| `05.4` | **Fraud & Anomaly Detection** | `FraudRiskView.tsx` (`fraud/*`) | `fraudEngine.ts` (`/api/v1/fraud/*`) | `fraud_detection_rules`, `fraud_alerts`, `fraud_investigation_cases`, `fraud_access_events` | `FUNCTIONAL` |
| `05.5` | **Expansion Intelligence** | `ExpansionManagementView.tsx` (`expansion/*`) | `expansionEngine.ts` (`/api/v1/expansion-intel/*`) | `expansion_proposed_outlets`, `expansion_capex_items`, `expansion_model_versions` | `FUNCTIONAL` |
| `05.6` | **Procurement Intelligence** | `ProcurementCenterView.tsx` (Scorecards & PPV analytics) | `procurementEngine.ts` (`/api/v1/procurement/overview`) | `supplier_scorecards`, `purchase_order_items` | `PARTIALLY INTEGRATED` |
| `05.7` | **Recipe & BOM Intelligence** | `RecipeBomView.tsx` (Variance, Yield, MRP tabs) | `recipeBomEngine.ts` (`/api/v1/recipe-bom/*`) | `recipe_versions`, `recipe_pos_consumption_logs` | `FUNCTIONAL` |
| `05.8` | **Customer Intelligence** | `CrmLoyaltyView.tsx` (RFM & Cohort analytics) | `crmEngine.ts` (`/api/v1/crm/rfm/recompute`) | `customer_segments`, `customers` | `PARTIALLY INTEGRATED` (`customer_segment_members` 0 rows) |
| `05.9` | **Workforce Intelligence** | `WorkforceManagementView.tsx` (Labor KPIs & Compliance) | `hrEngine.ts` (`/api/v1/hr/overview`) | `attendance_records`, `overtime_records`, `payroll_records` | `PARTIALLY INTEGRATED` |
| `05.10` | **Executive BI** | `BiControlTowerView.tsx`, `BusinessIntelligenceView.tsx` | `biEngine.ts` (`/api/v1/bi/overview`, `/quality/scan`), `/api/v1/intelligence/overview` | `analytics_snapshots`, `analytics_metrics`, `data_quality_checks` | `FUNCTIONAL` |
| `05.11` | **AI Operations Copilot** | `BiControlTowerView.tsx` (Copilot tab), `BusinessIntelligenceView.tsx` | `/api/v1/bi/copilot/query`, `/api/v1/copilot/analyze` | `ai_conversations`, `ai_query_logs`, `ai_recommendations` | `PARTIALLY INTEGRATED` (0 persisted queries; dual endpoint) |

## 6. Shared Platform Services
| Service ID | Service Name | Current Location | Current Coverage | Audited Status |
|---|---|---|---|---|
| `S.1` | **Module Health & Integration Control Center** | *None* | Only individual `/health` & `/run-acceptance-tests` per engine; no central orchestrator or UI | **`MISSING`** |
| `S.2` | **Unified Approval Center** | Scattered across Procurement, Finance, HR, Food Cost, Expansion | No cross-hub approval inbox | **`MISSING`** |
| `S.3` | **User, Configurable RBAC & Audit Logs** | `AdministrationView.tsx` (basic audit table + static role check) | 6 hardcoded roles; no DB permission matrix; 0 `audit_logs` rows | **`PARTIALLY INTEGRATED`** |
| `S.4` | **Notification Center & Real-Time Events** | `kdsRealtime.ts` (`/ws/kds`), `fraud_notifications` (2 rows) | Kitchen-only WS; no global platform bell/notifications | **`PARTIALLY INTEGRATED`** |
| `S.5` | **Synthetic Data Lab** | `SyntheticDataCenterView.tsx`, `syntheticEngine.ts` | Operational & isolated via `is_synthetic` flags | `FUNCTIONAL` |
| `S.6` | **System Settings, Backup & Formula Registry** | `AdministrationView.tsx` | Reset/restore exists; no automated backup/restore verification or `PRAGMA integrity_check` endpoint | **`PARTIALLY INTEGRATED`** |
