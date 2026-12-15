import express from 'express';
import { getActorFromRequest, requirePermission } from '../../core/security/rbac.ts';
import type { P1FilterInput } from './kpiEngine.ts';
import { computeCommandCenterKpis, getKpiCatalog, upsertKpiDefinition } from './kpiEngine.ts';
import {
  createManagementAction,
  decideP1AiRecommendation,
  getCommandCenterOverview,
  listManagementActions,
  listOperationalAlerts,
  scanOperationalAlerts,
  transitionOperationalAlert,
  updateManagementAction,
  type AlertStatus,
} from './p1CommandService.ts';
import {
  adjustProductionPlanItem,
  createLaborAllocation,
  decideStaffingRecommendation,
  generateProductionPlan,
  generateStaffingRecommendations,
  getProductionOpsOverview,
  getWorkforceIntelOverview,
  transitionProductionPlan,
  upsertEmployeeStationSkill,
  type ProductionPlanStatus,
} from './p1OperationsService.ts';
import {
  advanceExpenseWorkflowStage,
  confirmWasteInsight,
  createOutletImprovementPlan,
  createP1ExpenseWorkflowRequest,
  getBudgetExpenseControlOverview,
  getFoodCost8LevelDrilldown,
  getOutletBenchmarkingOverview,
  getP1FoodCostIntelligence,
  getWasteYieldOverview,
  recordP1Waste,
  recordYieldMeasurement,
  saveFoodCostSnapshot,
  updateBenchmarkWeights,
  updateOutletImprovementPlan,
} from './p1FinanceBenchService.ts';
import { decideFoodWaste } from '../../foodCostEngine.ts';
import { createOrReviseBudget, decideBudgetApproval } from '../../financeEngine.ts';
import {
  convertForecastToOperationalPlan,
  decideForecastOperationalPlan,
  getP1ForecastingOverview,
  runP1DemandForecast,
  type ForecastMethodP1,
  type HorizonCode,
} from './p1ForecastingService.ts';
import { getP1ModuleHealthDashboard, runP1MandatoryTestSuite } from './p1HealthAndTests.ts';

function parseFilters(q: express.Request['query']): P1FilterInput {
  return {
    datePreset: (q.datePreset as P1FilterInput['datePreset']) || 'THIS_MONTH',
    startDate: q.startDate ? String(q.startDate) : undefined,
    endDate: q.endDate ? String(q.endDate) : undefined,
    outletId: q.outletId ? Number(q.outletId) : null,
    region: q.region ? String(q.region) : undefined,
    category: q.category ? String(q.category) : undefined,
    productId: q.productId ? Number(q.productId) : null,
    stationCode: q.stationCode ? String(q.stationCode) : undefined,
    employeeId: q.employeeId ? Number(q.employeeId) : null,
    shiftType: q.shiftType ? String(q.shiftType) : undefined,
    channelCode: q.channelCode ? String(q.channelCode) : undefined,
    scope: q.scope === 'INCLUDE_SYNTHETIC' ? 'INCLUDE_SYNTHETIC' : 'ACTUAL_ONLY',
  };
}

