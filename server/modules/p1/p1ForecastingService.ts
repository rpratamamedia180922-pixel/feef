import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';
import { generateProductionPlan } from './p1OperationsService.ts';

export type HorizonCode = 'NEXT_HOUR' | 'NEXT_SHIFT' | 'NEXT_DAY' | 'NEXT_7D' | 'NEXT_14D' | 'NEXT_30D' | 'MONTHLY';
export type ForecastMethodP1 = 'SMA' | 'WMA' | 'EMA' | 'SEASONAL' | 'LINEAR_REGRESSION' | 'BASELINE_NAIVE';

function genCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function horizonStepCount(h: HorizonCode): number {
  switch (h) {
    case 'NEXT_HOUR':
      return 6;
    case 'NEXT_SHIFT':
      return 3;
    case 'NEXT_DAY':
      return 1;
    case 'NEXT_7D':
      return 7;
    case 'NEXT_14D':
      return 14;
    case 'NEXT_30D':
      return 30;
    case 'MONTHLY':
      return 6;
    default:
      return 7;
  }
}

function predictSeriesPoint(series: number[], method: ForecastMethodP1, stepOffset: number): number {
  const n = series.length;
  if (n === 0) return 0;
  if (method === 'BASELINE_NAIVE') return Math.max(0, series[n - 1]);
  if (method === 'SMA') {
    const win = Math.min(4, n);
    return Math.max(0, series.slice(n - win).reduce((s, v) => s + v, 0) / win);
  }
  if (method === 'WMA') {
    const win = Math.min(5, n);
    const slice = series.slice(n - win);
    let num = 0;
    let den = 0;
    for (let i = 0; i < slice.length; i++) {
      const w = i + 1;
      num += slice[i] * w;
      den += w;
    }
    return Math.max(0, den > 0 ? num / den : series[n - 1]);
  }
  if (method === 'EMA') {
    let level = series[0];
    const alpha = 0.42;
    for (let i = 1; i < n; i++) level = alpha * series[i] + (1 - alpha) * level;
    const slope = n >= 2 ? (series[n - 1] - series[0]) / (n - 1) : 0;
    return Math.max(0, level + slope * 0.25 * (stepOffset + 1));
  }
  if (method === 'LINEAR_REGRESSION') {
    const mean = series.reduce((s, v) => s + v, 0) / n;
    const xMean = (n - 1) / 2;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      num += (i - xMean) * (series[i] - mean);
      den += (i - xMean) * (i - xMean);
    }
    const slope = den > 0 ? num / den : 0;
    const intercept = mean - slope * xMean;
    return Math.max(0, intercept + slope * (n + stepOffset));
  }
  // SEASONAL
  const mean = series.reduce((s, v) => s + v, 0) / n;
  const seasonLen = Math.min(7, Math.max(2, Math.floor(n / 2)));
  const idxVal = series[(n - seasonLen + (stepOffset % seasonLen)) % n];
  const factor = Math.max(0.72, Math.min(1.32, idxVal / Math.max(1e-6, mean)));
  const recentAvg = series.slice(Math.max(0, n - 3)).reduce((s, v) => s + v, 0) / Math.min(3, n);
  return Math.max(0, recentAvg * factor);
}

