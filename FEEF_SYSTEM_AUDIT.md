# FEEF — SYSTEM AUDIT REPORT

**Platform:** FEEF (NusaQSR Intelligence / `IBOFIP-QSR-001`)  
**Audit Date:** 2026-12-15  
**Scope:** Full-stack repository, SQLite database (`ibofip_qsr.db`), backend engines (`server/`), API endpoints (`server.ts`), WebSocket realtime (`server/kdsRealtime.ts`), frontend views (`src/views/`), design system (`design-system/nusaqsr-intelligence/`), and cross-hub workflows.

---

## 1. Executive Summary

The FEEF / NusaQSR Intelligence codebase is a substantial, working full-stack QSR business, operational, financial, and AI intelligence application built on **React 19 + TypeScript + Vite 8 + Tailwind CSS**, backed by an **Express 4 (`server.ts`, 6,095 lines)** API server, **18 specialized TypeScript engines (`server/*.ts`)**, a **`better-sqlite3` database (`ibofip_qsr.db`) containing 200 tables**, **WebSocket KDS streaming (`/ws/kds`)**, **ECharts 6**, **XLSX**, and **Google GenAI (`@google/genai`)**.

### Key Audit Findings
1. **Rich Domain Engines Already Operational:** Core engines for POS (`posEngine.ts`), KDS & Production (`kdsEngine.ts`), Inventory & FEFO Warehouse (`inventoryEngine.ts`), Procurement 3-Way Match (`procurementEngine.ts`), Enterprise Finance & GL (`financeEngine.ts`), HRIS & Payroll (`hrEngine.ts`), CRM & Loyalty (`crmEngine.ts`), BI & AI Copilot (`biEngine.ts`), Food Cost Variance (`foodCostEngine.ts`), Menu Engineering (`menuEngineeringEngine.ts`), Fraud & Anomaly Detection (`fraudEngine.ts`), Expansion Intelligence (`expansionEngine.ts`), Recipe & BOM Costing (`recipeBomEngine.ts`), 36M Financial Calculation (`calculationEngine.ts`), and Synthetic Data Lab (`syntheticEngine.ts`) are implemented and connected to SQLite.
2. **Database Health (`ibofip_qsr.db`):** 200 tables exist; 178 tables are actively populated with realistic multi-outlet QSR baseline data (5 outlets, 6 users, 8 products, 16 ingredients, 9 recipe versions, 33 employees, 28 COA accounts, 11 balanced journal entries, 5 proposed expansion sites, 5 suppliers, etc.).
3. **Critical Architectural & Functional Gaps Identified:**
   - **Navigation & Domain Topology:** `src/App.tsx` currently organizes 31 views under 5 legacy groups (`00`–`14D`) rather than the target **5-Hub Enterprise Architecture** (+ Shared Platform Services). Several logical modules (e.g., Order Management, Payment & Settlement, Production Planning, Warehouse, Food Safety & QA, Budget, Treasury) live inside multi-tab views (`AdvancedPosView`, `KitchenDisplayView`, `InventoryProcurementView`, `FinanceControlTowerView`, `BiControlTowerView`) without top-level 5-Hub navigation routing.
   - **Missing Modules (Zero Dedicated Implementation):**
     - **03.11 Maintenance Management** (equipment register, preventive/corrective maintenance, work orders, spare parts, downtime tracking) — only a free-text `maintenance_log` column on `daily_checklists` exists.
     - **04.3 Expense Management** (operational expense requests, approval workflow, recurring opex templates, receipt tracking, budget validation, GL posting) — missing dedicated workflow.
     - **03.13 Outlet Expansion Operations** (pre-opening operational readiness checklist & commissioning handoff from `expansion_proposed_outlets` to `outlets`).
     - **Shared Platform Services:** Configurable DB-backed RBAC Permission Matrix (15 enterprise roles vs. 6 hardcoded roles), Unified Approval Center, Global Notification Center, Platform-Wide WebSocket Event Bus (`/ws/platform`), Automated Database Backup & Integrity Check endpoints, and **FEEF Module Health & Integration Control Center**.
   - **Legacy / Duplicate Paths & Audit Consistency:**
     - `stock_movements` (0 rows, legacy table) vs. `inventory_ledger` (41 rows, authoritative FEFO ledger). Legacy `/api/v1/transactions` and `/api/v1/inventory/movements` reference `stock_movements`, whereas `posEngine`, `kdsEngine`, `procurementEngine`, and `inventoryEngine` use `inventory_ledger`.
     - `audit_logs` has 0 baseline rows because some module engines write to dedicated audit tables (`recipe_audit_logs`, `fraud_access_events`) or skip logging on seed initialization.