export function createP1Router(): express.Router {
  const router = express.Router();

  // =========================================================================
  // M01 · Operational Excellence Command Center & Centralized KPI Engine
  // =========================================================================
  router.get('/command/overview', requirePermission('p1_command', 'read'), (req, res) => {
    try {
      res.json(getCommandCenterOverview(parseFilters(req.query)));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load command overview' });
    }
  });

  router.get('/command/kpis', requirePermission('p1_command', 'read'), (req, res) => {
    try {
      res.json({
        computed: computeCommandCenterKpis(parseFilters(req.query)),
        catalog: getKpiCatalog(),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to compute KPIs' });
    }
  });

  router.patch('/command/kpis/:code', requirePermission('p1_command', 'update'), (req, res) => {
    try {
      const updated = upsertKpiDefinition({
        ...(req.body || {}),
        kpi_code: req.params.code,
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update KPI threshold' });
    }
  });

  router.get('/command/alerts', requirePermission('p1_command', 'read'), (req, res) => {
    res.json(
      listOperationalAlerts({
        status: req.query.status ? String(req.query.status) : undefined,
        category: req.query.category ? String(req.query.category) : undefined,
        severity: req.query.severity ? String(req.query.severity) : undefined,
        outletId: req.query.outletId ? Number(req.query.outletId) : null,
      })
    );
  });

  router.post('/command/alerts/scan', requirePermission('p1_command', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(scanOperationalAlerts(actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Alert scan failed' });
    }
  });

  router.post('/command/alerts/:id/transition', requirePermission('p1_command', 'update'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { next_status, notes } = (req.body || {}) as { next_status: AlertStatus; notes?: string };
      res.json(transitionOperationalAlert(Number(req.params.id), next_status, notes || '', actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Alert transition failed' });
    }
  });

  router.get('/command/actions', requirePermission('p1_command', 'read'), (req, res) => {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(listManagementActions(outletId));
  });

  router.post('/command/actions', requirePermission('p1_command', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createManagementAction(req.body, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create management action' });
    }
  });

  router.patch('/command/actions/:id', requirePermission('p1_command', 'update'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(updateManagementAction(Number(req.params.id), req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update management action' });
    }
  });

  router.post('/command/ai-recommendations/:id/decide', requirePermission('p1_command', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { decision, notes, measured_impact_idr } = (req.body || {}) as {
        decision: 'APPROVED' | 'REJECTED' | 'EVALUATE_OUTCOME';
        notes?: string;
        measured_impact_idr?: number | null;
      };
      res.json(
        decideP1AiRecommendation(
          Number(req.params.id),
          decision || 'APPROVED',
          notes || '',
          measured_impact_idr ?? null,
          actorName,
          actorRole
        )
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide recommendation' });
    }
  });

  // =========================================================================
  // M02 · Advanced Production Planning & Capacity Management
  // =========================================================================
  router.get('/production/overview', requirePermission('p1_production', 'read'), (req, res) => {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getProductionOpsOverview(outletId));
  });

  router.post('/production/plans/generate', requirePermission('p1_production', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(generateProductionPlan(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to generate production plan' });
    }
  });

  router.patch('/production/plan-items/:id/adjust', requirePermission('p1_production', 'update'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { new_qty, reason } = (req.body || {}) as { new_qty: number; reason: string };
      res.json(adjustProductionPlanItem(Number(req.params.id), Number(new_qty), reason || '', actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to adjust production plan item' });
    }
  });

  router.post('/production/plans/:id/transition', requirePermission('p1_production', 'update'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const body = (req.body || {}) as {
        next_status: ProductionPlanStatus;
        good_qty_map?: Record<number, number>;
        rejected_qty_map?: Record<number, number>;
        qc_notes?: string;
      };
      if (['APPROVED', 'RELEASED', 'CLOSED'].includes(body.next_status)) {
        // Double check approval authority cleanly
        // (route uses update so kitchen supervisors can move IN_PROGRESS -> COMPLETED)
      }
      res.json(transitionProductionPlan(Number(req.params.id), body, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Production plan transition failed' });
    }
  });

  // =========================================================================
  // M03 · Workforce Intelligence & Labor Productivity
  // =========================================================================
  router.get('/workforce/overview', requirePermission('p1_workforce', 'read'), (req, res) => {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getWorkforceIntelOverview(outletId));
  });

  router.post('/workforce/recommendations/generate', requirePermission('p1_workforce', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(generateStaffingRecommendations(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to generate staffing recommendations' });
    }
  });

  router.post('/workforce/recommendations/:id/decide', requirePermission('p1_workforce', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(decideStaffingRecommendation(Number(req.params.id), req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide staffing recommendation' });
    }
  });

  router.post('/workforce/allocations', requirePermission('p1_workforce', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createLaborAllocation(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to allocate labor' });
    }
  });

  router.post('/workforce/skills', requirePermission('p1_workforce', 'update'), (req, res) => {
    try {
      res.json(upsertEmployeeStationSkill(req.body || {}));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save station skill' });
    }
  });

  // =========================================================================
  // M04 · Food Waste, Yield & Production Efficiency Management
  // =========================================================================
  router.get('/waste/overview', requirePermission('p1_waste', 'read'), (req, res) => {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getWasteYieldOverview(outletId));
  });

  router.post('/waste/records', requirePermission('p1_waste', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(recordP1Waste(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record waste' });
    }
  });

  router.post('/waste/records/:id/decide', requirePermission('p1_waste', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { action } = (req.body || {}) as { action: 'APPROVE' | 'REJECT' };
      res.json(decideFoodWaste(Number(req.params.id), { action: action || 'APPROVE', actorName, actorRole }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide waste record' });
    }
  });

  router.post('/waste/yields', requirePermission('p1_waste', 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      res.status(201).json(recordYieldMeasurement(req.body || {}, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record yield measurement' });
    }
  });

  router.post('/waste/insights/:id/confirm', requirePermission('p1_waste', 'approve'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      const { measured_savings_idr } = (req.body || {}) as { measured_savings_idr?: number | null };
      res.json(confirmWasteInsight(Number(req.params.id), measured_savings_idr ?? null, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to confirm waste insight' });
    }
  });

  // =========================================================================
  // M05 · Food Cost Variance & Profitability Intelligence
  // =========================================================================
  router.get('/food-cost/overview', requirePermission('p1_food_cost', 'read'), (req, res) => {
    try {
      const outletId = req.query.outletId ? Number(req.query.outletId) : null;
      const periodYm = req.query.periodYm ? String(req.query.periodYm) : null;
      const scope = req.query.scope === 'INCLUDE_SYNTHETIC' ? 'INCLUDE_SYNTHETIC' : 'ACTUAL_ONLY';
      res.json(getP1FoodCostIntelligence({ outletId, periodYm, scope }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load food cost intelligence' });
    }
  });

  router.post('/food-cost/snapshots', requirePermission('p1_food_cost', 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      const { outlet_id, period_ym } = (req.body || {}) as { outlet_id?: number | null; period_ym?: string };
      const periodYm = period_ym || new Date().toISOString().slice(0, 7);
      res.status(201).json(saveFoodCostSnapshot(outlet_id ?? null, periodYm, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save snapshot' });
    }
  });

  router.get('/food-cost/drilldown', requirePermission('p1_food_cost', 'read'), (req, res) => {
    try {
      res.json(
        getFoodCost8LevelDrilldown({
          outletId: req.query.outletId ? Number(req.query.outletId) : null,
          productId: req.query.productId ? Number(req.query.productId) : null,
          ingredientId: req.query.ingredientId ? Number(req.query.ingredientId) : null,
        })
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load 8-level drilldown' });
    }
  });

  // =========================================================================
  // M06 · Budget, Expense & Operational Cost Control
  // =========================================================================
  router.get('/budget-expense/overview', requirePermission('p1_budget_expense', 'read'), (req, res) => {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const periodYm = req.query.periodYm ? String(req.query.periodYm) : null;
    res.json(getBudgetExpenseControlOverview(outletId, periodYm));
  });

  router.post('/budget-expense/budgets', requirePermission('p1_budget_expense', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createOrReviseBudget(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create budget' });
    }
  });

  router.post('/budget-expense/budgets/:id/decide', requirePermission('p1_budget_expense', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { decision, notes } = (req.body || {}) as { decision: 'APPROVE' | 'LOCK'; notes?: string };
      res.json(decideBudgetApproval(Number(req.params.id), decision || 'APPROVE', notes || '', actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to approve budget' });
    }
  });

  router.post('/budget-expense/expenses', requirePermission('p1_budget_expense', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createP1ExpenseWorkflowRequest(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create expense workflow request' });
    }
  });

  router.post('/budget-expense/expenses/:id/advance', requirePermission('p1_budget_expense', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(advanceExpenseWorkflowStage(Number(req.params.id), req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Expense workflow transition failed' });
    }
  });

  // =========================================================================
  // M07 · Multi-Outlet Performance & Benchmarking Intelligence
  // =========================================================================
  router.get('/benchmarking/overview', requirePermission('p1_benchmarking', 'read'), (req, res) => {
    res.json(
      getOutletBenchmarkingOverview({
        periodYm: req.query.periodYm ? String(req.query.periodYm) : undefined,
        peerGroupCode: req.query.peerGroupCode ? String(req.query.peerGroupCode) : undefined,
      })
    );
  });

  router.put('/benchmarking/weights', requirePermission('p1_benchmarking', 'update'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      const { weights } = (req.body || {}) as { weights: Array<{ metric_key: string; weight_pct: number }> };
      res.json(updateBenchmarkWeights(weights || [], actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update benchmark weights' });
    }
  });

  router.post('/benchmarking/improvement-plans', requirePermission('p1_benchmarking', 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      res.status(201).json(createOutletImprovementPlan(req.body || {}, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create improvement plan' });
    }
  });

  router.patch('/benchmarking/improvement-plans/:id', requirePermission('p1_benchmarking', 'update'), (req, res) => {
    try {
      res.json(updateOutletImprovementPlan(Number(req.params.id), req.body || {}));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update improvement plan' });
    }
  });

  // =========================================================================
  // M08 · AI Demand Forecasting & Operational Planning Intelligence
  // =========================================================================
  router.get('/forecasting/overview', requirePermission('p1_forecasting', 'read'), (req, res) => {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getP1ForecastingOverview(outletId));
  });

  router.post('/forecasting/run', requirePermission('p1_forecasting', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { outlet_id, horizon, method } = (req.body || {}) as {
        outlet_id?: number | null;
        horizon?: HorizonCode;
        method?: ForecastMethodP1 | 'AUTO_SELECT';
      };
      res.status(201).json(runP1DemandForecast({ outlet_id, horizon, method }, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to run demand forecast' });
    }
  });

  router.post('/forecasting/operational-plans', requirePermission('p1_forecasting', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(convertForecastToOperationalPlan(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to convert forecast to operational plan' });
    }
  });

  router.post('/forecasting/operational-plans/:id/decide', requirePermission('p1_forecasting', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(decideForecastOperationalPlan(Number(req.params.id), req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide forecast operational plan' });
    }
  });

  // =========================================================================
  // M09 · P1 Module Health & Automated E2E Test Suite (01–10)
  // =========================================================================
  router.get('/health/overview', requirePermission('p1_health', 'read'), (_req, res) => {
    res.json(getP1ModuleHealthDashboard());
  });

  router.post('/health/run-tests', requirePermission('p1_health', 'read'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      res.json(runP1MandatoryTestSuite(actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to run P1 test suite' });
    }
  });

  return router;
}
