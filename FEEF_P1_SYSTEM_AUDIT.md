# FEEF P1 — SYSTEM AUDIT REPORT

**Project:** FEEF — Operational Excellence & Intelligent Operations Management (P1)  
**Platform Base:** NusaQSR Intelligence (`IBOFIP-QSR-001`)  
**Audit Date:** 2026-12-15  
**Scope:** Full repository audit prior to P1 implementation (`server.ts`, `server/*.ts`, `server/core/*`, `server/modules/*`, `ibofip_qsr.db`, `src/App.tsx`, `src/views/*`, `design-system/nusaqsr-intelligence/`).

---

## 1. Repository & Stack Overview

| Component | Implementation | Observations |
|---|---|---|
| **Runtime & Server** | Node.js 22 + Express 4 (`server.ts`, 6,263 lines) + `ws` | Serves REST `/api/v1/*`, `/ws/kds`, `/ws/platform`, and Vite SPA middleware on port `3000`. |
| **Database** | `better-sqlite3` (`ibofip_qsr.db`, WAL + FK ON) | **213 SQLite tables** already initialized and seeded with QSR multi-outlet operational & financial data. |
| **Frontend** | React 19 + TypeScript + Vite 8 + Tailwind CSS v4 | **5 Enterprise Hubs + Shared Services** in `src/App.tsx`, 36 view modules, `EChartBox`, `DataTable`, UI primitives (`StatCard`, `SectionCard`, `PageHeader`, `StatusIndicator`, `FeedbackBanner`). |
| **Design System** | `design-system/nusaqsr-intelligence/MASTER.md` | Swiss institutional grid (`#F8FAFC` canvas, `1px` borders, `#2563EB` primary blue, `#10B981` success, `#F59E0B` warning, `#EF4444` danger, zero-pill metadata, `tabular-nums`). |
| **Security & RBAC** | `server/core/security/rbac.ts` + `schemaExtensions.ts` | DB-backed `rbac_roles` & `rbac_permissions` (16 roles currently; P1 requires expanding to 26 roles including `OPERATIONS_DIRECTOR`, `PRODUCTION_SUPERVISOR`, `KITCHEN_SUPERVISOR`, `HR_MANAGER`, `WORKFORCE_PLANNER`, `INVENTORY_MANAGER`, `FINANCE_MANAGER`, `COST_CONTROLLER`, `PROCUREMENT_MANAGER`, `BUSINESS_ANALYST`). |

---

## 2. Existing Engine Mapping for P1 Reuse

