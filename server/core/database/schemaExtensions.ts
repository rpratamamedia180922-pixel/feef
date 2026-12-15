import { db } from '../../db.ts';

export const ENTERPRISE_ROLES_CATALOG = [
  { role_code: 'SUPER_ADMIN', role_name: 'Super Administrator', tier: 1, description: 'Full platform configuration, RBAC, backup & module health governance', outlet_scoped: 0 },
  { role_code: 'OWNER', role_name: 'Business Owner / Founder', tier: 1, description: 'Full executive, financial, expansion, capital & governance authority', outlet_scoped: 0 },
  { role_code: 'CEO', role_name: 'Chief Executive Officer', tier: 1, description: 'Executive command center, strategy, expansion & BI control', outlet_scoped: 0 },
  { role_code: 'COO', role_name: 'Chief Operating Officer', tier: 2, description: 'Multi-outlet operations, supply chain, KDS, maintenance & workforce control', outlet_scoped: 0 },
  { role_code: 'CFO', role_name: 'Chief Financial Officer', tier: 2, description: 'Full financial statements, GL, tax, CAPEX, treasury & investment approval', outlet_scoped: 0 },
  { role_code: 'MANAGEMENT', role_name: 'Executive Management', tier: 2, description: 'Consolidated cross-hub operational & commercial management', outlet_scoped: 0 },
  { role_code: 'FINANCE', role_name: 'Finance & Accounting Controller', tier: 3, description: 'Accounting GL, budgets, expenses, tax, payroll posting & period locks', outlet_scoped: 0 },
  { role_code: 'OPERATIONS_MANAGER', role_name: 'Operations Manager', tier: 3, description: 'Outlets, KDS, recipes, maintenance, waste & quality operations', outlet_scoped: 0 },
  { role_code: 'REGIONAL_MANAGER', role_name: 'Regional Outlet Manager', tier: 3, description: 'Multi-store oversight, staffing, checklists & outlet approvals', outlet_scoped: 1 },
  { role_code: 'OUTLET_MANAGER', role_name: 'Outlet Store Manager', tier: 4, description: 'Single-outlet POS shift supervision, inventory counts, staff & waste requests', outlet_scoped: 1 },
  { role_code: 'PROCUREMENT_OFFICER', role_name: 'Procurement Officer', tier: 4, description: 'Supplier RFQs, purchase requisitions, POs & vendor scorecards', outlet_scoped: 0 },
  { role_code: 'WAREHOUSE_STAFF', role_name: 'Warehouse & Logistics Staff', tier: 5, description: 'GRN receiving, FEFO batch picking, stock transfers & cycle counts', outlet_scoped: 1 },
  { role_code: 'CASHIER', role_name: 'POS Cashier', tier: 5, description: 'POS terminal checkout, shift open/close, receipts & customer lookup', outlet_scoped: 1 },
  { role_code: 'OPERATIONAL_STAFF', role_name: 'Kitchen & Store Crew', tier: 5, description: 'KDS bumping, prep batches, food temperature logs & maintenance tickets', outlet_scoped: 1 },
  { role_code: 'AUDITOR', role_name: 'Internal Auditor & Risk Officer', tier: 3, description: 'Read-only cross-hub inspection, fraud investigation, GL & audit log review', outlet_scoped: 0 },
  { role_code: 'ANALYST', role_name: 'BI & Financial Analyst', tier: 4, description: 'Forecasting, menu engineering, food cost variance, copilot & synthetic data lab', outlet_scoped: 0 },
] as const;

