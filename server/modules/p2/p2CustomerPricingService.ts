import { db } from '../../db.ts';
import { getCrmOverview, getCustomer360, recomputeRfmSegments } from '../../crmEngine.ts';
import {
  getMenuCombinationIntelligence,
  getMenuEngineeringOverview,
  resolveProductVariableUnitCost,
  simulateMenuPriceChange,
} from '../../menuEngineeringEngine.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';

function genCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

// ============================================================================
// MODULE 01: CUSTOMER CHURN PREDICTION & CUSTOMER LIFETIME INTELLIGENCE
// ============================================================================
export function runCustomerChurnAndClvScoring(actorName: string, actorRole: string) {
  recomputeRfmSegments();
  const crm = getCrmOverview({ actorRole, unmaskPii: false });
  const nonAnon = crm.customers.filter((c) => !c.privacy_anonymized);

  // Cohort calibration: expected cadence varies by tier & frequency (do not treat 7d gap as churn for occasional tiers)
  const cohortCadenceDays: Record<string, number> = {
    CORPORATE: 10,
    GOLD: 12,
    SILVER: 21,
    BRONZE: 30,
  };

  let scored = 0;
  let highRiskCount = 0;

  db.transaction(() => {
    for (const c of nonAnon) {
      const recency = Math.max(0, Number(c.recency_days ?? 14));
      const visits = Math.max(1, Number(c.visits_count || 1));
      const expectedCadence = cohortCadenceDays[c.tier] ?? Math.max(10, Math.min(45, Math.round(180 / visits)));
      const silenceRatio = recency / Math.max(5, expectedCadence);

      // Complaint count factor
      const complaintCount = (
        db.prepare(`SELECT COUNT(*) as cnt FROM customer_complaints WHERE customer_id = ? AND status != 'RESOLVED'`).get(c.id) as { cnt: number }
      ).cnt;

      const logistic = (x: number) => 1 / (1 + Math.exp(-x));
      const baseLogit = -2.2 + silenceRatio * 1.15 + complaintCount * 0.85 - Math.min(1.6, visits * 0.08);
      const prob30 = Number((logistic(baseLogit) * 100).toFixed(1));
      const prob7 = Number((prob30 * 0.34).toFixed(1));
      const prob60 = Number(Math.min(97.5, prob30 * 1.32 + 4).toFixed(1));
      const prob90 = Number(Math.min(99.0, prob30 * 1.55 + 8).toFixed(1));

      const riskTier = prob30 >= 70 ? 'CRITICAL' : prob30 >= 48 ? 'HIGH' : prob30 >= 25 ? 'MEDIUM' : 'LOW';
      if (riskTier === 'HIGH' || riskTier === 'CRITICAL') highRiskCount++;

      const factors = [
        `Recency ${recency}d vs cohort cadence ${expectedCadence}d (ratio ${silenceRatio.toFixed(2)}x)`,
        `Visit frequency ${visits} lifetime orders`,
        complaintCount > 0 ? `${complaintCount} unresolved complaint(s)` : 'Zero unresolved complaints',
      ];
      const confidencePct = Number(Math.min(94, 58 + visits * 2.4).toFixed(1));
      const predCode = `CHRN-${c.customer_code}-${Date.now().toString(36).slice(-4).toUpperCase()}`;

      db.prepare(`
        INSERT INTO p2_customer_churn_predictions
        (prediction_code, customer_id, cohort_label, model_version, recency_days, avg_interpurchase_days, prob_7d, prob_30d, prob_60d, prob_90d, risk_tier, confidence_pct, contributing_factors_json, baseline_comparison_json)
        VALUES (?, ?, ?, 'churn-cohort-v1.2', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        predCode,
        c.id,
        `${c.tier}_COHORT`,
        recency,
        expectedCadence,
        prob7,
        prob30,
        prob60,
        prob90,
        riskTier,
        confidencePct,
        JSON.stringify(factors),
        JSON.stringify({ naiveRule7dFlag: recency > 7, cohortCalibratedFlag: silenceRatio > 1.5, segment: c.segment_code || 'NEW' })
      );

      // CLV separation: Revenue-based CLV vs Contribution-Margin CLV
      const aov = c.aov_idr > 0 ? c.aov_idr : 82000;
      const monthlyFreq = Math.max(0.4, Math.min(10, visits / 6));
      const retentionProb = Math.max(0.15, 1 - prob30 / 100);
      const gmRatio = 0.56; // grounded standard QSR CM ratio
      const horizonMonths = 12;

      const histRevClv = Math.round(c.total_spend_idr || 0);
      const histCmClv = Math.round(c.historical_contribution_idr || histRevClv * gmRatio);
      const predRevClv = Math.round(monthlyFreq * aov * horizonMonths);
      const predCmClv = Math.round(predRevClv * gmRatio);
      const retAdjClv = Math.round(predCmClv * retentionProb);
      const cac = Math.round(c.acquisition_cost_idr || 35000);
      const netProfit = histCmClv + retAdjClv - cac;

      db.prepare(`
        INSERT INTO p2_customer_clv_snapshots
        (customer_id, historical_revenue_clv_idr, historical_cm_clv_idr, predicted_revenue_clv_idr, predicted_cm_clv_idr, retention_adjusted_clv_idr, acquisition_cost_idr, net_customer_profit_idr)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(c.id, histRevClv, histCmClv, predRevClv, predCmClv, retAdjClv, cac, netProfit);

      // Next Best Action recommendation for high/medium churn risk or VIP
      if (riskTier === 'CRITICAL' || riskTier === 'HIGH' || c.segment_code === 'CHAMPIONS') {
        const existingOpen = db
          .prepare(`SELECT id FROM p2_customer_nba_recommendations WHERE customer_id = ? AND status = 'PENDING_APPROVAL' LIMIT 1`)
          .get(c.id);
        if (!existingOpen) {
          const isVip = c.segment_code === 'CHAMPIONS' || c.tier === 'GOLD' || c.tier === 'CORPORATE';
          const actionType =
            complaintCount > 0 ? 'SERVICE_INTERVENTION' : riskTier === 'CRITICAL' ? 'WIN_BACK_CAMPAIGN' : isVip ? 'LOYALTY_REWARD' : 'RE_ENGAGEMENT';
          const estCost = actionType === 'LOYALTY_REWARD' ? 12000 : actionType === 'SERVICE_INTERVENTION' ? 20000 : 15000;
          const expectedConv = riskTier === 'CRITICAL' ? 24 : 36;
          const expCm = Math.round(aov * gmRatio * (expectedConv / 100) * 2.2 - estCost);
          const discountRisk = estCost / Math.max(1, aov) > 0.25 ? 'HIGH' : estCost / Math.max(1, aov) > 0.16 ? 'MEDIUM' : 'LOW';
          db.prepare(`
            INSERT INTO p2_customer_nba_recommendations
            (rec_code, customer_id, segment_code, business_objective, action_type, suggested_action, expected_conversion_pct, estimated_cost_idr, expected_cm_idr, over_discount_risk, success_metric, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL')
          `).run(
            genCode('NBA'),
            c.id,
            c.segment_code || 'AT_RISK',
            riskTier === 'CRITICAL' ? 'Prevent high-value attrition' : 'Accelerate repeat cadence & protect margin',
            actionType,
            actionType === 'WIN_BACK_CAMPAIGN'
              ? 'Send targeted combo add-on voucher (valid 7 days, min spend Rp 75k)'
              : actionType === 'SERVICE_INTERVENTION'
              ? 'Manager outreach + recovery beverage voucher'
              : 'Exclusive 2x loyalty points weekend dining reward',
            expectedConv,
            estCost,
            expCm,
            discountRisk,
            'Repeat purchase within 21 days vs holdout control'
          );
        }
      }
      scored++;
    }
  })();

  // Update model registry telemetry
  db.prepare(`UPDATE p2_ai_model_registry SET last_executed_at = datetime('now') WHERE model_code IN ('P2-MOD-CHURN','P2-MOD-CLV')`).run();
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_RUN_CHURN_CLV', 'p2_customer_churn_predictions', 'BATCH', ?)`).run(
    actorName,
    actorRole,
    JSON.stringify({ scored, highRiskCount })
  );

  return { scored, highRiskCount };
}

