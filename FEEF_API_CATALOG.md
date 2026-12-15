# FEEF — API CATALOG

**Base Prefix:** `/api/v1`  
**Transport:** REST JSON (`express.json`, 15MB limit), Binary XLSX/CSV (`/api/v1/reports/export`), WebSocket (`/ws/kds`, `/ws/platform`)  
**Authentication / Actor Headers:** `x-actor-name`, `x-actor-role`, optional `x-outlet-scope` enforced by DB-backed RBAC middleware (`requireRole` / `requirePermission`).

---

## 1. Platform Context, Strategy & Financial Model (HUB 01)
| Method & Path | Purpose | Role Gate |
|---|---|---|
| `GET /api/v1/context` | Org metadata, active users, outlets, worksheet summary, synthetic isolation telemetry | Public read |
| `PATCH /api/v1/business` | Update org config, scenario, calc version, model lock | `OWNER, MANAGEMENT, FINANCE` |
| `GET / POST / PATCH /api/v1/assumptions`, `GET /api/v1/assumptions-hub`, `POST /api/v1/assumptions-hub/bulk-save` | Read and update 36M model driver assumptions | `OWNER, MANAGEMENT, FINANCE` |
| `GET /api/v1/models/calculate`, `GET /api/v1/models/trace`, `GET /api/v1/valuation/sensitivity` | Execute 36M P&L/BS/CF/DCF calculation & formula lineage trace | Public read |
| `GET / PUT / POST / PATCH /api/v1/strategy/*` | Strategy canvas, business model design, lifecycle, strategic initiatives, KPIs | `OWNER, MANAGEMENT, FINANCE` |
| `GET / POST / PATCH /api/v1/feasibility/*` | Market size TAM/SAM/SOM, location scoring, QSR benchmarks | `OWNER, MANAGEMENT, FINANCE` |
| `GET / PUT / POST / PATCH /api/v1/risk/*` | Custom scenario, stress tests, Monte Carlo simulation, risk register | `OWNER, MANAGEMENT, FINANCE` |
| `GET /api/v1/intelligence/overview`, `POST /api/v1/decisions` | Governance scorecard, investment decisions | `OWNER, MANAGEMENT, FINANCE` |
| `GET /api/v1/reports/export` | Export 17+ report datasets in XLSX, CSV, or JSON | Read |

## 2. Commercial, POS & Customer Experience (HUB 02)
| Method & Path | Purpose | Role Gate |
|---|---|---|
| `GET /api/v1/commercial`, `GET /api/v1/commercial/revenue-intelligence` | Product catalog, channels, revenue driver bridge | Read |
| `POST / PATCH /api/v1/products`, `PATCH /api/v1/sales/channels/:id`, `POST / PATCH /api/v1/promotions` | Manage products, sales channels, legacy promotions | `OWNER, MANAGEMENT, OUTLET_MANAGER` |
| `GET /api/v1/pos/catalog`, `PATCH /api/v1/pos/settings`, `PATCH /api/v1/pos/payment-methods/:id` | POS catalog, tax/service/loyalty config, MDR settings | `OWNER, MANAGEMENT, FINANCE` |
| `GET / POST /api/v1/pos/sessions*` | Open cashier shift, cash drawer movements, blind close reconciliation | Terminal roles |
| `GET / POST / PATCH /api/v1/pos/orders*`, `/:id/resume`, `/:id/pay`, `/:id/void`, `/:id/refund` | Full POS order lifecycle, split payment, atomic BOM + GL + PBJT posting, void/refund reversal | Cashier / Manager |
| `GET / PATCH /api/v1/pos/payments*`, `POST /api/v1/pos/receipts`, `GET / POST /api/v1/pos/sync*` | Settlement reconciliation, thermal/digital receipts, offline queue sync | Cashier / Finance |
| `GET /api/v1/pos/analytics`, `GET /api/v1/pos/health`, `POST /api/v1/pos/run-acceptance-tests` | POS KPIs, health check & acceptance suite | Operational / QA |
| `GET / POST / PATCH /api/v1/crm/*` | Customer 360, PII export/anonymize, loyalty earn/redeem, RFM, promos, vouchers, complaints | CRM / Manager |
| `GET /api/v1/crm/health`, `POST /api/v1/crm/run-acceptance-tests` | CRM health & acceptance suite | QA |

