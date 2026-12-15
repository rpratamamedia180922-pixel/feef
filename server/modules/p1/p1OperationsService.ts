import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';
import {
  completeProductionBatch,
  createProductionOrder,
  getProductionDashboard,
  recordQcInspection,
  startProductionBatchAndConsume,
} from '../../kdsEngine.ts';
import { assignShiftWithCompliance } from '../../hrEngine.ts';

function genP1Code(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export type ProductionPlanStatus =
  | 'DRAFT'
  | 'PLANNED'
  | 'APPROVED'
  | 'RELEASED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'INSPECTED'
  | 'CLOSED';

const VALID_PLAN_FLOW: Record<ProductionPlanStatus, ProductionPlanStatus[]> = {
  DRAFT: ['PLANNED', 'APPROVED'],
  PLANNED: ['APPROVED'],
  APPROVED: ['RELEASED'],
  RELEASED: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: ['INSPECTED', 'CLOSED'],
  INSPECTED: ['CLOSED'],
  CLOSED: [],
};

// ============================================================================
// MODULE 02: ADVANCED PRODUCTION PLANNING & CAPACITY MANAGEMENT
// ============================================================================
export function getProductionOpsOverview(outletId?: number | null) {
  const plans = db
    .prepare(
      `SELECT pp.*, o.code as outlet_code, o.name as outlet_name
       FROM p1_production_plans pp
       JOIN outlets o ON pp.outlet_id = o.id
       ${outletId ? 'WHERE pp.outlet_id = ?' : ''}
       ORDER BY pp.id DESC LIMIT 40`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, unknown>>;

  const planItems = db
    .prepare(
      `SELECT ppi.*, p.sku, p.name as product_name, p.category, p.finished_goods_stock
       FROM p1_production_plan_items ppi
       JOIN products p ON ppi.product_id = p.id
       JOIN p1_production_plans pp ON ppi.plan_id = pp.id
       ${outletId ? 'WHERE pp.outlet_id = ?' : ''}
       ORDER BY ppi.plan_id DESC, ppi.id ASC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, unknown>>;

  const adjustments = db
    .prepare(
      `SELECT pa.*, p.sku, p.name as product_name, pp.plan_code
       FROM p1_production_plan_adjustments pa
       JOIN p1_production_plans pp ON pa.plan_id = pp.id
       JOIN products p ON pa.product_id = p.id
       ${outletId ? 'WHERE pp.outlet_id = ?' : ''}
       ORDER BY pa.id DESC LIMIT 40`
    )
    .all(...(outletId ? [outletId] : []));

  const schedules = db
    .prepare(
      `SELECT ps.*, o.code as outlet_code, o.name as outlet_name, p.sku, p.name as product_name
       FROM p1_production_schedules ps
       JOIN outlets o ON ps.outlet_id = o.id
       JOIN products p ON ps.product_id = p.id
       ${outletId ? 'WHERE ps.outlet_id = ?' : ''}
       ORDER BY ps.schedule_date DESC, ps.hour_slot ASC, ps.station_code ASC LIMIT 120`
    )
    .all(...(outletId ? [outletId] : [])) as Array<{
    id: number;
    station_code: string;
    hour_slot: string;
    utilization_pct: number;
    is_bottleneck: number;
    batch_size_qty: number;
    est_prep_minutes: number;
    station_capacity_minutes: number;
  }>;

  const stations = db
    .prepare(
      `SELECT ks.*, o.name as outlet_name
       FROM kitchen_stations ks
       JOIN outlets o ON ks.outlet_id = o.id
       ${outletId ? 'WHERE ks.outlet_id = ?' : ''}
       ORDER BY ks.outlet_id ASC, ks.display_order ASC`
    )
    .all(...(outletId ? [outletId] : []));

  const itemsTyped = planItems as Array<{
    recommended_qty: number;
    manager_adjusted_qty: number;
    produced_good_qty: number;
    rejected_qty: number;
    efficiency_pct: number;
  }>;
  const totalPlannedQty = itemsTyped.reduce((s, r) => s + Number(r.manager_adjusted_qty || 0), 0);
  const totalGoodQty = itemsTyped.reduce((s, r) => s + Number(r.produced_good_qty || 0), 0);
  const totalRejectedQty = itemsTyped.reduce((s, r) => s + Number(r.rejected_qty || 0), 0);
  const bottleneckSlots = schedules.filter((s) => s.is_bottleneck === 1 || s.utilization_pct >= 85);
  const avgUtilizationPct =
    schedules.length > 0 ? Number((schedules.reduce((s, r) => s + Number(r.utilization_pct || 0), 0) / schedules.length).toFixed(1)) : 0;

  const kdsProd = getProductionDashboard(outletId ?? null);

  return {
    kpis: {
      totalPlans: plans.length,
      activePlans: plans.filter((p) => !['CLOSED'].includes(String(p.status))).length,
      totalPlannedQty,
      totalGoodQty,
      totalRejectedQty,
      planAdherencePct: totalPlannedQty > 0 ? Number(((totalGoodQty / totalPlannedQty) * 100).toFixed(1)) : 100,
      productionEfficiencyPct:
        totalGoodQty + totalRejectedQty > 0 ? Number(((totalGoodQty / (totalGoodQty + totalRejectedQty)) * 100).toFixed(1)) : 100,
      avgStationUtilizationPct: avgUtilizationPct,
      bottleneckAlertsCount: bottleneckSlots.length,
    },
    plans,
    planItems,
    adjustments,
    schedules,
    bottleneckSlots,
    stations,
    kdsProduction: kdsProd,
  };
}

export function generateProductionPlan(
  input: {
    outlet_id: number;
    plan_date?: string;
    shift_type?: string;
    demand_horizon?: string;
    safety_buffer_pct?: number;
    consumption_policy?: 'AT_PRODUCTION_EXECUTION' | 'AT_POS_SALE';
    items?: Array<{
      product_id: number;
      forecast_demand_qty?: number;
      backlog_qty?: number;
      target_closing_fg_qty?: number;
      available_fg_qty?: number;
    }>;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  const outlet = db.prepare(`SELECT id, code, name, mature_daily_tx FROM outlets WHERE id = ?`).get(input.outlet_id) as
    | { id: number; code: string; name: string; mature_daily_tx: number }
    | undefined;
  if (!outlet) throw new Error('Outlet not found.');

  const planDate = input.plan_date || new Date().toISOString().slice(0, 10);
  const shiftType = input.shift_type || 'ALL_DAY';
  const bufferPct = Math.max(0, Math.min(50, Number(input.safety_buffer_pct ?? 10)));
  const policy = input.consumption_policy === 'AT_POS_SALE' ? 'AT_POS_SALE' : 'AT_PRODUCTION_EXECUTION';
  const planCode = genP1Code('PPL');

  const activeProducts = db
    .prepare(`SELECT id, sku, name, category, product_mix_pct, default_station_code, finished_goods_stock FROM products WHERE active = 1 AND is_combo = 0 ORDER BY product_mix_pct DESC`)
    .all() as Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    product_mix_pct: number;
    default_station_code: string;
    finished_goods_stock: number;
  }>;

  const targetItems =
    input.items && input.items.length > 0
      ? input.items
      : activeProducts.slice(0, 5).map((p) => {
          const dailyDemand = Math.max(8, Math.round(((outlet.mature_daily_tx || 180) * (p.product_mix_pct || 15)) / 100));
          const targetClosing = Math.max(2, Math.round((dailyDemand * bufferPct) / 100));
          return {
            product_id: p.id,
            forecast_demand_qty: dailyDemand,
            backlog_qty: 0,
            target_closing_fg_qty: targetClosing,
            available_fg_qty: Number(p.finished_goods_stock || 0),
          };
        });

  if (targetItems.length === 0) throw new Error('No eligible active products available for production planning.');

  const prodMap = new Map(activeProducts.map((p) => [p.id, p]));
  const stations = db
    .prepare(`SELECT code, capacity_slots, target_prep_sec FROM kitchen_stations WHERE outlet_id = ?`)
    .all(outlet.id) as Array<{ code: string; capacity_slots: number; target_prep_sec: number }>;
  const stationMap = new Map(stations.map((s) => [s.code, s]));

  return db.transaction(() => {
    const planRes = db
      .prepare(
        `INSERT INTO p1_production_plans (plan_code, outlet_id, plan_date, shift_type, demand_horizon, safety_buffer_pct, consumption_policy, status, notes, created_by, created_role)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PLANNED', ?, ?, ?)`
      )
      .run(
        planCode,
        outlet.id,
        planDate,
        shiftType,
        input.demand_horizon || 'NEXT_DAY',
        bufferPct,
        policy,
        input.notes || `Demand-based plan generated with ${bufferPct}% safety buffer (${policy})`,
        actorName,
        actorRole
      );
    const planId = Number(planRes.lastInsertRowid);

    const insItem = db.prepare(`
      INSERT INTO p1_production_plan_items (
        plan_id, product_id, station_code, forecast_demand_qty, backlog_qty, target_closing_fg_qty, available_fg_qty,
        recommended_qty, manager_adjusted_qty, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PLANNED')
    `);

    const insSched = db.prepare(`
      INSERT INTO p1_production_schedules (
        schedule_code, plan_id, outlet_id, schedule_date, hour_slot, shift_type, station_code, product_id,
        batch_size_qty, est_prep_minutes, station_capacity_minutes, utilization_pct, is_bottleneck, assigned_staff
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const slots = ['09:00-11:00', '11:00-13:00', '17:00-19:00', '19:00-21:00'];
    const slotWeights = [0.2, 0.3, 0.32, 0.18];
    let bottleneckCount = 0;

    for (const rawItem of targetItems) {
      const prod = prodMap.get(Number(rawItem.product_id)) ?? (db.prepare(`SELECT id, sku, name, default_station_code, finished_goods_stock FROM products WHERE id = ?`).get(rawItem.product_id) as { id: number; sku: string; name: string; default_station_code: string; finished_goods_stock: number } | undefined);
      if (!prod) continue;
      const forecast = Math.max(0, Number(rawItem.forecast_demand_qty ?? 20));
      const backlog = Math.max(0, Number(rawItem.backlog_qty ?? 0));
      const targetClosing = Math.max(0, Number(rawItem.target_closing_fg_qty ?? Math.round((forecast * bufferPct) / 100)));
      const availableFg = Math.max(0, Number(rawItem.available_fg_qty ?? prod.finished_goods_stock ?? 0));

      // Strict non-negative formula: Forecast + Backlog + TargetClosing - AvailableFG
      const requiredQty = Math.max(0, Math.round(forecast + backlog + targetClosing - availableFg));
      const stationCode = prod.default_station_code || 'ASSEMBLY';
      insItem.run(planId, prod.id, stationCode, forecast, backlog, targetClosing, availableFg, requiredQty, requiredQty);

      if (requiredQty > 0) {
        const stMeta = stationMap.get(stationCode);
        const capMin = Math.max(60, (stMeta?.capacity_slots ?? 4) * 45);
        const prepPerUnitMin = Math.max(0.8, (stMeta?.target_prep_sec ?? 180) / 60 / Math.max(1, stMeta?.capacity_slots ?? 3));

        slots.forEach((slot, idx) => {
          const batchQty = Math.max(1, Math.round(requiredQty * slotWeights[idx]));
          const estMin = Number((batchQty * prepPerUnitMin).toFixed(1));
          const utilPct = Number(Math.min(140, (estMin / capMin) * 100).toFixed(1));
          const isBot = utilPct >= 85 ? 1 : 0;
          if (isBot) bottleneckCount++;
          insSched.run(
            genP1Code('SCH'),
            planId,
            outlet.id,
            planDate,
            slot,
            idx < 2 ? 'MORNING' : 'AFTERNOON',
            stationCode,
            prod.id,
            batchQty,
            estMin,
            capMin,
            utilPct,
            isBot,
            `${stationCode} Crew`
          );
        });
      }
    }

    if (bottleneckCount > 0) {
      db.prepare(`
        INSERT OR IGNORE INTO p1_operational_alerts (
          alert_code, category, severity, domain, outlet_id, entity_type, entity_id,
          title, description, metric_name, observed_value, threshold_value, unit,
          status, assigned_role, recommended_action, created_by
        ) VALUES (?, 'PRODUCTION_CAPACITY_BOTTLENECK', 'HIGH', 'PRODUCTION', ?, 'p1_production_plans', ?, ?, ?, 'Bottleneck Slots', ?, 0, 'slots', 'NEW', 'KITCHEN_SUPERVISOR', ?, ?)
      `).run(
        `ALT-CAP-${planCode}`,
        outlet.id,
        planCode,
        `Pre-Breach Bottleneck Detected in Plan ${planCode}`,
        `${bottleneckCount} hourly kitchen slot(s) projected >=85% capacity utilization.`,
        bottleneckCount,
        'Split peak batches into pre-rush prep slots before service peak.',
        actorName
      );
    }

    return {
      plan: db.prepare(`SELECT * FROM p1_production_plans WHERE id = ?`).get(planId),
      items: db.prepare(`SELECT ppi.*, p.sku, p.name as product_name FROM p1_production_plan_items ppi JOIN products p ON ppi.product_id = p.id WHERE ppi.plan_id = ?`).all(planId),
      bottleneckCount,
    };
  })();
}

export function adjustProductionPlanItem(
  planItemId: number,
  newQty: number,
  reason: string,
  actorName: string,
  actorRole: string
) {
  const item = db.prepare(`SELECT * FROM p1_production_plan_items WHERE id = ?`).get(planItemId) as
    | { id: number; plan_id: number; product_id: number; manager_adjusted_qty: number; status: string }
    | undefined;
  if (!item) throw new Error('Production plan item not found.');
  const qty = Math.max(0, Math.round(Number(newQty)));
  if (!reason?.trim()) throw new Error('Adjustment reason is required for audit trail.');

  db.transaction(() => {
    db.prepare(`UPDATE p1_production_plan_items SET manager_adjusted_qty = ? WHERE id = ?`).run(qty, item.id);
    db.prepare(
      `INSERT INTO p1_production_plan_adjustments (plan_id, plan_item_id, product_id, previous_qty, new_qty, reason, adjusted_by, adjusted_role)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(item.plan_id, item.id, item.product_id, item.manager_adjusted_qty, qty, reason.trim(), actorName, actorRole);
  })();

  return db.prepare(`SELECT * FROM p1_production_plan_items WHERE id = ?`).get(item.id);
}

export function transitionProductionPlan(
  planId: number,
  params: {
    next_status: ProductionPlanStatus;
    item_outputs?: Array<{ plan_item_id: number; produced_good_qty: number; rejected_qty?: number }>;
    qc_result?: 'PASS' | 'HOLD' | 'REJECT';
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  const plan = db.prepare(`SELECT * FROM p1_production_plans WHERE id = ?`).get(planId) as
    | {
        id: number;
        plan_code: string;
        outlet_id: number;
        plan_date: string;
        consumption_policy: string;
        status: ProductionPlanStatus;
        created_by: string;
      }
    | undefined;
  if (!plan) throw new Error('Production plan not found.');

  const allowed = VALID_PLAN_FLOW[plan.status] ?? [];
  if (!allowed.includes(params.next_status)) {
    throw new Error(`Invalid production plan transition ${plan.status} -> ${params.next_status}. Allowed: ${allowed.join(', ') || 'NONE'}`);
  }

  // SoD check on Approval (unless OWNER/SUPER_ADMIN)
  if (params.next_status === 'APPROVED' && plan.created_by === actorName && !['OWNER', 'SUPER_ADMIN'].includes(actorRole)) {
    throw new Error(`Segregation of Duties: plan creator '${plan.created_by}' cannot self-approve ${plan.plan_code}.`);
  }

  const items = db.prepare(`SELECT * FROM p1_production_plan_items WHERE plan_id = ?`).all(plan.id) as Array<{
    id: number;
    product_id: number;
    manager_adjusted_qty: number;
    produced_good_qty: number;
    rejected_qty: number;
    production_order_id: number | null;
  }>;

  db.transaction(() => {
    if (params.next_status === 'APPROVED') {
      db.prepare(`UPDATE p1_production_plans SET status = 'APPROVED', approved_by = ?, approved_at = datetime('now') WHERE id = ?`).run(actorName, plan.id);
      db.prepare(`UPDATE p1_production_plan_items SET status = 'APPROVED' WHERE plan_id = ?`).run(plan.id);
    } else if (params.next_status === 'RELEASED') {
      db.prepare(`UPDATE p1_production_plans SET status = 'RELEASED', released_by = ?, released_at = datetime('now') WHERE id = ?`).run(actorName, plan.id);
      for (const it of items) {
        if (it.manager_adjusted_qty > 0 && !it.production_order_id) {
          const po = createProductionOrder({
            outlet_id: plan.outlet_id,
            product_id: it.product_id,
            planned_qty: it.manager_adjusted_qty,
            scheduled_date: plan.plan_date,
            source_type: 'FORECAST_DEMAND',
            notes: `Plan ${plan.plan_code} (${plan.consumption_policy})`,
            actorName,
            actorRole,
          }) as { id: number };
          db.prepare(`UPDATE p1_production_plan_items SET production_order_id = ?, status = 'RELEASED' WHERE id = ?`).run(po.id, it.id);
        }
      }
    } else if (params.next_status === 'IN_PROGRESS') {
      db.prepare(`UPDATE p1_production_plans SET status = 'IN_PROGRESS' WHERE id = ?`).run(plan.id);
      for (const it of items) {
        if (it.production_order_id) {
          // Guard against double stock deduction if policy is AT_POS_SALE!
          if (plan.consumption_policy === 'AT_PRODUCTION_EXECUTION') {
            startProductionBatchAndConsume({
              production_order_id: it.production_order_id,
              actorName,
              actorRole,
            });
          } else {
            // Create batch without raw inventory consumption so POS sale deducts BOM cleanly once
            db.prepare(`UPDATE production_orders SET status = 'IN_PROGRESS' WHERE id = ?`).run(it.production_order_id);
          }
          db.prepare(`UPDATE p1_production_plan_items SET status = 'IN_PROGRESS' WHERE id = ?`).run(it.id);
        }
      }
    } else if (params.next_status === 'COMPLETED') {
      db.prepare(`UPDATE p1_production_plans SET status = 'COMPLETED', completed_at = datetime('now') WHERE id = ?`).run(plan.id);
      const outputById = new Map((params.item_outputs ?? []).map((x) => [x.plan_item_id, x]));
      for (const it of items) {
        const out = outputById.get(it.id);
        const goodQty = Math.max(0, Number(out?.produced_good_qty ?? it.manager_adjusted_qty));
        const rejectedQty = Math.max(0, Number(out?.rejected_qty ?? 0));
        const eff = it.manager_adjusted_qty > 0 ? Number(((goodQty / it.manager_adjusted_qty) * 100).toFixed(1)) : 100;

        if (it.production_order_id) {
          const batch = db.prepare(`SELECT id FROM production_batches WHERE production_order_id = ? LIMIT 1`).get(it.production_order_id) as
            | { id: number }
            | undefined;
          if (batch) {
            completeProductionBatch({
              batch_id: batch.id,
              actual_qty: goodQty,
              waste_qty: rejectedQty,
              actorName,
              actorRole,
            });
          } else {
            db.prepare(`UPDATE production_orders SET status = 'COMPLETED', actual_output_qty = ?, waste_qty = ? WHERE id = ?`).run(
              goodQty,
              rejectedQty,
              it.production_order_id
            );
          }
        }
        db.prepare(
          `UPDATE p1_production_plan_items SET produced_good_qty = ?, rejected_qty = ?, efficiency_pct = ?, status = 'COMPLETED' WHERE id = ?`
        ).run(goodQty, rejectedQty, eff, it.id);
      }
    } else if (params.next_status === 'INSPECTED') {
      const tpl = db.prepare(`SELECT id FROM qc_templates LIMIT 1`).get() as { id: number } | undefined;
      for (const it of items) {
        if (it.production_order_id && tpl) {
          const batch = db.prepare(`SELECT id FROM production_batches WHERE production_order_id = ? LIMIT 1`).get(it.production_order_id) as
            | { id: number }
            | undefined;
          if (batch) {
            recordQcInspection({
              outlet_id: plan.outlet_id,
              template_id: tpl.id,
              batch_id: batch.id,
              checklist_results: [{ code: 'P1_QC', passed: (params.qc_result ?? 'PASS') === 'PASS' }],
              measured_temp_c: 74,
              result: params.qc_result ?? 'PASS',
              notes: params.notes || `Inspected for plan ${plan.plan_code}`,
              actorName,
              actorRole,
            });
          }
        }
      }
      db.prepare(`UPDATE p1_production_plans SET status = 'INSPECTED' WHERE id = ?`).run(plan.id);
      db.prepare(`UPDATE p1_production_plan_items SET status = 'INSPECTED' WHERE plan_id = ?`).run(plan.id);
    } else if (params.next_status === 'CLOSED') {
      db.prepare(`UPDATE p1_production_plans SET status = 'CLOSED', closed_at = datetime('now') WHERE id = ?`).run(plan.id);
      db.prepare(`UPDATE p1_production_plan_items SET status = 'CLOSED' WHERE plan_id = ?`).run(plan.id);
    }
  })();

  emitPlatformEvent({
    eventType: 'P1_PRODUCTION_PLAN_TRANSITION',
    sourceHub: 'HUB_P1',
    sourceModule: 'p1_production',
    entityType: 'p1_production_plans',
    entityId: plan.plan_code,
    outletId: plan.outlet_id,
    actorName,
    actorRole,
    title: `Production Plan ${plan.plan_code} -> ${params.next_status}`,
    message: params.notes || `Transitioned from ${plan.status} to ${params.next_status} (${plan.consumption_policy}).`,
    severity: 'INFO',
    targetRole: 'OPERATIONS_MANAGER',
  });

  return {
    plan: db.prepare(`SELECT * FROM p1_production_plans WHERE id = ?`).get(plan.id),
    items: db.prepare(`SELECT ppi.*, p.sku, p.name as product_name FROM p1_production_plan_items ppi JOIN products p ON ppi.product_id = p.id WHERE ppi.plan_id = ?`).all(plan.id),
  };
}

// ============================================================================
// MODULE 03: WORKFORCE INTELLIGENCE & LABOR PRODUCTIVITY
// ============================================================================
export function getWorkforceIntelOverview(outletId?: number | null) {
  const templates = db.prepare(`SELECT * FROM p1_shift_templates WHERE active = 1 ORDER BY start_time ASC`).all();
  const skills = db
    .prepare(
      `SELECT s.*, e.code as emp_code, e.name as employee_name, e.role_title, e.outlet_id, o.name as outlet_name
       FROM p1_employee_station_skills s
       JOIN employees e ON s.employee_id = e.id
       LEFT JOIN outlets o ON e.outlet_id = o.id
       ${outletId ? 'WHERE e.outlet_id = ?' : ''}
       ORDER BY e.outlet_id ASC, e.name ASC, s.skill_level DESC`
    )
    .all(...(outletId ? [outletId] : []));

  const recommendations = db
    .prepare(
      `SELECT sr.*, o.code as outlet_code, o.name as outlet_name
       FROM p1_staffing_recommendations sr
       JOIN outlets o ON sr.outlet_id = o.id
       ${outletId ? 'WHERE sr.outlet_id = ?' : ''}
       ORDER BY CASE sr.decision_status WHEN 'PENDING_REVIEW' THEN 0 ELSE 1 END, sr.id DESC LIMIT 60`
    )
    .all(...(outletId ? [outletId] : []));

  const allocations = db
    .prepare(
      `SELECT la.*, e.code as emp_code, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM p1_labor_allocations la
       JOIN employees e ON la.employee_id = e.id
       JOIN outlets o ON la.outlet_id = o.id
       ${outletId ? 'WHERE la.outlet_id = ?' : ''}
       ORDER BY la.allocation_date DESC, la.id DESC LIMIT 80`
    )
    .all(...(outletId ? [outletId] : []));

  const outlets = db
    .prepare(`SELECT id, code, name, mature_daily_tx, base_aov_idr FROM outlets ${outletId ? 'WHERE id = ?' : ''} ORDER BY id ASC`)
    .all(...(outletId ? [outletId] : [])) as Array<{ id: number; code: string; name: string; mature_daily_tx: number; base_aov_idr: number }>;

  // Compute outlet & shift labor productivity metrics from shift_assignments + attendance_records + POS
  const outletProductivity = outlets.map((o) => {
    const sh = db
      .prepare(
        `SELECT COUNT(*) as shifts, COUNT(DISTINCT employee_id) as headcount,
                COALESCE(SUM(scheduled_hours), 0) as sched_hrs,
                COALESCE(SUM(scheduled_hours * hourly_rate_idr), 0) as labor_cost_idr
         FROM shift_assignments WHERE outlet_id = ? AND status IN ('SCHEDULED','SWAPPED','COMPLETED')`
      )
      .get(o.id) as { shifts: number; headcount: number; sched_hrs: number; labor_cost_idr: number };
    const att = db
      .prepare(
        `SELECT COALESCE(SUM(worked_minutes), 0) / 60.0 as worked_hrs,
                COALESCE(SUM(overtime_minutes), 0) / 60.0 as ot_hrs
         FROM attendance_records WHERE outlet_id = ?`
      )
      .get(o.id) as { worked_hrs: number; ot_hrs: number };
    const pos = db
      .prepare(
        `SELECT (SELECT COALESCE(SUM(net_sales_idr), 0) FROM sales_orders WHERE outlet_id = ? AND payment_status IN ('PAID','PARTIAL') AND order_status NOT IN ('CANCELLED','REFUNDED')) +
                (SELECT COALESCE(SUM(net_amount_idr), 0) FROM pos_transactions WHERE outlet_id = ? AND status = 'COMPLETED') as net_sales,
                (SELECT COUNT(*) FROM sales_orders WHERE outlet_id = ? AND payment_status IN ('PAID','PARTIAL') AND order_status NOT IN ('CANCELLED','REFUNDED')) +
                (SELECT COUNT(*) FROM pos_transactions WHERE outlet_id = ? AND status = 'COMPLETED') as orders`
      )
      .get(o.id, o.id, o.id, o.id) as { net_sales: number; orders: number };

    const hrs = att.worked_hrs > 0 ? att.worked_hrs : sh.sched_hrs;
    const netSales = Math.round(pos.net_sales || 0);
    return {
      outletId: o.id,
      code: o.code,
      name: o.name,
      headcount: sh.headcount,
      laborHours: Number(hrs.toFixed(1)),
      overtimePct: hrs > 0 ? Number(((att.ot_hrs / hrs) * 100).toFixed(1)) : 0,
      netSalesIdr: netSales,
      orders: pos.orders,
      salesPerLaborHourIdr: hrs > 0 ? Math.round(netSales / hrs) : 0,
      ordersPerLaborHour: hrs > 0 ? Number((pos.orders / hrs).toFixed(2)) : 0,
      laborCostPct: netSales > 0 ? Number(((sh.labor_cost_idr / netSales) * 100).toFixed(2)) : 0,
      utilizationPct: sh.sched_hrs > 0 ? Number(Math.min(115, (hrs / sh.sched_hrs) * 100).toFixed(1)) : 0,
    };
  });

  const shiftBreakdown = db
    .prepare(
      `SELECT shift_type, COUNT(*) as assignments, COUNT(DISTINCT employee_id) as crew,
              COALESCE(SUM(scheduled_hours), 0) as total_hours,
              COALESCE(SUM(scheduled_hours * hourly_rate_idr), 0) as est_cost_idr
       FROM shift_assignments
       ${outletId ? 'WHERE outlet_id = ?' : ''}
       GROUP BY shift_type ORDER BY total_hours DESC`
    )
    .all(...(outletId ? [outletId] : []));

  return {
    kpis: {
      totalCertifiedSkills: skills.length,
      pendingRecommendations: (recommendations as Array<{ decision_status: string }>).filter((r) => r.decision_status === 'PENDING_REVIEW').length,
      approvedRecommendations: (recommendations as Array<{ decision_status: string }>).filter((r) => ['APPROVED', 'MODIFIED'].includes(r.decision_status)).length,
      totalLaborHours: Number(outletProductivity.reduce((s, r) => s + r.laborHours, 0).toFixed(1)),
      avgSalesPerLaborHourIdr:
        outletProductivity.length > 0
          ? Math.round(outletProductivity.reduce((s, r) => s + r.salesPerLaborHourIdr, 0) / outletProductivity.length)
          : 0,
    },
    templates,
    skills,
    recommendations,
    allocations,
    outletProductivity,
    shiftBreakdown,
  };
}

export function generateStaffingRecommendations(
  input: {
    outlet_id: number;
    target_date?: string;
    shift_type?: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'PART_TIME';
    forecast_orders?: number;
  },
  actorName: string,
  actorRole: string
) {
  const outlet = db.prepare(`SELECT id, name, mature_daily_tx FROM outlets WHERE id = ?`).get(input.outlet_id) as
    | { id: number; name: string; mature_daily_tx: number }
    | undefined;
  if (!outlet) throw new Error('Outlet not found.');

  const targetDate = input.target_date || new Date().toISOString().slice(0, 10);
  const shiftType = input.shift_type || 'AFTERNOON';
  const shiftShare = shiftType === 'AFTERNOON' ? 0.48 : shiftType === 'MORNING' ? 0.34 : 0.18;
  const forecastOrders = Number(input.forecast_orders ?? Math.max(40, Math.round((outlet.mature_daily_tx || 180) * shiftShare)));

  const stations = ['FRYING', 'GRILLING', 'BEVERAGE', 'ASSEMBLY', 'PACKING'];
  const created: unknown[] = [];

  for (const st of stations) {
    const prepMinutes = Number((forecastOrders * (st === 'FRYING' ? 2.6 : st === 'GRILLING' ? 2.2 : 1.6)).toFixed(0));
    const recHeadcount = Math.max(1, Math.ceil(prepMinutes / 180));
    const schedRow = db
      .prepare(
        `SELECT COUNT(*) as c FROM shift_assignments WHERE outlet_id = ? AND shift_date = ? AND shift_type = ? AND status IN ('SCHEDULED','SWAPPED')`
      )
      .get(outlet.id, targetDate, shiftType) as { c: number };
    const allocRow = db
      .prepare(
        `SELECT COUNT(*) as c FROM p1_labor_allocations WHERE outlet_id = ? AND allocation_date = ? AND shift_type = ? AND station_code = ?`
      )
      .get(outlet.id, targetDate, shiftType, st) as { c: number };
    const scheduled = allocRow.c > 0 ? allocRow.c : Math.max(1, Math.floor((schedRow.c || 5) / 5));
    const variance = recHeadcount - scheduled;
    const estLaborCost = recHeadcount * 7.5 * 28000;
    const code = genP1Code(`STF-${st.slice(0, 3)}`);
    const expl =
      variance > 0
        ? `[CALCULATED RECOMMENDATION] Forecast ${forecastOrders} orders (${prepMinutes} prep min) on ${st} requires ${recHeadcount} crew vs ${scheduled} scheduled (+${variance} needed).`
        : variance < 0
          ? `[CALCULATED RECOMMENDATION] Forecast ${forecastOrders} orders requires ${recHeadcount} crew vs ${scheduled} scheduled (${variance} surplus; consider flex release).`
          : `[CALCULATED RECOMMENDATION] Station ${st} staffing balanced at ${recHeadcount} certified crew for ${forecastOrders} orders.`;

    const res = db
      .prepare(
        `INSERT INTO p1_staffing_recommendations (
          rec_code, outlet_id, target_date, shift_type, station_code, forecast_orders, prep_workload_minutes,
          recommended_headcount, scheduled_headcount, variance_headcount, estimated_labor_cost_idr, explanation, decision_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW')`
      )
      .run(code, outlet.id, targetDate, shiftType, st, forecastOrders, prepMinutes, recHeadcount, scheduled, variance, estLaborCost, expl);
    created.push(db.prepare(`SELECT * FROM p1_staffing_recommendations WHERE id = ?`).get(res.lastInsertRowid));
  }

  emitPlatformEvent({
    eventType: 'P1_STAFFING_RECS_GENERATED',
    sourceHub: 'HUB_P1',
    sourceModule: 'p1_workforce',
    entityType: 'p1_staffing_recommendations',
    entityId: `${outlet.id}-${targetDate}`,
    outletId: outlet.id,
    actorName,
    actorRole,
    title: `Staffing Recommendations Generated (${outlet.name})`,
    message: `Generated ${created.length} station staffing recommendations awaiting human manager decision.`,
    severity: 'INFO',
    targetRole: 'WORKFORCE_PLANNER',
  });

  return created;
}

export function decideStaffingRecommendation(
  recId: number,
  params: { decision: 'APPROVED' | 'MODIFIED' | 'REJECTED'; final_headcount?: number; reason?: string; employee_id?: number },
  actorName: string,
  actorRole: string
) {
  const rec = db.prepare(`SELECT * FROM p1_staffing_recommendations WHERE id = ?`).get(recId) as
    | {
        id: number;
        rec_code: string;
        outlet_id: number;
        target_date: string;
        shift_type: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'PART_TIME';
        station_code: string;
        recommended_headcount: number;
        decision_status: string;
      }
    | undefined;
  if (!rec) throw new Error('Staffing recommendation not found.');

  const finalHc = params.decision === 'REJECTED' ? 0 : Math.max(1, Number(params.final_headcount ?? rec.recommended_headcount));
  db.prepare(
    `UPDATE p1_staffing_recommendations
     SET decision_status = ?, final_headcount = ?, decided_by = ?, decided_role = ?, decision_reason = ?, decided_at = datetime('now')
     WHERE id = ?`
  ).run(params.decision, finalHc, actorName, actorRole, params.reason || `${params.decision} by ${actorName}`, rec.id);

  // If approved/modified and an employee_id is passed, safely allocate & sync to HR shift assignment
  if (params.decision !== 'REJECTED' && params.employee_id) {
    createLaborAllocation(
      {
        outlet_id: rec.outlet_id,
        allocation_date: rec.target_date,
        shift_type: rec.shift_type,
        station_code: rec.station_code,
        employee_id: params.employee_id,
        allocated_hours: rec.shift_type === 'PART_TIME' ? 4 : 7.5,
      },
      actorName,
      actorRole
    );
  }

  return db.prepare(`SELECT * FROM p1_staffing_recommendations WHERE id = ?`).get(rec.id);
}

export function createLaborAllocation(
  input: {
    outlet_id: number;
    allocation_date: string;
    shift_type: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'PART_TIME';
    station_code: string;
    employee_id: number;
    allocated_hours?: number;
  },
  actorName: string,
  actorRole: string
) {
  const emp = db.prepare(`SELECT id, base_salary_idr, outlet_id FROM employees WHERE id = ?`).get(input.employee_id) as
    | { id: number; base_salary_idr: number; outlet_id: number }
    | undefined;
  if (!emp) throw new Error('Employee not found.');

  const hrs = Math.max(2, Number(input.allocated_hours ?? 7.5));
  const hourly = Math.round((emp.base_salary_idr || 4500000) / 173);

  const res = db
    .prepare(
      `INSERT INTO p1_labor_allocations (outlet_id, allocation_date, shift_type, station_code, employee_id, allocated_hours, hourly_rate_idr, assigned_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(input.outlet_id, input.allocation_date, input.shift_type, input.station_code, emp.id, hrs, hourly, actorName);

  // Sync cleanly with HR Engine if not already scheduled that day
  try {
    assignShiftWithCompliance(
      {
        outlet_id: input.outlet_id,
        employee_id: emp.id,
        shift_date: input.allocation_date,
        shift_type: input.shift_type,
        scheduled_hours: hrs,
        notes: `P1 Station ${input.station_code}`,
      },
      actorName,
      actorRole
    );
  } catch {
    // Ignore duplicate shift conflict so station allocation still records cleanly
  }

  return db.prepare(`SELECT * FROM p1_labor_allocations WHERE id = ?`).get(res.lastInsertRowid);
}

export function upsertEmployeeStationSkill(input: {
  employee_id: number;
  station_code: string;
  skill_level: number;
  certified?: boolean;
  max_hourly_units?: number;
}) {
  db.prepare(`
    INSERT INTO p1_employee_station_skills (employee_id, station_code, skill_level, certified, max_hourly_units)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, station_code) DO UPDATE SET
      skill_level = excluded.skill_level,
      certified = excluded.certified,
      max_hourly_units = excluded.max_hourly_units,
      certified_at = date('now')
  `).run(
    input.employee_id,
    input.station_code,
    Math.max(1, Math.min(5, Number(input.skill_level || 3))),
    input.certified === false ? 0 : 1,
    Math.max(5, Number(input.max_hourly_units || 25))
  );
  return db
    .prepare(`SELECT * FROM p1_employee_station_skills WHERE employee_id = ? AND station_code = ?`)
    .get(input.employee_id, input.station_code);
}