export function getP2CustomerIntelligenceOverview(params: { outletId?: number | null; actorRole: string; actorName: string; unmaskPii?: boolean }) {
  // Auto-populate initial predictions cleanly if empty
  const existingPredCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_customer_churn_predictions`).get() as { c: number }).c;
  if (existingPredCnt === 0) {
    runCustomerChurnAndClvScoring(params.actorName || 'P2 Engine', params.actorRole || 'ANALYST');
  }
  const expCnt = (db.prepare(`SELECT COUNT(*) as c FROM p2_campaign_experiments`).get() as { c: number }).c;
  if (expCnt === 0) {
    db.prepare(`
      INSERT INTO p2_campaign_experiments (experiment_code, campaign_name, segment_code, channel, treatment_count, holdout_count, treatment_conv_pct, holdout_conv_pct, incremental_revenue_idr, incremental_gp_idr, cannibalization_est_idr, campaign_cost_idr, romi_pct, status)
      VALUES ('EXP-RET-01', 'Weekend Loyalty Double-Points Holdout Test', 'AT_RISK', 'WHATSAPP', 120, 30, 28.3, 13.3, 14850000, 8316000, 950000, 1800000, 362.0, 'COMPLETED')
    `).run();
  }

  const crm = getCrmOverview({ outletId: params.outletId, actorRole: params.actorRole, unmaskPii: params.unmaskPii });

  const latestChurn = db
    .prepare(
      `SELECT p.*, c.customer_code, c.name as customer_name, c.tier, c.preferred_outlet_id, c.total_spend_idr, c.visits_count
       FROM p2_customer_churn_predictions p
       JOIN customers c ON p.customer_id = c.id
       WHERE p.id IN (SELECT MAX(id) FROM p2_customer_churn_predictions GROUP BY customer_id)
         ${params.outletId ? 'AND c.preferred_outlet_id = ?' : ''}
       ORDER BY p.prob_30d DESC`
    )
    .all(...(params.outletId ? [params.outletId] : [])) as Array<Record<string, unknown>>;

  const latestClv = db
    .prepare(
      `SELECT s.*, c.customer_code, c.name as customer_name, c.tier
       FROM p2_customer_clv_snapshots s
       JOIN customers c ON s.customer_id = c.id
       WHERE s.id IN (SELECT MAX(id) FROM p2_customer_clv_snapshots GROUP BY customer_id)
       ORDER BY s.net_customer_profit_idr DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const nbaQueue = db
    .prepare(
      `SELECT n.*, c.customer_code, c.name as customer_name
       FROM p2_customer_nba_recommendations n
       LEFT JOIN customers c ON n.customer_id = c.id
       ORDER BY CASE n.status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, n.expected_cm_idr DESC LIMIT 40`
    )
    .all();

  const experiments = db.prepare(`SELECT * FROM p2_campaign_experiments ORDER BY id DESC`).all();

  const riskDist = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((tier) => ({
    tier,
    count: latestChurn.filter((r) => r.risk_tier === tier).length,
  }));

  const avgProb30 =
    latestChurn.length > 0
      ? Number((latestChurn.reduce((s, r) => s + Number(r.prob_30d || 0), 0) / latestChurn.length).toFixed(1))
      : 0;
  const totalPredCmClv = latestClv.reduce((s, r) => s + Number(r.predicted_cm_clv_idr || 0), 0);
  const totalRetAdjClv = latestClv.reduce((s, r) => s + Number(r.retention_adjusted_clv_idr || 0), 0);

  return {
    privacyCompliance: {
      law: 'UU No. 27 Tahun 2022 (PDP)',
      piiMaskedByDefault: !crm.access.canUnmask,
      consentEnforced: true,
    },
    summary: {
      totalCustomers: crm.kpis.totalCustomers,
      activeCustomers: crm.kpis.activeCustomers,
      retentionRatePct: crm.kpis.retentionRatePct,
      repeatPurchaseRatePct: crm.kpis.repeatPurchaseRatePct,
      avgOrderValueIdr: crm.kpis.avgOrderValueIdr,
      avgChurn30dPct: avgProb30,
      highCriticalChurnCount: latestChurn.filter((r) => r.risk_tier === 'HIGH' || r.risk_tier === 'CRITICAL').length,
      totalPredictedRevClvIdr: latestClv.reduce((s, r) => s + Number(r.predicted_revenue_clv_idr || 0), 0),
      totalPredictedCmClvIdr: totalPredCmClv,
      totalRetentionAdjustedClvIdr: totalRetAdjClv,
      pendingNbaCount: (nbaQueue as Array<{ status: string }>).filter((n) => n.status === 'PENDING_APPROVAL').length,
    },
    riskDistribution: riskDist,
    segments: crm.segments,
    churnPredictions: latestChurn,
    clvSnapshots: latestClv,
    nbaQueue,
    experiments,
    customers: crm.customers,
    outlets: crm.outlets,
  };
}

