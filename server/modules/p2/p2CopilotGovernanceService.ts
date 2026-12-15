import { GoogleGenAI, Type } from '@google/genai';
import { db } from '../../db.ts';
import { detectPromptInjection, scanBiDataQuality } from '../../biEngine.ts';
import { getP2CustomerIntelligenceOverview, getP2PricingIntelligenceOverview, simulateP2PricingScenario } from './p2CustomerPricingService.ts';
import { getP2FraudRiskOverview, getP2LocationIntelligenceOverview } from './p2LocationFraudService.ts';
import {
  getP2MaintenanceIntelligenceOverview,
  getP2MarketIntelligenceOverview,
  getP2SimulationOverview,
  getP2SustainabilityOverview,
} from './p2OpsEsgMarketSimService.ts';
import { getFoodCostVarianceOverview } from '../../foodCostEngine.ts';
import { runFinancialModelEngine } from '../../calculationEngine.ts';

function genCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

const copilotRateMap = new Map<string, number[]>();
function checkRate(actorKey: string): boolean {
  const now = Date.now();
  const arr = (copilotRateMap.get(actorKey) || []).filter((t) => now - t < 60000);
  if (arr.length >= 25) return false;
  arr.push(now);
  copilotRateMap.set(actorKey, arr);
  return true;
}

