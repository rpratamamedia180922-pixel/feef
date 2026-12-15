# FEEF — END-TO-END PLATFORM TESTING REPORT

**Verification Run Code:** `MHR-20261215-3PNQ`
**Executed Against Live Server:** `http://localhost:3000` (Express 4 + SQLite `ibofip_qsr.db` + React 19 Vite SPA)
**Build & Static Verification:**
- `npm run build` (`vite build`): **PASS** (0 bundle errors)
- `npm run lint` (`tsc --noEmit`): **PASS** (0 TypeScript errors)

---

## 1. Domain & Core Acceptance Suites (20 / 20 PASSED)

| Suite Key | Suite Title | Passed | Total | Duration (ms) | Status |
|---|---|---:|---:|---:|---|
| `calc_model` | Core Financial & Strategy Model | 3 | 3 | 30 | PASS |
| `platform_core` | Shared Platform Core (RBAC, Approvals, Backups) | 3 | 3 | 18 | PASS |
| `pos` | POS & Cashier Engine | 11 | 11 | 97 | PASS |
| `kds` | KDS, Production & QC Engine | 10 | 10 | 25 | PASS |
| `inventory` | Inventory & Warehouse Engine | 11 | 11 | 55 | PASS |
| `procurement` | Procurement & 3-Way Match Engine | 8 | 8 | 49 | PASS |
| `recipe_bom` | Recipe & BOM Costing Engine | 12 | 12 | 61 | PASS |
| `finance` | Finance & General Ledger Engine | 12 | 12 | 50 | PASS |
| `hr` | HRIS & Workforce Engine | 10 | 10 | 37 | PASS |
| `crm` | CRM & Loyalty Engine | 11 | 11 | 28 | PASS |
| `bi` | BI & AI Copilot Engine | 11 | 11 | 58 | PASS |
| `food_cost` | Food Cost Variance Engine | 10 | 10 | 119 | PASS |
| `menu_engineering` | Menu Engineering Engine | 10 | 10 | 119 | PASS |
| `fraud` | Fraud & Anomaly Detection Engine | 10 | 10 | 18 | PASS |
| `expansion` | Expansion Intelligence Engine | 10 | 10 | 36 | PASS |
| `maintenance` | Maintenance Management Engine | 3 | 3 | 4 | PASS |
| `expenses` | Expense Management Engine | 2 | 2 | 2 | PASS |
| `expansion_ops` | Expansion Operations Engine | 1 | 1 | 2 | PASS |
| `synthetic` | Synthetic Data Lab Engine | 15 | 15 | 2687 | PASS |
| `cross_hub` | Cross-Hub Integration Scenarios (A–I) | 9 | 9 | 85 | PASS |
| **TOTAL** | **All 20 Execution Suites** | **163** | **163** | **3,711** | **100% PASS** |

---

## 2. Cross-Hub End-to-End Integration Scenarios (9 / 9 PASSED)

