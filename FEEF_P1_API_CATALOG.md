# FEEF P1 API Catalog (`/api/v1/p1/*`)

Every route is mounted under `/api/v1/p1` (`server/modules/p1/p1Router.ts`), reads actor context from `x-actor-name` and `x-actor-role` headers, and enforces RBAC via `requirePermission(moduleId, action)` returning HTTP `403` when unauthorized.

## 1. M01 Command Center (`p1_command`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/command/overview` | `read` | Full Command Center payload: 6-domain KPIs, operational alerts, management actions, AI recommendations, filter lookups (`dateFrom`, `dateTo`, `outletId`, `region`, `channel`, `shiftType`, `station`, `productId`, `category`, `ingredientId`, `supplierId`, `employeeId`, `expenseCategory`, `alertSeverity`, `alertStatus`, `domain`, `scope`). |
| `GET` | `/api/v1/p1/command/kpis` | `read` | Centralized KPI Engine evaluation with active filters. |
| `PATCH` | `/api/v1/p1/command/kpis/:code` | `update` | Update `target_value`, `warning_threshold`, or `critical_threshold` for a KPI code. |
| `GET` | `/api/v1/p1/command/alerts` | `read` | Filtered list of operational alerts. |
| `POST` | `/api/v1/p1/command/alerts/scan` | `create` | Trigger live multi-domain scanner across all 13 alert categories. |
| `POST` | `/api/v1/p1/command/alerts/:id/transition` | `update` | Transition alert state (`NEW -> ACKNOWLEDGED -> INVESTIGATING -> ACTION_REQUIRED -> RESOLVED -> VERIFIED`) with audit log. |
| `GET` | `/api/v1/p1/command/actions` | `read` | List Management Actions with baseline/target/after metrics. |
| `POST` | `/api/v1/p1/command/actions` | `create` | Create management action item linked optionally to an alert & KPI. |
| `PATCH` | `/api/v1/p1/command/actions/:id` | `update` | Update progress, capture `after_metric_value`, or verify action outcome. |
| `POST` | `/api/v1/p1/command/ai-recommendations/:id/decide` | `approve` | Approve/Reject/Defer an AI recommendation with optional management action creation. |

## 2. M02 Production Planning & Capacity (`p1_production`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/production/overview` | `read` | Plans, items, adjustment audit log, hourly station schedules, bottleneck summary (`>=85%`). |
| `POST` | `/api/v1/p1/production/plans/generate` | `create` | Generate demand-based production plan (`Recommended = max(0, Forecast + Backlog + TargetClosing - AvailableFG)`) + hourly station schedule. |
| `PATCH` | `/api/v1/p1/production/plan-items/:id/adjust` | `update` | Override `manager_adjusted_qty` with mandatory reason and immutable adjustment audit log. |
| `POST` | `/api/v1/p1/production/plans/:id/transition` | `update` | Advance lifecycle (`DRAFT -> PLANNED -> APPROVED -> RELEASED -> IN_PROGRESS -> COMPLETED -> INSPECTED -> CLOSED`) respecting `AT_PRODUCTION_EXECUTION` vs `AT_POS_SALE` consumption guard. |

## 3. M03 Workforce Intelligence (`p1_workforce`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/workforce/overview` | `read` | Shift templates, employee station skills, staffing recommendations, labor allocations, outlet productivity KPIs (`Sales/LH`, `Orders/LH`, `Labor Cost %`, `Overtime %`, `Utilization %`). |
| `POST` | `/api/v1/p1/workforce/recommendations/generate` | `create` | Compute station headcount recommendations from forecast order volume & prep minutes. |
| `POST` | `/api/v1/p1/workforce/recommendations/:id/decide` | `approve` | Record human decision (`APPROVED` / `MODIFIED` / `REJECTED`), preserving original vs final headcount. |
| `POST` | `/api/v1/p1/workforce/allocations` | `create` | Assign employee to station shift (`p1_labor_allocations`). |
| `POST` | `/api/v1/p1/workforce/skills` | `update` | Upsert employee station certification & skill level. |