## 3. Operations & Supply Chain (HUB 03)
| Method & Path | Purpose | Role Gate |
|---|---|---|
| `GET / POST / PATCH /api/v1/outlets*`, `GET / POST /api/v1/operations/checklists*` | Outlet master, daily opening/closing checklists & approval | Manager / Ops |
| `GET /api/v1/kds/overview`, `GET /api/v1/kds/tickets/:id`, `POST /api/v1/kds/tickets/*`, `PATCH /api/v1/kds/stations/:id` | Kitchen display station queue, item bumping, delay flags, ingredient outages | Kitchen / Ops |
| `GET / POST /api/v1/kds/production*`, `GET / POST /api/v1/kds/qc*` | Central kitchen production orders/batches, QC inspections, temp logs | Kitchen / QA |
| `GET /api/v1/warehouse/overview`, `GET / PATCH /api/v1/warehouse/valuation*` | Multi-warehouse stock overview & FIFO/AVG valuation settings | Warehouse / Finance |
| `POST /api/v1/warehouse/ledger/movements`, `POST /api/v1/warehouse/batches/*`, `POST /api/v1/warehouse/transfers*`, `POST /api/v1/warehouse/stock-counts*`, `POST /api/v1/warehouse/waste*`, `GET / POST /api/v1/warehouse/reorder*` | Immutable inventory ledger, FEFO picking, expiry sweeps, inter-outlet transfers, blind cycle counts, waste approval, auto-PR | Warehouse / Ops |
| `GET / PATCH / POST /api/v1/procurement/*` | PRs, RFQs, vendor quotes, PO approvals/revisions/cancel, GRN inspection, 3-way match invoices, payments, scorecards | Procurement / Finance |
| `GET / POST / PATCH /api/v1/recipe-bom/*` | Versioned recipes, sub-components, strict UoM conversions, costing simulation, MRP, batch recall traceability | R&D / Ops / Finance |
| `GET / POST / PATCH /api/v1/hr/*` | Employee PII-encrypted master, clock/attendance, shifts, compliance, leave, overtime, payroll calculation & GL posting | HR / Finance |
| *(New Phase 2)* `/api/v1/maintenance/*` | Equipment register, PM schedules, repair work orders, downtime & repair cost GL posting, `/health`, `/run-acceptance-tests` | Ops / Maintenance |
| *(New Phase 2)* `/api/v1/expansion-ops/*` | Pre-opening checklist tasks, commissioning milestones, launch handover to `outlets` | Ops / Expansion |

## 4. Finance & Accounting (HUB 04)
| Method & Path | Purpose | Role Gate |
|---|---|---|
| `GET /api/v1/cost/intelligence`, `PATCH /api/v1/cost/config` | Cost & margin breakdown, fixed/variable Opex structure | `OWNER, MANAGEMENT, FINANCE` |
| `GET / POST /api/v1/finance/overview`, `/coa`, `/mappings`, `/journals*`, `/auto-post`, `/budgets*`, `/forecasts`, `/cash-transactions`, `/bank-*`, `/intercompany`, `/tax-transactions`, `/closings/action` | Full GL, COA, automated event posting, budget authorization gate, treasury, bank auto-match, period closing | `OWNER, FINANCE, MANAGEMENT` |
| `GET / POST / PATCH /api/v1/accounting/*`, `POST /api/v1/journals*` | Trial balance, period locks, manual journals & reversals | `OWNER, FINANCE` |
| `GET / POST / PATCH /api/v1/capital/*` | Fixed assets, loans & amortization, shareholder equity | `OWNER, FINANCE, MANAGEMENT` |
| `GET / POST / PATCH /api/v1/tax/*` | Taxpayer profile, tax rules, withholding, PPh 21 payroll tax, fiscal reconciliation, tax payments | `OWNER, FINANCE` |
| *(New Phase 2)* `/api/v1/expenses/*` | Expense requests, approval workflow, recurring opex templates, budget validation, GL posting, `/health`, `/run-acceptance-tests` | Ops / Finance |

## 5. AI & Business Intelligence (HUB 05)
| Method & Path | Purpose | Role Gate |
|---|---|---|
| `GET / POST /api/v1/bi/*` | Unified actual/forecast KPIs, demand forecasting runs, anomaly scan, what-if simulator, data quality, grounded Gemini Copilot (`/copilot/query`) | BI / Management |
| `GET / POST /api/v1/food-cost/*` | Theoretical vs Actual COGS, usage variance, PPV, waste GL posting, AI variance explanation | Finance / Ops |
| `GET / POST /api/v1/menu-engineering/*` | Kasavana-Smith quadrant matrix, combo & promo impact, price change simulator, menu recommendations | Commercial / Ops |
| `GET / POST /api/v1/fraud/*` | Fraud rules engine, live monitoring feed, risk-scored cases, evidence/comments, AI case summary, 403 audit log | Auditor / Management |
| `GET / POST / PATCH / DELETE /api/v1/expansion-intel/*` | Site registry, CAPEX lines, IRR/NPV simulation, cannibalization radius, approval gates, publish to portfolio | Expansion / Finance |

## 6. Shared Platform Services (`S.1`–`S.6`)
| Method & Path | Purpose | Role Gate |
|---|---|---|
| `GET / POST /api/v1/synthetic/*` | Schema audit, seeded multi-domain synthetic data generation, validation, export/import, test runs | Admin / Analyst |
| `GET /api/v1/audit-logs`, `POST /api/v1/admin/*` | Audit logs, database reset, baseline restore | `OWNER, MANAGEMENT` |
| *(New Phase 1–4)* `/api/v1/platform/rbac/*` | Roles list (15 roles), configurable module/action/outlet permission matrix editor | `SUPER_ADMIN, OWNER` |
| *(New Phase 1–4)* `/api/v1/platform/approvals*` | Unified cross-hub pending approval inbox & one-click decision dispatch | Approver roles |
| *(New Phase 1–4)* `/api/v1/platform/notifications*` | Role/outlet-filtered global notification center + mark read | Authenticated actor |
| *(New Phase 1–4)* `/api/v1/platform/backup*` | Create verified SQLite snapshot (`VACUUM INTO`), run `PRAGMA integrity_check`, validate restore | `SUPER_ADMIN, OWNER` |
| *(New Phase 4)* `/api/v1/module-health/*` | Live Health Matrix, run all module & Cross-Hub Scenario A–I verification suites, view run history | All authorized / Admin |
| `WS /ws/kds` & *(New)* `WS /ws/platform` | Real-time kitchen ticket pushes + global POS/Inventory/Procurement/Finance/Fraud alerts | WebSocket |