export function getP2Customer360Timeline(customerId: number, actorRole: string, unmask = false) {
  return getCustomer360(customerId, actorRole, unmask);
}

export function decideCustomerNbaRecommendation(
  recId: number,
  decision: 'APPROVED' | 'REJECTED' | 'DISPATCHED',
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM p2_customer_nba_recommendations WHERE id = ?`).get(recId) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Next Best Action recommendation not found.');
  db.prepare(`
    UPDATE p2_customer_nba_recommendations
    SET status = ?, decided_by = ?, decided_role = ?, decided_at = datetime('now')
    WHERE id = ?
  `).run(decision, actorName, actorRole, recId);

  emitPlatformEvent({
    eventType: 'P2_CUSTOMER_NBA_DECIDED',
    sourceHub: 'HUB_02',
    sourceModule: 'p2_customer',
    entityType: 'p2_customer_nba_recommendations',
    entityId: String(row.rec_code),
    actorName,
    actorRole,
    title: `Retention NBA ${decision}`,
    message: `${row.rec_code} (${row.action_type}) marked ${decision}.`,
    severity: 'INFO',
    targetRole: 'MANAGEMENT',
  });

  return db.prepare(`SELECT * FROM p2_customer_nba_recommendations WHERE id = ?`).get(recId);
}

export function createCampaignExperiment(
  input: {
    campaign_name: string;
    segment_code: string;
    channel: string;
    treatment_count: number;
    holdout_count: number;
    treatment_conv_pct: number;
    holdout_conv_pct: number;
    avg_order_idr: number;
    campaign_cost_idr: number;
  },
  actorName: string,
  actorRole: string
) {
  const liftPct = input.treatment_conv_pct - input.holdout_conv_pct;
  const incConversions = Math.max(0, Math.round((input.treatment_count * liftPct) / 100));
  const incRev = Math.round(incConversions * (input.avg_order_idr || 85000));
  const incGp = Math.round(incRev * 0.56);
  const cannib = Math.round(incRev * 0.08);
  const romi = input.campaign_cost_idr > 0 ? Number((((incGp - cannib - input.campaign_cost_idr) / input.campaign_cost_idr) * 100).toFixed(1)) : 0;
  const code = genCode('EXP');
  const id = Number(
    db
      .prepare(
        `INSERT INTO p2_campaign_experiments
         (experiment_code, campaign_name, segment_code, channel, treatment_count, holdout_count, treatment_conv_pct, holdout_conv_pct, incremental_revenue_idr, incremental_gp_idr, cannibalization_est_idr, campaign_cost_idr, romi_pct, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED')`
      )
      .run(
        code,
        input.campaign_name,
        input.segment_code,
        input.channel,
        input.treatment_count,
        input.holdout_count,
        input.treatment_conv_pct,
        input.holdout_conv_pct,
        incRev,
        incGp,
        cannib,
        input.campaign_cost_idr,
        romi
      ).lastInsertRowid
  );
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_CREATE_CAMPAIGN_EXPERIMENT', 'p2_campaign_experiments', ?, ?)`).run(
    actorName,
    actorRole,
    code,
    JSON.stringify({ romi, incGp })
  );
  return db.prepare(`SELECT * FROM p2_campaign_experiments WHERE id = ?`).get(id);
}

