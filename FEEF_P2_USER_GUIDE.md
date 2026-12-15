# FEEF P2 — Executive & Operator User Guide

All 11 modules are accessible from the left navigation rail under **ENTERPRISE INTELLIGENCE (P2)**. Switch your active role using the top-bar actor selector to test role-scoped views and approvals.

1. **P2.0 · P2 Command Center (`p2_command`):** Start here for an outlet-filtered overview across all 10 P2 domains, model health maturity levels, and one-click JSON telemetry export.
2. **P2.1 · Customer Churn & CLV (`p2_customer`):** Click *Run Churn & CLV Scoring* to refresh 7/30/60/90d churn tiers; inspect Revenue CLV vs Contribution-Margin CLV; approve/reject Next Best Actions; log holdout experiments to verify true ROMI. Customer phone/email remain masked per UU PDP 27/2022.
3. **P2.2 · Dynamic Pricing (`p2_pricing`):** Test SKU prices, ingredient cost shocks, and 3P delivery commissions in the simulator; generate proposals compliant with active margin floors; approve or reject pending price recommendations (no live POS price changes automatically).
4. **P2.3 · Location Intelligence (`p2_location`):** Adjust the 6 scoring criteria weights (must total exactly 100%), review Haversine competitor overlap and cannibalization %, and add field-verified competitors with source provenance.
5. **P2.4 · Fraud & Anomaly Intel (`p2_fraud`):** Trigger cross-domain scans (POS, inventory, procurement, GL, and statistical workforce overtime checks) and transition fraud cases through investigation stages.
6. **P2.5 · Predictive Maintenance (`p2_maintenance`):** Log equipment readings, run failure scoring (RUL appears only when `TELEMETRY_SENSOR` readings exist), compare 24-month Maintain vs Replace TCO, and spawn real Maintenance Work Orders.
7. **P2.6 · Sustainability & ESG (`p2_sustainability`):** Track waste cost, CO2e per transaction, utility/packaging logs (tagged `MEASURED` vs `ALLOCATED_ESTIMATE`), and GHG emission factors.
8. **P2.7 · Market Intelligence (`p2_market`):** Benchmark dine-in/delivery SKU prices against competitors (requires valid `http/https` source URL and observation date), monitor stale alerts (`>30d`), and review growth opportunities.
9. **P2.8 · Scenario Simulation (`p2_simulation`):** Simulate 12 operational and financial levers on P&L, cash flow, IRR/NPV, and kitchen utilization; run constrained mix optimization (`MAX_CM`, `MIN_WASTE`, etc.); submit/approve management scenarios.
10. **P2.9 · AI Operations Copilot (`p2_copilot`):** Ask natural-language questions grounded in live cross-HUB SQL data with source citations, or create human-approval-gated draft actions routed to the Approval Center.
11. **P2.10 · AI Governance (`p2_governance`):** Inspect all 9 P2 models, run data-quality/drift audits, promote/rollback model versions (`Admin` roles), and execute the `P2-T01`–`P2-T10` live verification suite.
