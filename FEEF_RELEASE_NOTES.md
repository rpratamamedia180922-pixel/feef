# FEEF ENTERPRISE PLATFORM — RELEASE NOTES

**Release:** Integrated 5-Hub Enterprise Architecture + Shared Platform Core (`MHR-20261215-3PNQ`)
**Release Status:** Verified 100% (`52/52` Modules `VERIFIED`, `20/20` Acceptance Suites Passed, `9/9` Cross-Hub Scenarios Passed)

---

## Key Capabilities Shipped

### 1. Unified 5-Hub Enterprise Navigation & Workspace Shell
- Reorganized all 52 domain modules cleanly under **HUB 01 (Business Command Center)**, **HUB 02 (Commercial, POS & Customer Experience)**, **HUB 03 (Operations & Supply Chain)**, **HUB 04 (Finance & Accounting)**, **HUB 05 (AI & Business Intelligence)**, and **Shared Platform Services (`S.1`–`S.5`)**.
- Added persistent collapsible hub sections, **Favorites** star pinning, **Recent Modules** history, breadcrumb navigation, and direct deep-linking into sub-module tabs (`initialTab` synchronization across all 11 multi-tab domain workspaces).

### 2. Shared Platform Services (`S.1`–`S.5`)
- **S.1 FEEF Module Health & Integration Control Center** (`/api/v1/module-health/overview`, `/run-all`): Executes all 20 domain/platform acceptance suites (`163` live assertions) plus Cross-Hub Integration Scenarios `A`–`I` and computes per-module lifecycle badges and hub readiness percentages.
- **S.2 Unified Approval Center** (`/api/v1/platform/approvals`, `/decide`): Central inbox unifying Purchase Requisitions, POs, Expenses, Maintenance Work Orders, Budgets, Draft Journals, Waste Write-Offs, HR Leaves, Recipe BOMs, and Expansion Gate approvals with role-gated enforcement.
- **S.3 Configurable 16-Role RBAC Matrix & Immutable Audit Governance** (`/api/v1/platform/rbac`): Database-persisted `rbac_roles` and `rbac_permissions` across 16 enterprise roles and 52 modules, enforcing backend `HTTP 403` guards and logging unauthorized access probes into `fraud_access_events`.
- **S.4 Global Notification Center & `/ws/platform` WebSocket Bus** (`/api/v1/platform/notifications`, `ws://.../ws/platform`): Real-time cross-hub event broadcasting coexisting cleanly with `/ws/kds` via path-isolated `noServer` upgrade handlers.
- **S.5 Database Backup & Integrity Verification** (`/api/v1/platform/backup`, `/integrity-check`): Creates verified SQLite file backups under `backups/` (`2.29 MB`), verifies restore readability in SQLite, and audits zero FK violations (`0`) and zero unbalanced posted journals (`0`) across `213` database tables.

### 3. New End-to-End Operational Modules
- **03.11 Equipment Maintenance Management** (`/api/v1/maintenance/*`): Equipment registry, preventive maintenance schedules, corrective/PM work orders with GL auto-posting (`6105 Repairs & Maintenance`), and downtime tracking.
- **04.3 Operational Expense Management** (`/api/v1/expenses/*`): Outlet opex request approval workflow, recurring monthly expense scheduler, and automatic balanced GL posting (`6102`–`6108`).
- **03.13 Outlet Expansion Operations** (`/api/v1/expansion-ops/*`): Pre-opening task checklists across 6 operational workstreams linked directly to proposed expansion sites from `05.5 Expansion Intelligence`.

### 4. Preserved & Hardened Engines
- Zero regressions across existing POS, KDS, Inventory/FEFO, Procurement 3-Way Match, Recipe/BOM Costing, Finance GL/Statements/Tax, HRIS/Payroll SoD, CRM/Loyalty, BI & Gemini Copilot, Food Cost Variance, Menu Engineering, Fraud & Anomaly Detection, Expansion Intelligence, and Synthetic Data Lab engines.
- Hardened `resetAllBusinessDataToEmpty()` in `server/db.ts` with verified topological child-first deletion order across all 181 business tables (`0` FK constraint failures) and isolated QA synthetic suite runs inside SQLite `SAVEPOINT`s so verification runs never alter live operational data.
