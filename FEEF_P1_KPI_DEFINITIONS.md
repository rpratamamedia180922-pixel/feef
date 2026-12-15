# FEEF P1 Centralized KPI Definitions (`kpiEngine.ts`)

All P1 KPIs are governed exclusively by `server/modules/p1/kpiEngine.ts` and registered in `p1_kpi_definitions`. Every percentage and rate KPI applies **ratio-of-aggregates** (`SUM(numerator) / SUM(denominator)`) rather than naive averages of outlet averages, with zero-denominator protection (`0` when denominator is `<= 0`).

## 1. Registered 12 KPIs Across 6 Domains

| Code | Domain | Name | Formula | Unit | Target | Warning | Critical | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `KPI-OPS-001` | `BUSINESS_OPERATIONS` | Total Net Sales | `SUM(sales_orders.net_sales_idr) + SUM(pos_transactions.net_amount_idr)` (completed/paid only) | `IDR` | Dynamic / Model | `< 85%` target | `< 70%` target | POS + Sales Orders |
| `KPI-OPS-002` | `BUSINESS_OPERATIONS` | Order Fulfillment Rate | `((Total KDS Tickets - Delayed Tickets) / Total KDS Tickets) * 100` | `%` | `>= 95.0%` | `< 92.0%` | `< 85.0%` | `kitchen_order_tickets` |
| `KPI-PRD-001` | `PRODUCTION` | Production Plan Adherence | `(SUM(produced_good_qty) / SUM(manager_adjusted_qty)) * 100` | `%` | `>= 95.0%` | `< 90.0%` | `< 82.0%` | `p1_production_plan_items` |
| `KPI-PRD-002` | `PRODUCTION` | Station Capacity Utilization | `(SUM(est_prep_minutes) / SUM(station_capacity_minutes)) * 100` | `%` | `<= 80.0%` | `>= 85.0%` | `>= 95.0%` | `p1_production_schedules` |
| `KPI-WKF-001` | `WORKFORCE` | Sales per Labor Hour | `Total Net Sales / SUM(scheduled_or_allocated_hours)` | `IDR/LH` | `>= 150,000` | `< 125,000` | `< 100,000` | POS + Shift/Labor Allocations |
| `KPI-WKF-002` | `WORKFORCE` | Labor Cost % of Net Sales | `(SUM(labor_cost_idr) / Total Net Sales) * 100` | `%` | `<= 18.5%` | `>= 22.0%` | `>= 26.0%` | `shift_assignments` / `p1_labor_allocations` |
| `KPI-WST-001` | `INVENTORY_WASTE` | Waste % of Food Consumption | `(Verified Waste Cost IDR / (Verified Waste Cost IDR + Theoretical COGS IDR)) * 100` | `%` | `<= 2.0%` | `>= 3.0%` | `>= 4.5%` | `waste_records` + `foodCostEngine` |
| `KPI-WST-002` | `INVENTORY_WASTE` | Kitchen Yield Efficiency % | `(SUM(actual_output_qty) / SUM(expected_output_qty)) * 100` | `%` | `>= 95.0%` | `< 92.0%` | `< 88.0%` | `p1_yield_measurements` |
| `KPI-CST-001` | `COST_FINANCIAL` | Actual Food Cost % | `(Actual COGS with PPV IDR / Net Sales IDR) * 100` | `%` | `<= 33.5%` | `>= 36.0%` | `>= 39.0%` | `foodCostEngine` |
| `KPI-CST-002` | `COST_FINANCIAL` | Budget Utilization % (Committed + Posted) | `((Committed IDR + Actual Posted IDR) / Approved Budget IDR) * 100` | `%` | `<= 95.0%` | `>= 98.0%` | `>= 102.0%` | `financial_budgets` + `p1_budget_commitments` |
| `KPI-FCT-001` | `FORECASTING` | Demand Forecast WAPE | `(SUM(|Actual - Forecast|) / SUM(Actual)) * 100` | `%` | `<= 12.0%` | `>= 18.0%` | `>= 25.0%` | `forecast_runs` |
| `KPI-BNC-001` | `BUSINESS_OPERATIONS` | Composite Operational Excellence Score | Weighted sum across 7 normalized metrics (`SUM(weight_pct) = 100%`) | `pts` | `>= 80.0` | `< 70.0` | `< 58.0` | `p1_benchmark_weights` + multi-outlet engine |

## 2. Supported Filter Dimensions (`17 Parameters`)
`kpiEngine` & `/api/v1/p1/command/overview` support:
`dateFrom`, `dateTo`, `outletId`, `region`, `channel`, `shiftType`, `station`, `productId`, `category`, `ingredientId`, `supplierId`, `employeeId`, `expenseCategory`, `alertSeverity`, `alertStatus`, `domain`, and `scope` (`ACTUAL_ONLY` / `INCLUDE_SYNTHETIC`).
