import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';
import {
  computeCommandCenterKpis,
  getFilterOptions,
  getKpiCatalog,
  type P1FilterInput,
  upsertKpiDefinition,
} from './kpiEngine.ts';
import { isRoleAuthorizedByList } from '../../core/security/rbac.ts';

export const P1_ALERT_CATEGORIES = [
  'HIGH_WASTE',
  'NEGATIVE_FOOD_COST_VARIANCE',
  'LOW_YIELD',
  'PRODUCTION_CAPACITY_BOTTLENECK',
  'UNDERSTAFFED_HIGH_DEMAND',
  'OVERSTAFFED_LOW_DEMAND',
  'BUDGET_OVERRUN',
  'UNUSUAL_EXPENSE_SPIKE',
  'STOCKOUT_RISK',
  'EXPIRING_INVENTORY',
  'OUTLET_BENCHMARK_UNDERPERFORMANCE',
  'HIGH_FORECAST_ERROR',
  'UNUSUAL_SALES_SPIKE_OR_DROP',
] as const;

export type AlertStatus = 'NEW' | 'ACKNOWLEDGED' | 'INVESTIGATING' | 'ACTION_REQUIRED' | 'RESOLVED' | 'VERIFIED';

const VALID_ALERT_TRANSITIONS: Record<AlertStatus, AlertStatus[]> = {
  NEW: ['ACKNOWLEDGED', 'INVESTIGATING', 'ACTION_REQUIRED', 'RESOLVED'],
  ACKNOWLEDGED: ['INVESTIGATING', 'ACTION_REQUIRED', 'RESOLVED'],
  INVESTIGATING: ['ACTION_REQUIRED', 'RESOLVED'],
  ACTION_REQUIRED: ['INVESTIGATING', 'RESOLVED'],
  RESOLVED: ['VERIFIED', 'INVESTIGATING'],
  VERIFIED: [],
};

function genCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function scanOperationalAlerts(actorName = 'Alert Scanner', actorRole = 'OPERATIONS_MANAGER') {
  const inserted: string[] = [];
  const outlets = db.prepare(`SELECT id, code, name FROM outlets ORDER BY id ASC`).all() as Array<{
    id: number;
    code: string;
    name: string;
  }>;
  const o1 = outlets[0];

  const upsertAlert = (a: {
    alert_code: string;
    category: (typeof P1_ALERT_CATEGORIES)[number];
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    domain: string;
    outlet_id: number | null;
    entity_type: string;
    entity_id: string;
    title: string;
    description: string;
    metric_name: string;
    observed_value: number;
    threshold_value: number;
    unit: string;
    assigned_role: string;
    recommended_action: string;
  }) => {
    const existing = db.prepare(`SELECT id, status FROM p1_operational_alerts WHERE alert_code = ?`).get(a.alert_code) as
      | { id: number; status: string }
      | undefined;
    if (existing) {
      db.prepare(`
        UPDATE p1_operational_alerts
        SET observed_value = ?, threshold_value = ?, description = ?, updated_at = datetime('now')
        WHERE id = ? AND status NOT IN ('RESOLVED', 'VERIFIED')
      `).run(a.observed_value, a.threshold_value, a.description, existing.id);
      return;
    }
    const dueAt = new Date(Date.now() + (a.severity === 'CRITICAL' ? 4 : 24) * 3600000).toISOString();
    const res = db.prepare(`
      INSERT INTO p1_operational_alerts (
        alert_code, category, severity, domain, outlet_id, entity_type, entity_id,
        title, description, metric_name, observed_value, threshold_value, unit,
        status, assigned_role, recommended_action, due_at, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?, ?)
    `).run(
      a.alert_code,
      a.category,
      a.severity,
      a.domain,
      a.outlet_id,
      a.entity_type,
      a.entity_id,
      a.title,
      a.description,
      a.metric_name,
      a.observed_value,
      a.threshold_value,
      a.unit,
      a.assigned_role,
      a.recommended_action,
      dueAt,
      actorName
    );
    db.prepare(`INSERT INTO p1_alert_history (alert_id, from_status, to_status, actor_name, actor_role, notes) VALUES (?, 'NONE', 'NEW', ?, ?, 'Automated P1 alert scan')`).run(
      res.lastInsertRowid,
      actorName,
      actorRole
    );
    inserted.push(a.alert_code);
  };

  // 1. STOCKOUT_RISK & Kitchen Outage
  const lowIngs = db
    .prepare(`SELECT id, code, name, unit, current_stock, reorder_point, kitchen_outage FROM ingredients WHERE current_stock <= reorder_point OR kitchen_outage = 1 LIMIT 6`)
    .all() as Array<{ id: number; code: string; name: string; unit: string; current_stock: number; reorder_point: number; kitchen_outage: number }>;
  for (const ing of lowIngs) {
    upsertAlert({
      alert_code: `ALT-STK-${ing.code}`,
      category: 'STOCKOUT_RISK',
      severity: ing.kitchen_outage === 1 || ing.current_stock <= 0 ? 'CRITICAL' : 'HIGH',
      domain: 'INVENTORY_WASTE',
      outlet_id: o1?.id ?? null,
      entity_type: 'ingredients',
      entity_id: ing.code,
      title: `Stockout Risk: ${ing.name} (${ing.current_stock} ${ing.unit})`,
      description: `${ing.name} on-hand stock (${ing.current_stock} ${ing.unit}) is at or below reorder threshold (${ing.reorder_point} ${ing.unit}).`,
      metric_name: 'On-Hand Stock',
      observed_value: ing.current_stock,
      threshold_value: ing.reorder_point,
      unit: ing.unit,
      assigned_role: 'INVENTORY_MANAGER',
      recommended_action: 'Generate Purchase Requisition or execute inter-warehouse stock transfer immediately.',
    });
  }

  // 2. EXPIRING_INVENTORY
  const expBatches = db
    .prepare(
      `SELECT ib.id, ib.batch_number, ib.qty_available, ib.expiration_date, i.name as ingredient_name, w.outlet_id
       FROM inventory_batches ib
       JOIN ingredients i ON ib.ingredient_id = i.id
       JOIN warehouses w ON ib.warehouse_id = w.id
       WHERE ib.batch_status IN ('EXPIRING_SOON', 'EXPIRED') AND ib.qty_available > 0 LIMIT 5`
    )
    .all() as Array<{ id: number; batch_number: string; qty_available: number; expiration_date: string; ingredient_name: string; outlet_id: number | null }>;
  for (const b of expBatches) {
    upsertAlert({
      alert_code: `ALT-EXP-${b.batch_number}`,
      category: 'EXPIRING_INVENTORY',
      severity: 'HIGH',
      domain: 'INVENTORY_WASTE',
      outlet_id: b.outlet_id ?? o1?.id ?? null,
      entity_type: 'inventory_batches',
      entity_id: b.batch_number,
      title: `Expiring FEFO Batch: ${b.ingredient_name} (${b.batch_number})`,
      description: `Batch ${b.batch_number} (${b.qty_available} units) expires on ${b.expiration_date}. Prioritize FEFO consumption or quarantine.`,
      metric_name: 'Remaining Qty',
      observed_value: b.qty_available,
      threshold_value: 0,
      unit: 'units',
      assigned_role: 'WAREHOUSE_STAFF',
      recommended_action: 'Run FEFO promotion batch or log quarantine/waste inspection before spoilage.',
    });
  }

  // 3. LOW_YIELD from p1_yield_measurements
  const lowYields = db
    .prepare(`SELECT * FROM p1_yield_measurements WHERE actual_yield_pct < standard_yield_pct - 2.0 ORDER BY id DESC LIMIT 4`)
    .all() as Array<{ id: number; measurement_code: string; outlet_id: number; stage: string; standard_yield_pct: number; actual_yield_pct: number; variance_cost_idr: number }>;
  for (const y of lowYields) {
    upsertAlert({
      alert_code: `ALT-YLD-${y.measurement_code}`,
      category: 'LOW_YIELD',
      severity: y.actual_yield_pct < y.standard_yield_pct - 5 ? 'CRITICAL' : 'HIGH',
      domain: 'PRODUCTION',
      outlet_id: y.outlet_id,
      entity_type: 'p1_yield_measurements',
      entity_id: y.measurement_code,
      title: `Low Yield Variance at ${y.stage} (${y.actual_yield_pct}%)`,
      description: `Stage ${y.stage} measured ${y.actual_yield_pct}% vs recipe standard ${y.standard_yield_pct}% (IDR ${Math.round(y.variance_cost_idr).toLocaleString()} loss).`,
      metric_name: 'Actual Yield %',
      observed_value: y.actual_yield_pct,
      threshold_value: y.standard_yield_pct,
      unit: '%',
      assigned_role: 'PRODUCTION_SUPERVISOR',
      recommended_action: 'Audit prep portioning calibration, fryer oil temperature, and raw ingredient trim quality.',
    });
  }

  // 4. HIGH_WASTE
  const kpiSnap = computeCommandCenterKpis({ datePreset: 'THIS_MONTH' });
  if (kpiSnap.domains.inventoryWaste.wastePctOfFood > 2.5 || kpiSnap.domains.inventoryWaste.approvedWasteCostIdr > 50000) {
    upsertAlert({
      alert_code: `ALT-WST-MONTH-${new Date().toISOString().slice(0, 7)}`,
      category: 'HIGH_WASTE',
      severity: kpiSnap.domains.inventoryWaste.wastePctOfFood > 4 ? 'CRITICAL' : 'HIGH',
      domain: 'INVENTORY_WASTE',
      outlet_id: o1?.id ?? null,
      entity_type: 'waste_records',
      entity_id: new Date().toISOString().slice(0, 7),
      title: `Elevated Food Waste Exposure (IDR ${kpiSnap.domains.inventoryWaste.approvedWasteCostIdr.toLocaleString()})`,
      description: `Approved food waste reached ${kpiSnap.domains.inventoryWaste.wastePctOfFood}% of consumption with IDR ${kpiSnap.domains.inventoryWaste.pendingWasteCostIdr.toLocaleString()} pending review.`,
      metric_name: 'Waste %',
      observed_value: kpiSnap.domains.inventoryWaste.wastePctOfFood,
      threshold_value: 2.0,
      unit: '%',
      assigned_role: 'OUTLET_MANAGER',
      recommended_action: 'Review evening pre-batch quantities and enforce FEFO cooler rotation.',
    });
  }

  // 5. NEGATIVE_FOOD_COST_VARIANCE (unusual favorable variance signal)
  if (kpiSnap.domains.costFinancial.foodCostVarianceIdr < -50000) {
    upsertAlert({
      alert_code: `ALT-FCV-NEG-${new Date().toISOString().slice(0, 7)}`,
      category: 'NEGATIVE_FOOD_COST_VARIANCE',
      severity: 'HIGH',
      domain: 'COST_FINANCIAL',
      outlet_id: o1?.id ?? null,
      entity_type: 'p1_food_cost_snapshots',
      entity_id: new Date().toISOString().slice(0, 7),
      title: 'Negative Food Cost Variance Requires Audit',
      description: `Actual COGS is IDR ${Math.abs(kpiSnap.domains.costFinancial.foodCostVarianceIdr).toLocaleString()} below theoretical BOM—check for unrecorded purchases, under-portioning, or miscounted closing stock.`,
      metric_name: 'Food Cost Variance',
      observed_value: kpiSnap.domains.costFinancial.foodCostVarianceIdr,
      threshold_value: 0,
      unit: 'IDR',
      assigned_role: 'COST_CONTROLLER',
      recommended_action: 'Perform blind stock count verification and check pending GRN/POS BOM deduction sync.',
    });
  }

  // 6. UNDERSTAFFED_HIGH_DEMAND
  const staffGaps = db
    .prepare(`SELECT * FROM p1_staffing_recommendations WHERE variance_headcount > 0 AND decision_status = 'PENDING_REVIEW' LIMIT 3`)
    .all() as Array<{ rec_code: string; outlet_id: number; shift_type: string; station_code: string; recommended_headcount: number; scheduled_headcount: number }>;
  for (const s of staffGaps) {
    upsertAlert({
      alert_code: `ALT-STF-${s.rec_code}`,
      category: 'UNDERSTAFFED_HIGH_DEMAND',
      severity: 'HIGH',
      domain: 'WORKFORCE',
      outlet_id: s.outlet_id,
      entity_type: 'p1_staffing_recommendations',
      entity_id: s.rec_code,
      title: `Understaffed Shift Risk: ${s.station_code} (${s.shift_type})`,
      description: `Station ${s.station_code} requires ${s.recommended_headcount} certified crew vs ${s.scheduled_headcount} currently scheduled.`,
      metric_name: 'Headcount Gap',
      observed_value: s.scheduled_headcount,
      threshold_value: s.recommended_headcount,
      unit: 'crew',
      assigned_role: 'WORKFORCE_PLANNER',
      recommended_action: 'Approve staffing recommendation or allocate cross-trained floating crew.',
    });
  }

  // 7. PRODUCTION_CAPACITY_BOTTLENECK
  const bottleneckSched = db
    .prepare(`SELECT * FROM p1_production_schedules WHERE utilization_pct >= 85 ORDER BY utilization_pct DESC LIMIT 3`)
    .all() as Array<{ schedule_code: string; outlet_id: number; station_code: string; hour_slot: string; utilization_pct: number }>;
  for (const bs of bottleneckSched) {
    upsertAlert({
      alert_code: `ALT-CAP-${bs.schedule_code}`,
      category: 'PRODUCTION_CAPACITY_BOTTLENECK',
      severity: bs.utilization_pct >= 98 ? 'CRITICAL' : 'HIGH',
      domain: 'PRODUCTION',
      outlet_id: bs.outlet_id,
      entity_type: 'p1_production_schedules',
      entity_id: bs.schedule_code,
      title: `Station Capacity Warning: ${bs.station_code} at ${bs.utilization_pct}% (${bs.hour_slot})`,
      description: `Scheduled prep volume at ${bs.station_code} reaches ${bs.utilization_pct}% capacity before peak demand.`,
      metric_name: 'Station Utilization %',
      observed_value: bs.utilization_pct,
      threshold_value: 85,
      unit: '%',
      assigned_role: 'KITCHEN_SUPERVISOR',
      recommended_action: 'Pre-batch 25% of load into prior off-peak hour slot or assign auxiliary fryer/prep crew.',
    });
  }

  // 8. BUDGET_OVERRUN & UNUSUAL_EXPENSE_SPIKE
  if (kpiSnap.domains.costFinancial.budgetUtilizationPct >= 85) {
    upsertAlert({
      alert_code: `ALT-BUD-${new Date().toISOString().slice(0, 7)}`,
      category: 'BUDGET_OVERRUN',
      severity: kpiSnap.domains.costFinancial.budgetUtilizationPct > 100 ? 'CRITICAL' : 'HIGH',
      domain: 'COST_FINANCIAL',
      outlet_id: o1?.id ?? null,
      entity_type: 'financial_budgets',
      entity_id: new Date().toISOString().slice(0, 7),
      title: `Budget Threshold Alert (${kpiSnap.domains.costFinancial.budgetUtilizationPct}% Utilized)`,
      description: `Committed + posted opex reached ${kpiSnap.domains.costFinancial.budgetUtilizationPct}% of approved budget.`,
      metric_name: 'Budget Utilization %',
      observed_value: kpiSnap.domains.costFinancial.budgetUtilizationPct,
      threshold_value: 90,
      unit: '%',
      assigned_role: 'FINANCE_MANAGER',
      recommended_action: 'Review pending expense approvals and require CFO override for non-essential discretionary spend.',
    });
  }

  // 9. HIGH_FORECAST_ERROR
  if (kpiSnap.domains.forecasting.wapeOrMapePct > 15) {
    upsertAlert({
      alert_code: `ALT-FCT-${kpiSnap.domains.forecasting.latestRunCode}`,
      category: 'HIGH_FORECAST_ERROR',
      severity: 'MEDIUM',
      domain: 'FORECASTING',
      outlet_id: null,
      entity_type: 'forecast_runs',
      entity_id: kpiSnap.domains.forecasting.latestRunCode,
      title: `Forecast Model Error Drift (${kpiSnap.domains.forecasting.wapeOrMapePct}% Error)`,
      description: `Forecast run ${kpiSnap.domains.forecasting.latestRunCode} exceeded 15% error threshold.`,
      metric_name: 'Forecast Error %',
      observed_value: kpiSnap.domains.forecasting.wapeOrMapePct,
      threshold_value: 15,
      unit: '%',
      assigned_role: 'BUSINESS_ANALYST',
      recommended_action: 'Re-run method comparison (SMA/WMA/EMA/Seasonal/Regression) with stockout censoring correction.',
    });
  }

  if (inserted.length > 0) {
    emitPlatformEvent({
      eventType: 'P1_ALERTS_SCANNED',
      sourceHub: 'HUB_P1',
      sourceModule: 'p1_command',
      entityType: 'p1_operational_alerts',
      entityId: inserted[0],
      actorName,
      actorRole,
      title: `${inserted.length} New Operational Alert(s) Detected`,
      message: `Operational Command Center scanner flagged ${inserted.join(', ')}.`,
      severity: 'HIGH',
      targetRole: 'OPERATIONS_MANAGER',
    });
  }

  return {
    scannedAt: new Date().toISOString(),
    newlyCreatedCount: inserted.length,
    newlyCreatedCodes: inserted,
    totalActiveAlerts: (db.prepare(`SELECT COUNT(*) as c FROM p1_operational_alerts WHERE status NOT IN ('RESOLVED','VERIFIED')`).get() as { c: number }).c,
  };
}

