import { db } from './db.ts';
import { consumeIngredientForOperation } from './inventoryEngine.ts';

export type CostingMethod = 'STANDARD_COST' | 'WEIGHTED_AVG' | 'FIFO' | 'LATEST_PURCHASE';
export type WorkflowStage = 'DRAFT' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
export type BomComponentType = 'INGREDIENT' | 'PACKAGING' | 'SEMI_FINISHED';

export class RecipeBomHttpError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function logRecipeAudit(params: {
  recipeVersionId?: number | null;
  productId: number;
  versionCode: string;
  action: string;
  fieldChanged?: string;
  oldValue?: string;
  newValue?: string;
  changeReason?: string;
  actorName: string;
  actorRole: string;
}) {
  db.prepare(
    `INSERT INTO recipe_audit_logs (
       recipe_version_id, product_id, version_code, action, field_changed,
       old_value, new_value, change_reason, actor_name, actor_role
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.recipeVersionId ?? null,
    params.productId,
    params.versionCode,
    params.action,
    params.fieldChanged ?? '',
    params.oldValue ?? '',
    params.newValue ?? '',
    params.changeReason ?? '',
    params.actorName,
    params.actorRole
  );
}

function mapStageToSqlApprovalStatus(stage: WorkflowStage): 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'ARCHIVED' {
  if (stage === 'DRAFT') return 'DRAFT';
  if (stage === 'UNDER_REVIEW') return 'PENDING_APPROVAL';
  if (stage === 'APPROVED') return 'APPROVED';
  return 'ARCHIVED';
}

function mapRowToWorkflowStage(row: { approval_status: string; workflow_stage?: string | null }): WorkflowStage {
  const ws = (row.workflow_stage || '').toUpperCase();
  if (ws === 'DRAFT' || ws === 'UNDER_REVIEW' || ws === 'APPROVED' || ws === 'REJECTED' || ws === 'ARCHIVED') {
    return ws as WorkflowStage;
  }
  if (row.approval_status === 'PENDING_APPROVAL') return 'UNDER_REVIEW';
  if (row.approval_status === 'DRAFT' || row.approval_status === 'APPROVED' || row.approval_status === 'ARCHIVED') {
    return row.approval_status as WorkflowStage;
  }
  return 'APPROVED';
}

// ============================================================================
// 1. UNIT NORMALIZATION & STRICT CONVERSION VALIDATOR
// ============================================================================
const UNIT_ALIASES: Record<string, string> = {
  g: 'g',
  gr: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  l: 'liter',
  ltr: 'liter',
  liter: 'liter',
  liters: 'liter',
  litre: 'liter',
  litres: 'liter',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  pc: 'pcs',
  pcs: 'pcs',
  piece: 'pcs',
  pieces: 'pcs',
  box: 'box',
  boxes: 'box',
  carton: 'box',
  pack: 'pack',
  packs: 'pack',
  pkt: 'pack',
  unit: 'unit',
  units: 'unit',
  ea: 'unit',
  slice: 'slice',
  slices: 'slice',
  set: 'set',
  sets: 'set',
  portion: 'portion',
  portions: 'portion',
};

const UNIT_DIMENSION: Record<string, 'MASS' | 'VOLUME' | 'COUNT'> = {
  g: 'MASS',
  kg: 'MASS',
  liter: 'VOLUME',
  ml: 'VOLUME',
  pcs: 'COUNT',
  box: 'COUNT',
  pack: 'COUNT',
  unit: 'COUNT',
  slice: 'COUNT',
  set: 'COUNT',
  portion: 'COUNT',
};

export function normalizeUnit(unit: string): string {
  const clean = String(unit || '').trim().toLowerCase();
  return UNIT_ALIASES[clean] ?? clean;
}

export function convertUnitStrict(
  qty: number,
  fromUnitRaw: string,
  toUnitRaw: string,
  ingredientId?: number | null
): { convertedQty: number; factor: number; fromUnit: string; toUnit: string; ruleSource: string } {
  const numQty = Number(qty);
  if (!Number.isFinite(numQty) || numQty < 0) {
    throw new RecipeBomHttpError(400, 'INVALID_QUANTITY', `Quantity must be a non-negative finite number (received ${qty}).`);
  }
  const fromUnit = normalizeUnit(fromUnitRaw);
  const toUnit = normalizeUnit(toUnitRaw);
  if (!fromUnit || !toUnit) {
    throw new RecipeBomHttpError(400, 'INVALID_UNIT', 'Both source and target units are required for BOM unit conversion.');
  }
  if (fromUnit === toUnit) {
    return { convertedQty: numQty, factor: 1, fromUnit, toUnit, ruleSource: 'IDENTITY' };
  }

  // 1. Check ingredient-specific direct or inverse conversion first
  if (ingredientId) {
    const ingRules = db
      .prepare(`SELECT from_unit, to_unit, factor FROM unit_conversions WHERE ingredient_id = ?`)
      .all(ingredientId) as Array<{ from_unit: string; to_unit: string; factor: number }>;
    for (const r of ingRules) {
      const rf = normalizeUnit(r.from_unit);
      const rt = normalizeUnit(r.to_unit);
      if (rf === fromUnit && rt === toUnit && r.factor > 0) {
        return {
          convertedQty: Number((numQty * r.factor).toFixed(6)),
          factor: r.factor,
          fromUnit,
          toUnit,
          ruleSource: 'INGREDIENT_OVERRIDE',
        };
      }
      if (rf === toUnit && rt === fromUnit && r.factor > 0) {
        const inv = 1 / r.factor;
        return {
          convertedQty: Number((numQty * inv).toFixed(6)),
          factor: inv,
          fromUnit,
          toUnit,
          ruleSource: 'INGREDIENT_OVERRIDE_INVERSE',
        };
      }
    }
  }

  // 2. Built-in metric mass & volume equivalence (exact)
  if (fromUnit === 'kg' && toUnit === 'g') {
    return { convertedQty: Number((numQty * 1000).toFixed(6)), factor: 1000, fromUnit, toUnit, ruleSource: 'METRIC_EXACT' };
  }
  if (fromUnit === 'g' && toUnit === 'kg') {
    return { convertedQty: Number((numQty * 0.001).toFixed(6)), factor: 0.001, fromUnit, toUnit, ruleSource: 'METRIC_EXACT' };
  }
  if (fromUnit === 'liter' && toUnit === 'ml') {
    return { convertedQty: Number((numQty * 1000).toFixed(6)), factor: 1000, fromUnit, toUnit, ruleSource: 'METRIC_EXACT' };
  }
  if (fromUnit === 'ml' && toUnit === 'liter') {
    return { convertedQty: Number((numQty * 0.001).toFixed(6)), factor: 0.001, fromUnit, toUnit, ruleSource: 'METRIC_EXACT' };
  }

  // 3. Check global unit_conversions table
  const globalRules = db
    .prepare(`SELECT from_unit, to_unit, factor FROM unit_conversions WHERE ingredient_id IS NULL`)
    .all() as Array<{ from_unit: string; to_unit: string; factor: number }>;
  for (const r of globalRules) {
    const rf = normalizeUnit(r.from_unit);
    const rt = normalizeUnit(r.to_unit);
    if (rf === fromUnit && rt === toUnit && r.factor > 0) {
      return {
        convertedQty: Number((numQty * r.factor).toFixed(6)),
        factor: r.factor,
        fromUnit,
        toUnit,
        ruleSource: 'GLOBAL_RULE',
      };
    }
    if (rf === toUnit && rt === fromUnit && r.factor > 0) {
      const inv = 1 / r.factor;
      return {
        convertedQty: Number((numQty * inv).toFixed(6)),
        factor: inv,
        fromUnit,
        toUnit,
        ruleSource: 'GLOBAL_RULE_INVERSE',
      };
    }
  }

  const dimFrom = UNIT_DIMENSION[fromUnit];
  const dimTo = UNIT_DIMENSION[toUnit];
  throw new RecipeBomHttpError(
    400,
    'INCOMPATIBLE_UNIT_CONVERSION',
    `Cannot convert '${fromUnitRaw}' (${dimFrom || 'UNKNOWN'}) to '${toUnitRaw}' (${dimTo || 'UNKNOWN'}) without a validated ingredient-specific conversion rule.`,
    { fromUnit, toUnit, ingredientId: ingredientId ?? null }
  );
}

export function listUnitConversions() {
  return db
    .prepare(
      `SELECT uc.*, i.code as ingredient_code, i.name as ingredient_name, i.unit as base_unit
       FROM unit_conversions uc
       LEFT JOIN ingredients i ON uc.ingredient_id = i.id
       ORDER BY CASE WHEN uc.ingredient_id IS NULL THEN 0 ELSE 1 END, uc.id ASC`
    )
    .all();
}

export function upsertUnitConversion(
  input: {
    ingredient_id?: number | null;
    from_unit: string;
    to_unit: string;
    factor: number;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(actorRole)) {
    throw new RecipeBomHttpError(403, 'FORBIDDEN', 'Only Management, Finance, Owner, or Outlet Manager can modify unit conversion rules.');
  }
  const fromU = normalizeUnit(input.from_unit);
  const toU = normalizeUnit(input.to_unit);
  const factor = Number(input.factor);
  if (!fromU || !toU || fromU === toU) {
    throw new RecipeBomHttpError(400, 'INVALID_CONVERSION', 'Source and destination units must be non-empty and distinct.');
  }
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new RecipeBomHttpError(400, 'INVALID_FACTOR', 'Conversion factor must be strictly greater than zero.');
  }

  const dimA = UNIT_DIMENSION[fromU];
  const dimB = UNIT_DIMENSION[toU];
  if (!input.ingredient_id && dimA && dimB && dimA !== dimB) {
    throw new RecipeBomHttpError(
      400,
      'INCOMPATIBLE_GLOBAL_UNITS',
      `Global conversion from ${fromU} (${dimA}) to ${toU} (${dimB}) is physically incompatible. Attach an ingredient_id for density/pack-weight overrides.`
    );
  }

  const ingId = input.ingredient_id ? Number(input.ingredient_id) : null;
  const scope = ingId ? 'INGREDIENT' : 'GLOBAL';

  const existing = db
    .prepare(
      `SELECT id FROM unit_conversions
       WHERE COALESCE(ingredient_id, -1) = COALESCE(?, -1) AND LOWER(from_unit) = ? AND LOWER(to_unit) = ?`
    )
    .get(ingId, fromU, toU) as { id: number } | undefined;

  if (existing) {
    db.prepare(`UPDATE unit_conversions SET factor = ?, conversion_scope = ?, is_validated = 1, notes = ? WHERE id = ?`).run(
      factor,
      scope,
      input.notes || '',
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO unit_conversions (ingredient_id, from_unit, to_unit, factor, conversion_scope, is_validated, notes)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run(ingId, fromU, toU, factor, scope, input.notes || '');
  }

  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, 'UPSERT_UNIT_CONVERSION', 'unit_conversions', ?, ?)`
  ).run(actorName, actorRole, `${fromU}->${toU}`, JSON.stringify({ ingId, fromU, toU, factor }));

  return listUnitConversions();
}

// ============================================================================
// 2. COSTING POLICIES & INGREDIENT MASTER EXTENSION
// ============================================================================
export function getRecipeCostingPolicy() {
  db.prepare(`INSERT OR IGNORE INTO recipe_costing_policies (id) VALUES (1)`).run();
  const rcpPolicy = db.prepare(`SELECT * FROM recipe_costing_policies WHERE id = 1`).get() as {
    id: number;
    default_costing_method: CostingMethod;
    apply_pos_recipe_version_lock: number;
    prevent_kds_pos_double_deduct: number;
    auto_deduct_packaging_from_bom: number;
    refund_restock_policy: 'RESTOCK_IF_UNOPENED' | 'WASTE_IF_PREPARED';
    updated_by: string;
    updated_at: string;
  };
  const invCfg = db.prepare(`SELECT active_valuation_method, default_perishable_picking, allow_negative_stock, expiry_alert_days FROM inventory_valuation_config WHERE id = 1`).get() as
    | { active_valuation_method: string; default_perishable_picking: string; allow_negative_stock: number; expiry_alert_days: number }
    | undefined;
  return {
    ...rcpPolicy,
    inventory_valuation_method: invCfg?.active_valuation_method ?? 'WEIGHTED_AVG',
    perishable_picking: invCfg?.default_perishable_picking ?? 'FEFO',
    allow_negative_stock: invCfg?.allow_negative_stock ?? 0,
    expiry_alert_days: invCfg?.expiry_alert_days ?? 7,
  };
}

