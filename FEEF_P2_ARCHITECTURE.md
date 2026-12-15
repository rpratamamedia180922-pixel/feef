# FEEF P2 — Enterprise Intelligence Architecture (`HUB_P2`)

## 1. Architectural Overview
`HUB_P2` (**Enterprise Intelligence (P2)**) adds 11 specialized enterprise decision-intelligence modules (`p2_command` and `p2_customer` through `p2_governance`) natively integrated into the FEEF / NusaQSR Intelligence full-stack architecture without duplicating existing transaction stores or bypassing financial/security controls.

- **Frontend Layer:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + ECharts 6 (`src/views/p2/P2*.tsx` wired in `src/App.tsx` via `NavModuleId`).
- **API & Security Layer:** Express 4 REST router mounted at `/api/v1/p2` (`server/modules/p2/p2Router.ts`) protected by `getActorFromRequest` and `requirePermission(moduleId, action)` (`server/core/security/rbac.ts`).
- **Domain Service Layer (`server/modules/p2/`):**
  - `p2Schema.ts`: DDL migrations, `ai_recommendations` / `menu_recommendations` schema extensions, 26-role `rbac_permissions` seeding, and baseline provenance-tracked seeds.
  - `p2CustomerPricingService.ts`: M01 (RFM + Cohort Churn + Rev vs CM CLV + Holdout Experiments) & M02 (Elasticity Simulation + Margin Guardrails + Approval-Gated Recommendations).
  - `p2LocationFraudService.ts`: M03 (Weighted Site Scoring + Haversine Competitor Proximity + Cannibalization) & M04 (Cross-Domain Anomaly Detection + Statistical Workforce Safeguard + Case Transitions).
  - `p2OpsEsgMarketSimService.ts`: M05 (Failure Risk + Sensor-Gated RUL + 24M TCO + WO Spawn), M06 (Waste + Measured vs Allocated ESG CO2e), M07 (Provenance-Attributed Market Benchmarks + Stale Detection), and M08 (Multi-Lever Scenario Simulation + Constrained Optimization).
  - `p2CopilotGovernanceService.ts`: M00 (Unified Command Center), M09 (SQL-Grounded Cross-HUB Copilot + Prompt Injection Shield + Optional `@google/genai` `gemini-4-hydrogen` + Draft-Only Human Approval Gate), and M10 (Model Registry Versioning/Rollback + Drift Alerts + Data Quality Audit).
  - `p2HealthAndTests.ts`: 10-case P2 Acceptance Test Suite (`P2-T01`–`P2-T10`) integrated directly into `server/modules/health/moduleHealthEngine.ts`.
- **Persistence Layer:** `better-sqlite3` (`ibofip_qsr.db`) shared across `HUB_01`–`HUB_05`, `SHARED`, `HUB_P1`, and `HUB_P2`.

## 2. Authoritative Single Sources of Truth (Zero Duplication Policy)
| Enterprise Concept | Authoritative Engine / Table Read by P2 |
|---|---|
| Menu Selling Price & BOM Unit Cost | `menuEngineeringEngine.ts` (`getMenuEngineeringOverview`) + `products` + `recipe_bom` |
| Revenue, EBITDA, Cash Flow, IRR & NPV | `calculationEngine.ts` (`runFinancialModelEngine`) |
| Food Cost Variance, PPV & Approved Waste | `foodCostEngine.ts` (`getFoodCostVarianceOverview`) + `waste_records` |
| Customer PII, Consent & 360 Timeline | `crmEngine.ts` (`getCrmOverview`, `getCustomer360`) + `customers` |
| Proposed Sites, Feasibility & Approval Workflow | `expansionEngine.ts` (`getExpansionIntelOverview`, `evaluateProposedOutletFeasibility`, `transitionExpansionApproval`) |
| Fraud Alerts, Cases, Rules & Access Logs | `fraudEngine.ts` (`getFraudOverview`, `runFraudDetectionScan`, `recordFraudAccessEvent`) |
| Equipment Fleet & Work Orders | `maintenanceEngine.ts` (`getMaintenanceOverview`, `createWorkOrder`) |
| Platform RBAC & Audit Trail | `rbac.ts` (`rbac_roles`, `rbac_permissions`) + `audit_logs` + `platform_events` |

## 3. Human-in-the-Loop & Epistemic Integrity Guardrails
1. **No Autonomous Price or Ledger Mutation:** P2 pricing recommendations, customer retention offers, scenario optimizations, and Copilot draft actions start as `PENDING_APPROVAL` / `DRAFT` / `PROPOSED` with `requires_human_approval = 1` and `ai_auto_executable = 0`.
2. **Evidence Tagging:** Elasticity estimates explicitly tag `OBSERVED_CORRELATION` vs `CONTROLLED_EXPERIMENT` vs `POLICY_ASSUMPTION`; ESG entries strictly separate `MEASURED` vs `ALLOCATED_ESTIMATE`.
3. **Sensor-Gated RUL:** `rul_hours_estimate` remains `null` (`rul_supported_by_sensors = 0`) unless the asset's latest telemetry reading uses `sensor_source = 'TELEMETRY_SENSOR'`.
4. **Non-Punitive Workforce Anomaly Policy:** Overtime ratio variance triggers statistical review flags with an explicit non-accusatory safeguard notice rather than misconduct conclusions.