export function listOperationalAlerts(params: { status?: string; category?: string; severity?: string; outletId?: number | null } = {}) {
  const cond: string[] = ['1=1'];
  const vals: unknown[] = [];
  if (params.status && params.status !== 'ALL') { cond.push('a.status = ?'); vals.push(params.status); }
  if (params.category && params.category !== 'ALL') { cond.push('a.category = ?'); vals.push(params.category); }
  if (params.severity && params.severity !== 'ALL') { cond.push('a.severity = ?'); vals.push(params.severity); }
  if (params.outletId) { cond.push('(a.outlet_id = ? OR a.outlet_id IS NULL)'); vals.push(params.outletId); }

  const alerts = db
    .prepare(
      `SELECT a.*, o.code as outlet_code, o.name as outlet_name
       FROM p1_operational_alerts a
       LEFT JOIN outlets o ON a.outlet_id = o.id
       WHERE ${cond.join(' AND ')}
       ORDER BY CASE a.status WHEN 'NEW' THEN 0 WHEN 'ACTION_REQUIRED' THEN 1 WHEN 'INVESTIGATING' THEN 2 WHEN 'ACKNOWLEDGED' THEN 3 WHEN 'RESOLVED' THEN 4 ELSE 5 END,
                CASE a.severity WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
                a.id DESC`
    )
    .all(...vals);
  return alerts;
}

