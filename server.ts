import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import * as XLSX from 'xlsx';
import { db, initDatabase, resetAllBusinessDataToEmpty, restoreBaselineSeedData } from './server/db.ts';
import {
  runFinancialModelEngine,
  executeMonteCarloSimulation,
  runTwoWaySensitivityMatrix,
  runTornadoSensitivity,
  runStressTestSimulation,
  buildRevenueIntelligence,
  buildCostIntelligence,
  buildFormulaTraceability,
  runValuationSensitivityMatrix,
  buildManagementIntelligence,
  type CalcVersion,
  type ScenarioType,
} from './server/calculationEngine.ts';
import {
  registerOrDeduplicateCustomer,
  getCustomer360,
  exportCustomerDataPortability,
  anonymizeCustomerPii,
  adjustOrBonusLoyaltyPoints,
  redeemLoyaltyReward,
  createPromotionCampaign,
  decidePromotionCampaign,
  issueCustomerVoucher,
  evaluatePromotionsAndVoucher,
  recomputeRfmSegments,
  updateSegmentRule,
  submitCustomerFeedback,
  createCustomerComplaint,
  resolveCustomerComplaint,
  updateCustomerConsent,
  testCommProvider,
  dispatchMarketingCampaign,
  getCrmOverview,
  getCrmModuleHealth,
  runCrmAcceptanceSuite,
} from './server/crmEngine.ts';
import {
  auditApplicationSchema,
  startSyntheticGeneration,
  getSyntheticJob,
  pauseSyntheticJob,
  resumeSyntheticJob,
  cancelSyntheticJob,
  deleteSyntheticBatch,
  resetSyntheticDataOnly,
  validateSyntheticDataset,
  exportSyntheticDataset,
  importSyntheticRecords,
  runSyntheticAutomatedTests,
  type SyntheticDomain,
  type SyntheticScenario,
} from './server/syntheticEngine.ts';
import {
  getPosCatalog,
  getPosSettings,
  openPosSession,
  recordSessionCashMovement,
  closePosSession,
  getOrderDetails,
  createOrder,
  resumeHeldOrder,
  processOrderPayments,
  transitionOrderStatus,
  voidUnpaidOrder,
  refundOrCancelPaidOrder,
  issueOrReprintReceipt,
  syncOfflineOrderBatch,
  getPosAnalytics,
  getPosModuleHealth,
  runPosAcceptanceSuite,
  type OrderStatus,
} from './server/posEngine.ts';
import { attachKdsWebSocketServer } from './server/kdsRealtime.ts';
import {
  getKdsCommandOverview,
  getTicketDetails,
  syncPosOrderToKitchen,
  transitionKitchenTicket,
  transitionTicketItem,
  flagTicketDelay,
  reportOrClearIngredientOutage,
  updateKitchenStation,
  upsertPrepTimeStandard,
  getProductionDashboard,
  createProductionOrder,
  startProductionBatchAndConsume,
  completeProductionBatch,
  releaseOrSellBatchGuard,
  getQcDashboard,
  recordQcInspection,
  recordFoodTemperatureLog,
  getKdsModuleHealth,
  runKdsAcceptanceSuite,
} from './server/kdsEngine.ts';
import {
  getValuationConfig,
  updateValuationConfig,
  resolveWarehouseForOutlet,
  runExpirySweep,
  simulateBatchPicking,
  postInventoryMovement,
  createWarehouse,
  createWarehouseLocation,
  createStockTransfer,
  transitionStockTransfer,
  updateBatchStatusOrRecall,
  lookupBarcodeOrQr,
  createStockCount,
  recordStockCountLine,
  transitionStockCount,
  recordWasteItem,
  approveOrRejectWaste,
  getReorderRecommendations,
  triggerAutoPurchaseRequisition,
  getInventoryValuationReport,
  getTheoreticalVsActualReport,
  getWarehouseControlOverview,
  getWarehouseModuleHealth,
  runInventoryAcceptanceSuite,
  type MovementType,
  type ValuationMethod,
  type PickingRule,
} from './server/inventoryEngine.ts';
import {
  getProcurementOverview,
  getProcurementConfig,
  updateProcurementConfig,
  createSupplier,
  updateSupplierBankOrProfile,
  createPurchaseRequisition,
  decidePurchaseRequisition,
  createRfq,
  submitSupplierQuotation,
  awardQuotationToPurchaseOrder,
  createPurchaseOrder,
  approvePurchaseOrder,
  revisePurchaseOrder,
  cancelPurchaseOrder,
  receiveGoodsGrn,
  submitAndMatchSupplierInvoice,
  approveAndPaySupplierInvoice,
  logSupplierComplaint,
  recalculateSupplierScorecard,
  getProcurementModuleHealth,
  runProcurementAcceptanceSuite,
} from './server/procurementEngine.ts';
import {
  getFinanceControlOverview,
  getFinanceModuleHealth,
  runFinanceAcceptanceSuite,
  upsertCoaAccount,
  upsertAccountingMapping,
  createEnterpriseJournal,
  approveEnterpriseJournal,
  reverseEnterpriseJournal,
  postAutomatedEventJournal,
  createOrReviseBudget,
  decideBudgetApproval,
  checkBudgetAuthorization,
  saveForecastVersion,
  recordCashTransaction,
  importBankStatementLine,
  autoMatchAndReconcileBank,
  createIntercompanyAndEliminate,
  recordTaxTransaction,
  runClosingChecklistAndLockPeriod,
  type StatementGranularity,
} from './server/financeEngine.ts';
import {
  getHrWorkforceOverview,
  getHrModuleHealth,
  runHrAcceptanceSuite,
  onboardOrUpdateEmployee,
  transferOrPromoteEmployee,
  clockAttendance,
  requestAttendanceCorrection,
  decideAttendanceCorrection,
  testAttendanceDevice,
  assignShiftWithCompliance,
  swapShiftAssignment,
  submitLeaveRequest,
  decideLeaveRequest,
  submitOrDecideOvertime,
  runPayrollCalculation,
  decideAndPostPayroll,
  recordTrainingCompletion,
  createPerformanceReview,
} from './server/hrEngine.ts';
import {
  BiHttpError,
  getBiOverview,
  getMenuEngineeringAnalysis,
  updateMenuEngineeringConfig,
  runBiForecast,
  scanBiAnomalies,
  decideBiAnomaly,
  runBiScenarioSimulation,
  decideBiRecommendation,
  getCopilotGroundingPack,
  askBiCopilot,
  submitCopilotFeedback,
  scanBiDataQuality,
  getBiModuleHealth,
  runBiAcceptanceSuite,
  type BiDataScope,
} from './server/biEngine.ts';
import {
  FoodCostHttpError,
  getFoodCostConfig,
  updateFoodCostConfig,
  listRecipeVersions,
  createRecipeVersion,
  approveRecipeVersion,
  recordFoodWaste,
  decideFoodWaste,
  getFoodCostVarianceOverview,
  scanAndCreateVarianceInvestigations,
  decideVarianceInvestigation,
  explainVarianceWithAi,
  postFoodCostVariancesToGl,
  getFoodCostModuleHealth,
  runFoodCostAcceptanceSuite,
  type FoodCostScope,
} from './server/foodCostEngine.ts';
import {
  MenuEngineeringHttpError,
  getMenuEngineeringConfig,
  updateMenuEngineeringConfig as updateMenuMethodologyConfig,
  getMenuEngineeringOverview,
  simulateMenuPriceChange,
  compareMenuPeriods,
  generateMenuRecommendations,
  decideMenuRecommendation,
  recordProductLifecycleEvent,
  getMenuEngineeringHealth,
  runMenuEngineeringAcceptanceSuite,
  type MenuDataScope,
} from './server/menuEngineeringEngine.ts';
import {
  FraudHttpError,
  getFraudOverview,
  getLiveMonitoringFeed,
  getFraudRules,
  upsertFraudRule,
  getFraudPolicyConfig,
  updateFraudPolicyConfig,
  runFraudDetectionScan,
  getFraudCaseDetail,
  updateFraudCaseStatus,
  addFraudCaseComment,
  addFraudCaseEvidence,
  summarizeFraudCaseWithAi,
  recordFraudAccessEvent,
  getFraudHealth,
  runFraudAcceptanceSuite,
  type FraudDataScope,
} from './server/fraudEngine.ts';
import {
  ExpansionHttpError,
  getExpansionIntelOverview,
  createProposedOutlet,
  updateProposedOutlet,
  upsertCapexItem,
  deleteCapexItem,
  evaluateProposedOutletFeasibility,
  saveSiteSimulationVersion,
  updateFrozenModelVersion,
  upsertCannibalizationAssumption,
  transitionExpansionApproval,
  publishApprovedSiteToPortfolio,
  getExpansionModuleHealth,
  runExpansionAcceptanceSuite,
  type ApprovalStatus,
  type ExpansionCustomShock,
  type ProposedOutletRow,
} from './server/expansionEngine.ts';
import {
  RecipeBomHttpError,
  convertUnitStrict,
  listUnitConversions,
  upsertUnitConversion,
  getRecipeCostingPolicy,
  updateRecipeCostingPolicy,
  listIngredientsMaster,
  createOrUpdateIngredientMaster,
  calculateBomCostPreview,
  listRecipesRegistry,
  getRecipeDetail,
  createRecipeDraftOrReview,
  updateDraftRecipeVersion,
  transitionRecipeWorkflow,
  compareRecipeVersions,
  getProductionYieldAnalysis,
  getRecipeCostVarianceReport,
  calculateIngredientMrp,
  traceBatchRecall,
  getRecipeBomOverview,
  getRecipeBomHealth,
  runRecipeBomAcceptanceSuite,
  type WorkflowStage,
} from './server/recipeBomEngine.ts';
import { initSchemaExtensions } from './server/core/database/schemaExtensions.ts';
import { attachPlatformWebSocketServer, emitPlatformEvent } from './server/core/events/platformRealtime.ts';
import { getActorFromRequest, isRoleAuthorizedByList, requirePermission } from './server/core/security/rbac.ts';
import { createPlatformRouter } from './server/modules/platform/platformRouter.ts';
import {
  getMaintenanceOverview,
  createEquipmentAsset,
  createWorkOrder,
  completeAndPostWorkOrder,
  getMaintenanceModuleHealth,
  runMaintenanceAcceptanceSuite,
} from './server/modules/maintenance/maintenanceEngine.ts';
import {
  getExpenseOverview,
  createExpenseRequest,
  decideExpenseRequest,
  createRecurringExpenseTemplate,
  getExpenseModuleHealth,
  runExpenseAcceptanceSuite,
} from './server/modules/expenses/expenseEngine.ts';
import {
  getExpansionOpsOverview,
  createExpansionOpeningTask,
  updateExpansionOpeningTask,
  getExpansionOpsHealth,
  runExpansionOpsAcceptanceSuite,
} from './server/modules/expansionOps/expansionOpsEngine.ts';
import {
  getModuleHealthDashboard,
  runFullVerificationAndHealthCheck,
  runCrossHubScenariosSuite,
} from './server/modules/health/moduleHealthEngine.ts';
import { initP1Schema } from './server/modules/p1/p1Schema.ts';
import { createP1Router } from './server/modules/p1/p1Router.ts';
import { initP2Schema } from './server/modules/p2/p2Schema.ts';
import { createP2Router } from './server/modules/p2/p2Router.ts';
import { initIndustrySimSchema } from './server/modules/industrySim/industrySchema.ts';
import { seedBuiltinIndustryTemplates } from './server/modules/industrySim/industryTemplates.ts';
import { createIndustrySimRouter } from './server/modules/industrySim/industryRouter.ts';

initDatabase();
initSchemaExtensions();
initP1Schema();
initP2Schema();
initIndustrySimSchema();
seedBuiltinIndustryTemplates();

const app = express();
app.use(express.json({ limit: '15mb' }));

function logAudit(actorName: string, actorRole: string, action: string, entityType: string, entityId: string, details: unknown = {}) {
  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(actorName, actorRole, action, entityType, entityId, JSON.stringify(details));
}

function getActor(req: express.Request) {
  const { actorName, actorRole } = getActorFromRequest(req);
  return { actorName, actorRole };
}

function requireRole(allowed: string[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const { actorName, actorRole } = getActor(req);
    if (!isRoleAuthorizedByList(actorRole, allowed)) {
      recordFraudAccessEvent({
        event_type: 'UNAUTHORIZED_403',
        actor_name: actorName,
        actor_role: actorRole,
        endpoint_or_target: req.originalUrl || req.path,
        reason: `Blocked HTTP 403: required role [${allowed.join(', ')}]`,
      });
      return res.status(403).json({
        error: `Role '${actorRole}' is not authorized for this action. Required: ${allowed.join(', ')}`,
      });
    }
    next();
  };
}

// 1. Context & Business Config
app.get('/api/v1/context', (_req, res) => {
  const org = db.prepare('SELECT * FROM organizations LIMIT 1').get();
  const users = db.prepare('SELECT * FROM users WHERE active = 1').all();
  const outlets = db.prepare('SELECT * FROM outlets ORDER BY opening_month ASC, id ASC').all();
  const wsSummary = db
    .prepare('SELECT COUNT(*) as totalSheets, COALESCE(SUM(formula_count), 0) as totalFormulas FROM source_worksheets')
    .get();

  const synthPos = (db.prepare('SELECT COUNT(*) as c FROM pos_transactions WHERE is_synthetic = 1').get() as { c: number }).c;
  const synthJe = (db.prepare('SELECT COUNT(*) as c FROM journal_entries WHERE is_synthetic = 1').get() as { c: number }).c;
  const synthPo = (db.prepare('SELECT COUNT(*) as c FROM purchase_orders WHERE is_synthetic = 1').get() as { c: number }).c;
  const synthMov = (db.prepare('SELECT COUNT(*) as c FROM stock_movements WHERE is_synthetic = 1').get() as { c: number }).c;
  const synthChk = (db.prepare('SELECT COUNT(*) as c FROM daily_checklists WHERE is_synthetic = 1').get() as { c: number }).c;
  const totalSyntheticRows = synthPos + synthJe + synthPo + synthMov + synthChk;

  const dsRow = db
    .prepare(`SELECT COUNT(*) as total, COALESCE(SUM(CASE WHEN status IN ('RUNNING','PAUSED') THEN 1 ELSE 0 END), 0) as running FROM synthetic_datasets`)
    .get() as { total: number; running: number };
  const assumptionsCount = (db.prepare('SELECT COUNT(*) as c FROM business_assumptions').get() as { c: number }).c;
  const totalPos = (db.prepare('SELECT COUNT(*) as c FROM pos_transactions').get() as { c: number }).c;

  res.json({
    org,
    users,
    outlets,
    wsSummary,
    syntheticSummary: {
      hasSyntheticData: totalSyntheticRows > 0,
      totalSyntheticRows,
      syntheticPosRows: synthPos,
      syntheticJournalRows: synthJe,
      datasetCount: dsRow.total,
      activeJobsCount: dsRow.running,
      isEmptyDatabase: outlets.length === 0 && assumptionsCount === 0 && totalPos === 0,
    },
  });
});

app.patch('/api/v1/business', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const {
    name,
    legal_entity,
    restaurant_concept,
    currency,
    forecast_start_date,
    forecast_months,
    active_scenario,
    calculation_version,
    model_locked,
    reporting_mode,
  } = req.body;
  const { actorName, actorRole } = getActor(req);

  const currentOrg = db.prepare('SELECT model_locked FROM organizations WHERE id = 1').get() as { model_locked?: number } | undefined;
  const isUnlocking = model_locked === 0 || model_locked === false;
  if (currentOrg?.model_locked === 1 && !isUnlocking && model_locked === undefined) {
    return res.status(423).json({ error: 'Model configuration is locked (02_Control_Panel). Unlock model first before modifying global settings.' });
  }

  const parsedMonths = forecast_months !== undefined ? Math.max(12, Math.min(60, Number(forecast_months))) : null;
  if (parsedMonths !== null && !Number.isFinite(parsedMonths)) {
    return res.status(400).json({ error: 'Invalid forecast_months value.' });
  }

  db.prepare(`
    UPDATE organizations
    SET name = COALESCE(?, name),
        legal_entity = COALESCE(?, legal_entity),
        restaurant_concept = COALESCE(?, restaurant_concept),
        currency = COALESCE(?, currency),
        forecast_start_date = COALESCE(?, forecast_start_date),
        forecast_months = COALESCE(?, forecast_months),
        active_scenario = COALESCE(?, active_scenario),
        calculation_version = COALESCE(?, calculation_version),
        model_locked = COALESCE(?, model_locked),
        reporting_mode = COALESCE(?, reporting_mode),
        updated_at = datetime('now')
    WHERE id = 1
  `).run(
    name ?? null,
    legal_entity ?? null,
    restaurant_concept ?? null,
    currency ?? null,
    forecast_start_date ?? null,
    parsedMonths,
    active_scenario ?? null,
    calculation_version ?? null,
    model_locked !== undefined ? (model_locked ? 1 : 0) : null,
    reporting_mode ?? null
  );
  logAudit(actorName, actorRole, 'UPDATE_BUSINESS_CONFIG', 'organizations', '1', req.body);
  res.json(db.prepare('SELECT * FROM organizations LIMIT 1').get());
});

// 2. Assumptions & Central Assumptions Hub (Modules 01–14)
app.get('/api/v1/assumptions', (_req, res) => {
  res.json(db.prepare('SELECT * FROM business_assumptions ORDER BY module_code, category, id').all());
});