## 4. M04 Waste, Yield & Efficiency (`p1_waste`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/waste/overview` | `read` | 5-group waste summary, `waste_records`, `p1_yield_measurements`, `p1_waste_insights`, consistent-denominator waste %. |
| `POST` | `/api/v1/p1/waste/records` | `create` | Log waste under 5 operational groups (`STORAGE`, `PREPARATION`, `PRODUCTION`, `FINISHED_PRODUCT`, `EXPIRED`) with negative-stock validation & evidence requirement. |
| `POST` | `/api/v1/p1/waste/records/:id/decide` | `approve` | Approve/Reject waste entry (posts GL entry on approval). |
| `POST` | `/api/v1/p1/waste/yields` | `create` | Record 5-stage yield efficiency measurement (`RECEIVING`..`FINISHED_PRODUCT`). |
| `POST` | `/api/v1/p1/waste/insights/:id/confirm` | `approve` | Confirm AI waste hypothesis (`HYPOTHESIS -> CONFIRMED`) with measured savings. |

## 5. M05 Food Cost Variance Intelligence (`p1_food_cost`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/food-cost/overview` | `read` | Exact 5-way variance (`Price + Quantity + Yield + Waste + Mix = Total`), outlet & product profitability, ingredient breakdowns, snapshots. |
| `POST` | `/api/v1/p1/food-cost/snapshots` | `create` | Persist reconciled 5-way food cost snapshot in `p1_food_cost_snapshots`. |
| `GET` | `/api/v1/p1/food-cost/drilldown` | `read` | 8-level interactive drill-down (`Corporate -> Region -> Outlet -> Product -> Recipe -> Ingredient -> InventoryLedger -> SupplierPO`). |

## 6. M06 Budget & Expense Control (`p1_budget_expense`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/budget-expense/overview` | `read` | Budgets, commitments (`Committed` vs `Posted` vs `Paid`), 8-stage expense requests, approval matrix, missing-document alerts. |
| `POST` | `/api/v1/p1/budget-expense/budgets` | `create` | Create operational budget entry. |
| `POST` | `/api/v1/p1/budget-expense/budgets/:id/decide` | `approve` | Approve/Reject budget entry. |
| `POST` | `/api/v1/p1/budget-expense/expenses` | `create` | Create expense request enforcing closed accounting period lock & duplicate invoice check. |
| `POST` | `/api/v1/p1/budget-expense/expenses/:id/advance` | `approve` | Advance 8-stage expense lifecycle (`EXPENSE_REQUEST -> ... -> RECONCILED`) enforcing SoD & GL posting at `POSTED_TO_GL`. |

## 7. M07 Multi-Outlet Benchmarking (`p1_benchmarking`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/benchmarking/overview` | `read` | Ranked outlet scorecard, normalized 7-metric weights, peer groups, improvement plans. |
| `PUT` | `/api/v1/p1/benchmarking/weights` | `update` | Update composite score weights (enforces exact sum `= 100%`). |
| `POST` | `/api/v1/p1/benchmarking/improvement-plans` | `create` | Create corrective improvement plan targeting weak KPI. |
| `PATCH` | `/api/v1/p1/benchmarking/improvement-plans/:id` | `update` | Update improvement plan progress/status. |

## 8. M08 AI Demand & Operations Forecasting (`p1_forecasting`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/forecasting/overview` | `read` | Active models, forecast runs, evaluations, operational conversion plans. |
| `POST` | `/api/v1/p1/forecasting/run` | `create` | Execute statistical forecast (`SMA`, `WMA`, `EMA`, `SEASONAL`, `LINEAR_REGRESSION`) vs `BASELINE_NAIVE` across horizons (`NEXT_HOUR`..`MONTHLY`). |
| `POST` | `/api/v1/p1/forecasting/operational-plans` | `create` | Convert forecast run into production qty, BOM ingredients, net replenishment & labor hours (`PENDING_APPROVAL`). |
| `POST` | `/api/v1/p1/forecasting/operational-plans/:id/decide` | `approve` | Human decision (`ACCEPT` / `MODIFY` / `REJECT` / `SCHEDULE`) optionally spawning `p1_production_plans`. |

## 9. M09 P1 Health & Automated E2E Tests (`p1_health`)
| Method | Endpoint | Permission | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/p1/health/overview` | `read` | P1 9-module verification matrix, table row counts, active role count, recent test runs. |
| `POST` | `/api/v1/p1/health/run-tests` | `read` | Execute `TEST-01`..`TEST-10` under `SAVEPOINT` isolation and record result summary in `p1_test_runs`. |
