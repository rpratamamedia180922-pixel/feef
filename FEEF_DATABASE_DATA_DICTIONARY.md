# FEEF — DATABASE DATA DICTIONARY

**Database Engine:** SQLite (`better-sqlite3`, WAL mode, `foreign_keys = ON`)  
**Database File:** `ibofip_qsr.db`  
**Audited Existing Tables:** 200 tables (178 populated, 22 empty/event-driven)  
**Target Extension Tables (Phase 1–3):** 14 new shared/missing domain tables (`rbac_roles`, `rbac_permissions`, `rbac_user_assignments`, `maintenance_equipment`, `maintenance_schedules`, `maintenance_work_orders`, `maintenance_downtime_logs`, `expense_requests`, `recurring_expenses`, `expansion_opening_tasks`, `platform_notifications`, `platform_domain_events`, `module_health_runs`, `db_backup_snapshots`).

---

## 1. Domain Table Inventory & Core Key Schemas

### A. Core Organization, Outlets & Governance (HUB 01 & Shared)
| Table | PK | Key Columns & Relationships | Row Count |
|---|---|---|---:|
| `organizations` | `id` | `name`, `legal_entity`, `currency`, `forecast_months`, `active_scenario`, `calculation_version`, `model_locked`, `reporting_mode` | 1 |
| `outlets` | `id` | `code`, `name`, `city`, `opening_month`, `status`, `seating_capacity`, `kitchen_capacity_hourly`, `mature_daily_tx`, `base_aov_idr`, `monthly_rent_idr`, `initial_capex_idr`, `is_central_kitchen_linked` | 5 |
| `users` | `id` | `name`, `email`, `role`, `outlet_id`, `active` | 6 |
| `business_assumptions` | `id` | `param_key`, `param_name`, `param_value`, `unit`, `category`, `scenario` | 31 |
| `source_worksheets` | `id` | `sheet_code`, `sheet_name`, `module_code`, `formula_count`, `status` | 97 |
| `formula_registry` | `id` | `formula_id`, `source_sheet`, `original_formula`, `actual_result`, `difference_pct`, `verification_status` | 19 |
| `audit_logs` | `id` | `actor_name`, `actor_role`, `action`, `entity_type`, `entity_id`, `details_json`, `created_at` | 0 (to be enforced) |
| `business_model_design`, `strategy_canvas_blocks`, `strategic_initiatives`, `kpi_framework`, `business_lifecycle_phases`, `data_sources`, `historical_actuals` | `id` | Strategy canvas, initiatives, KPI targets, lifecycle phases | 1–9 |
| `market_feasibility`, `location_candidates`, `benchmarks` | `id` | Market TAM/SAM/SOM, site scores, QSR peer benchmarks | 3–6 |
| `risk_register`, `custom_scenario_config`, `monte_carlo_runs` | `id` | Risk matrix, custom stress shocks, 1,000-trial MC simulation metrics | 1–7 |

### B. Commercial, POS & Customer Experience (HUB 02)
| Table | PK | Key Columns & Relationships | Row Count |
|---|---|---|---:|
| `products` | `id` | `sku`, `name`, `category`, `selling_price_idr`, `product_mix_pct`, `packaging_cost_idr`, `active` | 8 |
| `product_variants`, `product_modifiers`, `product_price_history`, `product_lifecycle_events` | `id` | `product_id -> products.id`, variant price deltas, modifier pricing, audit price history | 6–10 |
| `sales_channels` | `id` | `code` (`DINE_IN`, `TAKEAWAY`, `DELIVERY`, `THIRD_PARTY`, etc.), `mix_pct`, `commission_pct`, `payment_fee_pct` | 5 |
| `pos_sessions`, `pos_session_cash_movements` | `id` | `outlet_id`, `cashier_name`, `opening_cash_idr`, `expected_cash_idr`, `actual_cash_idr`, `variance_idr`, `status` | 1 |
| `sales_orders` | `id` | `order_number`, `idempotency_key`, `outlet_id`, `session_id`, `customer_id`, `channel_code`, `order_status`, `payment_status`, `net_sales_idr`, `tax_idr`, `total_idr`, `journal_entry_id` | 2 |
| `sales_order_items`, `sales_item_modifiers`, `sales_order_status_history` | `id` | `order_id -> sales_orders.id`, `product_id`, `qty`, `line_net_idr`, modifiers | 2–4 |
| `sales_payments`, `payment_methods`, `payment_gateway_transactions`, `receipt_records` | `id` | Split payment lines, MDR fees, gateway settlement, thermal/digital receipts | 0–6 |
| `sales_discounts`, `sales_refunds`, `pos_sync_queue`, `pos_module_settings` | `id` | Discounts, void/refund reversals, offline batch queue, POS tax/loyalty config | 0–1 |
| `pos_transactions` *(Legacy compat)* | `id` | `tx_number`, `outlet_id`, `product_id`, `qty`, `net_amount_idr`, `journal_entry_id`, `status` | 4 |
| `customers`, `customer_identifiers`, `loyalty_accounts`, `loyalty_transactions`, `reward_catalog`, `reward_redemptions` | `id` | Customer 360 profile, tier, points balance, earn/burn ledger | 1–24 |
| `customer_segments`, `customer_segment_members`, `customer_consents`, `customer_feedback`, `customer_complaints`, `promotion_campaigns`, `crm_vouchers`, `marketing_events` | `id` | RFM segments, PDP consents, NPS/feedback, promos & vouchers | 0–40 |

