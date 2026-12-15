# FEEF P2 Module Inventory & Reusable Asset Map

## 1. Reusable Shared Services
- `server/db.ts` — Authoritative SQLite connection (`ibofip_qsr.db`, WAL + FK)
- `server/core/security/rbac.ts` — `requirePermission`, `getActorFromRequest`, `checkModulePermission`, `isRoleAuthorizedByList`
- `server/core/events/platformRealtime.ts` — `emitPlatformEvent` WebSocket & notification dispatcher
- `server/modules/health/moduleHealthEngine.ts` — Unified lifecycle monitoring (`NOT IMPLEMENTED -> VERIFIED`), extended for `HUB_P2`
- `src/components/ui/*` — `PageHeader`, `StatCard`, `SectionCard`, `DataTable`, `EChartBox`, `FeedbackBanner`, `StatusIndicator`, `EmptyState`

## 2. P2 Enterprise Intelligence Modules (`HUB_P2`)
| Nav ID | Module Code | Title | Primary Reuse Sources |
| --- | --- | --- | --- |
| `p2_command` | `P2.0` | P2 Intelligence Command Center | `kpiEngine`, `crmEngine`, `menuEngineeringEngine`, `fraudEngine`, `expansionEngine`, `maintenanceEngine`, `biEngine` |
| `p2_customer` | `P2.1` | Churn Prediction & CLV Intelligence | `crmEngine`, `customers`, `customer_segments`, `sales_orders`, `pos_transactions`, `marketing_events` |
| `p2_pricing` | `P2.2` | Dynamic Pricing & Revenue Optimization | `menuEngineeringEngine`, `recipeBomEngine`, `products`, `product_price_history`, `menu_price_simulations` |
| `p2_location` | `P2.3` | Outlet Location & Expansion Intelligence | `expansionEngine`, `expansion_proposed_outlets`, `expansion_cannibalization_assumptions`, `outlets` |
| `p2_fraud` | `P2.4` | Advanced Fraud, Anomaly & Risk | `fraudEngine`, `fraud_alerts`, `fraud_investigation_cases`, `stock_adjustments`, `purchase_orders`, `journal_entries` |
| `p2_maintenance` | `P2.5` | Predictive Maintenance & Equipment | `maintenanceEngine`, `maintenance_equipment`, `maintenance_work_orders`, `maintenance_downtime_logs` |
| `p2_sustainability` | `P2.6` | Sustainability, ESG & Waste Analytics | `foodCostEngine`, `p1FinanceBenchService`, `waste_records`, `p1_yield_measurements` |
| `p2_market` | `P2.7` | Competitive & Market Intelligence | `products`, `benchmarks`, `outlets`, `p2_market_*` |
| `p2_simulation` | `P2.8` | AI Scenario Simulation & Optimization | `calculationEngine`, `p1OperationsService`, `business_assumptions`, `financial_budgets` |
| `p2_copilot` | `P2.9` | AI Operations Copilot & Assistant | `biEngine` (`detectPromptInjection`, `@google/genai`), cross-HUB semantic aggregators, `ai_conversations`, `ai_query_logs` |
| `p2_governance` | `P2.10` | AI Governance & Model Monitoring | `forecast_models`, `model_evaluations`, `data_quality_checks`, `p2_ai_model_registry`, `p2_ai_drift_alerts` |