export function transitionOperationalAlert(
  alertId: number,
  nextStatus: AlertStatus,
  notes: string,
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM p1_operational_alerts WHERE id = ?`).get(alertId) as
    | { id: number; alert_code: string; status: AlertStatus; outlet_id: number | null; created_by: string }
    | undefined;
  if (!row) throw new Error('Operational alert not found.');

  const allowedNext = VALID_ALERT_TRANSITIONS[row.status] ?? [];
  if (!allowedNext.includes(nextStatus)) {
    throw new Error(`Invalid alert transition ${row.status} -> ${nextStatus}. Allowed: ${allowedNext.join(', ') || 'NONE'}`);
  }
  if (nextStatus === 'VERIFIED' && !isRoleAuthorizedByList(actorRole, ['OWNER', 'SUPER_ADMIN', 'MANAGEMENT', 'OPERATIONS_DIRECTOR', 'OPERATIONS_MANAGER', 'OUTLET_MANAGER', 'AUDITOR'])) {
    throw new Error(`Role '${actorRole}' is not authorized to verify resolved operational alerts.`);
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE p1_operational_alerts
      SET status = ?,
          assigned_to = CASE WHEN ? IN ('ACKNOWLEDGED','INVESTIGATING') AND assigned_to = '' THEN ? ELSE assigned_to END,
          acknowledged_at = CASE WHEN ? = 'ACKNOWLEDGED' THEN datetime('now') ELSE acknowledged_at END,
          resolved_at = CASE WHEN ? = 'RESOLVED' THEN datetime('now') ELSE resolved_at END,
          verified_at = CASE WHEN ? = 'VERIFIED' THEN datetime('now') ELSE verified_at END,
          resolution_notes = CASE WHEN ? = 'RESOLVED' THEN ? ELSE resolution_notes END,
          verification_notes = CASE WHEN ? = 'VERIFIED' THEN ? ELSE verification_notes END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, nextStatus, actorName, nextStatus, nextStatus, nextStatus, nextStatus, notes || '', nextStatus, notes || '', row.id);

    db.prepare(`INSERT INTO p1_alert_history (alert_id, from_status, to_status, actor_name, actor_role, notes) VALUES (?, ?, ?, ?, ?, ?)`).run(
      row.id,
      row.status,
      nextStatus,
      actorName,
      actorRole,
      notes || ''
    );
  })();

  emitPlatformEvent({
    eventType: 'P1_ALERT_TRANSITIONED',
    sourceHub: 'HUB_P1',
    sourceModule: 'p1_command',
    entityType: 'p1_operational_alerts',
    entityId: row.alert_code,
    outletId: row.outlet_id,
    actorName,
    actorRole,
    title: `Alert ${row.alert_code} -> ${nextStatus}`,
    message: notes || `Transitioned from ${row.status} to ${nextStatus}.`,
    severity: nextStatus === 'VERIFIED' ? 'INFO' : 'MEDIUM',
    targetRole: 'ALL',
  });

  return db.prepare(`SELECT * FROM p1_operational_alerts WHERE id = ?`).get(row.id);
}

export function listManagementActions(outletId?: number | null) {
  return db
    .prepare(
      `SELECT ma.*, o.code as outlet_code, o.name as outlet_name, pa.alert_code, pa.title as alert_title
       FROM p1_management_actions ma
       LEFT JOIN outlets o ON ma.outlet_id = o.id
       LEFT JOIN p1_operational_alerts pa ON ma.alert_id = pa.id
       ${outletId ? 'WHERE ma.outlet_id = ?' : ''}
       ORDER BY CASE ma.status WHEN 'OPEN' THEN 0 WHEN 'IN_PROGRESS' THEN 1 WHEN 'COMPLETED' THEN 2 ELSE 3 END, ma.due_date ASC, ma.id DESC`
    )
    .all(...(outletId ? [outletId] : []));
}

export function createManagementAction(
  input: {
    alert_id?: number | null;
    domain: string;
    outlet_id?: number | null;
    title: string;
    action_type?: string;
    owner_name: string;
    owner_role?: string;
    priority?: string;
    due_date: string;
    kpi_code?: string;
    baseline_metric_value?: number | null;
    target_metric_value?: number | null;
  },
  actorName: string,
  actorRole: string
) {
  if (!input.title?.trim() || !input.owner_name?.trim() || !input.due_date?.trim()) {
    throw new Error('Action title, owner_name, and due_date are required.');
  }
  const code = genCode('ACT');
  const res = db
    .prepare(
      `INSERT INTO p1_management_actions (
        action_code, alert_id, domain, outlet_id, title, action_type, owner_name, owner_role, priority, status,
        due_date, kpi_code, baseline_metric_value, target_metric_value, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      input.alert_id ?? null,
      input.domain || 'BUSINESS_OPERATIONS',
      input.outlet_id ?? null,
      input.title.trim(),
      input.action_type || 'CORRECTIVE',
      input.owner_name.trim(),
      input.owner_role || 'OUTLET_MANAGER',
      input.priority || 'HIGH',
      input.due_date,
      input.kpi_code || '',
      input.baseline_metric_value ?? null,
      input.target_metric_value ?? null,
      actorName
    );
  if (input.alert_id) {
    const alert = db.prepare(`SELECT status FROM p1_operational_alerts WHERE id = ?`).get(input.alert_id) as { status: AlertStatus } | undefined;
    if (alert && ['NEW', 'ACKNOWLEDGED', 'INVESTIGATING'].includes(alert.status)) {
      transitionOperationalAlert(input.alert_id, 'ACTION_REQUIRED', `Assigned management action ${code}: ${input.title.trim()}`, actorName, actorRole);
    }
  }
  return db.prepare(`SELECT * FROM p1_management_actions WHERE id = ?`).get(res.lastInsertRowid);
}

