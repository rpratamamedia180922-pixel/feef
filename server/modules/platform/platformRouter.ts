import express from 'express';
import { db } from '../../db.ts';
import {
  getActorFromRequest,
  isRoleAuthorizedByList,
  listRbacRolesAndPermissions,
  requirePermission,
  upsertRbacPermission,
} from '../../core/security/rbac.ts';
import { emitPlatformEvent, getPlatformRealtimeStats } from '../../core/events/platformRealtime.ts';
import {
  createVerifiedDatabaseBackup,
  listDatabaseBackups,
  runDatabaseIntegrityCheck,
  verifyBackupSnapshotRestore,
} from '../../core/database/backupService.ts';
import { decidePurchaseRequisition, approvePurchaseOrder } from '../../procurementEngine.ts';
import { approveEnterpriseJournal, decideBudgetApproval } from '../../financeEngine.ts';
import { approveOrRejectWaste } from '../../inventoryEngine.ts';
import { decideLeaveRequest } from '../../hrEngine.ts';
import { transitionRecipeWorkflow } from '../../recipeBomEngine.ts';
import { transitionExpansionApproval } from '../../expansionEngine.ts';
import { decideExpenseRequest } from '../expenses/expenseEngine.ts';
import { completeAndPostWorkOrder } from '../maintenance/maintenanceEngine.ts';

export interface UnifiedApprovalItem {
  key: string;
  domain: 'PROCUREMENT_PR' | 'PROCUREMENT_PO' | 'EXPENSE' | 'MAINTENANCE_WO' | 'BUDGET' | 'JOURNAL' | 'WASTE' | 'HR_LEAVE' | 'RECIPE_BOM' | 'EXPANSION_SITE';
  entityId: number;
  refNumber: string;
  hubCode: string;
  moduleId: string;
  title: string;
  summary: string;
  amountIdr: number;
  requestedBy: string;
  createdAt: string;
  requiredRoles: string[];
}