| Scenario | Workflow Title | Hubs Exercised | Duration (ms) | Live Result Detail | Status |
|---|---|---|---:|---|---|
| **A** | Order-to-Kitchen-to-Inventory-to-GL | `HUB 02 -> HUB 03 -> HUB 04` | 19 | Order #3 deduplicated, KDS ticket synced, BOM depleted, balanced JE #1800 posted | **PASS** |
| **B** | Production Batch -> Consumption -> QC Pass | `HUB 03.4 -> HUB 03.5 -> HUB 03.9` | 11 | Batch BCH-170938-470 produced & QC inspected (PASS) | **PASS** |
| **C** | Procure-to-Pay 3-Way Match & GL Settlement | `HUB 03.8 -> HUB 03.6 -> HUB 04.4` | 8 | GRN GRN-170950529 -> Invoice MATCHED -> PAID (JE #1801) | **PASS** |
| **D** | Customer 360 Loyalty Earn & POS Checkout | `HUB 02.6 -> HUB 02.1` | 19 | Customer #9 earned 90 loyalty points from POS order #3 | **PASS** |
| **E** | Distribution & Inter-Warehouse Stock Transfer | `HUB 03.10 -> HUB 03.7 -> HUB 03.6` | 5 | Transfer TRF-170975-686 completed (RECEIVED) | **PASS** |
| **F** | Waste Approval -> Inventory Deduction -> Food Cost GL | `HUB 03.12 -> HUB 05.2 -> HUB 04.4` | 2 | Waste WST-MXO6A8PV-730 approved -> inventory deducted & JE #1800 posted | **PASS** |
| **G** | Workforce Payroll Calculation & GL Posting | `HUB 03.2 -> HUB 04.4 -> HUB 04.8` | 5 | Payroll 2027-02 calculated, SoD-approved & posted to GL (JE #1800) | **PASS** |
| **H** | RBAC Enforcement & Fraud Anomaly Scan | `HUB 02.8 -> HUB 05.4 -> S.3` | 3 | RBAC 403 enforced; Fraud engine scanned 10 rules cleanly | **PASS** |
| **I** | Maintenance + Expense GL & BI Copilot Grounding | `HUB 03.11 + HUB 04.3 -> HUB 05.11` | 13 | Maint JE #1800 + Exp JE #1801 posted; BI Grounding Pack verified | **PASS** |

---

## 3. Live API, Security (RBAC), Real-Time WebSocket & Backup Verification

| Verification Target | Method / Endpoint | Expected Outcome | Observed Live Result | Status |
|---|---|---|---|---|
| **S.1 Module Health Overview** | `GET /api/v1/module-health/overview` | HTTP 200 JSON (`52/52` verified) | HTTP `200` · `overallHealthScorePct: 100` (`52/52 VERIFIED`) | **PASS** |
| **S.2 Unified Approval Center** | `GET /api/v1/platform/approvals` | HTTP 200 JSON aggregating cross-hub queues | HTTP `200` · `totalPending: 8` (`PROCUREMENT_PR, EXPENSE, MAINTENANCE_WO, WASTE, HR_LEAVE, EXPANSION_SITE`) | **PASS** |
| **S.3 RBAC Matrix Query** | `GET /api/v1/platform/rbac` | HTTP 200 JSON with 16 enterprise roles | HTTP `200` · 16 active roles & module permission matrix | **PASS** |
| **S.3 Negative RBAC Enforcement** | `PUT /api/v1/platform/rbac/permission` as `CASHIER` | HTTP `403` Forbidden + fraud access audit log | HTTP `403` · `{"error":"Role 'CASHIER' lacks 'ADMIN' permission for module 'admin'."}` | **PASS** |
| **S.5 Negative Backup RBAC Check** | `POST /api/v1/platform/backup` as `CASHIER` | HTTP `403` Forbidden | HTTP `403` · `{"error":"Role 'CASHIER' lacks 'ADMIN' permission for module 'reports'."}` | **PASS** |
| **S.4 Global Notifications** | `GET /api/v1/platform/notifications` | HTTP 200 JSON with unread count & domain events | HTTP `200` OK | **PASS** |
| **03.11 Maintenance Overview** | `GET /api/v1/maintenance/overview` | HTTP 200 JSON (equipment, PM schedules, WOs, downtime) | HTTP `200` OK | **PASS** |
| **04.3 Expense Overview** | `GET /api/v1/expenses/overview` | HTTP 200 JSON (opex requests, recurring, GL map) | HTTP `200` OK | **PASS** |
| **03.13 Expansion Ops Overview** | `GET /api/v1/expansion-ops/overview` | HTTP 200 JSON (site pipeline & readiness checklists) | HTTP `200` OK | **PASS** |
| **KDS WebSocket Handshake** | `ws://localhost:3000/ws/kds` | Upgrade `101` + `kds:init` event | Connected & received `type: "kds:init"` | **PASS** |
| **Platform WebSocket Handshake** | `ws://localhost:3000/ws/platform` | Upgrade `101` + `CONNECTED` event | Connected & received `type: "CONNECTED"` | **PASS** |
| **Database Backup Snapshot** | `POST /api/v1/platform/backup` as `SUPER_ADMIN` | HTTP `201` + snapshot checksum & integrity `OK` | HTTP `201` · `BKP-2026-12-15T03-59-31-419Z` (`2,293,760` bytes) | **PASS** |
| **Database Integrity Check** | `GET /api/v1/platform/integrity-check` | `PRAGMA integrity_check = ok`, 0 FK errors, 0 unbalanced JEs | `integrityStatus: "OK"`, `sqliteIntegrity: "ok"`, `foreignKeyViolations: 0`, `unbalancedPostedJournals: 0`, `tableCount: 213` | **PASS** |

---

## 4. Defects Discovered & Remediated During Verification

1. **`purchase_orders` / `leave_requests` / `expansion_proposed_outlets` column alignment**: Updated `expansionOpsEngine.ts` (`linked_outlet_id`) and `platformRouter.ts` (`rent_idr_monthly`, `order_date as created_at`, `employees.name as full_name`).
2. **SQLite FK Child-First Ordering (`server/db.ts`)**: Reordered `tablesToClear` topologically across all 181 operational tables (0 FK cycles) so `resetAllBusinessDataToEmpty()` passes Test 14 cleanly without `FOREIGN KEY constraint failed`, and isolated `synthetic` suite execution in `moduleHealthEngine.ts` via `SAVEPOINT` so running health checks preserves live operational data.
3. **Dual WebSocket Path Coexistence (`server/kdsRealtime.ts`, `server/core/events/platformRealtime.ts`)**: Switched both servers to `{ noServer: true }` with path-scoped `upgrade` listeners (`/ws/kds` and `/ws/platform`), resolving HTTP 400 handshake conflict.
4. **Cross-Hub Scenario Fixes (`server/fraudEngine.ts`, `server/modules/health/moduleHealthEngine.ts`)**: Picked stocked warehouse+ingredient pairs for Scenarios E & F, updated Scenario G to 2-step SoD payroll approval (`FINANCE` calculate -> `OWNER` approve -> `OWNER` pay & GL post), and authorized executive/auditor roles in `fraudEngine.ts` while keeping cashier/staff blocked (HTTP 403).
5. **Dual Actor Header Normalization (`server/core/security/rbac.ts`)**: Normalized `x-actor-role` / `x-feef-role` and `x-actor-name` / `x-feef-actor` consistently across `rbac.ts`.