export function updateRecipeCostingPolicy(
  input: Partial<{
    default_costing_method: CostingMethod;
    apply_pos_recipe_version_lock: boolean | number;
    prevent_kds_pos_double_deduct: boolean | number;
    auto_deduct_packaging_from_bom: boolean | number;
    refund_restock_policy: 'RESTOCK_IF_UNOPENED' | 'WASTE_IF_PREPARED';
  }>,
  actorName: string,
  actorRole: string
) {
  if (!['OWNER', 'MANAGEMENT', 'FINANCE'].includes(actorRole)) {
    throw new RecipeBomHttpError(403, 'FORBIDDEN', 'Only Owner, Management, or Finance can update Recipe Costing Policies.');
  }
  const cur = getRecipeCostingPolicy();
  const validMethods: CostingMethod[] = ['STANDARD_COST', 'WEIGHTED_AVG', 'FIFO', 'LATEST_PURCHASE'];
  const nextMethod = validMethods.includes(input.default_costing_method as CostingMethod)
    ? (input.default_costing_method as CostingMethod)
    : cur.default_costing_method;
  const nextLock = input.apply_pos_recipe_version_lock === undefined ? cur.apply_pos_recipe_version_lock : input.apply_pos_recipe_version_lock ? 1 : 0;
  const nextNoDouble = input.prevent_kds_pos_double_deduct === undefined ? cur.prevent_kds_pos_double_deduct : input.prevent_kds_pos_double_deduct ? 1 : 0;
  const nextAutoPkg = input.auto_deduct_packaging_from_bom === undefined ? cur.auto_deduct_packaging_from_bom : input.auto_deduct_packaging_from_bom ? 1 : 0;
  const nextRefund =
    input.refund_restock_policy === 'WASTE_IF_PREPARED' ? 'WASTE_IF_PREPARED' : input.refund_restock_policy === 'RESTOCK_IF_UNOPENED' ? 'RESTOCK_IF_UNOPENED' : cur.refund_restock_policy;

  db.prepare(
    `UPDATE recipe_costing_policies
     SET default_costing_method = ?,
         apply_pos_recipe_version_lock = ?,
         prevent_kds_pos_double_deduct = ?,
         auto_deduct_packaging_from_bom = ?,
         refund_restock_policy = ?,
         updated_by = ?,
         updated_at = datetime('now')
     WHERE id = 1`
  ).run(nextMethod, nextLock, nextNoDouble, nextAutoPkg, nextRefund, actorName);

  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, 'UPDATE_RECIPE_COSTING_POLICY', 'recipe_costing_policies', '1', ?)`
  ).run(actorName, actorRole, JSON.stringify({ nextMethod, nextLock, nextNoDouble, nextAutoPkg, nextRefund }));

  return getRecipeCostingPolicy();
}

export function resolveIngredientValuationCost(
  ingredientId: number,
  method: CostingMethod
): { unitCostIdr: number; sourceLabel: string; allMethods: Record<CostingMethod, number> } {
  const ing = db
    .prepare(`SELECT id, unit_cost_idr, standard_cost_idr, latest_purchase_price_idr FROM ingredients WHERE id = ?`)
    .get(ingredientId) as { id: number; unit_cost_idr: number; standard_cost_idr: number; latest_purchase_price_idr: number } | undefined;
  if (!ing) {
    throw new RecipeBomHttpError(404, 'INGREDIENT_NOT_FOUND', `Ingredient ID ${ingredientId} not found.`);
  }

  const stdCost = ing.standard_cost_idr > 0 ? ing.standard_cost_idr : ing.unit_cost_idr;

  const balAgg = db
    .prepare(`SELECT COALESCE(SUM(qty_on_hand), 0) as qty, COALESCE(SUM(total_value_idr), 0) as val FROM inventory_balances WHERE ingredient_id = ?`)
    .get(ingredientId) as { qty: number; val: number };
  const wacCost = balAgg.qty > 0.001 && balAgg.val > 0 ? Math.round(balAgg.val / balAgg.qty) : ing.unit_cost_idr;

  const fifoBatch = db
    .prepare(
      `SELECT unit_cost_idr FROM inventory_batches
       WHERE ingredient_id = ? AND qty_available > 0 AND batch_status IN ('ACTIVE','EXPIRING_SOON')
       ORDER BY receiving_date ASC, id ASC LIMIT 1`
    )
    .get(ingredientId) as { unit_cost_idr: number } | undefined;
  const fifoCost = fifoBatch?.unit_cost_idr ?? wacCost;

  const latestPo = db
    .prepare(
      `SELECT unit_cost_idr FROM purchase_orders
       WHERE ingredient_id = ? AND status = 'RECEIVED'
       ORDER BY COALESCE(received_date, order_date) DESC, id DESC LIMIT 1`
    )
    .get(ingredientId) as { unit_cost_idr: number } | undefined;
  const latestCost = latestPo?.unit_cost_idr ?? (ing.latest_purchase_price_idr > 0 ? ing.latest_purchase_price_idr : ing.unit_cost_idr);

  const allMethods: Record<CostingMethod, number> = {
    STANDARD_COST: Math.round(stdCost),
    WEIGHTED_AVG: Math.round(wacCost),
    FIFO: Math.round(fifoCost),
    LATEST_PURCHASE: Math.round(latestCost),
  };

  return {
    unitCostIdr: allMethods[method] ?? allMethods.STANDARD_COST,
    sourceLabel: method,
    allMethods,
  };
}

export function listIngredientsMaster(includeSamples = true) {
  const where = includeSamples ? '1=1' : 'COALESCE(i.is_sample_template, 0) = 0';
  const rows = db
    .prepare(
      `SELECT i.*, s.name as supplier_name, s.code as supplier_code,
              (SELECT COUNT(DISTINCT rv.product_id)
               FROM recipe_version_items rvi
               JOIN recipe_versions rv ON rvi.recipe_version_id = rv.id
               WHERE rvi.ingredient_id = i.id AND rv.approval_status = 'APPROVED') as active_recipe_count,
              (SELECT COUNT(*) FROM inventory_batches ib
               WHERE ib.ingredient_id = i.id AND ib.batch_status IN ('EXPIRING_SOON','EXPIRED') AND ib.qty_available > 0) as expiry_warning_batches
       FROM ingredients i
       LEFT JOIN suppliers s ON i.preferred_supplier_id = s.id
       WHERE ${where}
       ORDER BY COALESCE(i.is_sample_template, 0) ASC, i.code ASC`
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const id = Number(r.id);
    const val = resolveIngredientValuationCost(id, 'STANDARD_COST');
    return {
      ...r,
      valuation_costs: val.allMethods,
      low_stock_alert: Number(r.current_stock || 0) <= Number(r.reorder_point || 0),
    };
  });
}

export function createOrUpdateIngredientMaster(
  input: {
    id?: number;
    code: string;
    name: string;
    item_category?: string;
    unit: string;
    purchase_unit?: string;
    consumption_unit?: string;
    unit_cost_idr: number;
    standard_cost_idr?: number;
    latest_purchase_price_idr?: number;
    reorder_point?: number;
    safety_stock?: number;
    waste_rate_pct?: number;
    preferred_supplier_id?: number | null;
    storage_requirement?: string;
    default_shelf_life_days?: number;
    allergen_info?: string;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(actorRole)) {
    throw new RecipeBomHttpError(403, 'FORBIDDEN', 'Insufficient role permissions to modify Ingredient Master.');
  }
  const code = String(input.code || '').trim().toUpperCase();
  const name = String(input.name || '').trim();
  const baseUnit = normalizeUnit(input.unit);
  if (!code || !name || !baseUnit) {
    throw new RecipeBomHttpError(400, 'VALIDATION_ERROR', 'Ingredient code, name, and base unit are required.');
  }
  const unitCost = Number(input.unit_cost_idr);
  if (!Number.isFinite(unitCost) || unitCost < 0) {
    throw new RecipeBomHttpError(400, 'INVALID_COST', 'Unit cost must be >= 0.');
  }
  const stdCost = Number(input.standard_cost_idr ?? unitCost);
  const latestCost = Number(input.latest_purchase_price_idr ?? unitCost);
  const purchaseUnit = normalizeUnit(input.purchase_unit || baseUnit);
  const consumptionUnit = normalizeUnit(input.consumption_unit || (baseUnit === 'kg' ? 'g' : baseUnit === 'liter' ? 'ml' : baseUnit));

  if (input.id) {
    db.prepare(
      `UPDATE ingredients
       SET name = ?, item_category = ?, unit = ?, purchase_unit = ?, consumption_unit = ?,
           unit_cost_idr = ?, standard_cost_idr = ?, latest_purchase_price_idr = ?,
           reorder_point = ?, safety_stock = ?, waste_rate_pct = ?,
           preferred_supplier_id = ?, storage_requirement = ?, default_shelf_life_days = ?,
           allergen_info = ?, notes = ?
       WHERE id = ?`
    ).run(
      name,
      input.item_category || 'INGREDIENT',
      baseUnit,
      purchaseUnit,
      consumptionUnit,
      unitCost,
      stdCost,
      latestCost,
      Number(input.reorder_point ?? 50),
      Number(input.safety_stock ?? 25),
      Number(input.waste_rate_pct ?? 2.5),
      input.preferred_supplier_id ?? null,
      input.storage_requirement || 'Chilled 1–4°C',
      Number(input.default_shelf_life_days ?? 14),
      input.allergen_info || 'None',
      input.notes || '',
      Number(input.id)
    );
    logRecipeAudit({
      productId: 1,
      versionCode: 'MASTER',
      action: 'INGREDIENT_UPDATED',
      fieldChanged: code,
      newValue: `${name} (${baseUnit} @ IDR ${stdCost})`,
      actorName,
      actorRole,
    });
    return db.prepare(`SELECT * FROM ingredients WHERE id = ?`).get(Number(input.id));
  }

  const dup = db.prepare(`SELECT id FROM ingredients WHERE code = ?`).get(code);
  if (dup) {
    throw new RecipeBomHttpError(409, 'DUPLICATE_INGREDIENT_CODE', `Ingredient code '${code}' already exists.`);
  }

  const res = db
    .prepare(
      `INSERT INTO ingredients (
         code, name, unit, purchase_unit, consumption_unit, unit_cost_idr, standard_cost_idr,
         latest_purchase_price_idr, current_stock, reorder_point, safety_stock, waste_rate_pct,
         item_category, preferred_supplier_id, storage_requirement, default_shelf_life_days, allergen_info, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      name,
      baseUnit,
      purchaseUnit,
      consumptionUnit,
      unitCost,
      stdCost,
      latestCost,
      Number(input.reorder_point ?? 50),
      Number(input.safety_stock ?? 25),
      Number(input.waste_rate_pct ?? 2.5),
      input.item_category || 'INGREDIENT',
      input.preferred_supplier_id ?? null,
      input.storage_requirement || 'Chilled 1–4°C',
      Number(input.default_shelf_life_days ?? 14),
      input.allergen_info || 'None',
      input.notes || ''
    );
  return db.prepare(`SELECT * FROM ingredients WHERE id = ?`).get(Number(res.lastInsertRowid));
}

// ============================================================================
// 3. BOM & PRODUCT COSTING CALCULATOR (LIVE PREVIEW + RECURSIVE SUB-RECIPES)
// ============================================================================
export interface BomLineInput {
  ingredient_id: number;
  component_type?: BomComponentType;
  required_qty: number;
  input_unit: string;
  prep_loss_pct?: number;
  yield_pct?: number;
  override_unit_cost_idr?: number | null;
  notes?: string;
}

export interface SubRecipeLineInput {
  sub_recipe_version_id: number;
  qty_per_unit: number;
  input_unit?: string;
  prep_loss_pct?: number;
  notes?: string;
}

export interface BomCalculationInput {
  product_id: number;
  selling_price_override_idr?: number;
  batch_size_units?: number;
  expected_yield_units?: number;
  direct_variable_cost_idr?: number;
  packaging_cost_override_idr?: number;
  costing_method?: CostingMethod;
  items: BomLineInput[];
  sub_components?: SubRecipeLineInput[];
}