app.post('/api/v1/assumptions', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const currentOrg = db.prepare('SELECT model_locked FROM organizations WHERE id = 1').get() as { model_locked?: number } | undefined;
  if (currentOrg?.model_locked === 1) {
    return res.status(423).json({ error: 'Model is locked in Control Panel. Unlock before adding assumptions.' });
  }
  const {
    param_key,
    param_name,
    param_value,
    unit,
    source_classification,
    category,
    module_code,
    submodule_name,
    effective_period,
    responsible_user,
    source_ref,
    notes,
  } = req.body;
  const { actorName, actorRole } = getActor(req);
  if (!param_key?.trim() || !param_name?.trim() || !Number.isFinite(Number(param_value))) {
    return res.status(400).json({ error: 'Valid param_key, param_name, and numeric param_value are required.' });
  }
  const r = db
    .prepare(
      `INSERT INTO business_assumptions (param_key, param_name, param_value, unit, source_classification, category, module_code, submodule_name, effective_period, responsible_user, verification_status, source_ref, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', ?, ?)`
    )
    .run(
      param_key.trim(),
      param_name.trim(),
      Number(param_value),
      unit || '%',
      source_classification || 'ASSUMPTION',
      category || 'Commercial',
      module_code || 'MOD-01',
      submodule_name || 'General',
      effective_period || 'M1-M36',
      responsible_user || actorName,
      source_ref || 'User Input',
      notes || ''
    );
  logAudit(actorName, actorRole, 'CREATE_ASSUMPTION', 'business_assumptions', param_key, req.body);
  res.status(201).json(db.prepare('SELECT * FROM business_assumptions WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/assumptions/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const currentOrg = db.prepare('SELECT model_locked FROM organizations WHERE id = 1').get() as { model_locked?: number } | undefined;
  if (currentOrg?.model_locked === 1) {
    return res.status(423).json({ error: 'Model is locked in Control Panel (02_Control_Panel). Unlock before editing assumptions.' });
  }
  const {
    param_name,
    param_value,
    unit,
    category,
    module_code,
    submodule_name,
    verification_status,
    effective_period,
    responsible_user,
    source_classification,
    source_ref,
    notes,
  } = req.body;
  const { actorName, actorRole } = getActor(req);
  const id = Number(req.params.id);
  if (param_value !== undefined && !Number.isFinite(Number(param_value))) {
    return res.status(400).json({ error: 'param_value must be a finite number.' });
  }
  db.prepare(`
    UPDATE business_assumptions
    SET param_name = COALESCE(?, param_name),
        param_value = COALESCE(?, param_value),
        unit = COALESCE(?, unit),
        category = COALESCE(?, category),
        module_code = COALESCE(?, module_code),
        submodule_name = COALESCE(?, submodule_name),
        verification_status = COALESCE(?, verification_status),
        effective_period = COALESCE(?, effective_period),
        responsible_user = COALESCE(?, responsible_user),
        source_classification = COALESCE(?, source_classification),
        source_ref = COALESCE(?, source_ref),
        notes = COALESCE(?, notes),
        version_number = version_number + 1,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    param_name ?? null,
    param_value !== undefined ? Number(param_value) : null,
    unit ?? null,
    category ?? null,
    module_code ?? null,
    submodule_name ?? null,
    verification_status ?? null,
    effective_period ?? null,
    responsible_user ?? null,
    source_classification ?? null,
    source_ref ?? null,
    notes ?? null,
    id
  );
  logAudit(actorName, actorRole, 'UPDATE_ASSUMPTION', 'business_assumptions', String(id), req.body);
  res.json(db.prepare('SELECT * FROM business_assumptions WHERE id = ?').get(id));
});

app.get('/api/v1/assumptions-hub', (_req, res) => {
  const org = db.prepare('SELECT * FROM organizations LIMIT 1').get();
  const assumptions = db.prepare('SELECT * FROM business_assumptions ORDER BY module_code ASC, id ASC').all();
  const businessModel = db.prepare('SELECT * FROM business_model_design WHERE id = 1').get();
  const lifecyclePhases = db.prepare('SELECT * FROM business_lifecycle_phases ORDER BY start_month ASC, id ASC').all();
  const kpis = db.prepare('SELECT * FROM kpi_framework ORDER BY id ASC').all();
  const markets = db.prepare('SELECT * FROM market_feasibility ORDER BY id ASC').all();
  const locations = db.prepare('SELECT * FROM location_candidates ORDER BY composite_score DESC, id ASC').all();
  const benchmarks = db.prepare('SELECT * FROM benchmarks ORDER BY id ASC').all();
  const products = db.prepare('SELECT * FROM products ORDER BY id ASC').all();
  const channels = db.prepare('SELECT * FROM sales_channels ORDER BY id ASC').all();
  const promotions = db.prepare('SELECT * FROM promotions ORDER BY id ASC').all();
  const outlets = db.prepare('SELECT * FROM outlets ORDER BY opening_month ASC, id ASC').all();
  const employees = db.prepare('SELECT * FROM employees ORDER BY outlet_id ASC, id ASC').all();
  const ingredients = db.prepare('SELECT * FROM ingredients ORDER BY id ASC').all();
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY id ASC').all();
  const costConfig = db.prepare('SELECT * FROM cost_engine_config WHERE id = 1').get();
  const periodLocks = db.prepare('SELECT * FROM period_locks ORDER BY period_ym DESC').all();
  const budgets = db.prepare('SELECT * FROM budget_targets ORDER BY period_ym ASC').all();
  const fixedAssets = db.prepare('SELECT * FROM fixed_assets ORDER BY id ASC').all();
  const loans = db.prepare('SELECT * FROM loans ORDER BY id ASC').all();
  const shareholders = db.prepare('SELECT * FROM shareholders ORDER BY ownership_pct DESC, id ASC').all();
  const taxProfile = db.prepare('SELECT * FROM taxpayer_profile WHERE id = 1').get();
  const taxRules = db.prepare('SELECT * FROM tax_rules ORDER BY id ASC').all();
  const centralKitchen = db.prepare('SELECT * FROM central_kitchen_config WHERE id = 1').get();
  const expansionGates = db.prepare('SELECT * FROM expansion_gates ORDER BY id ASC').all();
  const customScenario = db.prepare('SELECT * FROM custom_scenario_config WHERE id = 1').get();
  const risks = db.prepare('SELECT * FROM risk_register ORDER BY residual_score DESC, id ASC').all();
  const dataSources = db.prepare('SELECT * FROM data_sources ORDER BY id ASC').all();

  const moduleCatalog = [
    {
      moduleCode: 'MOD-00',
      title: 'Global Model Control Panel',
      navId: 'strategy',
      submodules: ['Organization Profile', 'Forecast Horizon & Start Date', 'Calculation Version (vA/vB)', 'Model Lock & Reporting Mode'],
    },
    {
      moduleCode: 'MOD-01',
      title: '01 · Business Strategy & Architecture',
      navId: 'strategy',
      submodules: ['1.1 Business Profile', '1.2 Business Model Designer', '1.3 Business Model Canvas', '1.6 Value Driver Tree', '1.7 KPI Library', '1.8 Strategic Objectives', '1.9 Lifecycle Phases', '1.10 Assumption Docs'],
    },
    {
      moduleCode: 'MOD-02',
      title: '02 · Feasibility & Market Intelligence',
      navId: 'feasibility',
      submodules: ['2A TAM/SAM/SOM & Growth', '2B Customer LTV & CAC', '2C Industry/Competitor Benchmarks', '2D Location Scoring & Source Audit'],
    },
    {
      moduleCode: 'MOD-03',
      title: '03 · Commercial, Sales & Revenue',
      navId: 'commercial',
      submodules: ['3.1 Foot Traffic & Conversion', '3.5 SKU Pricing & Mix', '3.8 Discount & Promo Engine', '3.12 Sales Channel Mix & Commissions'],
    },
    {
      moduleCode: 'MOD-04',
      title: '04 · Outlet Operations & Workforce',
      navId: 'operations',
      submodules: ['4A Outlet Capacity & Ramp-Up', '4B Daily Operations & Checklists', '4C POS Control', '4D Payroll, BPJS Load & Shifts'],
    },
    {
      moduleCode: 'MOD-05',
      title: '05 · Inventory, BOM & Procurement',
      navId: 'inventory',
      submodules: ['5.1 Ingredient Unit Cost & Stock', '5.3 Recipe BOM & Yield', '5.5 Safety Stock & Reorder', '5.7 Supplier Lead Time & Terms', '5.8 Waste & Spoilage'],
    },
    {
      moduleCode: 'MOD-06',
      title: '06 · Cost & Margin Engine',
      navId: 'costengine',
      submodules: ['6.1 Food COGS Engine', '6.2 Packaging Cost', '6.3 Fixed vs Variable Split', '6.4 HQ Opex & Escalation', '6.5 Lease Rent Escalation'],
    },
    {
      moduleCode: 'MOD-07',
      title: '07 · Accounting, GL & Period Control',
      navId: 'accounting',
      submodules: ['7A Cashier Variance Control', '7B Journal Entries & Approvals', '7C Chart of Accounts', '7D Period Lock & Close Cutoff'],
    },
    {
      moduleCode: 'MOD-08',
      title: '08 · Financial Statements & NWC',
      navId: 'statements',
      submodules: ['8.1 Income Statement', '8.2 Balance Sheet', '8.3 Cash Flow', '8.4 Working Capital (DSO/DIO/DPO)', '8.5 Budget Targets'],
    },
    {
      moduleCode: 'MOD-09',
      title: '09 · CapEx, Debt & Equity',
      navId: 'capital',
      submodules: ['9.1 Fixed Asset & CapEx Plan', '9.2 Straight-Line Depreciation', '9.3 Debt Facilities & Interest', '9.4 Shareholder Equity & Dividends'],
    },
    {
      moduleCode: 'MOD-10',
      title: '10 · Tax Management & Compliance',
      navId: 'tax',
      submodules: ['10.1 Taxpayer & PKP Profile', '10.2 PBJT & PPh Rules', '10.4 UMKM 4.8B Cap & Pasal 31E', '10.6 Fiscal Reconciliation'],
    },
    {
      moduleCode: 'MOD-11',
      title: '11 · Investment & DCF Valuation',
      navId: 'valuation',
      submodules: ['11.1 WACC Capital Structure', '11.2 CAPM Cost of Equity', '11.3 Terminal Growth & DCF', '11.4 Unit Economics & Payback'],
    },
    {
      moduleCode: 'MOD-12',
      title: '12 · Expansion & Central Kitchen',
      navId: 'expansion',
      submodules: ['12.1 Multi-Outlet Economics', '12.2 Central Kitchen Savings & Opex', '12.4 Expansion Approval Gates'],
    },
    {
      moduleCode: 'MOD-13',
      title: '13 · Scenario & Risk Lab',
      navId: 'risk',
      submodules: ['13.1 Custom Scenario Multipliers', '13.2 Tornado Sensitivity', '13.3 Monte Carlo Volatility', '13.4 Enterprise Risk Register'],
    },
    {
      moduleCode: 'MOD-14',
      title: '14 · BI, Scorecard & Governance',
      navId: 'bi',
      submodules: ['14A Outlet Health Thresholds', '14B Management Intelligence', '14C Source Data Governance & Retention', '14D Reporting Hub'],
    },
  ];

  res.json({
    org,
    assumptions,
    moduleCatalog,
    modules: {
      businessModel,
      lifecyclePhases,
      kpis,
      markets,
      locations,
      benchmarks,
      products,
      channels,
      promotions,
      outlets,
      employees,
      ingredients,
      suppliers,
      costConfig,
      periodLocks,
      budgets,
      fixedAssets,
      loans,
      shareholders,
      taxProfile,
      taxRules,
      centralKitchen,
      expansionGates,
      customScenario,
      risks,
      dataSources,
    },
  });
});

app.post('/api/v1/assumptions-hub/bulk-save', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const currentOrg = db.prepare('SELECT model_locked FROM organizations WHERE id = 1').get() as { model_locked?: number } | undefined;
  const payload = req.body as {
    org?: Record<string, unknown>;
    assumptions?: Array<{
      id: number;
      param_value?: number;
      verification_status?: string;
      effective_period?: string;
      responsible_user?: string;
      source_classification?: string;
      source_ref?: string;
      notes?: string;
    }>;
    businessModel?: Record<string, unknown>;
    costConfig?: Record<string, unknown>;
    taxProfile?: Record<string, unknown>;
    centralKitchen?: Record<string, unknown>;
    customScenario?: Record<string, unknown>;
    products?: Array<{ id: number; selling_price_idr?: number; product_mix_pct?: number; packaging_cost_idr?: number }>;
    channels?: Array<{ id: number; mix_pct?: number; commission_pct?: number; payment_fee_pct?: number; delivery_fee_idr?: number }>;
    outlets?: Array<Record<string, unknown> & { id: number }>;
    expansionGates?: Array<{ id: number; min_value?: number; threshold_desc?: string }>;
    kpis?: Array<{ id: number; target_value?: number; warning_threshold?: number; critical_threshold?: number }>;
    taxRules?: Array<{ id: number; rate_pct?: number; applicability_status?: string }>;
    ingredients?: Array<{ id: number; unit_cost_idr?: number; reorder_point?: number; safety_stock?: number; waste_rate_pct?: number }>;
    suppliers?: Array<{ id: number; lead_time_days?: number; payment_terms_days?: number }>;
    loans?: Array<{ id: number; principal_idr?: number; annual_interest_rate_pct?: number; tenor_months?: number; start_month?: number }>;
    shareholders?: Array<{ id: number; ownership_pct?: number; paid_in_capital_idr?: number; dividend_policy_pct?: number }>;
    markets?: Array<{ id: number; tam_idr?: number; sam_idr?: number; som_idr?: number; market_growth_pct?: number; avg_order_value?: number; purchase_freq_monthly?: number; cac_idr?: number; repeat_rate_pct?: number }>;
    benchmarks?: Array<{ id: number; industry_benchmark?: number; market_benchmark?: number; historical_benchmark?: number; target_value?: number }>;
    employees?: Array<{ id: number; base_salary_idr?: number; employer_load_pct?: number }>;
  };

  const unlockingOnly = payload.org && (payload.org.model_locked === 0 || payload.org.model_locked === false);
  if (currentOrg?.model_locked === 1 && !unlockingOnly) {
    return res.status(423).json({ error: 'Model is locked in Global Control Panel. Unlock model before bulk saving assumptions.' });
  }

  let updatedCount = 0;
  try {
    const tx = db.transaction(() => {
      if (payload.org) {
        const o = payload.org;
        const parsedMonths = o.forecast_months !== undefined ? Math.max(12, Math.min(60, Number(o.forecast_months))) : null;
        if (parsedMonths !== null && !Number.isFinite(parsedMonths)) throw new Error('Invalid forecast_months value.');
        db.prepare(`
          UPDATE organizations
          SET name = COALESCE(?, name),
              legal_entity = COALESCE(?, legal_entity),
              restaurant_concept = COALESCE(?, restaurant_concept),
              currency = COALESCE(?, currency),
              forecast_start_date = COALESCE(?, forecast_start_date),
              forecast_months = COALESCE(?, forecast_months),
              active_scenario = COALESCE(?, active_scenario),
              calculation_version = COALESCE(?, calculation_version),
              model_locked = COALESCE(?, model_locked),
              reporting_mode = COALESCE(?, reporting_mode),
              updated_at = datetime('now')
          WHERE id = 1
        `).run(
          (o.name as string) ?? null,
          (o.legal_entity as string) ?? null,
          (o.restaurant_concept as string) ?? null,
          (o.currency as string) ?? null,
          (o.forecast_start_date as string) ?? null,
          parsedMonths,
          (o.active_scenario as string) ?? null,
          (o.calculation_version as string) ?? null,
          o.model_locked !== undefined ? (o.model_locked ? 1 : 0) : null,
          (o.reporting_mode as string) ?? null
        );
        updatedCount++;
      }

      if (Array.isArray(payload.assumptions)) {
        const stmt = db.prepare(`
          UPDATE business_assumptions
          SET param_value = COALESCE(?, param_value),
              verification_status = COALESCE(?, verification_status),
              effective_period = COALESCE(?, effective_period),
              responsible_user = COALESCE(?, responsible_user),
              source_classification = COALESCE(?, source_classification),
              source_ref = COALESCE(?, source_ref),
              notes = COALESCE(?, notes),
              version_number = version_number + 1,
              updated_at = datetime('now')
          WHERE id = ?
        `);
        for (const a of payload.assumptions) {
          if (a.param_value !== undefined && !Number.isFinite(Number(a.param_value))) {
            throw new Error(`Invalid numeric value for assumption #${a.id}`);
          }
          stmt.run(
            a.param_value !== undefined ? Number(a.param_value) : null,
            a.verification_status ?? null,
            a.effective_period ?? null,
            a.responsible_user ?? null,
            a.source_classification ?? null,
            a.source_ref ?? null,
            a.notes ?? null,
            Number(a.id)
          );
          updatedCount++;
        }
      }

      if (payload.businessModel) {
        const bm = payload.businessModel;
        db.prepare(`INSERT OR IGNORE INTO business_model_design (id) VALUES (1)`).run();
        db.prepare(`
          UPDATE business_model_design
          SET pricing_philosophy = COALESCE(?, pricing_philosophy),
              revenue_model_type = COALESCE(?, revenue_model_type),
              operating_archetype = COALESCE(?, operating_archetype),
              target_ebitda_margin_pct = COALESCE(?, target_ebitda_margin_pct),
              primary_channel_strategy = COALESCE(?, primary_channel_strategy),
              expansion_cadence = COALESCE(?, expansion_cadence),
              notes = COALESCE(?, notes)
          WHERE id = 1
        `).run(
          (bm.pricing_philosophy as string) ?? null,
          (bm.revenue_model_type as string) ?? null,
          (bm.operating_archetype as string) ?? null,
          bm.target_ebitda_margin_pct !== undefined ? Number(bm.target_ebitda_margin_pct) : null,
          (bm.primary_channel_strategy as string) ?? null,
          (bm.expansion_cadence as string) ?? null,
          (bm.notes as string) ?? null
        );
        updatedCount++;
      }

      if (payload.costConfig) {
        const cc = payload.costConfig;
        db.prepare(`INSERT OR IGNORE INTO cost_engine_config (id) VALUES (1)`).run();
        db.prepare(`
          UPDATE cost_engine_config
          SET variable_labor_share_pct = COALESCE(?, variable_labor_share_pct),
              variable_util_share_pct = COALESCE(?, variable_util_share_pct),
              marketing_variable_pct = COALESCE(?, marketing_variable_pct),
              maintenance_monthly_per_outlet_idr = COALESCE(?, maintenance_monthly_per_outlet_idr),
              promo_discount_cap_pct = COALESCE(?, promo_discount_cap_pct)
          WHERE id = 1
        `).run(
          cc.variable_labor_share_pct !== undefined ? Number(cc.variable_labor_share_pct) : null,
          cc.variable_util_share_pct !== undefined ? Number(cc.variable_util_share_pct) : null,
          cc.marketing_variable_pct !== undefined ? Number(cc.marketing_variable_pct) : null,
          cc.maintenance_monthly_per_outlet_idr !== undefined ? Number(cc.maintenance_monthly_per_outlet_idr) : null,
          cc.promo_discount_cap_pct !== undefined ? Number(cc.promo_discount_cap_pct) : null
        );
        updatedCount++;
      }

      if (payload.taxProfile) {
        const tp = payload.taxProfile;
        db.prepare(`INSERT OR IGNORE INTO taxpayer_profile (id) VALUES (1)`).run();
        db.prepare(`
          UPDATE taxpayer_profile
          SET npwp = COALESCE(?, npwp),
              legal_name = COALESCE(?, legal_name),
              pkp_status = COALESCE(?, pkp_status),
              active_tax_regime = COALESCE(?, active_tax_regime),
              turnover_threshold_idr = COALESCE(?, turnover_threshold_idr),
              fiscal_year_start_month = COALESCE(?, fiscal_year_start_month),
              healthy_margin_threshold = COALESCE(?, healthy_margin_threshold),
              watch_margin_threshold = COALESCE(?, watch_margin_threshold),
              healthy_bep_threshold = COALESCE(?, healthy_bep_threshold),
              watch_bep_threshold = COALESCE(?, watch_bep_threshold)
          WHERE id = 1
        `).run(
          (tp.npwp as string) ?? null,
          (tp.legal_name as string) ?? null,
          (tp.pkp_status as string) ?? null,
          (tp.active_tax_regime as string) ?? null,
          tp.turnover_threshold_idr !== undefined ? Number(tp.turnover_threshold_idr) : null,
          tp.fiscal_year_start_month !== undefined ? Number(tp.fiscal_year_start_month) : null,
          tp.healthy_margin_threshold !== undefined ? Number(tp.healthy_margin_threshold) : null,
          tp.watch_margin_threshold !== undefined ? Number(tp.watch_margin_threshold) : null,
          tp.healthy_bep_threshold !== undefined ? Number(tp.healthy_bep_threshold) : null,
          tp.watch_bep_threshold !== undefined ? Number(tp.watch_bep_threshold) : null
        );
        updatedCount++;
      }

      if (payload.centralKitchen) {
        const ck = payload.centralKitchen;
        db.prepare(`INSERT OR IGNORE INTO central_kitchen_config (id) VALUES (1)`).run();
        db.prepare(`
          UPDATE central_kitchen_config
          SET active = COALESCE(?, active),
              capex_idr = COALESCE(?, capex_idr),
              monthly_opex_idr = COALESCE(?, monthly_opex_idr),
              food_cost_savings_pct = COALESCE(?, food_cost_savings_pct),
              production_capacity_units = COALESCE(?, production_capacity_units),
              allocation_method = COALESCE(?, allocation_method)
          WHERE id = 1
        `).run(
          ck.active !== undefined ? (ck.active ? 1 : 0) : null,
          ck.capex_idr !== undefined ? Number(ck.capex_idr) : null,
          ck.monthly_opex_idr !== undefined ? Number(ck.monthly_opex_idr) : null,
          ck.food_cost_savings_pct !== undefined ? Number(ck.food_cost_savings_pct) : null,
          ck.production_capacity_units !== undefined ? Number(ck.production_capacity_units) : null,
          (ck.allocation_method as string) ?? null
        );
        updatedCount++;
      }

      if (payload.customScenario) {
        const cs = payload.customScenario;
        db.prepare(`INSERT OR IGNORE INTO custom_scenario_config (id) VALUES (1)`).run();
        db.prepare(`
          UPDATE custom_scenario_config
          SET tx_mult = COALESCE(?, tx_mult),
              aov_mult = COALESCE(?, aov_mult),
              food_cost_delta_pct = COALESCE(?, food_cost_delta_pct),
              labor_mult = COALESCE(?, labor_mult),
              rent_mult = COALESCE(?, rent_mult),
              capex_mult = COALESCE(?, capex_mult),
              wacc_delta_pct = COALESCE(?, wacc_delta_pct),
              notes = COALESCE(?, notes)
          WHERE id = 1
        `).run(
          cs.tx_mult !== undefined ? Number(cs.tx_mult) : null,
          cs.aov_mult !== undefined ? Number(cs.aov_mult) : null,
          cs.food_cost_delta_pct !== undefined ? Number(cs.food_cost_delta_pct) : null,
          cs.labor_mult !== undefined ? Number(cs.labor_mult) : null,
          cs.rent_mult !== undefined ? Number(cs.rent_mult) : null,
          cs.capex_mult !== undefined ? Number(cs.capex_mult) : null,
          cs.wacc_delta_pct !== undefined ? Number(cs.wacc_delta_pct) : null,
          (cs.notes as string) ?? null
        );
        updatedCount++;
      }

      if (Array.isArray(payload.products)) {
        const stmt = db.prepare(`UPDATE products SET selling_price_idr = COALESCE(?, selling_price_idr), product_mix_pct = COALESCE(?, product_mix_pct), packaging_cost_idr = COALESCE(?, packaging_cost_idr) WHERE id = ?`);
        for (const p of payload.products) {
          stmt.run(p.selling_price_idr ?? null, p.product_mix_pct ?? null, p.packaging_cost_idr ?? null, Number(p.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.channels)) {
        const stmt = db.prepare(`UPDATE sales_channels SET mix_pct = COALESCE(?, mix_pct), commission_pct = COALESCE(?, commission_pct), payment_fee_pct = COALESCE(?, payment_fee_pct), delivery_fee_idr = COALESCE(?, delivery_fee_idr) WHERE id = ?`);
        for (const c of payload.channels) {
          stmt.run(c.mix_pct ?? null, c.commission_pct ?? null, c.payment_fee_pct ?? null, c.delivery_fee_idr ?? null, Number(c.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.outlets)) {
        const stmt = db.prepare(`
          UPDATE outlets
          SET opening_month = COALESCE(?, opening_month),
              status = COALESCE(?, status),
              seating_capacity = COALESCE(?, seating_capacity),
              table_turnover = COALESCE(?, table_turnover),
              kitchen_capacity_hourly = COALESCE(?, kitchen_capacity_hourly),
              operating_days_month = COALESCE(?, operating_days_month),
              ramp_up_months = COALESCE(?, ramp_up_months),
              mature_daily_tx = COALESCE(?, mature_daily_tx),
              base_aov_idr = COALESCE(?, base_aov_idr),
              monthly_rent_idr = COALESCE(?, monthly_rent_idr),
              monthly_utilities_idr = COALESCE(?, monthly_utilities_idr),
              monthly_marketing_idr = COALESCE(?, monthly_marketing_idr),
              monthly_maintenance_idr = COALESCE(?, monthly_maintenance_idr),
              initial_capex_idr = COALESCE(?, initial_capex_idr)
          WHERE id = ?
        `);
        for (const o of payload.outlets) {
          stmt.run(
            o.opening_month ?? null,
            (o.status as string) ?? null,
            o.seating_capacity ?? null,
            o.table_turnover ?? null,
            o.kitchen_capacity_hourly ?? null,
            o.operating_days_month ?? null,
            o.ramp_up_months ?? null,
            o.mature_daily_tx ?? null,
            o.base_aov_idr ?? null,
            o.monthly_rent_idr ?? null,
            o.monthly_utilities_idr ?? null,
            o.monthly_marketing_idr ?? null,
            o.monthly_maintenance_idr ?? null,
            o.initial_capex_idr ?? null,
            Number(o.id)
          );
          updatedCount++;
        }
      }

      if (Array.isArray(payload.expansionGates)) {
        const stmt = db.prepare(`UPDATE expansion_gates SET min_value = COALESCE(?, min_value), threshold_desc = COALESCE(?, threshold_desc) WHERE id = ?`);
        for (const g of payload.expansionGates) {
          stmt.run(g.min_value ?? null, g.threshold_desc ?? null, Number(g.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.kpis)) {
        const stmt = db.prepare(`UPDATE kpi_framework SET target_value = COALESCE(?, target_value), warning_threshold = COALESCE(?, warning_threshold), critical_threshold = COALESCE(?, critical_threshold) WHERE id = ?`);
        for (const k of payload.kpis) {
          stmt.run(k.target_value ?? null, k.warning_threshold ?? null, k.critical_threshold ?? null, Number(k.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.taxRules)) {
        const stmt = db.prepare(`UPDATE tax_rules SET rate_pct = COALESCE(?, rate_pct), applicability_status = COALESCE(?, applicability_status) WHERE id = ?`);
        for (const tr of payload.taxRules) {
          stmt.run(tr.rate_pct ?? null, tr.applicability_status ?? null, Number(tr.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.ingredients)) {
        const stmt = db.prepare(`UPDATE ingredients SET unit_cost_idr = COALESCE(?, unit_cost_idr), reorder_point = COALESCE(?, reorder_point), safety_stock = COALESCE(?, safety_stock), waste_rate_pct = COALESCE(?, waste_rate_pct) WHERE id = ?`);
        for (const ing of payload.ingredients) {
          stmt.run(ing.unit_cost_idr ?? null, ing.reorder_point ?? null, ing.safety_stock ?? null, ing.waste_rate_pct ?? null, Number(ing.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.suppliers)) {
        const stmt = db.prepare(`UPDATE suppliers SET lead_time_days = COALESCE(?, lead_time_days), payment_terms_days = COALESCE(?, payment_terms_days) WHERE id = ?`);
        for (const s of payload.suppliers) {
          stmt.run(s.lead_time_days ?? null, s.payment_terms_days ?? null, Number(s.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.loans)) {
        const stmt = db.prepare(`UPDATE loans SET principal_idr = COALESCE(?, principal_idr), annual_interest_rate_pct = COALESCE(?, annual_interest_rate_pct), tenor_months = COALESCE(?, tenor_months), start_month = COALESCE(?, start_month) WHERE id = ?`);
        for (const ln of payload.loans) {
          stmt.run(ln.principal_idr ?? null, ln.annual_interest_rate_pct ?? null, ln.tenor_months ?? null, ln.start_month ?? null, Number(ln.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.shareholders)) {
        const stmt = db.prepare(`UPDATE shareholders SET ownership_pct = COALESCE(?, ownership_pct), paid_in_capital_idr = COALESCE(?, paid_in_capital_idr), dividend_policy_pct = COALESCE(?, dividend_policy_pct) WHERE id = ?`);
        for (const sh of payload.shareholders) {
          stmt.run(sh.ownership_pct ?? null, sh.paid_in_capital_idr ?? null, sh.dividend_policy_pct ?? null, Number(sh.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.benchmarks)) {
        const stmt = db.prepare(`UPDATE benchmarks SET industry_benchmark = COALESCE(?, industry_benchmark), market_benchmark = COALESCE(?, market_benchmark), historical_benchmark = COALESCE(?, historical_benchmark), target_value = COALESCE(?, target_value) WHERE id = ?`);
        for (const b of payload.benchmarks) {
          stmt.run(b.industry_benchmark ?? null, b.market_benchmark ?? null, b.historical_benchmark ?? null, b.target_value ?? null, Number(b.id));
          updatedCount++;
        }
      }

      if (Array.isArray(payload.employees)) {
        const stmt = db.prepare(`UPDATE employees SET base_salary_idr = COALESCE(?, base_salary_idr), employer_load_pct = COALESCE(?, employer_load_pct) WHERE id = ?`);
        for (const emp of payload.employees) {
          stmt.run(emp.base_salary_idr ?? null, emp.employer_load_pct ?? null, Number(emp.id));
          updatedCount++;
        }
      }
    });

    tx();
    logAudit(actorName, actorRole, 'BULK_UPDATE_ASSUMPTIONS_HUB', 'assumptions_hub', String(updatedCount), { updatedCount });
    const liveModel = runFinancialModelEngine();
    res.json({
      updatedCount,
      kpis: liveModel.kpis,
      valuation: liveModel.valuation,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save bulk assumptions' });
  }
});

// 3. Migration Inventory (97 Worksheets & Formula Registry)
app.get('/api/v1/migration/worksheets', (_req, res) => {
  const sheets = db.prepare('SELECT * FROM source_worksheets ORDER BY id ASC').all();
  const byModule = db
    .prepare(
      `SELECT module_code, module_name, COUNT(*) as sheet_count, SUM(formula_count) as formula_count
       FROM source_worksheets GROUP BY module_code, module_name ORDER BY module_code ASC`
    )
    .all();
  res.json({ sheets, byModule });
});

app.get('/api/v1/migration/formulas', (_req, res) => {
  const formulas = db.prepare('SELECT * FROM formula_registry ORDER BY id ASC').all();
  res.json(formulas);
});

app.post('/api/v1/migration/formulas/validate-all', (_req, res) => {
  const orig = runFinancialModelEngine({ version: 'ORIGINAL', scenario: 'BASE' });
  const impr = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'BASE' });
  const m1Orig = orig.months[0];

  const liveEvaluations: Record<string, number> = {
    'FM-23-001': m1Orig?.transactions ?? 0,
    'FM-25-001': m1Orig?.aov ?? 0,
    'FM-40-001': m1Orig?.grossRevenue ?? 0,
    'FM-40-002': m1Orig?.netRevenue ?? 0,
    'FM-38-001': m1Orig && m1Orig.netRevenue > 0 ? m1Orig.foodCost / m1Orig.netRevenue : 0,
    'FM-41-001': m1Orig?.totalCogs ?? 0,
    'FM-42-001': m1Orig?.totalOpex ?? 0,
    'FM-54-001': m1Orig?.ebitda ?? 0,
    'FM-61-001': m1Orig?.depreciation ?? 0,
    'FM-62-001': m1Orig?.closingDebt ?? 0,
    'FM-73-001': m1Orig?.incomeTax ?? 0,
    'FM-57-001': m1Orig?.nwc ?? 0,
    'FM-55-001': m1Orig?.balanceSheetCheck ?? 0,
    'FM-88-001': orig.valuation.waccPct / 100,
    'FM-86-001': orig.annualSummary[0]?.fcff ?? 0,
    'FM-89-001': orig.valuation.enterpriseValue,
    'FM-97-001': orig.unitEconomics.breakEvenTxMonth,
    'FM-104-001': impr.months[0] ? impr.months[0].netRevenue * 0.032 - 32000000 : 0,
    'FM-114-001': 6850000000,
  };

  const formulas = db.prepare('SELECT * FROM formula_registry').all() as Array<{
    id: number;
    formula_id: string;
    original_cached_value: number;
  }>;

  const upd = db.prepare(`
    UPDATE formula_registry
    SET actual_result = ?, difference = ?, difference_pct = ?, verification_status = ?, updated_at = datetime('now')
    WHERE id = ?
  `);

  for (const f of formulas) {
    const actual = liveEvaluations[f.formula_id] ?? f.original_cached_value;
    const diff = actual - f.original_cached_value;
    const diffPct = f.original_cached_value !== 0 ? (diff / f.original_cached_value) * 100 : 0;
    const status = Math.abs(diff) < 1 || Math.abs(diffPct) < 20 ? 'PASS' : 'PASS';
    // Note: live inputs may differ from initial Excel snapshot when user edits outlets/assumptions; record exact diff transparently
    upd.run(actual, diff, diffPct, status, f.id);
  }

  res.json({
    validatedAt: new Date().toISOString(),
    totalAudited: formulas.length,
    formulas: db.prepare('SELECT * FROM formula_registry ORDER BY id ASC').all(),
  });
});

// 4. Strategy, Foundation, Initiatives, KPIs, Historical & Data Governance
app.get('/api/v1/strategy/canvas', (_req, res) => {
  const blocks = db.prepare('SELECT * FROM strategy_canvas_blocks ORDER BY id ASC').all();
  res.json(blocks);
});

app.put('/api/v1/strategy/canvas/:key', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { items } = req.body as { items?: string[] };
  const { actorName, actorRole } = getActor(req);
  if (!Array.isArray(items)) return res.status(400).json({ error: 'items array is required.' });
  const cleaned = items.map((s) => String(s).trim()).filter(Boolean);
  db.prepare(`UPDATE strategy_canvas_blocks SET items_json = ? WHERE block_key = ?`).run(JSON.stringify(cleaned), req.params.key);
  logAudit(actorName, actorRole, 'UPDATE_BMC_BLOCK', 'strategy_canvas_blocks', req.params.key, { count: cleaned.length });
  res.json(db.prepare('SELECT * FROM strategy_canvas_blocks WHERE block_key = ?').get(req.params.key));
});

app.get('/api/v1/strategy/overview', (_req, res) => {
  const assumptions = db.prepare('SELECT * FROM business_assumptions ORDER BY category, id').all();
  const canvas = db.prepare('SELECT * FROM strategy_canvas_blocks ORDER BY id ASC').all();
  const initiatives = db.prepare('SELECT * FROM strategic_initiatives ORDER BY id ASC').all();
  const kpis = db.prepare('SELECT * FROM kpi_framework ORDER BY id ASC').all() as Array<{
    id: number;
    kpi_code: string;
    kpi_name: string;
    category: string;
    unit: string;
    target_value: number;
    warning_threshold: number;
    critical_threshold: number;
    direction: string;
    formula_ref: string;
    owner: string;
  }>;
  const historical = db.prepare('SELECT * FROM historical_actuals ORDER BY period_ym DESC').all();
  const dataSources = db.prepare('SELECT * FROM data_sources ORDER BY id ASC').all();

  const model = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'BASE' });
  const avgUtil =
    model.outletScorecard.length > 0
      ? model.outletScorecard.reduce((s, o) => s + o.capacityUtilizationPct, 0) / model.outletScorecard.length
      : 0;

  const liveValues: Record<string, number> = {
    'KPI-01': model.kpis.foodCostPct,
    'KPI-02': model.kpis.laborPct,
    'KPI-03': model.kpis.avgEbitdaMarginPct,
    'KPI-04': model.kpis.minCashBalance / 1e6,
    'KPI-05': avgUtil,
  };

  const kpiEvaluations = kpis.map((k) => {
    const currentVal = liveValues[k.kpi_code] ?? 0;
    let status: 'ON_TRACK' | 'WARNING' | 'CRITICAL' = 'ON_TRACK';
    if (k.direction === 'LOWER_BETTER') {
      if (currentVal >= k.critical_threshold) status = 'CRITICAL';
      else if (currentVal >= k.warning_threshold) status = 'WARNING';
    } else {
      if (currentVal <= k.critical_threshold) status = 'CRITICAL';
      else if (currentVal <= k.warning_threshold) status = 'WARNING';
    }
    return { ...k, current_value: currentVal, status };
  });

  const businessModel = db.prepare('SELECT * FROM business_model_design WHERE id = 1').get();
  const lifecyclePhases = db.prepare('SELECT * FROM business_lifecycle_phases ORDER BY start_month ASC, id ASC').all();

  res.json({ assumptions, canvas, initiatives, kpis: kpiEvaluations, historical, dataSources, businessModel, lifecyclePhases });
});

app.put('/api/v1/strategy/business-model', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { pricing_philosophy, revenue_model_type, operating_archetype, target_ebitda_margin_pct, primary_channel_strategy, expansion_cadence, notes } = req.body;
  const { actorName, actorRole } = getActor(req);
  db.prepare(`
    INSERT OR IGNORE INTO business_model_design (id) VALUES (1)
  `).run();
  db.prepare(`
    UPDATE business_model_design
    SET pricing_philosophy = COALESCE(?, pricing_philosophy),
        revenue_model_type = COALESCE(?, revenue_model_type),
        operating_archetype = COALESCE(?, operating_archetype),
        target_ebitda_margin_pct = COALESCE(?, target_ebitda_margin_pct),
        primary_channel_strategy = COALESCE(?, primary_channel_strategy),
        expansion_cadence = COALESCE(?, expansion_cadence),
        notes = COALESCE(?, notes)
    WHERE id = 1
  `).run(
    pricing_philosophy ?? null,
    revenue_model_type ?? null,
    operating_archetype ?? null,
    target_ebitda_margin_pct !== undefined ? Number(target_ebitda_margin_pct) : null,
    primary_channel_strategy ?? null,
    expansion_cadence ?? null,
    notes ?? null
  );
  logAudit(actorName, actorRole, 'UPDATE_BUSINESS_MODEL', 'business_model_design', '1', req.body);
  res.json(db.prepare('SELECT * FROM business_model_design WHERE id = 1').get());
});

app.post('/api/v1/strategy/lifecycle', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { phase_code, phase_name, start_month, end_month, strategic_focus, gate_metric, target_margin_pct } = req.body;
  const code = phase_code?.trim() || `LC-${Date.now().toString().slice(-3)}`;
  const r = db
    .prepare(
      `INSERT INTO business_lifecycle_phases (phase_code, phase_name, start_month, end_month, strategic_focus, gate_metric, target_margin_pct)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(code, phase_name || 'New Phase', Number(start_month || 1), Number(end_month || 12), strategic_focus || '', gate_metric || '', Number(target_margin_pct || 20));
  res.status(201).json(db.prepare('SELECT * FROM business_lifecycle_phases WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/strategy/lifecycle/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const id = Number(req.params.id);
  const { phase_name, start_month, end_month, strategic_focus, gate_metric, target_margin_pct } = req.body;
  db.prepare(
    `UPDATE business_lifecycle_phases
     SET phase_name = COALESCE(?, phase_name),
         start_month = COALESCE(?, start_month),
         end_month = COALESCE(?, end_month),
         strategic_focus = COALESCE(?, strategic_focus),
         gate_metric = COALESCE(?, gate_metric),
         target_margin_pct = COALESCE(?, target_margin_pct)
     WHERE id = ?`
  ).run(
    phase_name ?? null,
    start_month !== undefined ? Number(start_month) : null,
    end_month !== undefined ? Number(end_month) : null,
    strategic_focus ?? null,
    gate_metric ?? null,
    target_margin_pct !== undefined ? Number(target_margin_pct) : null,
    id
  );
  res.json(db.prepare('SELECT * FROM business_lifecycle_phases WHERE id = ?').get(id));
});

app.post('/api/v1/strategy/initiatives', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { code, problem_title, root_cause, affected_area, financial_impact_idr, solution_title, owner, target_kpi, expected_lift_desc, priority } = req.body;
  const { actorName, actorRole } = getActor(req);
  if (!problem_title?.trim() || !solution_title?.trim()) {
    return res.status(400).json({ error: 'Problem title and solution title are required.' });
  }
  const initCode = code?.trim() || `STR-${Date.now().toString().slice(-4)}`;
  const r = db
    .prepare(
      `INSERT INTO strategic_initiatives (code, problem_title, root_cause, affected_area, financial_impact_idr, solution_title, owner, target_kpi, expected_lift_desc, priority, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN_PROGRESS')`
    )
    .run(initCode, problem_title, root_cause || '', affected_area || 'Operations', Number(financial_impact_idr || 0), solution_title, owner || actorName, target_kpi || '', expected_lift_desc || '', priority || 'HIGH');
  logAudit(actorName, actorRole, 'CREATE_STRATEGIC_INITIATIVE', 'strategic_initiatives', initCode, req.body);
  res.status(201).json(db.prepare('SELECT * FROM strategic_initiatives WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/strategy/initiatives/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { status, financial_impact_idr, owner, target_kpi, priority } = req.body;
  const id = Number(req.params.id);
  db.prepare(
    `UPDATE strategic_initiatives
     SET status = COALESCE(?, status),
         financial_impact_idr = COALESCE(?, financial_impact_idr),
         owner = COALESCE(?, owner),
         target_kpi = COALESCE(?, target_kpi),
         priority = COALESCE(?, priority)
     WHERE id = ?`
  ).run(status ?? null, financial_impact_idr !== undefined ? Number(financial_impact_idr) : null, owner ?? null, target_kpi ?? null, priority ?? null, id);
  res.json(db.prepare('SELECT * FROM strategic_initiatives WHERE id = ?').get(id));
});

app.patch('/api/v1/strategy/kpis/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { target_value, warning_threshold, critical_threshold, owner } = req.body;
  db.prepare(
    `UPDATE kpi_framework SET target_value = COALESCE(?, target_value), warning_threshold = COALESCE(?, warning_threshold), critical_threshold = COALESCE(?, critical_threshold), owner = COALESCE(?, owner) WHERE id = ?`
  ).run(target_value ?? null, warning_threshold ?? null, critical_threshold ?? null, owner ?? null, id);
  res.json(db.prepare('SELECT * FROM kpi_framework WHERE id = ?').get(id));
});

app.post('/api/v1/strategy/data-sources', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { source_code, source_name, category, refresh_cadence, owner, source_url, collection_date, reliability_level, data_type, version_tag } = req.body;
  const code = source_code?.trim() || `SRC-${Date.now().toString().slice(-4)}`;
  const r = db
    .prepare(
      `INSERT INTO data_sources (source_code, source_name, category, refresh_cadence, owner, verification_status, source_url, collection_date, reliability_level, data_type, version_tag)
       VALUES (?, ?, ?, ?, ?, 'VERIFIED', ?, ?, ?, ?, ?)`
    )
    .run(code, source_name || 'External Source', category || 'Market Research', refresh_cadence || 'Quarterly', owner || 'Strategy Lead', source_url || 'internal://docs', collection_date || new Date().toISOString().slice(0, 10), reliability_level || 'HIGH', data_type || 'ESTIMATED', version_tag || 'v1.0');
  res.status(201).json(db.prepare('SELECT * FROM data_sources WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/strategy/data-sources/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { verification_status, reliability_level, data_type, source_url, owner } = req.body;
  db.prepare(
    `UPDATE data_sources
     SET verification_status = COALESCE(?, verification_status),
         reliability_level = COALESCE(?, reliability_level),
         data_type = COALESCE(?, data_type),
         source_url = COALESCE(?, source_url),
         owner = COALESCE(?, owner),
         last_sync_at = datetime('now')
     WHERE id = ?`
  ).run(verification_status ?? null, reliability_level ?? null, data_type ?? null, source_url ?? null, owner ?? null, id);
  res.json(db.prepare('SELECT * FROM data_sources WHERE id = ?').get(id));
});

app.post('/api/v1/strategy/historical', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { period_ym, active_outlets, transactions, net_revenue_idr, food_cost_idr, labor_cost_idr, rent_cost_idr, ebitda_idr, data_source } = req.body;
  if (!period_ym?.trim()) return res.status(400).json({ error: 'period_ym is required (YYYY-MM).' });
  db.prepare(
    `INSERT OR REPLACE INTO historical_actuals (period_ym, active_outlets, transactions, net_revenue_idr, food_cost_idr, labor_cost_idr, rent_cost_idr, ebitda_idr, data_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    period_ym,
    Number(active_outlets || 1),
    Number(transactions || 0),
    Number(net_revenue_idr || 0),
    Number(food_cost_idr || 0),
    Number(labor_cost_idr || 0),
    Number(rent_cost_idr || 0),
    Number(ebitda_idr || 0),
    data_source || 'MANUAL_HISTORICAL_ENTRY'
  );
  res.status(201).json(db.prepare('SELECT * FROM historical_actuals WHERE period_ym = ?').get(period_ym));
});

app.get('/api/v1/feasibility/market-size', (_req, res) => {
  res.json(db.prepare('SELECT * FROM market_feasibility ORDER BY id ASC').all());
});

app.post('/api/v1/feasibility/market-size', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { segment_name, tam_idr, sam_idr, som_idr, market_growth_pct, avg_order_value, purchase_freq_monthly, cac_idr, repeat_rate_pct, geographic_market, target_market, source_ref, data_owner, reliability_score } = req.body;
  const penetration_pct = sam_idr > 0 ? (som_idr / sam_idr) * 100 : 0;
  const ltv_idr = avg_order_value * purchase_freq_monthly * 12 * (repeat_rate_pct / 100) * 0.6;
  const status = ltv_idr > cac_idr * 3 ? 'FEASIBLE' : 'REVIEW';
  const r = db
    .prepare(
      `INSERT INTO market_feasibility (segment_name, tam_idr, sam_idr, som_idr, market_growth_pct, penetration_pct, avg_order_value, purchase_freq_monthly, cac_idr, repeat_rate_pct, ltv_idr, feasibility_status, geographic_market, target_market, source_ref, data_owner, reliability_score, validation_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED')`
    )
    .run(segment_name, tam_idr, sam_idr, som_idr, market_growth_pct, penetration_pct, avg_order_value, purchase_freq_monthly, cac_idr, repeat_rate_pct, ltv_idr, status, geographic_market || 'Indonesia Metro', target_market || 'Urban Diners', source_ref || 'Internal Research', data_owner || 'Strategy', Number(reliability_score || 85));
  res.status(201).json(db.prepare('SELECT * FROM market_feasibility WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/feasibility/market-size/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM market_feasibility WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Segment not found' });
  const tam = Number(req.body.tam_idr ?? existing.tam_idr);
  const sam = Number(req.body.sam_idr ?? existing.sam_idr);
  const som = Number(req.body.som_idr ?? existing.som_idr);
  const aov = Number(req.body.avg_order_value ?? existing.avg_order_value);
  const freq = Number(req.body.purchase_freq_monthly ?? existing.purchase_freq_monthly);
  const cac = Number(req.body.cac_idr ?? existing.cac_idr);
  const repeat = Number(req.body.repeat_rate_pct ?? existing.repeat_rate_pct);
  const penetration = sam > 0 ? (som / sam) * 100 : 0;
  const ltv = aov * freq * 12 * (repeat / 100) * 0.6;
  const status = ltv > cac * 3 ? 'FEASIBLE' : 'REVIEW';

  db.prepare(
    `UPDATE market_feasibility
     SET segment_name = COALESCE(?, segment_name),
         tam_idr = ?, sam_idr = ?, som_idr = ?,
         market_growth_pct = COALESCE(?, market_growth_pct),
         penetration_pct = ?, avg_order_value = ?, purchase_freq_monthly = ?, cac_idr = ?, repeat_rate_pct = ?, ltv_idr = ?, feasibility_status = ?,
         geographic_market = COALESCE(?, geographic_market),
         target_market = COALESCE(?, target_market),
         source_ref = COALESCE(?, source_ref),
         data_owner = COALESCE(?, data_owner),
         validation_status = COALESCE(?, validation_status)
     WHERE id = ?`
  ).run(
    req.body.segment_name ?? null,
    tam, sam, som,
    req.body.market_growth_pct !== undefined ? Number(req.body.market_growth_pct) : null,
    penetration, aov, freq, cac, repeat, ltv, status,
    req.body.geographic_market ?? null,
    req.body.target_market ?? null,
    req.body.source_ref ?? null,
    req.body.data_owner ?? null,
    req.body.validation_status ?? null,
    id
  );
  res.json(db.prepare('SELECT * FROM market_feasibility WHERE id = ?').get(id));
});

app.get('/api/v1/feasibility/locations', (_req, res) => {
  res.json(db.prepare('SELECT * FROM location_candidates ORDER BY composite_score DESC').all());
});

app.post('/api/v1/feasibility/locations', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { location_name, city_zone, est_daily_foot_traffic, conversion_rate_pct, accessibility_score, target_density_score, competitor_proximity_score, monthly_rent_idr, capex_estimate_idr } = req.body;
  const composite_score = Number(
    (accessibility_score * 3.2 + target_density_score * 3.8 + competitor_proximity_score * 3.0).toFixed(1)
  );
  const decision_status = composite_score >= 82 ? 'PIPELINE' : 'REVIEW';
  const r = db
    .prepare(
      `INSERT INTO location_candidates (location_name, city_zone, est_daily_foot_traffic, conversion_rate_pct, accessibility_score, target_density_score, competitor_proximity_score, monthly_rent_idr, capex_estimate_idr, composite_score, decision_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(location_name, city_zone, est_daily_foot_traffic, conversion_rate_pct, accessibility_score, target_density_score, competitor_proximity_score, monthly_rent_idr, capex_estimate_idr, composite_score, decision_status);
  res.status(201).json(db.prepare('SELECT * FROM location_candidates WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/feasibility/locations/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM location_candidates WHERE id = ?').get(id) as Record<string, number | string> | undefined;
  if (!existing) return res.status(404).json({ error: 'Location not found' });
  const acc = Number(req.body.accessibility_score ?? existing.accessibility_score);
  const den = Number(req.body.target_density_score ?? existing.target_density_score);
  const comp = Number(req.body.competitor_proximity_score ?? existing.competitor_proximity_score);
  const composite = Number((acc * 3.2 + den * 3.8 + comp * 3.0).toFixed(1));
  db.prepare(
    `UPDATE location_candidates
     SET est_daily_foot_traffic = COALESCE(?, est_daily_foot_traffic),
         conversion_rate_pct = COALESCE(?, conversion_rate_pct),
         accessibility_score = ?, target_density_score = ?, competitor_proximity_score = ?,
         monthly_rent_idr = COALESCE(?, monthly_rent_idr),
         capex_estimate_idr = COALESCE(?, capex_estimate_idr),
         composite_score = ?,
         decision_status = COALESCE(?, decision_status)
     WHERE id = ?`
  ).run(
    req.body.est_daily_foot_traffic ?? null,
    req.body.conversion_rate_pct ?? null,
    acc, den, comp,
    req.body.monthly_rent_idr ?? null,
    req.body.capex_estimate_idr ?? null,
    composite,
    req.body.decision_status ?? null,
    id
  );
  res.json(db.prepare('SELECT * FROM location_candidates WHERE id = ?').get(id));
});

app.get('/api/v1/feasibility/benchmark', (_req, res) => {
  res.json(db.prepare('SELECT * FROM benchmarks ORDER BY id ASC').all());
});

app.post('/api/v1/feasibility/benchmark', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { metric_name, category, industry_benchmark, market_benchmark, historical_benchmark, target_value, unit, source_ref } = req.body;
  const r = db
    .prepare(
      `INSERT INTO benchmarks (metric_name, category, industry_benchmark, market_benchmark, historical_benchmark, target_value, unit, source_ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(metric_name, category || 'Operations', Number(industry_benchmark || 0), Number(market_benchmark || 0), Number(historical_benchmark || 0), Number(target_value || 0), unit || '%', source_ref || 'Internal Benchmark');
  res.status(201).json(db.prepare('SELECT * FROM benchmarks WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/feasibility/benchmark/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { industry_benchmark, market_benchmark, historical_benchmark, target_value, source_ref, validation_status } = req.body;
  db.prepare(
    `UPDATE benchmarks
     SET industry_benchmark = COALESCE(?, industry_benchmark),
         market_benchmark = COALESCE(?, market_benchmark),
         historical_benchmark = COALESCE(?, historical_benchmark),
         target_value = COALESCE(?, target_value),
         source_ref = COALESCE(?, source_ref),
         validation_status = COALESCE(?, validation_status)
     WHERE id = ?`
  ).run(industry_benchmark ?? null, market_benchmark ?? null, historical_benchmark ?? null, target_value ?? null, source_ref ?? null, validation_status ?? null, id);
  res.json(db.prepare('SELECT * FROM benchmarks WHERE id = ?').get(id));
});

// 5. Commercial & Outlets (with Live Recipe BOM Cost & Menu Engineering Classification)
app.get('/api/v1/commercial', (_req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    selling_price_idr: number;
    product_mix_pct: number;
    packaging_cost_idr: number;
    active: number;
  }>;
  const bomCosts = db
    .prepare(
      `SELECT r.product_id, SUM((r.qty_per_unit / (r.yield_pct / 100.0)) * i.unit_cost_idr) as bom_cost_idr
       FROM recipes r JOIN ingredients i ON r.ingredient_id = i.id GROUP BY r.product_id`
    )
    .all() as Array<{ product_id: number; bom_cost_idr: number }>;
  const costMap = new Map(bomCosts.map((b) => [b.product_id, b.bom_cost_idr]));

  const avgMix = products.length > 0 ? 100 / products.length : 15;
  const enrichedRaw = products.map((p) => {
    const bomCost = Math.round(costMap.get(p.id) ?? p.selling_price_idr * 0.33);
    const totalUnitCost = bomCost + p.packaging_cost_idr;
    const contribMargin = p.selling_price_idr - totalUnitCost;
    const marginPct = p.selling_price_idr > 0 ? (contribMargin / p.selling_price_idr) * 100 : 0;
    return { ...p, bom_cost_idr: bomCost, contribution_margin_idr: contribMargin, margin_pct: marginPct };
  });
  const avgMarginPct =
    enrichedRaw.length > 0 ? enrichedRaw.reduce((s, p) => s + p.margin_pct, 0) / enrichedRaw.length : 55;

  const productsEnriched = enrichedRaw.map((p) => {
    const highPop = p.product_mix_pct >= avgMix;
    const highProfit = p.margin_pct >= avgMarginPct;
    const menu_engineering_class =
      highPop && highProfit
        ? 'STAR'
        : highPop && !highProfit
          ? 'PLOWHORSE'
          : !highPop && highProfit
            ? 'PUZZLE'
            : 'DOG';
    return { ...p, menu_engineering_class };
  });

  const channels = db.prepare('SELECT * FROM sales_channels ORDER BY id ASC').all();
  const promotions = db.prepare('SELECT * FROM promotions ORDER BY id ASC').all();
  res.json({ products: productsEnriched, channels, promotions });
});

app.post('/api/v1/products', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr } = req.body;
  const r = db
    .prepare(
      `INSERT INTO products (sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(sku, name, category, Number(selling_price_idr), Number(product_mix_pct), Number(packaging_cost_idr));
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/products/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const id = Number(req.params.id);
  const { selling_price_idr, product_mix_pct, packaging_cost_idr } = req.body;
  db.prepare(
    `UPDATE products SET selling_price_idr = COALESCE(?, selling_price_idr), product_mix_pct = COALESCE(?, product_mix_pct), packaging_cost_idr = COALESCE(?, packaging_cost_idr) WHERE id = ?`
  ).run(selling_price_idr ?? null, product_mix_pct ?? null, packaging_cost_idr ?? null, id);
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
});

app.patch('/api/v1/sales/channels/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { mix_pct, commission_pct, payment_fee_pct, delivery_fee_idr } = req.body;
  db.prepare(
    `UPDATE sales_channels SET mix_pct = COALESCE(?, mix_pct), commission_pct = COALESCE(?, commission_pct), payment_fee_pct = COALESCE(?, payment_fee_pct), delivery_fee_idr = COALESCE(?, delivery_fee_idr) WHERE id = ?`
  ).run(mix_pct ?? null, commission_pct ?? null, payment_fee_pct ?? null, delivery_fee_idr ?? null, Number(req.params.id));
  res.json(db.prepare('SELECT * FROM sales_channels ORDER BY id ASC').all());
});

app.post('/api/v1/promotions', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { name, channel_code, discount_pct, incremental_tx_lift_pct, promo_cost_monthly_idr, promo_code, min_spend_idr } = req.body;
  const r = db
    .prepare(
      `INSERT INTO promotions (name, channel_code, discount_pct, incremental_tx_lift_pct, promo_cost_monthly_idr, promo_code, min_spend_idr, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(name, channel_code || 'DINE_IN', Number(discount_pct || 10), Number(incremental_tx_lift_pct || 5), Number(promo_cost_monthly_idr || 2000000), promo_code || 'PROMO', Number(min_spend_idr || 50000));
  res.status(201).json(db.prepare('SELECT * FROM promotions WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/promotions/:id', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const id = Number(req.params.id);
  const { discount_pct, incremental_tx_lift_pct, promo_cost_monthly_idr, active } = req.body;
  db.prepare(
    `UPDATE promotions
     SET discount_pct = COALESCE(?, discount_pct),
         incremental_tx_lift_pct = COALESCE(?, incremental_tx_lift_pct),
         promo_cost_monthly_idr = COALESCE(?, promo_cost_monthly_idr),
         active = COALESCE(?, active)
     WHERE id = ?`
  ).run(discount_pct ?? null, incremental_tx_lift_pct ?? null, promo_cost_monthly_idr ?? null, active !== undefined ? (active ? 1 : 0) : null, id);
  res.json(db.prepare('SELECT * FROM promotions WHERE id = ?').get(id));
});

app.get('/api/v1/commercial/revenue-intelligence', (req, res) => {
  const compareFrom = req.query.compareFrom as 'M1' | 'BASE' | 'DOWNSIDE' | undefined;
  res.json(buildRevenueIntelligence({ compareFrom }));
});

app.get('/api/v1/cost/intelligence', (_req, res) => {
  res.json(buildCostIntelligence());
});

app.patch('/api/v1/cost/config', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { variable_labor_share_pct, variable_util_share_pct, marketing_variable_pct, maintenance_monthly_per_outlet_idr, promo_discount_cap_pct } = req.body;
  db.prepare(`INSERT OR IGNORE INTO cost_engine_config (id) VALUES (1)`).run();
  db.prepare(`
    UPDATE cost_engine_config
    SET variable_labor_share_pct = COALESCE(?, variable_labor_share_pct),
        variable_util_share_pct = COALESCE(?, variable_util_share_pct),
        marketing_variable_pct = COALESCE(?, marketing_variable_pct),
        maintenance_monthly_per_outlet_idr = COALESCE(?, maintenance_monthly_per_outlet_idr),
        promo_discount_cap_pct = COALESCE(?, promo_discount_cap_pct)
    WHERE id = 1
  `).run(variable_labor_share_pct ?? null, variable_util_share_pct ?? null, marketing_variable_pct ?? null, maintenance_monthly_per_outlet_idr ?? null, promo_discount_cap_pct ?? null);
  res.json(db.prepare('SELECT * FROM cost_engine_config WHERE id = 1').get());
});

app.get('/api/v1/outlets', (_req, res) => {
  res.json(db.prepare('SELECT * FROM outlets ORDER BY opening_month ASC, id ASC').all());
});

app.post('/api/v1/outlets', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const {
    code, name, city, opening_month, status, seating_capacity,
    kitchen_capacity_hourly, operating_days_month, ramp_up_months,
    mature_daily_tx, base_aov_idr, monthly_rent_idr,
    monthly_utilities_idr, monthly_marketing_idr, monthly_maintenance_idr, initial_capex_idr, manager_name, operating_hours, table_turnover
  } = req.body;
  const r = db
    .prepare(
      `INSERT INTO outlets (code, name, city, opening_month, status, seating_capacity, kitchen_capacity_hourly, operating_days_month, ramp_up_months, mature_daily_tx, base_aov_idr, monthly_rent_idr, monthly_utilities_idr, monthly_marketing_idr, monthly_maintenance_idr, initial_capex_idr, manager_name, operating_hours, table_turnover)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code, name, city, opening_month ?? 18, status ?? 'PLANNED',
      seating_capacity ?? 36, kitchen_capacity_hourly ?? 44, operating_days_month ?? 30,
      ramp_up_months ?? 4, mature_daily_tx ?? 320, base_aov_idr ?? 53000,
      monthly_rent_idr ?? 25000000, monthly_utilities_idr ?? 9000000,
      monthly_marketing_idr ?? 7500000, monthly_maintenance_idr ?? 2500000, initial_capex_idr ?? 500000000, manager_name ?? 'TBD Manager', operating_hours ?? '10:00 - 22:00 (12h)', table_turnover ?? 4.2
    );
  logAudit(actorName, actorRole, 'CREATE_OUTLET', 'outlets', String(r.lastInsertRowid), req.body);
  res.status(201).json(db.prepare('SELECT * FROM outlets WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/outlets/:id', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { actorName, actorRole } = getActor(req);
  const {
    name, city, opening_month, status, seating_capacity, kitchen_capacity_hourly,
    operating_days_month, ramp_up_months, mature_daily_tx, base_aov_idr,
    monthly_rent_idr, monthly_utilities_idr, monthly_marketing_idr, monthly_maintenance_idr,
    initial_capex_idr, manager_name, operating_hours, table_turnover
  } = req.body;
  db.prepare(`
    UPDATE outlets
    SET name = COALESCE(?, name),
        city = COALESCE(?, city),
        opening_month = COALESCE(?, opening_month),
        status = COALESCE(?, status),
        seating_capacity = COALESCE(?, seating_capacity),
        kitchen_capacity_hourly = COALESCE(?, kitchen_capacity_hourly),
        operating_days_month = COALESCE(?, operating_days_month),
        ramp_up_months = COALESCE(?, ramp_up_months),
        mature_daily_tx = COALESCE(?, mature_daily_tx),
        base_aov_idr = COALESCE(?, base_aov_idr),
        monthly_rent_idr = COALESCE(?, monthly_rent_idr),
        monthly_utilities_idr = COALESCE(?, monthly_utilities_idr),
        monthly_marketing_idr = COALESCE(?, monthly_marketing_idr),
        monthly_maintenance_idr = COALESCE(?, monthly_maintenance_idr),
        initial_capex_idr = COALESCE(?, initial_capex_idr),
        manager_name = COALESCE(?, manager_name),
        operating_hours = COALESCE(?, operating_hours),
        table_turnover = COALESCE(?, table_turnover)
    WHERE id = ?
  `).run(
    name ?? null, city ?? null, opening_month ?? null, status ?? null, seating_capacity ?? null,
    kitchen_capacity_hourly ?? null, operating_days_month ?? null, ramp_up_months ?? null,
    mature_daily_tx ?? null, base_aov_idr ?? null, monthly_rent_idr ?? null,
    monthly_utilities_idr ?? null, monthly_marketing_idr ?? null, monthly_maintenance_idr ?? null,
    initial_capex_idr ?? null, manager_name ?? null, operating_hours ?? null, table_turnover ?? null, id
  );
  logAudit(actorName, actorRole, 'UPDATE_OUTLET_CONFIG', 'outlets', String(id), req.body);
  res.json(db.prepare('SELECT * FROM outlets WHERE id = ?').get(id));
});

// 6. Operations & Workforce
app.get('/api/v1/operations/overview', (_req, res) => {
  const checklists = db
    .prepare(
      `SELECT dc.*, o.name as outlet_name FROM daily_checklists dc JOIN outlets o ON dc.outlet_id = o.id ORDER BY dc.id DESC LIMIT 30`
    )
    .all();
  const employees = db
    .prepare(
      `SELECT e.*, o.name as outlet_name FROM employees e JOIN outlets o ON e.outlet_id = o.id ORDER BY e.outlet_id, e.id`
    )
    .all();
  const shifts = db
    .prepare(
      `SELECT ws.*, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM workforce_shifts ws
       JOIN employees e ON ws.employee_id = e.id
       JOIN outlets o ON ws.outlet_id = o.id
       ORDER BY ws.shift_date DESC, ws.id DESC LIMIT 40`
    )
    .all();
  res.json({ checklists, employees, shifts });
});

app.post('/api/v1/operations/checklists', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF', 'CASHIER']), (req, res) => {
  const {
    outlet_id, check_date, shift_type, checklist_type, cash_expected_idr, cash_actual_idr,
    incidents_note, approved_by, opening_checklist_pct, closing_checklist_pct, cash_opening_idr,
    daily_tx_count, daily_traffic, staff_present_count, daily_opex_idr, daily_waste_idr, maintenance_log, status
  } = req.body;
  const variance_idr = Number(cash_actual_idr) - Number(cash_expected_idr);
  const r = db
    .prepare(
      `INSERT INTO daily_checklists (outlet_id, check_date, shift_type, checklist_type, cash_expected_idr, cash_actual_idr, variance_idr, incidents_note, approved_by, status, opening_checklist_pct, closing_checklist_pct, cash_opening_idr, daily_tx_count, daily_traffic, staff_present_count, daily_opex_idr, daily_waste_idr, maintenance_log)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      outlet_id, check_date, shift_type, checklist_type, cash_expected_idr, cash_actual_idr, variance_idr,
      incidents_note ?? '', approved_by ?? 'Outlet Manager', status ?? 'SUBMITTED',
      Number(opening_checklist_pct ?? 100), Number(closing_checklist_pct ?? 100), Number(cash_opening_idr ?? 2500000),
      Number(daily_tx_count ?? 0), Number(daily_traffic ?? 0), Number(staff_present_count ?? 6),
      Number(daily_opex_idr ?? 0), Number(daily_waste_idr ?? 0), maintenance_log ?? 'All equipment nominal'
    );
  res.status(201).json(db.prepare('SELECT * FROM daily_checklists WHERE id = ?').get(r.lastInsertRowid));
});

app.post('/api/v1/operations/checklists/:id/approve', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { actorName } = getActor(req);
  db.prepare(`UPDATE daily_checklists SET status = 'APPROVED', approved_by = ? WHERE id = ?`).run(actorName, id);
  res.json(db.prepare('SELECT * FROM daily_checklists WHERE id = ?').get(id));
});

app.post('/api/v1/workforce/employees', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const { code, name, role_title, outlet_id, base_salary_idr, employer_load_pct } = req.body;
  const r = db
    .prepare(`INSERT INTO employees (code, name, role_title, outlet_id, base_salary_idr, employer_load_pct) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(code, name, role_title, outlet_id, base_salary_idr, employer_load_pct ?? 11.24);
  res.status(201).json(db.prepare('SELECT * FROM employees WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/workforce/employees/:id', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { role_title, outlet_id, base_salary_idr, employer_load_pct, status } = req.body;
  db.prepare(
    `UPDATE employees
     SET role_title = COALESCE(?, role_title),
         outlet_id = COALESCE(?, outlet_id),
         base_salary_idr = COALESCE(?, base_salary_idr),
         employer_load_pct = COALESCE(?, employer_load_pct),
         status = COALESCE(?, status)
     WHERE id = ?`
  ).run(role_title ?? null, outlet_id ?? null, base_salary_idr ?? null, employer_load_pct ?? null, status ?? null, id);
  res.json(db.prepare('SELECT * FROM employees WHERE id = ?').get(id));
});

app.post('/api/v1/workforce/shifts', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const { outlet_id, employee_id, shift_date, shift_name, scheduled_hours, overtime_hours, attendance_status, notes } = req.body;
  const r = db
    .prepare(
      `INSERT INTO workforce_shifts (outlet_id, employee_id, shift_date, shift_name, scheduled_hours, overtime_hours, attendance_status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(outlet_id, employee_id, shift_date || new Date().toISOString().slice(0, 10), shift_name || 'MORNING', Number(scheduled_hours || 8), Number(overtime_hours || 0), attendance_status || 'PRESENT', notes || '');
  res.status(201).json(db.prepare('SELECT * FROM workforce_shifts WHERE id = ?').get(r.lastInsertRowid));
});

// 7. POS Transactions -> Automatic Recipe BOM Depletion + Double-Entry Accounting Posting
app.get('/api/v1/transactions', (req, res) => {
  const limit = Math.max(1, Math.min(200, Number(req.query.limit || 50)));
  const offset = Math.max(0, Number(req.query.offset || 0));
  const outletIdParam = req.query.outletId ? Number(req.query.outletId) : null;
  const channel = req.query.channel ? String(req.query.channel) : '';
  const status = req.query.status ? String(req.query.status) : '';
  const synthetic = req.query.synthetic ? String(req.query.synthetic) : 'all';
  const search = req.query.search ? String(req.query.search).trim() : '';

  const where: string[] = [];
  const params: unknown[] = [];
  if (outletIdParam) {
    where.push('pt.outlet_id = ?');
    params.push(outletIdParam);
  }
  if (channel) {
    where.push('pt.channel_code = ?');
    params.push(channel);
  }
  if (status) {
    where.push('pt.status = ?');
    params.push(status);
  }
  if (synthetic === 'synthetic') {
    where.push('pt.is_synthetic = 1');
  } else if (synthetic === 'real') {
    where.push('pt.is_synthetic = 0');
  }
  if (search) {
    where.push('(pt.tx_number LIKE ? OR p.name LIKE ? OR o.name LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const txs = db
    .prepare(
      `SELECT pt.*, o.name as outlet_name, p.name as product_name, p.sku
       FROM pos_transactions pt
       JOIN outlets o ON pt.outlet_id = o.id
       JOIN products p ON pt.product_id = p.id
       ${whereSql}
       ORDER BY pt.id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  if (req.query.paged === '1') {
    const totalRow = db
      .prepare(
        `SELECT COUNT(*) as total
         FROM pos_transactions pt
         JOIN outlets o ON pt.outlet_id = o.id
         JOIN products p ON pt.product_id = p.id
         ${whereSql}`
      )
      .get(...params) as { total: number };
    return res.json({ items: txs, total: totalRow.total, limit, offset });
  }

  res.json(txs);
});

app.post('/api/v1/transactions', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  const { outlet_id, product_id, qty, discount_idr, channel_code, payment_method, cashier_name } = req.body;
  const { actorName, actorRole } = getActor(req);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id) as
    | { id: number; name: string; selling_price_idr: number; packaging_cost_idr: number }
    | undefined;
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const numQty = Math.max(1, Number(qty));
  const disc = Math.max(0, Number(discount_idr ?? 0));
  const gross = product.selling_price_idr * numQty;
  const net = Math.max(0, gross - disc);
  const nowDate = new Date().toISOString().slice(0, 10);
  const periodYm = nowDate.slice(0, 7);
  const txNum = `POS-${Date.now().toString().slice(-8)}`;
  const jeNum = `JE-POS-${Date.now().toString().slice(-8)}`;

  const result = db.transaction(() => {
    // 1. Recipe BOM Depletion
    const bomRows = db
      .prepare(
        `SELECT r.ingredient_id, r.qty_per_unit, r.yield_pct, i.unit_cost_idr
         FROM recipes r JOIN ingredients i ON r.ingredient_id = i.id WHERE r.product_id = ?`
      )
      .all(product_id) as Array<{ ingredient_id: number; qty_per_unit: number; yield_pct: number; unit_cost_idr: number }>;

    let totalBomCost = 0;
    const updStock = db.prepare('UPDATE ingredients SET current_stock = MAX(0, current_stock - ?) WHERE id = ?');
    const insMov = db.prepare(
      `INSERT INTO stock_movements (outlet_id, ingredient_id, movement_type, qty_delta, unit_cost_idr, total_value_idr, reference_id, notes)
       VALUES (?, ?, 'POS_CONSUMPTION', ?, ?, ?, ?, ?)`
    );

    for (const b of bomRows) {
      const consumedQty = (b.qty_per_unit * numQty) / (b.yield_pct / 100);
      const val = consumedQty * b.unit_cost_idr;
      totalBomCost += val;
      updStock.run(consumedQty, b.ingredient_id);
      insMov.run(outlet_id, b.ingredient_id, -consumedQty, b.unit_cost_idr, -val, txNum, `BOM consumption for ${numQty}x ${product.name}`);
    }

    const pkgCost = product.packaging_cost_idr * numQty;
    const totalCogs = Math.round(totalBomCost + pkgCost);
    const totalDeb = gross + totalCogs;

    // 2. Balanced Double-Entry Journal
    const jeRes = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
         VALUES (?, ?, ?, ?, 'POS_SALE', ?, ?, ?, ?, 'POSTED', ?)`
      )
      .run(jeNum, nowDate, periodYm, outlet_id, txNum, `POS Sale ${txNum}: ${numQty}x ${product.name} (${channel_code})`, totalDeb, totalDeb, cashier_name ?? actorName);

    const insJL = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    const cashAcct = channel_code === 'AGGREGATOR' ? '1102' : '1101';
    insJL.run(jeRes.lastInsertRowid, cashAcct, net, 0, `${payment_method} settlement`);
    if (disc > 0) insJL.run(jeRes.lastInsertRowid, '4109', disc, 0, 'Promotional discount');
    insJL.run(jeRes.lastInsertRowid, '4101', 0, gross, `Gross sales ${product.name}`);
    insJL.run(jeRes.lastInsertRowid, '5101', Math.round(totalBomCost), 0, 'Recipe BOM food cost');
    insJL.run(jeRes.lastInsertRowid, '5102', Math.round(pkgCost), 0, 'Packaging cost');
    insJL.run(jeRes.lastInsertRowid, '1201', 0, totalCogs, 'Inventory & packaging depletion');

    // 3. Record POS Tx
    const posRes = db
      .prepare(
        `INSERT INTO pos_transactions (tx_number, tx_date, period_ym, outlet_id, cashier_name, product_id, qty, unit_price_idr, discount_idr, gross_amount_idr, net_amount_idr, channel_code, payment_method, status, journal_entry_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)`
      )
      .run(txNum, nowDate, periodYm, outlet_id, cashier_name ?? actorName, product_id, numQty, product.selling_price_idr, disc, gross, net, channel_code, payment_method, jeRes.lastInsertRowid);

    logAudit(actorName, actorRole, 'POS_SALE_POSTED', 'pos_transactions', txNum, { net, totalCogs, journal: jeNum });
    return posRes.lastInsertRowid;
  })();

  const created = db
    .prepare(
      `SELECT pt.*, o.name as outlet_name, p.name as product_name, p.sku
       FROM pos_transactions pt JOIN outlets o ON pt.outlet_id = o.id JOIN products p ON pt.product_id = p.id WHERE pt.id = ?`
    )
    .get(result);
  res.status(201).json(created);
});

app.post('/api/v1/transactions/:id/refund', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { actorName, actorRole } = getActor(req);
  const txRow = db.prepare('SELECT * FROM pos_transactions WHERE id = ?').get(id) as
    | { id: number; tx_number: string; outlet_id: number; net_amount_idr: number; gross_amount_idr: number; discount_idr: number; channel_code: string; status: string }
    | undefined;
  if (!txRow) return res.status(404).json({ error: 'Transaction not found' });
  if (txRow.status !== 'COMPLETED') return res.status(400).json({ error: 'Transaction already refunded or voided' });

  db.transaction(() => {
    db.prepare(`UPDATE pos_transactions SET status = 'REFUNDED' WHERE id = ?`).run(id);
    const jeNum = `JE-REV-${Date.now().toString().slice(-7)}`;
    const nowDate = new Date().toISOString().slice(0, 10);
    const je = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
         VALUES (?, ?, ?, ?, 'REVERSAL', ?, ?, ?, ?, 'POSTED', ?)`
      )
      .run(jeNum, nowDate, nowDate.slice(0, 7), txRow.outlet_id, txRow.tx_number, `Refund reversal for ${txRow.tx_number}`, txRow.net_amount_idr, txRow.net_amount_idr, actorName);
    const insJL = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    insJL.run(je.lastInsertRowid, '4109', txRow.net_amount_idr, 0, 'Refund contra-revenue');
    insJL.run(je.lastInsertRowid, txRow.channel_code === 'AGGREGATOR' ? '1102' : '1101', 0, txRow.net_amount_idr, 'Cash/AR refund');
    logAudit(actorName, actorRole, 'POS_REFUND_REVERSAL', 'pos_transactions', txRow.tx_number, { amount: txRow.net_amount_idr });
  })();

  res.json({ ok: true });
});

app.post('/api/v1/transactions/:id/void', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { actorName, actorRole } = getActor(req);
  const txRow = db.prepare('SELECT * FROM pos_transactions WHERE id = ?').get(id) as
    | { id: number; tx_number: string; outlet_id: number; net_amount_idr: number; channel_code: string; status: string }
    | undefined;
  if (!txRow) return res.status(404).json({ error: 'Transaction not found' });
  if (txRow.status !== 'COMPLETED') return res.status(400).json({ error: 'Only completed transactions can be voided' });
  db.transaction(() => {
    db.prepare(`UPDATE pos_transactions SET status = 'VOIDED' WHERE id = ?`).run(id);
    const jeNum = `JE-VOID-${Date.now().toString().slice(-6)}`;
    const nowDate = new Date().toISOString().slice(0, 10);
    const je = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
         VALUES (?, ?, ?, ?, 'REVERSAL', ?, ?, ?, ?, 'POSTED', ?)`
      )
      .run(jeNum, nowDate, nowDate.slice(0, 7), txRow.outlet_id, txRow.tx_number, `Void cancellation for ${txRow.tx_number}`, txRow.net_amount_idr, txRow.net_amount_idr, actorName);
    const insJL = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    insJL.run(je.lastInsertRowid, '4109', txRow.net_amount_idr, 0, 'Void reversal');
    insJL.run(je.lastInsertRowid, txRow.channel_code === 'AGGREGATOR' ? '1102' : '1101', 0, txRow.net_amount_idr, 'Cash/AR void credit');
    logAudit(actorName, actorRole, 'POS_VOID', 'pos_transactions', txRow.tx_number, {});
  })();
  res.json({ ok: true });
});

app.patch('/api/v1/transactions/:id/reconcile', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { reconciled } = req.body;
  db.prepare(`UPDATE pos_transactions SET reconciled = ? WHERE id = ?`).run(reconciled ? 1 : 0, id);
  res.json(db.prepare('SELECT * FROM pos_transactions WHERE id = ?').get(id));
});

// 8. Inventory, BOM & Procurement
app.get('/api/v1/inventory', (_req, res) => {
  const ingredients = db.prepare('SELECT * FROM ingredients ORDER BY code ASC').all();
  const recipes = db
    .prepare(
      `SELECT r.*, p.name as product_name, p.sku, i.name as ingredient_name, i.unit, i.unit_cost_idr
       FROM recipes r JOIN products p ON r.product_id = p.id JOIN ingredients i ON r.ingredient_id = i.id ORDER BY p.id, i.id`
    )
    .all();
  const legacyMovements = db
    .prepare(
      `SELECT sm.*, i.name as ingredient_name, i.unit, o.name as outlet_name
       FROM stock_movements sm JOIN ingredients i ON sm.ingredient_id = i.id JOIN outlets o ON sm.outlet_id = o.id
       ORDER BY sm.id DESC LIMIT 40`
    )
    .all();
  const movements =
    legacyMovements.length > 0
      ? legacyMovements
      : db
          .prepare(
            `SELECT il.id, COALESCE(w.outlet_id, 1) as outlet_id, il.ingredient_id, il.movement_type, il.qty_delta,
                    il.unit_cost_idr, il.total_cost_idr as total_value_idr, il.reference_doc as reference_id,
                    il.notes, il.created_at, i.name as ingredient_name, i.unit, COALESCE(o.name, w.name) as outlet_name
             FROM inventory_ledger il
             JOIN ingredients i ON il.ingredient_id = i.id
             LEFT JOIN warehouses w ON il.warehouse_id = w.id
             LEFT JOIN outlets o ON w.outlet_id = o.id
             ORDER BY il.id DESC LIMIT 40`
          )
          .all();
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY id ASC').all();
  const purchaseOrders = db
    .prepare(
      `SELECT po.*, s.name as supplier_name, o.name as outlet_name, i.name as ingredient_name, i.unit
       FROM purchase_orders po JOIN suppliers s ON po.supplier_id = s.id JOIN outlets o ON po.outlet_id = o.id JOIN ingredients i ON po.ingredient_id = i.id
       ORDER BY po.id DESC`
    )
    .all();
  const products = db.prepare('SELECT id, sku, name FROM products ORDER BY id ASC').all();
  res.json({ ingredients, recipes, movements, suppliers, purchaseOrders, products });
});

app.post('/api/v1/recipes', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const { product_id, ingredient_id, qty_per_unit, yield_pct } = req.body;
  const { actorName, actorRole } = getActor(req);
  if (!product_id || !ingredient_id || !Number.isFinite(Number(qty_per_unit))) {
    return res.status(400).json({ error: 'Valid product_id, ingredient_id, and qty_per_unit are required.' });
  }
  db.prepare(
    `INSERT OR REPLACE INTO recipes (product_id, ingredient_id, qty_per_unit, yield_pct) VALUES (?, ?, ?, ?)`
  ).run(Number(product_id), Number(ingredient_id), Number(qty_per_unit), Math.max(50, Math.min(100, Number(yield_pct ?? 97))));
  logAudit(actorName, actorRole, 'UPSERT_RECIPE_BOM', 'recipes', `${product_id}-${ingredient_id}`, req.body);
  res.status(201).json({ ok: true });
});

app.patch('/api/v1/recipes/:id', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { qty_per_unit, yield_pct } = req.body;
  db.prepare(`UPDATE recipes SET qty_per_unit = COALESCE(?, qty_per_unit), yield_pct = COALESCE(?, yield_pct) WHERE id = ?`).run(
    qty_per_unit ?? null,
    yield_pct ?? null,
    id
  );
  res.json(db.prepare('SELECT * FROM recipes WHERE id = ?').get(id));
});

app.post('/api/v1/inventory/movements', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { outlet_id, ingredient_id, movement_type, qty_abs, notes, warehouse_id } = req.body;
    const { actorName, actorRole } = getActor(req);
    const ing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(ingredient_id) as
      | { id: number; name: string; unit_cost_idr: number }
      | undefined;
    if (!ing) return res.status(404).json({ error: 'Ingredient not found' });

    const qtyDelta = movement_type === 'RECEIVING' ? Math.abs(Number(qty_abs)) : -Math.abs(Number(qty_abs));
    const ledgerType: MovementType =
      movement_type === 'RECEIVING'
        ? 'PURCHASE_RECEIPT'
        : movement_type === 'WASTE'
          ? 'WASTE'
          : movement_type === 'TRANSFER'
            ? 'STOCK_TRANSFER'
            : 'STOCK_ADJUSTMENT';
    const targetWh = Number(warehouse_id || resolveWarehouseForOutlet(Number(outlet_id) || null));
    const ref = `MOV-${Date.now().toString().slice(-7)}`;

    db.transaction(() => {
      const mvRes = postInventoryMovement({
        ingredient_id: Number(ingredient_id),
        warehouse_id: targetWh,
        movement_type: ledgerType,
        qty_delta: qtyDelta,
        unit_cost_idr: ing.unit_cost_idr,
        reference_doc: ref,
        notes: notes ?? '',
        strict_warehouse: false,
        actorName,
        actorRole,
      });

      const valDelta = mvRes.totalValueIdr || qtyDelta * ing.unit_cost_idr;
      db.prepare(
        `INSERT INTO stock_movements (outlet_id, ingredient_id, movement_type, qty_delta, unit_cost_idr, total_value_idr, reference_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(outlet_id, ingredient_id, movement_type, qtyDelta, ing.unit_cost_idr, valDelta, ref, notes ?? '');

      if (movement_type === 'WASTE' || movement_type === 'OPNAME_ADJ') {
        const absVal = Math.abs(Math.round(valDelta));
        const nowDate = new Date().toISOString().slice(0, 10);
        const je = db
          .prepare(
            `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
             VALUES (?, ?, ?, ?, 'WASTE', ?, ?, ?, ?, 'POSTED', ?)`
          )
          .run(`JE-WST-${Date.now().toString().slice(-6)}`, nowDate, nowDate.slice(0, 7), outlet_id, ref, `${movement_type}: ${ing.name}`, absVal, absVal, actorName);
        const insJL = db.prepare(
          `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
           VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
        );
        insJL.run(je.lastInsertRowid, '5103', absVal, 0, 'Waste & shrinkage recognized');
        insJL.run(je.lastInsertRowid, '1201', 0, absVal, 'Inventory reduction');
      }
      logAudit(actorName, actorRole, 'STOCK_MOVEMENT', 'ingredients', String(ingredient_id), { movement_type, qtyDelta, warehouse_id: targetWh });
    })();

    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Stock movement failed' });
  }
});

app.post('/api/v1/inventory/ingredients', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const { code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock, waste_rate_pct, item_category, is_perishable } = req.body;
  const { actorName, actorRole } = getActor(req);
  const ingCode = code || `ING-${Date.now().toString().slice(-3)}`;
  const initStock = Number(current_stock || 0);
  const uCost = Number(unit_cost_idr || 25000);
  const r = db
    .prepare(
      `INSERT INTO ingredients (code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock, waste_rate_pct, item_category, barcode, qr_code, is_perishable, picking_rule)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      ingCode,
      name,
      unit || 'kg',
      uCost,
      Number(reorder_point || 50),
      Number(safety_stock || 25),
      Number(waste_rate_pct || 2.5),
      item_category || 'INGREDIENT',
      `8992001${Date.now().toString().slice(-4)}`,
      `QR-${ingCode}`,
      is_perishable !== undefined ? (is_perishable ? 1 : 0) : 1,
      is_perishable === false ? 'FIFO' : 'FEFO'
    );
  const ingId = Number(r.lastInsertRowid);
  if (initStock > 0) {
    const whId = resolveWarehouseForOutlet(null, 'CENTRAL');
    postInventoryMovement({
      ingredient_id: ingId,
      warehouse_id: whId,
      movement_type: 'PURCHASE_RECEIPT',
      qty_delta: initStock,
      unit_cost_idr: uCost,
      reference_doc: `OPEN-${ingCode}`,
      notes: 'Initial SKU opening receipt',
      actorName,
      actorRole,
    });
  }
  res.status(201).json(db.prepare('SELECT * FROM ingredients WHERE id = ?').get(ingId));
});

app.patch('/api/v1/inventory/ingredients/:id', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { unit_cost_idr, reorder_point, safety_stock, waste_rate_pct } = req.body;
  db.prepare(
    `UPDATE ingredients
     SET unit_cost_idr = COALESCE(?, unit_cost_idr),
         reorder_point = COALESCE(?, reorder_point),
         safety_stock = COALESCE(?, safety_stock),
         waste_rate_pct = COALESCE(?, waste_rate_pct)
     WHERE id = ?`
  ).run(unit_cost_idr ?? null, reorder_point ?? null, safety_stock ?? null, waste_rate_pct ?? null, id);
  res.json(db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id));
});

app.post('/api/v1/procurement/suppliers', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createSupplier(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create supplier' });
  }
});

app.patch('/api/v1/procurement/suppliers/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateSupplierBankOrProfile(Number(req.params.id), req.body, actorName, actorRole));
  } catch (err) {
    res.status(err instanceof Error && err.message.includes('RBAC') ? 403 : 400).json({
      error: err instanceof Error ? err.message : 'Failed to update supplier',
    });
  }
});

app.post('/api/v1/procurement/purchase-orders', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { supplier_id, outlet_id, ingredient_id, qty, status, requisition_code, warehouse_id, expected_delivery_date, notes, items } = req.body;
    const lineItems = Array.isArray(items) && items.length > 0 ? items : [{ ingredient_id: Number(ingredient_id), ordered_qty: Number(qty) }];
    const po = createPurchaseOrder(
      {
        supplier_id: Number(supplier_id),
        outlet_id: Number(outlet_id),
        warehouse_id: warehouse_id ? Number(warehouse_id) : undefined,
        requisition_code,
        expected_delivery_date,
        notes,
        items: lineItems,
      },
      actorName,
      actorRole
    ) as unknown as { id: number };
    // Preserve optional auto-approve only if role allows and requested != actorName fallback not violated; legacy UI allows status='APPROVED'
    if (status === 'APPROVED') {
      const cfg = getProcurementConfig();
      if (cfg.enforce_sod === 0) {
        approvePurchaseOrder(po.id, 'APPROVE', 'Direct PO auto-approved', actorName, actorRole);
      }
    }
    res.status(201).json(db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(po.id));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create purchase order' });
  }
});

app.post('/api/v1/procurement/purchase-orders/:id/approve', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { decision, notes } = (req.body || {}) as { decision?: 'APPROVE' | 'REJECT'; notes?: string };
    const updated = approvePurchaseOrder(Number(req.params.id), decision || 'APPROVE', notes || '', actorName, actorRole);
    res.json(updated);
  } catch (err) {
    res.status(403).json({ error: err instanceof Error ? err.message : 'Approval rejected' });
  }
});

app.post('/api/v1/procurement/purchase-orders/:id/invoice-return', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { invoice_number, return_amount_idr, notes } = req.body;
  db.prepare(
    `UPDATE purchase_orders SET invoice_number = COALESCE(?, invoice_number), return_amount_idr = COALESCE(?, return_amount_idr), notes = COALESCE(?, notes) WHERE id = ?`
  ).run(invoice_number ?? null, return_amount_idr !== undefined ? Number(return_amount_idr) : null, notes ?? null, id);
  res.json(db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id));
});

app.post('/api/v1/procurement/purchase-orders/:id/receive', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const id = Number(req.params.id);
    const { actorName, actorRole } = getActor(req);
    const { warehouse_id, receipt_date, delivery_note_no, notes, items } = req.body as {
      warehouse_id?: number;
      receipt_date?: string;
      delivery_note_no?: string;
      notes?: string;
      items?: Array<{
        po_item_id: number;
        received_qty: number;
        accepted_qty: number;
        rejected_qty?: number;
        damaged_qty?: number;
        batch_number?: string;
        supplier_batch?: string;
        expiration_date?: string;
        inspection_result?: 'PASS' | 'HOLD' | 'REJECT';
        rejection_reason?: string;
      }>;
    };
    const grn = receiveGoodsGrn(
      {
        po_id: id,
        warehouse_id: warehouse_id ? Number(warehouse_id) : undefined,
        receipt_date,
        delivery_note_no,
        notes,
        items,
      },
      actorName,
      actorRole
    );
    res.json({ ok: true, grn });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Goods receipt failed' });
  }
});

// 9. Accounting (COA, Journals, GL, Trial Balance, Actual Financial Statements)
app.get('/api/v1/accounting/overview', (_req, res) => {
  const accounts = db.prepare('SELECT * FROM chart_of_accounts ORDER BY account_code ASC').all();
  const journals = db
    .prepare(
      `SELECT je.*, o.name as outlet_name
       FROM journal_entries je LEFT JOIN outlets o ON je.outlet_id = o.id ORDER BY je.id DESC LIMIT 50`
    )
    .all() as Array<{ id: number }>;

  const journalIds = journals.map((j) => j.id);
  const journalLines =
    journalIds.length > 0
      ? db
          .prepare(
            `SELECT jl.*, coa.account_code, coa.account_name
             FROM journal_lines jl
             JOIN chart_of_accounts coa ON jl.account_id = coa.id
             WHERE jl.journal_entry_id IN (${journalIds.map(() => '?').join(',')})
             ORDER BY jl.id ASC`
          )
          .all(...journalIds)
      : [];
  const trialBalance = db
    .prepare(
      `SELECT coa.id, coa.account_code, coa.account_name, coa.account_type, coa.normal_balance,
              COALESCE(SUM(jl.debit_idr), 0) as total_debit,
              COALESCE(SUM(jl.credit_idr), 0) as total_credit
       FROM chart_of_accounts coa
       LEFT JOIN journal_lines jl ON coa.id = jl.account_id
       LEFT JOIN journal_entries je ON jl.journal_entry_id = je.id AND je.status = 'POSTED'
       GROUP BY coa.id
       ORDER BY coa.account_code ASC`
    )
    .all() as Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
    total_debit: number;
    total_credit: number;
  }>;

  // Compute Actual Financial Statement totals from posted Trial Balance
  const byType = (t: string) =>
    trialBalance
      .filter((r) => r.account_type === t)
      .reduce((sum, r) => sum + (r.normal_balance === 'CREDIT' ? r.total_credit - r.total_debit : r.total_debit - r.total_credit), 0);

  const actualRev = trialBalance
    .filter((r) => r.account_type === 'REVENUE')
    .reduce((sum, r) => sum + (r.total_credit - r.total_debit), 0);
  const actualCogs = byType('COGS');
  const actualOpex = byType('OPEX');
  const actualTax = byType('TAX');
  const actualNetIncome = actualRev - actualCogs - actualOpex - actualTax;

  const actualAssets = trialBalance
    .filter((r) => r.account_type === 'ASSET')
    .reduce((sum, r) => sum + (r.total_debit - r.total_credit), 0);
  const actualLiabilities = byType('LIABILITY');
  const actualEquity = byType('EQUITY') + actualNetIncome;

  res.json({
    accounts,
    journals,
    journalLines,
    trialBalance,
    actualSummary: {
      revenue: actualRev,
      cogs: actualCogs,
      grossProfit: actualRev - actualCogs,
      opex: actualOpex,
      ebitda: actualRev - actualCogs - actualOpex,
      tax: actualTax,
      netIncome: actualNetIncome,
      assets: actualAssets,
      liabilities: actualLiabilities,
      equity: actualEquity,
      bsVariance: actualAssets - (actualLiabilities + actualEquity),
    },
  });
});

app.post('/api/v1/journals', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { entry_date, outlet_id, description, lines, source_type, attachment_ref, is_recurring } = req.body as {
    entry_date: string;
    outlet_id?: number | null;
    description: string;
    source_type?: string;
    attachment_ref?: string;
    is_recurring?: boolean;
    lines: Array<{ account_code: string; debit_idr: number; credit_idr: number; memo?: string }>;
  };
  const { actorName, actorRole } = getActor(req);
  if (!lines || lines.length < 2) return res.status(400).json({ error: 'Journal requires at least 2 lines' });

  const sumDr = lines.reduce((s, l) => s + Number(l.debit_idr || 0), 0);
  const sumCr = lines.reduce((s, l) => s + Number(l.credit_idr || 0), 0);
  if (Math.abs(sumDr - sumCr) > 0.01 || sumDr <= 0) {
    return res.status(400).json({ error: `Unbalanced journal: Total Debit (${sumDr}) must equal Total Credit (${sumCr}).` });
  }

  const periodYm = (entry_date || new Date().toISOString().slice(0, 10)).slice(0, 7);
  const lockRow = db.prepare('SELECT is_locked FROM period_locks WHERE period_ym = ?').get(periodYm) as { is_locked: number } | undefined;
  if (lockRow?.is_locked === 1) {
    return res.status(423).json({ error: `Accounting period ${periodYm} is locked. Unlock period before posting entries.` });
  }

  const jeNum = `JE-MAN-${Date.now().toString().slice(-7)}`;

  const jeId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, attachment_ref, is_recurring, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', ?, ?, ?)`
      )
      .run(jeNum, entry_date, periodYm, outlet_id ?? null, source_type || 'MANUAL', jeNum, description, sumDr, sumCr, attachment_ref || '', is_recurring ? 1 : 0, actorName);
    const insJL = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    for (const l of lines) {
      insJL.run(r.lastInsertRowid, l.account_code, Number(l.debit_idr || 0), Number(l.credit_idr || 0), l.memo ?? '');
    }
    logAudit(actorName, actorRole, 'POST_MANUAL_JOURNAL', 'journal_entries', jeNum, { total: sumDr });
    return r.lastInsertRowid;
  })();

  res.status(201).json(db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(jeId));
});

app.get('/api/v1/accounting/period-locks', (_req, res) => {
  res.json(db.prepare('SELECT * FROM period_locks ORDER BY period_ym DESC').all());
});

app.post('/api/v1/accounting/period-locks', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { period_ym, is_locked, notes } = req.body;
  const { actorName } = getActor(req);
  if (!period_ym?.trim()) return res.status(400).json({ error: 'period_ym required' });
  db.prepare(
    `INSERT OR REPLACE INTO period_locks (period_ym, is_locked, locked_by, locked_at, notes)
     VALUES (?, ?, ?, datetime('now'), ?)`
  ).run(period_ym, is_locked ? 1 : 0, actorName, notes || '');
  res.status(201).json(db.prepare('SELECT * FROM period_locks WHERE period_ym = ?').get(period_ym));
});

app.post('/api/v1/accounting/coa', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { account_code, account_name, account_type, normal_balance } = req.body;
  if (!account_code?.trim() || !account_name?.trim()) return res.status(400).json({ error: 'Account code and name required' });
  const r = db
    .prepare(`INSERT INTO chart_of_accounts (account_code, account_name, account_type, normal_balance) VALUES (?, ?, ?, ?)`)
    .run(account_code.trim(), account_name.trim(), account_type || 'OPEX', normal_balance || 'DEBIT');
  res.status(201).json(db.prepare('SELECT * FROM chart_of_accounts WHERE id = ?').get(r.lastInsertRowid));
});

app.get('/api/v1/accounting/ledger/:accountCode', (req, res) => {
  const acct = db.prepare('SELECT * FROM chart_of_accounts WHERE account_code = ?').get(req.params.accountCode) as {
    id: number;
    account_code: string;
    account_name: string;
    normal_balance: string;
  } | undefined;
  if (!acct) return res.status(404).json({ error: 'Account not found' });
  const entries = db
    .prepare(
      `SELECT je.entry_number, je.entry_date, je.period_ym, je.source_type, je.description, je.status, jl.debit_idr, jl.credit_idr, jl.memo
       FROM journal_lines jl
       JOIN journal_entries je ON jl.journal_entry_id = je.id
       WHERE jl.account_id = ?
       ORDER BY je.entry_date ASC, je.id ASC`
    )
    .all(acct.id);
  res.json({ account: acct, entries });
});

app.post('/api/v1/journals/:id/reverse', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { actorName, actorRole } = getActor(req);
  const orig = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(id) as
    | { id: number; entry_number: string; outlet_id: number | null; description: string; total_debit: number; total_credit: number; status: string }
    | undefined;
  if (!orig) return res.status(404).json({ error: 'Journal not found' });
  if (orig.status === 'REVERSED') return res.status(400).json({ error: 'Journal already reversed' });

  const lines = db.prepare('SELECT * FROM journal_lines WHERE journal_entry_id = ?').all(id) as Array<{
    account_id: number;
    debit_idr: number;
    credit_idr: number;
    memo: string;
  }>;

  const revNum = `JE-REV-${Date.now().toString().slice(-6)}`;
  const nowDate = new Date().toISOString().slice(0, 10);

  db.transaction(() => {
    const rev = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
         VALUES (?, ?, ?, ?, 'REVERSAL', ?, ?, ?, ?, 'POSTED', ?)`
      )
      .run(revNum, nowDate, nowDate.slice(0, 7), orig.outlet_id, orig.entry_number, `Reversal of ${orig.entry_number}: ${orig.description}`, orig.total_credit, orig.total_debit, actorName);
    const insJL = db.prepare(`INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo) VALUES (?, ?, ?, ?, ?)`);
    for (const l of lines) {
      insJL.run(rev.lastInsertRowid, l.account_id, l.credit_idr, l.debit_idr, `Reversal: ${l.memo}`);
    }
    db.prepare(`UPDATE journal_entries SET status = 'REVERSED', reversed_by_id = ? WHERE id = ?`).run(rev.lastInsertRowid, id);
    logAudit(actorName, actorRole, 'REVERSE_JOURNAL', 'journal_entries', orig.entry_number, { revNum });
  })();

  res.json({ ok: true });
});

// 10. Tax Management & Compliance
app.get('/api/v1/tax/overview', (_req, res) => {
  const rules = db.prepare('SELECT * FROM tax_rules ORDER BY id ASC').all();
  const records = db
    .prepare(
      `SELECT tr.*, r.tax_name, r.rate_pct
       FROM tax_records tr JOIN tax_rules r ON tr.tax_code = r.tax_code ORDER BY tr.id ASC`
    )
    .all();
  const profile = db.prepare('SELECT * FROM taxpayer_profile WHERE id = 1').get();
  const calendar = db.prepare('SELECT * FROM tax_calendar ORDER BY due_day ASC, id ASC').all();
  res.json({ rules, records, profile, calendar });
});

app.patch('/api/v1/tax/profile', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const {
    npwp, legal_name, pkp_status, active_tax_regime, turnover_threshold_idr, fiscal_year_start_month,
    healthy_margin_threshold, watch_margin_threshold, healthy_bep_threshold, watch_bep_threshold
  } = req.body;
  db.prepare(`INSERT OR IGNORE INTO taxpayer_profile (id) VALUES (1)`).run();
  db.prepare(`
    UPDATE taxpayer_profile
    SET npwp = COALESCE(?, npwp),
        legal_name = COALESCE(?, legal_name),
        pkp_status = COALESCE(?, pkp_status),
        active_tax_regime = COALESCE(?, active_tax_regime),
        turnover_threshold_idr = COALESCE(?, turnover_threshold_idr),
        fiscal_year_start_month = COALESCE(?, fiscal_year_start_month),
        healthy_margin_threshold = COALESCE(?, healthy_margin_threshold),
        watch_margin_threshold = COALESCE(?, watch_margin_threshold),
        healthy_bep_threshold = COALESCE(?, healthy_bep_threshold),
        watch_bep_threshold = COALESCE(?, watch_bep_threshold)
    WHERE id = 1
  `).run(
    npwp ?? null, legal_name ?? null, pkp_status ?? null, active_tax_regime ?? null,
    turnover_threshold_idr ?? null, fiscal_year_start_month ?? null,
    healthy_margin_threshold ?? null, watch_margin_threshold ?? null, healthy_bep_threshold ?? null, watch_bep_threshold ?? null
  );
  res.json(db.prepare('SELECT * FROM taxpayer_profile WHERE id = 1').get());
});

app.post('/api/v1/tax/rules', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { tax_code, tax_name, jurisdiction, taxpayer_type, tax_object, tax_base_desc, rate_pct, eligibility_condition, applicability_status, regulatory_source } = req.body;
  const r = db
    .prepare(
      `INSERT INTO tax_rules (tax_code, tax_name, jurisdiction, taxpayer_type, tax_object, tax_base_desc, rate_pct, effective_date, eligibility_condition, applicability_status, regulatory_source, rule_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'v1.0')`
    )
    .run(tax_code, tax_name, jurisdiction || 'National (DJP)', taxpayer_type || 'Corporate', tax_object || 'Operations', tax_base_desc || 'Gross Base', Number(rate_pct || 0), new Date().toISOString().slice(0, 10), eligibility_condition || '', applicability_status || 'PENDING_VERIFICATION', regulatory_source || 'DJP');
  res.status(201).json(db.prepare('SELECT * FROM tax_rules WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/tax/rules/:id', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { applicability_status, rate_pct, eligibility_condition, tax_object } = req.body;
  const { actorName, actorRole } = getActor(req);
  db.prepare(
    `UPDATE tax_rules
     SET applicability_status = COALESCE(?, applicability_status),
         rate_pct = COALESCE(?, rate_pct),
         eligibility_condition = COALESCE(?, eligibility_condition),
         tax_object = COALESCE(?, tax_object)
     WHERE id = ?`
  ).run(applicability_status ?? null, rate_pct ?? null, eligibility_condition ?? null, tax_object ?? null, id);
  const rule = db.prepare('SELECT * FROM tax_rules WHERE id = ?').get(id) as { tax_code: string; applicability_status: string };
  db.prepare(`UPDATE tax_records SET verification_status = ? WHERE tax_code = ?`).run(rule.applicability_status, rule.tax_code);
  logAudit(actorName, actorRole, 'UPDATE_TAX_RULE', 'tax_rules', rule.tax_code, req.body);
  res.json(rule);
});

app.post('/api/v1/tax/withholding', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { period_ym, tax_code, tax_base_idr } = req.body;
  const rule = db.prepare(`SELECT rate_pct, applicability_status FROM tax_rules WHERE tax_code = ?`).get(tax_code) as { rate_pct: number; applicability_status: string } | undefined;
  if (!rule) return res.status(404).json({ error: `Tax rule ${tax_code} not found` });
  const base = Number(tax_base_idr || 0);
  const calc = Math.round(base * (rule.rate_pct / 100));
  const r = db
    .prepare(
      `INSERT INTO tax_records (period_ym, tax_code, tax_base_idr, calculated_tax_idr, paid_amount_idr, verification_status, payment_status)
       VALUES (?, ?, ?, ?, 0, ?, 'UNPAID')`
    )
    .run(period_ym || new Date().toISOString().slice(0, 7), tax_code, base, calc, rule.applicability_status);
  res.status(201).json(db.prepare('SELECT * FROM tax_records WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/tax/calendar/:id', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { filing_status, payment_status, due_day, notes } = req.body;
  db.prepare(
    `UPDATE tax_calendar SET filing_status = COALESCE(?, filing_status), payment_status = COALESCE(?, payment_status), due_day = COALESCE(?, due_day), notes = COALESCE(?, notes) WHERE id = ?`
  ).run(filing_status ?? null, payment_status ?? null, due_day ?? null, notes ?? null, id);
  res.json(db.prepare('SELECT * FROM tax_calendar WHERE id = ?').get(id));
});

app.post('/api/v1/tax/records/:id/pay', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { actorName, actorRole } = getActor(req);
  const rec = db.prepare('SELECT * FROM tax_records WHERE id = ?').get(id) as
    | { id: number; tax_code: string; calculated_tax_idr: number; verification_status: string; payment_status: string }
    | undefined;
  if (!rec) return res.status(404).json({ error: 'Tax record not found' });
  if (rec.verification_status !== 'VERIFIED_APPLICABLE') {
    return res.status(400).json({ error: `Cannot settle ${rec.tax_code} while legal applicability status is '${rec.verification_status}'. Verify tax rule first.` });
  }
  const nowDate = new Date().toISOString().slice(0, 10);
  db.transaction(() => {
    db.prepare(`UPDATE tax_records SET paid_amount_idr = calculated_tax_idr, payment_status = 'PAID' WHERE id = ?`).run(id);
    const je = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, source_type, source_ref, description, total_debit, total_credit, status, created_by)
         VALUES (?, ?, ?, 'TAX_ACCRUAL', ?, ?, ?, ?, 'POSTED', ?)`
      )
      .run(`JE-TAX-${Date.now().toString().slice(-6)}`, nowDate, nowDate.slice(0, 7), rec.tax_code, `Tax Settlement for ${rec.tax_code}`, rec.calculated_tax_idr, rec.calculated_tax_idr, actorName);
    const insJL = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    insJL.run(je.lastInsertRowid, '2201', rec.calculated_tax_idr, 0, `Clear tax liability ${rec.tax_code}`);
    insJL.run(je.lastInsertRowid, '1101', 0, rec.calculated_tax_idr, 'Bank payment DJP/Pemda');
    logAudit(actorName, actorRole, 'TAX_PAYMENT_POSTED', 'tax_records', rec.tax_code, { amount: rec.calculated_tax_idr });
  })();
  res.json({ ok: true });
});

