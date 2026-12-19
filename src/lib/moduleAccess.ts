export interface ModuleReadPermission {
  role_code: string;
  module_id: string;
  can_read: number;
}

const ROLE_ALIASES: Record<string, readonly string[]> = {
  MANAGEMENT: ['MANAGEMENT', 'COO', 'OPERATIONS_DIRECTOR', 'OPERATIONS_MANAGER'],
  OWNER: ['OWNER', 'SUPER_ADMIN', 'CEO'],
  FINANCE: ['FINANCE', 'CFO', 'FINANCE_MANAGER', 'COST_CONTROLLER'],
  OUTLET_MANAGER: ['OUTLET_MANAGER', 'REGIONAL_MANAGER', 'PRODUCTION_SUPERVISOR', 'KITCHEN_SUPERVISOR'],
  ANALYST: ['ANALYST', 'BUSINESS_ANALYST'],
};

export function canReadModule(
  roleCode: string,
  moduleId: string,
  permissions: readonly ModuleReadPermission[],
): boolean {
  if (roleCode === 'OWNER' || roleCode === 'SUPER_ADMIN') return true;
  if (roleCode === 'CASHIER' && moduleId === 'p1_command') return false;

  const exactPermission = permissions.find(
    (permission) => permission.role_code === roleCode && permission.module_id === moduleId,
  );
  if (exactPermission) return exactPermission.can_read === 1;

  for (const alias of ROLE_ALIASES[roleCode] ?? []) {
    const aliasPermission = permissions.find(
      (permission) => permission.role_code === alias && permission.module_id === moduleId,
    );
    if (aliasPermission) return aliasPermission.can_read === 1;
  }

  // Default-open for informational system module when no explicit RBAC row exists.
  if (moduleId === 'system_info') return true;

  return false;
}
