import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';

function genMaintCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function getMaintenanceOverview(outletId?: number | null) {
  const eqSql = outletId
    ? `SELECT me.*, o.name as outlet_name, o.code as outlet_code FROM maintenance_equipment me JOIN outlets o ON me.outlet_id = o.id WHERE me.outlet_id = ? ORDER BY me.next_service_date ASC, me.id ASC`
    : `SELECT me.*, o.name as outlet_name, o.code as outlet_code FROM maintenance_equipment me JOIN outlets o ON me.outlet_id = o.id ORDER BY me.next_service_date ASC, me.id ASC`;
  const equipment = outletId ? db.prepare(eqSql).all(outletId) : db.prepare(eqSql).all();

  const schSql = outletId
    ? `SELECT ms.*, me.asset_code, me.equipment_name, o.name as outlet_name FROM maintenance_schedules ms JOIN maintenance_equipment me ON ms.equipment_id = me.id JOIN outlets o ON ms.outlet_id = o.id WHERE ms.outlet_id = ? ORDER BY ms.next_due_date ASC`
    : `SELECT ms.*, me.asset_code, me.equipment_name, o.name as outlet_name FROM maintenance_schedules ms JOIN maintenance_equipment me ON ms.equipment_id = me.id JOIN outlets o ON ms.outlet_id = o.id ORDER BY ms.next_due_date ASC`;
  const schedules = outletId ? db.prepare(schSql).all(outletId) : db.prepare(schSql).all();

  const woSql = outletId
    ? `SELECT wo.*, me.asset_code, me.equipment_name, o.name as outlet_name FROM maintenance_work_orders wo JOIN maintenance_equipment me ON wo.equipment_id = me.id JOIN outlets o ON wo.outlet_id = o.id WHERE wo.outlet_id = ? ORDER BY wo.id DESC`
    : `SELECT wo.*, me.asset_code, me.equipment_name, o.name as outlet_name FROM maintenance_work_orders wo JOIN maintenance_equipment me ON wo.equipment_id = me.id JOIN outlets o ON wo.outlet_id = o.id ORDER BY wo.id DESC`;
  const workOrders = outletId ? db.prepare(woSql).all(outletId) : db.prepare(woSql).all();

  const dtSql = outletId
    ? `SELECT dl.*, me.asset_code, me.equipment_name, o.name as outlet_name FROM maintenance_downtime_logs dl JOIN maintenance_equipment me ON dl.equipment_id = me.id JOIN outlets o ON dl.outlet_id = o.id WHERE dl.outlet_id = ? ORDER BY dl.id DESC LIMIT 30`
    : `SELECT dl.*, me.asset_code, me.equipment_name, o.name as outlet_name FROM maintenance_downtime_logs dl JOIN maintenance_equipment me ON dl.equipment_id = me.id JOIN outlets o ON dl.outlet_id = o.id ORDER BY dl.id DESC LIMIT 30`;
  const downtimeLogs = outletId ? db.prepare(dtSql).all(outletId) : db.prepare(dtSql).all();

  const totalEquipment = equipment.length;
  const operationalCount = (equipment as Array<{ status: string }>).filter((e) => e.status === 'OPERATIONAL').length;
  const needsServiceCount = (equipment as Array<{ status: string }>).filter((e) => e.status !== 'OPERATIONAL').length;
  const openWorkOrders = (workOrders as Array<{ status: string }>).filter((w) => w.status === 'OPEN' || w.status === 'IN_PROGRESS').length;
  const totalRepairSpendIdr = (workOrders as Array<{ status: string; total_cost_idr: number }>)
    .filter((w) => w.status === 'COMPLETED')
    .reduce((s, w) => s + Number(w.total_cost_idr || 0), 0);
  const totalDowntimeHours = (downtimeLogs as Array<{ downtime_hours: number }>).reduce((s, d) => s + Number(d.downtime_hours || 0), 0);

  return {
    kpis: {
      totalEquipment,
      operationalCount,
      needsServiceCount,
      openWorkOrders,
      totalRepairSpendIdr,
      totalDowntimeHours,
      uptimePct: totalEquipment > 0 ? Number(((operationalCount / totalEquipment) * 100).toFixed(1)) : 100,
    },
    equipment,
    schedules,
    workOrders,
    downtimeLogs,
  };
}