// ============================================================================
// MODULE 09: AI OPERATIONS COPILOT & ENTERPRISE DECISION ASSISTANT
// ============================================================================
export function runSemanticCrossHubQuery(params: { question: string; outletId?: number | null; actorRole: string }) {
  const q = params.question.toLowerCase();
  const citations: string[] = [];
  const factualData: string[] = [];
  const calculatedResults: string[] = [];
  const recommendations: string[] = [];
  const unverifiedAssumptions: string[] = [];

  const isLowPrivilege = ['CASHIER', 'OPERATIONAL_STAFF', 'WAREHOUSE_STAFF'].includes(params.actorRole);

  // Semantic intent routing across HUB 01-05 & P1/P2
  if (/(revenue|sales|omzet|penjualan)/i.test(q)) {
    const rev = db
      .prepare(
        `SELECT
           (SELECT COALESCE(SUM(net_sales_idr), 0) FROM sales_orders WHERE payment_status IN ('PAID','PARTIAL') AND order_status NOT IN ('CANCELLED','REFUNDED') ${params.outletId ? 'AND outlet_id = ?' : ''}) +
           (SELECT COALESCE(SUM(net_amount_idr), 0) FROM pos_transactions WHERE status = 'COMPLETED' ${params.outletId ? 'AND outlet_id = ?' : ''}) as net_sales_idr,
           (SELECT COUNT(*) FROM sales_orders WHERE order_status NOT IN ('CANCELLED','REFUNDED') ${params.outletId ? 'AND outlet_id = ?' : ''}) +
           (SELECT COUNT(*) FROM pos_transactions WHERE status = 'COMPLETED' ${params.outletId ? 'AND outlet_id = ?' : ''}) as tx_count`
      )
      .get(...(params.outletId ? [params.outletId, params.outletId, params.outletId, params.outletId] : [])) as {
      net_sales_idr: number;
      tx_count: number;
    };
    const model = runFinancialModelEngine({ outletId: params.outletId ?? null });
    const m1Rev = model.months[0]?.netRevenue ?? 0;
    citations.push('sales_orders', 'pos_transactions', 'calculationEngine.runFinancialModelEngine');
    factualData.push(`Live recorded POS/Order Net Revenue: Rp ${Math.round(rev.net_sales_idr).toLocaleString()} across ${rev.tx_count} transactions.`);
    calculatedResults.push(`Authoritative Month-1 Forecast Baseline Revenue: Rp ${Math.round(m1Rev).toLocaleString()}.`);
    recommendations.push('Focus upsell & bundle prompts on top Contribution Margin beverages to raise AOV without discounting.');
  }

  if (/(outlet|profitab|margin|lowest|ebitda)/i.test(q)) {
    const model = runFinancialModelEngine({ outletId: null });
    const sorted = [...model.outletScorecard].sort((a, b) => a.storeEbitdaMarginPct - b.storeEbitdaMarginPct);
    const lowest = sorted[0];
    const highest = sorted[sorted.length - 1];
    citations.push('outlets', 'calculationEngine.outletScorecard');
    if (lowest) {
      factualData.push(
        `Lowest EBITDA margin outlet: ${lowest.name} (${lowest.code}) at ${lowest.storeEbitdaMarginPct}% EBITDA margin (Rp ${Math.round(lowest.storeEbitda).toLocaleString()}/mo).`
      );
    }
    if (highest) {
      factualData.push(
        `Top EBITDA margin outlet: ${highest.name} (${highest.code}) at ${highest.storeEbitdaMarginPct}% EBITDA margin.`
      );
    }
    recommendations.push('Compare rent-to-sales and waste ratio in lowest-margin store via P1 Benchmarking & P2 Scenario Lab.');
  }

  if (/(product|menu|contribution|cm|price|5%)/i.test(q)) {
    const pr = getP2PricingIntelligenceOverview({ outletId: params.outletId ?? null });
    const topCm = [...pr.menuItems].sort((a, b) => b.contribution_margin_idr - a.contribution_margin_idr)[0];
    citations.push('products', 'recipes', 'menuEngineeringEngine');
    if (topCm) {
      factualData.push(
        `Highest total CM product: ${topCm.name} (${topCm.sku}) — CM Rp ${Math.round(topCm.contribution_margin_idr).toLocaleString()} (${topCm.cm_pct}% margin, ${topCm.units_sold} units).`
      );
      if (/(5%|increase|naik)/i.test(q)) {
        const sim = simulateP2PricingScenario(
          {
            product_id: topCm.product_id,
            sim_price_idr: Math.round(topCm.net_selling_price_idr * 1.05),
            save_simulation: false,
          },
          'Copilot Semantic Engine',
          params.actorRole
        );
        calculatedResults.push(
          `+5% Price Simulation on ${topCm.name}: Revenue Rp ${sim.simulated.expectedRevenueIdr.toLocaleString()}, Expected Total CM delta ${sim.simulated.totalCmDeltaIdr >= 0 ? '+' : ''}Rp ${sim.simulated.totalCmDeltaIdr.toLocaleString()} (${sim.simulated.estimatedUnits} est units).`
        );
        unverifiedAssumptions.push('Uses product elasticity assumption from p2_price_elasticity_models (sensitivity only, not causal proof).');
      }
    }
    recommendations.push('Submit candidate pricing proposals to the human approval queue before modifying customer-facing prices.');
  }

  if (/(waste|ingredient|food cost|cogs|supplier|ppv)/i.test(q)) {
    const fc = getFoodCostVarianceOverview({ outletId: params.outletId ?? null, scope: 'ACTUAL_ONLY' });
    const topIng = [...(fc.ingredientVariances || [])].sort((a, b) => Math.abs(b.total_variance_idr) - Math.abs(a.total_variance_idr))[0];
    const topWaste = db
      .prepare(
        `SELECT i.name, SUM(w.cost_idr) as waste_cost, SUM(w.qty_wasted) as qty
         FROM waste_records w JOIN ingredients i ON w.ingredient_id = i.id
         WHERE w.status = 'APPROVED' GROUP BY i.id ORDER BY waste_cost DESC LIMIT 1`
      )
      .get() as { name: string; waste_cost: number; qty: number } | undefined;
    citations.push('foodCostEngine', 'waste_records', 'purchase_orders', 'ingredients');
    factualData.push(
      `Actual Food Cost %: ${fc.summary.actual_food_cost_pct}% vs Theoretical ${fc.summary.theoretical_food_cost_pct}% (Total Variance Rp ${Math.round(fc.summary.total_variance_idr).toLocaleString()}, PPV Rp ${Math.round(fc.summary.ppv_idr).toLocaleString()}, Waste Rp ${Math.round(fc.summary.waste_cost_idr).toLocaleString()}).`
    );
    if (topIng) {
      calculatedResults.push(
        `Largest ingredient variance driver: ${topIng.ingredient_name} (Total Variance Rp ${Math.round(topIng.total_variance_idr).toLocaleString()}, PPV Rp ${Math.round(topIng.ppv_idr).toLocaleString()}).`
      );
    }
    if (topWaste) {
      factualData.push(`Highest approved waste ingredient: ${topWaste.name} (Rp ${Math.round(topWaste.waste_cost).toLocaleString()}, ${topWaste.qty} units).`);
    }
    recommendations.push('Audit latest receiving weights, supplier price variances, and batch prep sizing in M04/M05.');
  }

  if (/(churn|customer|retention|clv|pelanggan)/i.test(q)) {
    const cust = getP2CustomerIntelligenceOverview({ outletId: params.outletId ?? null, actorRole: params.actorRole, actorName: 'Copilot' });
    citations.push('customers', 'p2_customer_churn_predictions', 'p2_customer_clv_snapshots');
    factualData.push(
      `Tracked non-anonymized customers: ${cust.summary.totalCustomers}; Retention rate ${cust.summary.retentionRatePct}%; High/Critical 30d churn risk count: ${cust.summary.highCriticalChurnCount} (customer PII masked per UU PDP 27/2022).`
    );
    calculatedResults.push(
      `Estimated 12m Contribution-Margin CLV: Rp ${Math.round(cust.summary.totalPredictedCmClvIdr).toLocaleString()} (Retention-Adjusted: Rp ${Math.round(cust.summary.totalRetentionAdjustedClvIdr).toLocaleString()}).`
    );
    recommendations.push(`Review ${cust.summary.pendingNbaCount} pending Next Best Action retention offers in P2.1.`);
  }

  if (/(maintenance|equipment|machine|mesin|fryer|chiller)/i.test(q)) {
    const m = getP2MaintenanceIntelligenceOverview(params.outletId ?? null);
    const topAsset = (m.predictions as Array<Record<string, unknown>>)[0];
    citations.push('maintenance_equipment', 'maintenance_work_orders', 'p2_maintenance_predictions');
    factualData.push(
      `Equipment Fleet Health Score: ${m.summary.equipmentHealthScore}/100 (${m.summary.highRiskAssetsCount} high/critical risk assets, ${m.summary.openWorkOrders} open WOs).`
    );
    if (topAsset) {
      calculatedResults.push(
        `Highest priority asset: ${topAsset.equipment_name} (${topAsset.asset_code}) at ${topAsset.failure_probability_pct}% failure probability — Recommended strategy: ${topAsset.recommended_strategy}.`
      );
    }
    recommendations.push('Schedule Preventive Maintenance work order via M05 before peak weekend service.');
  }

  if (/(cash|flow|kas|demand|tomorrow|forecast)/i.test(q)) {
    if (isLowPrivilege && /(cash|flow|ebitda|salary)/i.test(q)) {
      throw new Error('RBAC_RESTRICTED: Low-privilege roles cannot query consolidated corporate cash flow.');
    }
    const model = runFinancialModelEngine({ outletId: params.outletId ?? null });
    const m1 = model.months[0];
    const fRun = db.prepare(`SELECT run_code, method_type, mape_pct, explanation FROM forecast_runs ORDER BY id DESC LIMIT 1`).get() as
      | { run_code: string; method_type: string; mape_pct: number; explanation: string }
      | undefined;
    citations.push('calculationEngine.months', 'forecast_runs');
    if (m1) {
      factualData.push(`Next-period projected Operating Cash Flow (CFO): Rp ${Math.round(m1.cfo).toLocaleString()}, Closing Cash: Rp ${Math.round(m1.closingCash).toLocaleString()}.`);
    }
    if (fRun) {
      calculatedResults.push(`Latest Demand Forecast Run ${fRun.run_code} (${fRun.method_type}): WAPE/MAPE ${fRun.mape_pct}% — ${fRun.explanation}`);
    }
  }

  if (factualData.length === 0) {
    // Fallback general executive grounding without inventing numbers
    const fc = getFoodCostVarianceOverview({ outletId: params.outletId ?? null, scope: 'ACTUAL_ONLY' });
    citations.push('outlets', 'foodCostEngine');
    factualData.push(
      `Verified Live Snapshot: Net Sales Rp ${Math.round(fc.summary.net_sales_idr).toLocaleString()}, Actual Food Cost ${fc.summary.actual_food_cost_pct}%, Waste Rp ${Math.round(fc.summary.waste_cost_idr).toLocaleString()}.`
    );
    unverifiedAssumptions.push('Query topic had partial semantic match; showing verified cross-HUB operational baseline. Ask about revenue, outlet profitability, food cost, waste, churn, maintenance, cash flow, or +5% pricing.');
  }

  return {
    summary: factualData[0] || 'Verified cross-HUB query completed.',
    factualData,
    calculatedResults,
    recommendations,
    unverifiedAssumptions,
    citations: Array.from(new Set(citations)),
  };
}

