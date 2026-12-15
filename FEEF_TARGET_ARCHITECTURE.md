# FEEF — TARGET ENTERPRISE ARCHITECTURE

**Version:** 2.0 (5-Hub Enterprise Consolidation)  
**Design Principle:** Preserve all existing working engines (`server/*.ts`), SQLite data (`ibofip_qsr.db`), and the `design-system/nusaqsr-intelligence/` design constitution while unifying navigation, security, event propagation, missing operational/finance modules, and automated health verification.

---

## 1. High-Level 5-Hub Enterprise Architecture

```
+---------------------------------------------------------------------------------------------------+
|                        FEEF ENTERPRISE WEB SHELL (React 19 + Design System)                       |
|  5-Hub Navigation · Cmd+K Global Search · Breadcrumbs · Favorites/Recent · Notification Drawer    |
+---------------------------------------------------------------------------------------------------+
   |                  |                     |                        |                     |
   v                  v                     v                        v                     v
+--------+      +-----------+         +------------+          +------------+         +------------+
| HUB 01 |      |  HUB 02   |         |   HUB 03   |          |   HUB 04   |         |   HUB 05   |
|Command |      |Commercial,|         | Operations |          |  Finance & |         |   AI &     |
|Center  |      | POS & CX  |         |& Supply Chn|          | Accounting |         |    BI      |
+--------+      +-----------+         +------------+          +------------+         +------------+
|01.1 Exec|     |02.1 POS   |         |03.1 Outlets|          |04.1 Costing|         |05.1 Demand |
|01.2 Str.|     |02.2 Orders|         |03.2 HR/Work|          |04.2 Budget |         |05.2 FoodVar|
|01.3 Feas|     |02.3 Menu  |         |03.3 KDS    |          |04.3 Expense|         |05.3 MenuEng|
|01.4 Comm|     |02.4 Paymnt|         |03.4 ProdPln|          |04.4 Acct/GL|         |05.4 Fraud  |
|01.5 Risk|     |02.5 Promos|         |03.5 Recipe |          |04.5 Stmts  |         |05.5 Expan  |
|01.6 Gov |     |02.6 Cust360         |03.6 Invent.|          |04.6 Treasry|         |05.6 Procure|
+---------+     |02.7 Channl|         |03.7 Warehse|          |04.7 CAPEX  |         |05.7 RecipBI|
                |02.8 TxCtrl|         |03.8 Procure|          |04.8 Tax    |         |05.8 CustBI |
                +-----------+         |03.9 FoodQA |          |04.9 Valuatn|         |05.9 WorkBI |
                                      |03.10 Distr.|          +------------+         |05.10 ExecBI|
                                      |03.11 Maint.|                                 |05.11 Copilt|
                                      |03.12 Waste |                                 +------------+
                                      |03.13 ExpOps|
                                      +------------+
                                              |
+---------------------------------------------------------------------------------------------------+
|                                   SHARED PLATFORM SERVICES LAYER                                  |
|  [S.1 Module Health & Integration Control Center]  [S.2 Unified Approval Center]                  |
|  [S.3 Configurable RBAC (15 Roles) & Audit Logs]   [S.4 Notification Center & WS Event Bus]       |
|  [S.5 Synthetic Data Lab]                          [S.6 Backup, Integrity Check & Formula Audit]  |
+---------------------------------------------------------------------------------------------------+
                                              |
+---------------------------------------------------------------------------------------------------+
|                            MODULAR SERVER CORE & DOMAIN ENGINES (Express + WS)                    |
|  server/core/security/rbac.ts · server/core/events/platformRealtime.ts · server/core/database/    |
|  server/modules/{maintenance,expenses,expansionOps,platform,health}/ · server/*Engine.ts          |
+---------------------------------------------------------------------------------------------------+
                                              |
+---------------------------------------------------------------------------------------------------+
|                       SQLITE AUTHORITATIVE PERSISTENCE (ibofip_qsr.db — WAL Mode)                 |
+---------------------------------------------------------------------------------------------------+
```

---

## 2. Backend Layering & Modularization Strategy

1. **`server/core/database/`**
   - `schemaExtensions.ts`: Idempotent `CREATE TABLE IF NOT EXISTS` & seed routines for RBAC (`rbac_roles`, `rbac_permissions`), Maintenance (`03.11`), Expense Management (`04.3`), Expansion Ops (`03.13`), Notifications & Domain Events (`S.4`), Module Health Runs (`S.1`), and Backup Snapshots (`S.6`).
   - `backupService.ts`: Safe SQLite snapshot backups (`VACUUM INTO`), `PRAGMA integrity_check`, and restore dry-run validation.
2. **`server/core/security/`**
   - `rbac.ts`: Configurable 15-role enterprise permission engine supporting Hub, Module, Action (`READ`, `CREATE`, `UPDATE`, `APPROVE`, `ADMIN`), and Outlet-scope checks, wired into Express middleware (`requirePermission` + backward-compatible `requireRole`).
3. **`server/core/events/`**
   - `platformRealtime.ts`: Unified Platform Event Bus writing immutable `audit_logs`, creating `platform_notifications` for target roles/outlets, recording `platform_domain_events`, and broadcasting realtime updates over `/ws/platform` (complementing `/ws/kds`).
4. **`server/modules/`**
   - `maintenance/maintenanceEngine.ts`: Equipment registry, PM/CM work orders, spare parts usage, downtime tracking, GL expense posting, `/health` & acceptance tests.
   - `expenses/expenseEngine.ts`: Opex requests, approval workflow, recurring schedules, budget check integration, GL journal posting, `/health` & acceptance tests.
   - `expansionOps/expansionOpsEngine.ts`: Pre-opening operational readiness tasks & commissioning checklist bridging Hub 05.5 to Hub 03.1.
   - `platform/platformRouter.ts`: Unified Approval Center, Notification Center, RBAC admin APIs, Backup & Integrity endpoints.
   - `health/moduleHealthEngine.ts`: Automated `SAVEPOINT`-isolated test runner, schema/endpoint inspector, Cross-Hub Scenario A–I verifier, and lifecycle status matrix calculator.

---

## 3. Data Integrity & Synchronization Rules

1. **SQLite Authoritative State:** WebSocket channels (`/ws/kds`, `/ws/platform`) carry live UI refresh & operational alerts, while all authoritative writes occur atomically inside SQLite `db.transaction(...)` blocks.
2. **Double-Entry Invariant:** Every GL-impacting transaction (POS Sale, Refund, GRN, Invoice Payment, Waste Approval, Maintenance Repair, Expense Posting, Payroll Posting) generates a balanced journal entry (`SUM(debit_idr) = SUM(credit_idr)`).
3. **Synthetic Isolation:** `is_synthetic = 1` records remain explicitly tagged across domain tables and surfaced via banner warnings so actual financial KPIs are never silently contaminated.
4. **No Mocked Test Telemetry:** Module status transitions to `VERIFIED` **only** when the live schema check, API check, and module acceptance / cross-hub tests execute and pass with zero failures.