function evaluateMethod(series: number[], method: ForecastMethodP1) {
  const n = series.length;
  const minPrefix = Math.max(2, Math.floor(n * 0.5));
  let sumAbsErr = 0;
  let sumActual = 0;
  let sumSqErr = 0;
  let sumErr = 0;
  const zeroSafePcts: number[] = [];
  let count = 0;
  for (let t = minPrefix; t < n; t++) {
    const pred = predictSeriesPoint(series.slice(0, t), method, 0);
    const act = series[t];
    const err = act - pred;
    sumAbsErr += Math.abs(err);
    sumActual += Math.abs(act);
    sumSqErr += err * err;
    sumErr += err;
    if (act > 0) zeroSafePcts.push((Math.abs(err) / act) * 100);
    count++;
  }
  const c = Math.max(1, count);
  const mae = sumAbsErr / c;
  const rmse = Math.sqrt(sumSqErr / c);
  const wapePct = sumActual > 0 ? (sumAbsErr / sumActual) * 100 : 0;
  const mapePct = zeroSafePcts.length > 0 ? zeroSafePcts.reduce((s, v) => s + v, 0) / zeroSafePcts.length : wapePct;
  const biasPct = sumActual > 0 ? (sumErr / sumActual) * 100 : 0;
  return {
    method,
    mae: Number(mae.toFixed(2)),
    rmse: Number(rmse.toFixed(2)),
    wapePct: Number(wapePct.toFixed(2)),
    mapePct: Number(mapePct.toFixed(2)),
    biasPct: Number(biasPct.toFixed(2)),
  };
}

function buildDemandObservations(outletId: number | null, horizon: HorizonCode) {
  // Prefer actual daily unit sales from sales_orders + pos_transactions, supplemented by historical_actuals periods when sparse
  const unitRows = db
    .prepare(
      `SELECT d, SUM(qty) as units
       FROM (
         SELECT COALESCE(substr(so.completed_at, 1, 10), substr(so.created_at, 1, 10)) as d, soi.qty
         FROM sales_order_items soi
         JOIN sales_orders so ON soi.order_id = so.id
         WHERE so.order_status NOT IN ('CANCELLED','REFUNDED') AND so.payment_status IN ('PAID','PARTIAL')
           ${outletId ? 'AND so.outlet_id = ?' : ''}
         UNION ALL
         SELECT pt.tx_date as d, pt.qty
         FROM pos_transactions pt
         WHERE pt.status = 'COMPLETED'
           ${outletId ? 'AND pt.outlet_id = ?' : ''}
       )
       GROUP BY d ORDER BY d ASC`
    )
    .all(...(outletId ? [outletId, outletId] : [])) as Array<{ d: string; units: number }>;

  const histRows = db
    .prepare(`SELECT period_ym, transactions FROM historical_actuals ORDER BY period_ym ASC`)
    .all() as Array<{ period_ym: string; transactions: number }>;

  // Check stockout / outage events for censored-demand awareness
  const outageDays = (
    db.prepare(`SELECT COUNT(*) as c FROM ingredients WHERE kitchen_outage = 1 OR current_stock <= 0`).get() as { c: number }
  ).c;

  let labels: string[] = [];
  let values: number[] = [];
  let sourceNotice = '';

  if (horizon === 'MONTHLY' || unitRows.length < 4) {
    // Combine audited monthly transactions (converted to daily equivalent if non-monthly horizon) + live daily points
    const outletShare = outletId ? 0.35 : 1.0;
    const histPts = histRows.map((h) => ({
      label: h.period_ym,
      val: horizon === 'MONTHLY' ? Math.round(h.transactions * outletShare) : Math.max(10, Math.round((h.transactions * outletShare) / 30)),
    }));
    const livePts = unitRows.map((u) => ({ label: u.d, val: Math.max(1, Math.round(u.units)) }));
    const combined = [...histPts, ...livePts];
    labels = combined.map((c) => c.label);
    values = combined.map((c) => c.val);
    sourceNotice = `Combined ${histPts.length} audited historical baseline points + ${livePts.length} live POS daily points`;
  } else {
    labels = unitRows.map((r) => r.d);
    values = unitRows.map((r) => Math.max(1, Math.round(r.units)));
    sourceNotice = `${unitRows.length} observed POS sales days`;
  }

  // Censored-demand stockout correction (when outage observed on a trailing low-volume day)
  let censoredAdjustedCount = 0;
  if (outageDays > 0 && values.length >= 3) {
    const avg = values.reduce((s, v) => s + v, 0) / values.length;
    const lastIdx = values.length - 1;
    if (values[lastIdx] < avg * 0.65) {
      values[lastIdx] = Math.round(avg * 0.92);
      censoredAdjustedCount = 1;
    }
  }

  return { labels, values, sourceNotice, censoredAdjustedCount };
}

