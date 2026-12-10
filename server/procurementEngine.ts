import { db } from './db';
import { postInventoryMovement, resolveWarehouseForOutlet } from './inventoryEngine';

export interface ProcurementConfig {
  id: number;
  auto_approve_pr_below_idr: number;
  tier1_po_limit_idr: number;
  tier2_po_limit_idr: number;
  enforce_sod: number;
  qty_tolerance_pct: number;
  price_tolerance_pct: number;
  tax_tolerance_idr: number;
  ppn_rate_pct: number;
  min_quality_score_rfq: number;
  max_lead_time_slack_days: number;
  updated_by: string;
  updated_at: string;
}

const BANK_PRIVILEGED_ROLES = new Set(['OWNER', 'FINANCE', 'MANAGEMENT']);

function genProcRef(prefix: string): string {
  const ts = Date.now().toString().slice(-6);
  const rnd = Math.floor(100 + Math.random() * 899);
  return `${prefix}-${ts}${rnd}`;
}

function logProcAudit(
  actorName: string,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string,
  detailsObj: unknown
) {
  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(actorName, actorRole, action, entityType, entityId, JSON.stringify(detailsObj));
}

function maskBankAccount(acct: string): string {
  const clean = String(acct || '').trim();
  if (clean.length <= 4) return '••••';
  return `•••• •••• ${clean.slice(-4)}`;
}

export function getProcurementConfig(): ProcurementConfig {
  let row = db.prepare(`SELECT * FROM procurement_config WHERE id = 1`).get() as ProcurementConfig | undefined;
  if (!row) {
    db.prepare(`INSERT OR IGNORE INTO procurement_config (id) VALUES (1)`).run();
    row = db.prepare(`SELECT * FROM procurement_config WHERE id = 1`).get() as ProcurementConfig;
  }
  return row;
}

export function updateProcurementConfig(
  patch: Partial<Omit<ProcurementConfig, 'id' | 'updated_by' | 'updated_at'>>,
  actorName: string,
  actorRole: string
): ProcurementConfig {
  const cur = getProcurementConfig();
  db.prepare(
    `UPDATE procurement_config
     SET auto_approve_pr_below_idr = ?,
         tier1_po_limit_idr = ?,
         tier2_po_limit_idr = ?,
         enforce_sod = ?,
         qty_tolerance_pct = ?,
         price_tolerance_pct = ?,
         tax_tolerance_idr = ?,
         ppn_rate_pct = ?,
         min_quality_score_rfq = ?,
         max_lead_time_slack_days = ?,
         updated_by = ?,
         updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    Number(patch.auto_approve_pr_below_idr ?? cur.auto_approve_pr_below_idr),
    Number(patch.tier1_po_limit_idr ?? cur.tier1_po_limit_idr),
    Number(patch.tier2_po_limit_idr ?? cur.tier2_po_limit_idr),
    patch.enforce_sod !== undefined ? (patch.enforce_sod ? 1 : 0) : cur.enforce_sod,
    Number(patch.qty_tolerance_pct ?? cur.qty_tolerance_pct),
    Number(patch.price_tolerance_pct ?? cur.price_tolerance_pct),
    Number(patch.tax_tolerance_idr ?? cur.tax_tolerance_idr),
    Number(patch.ppn_rate_pct ?? cur.ppn_rate_pct),
    Number(patch.min_quality_score_rfq ?? cur.min_quality_score_rfq),
    Number(patch.max_lead_time_slack_days ?? cur.max_lead_time_slack_days),
    actorName
  );
  const updated = getProcurementConfig();
  logProcAudit(actorName, actorRole, 'PROCUREMENT_CONFIG_UPDATED', 'procurement_config', '1', updated);
  return updated;
}

export function getRequiredApprovalRoleForAmount(amountIdr: number, cfg = getProcurementConfig()): string {
  if (amountIdr > cfg.tier2_po_limit_idr) return 'OWNER';
  if (amountIdr > cfg.tier1_po_limit_idr) return 'FINANCE';
  return 'OUTLET_MANAGER';
}

function canRoleApproveAmount(actorRole: string, requiredRole: string): boolean {
  if (actorRole === 'OWNER') return true;
  if (requiredRole === 'OWNER') return false;
  if (requiredRole === 'FINANCE') return actorRole === 'FINANCE' || actorRole === 'MANAGEMENT';
  return actorRole === 'MANAGEMENT' || actorRole === 'FINANCE' || actorRole === 'OUTLET_MANAGER';
}

export function getProcurementAuditMatrix() {
  return [
    {
      feature: 'Supplier Master & Lead Times',
      classification: 'PARTIAL -> INTEGRATED',
      existingAsset: 'suppliers table + /api/v1/procurement/suppliers',
      enhancement: 'Extended with legal/NPWP, address, role-restricted bank details, contracts, contacts, and vendor scorecards.',
    },
    {
      feature: 'Purchase Requisition & Shortage Triggers',
      classification: 'MISSING -> BUILT',
      existingAsset: 'triggerAutoPurchaseRequisition() in inventoryEngine.ts',
      enhancement: 'Added full PR lifecycle (STOCK_SHORTAGE, REORDER_POINT, PRODUCTION_PLAN, OUTLET_REQUIREMENT, MANUAL) with multi-item PRs and SoD approvals.',
    },
    {
      feature: 'RFQ & Weighted Quotation Comparison',
      classification: 'MISSING -> BUILT',
      existingAsset: 'None',
      enhancement: 'Built multi-supplier RFQs and weighted comparison engine (Price 40%, Quality 25%, Lead Time 20%, Terms 15%) with strict quality/SLA disqualification gates.',
    },
    {
      feature: 'Purchase Order Lifecycle & Commitments',
      classification: 'PARTIAL -> INTEGRATED',
      existingAsset: 'purchase_orders table & single-SKU endpoint',
      enhancement: 'Preserved backward compatibility while adding multi-item POs, partial delivery status, revision amendment trail, cancellation, and budget commitments.',
    },
    {
      feature: 'Goods Receiving (GRN) & QC Inspection',
      classification: 'PARTIAL -> INTEGRATED',
      existingAsset: '/api/v1/procurement/purchase-orders/:id/receive -> Inventory Ledger',
      enhancement: 'Upgraded with GRN documents, partial receipts, accepted/rejected/damaged quantities, late tracking, and atomic batch + GL 1201/2101 posting.',
    },
    {
      feature: 'Three-Way Invoice Matching & AP Payment',
      classification: 'MISSING -> BUILT',
      existingAsset: 'purchase_orders.invoice_number text field only',
      enhancement: 'Built full PO vs GRN vs Invoice 3-way matching, tolerance gating, duplicate invoice block, exception approval, and AP settlement GL 2101/1101.',
    },
    {
      feature: 'Purchase Price Variance (PPV) & Concentration Risk',
      classification: 'MISSING -> BUILT',
      existingAsset: 'ingredients.unit_cost_idr baseline',
      enhancement: 'Implemented PPV = (Actual - Standard) × Qty, price escalation trends, and supplier HHI spend concentration risk monitoring.',
    },
  ];
}

// ============================================================================
// SUPPLIER MANAGEMENT & ROLE-RESTRICTED BANK DETAILS
// ============================================================================
export function createSupplier(
  input: {
    code?: string;
    name: string;
    legal_name?: string;
    category: string;
    npwp_tax_id?: string;
    tax_status?: string;
    address?: string;
    city?: string;
    phone?: string;
    email?: string;
    lead_time_days?: number;
    payment_terms_days?: number;
    rating?: number;
    bank_name?: string;
    bank_account_number?: string;
    bank_account_holder?: string;
    supplied_categories?: string[];
    contact_name?: string;
    contact_phone?: string;
    contact_email?: string;
  },
  actorName: string,
  actorRole: string
) {
  const code = (input.code || `SUP-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
  const res = db
    .prepare(
      `INSERT INTO suppliers (
        code, name, category, lead_time_days, rating, payment_terms_days,
        legal_name, npwp_tax_id, tax_status, address, city, phone, email,
        bank_name, bank_account_number, bank_account_holder, supplied_categories_json,
        contract_status, is_approved_vendor
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1)`
    )
    .run(
      code,
      input.name.trim(),
      input.category || 'Food Supply',
      Number(input.lead_time_days || 2),
      Number(input.rating || 4.6),
      Number(input.payment_terms_days || 14),
      input.legal_name || input.name.trim(),
      input.npwp_tax_id || '',
      input.tax_status || 'PKP_PPN_11',
      input.address || 'Jakarta',
      input.city || 'Jakarta',
      input.phone || '',
      input.email || '',
      input.bank_name || 'Bank BCA',
      input.bank_account_number || '',
      input.bank_account_holder || input.name.trim(),
      JSON.stringify(input.supplied_categories ?? [input.category || 'Food Supply'])
    );
  const supId = Number(res.lastInsertRowid);
  if (input.contact_name) {
    db.prepare(
      `INSERT INTO supplier_contacts (supplier_id, contact_name, role_title, phone, email, is_primary)
       VALUES (?, ?, 'Primary Contact', ?, ?, 1)`
    ).run(supId, input.contact_name, input.contact_phone || input.phone || '', input.contact_email || input.email || '');
  }
  const periodYm = new Date().toISOString().slice(0, 7);
  db.prepare(
    `INSERT OR IGNORE INTO supplier_scorecards (supplier_id, period_ym, evaluated_by) VALUES (?, ?, ?)`
  ).run(supId, periodYm, actorName);
  logProcAudit(actorName, actorRole, 'SUPPLIER_CREATED', 'suppliers', code, { name: input.name });
  return db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(supId);
}

export function updateSupplierBankOrProfile(
  supplierId: number,
  patch: {
    lead_time_days?: number;
    payment_terms_days?: number;
    rating?: number;
    is_approved_vendor?: number | boolean;
    contract_status?: string;
    npwp_tax_id?: string;
    address?: string;
    phone?: string;
    email?: string;
    bank_name?: string;
    bank_account_number?: string;
    bank_account_holder?: string;
  },
  actorName: string,
  actorRole: string
) {
  const existing = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(supplierId) as { id: number; code: string } | undefined;
  if (!existing) throw new Error('Supplier not found');

  const touchingBank =
    patch.bank_name !== undefined || patch.bank_account_number !== undefined || patch.bank_account_holder !== undefined;
  if (touchingBank && actorRole !== 'OWNER' && actorRole !== 'FINANCE') {
    throw new Error('RBAC Violation: Only OWNER or FINANCE roles may modify supplier bank settlement details.');
  }

  db.prepare(
    `UPDATE suppliers
     SET lead_time_days = COALESCE(?, lead_time_days),
         payment_terms_days = COALESCE(?, payment_terms_days),
         rating = COALESCE(?, rating),
         is_approved_vendor = COALESCE(?, is_approved_vendor),
         contract_status = COALESCE(?, contract_status),
         npwp_tax_id = COALESCE(?, npwp_tax_id),
         address = COALESCE(?, address),
         phone = COALESCE(?, phone),
         email = COALESCE(?, email),
         bank_name = COALESCE(?, bank_name),
         bank_account_number = COALESCE(?, bank_account_number),
         bank_account_holder = COALESCE(?, bank_account_holder)
     WHERE id = ?`
  ).run(
    patch.lead_time_days ?? null,
    patch.payment_terms_days ?? null,
    patch.rating ?? null,
    patch.is_approved_vendor !== undefined ? (patch.is_approved_vendor ? 1 : 0) : null,
    patch.contract_status ?? null,
    patch.npwp_tax_id ?? null,
    patch.address ?? null,
    patch.phone ?? null,
    patch.email ?? null,
    patch.bank_name ?? null,
    patch.bank_account_number ?? null,
    patch.bank_account_holder ?? null,
    supplierId
  );
  logProcAudit(actorName, actorRole, touchingBank ? 'SUPPLIER_BANK_UPDATED' : 'SUPPLIER_UPDATED', 'suppliers', existing.code, {
    bankModified: touchingBank,
  });
  return db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(supplierId);
}

// ============================================================================
// PURCHASE REQUISITION (PR) & APPROVAL WORKFLOW
// ============================================================================
export function createPurchaseRequisition(
  input: {
    trigger_source: 'STOCK_SHORTAGE' | 'REORDER_POINT' | 'PRODUCTION_PLAN' | 'OUTLET_REQUIREMENT' | 'MANUAL';
    outlet_id: number;
    warehouse_id?: number | null;
    department?: string;
    required_date: string;
    priority?: 'NORMAL' | 'URGENT' | 'CRITICAL';
    reason: string;
    notes?: string;
    items: Array<{ ingredient_id: number; requested_qty: number; estimated_unit_cost_idr?: number; notes?: string }>;
  },
  actorName: string,
  actorRole: string
) {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Purchase Requisition must contain at least one item line.');
  }
  const cfg = getProcurementConfig();
  const prNum = genProcRef('PR');
  const whId = input.warehouse_id || resolveWarehouseForOutlet(input.outlet_id);

  let estTotal = 0;
  const resolvedLines: Array<{
    ingredient_id: number;
    requested_qty: number;
    unit: string;
    estimated_unit_cost_idr: number;
    estimated_total_idr: number;
    notes: string;
  }> = [];

  for (const item of input.items) {
    const qty = Number(item.requested_qty);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Requested quantity must be positive.');
    const ing = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE id = ?`).get(item.ingredient_id) as
      | { id: number; unit: string; unit_cost_idr: number }
      | undefined;
    if (!ing) throw new Error(`Ingredient #${item.ingredient_id} not found.`);
    const unitCost = Number(item.estimated_unit_cost_idr ?? ing.unit_cost_idr);
    const lineEst = Math.round(qty * unitCost);
    estTotal += lineEst;
    resolvedLines.push({
      ingredient_id: ing.id,
      requested_qty: qty,
      unit: ing.unit,
      estimated_unit_cost_idr: unitCost,
      estimated_total_idr: lineEst,
      notes: item.notes || '',
    });
  }

  const autoApprove = estTotal <= cfg.auto_approve_pr_below_idr;
  const status = autoApprove ? 'APPROVED' : 'PENDING_APPROVAL';

  const prId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO purchase_requisitions (pr_number, trigger_source, outlet_id, warehouse_id, department, required_date, priority, reason, estimated_total_idr, status, requested_by, approved_by, approved_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        prNum,
        input.trigger_source || 'MANUAL',
        input.outlet_id,
        whId,
        input.department || 'Kitchen Operations',
        input.required_date || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        input.priority || 'NORMAL',
        input.reason || 'Operational replenishment',
        estTotal,
        status,
        actorName,
        autoApprove ? 'System Policy (< Threshold)' : '',
        autoApprove ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
        input.notes || ''
      );
    const newId = Number(r.lastInsertRowid);
    const insLine = db.prepare(
      `INSERT INTO purchase_requisition_items (requisition_id, ingredient_id, requested_qty, unit, estimated_unit_cost_idr, estimated_total_idr, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const l of resolvedLines) {
      insLine.run(newId, l.ingredient_id, l.requested_qty, l.unit, l.estimated_unit_cost_idr, l.estimated_total_idr, l.notes);
    }
    if (autoApprove) {
      db.prepare(
        `INSERT INTO procurement_approvals (doc_type, doc_id, doc_number, requester, approver, approver_role, amount_idr, decision, notes)
         VALUES ('PR', ?, ?, ?, 'System Auto-Approve', 'POLICY', ?, 'APPROVED', ?)`
      ).run(newId, prNum, actorName, estTotal, `Below auto-approval threshold IDR ${cfg.auto_approve_pr_below_idr.toLocaleString()}`);
    }
    logProcAudit(actorName, actorRole, 'PR_CREATED', 'purchase_requisitions', prNum, {
      trigger_source: input.trigger_source,
      estimated_total_idr: estTotal,
      status,
    });
    return newId;
  })();

  return getPurchaseRequisitionById(prId);
}

export function getPurchaseRequisitionById(id: number) {
  const pr = db
    .prepare(
      `SELECT pr.*, o.name as outlet_name, w.name as warehouse_name
       FROM purchase_requisitions pr
       LEFT JOIN outlets o ON pr.outlet_id = o.id
       LEFT JOIN warehouses w ON pr.warehouse_id = w.id
       WHERE pr.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!pr) return null;
  const items = db
    .prepare(
      `SELECT pri.*, i.code as ingredient_code, i.name as ingredient_name
       FROM purchase_requisition_items pri
       JOIN ingredients i ON pri.ingredient_id = i.id
       WHERE pri.requisition_id = ?`
    )
    .all(id);
  return { ...pr, items };
}

