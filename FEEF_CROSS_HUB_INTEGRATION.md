# FEEF — CROSS-HUB INTEGRATION SPECIFICATION

**Purpose:** Defines the authoritative end-to-end data flows, GL accounting triggers, inventory/KDS/CRM couplings, and automated acceptance scenarios (**Scenarios A–I**) spanning HUB 01 through HUB 05 and Shared Platform Services.

---

## 1. Six Core End-to-End Enterprise Workflows

### 4.1 Order-to-Kitchen-to-Inventory Flow (`HUB 02 -> HUB 03 -> HUB 04`)
1. **POS Order (`posEngine.createOrder`):** Validates active POS session, product/variant/modifier pricing, promotional discounts, tax/service rate, and `idempotency_key` deduplication.
2. **Kitchen Routing (`kdsEngine.syncPosOrderToKitchen`):** Maps order items to active outlet `kitchen_stations` (`GRILL`, `FRYER`, `BEVERAGE`, etc.) and broadcasts `TICKET_CREATED` over `/ws/kds` and `/ws/platform`.
3. **Payment Settlement (`posEngine.processOrderPayments`):** Supports split payment tenders, computes gateway MDR fees, updates `pos_sessions` cash/non-cash totals, and calls `finalizeOrderInventoryAndAccounting`.
4. **BOM Inventory Depletion (`recipeBomEngine.deductBomForOrderIdempotent`):** Resolves effective approved `recipe_versions` for the product/variant/outlet/date, converts units via `unit_conversions`, allocates `inventory_batches` strictly using FEFO, inserts negative `inventory_ledger` rows, updates `inventory_balances` & `ingredients.current_stock`, and guarantees idempotency via `recipe_pos_consumption_logs` (`UNIQUE(order_id, ...)`).
5. **Financial Posting & Tax (`posEngine` + `tax_records`):** Posts a balanced double-entry `POSTED` journal (`DR 1101/1102 Cash/Bank`, `DR 5102 MDR`, `DR 4109 Discount`, `CR 4101 Gross Sales`, `CR 2201 PBJT`, `DR 5101/5102 COGS/Pkg`, `CR 1201 Inventory`), increments PBJT `tax_records`, syncs `pos_transactions` summary, and triggers CRM loyalty points (`customers`/`loyalty_transactions`).
6. **Void / Refund Safety:** Unpaid void closes KDS ticket without COGS posting; paid refund creates a reversing `REVERSAL` GL entry, records `sales_refunds`, reverses proportional loyalty points, and optionally restocks unopened items.

### 4.2 Procure-to-Pay Flow (`HUB 03.8 -> HUB 03.6 -> HUB 04`)
1. **Reorder / PR (`inventoryEngine.triggerAutoPurchaseRequisition` / `procurementEngine.createPurchaseRequisition`):** Low stock against `reorder_rules` creates draft PRs.
2. **Approval Gate (`decidePurchaseRequisition`, `approvePurchaseOrder`):** Enforces configurable threshold roles (`OUTLET_MANAGER`, `MANAGEMENT`, `FINANCE`, `OWNER`).
3. **RFQ & PO (`createRfq` -> `submitSupplierQuotation` -> `awardQuotationToPurchaseOrder`):** Scores vendor quotes on price, lead time, and fill rate.
4. **Goods Receipt Note (`receiveGoodsGrn`):** Inspects accepted vs. rejected/damaged quantities, computes Purchase Price Variance (`PPV`), creates FEFO `inventory_batches`, posts positive `RECEIPT` entries to `inventory_ledger`, updates `inventory_balances`, and posts balanced GRN Receipt GL (`DR 1201 Inventory`, `CR 2102 GRNI / Accrued AP`).
5. **3-Way Match & Payment (`submitAndMatchSupplierInvoice` -> `approveAndPaySupplierInvoice`):** Reconciles PO vs. GRN vs. Supplier Invoice within tolerance, blocks mismatched over-billing unless overridden, and posts balanced AP/Cash settlement (`DR 2101/2102`, `CR 1101/1102`).

