import express from 'express';
import { db } from '../../db.ts';
import { getActorFromRequest, requirePermission } from '../../core/security/rbac.ts';
import { INDUSTRY_SIM_MODULE_ID } from './industrySchema.ts';
import {
  listIndustryTemplates,
  getIndustryTemplateById,
  validateIndustryTemplate,
  saveCustomIndustryTemplate,
  type IndustryTemplateDefinition,
} from './industryTemplates.ts';
import {
  estimateSimulationImpact,
  startUniversalSimulation,
  getUniversalJobStatus,
  controlUniversalJob,
  listUniversalBatches,
  deleteUniversalSyntheticBatch,
  resetAllUniversalSyntheticData,
  type UniversalSimConfig,
} from './universalSimEngine.ts';
import {
  getLiveModuleCoverageMatrix,
  validateUniversalBatch,
  exploreSyntheticDataset,
  compareSyntheticBatches,
  exportUniversalBatch,
  EXPLORABLE_TABLES,
} from './industryValidationService.ts';
import { runIndustrySimTestSuite } from './industryTestSuite.ts';

export function createIndustrySimRouter() {
  const router = express.Router();

  // 1. Templates
  router.get('/templates', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    res.json({ templates: listIndustryTemplates(category) });
  });

  router.get('/templates/:templateId', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    try {
      res.json({ template: getIndustryTemplateById(req.params.templateId) });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Template not found' });
    }
  });

  router.post('/templates/validate', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    const validation = validateIndustryTemplate(req.body || {});
    res.json(validation);
  });

  router.post('/templates', requirePermission(INDUSTRY_SIM_MODULE_ID, 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      const saved = saveCustomIndustryTemplate(req.body as IndustryTemplateDefinition, actorName);
      res.status(201).json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save custom template' });
    }
  });

  // 2. Impact Estimator
  router.post('/estimate', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    try {
      res.json(estimateSimulationImpact(req.body as UniversalSimConfig));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to estimate simulation impact' });
    }
  });

  // 3. Simulation Execution & Monitor
  router.post('/simulate', requirePermission(INDUSTRY_SIM_MODULE_ID, 'create'), (req, res) => {
    try {
      const { actorName } = getActorFromRequest(req);
      const job = startUniversalSimulation(req.body as UniversalSimConfig, actorName);
      res.status(202).json({ job });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to start simulation' });
    }
  });

  router.get('/jobs/:batchId', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    const job = getUniversalJobStatus(req.params.batchId);
    if (!job) return res.status(404).json({ error: 'Simulation job not found' });
    res.json({ job });
  });

  router.post('/jobs/:batchId/:action', requirePermission(INDUSTRY_SIM_MODULE_ID, 'update'), (req, res) => {
    try {
      const action = req.params.action as 'pause' | 'resume' | 'cancel';
      if (!['pause', 'resume', 'cancel'].includes(action)) {
        return res.status(400).json({ error: 'Invalid job control action' });
      }
      const job = controlUniversalJob(req.params.batchId, action);
      res.json({ job });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Job control failed' });
    }
  });

  // 4. Batches, Coverage & Validation
  router.get('/batches', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (_req, res) => {
    res.json({ batches: listUniversalBatches() });
  });

  router.get('/coverage', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    const batchId = typeof req.query.batchId === 'string' && req.query.batchId.trim() ? req.query.batchId.trim() : undefined;
    res.json(getLiveModuleCoverageMatrix(batchId));
  });

  router.get('/batches/:batchId/validate', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    try {
      res.json(validateUniversalBatch(req.params.batchId));
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Validation failed' });
    }
  });

  // 5. Explorer & Version Comparison
  router.get('/explorer', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    try {
      const result = exploreSyntheticDataset({
        tableName: String(req.query.tableName || 'pos_transactions'),
        batchId: req.query.batchId ? String(req.query.batchId) : undefined,
        outletId: req.query.outletId ? Number(req.query.outletId) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        syntheticOnly: req.query.syntheticOnly !== 'false',
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 25,
      });
      res.json({
        ...result,
        availableTables: Object.entries(EXPLORABLE_TABLES).map(([key, v]) => ({ key, label: v.label })),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Explorer query failed' });
    }
  });

  router.get('/compare', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    try {
      const batchA = String(req.query.batchA || '');
      const batchB = String(req.query.batchB || '');
      if (!batchA || !batchB) return res.status(400).json({ error: 'batchA and batchB query params are required' });
      res.json(compareSyntheticBatches(batchA, batchB));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Comparison failed' });
    }
  });

  // 6. Export
  router.post('/export', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (req, res) => {
    try {
      const result = exportUniversalBatch(req.body);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Export failed' });
    }
  });

  // 7. Safe Synthetic-Only Cleanup & Reset
  router.delete('/batches/:batchId', requirePermission(INDUSTRY_SIM_MODULE_ID, 'admin'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(deleteUniversalSyntheticBatch(req.params.batchId, actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Batch delete failed' });
    }
  });

  router.post('/reset-synthetic', requirePermission(INDUSTRY_SIM_MODULE_ID, 'admin'), (req, res) => {
    try {
      const { actorName, actorRole } = getActorFromRequest(req);
      res.json(resetAllUniversalSyntheticData(actorName, actorRole));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Synthetic reset failed' });
    }
  });

  // 8. Automated Tests (TEST 01 - TEST 20)
  router.post('/run-tests', requirePermission(INDUSTRY_SIM_MODULE_ID, 'create'), (req, res) => {
    try {
      const skip50k = req.body?.skip50kBenchmark === true;
      res.json(runIndustrySimTestSuite({ skip50kBenchmark: skip50k }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Automated test suite failed' });
    }
  });

  router.get('/test-runs', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (_req, res) => {
    const runs = db
      .prepare(`SELECT * FROM synthetic_test_runs WHERE suite_name = 'INDUSTRY_SIM_20' ORDER BY id DESC LIMIT 10`)
      .all()
      .map((r: any) => ({ ...r, cases: JSON.parse(r.details_json || '[]') }));
    res.json({ runs });
  });

  // 9. Custom Shocks Registry
  router.get('/shocks', requirePermission(INDUSTRY_SIM_MODULE_ID, 'read'), (_req, res) => {
    const shocks = db.prepare(`SELECT * FROM synthetic_custom_shocks ORDER BY id DESC`).all();
    res.json({ shocks });
  });

  return router;
}