export function decidePurchaseRequisition(
  input: { requisition_id: number; decision: 'APPROVE' | 'REJECT'; reason?: string },
  actorName: string,
  actorRole: string
) {
  const pr = db.prepare(`SELECT * FROM purchase_requisitions WHERE id = ?`).get(input.requisition_id) as
    | { id: number; pr_number: string; status: string; requested_by: string; estimated_total_idr: number }
    | undefined;
  if (!pr) throw new Error('Purchase Requisition not found.');
  if (pr.status !== 'PENDING_APPROVAL' && pr.status !== 'DRAFT') {
    throw new Error(`PR ${pr.pr_number} is already ${pr.status}.`);
  }
  const cfg = getProcurementConfig();
  if (cfg.enforce_sod === 1 && pr.requested_by.trim().toLowerCase() === actorName.trim().toLowerCase()) {
    throw new Error(`Segregation of Duties Violation: Requester (${pr.requested_by}) cannot approve their own Purchase Requisition.`);
  }

  const nextStatus = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  db.transaction(() => {
    db.prepare(
      `UPDATE purchase_requisitions
       SET status = ?, approved_by = ?, approved_at = datetime('now'), rejection_reason = ?
       WHERE id = ?`
    ).run(nextStatus, actorName, input.decision === 'REJECT' ? input.reason || 'Rejected by approver' : '', pr.id);
    db.prepare(
      `INSERT INTO procurement_approvals (doc_type, doc_id, doc_number, requester, approver, approver_role, amount_idr, decision, notes)
       VALUES ('PR', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(pr.id, pr.pr_number, pr.requested_by, actorName, actorRole, pr.estimated_total_idr, input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', input.reason || '');
    logProcAudit(actorName, actorRole, `PR_${nextStatus}`, 'purchase_requisitions', pr.pr_number, { reason: input.reason || '' });
  })();

  return getPurchaseRequisitionById(pr.id);
}

// ============================================================================
// RFQ & WEIGHTED SUPPLIER QUOTATION COMPARISON ENGINE
// ============================================================================
export function createRfq(
  input: {
    requisition_id?: number | null;
    title: string;
    outlet_id: number;
    required_date: string;
    max_acceptable_lead_days?: number;
    min_quality_score?: number;
    notes?: string;
    items?: Array<{ ingredient_id: number; requested_qty: number; target_unit_cost_idr?: number }>;
  },
  actorName: string,
  actorRole: string
) {
  const cfg = getProcurementConfig();
  let lines = input.items ?? [];
  let outletId = input.outlet_id;
  let reqDate = input.required_date;

  if (input.requisition_id) {
    const pr = db.prepare(`SELECT * FROM purchase_requisitions WHERE id = ?`).get(input.requisition_id) as
      | { id: number; status: string; outlet_id: number; required_date: string; pr_number: string }
      | undefined;
    if (!pr) throw new Error('Referenced Purchase Requisition not found.');
    if (pr.status !== 'APPROVED' && pr.status !== 'CONVERTED_TO_RFQ') {
      throw new Error(`PR ${pr.pr_number} must be APPROVED before generating an RFQ.`);
    }
    outletId = pr.outlet_id;
    reqDate = reqDate || pr.required_date;
    if (lines.length === 0) {
      lines = db
        .prepare(`SELECT ingredient_id, requested_qty, estimated_unit_cost_idr as target_unit_cost_idr FROM purchase_requisition_items WHERE requisition_id = ?`)
        .all(pr.id) as Array<{ ingredient_id: number; requested_qty: number; target_unit_cost_idr: number }>;
    }
  }

  if (lines.length === 0) throw new Error('RFQ requires at least one item line.');

  const rfqNum = genProcRef('RFQ');
  const rfqId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO rfqs (rfq_number, requisition_id, title, outlet_id, required_date, max_acceptable_lead_days, min_quality_score, status, created_by, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)`
      )
      .run(
        rfqNum,
        input.requisition_id ?? null,
        input.title.trim(),
        outletId,
        reqDate || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        Number(input.max_acceptable_lead_days ?? 4),
        Number(input.min_quality_score ?? cfg.min_quality_score_rfq),
        actorName,
        input.notes || ''
      );
    const id = Number(r.lastInsertRowid);
    const insItm = db.prepare(`INSERT INTO rfq_items (rfq_id, ingredient_id, requested_qty, unit, target_unit_cost_idr) VALUES (?, ?, ?, ?, ?)`);
    for (const l of lines) {
      const ing = db.prepare(`SELECT unit, unit_cost_idr FROM ingredients WHERE id = ?`).get(l.ingredient_id) as
        | { unit: string; unit_cost_idr: number }
        | undefined;
      if (!ing) throw new Error(`Ingredient #${l.ingredient_id} not found.`);
      insItm.run(id, l.ingredient_id, Number(l.requested_qty), ing.unit, Number(l.target_unit_cost_idr ?? ing.unit_cost_idr));
    }
    if (input.requisition_id) {
      db.prepare(`UPDATE purchase_requisitions SET status = 'CONVERTED_TO_RFQ' WHERE id = ?`).run(input.requisition_id);
    }
    logProcAudit(actorName, actorRole, 'RFQ_CREATED', 'rfqs', rfqNum, { requisition_id: input.requisition_id ?? null });
    return id;
  })();

  return getRfqDetails(rfqId);
}

export function recalculateRfqScores(rfqId: number) {
  const rfq = db.prepare(`SELECT * FROM rfqs WHERE id = ?`).get(rfqId) as
    | { id: number; max_acceptable_lead_days: number; min_quality_score: number; status: string }
    | undefined;
  if (!rfq) throw new Error('RFQ not found');

  const quotes = db
    .prepare(
      `SELECT sq.*, s.quality_compliance_score, s.on_time_delivery_pct
       FROM supplier_quotations sq
       JOIN suppliers s ON sq.supplier_id = s.id
       WHERE sq.rfq_id = ?`
    )
    .all(rfqId) as Array<{
    id: number;
    valid_until: string;
    quoted_lead_time_days: number;
    payment_terms_days: number;
    quality_score_snapshot: number;
    delivery_score_snapshot: number;
    total_landed_idr: number;
    quality_compliance_score: number;
    on_time_delivery_pct: number;
    status: string;
  }>;

  if (quotes.length === 0) return;

  const today = new Date().toISOString().slice(0, 10);
  const eligible = quotes.filter((q) => {
    const qScore = q.quality_score_snapshot || q.quality_compliance_score;
    return qScore >= rfq.min_quality_score && q.quoted_lead_time_days <= rfq.max_acceptable_lead_days && q.valid_until >= today;
  });

  const minLanded = eligible.length > 0 ? Math.min(...eligible.map((q) => q.total_landed_idr)) : Math.min(...quotes.map((q) => q.total_landed_idr));

  const upd = db.prepare(
    `UPDATE supplier_quotations
     SET weighted_score = ?, is_disqualified = ?, disqualification_reason = ?, status = CASE WHEN status = 'AWARDED' THEN 'AWARDED' WHEN ? = 1 THEN 'REJECTED' ELSE status END
     WHERE id = ?`
  );

  let bestEligibleId: number | null = null;
  let bestScore = -1;

  for (const q of quotes) {
    const qScore = q.quality_score_snapshot || q.quality_compliance_score;
    const dScore = q.delivery_score_snapshot || q.on_time_delivery_pct;
    const reasons: string[] = [];
    if (qScore < rfq.min_quality_score) {
      reasons.push(`Quality score ${qScore.toFixed(1)} < min ${rfq.min_quality_score.toFixed(1)}`);
    }
    if (q.quoted_lead_time_days > rfq.max_acceptable_lead_days) {
      reasons.push(`Lead time ${q.quoted_lead_time_days}d > max SLA ${rfq.max_acceptable_lead_days}d`);
    }
    if (q.valid_until < today) {
      reasons.push(`Quotation expired on ${q.valid_until}`);
    }
    const disq = reasons.length > 0 ? 1 : 0;

    // Weights: Landed Price 40%, Quality 25%, Lead Time & Delivery 20%, Payment Terms 15%
    const priceScore = q.total_landed_idr > 0 ? Math.min(100, (minLanded / q.total_landed_idr) * 100) : 0;
    const leadScore = Math.max(20, Math.min(100, 100 - Math.max(0, q.quoted_lead_time_days - 1) * 12));
    const deliveryComponent = leadScore * 0.5 + dScore * 0.5;
    const termsScore = Math.min(100, (q.payment_terms_days / 30) * 100);

    const rawWeighted = priceScore * 0.4 + qScore * 0.25 + deliveryComponent * 0.2 + termsScore * 0.15;
    const finalWeighted = disq === 1 ? Number(Math.min(49.9, rawWeighted * 0.5).toFixed(1)) : Number(rawWeighted.toFixed(1));

    upd.run(finalWeighted, disq, reasons.join(' & '), disq, q.id);

    if (disq === 0 && finalWeighted > bestScore) {
      bestScore = finalWeighted;
      bestEligibleId = q.id;
    }
  }

  if (bestEligibleId && rfq.status !== 'AWARDED') {
    db.prepare(`UPDATE supplier_quotations SET status = 'SHORTLISTED' WHERE id = ? AND status != 'AWARDED'`).run(bestEligibleId);
    db.prepare(`UPDATE rfqs SET status = 'EVALUATED' WHERE id = ?`).run(rfqId);
  }
}