export function createEquipmentAsset(
  input: {
    outlet_id: number;
    equipment_name: string;
    category: string;
    brand_model?: string;
    serial_no?: string;
    install_date?: string;
    warranty_until?: string;
    pm_interval_days?: number;
    criticality?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    replacement_cost_idr?: number;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!input.equipment_name?.trim()) throw new Error('Equipment name is required.');
  const outlet = db.prepare(`SELECT id, name FROM outlets WHERE id = ?`).get(input.outlet_id) as { id: number; name: string } | undefined;
  if (!outlet) throw new Error('Outlet not found.');

  const today = new Date().toISOString().slice(0, 10);
  const intervalDays = Math.max(7, Number(input.pm_interval_days || 30));
  const nextService = new Date(Date.now() + intervalDays * 86400000).toISOString().slice(0, 10);
  const assetCode = genMaintCode('EQ');

  const res = db
    .prepare(
      `INSERT INTO maintenance_equipment (asset_code, outlet_id, equipment_name, category, brand_model, serial_no, install_date, warranty_until, pm_interval_days, last_service_date, next_service_date, criticality, status, replacement_cost_idr, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPERATIONAL', ?, ?)`
    )
    .run(
      assetCode,
      input.outlet_id,
      input.equipment_name.trim(),
      input.category || 'COOKING',
      input.brand_model || '',
      input.serial_no || '',
      input.install_date || today,
      input.warranty_until || '',
      intervalDays,
      today,
      nextService,
      input.criticality || 'HIGH',
      Number(input.replacement_cost_idr || 0),
      input.notes || ''
    );

  const equipmentId = Number(res.lastInsertRowid);
  const schCode = genMaintCode('PM');
  db.prepare(
    `INSERT INTO maintenance_schedules (schedule_code, equipment_id, outlet_id, task_title, frequency_days, next_due_date, assigned_to, estimated_cost_idr, active)
     VALUES (?, ?, ?, ?, ?, ?, 'Outlet Maintenance Crew', 350000, 1)`
  ).run(schCode, equipmentId, input.outlet_id, `Scheduled PM inspection — ${input.equipment_name.trim()}`, intervalDays, nextService);

  emitPlatformEvent({
    eventType: 'MAINTENANCE_EQUIPMENT_REGISTERED',
    sourceHub: 'HUB_03',
    sourceModule: 'maintenance',
    entityType: 'maintenance_equipment',
    entityId: assetCode,
    outletId: input.outlet_id,
    actorName,
    actorRole,
    title: `Equipment Registered (${assetCode})`,
    message: `${input.equipment_name} added to ${outlet.name} with ${intervalDays}-day PM schedule.`,
    severity: 'INFO',
    targetRole: 'OPERATIONS_MANAGER',
    payload: { equipmentId, assetCode, outletId: input.outlet_id },
  });

  return db.prepare(`SELECT * FROM maintenance_equipment WHERE id = ?`).get(equipmentId);
}