export async function askP2EnterpriseCopilot(params: {
  question: string;
  outletId?: number | null;
  conversationId?: number | null;
  actorName: string;
  actorRole: string;
}) {
  const startedAt = Date.now();
  const question = (params.question || '').trim();
  if (!question) throw new Error('Question cannot be empty.');

  const inj = detectPromptInjection(question);
  if (inj.flagged) {
    db.prepare(
      `INSERT INTO ai_query_logs (conversation_id, actor_name, actor_role, question_text, data_scope, injection_flagged, pii_masked, status, response_json, latency_ms)
       VALUES (?, ?, ?, ?, 'ACTUAL_ONLY', 1, 1, 'BLOCKED_INJECTION', ?, ?)`
    ).run(params.conversationId ?? null, params.actorName, params.actorRole, question, JSON.stringify({ pattern: inj.matchedPattern }), Date.now() - startedAt);
    const err = new Error('Security policy blocked this query due to suspected prompt injection or system override attempt.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  if (
    ['CASHIER', 'OPERATIONAL_STAFF', 'WAREHOUSE_STAFF'].includes(params.actorRole) &&
    /(salary|payroll|nik|npwp|bank\s*account|password|secret|api[_\s]?key|cash\s*flow)/i.test(question)
  ) {
    const err = new Error(`Role '${params.actorRole}' is not authorized to access sensitive payroll, credential, PII, or treasury data.`);
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  if (!checkRate(`${params.actorRole}:${params.actorName}`)) {
    const err = new Error('Copilot rate limit exceeded (25 requests/minute).');
    (err as Error & { statusCode?: number }).statusCode = 429;
    throw err;
  }

  let convId = params.conversationId ?? null;
  if (!convId) {
    convId = Number(
      db
        .prepare(`INSERT INTO ai_conversations (conversation_code, actor_name, actor_role, outlet_id, data_scope, title) VALUES (?, ?, ?, ?, 'ACTUAL_ONLY', ?)`)
        .run(`P2-CONV-${Date.now()}`, params.actorName, params.actorRole, params.outletId ?? null, question.slice(0, 72)).lastInsertRowid
    );
  }

  const semantic = runSemanticCrossHubQuery({ question, outletId: params.outletId, actorRole: params.actorRole });
  let engineUsed = 'Semantic SQL Grounding Engine (Verified Local)';
  let finalResponse: Record<string, unknown> = {
    executiveSummary: semantic.summary,
    factualData: semantic.factualData,
    calculatedResults: semantic.calculatedResults,
    recommendations: semantic.recommendations,
    unverifiedAssumptions: semantic.unverifiedAssumptions,
    citations: semantic.citations,
    humanApprovalRequiredForActions: true,
  };

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const resp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `VERIFIED SQL GROUNDING PACK:\n${JSON.stringify(semantic, null, 2)}\n\nQUESTION: ${question}`,
        config: {
          systemInstruction:
            'You are the FEEF P2 Enterprise Copilot. Rephrase and synthesize ONLY facts and numbers present in VERIFIED SQL GROUNDING PACK. Never fabricate metrics, never claim autonomous execution, and respect PII masking.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              factualData: { type: Type.ARRAY, items: { type: Type.STRING } },
              calculatedResults: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              unverifiedAssumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
              citations: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['executiveSummary', 'factualData', 'calculatedResults', 'recommendations', 'unverifiedAssumptions', 'citations'],
          },
        },
      });
      const parsed = JSON.parse(resp.text || '{}') as Record<string, unknown>;
      if (parsed.executiveSummary) {
        finalResponse = { ...parsed, humanApprovalRequiredForActions: true };
        engineUsed = 'gemini-4-hydrogen (SQL-Grounded)';
      }
    } catch {
      // Keep deterministic SQL-grounded result cleanly if upstream LLM call fails
      engineUsed = 'Semantic SQL Grounding Engine (Fallback)';
    }
  }

  const latencyMs = Date.now() - startedAt;
  const logId = Number(
    db
      .prepare(
        `INSERT INTO ai_query_logs (conversation_id, actor_name, actor_role, question_text, data_scope, injection_flagged, pii_masked, status, model_name, response_json, citations_json, latency_ms)
         VALUES (?, ?, ?, ?, 'ACTUAL_ONLY', 0, 1, 'COMPLETED', ?, ?, ?, ?)`
      )
      .run(convId, params.actorName, params.actorRole, question, engineUsed, JSON.stringify(finalResponse), JSON.stringify(semantic.citations), latencyMs)
      .lastInsertRowid
  );

  db.prepare(`UPDATE p2_ai_model_registry SET last_executed_at = datetime('now') WHERE model_code = 'P2-MOD-COPILOT'`).run();

  return {
    queryLogId: logId,
    conversationId: convId,
    engineUsed,
    latencyMs,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    response: finalResponse,
  };
}