// ============================================================================
// MODULE 02: DYNAMIC PRICING & REVENUE OPTIMIZATION INTELLIGENCE
// ============================================================================
export function generatePricingRecommendations(
  params: { outletId?: number | null; channelCode?: string; objective?: string },
  actorName: string,
  actorRole: string
) {
  const menu = getMenuEngineeringOverview({ outletId: params.outletId ?? null, scope: 'ACTUAL_ONLY' });
  const rules = db.prepare(`SELECT * FROM p2_pricing_rules WHERE active = 1`).all() as Array<{
    min_margin_floor_pct: number;
    max_price_change_pct: number;
  }>;
  const minMarginFloor = rules.reduce((m, r) => Math.max(m, r.min_margin_floor_pct), 38);
  const maxChangePct = rules.reduce((m, r) => Math.min(m, r.max_price_change_pct), 12);
  const objective = params.objective || 'MAX_CONTRIBUTION_MARGIN';

  const created: unknown[] = [];

  db.transaction(() => {
    for (const item of menu.items.slice(0, 8)) {
      const el = db.prepare(`SELECT * FROM p2_price_elasticity_models WHERE product_id = ?`).get(item.product_id) as
        | { elasticity_coeff: number; evidence_type: string; confidence_interval_low: number; confidence_interval_high: number }
        | undefined;
      const coeff = el?.elasticity_coeff ?? -1.1;
      const currentPrice = item.net_selling_price_idr;
      const unitCost = item.variable_cost_unit_idr;

      // Optimize price step over [-maxChangePct, +maxChangePct] respecting margin floor
      let bestPrice = currentPrice;
      let bestScore = -Infinity;
      let bestUnits = Math.max(1, item.units_sold);
      let bestRev = currentPrice * bestUnits;
      let bestCm = (currentPrice - unitCost) * bestUnits;

      for (let pct = -Math.min(8, maxChangePct); pct <= Math.min(10, maxChangePct); pct += 2) {
        const candidate = Math.round((currentPrice * (1 + pct / 100)) / 500) * 500;
        const cmUnit = candidate - unitCost;
        const cmPct = candidate > 0 ? (cmUnit / candidate) * 100 : 0;
        if (cmPct < minMarginFloor) continue;

        const demandMult = Math.max(0.2, 1 + coeff * (pct / 100));
        const estUnits = Number((Math.max(1, item.units_sold) * demandMult).toFixed(1));
        const estRev = Math.round(candidate * estUnits);
        const estCm = Math.round(cmUnit * estUnits);

        const objScore =
          objective === 'MAX_REVENUE'
            ? estRev
            : objective === 'MAX_VOLUME'
            ? estUnits * 100000 + estCm * 0.2
            : estCm;

        if (objScore > bestScore) {
          bestScore = objScore;
          bestPrice = candidate;
          bestUnits = estUnits;
          bestRev = estRev;
          bestCm = estCm;
        }
      }

      if (bestPrice !== currentPrice) {
        const chgPct = Number((((bestPrice - currentPrice) / Math.max(1, currentPrice)) * 100).toFixed(2));
        const code = genCode('PRC');
        const id = Number(
          db
            .prepare(
              `INSERT INTO p2_pricing_recommendations
               (rec_code, product_id, outlet_id, channel_code, objective, current_price_idr, recommended_price_idr, price_change_pct, expected_units, expected_revenue_idr, expected_cm_idr, confidence_interval, assumptions_json, rationale, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL')`
            )
            .run(
              code,
              item.product_id,
              params.outletId ?? null,
              params.channelCode || 'ALL',
              objective,
              currentPrice,
              bestPrice,
              chgPct,
              bestUnits,
              bestRev,
              bestCm,
              `Elasticity [${el?.confidence_interval_low ?? -1.4}, ${el?.confidence_interval_high ?? -0.8}]`,
              JSON.stringify({
                elasticityCoeff: coeff,
                evidenceType: el?.evidence_type ?? 'OBSERVED_CORRELATION',
                minMarginFloorPct: minMarginFloor,
                unitVariableCostIdr: unitCost,
                disclaimer: 'Estimated impact uses elasticity assumptions; requires management review before customer price update.',
              }),
              `${item.quadrant} item (${item.cm_pct}% CM): ${chgPct > 0 ? '+' : ''}${chgPct}% targets +Rp ${(bestCm - item.contribution_margin_idr).toLocaleString()} CM under ${minMarginFloor}% floor.`
            ).lastInsertRowid
        );
        created.push(db.prepare(`SELECT * FROM p2_pricing_recommendations WHERE id = ?`).get(id));
      }
    }
  })();

  db.prepare(`UPDATE p2_ai_model_registry SET last_executed_at = datetime('now') WHERE model_code = 'P2-MOD-ELAST'`).run();
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_GENERATE_PRICING_RECS', 'p2_pricing_recommendations', 'BATCH', ?)`).run(
    actorName,
    actorRole,
    JSON.stringify({ count: created.length, objective })
  );
  return { generated: created.length, recommendations: created };
}

