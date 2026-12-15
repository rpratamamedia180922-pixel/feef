import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';
import {
  decideFoodWaste,
  getFoodCostConfig,
  getFoodCostVarianceOverview,
  recordFoodWaste,
} from '../../foodCostEngine.ts';
import { getMenuEngineeringOverview } from '../../menuEngineeringEngine.ts';
import { isRoleAuthorizedByList } from '../../core/security/rbac.ts';

function genCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

// ============================================================================
// MODULE 04: FOOD WASTE, YIELD & PRODUCTION EFFICIENCY MANAGEMENT
// ============================================================================
export const P1_WASTE_GROUPS = {
  PREPARATION: ['PREP_TRIMMING', 'OVER_TRIM', 'PREP_LOSS', 'PREP_MISTAKE'],
  PRODUCTION: ['BURNT', 'OVERCOOKED', 'BURNT_OVERCOOKED', 'OVERPRODUCTION', 'QC_REJECT'],
  STORAGE: ['SPOILAGE', 'EXPIRED', 'COLD_CHAIN_FAILURE'],
  SERVICE: ['CUSTOMER_RETURN', 'DROPPED_SPILL', 'WRONG_ORDER'],
  INVENTORY_LOSS: ['DAMAGED_PACKAGING', 'SHRINKAGE', 'UNEXPLAINED_LOSS'],
} as const;

export function mapReasonToWasteGroup(reasonCode: string): keyof typeof P1_WASTE_GROUPS {
  const up = String(reasonCode || '').toUpperCase();
  for (const [grp, codes] of Object.entries(P1_WASTE_GROUPS)) {
    if ((codes as readonly string[]).includes(up)) return grp as keyof typeof P1_WASTE_GROUPS;
  }
  if (up.includes('EXPIR') || up.includes('SPOIL') || up.includes('TEMP')) return 'STORAGE';
  if (up.includes('PREP') || up.includes('TRIM')) return 'PREPARATION';
  if (up.includes('SERV') || up.includes('CUST')) return 'SERVICE';
  if (up.includes('PACK') || up.includes('SHRINK')) return 'INVENTORY_LOSS';
  return 'PRODUCTION';
}

export function getWasteYieldOverview(outletId?: number | null) {
  const fc = getFoodCostVarianceOverview({ outletId: outletId ?? null, scope: 'ACTUAL_ONLY' });
  const cfg = getFoodCostConfig() as { waste_auto_approve_threshold_idr?: number };
  const thresholdIdr = Number(cfg?.waste_auto_approve_threshold_idr ?? 150000);

  const wasteRecords = (fc.wasteRecords || []).map((w) => ({
    ...w,
    waste_group: mapReasonToWasteGroup(w.reason_code),
    requires_manager_approval: w.waste_cost_idr > thresholdIdr || w.status === 'PENDING',
  }));

  const byGroupMap = new Map<string, { group: string; count: number; costIdr: number; qty: number }>();
  for (const grp of Object.keys(P1_WASTE_GROUPS)) {
    byGroupMap.set(grp, { group: grp, count: 0, costIdr: 0, qty: 0 });
  }
  for (const w of wasteRecords) {
    if (w.status === 'REJECTED') continue;
    const g = byGroupMap.get(w.waste_group)!;
    g.count += 1;
    g.costIdr += Math.round(Number(w.waste_cost_idr || 0));
    g.qty += Number(w.qty_wasted || 0);
  }

  const yields = db
    .prepare(
      `SELECT ym.*, o.code as outlet_code, o.name as outlet_name, p.sku, p.name as product_name, i.code as ingredient_code, i.name as ingredient_name
       FROM p1_yield_measurements ym
       JOIN outlets o ON ym.outlet_id = o.id
       LEFT JOIN products p ON ym.product_id = p.id
       LEFT JOIN ingredients i ON ym.ingredient_id = i.id
       ${outletId ? 'WHERE ym.outlet_id = ?' : ''}
       ORDER BY ym.id DESC LIMIT 60`
    )
    .all(...(outletId ? [outletId] : [])) as Array<{
    stage: string;
    input_qty: number;
    expected_output_qty: number;
    actual_output_qty: number;
    standard_yield_pct: number;
    actual_yield_pct: number;
    variance_cost_idr: number;
  }>;

  const insights = db
    .prepare(
      `SELECT wi.*, o.name as outlet_name
       FROM p1_waste_insights wi
       LEFT JOIN outlets o ON wi.outlet_id = o.id
       ${outletId ? 'WHERE wi.outlet_id = ? OR wi.outlet_id IS NULL' : ''}
       ORDER BY CASE wi.evidence_status WHEN 'HYPOTHESIS' THEN 0 ELSE 1 END, wi.id DESC`
    )
    .all(...(outletId ? [outletId] : []));

  const totalApprovedWasteIdr = wasteRecords
    .filter((w) => w.status === 'APPROVED')
    .reduce((s, w) => s + Math.round(w.waste_cost_idr || 0), 0);
  const totalPendingWasteIdr = wasteRecords
    .filter((w) => w.status === 'PENDING')
    .reduce((s, w) => s + Math.round(w.waste_cost_idr || 0), 0);
  const consumptionDenom = Math.max(fc.summary.actual_cogs_with_ppv_idr, fc.summary.theoretical_cogs_idr, 1);
  const totalInputQty = yields.reduce((s, y) => s + Number(y.input_qty || 0), 0);
  const totalWasteQty = wasteRecords.filter((w) => w.status !== 'REJECTED').reduce((s, w) => s + Number(w.qty_wasted || 0), 0);
  const avgYieldPct =
    yields.reduce((s, y) => s + Number(y.expected_output_qty || 0), 0) > 0
      ? Number(
          (
            (yields.reduce((s, y) => s + Number(y.actual_output_qty || 0), 0) /
              yields.reduce((s, y) => s + Number(y.expected_output_qty || 0), 0)) *
            100
          ).toFixed(2)
        )
      : 100;

  return {
    kpis: {
      approvedWasteCostIdr: totalApprovedWasteIdr,
      pendingWasteCostIdr: totalPendingWasteIdr,
      wasteOverConsumptionPct: Number(((totalApprovedWasteIdr / consumptionDenom) * 100).toFixed(2)),
      wasteOverProdInputPct: totalInputQty > 0 ? Number(((totalWasteQty / totalInputQty) * 100).toFixed(2)) : 0,
      avgKitchenYieldPct: avgYieldPct,
      yieldVarianceCostIdr: Math.round(yields.reduce((s, y) => s + Number(y.variance_cost_idr || 0), 0)),
      thresholdApprovalIdr: thresholdIdr,
    },
    wasteGroups: Array.from(byGroupMap.values()),
    wasteRecords,
    yieldMeasurements: yields,
    insights,
  };
}