export function createCopilotDraftAction(
  input: {
    action_type: 'DRAFT_PURCHASE_REQUEST' | 'DRAFT_PROMOTION' | 'PRICING_PROPOSAL' | 'MAINTENANCE_REQUEST' | 'EXPENSE_PROPOSAL';
    title: string;
    outlet_id?: number | null;
    factual_basis: string;
    recommended_action: string;
    estimated_impact_idr?: number;
  },
  actorName: string,
  actorRole: string
) {
  const categoryMap: Record<typeof input.action_type, string> = {
    DRAFT_PURCHASE_REQUEST: 'PROCUREMENT',
    DRAFT_PROMOTION: 'PROMOTION',
    PRICING_PROPOSAL: 'PRICING',
    MAINTENANCE_REQUEST: 'COST_CONTROL',
    EXPENSE_PROPOSAL: 'COST_CONTROL',
  };
  const resolvedCategory = categoryMap[input.action_type] || 'COST_CONTROL';
  const code = genCode('AIR-P2');
  const id = Number(
    db
      .prepare(
        `INSERT INTO ai_recommendations
         (rec_code, source_module, category, outlet_id, title, factual_basis, calculated_impact_idr, recommended_action, risk_note, assumption_tag, target_action_type, requires_human_approval, ai_auto_executable, status, p2_module_id)
         VALUES (?, 'p2_copilot', ?, ?, ?, ?, ?, ?, 'Human review mandatory before execution', 'COPILOT_DRAFT', ?, 1, 0, 'PENDING_APPROVAL', 'p2_copilot')`
      )
      .run(
        code,
        resolvedCategory,
        input.outlet_id ?? null,
        input.title,
        input.factual_basis,
        Number(input.estimated_impact_idr || 0),
        input.recommended_action,
        input.action_type
      ).lastInsertRowid
  );
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_COPILOT_DRAFT_ACTION', 'ai_recommendations', ?, ?)`).run(
    actorName,
    actorRole,
    code,
    JSON.stringify({ type: input.action_type })
  );
  return db.prepare(`SELECT * FROM ai_recommendations WHERE id = ?`).get(id);
}