export function updateManagementAction(
  actionId: number,
  patch: { status?: 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'VERIFIED'; after_metric_value?: number; outcome_summary?: string },
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM p1_management_actions WHERE id = ?`).get(actionId) as
    | { id: number; action_code: string; alert_id: number | null; status: string }
    | undefined;
  if (!row) throw new Error('Management action not found.');

  db.prepare(`
    UPDATE p1_management_actions
    SET status = COALESCE(?, status),
        after_metric_value = COALESCE(?, after_metric_value),
        outcome_summary = COALESCE(?, outcome_summary),
        verified_by = CASE WHEN ? = 'VERIFIED' THEN ? ELSE verified_by END,
        verified_at = CASE WHEN ? = 'VERIFIED' THEN datetime('now') ELSE verified_at END,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    patch.status ?? null,
    patch.after_metric_value ?? null,
    patch.outcome_summary ?? null,
    patch.status ?? null,
    actorName,
    patch.status ?? null,
    row.id
  );

  if (patch.status === 'VERIFIED' && row.alert_id) {
    const alert = db.prepare(`SELECT status FROM p1_operational_alerts WHERE id = ?`).get(row.alert_id) as { status: AlertStatus } | undefined;
    if (alert && alert.status === 'ACTION_REQUIRED') {
      transitionOperationalAlert(row.alert_id, 'RESOLVED', `Action ${row.action_code} completed: ${patch.outcome_summary || 'KPI verified'}`, actorName, actorRole);
      transitionOperationalAlert(row.alert_id, 'VERIFIED', `Post-action KPI outcome verified by ${actorName}`, actorName, actorRole);
    } else if (alert && alert.status === 'RESOLVED') {
      transitionOperationalAlert(row.alert_id, 'VERIFIED', `Post-action KPI outcome verified by ${actorName}`, actorName, actorRole);
    }
  }
  return db.prepare(`SELECT * FROM p1_management_actions WHERE id = ?`).get(row.id);
}

