# FEEF — IMPLEMENTATION ROADMAP

**Execution Strategy:** Incremental modular transformation preserving 100% of existing working engines, database records, and `design-system/nusaqsr-intelligence/` aesthetics.

---

## Phase 0 — Repository Audit & Blueprint Documentation *(Completed)*
- Audited 18 `server/*.ts` engines, `server.ts` (6,095 lines), 200 SQLite tables in `ibofip_qsr.db`, and 31 frontend views (+13 sub-module directories).
- Produced baseline governance deliverables: `FEEF_SYSTEM_AUDIT.md`, `FEEF_FEATURE_INVENTORY.md`, `FEEF_FEATURE_GAP_MATRIX.md`, `FEEF_TARGET_ARCHITECTURE.md`, `FEEF_DATABASE_DATA_DICTIONARY.md`, `FEEF_API_CATALOG.md`, `FEEF_CROSS_HUB_INTEGRATION.md`, and `FEEF_IMPLEMENTATION_ROADMAP.md`.

## Phase 1 — Shared Core Services, RBAC, Event Bus & 5-Hub Enterprise Shell
- **Modular Core (`server/core/`):**
  - `server/core/database/schemaExtensions.ts` — non-destructive DDL for RBAC, notifications, events, backups, health telemetry, maintenance, expenses, and expansion ops.
  - `server/core/database/backupService.ts` — SQLite `VACUUM INTO` snapshot creation, `PRAGMA integrity_check`, and restore dry-run validation.
  - `server/core/security/rbac.ts` — configurable 15-role RBAC permission engine (`SUPER_ADMIN`, `OWNER`, `CEO`, `COO`, `CFO`, `FINANCE`, `OPERATIONS_MANAGER`, `REGIONAL_MANAGER`, `OUTLET_MANAGER`, `CASHIER`, `OPERATIONAL_STAFF`, `WAREHOUSE_STAFF`, `PROCUREMENT_OFFICER`, `AUDITOR`, `ANALYST`) at Hub/Module/Action/Outlet levels.
  - `server/core/events/platformRealtime.ts` — `/ws/platform` WebSocket broadcast + unified `audit_logs` & `platform_notifications` publisher.
- **Shared Platform Services APIs (`server/modules/platform/platformRouter.ts`):**
  - Unified Approval Center inbox & decision dispatch across Procurement, Finance, Expenses, HR, Waste, Recipe BOM, and Expansion.
  - Global Notification Center, RBAC Admin Matrix endpoints, and Database Backup/Integrity endpoints.
- **5-Hub Frontend Architecture (`src/App.tsx` + shared UI):**
  - Reorganize sidebar into **HUB 01–05 + Shared Platform Services** with deep-linked `initialTab` routing into existing multi-tab views (`AdvancedPosView`, `KitchenDisplayView`, `InventoryProcurementView`, `FinanceControlTowerView`, `BiControlTowerView`, `RecipeBomView`, `WorkforceManagementView`, `CrmLoyaltyView`).
  - Add Breadcrumbs, Favorites & Recent Modules strip, Quick Actions, Notification Bell Drawer + live `/ws/platform` updates, and 15-role Switcher + Admin RBAC Matrix Editor.

## Phase 2 — Build Missing Domain Modules (`03.11`, `04.3`, `03.13`)
- **03.11 Maintenance Management:** Equipment register, PM schedules, corrective repair work orders, spare parts, downtime logs, repair cost GL posting, health & acceptance suite.
- **04.3 Expense Management:** Expense requests, multi-tier approvals, recurring operational expenses, budget availability check, GL posting, health & acceptance suite.
- **03.13 Outlet Expansion Operations:** Pre-opening readiness checklist, site commissioning tasks, launch readiness score bridging `expansion_proposed_outlets` to `outlets`.

## Phase 3 — Cross-Hub Integration Hardening & Legacy Sync
- Bridge legacy `stock_movements` / `inventory/movements` cleanly with authoritative `inventory_ledger` so zero split-brain stock occurs.
- Wire unified `audit_logs` & `platform_notifications` across POS voids/refunds, GRN receipts, Waste approvals, Expense/Maintenance GL postings, Payroll postings, and Fraud alert triggers.

## Phase 4 — FEEF Module Health & Integration Control Center (`S.1`)
- Implement `server/modules/health/moduleHealthEngine.ts` executing live SQLite schema inspection, API contract checks, all domain acceptance suites inside SQLite `SAVEPOINT` rollbacks, and full Cross-Hub Scenarios **A–I**.
- Build `src/views/ModuleHealthControlCenterView.tsx` displaying Overall Platform Health, HUB Health Scores, Module Health Matrix, Failed Checks, Live Verification Runner, Test Execution History, and Remediation Recommendations.

## Phase 5 — Final Verification & Release Documentation
- Execute `compile_applet` and `lint_applet`, restart dev server, and run end-to-end HTTP + WebSocket + Scenario A–I verification against `localhost:3000`.
- Publish post-verification `FEEF_TESTING_REPORT.md`, `FEEF_MODULE_HEALTH_REPORT.md`, `FEEF_USER_GUIDE.md`, and `FEEF_RELEASE_NOTES.md`.
