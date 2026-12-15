# FEEF P1 Testing Report

## 1. Build & Static Type Check Verification
- **TypeScript Compiler (`npm run lint` / `tsc --noEmit`):** Exit code `0` (0 errors across server and client).
- **Production Bundle (`compile_applet` / Vite build):** Build succeeded with 0 errors.

## 2. Live HTTP Endpoint & RBAC Enforcement Verification
Verified against the running Express + SQLite dev server on `http://127.0.0.1:3000`:
- `GET /api/v1/p1/command/overview` -> `200 OK`
- `GET /api/v1/p1/production/overview` -> `200 OK`
- `GET /api/v1/p1/workforce/overview` -> `200 OK`
- `GET /api/v1/p1/waste/overview` -> `200 OK`
- `GET /api/v1/p1/food-cost/overview` -> `200 OK`
- `GET /api/v1/p1/food-cost/drilldown` -> `200 OK`
- `GET /api/v1/p1/budget-expense/overview` -> `200 OK`
- `GET /api/v1/p1/benchmarking/overview` -> `200 OK`
- `GET /api/v1/p1/forecasting/overview` -> `200 OK`
- `GET /api/v1/p1/health/overview` -> `200 OK`
- `POST /api/v1/p1/forecasting/run` (`NEXT_7D`, `AUTO_SELECT`) -> `201 Created` (`FCR-20261215-KJYB`, `LINEAR_REGRESSION`)
- **RBAC Enforcement:**
  - `POST /api/v1/p1/budget-expense/expenses/1/advance` as `CASHIER` -> `403 Forbidden` (`Role 'CASHIER' lacks 'APPROVE' permission for module 'p1_budget_expense'.`)
  - `POST /api/v1/p1/production/plans/generate` as `CASHIER` -> `403 Forbidden` (`Role 'CASHIER' lacks 'CREATE' permission for module 'p1_production'.`)

## 3. Automated E2E Test Suite `TEST-01` – `TEST-10`
Executed via `POST /api/v1/p1/health/run-tests` (`runCode: P1-TST-20261215-KNAP`, `122ms`, `SAVEPOINT`-isolated):
- **Overall Result:** `10 / 10 PASSED` (`allPassed: true`)

| Test ID | Title | Status | Duration | Observed Output |
| --- | --- | --- | --- | --- |
| `TEST-01` | Demand-to-Production Lifecycle & Consumption Guard | `PASS` | `9ms` | `PPL-20261215-7RIZ CLOSED cleanly (22/24 good = 91.7%, AT_POS_SALE double-deduction prevented)` |
| `TEST-02` | Workforce Staffing Recommendation & Human Approval | `PASS` | `4ms` | `STF-FRY-20261215-FAXM MODIFIED (rec=3, final=4); 1 outlet KPIs live` |
| `TEST-03` | Waste 5-Group Tracking, Yield Stage & Insight Confirmation | `PASS` | `8ms` | `WST-MXO7UG4G-603 approved -> JE #12; Yield YLD-20261215-5XA2 var=-7%` |
| `TEST-04` | 5-Way Food Cost Variance Math & 8-Level Drill-Down | `PASS` | `26ms` | `5-Way reconciled (600000 + -94692 + 94692 + 81000 + 0 = 681000)` |
| `TEST-05` | Budget Commitment, 8-Stage Expense SoD & Duplicate Invoice Guard | `PASS` | `4ms` | `EXP-20261215-T05D duplicate blocked, SoD passed, JE #12 -> RECONCILED` |
| `TEST-06` | Multi-Outlet Benchmarking Scorecard & Improvement Plan | `PASS` | `9ms` | `5 outlets ranked (Top #1 OUT-05: 67.4 pts); 7 weights valid; OIP-20261215-HC72` |
| `TEST-07` | AI Demand Forecast, Baseline Comparison & Human Queue | `PASS` | `25ms` | `FCR-20261215-3TTL (LINEAR_REGRESSION WAPE=123.73% vs Naive=105.76%) -> FOP-20261215-1IIF -> ProdPlan #2` |
| `TEST-08` | Cross-Module Command Center KPIs, Alerts & Action Verification | `PASS` | `31ms` | `12 KPIs evaluated across 6 domains; 8 alerts active` |
| `TEST-09` | RBAC 403 Permission Matrix & SoD Self-Approval Block | `PASS` | `2ms` | `RBAC 26-role matrix + Self-Approval SoD enforced cleanly` |
| `TEST-10` | Failure Recovery, Locked Period Rollback & Zero Orphaned GL | `PASS` | `1ms` | `Locked period 2026-01 rejected cleanly with 0 orphaned GL entries` |
