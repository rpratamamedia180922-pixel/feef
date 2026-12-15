import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';

function genTaskCode() {
  return `OPEN-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function getExpansionOpsOverview(proposedOutletId?: number | null) {
  const sites = db
    .prepare(`SELECT id, code, name, city, district, approval_status, target_opening_month, linked_outlet_id FROM expansion_proposed_outlets ORDER BY id ASC`)
    .all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    district: string;
    approval_status: string;
    target_opening_month: number;
    linked_outlet_id: number | null;
  }>;

  const targetSiteId = proposedOutletId || sites[0]?.id || null;
  const tasksSql = targetSiteId
    ? `SELECT eot.*, epo.code as site_code, epo.name as site_name FROM expansion_opening_tasks eot JOIN expansion_proposed_outlets epo ON eot.proposed_outlet_id = epo.id WHERE eot.proposed_outlet_id = ? ORDER BY eot.due_date ASC, eot.id ASC`
    : `SELECT eot.*, epo.code as site_code, epo.name as site_name FROM expansion_opening_tasks eot JOIN expansion_proposed_outlets epo ON eot.proposed_outlet_id = epo.id ORDER BY eot.due_date ASC, eot.id ASC`;
  const tasks = targetSiteId ? db.prepare(tasksSql).all(targetSiteId) : db.prepare(tasksSql).all();

  const typedTasks = tasks as Array<{ status: string; completion_pct: number; workstream: string }>;
  const avgReadinessPct =
    typedTasks.length > 0 ? Number((typedTasks.reduce((s, t) => s + Number(t.completion_pct || 0), 0) / typedTasks.length).toFixed(1)) : 0;

  return {
    sites,
    selectedSiteId: targetSiteId,
    kpis: {
      totalSitesInPipeline: sites.length,
      totalTasks: tasks.length,
      completedTasks: typedTasks.filter((t) => t.status === 'COMPLETED').length,
      inProgressTasks: typedTasks.filter((t) => t.status === 'IN_PROGRESS').length,
      avgReadinessPct,
      launchReady: typedTasks.length > 0 && avgReadinessPct >= 90,
    },
    tasks,
  };
}

export function createExpansionOpeningTask(
  input: {
    proposed_outlet_id: number;
    workstream: 'LICENSING' | 'CONSTRUCTION' | 'EQUIPMENT' | 'STAFFING' | 'INVENTORY_IT' | 'MARKETING';
    task_title: string;
    owner_name: string;
    owner_role?: string;
    due_date: string;
    priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  },
  actorName: string,
  actorRole: string
) {
  const site = db.prepare(`SELECT id, code, name, linked_outlet_id FROM expansion_proposed_outlets WHERE id = ?`).get(input.proposed_outlet_id) as
    | { id: number; code: string; name: string; linked_outlet_id: number | null }
    | undefined;
  if (!site) throw new Error('Proposed expansion site not found.');
  if (!input.task_title?.trim()) throw new Error('Task title is required.');

  const taskCode = genTaskCode();
  const res = db
    .prepare(
      `INSERT INTO expansion_opening_tasks (task_code, proposed_outlet_id, linked_outlet_id, workstream, task_title, owner_name, owner_role, due_date, priority, status, completion_pct)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0)`
    )
    .run(
      taskCode,
      site.id,
      site.linked_outlet_id,
      input.workstream || 'EQUIPMENT',
      input.task_title.trim(),
      input.owner_name || actorName,
      input.owner_role || 'OPERATIONS_MANAGER',
      input.due_date || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      input.priority || 'HIGH'
    );

  emitPlatformEvent({
    eventType: 'EXPANSION_OPENING_TASK_CREATED',
    sourceHub: 'HUB_03',
    sourceModule: 'expansion_ops',
    entityType: 'expansion_opening_tasks',
    entityId: taskCode,
    actorName,
    actorRole,
    title: `Pre-Opening Task Added (${site.code})`,
    message: `${taskCode}: ${input.task_title.trim()}`,
    severity: 'INFO',
    targetRole: 'OPERATIONS_MANAGER',
  });

  return db.prepare(`SELECT * FROM expansion_opening_tasks WHERE id = ?`).get(res.lastInsertRowid);
}

export function updateExpansionOpeningTask(
  taskId: number,
  input: { status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED'; completion_pct?: number; evidence_note?: string },
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM expansion_opening_tasks WHERE id = ?`).get(taskId) as
    | { id: number; task_code: string; task_title: string; status: string; completion_pct: number }
    | undefined;
  if (!row) throw new Error('Opening task not found.');

  const nextStatus = input.status || row.status;
  const nextPct = nextStatus === 'COMPLETED' ? 100 : Math.max(0, Math.min(100, Number(input.completion_pct ?? row.completion_pct)));
  const completedAt = nextStatus === 'COMPLETED' ? new Date().toISOString().slice(0, 10) : '';

  db.prepare(
    `UPDATE expansion_opening_tasks SET status = ?, completion_pct = ?, evidence_note = COALESCE(?, evidence_note), completed_at = ? WHERE id = ?`
  ).run(nextStatus, nextPct, input.evidence_note ?? null, completedAt, row.id);

  emitPlatformEvent({
    eventType: 'EXPANSION_OPENING_TASK_UPDATED',
    sourceHub: 'HUB_03',
    sourceModule: 'expansion_ops',
    entityType: 'expansion_opening_tasks',
    entityId: row.task_code,
    actorName,
    actorRole,
    title: `Opening Checklist Updated (${row.task_code})`,
    message: `${row.task_title} -> ${nextStatus} (${nextPct}%)`,
    severity: nextStatus === 'BLOCKED' ? 'HIGH' : 'INFO',
    targetRole: 'COO',
  });

  return db.prepare(`SELECT * FROM expansion_opening_tasks WHERE id = ?`).get(row.id);
}