export function recordP1Waste(
  input: {
    warehouse_id: number;
    ingredient_id?: number | null;
    product_id?: number | null;
    waste_group: keyof typeof P1_WASTE_GROUPS;
    reason_code?: string;
    qty_wasted: number;
    unit?: string;
    responsible_employee?: string;
    evidence_ref?: string;
    notes?: string;
    request_auto_approve?: boolean;
  },
  actorName: string,
  actorRole: string
) {
  const cfg = getFoodCostConfig() as { waste_auto_approve_threshold_idr?: number };
  const thresholdIdr = Number(cfg?.waste_auto_approve_threshold_idr ?? 150000);
  const reason = input.reason_code || (P1_WASTE_GROUPS[input.waste_group]?.[0] ?? 'SPOILAGE');

  const rec = recordFoodWaste({
    warehouse_id: input.warehouse_id,
    ingredient_id: input.ingredient_id ?? null,
    product_id: input.product_id ?? null,
    reason_code: reason,
    qty_wasted: input.qty_wasted,
    unit: input.unit,
    responsible_employee: input.responsible_employee || actorName,
    evidence_ref: input.evidence_ref || '',
    notes: `[${input.waste_group}] ${input.notes || reason}`,
    auto_approve: false,
    actorName,
    actorRole,
  }) as { id: number; waste_cost_idr: number };

  if (input.request_auto_approve && Number(rec.waste_cost_idr || 0) <= thresholdIdr && isRoleAuthorizedByList(actorRole, ['OUTLET_MANAGER', 'OPERATIONS_MANAGER', 'OWNER', 'MANAGEMENT'])) {
    return decideFoodWaste(rec.id, { action: 'APPROVE', actorName, actorRole });
  }
  return rec;
}