---

## 2. Technology Stack & Architecture Inventory

| Layer | Technology / Pattern | Current State |
|---|---|---|
| **Frontend Framework** | React 19.0.1, TypeScript, Vite 8.3.0 | Clean SPA; 31 top-level views + 13 domain sub-directories (`src/views/*`) |
| **Styling & Design System** | Tailwind CSS v4 (`@import "tailwindcss";`, `@custom-variant dark`), `design-system/nusaqsr-intelligence/MASTER.md` | Compliant light/dark dual theme, tabular-nums, `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` |
| **Charts & Maps** | `echarts` 6.1.0 (`EChartBox`), Google Maps JS API (`expansion/`) | Interactive charts + location intelligence with quota-exceeded fallback |
| **Backend Server** | Express 4.21.2 (`server.ts`, 6,095 lines, `tsx` dev server) | Monolithic route registry (~175+ REST routes) calling 18 modular `server/*.ts` engines |
| **Database** | `better-sqlite3` 13.2.0 (`ibofip_qsr.db`) | 200 tables; foreign keys & WAL enabled in `server/db.ts` |
| **Realtime Transport** | `ws` 8.23.1 (`server/kdsRealtime.ts`) | Active WebSocket endpoint at `/ws/kds`; needs platform-wide `/ws/platform` |
| **AI Integration** | `@google/genai` 3.7.0 (`gemini-4-hydrogen` / server-side `GEMINI_API_KEY`) | Grounded read-only BI Copilot (`/api/v1/bi/copilot/query`, `/api/v1/copilot/analyze`) + variance/fraud explainers |
| **Export & Reporting** | `xlsx` 0.18.5 | Live XLSX, CSV, and JSON export across 17 report types (`/api/v1/reports/export`) |

---

## 3. Codebase & Engine Audit Matrix