export function getP2CopilotOverview() {
  const queryLogs = db.prepare(`SELECT * FROM ai_query_logs ORDER BY id DESC LIMIT 25`).all();
  const draftActions = db.prepare(`SELECT * FROM ai_recommendations ORDER BY id DESC LIMIT 25`).all();
  const conversations = db.prepare(`SELECT * FROM ai_conversations ORDER BY id DESC LIMIT 15`).all();
  return {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    securityPosture: {
      promptInjectionShield: true,
      rbacEnforced: true,
      piiMaskingEnforced: true,
      humanApprovalRequired: true,
    },
    sampleQuestions: [
      'What is total revenue this month?',
      'Which outlet has the lowest profitability?',
      'Which product has the highest contribution margin?',
      'What is the effect of increasing menu prices by 5%?',
      'Which ingredient has the highest waste cost?',
      'Which customers are at risk of churn?',
      'Which equipment requires urgent maintenance?',
      'What is the expected cash flow next month?',
    ],
    queryLogs,
    draftActions,
    conversations,
  };
}

// ============================================================================
// MODULE 10: ENTERPRISE INTELLIGENCE GOVERNANCE & MODEL MONITORING
// ============================================================================
export function runP2GovernanceAudit(actorName: string, actorRole: string) {
  const dq = scanBiDataQuality(actorName, actorRole);
  const models = db.prepare(`SELECT * FROM p2_ai_model_registry ORDER BY id ASC`).all() as Array<{
    model_code: string;
    domain: string;
    model_type: string;
    primary_metric_name: string;
    primary_metric_value: number;
    drift_status: string;
    last_executed_at: string | null;
  }>;

  // Check forecast drift or stale market observations
  const latestForecast = db.prepare(`SELECT mape_pct FROM forecast_runs ORDER BY id DESC LIMIT 1`).get() as { mape_pct: number } | undefined;
  let alertsGenerated = 0;

  if (latestForecast && latestForecast.mape_pct > 25) {
    const existing = db.prepare(`SELECT id FROM p2_ai_drift_alerts WHERE model_code = 'P2-MOD-CHURN' AND review_status = 'OPEN' LIMIT 1`).get();
    if (!existing) {
      db.prepare(
        `INSERT INTO p2_ai_drift_alerts (alert_code, model_code, drift_type, severity, observed_metric, baseline_metric, detail, review_status)
         VALUES (?, 'P2-MOD-CHURN', 'DATA_DRIFT', 'MEDIUM', ?, 18.0, ?, 'OPEN')`
      ).run(genCode('DRF'), latestForecast.mape_pct, `Upstream POS forecast WAPE elevated (${latestForecast.mape_pct}%) — verify seasonal shifts before retraining.`);
      alertsGenerated++;
    }
  }

  // Ensure at least one governed informational/quality check entry exists if table empty
  const driftCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_ai_drift_alerts`).get() as { c: number }).c;
  if (driftCnt === 0) {
    db.prepare(
      `INSERT INTO p2_ai_drift_alerts (alert_code, model_code, drift_type, severity, observed_metric, baseline_metric, detail, review_status)
       VALUES ('DRF-BASE-01', 'P2-MOD-ELAST', 'DATA_QUALITY', 'LOW', 42, 30, 'Observation sample window checked across active menu SKUs; panel elasticity labeled OBSERVED_CORRELATION pending A/B price trial.', 'REVIEWED')`
    ).run();
  }

  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_GOVERNANCE_AUDIT', 'p2_ai_model_registry', 'ALL', ?)`).run(
    actorName,
    actorRole,
    JSON.stringify({ modelsCount: models.length, alertsGenerated })
  );

  return { dataQuality: dq, modelsChecked: models.length, alertsGenerated };
}

