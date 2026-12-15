# FEEF P1 Release Notes — Operational Excellence & Intelligent Operations Management

## Summary
Delivered **Phase 1 (`HUB_P1`)** on top of NusaQSR Intelligence, adding 9 integrated operational excellence modules, 24 P1 SQLite tables, 26-role RBAC + Separation of Duties enforcement, a centralized 6-domain KPI engine, statistical demand forecasting with human-in-the-loop planning, and an isolated 10-test E2E acceptance suite.

## What's New
- **9 New UI Modules (`src/views/p1/*`):** Command Center (`M01`), Production & Capacity (`M02`), Workforce Intelligence (`M03`), Waste & Yield (`M04`), Food Cost 5-Way Variance & 8-Level Drill-Down (`M05`), Budget & 8-Stage Expense Control (`M06`), Multi-Outlet Benchmarking (`M07`), AI Demand & Ops Forecasting (`M08`), and P1 Module Health (`M09`).
- **38 New REST Endpoints (`/api/v1/p1/*`):** Full CRUD, workflow state transitions, analytics, and automated testing protected by `requirePermission(moduleId, action)`.
- **Centralized KPI Engine (`server/modules/p1/kpiEngine.ts`):** 12 standardized KPIs across 6 domains with ratio-of-aggregates accuracy and 17 filter dimensions.
- **26 Enterprise Roles:** Expanded `rbac_roles` and `rbac_permissions` with 10 P1 specialist/executive roles (`CEO`, `COO`, `CFO`, `OPERATIONS_DIRECTOR`, `FINANCE_MANAGER`, `OPERATIONS_MANAGER`, `COST_CONTROLLER`, `WORKFORCE_PLANNER`, `INVENTORY_MANAGER`, `BUSINESS_ANALYST`).
- **Verification Status:** `tsc --noEmit` exit `0`, Vite build succeeded, `10/10` P1 E2E tests passing (`P1-TST-20261215-KNAP`), RBAC `403` confirmed on unauthorized role mutations, and platform-wide module health at `100%` (`61/61` modules verified).
