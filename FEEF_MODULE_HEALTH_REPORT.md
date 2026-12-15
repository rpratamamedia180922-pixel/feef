# FEEF — MODULE HEALTH & INTEGRATION CONTROL REPORT

**Latest Live Audit Run:** `MHR-20261215-3PNQ` (`2026-12-15 03:59:31 UTC`, `3,711 ms`)
**Overall Verification Score:** **100.0%** (**52 / 52 Modules `VERIFIED`** · `0` Functional-Only · `0` Degraded · `0` Failed)
**Database Integrity (`ibofip_qsr.db`):** `integrityStatus: OK` · `sqliteIntegrity: ok` · `213` tables · `0` FK violations · `0` unbalanced posted journals

---

## 1. Hub-Level Health Summary

| Hub Code | Enterprise Hub Name | Total Modules | Verified | Degraded / Failed | Health Score |
|---|---|---:|---:|---:|---:|
| `HUB_01` | HUB 01 · Business Command Center | 6 | 6 | 0 | **100%** |
| `HUB_02` | HUB 02 · Commercial, POS & Customer Experience | 8 | 8 | 0 | **100%** |
| `HUB_03` | HUB 03 · Operations & Supply Chain | 13 | 13 | 0 | **100%** |
| `HUB_04` | HUB 04 · Finance & Accounting | 9 | 9 | 0 | **100%** |
| `HUB_05` | HUB 05 · AI & Business Intelligence | 11 | 11 | 0 | **100%** |
| `SHARED` | Shared Platform Services (`S.1`–`S.5`) | 5 | 5 | 0 | **100%** |
| **TOTAL** | **All Enterprise Hubs + Shared Core** | **52** | **52** | **0** | **100%** |

---

## 2. Full 52-Module Matrix Verification Status

*(Operational `WARNING` flags on `03.6`, `03.7`, `03.10`, and `03.11` reflect intentionally seeded low-stock/expiring-batch thresholds and open maintenance work orders surfaced for action—their underlying software engines, schemas, UIs, and automated test suites are all `VERIFIED`.)*

