import type express from 'express';
import { db } from '../../db.ts';
import { recordFraudAccessEvent } from '../../fraudEngine.ts';

export type PermissionAction = 'read' | 'create' | 'update' | 'approve' | 'admin';

const ROLE_ALIASES: Record<string, string[]> = {
  MANAGEMENT: ['MANAGEMENT', 'COO', 'OPERATIONS_DIRECTOR', 'OPERATIONS_MANAGER'],
  OWNER: ['OWNER', 'SUPER_ADMIN', 'CEO'],
  FINANCE: ['FINANCE', 'CFO', 'FINANCE_MANAGER', 'COST_CONTROLLER'],
  OUTLET_MANAGER: ['OUTLET_MANAGER', 'REGIONAL_MANAGER', 'PRODUCTION_SUPERVISOR', 'KITCHEN_SUPERVISOR'],
  ANALYST: ['ANALYST', 'BUSINESS_ANALYST'],
};

export function getActorFromRequest(req: express.Request) {
  const actorName = ((req.headers['x-actor-name'] as string) || (req.headers['x-feef-actor'] as string) || 'Hendra Wijaya').trim();
  const actorRole = ((req.headers['x-actor-role'] as string) || (req.headers['x-feef-role'] as string) || 'OWNER').trim().toUpperCase();
  const outletScopeRaw = (req.headers['x-outlet-scope'] as string | undefined) || (req.headers['x-feef-outlet'] as string | undefined);
  const actorOutletId = outletScopeRaw && Number.isFinite(Number(outletScopeRaw)) ? Number(outletScopeRaw) : null;
  return { actorName, actorRole, actorOutletId };
}

export function isRoleAuthorizedByList(actorRole: string, allowed: string[]): boolean {
  if (actorRole === 'SUPER_ADMIN' || actorRole === 'OWNER') return true;
  if (allowed.includes(actorRole)) return true;
  // Enterprise role hierarchy compatibility across 26 P1 roles
  if (actorRole === 'CEO' && (allowed.includes('OWNER') || allowed.includes('MANAGEMENT'))) return true;
  if ((actorRole === 'COO' || actorRole === 'OPERATIONS_DIRECTOR') && (allowed.includes('MANAGEMENT') || allowed.includes('OPERATIONS_MANAGER'))) return true;
  if (actorRole === 'CFO' && (allowed.includes('FINANCE') || allowed.includes('FINANCE_MANAGER') || allowed.includes('MANAGEMENT'))) return true;
  if ((actorRole === 'FINANCE_MANAGER' || actorRole === 'COST_CONTROLLER') && allowed.includes('FINANCE')) return true;
  if (actorRole === 'OPERATIONS_MANAGER' && (allowed.includes('MANAGEMENT') || allowed.includes('OUTLET_MANAGER'))) return true;
  if (actorRole === 'REGIONAL_MANAGER' && allowed.includes('OUTLET_MANAGER')) return true;
  if (actorRole === 'PROCUREMENT_MANAGER' && (allowed.includes('PROCUREMENT_OFFICER') || allowed.includes('OUTLET_MANAGER') || allowed.includes('MANAGEMENT'))) return true;
  if (actorRole === 'PROCUREMENT_OFFICER' && allowed.includes('OUTLET_MANAGER')) return true;
  if (actorRole === 'HR_MANAGER' && (allowed.includes('MANAGEMENT') || allowed.includes('WORKFORCE_PLANNER'))) return true;
  if (actorRole === 'WORKFORCE_PLANNER' && allowed.includes('OUTLET_MANAGER')) return true;
  if (actorRole === 'INVENTORY_MANAGER' && (allowed.includes('OUTLET_MANAGER') || allowed.includes('WAREHOUSE_STAFF'))) return true;
  if ((actorRole === 'PRODUCTION_SUPERVISOR' || actorRole === 'KITCHEN_SUPERVISOR') && (allowed.includes('OPERATIONAL_STAFF') || allowed.includes('OUTLET_MANAGER'))) return true;
  if (actorRole === 'WAREHOUSE_STAFF' && allowed.includes('OPERATIONAL_STAFF')) return true;
  if (actorRole === 'BUSINESS_ANALYST' && allowed.includes('ANALYST')) return true;
  return false;
}