export function decideP1AiRecommendation(
  recId: number,
  decision: 'APPROVED' | 'REJECTED' | 'EVALUATE_OUTCOME',
  notes: string,
  measuredImpactIdr: number | null,
  actorName: string,
  actorRole: string
) {
  const rec = db.prepare(`SELECT * FROM p1_ai_recommendations WHERE id = ?`).get(recId) as
    | { id: number; rec_code: string; status: string }
    | undefined;
  if (!rec) throw new Error('AI recommendation not found.');
  if (decision === 'EVALUATE_OUTCOME') {
    db.prepare(`UPDATE p1_ai_recommendations SET measured_impact_idr = ?, outcome_status = 'VERIFIED', decision_notes = COALESCE(NULLIF(?, ''), decision_notes) WHERE id = ?`).run(
      measuredImpactIdr ?? 0,
      notes,
      rec.id
    );
  } else {
    db.prepare(`UPDATE p1_ai_recommendations SET status = ?, decided_by = ?, decided_role = ?, decision_notes = ?, decided_at = datetime('now') WHERE id = ?`).run(
      decision,
      actorName,
      actorRole,
      notes || `${decision} by ${actorName}`,
      rec.id
    );
  }
  return db.prepare(`SELECT * FROM p1_ai_recommendations WHERE id = ?`).get(rec.id);
}