export function getP2PricingIntelligenceOverview(params: { outletId?: number | null }) {
  const menu = getMenuEngineeringOverview({ outletId: params.outletId ?? null, scope: 'ACTUAL_ONLY' });
  const bundles = getMenuCombinationIntelligence({ outletId: params.outletId ?? null, scope: 'ACTUAL_ONLY' });
  const elasticityModels = db
    .prepare(
      `SELECT e.*, p.sku, p.name as product_name, p.category, p.selling_price_idr
       FROM p2_price_elasticity_models e
       JOIN products p ON e.product_id = p.id
       ORDER BY p.sku ASC`
    )
    .all();
  const pricingRules = db.prepare(`SELECT * FROM p2_pricing_rules ORDER BY id ASC`).all();
  const recommendations = db
    .prepare(
      `SELECT pr.*, p.sku, p.name as product_name, p.category
       FROM p2_pricing_recommendations pr
       JOIN products p ON pr.product_id = p.id
       ORDER BY CASE pr.status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, pr.id DESC LIMIT 40`
    )
    .all();
  const priceHistory = db
    .prepare(
      `SELECT ph.*, p.sku, p.name as product_name
       FROM product_price_history ph
       JOIN products p ON ph.product_id = p.id
       ORDER BY ph.id DESC LIMIT 25`
    )
    .all();
  const savedSims = db
    .prepare(
      `SELECT s.*, p.sku, p.name as product_name
       FROM menu_price_simulations s
       JOIN products p ON s.product_id = p.id
       ORDER BY s.id DESC LIMIT 20`
    )
    .all();

  const avgMarginPct =
    menu.items.length > 0
      ? Number((menu.items.reduce((s, i) => s + i.cm_pct, 0) / menu.items.length).toFixed(1))
      : 0;

  return {
    summary: {
      activeProducts: menu.items.length,
      avgContributionMarginPct: avgMarginPct,
      totalMenuCmIdr: menu.summary.totalContributionIdr,
      pendingPriceApprovals: (recommendations as Array<{ status: string }>).filter((r) => r.status === 'PENDING_APPROVAL').length,
      activePricingRules: (pricingRules as Array<{ active: number }>).filter((r) => r.active === 1).length,
      bundlePairsAnalyzed: bundles.frequentPairs?.length ?? 0,
    },
    menuItems: menu.items,
    elasticityModels,
    pricingRules,
    recommendations,
    bundles: bundles.frequentPairs ?? [],
    bundleRecommendations: bundles.substitutions ?? [],
    priceHistory,
    savedSimulations: savedSims,
  };
}