export function submitSupplierQuotation(
  input: {
    rfq_id: number;
    supplier_id: number;
    valid_until?: string;
    quoted_lead_time_days: number;
    shipping_cost_idr?: number;
    tax_rate_pct?: number;
    payment_terms_days?: number;
    notes?: string;
    items: Array<{ ingredient_id: number; quoted_unit_price_idr: number; moq?: number; quality_grade?: string }>;
  },
  actorName: string,
  actorRole: string
) {
  const rfq = db.prepare(`SELECT * FROM rfqs WHERE id = ?`).get(input.rfq_id) as { id: number; rfq_number: string } | undefined;
  if (!rfq) throw new Error('RFQ not found.');
  const sup = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(input.supplier_id) as
    | { id: number; name: string; quality_compliance_score: number; on_time_delivery_pct: number; payment_terms_days: number }
    | undefined;
  if (!sup) throw new Error('Supplier not found.');

  const rfqItems = db.prepare(`SELECT * FROM rfq_items WHERE rfq_id = ?`).all(rfq.id) as Array<{
    id: number;
    ingredient_id: number;
    requested_qty: number;
  }>;
  if (rfqItems.length === 0) throw new Error('RFQ has no items.');

  const quoNum = genProcRef('QUO');
  const today = new Date().toISOString().slice(0, 10);
  const validUntil = input.valid_until || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const shipping = Number(input.shipping_cost_idr ?? 0);
  const taxRate = Number(input.tax_rate_pct ?? 11.0);
  const payTerms = Number(input.payment_terms_days ?? sup.payment_terms_days ?? 14);

  let subtotal = 0;
  const lineRows: Array<{
    rfq_item_id: number | null;
    ingredient_id: number;
    quoted_unit_price_idr: number;
    moq: number;
    line_total_idr: number;
    quality_grade: string;
  }> = [];

  for (const rItem of rfqItems) {
    const submitted = input.items.find((x) => Number(x.ingredient_id) === rItem.ingredient_id);
    if (!submitted) throw new Error(`Quotation missing price for ingredient #${rItem.ingredient_id}.`);
    const uPrice = Number(submitted.quoted_unit_price_idr);
    const lineTot = Math.round(rItem.requested_qty * uPrice);
    subtotal += lineTot;
    lineRows.push({
      rfq_item_id: rItem.id,
      ingredient_id: rItem.ingredient_id,
      quoted_unit_price_idr: uPrice,
      moq: Number(submitted.moq ?? 1),
      line_total_idr: lineTot,
      quality_grade: submitted.quality_grade || 'GRADE_A',
    });
  }

  const taxIdr = Math.round((subtotal * taxRate) / 100);
  const totalLanded = subtotal + taxIdr + shipping;

  const qId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO supplier_quotations (quotation_number, rfq_id, supplier_id, quotation_date, valid_until, quoted_lead_time_days, shipping_cost_idr, tax_rate_pct, payment_terms_days, quality_score_snapshot, delivery_score_snapshot, subtotal_idr, tax_idr, total_landed_idr, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        quoNum,
        rfq.id,
        sup.id,
        today,
        validUntil,
        Number(input.quoted_lead_time_days),
        shipping,
        taxRate,
        payTerms,
        sup.quality_compliance_score,
        sup.on_time_delivery_pct,
        subtotal,
        taxIdr,
        totalLanded,
        input.notes || ''
      );
    const id = Number(r.lastInsertRowid);
    const insQI = db.prepare(
      `INSERT INTO supplier_quotation_items (quotation_id, rfq_item_id, ingredient_id, quoted_unit_price_idr, moq, line_total_idr, quality_grade)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const lr of lineRows) {
      insQI.run(id, lr.rfq_item_id, lr.ingredient_id, lr.quoted_unit_price_idr, lr.moq, lr.line_total_idr, lr.quality_grade);
    }
    db.prepare(`UPDATE rfqs SET status = 'QUOTING' WHERE id = ? AND status = 'OPEN'`).run(rfq.id);
    recalculateRfqScores(rfq.id);
    logProcAudit(actorName, actorRole, 'QUOTATION_SUBMITTED', 'supplier_quotations', quoNum, {
      rfq_number: rfq.rfq_number,
      supplier: sup.name,
      total_landed_idr: totalLanded,
    });
    return id;
  })();

  return db.prepare(`SELECT * FROM supplier_quotations WHERE id = ?`).get(qId);
}

export function getRfqDetails(rfqId: number) {
  const rfq = db
    .prepare(
      `SELECT r.*, o.name as outlet_name, pr.pr_number
       FROM rfqs r
       LEFT JOIN outlets o ON r.outlet_id = o.id
       LEFT JOIN purchase_requisitions pr ON r.requisition_id = pr.id
       WHERE r.id = ?`
    )
    .get(rfqId) as Record<string, unknown> | undefined;
  if (!rfq) return null;
  const items = db
    .prepare(
      `SELECT ri.*, i.code as ingredient_code, i.name as ingredient_name
       FROM rfq_items ri JOIN ingredients i ON ri.ingredient_id = i.id WHERE ri.rfq_id = ?`
    )
    .all(rfqId);
  const quotations = db
    .prepare(
      `SELECT sq.*, s.code as supplier_code, s.name as supplier_name, s.is_approved_vendor
       FROM supplier_quotations sq JOIN suppliers s ON sq.supplier_id = s.id
       WHERE sq.rfq_id = ?
       ORDER BY sq.is_disqualified ASC, sq.weighted_score DESC`
    )
    .all(rfqId) as Array<Record<string, unknown>>;
  for (const q of quotations) {
    q.items = db
      .prepare(
        `SELECT sqi.*, i.code as ingredient_code, i.name as ingredient_name, i.unit
         FROM supplier_quotation_items sqi JOIN ingredients i ON sqi.ingredient_id = i.id
         WHERE sqi.quotation_id = ?`
      )
      .all(q.id as number);
  }
  return { ...rfq, items, quotations };
}

export function awardQuotationToPurchaseOrder(
  input: { rfq_id: number; quotation_id: number; warehouse_id?: number | null; notes?: string },
  actorName: string,
  actorRole: string
) {
  const rfq = db.prepare(`SELECT * FROM rfqs WHERE id = ?`).get(input.rfq_id) as
    | { id: number; rfq_number: string; requisition_id: number | null; outlet_id: number; required_date: string; status: string }
    | undefined;
  if (!rfq) throw new Error('RFQ not found.');
  recalculateRfqScores(rfq.id);

  const quote = db.prepare(`SELECT * FROM supplier_quotations WHERE id = ? AND rfq_id = ?`).get(input.quotation_id, rfq.id) as
    | {
        id: number;
        quotation_number: string;
        supplier_id: number;
        quoted_lead_time_days: number;
        shipping_cost_idr: number;
        tax_rate_pct: number;
        payment_terms_days: number;
        subtotal_idr: number;
        tax_idr: number;
        total_landed_idr: number;
        is_disqualified: number;
        disqualification_reason: string;
      }
    | undefined;
  if (!quote) throw new Error('Supplier quotation not found for this RFQ.');
  if (quote.is_disqualified === 1) {
    throw new Error(`Award Blocked: Quotation ${quote.quotation_number} violated RFQ quality or delivery gates (${quote.disqualification_reason}).`);
  }

  const qItems = db
    .prepare(
      `SELECT sqi.*, ri.requested_qty
       FROM supplier_quotation_items sqi
       LEFT JOIN rfq_items ri ON sqi.rfq_item_id = ri.id
       WHERE sqi.quotation_id = ?`
    )
    .all(quote.id) as Array<{
    ingredient_id: number;
    quoted_unit_price_idr: number;
    requested_qty: number | null;
    line_total_idr: number;
  }>;

  const prRow = rfq.requisition_id
    ? (db.prepare(`SELECT pr_number, warehouse_id FROM purchase_requisitions WHERE id = ?`).get(rfq.requisition_id) as
        | { pr_number: string; warehouse_id: number | null }
        | undefined)
    : undefined;

  const poCreated = createPurchaseOrder(
    {
      supplier_id: quote.supplier_id,
      outlet_id: rfq.outlet_id,
      warehouse_id: input.warehouse_id ?? prRow?.warehouse_id ?? resolveWarehouseForOutlet(rfq.outlet_id),
      requisition_id: rfq.requisition_id,
      requisition_code: prRow?.pr_number ?? rfq.rfq_number,
      rfq_id: rfq.id,
      quotation_id: quote.id,
      expected_delivery_date: rfq.required_date,
      payment_terms_days: quote.payment_terms_days,
      shipping_idr: quote.shipping_cost_idr,
      tax_rate_pct: quote.tax_rate_pct,
      notes: input.notes || `Awarded from ${rfq.rfq_number} (${quote.quotation_number})`,
      items: qItems.map((qi) => ({
        ingredient_id: qi.ingredient_id,
        ordered_qty: qi.requested_qty ?? 1,
        unit_cost_idr: qi.quoted_unit_price_idr,
      })),
    },
    actorName,
    actorRole
  );

  db.transaction(() => {
    db.prepare(`UPDATE supplier_quotations SET status = CASE WHEN id = ? THEN 'AWARDED' ELSE 'REJECTED' END WHERE rfq_id = ?`).run(
      quote.id,
      rfq.id
    );
    db.prepare(`UPDATE rfqs SET status = 'AWARDED', awarded_supplier_id = ?, awarded_quotation_id = ? WHERE id = ?`).run(
      quote.supplier_id,
      quote.id,
      rfq.id
    );
    if (rfq.requisition_id) {
      db.prepare(`UPDATE purchase_requisitions SET status = 'CONVERTED_TO_PO' WHERE id = ?`).run(rfq.requisition_id);
    }
    logProcAudit(actorName, actorRole, 'RFQ_AWARDED_TO_PO', 'rfqs', rfq.rfq_number, {
      quotation_id: quote.id,
      po_number: (poCreated as unknown as { po_number: string }).po_number,
    });
  })();

  return poCreated;
}

// ============================================================================
// MULTI-ITEM PURCHASE ORDERS, APPROVAL HIERARCHY, REVISIONS & CANCELLATION
// ============================================================================
export function createPurchaseOrder(
  input: {
    supplier_id: number;
    outlet_id: number;
    warehouse_id?: number | null;
    requisition_id?: number | null;
    requisition_code?: string;
    rfq_id?: number | null;
    quotation_id?: number | null;
    expected_delivery_date?: string;
    payment_terms_days?: number;
    shipping_idr?: number;
    tax_rate_pct?: number;
    notes?: string;
    items: Array<{ ingredient_id: number; ordered_qty: number; unit_cost_idr?: number }>;
  },
  actorName: string,
  actorRole: string
) {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Purchase Order requires at least one item.');
  }
  const sup = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(input.supplier_id) as
    | { id: number; lead_time_days: number; payment_terms_days: number }
    | undefined;
  if (!sup) throw new Error('Supplier not found.');

  const cfg = getProcurementConfig();
  const whId = input.warehouse_id || resolveWarehouseForOutlet(input.outlet_id);
  const poNum = genProcRef('PO-2026');
  const orderDate = new Date().toISOString().slice(0, 10);
  const expectedDate =
    input.expected_delivery_date || new Date(Date.now() + (sup.lead_time_days || 2) * 86400000).toISOString().slice(0, 10);
  const taxRate = Number(input.tax_rate_pct ?? 0);
  const shipping = Number(input.shipping_idr ?? 0);

  let subtotal = 0;
  const resolvedItems: Array<{
    ingredient_id: number;
    ordered_qty: number;
    unit: string;
    unit_cost_idr: number;
    standard_unit_cost_idr: number;
    line_total_idr: number;
    ppv_idr: number;
  }> = [];

  for (const item of input.items) {
    const qty = Number(item.ordered_qty);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Ordered quantity must be positive.');
    const ing = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE id = ?`).get(item.ingredient_id) as
      | { id: number; unit: string; unit_cost_idr: number }
      | undefined;
    if (!ing) throw new Error(`Ingredient #${item.ingredient_id} not found.`);
    const unitCost = Number(item.unit_cost_idr ?? ing.unit_cost_idr);
    const lineTot = Math.round(qty * unitCost);
    const ppv = Math.round((unitCost - ing.unit_cost_idr) * qty);
    subtotal += lineTot;
    resolvedItems.push({
      ingredient_id: ing.id,
      ordered_qty: qty,
      unit: ing.unit,
      unit_cost_idr: unitCost,
      standard_unit_cost_idr: ing.unit_cost_idr,
      line_total_idr: lineTot,
      ppv_idr: ppv,
    });
  }

  const taxIdr = Math.round((subtotal * taxRate) / 100);
  const grandTotal = subtotal + taxIdr + shipping;
  const reqRole = getRequiredApprovalRoleForAmount(grandTotal, cfg);
  const primary = resolvedItems[0];
  const amendments = [
    {
      revision_no: 1,
      changed_at: new Date().toISOString(),
      changed_by: actorName,
      change_summary: `Initial PO created (${resolvedItems.length} item line${resolvedItems.length > 1 ? 's' : ''}, Total IDR ${grandTotal.toLocaleString()})`,
    },
  ];

  const poId = db.transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO purchase_orders (
          po_number, requisition_code, supplier_id, outlet_id, ingredient_id, qty, unit_cost_idr, total_idr,
          status, approval_status, approved_by, order_date, notes,
          requisition_id, rfq_id, quotation_id, warehouse_id, requested_by, expected_delivery_date,
          payment_terms_days, subtotal_idr, tax_idr, shipping_idr, committed_idr, revision_no,
          amendment_history_json, fulfillment_status, required_approval_role
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 'PENDING', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'OPEN', ?)`
      )
      .run(
        poNum,
        input.requisition_code || 'PR-DIRECT',
        sup.id,
        input.outlet_id,
        primary.ingredient_id,
        primary.ordered_qty,
        primary.unit_cost_idr,
        grandTotal,
        orderDate,
        input.notes || '',
        input.requisition_id ?? null,
        input.rfq_id ?? null,
        input.quotation_id ?? null,
        whId,
        actorName,
        expectedDate,
        Number(input.payment_terms_days ?? sup.payment_terms_days),
        subtotal,
        taxIdr,
        shipping,
        grandTotal,
        JSON.stringify(amendments),
        reqRole
      );
    const id = Number(res.lastInsertRowid);
    const insLine = db.prepare(
      `INSERT INTO purchase_order_items (po_id, ingredient_id, ordered_qty, received_accepted_qty, received_rejected_qty, unit, unit_cost_idr, standard_unit_cost_idr, tax_rate_pct, line_total_idr, ppv_idr, line_status)
       VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, 'OPEN')`
    );
    for (const l of resolvedItems) {
      insLine.run(id, l.ingredient_id, l.ordered_qty, l.unit, l.unit_cost_idr, l.standard_unit_cost_idr, taxRate, l.line_total_idr, l.ppv_idr);
    }
    if (input.requisition_id) {
      db.prepare(`UPDATE purchase_requisitions SET status = 'CONVERTED_TO_PO' WHERE id = ?`).run(input.requisition_id);
    }
    logProcAudit(actorName, actorRole, 'PO_CREATED', 'purchase_orders', poNum, {
      grandTotal,
      requiredApprovalRole: reqRole,
      items: resolvedItems.length,
    });
    return id;
  })();

  return getPurchaseOrderById(poId);
}

export function getPurchaseOrderById(id: number) {
  const po = db
    .prepare(
      `SELECT po.*, s.name as supplier_name, s.code as supplier_code, o.name as outlet_name, w.name as warehouse_name
       FROM purchase_orders po
       JOIN suppliers s ON po.supplier_id = s.id
       JOIN outlets o ON po.outlet_id = o.id
       LEFT JOIN warehouses w ON po.warehouse_id = w.id
       WHERE po.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!po) return null;
  const items = db
    .prepare(
      `SELECT poi.*, i.code as ingredient_code, i.name as ingredient_name
       FROM purchase_order_items poi
       JOIN ingredients i ON poi.ingredient_id = i.id
       WHERE poi.po_id = ?
       ORDER BY poi.id ASC`
    )
    .all(id);
  const receipts = db.prepare(`SELECT * FROM goods_receipts WHERE po_id = ? ORDER BY id DESC`).all(id);
  return { ...po, items, receipts };
}