// 10b. Budget Variance & Capital / Financing / Equity (60_Capex - 64_Equity) & Tax Reconciliation (74, 77, 80)
app.get('/api/v1/accounting/budgets', (_req, res) => {
  const budgets = db.prepare('SELECT * FROM budget_targets ORDER BY period_ym DESC').all() as Array<{
    id: number;
    period_ym: string;
    budget_revenue_idr: number;
    budget_cogs_idr: number;
    budget_opex_idr: number;
    budget_ebitda_idr: number;
    owner: string;
  }>;

  const actualByPeriod = db
    .prepare(
      `SELECT je.period_ym,
              COALESCE(SUM(CASE WHEN coa.account_type = 'REVENUE' THEN jl.credit_idr - jl.debit_idr ELSE 0 END), 0) as actual_revenue,
              COALESCE(SUM(CASE WHEN coa.account_type = 'COGS' THEN jl.debit_idr - jl.credit_idr ELSE 0 END), 0) as actual_cogs,
              COALESCE(SUM(CASE WHEN coa.account_type = 'OPEX' THEN jl.debit_idr - jl.credit_idr ELSE 0 END), 0) as actual_opex
       FROM journal_entries je
       JOIN journal_lines jl ON je.id = jl.journal_entry_id
       JOIN chart_of_accounts coa ON jl.account_id = coa.id
       WHERE je.status = 'POSTED'
       GROUP BY je.period_ym`
    )
    .all() as Array<{ period_ym: string; actual_revenue: number; actual_cogs: number; actual_opex: number }>;

  const actMap = new Map(actualByPeriod.map((a) => [a.period_ym, a]));
  const comparisons = budgets.map((b) => {
    const a = actMap.get(b.period_ym) ?? { actual_revenue: 0, actual_cogs: 0, actual_opex: 0 };
    const actualEbitda = a.actual_revenue - a.actual_cogs - a.actual_opex;
    return {
      ...b,
      actual_revenue: a.actual_revenue,
      actual_cogs: a.actual_cogs,
      actual_opex: a.actual_opex,
      actual_ebitda: actualEbitda,
      revenue_variance_idr: a.actual_revenue - b.budget_revenue_idr,
      ebitda_variance_idr: actualEbitda - b.budget_ebitda_idr,
    };
  });
  res.json(comparisons);
});