export function getCommandCenterOverview(filters: P1FilterInput = {}) {
  // Ensure baseline alert scan stays fresh if zero alerts exist yet
  const alertCnt = (db.prepare(`SELECT COUNT(*) as c FROM p1_operational_alerts`).get() as { c: number }).c;
  if (alertCnt === 0) {
    scanOperationalAlerts('System Scanner', 'SUPER_ADMIN');
  }

  const kpis = computeCommandCenterKpis(filters);
  const alerts = listOperationalAlerts({ outletId: filters.outletId ?? null });
  const actions = listManagementActions(filters.outletId ?? null);
  const filterOptions = getFilterOptions();
  const kpiCatalog = getKpiCatalog();
  const aiRecommendations = db
    .prepare(
      `SELECT r.*, o.name as outlet_name
       FROM p1_ai_recommendations r
       LEFT JOIN outlets o ON r.outlet_id = o.id
       ORDER BY CASE r.status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, r.id DESC`
    )
    .all();

  const today = new Date().toISOString().slice(0, 10);
  const overdueActionsCount = (actions as Array<{ status: string; due_date: string }>).filter(
    (a) => !['COMPLETED', 'VERIFIED'].includes(a.status) && a.due_date < today
  ).length;

  return {
    ...kpis,
    kpiCatalog,
    filterOptions,
    alertsSummary: {
      total: alerts.length,
      critical: (alerts as Array<{ severity: string; status: string }>).filter((a) => a.severity === 'CRITICAL' && !['RESOLVED', 'VERIFIED'].includes(a.status)).length,
      open: (alerts as Array<{ status: string }>).filter((a) => !['RESOLVED', 'VERIFIED'].includes(a.status)).length,
      verified: (alerts as Array<{ status: string }>).filter((a) => a.status === 'VERIFIED').length,
      categories: P1_ALERT_CATEGORIES,
    },
    alerts,
    actions,
    overdueActionsCount,
    aiRecommendations,
  };
}

export { upsertKpiDefinition };