### C. Operations, KDS, Recipe, Inventory, Procurement & HR (HUB 03)
| Table | PK | Key Columns & Relationships | Row Count |
|---|---|---|---:|
| `daily_checklists` | `id` | `outlet_id`, `check_date`, `shift_type`, `cash_expected_idr`, `cash_actual_idr`, `status` | 2 |
| `kitchen_stations`, `kitchen_order_tickets`, `kitchen_ticket_items`, `kitchen_status_events`, `preparation_time_standards` | `id` | Station routing, ticket state (`NEW`->`PREPARING`->`READY`->`SERVED`), SLA delays | 5–25 |
| `production_orders`, `production_batches`, `production_consumption`, `production_outputs`, `qc_templates`, `qc_inspections`, `food_temperature_logs` | `id` | Batch production, food safety QC checklists & temperature compliance | 1–3 |
| `ingredients` | `id` | `code`, `name`, `unit`, `unit_cost_idr`, `current_stock`, `reorder_point`, `safety_stock`, `waste_rate_pct` | 16 |
| `recipes`, `recipe_versions`, `recipe_version_items`, `recipe_sub_components`, `unit_conversions`, `recipe_costing_policies`, `recipe_pos_consumption_logs`, `recipe_audit_logs` | `id` | Authoritative versioned BOM, strict UoM conversions, idempotent POS BOM consumption ledger | 0–35 |
| `warehouses`, `warehouse_locations`, `inventory_balances`, `inventory_batches`, `inventory_ledger`, `stock_transfers`, `stock_transfer_items`, `stock_counts`, `stock_count_items`, `waste_records`, `reorder_rules`, `inventory_valuation_config` | `id` | Multi-warehouse FEFO batches, immutable transaction ledger, transfers, cycle counts, waste | 1–41 |
| `stock_movements`, `stock_adjustments` *(Legacy)* | `id` | Legacy stock logs; synced forward from `inventoryEngine` | 0 |
| `suppliers`, `supplier_contacts`, `supplier_contracts`, `supplier_scorecards` | `id` | Vendor master, tax ID/NPWP, SLA terms, composite scorecards | 4–9 |
| `purchase_requisitions`, `purchase_requisition_items`, `rfqs`, `rfq_items`, `supplier_quotations`, `supplier_quotation_items`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `supplier_invoices`, `invoice_matches`, `procurement_approvals`, `procurement_config` | `id` | Full P2P cycle: PR -> RFQ -> PO -> GRN -> 3-Way Match Invoice -> Payment | 1–6 |
| `employees`, `employee_contracts`, `employee_outlet_assignments`, `departments`, `job_positions`, `shift_schedules`, `shift_assignments`, `attendance_records`, `attendance_corrections`, `attendance_devices`, `leave_requests`, `overtime_records`, `payroll_periods`, `payroll_components`, `payroll_records`, `payslips`, `training_records`, `performance_reviews`, `hr_compliance_rules` | `id` | HRIS master, shifts, biometric/clock attendance, overtime/leave, statutory payroll & payslips | 1–63 |

