import { db } from '../../db.ts';

export const INDUSTRY_SIM_MODULE_ID = 'industry_sim';

export function initIndustrySimSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS synthetic_industry_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_id TEXT NOT NULL UNIQUE,
      template_name TEXT NOT NULL,
      industry_category TEXT NOT NULL,
      business_concept TEXT NOT NULL,
      description TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0.0',
      currency TEXT NOT NULL DEFAULT 'IDR',
      country TEXT NOT NULL DEFAULT 'Indonesia',
      is_custom INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      definition_json TEXT NOT NULL,
      validation_status TEXT NOT NULL DEFAULT 'VALID' CHECK(validation_status IN ('VALID','INVALID')),
      created_by TEXT NOT NULL DEFAULT 'FEEF System',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS synthetic_provenance_registry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id TEXT NOT NULL UNIQUE,
      dataset_name TEXT NOT NULL,
      dataset_version INTEGER NOT NULL DEFAULT 1,
      template_id TEXT NOT NULL,
      template_version TEXT NOT NULL DEFAULT '1.0.0',
      business_concept TEXT NOT NULL DEFAULT '',
      scenario TEXT NOT NULL DEFAULT 'BASE',
      seed INTEGER NOT NULL DEFAULT 42,
      generation_mode TEXT NOT NULL DEFAULT 'FULL_BUSINESS',
      simulation_period TEXT NOT NULL DEFAULT '',
      outlet_count INTEGER NOT NULL DEFAULT 1,
      target_primary_tx INTEGER NOT NULL DEFAULT 0,
      actual_primary_tx INTEGER NOT NULL DEFAULT 0,
      total_db_rows INTEGER NOT NULL DEFAULT 0,
      source_classification TEXT NOT NULL DEFAULT 'SYNTHETIC',
      generation_engine_version TEXT NOT NULL DEFAULT 'FEEF-USIM-v2.0',
      shocks_json TEXT NOT NULL DEFAULT '[]',
      hub_counts_json TEXT NOT NULL DEFAULT '{}',
      reconciliation_json TEXT NOT NULL DEFAULT '{}',
      profile_applied INTEGER NOT NULL DEFAULT 0,
      profile_backup_json TEXT,
      created_by TEXT NOT NULL DEFAULT 'Operator',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS synthetic_custom_shocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shock_code TEXT NOT NULL UNIQUE,
      shock_name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      affected_domain TEXT NOT NULL CHECK(affected_domain IN ('INGREDIENT_COST','SALES_VOLUME','PAYROLL','RENT','DELIVERY_COMMISSION','SUPPLIER_DELAY','WASTE_RATE','OUTLET_DOWNTIME','PAYMENT_FAILURE','CUSTOMER_CHURN')),
      affected_entities TEXT NOT NULL DEFAULT 'ALL',
      impact_magnitude_pct REAL NOT NULL,
      recovery_behavior TEXT NOT NULL DEFAULT 'GRADUAL_LINEAR' CHECK(recovery_behavior IN ('IMMEDIATE','GRADUAL_LINEAR','PERSISTENT')),
      simulation_version TEXT NOT NULL DEFAULT 'v1.0',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_syn_prov_tpl ON synthetic_provenance_registry(template_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_syn_prov_batch ON synthetic_provenance_registry(batch_id);
  `);

  seedIndustrySimRbac();
}

function seedIndustrySimRbac() {
  const allRoles = db.prepare(`SELECT role_code, outlet_scoped FROM rbac_roles WHERE active = 1`).all() as Array<{
    role_code: string;
    outlet_scoped: number;
  }>;

  const insPerm = db.prepare(`
    INSERT INTO rbac_permissions (role_code, hub_code, module_id, can_read, can_create, can_update, can_approve, can_admin, outlet_scope)
    VALUES (?, 'HUB_01', ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(role_code, module_id) DO UPDATE SET
      can_read = excluded.can_read,
      can_create = excluded.can_create,
      can_update = excluded.can_update,
      can_approve = excluded.can_approve,
      can_admin = excluded.can_admin,
      outlet_scope = excluded.outlet_scope
  `);

  db.transaction(() => {
    for (const r of allRoles) {
      const code = r.role_code;
      const scope = r.outlet_scoped ? 'ASSIGNED_OUTLET' : 'ALL';
      let canRead = 0;
      let canCreate = 0;
      let canUpdate = 0;
      let canApprove = 0;
      let canAdmin = 0;

      if (['SUPER_ADMIN', 'OWNER', 'CEO'].includes(code)) {
        canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1; canAdmin = 1;
      } else if (['COO', 'CFO', 'MANAGEMENT', 'FINANCE', 'OPERATIONS_DIRECTOR', 'FINANCE_MANAGER'].includes(code)) {
        canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1; canAdmin = 0;
      } else if (['ANALYST', 'BUSINESS_ANALYST', 'COST_CONTROLLER', 'OPERATIONS_MANAGER', 'REGIONAL_MANAGER', 'OUTLET_MANAGER', 'AUDITOR'].includes(code)) {
        canRead = 1;
        canCreate = ['ANALYST', 'BUSINESS_ANALYST', 'COST_CONTROLLER', 'OPERATIONS_MANAGER'].includes(code) ? 1 : 0;
        canUpdate = ['ANALYST', 'BUSINESS_ANALYST'].includes(code) ? 1 : 0;
      }

      insPerm.run(code, INDUSTRY_SIM_MODULE_ID, canRead, canCreate, canUpdate, canApprove, canAdmin, scope);
    }
  })();
}