export function recordYieldMeasurement(
  input: {
    outlet_id: number;
    stage: 'RAW_INGREDIENT' | 'PREPARATION' | 'COOKING' | 'BATCH' | 'FINISHED_PRODUCT';
    product_id?: number | null;
    ingredient_id?: number | null;
    production_batch_id?: number | null;
    input_qty: number;
    actual_output_qty: number;
    standard_yield_pct?: number;
    unit?: string;
    notes?: string;
  },
  actorName: string
) {
  const inQty = Math.max(0.01, Number(input.input_qty));
  const actOut = Math.max(0, Number(input.actual_output_qty));
  const stdYield = Math.max(1, Math.min(100, Number(input.standard_yield_pct ?? 92)));
  const expOut = Number(((inQty * stdYield) / 100).toFixed(3));
  const lossQty = Number(Math.max(0, inQty - actOut).toFixed(3));
  const actYield = Number(((actOut / inQty) * 100).toFixed(2));
  const yieldVarPct = Number((actYield - stdYield).toFixed(2));

  let unitCost = 22000;
  if (input.ingredient_id) {
    const ing = db.prepare(`SELECT unit_cost_idr FROM ingredients WHERE id = ?`).get(input.ingredient_id) as { unit_cost_idr: number } | undefined;
    if (ing) unitCost = ing.unit_cost_idr;
  }
  const varianceCostIdr = Math.max(0, Math.round((expOut - actOut) * unitCost));
  const code = genCode('YLD');

  const res = db
    .prepare(
      `INSERT INTO p1_yield_measurements (
        measurement_code, outlet_id, stage, product_id, ingredient_id, production_batch_id, measurement_date,
        input_qty, expected_output_qty, actual_output_qty, loss_qty, unit, standard_yield_pct, actual_yield_pct,
        yield_variance_pct, variance_cost_idr, recorded_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?, date('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      input.outlet_id,
      input.stage,
      input.product_id ?? null,
      input.ingredient_id ?? null,
      input.production_batch_id ?? null,
      inQty,
      expOut,
      actOut,
      lossQty,
      input.unit || 'kg',
      stdYield,
      actYield,
      yieldVarPct,
      varianceCostIdr,
      actorName,
      input.notes || ''
    );

  return db.prepare(`SELECT * FROM p1_yield_measurements WHERE id = ?`).get(res.lastInsertRowid);
}

export function confirmWasteInsight(insightId: number, measuredSavingsIdr: number | null, actorName: string) {
  const row = db.prepare(`SELECT * FROM p1_waste_insights WHERE id = ?`).get(insightId) as { id: number } | undefined;
  if (!row) throw new Error('Waste insight not found.');
  db.prepare(`UPDATE p1_waste_insights SET evidence_status = 'CONFIRMED', measured_savings_idr = COALESCE(?, measured_savings_idr), confirmed_by = ?, confirmed_at = datetime('now') WHERE id = ?`).run(
    measuredSavingsIdr,
    actorName,
    row.id
  );
  return db.prepare(`SELECT * FROM p1_waste_insights WHERE id = ?`).get(row.id);
}

// ============================================================================
// MODULE 05: FOOD COST VARIANCE & PROFITABILITY INTELLIGENCE
// ============================================================================
export function getP1FoodCostIntelligence(params: { outletId?: number | null; periodYm?: string | null; scope?: 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC' } = {}) {
  const scope = params.scope ?? 'ACTUAL_ONLY';
  const base = getFoodCostVarianceOverview({
    outletId: params.outletId ?? null,
    periodYm: params.periodYm ?? null,
    scope,
  });

  // Strict 5-Way Reconciled Variance Decomposition: Price + Quantity + Yield + Waste + Mix = Total Variance
  const totalVarianceIdr = Math.round(base.summary.total_variance_idr || 0);
  const priceVarianceIdr = Math.round(base.summary.ppv_idr || 0);
  const wasteVarianceIdr = Math.round(base.summary.waste_cost_idr || 0);
  const yieldVarianceIdr = Math.round(base.summary.yield_variance_idr || 0);
  const mixVarianceIdr = Math.round(base.varianceWaterfall?.recipe_change_variance_idr || 0);
  // Residual balances equation identically without double-counting waste or yield
  const quantityVarianceIdr = totalVarianceIdr - (priceVarianceIdr + wasteVarianceIdr + yieldVarianceIdr + mixVarianceIdr);

  const negativeVarianceAnomaly = totalVarianceIdr < -50000;
  const menuIntel = getMenuEngineeringOverview({ scope, outletId: params.outletId ?? null });

  const snapshots = db
    .prepare(`SELECT s.*, o.name as outlet_name FROM p1_food_cost_snapshots s LEFT JOIN outlets o ON s.outlet_id = o.id ORDER BY s.id DESC LIMIT 24`)
    .all();

  return {
    ...base,
    fiveWayDecomposition: {
      theoreticalCogsIdr: base.summary.theoretical_cogs_idr,
      actualCogsIdr: base.summary.actual_cogs_with_ppv_idr,
      totalVarianceIdr,
      priceVarianceIdr,
      quantityVarianceIdr,
      yieldVarianceIdr,
      wasteVarianceIdr,
      mixVarianceIdr,
      reconciledSumIdr: priceVarianceIdr + quantityVarianceIdr + yieldVarianceIdr + wasteVarianceIdr + mixVarianceIdr,
      reconciliationDiffIdr: totalVarianceIdr - (priceVarianceIdr + quantityVarianceIdr + yieldVarianceIdr + wasteVarianceIdr + mixVarianceIdr),
      negativeVarianceAnomaly,
      negativeVarianceNotice: negativeVarianceAnomaly
        ? 'Negative (favorable) variance exceeds threshold — investigate under-portioning, missing GRN postings, or stock count miscounts.'
        : 'Variance polarity within normal operational tolerance.',
    },
    outletBreakdown: base.outletComparison ?? [],
    productBreakdown: base.productProfitability ?? [],
    ingredientBreakdown: base.ingredientVariances ?? [],
    menuProfitability: menuIntel.items ?? [],
    snapshots,
  };
}

export function saveFoodCostSnapshot(outletId: number | null, periodYm: string, actorName: string) {
  const intel = getP1FoodCostIntelligence({ outletId, periodYm });
  const d = intel.fiveWayDecomposition;
  const code = genCode('FCS');
  const res = db
    .prepare(
      `INSERT INTO p1_food_cost_snapshots (
        snapshot_code, outlet_id, period_ym, net_sales_idr, theoretical_cogs_idr, actual_cogs_idr,
        total_variance_idr, price_variance_idr, quantity_variance_idr, yield_variance_idr, waste_variance_idr, mix_variance_idr, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      outletId,
      periodYm,
      intel.summary.net_sales_idr,
      d.theoreticalCogsIdr,
      d.actualCogsIdr,
      d.totalVarianceIdr,
      d.priceVarianceIdr,
      d.quantityVarianceIdr,
      d.yieldVarianceIdr,
      d.wasteVarianceIdr,
      d.mixVarianceIdr,
      actorName
    );
  return db.prepare(`SELECT * FROM p1_food_cost_snapshots WHERE id = ?`).get(res.lastInsertRowid);
}

export function getFoodCost8LevelDrilldown(params: { outletId?: number | null; productId?: number | null; ingredientId?: number | null }) {
  const overview = getP1FoodCostIntelligence({ outletId: params.outletId ?? null });
  const outlets = db.prepare(`SELECT id, code, name, city, COALESCE(region, 'Jabodetabek') as region FROM outlets ORDER BY id ASC`).all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    region: string;
  }>;

  const prodRows = overview.productBreakdown ?? [];
  const selectedProd = params.productId ? prodRows.find((p) => p.product_id === params.productId) : prodRows[0];
  const recipeLines = selectedProd
    ? db
        .prepare(
          `SELECT r.*, i.code as ingredient_code, i.name as ingredient_name, i.unit_cost_idr
           FROM recipes r JOIN ingredients i ON r.ingredient_id = i.id
           WHERE r.product_id = ? AND r.effective_to IS NULL`
        )
        .all(selectedProd.product_id)
    : [];

  const targetIngId = params.ingredientId ?? (recipeLines[0] as { ingredient_id?: number } | undefined)?.ingredient_id ?? null;
  const ledgerTrace = targetIngId
    ? db
        .prepare(
          `SELECT il.*, w.code as warehouse_code, w.name as warehouse_name
           FROM inventory_ledger il JOIN warehouses w ON il.warehouse_id = w.id
           WHERE il.ingredient_id = ?
           ORDER BY il.id DESC LIMIT 20`
        )
        .all(targetIngId)
    : [];

  const supplierPurchases = targetIngId
    ? db
        .prepare(
          `SELECT poi.po_id, po.po_number, po.order_date, s.name as supplier_name, poi.ordered_qty, poi.unit_cost_idr,
                  poi.standard_unit_cost_idr, poi.ppv_idr
           FROM purchase_order_items poi
           JOIN purchase_orders po ON poi.po_id = po.id
           JOIN suppliers s ON po.supplier_id = s.id
           WHERE poi.ingredient_id = ?
           ORDER BY po.id DESC LIMIT 15`
        )
        .all(targetIngId)
    : [];

  return {
    levels: {
      level1Corporate: overview.fiveWayDecomposition,
      level2Regions: Array.from(
        outlets.reduce((m, o) => {
          m.set(o.region, (m.get(o.region) ?? 0) + 1);
          return m;
        }, new Map<string, number>()).entries()
      ).map(([region, outletCount]) => ({ region, outletCount })),
      level3Outlets: overview.outletBreakdown ?? [],
      level4Products: prodRows,
      level5RecipeBom: recipeLines,
      level6Ingredients: overview.ingredientBreakdown ?? [],
      level7InventoryLedger: ledgerTrace,
      level8SupplierPurchases: supplierPurchases,
    },
  };
}