export const RBAC_MODULE_MATRIX_SEED: Array<{
  module_id: string;
  hub_code: string;
  label: string;
}> = [
  { module_id: 'executive', hub_code: 'HUB_01', label: '01.1 Executive Dashboard' },
  { module_id: 'strategy', hub_code: 'HUB_01', label: '01.2 Strategic Management' },
  { module_id: 'feasibility', hub_code: 'HUB_01', label: '01.3 Business Feasibility' },
  { module_id: 'commercial', hub_code: 'HUB_01', label: '01.4 Commercial Performance' },
  { module_id: 'risk', hub_code: 'HUB_01', label: '01.5 Scenario & Risk' },
  { module_id: 'governance_bi', hub_code: 'HUB_01', label: '01.6 Corporate Governance & BI' },
  { module_id: 'pos', hub_code: 'HUB_02', label: '02.1 POS & Cashier' },
  { module_id: 'pos_orders', hub_code: 'HUB_02', label: '02.2 Order Management' },
  { module_id: 'product_menu', hub_code: 'HUB_02', label: '02.3 Product & Menu' },
  { module_id: 'pos_payments', hub_code: 'HUB_02', label: '02.4 Payment & Settlement' },
  { module_id: 'promotions', hub_code: 'HUB_02', label: '02.5 Promotion & Campaign' },
  { module_id: 'crm', hub_code: 'HUB_02', label: '02.6 Customer 360' },
  { module_id: 'sales_channels', hub_code: 'HUB_02', label: '02.7 Sales Channels' },
  { module_id: 'tx_control', hub_code: 'HUB_02', label: '02.8 Transaction Control' },
  { module_id: 'operations', hub_code: 'HUB_03', label: '03.1 Outlet Management' },
  { module_id: 'workforce', hub_code: 'HUB_03', label: '03.2 Workforce' },
  { module_id: 'kds', hub_code: 'HUB_03', label: '03.3 Kitchen Display' },
  { module_id: 'production_plan', hub_code: 'HUB_03', label: '03.4 Production Planning' },
  { module_id: 'recipe_bom', hub_code: 'HUB_03', label: '03.5 Recipe & BOM' },
  { module_id: 'inventory', hub_code: 'HUB_03', label: '03.6 Inventory' },
  { module_id: 'warehouse', hub_code: 'HUB_03', label: '03.7 Warehouse' },
  { module_id: 'procurement', hub_code: 'HUB_03', label: '03.8 Procurement & Supplier' },
  { module_id: 'food_qa', hub_code: 'HUB_03', label: '03.9 Food Safety & QA' },
  { module_id: 'distribution', hub_code: 'HUB_03', label: '03.10 Distribution' },
  { module_id: 'maintenance', hub_code: 'HUB_03', label: '03.11 Maintenance Management' },
  { module_id: 'waste_yield', hub_code: 'HUB_03', label: '03.12 Waste & Yield' },
  { module_id: 'expansion_ops', hub_code: 'HUB_03', label: '03.13 Outlet Expansion Operations' },
  { module_id: 'costengine', hub_code: 'HUB_04', label: '04.1 Cost & Margin' },
  { module_id: 'budget', hub_code: 'HUB_04', label: '04.2 Budget' },
  { module_id: 'expenses', hub_code: 'HUB_04', label: '04.3 Expense Management' },
  { module_id: 'accounting', hub_code: 'HUB_04', label: '04.4 Accounting & GL' },
  { module_id: 'statements', hub_code: 'HUB_04', label: '04.5 Financial Statements' },
  { module_id: 'treasury', hub_code: 'HUB_04', label: '04.6 Treasury & Cash' },
  { module_id: 'capital', hub_code: 'HUB_04', label: '04.7 CAPEX, Fixed Assets & Debt' },
  { module_id: 'tax', hub_code: 'HUB_04', label: '04.8 Tax' },
  { module_id: 'valuation', hub_code: 'HUB_04', label: '04.9 Investment & Valuation' },
  { module_id: 'bi_forecast', hub_code: 'HUB_05', label: '05.1 AI Demand Forecasting' },
  { module_id: 'food_cost', hub_code: 'HUB_05', label: '05.2 Food Cost Variance Intelligence' },
  { module_id: 'menu_engineering', hub_code: 'HUB_05', label: '05.3 Menu Engineering Intelligence' },
  { module_id: 'fraud_risk', hub_code: 'HUB_05', label: '05.4 Fraud & Anomaly Detection' },
  { module_id: 'expansion', hub_code: 'HUB_05', label: '05.5 Expansion Intelligence' },
  { module_id: 'procure_intel', hub_code: 'HUB_05', label: '05.6 Procurement Intelligence' },
  { module_id: 'recipe_intel', hub_code: 'HUB_05', label: '05.7 Recipe & BOM Intelligence' },
  { module_id: 'customer_intel', hub_code: 'HUB_05', label: '05.8 Customer Intelligence' },
  { module_id: 'workforce_intel', hub_code: 'HUB_05', label: '05.9 Workforce Intelligence' },
  { module_id: 'bi_control', hub_code: 'HUB_05', label: '05.10 Executive BI' },
  { module_id: 'ai_copilot', hub_code: 'HUB_05', label: '05.11 AI Operations Copilot' },
  { module_id: 'module_health', hub_code: 'SHARED', label: 'S.1 Module Health & Control Center' },
  { module_id: 'approvals', hub_code: 'SHARED', label: 'S.2 Approval Center' },
  { module_id: 'admin', hub_code: 'SHARED', label: 'S.3 RBAC, Audit & Governance' },
  { module_id: 'synthetic', hub_code: 'SHARED', label: 'S.4 Synthetic Data Lab' },
  { module_id: 'reports', hub_code: 'SHARED', label: 'S.5 Reports, Backup & Settings' },
];