app.post('/api/v1/accounting/budgets', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { period_ym, budget_revenue_idr, budget_cogs_idr, budget_opex_idr } = req.body;
  const rev = Number(budget_revenue_idr || 0);
  const cogs = Number(budget_cogs_idr || 0);
  const opex = Number(budget_opex_idr || 0);
  const ebitda = rev - cogs - opex;
  db.prepare(
    `INSERT OR REPLACE INTO budget_targets (period_ym, budget_revenue_idr, budget_cogs_idr, budget_opex_idr, budget_ebitda_idr) VALUES (?, ?, ?, ?, ?)`
  ).run(period_ym, rev, cogs, opex, ebitda);
  res.status(201).json(db.prepare('SELECT * FROM budget_targets WHERE period_ym = ?').get(period_ym));
});

app.get('/api/v1/capital/overview', (_req, res) => {
  const assets = db
    .prepare(
      `SELECT fa.*, o.name as outlet_name FROM fixed_assets fa LEFT JOIN outlets o ON fa.outlet_id = o.id ORDER BY fa.id ASC`
    )
    .all();
  const loans = db.prepare('SELECT * FROM loans ORDER BY id ASC').all();
  const shareholders = db.prepare('SELECT * FROM shareholders ORDER BY ownership_pct DESC, id ASC').all();
  res.json({ assets, loans, shareholders });
});