export function calculateBomCostPreview(
  input: BomCalculationInput,
  visitedRecipeIds: Set<number> = new Set()
) {
  const prod = db
    .prepare(`SELECT id, sku, name, category, selling_price_idr, packaging_cost_idr, is_sample_template FROM products WHERE id = ?`)
    .get(input.product_id) as
    | { id: number; sku: string; name: string; category: string; selling_price_idr: number; packaging_cost_idr: number; is_sample_template: number }
    | undefined;
  if (!prod) {
    throw new RecipeBomHttpError(404, 'PRODUCT_NOT_FOUND', `Product ID ${input.product_id} not found.`);
  }

  const policy = getRecipeCostingPolicy();
  const method: CostingMethod = input.costing_method || policy.default_costing_method;
  const batchSizeUnits = Math.max(0.01, Number(input.batch_size_units ?? 1));
  const expectedYieldUnits = Number(input.expected_yield_units ?? batchSizeUnits);
  if (!Number.isFinite(expectedYieldUnits) || expectedYieldUnits <= 0) {
    throw new RecipeBomHttpError(400, 'INVALID_YIELD', 'Expected yield units must be strictly greater than zero.');
  }
  const directVarCost = Math.max(0, Number(input.direct_variable_cost_idr ?? 0));

  let ingredientCostTotal = 0;
  let bomPackagingCostTotal = 0;
  let semiFinishedCostTotal = 0;

  const computedItems: Array<{
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    component_type: BomComponentType;
    base_unit: string;
    input_unit: string;
    required_qty_input: number;
    converted_net_qty_base: number;
    conversion_factor: number;
    conversion_rule: string;
    prep_loss_pct: number;
    yield_pct: number;
    effective_qty_base: number;
    unit_cost_idr: number;
    valuation_source: string;
    extended_cost_idr: number;
    cost_share_pct: number;
    notes: string;
  }> = [];

  for (const line of input.items || []) {
    const ing = db
      .prepare(`SELECT id, code, name, unit, item_category FROM ingredients WHERE id = ?`)
      .get(line.ingredient_id) as
      | { id: number; code: string; name: string; unit: string; item_category: string }
      | undefined;
    if (!ing) {
      throw new RecipeBomHttpError(404, 'INGREDIENT_NOT_FOUND', `Ingredient ID ${line.ingredient_id} not found.`);
    }

    const reqQty = Number(line.required_qty);
    if (!Number.isFinite(reqQty) || reqQty <= 0) {
      throw new RecipeBomHttpError(400, 'INVALID_LINE_QTY', `Required quantity for ${ing.name} must be > 0.`);
    }

    const prepLoss = Math.min(85, Math.max(0, Number(line.prep_loss_pct ?? (line.yield_pct ? 100 - line.yield_pct : 0))));
    const yieldPct = Math.max(15, Math.min(100, Number(line.yield_pct ?? 100 - prepLoss)));
    const conv = convertUnitStrict(reqQty, line.input_unit || ing.unit, ing.unit, ing.id);

    // Yield-adjusted gross quantity needed in ingredient base unit
    const effectiveBaseQty = Number((conv.convertedQty / (yieldPct / 100)).toFixed(6));

    const val = resolveIngredientValuationCost(ing.id, method);
    const unitCost =
      line.override_unit_cost_idr !== undefined && line.override_unit_cost_idr !== null && Number(line.override_unit_cost_idr) > 0
        ? Math.round(Number(line.override_unit_cost_idr))
        : val.unitCostIdr;
    const extended = Math.round(effectiveBaseQty * unitCost);

    const compType: BomComponentType =
      line.component_type ||
      (ing.item_category === 'PACKAGING' ? 'PACKAGING' : ing.item_category === 'SEMI_FINISHED' ? 'SEMI_FINISHED' : 'INGREDIENT');

    if (compType === 'PACKAGING') bomPackagingCostTotal += extended;
    else if (compType === 'SEMI_FINISHED') semiFinishedCostTotal += extended;
    else ingredientCostTotal += extended;

    computedItems.push({
      ingredient_id: ing.id,
      ingredient_code: ing.code,
      ingredient_name: ing.name,
      component_type: compType,
      base_unit: ing.unit,
      input_unit: conv.fromUnit,
      required_qty_input: reqQty,
      converted_net_qty_base: conv.convertedQty,
      conversion_factor: conv.factor,
      conversion_rule: conv.ruleSource,
      prep_loss_pct: Number((100 - yieldPct).toFixed(2)),
      yield_pct: Number(yieldPct.toFixed(2)),
      effective_qty_base: effectiveBaseQty,
      unit_cost_idr: unitCost,
      valuation_source: line.override_unit_cost_idr ? 'MANUAL_OVERRIDE' : val.sourceLabel,
      extended_cost_idr: extended,
      cost_share_pct: 0,
      notes: line.notes || '',
    });
  }

  // Recursive Sub-Recipes (SEMI_FINISHED components) — anti-cycle & zero double counting
  const computedSubComponents: Array<{
    sub_recipe_version_id: number;
    sub_recipe_code: string;
    sub_recipe_name: string;
    qty_per_unit: number;
    sub_unit_cost_idr: number;
    extended_cost_idr: number;
  }> = [];

  for (const sub of input.sub_components || []) {
    if (visitedRecipeIds.has(sub.sub_recipe_version_id)) {
      throw new RecipeBomHttpError(400, 'CIRCULAR_SUB_RECIPE', `Circular sub-recipe reference detected for version ID ${sub.sub_recipe_version_id}.`);
    }
    const subVer = db
      .prepare(`SELECT * FROM recipe_versions WHERE id = ?`)
      .get(sub.sub_recipe_version_id) as
      | { id: number; product_id: number; recipe_code: string; recipe_name: string; standard_food_cost_idr: number; expected_yield_units: number }
      | undefined;
    if (!subVer) {
      throw new RecipeBomHttpError(404, 'SUB_RECIPE_NOT_FOUND', `Sub-recipe version ID ${sub.sub_recipe_version_id} not found.`);
    }
    const nextVisited = new Set(visitedRecipeIds);
    nextVisited.add(subVer.id);
    const subItems = db
      .prepare(
        `SELECT rvi.ingredient_id, rvi.component_type, rvi.qty_per_unit, rvi.input_unit, rvi.yield_pct, i.unit
         FROM recipe_version_items rvi
         JOIN ingredients i ON rvi.ingredient_id = i.id
         WHERE rvi.recipe_version_id = ?`
      )
      .all(subVer.id) as Array<{
      ingredient_id: number;
      component_type: BomComponentType;
      qty_per_unit: number;
      input_unit: string;
      yield_pct: number;
      unit: string;
    }>;

    const subCalc = calculateBomCostPreview(
      {
        product_id: subVer.product_id,
        expected_yield_units: Math.max(1, subVer.expected_yield_units || 1),
        costing_method: method,
        items: subItems.map((si) => ({
          ingredient_id: si.ingredient_id,
          component_type: si.component_type,
          required_qty: si.qty_per_unit,
          input_unit: si.unit,
          yield_pct: si.yield_pct,
        })),
      },
      nextVisited
    );

    const qty = Math.max(0.001, Number(sub.qty_per_unit));
    const lossMult = 1 / Math.max(0.2, (100 - Number(sub.prep_loss_pct || 0)) / 100);
    const subUnitCost = subCalc.unit_product_cost_idr;
    const ext = Math.round(qty * lossMult * subUnitCost);
    semiFinishedCostTotal += ext;
    computedSubComponents.push({
      sub_recipe_version_id: subVer.id,
      sub_recipe_code: subVer.recipe_code,
      sub_recipe_name: subVer.recipe_name,
      qty_per_unit: qty,
      sub_unit_cost_idr: subUnitCost,
      extended_cost_idr: ext,
    });
  }

  // Prevent double-counting packaging: if BOM lines already specify packaging items, use BOM packaging total;
  // otherwise use explicit override or product's standard packaging cost.
  const hasBomPackaging = bomPackagingCostTotal > 0;
  const resolvedPackagingCost = hasBomPackaging
    ? bomPackagingCostTotal
    : Math.max(0, Math.round(Number(input.packaging_cost_override_idr ?? prod.packaging_cost_idr ?? 0) * expectedYieldUnits));

  const foodIngredientsAndSemiCost = ingredientCostTotal + semiFinishedCostTotal;
  const batchRecipeCostIdr = foodIngredientsAndSemiCost + resolvedPackagingCost + directVarCost;
  const unitProductCostIdr = Math.round(batchRecipeCostIdr / expectedYieldUnits);
  const unitFoodCostIdr = Math.round(foodIngredientsAndSemiCost / expectedYieldUnits);
  const unitPackagingCostIdr = Math.round(resolvedPackagingCost / expectedYieldUnits);

  for (const it of computedItems) {
    it.cost_share_pct = batchRecipeCostIdr > 0 ? Number(((it.extended_cost_idr / batchRecipeCostIdr) * 100).toFixed(2)) : 0;
  }

  const sellingPriceIdr = Number(input.selling_price_override_idr ?? prod.selling_price_idr ?? 0);
  const foodCostPct = sellingPriceIdr > 0 ? Number(((unitFoodCostIdr / sellingPriceIdr) * 100).toFixed(2)) : 0;
  const totalProductCostPct = sellingPriceIdr > 0 ? Number(((unitProductCostIdr / sellingPriceIdr) * 100).toFixed(2)) : 0;
  const contributionMarginIdr = sellingPriceIdr - unitProductCostIdr;
  const cmPct = sellingPriceIdr > 0 ? Number(((contributionMarginIdr / sellingPriceIdr) * 100).toFixed(2)) : 0;

  return {
    product_id: prod.id,
    sku: prod.sku,
    product_name: prod.name,
    is_sample_template: prod.is_sample_template === 1,
    costing_method: method,
    batch_size_units: batchSizeUnits,
    expected_yield_units: expectedYieldUnits,
    packaging_source: hasBomPackaging ? 'BOM_LINE_ITEMS_NO_DOUBLE_COUNT' : 'PRODUCT_STANDARD_PACKAGING',
    ingredient_cost_idr: ingredientCostTotal,
    semi_finished_cost_idr: semiFinishedCostTotal,
    food_cost_batch_idr: foodIngredientsAndSemiCost,
    packaging_cost_batch_idr: resolvedPackagingCost,
    direct_variable_cost_idr: directVarCost,
    batch_recipe_cost_idr: batchRecipeCostIdr,
    unit_food_cost_idr: unitFoodCostIdr,
    unit_packaging_cost_idr: unitPackagingCostIdr,
    unit_product_cost_idr: unitProductCostIdr,
    selling_price_idr: sellingPriceIdr,
    food_cost_pct: foodCostPct,
    total_product_cost_pct: totalProductCostPct,
    contribution_margin_idr: contributionMarginIdr,
    cm_pct: cmPct,
    items: computedItems,
    sub_components: computedSubComponents,
  };
}

// ============================================================================
// 4. RECIPE REGISTRY, VERSIONING, DIFF & APPROVAL WORKFLOW
// ============================================================================
export function listRecipesRegistry(filters?: {
  productId?: number | null;
  outletId?: number | null;
  stage?: string | null;
  includeSamples?: boolean;
}) {
  const conds: string[] = [];
  const params: unknown[] = [];
  if (filters?.productId) {
    conds.push('rv.product_id = ?');
    params.push(filters.productId);
  }
  if (filters?.outletId) {
    conds.push('(rv.outlet_id IS NULL OR rv.outlet_id = ?)');
    params.push(filters.outletId);
  }
  if (filters?.includeSamples === false) {
    conds.push('COALESCE(rv.is_sample_template, 0) = 0');
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT rv.*, p.sku, p.name as product_name, p.category as product_category, p.selling_price_idr,
              p.is_combo, p.active as product_active, p.image_key,
              o.code as outlet_code, o.name as outlet_name,
              pv.variant_name, pv.bom_multiplier
       FROM recipe_versions rv
       JOIN products p ON rv.product_id = p.id
       LEFT JOIN outlets o ON rv.outlet_id = o.id
       LEFT JOIN product_variants pv ON rv.variant_id = pv.id
       ${where}
       ORDER BY COALESCE(rv.is_sample_template, 0) ASC, p.sku ASC, rv.effective_from DESC, rv.id DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const mapped = rows.map((r) => {
    const id = Number(r.id);
    const stage = mapRowToWorkflowStage({
      approval_status: String(r.approval_status),
      workflow_stage: r.workflow_stage ? String(r.workflow_stage) : null,
    });
    const items = db
      .prepare(
        `SELECT rvi.*, i.code as ingredient_code, i.name as ingredient_name, i.unit as base_unit,
                i.purchase_unit, i.consumption_unit, i.item_category, i.allergen_info, i.storage_requirement
         FROM recipe_version_items rvi
         JOIN ingredients i ON rvi.ingredient_id = i.id
         WHERE rvi.recipe_version_id = ?
         ORDER BY rvi.id ASC`
      )
      .all(id) as Array<Record<string, unknown>>;

    const subComponents = db
      .prepare(
        `SELECT rsc.*, srv.recipe_code as sub_recipe_code, srv.recipe_name as sub_recipe_name, srv.standard_food_cost_idr
         FROM recipe_sub_components rsc
         JOIN recipe_versions srv ON rsc.sub_recipe_version_id = srv.id
         WHERE rsc.recipe_version_id = ?`
      )
      .all(id) as Array<Record<string, unknown>>;

    const expectedYield = Math.max(1, Number(r.expected_yield_units || 1));
    const hasPkgInBom = items.some((it) => String(it.component_type || '').toUpperCase() === 'PACKAGING');
    const bomFoodCost = Number(r.standard_food_cost_idr || 0);
    const pkgCost = Number(r.packaging_cost_idr || 0);
    const directVar = Number(r.direct_variable_cost_idr || 0);
    const unitFoodCost = Math.round(bomFoodCost / expectedYield);
    const totalUnitCost = Math.round((bomFoodCost + (hasPkgInBom ? 0 : pkgCost) + directVar) / expectedYield);
    const price = Number(r.selling_price_idr || 0);
    const cmIdr = price - totalUnitCost;
    const foodCostPct = price > 0 ? Number(((unitFoodCost / price) * 100).toFixed(2)) : 0;
    const totalCostPct = price > 0 ? Number(((totalUnitCost / price) * 100).toFixed(2)) : 0;
    const cmPct = price > 0 ? Number(((cmIdr / price) * 100).toFixed(2)) : 0;

    let steps: string[] = [];
    try {
      steps = JSON.parse(String(r.prep_instructions_json || '[]'));
    } catch {
      steps = [];
    }

    return {
      ...r,
      id,
      product_id: Number(r.product_id),
      sku: String(r.sku || ''),
      product_name: String(r.product_name || ''),
      product_category: String(r.product_category || ''),
      selling_price_idr: price,
      recipe_code: String(r.recipe_code || ''),
      recipe_name: String(r.recipe_name || ''),
      version_code: String(r.version_code || ''),
      effective_from: String(r.effective_from || ''),
      effective_to: r.effective_to ? String(r.effective_to) : null,
      expected_yield_units: expectedYield,
      batch_size_units: Number(r.batch_size_units || 1),
      is_sample_template: Number(r.is_sample_template || 0),
      workflow_stage: stage,
      prep_instructions: steps,
      items,
      sub_components: subComponents,
      item_count: items.length + subComponents.length,
      unit_food_cost_idr: unitFoodCost,
      unit_product_cost_idr: totalUnitCost,
      food_cost_pct: foodCostPct,
      total_cost_pct: totalCostPct,
      contribution_margin_idr: cmIdr,
      cm_pct: cmPct,
    } as Record<string, unknown> & {
      id: number;
      product_id: number;
      sku: string;
      product_name: string;
      product_category: string;
      selling_price_idr: number;
      recipe_code: string;
      recipe_name: string;
      version_code: string;
      effective_from: string;
      effective_to: string | null;
      expected_yield_units: number;
      batch_size_units: number;
      is_sample_template: number;
      workflow_stage: WorkflowStage;
      prep_instructions: string[];
      items: Array<Record<string, unknown>>;
      sub_components: Array<Record<string, unknown>>;
      item_count: number;
      unit_food_cost_idr: number;
      unit_product_cost_idr: number;
      food_cost_pct: number;
      total_cost_pct: number;
      contribution_margin_idr: number;
      cm_pct: number;
    };
  });

  if (filters?.stage && filters.stage !== 'ALL') {
    return mapped.filter((m) => m.workflow_stage === filters.stage);
  }
  return mapped;
}

export function getRecipeDetail(recipeVersionId: number) {
  const list = listRecipesRegistry();
  const found = list.find((r) => r.id === recipeVersionId);
  if (!found) {
    throw new RecipeBomHttpError(404, 'RECIPE_NOT_FOUND', `Recipe version ID ${recipeVersionId} not found.`);
  }
  const audits = db
    .prepare(`SELECT * FROM recipe_audit_logs WHERE recipe_version_id = ? OR product_id = ? ORDER BY id DESC LIMIT 30`)
    .all(recipeVersionId, found.product_id);
  return { recipe: found, auditLogs: audits };
}

export interface SaveRecipeInput {
  product_id: number;
  variant_id?: number | null;
  outlet_id?: number | null;
  recipe_code?: string;
  recipe_name?: string;
  version_code: string;
  effective_from: string;
  batch_size_units?: number;
  serving_size_desc?: string;
  prep_time_min?: number;
  cook_time_min?: number;
  expected_yield_units?: number;
  yield_pct?: number;
  standard_portion_g?: number;
  packaging_cost_idr?: number;
  direct_variable_cost_idr?: number;
  prep_instructions?: string[];
  quality_standards?: string;
  food_safety_notes?: string;
  allergen_tags?: string;
  recipe_image_url?: string;
  change_notes?: string;
  change_reason?: string;
  costing_method?: CostingMethod;
  submit_for_review?: boolean;
  items: BomLineInput[];
  sub_components?: SubRecipeLineInput[];
}

export function createRecipeDraftOrReview(input: SaveRecipeInput, actorName: string, actorRole: string) {
  if (!['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF'].includes(actorRole)) {
    throw new RecipeBomHttpError(403, 'FORBIDDEN', 'Unauthorized role for recipe authoring.');
  }
  const vCode = String(input.version_code || '').trim();
  if (!vCode) {
    throw new RecipeBomHttpError(400, 'INVALID_VERSION', 'Version code (e.g. v1.1) is required.');
  }
  if (!input.items || input.items.length === 0) {
    throw new RecipeBomHttpError(400, 'EMPTY_BOM', 'A recipe BOM must contain at least one ingredient line.');
  }

  // Validate math, unit conversions, and non-circular sub-recipes via preview engine
  const preview = calculateBomCostPreview({
    product_id: Number(input.product_id),
    batch_size_units: input.batch_size_units ?? 1,
    expected_yield_units: input.expected_yield_units ?? input.batch_size_units ?? 1,
    direct_variable_cost_idr: input.direct_variable_cost_idr ?? 0,
    packaging_cost_override_idr: input.packaging_cost_idr,
    costing_method: input.costing_method,
    items: input.items,
    sub_components: input.sub_components,
  });

  const dup = db
    .prepare(`SELECT id FROM recipe_versions WHERE product_id = ? AND version_code = ?`)
    .get(input.product_id, vCode);
  if (dup) {
    throw new RecipeBomHttpError(409, 'DUPLICATE_VERSION', `Version '${vCode}' already exists for ${preview.sku}. Increment version code.`);
  }

  const targetStage: WorkflowStage = input.submit_for_review ? 'UNDER_REVIEW' : 'DRAFT';
  const sqlStatus = mapStageToSqlApprovalStatus(targetStage);
  const prodMeta = db.prepare(`SELECT sku, name, is_sample_template FROM products WHERE id = ?`).get(input.product_id) as {
    sku: string;
    name: string;
    is_sample_template: number;
  };
  const rCode = String(input.recipe_code || `RCP-${prodMeta.sku.replace('SKU-', '')}-${vCode.replace(/\./g, '')}`).trim();
  const rName = String(input.recipe_name || `${prodMeta.name} (${vCode})`).trim();
  const avgYield =
    preview.items.length > 0
      ? Number((preview.items.reduce((s, it) => s + it.yield_pct, 0) / preview.items.length).toFixed(2))
      : Number(input.yield_pct ?? 97);

  const newId = db.transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO recipe_versions (
           product_id, version_code, effective_from, effective_to, standard_portion_g, yield_pct,
           standard_food_cost_idr, packaging_cost_idr, approval_status, workflow_stage,
           change_notes, change_reason, created_by, approved_by, approved_at,
           recipe_code, recipe_name, variant_id, outlet_id, batch_size_units, serving_size_desc,
           prep_time_min, cook_time_min, expected_yield_units, prep_instructions_json,
           quality_standards, food_safety_notes, allergen_tags, recipe_image_url,
           direct_variable_cost_idr, is_sample_template, costing_method_used
         ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.product_id,
        vCode,
        input.effective_from || new Date().toISOString().slice(0, 10),
        Number(input.standard_portion_g ?? 320),
        avgYield,
        preview.food_cost_batch_idr,
        preview.packaging_cost_batch_idr,
        sqlStatus,
        targetStage,
        input.change_notes || '',
        input.change_reason || input.change_notes || 'New recipe version draft',
        actorName,
        rCode,
        rName,
        input.variant_id ?? null,
        input.outlet_id ?? null,
        preview.batch_size_units,
        input.serving_size_desc || '1 serving',
        Math.max(0, Math.round(Number(input.prep_time_min ?? 4))),
        Math.max(0, Math.round(Number(input.cook_time_min ?? 5))),
        preview.expected_yield_units,
        JSON.stringify(input.prep_instructions || []),
        input.quality_standards || '',
        input.food_safety_notes || '',
        input.allergen_tags || '',
        input.recipe_image_url || '',
        preview.direct_variable_cost_idr,
        prodMeta.is_sample_template || 0,
        preview.costing_method
      );
    const rvId = Number(res.lastInsertRowid);

    const insItem = db.prepare(
      `INSERT INTO recipe_version_items (
         recipe_version_id, ingredient_id, component_type, qty_per_unit, input_unit, prep_loss_pct,
         net_qty_per_unit, yield_pct, standard_unit_cost_idr, valuation_cost_snapshot_idr, line_standard_cost_idr, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of preview.items) {
      insItem.run(
        rvId,
        it.ingredient_id,
        it.component_type,
        it.converted_net_qty_base,
        it.input_unit,
        it.prep_loss_pct,
        it.required_qty_input,
        it.yield_pct,
        it.unit_cost_idr,
        it.unit_cost_idr,
        it.extended_cost_idr,
        it.notes
      );
    }

    const insSub = db.prepare(
      `INSERT INTO recipe_sub_components (recipe_version_id, sub_recipe_version_id, qty_per_unit, input_unit, prep_loss_pct, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const sc of input.sub_components || []) {
      insSub.run(rvId, sc.sub_recipe_version_id, sc.qty_per_unit, sc.input_unit || 'portion', sc.prep_loss_pct || 0, sc.notes || '');
    }

    logRecipeAudit({
      recipeVersionId: rvId,
      productId: input.product_id,
      versionCode: vCode,
      action: input.submit_for_review ? 'SUBMITTED_FOR_REVIEW' : 'DRAFT_CREATED',
      fieldChanged: 'workflow_stage',
      oldValue: 'NONE',
      newValue: targetStage,
      changeReason: input.change_reason || input.change_notes || 'Created via Recipe Builder',
      actorName,
      actorRole,
    });

    return rvId;
  })();

  return getRecipeDetail(newId);
}