### 4.3 Record-to-Report Flow (`HUB 03 / HUB 04.3 -> HUB 04.4 -> HUB 04.5`)
1. **Automated Operational Events:** Payroll (`hrEngine.decideAndPostPayroll`), Food Waste (`inventoryEngine` / `foodCostEngine`), Maintenance Repairs (`maintenanceEngine`), and Operational Expenses (`expenseEngine`) generate balanced `journal_entries` via `accounting_mappings`.
2. **Period Lock Enforcement:** Locked periods (`period_locks.is_locked = 1`) block unapproved postings across POS, Inventory, Expense, and GL modules.
3. **Financial Statements & Closing:** Trial Balance (`SUM(debit) = SUM(credit)`), P&L, Balance Sheet, Cash Flow, Tax filings, and Closing Checklists (`runClosingChecklistAndLockPeriod`) roll up directly from posted GL entries.

### 4.4 Customer-to-Revenue Flow (`HUB 02.6 -> HUB 02.5 -> HUB 02.1 -> HUB 05.8`)
1. Customer registration/deduplication -> Consent capture -> Promo/voucher evaluation at POS checkout -> Loyalty earn/burn ledger -> RFM segment scoring & Campaign ROI attribution.

### 4.5 Forecast-to-Production Flow (`HUB 05.1 -> HUB 03.5 -> HUB 03.4 -> HUB 03.6`)
1. BI Demand Forecast (`runBiForecast`) -> Recipe Ingredient MRP (`calculateIngredientMrp`) -> Production Order & Batch (`createProductionOrder` -> `startProductionBatchAndConsume` -> `completeProductionBatch`) -> Stock/Output release -> QC inspection.

### 4.6 Outlet Performance & Expansion Flow (`HUB 05.5 -> HUB 03.13 -> HUB 03.1 -> HUB 01.1`)
1. Site Registry & CAPEX -> Financial Feasibility (NPV/IRR/Payback + Cannibalization) -> Approval Gate -> Publish to Portfolio -> **03.13 Expansion Ops Readiness Checklist** -> Active Outlet in `outlets` -> Monthly Scorecard & Executive Pulse.

---

## 2. Automated Cross-Hub Acceptance Matrix (Scenarios A–I)

| Scenario | Hubs Exercised | Key Assertions Verified Automatically by Control Center |
|---|---|---|
| **A: Order-to-Kitchen-to-Inventory-to-GL** | `02 -> 03 -> 04` | POS order creation + idempotency key deduplication; KDS ticket creation; split payment settlement; exact BOM FEFO ingredient deduction; balanced GL journal (`DR = CR`); PBJT tax accrual |
| **B: Production Batch & QC Release** | `03.4 -> 03.5 -> 03.9` | Production order creation, raw material consumption, finished output batch creation, QC inspection pass/hold gate |
| **C: Procure-to-Pay 3-Way Match** | `03.8 -> 03.6 -> 04.4` | PR -> PO approval -> GRN batch creation -> Invoice 3-way match -> Cash/AP payment balanced GL |
| **D: Customer Loyalty & Promotion** | `02.6 -> 02.5 -> 02.1` | Customer lookup, voucher/promo calculation, POS payment loyalty point award, point redemption & balance integrity |
| **E: Stock Transfer & Discrepancy** | `03.7 -> 03.10 -> 03.6` | Inter-warehouse transfer dispatch & receipt, transit ledger integrity, partial/discrepancy variance tracking |
| **F: Waste & Food Cost Variance** | `03.12 -> 05.2 -> 04.4` | Waste submission -> approval -> FEFO stock deduction -> Variance calculation (Theoretical vs Actual) -> balanced GL posting |
| **G: Workforce Payroll & Tax GL** | `03.2 -> 04.4 -> 04.8` | Shift/attendance -> payroll calculation -> approval -> balanced Payroll Expense & PPh 21 Tax Payable GL posting |
| **H: Fraud Rule & Access Control** | `02.8 -> 05.4 -> S.3` | Unauthorized 403 logged -> Fraud scan detects anomalous void/discount/cash variance -> Investigation case & platform notification created |
| **I: BI Copilot & Decision Grounding** | `05.10 -> 05.11 -> 01.1` | Copilot grounding pack pulls live actuals + 36M model without mixing synthetic tags silently; maintenance/expense data reflected in Opex BI |