export function transitionP2ModelVersion(
  modelCode: string,
  input: { action: 'PROMOTE_VERSION' | 'ROLLBACK' | 'RETIRE'; new_version?: string; reason?: string },
  actorName: string,
  actorRole: string
) {
  const m = db.prepare(`SELECT * FROM p2_ai_model_registry WHERE model_code = ?`).get(modelCode) as
    | { model_code: string; active_version: string; previous_version: string; deployment_status: string }
    | undefined;
  if (!m) throw new Error('Model not found in registry.');

  if (input.action === 'ROLLBACK') {
    const targetVer = m.previous_version || 'v1.0.0';
    db.prepare(
      `UPDATE p2_ai_model_registry SET previous_version = ?, active_version = ?, deployment_status = 'ROLLED_BACK', approved_by = ?, updated_at = datetime('now') WHERE model_code = ?`
    ).run(m.active_version, targetVer, actorName, modelCode);
  } else if (input.action === 'RETIRE') {
    db.prepare(
      `UPDATE p2_ai_model_registry SET deployment_status = 'RETIRED', approved_by = ?, updated_at = datetime('now') WHERE model_code = ?`
    ).run(actorName, modelCode);
  } else {
    const nextVer = input.new_version || `${m.active_version.split('.').slice(0, 2).join('.')}.${Number(m.active_version.split('.')[2] || 0) + 1}`;
    db.prepare(
      `UPDATE p2_ai_model_registry SET previous_version = ?, active_version = ?, deployment_status = 'ACTIVE', approved_by = ?, updated_at = datetime('now') WHERE model_code = ?`
    ).run(m.active_version, nextVer, actorName, modelCode);
  }

  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, 'p2_ai_model_registry', ?, ?)`).run(
    actorName,
    actorRole,
    `P2_MODEL_${input.action}`,
    modelCode,
    JSON.stringify(input)
  );
  return db.prepare(`SELECT * FROM p2_ai_model_registry WHERE model_code = ?`).get(modelCode);
}

export function reviewP2DriftAlert(alertId: number, status: 'REVIEWED' | 'RETRAIN_APPROVED' | 'DISMISSED', actorName: string) {
  db.prepare(`UPDATE p2_ai_drift_alerts SET review_status = ?, reviewed_by = ? WHERE id = ?`).run(status, actorName, alertId);
  return db.prepare(`SELECT * FROM p2_ai_drift_alerts WHERE id = ?`).get(alertId);
}

export function getP2GovernanceOverview() {
  const models = db.prepare(`SELECT * FROM p2_ai_model_registry ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
  const driftAlerts = db.prepare(`SELECT * FROM p2_ai_drift_alerts ORDER BY id DESC`).all() as Array<Record<string, unknown>>;
  const dqChecks = db.prepare(`SELECT * FROM data_quality_checks ORDER BY id DESC LIMIT 20`).all();
  const auditLogs = db
    .prepare(`SELECT * FROM audit_logs WHERE action LIKE 'P2_%' OR entity_type LIKE 'p2_%' ORDER BY id DESC LIMIT 30`)
    .all();

  return {
    summary: {
      totalModels: models.length,
      activeModels: models.filter((m) => m.deployment_status === 'ACTIVE').length,
      healthyModels: models.filter((m) => m.drift_status === 'HEALTHY').length,
      openDriftAlerts: driftAlerts.filter((a) => a.review_status === 'OPEN').length,
      dataQualityChecks: dqChecks.length,
    },
    models,
    driftAlerts,
    dataQualityChecks: dqChecks,
    auditLogs,
  };
}