export function getP1ForecastingOverview(outletId?: number | null) {
  const models = db.prepare(`SELECT * FROM forecast_models ORDER BY id ASC`).all();
  const runs = db
    .prepare(
      `SELECT fr.*, fm.model_code, fm.model_name, o.name as outlet_name
       FROM forecast_runs fr
       JOIN forecast_models fm ON fr.model_id = fm.id
       LEFT JOIN outlets o ON fr.outlet_id = o.id
       ${outletId ? 'WHERE fr.outlet_id = ? OR fr.outlet_id IS NULL' : ''}
       ORDER BY fr.id DESC LIMIT 25`
    )
    .all(...(outletId ? [outletId] : []));

  const latestRun = runs[0] as { id: number } | undefined;
  const latestResults = latestRun
    ? db.prepare(`SELECT * FROM forecast_results WHERE run_id = ? ORDER BY step_index ASC`).all(latestRun.id)
    : [];

  const opsPlans = db
    .prepare(
      `SELECT op.*, o.code as outlet_code, o.name as outlet_name
       FROM p1_forecast_operational_plans op
       JOIN outlets o ON op.outlet_id = o.id
       ${outletId ? 'WHERE op.outlet_id = ?' : ''}
       ORDER BY CASE op.decision_status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, op.id DESC LIMIT 30`
    )
    .all(...(outletId ? [outletId] : []));

  const evaluations = db
    .prepare(
      `SELECT me.*, fm.model_code, fm.target_domain
       FROM model_evaluations me
       JOIN forecast_models fm ON me.model_id = fm.id
       ORDER BY me.id DESC LIMIT 20`
    )
    .all();

  return {
    models,
    runs,
    latestResults,
    opsPlans,
    evaluations,
    supportedHorizons: ['NEXT_HOUR', 'NEXT_SHIFT', 'NEXT_DAY', 'NEXT_7D', 'NEXT_14D', 'NEXT_30D', 'MONTHLY'],
    supportedMethods: ['SMA', 'WMA', 'EMA', 'SEASONAL', 'LINEAR_REGRESSION', 'BASELINE_NAIVE'],
  };
}