| Engine File (`server/`) | Lines | Primary Responsibility | Health Endpoint | Acceptance Suite | DB Connectivity |
|---|---:|---|---|---|---|
| `db.ts` | — | Schema DDL (200 tables), migrations, seed/reset | — | — | Authoritative SQLite |
| `seedData.ts` | 475 | 97 source worksheets & 19 core formula registry nodes | — | — | Seeds metadata |
| `calculationEngine.ts` | — | 36M P&L, BS, CF, DCF/NPV/IRR, Monte Carlo, Sensitivity | `/api/v1/migration/formulas/validate-all` | Formula validation | Reads `business_assumptions`, `outlets` |
| `posEngine.ts` | 2,042 | Sessions, orders, split payments, BOM GL & PBJT sync, refunds, offline sync | `/api/v1/pos/health` | `/api/v1/pos/run-acceptance-tests` | `sales_orders`, `sales_payments`, `pos_sessions`, `journal_entries` |
| `kdsEngine.ts` | 1,827 | Kitchen tickets, station routing, production batches, QC & temp logs | `/api/v1/kds/health` | `/api/v1/kds/run-acceptance-tests` | `kitchen_order_tickets`, `production_orders`, `qc_inspections` |
| `kdsRealtime.ts` | 150 | WebSocket server `/ws/kds` for kitchen live updates | — | — | In-memory WS subscriptions |
| `inventoryEngine.ts` | 2,460 | Multi-warehouse FEFO ledger, transfers, stock counts, waste, reorder | `/api/v1/warehouse/health` | `/api/v1/warehouse/run-acceptance-tests` | `inventory_ledger`, `inventory_batches`, `stock_transfers`, `waste_records` |
| `procurementEngine.ts` | 2,609 | PRs, RFQs, POs, revisions, GRN, 3-way match invoices, scorecards | `/api/v1/procurement/health` | `/api/v1/procurement/run-acceptance-tests` | `purchase_requisitions`, `purchase_orders`, `goods_receipts`, `supplier_invoices` |
| `recipeBomEngine.ts` | 2,571 | Recipe registry, versioning, UoM strict conversion, costing, MRP, recall | `/api/v1/recipe-bom/health` | `/api/v1/recipe-bom/run-acceptance-tests` | `recipes`, `recipe_versions`, `unit_conversions`, `recipe_pos_consumption_logs` |
| `foodCostEngine.ts` | 2,066 | Theoretical vs Actual COGS, usage variance, PPV, waste GL | `/api/v1/food-cost/health` | `/api/v1/food-cost/run-acceptance-tests` | `food_cost_variance_config`, `variance_investigations`, `waste_records` |
| `menuEngineeringEngine.ts` | 1,719 | 4-quadrant Kasavana & Smith matrix, price simulator, lifecycle | `/api/v1/menu-engineering/health` | `/api/v1/menu-engineering/run-acceptance-tests` | `menu_engineering_config`, `menu_recommendations`, `product_price_history` |
| `hrEngine.ts` | 1,801 | Employees, PII encryption, clock/shifts, leave, overtime, payroll GL | `/api/v1/hr/health` | `/api/v1/hr/run-acceptance-tests` | `employees`, `attendance_records`, `payroll_records`, `payslips` |
| `crmEngine.ts` | 2,200+ | Customer 360, loyalty earn/redeem, RFM, promos, vouchers, complaints | `/api/v1/crm/health` | `/api/v1/crm/run-acceptance-tests` | `customers`, `loyalty_accounts`, `promotion_campaigns`, `crm_vouchers` |
| `financeEngine.ts` | 1,939 | COA, auto-posting rules, journals, budgets, cash/bank recon, closing | `/api/v1/finance/health` | `/api/v1/finance/run-acceptance-tests` | `chart_of_accounts`, `journal_entries`, `financial_budgets`, `bank_statements` |
| `fraudEngine.ts` | 2,369 | Real-time fraud rule scan, risk scoring, cases, evidence, 403 logging | `/api/v1/fraud/health` | `/api/v1/fraud/run-acceptance-tests` | `fraud_detection_rules`, `fraud_alerts`, `fraud_investigation_cases` |
| `expansionEngine.ts` | 1,839 | Site registry, CAPEX breakdown, IRR/NPV, cannibalization, approvals | `/api/v1/expansion-intel/health` | `/api/v1/expansion-intel/run-acceptance-tests` | `expansion_proposed_outlets`, `expansion_capex_items`, `expansion_model_versions` |
| `biEngine.ts` | 2,000+ | Unified KPIs, forecasting, anomaly scan, what-if, grounded Gemini Copilot | `/api/v1/bi/health` | `/api/v1/bi/run-acceptance-tests` | `analytics_snapshots`, `forecast_runs`, `ai_recommendations` |
| `syntheticEngine.ts` | 1,675 | Seeded multi-domain synthetic generator, validation, export/import | `/api/v1/synthetic/audit` | `/api/v1/synthetic/run-tests` | `synthetic_datasets`, tagged `is_synthetic = 1` rows |

---

## 4. Security & Control Assessment

1. **API Key & Secret Handling:** `GEMINI_API_KEY` is strictly read from `process.env` server-side; Google Maps key is loaded safely via environment config. Zero secret keys exposed in client bundles.
2. **Parameterized Queries:** All SQLite operations use `better-sqlite3` prepared statements (`?` bindings).
3. **RBAC Enforcement Gap:** Current `requireRole([...])` in `server.ts` relies on `x-actor-role` header matched against 6 static role strings (`OWNER`, `MANAGEMENT`, `FINANCE`, `OUTLET_MANAGER`, `CASHIER`, `OPERATIONAL_STAFF`). There is no database-backed permission matrix, no granular page/action/outlet authorization table, and no support for the broader QSR enterprise role taxonomy (`SUPER_ADMIN`, `CEO`, `COO`, `CFO`, `OPERATIONS_MANAGER`, `REGIONAL_MANAGER`, `WAREHOUSE_STAFF`, `PROCUREMENT_OFFICER`, `AUDITOR`, `ANALYST`).
4. **Audit Logging Gap:** `audit_logs` currently has `0` seeded rows, and several module endpoints log into separate module-scoped tables (`recipe_audit_logs`, `fraud_access_events`) instead of also publishing to the unified platform `audit_logs` stream.
5. **Backup & Integrity Governance:** `admin/reset-all` and `admin/restore-baseline` exist, but automated SQLite backup (`VACUUM INTO`), `PRAGMA integrity_check`, and restore verification checks are not yet implemented.