export function updateDraftRecipeVersion(recipeVersionId: number, input: Partial<SaveRecipeInput>, actorName: string, actorRole: string) {
  const cur = db.prepare(`SELECT * FROM recipe_versions WHERE id = ?`).get(recipeVersionId) as Record<string, unknown> | undefined;
  if (!cur) throw new RecipeBomHttpError(404, 'RECIPE_NOT_FOUND', 'Recipe version not found.');
  const curStage = mapRowToWorkflowStage({
    approval_status: String(cur.approval_status),
    workflow_stage: cur.workflow_stage ? String(cur.workflow_stage) : null,
  });
  if (curStage === 'APPROVED' || curStage === 'ARCHIVED') {
    throw new RecipeBomHttpError(
      409,
      'IMMUTABLE_VERSION',
      `Recipe ${cur.recipe_code} (${cur.version_code}) is ${curStage} and immutable. Create a new version instead.`
    );
  }

  const productId = Number(cur.product_id);
  const preview = input.items
    ? calculateBomCostPreview({
        product_id: productId,
        batch_size_units: input.batch_size_units ?? Number(cur.batch_size_units || 1),
        expected_yield_units: input.expected_yield_units ?? Number(cur.expected_yield_units || 1),
        direct_variable_cost_idr: input.direct_variable_cost_idr ?? Number(cur.direct_variable_cost_idr || 0),
        packaging_cost_override_idr: input.packaging_cost_idr ?? Number(cur.packaging_cost_idr || 0),
        costing_method: input.costing_method ?? (String(cur.costing_method_used || 'STANDARD_COST') as CostingMethod),
        items: input.items,
        sub_components: input.sub_components,
      })
    : null;

  db.transaction(() => {
    db.prepare(
      `UPDATE recipe_versions
       SET recipe_name = COALESCE(?, recipe_name),
           effective_from = COALESCE(?, effective_from),
           batch_size_units = COALESCE(?, batch_size_units),
           serving_size_desc = COALESCE(?, serving_size_desc),
           prep_time_min = COALESCE(?, prep_time_min),
           cook_time_min = COALESCE(?, cook_time_min),
           expected_yield_units = COALESCE(?, expected_yield_units),
           standard_portion_g = COALESCE(?, standard_portion_g),
           standard_food_cost_idr = COALESCE(?, standard_food_cost_idr),
           packaging_cost_idr = COALESCE(?, packaging_cost_idr),
           direct_variable_cost_idr = COALESCE(?, direct_variable_cost_idr),
           prep_instructions_json = COALESCE(?, prep_instructions_json),
           quality_standards = COALESCE(?, quality_standards),
           food_safety_notes = COALESCE(?, food_safety_notes),
           allergen_tags = COALESCE(?, allergen_tags),
           change_notes = COALESCE(?, change_notes),
           change_reason = COALESCE(?, change_reason)
       WHERE id = ?`
    ).run(
      input.recipe_name ?? null,
      input.effective_from ?? null,
      preview ? preview.batch_size_units : input.batch_size_units ?? null,
      input.serving_size_desc ?? null,
      input.prep_time_min ?? null,
      input.cook_time_min ?? null,
      preview ? preview.expected_yield_units : input.expected_yield_units ?? null,
      input.standard_portion_g ?? null,
      preview ? preview.food_cost_batch_idr : null,
      preview ? preview.packaging_cost_batch_idr : input.packaging_cost_idr ?? null,
      preview ? preview.direct_variable_cost_idr : input.direct_variable_cost_idr ?? null,
      input.prep_instructions ? JSON.stringify(input.prep_instructions) : null,
      input.quality_standards ?? null,
      input.food_safety_notes ?? null,
      input.allergen_tags ?? null,
      input.change_notes ?? null,
      input.change_reason ?? null,
      recipeVersionId
    );

    if (preview) {
      db.prepare(`DELETE FROM recipe_version_items WHERE recipe_version_id = ?`).run(recipeVersionId);
      const insItem = db.prepare(
        `INSERT INTO recipe_version_items (
           recipe_version_id, ingredient_id, component_type, qty_per_unit, input_unit, prep_loss_pct,
           net_qty_per_unit, yield_pct, standard_unit_cost_idr, valuation_cost_snapshot_idr, line_standard_cost_idr, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of preview.items) {
        insItem.run(
          recipeVersionId,
          it.ingredient_id,
          it.component_type,
          it.converted_net_qty_base,
          it.input_unit,
          it.prep_loss_pct,
          it.required_qty_input,
          it.yield_pct,
          it.unit_cost_idr,
          it.unit_cost_idr,
          it.extended_cost_idr,
          it.notes
        );
      }
    }

    logRecipeAudit({
      recipeVersionId,
      productId,
      versionCode: String(cur.version_code),
      action: 'DRAFT_UPDATED',
      fieldChanged: 'bom_items',
      changeReason: input.change_reason || 'Updated draft BOM specification',
      actorName,
      actorRole,
    });
  })();

  return getRecipeDetail(recipeVersionId);
}

export function transitionRecipeWorkflow(
  recipeVersionId: number,
  targetStage: WorkflowStage,
  reason: string,
  actorName: string,
  actorRole: string
) {
  const rv = db.prepare(`SELECT * FROM recipe_versions WHERE id = ?`).get(recipeVersionId) as
    | {
        id: number;
        product_id: number;
        variant_id: number | null;
        outlet_id: number | null;
        version_code: string;
        effective_from: string;
        standard_portion_g: number;
        approval_status: string;
        workflow_stage: string | null;
        is_sample_template: number;
      }
    | undefined;
  if (!rv) throw new RecipeBomHttpError(404, 'RECIPE_NOT_FOUND', `Recipe version ${recipeVersionId} not found.`);

  const curStage = mapRowToWorkflowStage(rv);
  if (['APPROVED', 'REJECTED', 'ARCHIVED'].includes(targetStage) && !['OWNER', 'MANAGEMENT', 'FINANCE'].includes(actorRole)) {
    throw new RecipeBomHttpError(
      403,
      'FORBIDDEN_APPROVAL',
      `Role '${actorRole}' is not authorized to ${targetStage.toLowerCase()} recipes. OWNER, MANAGEMENT, or FINANCE required.`
    );
  }
  if (targetStage === 'UNDER_REVIEW' && !['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER', 'OPERATIONAL_STAFF'].includes(actorRole)) {
    throw new RecipeBomHttpError(403, 'FORBIDDEN', 'Unauthorized role to submit recipe for review.');
  }

  if (targetStage === 'APPROVED') {
    const itemCnt = (db.prepare(`SELECT COUNT(*) as c FROM recipe_version_items WHERE recipe_version_id = ?`).get(rv.id) as { c: number }).c;
    if (itemCnt === 0) {
      throw new RecipeBomHttpError(400, 'EMPTY_BOM', 'Cannot approve a recipe version with zero BOM items.');
    }
  }

  db.transaction(() => {
    const sqlStatus = mapStageToSqlApprovalStatus(targetStage);
    if (targetStage === 'APPROVED') {
      const prevEffTo = new Date(Date.parse(`${rv.effective_from}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
      db.prepare(
        `UPDATE recipe_versions
         SET approval_status = 'ARCHIVED',
             workflow_stage = 'ARCHIVED',
             effective_to = COALESCE(effective_to, ?)
         WHERE product_id = ?
           AND COALESCE(variant_id, -1) = COALESCE(?, -1)
           AND COALESCE(outlet_id, -1) = COALESCE(?, -1)
           AND approval_status = 'APPROVED'
           AND id != ?`
      ).run(prevEffTo, rv.product_id, rv.variant_id, rv.outlet_id, rv.id);

      db.prepare(
        `UPDATE recipe_versions
         SET approval_status = 'APPROVED',
             workflow_stage = 'APPROVED',
             effective_to = NULL,
             approved_by = ?,
             approved_at = datetime('now')
         WHERE id = ?`
      ).run(actorName, rv.id);

      // Sync active base recipes table ONLY when default (non-outlet-override, non-variant-override, non-sample)
      if (rv.outlet_id === null && rv.variant_id === null && rv.is_sample_template === 0) {
        const verItems = db
          .prepare(`SELECT ingredient_id, qty_per_unit, yield_pct, component_type FROM recipe_version_items WHERE recipe_version_id = ?`)
          .all(rv.id) as Array<{ ingredient_id: number; qty_per_unit: number; yield_pct: number; component_type: string }>;
        db.prepare(`DELETE FROM recipes WHERE product_id = ?`).run(rv.product_id);
        const insActive = db.prepare(
          `INSERT INTO recipes (product_id, ingredient_id, qty_per_unit, yield_pct, recipe_version, standard_portion_g, effective_from, effective_to)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`
        );
        for (const vi of verItems) {
          if (vi.component_type === 'PACKAGING') continue; // Packaging handled distinctly to avoid double-deduction
          insActive.run(rv.product_id, vi.ingredient_id, vi.qty_per_unit, vi.yield_pct, rv.version_code, rv.standard_portion_g, rv.effective_from);
        }
      }
    } else if (targetStage === 'REJECTED') {
      db.prepare(
        `UPDATE recipe_versions SET approval_status = ?, workflow_stage = 'REJECTED', rejected_reason = ? WHERE id = ?`
      ).run(sqlStatus, reason || 'Rejected during culinary/finance review', rv.id);
    } else {
      db.prepare(`UPDATE recipe_versions SET approval_status = ?, workflow_stage = ? WHERE id = ?`).run(
        sqlStatus,
        targetStage,
        rv.id
      );
    }

    logRecipeAudit({
      recipeVersionId: rv.id,
      productId: rv.product_id,
      versionCode: rv.version_code,
      action: `WORKFLOW_${targetStage}`,
      fieldChanged: 'workflow_stage',
      oldValue: curStage,
      newValue: targetStage,
      changeReason: reason || `Workflow transitioned from ${curStage} to ${targetStage}`,
      actorName,
      actorRole,
    });
  })();

  return getRecipeDetail(rv.id);
}

export function compareRecipeVersions(versionAId: number, versionBId: number) {
  const a = getRecipeDetail(versionAId).recipe as Record<string, unknown> & {
    items: Array<Record<string, unknown>>;
    unit_product_cost_idr: number;
    unit_food_cost_idr: number;
    food_cost_pct: number;
    version_code: string;
    recipe_code: string;
    recipe_name: string;
  };
  const b = getRecipeDetail(versionBId).recipe as Record<string, unknown> & {
    items: Array<Record<string, unknown>>;
    unit_product_cost_idr: number;
    unit_food_cost_idr: number;
    food_cost_pct: number;
    version_code: string;
    recipe_code: string;
    recipe_name: string;
  };

  const aMap = new Map(a.items.map((it) => [Number(it.ingredient_id), it]));
  const bMap = new Map(b.items.map((it) => [Number(it.ingredient_id), it]));
  const allIngIds = Array.from(new Set([...aMap.keys(), ...bMap.keys()]));

  const diffs = allIngIds.map((ingId) => {
    const ia = aMap.get(ingId);
    const ib = bMap.get(ingId);
    const qtyA = Number(ia?.qty_per_unit ?? 0);
    const qtyB = Number(ib?.qty_per_unit ?? 0);
    const costA = Number(ia?.line_standard_cost_idr ?? 0);
    const costB = Number(ib?.line_standard_cost_idr ?? 0);
    const status = !ia ? 'ADDED' : !ib ? 'REMOVED' : Math.abs(qtyA - qtyB) > 0.0001 || Math.abs(costA - costB) > 1 ? 'MODIFIED' : 'UNCHANGED';

    return {
      ingredient_id: ingId,
      ingredient_code: String(ib?.ingredient_code ?? ia?.ingredient_code ?? ''),
      ingredient_name: String(ib?.ingredient_name ?? ia?.ingredient_name ?? ''),
      unit: String(ib?.base_unit ?? ia?.base_unit ?? ''),
      status,
      qty_a: qtyA,
      qty_b: qtyB,
      qty_delta: Number((qtyB - qtyA).toFixed(4)),
      cost_a_idr: costA,
      cost_b_idr: costB,
      cost_delta_idr: costB - costA,
    };
  });

  const costDeltaIdr = b.unit_product_cost_idr - a.unit_product_cost_idr;
  const costDeltaPct = a.unit_product_cost_idr > 0 ? Number(((costDeltaIdr / a.unit_product_cost_idr) * 100).toFixed(2)) : 0;

  return {
    versionA: {
      id: versionAId,
      recipe_code: a.recipe_code,
      version_code: a.version_code,
      effective_from: a.effective_from,
      workflow_stage: a.workflow_stage,
      unit_product_cost_idr: a.unit_product_cost_idr,
      food_cost_pct: a.food_cost_pct,
    },
    versionB: {
      id: versionBId,
      recipe_code: b.recipe_code,
      version_code: b.version_code,
      effective_from: b.effective_from,
      workflow_stage: b.workflow_stage,
      unit_product_cost_idr: b.unit_product_cost_idr,
      food_cost_pct: b.food_cost_pct,
    },
    unit_cost_delta_idr: costDeltaIdr,
    unit_cost_delta_pct: costDeltaPct,
    food_cost_pct_delta: Number((b.food_cost_pct - a.food_cost_pct).toFixed(2)),
    line_diffs: diffs,
  };
}

// ============================================================================
// 5. AUTHORITATIVE RECIPE RESOLVER & IDEMPOTENT POS/KDS CONSUMPTION ENGINE
// ============================================================================
export function resolveActiveRecipeForContext(
  productId: number,
  txDate: string,
  variantId?: number | null,
  outletId?: number | null
) {
  const dateOnly = String(txDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  // Precedence:
  // 1. Outlet + Variant specific APPROVED/ARCHIVED valid at txDate
  // 2. Outlet specific (variant NULL) valid at txDate
  // 3. Variant specific (outlet NULL) valid at txDate
  // 4. Default product recipe (outlet NULL, variant NULL) valid at txDate
  const ver = db
    .prepare(
      `SELECT id, product_id, version_code, effective_from, effective_to, standard_portion_g, yield_pct,
              standard_food_cost_idr, packaging_cost_idr, approval_status, expected_yield_units
       FROM recipe_versions
       WHERE product_id = ?
         AND approval_status IN ('APPROVED','ARCHIVED')
         AND effective_from <= ?
         AND (effective_to IS NULL OR effective_to >= ?)
         AND (outlet_id IS NULL OR outlet_id = ?)
         AND (variant_id IS NULL OR variant_id = ?)
       ORDER BY
         CASE WHEN outlet_id = ? THEN 0 ELSE 1 END ASC,
         CASE WHEN variant_id = ? THEN 0 ELSE 1 END ASC,
         effective_from DESC,
         id DESC
       LIMIT 1`
    )
    .get(productId, dateOnly, dateOnly, outletId ?? -1, variantId ?? -1, outletId ?? -1, variantId ?? -1) as
    | {
        id: number;
        product_id: number;
        version_code: string;
        effective_from: string;
        effective_to: string | null;
        standard_portion_g: number;
        yield_pct: number;
        standard_food_cost_idr: number;
        packaging_cost_idr: number;
        approval_status: string;
        expected_yield_units: number;
      }
    | undefined;

  if (ver) {
    const items = db
      .prepare(
        `SELECT rvi.ingredient_id, i.code as ingredient_code, i.name as ingredient_name, i.unit,
                rvi.component_type, rvi.qty_per_unit, rvi.yield_pct, rvi.standard_unit_cost_idr
         FROM recipe_version_items rvi
         JOIN ingredients i ON rvi.ingredient_id = i.id
         WHERE rvi.recipe_version_id = ?`
      )
      .all(ver.id) as Array<{
      ingredient_id: number;
      ingredient_code: string;
      ingredient_name: string;
      unit: string;
      component_type: BomComponentType;
      qty_per_unit: number;
      yield_pct: number;
      standard_unit_cost_idr: number;
    }>;
    return {
      versionId: ver.id,
      versionCode: ver.version_code,
      effectiveFrom: ver.effective_from,
      effectiveTo: ver.effective_to,
      expectedYieldUnits: Math.max(1, ver.expected_yield_units || 1),
      packagingCostIdr: ver.packaging_cost_idr,
      items,
    };
  }

  // Fallback to earliest approved/archived or base recipes table
  const baseRows = db
    .prepare(
      `SELECT r.ingredient_id, i.code as ingredient_code, i.name as ingredient_name, i.unit,
              'INGREDIENT' as component_type, r.qty_per_unit, r.yield_pct,
              CASE WHEN COALESCE(i.standard_cost_idr, 0) > 0 THEN i.standard_cost_idr ELSE i.unit_cost_idr END as standard_unit_cost_idr
       FROM recipes r
       JOIN ingredients i ON r.ingredient_id = i.id
       WHERE r.product_id = ?`
    )
    .all(productId) as Array<{
    ingredient_id: number;
    ingredient_code: string;
    ingredient_name: string;
    unit: string;
    component_type: BomComponentType;
    qty_per_unit: number;
    yield_pct: number;
    standard_unit_cost_idr: number;
  }>;
  return {
    versionId: null,
    versionCode: 'v1.0',
    effectiveFrom: dateOnly,
    effectiveTo: null,
    expectedYieldUnits: 1,
    packagingCostIdr: 0,
    items: baseRows,
  };
}

export function deductBomForOrderIdempotent(params: {
  orderId: number;
  sourceType: 'POS' | 'KDS' | 'OFFLINE_SYNC';
  actorName: string;
  actorRole: string;
}): {
  orderId: number;
  orderNumber: string;
  totalBomCostIdr: number;
  totalPkgCostIdr: number;
  totalPkgInvCostIdr: number;
  deductedLines: number;
  skippedDuplicateLines: number;
  duplicatePrevented: boolean;
} {
  const order = db
    .prepare(`SELECT id, order_number, outlet_id, created_at, order_status FROM sales_orders WHERE id = ?`)
    .get(params.orderId) as
    | { id: number; order_number: string; outlet_id: number; created_at: string; order_status: string }
    | undefined;
  if (!order) {
    throw new RecipeBomHttpError(404, 'ORDER_NOT_FOUND', `Order ID ${params.orderId} not found.`);
  }

  const orderDate = String(order.created_at || new Date().toISOString()).slice(0, 10);
  const items = db
    .prepare(`SELECT id, product_id, variant_id, product_name, qty, line_net_idr, is_combo FROM sales_order_items WHERE order_id = ?`)
    .all(order.id) as Array<{
    id: number;
    product_id: number;
    variant_id: number | null;
    product_name: string;
    qty: number;
    line_net_idr: number;
    is_combo: number;
  }>;

  const pkgIng = db.prepare(`SELECT id, unit FROM ingredients WHERE code = 'ING-09' LIMIT 1`).get() as
    | { id: number; unit: string }
    | undefined;
  const policy = getRecipeCostingPolicy();

  let totalBomCostIdr = 0;
  let totalPkgCostIdr = 0;
  let totalPkgInvCostIdr = 0;
  let deductedLines = 0;
  let skippedDuplicateLines = 0;

  const chkIdem = db.prepare(`SELECT id, total_cost_idr FROM recipe_pos_consumption_logs WHERE idempotency_key = ?`);
  const insLog = db.prepare(
    `INSERT INTO recipe_pos_consumption_logs (
       idempotency_key, source_type, order_id, order_number, order_item_id, outlet_id,
       product_id, variant_id, recipe_version_id, recipe_version_code, ingredient_id,
       theoretical_qty, unit, unit_cost_idr, total_cost_idr, stock_movement_id, is_complimentary
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const deductSingleProduct = (
    orderItemId: number,
    prodId: number,
    variantId: number | null,
    qtyMult: number,
    label: string,
    compPrefix: string,
    isComplimentary: number
  ) => {
    const prod = db
      .prepare(`SELECT packaging_cost_idr, is_combo, combo_items_json FROM products WHERE id = ?`)
      .get(prodId) as { packaging_cost_idr: number; is_combo: number; combo_items_json: string } | undefined;
    if (!prod) return;

    if (prod.is_combo === 1) {
      totalPkgCostIdr += prod.packaging_cost_idr * qtyMult;
      try {
        const parts = JSON.parse(prod.combo_items_json || '[]') as Array<{ product_id: number; qty: number }>;
        parts.forEach((pt, idx) =>
          deductSingleProduct(
            orderItemId,
            pt.product_id,
            null,
            qtyMult * Math.max(1, pt.qty),
            `${label} (Combo Part)`,
            `${compPrefix}-C${idx}`,
            isComplimentary
          )
        );
      } catch {
        // ignore invalid combo json
      }
      return;
    }

    const resolved = resolveActiveRecipeForContext(prodId, orderDate, variantId, order.outlet_id);
    const hasBomPackaging = resolved.items.some((it) => it.component_type === 'PACKAGING');
    const perUnitScale = 1 / Math.max(1, resolved.expectedYieldUnits);

    if (!hasBomPackaging) {
      totalPkgCostIdr += prod.packaging_cost_idr * qtyMult;
      if (pkgIng && prod.packaging_cost_idr > 0 && policy.auto_deduct_packaging_from_bom) {
        const pkgKey = `ORDER:${order.id}:ITEM:${orderItemId}:${compPrefix}:PKG:${pkgIng.id}`;
        const existingPkg = chkIdem.get(pkgKey) as { id: number } | undefined;
        if (existingPkg) {
          skippedDuplicateLines += 1;
        } else {
          const pkgRes = consumeIngredientForOperation({
            outlet_id: order.outlet_id,
            ingredient_id: pkgIng.id,
            qty: qtyMult,
            movement_type: 'SALES_CONSUMPTION',
            reference_doc: order.order_number,
            notes: `Packaging depletion (${resolved.versionCode}): ${label}`,
            actorName: params.actorName,
            actorRole: params.actorRole,
          });
          const lastMov = db
            .prepare(`SELECT id FROM stock_movements WHERE reference_id = ? AND ingredient_id = ? ORDER BY id DESC LIMIT 1`)
            .get(order.order_number, pkgIng.id) as { id: number } | undefined;
          insLog.run(
            pkgKey,
            params.sourceType,
            order.id,
            order.order_number,
            orderItemId,
            order.outlet_id,
            prodId,
            variantId,
            resolved.versionId,
            resolved.versionCode,
            pkgIng.id,
            qtyMult,
            pkgIng.unit,
            pkgRes.unit_cost_idr,
            pkgRes.total_cost_idr,
            lastMov?.id ?? null,
            isComplimentary
          );
          totalPkgInvCostIdr += pkgRes.total_cost_idr;
          deductedLines += 1;
        }
      }
    }

    for (const b of resolved.items) {
      const consumedQty = Number(((b.qty_per_unit * perUnitScale * qtyMult) / Math.max(0.15, b.yield_pct / 100)).toFixed(4));
      const idemKey = `ORDER:${order.id}:ITEM:${orderItemId}:${compPrefix}:ING:${b.ingredient_id}`;
      const existing = chkIdem.get(idemKey) as { id: number; total_cost_idr: number } | undefined;
      if (existing) {
        skippedDuplicateLines += 1;
        continue;
      }

      const opRes = consumeIngredientForOperation({
        outlet_id: order.outlet_id,
        ingredient_id: b.ingredient_id,
        qty: consumedQty,
        movement_type: 'SALES_CONSUMPTION',
        reference_doc: order.order_number,
        notes: `BOM depletion (${resolved.versionCode}): ${label}`,
        actorName: params.actorName,
        actorRole: params.actorRole,
      });
      const lastMov = db
        .prepare(`SELECT id FROM stock_movements WHERE reference_id = ? AND ingredient_id = ? ORDER BY id DESC LIMIT 1`)
        .get(order.order_number, b.ingredient_id) as { id: number } | undefined;

      insLog.run(
        idemKey,
        params.sourceType,
        order.id,
        order.order_number,
        orderItemId,
        order.outlet_id,
        prodId,
        variantId,
        resolved.versionId,
        resolved.versionCode,
        b.ingredient_id,
        consumedQty,
        b.unit,
        opRes.unit_cost_idr,
        opRes.total_cost_idr,
        lastMov?.id ?? null,
        isComplimentary
      );
      if (b.component_type === 'PACKAGING') {
        totalPkgCostIdr += opRes.total_cost_idr;
        totalPkgInvCostIdr += opRes.total_cost_idr;
      } else {
        totalBomCostIdr += opRes.total_cost_idr;
      }
      deductedLines += 1;
    }
  };

  for (const it of items) {
    let bomMult = 1.0;
    if (it.variant_id) {
      const v = db.prepare(`SELECT bom_multiplier FROM product_variants WHERE id = ?`).get(it.variant_id) as { bom_multiplier: number } | undefined;
      if (v) bomMult = v.bom_multiplier;
    }
    const isComp = it.line_net_idr <= 0 ? 1 : 0;
    deductSingleProduct(it.id, it.product_id, it.variant_id, it.qty * bomMult, `${it.qty}x ${it.product_name}`, 'BASE', isComp);

    const modExtras = db
      .prepare(
        `SELECT pm.id as mod_id, pm.ingredient_id, pm.ingredient_qty, sim.modifier_name, i.unit
         FROM sales_item_modifiers sim
         JOIN product_modifiers pm ON sim.modifier_id = pm.id
         JOIN ingredients i ON pm.ingredient_id = i.id
         WHERE sim.order_item_id = ? AND pm.ingredient_id IS NOT NULL AND pm.ingredient_qty > 0`
      )
      .all(it.id) as Array<{ mod_id: number; ingredient_id: number; ingredient_qty: number; modifier_name: string; unit: string }>;

    for (const mx of modExtras) {
      const modKey = `ORDER:${order.id}:ITEM:${it.id}:MOD:${mx.mod_id}:ING:${mx.ingredient_id}`;
      const existingMod = chkIdem.get(modKey) as { id: number } | undefined;
      if (existingMod) {
        skippedDuplicateLines += 1;
        continue;
      }
      const cQty = Number((mx.ingredient_qty * it.qty).toFixed(4));
      const opRes = consumeIngredientForOperation({
        outlet_id: order.outlet_id,
        ingredient_id: mx.ingredient_id,
        qty: cQty,
        movement_type: 'SALES_CONSUMPTION',
        reference_doc: order.order_number,
        notes: `Modifier depletion: ${mx.modifier_name}`,
        actorName: params.actorName,
        actorRole: params.actorRole,
      });
      const lastMov = db
        .prepare(`SELECT id FROM stock_movements WHERE reference_id = ? AND ingredient_id = ? ORDER BY id DESC LIMIT 1`)
        .get(order.order_number, mx.ingredient_id) as { id: number } | undefined;
      insLog.run(
        modKey,
        params.sourceType,
        order.id,
        order.order_number,
        it.id,
        order.outlet_id,
        it.product_id,
        it.variant_id,
        null,
        'MODIFIER',
        mx.ingredient_id,
        cQty,
        mx.unit,
        opRes.unit_cost_idr,
        opRes.total_cost_idr,
        lastMov?.id ?? null,
        isComp
      );
      totalBomCostIdr += opRes.total_cost_idr;
      deductedLines += 1;
    }
  }

  return {
    orderId: order.id,
    orderNumber: order.order_number,
    totalBomCostIdr,
    totalPkgCostIdr,
    totalPkgInvCostIdr,
    deductedLines,
    skippedDuplicateLines,
    duplicatePrevented: skippedDuplicateLines > 0 && deductedLines === 0,
  };
}

// ============================================================================
// 6. PRODUCTION YIELD, RECIPE COST VARIANCE, MRP & BATCH TRACEABILITY
// ============================================================================
export function getProductionYieldAnalysis(outletId?: number | null) {
  const where = outletId ? 'WHERE pb.outlet_id = ?' : '';
  const params = outletId ? [outletId] : [];
  const batches = db
    .prepare(
      `SELECT pb.*, p.sku, p.name as product_name, o.code as outlet_code, o.name as outlet_name,
              po.prod_order_number, po.assigned_chef,
              COALESCE((SELECT SUM(pc.total_cost_idr) FROM production_consumption pc WHERE pc.batch_id = pb.id), 0) as total_input_cost_idr,
              COALESCE((SELECT AVG(qc.measured_temp_c) FROM qc_inspections qc WHERE qc.batch_id = pb.id), NULL) as avg_qc_temp_c
       FROM production_batches pb
       JOIN products p ON pb.product_id = p.id
       JOIN outlets o ON pb.outlet_id = o.id
       JOIN production_orders po ON pb.production_order_id = po.id
       ${where}
       ORDER BY pb.id DESC LIMIT 60`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const enriched = batches.map((b) => {
    const planned = Math.max(1, Number(b.planned_qty || 1));
    const actual = Number(b.actual_qty || 0);
    const waste = Number(b.waste_qty || 0);
    const yieldPct = Number(b.yield_pct ?? (planned > 0 ? (actual / planned) * 100 : 100));
    const yieldVarianceUnits = Number((actual - planned).toFixed(2));
    const inputCost = Number(b.total_input_cost_idr || 0);
    const unitActualCost = actual > 0 ? Math.round(inputCost / actual) : 0;
    const unitStdCost = Math.round(inputCost / planned);
    return {
      ...b,
      batch_code: String(b.batch_code || ''),
      planned_qty: planned,
      actual_qty: actual,
      waste_qty: waste,
      yield_pct: Number(yieldPct.toFixed(2)),
      yield_variance_units: yieldVarianceUnits,
      unit_std_cost_idr: unitStdCost,
      unit_actual_cost_idr: unitActualCost,
      yield_cost_variance_idr: actual > 0 ? (unitActualCost - unitStdCost) * actual : 0,
    };
  });

  const completed = enriched.filter((b) => b.actual_qty > 0);
  const avgYieldPct = completed.length > 0 ? Number((completed.reduce((s, b) => s + b.yield_pct, 0) / completed.length).toFixed(2)) : 100;
  const totalPlanned = completed.reduce((s, b) => s + b.planned_qty, 0);
  const totalActual = completed.reduce((s, b) => s + b.actual_qty, 0);
  const totalWasteUnits = completed.reduce((s, b) => s + b.waste_qty, 0);

  return {
    summary: {
      batchCount: enriched.length,
      completedCount: completed.length,
      avgYieldPct,
      totalPlannedUnits: totalPlanned,
      totalActualUnits: totalActual,
      totalWasteUnits,
      overallYieldVarianceUnits: Number((totalActual - totalPlanned).toFixed(2)),
    },
    batches: enriched,
  };
}

export function getRecipeCostVarianceReport(outletId?: number | null) {
  const recipes = listRecipesRegistry({ includeSamples: false, stage: 'APPROVED', outletId });
  const ingOrderCond = outletId ? 'AND outlet_id = ?' : '';
  const ordParams = outletId ? [outletId] : [];

  const rows = recipes.map((r) => {
    const prodId = Number((r as { product_id: number }).product_id);
    const items = (r as { items: Array<Record<string, unknown>> }).items;
    const expectedYield = Math.max(1, Number((r as { expected_yield_units: number }).expected_yield_units || 1));

    let stdBatchCost = 0;
    let wacBatchCost = 0;
    let fifoBatchCost = 0;
    let latestBatchCost = 0;

    for (const it of items) {
      const ingId = Number(it.ingredient_id);
      const qty = Number(it.qty_per_unit || 0) / Math.max(0.15, Number(it.yield_pct || 100) / 100);
      const val = resolveIngredientValuationCost(ingId, 'STANDARD_COST');
      stdBatchCost += Math.round(qty * Number(it.standard_unit_cost_idr || val.allMethods.STANDARD_COST));
      wacBatchCost += Math.round(qty * val.allMethods.WEIGHTED_AVG);
      fifoBatchCost += Math.round(qty * val.allMethods.FIFO);
      latestBatchCost += Math.round(qty * val.allMethods.LATEST_PURCHASE);
    }

    const stdUnitCost = Math.round(stdBatchCost / expectedYield);
    const wacUnitCost = Math.round(wacBatchCost / expectedYield);
    const fifoUnitCost = Math.round(fifoBatchCost / expectedYield);
    const latestUnitCost = Math.round(latestBatchCost / expectedYield);
    const driftFromWacIdr = wacUnitCost - stdUnitCost;
    const driftFromLatestIdr = latestUnitCost - stdUnitCost;

    const posStats = db
      .prepare(
        `SELECT COALESCE(SUM(theoretical_qty), 0) as qty_sum,
                COALESCE(SUM(total_cost_idr), 0) as cost_sum,
                COUNT(DISTINCT order_id) as order_count
         FROM recipe_pos_consumption_logs
         WHERE product_id = ? ${ingOrderCond}`
      )
      .get(prodId, ...ordParams) as { qty_sum: number; cost_sum: number; order_count: number };

    const sellingPrice = Number((r as { selling_price_idr: number }).selling_price_idr || 0);
    return {
      recipe_version_id: Number((r as { id: number }).id),
      recipe_code: String((r as { recipe_code: string }).recipe_code),
      recipe_name: String((r as { recipe_name: string }).recipe_name),
      sku: String((r as { sku: string }).sku),
      version_code: String((r as { version_code: string }).version_code),
      selling_price_idr: sellingPrice,
      std_unit_cost_idr: stdUnitCost,
      wac_unit_cost_idr: wacUnitCost,
      fifo_unit_cost_idr: fifoUnitCost,
      latest_po_unit_cost_idr: latestUnitCost,
      wac_variance_idr: driftFromWacIdr,
      latest_po_variance_idr: driftFromLatestIdr,
      latest_po_variance_pct: stdUnitCost > 0 ? Number(((driftFromLatestIdr / stdUnitCost) * 100).toFixed(2)) : 0,
      pos_orders_deducted: posStats.order_count,
      pos_actual_cogs_idr: Math.round(posStats.cost_sum),
    };
  });

  const glCogsRow = db
    .prepare(
      `SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as net_cogs
       FROM journal_lines jl
       JOIN chart_of_accounts coa ON jl.account_id = coa.id
       JOIN journal_entries je ON jl.journal_entry_id = je.id
       WHERE coa.account_code IN ('5101','5103','5105','5106') AND je.status = 'POSTED'`
    )
    .get() as { net_cogs: number };

  const glInvRow = db
    .prepare(
      `SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as inv_gl_bal
       FROM journal_lines jl
       JOIN chart_of_accounts coa ON jl.account_id = coa.id
       JOIN journal_entries je ON jl.journal_entry_id = je.id
       WHERE coa.account_code = '1201' AND je.status = 'POSTED'`
    )
    .get() as { inv_gl_bal: number };

  return {
    recipes: rows,
    glReconciliation: {
      glNetFoodCogsIdr: Math.round(glCogsRow.net_cogs),
      glInventory1201BalanceIdr: Math.round(glInvRow.inv_gl_bal),
      physicalBalancesValueIdr: Math.round(
        (db.prepare(`SELECT COALESCE(SUM(total_value_idr), 0) as v FROM inventory_balances`).get() as { v: number }).v
      ),
    },
  };
}

export function calculateIngredientMrp(plans: Array<{ product_id: number; planned_qty: number }>) {
  const needMap = new Map<number, { ingredient_id: number; required_base_qty: number; product_breakdown: Array<{ sku: string; qty: number }> }>();
  const today = new Date().toISOString().slice(0, 10);

  for (const plan of plans) {
    const qtyPlan = Math.max(0, Number(plan.planned_qty || 0));
    if (qtyPlan <= 0) continue;
    const prod = db.prepare(`SELECT id, sku, is_combo, combo_items_json FROM products WHERE id = ?`).get(plan.product_id) as
      | { id: number; sku: string; is_combo: number; combo_items_json: string }
      | undefined;
    if (!prod) continue;

    const expand = (pid: number, mult: number, skuLabel: string) => {
      const p = db.prepare(`SELECT is_combo, combo_items_json FROM products WHERE id = ?`).get(pid) as
        | { is_combo: number; combo_items_json: string }
        | undefined;
      if (p?.is_combo === 1) {
        try {
          const parts = JSON.parse(p.combo_items_json || '[]') as Array<{ product_id: number; qty: number }>;
          for (const pt of parts) expand(pt.product_id, mult * Math.max(1, pt.qty), skuLabel);
        } catch {
          // ignore
        }
        return;
      }
      const res = resolveActiveRecipeForContext(pid, today);
      const scale = 1 / Math.max(1, res.expectedYieldUnits);
      for (const it of res.items) {
        const reqQty = Number(((it.qty_per_unit * scale * mult) / Math.max(0.15, it.yield_pct / 100)).toFixed(4));
        const cur = needMap.get(it.ingredient_id) ?? { ingredient_id: it.ingredient_id, required_base_qty: 0, product_breakdown: [] };
        cur.required_base_qty = Number((cur.required_base_qty + reqQty).toFixed(4));
        cur.product_breakdown.push({ sku: skuLabel, qty: reqQty });
        needMap.set(it.ingredient_id, cur);
      }
    };
    expand(prod.id, qtyPlan, prod.sku);
  }

  const lines = Array.from(needMap.values()).map((entry) => {
    const ing = db
      .prepare(
        `SELECT i.*, s.name as supplier_name, s.lead_time_days,
                COALESCE((SELECT SUM(qty_available) FROM inventory_batches ib WHERE ib.ingredient_id = i.id AND ib.batch_status IN ('ACTIVE','EXPIRING_SOON')), 0) as batch_avail,
                COALESCE((SELECT SUM(qty_available) FROM inventory_batches ib WHERE ib.ingredient_id = i.id AND ib.batch_status = 'EXPIRING_SOON'), 0) as expiring_soon_qty
         FROM ingredients i
         LEFT JOIN suppliers s ON i.preferred_supplier_id = s.id
         WHERE i.id = ?`
      )
      .get(entry.ingredient_id) as Record<string, unknown>;

    const stock = Number(ing.current_stock || 0);
    const safety = Number(ing.safety_stock || 0);
    const netShortfall = Math.max(0, Number((entry.required_base_qty + safety - stock).toFixed(4)));
    const purchaseUnit = String(ing.purchase_unit || ing.unit);
    let purchaseQty = netShortfall;
    if (purchaseUnit !== String(ing.unit)) {
      try {
        purchaseQty = convertUnitStrict(netShortfall, String(ing.unit), purchaseUnit, entry.ingredient_id).convertedQty;
      } catch {
        purchaseQty = netShortfall;
      }
    }

    return {
      ingredient_id: entry.ingredient_id,
      ingredient_code: String(ing.code),
      ingredient_name: String(ing.name),
      base_unit: String(ing.unit),
      purchase_unit: purchaseUnit,
      required_qty: entry.required_base_qty,
      current_stock: stock,
      safety_stock: safety,
      expiring_soon_qty: Number(ing.expiring_soon_qty || 0),
      shortfall_qty: netShortfall,
      recommended_purchase_qty: Number(purchaseQty.toFixed(2)),
      est_purchase_cost_idr: Math.round(netShortfall * Number(ing.latest_purchase_price_idr || ing.unit_cost_idr || 0)),
      supplier_name: String(ing.supplier_name || 'Primary Supplier'),
      lead_time_days: Number(ing.lead_time_days || 2),
      status: netShortfall > 0 ? 'REORDER_REQUIRED' : stock - entry.required_base_qty <= safety ? 'SAFETY_BUFFER_LOW' : 'COVERED',
      product_breakdown: entry.product_breakdown,
    };
  });

  return {
    totalIngredients: lines.length,
    reorderAlerts: lines.filter((l) => l.status === 'REORDER_REQUIRED').length,
    totalEstPurchaseIdr: lines.reduce((s, l) => s + l.est_purchase_cost_idr, 0),
    lines,
  };
}

export function traceBatchRecall(queryRaw: string) {
  const q = String(queryRaw || '').trim();
  const ingBatches = db
    .prepare(
      `SELECT ib.*, i.code as ingredient_code, i.name as ingredient_name, i.unit,
              w.code as warehouse_code, w.name as warehouse_name,
              s.code as supplier_code, s.name as supplier_name
       FROM inventory_batches ib
       JOIN ingredients i ON ib.ingredient_id = i.id
       JOIN warehouses w ON ib.warehouse_id = w.id
       LEFT JOIN suppliers s ON ib.supplier_id = s.id
       ${q ? `WHERE ib.batch_number LIKE ? OR ib.supplier_batch LIKE ? OR i.code LIKE ? OR i.name LIKE ?` : ''}
       ORDER BY ib.id DESC LIMIT 30`
    )
    .all(...(q ? [`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`] : [])) as Array<Record<string, unknown>>;

  const prodBatches = db
    .prepare(
      `SELECT pb.*, p.sku, p.name as product_name, o.code as outlet_code, o.name as outlet_name,
              po.prod_order_number
       FROM production_batches pb
       JOIN products p ON pb.product_id = p.id
       JOIN outlets o ON pb.outlet_id = o.id
       JOIN production_orders po ON pb.production_order_id = po.id
       ${
         q
           ? `WHERE pb.batch_code LIKE ? OR p.sku LIKE ? OR p.name LIKE ? OR EXISTS (
                SELECT 1 FROM production_consumption pc
                JOIN ingredients i ON pc.ingredient_id = i.id
                WHERE pc.batch_id = pb.id AND (i.code LIKE ? OR i.name LIKE ?)
              )`
           : ''
       }
       ORDER BY pb.id DESC LIMIT 30`
    )
    .all(...(q ? [`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`] : [])) as Array<Record<string, unknown>>;

  const prodLinks = prodBatches.map((pb) => {
    const consumed = db
      .prepare(
        `SELECT pc.*, i.code as ingredient_code, i.name as ingredient_name,
                (SELECT GROUP_CONCAT(ib.batch_number, ', ') FROM inventory_batches ib WHERE ib.ingredient_id = pc.ingredient_id AND ib.batch_status IN ('ACTIVE','EXPIRING_SOON','RECALLED')) as candidate_ingredient_batches
         FROM production_consumption pc
         JOIN ingredients i ON pc.ingredient_id = i.id
         WHERE pc.batch_id = ?`
      )
      .all(Number(pb.id));
    const qcLogs = db
      .prepare(`SELECT inspection_number, result, measured_temp_c, inspector_name, inspected_at FROM qc_inspections WHERE batch_id = ?`)
      .all(Number(pb.id));
    const tempLogs = db
      .prepare(`SELECT item_name, recorded_temp_c, target_min_c, target_max_c, in_range, recorded_at FROM food_temperature_logs WHERE batch_id = ?`)
      .all(Number(pb.id));
    return {
      ...pb,
      consumed_ingredients: consumed,
      qc_inspections: qcLogs,
      temperature_logs: tempLogs,
    };
  });

  const posTraces = db
    .prepare(
      `SELECT l.order_number, l.outlet_id, o.code as outlet_code, p.sku, p.name as product_name,
              l.recipe_version_code, i.code as ingredient_code, i.name as ingredient_name,
              l.theoretical_qty, l.unit, l.total_cost_idr, l.source_type, l.created_at
       FROM recipe_pos_consumption_logs l
       JOIN products p ON l.product_id = p.id
       JOIN ingredients i ON l.ingredient_id = i.id
       JOIN outlets o ON l.outlet_id = o.id
       ${q ? `WHERE l.order_number LIKE ? OR p.sku LIKE ? OR i.code LIKE ? OR i.name LIKE ?` : ''}
       ORDER BY l.id DESC LIMIT 40`
    )
    .all(...(q ? [`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`] : []));

  return {
    query: q,
    ingredientBatches: ingBatches,
    productionBatches: prodLinks,
    posConsumptionTraces: posTraces,
  };
}

// ============================================================================
// 7. OVERVIEW, HEALTH & 12-TEST AUTOMATED ACCEPTANCE SUITE
// ============================================================================
export function getRecipeBomOverview(outletId?: number | null) {
  const recipes = listRecipesRegistry({ includeSamples: true, outletId });
  const approvedActive = recipes.filter((r) => (r as { workflow_stage: string; is_sample_template: number }).workflow_stage === 'APPROVED' && (r as { is_sample_template: number }).is_sample_template === 0);
  const pendingApproval = recipes.filter((r) => (r as { workflow_stage: string }).workflow_stage === 'UNDER_REVIEW');
  const drafts = recipes.filter((r) => (r as { workflow_stage: string }).workflow_stage === 'DRAFT');

  const avgFoodCostPct =
    approvedActive.length > 0
      ? Number((approvedActive.reduce((s, r) => s + Number((r as { food_cost_pct: number }).food_cost_pct), 0) / approvedActive.length).toFixed(2))
      : 0;
  const avgCmPct =
    approvedActive.length > 0
      ? Number((approvedActive.reduce((s, r) => s + Number((r as { cm_pct: number }).cm_pct), 0) / approvedActive.length).toFixed(2))
      : 0;

  const ingredients = listIngredientsMaster(true);
  const conversions = listUnitConversions();
  const policy = getRecipeCostingPolicy();
  const yieldData = getProductionYieldAnalysis(outletId);
  const varianceData = getRecipeCostVarianceReport(outletId);
  const auditLogs = db.prepare(`SELECT * FROM recipe_audit_logs ORDER BY id DESC LIMIT 40`).all();
  const products = db
    .prepare(`SELECT id, sku, name, category, selling_price_idr, packaging_cost_idr, is_combo, active, is_sample_template FROM products ORDER BY is_sample_template ASC, sku ASC`)
    .all();
  const outlets = db.prepare(`SELECT id, code, name FROM outlets ORDER BY id ASC`).all();
  const variants = db.prepare(`SELECT * FROM product_variants ORDER BY product_id ASC, id ASC`).all();
  const posConsumptionLogs = db
    .prepare(
      `SELECT l.*, p.sku, p.name as product_name, i.code as ingredient_code, i.name as ingredient_name, o.code as outlet_code
       FROM recipe_pos_consumption_logs l
       JOIN products p ON l.product_id = p.id
       JOIN ingredients i ON l.ingredient_id = i.id
       JOIN outlets o ON l.outlet_id = o.id
       ORDER BY l.id DESC LIMIT 50`
    )
    .all();

  const missingRecipeProducts = (
    db.prepare(`SELECT COUNT(*) as c FROM products p WHERE p.active = 1 AND COALESCE(p.is_combo, 0) = 0 AND NOT EXISTS (SELECT 1 FROM recipe_versions rv WHERE rv.product_id = p.id AND rv.approval_status = 'APPROVED')`).get() as { c: number }
  ).c;

  return {
    kpis: {
      totalRecipes: recipes.length,
      approvedActiveCount: approvedActive.length,
      pendingApprovalCount: pendingApproval.length,
      draftCount: drafts.length,
      ingredientsCount: ingredients.length,
      unitConversionsCount: conversions.length,
      avgFoodCostPct,
      avgCmPct,
      avgProductionYieldPct: yieldData.summary.avgYieldPct,
      posConsumptionLogsCount: posConsumptionLogs.length,
      missingRecipeProducts,
    },
    policy,
    recipes,
    ingredients,
    conversions,
    products,
    variants,
    outlets,
    yieldAnalysis: yieldData,
    costVariance: varianceData,
    posConsumptionLogs,
    auditLogs,
  };
}

export function getRecipeBomHealth() {
  const ingMismatch = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM ingredients i
         WHERE COALESCE(i.is_sample_template, 0) = 0
           AND EXISTS (SELECT 1 FROM inventory_balances ib WHERE ib.ingredient_id = i.id)
           AND ABS(i.current_stock - COALESCE((SELECT SUM(ib.qty_on_hand) FROM inventory_balances ib WHERE ib.ingredient_id = i.id), 0)) > 0.05`
      )
      .get() as { c: number }
  ).c;

  const orphanRecipes = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM products p
         WHERE p.active = 1 AND COALESCE(p.is_combo, 0) = 0
           AND NOT EXISTS (SELECT 1 FROM recipe_versions rv WHERE rv.product_id = p.id AND rv.approval_status = 'APPROVED')`
      )
      .get() as { c: number }
  ).c;

  const dupConsumption = (
    db
      .prepare(`SELECT COUNT(*) as c FROM (SELECT idempotency_key FROM recipe_pos_consumption_logs GROUP BY idempotency_key HAVING COUNT(*) > 1)`)
      .get() as { c: number }
  ).c;

  const negativeStock = (db.prepare(`SELECT COUNT(*) as c FROM ingredients WHERE current_stock < -0.001`).get() as { c: number }).c;

  return {
    status: ingMismatch === 0 && orphanRecipes === 0 && dupConsumption === 0 && negativeStock === 0 ? 'HEALTHY' : 'WARNING',
    checks: {
      inventoryBalanceSyncMismatch: ingMismatch,
      activeProductsMissingApprovedRecipe: orphanRecipes,
      duplicatePosConsumptionKeys: dupConsumption,
      negativeStockIngredients: negativeStock,
    },
    checkedAt: new Date().toISOString(),
  };
}

export interface AcceptanceTestResult {
  testId: string;
  name: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  details: string;
}

export function runRecipeBomAcceptanceSuite(): {
  runCode: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  allPassed: boolean;
  results: AcceptanceTestResult[];
} {
  const results: AcceptanceTestResult[] = [];
  const p1 = db.prepare(`SELECT id, selling_price_idr FROM products WHERE sku = 'SKU-01' LIMIT 1`).get() as
    | { id: number; selling_price_idr: number }
    | undefined;
  const ing1 = db.prepare(`SELECT id, unit, current_stock FROM ingredients WHERE code = 'ING-01' LIMIT 1`).get() as
    | { id: number; unit: string; current_stock: number }
    | undefined;
  const ing3 = db.prepare(`SELECT id, unit FROM ingredients WHERE code = 'ING-03' LIMIT 1`).get() as
    | { id: number; unit: string }
    | undefined;
  const outlet1 = db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;

  if (!p1 || !ing1 || !ing3 || !outlet1) {
    return {
      runCode: `RCP-TEST-${Date.now()}`,
      totalTests: 1,
      passedTests: 0,
      failedTests: 1,
      allPassed: false,
      results: [{ testId: 'RCP-SETUP', name: 'Baseline Master Data', status: 'FAIL', durationMs: 0, details: 'Missing baseline product/ingredient/outlet data.' }],
    };
  }

  const runCase = (testId: string, name: string, fn: () => string) => {
    const t0 = Date.now();
    const spName = `sp_${testId.replace(/[^a-zA-Z0-9]/g, '_')}`;
    db.exec(`SAVEPOINT ${spName}`);
    try {
      const details = fn();
      db.exec(`ROLLBACK TO ${spName}`);
      db.exec(`RELEASE ${spName}`);
      results.push({ testId, name, status: 'PASS', durationMs: Date.now() - t0, details });
    } catch (err) {
      try {
        db.exec(`ROLLBACK TO ${spName}`);
        db.exec(`RELEASE ${spName}`);
      } catch {
        // ignore rollback cleanup
      }
      results.push({
        testId,
        name,
        status: 'FAIL',
        durationMs: Date.now() - t0,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // RCP-01: Create and approve a recipe cleanly
  runCase('RCP-01', 'Recipe Creation & Governance Approval', () => {
    const created = createRecipeDraftOrReview(
      {
        product_id: p1.id,
        version_code: 'v9.1-test',
        effective_from: '2027-01-01',
        batch_size_units: 1,
        expected_yield_units: 1,
        submit_for_review: true,
        items: [
          { ingredient_id: ing1.id, required_qty: 160, input_unit: 'g', yield_pct: 96 },
          { ingredient_id: ing3.id, required_qty: 180, input_unit: 'g', yield_pct: 98.5 },
        ],
      },
      'Chef Arif',
      'OPERATIONAL_STAFF'
    );
    const rvId = Number((created.recipe as { id: number }).id);
    const approved = transitionRecipeWorkflow(rvId, 'APPROVED', 'QA test approval', 'Nadya Putri', 'MANAGEMENT');
    if ((approved.recipe as { workflow_stage: string }).workflow_stage !== 'APPROVED') {
      throw new Error('Expected APPROVED workflow stage');
    }
    return `Draft -> UNDER_REVIEW -> APPROVED transition succeeded for version ID ${rvId}`;
  });

  // RCP-02: BOM ingredient & unit product cost math
  runCase('RCP-02', 'BOM Ingredient & Unit Product Cost Accuracy', () => {
    const calc = calculateBomCostPreview({
      product_id: p1.id,
      batch_size_units: 10,
      expected_yield_units: 10,
      direct_variable_cost_idr: 5000,
      packaging_cost_override_idr: 2500,
      costing_method: 'STANDARD_COST',
      items: [
        { ingredient_id: ing1.id, required_qty: 1.6, input_unit: 'kg', yield_pct: 100 },
        { ingredient_id: ing3.id, required_qty: 1800, input_unit: 'g', yield_pct: 100 },
      ],
    });
    const expectedBatch = calc.ingredient_cost_idr + 25000 + 5000;
    if (calc.packaging_cost_batch_idr !== 25000 || calc.batch_recipe_cost_idr !== expectedBatch) {
      throw new Error(`Batch total mismatch: got ${calc.batch_recipe_cost_idr}, expected ${expectedBatch}`);
    }
    if (calc.unit_product_cost_idr !== Math.round(expectedBatch / 10)) throw new Error('Unit cost division mismatch');
    return `10-unit batch IDR ${calc.batch_recipe_cost_idr.toLocaleString()} / 10 = IDR ${calc.unit_product_cost_idr.toLocaleString()}/unit`;
  });

  // RCP-03: Unit conversion accuracy & incompatible rejection
  runCase('RCP-03', 'Unit Conversion Accuracy & Incompatible Unit Guard', () => {
    const gToKg = convertUnitStrict(250, 'gr', 'kg', ing1.id);
    if (Math.abs(gToKg.convertedQty - 0.25) > 0.0001) throw new Error('250g -> kg failed');
    const mlToL = convertUnitStrict(500, 'ml', 'liter');
    if (Math.abs(mlToL.convertedQty - 0.5) > 0.0001) throw new Error('500ml -> L failed');
    let blocked = false;
    try {
      convertUnitStrict(100, 'kg', 'ml', ing1.id);
    } catch (e) {
      if (e instanceof RecipeBomHttpError && e.code === 'INCOMPATIBLE_UNIT_CONVERSION') blocked = true;
    }
    if (!blocked) throw new Error('Incompatible kg -> ml conversion was NOT rejected');
    return '250g=0.25kg, 500ml=0.5L validated; incompatible kg->ml strictly blocked (400)';
  });

  // RCP-04: Costing method policy separation (no silent mixing)
  runCase('RCP-04', 'Costing Policy Separation (Standard vs WACC vs FIFO vs Latest PO)', () => {
    const std = calculateBomCostPreview({ product_id: p1.id, costing_method: 'STANDARD_COST', items: [{ ingredient_id: ing1.id, required_qty: 0.2, input_unit: 'kg' }] });
    const wac = calculateBomCostPreview({ product_id: p1.id, costing_method: 'WEIGHTED_AVG', items: [{ ingredient_id: ing1.id, required_qty: 0.2, input_unit: 'kg' }] });
    const fifo = calculateBomCostPreview({ product_id: p1.id, costing_method: 'FIFO', items: [{ ingredient_id: ing1.id, required_qty: 0.2, input_unit: 'kg' }] });
    if (std.costing_method !== 'STANDARD_COST' || wac.costing_method !== 'WEIGHTED_AVG' || fifo.costing_method !== 'FIFO') {
      throw new Error('Costing policy stamp lost');
    }
    return `Methods isolated: STD=${std.unit_product_cost_idr}, WAC=${wac.unit_product_cost_idr}, FIFO=${fifo.unit_product_cost_idr}`;
  });

  // RCP-05: Recipe version control & side-by-side diff
  runCase('RCP-05', 'Version Control Immutability & Side-by-Side Comparison', () => {
    const vers = listRecipesRegistry({ productId: p1.id, includeSamples: false });
    if (vers.length < 2) throw new Error('Expected >= 2 versions for SKU-01');
    const vOld = vers[vers.length - 1] as { id: number; workflow_stage: string };
    const vNew = vers[0] as { id: number };
    const diff = compareRecipeVersions(vOld.id, vNew.id);
    if (diff.line_diffs.length === 0) throw new Error('Expected line diffs');
    let immutableBlocked = false;
    try {
      updateDraftRecipeVersion(vOld.id, { recipe_name: 'Tampered Historical' }, 'Tester', 'OWNER');
    } catch (e) {
      if (e instanceof RecipeBomHttpError && e.status === 409) immutableBlocked = true;
    }
    if (!immutableBlocked) throw new Error('Approved/Archived version edit was not blocked');
    return `Compared ${diff.versionA.version_code} vs ${diff.versionB.version_code} (delta IDR ${diff.unit_cost_delta_idr}); immutable edit blocked (409)`;
  });

  // RCP-06: Historical recipe lookup pins historical date
  runCase('RCP-06', 'Historical Recipe Date Pinning (v0.9 vs v1.0)', () => {
    const hist = resolveActiveRecipeForContext(p1.id, '2026-06-15');
    const curr = resolveActiveRecipeForContext(p1.id, '2026-12-10');
    if (hist.versionCode !== 'v0.9') throw new Error(`Expected v0.9 on 2026-06-15, got ${hist.versionCode}`);
    if (curr.versionCode !== 'v1.0') throw new Error(`Expected v1.0 on 2026-12-10, got ${curr.versionCode}`);
    return `Historical 2026-06-15 -> ${hist.versionCode}; Current 2026-12-10 -> ${curr.versionCode}`;
  });

  // RCP-07 & RCP-08: POS consumption & idempotent duplicate prevention across POS + KDS
  runCase('RCP-07', 'POS Consumption Deducts Applicable Recipe Version', () => {
    const ordRes = db
      .prepare(
        `INSERT INTO sales_orders (order_number, idempotency_key, outlet_id, cashier_name, channel_code, order_status, payment_status, subtotal_idr, net_sales_idr, total_idr, paid_idr)
         VALUES ('SO-RCP-TEST-01', 'idem-rcp-test-01', ?, 'Test Cashier', 'DINE_IN', 'COMPLETED', 'PAID', 49000, 49000, 53900, 53900)`
      )
      .run(outlet1.id);
    const oid = Number(ordRes.lastInsertRowid);
    db.prepare(
      `INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, line_gross_idr, line_net_idr)
       VALUES (?, ?, 'SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 2, 49000, 98000, 98000)`
    ).run(oid, p1.id);

    const stockBefore = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ing1.id) as { current_stock: number }).current_stock;
    const ded = deductBomForOrderIdempotent({ orderId: oid, sourceType: 'POS', actorName: 'POS System', actorRole: 'CASHIER' });
    const stockAfter = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ing1.id) as { current_stock: number }).current_stock;
    if (ded.deductedLines === 0 || stockAfter >= stockBefore) throw new Error('Stock was not deducted on POS consumption');
    return `Deducted ${ded.deductedLines} BOM lines; ING-01 stock ${stockBefore.toFixed(2)} -> ${stockAfter.toFixed(2)}`;
  });

  runCase('RCP-08', 'Duplicate Stock Deduction Strictly Prevented (POS Retry + KDS Guard)', () => {
    const ordRes = db
      .prepare(
        `INSERT INTO sales_orders (order_number, idempotency_key, outlet_id, cashier_name, channel_code, order_status, payment_status, subtotal_idr, net_sales_idr, total_idr, paid_idr)
         VALUES ('SO-RCP-TEST-02', 'idem-rcp-test-02', ?, 'Test Cashier', 'DINE_IN', 'COMPLETED', 'PAID', 49000, 49000, 53900, 53900)`
      )
      .run(outlet1.id);
    const oid = Number(ordRes.lastInsertRowid);
    db.prepare(
      `INSERT INTO sales_order_items (order_id, product_id, sku, product_name, qty, base_unit_price_idr, line_gross_idr, line_net_idr)
       VALUES (?, ?, 'SKU-01', 'Flame-Grilled Chicken Sambal Bowl', 1, 49000, 49000, 49000)`
    ).run(oid, p1.id);

    const first = deductBomForOrderIdempotent({ orderId: oid, sourceType: 'POS', actorName: 'POS', actorRole: 'CASHIER' });
    const stockAfterFirst = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ing1.id) as { current_stock: number }).current_stock;
    const kdsRetry = deductBomForOrderIdempotent({ orderId: oid, sourceType: 'KDS', actorName: 'KDS Station', actorRole: 'OPERATIONAL_STAFF' });
    const stockAfterSecond = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ing1.id) as { current_stock: number }).current_stock;

    if (!kdsRetry.duplicatePrevented || kdsRetry.deductedLines !== 0 || Math.abs(stockAfterSecond - stockAfterFirst) > 0.0001) {
      throw new Error('Duplicate KDS/POS deduction occurred!');
    }
    return `1st POS deducted ${first.deductedLines} lines; 2nd KDS call blocked (${kdsRetry.skippedDuplicateLines} duplicate keys skipped, stock delta 0)`;
  });

  // RCP-09: Production yield measurable
  runCase('RCP-09', 'Production Yield % & Variance Calculation', () => {
    const y = getProductionYieldAnalysis(null);
    if (y.batches.length === 0) throw new Error('Expected seeded production batches');
    const b = y.batches[0] as { yield_pct: number; batch_code: string };
    return `Measured ${y.batches.length} batches; avg yield ${y.summary.avgYieldPct}% (latest ${b.batch_code}: ${b.yield_pct}%)`;
  });

  // RCP-10: Inventory & MRP reconciliation
  runCase('RCP-10', 'Inventory & MRP Reconciliation Integrity', () => {
    const h = getRecipeBomHealth();
    if (h.checks.inventoryBalanceSyncMismatch > 0 || h.checks.negativeStockIngredients > 0) {
      throw new Error(`Inventory mismatch=${h.checks.inventoryBalanceSyncMismatch}, negative=${h.checks.negativeStockIngredients}`);
    }
    const mrp = calculateIngredientMrp([{ product_id: p1.id, planned_qty: 100 }]);
    if (mrp.totalIngredients === 0) throw new Error('MRP explosion produced 0 ingredients');
    return `Inventory sync clean; 100x SKU-01 MRP exploded ${mrp.totalIngredients} ingredients cleanly`;
  });

  // RCP-11: Accounting / GL traceability
  runCase('RCP-11', 'Accounting GL Traceability (1201 Inventory / 5101 COGS)', () => {
    const vr = getRecipeCostVarianceReport(null);
    if (vr.glReconciliation.glInventory1201BalanceIdr <= 0 && vr.glReconciliation.glNetFoodCogsIdr <= 0) {
      throw new Error('No GL inventory/COGS postings found');
    }
    const unbalanced = (db.prepare(`SELECT COUNT(*) as c FROM journal_entries WHERE ABS(total_debit - total_credit) > 1 AND status = 'POSTED'`).get() as { c: number }).c;
    if (unbalanced > 0) throw new Error(`${unbalanced} unbalanced journal entries found`);
    return `GL Inventory 1201: IDR ${vr.glReconciliation.glInventory1201BalanceIdr.toLocaleString()}, GL COGS: IDR ${vr.glReconciliation.glNetFoodCogsIdr.toLocaleString()} (0 unbalanced JEs)`;
  });

  // RCP-12: RBAC enforcement
  runCase('RCP-12', 'RBAC Enforcement Blocks Unauthorized Approval', () => {
    const created = createRecipeDraftOrReview(
      {
        product_id: p1.id,
        version_code: 'v9.2-rbac',
        effective_from: '2027-02-01',
        submit_for_review: true,
        items: [{ ingredient_id: ing1.id, required_qty: 150, input_unit: 'g' }],
      },
      'Chef Arif',
      'OPERATIONAL_STAFF'
    );
    let blocked = false;
    try {
      transitionRecipeWorkflow(created.recipe.id, 'APPROVED', 'Self approve attempt', 'Cashier User', 'CASHIER');
    } catch (e) {
      if (e instanceof RecipeBomHttpError && e.status === 403) blocked = true;
    }
    if (!blocked) throw new Error('CASHIER role was able to approve recipe!');
    return 'CASHIER role strictly blocked (HTTP 403 FORBIDDEN_APPROVAL) from approving recipe';
  });

  const passedTests = results.filter((r) => r.status === 'PASS').length;
  return {
    runCode: `RCP-SUITE-${Date.now().toString(36).toUpperCase()}`,
    totalTests: results.length,
    passedTests,
    failedTests: results.length - passedTests,
    allPassed: passedTests === results.length,
    results,
  };
}
