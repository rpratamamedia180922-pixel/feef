import { db } from '../../db.ts';
import {
  evaluateProposedOutletFeasibility,
  getExpansionIntelOverview,
  haversineKm,
  transitionExpansionApproval,
  type ApprovalStatus,
} from '../../expansionEngine.ts';
import {
  getFraudOverview,
  runFraudDetectionScan,
  updateFraudCaseStatus,
  type FraudCaseStatus,
} from '../../fraudEngine.ts';

function genCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

// ============================================================================
// MODULE 03: OUTLET LOCATION & EXPANSION INTELLIGENCE
// ============================================================================
export function getP2LocationIntelligenceOverview(radiusKm = 3.0) {
  const expOverview = getExpansionIntelOverview();
  const weights = db.prepare(`SELECT * FROM p2_location_score_weights ORDER BY id ASC`).all() as Array<{
    criterion_key: string;
    criterion_label: string;
    weight_pct: number;
  }>;
  const competitors = db.prepare(`SELECT * FROM p2_location_competitors ORDER BY id ASC`).all() as Array<{
    id: number;
    competitor_code: string;
    brand_name: string;
    city: string;
    district: string;
    latitude: number;
    longitude: number;
    category: string;
    price_tier: string;
    public_rating: number;
    source_provenance: string;
    observation_date: string;
  }>;
  const activeOutlets = db
    .prepare(`SELECT id, code, name, city, status, mature_daily_tx, base_aov_idr, monthly_rent_idr, initial_capex_idr FROM outlets ORDER BY id ASC`)
    .all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    status: string;
    mature_daily_tx: number;
    base_aov_idr: number;
    monthly_rent_idr: number;
    initial_capex_idr: number;
  }>;

  const weightMap = new Map(weights.map((w) => [w.criterion_key, w.weight_pct]));

  const sites = (expOverview.sites || []).map((site) => {
    const feas = evaluateProposedOutletFeasibility({ site });

    // Count competitors within radius
    const nearbyComps = competitors
      .map((c) => ({
        ...c,
        distanceKm: Number(haversineKm(site.latitude, site.longitude, c.latitude, c.longitude).toFixed(2)),
      }))
      .filter((c) => c.distanceKm <= radiusKm);

    // Criterion scores normalized 0..100
    const marketPot = Math.min(100, Math.round((site.estimated_foot_traffic_daily / 2500) * 100));
    const accessTraffic = Math.min(100, Math.round(site.accessibility_score || 75));
    const compBalance = Math.max(25, 100 - nearbyComps.length * 14);
    const steadyRev = feas.metrics.matureMonthlyRevenueIdr || 0;
    const rentRatioPct = steadyRev > 0 ? (site.rent_idr_monthly / steadyRev) * 100 : 20;
    const rentEff = Math.max(15, Math.min(100, Math.round(115 - rentRatioPct * 4.5)));
    const deliveryPot = Math.min(100, Math.round(site.delivery_coverage_pct || 70));
    const finReturn = Math.min(100, Math.max(10, Math.round(((feas.metrics.irrPct || 0) / 45) * 100)));

    const weightedScore = Number(
      (
        (marketPot * (weightMap.get('market_potential') ?? 20)) / 100 +
        (accessTraffic * (weightMap.get('accessibility_traffic') ?? 18)) / 100 +
        (compBalance * (weightMap.get('competition_balance') ?? 15)) / 100 +
        (rentEff * (weightMap.get('rent_efficiency') ?? 15)) / 100 +
        (deliveryPot * (weightMap.get('delivery_potential') ?? 12)) / 100 +
        (finReturn * (weightMap.get('financial_return') ?? 20)) / 100
      ).toFixed(1)
    );

    return {
      id: site.id,
      code: site.code,
      name: site.name,
      city: site.city,
      district: site.district,
      latitude: site.latitude,
      longitude: site.longitude,
      approval_status: site.approval_status,
      data_verification_status: site.data_verification_status,
      location_source_ref: site.location_source_ref,
      delivery_radius_km: site.delivery_radius_km,
      nearbyCompetitorCount: nearbyComps.length,
      nearbyCompetitors: nearbyComps,
      compositeScore: weightedScore,
      criterionScores: {
        marketPot,
        accessTraffic,
        compBalance,
        rentEff,
        deliveryPot,
        finReturn,
      },
      financials: {
        ...feas.metrics,
        steadyMonthlyRevenueIdr: feas.metrics.matureMonthlyRevenueIdr,
        annualIrrPct: feas.metrics.irrPct,
      },
      cannibalization: feas.cannibalization,
      isSimulatedOrProxyTraffic: site.data_verification_status !== 'VERIFIED_EXTERNAL',
    };
  });

  sites.sort((a, b) => b.compositeScore - a.compositeScore);

  return {
    radiusKm,
    summary: {
      candidateCount: sites.length,
      topSiteCode: sites[0]?.code ?? null,
      topSiteScore: sites[0]?.compositeScore ?? 0,
      avgProjectedIrrPct:
        sites.length > 0 ? Number((sites.reduce((s, x) => s + Number(x.financials.annualIrrPct || 0), 0) / sites.length).toFixed(1)) : 0,
      competitorBenchmarksCount: competitors.length,
      activeOutletsCount: activeOutlets.length,
    },
    weights,
    sites,
    competitors,
    activeOutlets,
    googleMapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
  };
}

