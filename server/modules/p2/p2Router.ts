import express from 'express';
import { getActorFromRequest, requirePermission } from '../../core/security/rbac.ts';
import {
  createCampaignExperiment,
  decideCustomerNbaRecommendation,
  decidePricingRecommendation,
  generatePricingRecommendations,
  getP2Customer360Timeline,
  getP2CustomerIntelligenceOverview,
  getP2PricingIntelligenceOverview,
  runCustomerChurnAndClvScoring,
  simulateP2PricingScenario,
} from './p2CustomerPricingService.ts';
import {
  addLocationCompetitor,
  decideLocationApproval,
  getP2FraudRiskOverview,
  getP2LocationIntelligenceOverview,
  runP2CrossDomainAnomalyScan,
  transitionP2FraudCase,
  updateLocationScoreWeights,
} from './p2LocationFraudService.ts';
import {
  createMarketPriceObservation,
  decideP2ScenarioApproval,
  getP2MaintenanceIntelligenceOverview,
  getP2MarketIntelligenceOverview,
  getP2SimulationOverview,
  getP2SustainabilityOverview,
  recordEquipmentReading,
  recordSustainabilityLog,
  runConstrainedOptimization,
  runPredictiveMaintenanceScoring,
  simulateP2Scenario,
  spawnWorkOrderFromPrediction,
} from './p2OpsEsgMarketSimService.ts';
import {
  askP2EnterpriseCopilot,
  createCopilotDraftAction,
  getP2CommandCenterOverview,
  getP2CopilotOverview,
  getP2GovernanceOverview,
  reviewP2DriftAlert,
  runP2GovernanceAudit,
  transitionP2ModelVersion,
} from './p2CopilotGovernanceService.ts';
import { getP2ControlCenterDashboard, runP2MandatoryAcceptanceSuite } from './p2HealthAndTests.ts';

