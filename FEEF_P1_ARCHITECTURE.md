# FEEF P1 Architecture — Operational Excellence & Intelligent Operations Management

## 1. Platform Context & Runtime Stack
- **Application:** NusaQSR Intelligence (FEEF Integrated Business & Financial Platform)
- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + ECharts 6 (`src/views/p1/*`)
- **Backend:** Express 4 REST API (`/api/v1/p1/*`) + SQLite (`better-sqlite3` in `ibofip_qsr.db`, WAL mode + Foreign Keys enforced)
- **Realtime:** Event emission via `emitPlatformEvent` (`server/core/events/platformRealtime.ts`)
- **Security:** 26-role RBAC + Separation of Duties (SoD) enforced on every route via `requirePermission(moduleId, action)` (`server/core/security/rbac.ts`, `server/modules/p1/p1Router.ts`)

## 2. HUB_P1 Architecture (`9 Integrated Modules`)

```
                           +----------------------------------------+
                           |  M01 Command Center (/p1/command)       |
                           |  - Centralized KPI Engine (6 domains)   |
                           |  - 13-Category Alert State Machine      |
                           |  - Management Actions & AI Queue        |
                           +-------------------+--------------------+
                                               |
       +-------------------+-------------------+-------------------+-------------------+
       |                   |                   |                   |                   |
       v                   v                   v                   v                   v
+--------------+   +---------------+   +---------------+   +---------------+   +---------------+
| M02          |   | M03           |   | M04           |   | M05           |   | M06           |
| Production & |   | Workforce &   |   | Waste, Yield  |   | Food Cost     |   | Budget &      |
| Capacity     |   | Labor Intel   |   | & Efficiency  |   | Variance (5W) |   | Expense Ctrl  |
+------+-------+   +-------+-------+   +-------+-------+   +-------+-------+   +-------+-------+
       |                   |                   |                   |                   |
       +-------------------+-------------------+-------------------+-------------------+
                                               |
                               +---------------+---------------+
                               |                               |
                               v                               v
                    +--------------------+          +--------------------+
                    | M07                |          | M08                |
                    | Multi-Outlet       |          | AI Demand & Ops    |
                    | Benchmarking       |          | Forecasting        |
                    +--------------------+          +---------+----------+
                                                              |
                                                              v
                                                   +--------------------+
                                                   | M09 P1 Health &    |
                                                   | E2E Suite (01-10)  |
                                                   +--------------------+
```

## 3. Core Backend Services (`server/modules/p1/`)
| File | Responsibility |
| --- | --- |
| `p1Schema.ts` | Idempotent DDL for 24 P1 tables (`p1_*`), additive safe columns on `outlets` and `expense_requests`, 26-role RBAC seeding (`P1_ROLES_CATALOG` + `rbac_permissions`), baseline KPI/shift/skills/approval matrix/benchmark weights/AI recommendations seeds. |
| `kpiEngine.ts` | Single source of truth for KPI calculation across 6 domains (`BUSINESS_OPERATIONS`, `PRODUCTION`, `WORKFORCE`, `INVENTORY_WASTE`, `COST_FINANCIAL`, `FORECASTING`) using ratio-of-aggregates math and safe zero-handling across 17 filter dimensions. |
| `p1CommandService.ts` | Command Center overview, KPI target updates, 13-category operational alert scanning & workflow transitions (`NEW -> ACKNOWLEDGED -> INVESTIGATING -> ACTION_REQUIRED -> RESOLVED -> VERIFIED`), Management Action before/after outcome verification, and Human-in-the-Loop AI recommendation decisions. |
| `p1OperationsService.ts` | Demand-to-production plan generation (`Recommended = max(0, Forecast + Backlog + TargetClosing - AvailableFG)`), manager adjustment audit log, hourly station capacity scheduling (>=85% bottleneck flagging), 8-stage production plan lifecycle with `AT_PRODUCTION_EXECUTION` vs `AT_POS_SALE` consumption guard, workforce shift templates, station skills, demand staffing recommendations, and labor allocations. |
| `p1FinanceBenchService.ts` | 5-group waste orchestration (`STORAGE`, `PREPARATION`, `PRODUCTION`, `FINISHED_PRODUCT`, `EXPIRED`) over `waste_records`, 5-stage `p1_yield_measurements`, `HYPOTHESIS -> CONFIRMED` waste insights, exact 5-way food cost reconciliation (`Price + Quantity + Yield + Waste + Mix = Total Variance`) + 8-level drill-down, Budget vs Committed vs Posted vs Paid 8-stage expense workflow with SoD + duplicate invoice guard + closed period lock, and multi-outlet benchmarking scorecard with sum-to-100% configurable weights and improvement plans. |
| `p1ForecastingService.ts` | Statistical forecasting (`SMA`, `WMA`, `EMA`, `SEASONAL`, `LINEAR_REGRESSION`) vs `BASELINE_NAIVE`, censored-demand stockout correction, WAPE/MAPE/RMSE/MAE/Bias evaluation across horizons (`NEXT_HOUR`..`MONTHLY`), operational conversion (production + BOM ingredients + net replenishment + labor hours), and Human Approval Queue linking directly to `p1_production_plans`. |
| `p1HealthAndTests.ts` | Real database-backed E2E acceptance suite `TEST-01` through `TEST-10` using `SAVEPOINT` transaction rollback isolation (persisting only audit run record in `p1_test_runs`) plus module health matrix aggregation. |
| `p1Router.ts` | Express router mounted at `/api/v1/p1` with `requirePermission` middleware on every route. |

## 4. Non-Negotiable Data & Financial Integrity Guards
1. **No Double Stock Deduction:** Production plan transition enforces `AT_PRODUCTION_EXECUTION` vs `AT_POS_SALE` consumption policy; when `AT_POS_SALE` is active, production closing records `produced_good_qty` and `rejected_qty` without deducting raw ingredients from inventory again.
2. **No Double GL Posting:** Waste approval GL journal creation and 8-stage expense GL posting (`POSTED_TO_GL`) execute atomically once per lifecycle transition and reject duplicate postings or locked `accounting_periods`.
3. **No Double Sales Counting:** POS sales aggregation combines `sales_orders` (excluding `CANCELLED`/`REFUNDED`) and `pos_transactions` (`COMPLETED`) distinctly.
4. **Planned vs Actual Isolation:** `p1_production_plans` and `p1_production_plan_items` store `recommended_qty`, `manager_adjusted_qty`, `produced_good_qty`, and `rejected_qty` separately; `p1_budget_commitments` strictly isolates `committed_idr`, `actual_posted_idr`, and `paid_idr`.
5. **Preserve Historical Recipe Versions:** `foodCostEngine.getFoodCostVarianceOverview` resolves effective BOM versions by transaction period.
6. **Separation of Duties (SoD) & Period Locks:** Expense approval rejects self-approval (`approver === requester`) and rejects dates inside `CLOSED`/`LOCKED` accounting periods with full rollback (0 orphaned GL rows).
7. **Human-in-the-Loop AI & Forecasting:** Forecast outputs never auto-post to accounting or stock ledgers; operational plan recommendations require explicit `ACCEPT` / `MODIFY` / `REJECT` / `SCHEDULE` decisions.