export function simulateP2PricingScenario(
  input: {
    product_id: number;
    sim_price_idr?: number;
    ingredient_cost_change_pct?: number;
    promo_discount_pct?: number;
    bundle_price_idr?: number;
    elasticity?: number;
    channel_commission_pct?: number;
    scenario_name?: string;
    save_simulation?: boolean;
  },
  actorName: string,
  actorRole: string
) {
  const res = simulateMenuPriceChange({
    product_id: input.product_id,
    sim_price_idr: input.sim_price_idr,
    ingredient_cost_change_pct: input.ingredient_cost_change_pct,
    promo_discount_pct: input.promo_discount_pct,
    bundle_price_idr: input.bundle_price_idr,
    elasticity: input.elasticity,
    scenario_name: input.scenario_name,
    save_simulation: input.save_simulation,
    actorName,
    actorRole,
  });

  const commPct = Math.max(0, Math.min(40, Number(input.channel_commission_pct ?? 0)));
  const netRevAfterComm = Math.round(res.simulated.expectedRevenueIdr * (1 - commPct / 100));
  const netCmAfterComm = Math.round(
    res.simulated.expectedTotalCmIdr - res.simulated.expectedRevenueIdr * (commPct / 100)
  );
  return {
    ...res,
    channelCommissionImpact: {
      commissionPct: commPct,
      netRevenueAfterCommissionIdr: netRevAfterComm,
      netCmAfterCommissionIdr: netCmAfterComm,
    },
  };
}