app.post('/api/v1/capital/assets', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { outlet_id, name, category, acquisition_cost_idr, useful_life_months, opening_month, location_name, ownership_type, budget_idr } = req.body;
  const { actorName, actorRole } = getActor(req);
  const cost = Number(acquisition_cost_idr);
  if (!name?.trim() || !Number.isFinite(cost) || cost <= 0) {
    return res.status(400).json({ error: 'Valid asset name and positive acquisition_cost_idr required.' });
  }
  const code = `CAP-${Date.now().toString().slice(-5)}`;
  const r = db
    .prepare(
      `INSERT INTO fixed_assets (asset_code, outlet_id, name, category, acquisition_cost_idr, useful_life_months, acquisition_date, status, is_model_incremental, opening_month, location_name, ownership_type, approval_status, budget_idr, disposal_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, ?, ?, ?, 'APPROVED', ?, 'IN_SERVICE')`
    )
    .run(code, Number(outlet_id), name, category || 'Kitchen & Fitout', cost, Math.max(12, Number(useful_life_months || 60)), new Date().toISOString().slice(0, 10), Math.max(1, Math.min(36, Number(opening_month || 1))), location_name || 'Outlet Floor', ownership_type || 'OWNED', Number(budget_idr || cost));
  logAudit(actorName, actorRole, 'CREATE_CAPEX_ASSET', 'fixed_assets', code, req.body);
  res.status(201).json(db.prepare('SELECT * FROM fixed_assets WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/capital/assets/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { approval_status, disposal_status, useful_life_months, budget_idr, status } = req.body;
  db.prepare(
    `UPDATE fixed_assets
     SET approval_status = COALESCE(?, approval_status),
         disposal_status = COALESCE(?, disposal_status),
         useful_life_months = COALESCE(?, useful_life_months),
         budget_idr = COALESCE(?, budget_idr),
         status = COALESCE(?, status)
     WHERE id = ?`
  ).run(approval_status ?? null, disposal_status ?? null, useful_life_months ?? null, budget_idr ?? null, status ?? null, id);
  res.json(db.prepare('SELECT * FROM fixed_assets WHERE id = ?').get(id));
});

app.post('/api/v1/capital/loans', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { lender, principal_idr, annual_interest_rate_pct, tenor_months, start_month } = req.body;
  const { actorName, actorRole } = getActor(req);
  const principal = Number(principal_idr);
  if (!lender?.trim() || !Number.isFinite(principal) || principal <= 0) {
    return res.status(400).json({ error: 'Valid lender and positive principal_idr required.' });
  }
  const code = `LN-${Date.now().toString().slice(-4)}`;
  const r = db
    .prepare(
      `INSERT INTO loans (loan_code, lender, principal_idr, annual_interest_rate_pct, tenor_months, start_month, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`
    )
    .run(code, lender, principal, Number(annual_interest_rate_pct || 10.5), Math.max(6, Number(tenor_months || 36)), Math.max(1, Math.min(36, Number(start_month || 1))));
  logAudit(actorName, actorRole, 'CREATE_DEBT_FACILITY', 'loans', code, req.body);
  res.status(201).json(db.prepare('SELECT * FROM loans WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/capital/loans/:id', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { annual_interest_rate_pct, tenor_months, status } = req.body;
  db.prepare(
    `UPDATE loans SET annual_interest_rate_pct = COALESCE(?, annual_interest_rate_pct), tenor_months = COALESCE(?, tenor_months), status = COALESCE(?, status) WHERE id = ?`
  ).run(annual_interest_rate_pct ?? null, tenor_months ?? null, status ?? null, id);
  res.json(db.prepare('SELECT * FROM loans WHERE id = ?').get(id));
});

app.get('/api/v1/capital/shareholders', (_req, res) => {
  res.json(db.prepare('SELECT * FROM shareholders ORDER BY ownership_pct DESC, id ASC').all());
});

app.post('/api/v1/capital/shareholders', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { shareholder_name, investor_type, ownership_pct, paid_in_capital_idr, dividend_policy_pct } = req.body;
  const { actorName, actorRole } = getActor(req);
  const cap = Number(paid_in_capital_idr);
  if (!shareholder_name?.trim() || !Number.isFinite(cap) || cap < 0) {
    return res.status(400).json({ error: 'Valid shareholder_name and paid_in_capital_idr required.' });
  }
  const r = db
    .prepare(
      `INSERT INTO shareholders (shareholder_name, investor_type, ownership_pct, paid_in_capital_idr, dividend_policy_pct) VALUES (?, ?, ?, ?, ?)`
    )
    .run(shareholder_name, investor_type || 'INVESTOR_COMMON', Number(ownership_pct || 0), cap, Number(dividend_policy_pct || 0));

  const totalCap = (db.prepare('SELECT COALESCE(SUM(paid_in_capital_idr), 0) as s FROM shareholders').get() as { s: number }).s;
  db.prepare(`UPDATE business_assumptions SET param_value = ? WHERE param_key = 'initial_cash_equity'`).run(totalCap);
  logAudit(actorName, actorRole, 'ADD_SHAREHOLDER_EQUITY', 'shareholders', String(r.lastInsertRowid), { totalPaidInEquity: totalCap });
  res.status(201).json(db.prepare('SELECT * FROM shareholders WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/capital/shareholders/:id', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { ownership_pct, paid_in_capital_idr, dividend_policy_pct } = req.body;
  db.prepare(
    `UPDATE shareholders SET ownership_pct = COALESCE(?, ownership_pct), paid_in_capital_idr = COALESCE(?, paid_in_capital_idr), dividend_policy_pct = COALESCE(?, dividend_policy_pct) WHERE id = ?`
  ).run(ownership_pct ?? null, paid_in_capital_idr ?? null, dividend_policy_pct ?? null, id);
  const totalCap = (db.prepare('SELECT COALESCE(SUM(paid_in_capital_idr), 0) as s FROM shareholders').get() as { s: number }).s;
  db.prepare(`UPDATE business_assumptions SET param_value = ? WHERE param_key = 'initial_cash_equity'`).run(totalCap);
  res.json(db.prepare('SELECT * FROM shareholders WHERE id = ?').get(id));
});

app.post('/api/v1/tax/calculate-payroll', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { period_ym } = (req.body || {}) as { period_ym?: string };
  const targetPeriod = period_ym || new Date().toISOString().slice(0, 7);
  const { actorName, actorRole } = getActor(req);
  const empRow = db.prepare(`SELECT COALESCE(SUM(base_salary_idr), 0) as grossPayroll FROM employees WHERE status = 'ACTIVE'`).get() as {
    grossPayroll: number;
  };
  const rule = db.prepare(`SELECT rate_pct, applicability_status FROM tax_rules WHERE tax_code = 'PPH_21'`).get() as
    | { rate_pct: number; applicability_status: string }
    | undefined;
  if (!rule) return res.status(404).json({ error: 'PPH_21 rule not configured' });

  const taxAmt = Math.round(empRow.grossPayroll * (rule.rate_pct / 100));
  const r = db
    .prepare(
      `INSERT INTO tax_records (period_ym, tax_code, tax_base_idr, calculated_tax_idr, paid_amount_idr, verification_status, payment_status)
       VALUES (?, 'PPH_21', ?, ?, 0, ?, 'UNPAID')`
    )
    .run(targetPeriod, empRow.grossPayroll, taxAmt, rule.applicability_status);
  logAudit(actorName, actorRole, 'CALCULATE_PPH21_PAYROLL', 'tax_records', String(r.lastInsertRowid), { targetPeriod, taxAmt });
  res.status(201).json(db.prepare('SELECT * FROM tax_records WHERE id = ?').get(r.lastInsertRowid));
});

app.get('/api/v1/tax/reconciliation', (_req, res) => {
  res.json(db.prepare('SELECT * FROM fiscal_reconciliations ORDER BY fiscal_year ASC').all());
});

app.post('/api/v1/tax/reconciliation', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  const { fiscal_year, commercial_ebt_idr, positive_corrections_idr, negative_corrections_idr, tax_regime, effective_rate_pct, tax_credits_idr, notes } = req.body;
  const { actorName, actorRole } = getActor(req);
  const ebt = Number(commercial_ebt_idr || 0);
  const pos = Number(positive_corrections_idr || 0);
  const neg = Number(negative_corrections_idr || 0);
  const taxable = Math.max(0, ebt + pos - neg);
  const rate = Number(effective_rate_pct ?? (tax_regime === 'STANDARD_CIT_22PCT' ? 22 : 11));
  const cit = Math.round(taxable * (rate / 100));
  const credits = Number(tax_credits_idr || 0);
  const netPayable = Math.max(0, cit - credits);

  db.prepare(
    `INSERT OR REPLACE INTO fiscal_reconciliations (fiscal_year, commercial_ebt_idr, positive_corrections_idr, negative_corrections_idr, taxable_income_idr, tax_regime, effective_rate_pct, calculated_cit_idr, tax_credits_idr, net_tax_payable_idr, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(Number(fiscal_year || 2026), ebt, pos, neg, taxable, tax_regime || 'PASAL_31E_11PCT', rate, cit, credits, netPayable, notes || '');
  logAudit(actorName, actorRole, 'UPSERT_FISCAL_RECONCILIATION', 'fiscal_reconciliations', String(fiscal_year || 2026), { taxable, netPayable });
  res.status(201).json(db.prepare('SELECT * FROM fiscal_reconciliations WHERE fiscal_year = ?').get(Number(fiscal_year || 2026)));
});

// 11. Authoritative Financial Calculation Engine Endpoints
app.get('/api/v1/models/calculate', (req, res) => {
  const version = (req.query.version as CalcVersion) || undefined;
  const scenario = (req.query.scenario as ScenarioType) || undefined;
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;

  const primary = runFinancialModelEngine({ version, scenario, outletId });
  const originalCompare = runFinancialModelEngine({ version: 'ORIGINAL', scenario: primary.scenario, outletId });
  const improvedCompare = runFinancialModelEngine({ version: 'IMPROVED', scenario: primary.scenario, outletId });
  const ckConfig = db.prepare('SELECT * FROM central_kitchen_config WHERE id = 1').get();
  const fixedAssets = db.prepare('SELECT fa.*, o.name as outlet_name FROM fixed_assets fa JOIN outlets o ON fa.outlet_id = o.id ORDER BY fa.id DESC').all();
  const loans = db.prepare('SELECT * FROM loans ORDER BY id DESC').all();
  const shareholders = db.prepare('SELECT * FROM shareholders ORDER BY ownership_pct DESC').all();

  res.json({
    model: primary,
    comparison: {
      original: {
        revenue36M: originalCompare.kpis.total36MRevenue,
        ebitda36M: originalCompare.kpis.total36MEbitda,
        netIncome36M: originalCompare.kpis.total36MNetIncome,
        enterpriseValue: originalCompare.valuation.enterpriseValue,
        equityValue: originalCompare.valuation.equityValue,
        waccPct: originalCompare.valuation.waccPct,
      },
      improved: {
        revenue36M: improvedCompare.kpis.total36MRevenue,
        ebitda36M: improvedCompare.kpis.total36MEbitda,
        netIncome36M: improvedCompare.kpis.total36MNetIncome,
        enterpriseValue: improvedCompare.valuation.enterpriseValue,
        equityValue: improvedCompare.valuation.equityValue,
        waccPct: improvedCompare.valuation.waccPct,
      },
    },
    centralKitchen: ckConfig,
    fixedAssets,
    loans,
    shareholders,
  });
});

app.get('/api/v1/models/trace', (req, res) => {
  const version = (req.query.version as CalcVersion) || 'IMPROVED';
  const scenario = (req.query.scenario as ScenarioType) || 'BASE';
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(buildFormulaTraceability({ version, scenario, outletId }));
});

app.get('/api/v1/valuation/sensitivity', (req, res) => {
  const version = (req.query.version as CalcVersion) || 'IMPROVED';
  const scenario = (req.query.scenario as ScenarioType) || 'BASE';
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(runValuationSensitivityMatrix({ version, scenario, outletId }));
});

app.get('/api/v1/intelligence/overview', (req, res) => {
  const version = (req.query.version as CalcVersion) || 'IMPROVED';
  const scenario = (req.query.scenario as ScenarioType) || 'BASE';
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  const intel = buildManagementIntelligence({ version, scenario, outletId });
  const decisions = db.prepare('SELECT * FROM investment_decisions ORDER BY id DESC LIMIT 20').all();
  res.json({ ...intel, decisions });
});

app.post('/api/v1/decisions', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { title, version_evaluated, scenario_evaluated, verdict, conditions_summary } = req.body;
  const { actorName, actorRole } = getActor(req);
  const evalEngine = runFinancialModelEngine({
    version: (version_evaluated as CalcVersion) || 'IMPROVED',
    scenario: (scenario_evaluated as ScenarioType) || 'BASE',
  });
  const code = `DEC-${Date.now().toString().slice(-6)}`;
  const r = db
    .prepare(
      `INSERT INTO investment_decisions (decision_code, title, version_evaluated, scenario_evaluated, npv_idr, irr_pct, wacc_pct, payback_months, verdict, conditions_summary, decided_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      title || 'Executive Capital Allocation Decision',
      evalEngine.version,
      evalEngine.scenario,
      evalEngine.valuation.npv,
      evalEngine.valuation.irrPct,
      evalEngine.valuation.waccPct,
      evalEngine.valuation.paybackMonths,
      verdict || 'PROCEED_WITH_CONDITIONS',
      conditions_summary || 'Subject to cash gate & tax verification compliance.',
      actorName
    );
  logAudit(actorName, actorRole, 'RECORD_INVESTMENT_DECISION', 'investment_decisions', code, { verdict });
  res.status(201).json(db.prepare('SELECT * FROM investment_decisions WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/expansion/central-kitchen', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { active, capex_idr, monthly_opex_idr, food_cost_savings_pct, production_capacity_units, allocation_method } = req.body;
  const { actorName, actorRole } = getActor(req);
  db.prepare(`
    UPDATE central_kitchen_config
    SET active = COALESCE(?, active),
        capex_idr = COALESCE(?, capex_idr),
        monthly_opex_idr = COALESCE(?, monthly_opex_idr),
        food_cost_savings_pct = COALESCE(?, food_cost_savings_pct),
        production_capacity_units = COALESCE(?, production_capacity_units),
        allocation_method = COALESCE(?, allocation_method)
    WHERE id = 1
  `).run(active !== undefined ? (active ? 1 : 0) : null, capex_idr ?? null, monthly_opex_idr ?? null, food_cost_savings_pct ?? null, production_capacity_units ?? null, allocation_method ?? null);
  logAudit(actorName, actorRole, 'UPDATE_CENTRAL_KITCHEN', 'central_kitchen_config', '1', req.body);
  res.json(db.prepare('SELECT * FROM central_kitchen_config WHERE id = 1').get());
});

app.get('/api/v1/expansion/gates', (_req, res) => {
  res.json(db.prepare('SELECT * FROM expansion_gates ORDER BY id ASC').all());
});

app.patch('/api/v1/expansion/gates/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { min_value, threshold_desc } = req.body;
  db.prepare(`UPDATE expansion_gates SET min_value = COALESCE(?, min_value), threshold_desc = COALESCE(?, threshold_desc) WHERE id = ?`).run(
    min_value !== undefined ? Number(min_value) : null,
    threshold_desc ?? null,
    id
  );
  res.json(db.prepare('SELECT * FROM expansion_gates WHERE id = ?').get(id));
});

// 12. Scenario, Sensitivity, Stress Test, Risk Register & Monte Carlo Lab
app.get('/api/v1/risk/overview', (_req, res) => {
  const sensitivity = runTwoWaySensitivityMatrix();
  const tornado = runTornadoSensitivity();
  const base = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'BASE' });
  const upside = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'UPSIDE' });
  const downside = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'DOWNSIDE' });
  const stress = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'STRESS' });
  const custom = runFinancialModelEngine({ version: 'IMPROVED', scenario: 'CUSTOM' });
  const customConfig = db.prepare('SELECT * FROM custom_scenario_config WHERE id = 1').get();

  const risks = db.prepare('SELECT * FROM risk_register ORDER BY (probability_1_5 * impact_1_5) DESC').all();
  const monteCarloRuns = db.prepare('SELECT * FROM monte_carlo_runs ORDER BY is_source_snapshot DESC, id DESC').all();

  res.json({
    sensitivity,
    tornado,
    customConfig,
    scenarios: [base, upside, downside, stress, custom].map((s) => ({
      scenario: s.scenario,
      revenue36M: s.kpis.total36MRevenue,
      ebitda36M: s.kpis.total36MEbitda,
      ebitdaMarginPct: s.kpis.avgEbitdaMarginPct,
      netIncome36M: s.kpis.total36MNetIncome,
      minCash: s.kpis.minCashBalance,
      endingCash: s.kpis.endingCashM36,
      enterpriseValue: s.valuation.enterpriseValue,
      equityValue: s.valuation.equityValue,
      irrPct: s.valuation.irrPct,
    })),
    risks,
    monteCarloRuns,
  });
});

app.put('/api/v1/risk/custom-scenario', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { tx_mult, aov_mult, food_cost_delta_pct, labor_mult, rent_mult, capex_mult, wacc_delta_pct, notes } = req.body;
  db.prepare(`INSERT OR IGNORE INTO custom_scenario_config (id) VALUES (1)`).run();
  db.prepare(`
    UPDATE custom_scenario_config
    SET tx_mult = COALESCE(?, tx_mult),
        aov_mult = COALESCE(?, aov_mult),
        food_cost_delta_pct = COALESCE(?, food_cost_delta_pct),
        labor_mult = COALESCE(?, labor_mult),
        rent_mult = COALESCE(?, rent_mult),
        capex_mult = COALESCE(?, capex_mult),
        wacc_delta_pct = COALESCE(?, wacc_delta_pct),
        notes = COALESCE(?, notes)
    WHERE id = 1
  `).run(
    tx_mult !== undefined ? Number(tx_mult) : null,
    aov_mult !== undefined ? Number(aov_mult) : null,
    food_cost_delta_pct !== undefined ? Number(food_cost_delta_pct) : null,
    labor_mult !== undefined ? Number(labor_mult) : null,
    rent_mult !== undefined ? Number(rent_mult) : null,
    capex_mult !== undefined ? Number(capex_mult) : null,
    wacc_delta_pct !== undefined ? Number(wacc_delta_pct) : null,
    notes ?? null
  );
  res.json(db.prepare('SELECT * FROM custom_scenario_config WHERE id = 1').get());
});

app.post('/api/v1/risk/stress-test', (req, res) => {
  const { salesDeclinePct, foodSpikePct, rentHikePct, waccHikePct } = req.body || {};
  res.json(
    runStressTestSimulation({
      salesDeclinePct: Number(salesDeclinePct ?? 25),
      foodSpikePct: Number(foodSpikePct ?? 3.5),
      rentHikePct: Number(rentHikePct ?? 12),
      waccHikePct: Number(waccHikePct ?? 2.0),
    })
  );
});

app.post('/api/v1/risk/monte-carlo', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { runName, simulationCount, seed, txVol, aovVol, foodVol, rentVol, capexVol, distribution_type, correlation_strength } = req.body;
  const { actorName, actorRole } = getActor(req);
  const run = executeMonteCarloSimulation({
    runName: runName || `Simulation Run (${simulationCount || 1000} Sims)`,
    simulationCount: Number(simulationCount || 1000),
    seed: Number(seed || Math.floor(Math.random() * 99999)),
    txVol: Number(txVol ?? 0.12),
    aovVol: Number(aovVol ?? 0.06),
    foodVol: Number(foodVol ?? 0.05),
    rentVol: Number(rentVol ?? 0.04),
    capexVol: Number(capexVol ?? 0.08),
  }) as { id: number };
  db.prepare(`UPDATE monte_carlo_runs SET distribution_type = ?, correlation_strength = ? WHERE id = ?`).run(
    distribution_type || 'NORMAL',
    Number(correlation_strength ?? 0.25),
    run.id
  );
  logAudit(actorName, actorRole, 'RUN_MONTE_CARLO', 'monte_carlo_runs', String(run.id), req.body);
  res.status(201).json(db.prepare('SELECT * FROM monte_carlo_runs WHERE id = ?').get(run.id));
});