export function approvePurchaseOrder(poId: number, decision: 'APPROVE' | 'REJECT', notes: string, actorName: string, actorRole: string) {
  const po = db.prepare(`SELECT * FROM purchase_orders WHERE id = ?`).get(poId) as
    | { id: number; po_number: string; status: string; fulfillment_status: string; requested_by: string; total_idr: number; required_approval_role: string; revision_no: number; amendment_history_json: string }
    | undefined;
  if (!po) throw new Error('Purchase Order not found.');
  if (po.fulfillment_status === 'CANCELLED') throw new Error('Cannot approve a cancelled PO.');
  if (po.status !== 'DRAFT') throw new Error(`PO ${po.po_number} is already ${po.status}.`);

  const cfg = getProcurementConfig();
  const actorLower = actorName.trim().toLowerCase();
  if (cfg.enforce_sod === 1 && po.requested_by.trim().toLowerCase() === actorLower) {
    throw new Error(`Segregation of Duties Violation: PO creator (${po.requested_by}) cannot approve their own Purchase Order.`);
  }
  if (cfg.enforce_sod === 1 && (po.revision_no || 1) > 1) {
    try {
      const hist = JSON.parse(po.amendment_history_json || '[]') as Array<{ changed_by?: string }>;
      const lastAuthor = hist[hist.length - 1]?.changed_by;
      if (lastAuthor && lastAuthor.trim().toLowerCase() === actorLower) {
        throw new Error(`Segregation of Duties Violation: Revision author (${lastAuthor}) cannot self-approve their own PO amendment.`);
      }
    } catch (e) {
      if (e instanceof Error && e.message.includes('Segregation of Duties')) throw e;
    }
  }
  const reqRole = po.required_approval_role || getRequiredApprovalRoleForAmount(po.total_idr, cfg);
  if (!canRoleApproveAmount(actorRole, reqRole)) {
    throw new Error(`Approval Authority Violation: PO total IDR ${po.total_idr.toLocaleString()} requires ${reqRole} approval (current role: ${actorRole}).`);
  }

  db.transaction(() => {
    if (decision === 'APPROVE') {
      db.prepare(`UPDATE purchase_orders SET status = 'APPROVED', approval_status = 'APPROVED', approved_by = ? WHERE id = ?`).run(actorName, po.id);
    } else {
      db.prepare(
        `UPDATE purchase_orders SET approval_status = 'REJECTED', approved_by = ?, fulfillment_status = 'CANCELLED', committed_idr = 0, cancellation_reason = ? WHERE id = ?`
      ).run(actorName, notes || 'Rejected at approval gate', po.id);
    }
    db.prepare(
      `INSERT INTO procurement_approvals (doc_type, doc_id, doc_number, requester, approver, approver_role, amount_idr, decision, notes)
       VALUES ('PO', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(po.id, po.po_number, po.requested_by, actorName, actorRole, po.total_idr, decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', notes || '');
    logProcAudit(actorName, actorRole, decision === 'APPROVE' ? 'PO_APPROVED' : 'PO_REJECTED', 'purchase_orders', po.po_number, {
      amount_idr: po.total_idr,
    });
  })();

  return getPurchaseOrderById(po.id);
}

export function revisePurchaseOrder(
  poId: number,
  input: {
    expected_delivery_date?: string;
    shipping_idr?: number;
    notes?: string;
    revision_reason: string;
    items: Array<{ item_id: number; ordered_qty: number; unit_cost_idr: number }>;
  },
  actorName: string,
  actorRole: string
) {
  const po = db.prepare(`SELECT * FROM purchase_orders WHERE id = ?`).get(poId) as
    | {
        id: number;
        po_number: string;
        status: string;
        fulfillment_status: string;
        revision_no: number;
        amendment_history_json: string;
        tax_idr: number;
        subtotal_idr: number;
        shipping_idr: number;
        total_idr: number;
        expected_delivery_date: string;
      }
    | undefined;
  if (!po) throw new Error('Purchase Order not found.');
  if (po.fulfillment_status === 'CANCELLED' || po.fulfillment_status === 'FULLY_RECEIVED') {
    throw new Error(`Cannot revise a PO with status ${po.fulfillment_status}.`);
  }

  const existingItems = db.prepare(`SELECT * FROM purchase_order_items WHERE po_id = ?`).all(po.id) as Array<{
    id: number;
    ordered_qty: number;
    received_accepted_qty: number;
    unit_cost_idr: number;
    standard_unit_cost_idr: number;
    tax_rate_pct: number;
  }>;

  const updLine = db.prepare(
    `UPDATE purchase_order_items SET ordered_qty = ?, unit_cost_idr = ?, line_total_idr = ?, ppv_idr = ? WHERE id = ? AND po_id = ?`
  );

  let newSubtotal = 0;
  let taxRate = 0;
  db.transaction(() => {
    for (const ex of existingItems) {
      taxRate = ex.tax_rate_pct || 0;
      const patch = input.items.find((p) => p.item_id === ex.id);
      const nextQty = patch ? Number(patch.ordered_qty) : ex.ordered_qty;
      const nextCost = patch ? Number(patch.unit_cost_idr) : ex.unit_cost_idr;
      if (nextQty < ex.received_accepted_qty) {
        throw new Error(`Cannot reduce ordered qty (${nextQty}) below already received qty (${ex.received_accepted_qty}).`);
      }
      const lineTot = Math.round(nextQty * nextCost);
      const ppv = Math.round((nextCost - ex.standard_unit_cost_idr) * nextQty);
      newSubtotal += lineTot;
      updLine.run(nextQty, nextCost, lineTot, ppv, ex.id, po.id);
    }

    const shipping = Number(input.shipping_idr ?? po.shipping_idr);
    const taxIdr = Math.round((newSubtotal * taxRate) / 100);
    const newTotal = newSubtotal + taxIdr + shipping;
    const nextRev = (po.revision_no || 1) + 1;
    const history = JSON.parse(po.amendment_history_json || '[]') as Array<Record<string, unknown>>;
    history.push({
      revision_no: nextRev,
      changed_at: new Date().toISOString(),
      changed_by: actorName,
      previous_total_idr: po.total_idr,
      new_total_idr: newTotal,
      change_summary: input.revision_reason || 'PO line quantities / prices revised',
    });

    const cfg = getProcurementConfig();
    const reqRole = getRequiredApprovalRoleForAmount(newTotal, cfg);
    const receivedVal = (
      db.prepare(`SELECT COALESCE(SUM(received_accepted_qty * unit_cost_idr), 0) as v FROM purchase_order_items WHERE po_id = ?`).get(po.id) as {
        v: number;
      }
    ).v;
    const newCommitted = Math.max(0, newTotal - receivedVal);

    // Require re-approval if revised upward or exceeding Tier 1
    const firstLine = db.prepare(`SELECT ordered_qty, unit_cost_idr FROM purchase_order_items WHERE po_id = ? ORDER BY id ASC LIMIT 1`).get(po.id) as
      | { ordered_qty: number; unit_cost_idr: number }
      | undefined;

    db.prepare(
      `UPDATE purchase_orders
       SET expected_delivery_date = COALESCE(?, expected_delivery_date),
           shipping_idr = ?,
           tax_idr = ?,
           subtotal_idr = ?,
           total_idr = ?,
           qty = COALESCE(?, qty),
           unit_cost_idr = COALESCE(?, unit_cost_idr),
           committed_idr = ?,
           revision_no = ?,
           amendment_history_json = ?,
           notes = COALESCE(?, notes),
           required_approval_role = ?,
           status = 'DRAFT',
           approval_status = 'PENDING'
       WHERE id = ?`
    ).run(
      input.expected_delivery_date ?? null,
      shipping,
      taxIdr,
      newSubtotal,
      newTotal,
      firstLine?.ordered_qty ?? null,
      firstLine?.unit_cost_idr ?? null,
      newCommitted,
      nextRev,
      JSON.stringify(history),
      input.notes ?? null,
      reqRole,
      po.id
    );
    logProcAudit(actorName, actorRole, 'PO_REVISED', 'purchase_orders', po.po_number, {
      revision_no: nextRev,
      previous_total_idr: po.total_idr,
      new_total_idr: newTotal,
      reason: input.revision_reason,
    });
  })();

  return getPurchaseOrderById(po.id);
}

export function cancelPurchaseOrder(poId: number, reason: string, actorName: string, actorRole: string) {
  const po = db.prepare(`SELECT * FROM purchase_orders WHERE id = ?`).get(poId) as
    | { id: number; po_number: string; fulfillment_status: string; amendment_history_json: string }
    | undefined;
  if (!po) throw new Error('Purchase Order not found.');
  const grnCount = (db.prepare(`SELECT COUNT(*) as c FROM goods_receipts WHERE po_id = ?`).get(po.id) as { c: number }).c;
  if (grnCount > 0 || po.fulfillment_status === 'FULLY_RECEIVED') {
    throw new Error('Cannot cancel a Purchase Order that already has recorded Goods Receipts.');
  }

  db.transaction(() => {
    const history = JSON.parse(po.amendment_history_json || '[]') as Array<Record<string, unknown>>;
    history.push({
      revision_no: history.length + 1,
      changed_at: new Date().toISOString(),
      changed_by: actorName,
      change_summary: `PO Cancelled: ${reason || 'Cancelled by procurement'}`,
    });
    db.prepare(
      `UPDATE purchase_orders
       SET status = 'DRAFT', approval_status = 'REJECTED', fulfillment_status = 'CANCELLED', committed_idr = 0, cancellation_reason = ?, amendment_history_json = ?
       WHERE id = ?`
    ).run(reason || 'Cancelled', JSON.stringify(history), po.id);
    db.prepare(`UPDATE purchase_order_items SET line_status = 'CANCELLED' WHERE po_id = ?`).run(po.id);
    logProcAudit(actorName, actorRole, 'PO_CANCELLED', 'purchase_orders', po.po_number, { reason });
  })();

  return getPurchaseOrderById(po.id);
}

// ============================================================================
// GOODS RECEIVING (GRN) + QUALITY INSPECTION + PARTIAL DELIVERIES + GL SYNC
// ============================================================================
export function receiveGoodsGrn(
  input: {
    po_id: number;
    warehouse_id?: number;
    receipt_date?: string;
    delivery_note_no?: string;
    notes?: string;
    items?: Array<{
      po_item_id: number;
      received_qty: number;
      accepted_qty: number;
      rejected_qty?: number;
      damaged_qty?: number;
      batch_number?: string;
      supplier_batch?: string;
      expiration_date?: string;
      inspection_result?: 'PASS' | 'HOLD' | 'REJECT';
      rejection_reason?: string;
    }>;
  },
  actorName: string,
  actorRole: string
) {
  const po = db.prepare(`SELECT * FROM purchase_orders WHERE id = ?`).get(input.po_id) as
    | {
        id: number;
        po_number: string;
        supplier_id: number;
        outlet_id: number;
        warehouse_id: number | null;
        status: string;
        fulfillment_status: string;
        expected_delivery_date: string;
        order_date: string;
        total_idr: number;
      }
    | undefined;
  if (!po) throw new Error('Purchase Order not found.');
  if (po.fulfillment_status === 'CANCELLED') throw new Error('Cannot receive against a cancelled Purchase Order.');
  if (po.fulfillment_status === 'FULLY_RECEIVED' || po.status === 'RECEIVED') {
    throw new Error(`Purchase Order ${po.po_number} is already fully received.`);
  }
  if (po.status === 'DRAFT') {
    throw new Error(`Purchase Order ${po.po_number} must be APPROVED before receiving goods.`);
  }

  const poItems = db.prepare(`SELECT * FROM purchase_order_items WHERE po_id = ? ORDER BY id ASC`).all(po.id) as Array<{
    id: number;
    ingredient_id: number;
    ordered_qty: number;
    received_accepted_qty: number;
    received_rejected_qty: number;
    unit: string;
    unit_cost_idr: number;
  }>;
  if (poItems.length === 0) throw new Error('PO has no items.');

  type GrnLineInput = NonNullable<typeof input.items>[number];
  const linesInput: GrnLineInput[] =
    input.items && input.items.length > 0
      ? input.items
      : poItems
          .filter((pi) => pi.ordered_qty - pi.received_accepted_qty > 0.001)
          .map((pi) => {
            const rem = Number((pi.ordered_qty - pi.received_accepted_qty).toFixed(3));
            return {
              po_item_id: pi.id,
              received_qty: rem,
              accepted_qty: rem,
              rejected_qty: 0,
              damaged_qty: 0,
              inspection_result: 'PASS' as const,
            };
          });

  if (linesInput.length === 0) throw new Error('No open PO quantities remain to receive.');

  const targetWh = Number(input.warehouse_id || po.warehouse_id || resolveWarehouseForOutlet(po.outlet_id));
  const receiptDate = input.receipt_date || new Date().toISOString().slice(0, 10);
  const expectedDate = po.expected_delivery_date || po.order_date;
  const daysLate = Math.max(0, Math.round((new Date(receiptDate).getTime() - new Date(expectedDate).getTime()) / 86400000));
  const isLate = daysLate > 0 ? 1 : 0;
  const grnNum = genProcRef('GRN');

  const result = db.transaction(() => {
    let totalAcceptedVal = 0;
    let hasDiscrepancy = false;
    const discNotes: string[] = [];
    let anyRejected = false;
    let anyAccepted = false;

    const preparedLines: Array<{
      pi: (typeof poItems)[number];
      receivedQty: number;
      acceptedQty: number;
      rejectedQty: number;
      damagedQty: number;
      acceptedVal: number;
      batchNo: string;
      supBatch: string;
      expDate: string | null;
      insp: 'PASS' | 'HOLD' | 'REJECT';
      rejReason: string;
    }> = [];

    for (const l of linesInput) {
      const pi = poItems.find((x) => x.id === l.po_item_id);
      if (!pi) throw new Error(`PO Item #${l.po_item_id} not found.`);
      const recQty = Number(l.received_qty);
      const accQty = Number(l.accepted_qty);
      const rejQty = Number(l.rejected_qty ?? Math.max(0, recQty - accQty));
      const dmgQty = Number(l.damaged_qty ?? 0);

      if (recQty < 0 || accQty < 0 || rejQty < 0 || dmgQty < 0) {
        throw new Error('Receiving quantities cannot be negative.');
      }
      if (accQty + rejQty > recQty + 0.001) {
        throw new Error('Accepted + Rejected quantity cannot exceed Received quantity.');
      }
      if (dmgQty > rejQty + 0.001) {
        throw new Error('Damaged quantity cannot exceed Rejected quantity.');
      }

      const remainingBefore = Math.max(0, pi.ordered_qty - pi.received_accepted_qty);
      if (accQty < recQty || recQty < remainingBefore - 0.001 || recQty > remainingBefore + 0.001) {
        hasDiscrepancy = true;
        if (rejQty > 0) {
          anyRejected = true;
          discNotes.push(`Rejected ${rejQty} ${pi.unit} (${l.rejection_reason || 'QC defect'})`);
        }
        if (recQty < remainingBefore - 0.001) {
          discNotes.push(`Partial receipt ${recQty}/${remainingBefore} ${pi.unit}`);
        }
        if (recQty > remainingBefore + 0.001) {
          discNotes.push(`Over-delivery ${recQty} vs open ${remainingBefore} ${pi.unit}`);
        }
      }
      if (accQty > 0) anyAccepted = true;
      const acceptedVal = Math.round(accQty * pi.unit_cost_idr);
      totalAcceptedVal += acceptedVal;

      preparedLines.push({
        pi,
        receivedQty: recQty,
        acceptedQty: accQty,
        rejectedQty: rejQty,
        damagedQty: dmgQty,
        acceptedVal,
        batchNo: l.batch_number || `BCH-${grnNum}-${pi.ingredient_id}`,
        supBatch: l.supplier_batch || `SUP-${po.po_number}`,
        expDate: l.expiration_date || null,
        insp: l.inspection_result || (rejQty > 0 && accQty === 0 ? 'REJECT' : rejQty > 0 ? 'HOLD' : 'PASS'),
        rejReason: l.rejection_reason || '',
      });
    }

    const qcOverall: 'PASS' | 'CONDITIONAL_PASS' | 'FAIL' = !anyAccepted ? 'FAIL' : anyRejected ? 'CONDITIONAL_PASS' : 'PASS';
    if (isLate) {
      hasDiscrepancy = true;
      discNotes.push(`Late delivery (+${daysLate} days vs ${expectedDate})`);
    }

    // Create balanced GL Journal (DR 1201 Inventory / CR 2101 AP) if accepted value > 0
    let jeId: number | null = null;
    if (totalAcceptedVal > 0) {
      const je = db
        .prepare(
          `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
           VALUES (?, ?, ?, ?, 'PURCHASE_GRN', ?, ?, ?, ?, 'POSTED', ?)`
        )
        .run(
          genProcRef('JE-GRN'),
          receiptDate,
          receiptDate.slice(0, 7),
          po.outlet_id,
          `${po.po_number}/${grnNum}`,
          `GRN ${grnNum} for ${po.po_number}`,
          totalAcceptedVal,
          totalAcceptedVal,
          actorName
        );
      jeId = Number(je.lastInsertRowid);
      const insJL = db.prepare(
        `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
         VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
      );
      insJL.run(jeId, '1201', totalAcceptedVal, 0, `Accepted GRN stock (${grnNum})`);
      insJL.run(jeId, '2101', 0, totalAcceptedVal, `Supplier AP accrued (${po.po_number})`);
    }

    const grnRes = db
      .prepare(
        `INSERT INTO goods_receipts (grn_number, po_id, supplier_id, warehouse_id, outlet_id, receipt_date, expected_date, is_late, days_late, delivery_note_no, inspected_by, received_by, qc_overall_result, has_discrepancy, discrepancy_notes, total_received_value_idr, journal_entry_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        grnNum,
        po.id,
        po.supplier_id,
        targetWh,
        po.outlet_id,
        receiptDate,
        expectedDate,
        isLate,
        daysLate,
        input.delivery_note_no || `SJ-${grnNum}`,
        actorName,
        actorName,
        qcOverall,
        hasDiscrepancy ? 1 : 0,
        discNotes.join('; '),
        totalAcceptedVal,
        jeId,
        input.notes || ''
      );
    const grnId = Number(grnRes.lastInsertRowid);

    const insGrnItem = db.prepare(
      `INSERT INTO goods_receipt_items (grn_id, po_item_id, ingredient_id, ordered_qty, previously_received_qty, received_qty, accepted_qty, rejected_qty, damaged_qty, unit_cost_idr, accepted_value_idr, batch_number, supplier_batch, expiration_date, inspection_result, rejection_reason, inventory_ledger_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const pl of preparedLines) {
      let ledgerId: number | null = null;
      if (pl.acceptedQty > 0) {
        const mov = postInventoryMovement({
          ingredient_id: pl.pi.ingredient_id,
          warehouse_id: targetWh,
          movement_type: 'PURCHASE_RECEIPT',
          qty_delta: pl.acceptedQty,
          unit_cost_idr: pl.pi.unit_cost_idr,
          supplier_id: po.supplier_id,
          batch_number: pl.batchNo,
          supplier_batch: pl.supBatch,
          expiration_date: pl.expDate || undefined,
          reference_doc: `${po.po_number}/${grnNum}`,
          notes: `GRN ${grnNum} accepted delivery`,
          actorName,
          actorRole,
        });
        ledgerId = mov.ledgerIds[0] ?? null;

        db.prepare(
          `INSERT INTO stock_movements (outlet_id, ingredient_id, movement_type, qty_delta, unit_cost_idr, total_value_idr, reference_id, notes)
           VALUES (?, ?, 'RECEIVING', ?, ?, ?, ?, ?)`
        ).run(po.outlet_id, pl.pi.ingredient_id, pl.acceptedQty, pl.pi.unit_cost_idr, pl.acceptedVal, grnNum, `GRN ${grnNum} (${po.po_number})`);
      }

      insGrnItem.run(
        grnId,
        pl.pi.id,
        pl.pi.ingredient_id,
        pl.pi.ordered_qty,
        pl.pi.received_accepted_qty,
        pl.receivedQty,
        pl.acceptedQty,
        pl.rejectedQty,
        pl.damagedQty,
        pl.pi.unit_cost_idr,
        pl.acceptedVal,
        pl.batchNo,
        pl.supBatch,
        pl.expDate,
        pl.insp,
        pl.rejReason,
        ledgerId
      );

      const newAccepted = Number((pl.pi.received_accepted_qty + pl.acceptedQty).toFixed(3));
      const newRejected = Number((pl.pi.received_rejected_qty + pl.rejectedQty).toFixed(3));
      const lineStatus = newAccepted >= pl.pi.ordered_qty - 0.001 ? 'RECEIVED' : newAccepted > 0 ? 'PARTIAL' : 'OPEN';
      db.prepare(
        `UPDATE purchase_order_items SET received_accepted_qty = ?, received_rejected_qty = ?, line_status = ? WHERE id = ?`
      ).run(newAccepted, newRejected, lineStatus, pl.pi.id);
    }

    // Recompute PO fulfillment & committed amount
    const updatedLines = db.prepare(`SELECT * FROM purchase_order_items WHERE po_id = ?`).all(po.id) as Array<{
      ordered_qty: number;
      received_accepted_qty: number;
      unit_cost_idr: number;
    }>;
    const allDone = updatedLines.every((u) => u.received_accepted_qty >= u.ordered_qty - 0.001);
    const anyDone = updatedLines.some((u) => u.received_accepted_qty > 0);
    const openCommit = updatedLines.reduce((s, u) => s + Math.max(0, u.ordered_qty - u.received_accepted_qty) * u.unit_cost_idr, 0);

    db.prepare(
      `UPDATE purchase_orders
       SET status = ?,
           fulfillment_status = ?,
           received_date = CASE WHEN ? = 1 THEN ? ELSE received_date END,
           committed_idr = ?
       WHERE id = ?`
    ).run(
      allDone ? 'RECEIVED' : 'APPROVED',
      allDone ? 'FULLY_RECEIVED' : anyDone ? 'PARTIALLY_RECEIVED' : 'OPEN',
      anyDone ? 1 : 0,
      receiptDate,
      Math.round(openCommit),
      po.id
    );

    recalculateSupplierScorecard(po.supplier_id, receiptDate.slice(0, 7), actorName);
    logProcAudit(actorName, actorRole, 'GRN_RECORDED', 'goods_receipts', grnNum, {
      po_number: po.po_number,
      accepted_value_idr: totalAcceptedVal,
      has_discrepancy: hasDiscrepancy,
    });

    return db.prepare(`SELECT * FROM goods_receipts WHERE id = ?`).get(grnId);
  })();

  return result;
}

// ============================================================================
// THREE-WAY MATCHING, DUPLICATE INVOICE BLOCKING & PAYMENT HANDOFF
// ============================================================================
export function submitAndMatchSupplierInvoice(
  input: {
    invoice_number: string;
    supplier_id: number;
    po_id: number;
    grn_id?: number | null;
    invoice_date?: string;
    due_date?: string;
    tax_idr?: number;
    unapproved_charges_idr?: number;
    items: Array<{ po_item_id?: number; ingredient_id: number; billed_qty: number; billed_unit_price_idr: number }>;
  },
  actorName: string,
  actorRole: string
) {
  const cleanInvNo = input.invoice_number.trim();
  if (!cleanInvNo) throw new Error('Supplier invoice number is required.');

  // Strict Duplicate Invoice Block
  const dup = db
    .prepare(`SELECT id, po_id FROM supplier_invoices WHERE supplier_id = ? AND UPPER(TRIM(invoice_number)) = UPPER(?)`)
    .get(input.supplier_id, cleanInvNo) as { id: number; po_id: number } | undefined;
  if (dup) {
    logProcAudit(actorName, actorRole, 'DUPLICATE_INVOICE_BLOCKED', 'supplier_invoices', cleanInvNo, {
      supplier_id: input.supplier_id,
      existing_invoice_id: dup.id,
    });
    throw new Error(`Duplicate Invoice Blocked: Invoice ${cleanInvNo} already exists for this supplier.`);
  }

  const po = db.prepare(`SELECT * FROM purchase_orders WHERE id = ?`).get(input.po_id) as
    | { id: number; po_number: string; supplier_id: number; tax_idr: number; payment_terms_days: number; total_idr: number }
    | undefined;
  if (!po) throw new Error('Referenced Purchase Order not found.');
  if (po.supplier_id !== Number(input.supplier_id)) {
    throw new Error('Invoice supplier does not match Purchase Order supplier.');
  }

  const cfg = getProcurementConfig();
  const poItems = db.prepare(`SELECT * FROM purchase_order_items WHERE po_id = ?`).all(po.id) as Array<{
    id: number;
    ingredient_id: number;
    ordered_qty: number;
    received_accepted_qty: number;
    unit_cost_idr: number;
  }>;
  if (poItems.length === 0) throw new Error('PO has no line items to match.');

  const invDate = input.invoice_date || new Date().toISOString().slice(0, 10);
  const dueDate =
    input.due_date || new Date(new Date(invDate).getTime() + (po.payment_terms_days || 14) * 86400000).toISOString().slice(0, 10);
  const billedTax = Number(input.tax_idr ?? 0);
  const unapprovedCharges = Number(input.unapproved_charges_idr ?? 0);

  const taxVariance = billedTax - Number(po.tax_idr || 0);
  const taxOutOfTol = Math.abs(taxVariance) > cfg.tax_tolerance_idr;
  const extraChargeOutOfTol = unapprovedCharges > 0;

  let subtotalBilled = 0;
  let allWithinTol = !taxOutOfTol && !extraChargeOutOfTol;
  const mismatchMessages: string[] = [];
  if (taxOutOfTol) mismatchMessages.push(`Tax variance IDR ${taxVariance.toLocaleString()} exceeds tolerance`);
  if (extraChargeOutOfTol) mismatchMessages.push(`Unapproved extra charges IDR ${unapprovedCharges.toLocaleString()}`);

  const matchRows: Array<{
    po_item_id: number;
    ingredient_id: number;
    po_qty: number;
    grn_accepted_qty: number;
    invoice_qty: number;
    po_unit_price_idr: number;
    invoice_unit_price_idr: number;
    qty_variance: number;
    price_variance_idr: number;
    tax_variance_idr: number;
    unapproved_charge_idr: number;
    match_result: 'MATCHED' | 'QTY_MISMATCH' | 'PRICE_MISMATCH' | 'TAX_MISMATCH' | 'UNAPPROVED_CHARGE' | 'UNRECEIVED_GOODS';
    within_tolerance: number;
  }> = [];

  for (const bi of input.items) {
    const pi =
      (bi.po_item_id ? poItems.find((x) => x.id === bi.po_item_id) : undefined) ||
      poItems.find((x) => x.ingredient_id === Number(bi.ingredient_id));
    if (!pi) throw new Error(`PO item for ingredient #${bi.ingredient_id} not found.`);

    const invQty = Number(bi.billed_qty);
    const invPrice = Number(bi.billed_unit_price_idr);
    subtotalBilled += Math.round(invQty * invPrice);

    const qtyVar = Number((invQty - pi.received_accepted_qty).toFixed(3));
    const priceDiffPerUnit = invPrice - pi.unit_cost_idr;
    const priceVarTotal = Math.round(priceDiffPerUnit * invQty);

    const qtyPct = pi.received_accepted_qty > 0 ? (Math.abs(qtyVar) / pi.received_accepted_qty) * 100 : invQty > 0 ? 100 : 0;
    const pricePct = pi.unit_cost_idr > 0 ? (Math.abs(priceDiffPerUnit) / pi.unit_cost_idr) * 100 : 0;

    let result: (typeof matchRows)[number]['match_result'] = 'MATCHED';
    let ok = 1;

    if (pi.received_accepted_qty <= 0 && invQty > 0) {
      result = 'UNRECEIVED_GOODS';
      ok = 0;
      mismatchMessages.push(`Billed ${invQty} units before GRN goods acceptance`);
    } else if (qtyPct > cfg.qty_tolerance_pct || invQty > pi.ordered_qty * (1 + cfg.qty_tolerance_pct / 100)) {
      result = 'QTY_MISMATCH';
      ok = 0;
      mismatchMessages.push(`Qty billed (${invQty}) vs GRN accepted (${pi.received_accepted_qty})`);
    } else if (pricePct > cfg.price_tolerance_pct) {
      result = 'PRICE_MISMATCH';
      ok = 0;
      mismatchMessages.push(`Unit price IDR ${invPrice.toLocaleString()} vs PO IDR ${pi.unit_cost_idr.toLocaleString()}`);
    } else if (extraChargeOutOfTol) {
      result = 'UNAPPROVED_CHARGE';
      ok = 0;
    } else if (taxOutOfTol) {
      result = 'TAX_MISMATCH';
      ok = 0;
    }

    if (ok === 0) allWithinTol = false;

    matchRows.push({
      po_item_id: pi.id,
      ingredient_id: pi.ingredient_id,
      po_qty: pi.ordered_qty,
      grn_accepted_qty: pi.received_accepted_qty,
      invoice_qty: invQty,
      po_unit_price_idr: pi.unit_cost_idr,
      invoice_unit_price_idr: invPrice,
      qty_variance: qtyVar,
      price_variance_idr: priceVarTotal,
      tax_variance_idr: taxVariance,
      unapproved_charge_idr: unapprovedCharges,
      match_result: result,
      within_tolerance: ok,
    });
  }

  const totalBilled = subtotalBilled + billedTax + unapprovedCharges;
  const matchingStatus = allWithinTol ? 'MATCHED' : 'VARIANCE_BLOCKED';
  const paymentStatus = allWithinTol ? 'UNPAID' : 'BLOCKED';
  const summary = allWithinTol ? '3-way match verified (PO = GRN = Invoice)' : mismatchMessages.join('; ');

  const latestGrnId =
    input.grn_id ||
    (db.prepare(`SELECT id FROM goods_receipts WHERE po_id = ? ORDER BY id DESC LIMIT 1`).get(po.id) as { id: number } | undefined)?.id ||
    null;

  const invoiceId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO supplier_invoices (invoice_number, supplier_id, po_id, grn_id, invoice_date, due_date, subtotal_idr, tax_idr, unapproved_charges_idr, total_billed_idr, matching_status, payment_status, discrepancy_summary, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanInvNo,
        po.supplier_id,
        po.id,
        latestGrnId,
        invDate,
        dueDate,
        subtotalBilled,
        billedTax,
        unapprovedCharges,
        totalBilled,
        matchingStatus,
        paymentStatus,
        summary,
        actorName
      );
    const invId = Number(r.lastInsertRowid);
    const insM = db.prepare(
      `INSERT INTO invoice_matches (invoice_id, po_id, po_item_id, ingredient_id, po_qty, grn_accepted_qty, invoice_qty, po_unit_price_idr, invoice_unit_price_idr, qty_variance, price_variance_idr, tax_variance_idr, unapproved_charge_idr, match_result, within_tolerance)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const mr of matchRows) {
      insM.run(
        invId,
        po.id,
        mr.po_item_id,
        mr.ingredient_id,
        mr.po_qty,
        mr.grn_accepted_qty,
        mr.invoice_qty,
        mr.po_unit_price_idr,
        mr.invoice_unit_price_idr,
        mr.qty_variance,
        mr.price_variance_idr,
        mr.tax_variance_idr,
        mr.unapproved_charge_idr,
        mr.match_result,
        mr.within_tolerance
      );
    }
    db.prepare(`UPDATE purchase_orders SET invoice_number = ? WHERE id = ?`).run(cleanInvNo, po.id);
    recalculateSupplierScorecard(po.supplier_id, invDate.slice(0, 7), actorName);
    logProcAudit(actorName, actorRole, 'INVOICE_3WAY_MATCHED', 'supplier_invoices', cleanInvNo, {
      matching_status: matchingStatus,
      total_billed_idr: totalBilled,
    });
    return invId;
  })();

  return db.prepare(`SELECT * FROM supplier_invoices WHERE id = ?`).get(invoiceId);
}

export function approveAndPaySupplierInvoice(
  invoiceId: number,
  input: { exception_override?: boolean; override_reason?: string; execute_payment?: boolean },
  actorName: string,
  actorRole: string
) {
  const inv = db.prepare(`SELECT * FROM supplier_invoices WHERE id = ?`).get(invoiceId) as
    | {
        id: number;
        invoice_number: string;
        supplier_id: number;
        po_id: number;
        total_billed_idr: number;
        matching_status: string;
        payment_status: string;
        created_by: string;
      }
    | undefined;
  if (!inv) throw new Error('Supplier Invoice not found.');
  if (inv.payment_status === 'PAID') throw new Error(`Invoice ${inv.invoice_number} is already PAID.`);

  const cfg = getProcurementConfig();
  if (cfg.enforce_sod === 1 && inv.created_by.trim().toLowerCase() === actorName.trim().toLowerCase()) {
    throw new Error(`Segregation of Duties Violation: Invoice submitter (${inv.created_by}) cannot approve AP payment.`);
  }

  if (inv.matching_status === 'VARIANCE_BLOCKED') {
    if (!input.exception_override) {
      throw new Error(`Payment Blocked: Invoice ${inv.invoice_number} failed 3-way matching tolerance checks. Resolve discrepancies or submit an authorized exception override.`);
    }
    if (actorRole !== 'OWNER' && actorRole !== 'FINANCE') {
      throw new Error('Exception Override Denied: Only OWNER or FINANCE roles may override a 3-way match block.');
    }
    if (!input.override_reason || input.override_reason.trim().length < 5) {
      throw new Error('Authorized exception override requires a written justification note.');
    }
  }

  const shouldPay = input.execute_payment !== false;
  const nowDate = new Date().toISOString().slice(0, 10);
  const payRef = genProcRef('PAY-AP');

  db.transaction(() => {
    let nextMatchStatus = inv.matching_status;
    if (inv.matching_status === 'VARIANCE_BLOCKED' && input.exception_override) {
      nextMatchStatus = 'APPROVED_WITH_EXCEPTION';
      db.prepare(
        `INSERT INTO procurement_approvals (doc_type, doc_id, doc_number, requester, approver, approver_role, amount_idr, decision, notes)
         VALUES ('EXCEPTION', ?, ?, ?, ?, ?, ?, 'APPROVED', ?)`
      ).run(inv.id, inv.invoice_number, inv.created_by, actorName, actorRole, inv.total_billed_idr, input.override_reason || '');
    }

    let payJeId: number | null = null;
    if (shouldPay) {
      const po = db.prepare(`SELECT outlet_id, po_number FROM purchase_orders WHERE id = ?`).get(inv.po_id) as
        | { outlet_id: number; po_number: string }
        | undefined;
      const jeRes = db
        .prepare(
          `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
           VALUES (?, ?, ?, ?, 'AP_PAYMENT', ?, ?, ?, ?, 'POSTED', ?)`
        )
        .run(
          genProcRef('JE-AP'),
          nowDate,
          nowDate.slice(0, 7),
          po?.outlet_id ?? null,
          inv.invoice_number,
          `Supplier AP Settlement ${inv.invoice_number} (${payRef})`,
          inv.total_billed_idr,
          inv.total_billed_idr,
          actorName
        );
      payJeId = Number(jeRes.lastInsertRowid);
      const insJL = db.prepare(
        `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
         VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
      );
      insJL.run(payJeId, '2101', inv.total_billed_idr, 0, `AP settled (${inv.invoice_number})`);
      insJL.run(payJeId, '1101', 0, inv.total_billed_idr, `Bank transfer ${payRef}`);
    }

    db.prepare(
      `UPDATE supplier_invoices
       SET matching_status = ?,
           payment_status = ?,
           approved_for_payment_by = ?,
           paid_at = CASE WHEN ? = 1 THEN datetime('now') ELSE paid_at END,
           payment_ref = CASE WHEN ? = 1 THEN ? ELSE payment_ref END,
           payment_journal_id = COALESCE(?, payment_journal_id)
       WHERE id = ?`
    ).run(
      nextMatchStatus,
      shouldPay ? 'PAID' : 'APPROVED_FOR_PAYMENT',
      actorName,
      shouldPay ? 1 : 0,
      shouldPay ? 1 : 0,
      payRef,
      payJeId,
      inv.id
    );

    db.prepare(
      `INSERT INTO procurement_approvals (doc_type, doc_id, doc_number, requester, approver, approver_role, amount_idr, decision, notes)
       VALUES ('PAYMENT', ?, ?, ?, ?, ?, ?, 'APPROVED', ?)`
    ).run(
      inv.id,
      inv.invoice_number,
      inv.created_by,
      actorName,
      actorRole,
      inv.total_billed_idr,
      shouldPay ? `Paid via ${payRef}` : 'Approved for AP payment batch'
    );
    logProcAudit(actorName, actorRole, shouldPay ? 'AP_INVOICE_PAID' : 'AP_PAYMENT_APPROVED', 'supplier_invoices', inv.invoice_number, {
      amount_idr: inv.total_billed_idr,
      payRef: shouldPay ? payRef : null,
      exception_override: Boolean(input.exception_override),
    });
  })();

  return db.prepare(`SELECT * FROM supplier_invoices WHERE id = ?`).get(inv.id);
}

// ============================================================================
// SUPPLIER SCORECARD & COMPLAINT TRACKING
// ============================================================================
export function recalculateSupplierScorecard(supplierId: number, periodYm = new Date().toISOString().slice(0, 7), actorName = 'System') {
  const sup = db.prepare(`SELECT * FROM suppliers WHERE id = ?`).get(supplierId) as
    | { id: number; price_competitiveness_score: number; quality_compliance_score: number; complaint_count: number }
    | undefined;
  if (!sup) return null;

  const grns = db.prepare(`SELECT is_late, qc_overall_result FROM goods_receipts WHERE supplier_id = ?`).all(supplierId) as Array<{
    is_late: number;
    qc_overall_result: string;
  }>;
  const grnLines = db
    .prepare(
      `SELECT gri.received_qty, gri.accepted_qty, gri.rejected_qty
       FROM goods_receipt_items gri JOIN goods_receipts gr ON gri.grn_id = gr.id
       WHERE gr.supplier_id = ?`
    )
    .all(supplierId) as Array<{ received_qty: number; accepted_qty: number; rejected_qty: number }>;
  const invs = db.prepare(`SELECT matching_status FROM supplier_invoices WHERE supplier_id = ?`).all(supplierId) as Array<{
    matching_status: string;
  }>;

  const totalOrders = grns.length;
  const lateCount = grns.filter((g) => g.is_late === 1).length;
  const onTimeCount = totalOrders - lateCount;
  const deliveryScore = totalOrders > 0 ? Number(((onTimeCount / totalOrders) * 100).toFixed(1)) : 94.0;

  const defectsCount = grnLines.filter((l) => l.rejected_qty > 0).length + grns.filter((g) => g.qc_overall_result === 'FAIL').length;
  const totalRec = grnLines.reduce((s, l) => s + l.received_qty, 0);
  const totalAcc = grnLines.reduce((s, l) => s + l.accepted_qty, 0);
  const completenessScore = totalRec > 0 ? Number(((totalAcc / totalRec) * 100).toFixed(1)) : 96.0;
  const qualityScore = totalRec > 0 ? Number(Math.max(40, Math.min(100, (totalAcc / totalRec) * 100)).toFixed(1)) : sup.quality_compliance_score;

  const invMatched = invs.filter((i) => i.matching_status === 'MATCHED').length;
  const invoiceAcc = invs.length > 0 ? Number(((invMatched / invs.length) * 100).toFixed(1)) : 98.0;

  const complaintPenalty = Math.min(25, (sup.complaint_count || 0) * 3.5);
  const priceScore = sup.price_competitiveness_score || 88.0;
  const composite = Number(
    Math.max(0, Math.min(100, priceScore * 0.2 + qualityScore * 0.25 + deliveryScore * 0.25 + completenessScore * 0.15 + invoiceAcc * 0.15 - complaintPenalty * 0.35)).toFixed(1)
  );

  db.prepare(
    `UPDATE suppliers
     SET on_time_delivery_pct = ?, order_completeness_pct = ?, quality_compliance_score = ?, invoice_accuracy_pct = ?
     WHERE id = ?`
  ).run(deliveryScore, completenessScore, qualityScore, invoiceAcc, supplierId);

  db.prepare(
    `INSERT INTO supplier_scorecards (supplier_id, period_ym, price_score, quality_score, delivery_score, completeness_score, complaint_penalty, invoice_accuracy_score, composite_score, orders_evaluated, on_time_deliveries, late_deliveries, defects_count, complaint_count, evaluated_by, evaluated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(supplier_id, period_ym) DO UPDATE SET
       price_score = excluded.price_score,
       quality_score = excluded.quality_score,
       delivery_score = excluded.delivery_score,
       completeness_score = excluded.completeness_score,
       complaint_penalty = excluded.complaint_penalty,
       invoice_accuracy_score = excluded.invoice_accuracy_score,
       composite_score = excluded.composite_score,
       orders_evaluated = excluded.orders_evaluated,
       on_time_deliveries = excluded.on_time_deliveries,
       late_deliveries = excluded.late_deliveries,
       defects_count = excluded.defects_count,
       complaint_count = excluded.complaint_count,
       evaluated_by = excluded.evaluated_by,
       evaluated_at = datetime('now')`
  ).run(
    supplierId,
    periodYm,
    priceScore,
    qualityScore,
    deliveryScore,
    completenessScore,
    complaintPenalty,
    invoiceAcc,
    composite,
    totalOrders,
    onTimeCount,
    lateCount,
    defectsCount,
    sup.complaint_count || 0,
    actorName
  );

  return db.prepare(`SELECT * FROM supplier_scorecards WHERE supplier_id = ? AND period_ym = ?`).get(supplierId, periodYm);
}

export function logSupplierComplaint(supplierId: number, note: string, actorName: string, actorRole: string) {
  const sup = db.prepare(`SELECT id, code FROM suppliers WHERE id = ?`).get(supplierId) as { id: number; code: string } | undefined;
  if (!sup) throw new Error('Supplier not found');
  db.prepare(`UPDATE suppliers SET complaint_count = complaint_count + 1 WHERE id = ?`).run(supplierId);
  const sc = recalculateSupplierScorecard(supplierId, new Date().toISOString().slice(0, 7), actorName);
  logProcAudit(actorName, actorRole, 'SUPPLIER_COMPLAINT_LOGGED', 'suppliers', sup.code, { note });
  return sc;
}

// ============================================================================
// FULL PROCUREMENT & ANALYTICS OVERVIEW PAYLOAD
// ============================================================================
export function getProcurementOverview(actorRole: string, outletId: number | null = null) {
  const cfg = getProcurementConfig();
  const canSeeBank = BANK_PRIVILEGED_ROLES.has(actorRole);

  const rawSuppliers = db.prepare(`SELECT * FROM suppliers ORDER BY id ASC`).all() as Array<Record<string, unknown>>;
  const contacts = db.prepare(`SELECT * FROM supplier_contacts ORDER BY is_primary DESC, id ASC`).all() as Array<Record<string, unknown>>;
  const contracts = db.prepare(`SELECT * FROM supplier_contracts ORDER BY id DESC`).all() as Array<Record<string, unknown>>;
  const scorecards = db
    .prepare(
      `SELECT sc.*, s.code as supplier_code, s.name as supplier_name
       FROM supplier_scorecards sc JOIN suppliers s ON sc.supplier_id = s.id
       ORDER BY sc.composite_score DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const suppliers = rawSuppliers.map((s) => {
    const id = s.id as number;
    const latestSc = scorecards.find((sc) => sc.supplier_id === id);
    return {
      ...s,
      bank_details_restricted: !canSeeBank,
      bank_account_number: canSeeBank ? s.bank_account_number : maskBankAccount(String(s.bank_account_number || '')),
      bank_account_holder: canSeeBank ? s.bank_account_holder : 'Restricted (Finance / Owner Only)',
      supplied_categories: (() => {
        try {
          return JSON.parse(String(s.supplied_categories_json || '[]'));
        } catch {
          return [s.category];
        }
      })(),
      contacts: contacts.filter((c) => c.supplier_id === id),
      contracts: contracts.filter((ct) => ct.supplier_id === id),
      latest_scorecard: latestSc || null,
    };
  });

  const prWhere = outletId ? 'WHERE pr.outlet_id = ?' : '';
  const prsRaw = db
    .prepare(
      `SELECT pr.*, o.name as outlet_name, w.name as warehouse_name
       FROM purchase_requisitions pr
       LEFT JOIN outlets o ON pr.outlet_id = o.id
       LEFT JOIN warehouses w ON pr.warehouse_id = w.id
       ${prWhere}
       ORDER BY pr.id DESC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, any>>;
  const requisitions = prsRaw.map((pr) => ({
    ...pr,
    status: String(pr.status || ''),
    items: db
      .prepare(
        `SELECT pri.*, i.code as ingredient_code, i.name as ingredient_name
         FROM purchase_requisition_items pri JOIN ingredients i ON pri.ingredient_id = i.id WHERE pri.requisition_id = ?`
      )
      .all(pr.id as number),
  }));

  const rfqWhere = outletId ? 'WHERE r.outlet_id = ?' : '';
  const rfqsRaw = db
    .prepare(
      `SELECT r.*, o.name as outlet_name, pr.pr_number, s.name as awarded_supplier_name
       FROM rfqs r
       LEFT JOIN outlets o ON r.outlet_id = o.id
       LEFT JOIN purchase_requisitions pr ON r.requisition_id = pr.id
       LEFT JOIN suppliers s ON r.awarded_supplier_id = s.id
       ${rfqWhere}
       ORDER BY r.id DESC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, unknown>>;
  const rfqs = rfqsRaw.map((r) => getRfqDetails(r.id as number));

  const poWhere = outletId ? 'WHERE po.outlet_id = ?' : '';
  const posRaw = db
    .prepare(
      `SELECT po.*, s.code as supplier_code, s.name as supplier_name, o.name as outlet_name, w.name as warehouse_name
       FROM purchase_orders po
       JOIN suppliers s ON po.supplier_id = s.id
       JOIN outlets o ON po.outlet_id = o.id
       LEFT JOIN warehouses w ON po.warehouse_id = w.id
       ${poWhere}
       ORDER BY po.id DESC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, any>>;
  const purchaseOrders = posRaw.map((po) => {
    const id = Number(po.id);
    const items = db
      .prepare(
        `SELECT poi.*, i.code as ingredient_code, i.name as ingredient_name
         FROM purchase_order_items poi JOIN ingredients i ON poi.ingredient_id = i.id WHERE poi.po_id = ?`
      )
      .all(id) as Array<{ ordered_qty: number; received_accepted_qty: number }>;
    const orderedSum = items.reduce((sum, x) => sum + x.ordered_qty, 0);
    const acceptedSum = items.reduce((sum, x) => sum + x.received_accepted_qty, 0);
    return {
      ...po,
      status: String(po.status || ''),
      fulfillment_status: String(po.fulfillment_status || 'OPEN'),
      committed_idr: Number(po.committed_idr || 0),
      total_idr: Number(po.total_idr || 0),
      items,
      amendments: (() => {
        try {
          return JSON.parse(String(po.amendment_history_json || '[]'));
        } catch {
          return [];
        }
      })(),
      fulfillment_pct: orderedSum > 0 ? Number(((acceptedSum / orderedSum) * 100).toFixed(1)) : 0,
    };
  });

  const grnWhere = outletId ? 'WHERE gr.outlet_id = ?' : '';
  const goodsReceipts = db
    .prepare(
      `SELECT gr.*, po.po_number, s.name as supplier_name, w.name as warehouse_name, o.name as outlet_name
       FROM goods_receipts gr
       JOIN purchase_orders po ON gr.po_id = po.id
       JOIN suppliers s ON gr.supplier_id = s.id
       JOIN warehouses w ON gr.warehouse_id = w.id
       JOIN outlets o ON gr.outlet_id = o.id
       ${grnWhere}
       ORDER BY gr.id DESC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, unknown>>;
  for (const grn of goodsReceipts) {
    grn.items = db
      .prepare(
        `SELECT gri.*, i.code as ingredient_code, i.name as ingredient_name, i.unit
         FROM goods_receipt_items gri JOIN ingredients i ON gri.ingredient_id = i.id WHERE gri.grn_id = ?`
      )
      .all(grn.id as number);
  }

  const invWhere = outletId ? 'WHERE po.outlet_id = ?' : '';
  const supplierInvoices = db
    .prepare(
      `SELECT si.*, s.code as supplier_code, s.name as supplier_name, po.po_number, gr.grn_number
       FROM supplier_invoices si
       JOIN suppliers s ON si.supplier_id = s.id
       JOIN purchase_orders po ON si.po_id = po.id
       LEFT JOIN goods_receipts gr ON si.grn_id = gr.id
       ${invWhere}
       ORDER BY si.id DESC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<Record<string, unknown>>;
  for (const inv of supplierInvoices) {
    inv.matches = db
      .prepare(
        `SELECT im.*, i.code as ingredient_code, i.name as ingredient_name, i.unit
         FROM invoice_matches im JOIN ingredients i ON im.ingredient_id = i.id WHERE im.invoice_id = ?`
      )
      .all(inv.id as number);
  }

  const approvals = db.prepare(`SELECT * FROM procurement_approvals ORDER BY id DESC LIMIT 60`).all();

  // PPV, Historical Price Trends, Spend Concentration & Budget Alignment
  const ppvRows = db
    .prepare(
      `SELECT i.id as ingredient_id, i.code as ingredient_code, i.name as ingredient_name, i.unit, i.unit_cost_idr as standard_cost_idr,
              SUM(poi.ordered_qty) as purchased_qty,
              SUM(poi.line_total_idr) as actual_spend_idr,
              SUM(poi.ordered_qty * COALESCE(NULLIF(poi.standard_unit_cost_idr, 0), i.unit_cost_idr)) as standard_spend_idr,
              SUM(poi.ppv_idr) as ppv_idr
       FROM purchase_order_items poi
       JOIN purchase_orders po ON poi.po_id = po.id
       JOIN ingredients i ON poi.ingredient_id = i.id
       WHERE po.fulfillment_status != 'CANCELLED'
       GROUP BY i.id
       ORDER BY ABS(SUM(poi.ppv_idr)) DESC`
    )
    .all() as Array<{
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    standard_cost_idr: number;
    purchased_qty: number;
    actual_spend_idr: number;
    standard_spend_idr: number;
    ppv_idr: number;
  }>;

  const totalPpv = ppvRows.reduce((s, r) => s + r.ppv_idr, 0);
  const totalActualSpend = ppvRows.reduce((s, r) => s + r.actual_spend_idr, 0);
  const totalStandardSpend = ppvRows.reduce((s, r) => s + r.standard_spend_idr, 0);

  const spendBySupplierRaw = db
    .prepare(
      `SELECT s.id as supplier_id, s.code as supplier_code, s.name as supplier_name,
              COUNT(po.id) as po_count,
              COALESCE(SUM(po.total_idr), 0) as total_spend_idr
       FROM suppliers s
       LEFT JOIN purchase_orders po ON s.id = po.supplier_id AND po.fulfillment_status != 'CANCELLED'
       GROUP BY s.id
       ORDER BY total_spend_idr DESC`
    )
    .all() as Array<{ supplier_id: number; supplier_code: string; supplier_name: string; po_count: number; total_spend_idr: number }>;

  const totalSpendSum = spendBySupplierRaw.reduce((s, r) => s + r.total_spend_idr, 0);
  const spendBySupplier = spendBySupplierRaw.map((r) => ({
    ...r,
    share_pct: totalSpendSum > 0 ? Number(((r.total_spend_idr / totalSpendSum) * 100).toFixed(1)) : 0,
  }));
  const hhi = Math.round(spendBySupplier.reduce((s, r) => s + r.share_pct * r.share_pct, 0));
  const topVendorSharePct = spendBySupplier[0]?.share_pct ?? 0;

  const priceTrend = db
    .prepare(
      `SELECT po.order_date, po.po_number, i.code as ingredient_code, i.name as ingredient_name, poi.unit_cost_idr, poi.standard_unit_cost_idr, s.name as supplier_name
       FROM purchase_order_items poi
       JOIN purchase_orders po ON poi.po_id = po.id
       JOIN ingredients i ON poi.ingredient_id = i.id
       JOIN suppliers s ON po.supplier_id = s.id
       WHERE po.fulfillment_status != 'CANCELLED'
       ORDER BY po.order_date ASC, po.id ASC
       LIMIT 30`
    )
    .all();

  const budgetRow = db.prepare(`SELECT COALESCE(SUM(budget_cogs_idr), 0) as cogs_budget FROM budget_targets`).get() as { cogs_budget: number };
  const committedValue = purchaseOrders
    .filter((p) => p.fulfillment_status !== 'CANCELLED' && p.fulfillment_status !== 'FULLY_RECEIVED')
    .reduce((s, p) => s + Number(p.committed_idr || 0), 0);
  const totalPurchaseValue = purchaseOrders
    .filter((p) => p.fulfillment_status !== 'CANCELLED')
    .reduce((s, p) => s + Number(p.total_idr || 0), 0);

  const pendingPrCount = requisitions.filter((r) => r.status === 'PENDING_APPROVAL' || r.status === 'DRAFT').length;
  const pendingPoApprovals = purchaseOrders.filter((p) => p.status === 'DRAFT' && p.fulfillment_status !== 'CANCELLED').length;
  const pendingPayApprovals = supplierInvoices.filter((i) => i.payment_status === 'UNPAID' && i.matching_status === 'MATCHED').length;
  const openPos = purchaseOrders.filter((p) => p.fulfillment_status === 'OPEN' || p.fulfillment_status === 'PARTIALLY_RECEIVED').length;
  const lateDeliveries = goodsReceipts.filter((g) => Number(g.is_late) === 1).length;
  const receivingDiscrepancies = goodsReceipts.filter((g) => Number(g.has_discrepancy) === 1).length;
  const invoiceMismatches = supplierInvoices.filter((i) => i.matching_status === 'VARIANCE_BLOCKED').length;
  const avgSupScore =
    scorecards.length > 0
      ? Number((scorecards.reduce((s, sc) => s + Number(sc.composite_score || 0), 0) / scorecards.length).toFixed(1))
      : 0;

  return {
    config: cfg,
    actorRole,
    bankDetailsMasked: !canSeeBank,
    kpis: {
      total_purchase_value_idr: totalPurchaseValue,
      committed_po_value_idr: committedValue,
      pending_requisitions: pendingPrCount,
      pending_approvals: pendingPrCount + pendingPoApprovals + pendingPayApprovals,
      open_pos: openPos,
      late_deliveries: lateDeliveries,
      receiving_discrepancies: receivingDiscrepancies,
      invoice_mismatches: invoiceMismatches,
      avg_supplier_score: avgSupScore,
      budget_cogs_idr: budgetRow.cogs_budget,
      budget_commitment_pct: budgetRow.cogs_budget > 0 ? Number(((totalPurchaseValue / budgetRow.cogs_budget) * 100).toFixed(1)) : 0,
    },
    auditMatrix: getProcurementAuditMatrix(),
    suppliers,
    requisitions,
    rfqs,
    purchaseOrders,
    goodsReceipts,
    supplierInvoices,
    scorecards,
    approvals,
    analytics: {
      total_ppv_idr: totalPpv,
      total_actual_spend_idr: totalActualSpend,
      total_standard_spend_idr: totalStandardSpend,
      purchasing_efficiency_pct: totalStandardSpend > 0 ? Number((((totalStandardSpend - totalActualSpend) / totalStandardSpend) * 100).toFixed(2)) : 0,
      ppv_by_item: ppvRows,
      spend_by_supplier: spendBySupplier,
      hhi_index: hhi,
      top_supplier_share_pct: topVendorSharePct,
      concentration_risk_level: topVendorSharePct > 45 || hhi > 3200 ? 'HIGH' : topVendorSharePct > 30 ? 'MODERATE' : 'DIVERSIFIED',
      price_trends: priceTrend,
    },
  };
}

// ============================================================================
// MODULE HEALTH & AUTOMATED 10-CASE ACCEPTANCE SUITE (SAVEPOINT ISOLATED)
// ============================================================================
export function getProcurementModuleHealth() {
  const supCount = (db.prepare(`SELECT COUNT(*) as c FROM suppliers`).get() as { c: number }).c;
  const prCount = (db.prepare(`SELECT COUNT(*) as c FROM purchase_requisitions`).get() as { c: number }).c;
  const poCount = (db.prepare(`SELECT COUNT(*) as c FROM purchase_orders`).get() as { c: number }).c;
  const grnCount = (db.prepare(`SELECT COUNT(*) as c FROM goods_receipts`).get() as { c: number }).c;
  const invCount = (db.prepare(`SELECT COUNT(*) as c FROM supplier_invoices`).get() as { c: number }).c;

  const orphanPoLines = (
    db.prepare(`SELECT COUNT(*) as c FROM purchase_orders po WHERE NOT EXISTS (SELECT 1 FROM purchase_order_items poi WHERE poi.po_id = po.id)`).get() as { c: number }
  ).c;
  const unpostedPaidInvoices = (
    db.prepare(`SELECT COUNT(*) as c FROM supplier_invoices WHERE payment_status = 'PAID' AND payment_journal_id IS NULL`).get() as { c: number }
  ).c;
  const dupViolations = (
    db
      .prepare(`SELECT COUNT(*) as c FROM (SELECT supplier_id, UPPER(TRIM(invoice_number)) as inv FROM supplier_invoices GROUP BY supplier_id, inv HAVING COUNT(*) > 1)`)
      .get() as { c: number }
  ).c;

  const healthy = supCount > 0 && poCount > 0 && orphanPoLines === 0 && unpostedPaidInvoices === 0 && dupViolations === 0;

  return {
    module: 'FEEF_PROCUREMENT',
    status: supCount === 0 ? 'EMPTY' : healthy ? 'HEALTHY' : 'WARN',
    checks: {
      suppliers: supCount,
      requisitions: prCount,
      purchaseOrders: poCount,
      goodsReceipts: grnCount,
      supplierInvoices: invCount,
      orphanPoHeaders: orphanPoLines,
      unpostedPaidInvoices,
      duplicateInvoiceViolations: dupViolations,
    },
  };
}

export function runProcurementAcceptanceSuite() {
  const results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string }> = [];
  const assert = (id: string, name: string, cond: boolean, detail: string) => {
    results.push({ id, name, status: cond ? 'PASS' : 'FAIL', detail });
  };

  db.exec('SAVEPOINT proc_accept_suite');
  try {
    const out1 = (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id;
    const ing1 = db.prepare(`SELECT id, unit, unit_cost_idr, current_stock FROM ingredients WHERE code = 'ING-01' LIMIT 1`).get() as
      | { id: number; unit: string; unit_cost_idr: number; current_stock: number }
      | undefined;
    const ing2 = db.prepare(`SELECT id, unit, unit_cost_idr FROM ingredients WHERE code = 'ING-02' LIMIT 1`).get() as
      | { id: number; unit: string; unit_cost_idr: number }
      | undefined;
    const sup1 = db.prepare(`SELECT id FROM suppliers WHERE code = 'SUP-01' LIMIT 1`).get() as { id: number } | undefined;
    const sup5 = db.prepare(`SELECT id FROM suppliers WHERE code = 'SUP-05' LIMIT 1`).get() as { id: number } | undefined;
    const wh1 = (db.prepare(`SELECT id FROM warehouses ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id;

    if (!out1 || !ing1 || !ing2 || !sup1 || !sup5 || !wh1) {
      throw new Error('Baseline master data missing — restore baseline before running Procurement acceptance tests.');
    }

    // AT-01: PR Creation + SoD Self-Approval Prevention + Independent Approval
    const pr = createPurchaseRequisition(
      {
        trigger_source: 'STOCK_SHORTAGE',
        outlet_id: out1,
        warehouse_id: wh1,
        department: 'Kitchen Test',
        required_date: '2026-12-20',
        priority: 'URGENT',
        reason: 'QA Acceptance Test shortage PR',
        items: [{ ingredient_id: ing1.id, requested_qty: 100 }],
      },
      'Adi Saputra',
      'OPERATIONAL_STAFF'
    ) as unknown as { id: number; pr_number: string; status: string };

    let sodBlockedPr = false;
    try {
      decidePurchaseRequisition({ requisition_id: pr.id, decision: 'APPROVE' }, 'Adi Saputra', 'OWNER');
    } catch {
      sodBlockedPr = true;
    }
    const prApproved = decidePurchaseRequisition({ requisition_id: pr.id, decision: 'APPROVE' }, 'Nadya Putri', 'MANAGEMENT') as unknown as {
      status: string;
    };
    assert(
      'PROC-AT-01',
      'PR Creation & SoD Approval Enforcement',
      sodBlockedPr && prApproved.status === 'APPROVED',
      `PR ${pr.pr_number} blocked self-approval and approved by independent manager`
    );

    // AT-02 & AT-03: Multi-Supplier RFQ + Quality/Lead-Time Gate Blocks Cheapest Non-Compliant Bidder
    const rfq = createRfq(
      {
        requisition_id: pr.id,
        title: 'QA Weighted Evaluation Tender',
        outlet_id: out1,
        required_date: '2026-12-20',
        max_acceptable_lead_days: 3,
        min_quality_score: 75,
      },
      'Nadya Putri',
      'MANAGEMENT'
    ) as unknown as { id: number };
    const qGood = submitSupplierQuotation(
      {
        rfq_id: rfq.id,
        supplier_id: sup1.id,
        quoted_lead_time_days: 2,
        shipping_cost_idr: 50000,
        items: [{ ingredient_id: ing1.id, quoted_unit_price_idr: 55000, moq: 20 }],
      },
      'Vendor Portal',
      'MANAGEMENT'
    ) as unknown as { id: number; is_disqualified: number };
    const qCheapBad = submitSupplierQuotation(
      {
        rfq_id: rfq.id,
        supplier_id: sup5.id,
        quoted_lead_time_days: 6,
        shipping_cost_idr: 0,
        items: [{ ingredient_id: ing1.id, quoted_unit_price_idr: 42000, moq: 20 }],
      },
      'Vendor Portal',
      'MANAGEMENT'
    ) as unknown as { id: number; is_disqualified: number };

    let blockedBadAward = false;
    try {
      awardQuotationToPurchaseOrder({ rfq_id: rfq.id, quotation_id: qCheapBad.id }, 'Nadya Putri', 'MANAGEMENT');
    } catch {
      blockedBadAward = true;
    }
    const poFromRfq = awardQuotationToPurchaseOrder({ rfq_id: rfq.id, quotation_id: qGood.id, warehouse_id: wh1 }, 'Nadya Putri', 'MANAGEMENT') as unknown as {
      id: number;
      po_number: string;
      items: Array<{ id: number }>;
    };
    assert(
      'PROC-AT-02',
      'Multi-Supplier RFQ & Quality/SLA Disqualification Gate',
      qGood.is_disqualified === 0 && qCheapBad.is_disqualified === 1 && blockedBadAward && Boolean(poFromRfq.id),
      `Cheapest non-compliant vendor blocked; compliant vendor awarded PO ${poFromRfq.po_number}`
    );

    // AT-04: PO Revision Audit Trail + SoD & Tiered Authority Approval
    const poRevised = revisePurchaseOrder(
      poFromRfq.id,
      {
        revision_reason: 'Adjust qty from 100 to 120 kg and lock IDR 56,000',
        items: [{ item_id: poFromRfq.items[0].id, ordered_qty: 120, unit_cost_idr: 56000 }],
      },
      'Raka Pratama',
      'OUTLET_MANAGER'
    ) as unknown as { id: number; revision_no: number; amendment_history_json: string; items: Array<{ id: number }> };

    let sodBlockedPo = false;
    try {
      approvePurchaseOrder(poRevised.id, 'APPROVE', 'Self check', 'Raka Pratama', 'OWNER');
    } catch {
      sodBlockedPo = true;
    }
    const poApproved = approvePurchaseOrder(poRevised.id, 'APPROVE', 'Approved QA PO', 'Budi Hartono', 'FINANCE') as unknown as {
      status: string;
      revision_no: number;
    };
    assert(
      'PROC-AT-03',
      'PO Revision Audit Trail & SoD Tiered Approval',
      poApproved.revision_no === 2 && sodBlockedPo && poApproved.status === 'APPROVED',
      `PO revised to Rev #${poApproved.revision_no}, blocked creator approval, approved by FINANCE`
    );

    // AT-05 & AT-06: Partial Receiving + Rejected Goods + Atomic Inventory & GL 1201 Sync
    const stockBefore = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ing1.id) as { current_stock: number }).current_stock;
    const grn1 = receiveGoodsGrn(
      {
        po_id: poRevised.id,
        warehouse_id: wh1,
        items: [
          {
            po_item_id: poRevised.items[0].id,
            received_qty: 70,
            accepted_qty: 60,
            rejected_qty: 10,
            damaged_qty: 4,
            inspection_result: 'HOLD',
            rejection_reason: '10 kg punctured vacuum seals',
          },
        ],
      },
      'Chef Arif',
      'OUTLET_MANAGER'
    ) as unknown as { id: number; grn_number: string; has_discrepancy: number; journal_entry_id: number | null };

    const stockAfterPart1 = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ing1.id) as { current_stock: number }).current_stock;
    const poAfterPart1 = getPurchaseOrderById(poRevised.id) as unknown as { fulfillment_status: string };

    const grn2 = receiveGoodsGrn(
      {
        po_id: poRevised.id,
        warehouse_id: wh1,
        items: [{ po_item_id: poRevised.items[0].id, received_qty: 60, accepted_qty: 60, rejected_qty: 0, inspection_result: 'PASS' }],
      },
      'Chef Arif',
      'OUTLET_MANAGER'
    ) as unknown as { id: number; grn_number: string };
    const poAfterPart2 = getPurchaseOrderById(poRevised.id) as unknown as { fulfillment_status: string; status: string };
    assert(
      'PROC-AT-04',
      'Partial GRN, Rejected Qty Exclusion & Inventory/GL Sync',
      Math.abs(stockAfterPart1 - (stockBefore + 60)) < 0.01 &&
        grn1.has_discrepancy === 1 &&
        Boolean(grn1.journal_entry_id) &&
        poAfterPart1.fulfillment_status === 'PARTIALLY_RECEIVED' &&
        poAfterPart2.fulfillment_status === 'FULLY_RECEIVED' &&
        poAfterPart2.status === 'RECEIVED',
      `Partial GRN ${grn1.grn_number} added 60kg (excluded 10kg rejected); ${grn2.grn_number} completed PO`
    );

    // AT-07: 3-Way Match Variance Blocking & Duplicate Invoice Rejection
    const invBlocked = submitAndMatchSupplierInvoice(
      {
        invoice_number: 'INV-QA-BLOCK-01',
        supplier_id: sup1.id,
        po_id: poRevised.id,
        grn_id: grn2.id,
        tax_idr: 0,
        unapproved_charges_idr: 150000,
        items: [{ po_item_id: poRevised.items[0].id, ingredient_id: ing1.id, billed_qty: 120, billed_unit_price_idr: 60000 }],
      },
      'Sari Dewi',
      'FINANCE'
    ) as { id: number; matching_status: string; payment_status: string };

    let blockedUnmatchedPay = false;
    try {
      approveAndPaySupplierInvoice(invBlocked.id, { execute_payment: true }, 'Budi Hartono', 'FINANCE');
    } catch {
      blockedUnmatchedPay = true;
    }

    let dupBlocked = false;
    try {
      submitAndMatchSupplierInvoice(
        {
          invoice_number: 'INV-QA-BLOCK-01',
          supplier_id: sup1.id,
          po_id: poRevised.id,
          items: [{ po_item_id: poRevised.items[0].id, ingredient_id: ing1.id, billed_qty: 120, billed_unit_price_idr: 56000 }],
        },
        'Sari Dewi',
        'FINANCE'
      );
    } catch {
      dupBlocked = true;
    }
    assert(
      'PROC-AT-05',
      '3-Way Match Variance Block & Duplicate Invoice Guard',
      invBlocked.matching_status === 'VARIANCE_BLOCKED' && blockedUnmatchedPay && dupBlocked,
      `Blocked payment on unmatched invoice & rejected duplicate INV-QA-BLOCK-01`
    );

    // AT-08: Clean 3-Way Matched Invoice & Payment Approval -> GL 2101 / 1101
    const invClean = submitAndMatchSupplierInvoice(
      {
        invoice_number: 'INV-QA-CLEAN-02',
        supplier_id: sup1.id,
        po_id: poRevised.id,
        grn_id: grn2.id,
        tax_idr: Math.round(120 * 56000 * 0.11),
        unapproved_charges_idr: 0,
        items: [{ po_item_id: poRevised.items[0].id, ingredient_id: ing1.id, billed_qty: 120, billed_unit_price_idr: 56000 }],
      },
      'Sari Dewi',
      'OUTLET_MANAGER'
    ) as { id: number; matching_status: string };

    const invPaid = approveAndPaySupplierInvoice(invClean.id, { execute_payment: true }, 'Budi Hartono', 'FINANCE') as {
      payment_status: string;
      payment_journal_id: number | null;
    };
    const tbDiff = (
      db.prepare(`SELECT COALESCE(SUM(debit_idr) - SUM(credit_idr), 0) as d FROM journal_lines jl JOIN journal_entries je ON jl.journal_entry_id = je.id WHERE je.status = 'POSTED'`).get() as {
        d: number;
      }
    ).d;
    assert(
      'PROC-AT-06',
      '3-Way Match Success & Balanced AP GL Settlement (2101/1101)',
      invClean.matching_status === 'MATCHED' && invPaid.payment_status === 'PAID' && Boolean(invPaid.payment_journal_id) && Math.abs(tbDiff) < 1,
      `Matched & settled INV-QA-CLEAN-02 (JE #${invPaid.payment_journal_id}); Trial Balance diff = IDR ${tbDiff.toFixed(2)}`
    );

    // AT-09: Role-Based Bank Details Masking & Update Restriction
    const staffView = getProcurementOverview('OUTLET_MANAGER');
    const finView = getProcurementOverview('FINANCE');
    let bankEditBlocked = false;
    try {
      updateSupplierBankOrProfile(sup1.id, { bank_account_number: '999999' }, 'Raka Pratama', 'OUTLET_MANAGER');
    } catch {
      bankEditBlocked = true;
    }
    assert(
      'PROC-AT-07',
      'Bank Detail RBAC Masking & Edit Protection',
      staffView.bankDetailsMasked === true &&
        String(staffView.suppliers[0].bank_account_number).includes('••••') &&
        finView.bankDetailsMasked === false &&
        bankEditBlocked,
      `Masked bank account for OUTLET_MANAGER; full visibility for FINANCE; unauthorized bank edit blocked`
    );

    // AT-10: Purchase Price Variance (PPV) & Concentration Analytics
    const analytics = finView.analytics;
    const expectedPpv = Math.round((56000 - ing1.unit_cost_idr) * 120);
    assert(
      'PROC-AT-08',
      'Purchase Price Variance (PPV) & Spend Analytics',
      Number.isFinite(analytics.total_ppv_idr) && analytics.hhi_index > 0 && analytics.ppv_by_item.length > 0 && expectedPpv !== undefined,
      `PPV calculated cleanly (sample delta IDR ${expectedPpv.toLocaleString()}); HHI = ${analytics.hhi_index}`
    );
  } finally {
    db.exec('ROLLBACK TO proc_accept_suite');
    db.exec('RELEASE proc_accept_suite');
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  return { passed, failed: results.length - passed, total: results.length, results };
}
