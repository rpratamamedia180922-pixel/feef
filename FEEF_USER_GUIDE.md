# FEEF — ENTERPRISE USER GUIDE

Welcome to the unified **FEEF Fast Food Business Management & Intelligence Platform**. All 52 business and analytical modules are organized into **5 Enterprise Hubs** plus **Shared Platform Services**.

---

## 1. Navigation Architecture (5 Hubs + Shared Platform)

- **HUB 01 · Business Command Center** (`01.1`–`01.6`): Executive KPI cockpit, strategy canvas, business feasibility & assumptions, commercial menu mix overview, Monte Carlo & sensitivity risk engine, and corporate governance BI.
- **HUB 02 · Commercial, POS & Customer Experience** (`02.1`–`02.8`): Multi-channel POS terminal (`DINE_IN`, `TAKEAWAY`, `DELIVERY`, `DRIVE_THRU`, `QR`), active order & discount/refund/void workflow, product catalog & pricing, cash/QRIS/aggregator settlement, promotions, Customer 360 loyalty & segments, channel performance, and POS transaction anomaly controls.
- **HUB 03 · Operations & Supply Chain** (`03.1`–`03.13`): Outlet master, HRIS/shifts/attendance/payroll, real-time Kitchen Display System (`/ws/kds`), central kitchen production batches, Recipe & BOM registry, inventory ledger & FEFO batches, multi-warehouse stock movements, procure-to-pay (`PR -> RFQ -> PO -> GRN -> 3-Way Match`), food safety & temperature QA, inter-warehouse transfers, **Equipment Maintenance Management (`03.11`)**, waste tracking (`03.12`), and **Outlet Expansion Pre-Opening Operations (`03.13`)**.
- **HUB 04 · Finance & Accounting** (`04.1`–`04.9`): Cost/margin calculator, departmental & opex budgets, **Operational Expense Management (`04.3`)** with recurring templates and direct GL posting, double-entry Accounting & GL (`4101`, `5101`, `6101`, `6102`–`6108`), P&L/Balance Sheet/Cash Flow statements, treasury & bank reconciliation, CAPEX/fixed assets/debt, Indonesian statutory tax center (PBJT 10%, PPN, PPh), and DCF/NPV/IRR investment valuation.
- **HUB 05 · AI & Business Intelligence** (`05.1`–`05.11`): Demand forecasting, Food Cost Variance Intelligence (Theoretical vs. Actual COGS, usage & PPV), Menu Engineering Matrix (`STAR`/`PLOWHORSE`/`PUZZLE`/`DOG`), Fraud & Anomaly Detection (non-accusatory audit risk scoring), Outlet Expansion Location & Investment Intelligence, Procurement/Recipe/Customer/Workforce analytics, Executive BI dashboards, and the Gemini-powered AI Operations Copilot strictly grounded in live SQL metrics.
- **Shared Platform Services** (`S.1`–`S.5`):
  - **S.1 Module Health & Integration Control Center**: Run all 20 automated verification suites + 9 Cross-Hub Scenarios (`A`–`I`) in one click and review per-module DB table/row/test health.
  - **S.2 Unified Approval Center**: Review and decide pending Purchase Requisitions, POs, Operational Expenses, Maintenance Work Orders, Budgets, Draft Journals, Waste Write-Offs, Leave Requests, Recipe BOMs, and Expansion Gate approvals from a single inbox.
  - **S.3 RBAC, Audit & Governance**: Inspect immutable `audit_logs` and edit the 16-role × 52-module RBAC Matrix (`can_read`, `can_create`, `can_update`, `can_approve`, `can_admin`, `outlet_scope`).
  - **S.4 Synthetic Data Lab**: Generate deterministic 1K–50K stress-test datasets, run 15 automated QA checks, or reset synthetic-only test batches without touching real data.
  - **S.5 Reports, Backup & Exports**: Create verified SQLite `.db` backups (`backups/`), verify snapshot restoration, and run live `PRAGMA integrity_check` + double-entry balance checks.

---

## 2. Productivity Shortcuts & Header Controls

- **Role Switcher (16 Enterprise Roles)**: Top header selector switches active persona (`SUPER_ADMIN`, `OWNER`, `CEO`, `COO`, `CFO`, `MANAGEMENT`, `FINANCE`, `OPERATIONS_MANAGER`, `REGIONAL_MANAGER`, `OUTLET_MANAGER`, `PROCUREMENT_OFFICER`, `WAREHOUSE_STAFF`, `CASHIER`, `OPERATIONAL_STAFF`, `AUDITOR`, `ANALYST`). Actions denied by DB RBAC return `HTTP 403` and log a security event.
- **Notification Bell & Real-Time Feed (`/ws/platform`)**: Live badge pushes notifications across hubs (maintenance completion, expense approval, waste approval, module health run, RBAC updates).
- **Favorites & Recent Modules**: Click the star icon beside any sidebar module to pin it under **Favorites**; the last visited modules appear under **Recent** (`localStorage` persisted).
- **Scenario Switcher**: Switch between `CONSERVATIVE`, `BASE`, and `AGGRESSIVE` models across planning and BI screens, or toggle `ACTUAL_ONLY` vs `INCLUDE_SYNTHETIC` scopes with strict data separation.

---

## 3. New Operational Workflows

### 03.11 Equipment Maintenance Management
1. Open **HUB 03 -> 03.11 Maintenance Management**.
2. Register commercial kitchen equipment assets (`Fryer`, `Combi Oven`, `Walk-in Chiller`, `POS Terminal`) and preventive PM schedules.
3. Log Corrective or Preventive Work Orders with labor + parts costs; click **Complete & Post GL** (or approve from **S.2 Approval Center**) to automatically post Debit `6105 Repairs & Maintenance` / Credit `1101` or `2101` and log equipment downtime hours.

### 04.3 Operational Expense Management
1. Open **HUB 04 -> 04.3 Expense Management**.
2. Submit outlet opex requests (`UTILITIES`, `RENT`, `MARKETING`, `MAINTENANCE`, `CLEANING`, `OTHER`) or configure monthly **Recurring Expense** templates and trigger **Run Due Recurring Now**.
3. Finance/CFO/Owner approves pending expenses directly or via **S.2 Approval Center**, which atomically creates and posts balanced double-entry journals to `6102`–`6108`.

### 03.13 Outlet Expansion Pre-Opening Operations
1. Open **HUB 03 -> 03.13 Outlet Expansion Operations**.
2. Select a proposed outlet pipeline site (`HUB 05.5`) and add tasks across `LICENSING`, `CONSTRUCTION`, `EQUIPMENT`, `STAFFING`, `INVENTORY_IT`, and `MARKETING` workstreams.
3. Track live readiness % and update task status (`PENDING` -> `IN_PROGRESS` -> `COMPLETED` / `BLOCKED`) until launch-ready (`>= 90%`).
