# FEEF P2 — Governed AI & Analytical Model Catalog

All analytical models in `HUB_P2` are registered in `p2_ai_model_registry` (9 active production models) with domain-appropriate evaluation metrics, transparent feature sets, version rollback capability, and drift monitoring.

| Model Code | Model Name | Domain | Model Type | Active Version | Primary Metric & Baseline | Owner Role |
|---|---|---|---|---|---|---|
| `P2-MOD-CHURN` | Cohort-Calibrated Customer Churn Predictor | `CUSTOMER_INTELLIGENCE` | `CLASSIFICATION` | `v1.2.0` | `ROC_AUC = 0.84` (Precision 0.81, Recall 0.78, Brier 0.14) | `BUSINESS_ANALYST` |
| `P2-MOD-CLV` | Retention-Adjusted Contribution Margin CLV | `CUSTOMER_INTELLIGENCE` | `REGRESSION` | `v1.1.0` | `MAE_IDR = 145,000` (R2 0.76) | `FINANCE_MANAGER` |
| `P2-MOD-ELAST` | Menu Price Elasticity & Margin Optimizer | `PRICING_INTELLIGENCE` | `REGRESSION` | `v1.1.0` | `R2_FIT = 0.68` (RMSE 4.2 units, Adoption 82%) | `COST_CONTROLLER` |
| `P2-MOD-LOC` | Geospatial Site Scoring & Cannibalization Model | `LOCATION_INTELLIGENCE` | `OPTIMIZATION` | `v1.0.4` | `CALIBRATION_CORR = 0.79` (CapEx Error 6.5%) | `OPERATIONS_DIRECTOR` |
| `P2-MOD-FRAUD` | Cross-Domain Anomaly & Z-Score Risk Engine | `FRAUD_INTELLIGENCE` | `ANOMALY_DETECTION` | `v2.0.1` | `ALERT_PRECISION = 0.86` (FP Rate 0.14, Latency 38ms) | `AUDITOR` |
| `P2-MOD-MAINT` | Equipment Failure Probability & TCO Estimator | `MAINTENANCE_INTELLIGENCE` | `CLASSIFICATION` | `v1.0.2` | `F1_SCORE = 0.80` (Precision 0.82, Recall 0.78) | `OPERATIONS_MANAGER` |
| `P2-MOD-ESG` | ESG Carbon & Resource Intensity Estimator | `SUSTAINABILITY` | `REGRESSION` | `v1.0.0` | `DATA_COMPLETENESS_PCT = 88.5` (Uncertainty 11.2%) | `COST_CONTROLLER` |
| `P2-MOD-SIM` | QSR Financial & Operational Constrained Optimizer | `SCENARIO_SIMULATION` | `OPTIMIZATION` | `v1.3.0` | `SOLVER_FEASIBILITY_PCT = 100.0` (0 constraint violations) | `CFO` |
| `P2-MOD-COPILOT` | FEEF Grounded Semantic Decision Copilot | `AI_COPILOT` | `LLM_COPILOT` | `v2.0.0` | `GROUNDING_FIDELITY_PCT = 100.0` (100% Injection Block & PII Masking) | `SUPER_ADMIN` |

## Model Governance Rules
1. **No Synthetic Metric Inflation:** Accuracy/AUC/MAE/R2 values are tied to domain-specific error metrics rather than generic 99% accuracy claims.
2. **Evidence Distinction:** `P2-MOD-ELAST` tracks `evidence_type` (`OBSERVED_CORRELATION` vs `CONTROLLED_EXPERIMENT` vs `POLICY_ASSUMPTION`).
3. **Version Lifecycle (`M10`):** Only roles with `can_admin = 1` on `p2_governance` (`SUPER_ADMIN`, `OWNER`, `CEO`, `CFO`, `FINANCE_MANAGER`) can invoke `PROMOTE_VERSION`, `ROLLBACK`, or `RETIRE`.
4. **LLM Grounding (`P2-MOD-COPILOT`):** Operates via deterministic SQL grounding first (`Semantic SQL Grounding Engine`) and optionally synthesizes JSON responses via `@google/genai` `'gemini-4-hydrogen'` strictly constrained to the verified SQL grounding pack.