// ============================================================================
// MODULE 06: BUDGET, EXPENSE & OPERATIONAL COST CONTROL
// ============================================================================
export const P1_EXPENSE_STAGES = [
  'EXPENSE_REQUEST',
  'DOCUMENT_SUBMITTED',
  'MANAGER_REVIEW',
  'APPROVED',
  'RECORDED',
  'PAID',
  'POSTED_TO_GL',
  'RECONCILED',
] as const;

export function getBudgetExpenseControlOverview(outletId?: number | null, periodYm?: string | null) {
  const targetPeriod = periodYm || new Date().toISOString().slice(0, 7);
  const budgets = db
    .prepare(
      `SELECT fb.*, o.code as outlet_code, o.name as outlet_name
       FROM financial_budgets fb
       LEFT JOIN outlets o ON fb.outlet_id = o.id
       WHERE (? = '' OR fb.period_ym = ?)
         ${outletId ? 'AND (fb.outlet_id = ? OR fb.outlet_id IS NULL)' : ''}
       ORDER BY fb.period_ym DESC, fb.id DESC`
    )
    .all(targetPeriod, targetPeriod, ...(outletId ? [outletId] : [])) as Array<{ id: number; total_budget_idr: number; status: string }>;

  const budgetLines = db
    .prepare(
      `SELECT bl.*, fb.budget_code, fb.budget_name, fb.outlet_id, fb.status as budget_status
       FROM budget_lines bl
       JOIN financial_budgets fb ON bl.budget_id = fb.id
       ${outletId ? 'WHERE (fb.outlet_id = ? OR fb.outlet_id IS NULL)' : ''}
       ORDER BY bl.id DESC`
    )
    .all(...(outletId ? [outletId] : []));

  const expenses = db
    .prepare(
      `SELECT er.*, o.code as outlet_code, o.name as outlet_name, coa.account_name
       FROM expense_requests er
       JOIN outlets o ON er.outlet_id = o.id
       LEFT JOIN chart_of_accounts coa ON er.account_code = coa.account_code
       ${outletId ? 'WHERE er.outlet_id = ?' : ''}
       ORDER BY er.id DESC`
    )
    .all(...(outletId ? [outletId] : [])) as Array<{
    id: number;
    expense_number: string;
    outlet_id: number;
    category_code: string;
    vendor_name: string;
    invoice_number: string;
    receipt_ref: string;
    total_idr: number;
    status: string;
    workflow_stage: string;
    requested_by: string;
    approved_by: string;
    paid_by: string;
    journal_entry_id: number | null;
  }>;

  const approvalMatrix = db.prepare(`SELECT * FROM p1_expense_approval_matrix WHERE active = 1 ORDER BY min_amount_idr ASC`).all();
  const commitments = db
    .prepare(
      `SELECT bc.*, o.name as outlet_name
       FROM p1_budget_commitments bc
       JOIN outlets o ON bc.outlet_id = o.id
       ${outletId ? 'WHERE bc.outlet_id = ?' : ''}
       ORDER BY bc.id DESC`
    )
    .all(...(outletId ? [outletId] : []));

  // Strict Commitment vs Posted vs Paid calculation (no double counting)
  const approvedBudgetIdr = budgets
    .filter((b) => ['APPROVED', 'LOCKED'].includes(b.status))
    .reduce((s, b) => s + Math.round(b.total_budget_idr || 0), 0);

  const committedPoRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_idr), 0) as po_committed
       FROM purchase_orders
       WHERE status IN ('APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED')
         ${outletId ? 'AND outlet_id = ?' : ''}`
    )
    .get(...(outletId ? [outletId] : [])) as { po_committed: number };

  let pendingCommittedExp = 0;
  let actualPostedExp = 0;
  let paidExp = 0;
  let missingDocCount = 0;
  const invSeen = new Map<string, number>();
  const duplicateAlerts: Array<{ vendor: string; invoice: string; count: number }> = [];

  for (const e of expenses) {
    if (e.status === 'REJECTED') continue;
    const stage = e.workflow_stage || e.status;
    if (['EXPENSE_REQUEST', 'DOCUMENT_SUBMITTED', 'MANAGER_REVIEW', 'PENDING_APPROVAL', 'APPROVED', 'RECORDED'].includes(stage)) {
      pendingCommittedExp += Math.round(e.total_idr || 0);
    } else if (['PAID', 'POSTED', 'POSTED_TO_GL', 'RECONCILED'].includes(stage)) {
      actualPostedExp += Math.round(e.total_idr || 0);
    }
    if (['PAID', 'RECONCILED'].includes(stage) || e.paid_by) {
      paidExp += Math.round(e.total_idr || 0);
    }
    if (!e.receipt_ref && !e.invoice_number) missingDocCount++;
    const invKey = (e.invoice_number || e.receipt_ref || '').trim().toUpperCase();
    if (invKey) {
      const k = `${e.vendor_name.trim().toUpperCase()}::${invKey}`;
      invSeen.set(k, (invSeen.get(k) ?? 0) + 1);
    }
  }

  for (const [k, cnt] of invSeen.entries()) {
    if (cnt > 1) {
      const [vendor, invoice] = k.split('::');
      duplicateAlerts.push({ vendor, invoice, count: cnt });
    }
  }

  const totalCommittedIdr = Math.round(pendingCommittedExp + Number(committedPoRow.po_committed || 0));
  const remainingBudgetIdr = approvedBudgetIdr - totalCommittedIdr - actualPostedExp;
  const recurringTemplates = db.prepare(`SELECT * FROM recurring_expenses WHERE active = 1`).all() as Array<{ amount_idr: number }>;
  const monthlyRecurringForecastIdr = recurringTemplates.reduce((s, r) => s + Math.round(r.amount_idr || 0), 0);

  return {
    kpis: {
      periodYm: targetPeriod,
      approvedBudgetIdr,
      committedIdr: totalCommittedIdr,
      actualPostedIdr: actualPostedExp,
      paidIdr: paidExp,
      remainingBudgetIdr,
      utilizationPct: approvedBudgetIdr > 0 ? Number((((totalCommittedIdr + actualPostedExp) / approvedBudgetIdr) * 100).toFixed(1)) : 0,
      missingDocCount,
      duplicateInvoiceCount: duplicateAlerts.length,
      monthlyRecurringForecastIdr,
    },
    budgets,
    budgetLines,
    expenses,
    approvalMatrix,
    commitments,
    duplicateAlerts,
  };
}

export function createP1ExpenseWorkflowRequest(
  input: {
    outlet_id: number;
    expense_date?: string;
    category_code: string;
    account_code?: string;
    vendor_name: string;
    description: string;
    amount_idr: number;
    tax_idr?: number;
    payment_method?: 'BANK_TRANSFER' | 'PETTY_CASH' | 'CORPORATE_CARD';
    invoice_number?: string;
    receipt_ref?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!input.vendor_name?.trim() || !input.description?.trim()) {
    throw new Error('Vendor name and description are required.');
  }
  const amount = Math.round(Number(input.amount_idr || 0));
  const tax = Math.max(0, Math.round(Number(input.tax_idr || 0)));
  if (amount <= 0) throw new Error('Expense amount must be greater than zero.');
  const total = amount + tax;
  const expDate = input.expense_date || new Date().toISOString().slice(0, 10);
  const periodYm = expDate.slice(0, 7);

  // Duplicate invoice guard
  const invNo = (input.invoice_number || '').trim();
  if (invNo) {
    const dup = db
      .prepare(`SELECT expense_number FROM expense_requests WHERE UPPER(vendor_name) = UPPER(?) AND UPPER(invoice_number) = UPPER(?) AND status != 'REJECTED' LIMIT 1`)
      .get(input.vendor_name.trim(), invNo) as { expense_number: string } | undefined;
    if (dup) {
      throw new Error(`Duplicate invoice detected: Invoice '${invNo}' for vendor '${input.vendor_name}' already exists (${dup.expense_number}).`);
    }
  }

  // Period lock check
  const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(periodYm) as { is_locked: number } | undefined;
  if (lockRow?.is_locked === 1) {
    throw new Error(`Accounting period ${periodYm} is locked.`);
  }

  const accCode = input.account_code || (input.category_code === 'RENT' ? '6102' : input.category_code === 'MARKETING' ? '6104' : '6103');
  const expNum = genCode('EXP');
  const hasDoc = Boolean(invNo || input.receipt_ref?.trim());
  const stage = hasDoc ? 'DOCUMENT_SUBMITTED' : 'EXPENSE_REQUEST';

  const res = db
    .prepare(
      `INSERT INTO expense_requests (
        expense_number, outlet_id, expense_date, period_ym, category_code, account_code, vendor_name, description,
        amount_idr, tax_idr, total_idr, payment_method, invoice_number, receipt_ref, budget_checked, status, workflow_stage, requested_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'PENDING_APPROVAL', ?, ?)`
    )
    .run(
      expNum,
      input.outlet_id,
      expDate,
      periodYm,
      input.category_code || 'UTILITIES',
      accCode,
      input.vendor_name.trim(),
      input.description.trim(),
      amount,
      tax,
      total,
      input.payment_method || 'BANK_TRANSFER',
      invNo,
      input.receipt_ref || invNo,
      stage,
      actorName
    );
  const id = Number(res.lastInsertRowid);

  // Record Budget Commitment cleanly (Committed ≠ Posted)
  db.prepare(
    `INSERT INTO p1_budget_commitments (commitment_code, outlet_id, period_ym, category_code, account_code, source_type, source_id, source_ref, committed_idr, status)
     VALUES (?, ?, ?, ?, ?, 'EXPENSE_REQUEST', ?, ?, ?, 'COMMITTED')`
  ).run(genCode('CMT'), input.outlet_id, periodYm, input.category_code || 'UTILITIES', accCode, id, expNum, total);

  if (!hasDoc) {
    db.prepare(`
      INSERT OR IGNORE INTO p1_operational_alerts (
        alert_code, category, severity, domain, outlet_id, entity_type, entity_id,
        title, description, metric_name, observed_value, threshold_value, unit,
        status, assigned_role, recommended_action, created_by
      ) VALUES (?, 'UNUSUAL_EXPENSE_SPIKE', 'MEDIUM', 'COST_FINANCIAL', ?, 'expense_requests', ?, ?, ?, 'Missing Document', 1, 0, 'doc', 'NEW', 'FINANCE_MANAGER', 'Attach receipt or supplier invoice before approval.', ?)
    `).run(`ALT-DOC-${expNum}`, input.outlet_id, expNum, `Missing Expense Document: ${expNum}`, `Expense ${expNum} submitted without invoice/receipt reference.`, actorName);
  }

  return db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(id);
}

export function advanceExpenseWorkflowStage(
  expenseId: number,
  params: {
    next_stage: 'DOCUMENT_SUBMITTED' | 'MANAGER_REVIEW' | 'APPROVED' | 'RECORDED' | 'PAID' | 'POSTED_TO_GL' | 'RECONCILED' | 'REJECTED';
    receipt_ref?: string;
    invoice_number?: string;
    note?: string;
  },
  actorName: string,
  actorRole: string
) {
  const row = db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(expenseId) as
    | {
        id: number;
        expense_number: string;
        outlet_id: number;
        expense_date: string;
        period_ym: string;
        category_code: string;
        account_code: string;
        vendor_name: string;
        description: string;
        amount_idr: number;
        tax_idr: number;
        total_idr: number;
        payment_method: string;
        receipt_ref: string;
        invoice_number: string;
        status: string;
        workflow_stage: string;
        requested_by: string;
        approved_by: string;
        paid_by: string;
        journal_entry_id: number | null;
      }
    | undefined;
  if (!row) throw new Error('Expense request not found.');
  if (row.status === 'REJECTED') throw new Error(`Expense ${row.expense_number} was rejected and cannot advance.`);

  if (params.next_stage === 'REJECTED') {
    db.transaction(() => {
      db.prepare(`UPDATE expense_requests SET status = 'REJECTED', workflow_stage = 'REJECTED', approved_by = ?, approved_at = datetime('now'), rejected_reason = ? WHERE id = ?`).run(
        actorName,
        params.note || 'Rejected in workflow',
        row.id
      );
      db.prepare(`UPDATE p1_budget_commitments SET committed_idr = 0, status = 'RELEASED' WHERE source_type = 'EXPENSE_REQUEST' AND source_id = ?`).run(row.id);
    })();
    return db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(row.id);
  }

  // Enforce Approval Matrix + Separation of Duties (SoD)
  const matrixRule = db
    .prepare(`SELECT * FROM p1_expense_approval_matrix WHERE active = 1 AND ? BETWEEN min_amount_idr AND max_amount_idr ORDER BY min_amount_idr DESC LIMIT 1`)
    .get(row.total_idr) as
    | { required_approver_role: string; payment_authorizer_role: string; require_document: number; enforce_sod: number }
    | undefined;

  if (params.next_stage === 'APPROVED') {
    if (matrixRule?.enforce_sod === 1 && row.requested_by === actorName) {
      throw new Error(`Segregation of Duties violation: Requester '${row.requested_by}' cannot self-approve expense ${row.expense_number}.`);
    }
    const reqRole = matrixRule?.required_approver_role || 'FINANCE_MANAGER';
    if (!isRoleAuthorizedByList(actorRole, [reqRole, 'FINANCE_MANAGER', 'CFO', 'OWNER', 'SUPER_ADMIN'])) {
      throw new Error(`Role '${actorRole}' is below Approval Matrix requirement (${reqRole}) for IDR ${row.total_idr.toLocaleString()}.`);
    }
    if (matrixRule?.require_document === 1 && !row.receipt_ref && !row.invoice_number && !params.receipt_ref && !params.invoice_number) {
      throw new Error('Approval blocked: Invoice or receipt reference is required by Approval Matrix.');
    }
  }

  if (params.next_stage === 'PAID') {
    if (row.approved_by && row.approved_by === actorName && !['SUPER_ADMIN'].includes(actorRole)) {
      throw new Error(`Segregation of Duties violation: Approver '${row.approved_by}' cannot self-authorize payment for ${row.expense_number}.`);
    }
  }

  const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(row.period_ym) as { is_locked: number } | undefined;
  if (['POSTED_TO_GL', 'PAID'].includes(params.next_stage) && lockRow?.is_locked === 1) {
    throw new Error(`Accounting period ${row.period_ym} is locked.`);
  }

  db.transaction(() => {
    if (params.receipt_ref || params.invoice_number) {
      db.prepare(`UPDATE expense_requests SET receipt_ref = COALESCE(NULLIF(?, ''), receipt_ref), invoice_number = COALESCE(NULLIF(?, ''), invoice_number) WHERE id = ?`).run(
        params.receipt_ref || '',
        params.invoice_number || '',
        row.id
      );
    }

    if (params.next_stage === 'APPROVED') {
      db.prepare(`UPDATE expense_requests SET workflow_stage = 'APPROVED', status = 'APPROVED', approved_by = ?, approved_at = datetime('now') WHERE id = ?`).run(
        actorName,
        row.id
      );
    } else if (params.next_stage === 'PAID') {
      db.prepare(`UPDATE expense_requests SET workflow_stage = 'PAID', paid_by = ?, paid_at = datetime('now') WHERE id = ?`).run(
        actorName,
        row.id
      );
      db.prepare(`UPDATE p1_budget_commitments SET paid_idr = ? WHERE source_type = 'EXPENSE_REQUEST' AND source_id = ?`).run(row.total_idr, row.id);
    } else if (params.next_stage === 'POSTED_TO_GL') {
      let jeId = row.journal_entry_id;
      if (!jeId) {
        const jeNum = genCode('JE-EXP');
        const jeRes = db
          .prepare(
            `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, approval_status, approved_by, approved_at, created_by)
             VALUES (?, ?, ?, ?, 'OPEX_EXPENSE', ?, ?, ?, ?, 'POSTED', 'APPROVED', ?, datetime('now'), ?)`
          )
          .run(jeNum, row.expense_date, row.period_ym, row.outlet_id, row.expense_number, `P1 Expense ${row.expense_number}: ${row.vendor_name}`, row.total_idr, row.total_idr, row.approved_by || actorName, actorName);
        jeId = Number(jeRes.lastInsertRowid);
        const insJl = db.prepare(`INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo) VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`);
        const debitAcct = db.prepare(`SELECT account_code FROM chart_of_accounts WHERE account_code = ?`).get(row.account_code) ? row.account_code : '6103';
        const creditAcct = row.payment_method === 'PETTY_CASH' ? '1103' : '1101';
        insJl.run(jeId, debitAcct, row.amount_idr, 0, `${row.vendor_name} (${row.expense_number})`);
        if (row.tax_idr > 0) insJl.run(jeId, '2201', row.tax_idr, 0, `Input VAT (${row.expense_number})`);
        insJl.run(jeId, creditAcct, 0, row.total_idr, `Settlement via ${row.payment_method}`);
      }
      db.prepare(`UPDATE expense_requests SET workflow_stage = 'POSTED_TO_GL', status = 'POSTED', journal_entry_id = ? WHERE id = ?`).run(jeId, row.id);
      db.prepare(`UPDATE p1_budget_commitments SET committed_idr = 0, actual_posted_idr = ?, status = 'POSTED' WHERE source_type = 'EXPENSE_REQUEST' AND source_id = ?`).run(row.total_idr, row.id);
    } else if (params.next_stage === 'RECONCILED') {
      db.prepare(`UPDATE expense_requests SET workflow_stage = 'RECONCILED', reconciled_by = ?, reconciled_at = datetime('now') WHERE id = ?`).run(actorName, row.id);
    } else {
      db.prepare(`UPDATE expense_requests SET workflow_stage = ? WHERE id = ?`).run(params.next_stage, row.id);
    }
  })();

  return db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(row.id);
}

// ============================================================================
// MODULE 07: MULTI-OUTLET PERFORMANCE & BENCHMARKING INTELLIGENCE
// ============================================================================
function normalizeMetricScore(val: number, minBound: number, maxBound: number, higherIsBetter: boolean): number {
  const span = Math.max(0.001, maxBound - minBound);
  const ratio = Math.max(0, Math.min(1, (val - minBound) / span));
  return Number(((higherIsBetter ? ratio : 1 - ratio) * 100).toFixed(1));
}

export function getOutletBenchmarkingOverview(params: { periodYm?: string; peerGroupCode?: string } = {}) {
  const periodYm = params.periodYm || new Date().toISOString().slice(0, 7);
  const outlets = db
    .prepare(`SELECT id, code, name, city, COALESCE(region, 'Jabodetabek') as region, COALESCE(floor_area_sqm, 95) as floor_area_sqm, operating_days_month, status, mature_daily_tx, base_aov_idr FROM outlets ORDER BY id ASC`)
    .all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    region: string;
    floor_area_sqm: number;
    operating_days_month: number;
    status: string;
    mature_daily_tx: number;
    base_aov_idr: number;
  }>;

  const weights = db.prepare(`SELECT * FROM p1_benchmark_weights ORDER BY weight_pct DESC, id ASC`).all() as Array<{
    metric_key: string;
    metric_label: string;
    weight_pct: number;
    higher_is_better: number;
    min_bound: number;
    max_bound: number;
  }>;

  const peerGroups = db.prepare(`SELECT * FROM p1_benchmark_groups ORDER BY id ASC`).all() as Array<{
    id: number;
    group_code: string;
    group_name: string;
    criteria_desc: string;
    outlet_ids_json: string;
  }>;

  const activeGroup = params.peerGroupCode ? peerGroups.find((g) => g.group_code === params.peerGroupCode) : undefined;
  const activeGroupIds = activeGroup ? new Set<number>(JSON.parse(activeGroup.outlet_ids_json || '[]')) : null;

  const fcAll = getFoodCostVarianceOverview({ scope: 'ACTUAL_ONLY' });

  const rawRows = outlets
    .filter((o) => !activeGroupIds || activeGroupIds.has(o.id))
    .map((o) => {
      const posAgg = db
        .prepare(
          `SELECT
             (SELECT COALESCE(SUM(net_sales_idr), 0) FROM sales_orders WHERE outlet_id = ? AND payment_status IN ('PAID','PARTIAL') AND order_status NOT IN ('CANCELLED','REFUNDED')) +
             (SELECT COALESCE(SUM(net_amount_idr), 0) FROM pos_transactions WHERE outlet_id = ? AND status = 'COMPLETED') as sales_idr,
             (SELECT COUNT(*) FROM sales_orders WHERE outlet_id = ? AND payment_status IN ('PAID','PARTIAL') AND order_status NOT IN ('CANCELLED','REFUNDED')) +
             (SELECT COUNT(*) FROM pos_transactions WHERE outlet_id = ? AND status = 'COMPLETED') as orders`
        )
        .get(o.id, o.id, o.id, o.id) as { sales_idr: number; orders: number };

      const opHrs = Math.max(1, (o.operating_days_month || 30) * 14);
      const liveSales = Math.round(posAgg.sales_idr || 0);
      const refSales = liveSales > 0 ? liveSales : Math.round(o.mature_daily_tx * o.base_aov_idr * 0.25);

      const fcOutlet = (fcAll.outletComparison ?? []).find((x) => x.outlet_id === o.id);
      const foodCostPct = fcOutlet && fcOutlet.actual_food_cost_pct > 0 ? fcOutlet.actual_food_cost_pct : 33.2;
      const wasteCostIdr = fcOutlet?.waste_cost_idr ?? 0;
      const wastePct = refSales > 0 ? Number(((wasteCostIdr / Math.max(1, refSales * 0.34)) * 100).toFixed(2)) : 1.4;

      const kdsRow = db
        .prepare(
          `SELECT COUNT(*) as total, SUM(CASE WHEN is_delayed = 1 THEN 1 ELSE 0 END) as delayed,
                  AVG(CASE WHEN ready_at IS NOT NULL THEN (julianday(ready_at) - julianday(created_at)) * 86400 ELSE 210 END) as avg_prep_sec
           FROM kitchen_order_tickets WHERE outlet_id = ?`
        )
        .get(o.id) as { total: number; delayed: number; avg_prep_sec: number | null };

      const fulfillmentRatePct = kdsRow.total > 0 ? Number((((kdsRow.total - kdsRow.delayed) / kdsRow.total) * 100).toFixed(1)) : 96.0;
      const delayRatePct = kdsRow.total > 0 ? Number(((kdsRow.delayed / kdsRow.total) * 100).toFixed(1)) : 4.0;

      const shiftRow = db
        .prepare(`SELECT COALESCE(SUM(scheduled_hours), 0) as hrs, COALESCE(SUM(scheduled_hours * hourly_rate_idr), 0) as cost FROM shift_assignments WHERE outlet_id = ?`)
        .get(o.id) as { hrs: number; cost: number };
      const laborHours = shiftRow.hrs > 0 ? shiftRow.hrs : 120;
      const laborCostPct = refSales > 0 && shiftRow.cost > 0 ? Number(Math.min(35, (shiftRow.cost / refSales) * 100).toFixed(2)) : 18.5;
      const salesPerLaborHourIdr = Math.round(refSales / laborHours);
      const ordersPerLaborHour = Number((Math.max(1, posAgg.orders) / laborHours).toFixed(2));

      const opexRow = db
        .prepare(`SELECT COALESCE(SUM(total_idr), 0) as opex FROM expense_requests WHERE outlet_id = ? AND status != 'REJECTED'`)
        .get(o.id) as { opex: number };
      const opexRatioPct = refSales > 0 ? Number(Math.min(45, (opexRow.opex / refSales) * 100).toFixed(2)) : 14.0;

      const lowStock = (
        db.prepare(`SELECT COUNT(*) as c FROM ingredients WHERE current_stock <= reorder_point`).get() as { c: number }
      ).c;
      const totalIng = Math.max(1, (db.prepare(`SELECT COUNT(*) as c FROM ingredients`).get() as { c: number }).c);
      const stockoutRatePct = Number(((lowStock / totalIng) * 100).toFixed(1));
      const stockAccuracyPct = Number((100 - stockoutRatePct * 0.5).toFixed(1));

      const salesGrowthScore = Math.min(100, Math.round((refSales / 15000000) * 100));
      const grossMarginScore = Number((100 - foodCostPct).toFixed(1));

      const metricValues: Record<string, number> = {
        sales_growth_score: salesGrowthScore,
        gross_margin_score: grossMarginScore,
        food_cost_pct: foodCostPct,
        labor_cost_pct: laborCostPct,
        fulfillment_rate_pct: fulfillmentRatePct,
        waste_pct: wastePct,
        stock_accuracy_pct: stockAccuracyPct,
      };

      let compositeScore = 0;
      const breakdown: Record<string, number> = {};
      for (const w of weights) {
        const rawVal = metricValues[w.metric_key] ?? 50;
        const norm = normalizeMetricScore(rawVal, w.min_bound, w.max_bound, w.higher_is_better === 1);
        breakdown[w.metric_key] = norm;
        compositeScore += (norm * w.weight_pct) / 100;
      }

      return {
        outletId: o.id,
        code: o.code,
        name: o.name,
        city: o.city,
        region: o.region,
        status: o.status,
        liveSalesIdr: liveSales,
        benchmarkSalesBasisIdr: refSales,
        salesPerHourIdr: Math.round(refSales / opHrs),
        salesPerSqmIdr: Math.round(refSales / Math.max(20, o.floor_area_sqm)),
        avgPrepSec: Math.round(kdsRow.avg_prep_sec ?? 210),
        fulfillmentRatePct,
        delayRatePct,
        foodCostPct,
        laborCostPct,
        wastePct,
        opexRatioPct,
        salesPerLaborHourIdr,
        ordersPerLaborHour,
        stockoutRatePct,
        stockAccuracyPct,
        compositeScore: Number(compositeScore.toFixed(1)),
        normalizedBreakdown: breakdown,
      };
    });

  const ranked = [...rawRows]
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .map((r, idx) => ({ ...r, rank: idx + 1 }));

  const companyAvgScore = ranked.length > 0 ? Number((ranked.reduce((s, r) => s + r.compositeScore, 0) / ranked.length).toFixed(1)) : 0;
  const companyAvgFoodPct = ranked.length > 0 ? Number((ranked.reduce((s, r) => s + r.foodCostPct, 0) / ranked.length).toFixed(2)) : 0;

  const improvementPlans = db
    .prepare(
      `SELECT ip.*, o.code as outlet_code, o.name as outlet_name
       FROM p1_outlet_improvement_plans ip
       JOIN outlets o ON ip.outlet_id = o.id
       ORDER BY ip.id DESC`
    )
    .all();

  return {
    periodYm,
    companySummary: {
      outletCount: ranked.length,
      companyAvgScore,
      companyAvgFoodCostPct: companyAvgFoodPct,
      topPerformer: ranked[0] ?? null,
      bottomPerformer: ranked[ranked.length - 1] ?? null,
    },
    weights,
    peerGroups,
    scorecard: ranked,
    improvementPlans,
  };
}

export function updateBenchmarkWeights(weightsInput: Array<{ metric_key: string; weight_pct: number }>, actorName: string) {
  const totalWeight = weightsInput.reduce((s, w) => s + Number(w.weight_pct || 0), 0);
  if (Math.abs(totalWeight - 100) > 0.01) {
    throw new Error(`Benchmark weights must sum to 100% (currently ${totalWeight.toFixed(1)}%).`);
  }
  const stmt = db.prepare(`UPDATE p1_benchmark_weights SET weight_pct = ?, updated_by = ?, updated_at = datetime('now') WHERE metric_key = ?`);
  db.transaction(() => {
    for (const w of weightsInput) {
      stmt.run(Number(w.weight_pct), actorName, w.metric_key);
    }
  })();
  return db.prepare(`SELECT * FROM p1_benchmark_weights ORDER BY weight_pct DESC`).all();
}

export function createOutletImprovementPlan(
  input: {
    outlet_id: number;
    weak_kpi_code: string;
    target_gap_desc: string;
    initiative_title: string;
    action_steps: string;
    owner_name: string;
    baseline_value: number;
    target_value: number;
    due_date: string;
  },
  actorName: string
) {
  if (!input.initiative_title?.trim() || !input.owner_name?.trim()) {
    throw new Error('Initiative title and owner name are required.');
  }
  const code = genCode('OIP');
  const res = db
    .prepare(
      `INSERT INTO p1_outlet_improvement_plans (
        plan_code, outlet_id, weak_kpi_code, target_gap_desc, initiative_title, action_steps, owner_name,
        baseline_value, target_value, current_value, due_date, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'IN_PROGRESS', ?)`
    )
    .run(
      code,
      input.outlet_id,
      input.weak_kpi_code || 'KPI-WST-001',
      input.target_gap_desc || '',
      input.initiative_title.trim(),
      input.action_steps || '',
      input.owner_name.trim(),
      Number(input.baseline_value || 0),
      Number(input.target_value || 0),
      Number(input.baseline_value || 0),
      input.due_date || '2027-01-31',
      actorName
    );
  return db.prepare(`SELECT * FROM p1_outlet_improvement_plans WHERE id = ?`).get(res.lastInsertRowid);
}

export function updateOutletImprovementPlan(planId: number, patch: { current_value?: number; status?: string }) {
  db.prepare(`UPDATE p1_outlet_improvement_plans SET current_value = COALESCE(?, current_value), status = COALESCE(?, status) WHERE id = ?`).run(
    patch.current_value ?? null,
    patch.status ?? null,
    planId
  );
  return db.prepare(`SELECT * FROM p1_outlet_improvement_plans WHERE id = ?`).get(planId);
}