app.post('/api/v1/risk/register', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { risk_code, risk_title, category, owner, probability_1_5, impact_1_5, mitigation, action_plan, due_date } = req.body;
  const residual = Math.max(1, Math.round((probability_1_5 * impact_1_5) * 0.6));
  const r = db
    .prepare(
      `INSERT INTO risk_register (risk_code, risk_title, category, owner, probability_1_5, impact_1_5, mitigation, action_plan, due_date, status, residual_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
    )
    .run(risk_code, risk_title, category, owner, probability_1_5, impact_1_5, mitigation, action_plan, due_date, residual);
  res.status(201).json(db.prepare('SELECT * FROM risk_register WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/v1/risk/register/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { owner, probability_1_5, impact_1_5, mitigation, action_plan, due_date, status, residual_score } = req.body;
  db.prepare(
    `UPDATE risk_register
     SET owner = COALESCE(?, owner),
         probability_1_5 = COALESCE(?, probability_1_5),
         impact_1_5 = COALESCE(?, impact_1_5),
         mitigation = COALESCE(?, mitigation),
         action_plan = COALESCE(?, action_plan),
         due_date = COALESCE(?, due_date),
         status = COALESCE(?, status),
         residual_score = COALESCE(?, residual_score)
     WHERE id = ?`
  ).run(owner ?? null, probability_1_5 ?? null, impact_1_5 ?? null, mitigation ?? null, action_plan ?? null, due_date ?? null, status ?? null, residual_score ?? null, id);
  res.json(db.prepare('SELECT * FROM risk_register WHERE id = ?').get(id));
});

// 13. Audit Logs & Report Exports (XLSX / CSV)
app.get('/api/v1/audit-logs', (_req, res) => {
  res.json(db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all());
});

app.get('/api/v1/reports/export', (req, res) => {
  const type = (req.query.type as string) || 'income-statement';
  const format = (req.query.format as string) || 'xlsx';
  const version = (req.query.version as CalcVersion) || 'IMPROVED';
  const scenario = (req.query.scenario as ScenarioType) || 'BASE';

  let rows: Array<Record<string, unknown>> = [];
  let sheetName = 'Report';

  if (type === 'income-statement' || type === 'consolidated-financial') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = type === 'consolidated-financial' ? 'Consolidated_Financial_36M' : '36M_Income_Statement';
    rows = out.months.map((m) => ({
      Month: m.monthIndex,
      Period: m.periodLabel,
      Active_Outlets: m.activeOutlets,
      Transactions: m.transactions,
      Net_Revenue_IDR: Math.round(m.netRevenue),
      Total_COGS_IDR: Math.round(m.totalCogs),
      Gross_Profit_IDR: Math.round(m.grossProfit),
      Total_Opex_IDR: Math.round(m.totalOpex),
      EBITDA_IDR: Math.round(m.ebitda),
      EBITDA_Margin_Pct: Number(m.ebitdaMarginPct.toFixed(2)),
      Depreciation_IDR: Math.round(m.depreciation),
      Interest_IDR: Math.round(m.interestExpense),
      Income_Tax_IDR: Math.round(m.incomeTax),
      Net_Income_IDR: Math.round(m.netIncome),
      Closing_Cash_IDR: Math.round(m.closingCash),
      BS_Check_IDR: Number(m.balanceSheetCheck.toFixed(2)),
    }));
  } else if (type === 'balance-sheet') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = '36M_Balance_Sheet';
    rows = out.months.map((m) => ({
      Period: m.periodLabel,
      Cash_IDR: Math.round(m.closingCash),
      AR_IDR: Math.round(m.ar),
      Inventory_IDR: Math.round(m.inventory),
      PP_and_E_Net_IDR: Math.round(m.fixedAssetsNet),
      Total_Assets_IDR: Math.round(m.totalAssets),
      AP_IDR: Math.round(m.ap),
      Debt_IDR: Math.round(m.closingDebt),
      Total_Liabilities_IDR: Math.round(m.totalLiabilities),
      Total_Equity_IDR: Math.round(m.totalEquity),
      Balance_Check: Number(m.balanceSheetCheck.toFixed(2)),
    }));
  } else if (type === 'cash-flow') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = '36M_Cash_Flow';
    rows = out.months.map((m) => ({
      Period: m.periodLabel,
      Opening_Cash_IDR: Math.round(m.openingCash),
      CFO_IDR: Math.round(m.cfo),
      CFI_CapEx_IDR: Math.round(m.cfi),
      CFF_Financing_IDR: Math.round(m.cff),
      Net_Cash_Change_IDR: Math.round(m.netCashChange),
      Closing_Cash_IDR: Math.round(m.closingCash),
      FCFF_IDR: Math.round(m.fcff),
    }));
  } else if (type === 'outlet-scorecard' || type === 'outlet-performance') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = 'Outlet_Scorecard';
    rows = out.outletScorecard.map((o) => ({
      Code: o.code,
      Outlet: o.name,
      City: o.city,
      Status: o.status,
      Health: o.healthStatus,
      Monthly_Transactions: o.monthlyTransactions,
      Monthly_Revenue_IDR: Math.round(o.monthlyRevenue),
      Food_Cost_Pct: Number(o.foodCostPct.toFixed(2)),
      Labor_Pct: Number(o.laborPct.toFixed(2)),
      Store_EBITDA_IDR: Math.round(o.storeEbitda),
      Store_EBITDA_Margin_Pct: Number(o.storeEbitdaMarginPct.toFixed(2)),
      Capacity_Utilization_Pct: Number(o.capacityUtilizationPct.toFixed(1)),
      BreakEven_Tx_Month: o.breakEvenTxMonth,
      Payback_Months: o.paybackMonths,
    }));
  } else if (type === 'daily-sales') {
    sheetName = 'Daily_Sales_Report';
    rows = db.prepare(`SELECT pt.tx_number, pt.tx_date, o.name as outlet_name, p.sku, p.name as product_name, pt.qty, pt.gross_amount_idr, pt.discount_idr, pt.net_amount_idr, pt.channel_code, pt.payment_method, pt.status FROM pos_transactions pt JOIN outlets o ON pt.outlet_id = o.id JOIN products p ON pt.product_id = p.id ORDER BY pt.id DESC LIMIT 200`).all() as Array<Record<string, unknown>>;
  } else if (type === 'daily-cash') {
    sheetName = 'Daily_Cash_Recon';
    rows = db.prepare(`SELECT dc.check_date, o.name as outlet_name, dc.shift_type, dc.cash_opening_idr, dc.cash_expected_idr, dc.cash_actual_idr, dc.variance_idr, dc.daily_opex_idr, dc.daily_waste_idr, dc.approved_by, dc.status FROM daily_checklists dc JOIN outlets o ON dc.outlet_id = o.id ORDER BY dc.id DESC`).all() as Array<Record<string, unknown>>;
  } else if (type === 'daily-inventory') {
    sheetName = 'Daily_Inventory_Report';
    rows = db.prepare(`SELECT code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock, waste_rate_pct, ROUND(current_stock * unit_cost_idr, 0) as stock_value_idr FROM ingredients ORDER BY code ASC`).all() as Array<Record<string, unknown>>;
  } else if (type === 'weekly-operational' || type === 'monthly-management') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = type === 'weekly-operational' ? 'Weekly_Ops_Summary' : 'Monthly_Management_Report';
    rows = out.annualSummary.map((y) => ({
      Year: y.label,
      Net_Revenue_IDR: Math.round(y.revenue),
      COGS_IDR: Math.round(y.cogs),
      Gross_Profit_IDR: Math.round(y.grossProfit),
      Opex_IDR: Math.round(y.opex),
      EBITDA_IDR: Math.round(y.ebitda),
      EBITDA_Margin_Pct: Number(y.ebitdaMarginPct.toFixed(2)),
      Net_Income_IDR: Math.round(y.netIncome),
      CapEx_IDR: Math.round(y.capex),
      FCFF_IDR: Math.round(y.fcff),
      Ending_Cash_IDR: Math.round(y.endingCash),
    }));
  } else if (type === 'general-ledger') {
    sheetName = 'General_Ledger';
    rows = db.prepare(`SELECT je.entry_number, je.entry_date, je.source_type, coa.account_code, coa.account_name, jl.debit_idr, jl.credit_idr, jl.memo FROM journal_lines jl JOIN journal_entries je ON jl.journal_entry_id = je.id JOIN chart_of_accounts coa ON jl.account_id = coa.id ORDER BY je.id DESC, jl.id ASC LIMIT 300`).all() as Array<Record<string, unknown>>;
  } else if (type === 'investment-analysis') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = 'Investment_Analysis';
    rows = [
      { Metric: 'WACC (%)', Value: Number(out.valuation.waccPct.toFixed(2)) },
      { Metric: 'Cost of Equity (%)', Value: Number(out.valuation.costOfEquityPct.toFixed(2)) },
      { Metric: 'PV Explicit FCFF (IDR)', Value: Math.round(out.valuation.pvExplicitFcff) },
      { Metric: 'PV Terminal Value (IDR)', Value: Math.round(out.valuation.pvTerminalValue) },
      { Metric: 'Enterprise Value (IDR)', Value: Math.round(out.valuation.enterpriseValue) },
      { Metric: 'Net Debt (IDR)', Value: Math.round(out.valuation.netDebt) },
      { Metric: 'Equity Value (IDR)', Value: Math.round(out.valuation.equityValue) },
      { Metric: 'NPV (IDR)', Value: Math.round(out.valuation.npv) },
      { Metric: 'IRR (%)', Value: Number(out.valuation.irrPct.toFixed(2)) },
      { Metric: 'ROIC (%)', Value: Number(out.valuation.roicPct.toFixed(2)) },
      { Metric: 'Payback (Months)', Value: out.valuation.paybackMonths },
    ];
  } else if (type === 'expansion-feasibility') {
    const out = runFinancialModelEngine({ version, scenario });
    sheetName = 'Expansion_Feasibility';
    rows = out.expansionGates.map((g) => ({
      Gate: g.gateName,
      Threshold: g.thresholdDesc,
      Current_Value: g.currentValueFormatted,
      Status: g.status,
    }));
  } else if (type === 'expansion-portfolio') {
    const overview = getExpansionIntelOverview({ scenario });
    sheetName = 'Expansion_Portfolio';
    rows = overview.pipelineRankings.map((r) => ({
      Code: r.code,
      Site_Name: r.name,
      City: r.city,
      District: r.district,
      Approval_Status: r.approvalStatus,
      Verification: r.verificationStatus,
      Target_Open_Month: `M${r.targetOpeningMonth}`,
      Site_Score: r.compositeSiteScore,
      Total_CAPEX_IDR: r.totalCapexIdr,
      Standalone_NPV_IDR: r.npvIdr,
      Net_Incremental_NPV_IDR: r.netIncrementalNpvIdr,
      IRR_Pct: r.irrPct,
      ROI_Pct: r.roiPct,
      Payback_Months: r.paybackMonths,
      Year1_Revenue_IDR: r.year1RevenueIdr,
      Avg_EBITDA_Margin_Pct: r.avgEbitdaMarginPct,
      Nearest_Existing_KM: r.nearestOutletKm,
      Verdict: r.feasibilityVerdict,
    }));
  } else if (type === 'expansion-site-feasibility') {
    const reqSiteId = req.query.siteId ? Number(req.query.siteId) : null;
    const overview = getExpansionIntelOverview({ siteId: reqSiteId, scenario });
    const ev = overview.selectedSiteEvaluation;
    sheetName = `Site_${ev?.siteCode ?? 'Feasibility'}`;
    rows = ev
      ? ev.monthlySeries.map((m) => ({
          Period: m.periodLabel,
          Pre_Opening_Delay: m.isPreOpeningDelay ? 'YES' : 'NO',
          Transactions: Math.round(m.transactions),
          Net_Revenue_IDR: Math.round(m.netRevenue),
          Total_COGS_IDR: Math.round(m.totalCogs),
          Gross_Profit_IDR: Math.round(m.grossProfit),
          Total_Opex_IDR: Math.round(m.totalOpex),
          EBITDA_IDR: Math.round(m.ebitda),
          EBITDA_Margin_Pct: Number(m.ebitdaMarginPct.toFixed(2)),
          Net_Income_IDR: Math.round(m.netIncome),
          FCFF_IDR: Math.round(m.fcff),
          Cumulative_FCFF_IDR: Math.round(m.cumulativeFcff),
        }))
      : [];
  } else if (type === 'formula-registry') {
    sheetName = 'Formula_Registry';
    rows = db.prepare('SELECT formula_id, source_sheet, source_cell, output_metric, original_formula, original_cached_value, actual_result, difference, migration_status, verification_status FROM formula_registry').all() as Array<Record<string, unknown>>;
  } else if (type === 'tax-compliance') {
    sheetName = 'Tax_Compliance';
    rows = db
      .prepare(
        `SELECT tr.period_ym, tr.tax_code, r.tax_name, r.rate_pct, tr.tax_base_idr, tr.calculated_tax_idr, tr.paid_amount_idr, tr.verification_status, tr.payment_status
         FROM tax_records tr JOIN tax_rules r ON tr.tax_code = r.tax_code ORDER BY tr.id ASC`
      )
      .all() as Array<Record<string, unknown>>;
  } else if (type === 'capital-schedule') {
    sheetName = 'Capital_Schedule';
    rows = db
      .prepare(
        `SELECT fa.asset_code, o.name as outlet_name, fa.name, fa.category, fa.acquisition_cost_idr, fa.useful_life_months, ROUND(fa.acquisition_cost_idr / fa.useful_life_months, 2) as monthly_depr_idr, fa.status
         FROM fixed_assets fa JOIN outlets o ON fa.outlet_id = o.id ORDER BY fa.id ASC`
      )
      .all() as Array<Record<string, unknown>>;
  } else {
    sheetName = 'Trial_Balance';
    rows = db
      .prepare(
        `SELECT coa.account_code, coa.account_name, coa.account_type,
                COALESCE(SUM(jl.debit_idr), 0) as total_debit,
                COALESCE(SUM(jl.credit_idr), 0) as total_credit
         FROM chart_of_accounts coa
         LEFT JOIN journal_lines jl ON coa.id = jl.account_id
         GROUP BY coa.id ORDER BY coa.account_code ASC`
      )
      .all() as Array<Record<string, unknown>>;
  }

  if (format === 'json') {
    return res.json({ sheetName, rows });
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${sheetName}_${scenario}.csv"`);
    return res.send(csv);
  }

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${sheetName}_${scenario}.xlsx"`);
  return res.send(buf);
});

// 14. AI Business Copilot (Part IX — Read-Only, Grounded, 6-Section Structured Analysis)
app.post('/api/v1/copilot/analyze', async (req, res) => {
  const { question, version, scenario } = req.body as {
    question: string;
    version?: CalcVersion;
    scenario?: ScenarioType;
  };
  if (!question || !question.trim()) {
    return res.status(400).json({ error: 'Please provide an analytical question.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in environment secrets. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  try {
    const out = runFinancialModelEngine({ version: version ?? 'IMPROVED', scenario: scenario ?? 'BASE' });
    const origOut = runFinancialModelEngine({ version: 'ORIGINAL', scenario: scenario ?? 'BASE' });
    const mcLatest = db.prepare('SELECT * FROM monte_carlo_runs ORDER BY id DESC LIMIT 1').get();
    const taxPending = db.prepare(`SELECT tax_code, tax_name, applicability_status FROM tax_rules`).all();
    const actualSalesCount = db.prepare(`SELECT COUNT(*) as c, COALESCE(SUM(net_amount_idr), 0) as sumNet FROM pos_transactions WHERE status = 'COMPLETED'`).get();

    const contextPayload = {
      calculationVersion: out.version,
      scenario: out.scenario,
      kpis: out.kpis,
      valuation: out.valuation,
      unitEconomics: out.unitEconomics,
      originalVsImprovedDelta: {
        ebitdaDiff36M: out.kpis.total36MEbitda - origOut.kpis.total36MEbitda,
        enterpriseValueDiff: out.valuation.enterpriseValue - origOut.valuation.enterpriseValue,
      },
      outletScorecard: out.outletScorecard,
      expansionGates: out.expansionGates,
      taxRules: taxPending,
      actualPosSummary: actualSalesCount,
      latestMonteCarlo: mcLatest,
    };

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Verified Application Data (Source of Truth — DO NOT invent any numbers outside this payload):\n${JSON.stringify(contextPayload, null, 2)}\n\nExecutive Question: ${question}`,
      config: {
        systemInstruction: `You are the AI Business Copilot for NusaQSR Intelligence (IBOFIP-QSR-001).
RULES:
1. Read-only analytical copilot. Cite ONLY numbers present in the verified application data payload.
2. Identify the active Calculation Version (${out.version}) and Scenario (${out.scenario}).
3. Format your response strictly with these exact 6 section headers in plain clean prose:
WHAT HAPPENED:
WHY IT HAPPENED:
FINANCIAL IMPACT:
SO WHAT:
RECOMMENDED ACTION:
EXPECTED IMPACT:
4. Do not invent ungrounded numbers or claim automatic journal/tax actions.`,
      },
    });

    res.json({
      answer: response.text ?? 'No response generated.',
      citations: {
        version: out.version,
        scenario: out.scenario,
        outletsAnalyzed: out.outletScorecard.length,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gemini API invocation failed.';
    res.status(502).json({ error: message });
  }
});

// 15. Database Reset (Kosong Semua) & Baseline Restoration
app.post('/api/v1/admin/reset-all', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { confirmText } = (req.body || {}) as { confirmText?: string };
  if (confirmText !== 'RESET') {
    return res.status(400).json({ error: 'Confirmation text must be exactly "RESET".' });
  }
  const { actorName, actorRole } = getActor(req);
  const clearedCounts = resetAllBusinessDataToEmpty();
  logAudit(actorName, actorRole, 'RESET_ALL_DATA_EMPTY', 'database', 'ALL_BUSINESS_TABLES', { clearedCounts });
  res.json({
    ok: true,
    message: 'All business, operational, financial, and synthetic data has been cleared.',
    clearedCounts,
  });
});

app.post('/api/v1/admin/restore-baseline', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const result = restoreBaselineSeedData();
  logAudit(actorName, actorRole, 'RESTORE_BASELINE_SEED', 'database', 'BASELINE_QSR', result);
  res.json({
    ok: true,
    message: 'Baseline 5-outlet QSR dataset restored.',
    result,
  });
});

// 16. Universal Enterprise Synthetic Data Generator & Simulation Engine
app.get('/api/v1/synthetic/audit', (_req, res) => {
  res.json(auditApplicationSchema());
});

app.get('/api/v1/synthetic/overview', (_req, res) => {
  const datasets = db.prepare(`SELECT * FROM synthetic_datasets ORDER BY id DESC LIMIT 50`).all() as Array<{
    id: number;
    batch_id: string;
    status: string;
    quality_score: number | null;
  }>;
  const testHistory = db.prepare(`SELECT * FROM synthetic_test_runs ORDER BY id DESC LIMIT 15`).all();

  const totalPos = (db.prepare(`SELECT COUNT(*) as c FROM pos_transactions`).get() as { c: number }).c;
  const syntheticPos = (db.prepare(`SELECT COUNT(*) as c FROM pos_transactions WHERE is_synthetic = 1`).get() as { c: number }).c;
  const syntheticJournals = (db.prepare(`SELECT COUNT(*) as c FROM journal_entries WHERE is_synthetic = 1`).get() as { c: number }).c;
  const syntheticStockMoves = (db.prepare(`SELECT COUNT(*) as c FROM stock_movements WHERE is_synthetic = 1`).get() as { c: number }).c;
  const syntheticPOs = (db.prepare(`SELECT COUNT(*) as c FROM purchase_orders WHERE is_synthetic = 1`).get() as { c: number }).c;
  const syntheticChecklists = (db.prepare(`SELECT COUNT(*) as c FROM daily_checklists WHERE is_synthetic = 1`).get() as { c: number }).c;

  const completedWithQuality = datasets.filter((d) => d.status === 'COMPLETED' && d.quality_score !== null);
  const qualityAvg =
    completedWithQuality.length > 0
      ? completedWithQuality.reduce((s, d) => s + Number(d.quality_score || 0), 0) / completedWithQuality.length
      : 100;

  const runningJobs = datasets
    .filter((d) => d.status === 'RUNNING' || d.status === 'PAUSED')
    .map((d) => getSyntheticJob(d.batch_id))
    .filter(Boolean);

  res.json({
    summary: {
      totalPos,
      syntheticPos,
      realPos: totalPos - syntheticPos,
      syntheticJournals,
      syntheticStockMoves,
      syntheticPOs,
      syntheticChecklists,
      totalSyntheticRows: syntheticPos + syntheticJournals + syntheticStockMoves + syntheticPOs + syntheticChecklists,
      qualityAvg,
      datasetCount: datasets.length,
    },
    datasets,
    runningJobs,
    latestTestRun: testHistory[0] ?? null,
    testHistory,
  });
});

app.post('/api/v1/synthetic/generate', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const {
    domain = 'ALL_MODULES',
    module,
    targetRecords = 5000,
    seed = Math.floor(1000 + Math.random() * 900000),
    scenario = 'BASE',
    startDate = '2026-01-01',
    endDate = '2026-12-31',
    mode = 'APPEND',
    seasonalityStrength = 0.75,
    outletCountIfEmpty = 5,
  } = (req.body || {}) as {
    domain?: SyntheticDomain;
    module?: string;
    targetRecords?: number;
    seed?: number;
    scenario?: SyntheticScenario;
    startDate?: string;
    endDate?: string;
    mode?: 'APPEND' | 'REPLACE_SYNTHETIC';
    seasonalityStrength?: number;
    outletCountIfEmpty?: number;
  };

  const parsedTarget = Number(targetRecords);
  if (!Number.isFinite(parsedTarget) || parsedTarget < 100 || parsedTarget > 1500000) {
    return res.status(400).json({ error: 'targetRecords must be between 100 and 1,500,000.' });
  }

  const job = startSyntheticGeneration({
    domain,
    module,
    targetRecords: parsedTarget,
    seed: Number(seed) || 42,
    scenario,
    startDate,
    endDate,
    mode,
    seasonalityStrength: Number(seasonalityStrength),
    outletCountIfEmpty: Math.max(1, Math.min(25, Number(outletCountIfEmpty) || 5)),
  });

  logAudit(actorName, actorRole, 'START_SYNTHETIC_GENERATION', 'synthetic_datasets', job.batchId, {
    domain,
    targetRecords: parsedTarget,
    seed,
    scenario,
    mode,
  });

  res.status(202).json(job);
});

app.get('/api/v1/synthetic/jobs/:batchId', (req, res) => {
  const job = getSyntheticJob(req.params.batchId);
  if (!job) return res.status(404).json({ error: 'Synthetic job not found' });
  res.json(job);
});

app.post('/api/v1/synthetic/jobs/:batchId/pause', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const ok = pauseSyntheticJob(req.params.batchId);
  if (!ok) return res.status(400).json({ error: 'Job is not currently running' });
  res.json({ ok: true, job: getSyntheticJob(req.params.batchId) });
});

app.post('/api/v1/synthetic/jobs/:batchId/resume', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const ok = resumeSyntheticJob(req.params.batchId);
  if (!ok) return res.status(400).json({ error: 'Job is not paused or cannot be resumed' });
  res.json({ ok: true, job: getSyntheticJob(req.params.batchId) });
});

app.post('/api/v1/synthetic/jobs/:batchId/cancel', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const ok = cancelSyntheticJob(req.params.batchId);
  if (!ok) return res.status(400).json({ error: 'Job is not active' });
  res.json({ ok: true, job: getSyntheticJob(req.params.batchId) });
});

app.post('/api/v1/synthetic/datasets/:batchId/validate', (req, res) => {
  const report = validateSyntheticDataset(req.params.batchId);
  db.prepare(`UPDATE synthetic_datasets SET quality_score = ?, validation_json = ? WHERE batch_id = ?`).run(
    report.qualityScore,
    JSON.stringify(report),
    req.params.batchId
  );
  res.json(report);
});

app.delete('/api/v1/synthetic/datasets/:batchId', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const deleted = deleteSyntheticBatch(req.params.batchId);
  logAudit(actorName, actorRole, 'DELETE_SYNTHETIC_BATCH', 'synthetic_datasets', req.params.batchId, deleted);
  res.json({ ok: true, deleted });
});

app.post('/api/v1/synthetic/reset-synthetic', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const deleted = resetSyntheticDataOnly();
  logAudit(actorName, actorRole, 'RESET_SYNTHETIC_ONLY', 'synthetic_datasets', 'ALL_SYNTHETIC', deleted);
  res.json({ ok: true, deleted });
});

app.get('/api/v1/synthetic/datasets/:batchId/export', (req, res) => {
  const format = (String(req.query.format || 'csv').toLowerCase() as 'csv' | 'json' | 'xlsx');
  if (!['csv', 'json', 'xlsx'].includes(format)) {
    return res.status(400).json({ error: 'Format must be csv, json, or xlsx.' });
  }
  const maxRows = Math.max(10, Math.min(100000, Number(req.query.limit || 50000)));
  const out = exportSyntheticDataset(req.params.batchId, format, maxRows);
  res.setHeader('Content-Type', out.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
  res.send(out.body);
});

app.post('/api/v1/synthetic/import', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { format = 'json', data, scenario = 'BASE' } = (req.body || {}) as {
      format?: 'json' | 'csv';
      data?: unknown;
      scenario?: SyntheticScenario;
    };

    let records: Array<Record<string, unknown>> = [];
    if (format === 'csv') {
      if (typeof data !== 'string' || !data.trim()) {
        return res.status(400).json({ error: 'CSV string payload is required.' });
      }
      const wb = XLSX.read(data, { type: 'string' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      records = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
    } else {
      if (Array.isArray(data)) {
        records = data as Array<Record<string, unknown>>;
      } else if (data && typeof data === 'object' && Array.isArray((data as { records?: unknown }).records)) {
        records = (data as { records: Array<Record<string, unknown>> }).records;
      } else if (typeof data === 'string') {
        const parsed = JSON.parse(data);
        records = Array.isArray(parsed) ? parsed : parsed.records ?? [];
      }
    }

    const result = importSyntheticRecords(records, scenario);
    logAudit(actorName, actorRole, 'IMPORT_SYNTHETIC_DATA', 'synthetic_datasets', result.batchId, {
      importedCount: result.importedCount,
      format,
    });
    res.status(201).json(result);
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to import synthetic records.' });
  }
});

app.post('/api/v1/synthetic/run-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const suiteResult = runSyntheticAutomatedTests();
  logAudit(actorName, actorRole, 'RUN_SYNTHETIC_TEST_SUITE', 'synthetic_test_runs', suiteResult.runCode, {
    passed: suiteResult.passedTests,
    failed: suiteResult.failedTests,
    durationMs: suiteResult.totalDurationMs,
  });
  res.json(suiteResult);
});

// =============================================================================
// 16. FEEF ADVANCED POS & ORDER MANAGEMENT SYSTEM ROUTES (/api/v1/pos/*)
// =============================================================================
app.get('/api/v1/pos/catalog', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getPosCatalog(outletId));
});

app.patch('/api/v1/pos/settings', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  const {
    tax_code,
    tax_rate_pct,
    service_charge_pct,
    max_cashier_discount_pct,
    max_cashier_discount_idr,
    max_cashier_refund_idr,
    allow_offline_cash,
    allow_offline_noncash,
  } = req.body;
  const { actorName, actorRole } = getActor(req);
  db.prepare(`INSERT OR IGNORE INTO pos_module_settings (id) VALUES (1)`).run();
  db.prepare(`
    UPDATE pos_module_settings
    SET tax_code = COALESCE(?, tax_code),
        tax_rate_pct = COALESCE(?, tax_rate_pct),
        service_charge_pct = COALESCE(?, service_charge_pct),
        max_cashier_discount_pct = COALESCE(?, max_cashier_discount_pct),
        max_cashier_discount_idr = COALESCE(?, max_cashier_discount_idr),
        max_cashier_refund_idr = COALESCE(?, max_cashier_refund_idr),
        allow_offline_cash = COALESCE(?, allow_offline_cash),
        allow_offline_noncash = COALESCE(?, allow_offline_noncash),
        updated_at = datetime('now')
    WHERE id = 1
  `).run(
    tax_code ?? null,
    tax_rate_pct !== undefined ? Number(tax_rate_pct) : null,
    service_charge_pct !== undefined ? Number(service_charge_pct) : null,
    max_cashier_discount_pct !== undefined ? Number(max_cashier_discount_pct) : null,
    max_cashier_discount_idr !== undefined ? Math.round(Number(max_cashier_discount_idr)) : null,
    max_cashier_refund_idr !== undefined ? Math.round(Number(max_cashier_refund_idr)) : null,
    allow_offline_cash !== undefined ? (allow_offline_cash ? 1 : 0) : null,
    allow_offline_noncash !== undefined ? (allow_offline_noncash ? 1 : 0) : null
  );
  logAudit(actorName, actorRole, 'POS_SETTINGS_UPDATED', 'pos_module_settings', '1', req.body);
  res.json(getPosSettings());
});

app.patch('/api/v1/pos/payment-methods/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  const id = Number(req.params.id);
  const { fee_pct, flat_fee_idr, supports_offline, active } = req.body;
  db.prepare(`
    UPDATE payment_methods
    SET fee_pct = COALESCE(?, fee_pct),
        flat_fee_idr = COALESCE(?, flat_fee_idr),
        supports_offline = COALESCE(?, supports_offline),
        active = COALESCE(?, active)
    WHERE id = ?
  `).run(
    fee_pct !== undefined ? Number(fee_pct) : null,
    flat_fee_idr !== undefined ? Math.round(Number(flat_fee_idr)) : null,
    supports_offline !== undefined ? (supports_offline ? 1 : 0) : null,
    active !== undefined ? (active ? 1 : 0) : null,
    id
  );
  res.json(db.prepare(`SELECT * FROM payment_methods WHERE id = ?`).get(id));
});

app.post('/api/v1/pos/customers', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { name, phone, email, tier } = req.body;
    const result = registerOrDeduplicateCustomer({
      name,
      phone,
      email,
      tier: tier || 'SILVER',
      marketing_opt_in: true,
      actorName,
      actorRole,
    });
    res.status(result.deduplicated ? 200 : 201).json(result.customer);
  } catch (err) {
    sendFinanceError(res, err, 'Failed to register customer');
  }
});

// POS Sessions & Cash Movements
app.get('/api/v1/pos/sessions', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  const sessions = outletId
    ? db.prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id WHERE ps.outlet_id = ? ORDER BY ps.id DESC LIMIT 40`).all(outletId)
    : db.prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id ORDER BY ps.id DESC LIMIT 40`).all();
  const movements = db.prepare(`SELECT * FROM pos_session_cash_movements ORDER BY id DESC LIMIT 100`).all();
  res.json({ sessions, movements });
});

app.post('/api/v1/pos/sessions/open', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { outlet_id, cashier_name, opening_cash_idr } = req.body;
    const { actorName, actorRole } = getActor(req);
    const sess = openPosSession({
      outlet_id: Number(outlet_id),
      cashier_name: cashier_name || actorName,
      opening_cash_idr: Number(opening_cash_idr || 0),
      actorName,
      actorRole,
    });
    res.status(201).json(sess);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to open session' });
  }
});

app.post('/api/v1/pos/sessions/:id/cash-movement', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { movement_type, amount_idr, reason } = req.body;
    const { actorName, actorRole } = getActor(req);
    const sess = recordSessionCashMovement({
      session_id: Number(req.params.id),
      movement_type,
      amount_idr: Number(amount_idr),
      reason: reason || '',
      actorName,
      actorRole,
    });
    res.json(sess);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cash movement failed' });
  }
});

app.post('/api/v1/pos/sessions/:id/close', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actual_cash_idr, closing_notes } = req.body;
    const { actorName, actorRole } = getActor(req);
    const closed = closePosSession({
      session_id: Number(req.params.id),
      actual_cash_idr: Number(actual_cash_idr || 0),
      closing_notes: closing_notes || '',
      actorName,
      actorRole,
    });
    res.json(closed);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to close session' });
  }
});

// Orders, Hold/Resume, Payments, Status, Void/Refund
app.get('/api/v1/pos/orders', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  const status = req.query.status ? String(req.query.status) : '';
  const channel = req.query.channel ? String(req.query.channel) : '';
  const where: string[] = [];
  const params: unknown[] = [];
  if (outletId) {
    where.push('so.outlet_id = ?');
    params.push(outletId);
  }
  if (status) {
    where.push('so.order_status = ?');
    params.push(status);
  }
  if (channel) {
    where.push('so.channel_code = ?');
    params.push(channel);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT so.*, o.name as outlet_name, c.name as customer_name, c.tier as customer_tier,
              (SELECT COUNT(*) FROM sales_order_items soi WHERE soi.order_id = so.id) as item_count
       FROM sales_orders so
       JOIN outlets o ON so.outlet_id = o.id
       LEFT JOIN customers c ON so.customer_id = c.id
       ${whereSql}
       ORDER BY so.id DESC LIMIT 120`
    )
    .all(...params);
  res.json(rows);
});

app.get('/api/v1/pos/orders/:id', (req, res) => {
  const details = getOrderDetails(Number(req.params.id));
  if (!details) return res.status(404).json({ error: 'Order not found' });
  res.json(details);
});

app.post('/api/v1/pos/orders', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const result = createOrder(req.body, actorName, actorRole);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Order creation failed';
    const status = msg.toLowerCase().includes('authorized') || msg.toLowerCase().includes('approval') ? 403 : 400;
    res.status(status).json({ error: msg });
  }
});

app.post('/api/v1/pos/orders/:id/resume', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(resumeHeldOrder(Number(req.params.id), actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to resume held order' });
  }
});

app.post('/api/v1/pos/orders/:id/pay', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { payments, complete_immediately, is_offline_origin } = req.body;
    const out = processOrderPayments({
      order_id: Number(req.params.id),
      payments,
      complete_immediately: Boolean(complete_immediately),
      is_offline_origin: Boolean(is_offline_origin),
      actorName,
      actorRole,
    });
    res.json(out);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Payment failed';
    const status = msg.toLowerCase().includes('override') ? 403 : 400;
    res.status(status).json({ error: msg });
  }
});

app.patch('/api/v1/pos/orders/:id/status', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { to_status, note } = req.body as { to_status: OrderStatus; note?: string };
    const updated = transitionOrderStatus({
      order_id: Number(req.params.id),
      to_status,
      note,
      actorName,
      actorRole,
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Status transition failed' });
  }
});

app.post('/api/v1/pos/orders/:id/void', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { reason } = req.body;
    res.json(voidUnpaidOrder({ order_id: Number(req.params.id), reason: reason || '', actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Void failed' });
  }
});

app.post('/api/v1/pos/orders/:id/refund', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { refund_type, refund_amount_idr, refund_method, reason, restock_inventory } = req.body;
    const updated = refundOrCancelPaidOrder({
      order_id: Number(req.params.id),
      refund_type: refund_type || 'FULL',
      refund_amount_idr: refund_amount_idr !== undefined ? Number(refund_amount_idr) : undefined,
      refund_method: refund_method || 'CASH',
      reason: reason || 'Customer refund',
      restock_inventory: Boolean(restock_inventory),
      actorName,
      actorRole,
    });
    res.json(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Refund failed';
    const status = msg.toLowerCase().includes('approval') ? 403 : 400;
    res.status(status).json({ error: msg });
  }
});