export function createWorkOrder(
  input: {
    equipment_id: number;
    wo_type?: 'PREVENTIVE' | 'CORRECTIVE' | 'EMERGENCY';
    priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    issue_summary: string;
    labor_cost_idr?: number;
    parts_cost_idr?: number;
    spare_parts?: Array<{ part: string; qty: number; cost_idr: number }>;
    downtime_hours?: number;
    assigned_technician?: string;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  const eq = db.prepare(`SELECT * FROM maintenance_equipment WHERE id = ?`).get(input.equipment_id) as
    | { id: number; asset_code: string; outlet_id: number; equipment_name: string }
    | undefined;
  if (!eq) throw new Error('Equipment asset not found.');
  if (!input.issue_summary?.trim()) throw new Error('Issue summary is required.');

  const parts = Array.isArray(input.spare_parts) ? input.spare_parts : [];
  const computedPartsCost =
    parts.length > 0 ? parts.reduce((s, p) => s + Number(p.qty || 1) * Number(p.cost_idr || 0), 0) : Number(input.parts_cost_idr || 0);
  const laborCost = Math.max(0, Number(input.labor_cost_idr || 0));
  const totalCost = Math.round(laborCost + computedPartsCost);
  const downtimeHours = Math.max(0, Number(input.downtime_hours || 0));
  const woNum = genMaintCode('WO');

  const woId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO maintenance_work_orders (wo_number, equipment_id, outlet_id, wo_type, priority, issue_summary, spare_parts_json, labor_cost_idr, parts_cost_idr, total_cost_idr, downtime_hours, status, requested_by, assigned_technician, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?)`
      )
      .run(
        woNum,
        eq.id,
        eq.outlet_id,
        input.wo_type || 'CORRECTIVE',
        input.priority || 'HIGH',
        input.issue_summary.trim(),
        JSON.stringify(parts),
        laborCost,
        computedPartsCost,
        totalCost,
        downtimeHours,
        actorName,
        input.assigned_technician || 'Facilities Vendor',
        input.notes || ''
      );
    const id = Number(r.lastInsertRowid);

    if (input.wo_type === 'EMERGENCY' || input.priority === 'CRITICAL') {
      db.prepare(`UPDATE maintenance_equipment SET status = 'DOWN' WHERE id = ?`).run(eq.id);
    } else {
      db.prepare(`UPDATE maintenance_equipment SET status = 'NEEDS_SERVICE' WHERE id = ? AND status = 'OPERATIONAL'`).run(eq.id);
    }

    if (downtimeHours > 0) {
      db.prepare(
        `INSERT INTO maintenance_downtime_logs (equipment_id, outlet_id, work_order_id, started_at, downtime_hours, impact_level, estimated_lost_sales_idr, notes)
         VALUES (?, ?, ?, datetime('now'), ?, ?, ?, ?)`
      ).run(eq.id, eq.outlet_id, id, downtimeHours, downtimeHours >= 4 ? 'CRITICAL' : 'PARTIAL', Math.round(downtimeHours * 450000), input.issue_summary.trim());
    }

    return id;
  })();

  emitPlatformEvent({
    eventType: 'MAINTENANCE_WO_CREATED',
    sourceHub: 'HUB_03',
    sourceModule: 'maintenance',
    entityType: 'maintenance_work_orders',
    entityId: woNum,
    outletId: eq.outlet_id,
    actorName,
    actorRole,
    title: `Work Order Opened (${woNum})`,
    message: `${eq.equipment_name} (${eq.asset_code}): ${input.issue_summary.trim()}`,
    severity: input.priority === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
    targetRole: 'OPERATIONS_MANAGER',
    payload: { woId, woNum, totalCost },
  });

  return db.prepare(`SELECT * FROM maintenance_work_orders WHERE id = ?`).get(woId);
}

export function completeAndPostWorkOrder(
  woId: number,
  input: {
    decision?: 'APPROVE' | 'COMPLETE' | 'REJECT';
    labor_cost_idr?: number;
    parts_cost_idr?: number;
    downtime_hours?: number;
    resolution_notes?: string;
    payment_account_code?: '1101' | '2101';
  },
  actorName: string,
  actorRole: string
) {
  const wo = db.prepare(`SELECT * FROM maintenance_work_orders WHERE id = ?`).get(woId) as
    | {
        id: number;
        wo_number: string;
        equipment_id: number;
        outlet_id: number;
        wo_type: string;
        labor_cost_idr: number;
        parts_cost_idr: number;
        total_cost_idr: number;
        downtime_hours: number;
        status: string;
        journal_entry_id: number | null;
      }
    | undefined;
  if (!wo) throw new Error('Work order not found.');
  if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED') {
    throw new Error(`Work order ${wo.wo_number} is already finalized (${wo.status}).`);
  }

  const decision = input.decision || 'COMPLETE';
  const today = new Date().toISOString().slice(0, 10);
  const periodYm = today.slice(0, 7);

  if (decision === 'REJECT') {
    db.prepare(`UPDATE maintenance_work_orders SET status = 'CANCELLED', approved_by = ?, notes = COALESCE(?, notes) WHERE id = ?`).run(
      actorName,
      input.resolution_notes ?? null,
      wo.id
    );
    db.prepare(`UPDATE maintenance_equipment SET status = 'OPERATIONAL' WHERE id = ?`).run(wo.equipment_id);
    return db.prepare(`SELECT * FROM maintenance_work_orders WHERE id = ?`).get(wo.id);
  }

  const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(periodYm) as { is_locked: number } | undefined;
  if (lockRow?.is_locked === 1) {
    throw new Error(`Accounting period ${periodYm} is locked. Unlock before posting maintenance repair cost.`);
  }

  const labor = input.labor_cost_idr !== undefined ? Math.max(0, Number(input.labor_cost_idr)) : wo.labor_cost_idr;
  const parts = input.parts_cost_idr !== undefined ? Math.max(0, Number(input.parts_cost_idr)) : wo.parts_cost_idr;
  const totalCost = Math.round(labor + parts);
  const downtime = input.downtime_hours !== undefined ? Math.max(0, Number(input.downtime_hours)) : wo.downtime_hours;

  const updated = db.transaction(() => {
    let jeId: number | null = wo.journal_entry_id;
    if (totalCost > 0 && !jeId) {
      const jeNum = genMaintCode('JE-MNT');
      const creditCode = input.payment_account_code === '2101' ? '2101' : '1101';
      const jeRes = db
        .prepare(
          `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, approval_status, approved_by, approved_at, created_by)
           VALUES (?, ?, ?, ?, 'MAINTENANCE_WO', ?, ?, ?, ?, 'POSTED', 'APPROVED', ?, datetime('now'), ?)`
        )
        .run(jeNum, today, periodYm, wo.outlet_id, wo.wo_number, `Equipment Maintenance Repair ${wo.wo_number}`, totalCost, totalCost, actorName, actorName);
      jeId = Number(jeRes.lastInsertRowid);

      const insJl = db.prepare(
        `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
         VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
      );
      insJl.run(jeId, '6103', totalCost, 0, `Store maintenance repair (${wo.wo_number})`);
      insJl.run(jeId, creditCode, 0, totalCost, `Settlement / payable for ${wo.wo_number}`);
    }

    db.prepare(
      `UPDATE maintenance_work_orders
       SET labor_cost_idr = ?, parts_cost_idr = ?, total_cost_idr = ?, downtime_hours = ?,
           status = 'COMPLETED', approved_by = ?, completed_at = ?, journal_entry_id = ?, notes = COALESCE(?, notes)
       WHERE id = ?`
    ).run(labor, parts, totalCost, downtime, actorName, today, jeId, input.resolution_notes ?? null, wo.id);

    const eq = db.prepare(`SELECT pm_interval_days FROM maintenance_equipment WHERE id = ?`).get(wo.equipment_id) as { pm_interval_days: number };
    const nextDue = new Date(Date.now() + (eq?.pm_interval_days || 30) * 86400000).toISOString().slice(0, 10);
    db.prepare(`UPDATE maintenance_equipment SET status = 'OPERATIONAL', last_service_date = ?, next_service_date = ? WHERE id = ?`).run(
      today,
      nextDue,
      wo.equipment_id
    );
    db.prepare(`UPDATE maintenance_schedules SET last_completed_at = ?, next_due_date = ? WHERE equipment_id = ?`).run(today, nextDue, wo.equipment_id);

    return db.prepare(`SELECT * FROM maintenance_work_orders WHERE id = ?`).get(wo.id);
  })();

  emitPlatformEvent({
    eventType: 'MAINTENANCE_WO_COMPLETED',
    sourceHub: 'HUB_03',
    sourceModule: 'maintenance',
    entityType: 'maintenance_work_orders',
    entityId: wo.wo_number,
    outletId: wo.outlet_id,
    actorName,
    actorRole,
    title: `Maintenance Completed (${wo.wo_number})`,
    message: `Repair finalized (${totalCost.toLocaleString()} IDR posted to GL 6103) and asset restored to OPERATIONAL.`,
    severity: 'INFO',
    targetRole: 'FINANCE',
    payload: { woId: wo.id, totalCost },
  });

  return updated;
}