export function getUnifiedApprovals(): UnifiedApprovalItem[] {
  const items: UnifiedApprovalItem[] = [];

  const prs = db
    .prepare(`SELECT id, pr_number, department, reason, estimated_total_idr, requested_by, created_at FROM purchase_requisitions WHERE status IN ('PENDING','PENDING_APPROVAL') ORDER BY id DESC`)
    .all() as Array<{ id: number; pr_number: string; department: string; reason: string; estimated_total_idr: number; requested_by: string; created_at: string }>;
  for (const r of prs) {
    items.push({
      key: `PR-${r.id}`,
      domain: 'PROCUREMENT_PR',
      entityId: r.id,
      refNumber: r.pr_number,
      hubCode: 'HUB_03',
      moduleId: 'procurement',
      title: `Purchase Requisition ${r.pr_number}`,
      summary: `${r.department} — ${r.reason}`,
      amountIdr: Number(r.estimated_total_idr || 0),
      requestedBy: r.requested_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'COO', 'CFO'],
    });
  }

  const pos = db
    .prepare(`SELECT id, po_number, notes, total_idr, requested_by, order_date as created_at, required_approval_role FROM purchase_orders WHERE approval_status = 'PENDING' AND fulfillment_status != 'CANCELLED' ORDER BY id DESC`)
    .all() as Array<{ id: number; po_number: string; notes: string; total_idr: number; requested_by: string; created_at: string; required_approval_role: string }>;
  for (const r of pos) {
    items.push({
      key: `PO-${r.id}`,
      domain: 'PROCUREMENT_PO',
      entityId: r.id,
      refNumber: r.po_number,
      hubCode: 'HUB_03',
      moduleId: 'procurement',
      title: `Purchase Order ${r.po_number}`,
      summary: r.notes || `Requires ${r.required_approval_role}`,
      amountIdr: Number(r.total_idr || 0),
      requestedBy: r.requested_by || 'Procurement',
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'CFO', r.required_approval_role || 'MANAGEMENT'],
    });
  }

  const exps = db
    .prepare(`SELECT id, expense_number, vendor_name, description, total_idr, requested_by, created_at FROM expense_requests WHERE status = 'PENDING_APPROVAL' ORDER BY id DESC`)
    .all() as Array<{ id: number; expense_number: string; vendor_name: string; description: string; total_idr: number; requested_by: string; created_at: string }>;
  for (const r of exps) {
    items.push({
      key: `EXP-${r.id}`,
      domain: 'EXPENSE',
      entityId: r.id,
      refNumber: r.expense_number,
      hubCode: 'HUB_04',
      moduleId: 'expenses',
      title: `Expense Request ${r.expense_number}`,
      summary: `${r.vendor_name} — ${r.description}`,
      amountIdr: Number(r.total_idr || 0),
      requestedBy: r.requested_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'FINANCE', 'CFO', 'MANAGEMENT'],
    });
  }

  const wos = db
    .prepare(`SELECT id, wo_number, issue_summary, total_cost_idr, requested_by, created_at FROM maintenance_work_orders WHERE status IN ('OPEN','IN_PROGRESS') ORDER BY id DESC`)
    .all() as Array<{ id: number; wo_number: string; issue_summary: string; total_cost_idr: number; requested_by: string; created_at: string }>;
  for (const r of wos) {
    items.push({
      key: `WO-${r.id}`,
      domain: 'MAINTENANCE_WO',
      entityId: r.id,
      refNumber: r.wo_number,
      hubCode: 'HUB_03',
      moduleId: 'maintenance',
      title: `Maintenance Work Order ${r.wo_number}`,
      summary: r.issue_summary,
      amountIdr: Number(r.total_cost_idr || 0),
      requestedBy: r.requested_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'MANAGEMENT', 'OPERATIONS_MANAGER', 'OUTLET_MANAGER', 'FINANCE'],
    });
  }

  const budgets = db
    .prepare(`SELECT id, budget_code, budget_name, period_ym, total_budget_idr, created_by, created_at FROM financial_budgets WHERE status IN ('DRAFT','PENDING_APPROVAL') ORDER BY id DESC`)
    .all() as Array<{ id: number; budget_code: string; budget_name: string; period_ym: string; total_budget_idr: number; created_by: string; created_at: string }>;
  for (const r of budgets) {
    items.push({
      key: `BUD-${r.id}`,
      domain: 'BUDGET',
      entityId: r.id,
      refNumber: r.budget_code,
      hubCode: 'HUB_04',
      moduleId: 'budget',
      title: `Budget Approval ${r.budget_code}`,
      summary: `${r.budget_name} (${r.period_ym})`,
      amountIdr: Number(r.total_budget_idr || 0),
      requestedBy: r.created_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'FINANCE', 'CFO'],
    });
  }

  const journals = db
    .prepare(`SELECT id, entry_number, description, total_debit, created_by, created_at FROM journal_entries WHERE status = 'DRAFT' OR approval_status = 'PENDING' ORDER BY id DESC`)
    .all() as Array<{ id: number; entry_number: string; description: string; total_debit: number; created_by: string; created_at: string }>;
  for (const r of journals) {
    items.push({
      key: `JE-${r.id}`,
      domain: 'JOURNAL',
      entityId: r.id,
      refNumber: r.entry_number,
      hubCode: 'HUB_04',
      moduleId: 'accounting',
      title: `Journal Entry ${r.entry_number}`,
      summary: r.description,
      amountIdr: Number(r.total_debit || 0),
      requestedBy: r.created_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'FINANCE', 'CFO'],
    });
  }

  const wastes = db
    .prepare(`SELECT id, waste_number, reason_code, waste_cost_idr, recorded_by, created_at FROM waste_records WHERE status = 'PENDING' ORDER BY id DESC`)
    .all() as Array<{ id: number; waste_number: string; reason_code: string; waste_cost_idr: number; recorded_by: string; created_at: string }>;
  for (const r of wastes) {
    items.push({
      key: `WST-${r.id}`,
      domain: 'WASTE',
      entityId: r.id,
      refNumber: r.waste_number,
      hubCode: 'HUB_03',
      moduleId: 'waste_yield',
      title: `Waste Write-Off ${r.waste_number}`,
      summary: `Reason: ${r.reason_code}`,
      amountIdr: Number(r.waste_cost_idr || 0),
      requestedBy: r.recorded_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONS_MANAGER', 'FINANCE'],
    });
  }

  const leaves = db
    .prepare(`SELECT lr.id, lr.leave_code, lr.leave_type, lr.start_date, lr.end_date, lr.requested_by, lr.created_at, e.name as full_name FROM leave_requests lr JOIN employees e ON lr.employee_id = e.id WHERE lr.status = 'PENDING' ORDER BY lr.id DESC`)
    .all() as Array<{ id: number; leave_code: string; leave_type: string; start_date: string; end_date: string; requested_by: string; created_at: string; full_name: string }>;
  for (const r of leaves) {
    items.push({
      key: `LV-${r.id}`,
      domain: 'HR_LEAVE',
      entityId: r.id,
      refNumber: r.leave_code,
      hubCode: 'HUB_03',
      moduleId: 'workforce',
      title: `Leave Request ${r.leave_code}`,
      summary: `${r.full_name} · ${r.leave_type} (${r.start_date} -> ${r.end_date})`,
      amountIdr: 0,
      requestedBy: r.requested_by || r.full_name,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'MANAGEMENT', 'OUTLET_MANAGER', 'OPERATIONS_MANAGER'],
    });
  }

  const recipes = db
    .prepare(`SELECT id, recipe_code, recipe_name, version_code, standard_food_cost_idr, created_by, created_at FROM recipe_versions WHERE workflow_stage IN ('REVIEW','FINANCE_CHECK') ORDER BY id DESC`)
    .all() as Array<{ id: number; recipe_code: string; recipe_name: string; version_code: string; standard_food_cost_idr: number; created_by: string; created_at: string }>;
  for (const r of recipes) {
    items.push({
      key: `RCP-${r.id}`,
      domain: 'RECIPE_BOM',
      entityId: r.id,
      refNumber: `${r.recipe_code || r.id}-${r.version_code}`,
      hubCode: 'HUB_03',
      moduleId: 'recipe_bom',
      title: `Recipe BOM Approval ${r.recipe_name}`,
      summary: `Version ${r.version_code} awaiting approval`,
      amountIdr: Number(r.standard_food_cost_idr || 0),
      requestedBy: r.created_by,
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'MANAGEMENT', 'FINANCE', 'OPERATIONS_MANAGER'],
    });
  }

  const sites = db
    .prepare(`SELECT id, code, name, city, approval_status, rent_idr_monthly, created_at FROM expansion_proposed_outlets WHERE approval_status IN ('DRAFT','UNDER_REVIEW','PENDING_REVIEW','CONDITIONAL') ORDER BY id DESC`)
    .all() as Array<{ id: number; code: string; name: string; city: string; approval_status: string; rent_idr_monthly: number; created_at: string }>;
  for (const r of sites) {
    items.push({
      key: `EXP-SITE-${r.id}`,
      domain: 'EXPANSION_SITE',
      entityId: r.id,
      refNumber: r.code,
      hubCode: 'HUB_05',
      moduleId: 'expansion',
      title: `Expansion Gate ${r.code} (${r.name})`,
      summary: `${r.city} · Status: ${r.approval_status}`,
      amountIdr: Number(r.rent_idr_monthly || 0),
      requestedBy: 'Expansion Team',
      createdAt: r.created_at,
      requiredRoles: ['OWNER', 'CEO', 'CFO', 'MANAGEMENT'],
    });
  }

  return items;
}