export function decidePricingRecommendation(
  recId: number,
  input: { decision: 'APPROVED' | 'REJECTED' | 'APPLIED'; notes?: string },
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM p2_pricing_recommendations WHERE id = ?`).get(recId) as
    | {
        id: number;
        rec_code: string;
        product_id: number;
        current_price_idr: number;
        recommended_price_idr: number;
        channel_code: string;
        status: string;
      }
    | undefined;
  if (!row) throw new Error('Pricing recommendation not found.');

  // Policy guardrail check: verify variable unit cost and min margin floor before APPLY
  if (input.decision === 'APPLIED') {
    const costInfo = resolveProductVariableUnitCost(row.product_id, new Date().toISOString().slice(0, 10));
    const newCmPct =
      row.recommended_price_idr > 0
        ? ((row.recommended_price_idr - costInfo.variableCostIdr) / row.recommended_price_idr) * 100
        : 0;
    if (newCmPct < 25) {
      throw new Error(`Policy blocked: resulting margin ${newCmPct.toFixed(1)}% violates minimum margin floor.`);
    }

    db.transaction(() => {
      db.prepare(`UPDATE products SET selling_price_idr = ? WHERE id = ?`).run(row.recommended_price_idr, row.product_id);
      db.prepare(
        `INSERT INTO product_price_history (product_id, effective_from, selling_price_idr, channel_code, reason, changed_by)
         VALUES (?, date('now'), ?, ?, ?, ?)`
      ).run(
        row.product_id,
        row.recommended_price_idr,
        row.channel_code || 'ALL',
        `Approved P2 Pricing ${row.rec_code}: ${input.notes || 'Margin optimization'}`,
        actorName
      );
      db.prepare(
        `UPDATE p2_pricing_recommendations SET status = 'APPLIED', decided_by = ?, decided_role = ?, decision_notes = ?, decided_at = datetime('now') WHERE id = ?`
      ).run(actorName, actorRole, input.notes || '', recId);
    })();
  } else {
    db.prepare(
      `UPDATE p2_pricing_recommendations SET status = ?, decided_by = ?, decided_role = ?, decision_notes = ?, decided_at = datetime('now') WHERE id = ?`
    ).run(input.decision, actorName, actorRole, input.notes || '', recId);
  }

  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_DECIDE_PRICING', 'p2_pricing_recommendations', ?, ?)`).run(
    actorName,
    actorRole,
    row.rec_code,
    JSON.stringify({ decision: input.decision, newPrice: row.recommended_price_idr })
  );

  return db.prepare(`SELECT * FROM p2_pricing_recommendations WHERE id = ?`).get(recId);
}