export function getMaintenanceModuleHealth() {
  const eq = (db.prepare(`SELECT COUNT(*) as c FROM maintenance_equipment`).get() as { c: number }).c;
  const openWo = (db.prepare(`SELECT COUNT(*) as c FROM maintenance_work_orders WHERE status IN ('OPEN','IN_PROGRESS')`).get() as { c: number }).c;
  const unpostedCompleted = (
    db.prepare(`SELECT COUNT(*) as c FROM maintenance_work_orders WHERE status = 'COMPLETED' AND total_cost_idr > 0 AND journal_entry_id IS NULL`).get() as { c: number }
  ).c;
  return {
    module: '03.11 Maintenance Management',
    status: unpostedCompleted === 0 && eq > 0 ? 'HEALTHY' : 'WARNING',
    totalEquipment: eq,
    openWorkOrders: openWo,
    unpostedCompletedOrders: unpostedCompleted,
  };
}

export function runMaintenanceAcceptanceSuite() {
  const tests: Array<{ name: string; pass: boolean; detail: string }> = [];
  const outlet = db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  if (!outlet) return { passed: 0, total: 1, tests: [{ name: 'Outlet prerequisite', pass: false, detail: 'No outlet available' }] };

  db.exec(`SAVEPOINT qa_maint`);
  try {
    const asset = createEquipmentAsset(
      { outlet_id: outlet.id, equipment_name: 'QA Combi Fryer', category: 'COOKING', pm_interval_days: 30, replacement_cost_idr: 25000000 },
      'QA Maint Bot',
      'OPERATIONS_MANAGER'
    ) as { id: number; asset_code: string };
    tests.push({ name: 'Create Equipment & PM Schedule', pass: Boolean(asset?.id), detail: `Asset ${asset.asset_code} created` });

    const wo = createWorkOrder(
      { equipment_id: asset.id, wo_type: 'CORRECTIVE', priority: 'CRITICAL', issue_summary: 'QA Ignition fault', labor_cost_idr: 300000, parts_cost_idr: 700000, downtime_hours: 1.5 },
      'QA Maint Bot',
      'OUTLET_MANAGER'
    ) as { id: number; wo_number: string };
    tests.push({ name: 'Open Critical Work Order & Downtime Log', pass: Boolean(wo?.id), detail: `Opened ${wo.wo_number}` });

    const done = completeAndPostWorkOrder(wo.id, { decision: 'COMPLETE', payment_account_code: '1101' }, 'QA Finance', 'FINANCE') as {
      status: string;
      journal_entry_id: number | null;
    };
    const je = db.prepare(`SELECT total_debit, total_credit, status FROM journal_entries WHERE id = ?`).get(done.journal_entry_id) as
      | { total_debit: number; total_credit: number; status: string }
      | undefined;
    tests.push({
      name: 'Complete WO & Balanced GL Posting (6103/1101)',
      pass: done.status === 'COMPLETED' && Boolean(je) && Math.abs(je!.total_debit - je!.total_credit) < 0.01,
      detail: `Status ${done.status}, JE #${done.journal_entry_id} (${je?.total_debit ?? 0} DR = CR)`,
    });
  } finally {
    db.exec(`ROLLBACK TO SAVEPOINT qa_maint`);
    db.exec(`RELEASE SAVEPOINT qa_maint`);
  }

  return {
    passed: tests.filter((t) => t.pass).length,
    total: tests.length,
    tests,
  };
}