export function runP1DemandForecast(
  input: {
    outlet_id?: number | null;
    horizon?: HorizonCode;
    method?: ForecastMethodP1 | 'AUTO_SELECT';
  },
  actorName: string,
  actorRole: string
) {
  const outletId = input.outlet_id ? Number(input.outlet_id) : null;
  const horizon: HorizonCode = input.horizon || 'NEXT_7D';
  const obs = buildDemandObservations(outletId, horizon);

  const model = (db
    .prepare(
      `SELECT * FROM forecast_models
       WHERE is_active = 1
       ORDER BY CASE target_domain
         WHEN 'PRODUCT_DEMAND' THEN 0
         WHEN 'DAILY_SALES' THEN 1
         WHEN 'WEEKLY_SALES' THEN 2
         WHEN 'MONTHLY_SALES' THEN 3
         WHEN 'POS_DEMAND' THEN 4
         WHEN 'REVENUE' THEN 5
         ELSE 6
       END, id ASC LIMIT 1`
    )
    .get()) as { id: number; model_code: string; drift_mape_threshold_pct: number } | undefined;
  if (!model) throw new Error('No active demand forecast model found.');

  if (obs.values.length < 3) {
    throw new Error(`Insufficient historical observations (${obs.values.length} points) to calibrate forecast without fabrication.`);
  }

  const candidateMethods: ForecastMethodP1[] = ['SMA', 'WMA', 'EMA', 'SEASONAL', 'LINEAR_REGRESSION', 'BASELINE_NAIVE'];
  const comparison = candidateMethods.map((m) => evaluateMethod(obs.values, m)).sort((a, b) => a.wapePct - b.wapePct);
  const chosenMethod: ForecastMethodP1 =
    !input.method || input.method === 'AUTO_SELECT'
      ? (comparison.find((c) => c.method !== 'BASELINE_NAIVE')?.method ?? comparison[0].method)
      : input.method;

  const chosenEval = comparison.find((c) => c.method === chosenMethod) ?? comparison[0];
  const naiveEval = comparison.find((c) => c.method === 'BASELINE_NAIVE')!;
  const steps = horizonStepCount(horizon);
  const runCode = genCode('FCR');
  const runStatus = chosenEval.wapePct > 22 ? 'DRIFT_ALERT' : 'COMPLETED';
  const evalDriftStatus = chosenEval.wapePct > 22 ? 'DRIFT_DETECTED' : chosenEval.wapePct > 14 ? 'WATCH' : 'HEALTHY';
  const explanation = `[CALCULATED FORECAST] ${chosenMethod} (${horizon}) across ${obs.values.length} observations (${obs.sourceNotice}). WAPE=${chosenEval.wapePct}% vs Naive=${naiveEval.wapePct}%, Bias=${chosenEval.biasPct}%. Censored stockouts adjusted=${obs.censoredAdjustedCount}.`;

  const runId = Number(
    db
      .prepare(
        `INSERT INTO forecast_runs (
          run_code, model_id, target_domain, method_type, outlet_id, entity_ref, data_scope,
          horizon_steps, sample_size, status, mae, rmse, mape_pct, r2_score, explanation, executed_by
        ) VALUES (?, ?, 'POS_DEMAND', ?, ?, ?, 'ACTUAL_ONLY', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        runCode,
        model.id,
        chosenMethod,
        outletId,
        horizon,
        steps,
        obs.values.length,
        runStatus,
        chosenEval.mae,
        chosenEval.rmse,
        chosenEval.wapePct,
        Number(Math.max(0, 1 - chosenEval.wapePct / 100).toFixed(3)),
        explanation,
        actorName
      )
      .lastInsertRowid
  );

  const predictions: Array<{ stepIndex: number; targetPeriod: string; pointForecast: number; lowerCi: number; upperCi: number; unit: string }> = [];
  const insRes = db.prepare(`INSERT INTO forecast_results (run_id, step_index, target_period, point_forecast, lower_ci, upper_ci, unit) VALUES (?, ?, ?, ?, ?, ?, 'units')`);
  for (let s = 0; s < steps; s++) {
    const pt = Math.round(predictSeriesPoint(obs.values, chosenMethod, s));
    const band = Math.max(Math.round(pt * 0.08), Math.round(1.96 * chosenEval.rmse * Math.sqrt(1 + s * 0.12)));
    const lower = Math.max(0, pt - band);
    const upper = pt + band;
    const label = `${horizon === 'NEXT_HOUR' ? 'H' : horizon === 'NEXT_SHIFT' ? 'S' : 'T'}+${s + 1}`;
    insRes.run(runId, s + 1, label, pt, lower, upper);
    predictions.push({ stepIndex: s + 1, targetPeriod: label, pointForecast: pt, lowerCi: lower, upperCi: upper, unit: 'units' });
  }

  db.prepare(
    `INSERT INTO model_evaluations (model_id, run_id, evaluation_window, sample_count, mae, rmse, mape_pct, bias_pct, drift_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(model.id, runId, horizon, obs.values.length, chosenEval.mae, chosenEval.rmse, chosenEval.wapePct, chosenEval.biasPct, evalDriftStatus);

  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, 'P1_RUN_DEMAND_FORECAST', 'forecast_runs', ?, ?)`).run(
    actorName,
    actorRole,
    runCode,
    JSON.stringify({ chosenMethod, horizon, wapePct: chosenEval.wapePct })
  );

  return {
    runId,
    runCode,
    horizon,
    chosenMethod,
    censoredAdjustedCount: obs.censoredAdjustedCount,
    sourceNotice: obs.sourceNotice,
    metrics: chosenEval,
    baselineComparison: {
      naiveWapePct: naiveEval.wapePct,
      improvementPts: Number((naiveEval.wapePct - chosenEval.wapePct).toFixed(2)),
      allMethods: comparison,
    },
    historicalSeries: obs.labels.map((l, i) => ({ period: l, value: obs.values[i] })),
    predictions,
    explanation,
  };
}

export function convertForecastToOperationalPlan(
  input: {
    forecast_run_id?: number | null;
    outlet_id: number;
    horizon_code?: HorizonCode;
    target_start_date?: string;
    predicted_demand_units?: number;
  },
  actorName: string,
  actorRole: string
) {
  const outlet = db.prepare(`SELECT id, code, name, mature_daily_tx FROM outlets WHERE id = ?`).get(input.outlet_id) as
    | { id: number; code: string; name: string; mature_daily_tx: number }
    | undefined;
  if (!outlet) throw new Error('Outlet not found.');

  let runId = input.forecast_run_id ?? null;
  let horizon = input.horizon_code || 'NEXT_7D';
  let predictedUnits = Number(input.predicted_demand_units || 0);

  if (runId) {
    const resAgg = db.prepare(`SELECT COALESCE(SUM(point_forecast), 0) as total_pt FROM forecast_results WHERE run_id = ?`).get(runId) as { total_pt: number };
    if (resAgg.total_pt > 0 && predictedUnits <= 0) predictedUnits = Math.round(resAgg.total_pt);
  }
  if (predictedUnits <= 0) {
    const mult = horizon === 'NEXT_DAY' ? 1 : horizon === 'NEXT_SHIFT' ? 0.5 : horizon === 'NEXT_30D' ? 30 : 7;
    predictedUnits = Math.max(50, Math.round((outlet.mature_daily_tx || 180) * mult));
  }

  // Explode active products mix -> production units & ingredients & packaging
  const products = db
    .prepare(`SELECT id, sku, name, product_mix_pct, packaging_cost_idr, finished_goods_stock FROM products WHERE active = 1 AND is_combo = 0 ORDER BY product_mix_pct DESC`)
    .all() as Array<{ id: number; sku: string; name: string; product_mix_pct: number; packaging_cost_idr: number; finished_goods_stock: number }>;

  const totalMix = Math.max(1, products.reduce((s, p) => s + Number(p.product_mix_pct || 10), 0));
  const productionPlan = products.slice(0, 5).map((p) => {
    const shareUnits = Math.max(1, Math.round((predictedUnits * Number(p.product_mix_pct || 10)) / totalMix));
    const netProdQty = Math.max(0, shareUnits - Number(p.finished_goods_stock || 0));
    return {
      product_id: p.id,
      sku: p.sku,
      product_name: p.name,
      forecast_demand_qty: shareUnits,
      available_fg_qty: Number(p.finished_goods_stock || 0),
      recommended_prod_qty: netProdQty,
    };
  });

  // Aggregate ingredient gross requirements via BOM + calculate net replenishment accounting for usable stock, open POs, transfers, safety stock
  const ingNeed = new Map<number, number>();
  for (const pp of productionPlan) {
    const bom = db.prepare(`SELECT ingredient_id, qty_per_unit, yield_pct FROM recipes WHERE product_id = ? AND effective_to IS NULL`).all(pp.product_id) as Array<{
      ingredient_id: number;
      qty_per_unit: number;
      yield_pct: number;
    }>;
    for (const b of bom) {
      const grossQty = (pp.recommended_prod_qty * b.qty_per_unit) / Math.max(0.5, (b.yield_pct || 95) / 100);
      ingNeed.set(b.ingredient_id, (ingNeed.get(b.ingredient_id) ?? 0) + grossQty);
    }
  }

  const wh = db.prepare(`SELECT id FROM warehouses WHERE outlet_id = ? LIMIT 1`).get(outlet.id) as { id: number } | undefined;
  const replenishmentPlan: Array<{
    ingredient_id: number;
    code: string;
    name: string;
    unit: string;
    gross_required_qty: number;
    usable_stock_qty: number;
    open_po_qty: number;
    safety_stock_qty: number;
    net_order_qty: number;
    est_cost_idr: number;
  }> = [];

  let totalReplCost = 0;
  for (const [ingId, gross] of ingNeed.entries()) {
    const ing = db.prepare(`SELECT id, code, name, unit, unit_cost_idr, current_stock, safety_stock FROM ingredients WHERE id = ?`).get(ingId) as
      | { id: number; code: string; name: string; unit: string; unit_cost_idr: number; current_stock: number; safety_stock: number }
      | undefined;
    if (!ing) continue;

    // Account for reserved/expiring batches cleanly
    const batchStats = wh
      ? (db
          .prepare(
            `SELECT COALESCE(SUM(CASE WHEN batch_status IN ('ACTIVE','EXPIRING_SOON') THEN MAX(0, qty_available - COALESCE(reserved_qty, 0)) ELSE 0 END), 0) as usable
             FROM inventory_batches WHERE ingredient_id = ? AND warehouse_id = ?`
          )
          .get(ing.id, wh.id) as { usable: number })
      : { usable: ing.current_stock };

    const openPo = db
      .prepare(
        `SELECT COALESCE(SUM(MAX(0, poi.ordered_qty - poi.received_accepted_qty)), 0) as open_qty
         FROM purchase_order_items poi JOIN purchase_orders po ON poi.po_id = po.id
         WHERE poi.ingredient_id = ? AND po.status IN ('APPROVED','SENT_TO_SUPPLIER','PARTIALLY_RECEIVED')`
      )
      .get(ing.id) as { open_qty: number };

    const usable = Number(batchStats.usable || ing.current_stock || 0);
    const netOrder = Math.max(0, Number((gross + Number(ing.safety_stock || 0) - usable - Number(openPo.open_qty || 0)).toFixed(2)));
    const estCost = Math.round(netOrder * Number(ing.unit_cost_idr || 0));
    totalReplCost += estCost;

    replenishmentPlan.push({
      ingredient_id: ing.id,
      code: ing.code,
      name: ing.name,
      unit: ing.unit,
      gross_required_qty: Number(gross.toFixed(2)),
      usable_stock_qty: Number(usable.toFixed(2)),
      open_po_qty: Number((openPo.open_qty || 0).toFixed(2)),
      safety_stock_qty: Number(ing.safety_stock || 0),
      net_order_qty: netOrder,
      est_cost_idr: estCost,
    });
  }

  const totalProdQty = productionPlan.reduce((s, p) => s + p.recommended_prod_qty, 0);
  const recommendedLaborHours = Number((predictedUnits * 0.085).toFixed(1));
  const packagingNeedsUnits = predictedUnits;
  const targetStart = input.target_start_date || new Date().toISOString().slice(0, 10);
  const opsCode = genCode('FOP');

  const payload = {
    productionPlan,
    replenishmentPlan,
    packagingNeedsUnits,
    recommendedLaborHours,
  };

  const res = db
    .prepare(
      `INSERT INTO p1_forecast_operational_plans (
        ops_plan_code, forecast_run_id, outlet_id, horizon_code, target_start_date,
        predicted_demand_units, recommended_prod_qty, recommended_labor_hours, net_replenishment_cost_idr,
        conversion_payload_json, original_recommendation_json, decision_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL')`
    )
    .run(
      opsCode,
      runId,
      outlet.id,
      horizon,
      targetStart,
      predictedUnits,
      totalProdQty,
      recommendedLaborHours,
      totalReplCost,
      JSON.stringify(payload),
      JSON.stringify({ predictedUnits, totalProdQty, recommendedLaborHours, totalReplCost })
    );

  emitPlatformEvent({
    eventType: 'P1_FORECAST_OPS_PLAN_READY',
    sourceHub: 'HUB_P1',
    sourceModule: 'p1_forecasting',
    entityType: 'p1_forecast_operational_plans',
    entityId: opsCode,
    outletId: outlet.id,
    actorName,
    actorRole,
    title: `Forecast Ops Plan Pending Approval (${opsCode})`,
    message: `${outlet.name}: ${predictedUnits} forecast units -> ${totalProdQty} prod units, ${recommendedLaborHours} LH, net PO IDR ${totalReplCost.toLocaleString()}.`,
    severity: 'INFO',
    targetRole: 'OPERATIONS_MANAGER',
  });

  return db.prepare(`SELECT * FROM p1_forecast_operational_plans WHERE id = ?`).get(res.lastInsertRowid);
}

export function decideForecastOperationalPlan(
  planId: number,
  params: {
    decision: 'ACCEPT' | 'MODIFY' | 'REJECT' | 'SCHEDULE';
    modified_prod_qty?: number;
    modified_labor_hours?: number;
    notes?: string;
    create_production_plan?: boolean;
  },
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM p1_forecast_operational_plans WHERE id = ?`).get(planId) as
    | {
        id: number;
        ops_plan_code: string;
        outlet_id: number;
        horizon_code: string;
        target_start_date: string;
        recommended_prod_qty: number;
        recommended_labor_hours: number;
        conversion_payload_json: string;
        original_recommendation_json: string;
      }
    | undefined;
  if (!row) throw new Error('Forecast operational plan not found.');

  const finalProdQty = params.decision === 'REJECT' ? 0 : Math.max(0, Number(params.modified_prod_qty ?? row.recommended_prod_qty));
  const finalLaborHrs = params.decision === 'REJECT' ? 0 : Math.max(0, Number(params.modified_labor_hours ?? row.recommended_labor_hours));
  const managerDecision = {
    decision: params.decision,
    finalProdQty,
    finalLaborHrs,
    notes: params.notes || '',
  };

  let linkedProdPlanId: number | null = null;
  if (['ACCEPT', 'MODIFY', 'SCHEDULE'].includes(params.decision) && params.create_production_plan) {
    const parsed = JSON.parse(row.conversion_payload_json || '{}') as {
      productionPlan?: Array<{ product_id: number; forecast_demand_qty: number; available_fg_qty: number }>;
    };
    const scale = row.recommended_prod_qty > 0 ? finalProdQty / row.recommended_prod_qty : 1;
    const gen = generateProductionPlan(
      {
        outlet_id: row.outlet_id,
        plan_date: row.target_start_date,
        demand_horizon: row.horizon_code,
        items: (parsed.productionPlan ?? []).map((it) => ({
          product_id: it.product_id,
          forecast_demand_qty: Math.max(1, Math.round(it.forecast_demand_qty * scale)),
          available_fg_qty: it.available_fg_qty,
        })),
        notes: `Generated from AI Demand Ops Plan ${row.ops_plan_code} (${params.decision} by ${actorName})`,
      },
      actorName,
      actorRole
    );
    linkedProdPlanId = (gen.plan as { id: number }).id;
  }

  db.prepare(
    `UPDATE p1_forecast_operational_plans
     SET decision_status = ?, manager_decision_json = ?, decided_by = ?, decided_role = ?, decision_notes = ?,
         linked_production_plan_id = COALESCE(?, linked_production_plan_id), decided_at = datetime('now')
     WHERE id = ?`
  ).run(params.decision, JSON.stringify(managerDecision), actorName, actorRole, params.notes || '', linkedProdPlanId, row.id);

  return db.prepare(`SELECT * FROM p1_forecast_operational_plans WHERE id = ?`).get(row.id);
}