### D. Finance, Accounting, Capital, Tax & Valuation (HUB 04)
| Table | PK | Key Columns & Relationships | Row Count |
|---|---|---|---:|
| `chart_of_accounts`, `accounting_mappings`, `accounting_periods`, `period_locks`, `financial_closings` | `id` | COA (Assets 1xxx, Liab 2xxx, Equity 3xxx, Rev 4xxx, COGS/Opex 5xxx/6xxx), automated event GL mapping | 2–28 |
| `journal_entries`, `journal_lines` | `id` | `entry_number`, `source_type`, `source_ref`, `total_debit`, `total_credit`, `status` (`POSTED`/`REVERSED`/`DRAFT`) | 11 / 39 |
| `financial_budgets`, `budget_lines`, `budget_approvals`, `budget_targets`, `forecast_versions` | `id` | Outlet/period budgets, approval workflow, budget vs actual controls | 2–11 |
| `cash_accounts`, `cash_transactions`, `bank_statements`, `bank_reconciliations`, `intercompany_transactions` | `id` | Treasury accounts, cash movements, bank statement matching, intercompany eliminations | 1–5 |
| `fixed_assets`, `loans`, `shareholders`, `cost_engine_config`, `investment_decisions` | `id` | CAPEX/depreciation, debt facilities, equity table, DCF verdict logs | 1–3 |
| `taxpayer_profile`, `tax_rules`, `tax_records`, `tax_transactions`, `tax_calendar`, `fiscal_reconciliations` | `id` | PBJT, PPN, PPh 21/23/Badan rules, accruals, fiscal reconciliations | 1–7 |

### E. AI, BI, Variance, Menu, Fraud & Expansion Intelligence (HUB 05)
| Table | PK | Key Columns & Relationships | Row Count |
|---|---|---|---:|
| `food_cost_variance_config`, `variance_investigations`, `food_cost_period_closes` | `id` | Theoretical vs Actual COGS, usage/PPV variance investigation workflow | 0–2 |
| `menu_engineering_config`, `menu_price_simulations`, `menu_recommendations` | `id` | Kasavana & Smith threshold config, price elasticity sims, menu actions | 1–5 |
| `fraud_detection_rules`, `fraud_alerts`, `fraud_investigation_cases`, `fraud_case_comments`, `fraud_case_evidence`, `fraud_access_events`, `fraud_notifications`, `fraud_policy_config` | `id` | Anomaly detection rules, explainable risk scoring, investigation cases, 403 logs | 1–10 |
| `expansion_proposed_outlets`, `expansion_capex_items`, `expansion_cannibalization_assumptions`, `expansion_model_versions`, `expansion_approval_logs`, `expansion_gates`, `central_kitchen_config` | `id` | Site registry, CAPEX lines, cannibalization radius, frozen DCF snapshots | 1–45 |
| `analytics_metrics`, `analytics_snapshots`, `forecast_models`, `forecast_runs`, `forecast_results`, `model_evaluations`, `anomaly_rules`, `anomaly_events`, `ai_recommendations`, `ai_conversations`, `ai_query_logs`, `ai_feedback`, `data_quality_checks`, `metric_definitions` | `id` | BI KPI definitions, forecasting engine runs, anomaly alerts, Gemini Copilot logs | 0–12 |

### F. Planned Extension Tables (Implemented in Phases 1–3)
| New Table | Module | Purpose |
|---|---|---|
| `rbac_roles`, `rbac_permissions`, `rbac_user_assignments` | `S.3` | 15-role enterprise matrix configurable per Hub/Module/Action/Outlet |
| `maintenance_equipment`, `maintenance_schedules`, `maintenance_work_orders`, `maintenance_downtime_logs` | `03.11` | Kitchen & store asset register, PM schedules, repair tickets, downtime & repair cost GL |
| `expense_requests`, `recurring_expenses` | `04.3` | Operational expense requests, multi-role approval, recurring opex templates, GL posting |
| `expansion_opening_tasks` | `03.13` | Pre-opening readiness tasks, licensing & commissioning handoff to active `outlets` |
| `platform_notifications`, `platform_domain_events` | `S.4` | Cross-hub notification inbox & event bus persistence backing `/ws/platform` |
| `module_health_runs` | `S.1` | Historical automated health, schema, endpoint & Scenario A–I test run telemetry |
| `db_backup_snapshots` | `S.6` | Verified SQLite snapshot archive log & `PRAGMA integrity_check` records |