export function checkModulePermission(roleCode: string, moduleId: string, action: PermissionAction): boolean {
  if (roleCode === 'SUPER_ADMIN' || roleCode === 'OWNER') return true;
  const row = db
    .prepare(`SELECT can_read, can_create, can_update, can_approve, can_admin FROM rbac_permissions WHERE role_code = ? AND module_id = ?`)
    .get(roleCode, moduleId) as
    | { can_read: number; can_create: number; can_update: number; can_approve: number; can_admin: number }
    | undefined;

  if (!row) {
    // Fallback to legacy role aliases if a sub-module isn't explicitly mapped yet
    const fallbackRoles = ROLE_ALIASES[roleCode] ?? [];
    for (const alt of fallbackRoles) {
      const altRow = db
        .prepare(`SELECT can_read, can_create, can_update, can_approve, can_admin FROM rbac_permissions WHERE role_code = ? AND module_id = ?`)
        .get(alt, moduleId) as
        | { can_read: number; can_create: number; can_update: number; can_approve: number; can_admin: number }
        | undefined;
      if (altRow) {
        return evalPermRow(altRow, action);
      }
    }
    return false;
  }
  return evalPermRow(row, action);
}

function evalPermRow(
  row: { can_read: number; can_create: number; can_update: number; can_approve: number; can_admin: number },
  action: PermissionAction
): boolean {
  if (action === 'read') return row.can_read === 1;
  if (action === 'create') return row.can_create === 1;
  if (action === 'update') return row.can_update === 1;
  if (action === 'approve') return row.can_approve === 1;
  if (action === 'admin') return row.can_admin === 1;
  return false;
}

export function requirePermission(moduleId: string, action: PermissionAction) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const { actorName, actorRole } = getActorFromRequest(req);
    if (!checkModulePermission(actorRole, moduleId, action)) {
      recordFraudAccessEvent({
        event_type: 'UNAUTHORIZED_403',
        actor_name: actorName,
        actor_role: actorRole,
        endpoint_or_target: req.originalUrl || req.path,
        reason: `Blocked HTTP 403 by DB RBAC Matrix: missing '${action}' permission on module '${moduleId}'`,
      });
      return res.status(403).json({
        error: `Role '${actorRole}' lacks '${action.toUpperCase()}' permission for module '${moduleId}'.`,
      });
    }
    next();
  };
}

export function listRbacRolesAndPermissions() {
  const roles = db.prepare(`SELECT * FROM rbac_roles WHERE active = 1 ORDER BY tier ASC, role_code ASC`).all();
  const permissions = db.prepare(`SELECT * FROM rbac_permissions ORDER BY hub_code ASC, module_id ASC, role_code ASC`).all();
  const users = db.prepare(`SELECT id, name, email, role, outlet_id, active FROM users ORDER BY id ASC`).all();
  return { roles, permissions, users };
}

export function upsertRbacPermission(input: {
  role_code: string;
  hub_code: string;
  module_id: string;
  can_read: boolean;
  can_create: boolean;
  can_update: boolean;
  can_approve: boolean;
  can_admin: boolean;
  outlet_scope?: string;
}) {
  db.prepare(`
    INSERT INTO rbac_permissions (role_code, hub_code, module_id, can_read, can_create, can_update, can_approve, can_admin, outlet_scope, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(role_code, module_id) DO UPDATE SET
      can_read = excluded.can_read,
      can_create = excluded.can_create,
      can_update = excluded.can_update,
      can_approve = excluded.can_approve,
      can_admin = excluded.can_admin,
      outlet_scope = excluded.outlet_scope,
      updated_at = datetime('now')
  `).run(
    input.role_code,
    input.hub_code,
    input.module_id,
    input.can_read ? 1 : 0,
    input.can_create ? 1 : 0,
    input.can_update ? 1 : 0,
    input.can_approve ? 1 : 0,
    input.can_admin ? 1 : 0,
    input.outlet_scope || 'ALL'
  );
  return db
    .prepare(`SELECT * FROM rbac_permissions WHERE role_code = ? AND module_id = ?`)
    .get(input.role_code, input.module_id);
}
