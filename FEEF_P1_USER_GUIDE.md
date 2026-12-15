# FEEF P1 User Guide — Operational Excellence (`HUB_P1`)

All 9 P1 modules are accessible in the left navigation sidebar under **OPERATIONAL EXCELLENCE (P1)** and respect the active Role selector in the top workspace header.

## 1. M01 · Command Center
- **KPI Grid & 17 Filters:** Filter across date range, outlet, region, channel, shift, station, product, ingredient, supplier, employee, alert severity/status, domain, and data scope (`ACTUAL_ONLY` vs `INCLUDE_SYNTHETIC`).
- **Operational Alerts:** Click **Scan Live Alerts** to run multi-domain anomaly checks across 13 categories, then advance tickets cleanly through `ACKNOWLEDGED -> INVESTIGATING -> ACTION_REQUIRED -> RESOLVED -> VERIFIED`.
- **Management Actions & AI Queue:** Create corrective actions linked to KPIs, capture post-action metric measurements, and explicitly approve/reject explainable AI recommendations.

## 2. M02 · Production & Capacity
- Select outlet, plan date, shift, safety buffer %, and consumption policy (`AT_PRODUCTION_EXECUTION` or `AT_POS_SALE`), then generate a demand-driven plan.
- Override item quantities with an audited reason, inspect hourly kitchen station utilization (bottlenecks flagged at `>=85%`), and step plans through `APPROVED -> RELEASED -> IN_PROGRESS -> COMPLETED -> INSPECTED -> CLOSED`.

## 3. M03 · Workforce Intelligence
- Review station skills, generate demand-driven staffing recommendations by shift & station, and make human approval decisions (`APPROVED` / `MODIFIED` / `REJECTED`) with preserved audit comparison.
- Assign certified crew via Labor Allocations and track live `Sales/LH`, `Orders/LH`, and `Labor Cost %`.

## 4. M04 · Waste & Yield Efficiency
- Log food waste under the 5 operational groups (`STORAGE`, `PREPARATION`, `PRODUCTION`, `FINISHED_PRODUCT`, `EXPIRED`) with evidence references, approve/post GL impact, record 5-stage yields, and confirm waste hypotheses with verified savings.

## 5. M05 · Food Cost Intelligence
- Inspect exact 5-way food cost reconciliation (`Price + Quantity + Yield + Waste + Mix = Total Variance`), save point-in-time snapshots, and drill interactively through 8 hierarchy levels down to Supplier Purchase Orders.

## 6. M06 · Budget & Expense Control
- Monitor Approved Budget vs Committed vs Actual Posted vs Paid columns side-by-side.
- Submit expense requests (guarded against duplicate invoices and locked periods) and advance items across the 8-stage workflow (`EXPENSE_REQUEST` through `RECONCILED`) with strict Separation of Duties.

## 7. M07 · Multi-Outlet Benchmarking
- Compare ranked outlets across peer cohorts, adjust the 7 composite scoring weights (must total `100%`), and manage KPI improvement initiatives.

## 8. M08 · AI Demand & Ops Forecasting
- Run statistical forecasts (`SMA`, `WMA`, `EMA`, `SEASONAL`, `LINEAR_REGRESSION`, or `AUTO_SELECT`) against Naive Baseline across horizons (`NEXT_HOUR`..`MONTHLY`), convert forecasts into production + ingredient + labor plans, and approve/modify/reject in the Human Queue.

## 9. M09 · P1 Module Health & Tests
- Review all 9 `HUB_P1` module health statuses, table row counts, active RBAC roles (`26`), and trigger **Run P1 E2E Suite (01–10)** anytime.
