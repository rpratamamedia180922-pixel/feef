# FEEF P1 Cross-Module Integration Map

## 1. End-to-End Integration Flows

```
  [M08 Forecasting] ---> [M02 Production Planning] ---> [Core Production / Recipe BOM]
         |                          |                                |
         | (Labor Hrs)              | (Capacity >= 85%?)             | (Consumption Policy Guard)
         v                          v                                v
  [M03 Workforce Intel] <--- [M01 Command Center] <--------- [Core Inventory & Stock Ledger]
         |                    ^     ^     ^                          ^
         | (Payroll / HR)     |     |     |                          |
         v                    |     |     +--- [M04 Waste & Yield] --+ (GL Journal Entry)
  [Core HR & Payroll]         |     |
                              |     +--------- [M05 Food Cost 5-Way] <-- [Procurement PPV & Sales POS]
                              |
                              +--------------- [M06 Budget & 8-Stage Expense] --> [Core General Ledger]
                                                      |
                                                      v
                                               [Closed Period Guard]
```

## 2. Concrete Code Touchpoints
1. **Forecasting (`M08`) -> Production (`M02`) -> Core `recipeBomEngine`:**
   - `convertForecastToOperationalPlan` reads active recipes (`recipes`) and `ingredients` stock balances to compute net replenishment cost and labor workload.
   - `decideForecastOperationalPlan(..., 'ACCEPT')` invokes `generateProductionPlan(...)` and links `linked_production_plan_id`.
   - `transitionProductionPlan` creates `production_orders` (`source_type: 'FORECAST_DEMAND'`) and enforces `AT_PRODUCTION_EXECUTION` vs `AT_POS_SALE` policy to prevent double raw-material deduction.
2. **Workforce (`M03`) -> Core `hrEngine`:**
   - `createLaborAllocation` validates `employees` active records, evaluates `p1_employee_station_skills`, and computes productivity ratios against live POS/KDS throughput (`sales_orders`, `pos_transactions`, `kitchen_order_tickets`).
3. **Waste (`M04`) -> Core `foodCostEngine` & `accounting`:**
   - `recordP1Waste` delegates to `recordFoodWaste` (5 waste groups mapped cleanly with stock availability & negative-stock protection).
   - `decideFoodWaste` (`APPROVE`) creates double-entry GL journal entries in `journal_entries` / `journal_lines`.
4. **Food Cost (`M05`) -> Core `foodCostEngine` & Procurement (`purchase_orders`):**
   - `getP1FoodCostIntelligence` reconciles 5-way variance: `Price (PPV) + Quantity + Yield + Waste + Mix = Total Variance`.
   - `getFoodCost8LevelDrilldown` traverses `Corporate -> Region -> Outlet -> Product -> Recipe -> Ingredient -> InventoryLedger -> SupplierPO`.
5. **Budget & Expense (`M06`) -> Core `expenseEngine` & `accounting_periods`:**
   - `createP1ExpenseWorkflowRequest` checks `accounting_periods` lock state (`CLOSED` / `LOCKED`), prevents duplicate `invoice_number` per vendor/outlet, and creates `p1_budget_commitments`.
   - `advanceExpenseWorkflowStage` enforces matrix tiers (`p1_expense_approval_matrix`), Separation of Duties (`approver !== requester`), and posts GL lines once at `POSTED_TO_GL`.
6. **Command Center (`M01`) & Module Health (`M09`) -> Core `moduleHealthEngine`:**
   - `moduleHealthEngine.ts` registers all 9 `HUB_P1` modules (`p1_command`..`p1_health`) and runs `runP1MandatoryTestSuite` inside `runFullVerificationAndHealthCheck`.