| Code | Module Name | Hub | Schema Tables (Rows) | Suite | Tests Passed | Ops Health | Lifecycle Status |
|---|---|---|---:|---|---:|---|---|
| `01.1` | Executive Dashboard | `HUB_01` | 3/3 (37) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `01.2` | Strategic Management | `HUB_01` | 4/4 (18) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `01.3` | Business Feasibility | `HUB_01` | 3/3 (14) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `01.4` | Commercial Performance | `HUB_01` | 3/3 (16) | `menu_engineering` | 10/10 | HEALTHY | **VERIFIED** |
| `01.5` | Scenario & Risk | `HUB_01` | 3/3 (9) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `01.6` | Corporate Governance & BI | `HUB_01` | 3/3 (127) | `bi` | 11/11 | HEALTHY | **VERIFIED** |
| `02.1` | POS & Cashier | `HUB_02` | 3/3 (4) | `pos` | 11/11 | HEALTHY | **VERIFIED** |
| `02.2` | Order Management | `HUB_02` | 3/3 (10) | `pos` | 11/11 | HEALTHY | **VERIFIED** |
| `02.3` | Product & Menu | `HUB_02` | 3/3 (21) | `menu_engineering` | 10/10 | HEALTHY | **VERIFIED** |
| `02.4` | Payment & Settlement | `HUB_02` | 3/3 (8) | `pos` | 11/11 | HEALTHY | **VERIFIED** |
| `02.5` | Promotion & Campaign | `HUB_02` | 3/3 (10) | `crm` | 11/11 | HEALTHY | **VERIFIED** |
| `02.6` | Customer 360 | `HUB_02` | 3/3 (26) | `crm` | 11/11 | HEALTHY | **VERIFIED** |
| `02.7` | Sales Channels | `HUB_02` | 2/2 (5) | `pos` | 11/11 | HEALTHY | **VERIFIED** |
| `02.8` | Transaction Control | `HUB_02` | 3/3 (5) | `fraud` | 10/10 | HEALTHY | **VERIFIED** |
| `03.1` | Outlet Management | `HUB_03` | 2/2 (7) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `03.2` | Workforce & HRIS | `HUB_03` | 4/4 (192) | `hr` | 10/10 | HEALTHY | **VERIFIED** |
| `03.3` | Kitchen Display (KDS) | `HUB_03` | 3/3 (41) | `kds` | 10/10 | HEALTHY | **VERIFIED** |
| `03.4` | Production Planning | `HUB_03` | 3/3 (7) | `kds` | 10/10 | HEALTHY | **VERIFIED** |
| `03.5` | Recipe & BOM | `HUB_03` | 4/4 (95) | `recipe_bom` | 12/12 | HEALTHY | **VERIFIED** |
| `03.6` | Inventory Control | `HUB_03` | 4/4 (128) | `inventory` | 11/11 | WARNING | **VERIFIED** |
| `03.7` | Warehouse Operations | `HUB_03` | 3/3 (12) | `inventory` | 11/11 | WARNING | **VERIFIED** |
| `03.8` | Procurement & Supplier | `HUB_03` | 5/5 (15) | `procurement` | 8/8 | HEALTHY | **VERIFIED** |
| `03.9` | Food Safety & QA | `HUB_03` | 3/3 (9) | `kds` | 10/10 | HEALTHY | **VERIFIED** |
| `03.10` | Distribution & Transfers | `HUB_03` | 3/3 (3) | `inventory` | 11/11 | WARNING | **VERIFIED** |
| `03.11` | Maintenance Management | `HUB_03` | 4/4 (10) | `maintenance` | 3/3 | WARNING | **VERIFIED** |
| `03.12` | Waste & Yield | `HUB_03` | 2/2 (4) | `food_cost` | 10/10 | HEALTHY | **VERIFIED** |
| `03.13` | Outlet Expansion Operations | `HUB_03` | 2/2 (9) | `expansion_ops` | 1/1 | HEALTHY | **VERIFIED** |
| `04.1` | Cost & Margin | `HUB_04` | 2/2 (32) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `04.2` | Budget Control | `HUB_04` | 3/3 (19) | `finance` | 12/12 | HEALTHY | **VERIFIED** |
| `04.3` | Expense Management | `HUB_04` | 2/2 (4) | `expenses` | 2/2 | HEALTHY | **VERIFIED** |
| `04.4` | Accounting & General Ledger | `HUB_04` | 4/4 (80) | `finance` | 12/12 | HEALTHY | **VERIFIED** |
| `04.5` | Financial Statements | `HUB_04` | 3/3 (52) | `finance` | 12/12 | HEALTHY | **VERIFIED** |
| `04.6` | Treasury & Cash | `HUB_04` | 4/4 (13) | `finance` | 12/12 | HEALTHY | **VERIFIED** |
| `04.7` | CAPEX, Fixed Assets & Debt | `HUB_04` | 3/3 (7) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `04.8` | Tax Management | `HUB_04` | 4/4 (17) | `finance` | 12/12 | HEALTHY | **VERIFIED** |
| `04.9` | Investment & Valuation | `HUB_04` | 2/2 (32) | `calc_model` | 3/3 | HEALTHY | **VERIFIED** |
| `05.1` | AI Demand Forecasting | `HUB_05` | 3/3 (7) | `bi` | 11/11 | HEALTHY | **VERIFIED** |
| `05.2` | Food Cost Variance Intelligence | `HUB_05` | 3/3 (3) | `food_cost` | 10/10 | HEALTHY | **VERIFIED** |
| `05.3` | Menu Engineering Intelligence | `HUB_05` | 3/3 (7) | `menu_engineering` | 10/10 | HEALTHY | **VERIFIED** |
| `05.4` | Fraud & Anomaly Detection | `HUB_05` | 3/3 (20) | `fraud` | 10/10 | HEALTHY | **VERIFIED** |
| `05.5` | Expansion Intelligence | `HUB_05` | 3/3 (51) | `expansion` | 10/10 | HEALTHY | **VERIFIED** |
| `05.6` | Procurement Intelligence | `HUB_05` | 2/2 (8) | `procurement` | 8/8 | HEALTHY | **VERIFIED** |
| `05.7` | Recipe & BOM Intelligence | `HUB_05` | 2/2 (23) | `recipe_bom` | 12/12 | HEALTHY | **VERIFIED** |
| `05.8` | Customer Intelligence | `HUB_05` | 2/2 (15) | `crm` | 11/11 | HEALTHY | **VERIFIED** |
| `05.9` | Workforce Intelligence | `HUB_05` | 3/3 (98) | `hr` | 10/10 | HEALTHY | **VERIFIED** |
| `05.10` | Executive BI | `HUB_05` | 3/3 (15) | `bi` | 11/11 | HEALTHY | **VERIFIED** |
| `05.11` | AI Operations Copilot | `HUB_05` | 3/3 (3) | `bi` | 11/11 | HEALTHY | **VERIFIED** |
| `S.1` | Module Health Control Center | `SHARED` | 1/1 (4) | `cross_hub` | 9/9 | HEALTHY | **VERIFIED** |
| `S.2` | Unified Approval Center | `SHARED` | 2/2 (8) | `platform_core` | 3/3 | HEALTHY | **VERIFIED** |
| `S.3` | RBAC, Audit & Governance | `SHARED` | 3/3 (859) | `platform_core` | 3/3 | HEALTHY | **VERIFIED** |
| `S.4` | Synthetic Data Lab | `SHARED` | 2/2 (0) | `synthetic` | 15/15 | HEALTHY | **VERIFIED** |
| `S.5` | Reports, Backup & Exports | `SHARED` | 2/2 (18) | `platform_core` | 3/3 | HEALTHY | **VERIFIED** |