export function initSchemaExtensions() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rbac_roles (
      role_code TEXT PRIMARY KEY,
      role_name TEXT NOT NULL,
      tier INTEGER NOT NULL DEFAULT 3,
      description TEXT NOT NULL DEFAULT '',
      outlet_scoped INTEGER NOT NULL DEFAULT 0,
      is_system INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rbac_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role_code TEXT NOT NULL,
      hub_code TEXT NOT NULL,
      module_id TEXT NOT NULL,
      can_read INTEGER NOT NULL DEFAULT 1,
      can_create INTEGER NOT NULL DEFAULT 0,
      can_update INTEGER NOT NULL DEFAULT 0,
      can_approve INTEGER NOT NULL DEFAULT 0,
      can_admin INTEGER NOT NULL DEFAULT 0,
      outlet_scope TEXT NOT NULL DEFAULT 'ALL',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(role_code, module_id)
    );

    CREATE TABLE IF NOT EXISTS platform_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notification_code TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'INFO',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      target_role TEXT NOT NULL DEFAULT 'ALL',
      target_outlet_id INTEGER,
      hub_code TEXT NOT NULL DEFAULT 'SHARED',
      module_id TEXT NOT NULL DEFAULT 'executive',
      entity_type TEXT DEFAULT '',
      entity_id TEXT DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      read_by TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_domain_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      source_hub TEXT NOT NULL,
      source_module TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      outlet_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 03.11 Maintenance Management
    CREATE TABLE IF NOT EXISTS maintenance_equipment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      equipment_name TEXT NOT NULL,
      category TEXT NOT NULL,
      brand_model TEXT NOT NULL DEFAULT '',
      serial_no TEXT NOT NULL DEFAULT '',
      install_date TEXT NOT NULL,
      warranty_until TEXT DEFAULT '',
      pm_interval_days INTEGER NOT NULL DEFAULT 30,
      last_service_date TEXT DEFAULT '',
      next_service_date TEXT NOT NULL,
      criticality TEXT NOT NULL DEFAULT 'HIGH',
      status TEXT NOT NULL DEFAULT 'OPERATIONAL',
      replacement_cost_idr REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      is_synthetic INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_code TEXT NOT NULL UNIQUE,
      equipment_id INTEGER NOT NULL,
      outlet_id INTEGER NOT NULL,
      task_title TEXT NOT NULL,
      frequency_days INTEGER NOT NULL DEFAULT 30,
      next_due_date TEXT NOT NULL,
      assigned_to TEXT NOT NULL DEFAULT 'Facilities Team',
      estimated_cost_idr REAL NOT NULL DEFAULT 350000,
      active INTEGER NOT NULL DEFAULT 1,
      last_completed_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS maintenance_work_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wo_number TEXT NOT NULL UNIQUE,
      equipment_id INTEGER NOT NULL,
      outlet_id INTEGER NOT NULL,
      wo_type TEXT NOT NULL DEFAULT 'CORRECTIVE',
      priority TEXT NOT NULL DEFAULT 'HIGH',
      issue_summary TEXT NOT NULL,
      spare_parts_json TEXT NOT NULL DEFAULT '[]',
      labor_cost_idr REAL NOT NULL DEFAULT 0,
      parts_cost_idr REAL NOT NULL DEFAULT 0,
      total_cost_idr REAL NOT NULL DEFAULT 0,
      downtime_hours REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN',
      requested_by TEXT NOT NULL,
      approved_by TEXT DEFAULT '',
      assigned_technician TEXT DEFAULT '',
      completed_at TEXT DEFAULT '',
      journal_entry_id INTEGER,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_downtime_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      equipment_id INTEGER NOT NULL,
      outlet_id INTEGER NOT NULL,
      work_order_id INTEGER,
      started_at TEXT NOT NULL,
      ended_at TEXT DEFAULT '',
      downtime_hours REAL NOT NULL DEFAULT 0,
      impact_level TEXT NOT NULL DEFAULT 'PARTIAL',
      estimated_lost_sales_idr REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT ''
    );

    -- 04.3 Expense Management
    CREATE TABLE IF NOT EXISTS expense_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_number TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      expense_date TEXT NOT NULL,
      period_ym TEXT NOT NULL,
      category_code TEXT NOT NULL,
      account_code TEXT NOT NULL DEFAULT '6104',
      vendor_name TEXT NOT NULL,
      description TEXT NOT NULL,
      amount_idr REAL NOT NULL,
      tax_idr REAL NOT NULL DEFAULT 0,
      total_idr REAL NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
      receipt_ref TEXT NOT NULL DEFAULT '',
      budget_checked INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
      requested_by TEXT NOT NULL,
      approved_by TEXT DEFAULT '',
      approved_at TEXT DEFAULT '',
      rejected_reason TEXT DEFAULT '',
      journal_entry_id INTEGER,
      is_synthetic INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recurring_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      template_code TEXT NOT NULL UNIQUE,
      outlet_id INTEGER NOT NULL,
      category_code TEXT NOT NULL,
      account_code TEXT NOT NULL DEFAULT '6102',
      vendor_name TEXT NOT NULL,
      description TEXT NOT NULL,
      amount_idr REAL NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'MONTHLY',
      day_of_month INTEGER NOT NULL DEFAULT 5,
      next_run_date TEXT NOT NULL,
      auto_approve INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      last_generated_at TEXT DEFAULT ''
    );

    -- 03.13 Outlet Expansion Operations
    CREATE TABLE IF NOT EXISTS expansion_opening_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_code TEXT NOT NULL UNIQUE,
      proposed_outlet_id INTEGER NOT NULL,
      linked_outlet_id INTEGER,
      workstream TEXT NOT NULL,
      task_title TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      owner_role TEXT NOT NULL,
      due_date TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'HIGH',
      status TEXT NOT NULL DEFAULT 'PENDING',
      completion_pct INTEGER NOT NULL DEFAULT 0,
      evidence_note TEXT DEFAULT '',
      completed_at TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- S.1 Module Health Control Center History
    CREATE TABLE IF NOT EXISTS module_health_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_code TEXT NOT NULL UNIQUE,
      triggered_by TEXT NOT NULL,
      overall_score_pct REAL NOT NULL,
      total_modules INTEGER NOT NULL,
      verified_modules INTEGER NOT NULL,
      degraded_modules INTEGER NOT NULL,
      failed_modules INTEGER NOT NULL,
      scenarios_passed INTEGER NOT NULL,
      scenarios_total INTEGER NOT NULL,
      summary_json TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- S.6 Database Backup & Integrity Verification
    CREATE TABLE IF NOT EXISTS db_backup_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_code TEXT NOT NULL UNIQUE,
      file_path TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      integrity_status TEXT NOT NULL,
      table_count INTEGER NOT NULL,
      verified_restore INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedRbacDefaults();
  seedMissingDomainBaselines();
}