| P1 Module | Existing Backend Engine(s) | Existing Frontend View(s) | Existing Database Tables | Reuse Strategy |
|---|---|---|---|---|
| **01 · Operational Excellence Command Center** | `biEngine.ts`, `platformRouter.ts`, `calculationEngine.ts` | `ExecutiveOverviewView.tsx`, `BiControlTowerView.tsx`, `ApprovalCenterView.tsx` | `platform_notifications`, `platform_domain_events`, `audit_logs`, `kpi_framework` | Add centralized `kpiEngine.ts` & `p1CommandService.ts` aggregating live SQLite metrics without duplicating transaction tables. |
| **02 · Advanced Production Planning & Capacity** | `kdsEngine.ts`, `recipeBomEngine.ts`, `inventoryEngine.ts` | `KitchenDisplayView.tsx` (`KdsProductionTab`) | `production_orders`, `production_batches`, `production_consumption`, `production_outputs`, `kitchen_stations`, `preparation_time_standards` | Extend `kdsEngine.ts` with demand-based plan generator (`p1_production_plans`), hourly schedules (`p1_production_schedules`), capacity alerts, adjustment logs, and consumption policy guard. |
| **03 · Workforce Intelligence & Labor Productivity** | `hrEngine.ts` | `WorkforceManagementView.tsx` | `employees`, `departments`, `job_positions`, `shift_schedules`, `shift_assignments`, `attendance_records`, `leave_requests`, `overtime_records`, `payroll_records` | Reuse `employees`, `attendance_records`, `shift_assignments`, `payroll_records`; add `p1_shift_templates`, `p1_employee_station_skills`, `p1_labor_allocations`, and workload-based staffing approvals. |
| **04 · Food Waste, Yield & Production Efficiency** | `foodCostEngine.ts`, `inventoryEngine.ts`, `kdsEngine.ts` | `InventoryProcurementView.tsx`, `FoodCostVarianceView.tsx` | `waste_records`, `production_batches`, `production_outputs`, `inventory_ledger` | Reuse `waste_records` & `inventory_ledger`; add 5-group waste classification, threshold approval rules, `p1_yield_measurements` (5 yield stages), and `p1_waste_insights` hypotheses. |
| **05 · Food Cost Variance & Profitability** | `foodCostEngine.ts`, `recipeBomEngine.ts`, `menuEngineeringEngine.ts` | `FoodCostVarianceView.tsx`, `MenuEngineeringView.tsx` | `food_cost_variance_config`, `variance_investigations`, `recipe_versions`, `recipe_version_items`, `inventory_ledger`, `invoice_matches` | Extend `foodCostEngine.ts` with 5-way reconciled decomposition (`Price + Quantity + Yield + Waste + Mix = Total Variance`), negative variance investigation flag, and Corporate→Supplier drill-down. |
| **06 · Budget, Expense & Operational Cost Control** | `financeEngine.ts`, `expenseEngine.ts` | `FinanceControlTowerView.tsx`, `ExpenseManagementView.tsx`, `ApprovalCenterView.tsx` | `financial_budgets`, `budget_lines`, `budget_approvals`, `expense_requests`, `recurring_expenses`, `journal_entries`, `period_locks` | Reuse `financial_budgets` & `expense_requests`; add `p1_budget_commitments`, `p1_expense_approval_matrix` (SoD), 8-stage expense workflow, duplicate invoice detection, and expense forecasting. |
| **07 · Multi-Outlet Benchmarking Intelligence** | `calculationEngine.ts`, `foodCostEngine.ts`, `crmEngine.ts` | `ExecutiveOverviewView.tsx` (modeled scorecard) | `outlets`, `sales_orders`, `kitchen_order_tickets`, `attendance_records`, `waste_records`, `customer_complaints` | Build `p1FinanceBenchService.ts` benchmarking engine using real operational tables + `p1_benchmark_groups`, `p1_benchmark_weights`, `p1_outlet_kpi_snapshots`, `p1_outlet_improvement_plans`. |
| **08 · AI Demand Forecasting & Planning Intel** | `biEngine.ts`, `recipeBomEngine.ts`, `inventoryEngine.ts` | `BiControlTowerView.tsx` | `forecast_models`, `forecast_runs`, `forecast_results`, `model_evaluations`, `ai_recommendations`, `reorder_rules` | Extend `biEngine.ts` with censored demand detection, WAPE & zero-safe MAPE, baseline comparison, multi-horizon Demand-to-Operations plans (`p1_forecast_operational_plans`), and human approval queue. |

---

## 3. Technical Risks & Integrity Constraints Verified

1. **No Double Deduction of Inventory:** `posEngine.ts` deducts BOM ingredients on order payment/completion (`SALES_CONSUMPTION`), while `kdsEngine.ts` deducts ingredients on batch start (`PRODUCTION_CONSUMPTION`). P1 Production-to-Inventory enforces an explicit `consumption_policy` (`AT_POS_SALE` vs `AT_PRODUCTION_EXECUTION`) and records `finished_goods_produced` without re-deducting ingredients on subsequent POS sale when `finished_goods_batch_id` is consumed.
2. **No Waste Double-Counting in Actual COGS:** `foodCostEngine.ts` already computes `Actual COGS Pool = Opening + Purchases + TransfersIn - TransfersOut - Closing`. In P1 5-way variance decomposition, recorded `Waste Variance` is separated as an identified sub-component of total actual consumption rather than added on top of `Actual COGS`.
3. **No Double-Counting of Committed vs Actual vs Paid Expenses:** `p1_budget_commitments` explicitly tracks `COMMITTED` (approved PR/PO/pending expense), `ACTUAL_POSTED` (posted GL invoice/expense), and `PAID` (cash disbursement) as non-overlapping stages.
4. **Strict RBAC & Separation of Duties:** All P1 mutations enforce `requirePermission(...)`, outlet scoping where applicable, and SoD checks preventing a requester from approving their own expense, budget, waste adjustment, or production plan.
5. **AI Human-in-the-Loop Governance:** AI forecasts, anomaly hypotheses, and staffing/production/replenishment recommendations are strictly persisted in reviewable states (`HYPOTHESIS` / `RECOMMENDED`) and never auto-post to schedules, inventory, or GL without authorized manager approval.
