# FEEF P2 — REST API Documentation (`/api/v1/p2`)

All endpoints enforce DB-backed RBAC via `requirePermission(moduleId, action)` reading actor identity from `x-actor-name` and `x-actor-role` (or `x-feef-role`). Unauthorized requests return HTTP `403` and log a `UNAUTHORIZED_403` entry in `fraud_access_events`.

## M00 · Command Center (`p2_command`)
- `GET /api/v1/p2/command/overview?outletId=` — (`read`) Aggregates maturity metrics, headline KPIs across all 10 P2 domains, model registry summary, and outlet list.

## M01 · Customer Churn & CLV (`p2_customer`)
- `GET /api/v1/p2/customer/overview?outletId=&unmask=` — (`read`) Returns masked (UU PDP 27/2022) or authorized unmasked customer scores, Rev vs CM CLV, NBA queue, and holdout experiments.
- `POST /api/v1/p2/customer/score` — (`create`) Executes cohort-calibrated RFM + churn scoring and generates retention NBA proposals.
- `GET /api/v1/p2/customer/:id/360?unmask=` — (`read`) Customer 360 transaction and interaction timeline.
- `POST /api/v1/p2/customer/nba/:id/decide` — (`approve`) Approves, rejects, or marks dispatched a retention offer (`APPROVED|REJECTED|DISPATCHED`).
- `POST /api/v1/p2/customer/experiments` — (`create`) Records a treatment vs holdout campaign experiment and calculates incremental GP and ROMI %.

## M02 · Dynamic Pricing (`p2_pricing`)
- `GET /api/v1/p2/pricing/overview?outletId=` — (`read`) Returns menu SKU BOM unit economics, elasticity models (`evidence_type`), active pricing rules, recommendations queue, and bundle pairs.
- `POST /api/v1/p2/pricing/simulate` — (`create`) Simulates price, ingredient cost shock, and 3P delivery commission changes without mutating POS prices.
- `POST /api/v1/p2/pricing/recommendations/generate` — (`create`) Generates margin-floor-compliant `PENDING_APPROVAL` price proposals.
- `POST /api/v1/p2/pricing/recommendations/:id/decide` — (`approve`) Approves or rejects a price proposal (`APPROVED|REJECTED|APPLIED`).

## M03 · Location Intelligence (`p2_location`)
- `GET /api/v1/p2/location/overview?radiusKm=3.0` — (`read`) Scores candidate expansion sites using current weights, Haversine competitor density, and cannibalization overlap.
- `PUT /api/v1/p2/location/weights` — (`update`) Updates the 6 scoring criteria weights; server rejects payloads not summing strictly to `100%`.
- `POST /api/v1/p2/location/competitors` — (`create`) Registers a competitor benchmark requiring valid coordinates and `source_provenance`.
- `POST /api/v1/p2/location/sites/:id/decide` — (`approve`) Transitions candidate site approval stage via `expansionEngine.transitionExpansionApproval`.

## M04 · Fraud & Anomaly Intelligence (`p2_fraud`)
- `GET /api/v1/p2/fraud/overview?outletId=` — (`read`) Returns multi-domain anomaly KPIs, false-positive rate, active alerts, fraud cases, and access logs.
- `POST /api/v1/p2/fraud/scan` — (`create`) Executes core fraud scan plus statistical workforce overtime anomaly check (correlation-only safeguard).
- `PATCH /api/v1/p2/fraud/cases/:id/transition` — (`update`) Transitions fraud investigation status (`NEW|UNDER_REVIEW|EVIDENCE_COLLECTED|RESOLVED|ESCALATED|FALSE_POSITIVE`).

## M05 · Predictive Maintenance (`p2_maintenance`)
- `GET /api/v1/p2/maintenance/overview?outletId=` — (`read`) Returns fleet health, predictions (with sensor-gated RUL), readings, and 24-month TCO comparison.
- `POST /api/v1/p2/maintenance/readings` — (`create`) Logs equipment operating hours, temperature, energy, and vibration with `sensor_source`.
- `POST /api/v1/p2/maintenance/score` — (`create`) Re-evaluates equipment failure probability, TCO Maintain vs Replace, and sensor-gated RUL (`null` unless `TELEMETRY_SENSOR`).
- `POST /api/v1/p2/maintenance/predictions/:id/work-order` — (`create`) Spawns a real preventive/corrective work order in `maintenance_work_orders`.

## M06 · Sustainability & ESG (`p2_sustainability`)
- `GET /api/v1/p2/sustainability/overview?outletId=` — (`read`) Aggregates waste cost, waste CO2e, utility/packaging CO2e, completeness %, and measured vs allocated split.
- `POST /api/v1/p2/sustainability/logs` — (`create`) Records a resource log with `data_basis` (`MEASURED|ALLOCATED_ESTIMATE`) and emission factor calculation.

## M07 · Competitive & Market Intelligence (`p2_market`)
- `GET /api/v1/p2/market/overview?staleDays=30` — (`read`) Returns competitor profiles, comparable price observations with stale flags, trends, and opportunities.
- `POST /api/v1/p2/market/observations` — (`create`) Creates a market price observation; requires `http://` or `https://` `source_url` and `observation_date`.

## M08 · Scenario Simulation & Optimization (`p2_simulation`)
- `GET /api/v1/p2/simulation/overview` — (`read`) Lists saved scenarios (`BASE|BULL|BEAR|MANAGEMENT|CUSTOM`), optimization runs, and outlets.
- `POST /api/v1/p2/simulation/run` — (`create`) Runs 12-lever financial & kitchen capacity simulation grounded in `calculationEngine`.
- `POST /api/v1/p2/simulation/optimize` — (`create`) Runs constrained optimization (`MAX_CM|MIN_WASTE|MIN_OPEX|MIN_STOCKOUT|MAX_CAPACITY`) using live BOM margins.
- `POST /api/v1/p2/simulation/scenarios/:id/decide` — (`approve`) Approves or rejects a saved scenario (`APPROVED|REJECTED`).

## M09 · AI Operations Copilot (`p2_copilot`)
- `GET /api/v1/p2/copilot/overview` — (`read`) Returns query logs, pending human-gated draft actions, conversations, and security posture flags.
- `POST /api/v1/p2/copilot/ask` — (`create`) Runs prompt-injection shield, low-privilege salary/treasury RBAC block, SQL grounding across `HUB_01`–`HUB_P2`, and optional `gemini-4-hydrogen` synthesis.
- `POST /api/v1/p2/copilot/draft-action` — (`create`) Persists a human-approval-gated draft action in `ai_recommendations` (`requires_human_approval = 1`, `ai_auto_executable = 0`).

## M10 · AI Governance & P2 Control Center (`p2_governance`)
- `GET /api/v1/p2/governance/overview` — (`read`) Returns `p2_ai_model_registry`, drift alerts, and data quality audit results.
- `POST /api/v1/p2/governance/audit` — (`create`) Runs cross-HUB data quality scan and updates model drift flags.
- `POST /api/v1/p2/governance/models/:code/transition` — (`admin`) Promotes patch version, rolls back to `previous_version`, or retires a model.
- `POST /api/v1/p2/governance/drift-alerts/:id/review` — (`update`) Transitions drift alert (`REVIEWED|RETRAIN_APPROVED|DISMISSED`).
- `GET /api/v1/p2/control/overview` — (`read`) Returns module health snapshot for `HUB_P2` and latest `p2_test_runs`.
- `POST /api/v1/p2/control/run-tests` — (`create`) Executes `P2-T01` through `P2-T10` live verification suite.