function seedRbacDefaults() {
  const insRole = db.prepare(`
    INSERT OR IGNORE INTO rbac_roles (role_code, role_name, tier, description, outlet_scoped, is_system, active)
    VALUES (?, ?, ?, ?, ?, 1, 1)
  `);
  for (const r of ENTERPRISE_ROLES_CATALOG) {
    insRole.run(r.role_code, r.role_name, r.tier, r.description, r.outlet_scoped);
  }

  const existingPermCount = (db.prepare(`SELECT COUNT(*) as c FROM rbac_permissions`).get() as { c: number }).c;
  if (existingPermCount > 0) return;

  const insPerm = db.prepare(`
    INSERT OR IGNORE INTO rbac_permissions (role_code, hub_code, module_id, can_read, can_create, can_update, can_approve, can_admin, outlet_scope)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.transaction(() => {
    for (const r of ENTERPRISE_ROLES_CATALOG) {
      for (const m of RBAC_MODULE_MATRIX_SEED) {
        let canRead = 1;
        let canCreate = 0;
        let canUpdate = 0;
        let canApprove = 0;
        let canAdmin = 0;
        const scope = r.outlet_scoped ? 'ASSIGNED_OUTLET' : 'ALL';

        if (r.role_code === 'SUPER_ADMIN' || r.role_code === 'OWNER') {
          canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1; canAdmin = 1;
        } else if (r.role_code === 'CEO') {
          canRead = 1; canCreate = 1; canUpdate = 1; canApprove = 1; canAdmin = m.hub_code === 'HUB_01' ? 1 : 0;
        } else if (r.role_code === 'COO' || r.role_code === 'MANAGEMENT') {
          canRead = 1;
          canCreate = m.hub_code !== 'HUB_04' || m.module_id === 'expenses' ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['HUB_01', 'HUB_02', 'HUB_03', 'HUB_05', 'SHARED'].includes(m.hub_code) ? 1 : 0;
          canAdmin = m.module_id === 'operations' || m.module_id === 'module_health' ? 1 : 0;
        } else if (r.role_code === 'CFO' || r.role_code === 'FINANCE') {
          canRead = 1;
          canCreate = ['HUB_04', 'HUB_01', 'HUB_05'].includes(m.hub_code) || m.module_id === 'procurement' ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['HUB_04', 'HUB_01'].includes(m.hub_code) || ['procurement', 'expenses', 'approvals'].includes(m.module_id) ? 1 : 0;
          canAdmin = r.role_code === 'CFO' && m.hub_code === 'HUB_04' ? 1 : 0;
        } else if (r.role_code === 'OPERATIONS_MANAGER' || r.role_code === 'REGIONAL_MANAGER') {
          canRead = ['HUB_01', 'HUB_02', 'HUB_03', 'HUB_05', 'SHARED'].includes(m.hub_code) || m.module_id === 'expenses' ? 1 : 0;
          canCreate = m.hub_code === 'HUB_03' || m.module_id === 'expenses' || m.module_id === 'pos' ? 1 : 0;
          canUpdate = canCreate;
          canApprove = m.hub_code === 'HUB_03' || m.module_id === 'approvals' ? 1 : 0;
        } else if (r.role_code === 'OUTLET_MANAGER') {
          canRead = ['HUB_02', 'HUB_03', 'HUB_05', 'SHARED'].includes(m.hub_code) || ['executive', 'expenses', 'costengine'].includes(m.module_id) ? 1 : 0;
          canCreate = ['pos', 'pos_orders', 'operations', 'kds', 'inventory', 'waste_yield', 'maintenance', 'expenses', 'workforce', 'procurement'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
          canApprove = ['operations', 'waste_yield', 'workforce', 'tx_control'].includes(m.module_id) ? 1 : 0;
        } else if (r.role_code === 'PROCUREMENT_OFFICER') {
          canRead = ['procurement', 'inventory', 'warehouse', 'recipe_bom', 'procure_intel', 'approvals', 'module_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['procurement', 'warehouse'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
        } else if (r.role_code === 'WAREHOUSE_STAFF') {
          canRead = ['inventory', 'warehouse', 'distribution', 'procurement', 'waste_yield', 'food_qa', 'module_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['inventory', 'warehouse', 'distribution', 'waste_yield'].includes(m.module_id) ? 1 : 0;
          canUpdate = canCreate;
        } else if (r.role_code === 'CASHIER') {
          canRead = ['pos', 'pos_orders', 'pos_payments', 'crm', 'product_menu', 'promotions', 'module_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['pos', 'pos_orders', 'pos_payments', 'crm'].includes(m.module_id) ? 1 : 0;
          canUpdate = ['pos', 'pos_orders'].includes(m.module_id) ? 1 : 0;
        } else if (r.role_code === 'OPERATIONAL_STAFF') {
          canRead = ['kds', 'production_plan', 'food_qa', 'recipe_bom', 'inventory', 'maintenance', 'waste_yield', 'workforce', 'module_health'].includes(m.module_id) ? 1 : 0;
          canCreate = ['kds', 'food_qa', 'maintenance', 'waste_yield', 'workforce'].includes(m.module_id) ? 1 : 0;
          canUpdate = ['kds', 'maintenance'].includes(m.module_id) ? 1 : 0;
        } else if (r.role_code === 'AUDITOR') {
          canRead = 1;
          canCreate = ['fraud_risk'].includes(m.module_id) ? 1 : 0;
          canUpdate = ['fraud_risk'].includes(m.module_id) ? 1 : 0;
        } else if (r.role_code === 'ANALYST') {
          canRead = ['HUB_01', 'HUB_05', 'SHARED'].includes(m.hub_code) || ['costengine', 'valuation', 'statements'].includes(m.module_id) ? 1 : 0;
          canCreate = ['HUB_05', 'risk', 'synthetic'].includes(m.hub_code) || m.module_id === 'synthetic' ? 1 : 0;
          canUpdate = canCreate;
        }

        insPerm.run(r.role_code, m.hub_code, m.module_id, canRead, canCreate, canUpdate, canApprove, canAdmin, scope);
      }
    }
  })();
}

function seedMissingDomainBaselines() {
  const outletRows = db.prepare(`SELECT id, code, name FROM outlets ORDER BY id ASC LIMIT 5`).all() as Array<{ id: number; code: string; name: string }>;
  if (outletRows.length === 0) return;
  const o1 = outletRows[0].id;
  const o2 = outletRows[1]?.id ?? o1;
  const today = new Date().toISOString().slice(0, 10);
  const periodYm = today.slice(0, 7);

  // 1. Maintenance Equipment & Work Orders
  const eqCount = (db.prepare(`SELECT COUNT(*) as c FROM maintenance_equipment`).get() as { c: number }).c;
  if (eqCount === 0) {
    db.transaction(() => {
      const insEq = db.prepare(`
        INSERT INTO maintenance_equipment (asset_code, outlet_id, equipment_name, category, brand_model, serial_no, install_date, warranty_until, pm_interval_days, last_service_date, next_service_date, criticality, status, replacement_cost_idr, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const eq1 = Number(insEq.run('EQ-001', o1, 'Double-Vat Gas Fryer #1', 'COOKING', 'Pitco SG14', 'PT-88412', '2025-02-01', '2027-02-01', 30, '2026-11-20', '2026-12-20', 'CRITICAL', 'OPERATIONAL', 38500000, 'Main crispy chicken station fryer').lastInsertRowid);
      const eq2 = Number(insEq.run('EQ-002', o1, 'Walk-in Chiller Compressor', 'REFRIGERATION', 'Bitzer EcoLine 4HP', 'BZ-44109', '2025-02-01', '2028-02-01', 30, '2026-11-15', '2026-12-15', 'CRITICAL', 'NEEDS_SERVICE', 62000000, 'Temperature fluctuation watched +0.8C').lastInsertRowid);
      const eq3 = Number(insEq.run('EQ-003', o2, 'Combi Steam Oven', 'COOKING', 'Rational iCombi Pro', 'RT-19204', '2025-06-10', '2027-06-10', 45, '2026-11-28', '2027-01-12', 'HIGH', 'OPERATIONAL', 94000000, 'Primary roasting & bun warm station').lastInsertRowid);
      const eq4 = Number(insEq.run('EQ-004', o2, 'POS Dual-Screen Terminal + Thermal Printer', 'POS_IT', 'Sunmi T2s + Epson TM-T82', 'SM-99201', '2025-06-10', '2027-06-10', 90, '2026-10-10', '2027-01-08', 'HIGH', 'OPERATIONAL', 14500000, 'Front counter lane 1').lastInsertRowid);

      const insSch = db.prepare(`
        INSERT INTO maintenance_schedules (schedule_code, equipment_id, outlet_id, task_title, frequency_days, next_due_date, assigned_to, estimated_cost_idr, active, last_completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      insSch.run('PM-001', eq1, o1, 'Thermostat calibration & oil drain valve check', 30, '2026-12-20', 'Tech Support Jakarta', 450000, '2026-11-20');
      insSch.run('PM-002', eq2, o1, 'Evaporator coil cleaning & refrigerant pressure audit', 30, '2026-12-15', 'ColdChain Vendor', 850000, '2026-11-15');
      insSch.run('PM-003', eq3, o2, 'Boiler descaling & door gasket seal test', 45, '2027-01-12', 'Rational Certified Partner', 1200000, '2026-11-28');

      const insWo = db.prepare(`
        INSERT INTO maintenance_work_orders (wo_number, equipment_id, outlet_id, wo_type, priority, issue_summary, spare_parts_json, labor_cost_idr, parts_cost_idr, total_cost_idr, downtime_hours, status, requested_by, approved_by, assigned_technician, completed_at, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insWo.run('WO-2026-001', eq2, o1, 'CORRECTIVE', 'HIGH', 'Chiller condenser fan vibration & +1.2C drift during peak', JSON.stringify([{ part: 'Condenser Fan Motor 120W', qty: 1, cost_idr: 1150000 }]), 450000, 1150000, 1600000, 2.5, 'OPEN', 'Andi Pratama', '', 'ColdChain Vendor', '', 'Awaiting technician dispatch approval');
      insWo.run('WO-2026-002', eq4, o2, 'PREVENTIVE', 'MEDIUM', 'Routine POS thermal printhead cleaning & UPS battery check', JSON.stringify([]), 250000, 0, 250000, 0.5, 'COMPLETED', 'Sari Dewi', 'Budi Hartono', 'IT Support Team', today, 'Completed during pre-opening');

      db.prepare(`
        INSERT INTO maintenance_downtime_logs (equipment_id, outlet_id, work_order_id, started_at, ended_at, downtime_hours, impact_level, estimated_lost_sales_idr, notes)
        VALUES (?, ?, 1, ?, '', 2.5, 'PARTIAL', 1250000, 'Temporary backup chest freezer active')
      `).run(eq2, o1, `${today}T09:00:00Z`);
    })();
  }

  // 2. Expense Requests & Recurring Templates
  const expCount = (db.prepare(`SELECT COUNT(*) as c FROM expense_requests`).get() as { c: number }).c;
  if (expCount === 0) {
    db.transaction(() => {
      const insExp = db.prepare(`
        INSERT INTO expense_requests (expense_number, outlet_id, expense_date, period_ym, category_code, account_code, vendor_name, description, amount_idr, tax_idr, total_idr, payment_method, receipt_ref, budget_checked, status, requested_by, approved_by, approved_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
      `);
      insExp.run('EXP-2026-001', o1, today, periodYm, 'UTILITIES', '6103', 'PLN Persero', 'Monthly outlet electricity & cold-room surge tariff', 4800000, 0, 4800000, 'BANK_TRANSFER', 'INV-PLN-1226', 'APPROVED', 'Andi Pratama', 'Budi Hartono', today);
      insExp.run('EXP-2026-002', o2, today, periodYm, 'MARKETING', '6104', 'Local GrabAds Promo Co-op', 'Holiday bundle banner & hyperlocal boost', 3200000, 352000, 3552000, 'BANK_TRANSFER', 'INV-GA-883', 'PENDING_APPROVAL', 'Maya Kusuma', '', '');

      db.prepare(`
        INSERT INTO recurring_expenses (template_code, outlet_id, category_code, account_code, vendor_name, description, amount_idr, frequency, day_of_month, next_run_date, auto_approve, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'MONTHLY', ?, ?, ?, 1)
      `).run('REC-RENT-01', o1, 'RENT', '6102', 'PT Graha Retail Nusantara', 'Monthly outlet retail lease installment', 25000000, 1, `${periodYm}-01`, 0);
      db.prepare(`
        INSERT INTO recurring_expenses (template_code, outlet_id, category_code, account_code, vendor_name, description, amount_idr, frequency, day_of_month, next_run_date, auto_approve, active)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'MONTHLY', ?, ?, ?, 1)
      `).run('REC-PEST-01', o1, 'FACILITIES', '6103', 'Rentokil Indonesia', 'Monthly HACCP food-grade pest control visit', 1100000, 15, `${periodYm}-15`, 1);
    })();
  }

  // 3. 03.13 Outlet Expansion Operations Opening Checklist
  const expOpsCount = (db.prepare(`SELECT COUNT(*) as c FROM expansion_opening_tasks`).get() as { c: number }).c;
  if (expOpsCount === 0) {
    const sites = db.prepare(`SELECT id, code, name FROM expansion_proposed_outlets ORDER BY id ASC LIMIT 2`).all() as Array<{ id: number; code: string; name: string }>;
    if (sites.length > 0) {
      const insTask = db.prepare(`
        INSERT INTO expansion_opening_tasks (task_code, proposed_outlet_id, workstream, task_title, owner_name, owner_role, due_date, priority, status, completion_pct, evidence_note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insTask.run('OPEN-001', sites[0].id, 'LICENSING', 'SLF, NIB OSS & BPOM / Halal outlet permit verification', 'Dewi Anggraini', 'MANAGEMENT', '2027-01-15', 'CRITICAL', 'COMPLETED', 100, 'OSS & Halal zoning clearance uploaded');
      insTask.run('OPEN-002', sites[0].id, 'EQUIPMENT', 'Kitchen hood exhaust, fryer gas line & chiller commissioning', 'Rudi Santoso', 'OPERATIONS_MANAGER', '2027-01-25', 'HIGH', 'IN_PROGRESS', 65, 'Gas line pressure tested; awaiting hood balance check');
      insTask.run('OPEN-003', sites[0].id, 'STAFFING', 'Hire & certify 10 crew + 1 Store Manager (Food Safety L2)', 'Nadia Putri', 'OUTLET_MANAGER', '2027-02-01', 'HIGH', 'IN_PROGRESS', 50, '6 crew offers signed');
      insTask.run('OPEN-004', sites[0].id, 'INVENTORY_IT', 'POS terminal activation, KDS pairing & initial safety stock transfer', 'Budi Hartono', 'FINANCE', '2027-02-10', 'HIGH', 'PENDING', 0, 'Pending dry-run test');
    }
  }

  // 4. Platform Notifications & Baseline Audit Log
  const notifCount = (db.prepare(`SELECT COUNT(*) as c FROM platform_notifications`).get() as { c: number }).c;
  if (notifCount === 0) {
    const insNotif = db.prepare(`
      INSERT INTO platform_notifications (notification_code, category, severity, title, message, target_role, target_outlet_id, hub_code, module_id, entity_type, entity_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insNotif.run('NTF-001', 'MAINTENANCE', 'HIGH', 'Chiller Preventive Maintenance Due', 'Walk-in Chiller Compressor (EQ-002) at Outlet 1 shows +1.2C variance & WO-2026-001 open.', 'ALL', o1, 'HUB_03', 'maintenance', 'maintenance_work_orders', 'WO-2026-001');
    insNotif.run('NTF-002', 'EXPENSE', 'MEDIUM', 'Operational Expense Pending Approval', 'EXP-2026-002 (IDR 3,552,000) awaiting Finance / Owner authorization.', 'FINANCE', o2, 'HUB_04', 'expenses', 'expense_requests', 'EXP-2026-002');
    insNotif.run('NTF-003', 'GOVERNANCE', 'INFO', '5-Hub Enterprise Architecture Ready', 'Module Health & Integration Control Center active for automated verification.', 'ALL', null, 'SHARED', 'module_health', 'system', 'FEEF-2.0');
  }

  const auditCount = (db.prepare(`SELECT COUNT(*) as c FROM audit_logs`).get() as { c: number }).c;
  if (auditCount === 0) {
    db.prepare(`
      INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
      VALUES ('System Bootstrap', 'SUPER_ADMIN', 'INIT_ENTERPRISE_PLATFORM', 'organizations', '1', '{"version":"2.0","hubs":5,"roles":16}')
    `).run();
  }
}