export function createPlatformRouter() {
  const router = express.Router();

  // S.2 Unified Approval Center
  router.get('/approvals', (_req, res) => {
    try {
      const items = getUnifiedApprovals();
      res.json({ totalPending: items.length, items });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load unified approvals.' });
    }
  });

  router.post('/approvals/decide', (req, res) => {
    const { domain, entityId, decision, note } = req.body as {
      domain: UnifiedApprovalItem['domain'];
      entityId: number;
      decision: 'APPROVE' | 'REJECT';
      note?: string;
    };
    const { actorName, actorRole } = getActorFromRequest(req);
    if (!domain || !entityId || !decision) {
      return res.status(400).json({ error: 'domain, entityId, and decision are required.' });
    }

    const items = getUnifiedApprovals();
    const target = items.find((i) => i.domain === domain && i.entityId === Number(entityId));
    const allowedRoles = target?.requiredRoles ?? ['OWNER', 'MANAGEMENT', 'FINANCE'];
    if (!isRoleAuthorizedByList(actorRole, allowedRoles)) {
      return res.status(403).json({
        error: `Role '${actorRole}' is not authorized to decide ${domain}. Required: ${allowedRoles.join(', ')}`,
      });
    }

    try {
      let result: unknown;
      if (domain === 'PROCUREMENT_PR') {
        result = decidePurchaseRequisition({ requisition_id: Number(entityId), decision, reason: note || '' }, actorName, actorRole);
      } else if (domain === 'PROCUREMENT_PO') {
        result = approvePurchaseOrder(Number(entityId), decision, note || '', actorName, actorRole);
      } else if (domain === 'EXPENSE') {
        result = decideExpenseRequest(Number(entityId), decision, note || '', actorName, actorRole);
      } else if (domain === 'MAINTENANCE_WO') {
        result = completeAndPostWorkOrder(Number(entityId), { decision: decision === 'APPROVE' ? 'COMPLETE' : 'REJECT', resolution_notes: note }, actorName, actorRole);
      } else if (domain === 'BUDGET') {
        result = decideBudgetApproval(Number(entityId), decision, note || '', actorName, actorRole);
      } else if (domain === 'JOURNAL') {
        result = approveEnterpriseJournal(Number(entityId), decision, actorName, actorRole, note || '');
      } else if (domain === 'WASTE') {
        result = approveOrRejectWaste({ waste_id: Number(entityId), action: decision, actorName, actorRole });
      } else if (domain === 'HR_LEAVE') {
        result = decideLeaveRequest(Number(entityId), decision, actorName, actorRole);
      } else if (domain === 'RECIPE_BOM') {
        result = transitionRecipeWorkflow(Number(entityId), decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', note || '', actorName, actorRole);
      } else if (domain === 'EXPANSION_SITE') {
        result = transitionExpansionApproval({
          siteId: Number(entityId),
          targetStatus: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          decisionNotes: note || 'Decided via Approval Center',
          supportingEvidenceRef: 'S2_APPROVAL_CENTER',
          actorName,
          actorRole,
        });
      } else {
        return res.status(400).json({ error: `Unsupported approval domain: ${domain}` });
      }

      emitPlatformEvent({
        eventType: `UNIFIED_APPROVAL_${decision}`,
        sourceHub: 'SHARED',
        sourceModule: 'approvals',
        entityType: domain,
        entityId: String(entityId),
        actorName,
        actorRole,
        title: `Approval ${decision} (${domain})`,
        message: `${actorName} (${actorRole}) marked ${domain} #${entityId} as ${decision}.`,
        severity: 'INFO',
        targetRole: 'ALL',
      });

      return res.json({ ok: true, result });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Approval dispatch failed.' });
    }
  });

  // S.4 Global Notification Center & Real-Time Event Log
  router.get('/notifications', (req, res) => {
    const { actorRole, actorOutletId } = getActorFromRequest(req);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit || 40)));
    const notifications = db
      .prepare(
        `SELECT * FROM platform_notifications
         WHERE (target_role = 'ALL' OR target_role = ? OR ? IN ('SUPER_ADMIN','OWNER','CEO'))
           AND (? IS NULL OR target_outlet_id IS NULL OR target_outlet_id = ?)
         ORDER BY id DESC LIMIT ?`
      )
      .all(actorRole, actorRole, actorOutletId, actorOutletId, limit);

    const unreadCount = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM platform_notifications
           WHERE is_read = 0
             AND (target_role = 'ALL' OR target_role = ? OR ? IN ('SUPER_ADMIN','OWNER','CEO'))`
        )
        .get(actorRole, actorRole) as { c: number }
    ).c;

    const events = db.prepare(`SELECT * FROM platform_domain_events ORDER BY id DESC LIMIT 30`).all();
    res.json({
      unreadCount,
      notifications,
      recentEvents: events,
      realtimeStats: getPlatformRealtimeStats(),
    });
  });

  router.post('/notifications/mark-read', (req, res) => {
    const { notificationId } = (req.body || {}) as { notificationId?: number };
    const { actorName } = getActorFromRequest(req);
    if (notificationId) {
      db.prepare(`UPDATE platform_notifications SET is_read = 1, read_by = ? WHERE id = ?`).run(actorName, Number(notificationId));
    } else {
      db.prepare(`UPDATE platform_notifications SET is_read = 1, read_by = ? WHERE is_read = 0`).run(actorName);
    }
    res.json({ ok: true });
  });

  // S.3 Configurable RBAC Matrix
  router.get('/rbac', (_req, res) => {
    res.json(listRbacRolesAndPermissions());
  });

  router.put('/rbac/permission', requirePermission('admin', 'admin'), (req, res) => {
    const { role_code, hub_code, module_id, can_read, can_create, can_update, can_approve, can_admin, outlet_scope } = req.body as {
      role_code: string;
      hub_code: string;
      module_id: string;
      can_read: boolean;
      can_create: boolean;
      can_update: boolean;
      can_approve: boolean;
      can_admin: boolean;
      outlet_scope?: string;
    };
    if (!role_code || !module_id || !hub_code) {
      return res.status(400).json({ error: 'role_code, hub_code, and module_id are required.' });
    }
    const { actorName, actorRole } = getActorFromRequest(req);
    const updated = upsertRbacPermission({ role_code, hub_code, module_id, can_read, can_create, can_update, can_approve, can_admin, outlet_scope });
    emitPlatformEvent({
      eventType: 'RBAC_PERMISSION_UPDATED',
      sourceHub: 'SHARED',
      sourceModule: 'admin',
      entityType: 'rbac_permissions',
      entityId: `${role_code}:${module_id}`,
      actorName,
      actorRole,
      title: `RBAC Matrix Updated (${role_code})`,
      message: `Updated ${module_id} access rights for ${role_code}.`,
      severity: 'MEDIUM',
      targetRole: 'OWNER',
    });
    res.json({ ok: true, permission: updated });
  });

  // S.6 Backup & Integrity Verification
  router.get('/backup', (_req, res) => {
    res.json(listDatabaseBackups());
  });

  router.post('/backup', requirePermission('reports', 'admin'), (req, res) => {
    const { notes } = (req.body || {}) as { notes?: string };
    const { actorName, actorRole } = getActorFromRequest(req);
    const created = createVerifiedDatabaseBackup(actorName, actorRole, notes || 'Admin backup snapshot');
    res.status(201).json({ ok: true, backup: created });
  });

  router.post('/backup/:id/verify', requirePermission('reports', 'admin'), (req, res) => {
    const { actorName, actorRole } = getActorFromRequest(req);
    try {
      const result = verifyBackupSnapshotRestore(Number(req.params.id), actorName, actorRole);
      res.json({ ok: true, result });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Snapshot not found' });
    }
  });

  router.get('/integrity-check', (_req, res) => {
    res.json(runDatabaseIntegrityCheck());
  });

  return router;
}