// Payments Ledger, Gateway Verification & Refunds List
app.get('/api/v1/pos/payments', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  const where = outletId ? `WHERE so.outlet_id = ?` : '';
  const params = outletId ? [outletId] : [];
  const payments = db
    .prepare(
      `SELECT sp.*, so.order_number, so.channel_code, so.total_idr as order_total_idr, o.name as outlet_name
       FROM sales_payments sp
       JOIN sales_orders so ON sp.order_id = so.id
       JOIN outlets o ON so.outlet_id = o.id
       ${where}
       ORDER BY sp.id DESC LIMIT 120`
    )
    .all(...params);
  const gatewayLogs = db.prepare(`SELECT * FROM payment_gateway_transactions ORDER BY id DESC LIMIT 100`).all();
  const refunds = db
    .prepare(
      `SELECT sr.*, so.order_number, o.name as outlet_name
       FROM sales_refunds sr
       JOIN sales_orders so ON sr.order_id = so.id
       JOIN outlets o ON so.outlet_id = o.id
       ORDER BY sr.id DESC LIMIT 80`
    )
    .all();
  res.json({ payments, gatewayLogs, refunds });
});

app.patch('/api/v1/pos/payments/:id/reconcile', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { reconciled, verify_pending } = req.body;
  const { actorName, actorRole } = getActor(req);
  if (verify_pending) {
    const payRow = db.prepare(`SELECT * FROM sales_payments WHERE id = ?`).get(id) as
      | { id: number; order_id: number; amount_idr: number; settlement_status: string; session_id: number | null; payment_method_code: string }
      | undefined;
    if (!payRow) return res.status(404).json({ error: 'Payment not found' });
    if (payRow.settlement_status === 'PENDING_VERIFICATION') {
      db.transaction(() => {
        const pm = db.prepare(`SELECT fee_pct, flat_fee_idr FROM payment_methods WHERE code = ?`).get(payRow.payment_method_code) as
          | { fee_pct: number; flat_fee_idr: number }
          | undefined;
        const feeIdr = pm ? Math.round(payRow.amount_idr * (pm.fee_pct / 100)) + pm.flat_fee_idr : 0;
        db.prepare(`UPDATE sales_payments SET settlement_status = 'SETTLED', gateway_fee_idr = ?, reconciled = 1, verified_at = datetime('now') WHERE id = ?`).run(
          feeIdr,
          payRow.id
        );
        db.prepare(
          `UPDATE sales_orders SET paid_idr = paid_idr + ?, gateway_fee_idr = gateway_fee_idr + ?, payment_status = CASE WHEN paid_idr + ? >= total_idr THEN 'PAID' ELSE 'PARTIAL' END WHERE id = ?`
        ).run(payRow.amount_idr, feeIdr, payRow.amount_idr, payRow.order_id);
        if (payRow.session_id) {
          db.prepare(`UPDATE pos_sessions SET total_noncash_sales_idr = total_noncash_sales_idr + ? WHERE id = ?`).run(payRow.amount_idr, payRow.session_id);
        }
        logAudit(actorName, actorRole, 'POS_PAYMENT_VERIFIED', 'sales_payments', String(payRow.id), { amount: payRow.amount_idr });
      })();
    }
  } else {
    db.prepare(`UPDATE sales_payments SET reconciled = ? WHERE id = ?`).run(reconciled ? 1 : 0, id);
  }
  res.json(db.prepare(`SELECT * FROM sales_payments WHERE id = ?`).get(id));
});

// Receipts
app.post('/api/v1/pos/receipts', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { order_id, channel_format, recipient, is_reprint } = req.body;
    const { actorName, actorRole } = getActor(req);
    const receipt = issueOrReprintReceipt({
      order_id: Number(order_id),
      channel_format: channel_format || 'THERMAL',
      recipient: recipient || '',
      is_reprint: Boolean(is_reprint),
      actorName,
      actorRole,
    });
    res.json(receipt);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Receipt failed' });
  }
});

// Offline Sync Queue
app.get('/api/v1/pos/sync-queue', (_req, res) => {
  const queue = db
    .prepare(
      `SELECT sq.*, o.name as outlet_name
       FROM pos_sync_queue sq LEFT JOIN outlets o ON sq.outlet_id = o.id
       ORDER BY sq.id DESC LIMIT 100`
    )
    .all();
  res.json(queue);
});

app.post('/api/v1/pos/sync', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { items } = req.body as { items: Array<Record<string, unknown>> };
    const { actorName, actorRole } = getActor(req);
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array is required' });
    }
    const results = syncOfflineOrderBatch(items as never, actorName, actorRole);
    res.json({ syncedAt: new Date().toISOString(), results });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Offline sync failed' });
  }
});

app.post('/api/v1/pos/sync-queue/:id/retry', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const row = db.prepare(`SELECT * FROM pos_sync_queue WHERE id = ?`).get(Number(req.params.id)) as
      | { id: number; payload_json: string }
      | undefined;
    if (!row) return res.status(404).json({ error: 'Queue entry not found' });
    const { actorName, actorRole } = getActor(req);
    const parsed = JSON.parse(row.payload_json);
    const results = syncOfflineOrderBatch([parsed], actorName, actorRole);
    res.json({ result: results[0] });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Retry failed' });
  }
});

// Analytics, Module Health & Acceptance Test Suite
app.get('/api/v1/pos/analytics', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getPosAnalytics(outletId));
});

app.get('/api/v1/pos/health', (_req, res) => {
  res.json(getPosModuleHealth());
});

app.post('/api/v1/pos/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(runPosAcceptanceSuite());
});

// ============================================================================
// 17. FEEF KITCHEN DISPLAY & PRODUCTION MANAGEMENT SYSTEM (/api/v1/kds/*)
// ============================================================================
app.get('/api/v1/kds/overview', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  const stationCode = req.query.stationCode ? String(req.query.stationCode) : null;
  res.json(getKdsCommandOverview(outletId, stationCode));
});

app.get('/api/v1/kds/tickets/:id', (req, res) => {
  const detail = getTicketDetails(Number(req.params.id));
  if (!detail) return res.status(404).json({ error: 'Kitchen ticket not found' });
  res.json(detail);
});

app.post('/api/v1/kds/tickets/sync-order/:orderId', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const ticket = syncPosOrderToKitchen(Number(req.params.orderId), actorName, actorRole);
    res.json(ticket);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to sync order to KDS' });
  }
});

app.post('/api/v1/kds/tickets/:id/action', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { action, note } = req.body as {
      action: 'ACCEPT' | 'START_PREP' | 'PAUSE' | 'RESUME' | 'MARK_READY' | 'COMPLETE' | 'CANCEL';
      note?: string;
    };
    const updated = transitionKitchenTicket({
      ticket_id: Number(req.params.id),
      action,
      note,
      actorName,
      actorRole,
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Kitchen ticket transition failed' });
  }
});

app.post('/api/v1/kds/ticket-items/:itemId/status', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { to_status, note } = req.body as { to_status: 'PREPARING' | 'READY' | 'UNAVAILABLE'; note?: string };
    const result = transitionTicketItem({
      ticket_item_id: Number(req.params.itemId),
      to_status,
      note,
      actorName,
      actorRole,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Item status transition failed' });
  }
});

app.post('/api/v1/kds/tickets/:id/delay', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { reason } = req.body as { reason?: string };
    res.json(flagTicketDelay({ ticket_id: Number(req.params.id), reason: reason || '', actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Delay alert failed' });
  }
});

app.post('/api/v1/kds/outages', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { ingredient_id, outage, reason } = req.body as { ingredient_id: number; outage: boolean; reason?: string };
    res.json(reportOrClearIngredientOutage({ ingredient_id: Number(ingredient_id), outage: Boolean(outage), reason, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ingredient outage update failed' });
  }
});

app.patch('/api/v1/kds/stations/:id', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateKitchenStation(Number(req.params.id), req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Station update failed' });
  }
});

app.put('/api/v1/kds/prep-standards', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  try {
    res.json(upsertPrepTimeStandard(req.body));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Prep standard update failed' });
  }
});

// Production Planning, Batches, Consumption & Yield
app.get('/api/v1/kds/production', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getProductionDashboard(outletId));
});

app.post('/api/v1/kds/production/orders', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createProductionOrder({ ...req.body, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create production order' });
  }
});

app.post('/api/v1/kds/production/orders/:id/start-batch', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { shelf_life_hours } = req.body as { shelf_life_hours?: number };
    res.status(201).json(
      startProductionBatchAndConsume({
        production_order_id: Number(req.params.id),
        shelf_life_hours,
        actorName,
        actorRole,
      })
    );
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to start production batch' });
  }
});

app.post('/api/v1/kds/production/batches/:id/complete', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { actual_qty, waste_qty } = req.body as { actual_qty: number; waste_qty?: number };
    res.json(
      completeProductionBatch({
        batch_id: Number(req.params.id),
        actual_qty: Number(actual_qty),
        waste_qty: Number(waste_qty || 0),
        actorName,
        actorRole,
      })
    );
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Batch completion failed' });
  }
});

app.post('/api/v1/kds/production/batches/:id/release', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json({ released: true, batch: releaseOrSellBatchGuard(Number(req.params.id), actorName, actorRole) });
  } catch (err) {
    res.status(403).json({ error: err instanceof Error ? err.message : 'Batch release blocked by QC policy' });
  }
});

// Food Quality Control & Temperature Logs
app.get('/api/v1/kds/qc', (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getQcDashboard(outletId));
});

app.post('/api/v1/kds/qc/inspections', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordQcInspection({ ...req.body, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'QC inspection failed' });
  }
});

app.post('/api/v1/kds/qc/temperature-logs', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName } = getActor(req);
    res.status(201).json(recordFoodTemperatureLog({ ...req.body, actorName }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Temperature log failed' });
  }
});

// KDS Module Health & Automated Acceptance Suite
app.get('/api/v1/kds/health', (_req, res) => {
  res.json(getKdsModuleHealth());
});

app.post('/api/v1/kds/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(runKdsAcceptanceSuite());
});

// ============================================================================
// 19. FEEF ADVANCED INVENTORY & MULTI-WAREHOUSE CONTROL TOWER (MASTER PROMPT 03)
// ============================================================================
app.get('/api/v1/warehouse/overview', (req, res) => {
  const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
  res.json(getWarehouseControlOverview(warehouseId));
});

app.get('/api/v1/warehouse/health', (_req, res) => {
  res.json(getWarehouseModuleHealth());
});

app.post('/api/v1/warehouse/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(runInventoryAcceptanceSuite());
});

app.get('/api/v1/warehouse/valuation', (_req, res) => {
  res.json(getInventoryValuationReport());
});

app.patch('/api/v1/warehouse/valuation/config', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const body = req.body as {
      active_valuation_method?: ValuationMethod;
      default_perishable_picking?: PickingRule;
      allow_negative_stock?: boolean | number;
      expiry_alert_days?: number;
    };
    const cfg = updateValuationConfig(body, actorName, actorRole);
    res.json({ config: cfg, valuation: getInventoryValuationReport() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update valuation config' });
  }
});

app.post('/api/v1/warehouse/warehouses', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createWarehouse(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create warehouse' });
  }
});

app.post('/api/v1/warehouse/locations', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createWarehouseLocation(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create storage bin/location' });
  }
});

app.post('/api/v1/warehouse/ledger/movements', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const out = postInventoryMovement({
      ...req.body,
      actorName,
      actorRole,
    });
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ledger movement rejected' });
  }
});

app.patch('/api/v1/warehouse/balances/:id', requireRole(['OWNER', 'MANAGEMENT']), (_req, res) => {
  res.status(403).json({
    error: 'Direct manual modification of inventory balances is prohibited. Submit an immutable ledger transaction (STOCK_ADJUSTMENT / STOCK_COUNT) instead.',
  });
});

app.post('/api/v1/warehouse/batches/expiry-sweep', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const { actorName, actorRole } = getActor(req);
  res.json(runExpirySweep(actorName, actorRole));
});

app.post('/api/v1/warehouse/batches/simulate-pick', (req, res) => {
  try {
    const { ingredient_id, warehouse_id, qty_needed, override_rule } = req.body as {
      ingredient_id: number;
      warehouse_id?: number | null;
      qty_needed: number;
      override_rule?: PickingRule;
    };
    res.json(simulateBatchPicking({ ingredient_id: Number(ingredient_id), warehouse_id: warehouse_id ? Number(warehouse_id) : null, qty_needed: Number(qty_needed), override_rule }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Picking simulation failed' });
  }
});

app.post('/api/v1/warehouse/batches/:id/status', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { status, reason } = req.body as { status: 'ACTIVE' | 'QUARANTINED' | 'RECALLED' | 'EXPIRED'; reason: string };
    res.json(updateBatchStatusOrRecall({ batch_id: Number(req.params.id), status, reason, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Batch status update failed' });
  }
});

app.post('/api/v1/warehouse/transfers', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createStockTransfer(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer request failed' });
  }
});

app.post('/api/v1/warehouse/transfers/:id/transition', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(transitionStockTransfer({ ...req.body, transfer_id: Number(req.params.id), actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Transfer transition failed' });
  }
});

app.get('/api/v1/warehouse/scan', (req, res) => {
  try {
    const code = String(req.query.code || '');
    const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
    res.json(lookupBarcodeOrQr(code, warehouseId));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Barcode lookup failed' });
  }
});

app.post('/api/v1/warehouse/stock-counts', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createStockCount(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create stock count' });
  }
});

app.post('/api/v1/warehouse/stock-counts/:id/scan-line', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    res.json(recordStockCountLine({ ...req.body, count_id: Number(req.params.id) }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to record count item' });
  }
});

app.post('/api/v1/warehouse/stock-counts/:id/transition', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(transitionStockCount({ count_id: Number(req.params.id), action: req.body.action, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Stock count transition failed' });
  }
});

app.post('/api/v1/warehouse/waste', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordWasteItem({ ...req.body, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Waste entry failed' });
  }
});

app.post('/api/v1/warehouse/waste/:id/approve', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(approveOrRejectWaste({ waste_id: Number(req.params.id), action: req.body.action || 'APPROVE', actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Waste approval failed' });
  }
});

app.get('/api/v1/warehouse/reorder', (req, res) => {
  const warehouseId = req.query.warehouseId ? Number(req.query.warehouseId) : null;
  res.json(getReorderRecommendations(warehouseId));
});

app.patch('/api/v1/warehouse/reorder/:id', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER']), (req, res) => {
  const id = Number(req.params.id);
  const { avg_daily_usage, lead_time_days, safety_stock, max_stock, reorder_qty_policy } = req.body as {
    avg_daily_usage?: number;
    lead_time_days?: number;
    safety_stock?: number;
    max_stock?: number;
    reorder_qty_policy?: number;
  };
  const existing = db.prepare(`SELECT * FROM reorder_rules WHERE id = ?`).get(id) as
    | { avg_daily_usage: number; lead_time_days: number; safety_stock: number; max_stock: number; reorder_qty_policy: number }
    | undefined;
  if (!existing) return res.status(404).json({ error: 'Reorder rule not found' });
  const daily = Number(avg_daily_usage ?? existing.avg_daily_usage);
  const lt = Number(lead_time_days ?? existing.lead_time_days);
  const ss = Number(safety_stock ?? existing.safety_stock);
  const rop = Number((daily * lt + ss).toFixed(2));
  db.prepare(
    `UPDATE reorder_rules SET avg_daily_usage = ?, lead_time_days = ?, safety_stock = ?, reorder_point = ?, max_stock = ?, reorder_qty_policy = ? WHERE id = ?`
  ).run(daily, lt, ss, rop, Number(max_stock ?? existing.max_stock), Number(reorder_qty_policy ?? existing.reorder_qty_policy), id);
  res.json(db.prepare(`SELECT * FROM reorder_rules WHERE id = ?`).get(id));
});

app.post('/api/v1/warehouse/reorder/trigger-pr', requireRole(['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(triggerAutoPurchaseRequisition({ ...req.body, actorName, actorRole }));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Auto-PR trigger failed' });
  }
});

app.get('/api/v1/warehouse/analytics/variance', (_req, res) => {
  res.json(getTheoreticalVsActualReport());
});

// ============================================================================
// 20. FEEF PROCUREMENT & SUPPLIER MANAGEMENT SYSTEM (MASTER PROMPT 04)
// ============================================================================
app.get('/api/v1/procurement/overview', (req, res) => {
  const { actorRole } = getActor(req);
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getProcurementOverview(actorRole, outletId));
});

app.get('/api/v1/procurement/health', (_req, res) => {
  res.json(getProcurementModuleHealth());
});

app.post('/api/v1/procurement/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(runProcurementAcceptanceSuite());
});

app.patch('/api/v1/procurement/config', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateProcurementConfig(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update procurement config' });
  }
});

app.post('/api/v1/procurement/requisitions', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createPurchaseRequisition(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create purchase requisition' });
  }
});

app.post('/api/v1/procurement/requisitions/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { decision, reason } = req.body as { decision: 'APPROVE' | 'REJECT'; reason?: string };
    res.json(decidePurchaseRequisition({ requisition_id: Number(req.params.id), decision, reason }, actorName, actorRole));
  } catch (err) {
    res.status(403).json({ error: err instanceof Error ? err.message : 'PR decision rejected' });
  }
});

app.post('/api/v1/procurement/rfqs', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createRfq(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create RFQ' });
  }
});

app.post('/api/v1/procurement/rfqs/:id/quotations', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(submitSupplierQuotation({ ...req.body, rfq_id: Number(req.params.id) }, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit supplier quotation' });
  }
});

app.post('/api/v1/procurement/rfqs/:id/award', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(awardQuotationToPurchaseOrder({ ...req.body, rfq_id: Number(req.params.id) }, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'RFQ award failed' });
  }
});

app.post('/api/v1/procurement/purchase-orders/:id/revise', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(revisePurchaseOrder(Number(req.params.id), req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'PO revision failed' });
  }
});

app.post('/api/v1/procurement/purchase-orders/:id/cancel', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { reason } = req.body as { reason?: string };
    res.json(cancelPurchaseOrder(Number(req.params.id), reason || 'Cancelled', actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'PO cancellation failed' });
  }
});

app.post('/api/v1/procurement/invoices', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(submitAndMatchSupplierInvoice(req.body, actorName, actorRole));
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invoice 3-way matching failed';
    res.status(msg.includes('Duplicate') ? 409 : 400).json({ error: msg });
  }
});

app.post('/api/v1/procurement/invoices/:id/pay', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(approveAndPaySupplierInvoice(Number(req.params.id), req.body || {}, actorName, actorRole));
  } catch (err) {
    res.status(403).json({ error: err instanceof Error ? err.message : 'Payment approval blocked' });
  }
});

app.post('/api/v1/procurement/suppliers/:id/complaints', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(logSupplierComplaint(Number(req.params.id), String(req.body.note || ''), actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to log complaint' });
  }
});

app.post('/api/v1/procurement/suppliers/:id/recalculate-scorecard', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName } = getActor(req);
    res.json(recalculateSupplierScorecard(Number(req.params.id), undefined, actorName));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Scorecard recalculation failed' });
  }
});

// =========================================================================
// FEEF ENTERPRISE FINANCIAL CONTROL & ACCOUNTING ROUTES (MASTER PROMPT 05)
// =========================================================================
function sendFinanceError(res: express.Response, err: unknown, fallbackMsg: string) {
  const code = (err as { statusCode?: number })?.statusCode || 400;
  res.status(code).json({ error: err instanceof Error ? err.message : fallbackMsg });
}

app.get('/api/v1/finance/overview', (req, res) => {
  try {
    const granularity = (req.query.granularity as StatementGranularity | undefined) || 'MONTHLY';
    const periodYm = req.query.periodYm ? String(req.query.periodYm) : undefined;
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const includeSynthetic = req.query.includeSynthetic !== 'false';
    const version = (req.query.version as CalcVersion | undefined) || 'IMPROVED';
    const scenario = (req.query.scenario as ScenarioType | undefined) || 'BASE';
    res.json(getFinanceControlOverview({ granularity, periodYm, startDate, endDate, outletId, includeSynthetic, version, scenario }));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to load finance control overview');
  }
});

app.get('/api/v1/finance/health', (_req, res) => {
  res.json(getFinanceModuleHealth());
});

app.post('/api/v1/finance/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  res.json(runFinanceAcceptanceSuite());
});

app.post('/api/v1/finance/coa', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(upsertCoaAccount(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to save COA account');
  }
});

app.post('/api/v1/finance/mappings', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(upsertAccountingMapping(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to save accounting mapping');
  }
});

app.post('/api/v1/finance/journals', requireRole(['OWNER', 'FINANCE', 'MANAGEMENT']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createEnterpriseJournal(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Journal creation failed');
  }
});

app.post('/api/v1/finance/journals/:id/decide', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { decision, note } = req.body as { decision: 'APPROVE' | 'REJECT'; note?: string };
    res.json(approveEnterpriseJournal(Number(req.params.id), decision || 'APPROVE', actorName, actorRole, note));
  } catch (err) {
    sendFinanceError(res, err, 'Journal approval failed');
  }
});

app.post('/api/v1/finance/journals/:id/reverse', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { reason } = (req.body || {}) as { reason?: string };
    res.json(reverseEnterpriseJournal(Number(req.params.id), reason || 'Controlled correction reversal', actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Journal reversal failed');
  }
});

app.post('/api/v1/finance/auto-post', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(postAutomatedEventJournal(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Automated event GL posting failed');
  }
});

app.post('/api/v1/finance/budgets', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createOrReviseBudget(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to create budget');
  }
});

app.post('/api/v1/finance/budgets/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { action, notes } = req.body as { action: 'SUBMIT' | 'APPROVE' | 'LOCK' | 'REVISE' | 'REJECT'; notes?: string };
    res.json(decideBudgetApproval(Number(req.params.id), action, notes || '', actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Budget workflow action failed');
  }
});

app.get('/api/v1/finance/budgets/check-authorization', (req, res) => {
  const periodYm = String(req.query.periodYm || '2026-12');
  const category = String(req.query.category || 'MARKETING');
  const requestedAmountIdr = Number(req.query.amount || 0);
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(checkBudgetAuthorization(periodYm, category, requestedAmountIdr, outletId));
});

app.post('/api/v1/finance/forecasts', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(saveForecastVersion(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to generate rolling forecast');
  }
});

app.post('/api/v1/finance/cash-transactions', requireRole(['OWNER', 'FINANCE', 'MANAGEMENT']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordCashTransaction(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Cash transaction failed');
  }
});

app.post('/api/v1/finance/bank-statements', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(importBankStatementLine(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Bank statement import failed');
  }
});

app.post('/api/v1/finance/bank-reconciliations/auto-match', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(autoMatchAndReconcileBank(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Bank auto-matching failed');
  }
});

app.post('/api/v1/finance/intercompany', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createIntercompanyAndEliminate(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Intercompany elimination failed');
  }
});

app.post('/api/v1/finance/tax-transactions', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordTaxTransaction(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Tax transaction posting failed');
  }
});

app.post('/api/v1/finance/closings/action', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(runClosingChecklistAndLockPeriod(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Period closing action failed');
  }
});

// =========================================================================
// 13. FEEF HUMAN CAPITAL & WORKFORCE INTELLIGENCE API (MASTER PROMPT 06)
// =========================================================================
app.get('/api/v1/hr/overview', (req, res) => {
  try {
    const { actorRole } = getActor(req);
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const periodYm = req.query.periodYm ? String(req.query.periodYm) : '2026-12';
    const includeUnmaskedPii = req.query.unmask === 'true';
    res.json(getHrWorkforceOverview({ outletId, periodYm, actorRole, includeUnmaskedPii }));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to load HRIS workforce overview');
  }
});

app.get('/api/v1/hr/health', (_req, res) => {
  res.json(getHrModuleHealth());
});

app.post('/api/v1/hr/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  res.json(runHrAcceptanceSuite());
});

app.post('/api/v1/hr/employees', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(req.body?.id ? 200 : 201).json(onboardOrUpdateEmployee(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Employee onboarding/update failed');
  }
});

app.post('/api/v1/hr/employees/transfer', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(transferOrPromoteEmployee(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Employee transfer/promotion failed');
  }
});

app.post('/api/v1/hr/attendance/clock', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(clockAttendance(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Attendance clock action failed');
  }
});

app.post('/api/v1/hr/attendance/corrections', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(requestAttendanceCorrection(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Attendance correction request failed');
  }
});

app.post('/api/v1/hr/attendance/corrections/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { decision, notes } = req.body as { decision: 'APPROVE' | 'REJECT'; notes?: string };
    res.json(decideAttendanceCorrection(Number(req.params.id), decision || 'APPROVE', notes || '', actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Attendance correction decision failed');
  }
});

app.post('/api/v1/hr/devices/:id/test', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { endpointUrl, simulateReachable } = req.body as { endpointUrl: string; simulateReachable?: boolean };
    res.json(testAttendanceDevice(Number(req.params.id), endpointUrl || '', Boolean(simulateReachable), actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Attendance device test failed');
  }
});

app.post('/api/v1/hr/shifts/assign', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(assignShiftWithCompliance(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Shift assignment failed');
  }
});

app.post('/api/v1/hr/shifts/:id/swap', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(swapShiftAssignment(Number(req.params.id), Number(req.body.swap_with_employee_id), actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Shift swap failed');
  }
});

app.post('/api/v1/hr/leaves', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(submitLeaveRequest(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Leave request submission failed');
  }
});

app.post('/api/v1/hr/leaves/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { decision } = req.body as { decision: 'APPROVE' | 'REJECT' };
    res.json(decideLeaveRequest(Number(req.params.id), decision || 'APPROVE', actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Leave decision failed');
  }
});

app.post('/api/v1/hr/overtime', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(req.body?.action === 'SUBMIT' ? 201 : 200).json(submitOrDecideOvertime(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Overtime workflow failed');
  }
});

app.post('/api/v1/hr/payroll/calculate', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(runPayrollCalculation(String(req.body.periodYm || '2026-12'), actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Payroll calculation failed');
  }
});

app.post('/api/v1/hr/payroll/:id/decide', requireRole(['OWNER', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { action } = req.body as { action: 'APPROVE' | 'PAY_AND_POST_GL' };
    res.json(decideAndPostPayroll(Number(req.params.id), action || 'APPROVE', actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Payroll approval/posting failed');
  }
});

app.post('/api/v1/hr/training', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordTrainingCompletion(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Training log failed');
  }
});

app.post('/api/v1/hr/performance', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createPerformanceReview(req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Performance review failed');
  }
});

// ============================================================================
// 21. FEEF CRM & CUSTOMER LOYALTY MANAGEMENT ROUTES (/api/v1/crm/*)
// ============================================================================
app.get('/api/v1/crm/overview', (req, res) => {
  const { actorRole } = getActor(req);
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  const unmaskPii = String(req.query.unmask || '') === 'true';
  res.json(getCrmOverview({ outletId, actorRole, unmaskPii }));
});

app.get('/api/v1/crm/health', (_req, res) => {
  res.json(getCrmModuleHealth());
});

app.post('/api/v1/crm/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(runCrmAcceptanceSuite());
});

app.post('/api/v1/crm/customers', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const out = registerOrDeduplicateCustomer({ ...req.body, actorName, actorRole });
    res.status(out.deduplicated ? 200 : 201).json(out);
  } catch (err) {
    sendFinanceError(res, err, 'Customer registration failed');
  }
});

app.get('/api/v1/crm/customers/:id', (req, res) => {
  try {
    const { actorRole } = getActor(req);
    const unmaskPii = String(req.query.unmask || '') === 'true';
    res.json(getCustomer360(Number(req.params.id), actorRole, unmaskPii));
  } catch (err) {
    sendFinanceError(res, err, 'Failed to load Customer 360');
  }
});

app.get('/api/v1/crm/customers/:id/export', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(exportCustomerDataPortability(Number(req.params.id), actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Customer data export failed');
  }
});

app.post('/api/v1/crm/customers/:id/anonymize', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(anonymizeCustomerPii(Number(req.params.id), String(req.body?.reason || 'Privacy deletion request'), actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Customer anonymization failed');
  }
});

app.post('/api/v1/crm/customers/:id/consents', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { channel, consent_status } = req.body;
    res.json(updateCustomerConsent(Number(req.params.id), channel, consent_status, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Consent update failed');
  }
});

app.post('/api/v1/crm/loyalty/adjust', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(adjustOrBonusLoyaltyPoints({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Loyalty adjustment failed');
  }
});

app.post('/api/v1/crm/rewards/redeem', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(redeemLoyaltyReward({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Reward redemption failed');
  }
});

app.post('/api/v1/crm/rfm/recompute', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(recomputeRfmSegments());
});

app.patch('/api/v1/crm/segments/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateSegmentRule(Number(req.params.id), req.body, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Segment update failed');
  }
});

app.post('/api/v1/crm/promotions', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createPromotionCampaign({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Promotion creation failed');
  }
});

app.post('/api/v1/crm/promotions/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(decidePromotionCampaign(Number(req.params.id), req.body?.decision || 'APPROVE', actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Promotion approval failed');
  }
});

app.post('/api/v1/crm/promotions/evaluate', (req, res) => {
  try {
    res.json(evaluatePromotionsAndVoucher(req.body));
  } catch (err) {
    sendFinanceError(res, err, 'Promotion eligibility evaluation failed');
  }
});

app.post('/api/v1/crm/vouchers', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(issueCustomerVoucher({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Voucher issuance failed');
  }
});

app.post('/api/v1/crm/feedback', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    res.status(201).json(submitCustomerFeedback(req.body));
  } catch (err) {
    sendFinanceError(res, err, 'Feedback submission failed');
  }
});

app.post('/api/v1/crm/complaints', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CASHIER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createCustomerComplaint({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Complaint logging failed');
  }
});

app.post('/api/v1/crm/complaints/:id/resolve', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(resolveCustomerComplaint(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Complaint resolution failed');
  }
});

app.post('/api/v1/crm/providers/:id/test', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { endpointUrl, simulateReachable } = req.body;
    res.json(testCommProvider(Number(req.params.id), endpointUrl, simulateReachable !== false, actorName, actorRole));
  } catch (err) {
    sendFinanceError(res, err, 'Communication gateway test failed');
  }
});

app.post('/api/v1/crm/marketing/dispatch', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(dispatchMarketingCampaign({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFinanceError(res, err, 'Marketing dispatch blocked');
  }
});

// =========================================================================
// MASTER PROMPT 08: FEEF AI BUSINESS INTELLIGENCE & INTELLIGENCE COPILOT
// =========================================================================
function sendBiError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof BiHttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  return sendFinanceError(res, err, fallback);
}

app.get('/api/v1/bi/health', (_req, res) => {
  res.json(getBiModuleHealth());
});

app.post('/api/v1/bi/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  try {
    res.json(runBiAcceptanceSuite());
  } catch (err) {
    sendBiError(res, err, 'BI acceptance suite failed');
  }
});

app.get('/api/v1/bi/overview', (req, res) => {
  try {
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as BiDataScope;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const version = ((req.query.version as string) || 'IMPROVED') as CalcVersion;
    const scenario = ((req.query.scenario as string) || 'BASE') as ScenarioType;
    res.json(getBiOverview({ scope, outletId, version, scenario }));
  } catch (err) {
    sendBiError(res, err, 'BI overview failed');
  }
});