export function updateLocationScoreWeights(
  weights: Array<{ criterion_key: string; weight_pct: number }>,
  actorName: string,
  actorRole: string
) {
  const sum = weights.reduce((s, w) => s + Number(w.weight_pct || 0), 0);
  if (Math.abs(sum - 100) > 0.01) {
    throw new Error(`Location scoring weights must total exactly 100% (got ${sum.toFixed(1)}%).`);
  }
  const upd = db.prepare(`UPDATE p2_location_score_weights SET weight_pct = ?, updated_by = ?, updated_at = datetime('now') WHERE criterion_key = ?`);
  db.transaction(() => {
    for (const w of weights) {
      upd.run(Number(w.weight_pct), actorName, w.criterion_key);
    }
  })();
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_UPDATE_LOCATION_WEIGHTS', 'p2_location_score_weights', 'GLOBAL', ?)`).run(
    actorName,
    actorRole,
    JSON.stringify(weights)
  );
  return db.prepare(`SELECT * FROM p2_location_score_weights ORDER BY id ASC`).all();
}

export function addLocationCompetitor(
  input: {
    brand_name: string;
    city: string;
    district?: string;
    latitude: number;
    longitude: number;
    category: string;
    price_tier?: string;
    public_rating?: number;
    source_provenance: string;
    observation_date?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!input.brand_name?.trim()) throw new Error('Competitor brand name is required.');
  if (!input.source_provenance?.trim()) throw new Error('Lawful source provenance is required.');
  if (Math.abs(input.latitude) > 90 || Math.abs(input.longitude) > 180) {
    throw new Error('Invalid geographic coordinates.');
  }
  const code = genCode('LCOMP');
  const id = Number(
    db
      .prepare(
        `INSERT INTO p2_location_competitors
         (competitor_code, brand_name, city, district, latitude, longitude, category, price_tier, public_rating, source_provenance, observation_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        input.brand_name.trim(),
        input.city.trim(),
        input.district || '',
        Number(input.latitude),
        Number(input.longitude),
        input.category || 'QSR',
        input.price_tier || 'MID',
        Number(input.public_rating ?? 4.2),
        input.source_provenance.trim(),
        input.observation_date || new Date().toISOString().slice(0, 10)
      ).lastInsertRowid
  );
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P2_ADD_LOCATION_COMPETITOR', 'p2_location_competitors', ?, ?)`).run(
    actorName,
    actorRole,
    code,
    JSON.stringify({ brand: input.brand_name, city: input.city })
  );
  return db.prepare(`SELECT * FROM p2_location_competitors WHERE id = ?`).get(id);
}

export function decideLocationApproval(
  siteId: number,
  targetStatus: 'SUBMITTED' | 'FINANCE_REVIEW' | 'UNDER_REVIEW' | 'FINANCE_APPROVED' | 'MANAGEMENT_APPROVED' | 'APPROVED' | 'REJECTED',
  reason: string,
  actorName: string,
  actorRole: string
) {
  const mapped: ApprovalStatus =
    targetStatus === 'SUBMITTED'
      ? 'UNDER_REVIEW'
      : targetStatus === 'FINANCE_REVIEW'
      ? 'FINANCE_APPROVED'
      : targetStatus;
  return transitionExpansionApproval({
    siteId,
    targetStatus: mapped,
    decisionNotes: reason || 'Decision recorded via P2 Location Intelligence',
    supportingEvidenceRef: 'P2_LOCATION_INTEL',
    actorName,
    actorRole,
  });
}

// ============================================================================
// MODULE 04: ADVANCED FRAUD, ANOMALY & RISK INTELLIGENCE
// ============================================================================
export function runP2CrossDomainAnomalyScan(actorName: string, actorRole: string, outletId?: number | null) {
  const coreScan = runFraudDetectionScan({ outletId: outletId ?? null, actorName, actorRole });

  // Statistical Workforce Anomaly Scan (correlation only — never proof of misconduct)
  const otAnomalies = db
    .prepare(
      `SELECT o.id as outlet_id, o.name as outlet_name, COUNT(ot.id) as ot_entries, COALESCE(SUM(ot.hours), 0) as total_ot_hours
       FROM overtime_records ot
       JOIN outlets o ON ot.outlet_id = o.id
       ${outletId ? 'WHERE o.id = ?' : ''}
       GROUP BY o.id
       HAVING total_ot_hours > 18`
    )
    .all(...(outletId ? [outletId] : [])) as Array<{ outlet_id: number; outlet_name: string; ot_entries: number; total_ot_hours: number }>;

  let workforceAlertsCreated = 0;
  for (const row of otAnomalies) {
    const dedup = `P2_WKF_OT_${row.outlet_id}_${new Date().toISOString().slice(0, 7)}`;
    const exists = db.prepare(`SELECT id FROM fraud_alerts WHERE dedup_key = ?`).get(dedup);
    if (!exists) {
      const rule = db.prepare(`SELECT id, rule_code FROM fraud_detection_rules ORDER BY id ASC LIMIT 1`).get() as
        | { id: number; rule_code: string }
        | undefined;
      if (rule) {
        const alertCode = genCode('FRD-WKF');
        const alertId = Number(
          db
            .prepare(
              `INSERT INTO fraud_alerts
               (alert_code, dedup_key, rule_id, rule_code, category, severity, outlet_id, actor_reference_masked, actor_role, risk_score, confidence_pct, risk_factors_json, explanation_summary, historical_baseline_value, observed_value, deviation_pct, statistical_zscore, supporting_refs_json, recommended_investigation, status)
               VALUES (?, ?, ?, ?, 'WORKFORCE', 'MEDIUM', ?, 'Aggregate Shift Pool (Masked)', 'OUTLET_MANAGER', 58, 72, ?, ?, 12, ?, ?, 2.15, ?, ?, 'OPEN')`
            )
            .run(
              alertCode,
              dedup,
              rule.id,
              rule.rule_code,
              row.outlet_id,
              JSON.stringify([
                '[STATISTICAL_CORRELATION_ONLY] Overtime cluster exceeds 18h/period threshold',
                `${row.ot_entries} overtime entries logged — requires shift roster verification, NOT disciplinary presumption`,
              ]),
              `Overtime hours (${row.total_ot_hours}h) elevated at ${row.outlet_name}. Statistical correlation only.`,
              row.total_ot_hours,
              Number((((row.total_ot_hours - 12) / 12) * 100).toFixed(1)),
              JSON.stringify([{ table: 'overtime_records', outletId: row.outlet_id, count: row.ot_entries }]),
              'Audit shift coverage vs POS peak intervals before attributing cause.'
            ).lastInsertRowid
        );
        db.prepare(
          `INSERT INTO fraud_investigation_cases (case_code, alert_id, outlet_id, status, severity, priority, assigned_investigator)
           VALUES (?, ?, ?, 'DETECTED', 'MEDIUM', 'P2', 'Regional Operations Auditor')`
        ).run(genCode('CASE'), alertId, row.outlet_id);
        workforceAlertsCreated++;
      }
    }
  }

  db.prepare(`UPDATE p2_ai_model_registry SET last_executed_at = datetime('now') WHERE model_code = 'P2-MOD-FRAUD'`).run();
  return {
    coreScan,
    workforceAlertsCreated,
  };
}

export function getP2FraudRiskOverview(params: { outletId?: number | null; actorName: string; actorRole: string }) {
  const core = getFraudOverview({ outletId: params.outletId ?? null, actorName: params.actorName, actorRole: params.actorRole });
  const cases = (core.cases || []) as Array<Record<string, unknown>>;
  const alerts = (core.alerts || []) as Array<Record<string, unknown>>;

  const totalAlerts = alerts.length;
  const falsePositiveCount = cases.filter((c) => c.status === 'FALSE_POSITIVE').length;
  const resolvedCount = cases.filter((c) => c.status === 'RESOLVED' || c.status === 'ESCALATED').length;
  const falsePositiveRatePct = totalAlerts > 0 ? Number(((falsePositiveCount / totalAlerts) * 100).toFixed(1)) : 0;

  const domainBreakdown = ['POS', 'INVENTORY', 'PROCUREMENT', 'FINANCE', 'WORKFORCE', 'ACCESS_SECURITY'].map((cat) => {
    const items = alerts.filter((a) => String(a.category || '').toUpperCase().includes(cat) || (cat === 'FINANCE' && String(a.category || '') === 'ACCOUNTING'));
    return {
      domain: cat,
      count: items.length,
      avgRiskScore: items.length > 0 ? Math.round(items.reduce((s, i) => s + Number(i.risk_score || 0), 0) / items.length) : 0,
    };
  });

  const estFinancialExposureIdr = alerts
    .filter((a) => !['FALSE_POSITIVE', 'RESOLVED'].includes(String(a.status || '')))
    .reduce((s, a) => s + Math.max(0, Math.round(Number(a.observed_value || 0) - Number(a.historical_baseline_value || 0)) * 50000), 0);

  return {
    safeguardNotice: 'Statistical anomalies are decision-support signals only. Never automatically penalize staff or block POS transactions from model output alone.',
    summary: {
      totalAlerts,
      openCases: cases.filter((c) => !['RESOLVED', 'FALSE_POSITIVE'].includes(String(c.status || ''))).length,
      resolvedCases: resolvedCount,
      falsePositiveCount,
      falsePositiveRatePct,
      estFinancialExposureIdr,
      avgRiskScore:
        alerts.length > 0 ? Math.round(alerts.reduce((s, a) => s + Number(a.risk_score || 0), 0) / alerts.length) : 0,
    },
    domainBreakdown,
    alerts: core.alerts,
    cases: core.cases,
    rules: core.rules,
    kpis: core.kpis,
    accessEvents: core.investigationAccessLogs,
  };
}

export function transitionP2FraudCase(
  caseId: number,
  input: {
    next_status: 'NEW' | 'UNDER_REVIEW' | 'EVIDENCE_COLLECTED' | 'DETECTED' | 'TRIAGED' | 'UNDER_INVESTIGATION' | 'EVIDENCE_REVIEW' | 'RESOLVED' | 'ESCALATED' | 'FALSE_POSITIVE';
    resolution_notes?: string;
    assigned_investigator?: string;
  },
  actorName: string,
  actorRole: string
) {
  const statusMap: Record<string, FraudCaseStatus> = {
    DETECTED: 'NEW',
    NEW: 'NEW',
    TRIAGED: 'UNDER_REVIEW',
    UNDER_INVESTIGATION: 'UNDER_REVIEW',
    UNDER_REVIEW: 'UNDER_REVIEW',
    EVIDENCE_REVIEW: 'EVIDENCE_COLLECTED',
    EVIDENCE_COLLECTED: 'EVIDENCE_COLLECTED',
    RESOLVED: 'RESOLVED',
    ESCALATED: 'ESCALATED',
    FALSE_POSITIVE: 'FALSE_POSITIVE',
  };
  return updateFraudCaseStatus(
    caseId,
    {
      status: statusMap[input.next_status] || 'UNDER_REVIEW',
      resolution_notes: input.resolution_notes,
      assigned_investigator: input.assigned_investigator,
      actorName,
      actorRole,
    }
  );
}