function parseOutletId(val: unknown): number | null {
  if (val === undefined || val === null || val === '' || val === 'ALL') return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function createP2Router(): express.Router {
  const router = express.Router();

  // =========================================================================
  // M00 · P2 Unified Enterprise Intelligence Command Center
  // =========================================================================
  router.get('/command/overview', requirePermission('p2_command', 'read'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const outletId = parseOutletId(req.query.outletId);
      res.json(getP2CommandCenterOverview({ outletId, actorName, actorRole }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load P2 command center' });
    }
  });

  // =========================================================================
  // M01 · Customer Churn Prediction & CLV Intelligence
  // =========================================================================
  router.get('/customer/overview', requirePermission('p2_customer', 'read'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const outletId = parseOutletId(req.query.outletId);
      const unmaskPii = req.query.unmask === 'true';
      res.json(getP2CustomerIntelligenceOverview({ outletId, actorName, actorRole, unmaskPii }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load customer intelligence' });
    }
  });

  router.post('/customer/score', requirePermission('p2_customer', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(runCustomerChurnAndClvScoring(actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to score churn & CLV' });
    }
  });

  router.get('/customer/:id/360', requirePermission('p2_customer', 'read'), (req, res) => {
    try {
      const { actorRole } = getActorFromRequest(req);
      const unmask = req.query.unmask === 'true';
      res.json(getP2Customer360Timeline(Number(req.params.id), actorRole, unmask));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load Customer 360' });
    }
  });

  router.post('/customer/nba/:id/decide', requirePermission('p2_customer', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const decision = (req.body?.decision || 'APPROVED') as 'APPROVED' | 'REJECTED' | 'DISPATCHED';
      res.json(decideCustomerNbaRecommendation(Number(req.params.id), decision, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide retention NBA' });
    }
  });

  router.post('/customer/experiments', requirePermission('p2_customer', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createCampaignExperiment(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record campaign experiment' });
    }
  });

  // =========================================================================
  // M02 · Dynamic Pricing & Revenue Optimization Intelligence
  // =========================================================================
  router.get('/pricing/overview', requirePermission('p2_pricing', 'read'), (req, res) => {
    try {
      const outletId = parseOutletId(req.query.outletId);
      res.json(getP2PricingIntelligenceOverview({ outletId }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load pricing intelligence' });
    }
  });

  router.post('/pricing/simulate', requirePermission('p2_pricing', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(simulateP2PricingScenario(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to simulate pricing scenario' });
    }
  });

  router.post('/pricing/recommendations/generate', requirePermission('p2_pricing', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(generatePricingRecommendations(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to generate pricing recommendations' });
    }
  });

  router.post('/pricing/recommendations/:id/decide', requirePermission('p2_pricing', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(decidePricingRecommendation(Number(req.params.id), req.body || { decision: 'APPROVED' }, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide pricing recommendation' });
    }
  });

  // =========================================================================
  // M03 · Outlet Location & Expansion Intelligence
  // =========================================================================
  router.get('/location/overview', requirePermission('p2_location', 'read'), (req, res) => {
    try {
      const radiusKm = req.query.radiusKm ? Number(req.query.radiusKm) : 3.0;
      res.json(getP2LocationIntelligenceOverview(radiusKm));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load location intelligence' });
    }
  });

  router.put('/location/weights', requirePermission('p2_location', 'update'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(updateLocationScoreWeights(req.body?.weights || [], actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update score weights' });
    }
  });

  router.post('/location/competitors', requirePermission('p2_location', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(addLocationCompetitor(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to register competitor location' });
    }
  });

  router.post('/location/sites/:id/decide', requirePermission('p2_location', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const { target_status, reason } = req.body || {};
      res.json(decideLocationApproval(Number(req.params.id), target_status || 'MANAGEMENT_APPROVED', reason || 'P2 Location decision', actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide expansion approval' });
    }
  });

  // =========================================================================
  // M04 · Advanced Fraud, Anomaly & Risk Intelligence
  // =========================================================================
  router.get('/fraud/overview', requirePermission('p2_fraud', 'read'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const outletId = parseOutletId(req.query.outletId);
      res.json(getP2FraudRiskOverview({ outletId, actorName, actorRole }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load fraud intelligence' });
    }
  });

  router.post('/fraud/scan', requirePermission('p2_fraud', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const outletId = parseOutletId(req.body?.outlet_id ?? req.query.outletId);
      res.json(runP2CrossDomainAnomalyScan(actorName, actorRole, outletId));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to run cross-domain anomaly scan' });
    }
  });

  router.patch('/fraud/cases/:id/transition', requirePermission('p2_fraud', 'update'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(transitionP2FraudCase(Number(req.params.id), req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to transition fraud case' });
    }
  });

  // =========================================================================
  // M05 · Predictive Maintenance & Equipment Intelligence
  // =========================================================================
  router.get('/maintenance/overview', requirePermission('p2_maintenance', 'read'), (req, res) => {
    try {
      const outletId = parseOutletId(req.query.outletId);
      res.json(getP2MaintenanceIntelligenceOverview(outletId));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load predictive maintenance' });
    }
  });

  router.post('/maintenance/readings', requirePermission('p2_maintenance', 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      res.status(201).json(recordEquipmentReading(req.body || {}, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record equipment reading' });
    }
  });

  router.post('/maintenance/score', requirePermission('p2_maintenance', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const outletId = parseOutletId(req.body?.outlet_id ?? req.query.outletId);
      res.json(runPredictiveMaintenanceScoring(actorName, actorRole, outletId));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to score equipment failure risk' });
    }
  });

  router.post('/maintenance/predictions/:id/work-order', requirePermission('p2_maintenance', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(spawnWorkOrderFromPrediction(Number(req.params.id), actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create work order' });
    }
  });

  // =========================================================================
  // M06 · Sustainability, ESG & Waste Analytics
  // =========================================================================
  router.get('/sustainability/overview', requirePermission('p2_sustainability', 'read'), (req, res) => {
    try {
      const outletId = parseOutletId(req.query.outletId);
      res.json(getP2SustainabilityOverview(outletId));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load sustainability analytics' });
    }
  });

  router.post('/sustainability/logs', requirePermission('p2_sustainability', 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      res.status(201).json(recordSustainabilityLog(req.body || {}, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to log resource utilization' });
    }
  });

  // =========================================================================
  // M07 · Competitive & Market Intelligence
  // =========================================================================
  router.get('/market/overview', requirePermission('p2_market', 'read'), (req, res) => {
    try {
      const staleDays = req.query.staleDays ? Number(req.query.staleDays) : 30;
      res.json(getP2MarketIntelligenceOverview(staleDays));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load market intelligence' });
    }
  });

  router.post('/market/observations', requirePermission('p2_market', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createMarketPriceObservation(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save competitor price observation' });
    }
  });

  // =========================================================================
  // M08 · AI Scenario Simulation & Business Optimization
  // =========================================================================
  router.get('/simulation/overview', requirePermission('p2_simulation', 'read'), (_req, res) => {
    try {
      res.json(getP2SimulationOverview());
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load simulation overview' });
    }
  });

  router.post('/simulation/run', requirePermission('p2_simulation', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(simulateP2Scenario(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to execute scenario simulation' });
    }
  });

  router.post('/simulation/optimize', requirePermission('p2_simulation', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(runConstrainedOptimization(req.body || { objective: 'MAX_CM' }, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to run constrained optimization' });
    }
  });

  router.post('/simulation/scenarios/:id/decide', requirePermission('p2_simulation', 'approve'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const status = (req.body?.status || 'APPROVED') as 'APPROVED' | 'REJECTED';
      res.json(decideP2ScenarioApproval(Number(req.params.id), status, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide simulation scenario' });
    }
  });

  // =========================================================================
  // M09 · AI Operations Copilot & Enterprise Decision Assistant
  // =========================================================================
  router.get('/copilot/overview', requirePermission('p2_copilot', 'read'), (_req, res) => {
    try {
      res.json(getP2CopilotOverview());
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load copilot overview' });
    }
  });

  router.post('/copilot/ask', requirePermission('p2_copilot', 'create'), async (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      const result = await askP2EnterpriseCopilot({
        question: String(req.body?.question || ''),
        outletId: parseOutletId(req.body?.outletId),
        conversationId: req.body?.conversationId ? Number(req.body.conversationId) : null,
        actorName,
        actorRole,
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Copilot query failed';
      const isForbidden = /(forbidden|blocked|not authorized|rate limit)/i.test(msg);
      res.status(isForbidden ? 403 : 400).json({ error: msg });
    }
  });

  router.post('/copilot/draft-action', requirePermission('p2_copilot', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.status(201).json(createCopilotDraftAction(req.body || {}, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create copilot draft action' });
    }
  });

  // =========================================================================
  // M10 · Enterprise Intelligence Governance & P2 Control Center
  // =========================================================================
  router.get('/governance/overview', requirePermission('p2_governance', 'read'), (_req, res) => {
    try {
      res.json(getP2GovernanceOverview());
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load governance overview' });
    }
  });

  router.post('/governance/audit', requirePermission('p2_governance', 'create'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(runP2GovernanceAudit(actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to execute governance audit' });
    }
  });

  router.post('/governance/models/:code/transition', requirePermission('p2_governance', 'admin'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(transitionP2ModelVersion(req.params.code, req.body || { action: 'PROMOTE_VERSION' }, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to transition model version' });
    }
  });

  router.post('/governance/drift-alerts/:id/review', requirePermission('p2_governance', 'update'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      const status = (req.body?.status || 'REVIEWED') as 'REVIEWED' | 'RETRAIN_APPROVED' | 'DISMISSED';
      res.json(reviewP2DriftAlert(Number(req.params.id), status, actorName));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to review drift alert' });
    }
  });

  router.get('/control/overview', requirePermission('p2_governance', 'read'), (_req, res) => {
    try {
      res.json(getP2ControlCenterDashboard());
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to load P2 control center' });
    }
  });

  router.post('/control/run-tests', requirePermission('p2_governance', 'create'), async (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      res.json(await runP2MandatoryAcceptanceSuite(actorName));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to run P2 acceptance test suite' });
    }
  });

  return router;
}