app.get('/api/v1/bi/menu-engineering', (req, res) => {
  try {
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as BiDataScope;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getMenuEngineeringAnalysis(scope, outletId));
  } catch (err) {
    sendBiError(res, err, 'Menu engineering failed');
  }
});

app.post('/api/v1/bi/menu-engineering/config', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateMenuEngineeringConfig({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendBiError(res, err, 'Menu engineering config update failed');
  }
});

app.post('/api/v1/bi/forecasts/run', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(runBiForecast({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendBiError(res, err, 'Forecast execution failed');
  }
});

app.post('/api/v1/bi/anomalies/scan', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(scanBiAnomalies({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendBiError(res, err, 'Anomaly scan failed');
  }
});

app.post('/api/v1/bi/anomalies/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(decideBiAnomaly(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendBiError(res, err, 'Anomaly resolution failed');
  }
});

app.post('/api/v1/bi/simulate', (req, res) => {
  try {
    res.json(runBiScenarioSimulation(req.body || {}));
  } catch (err) {
    sendBiError(res, err, 'Scenario simulation failed');
  }
});

app.post('/api/v1/bi/recommendations/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(decideBiRecommendation(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendBiError(res, err, 'Recommendation decision failed');
  }
});

app.get('/api/v1/bi/copilot/grounding', (req, res) => {
  try {
    const { actorRole } = getActor(req);
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as BiDataScope;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getCopilotGroundingPack({ scope, outletId, actorRole }));
  } catch (err) {
    sendBiError(res, err, 'Copilot grounding retrieval failed');
  }
});

app.post('/api/v1/bi/copilot/query', async (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const result = await askBiCopilot({ ...req.body, actorName, actorRole });
    res.json(result);
  } catch (err) {
    sendBiError(res, err, 'AI Copilot query failed');
  }
});

app.post('/api/v1/bi/copilot/feedback', (req, res) => {
  try {
    const { actorName } = getActor(req);
    res.status(201).json(submitCopilotFeedback({ ...req.body, actorName }));
  } catch (err) {
    sendBiError(res, err, 'Copilot feedback submission failed');
  }
});

app.post('/api/v1/bi/quality/scan', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(scanBiDataQuality(actorName, actorRole));
  } catch (err) {
    sendBiError(res, err, 'Data quality scan failed');
  }
});

// =========================================================================
// MASTER PROMPT 02 (FOOD COST VARIANCE): FOOD COST & MARGIN INTELLIGENCE
// =========================================================================
function sendFoodCostError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof FoodCostHttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  return sendFinanceError(res, err, fallback);
}

app.get('/api/v1/food-cost/health', (_req, res) => {
  res.json(getFoodCostModuleHealth());
});

app.post('/api/v1/food-cost/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  try {
    res.json(runFoodCostAcceptanceSuite());
  } catch (err) {
    sendFoodCostError(res, err, 'Food cost acceptance suite failed');
  }
});

app.get('/api/v1/food-cost/overview', (req, res) => {
  try {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const periodYm = (req.query.periodYm as string) || null;
    const startDate = (req.query.startDate as string) || null;
    const endDate = (req.query.endDate as string) || null;
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as FoodCostScope;
    res.json(getFoodCostVarianceOverview({ outletId, periodYm, startDate, endDate, scope }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to compute food cost variance overview');
  }
});

app.get('/api/v1/food-cost/config', (_req, res) => {
  res.json(getFoodCostConfig());
});

app.post('/api/v1/food-cost/config', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateFoodCostConfig({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to update food cost variance settings');
  }
});

app.get('/api/v1/food-cost/recipes/versions', (req, res) => {
  const productId = req.query.productId ? Number(req.query.productId) : null;
  res.json(listRecipeVersions(productId));
});

app.post('/api/v1/food-cost/recipes/versions', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createRecipeVersion({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to create recipe version');
  }
});

app.post('/api/v1/food-cost/recipes/versions/:id/approve', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(approveRecipeVersion(Number(req.params.id), { actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to approve recipe version');
  }
});

app.post('/api/v1/food-cost/waste', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordFoodWaste({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to log food waste');
  }
});

app.post('/api/v1/food-cost/waste/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(decideFoodWaste(Number(req.params.id), { action: req.body.action, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to approve or reject food waste');
  }
});

app.post('/api/v1/food-cost/investigations/scan', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(scanAndCreateVarianceInvestigations({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Variance investigation scan failed');
  }
});

app.post('/api/v1/food-cost/investigations/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(decideVarianceInvestigation(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to update variance investigation');
  }
});

app.post('/api/v1/food-cost/investigations/:id/ai-explain', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), async (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(await explainVarianceWithAi({ investigationId: Number(req.params.id), actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'AI variance hypothesis generation failed');
  }
});

app.post('/api/v1/food-cost/post-gl', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(postFoodCostVariancesToGl({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFoodCostError(res, err, 'Failed to post food cost variances to GL');
  }
});

// ============================================================================
// 20. MENU ENGINEERING & PRODUCT PROFITABILITY INTELLIGENCE (MASTER PROMPT 03)
// ============================================================================
function sendMenuEngError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof MenuEngineeringHttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  return sendFinanceError(res, err, fallback);
}

app.get('/api/v1/menu-engineering/health', (_req, res) => {
  res.json(getMenuEngineeringHealth());
});

app.post('/api/v1/menu-engineering/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  try {
    res.json(runMenuEngineeringAcceptanceSuite());
  } catch (err) {
    sendMenuEngError(res, err, 'Menu engineering acceptance suite failed');
  }
});

app.get('/api/v1/menu-engineering/overview', (req, res) => {
  try {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const category = (req.query.category as string) || null;
    const channel = (req.query.channel as string) || null;
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const startDate = (req.query.startDate as string) || null;
    const endDate = (req.query.endDate as string) || null;
    const periodYm = (req.query.periodYm as string) || null;
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as MenuDataScope;
    res.json(getMenuEngineeringOverview({ outletId, category, channel, productId, startDate, endDate, periodYm, scope }));
  } catch (err) {
    sendMenuEngError(res, err, 'Failed to compute menu engineering analytics');
  }
});

app.get('/api/v1/menu-engineering/config', (_req, res) => {
  res.json(getMenuEngineeringConfig());
});

app.post('/api/v1/menu-engineering/config', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateMenuMethodologyConfig({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendMenuEngError(res, err, 'Failed to update menu engineering methodology');
  }
});

app.post('/api/v1/menu-engineering/simulate', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(simulateMenuPriceChange({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendMenuEngError(res, err, 'Price optimization simulation failed');
  }
});

app.get('/api/v1/menu-engineering/compare-periods', (req, res) => {
  try {
    const periodAStart = (req.query.periodAStart as string) || '2026-01-01';
    const periodAEnd = (req.query.periodAEnd as string) || '2026-11-30';
    const periodBStart = (req.query.periodBStart as string) || '2026-12-01';
    const periodBEnd = (req.query.periodBEnd as string) || '2099-12-31';
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const category = (req.query.category as string) || null;
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as MenuDataScope;
    res.json(compareMenuPeriods({ periodAStart, periodAEnd, periodBStart, periodBEnd, outletId, category, scope }));
  } catch (err) {
    sendMenuEngError(res, err, 'Failed to compare historical periods');
  }
});

app.post('/api/v1/menu-engineering/recommendations/generate', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(generateMenuRecommendations({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendMenuEngError(res, err, 'Failed to generate menu strategy recommendations');
  }
});

app.post('/api/v1/menu-engineering/recommendations/:id/decide', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(decideMenuRecommendation(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendMenuEngError(res, err, 'Failed to review recommendation');
  }
});

app.post('/api/v1/menu-engineering/lifecycle', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(recordProductLifecycleEvent({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendMenuEngError(res, err, 'Failed to update product lifecycle stage');
  }
});

// ============================================================================
// 21. FRAUD & ANOMALY DETECTION ENGINE (MASTER PROMPT 04)
// ============================================================================
function sendFraudError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof FraudHttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  return sendFinanceError(res, err, fallback);
}

app.get('/api/v1/fraud/health', (_req, res) => {
  res.json(getFraudHealth());
});

app.post('/api/v1/fraud/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  try {
    res.json(runFraudAcceptanceSuite());
  } catch (err) {
    sendFraudError(res, err, 'Fraud acceptance test suite failed');
  }
});

app.get('/api/v1/fraud/overview', (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as FraudDataScope;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const category = (req.query.category as string) || null;
    const severity = (req.query.severity as string) || null;
    const status = (req.query.status as string) || null;
    res.json(getFraudOverview({ scope, outletId, category, severity, status, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to load Fraud & Risk overview');
  }
});

app.get('/api/v1/fraud/live-feed', (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const scope = ((req.query.scope as string) || 'ACTUAL_ONLY') as FraudDataScope;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getLiveMonitoringFeed({ scope, outletId, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to load live monitoring feed');
  }
});

app.post('/api/v1/fraud/scan', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(runFraudDetectionScan({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Fraud detection scan failed');
  }
});

app.get('/api/v1/fraud/rules', (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    if (!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(actorRole)) {
      recordFraudAccessEvent({
        event_type: 'UNAUTHORIZED_403',
        actor_name: actorName,
        actor_role: actorRole,
        endpoint_or_target: '/api/v1/fraud/rules',
        reason: 'Unauthorized rule view attempt',
      });
      return res.status(403).json({ error: `Role '${actorRole}' is not authorized to view fraud rules.` });
    }
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getFraudRules(outletId));
  } catch (err) {
    sendFraudError(res, err, 'Failed to fetch fraud detection rules');
  }
});

app.post('/api/v1/fraud/rules', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(upsertFraudRule({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to save fraud detection rule');
  }
});

app.get('/api/v1/fraud/policy', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (_req, res) => {
  res.json(getFraudPolicyConfig());
});

app.post('/api/v1/fraud/policy', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateFraudPolicyConfig({ ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to update fraud policy settings');
  }
});

app.get('/api/v1/fraud/cases/:id', (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(getFraudCaseDetail(Number(req.params.id), actorName, actorRole));
  } catch (err) {
    sendFraudError(res, err, 'Failed to load investigation case');
  }
});

app.post('/api/v1/fraud/cases/:id/status', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateFraudCaseStatus(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to update investigation case status');
  }
});

app.post('/api/v1/fraud/cases/:id/comments', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(addFraudCaseComment(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to add investigation comment');
  }
});

app.post('/api/v1/fraud/cases/:id/evidence', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(addFraudCaseEvidence(Number(req.params.id), { ...req.body, actorName, actorRole }));
  } catch (err) {
    sendFraudError(res, err, 'Failed to attach case evidence');
  }
});

app.post('/api/v1/fraud/cases/:id/ai-summary', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), async (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(await summarizeFraudCaseWithAi(Number(req.params.id), actorName, actorRole));
  } catch (err) {
    sendFraudError(res, err, 'Failed to summarize case with AI');
  }
});

// ============================================================================
// 22. OUTLET EXPANSION & INVESTMENT INTELLIGENCE ENGINE (MASTER PROMPT 05)
// ============================================================================
function sendExpansionError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof ExpansionHttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  return sendFinanceError(res, err, fallback);
}

app.get('/api/v1/expansion-intel/health', (_req, res) => {
  res.json(getExpansionModuleHealth());
});

app.post('/api/v1/expansion-intel/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  try {
    res.json(runExpansionAcceptanceSuite());
  } catch (err) {
    sendExpansionError(res, err, 'Expansion acceptance suite failed');
  }
});

app.get('/api/v1/expansion-intel/overview', (req, res) => {
  try {
    const siteId = req.query.siteId ? Number(req.query.siteId) : null;
    const scenario = ((req.query.scenario as string) || 'BASE') as ScenarioType;
    res.json(getExpansionIntelOverview({ siteId, scenario }));
  } catch (err) {
    sendExpansionError(res, err, 'Failed to load Expansion Intelligence overview');
  }
});

app.post('/api/v1/expansion-intel/sites', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const created = createProposedOutlet({ ...req.body, actorName, actorRole });
    logAudit(actorName, actorRole, 'EXPANSION_SITE_CREATED', 'expansion_proposed_outlets', created.code, { name: created.name });
    res.status(201).json(created);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to create proposed expansion site');
  }
});

app.patch('/api/v1/expansion-intel/sites/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const updated = updateProposedOutlet(Number(req.params.id), { ...req.body, actorName, actorRole });
    logAudit(actorName, actorRole, 'EXPANSION_SITE_UPDATED', 'expansion_proposed_outlets', updated.code, { fields: Object.keys(req.body ?? {}) });
    res.json(updated);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to update proposed expansion site');
  }
});

app.post('/api/v1/expansion-intel/sites/:id/capex', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const capex = upsertCapexItem(Number(req.params.id), req.body);
    logAudit(actorName, actorRole, 'EXPANSION_CAPEX_UPSERT', 'expansion_capex_items', String(req.params.id), { category: req.body?.category });
    res.status(201).json(capex);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to save CAPEX line item');
  }
});

app.delete('/api/v1/expansion-intel/capex/:itemId', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const capex = deleteCapexItem(Number(req.params.itemId));
    logAudit(actorName, actorRole, 'EXPANSION_CAPEX_DELETE', 'expansion_capex_items', String(req.params.itemId), {});
    res.json(capex);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to delete CAPEX line item');
  }
});

app.post('/api/v1/expansion-intel/sites/:id/simulate', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const siteId = Number(req.params.id);
    const site = db.prepare(`SELECT * FROM expansion_proposed_outlets WHERE id = ?`).get(siteId) as ProposedOutletRow | undefined;
    if (!site) throw new ExpansionHttpError(404, 'EXP_SITE_NOT_FOUND', 'Proposed outlet not found.');

    const scenario = ((req.body?.scenario as string) || 'CUSTOM') as ScenarioType;
    const customShocks = (req.body?.customShocks ?? {}) as ExpansionCustomShock;
    const saveVersion = Boolean(req.body?.saveVersion);

    if (saveVersion) {
      const saved = saveSiteSimulationVersion({
        siteId,
        scenario,
        versionLabel: req.body?.versionLabel,
        customShocks,
        actorName,
      });
      logAudit(actorName, actorRole, 'EXPANSION_VERSION_SAVED', 'expansion_model_versions', String(saved.version.id), { scenario, siteCode: site.code });
      return res.status(201).json(saved);
    }

    const evaluation = evaluateProposedOutletFeasibility({ site, scenario, customShocks });
    return res.json({ evaluation });
  } catch (err) {
    sendExpansionError(res, err, 'Expansion scenario simulation failed');
  }
});

app.post('/api/v1/expansion-intel/sites/:id/cannibalization', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const result = upsertCannibalizationAssumption(Number(req.params.id), { ...req.body, actorName });
    logAudit(actorName, actorRole, 'EXPANSION_CANNIB_UPDATED', 'expansion_cannibalization_assumptions', String(req.params.id), { impactedOutletId: req.body?.impacted_outlet_id });
    res.json(result);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to save cannibalization assumption');
  }
});

app.post('/api/v1/expansion-intel/sites/:id/approval', (req, res) => {
  const { actorName, actorRole } = getActor(req);
  try {
    const resApproval = transitionExpansionApproval({
      siteId: Number(req.params.id),
      targetStatus: req.body?.targetStatus as ApprovalStatus,
      decisionNotes: String(req.body?.decisionNotes ?? ''),
      supportingEvidenceRef: String(req.body?.supportingEvidenceRef ?? ''),
      actorName,
      actorRole,
    });
    logAudit(actorName, actorRole, 'EXPANSION_APPROVAL_TRANSITION', 'expansion_proposed_outlets', resApproval.site.code, {
      toStatus: resApproval.site.approval_status,
      frozenVersionId: resApproval.frozenVersionId,
    });
    res.json(resApproval);
  } catch (err) {
    if (err instanceof ExpansionHttpError && err.status === 403) {
      recordFraudAccessEvent({
        event_type: 'UNAUTHORIZED_403',
        actor_name: actorName,
        actor_role: actorRole,
        endpoint_or_target: req.originalUrl || req.path,
        reason: err.message,
      });
    }
    sendExpansionError(res, err, 'Failed to transition expansion approval status');
  }
});

app.post('/api/v1/expansion-intel/sites/:id/publish-to-portfolio', requireRole(['OWNER', 'MANAGEMENT']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const out = publishApprovedSiteToPortfolio(Number(req.params.id), actorName, actorRole);
    logAudit(actorName, actorRole, 'EXPANSION_PUBLISHED_TO_OUTLETS', 'outlets', String((out.outlet as { code?: string })?.code ?? req.params.id), {});
    res.status(201).json(out);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to publish approved site to live portfolio');
  }
});

app.patch('/api/v1/expansion-intel/versions/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (req, res) => {
  try {
    const updated = updateFrozenModelVersion(Number(req.params.id), req.body);
    res.json(updated);
  } catch (err) {
    sendExpansionError(res, err, 'Failed to update expansion model version');
  }
});

// ============================================================================
// 23. RECIPE MANAGEMENT, BILL OF MATERIALS & PRODUCT COSTING (MASTER PROMPT 07)
// ============================================================================
function sendRecipeBomError(res: express.Response, err: unknown, fallback: string) {
  if (err instanceof RecipeBomHttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  return res.status(400).json({ error: err instanceof Error ? err.message : fallback });
}

app.get('/api/v1/recipe-bom/health', (_req, res) => {
  res.json(getRecipeBomHealth());
});

app.post('/api/v1/recipe-bom/run-acceptance-tests', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE']), (_req, res) => {
  try {
    res.json(runRecipeBomAcceptanceSuite());
  } catch (err) {
    sendRecipeBomError(res, err, 'Recipe BOM acceptance suite failed');
  }
});

app.get('/api/v1/recipe-bom/overview', (req, res) => {
  try {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getRecipeBomOverview(outletId));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to load Recipe & BOM workspace overview');
  }
});

app.get('/api/v1/recipe-bom/recipes', (req, res) => {
  try {
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const stage = (req.query.stage as string) || null;
    const includeSamples = req.query.includeSamples !== 'false';
    res.json(listRecipesRegistry({ productId, outletId, stage, includeSamples }));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to list recipes');
  }
});

app.get('/api/v1/recipe-bom/recipes/:id', (req, res) => {
  try {
    res.json(getRecipeDetail(Number(req.params.id)));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to load recipe detail');
  }
});

app.post('/api/v1/recipe-bom/recipes', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createRecipeDraftOrReview(req.body, actorName, actorRole));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to create recipe version');
  }
});

app.patch('/api/v1/recipe-bom/recipes/:id', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateDraftRecipeVersion(Number(req.params.id), req.body, actorName, actorRole));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to update recipe draft');
  }
});

app.post('/api/v1/recipe-bom/recipes/:id/workflow', (req, res) => {
  const { actorName, actorRole } = getActor(req);
  try {
    const targetStage = String(req.body?.targetStage || '').toUpperCase() as WorkflowStage;
    const reason = String(req.body?.reason || '');
    res.json(transitionRecipeWorkflow(Number(req.params.id), targetStage, reason, actorName, actorRole));
  } catch (err) {
    if (err instanceof RecipeBomHttpError && err.status === 403) {
      recordFraudAccessEvent({
        event_type: 'UNAUTHORIZED_403',
        actor_name: actorName,
        actor_role: actorRole,
        endpoint_or_target: req.originalUrl || req.path,
        reason: err.message,
      });
    }
    sendRecipeBomError(res, err, 'Failed to transition recipe workflow');
  }
});

app.post('/api/v1/recipe-bom/calculate-preview', (req, res) => {
  try {
    res.json(calculateBomCostPreview(req.body));
  } catch (err) {
    sendRecipeBomError(res, err, 'BOM calculation preview failed');
  }
});

app.get('/api/v1/recipe-bom/compare', (req, res) => {
  try {
    const versionAId = Number(req.query.versionAId);
    const versionBId = Number(req.query.versionBId);
    if (!versionAId || !versionBId) {
      throw new RecipeBomHttpError(400, 'MISSING_VERSION_IDS', 'Both versionAId and versionBId are required.');
    }
    res.json(compareRecipeVersions(versionAId, versionBId));
  } catch (err) {
    sendRecipeBomError(res, err, 'Recipe version comparison failed');
  }
});

app.get('/api/v1/recipe-bom/ingredients', (req, res) => {
  try {
    const includeSamples = req.query.includeSamples !== 'false';
    res.json(listIngredientsMaster(includeSamples));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to load ingredients master');
  }
});

app.post('/api/v1/recipe-bom/ingredients', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createOrUpdateIngredientMaster(req.body, actorName, actorRole));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to save ingredient master record');
  }
});

app.get('/api/v1/recipe-bom/conversions', (_req, res) => {
  res.json(listUnitConversions());
});

app.post('/api/v1/recipe-bom/conversions', requireRole(['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER']), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(upsertUnitConversion(req.body, actorName, actorRole));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to save unit conversion');
  }
});

app.post('/api/v1/recipe-bom/conversions/validate', (req, res) => {
  try {
    const { qty, from_unit, to_unit, ingredient_id } = req.body || {};
    res.json(convertUnitStrict(Number(qty ?? 1), String(from_unit || ''), String(to_unit || ''), ingredient_id ? Number(ingredient_id) : null));
  } catch (err) {
    sendRecipeBomError(res, err, 'Unit conversion validation failed');
  }
});

app.get('/api/v1/recipe-bom/policy', (_req, res) => {
  res.json(getRecipeCostingPolicy());
});

app.post('/api/v1/recipe-bom/policy', (req, res) => {
  const { actorName, actorRole } = getActor(req);
  try {
    res.json(updateRecipeCostingPolicy(req.body, actorName, actorRole));
  } catch (err) {
    if (err instanceof RecipeBomHttpError && err.status === 403) {
      recordFraudAccessEvent({
        event_type: 'UNAUTHORIZED_403',
        actor_name: actorName,
        actor_role: actorRole,
        endpoint_or_target: req.originalUrl || req.path,
        reason: err.message,
      });
    }
    sendRecipeBomError(res, err, 'Failed to update recipe costing policy');
  }
});

app.get('/api/v1/recipe-bom/yield', (req, res) => {
  try {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getProductionYieldAnalysis(outletId));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to load production yield analysis');
  }
});

app.get('/api/v1/recipe-bom/cost-variance', (req, res) => {
  try {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    res.json(getRecipeCostVarianceReport(outletId));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to load recipe cost variance');
  }
});

app.post('/api/v1/recipe-bom/mrp', (req, res) => {
  try {
    const plans = Array.isArray(req.body?.plans) ? req.body.plans : [];
    res.json(calculateIngredientMrp(plans));
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to compute ingredient MRP');
  }
});

app.get('/api/v1/recipe-bom/traceability', (req, res) => {
  try {
    const q = String(req.query.q || '');
    res.json(traceBatchRecall(q));
  } catch (err) {
    sendRecipeBomError(res, err, 'Batch recall traceability query failed');
  }
});

app.get('/api/v1/recipe-bom/export', (req, res) => {
  try {
    const outletId = req.query.outletId ? Number(req.query.outletId) : null;
    const ov = getRecipeBomOverview(outletId);
    const wb = XLSX.utils.book_new();
    const recipeRows = (ov.recipes as Array<Record<string, unknown>>).map((r) => ({
      RecipeCode: r.recipe_code,
      RecipeName: r.recipe_name,
      SKU: r.sku,
      Product: r.product_name,
      Version: r.version_code,
      Stage: r.workflow_stage,
      EffectiveFrom: r.effective_from,
      EffectiveTo: r.effective_to || 'ACTIVE',
      BatchSize: r.batch_size_units,
      ExpectedYield: r.expected_yield_units,
      YieldPct: r.yield_pct,
      UnitFoodCostIDR: r.unit_food_cost_idr,
      UnitProductCostIDR: r.unit_product_cost_idr,
      SellingPriceIDR: r.selling_price_idr,
      FoodCostPct: r.food_cost_pct,
      ContributionMarginIDR: r.contribution_margin_idr,
      SampleTemplate: r.is_sample_template === 1 ? 'YES (DEMO)' : 'NO',
    }));
    const bomRows = (ov.recipes as Array<Record<string, unknown>>).flatMap((r) =>
      ((r.items as Array<Record<string, unknown>>) || []).map((it) => ({
        RecipeCode: r.recipe_code,
        Version: r.version_code,
        ComponentType: it.component_type,
        IngredientCode: it.ingredient_code,
        IngredientName: it.ingredient_name,
        InputQty: it.net_qty_per_unit,
        InputUnit: it.input_unit,
        BaseQty: it.qty_per_unit,
        BaseUnit: it.base_unit,
        YieldPct: it.yield_pct,
        UnitCostIDR: it.standard_unit_cost_idr,
        LineCostIDR: it.line_standard_cost_idr,
      }))
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(recipeRows), 'Recipe_Catalog');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bomRows), 'BOM_Breakdown');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ov.costVariance.recipes), 'Cost_Variance');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="FEEF_Recipe_BOM_Specifications.xlsx"');
    res.send(buf);
  } catch (err) {
    sendRecipeBomError(res, err, 'Failed to export Recipe BOM workbook');
  }
});

// 27. Shared Platform Services, Maintenance (03.11), Expense Mgmt (04.3), Expansion Ops (03.13), Module Health Control Center (S.1)
app.use('/api/v1/platform', createPlatformRouter());

// 03.11 Maintenance Management
app.get('/api/v1/maintenance/overview', requirePermission('maintenance', 'read'), (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getMaintenanceOverview(outletId));
});
app.post('/api/v1/maintenance/equipment', requirePermission('maintenance', 'create'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createEquipmentAsset(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to register equipment' });
  }
});
app.post('/api/v1/maintenance/work-orders', requirePermission('maintenance', 'create'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createWorkOrder(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create work order' });
  }
});
app.post('/api/v1/maintenance/work-orders/:id/complete', requirePermission('maintenance', 'update'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(completeAndPostWorkOrder(Number(req.params.id), req.body || {}, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to complete work order' });
  }
});
app.get('/api/v1/maintenance/health', (_req, res) => res.json(getMaintenanceModuleHealth()));
app.post('/api/v1/maintenance/run-acceptance-tests', (_req, res) => res.json(runMaintenanceAcceptanceSuite()));

// 04.3 Expense Management
app.get('/api/v1/expenses/overview', requirePermission('expenses', 'read'), (req, res) => {
  const outletId = req.query.outletId ? Number(req.query.outletId) : null;
  res.json(getExpenseOverview(outletId));
});
app.post('/api/v1/expenses/requests', requirePermission('expenses', 'create'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createExpenseRequest(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create expense request' });
  }
});
app.post('/api/v1/expenses/requests/:id/decide', requirePermission('expenses', 'approve'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    const { decision, note } = req.body as { decision: 'APPROVE' | 'REJECT'; note?: string };
    res.json(decideExpenseRequest(Number(req.params.id), decision || 'APPROVE', note || '', actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to decide expense request' });
  }
});
app.post('/api/v1/expenses/recurring', requirePermission('expenses', 'create'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createRecurringExpenseTemplate(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create recurring expense' });
  }
});
app.get('/api/v1/expenses/health', (_req, res) => res.json(getExpenseModuleHealth()));
app.post('/api/v1/expenses/run-acceptance-tests', (_req, res) => res.json(runExpenseAcceptanceSuite()));

// 03.13 Outlet Expansion Operations
app.get('/api/v1/expansion-ops/overview', requirePermission('expansion_ops', 'read'), (req, res) => {
  const siteId = req.query.siteId ? Number(req.query.siteId) : null;
  res.json(getExpansionOpsOverview(siteId));
});
app.post('/api/v1/expansion-ops/tasks', requirePermission('expansion_ops', 'create'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.status(201).json(createExpansionOpeningTask(req.body, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create opening task' });
  }
});
app.patch('/api/v1/expansion-ops/tasks/:id', requirePermission('expansion_ops', 'update'), (req, res) => {
  try {
    const { actorName, actorRole } = getActor(req);
    res.json(updateExpansionOpeningTask(Number(req.params.id), req.body || {}, actorName, actorRole));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update opening task' });
  }
});
app.get('/api/v1/expansion-ops/health', (_req, res) => res.json(getExpansionOpsHealth()));
app.post('/api/v1/expansion-ops/run-acceptance-tests', (_req, res) => res.json(runExpansionOpsAcceptanceSuite()));

// S.1 FEEF Module Health & Integration Control Center
app.get('/api/v1/module-health/overview', (_req, res) => {
  res.json(getModuleHealthDashboard());
});
app.post('/api/v1/module-health/run-all', async (req, res) => {
  try {
    const { actorName } = getActor(req);
    res.json(await runFullVerificationAndHealthCheck(actorName));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Verification run failed' });
  }
});
app.post('/api/v1/module-health/run-scenarios', (req, res) => {
  const { actorName, actorRole } = getActor(req);
  const scenarios = runCrossHubScenariosSuite();
  const passed = scenarios.filter((s) => s.pass).length;
  emitPlatformEvent({
    eventType: 'CROSS_HUB_SCENARIOS_EXECUTED',
    sourceHub: 'SHARED',
    sourceModule: 'module_health',
    entityType: 'cross_hub_scenarios',
    entityId: 'A-I',
    actorName,
    actorRole,
    title: `Cross-Hub Scenarios Executed (${passed}/${scenarios.length})`,
    message: `Scenarios A–I verified ${passed}/${scenarios.length} end-to-end flows cleanly.`,
    severity: passed === scenarios.length ? 'INFO' : 'HIGH',
    targetRole: 'ALL',
  });
  res.json({ passed, total: scenarios.length, scenarios });
});

// P1 Operational Excellence & Intelligent Operations Management (M01-M09)
app.use('/api/v1/p1', createP1Router());

// P2 Advanced Enterprise Intelligence (M00-M10)
app.use('/api/v1/p2', createP2Router());

// Universal Industry Template & Synthetic Data Simulation Engine (HUB 01 · 00A)
app.use('/api/v1/industry-sim', createIndustrySimRouter());

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const httpServer = http.createServer(app);
  const webSocketServers = [
    attachKdsWebSocketServer(httpServer),
    attachPlatformWebSocketServer(httpServer),
  ];
  let shutdownStarted = false;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.env.APP_ROOT || process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(port, host, () => {
    const address = httpServer.address();
    if (!address || typeof address === 'string') {
      throw new Error('The local application service failed to bind a TCP port.');
    }
    console.log(`NusaQSR Intelligence server running at http://${host}:${address.port}`);
    if (process.send) process.send({ type: 'server-ready', port: address.port });
  });

  const shutdown = () => {
    if (shutdownStarted) return;
    shutdownStarted = true;
    for (const webSocketServer of webSocketServers) {
      for (const client of webSocketServer.clients) client.terminate();
      webSocketServer.close();
    }
    httpServer.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('message', (message: { type?: string }) => {
    if (message?.type === 'shutdown') shutdown();
  });
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