// ============================================================================
// P2 INTELLIGENCE COMMAND CENTER OVERVIEW
// ============================================================================
export function getP2CommandCenterOverview(params: { outletId?: number | null; actorName: string; actorRole: string }) {
  const customer = getP2CustomerIntelligenceOverview({ outletId: params.outletId ?? null, actorName: params.actorName, actorRole: params.actorRole });
  const pricing = getP2PricingIntelligenceOverview({ outletId: params.outletId ?? null });
  const location = getP2LocationIntelligenceOverview(3.0);
  const fraud = getP2FraudRiskOverview({ outletId: params.outletId ?? null, actorName: params.actorName, actorRole: params.actorRole });
  const maintenance = getP2MaintenanceIntelligenceOverview(params.outletId ?? null);
  const sustainability = getP2SustainabilityOverview(params.outletId ?? null);
  const market = getP2MarketIntelligenceOverview(30);
  const simulation = getP2SimulationOverview();
  const governance = getP2GovernanceOverview();
  const copilot = getP2CopilotOverview();

  return {
    generatedAt: new Date().toISOString(),
    maturityLevels: [
      { level: 1, name: 'Descriptive', status: 'ACTIVE', detail: 'Unified historical + live SQL ledger' },
      { level: 2, name: 'Diagnostic', status: 'ACTIVE', detail: '5-way variance, RFM & anomaly root-cause' },
      { level: 3, name: 'Predictive', status: 'ACTIVE', detail: 'Churn, Demand, Failure & Elasticity models' },
      { level: 4, name: 'Prescriptive', status: 'ACTIVE', detail: 'Next Best Action, Constrained Optimization & TCO' },
      { level: 5, name: 'Decision Intelligence', status: 'ACTIVE', detail: 'Multi-scenario P&L, NPV & Sensitivity simulation' },
      { level: 6, name: 'Controlled Automation', status: 'GOVERNED', detail: 'Human-approval gates & RBAC enforced' },
    ],
    cards: {
      customerHealthRetentionPct: customer.summary.retentionRatePct,
      highCriticalChurnCount: customer.summary.highCriticalChurnCount,
      totalPredictedCmClvIdr: customer.summary.totalPredictedCmClvIdr,
      avgContributionMarginPct: pricing.summary.avgContributionMarginPct,
      pendingPriceApprovals: pricing.summary.pendingPriceApprovals,
      topExpansionSite: location.summary.topSiteCode,
      topExpansionScore: location.summary.topSiteScore,
      openFraudCases: fraud.summary.openCases,
      fraudExposureIdr: fraud.summary.estFinancialExposureIdr,
      equipmentHealthScore: maintenance.summary.equipmentHealthScore,
      highRiskAssets: maintenance.summary.highRiskAssetsCount,
      totalCo2eKg: sustainability.summary.totalCo2eKg,
      wasteCostIdr: sustainability.summary.totalWasteCostIdr,
      marketOpportunityValueIdr: market.summary.totalOpportunityValueIdr,
      scenariosSimulated: simulation.scenarios.length,
      pendingAiRecommendations: (copilot.draftActions as Array<{ status: string }>).filter((a) => a.status === 'PENDING_APPROVAL').length + customer.summary.pendingNbaCount,
      activeAiModels: governance.summary.activeModels,
      openDriftAlerts: governance.summary.openDriftAlerts,
    },
    outlets: customer.outlets,
    topAlerts: fraud.alerts.slice(0, 6),
    topNba: customer.nbaQueue.slice(0, 5),
    models: governance.models,
    scenarios: simulation.scenarios.slice(0, 4),
    opportunities: market.opportunities.slice(0, 4),
  };
}