export function getExpansionOpsHealth() {
  const total = (db.prepare(`SELECT COUNT(*) as c FROM expansion_opening_tasks`).get() as { c: number }).c;
  const blocked = (db.prepare(`SELECT COUNT(*) as c FROM expansion_opening_tasks WHERE status = 'BLOCKED'`).get() as { c: number }).c;
  return {
    module: '03.13 Outlet Expansion Operations',
    status: blocked === 0 && total > 0 ? 'HEALTHY' : 'WARNING',
    totalTasks: total,
    blockedTasks: blocked,
  };
}

export function runExpansionOpsAcceptanceSuite() {
  const tests: Array<{ name: string; pass: boolean; detail: string }> = [];
  const site = db.prepare(`SELECT id FROM expansion_proposed_outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  if (!site) return { passed: 0, total: 1, tests: [{ name: 'Proposed site exists', pass: false, detail: 'No proposed expansion site' }] };

  db.exec(`SAVEPOINT qa_expops`);
  try {
    const task = createExpansionOpeningTask(
      { proposed_outlet_id: site.id, workstream: 'EQUIPMENT', task_title: 'QA Fire Suppression Inspection', owner_name: 'QA Ops', due_date: '2027-02-01' },
      'QA Ops',
      'OPERATIONS_MANAGER'
    ) as { id: number; task_code: string };
    const done = updateExpansionOpeningTask(task.id, { status: 'COMPLETED', evidence_note: 'Certificate signed' }, 'QA Ops', 'OPERATIONS_MANAGER') as {
      status: string;
      completion_pct: number;
    };
    tests.push({
      name: 'Pre-Opening Task Creation & Completion',
      pass: done.status === 'COMPLETED' && done.completion_pct === 100,
      detail: `${task.task_code} -> COMPLETED (100%)`,
    });
  } finally {
    db.exec(`ROLLBACK TO SAVEPOINT qa_expops`);
    db.exec(`RELEASE SAVEPOINT qa_expops`);
  }
  return { passed: tests.filter((t) => t.pass).length, total: tests.length, tests };
}
