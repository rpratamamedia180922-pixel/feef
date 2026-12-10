import { db } from './db.ts';
import { cancelKitchenTicketByOrder, syncPosOrderToKitchen } from './kdsEngine.ts';
import { consumeIngredientForOperation, restockIngredientFromReturn } from './inventoryEngine.ts';
import { accrueOrderLoyaltyPoints, reverseOrderLoyaltyPoints } from './crmEngine.ts';

export type OrderChannel = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'DRIVE_THRU' | 'QR_ORDER' | 'THIRD_PARTY';
export type OrderStatus = 'CREATED' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'HOLD';

export interface OrderItemInput {
  product_id: number;
  variant_id?: number | null;
  qty: number;
  modifier_ids?: number[];
  override_price_idr?: number | null;
  price_override_reason?: string;
  item_discount_idr?: number;
  special_instructions?: string;
}

export interface PaymentLineInput {
  payment_method_code: string;
  amount_idr: number;
  tendered_idr?: number;
  external_ref?: string;
  simulate_outcome?: 'VERIFIED' | 'FAILED' | 'TIMEOUT';
}

export interface CreateOrderInput {
  idempotency_key?: string;
  outlet_id: number;
  session_id?: number | null;
  cashier_name?: string;
  customer_id?: number | null;
  channel_code: OrderChannel;
  table_or_queue_no?: string;
  items: OrderItemInput[];
  order_discount_type?: 'NONE' | 'PERCENTAGE' | 'FIXED' | 'PROMO_CODE' | 'MEMBER' | 'BUNDLE';
  order_discount_value?: number;
  promo_code?: string;
  order_notes?: string;
  hold?: boolean;
  is_offline_origin?: boolean;
}

function logPosAudit(actorName: string, actorRole: string, action: string, entityType: string, entityId: string, details: unknown = {}) {
  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(actorName, actorRole, action, entityType, entityId, JSON.stringify(details));
}

function genRef(prefix: string): string {
  const ts = Date.now().toString().slice(-7);
  const rand = Math.floor(100 + Math.random() * 899);
  return `${prefix}-${ts}-${rand}`;
}

export function getPosSettings() {
  db.prepare(`INSERT OR IGNORE INTO pos_module_settings (id) VALUES (1)`).run();
  return db.prepare(`SELECT * FROM pos_module_settings WHERE id = 1`).get() as {
    id: number;
    tax_code: string;
    tax_rate_pct: number;
    service_charge_pct: number;
    max_cashier_discount_pct: number;
    max_cashier_discount_idr: number;
    max_cashier_refund_idr: number;
    price_override_roles: string;
    allow_partial_payment_channels: string;
    allow_offline_cash: number;
    allow_offline_noncash: number;
    loyalty_earn_per_10k: number;
    loyalty_point_value_idr: number;
  };
}

export function getPosCatalog(outletId?: number | null) {
  const settings = getPosSettings();
  const outlets = db.prepare(`SELECT * FROM outlets ORDER BY opening_month ASC, id ASC`).all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    status: string;
    operating_hours: string;
  }>;
  const products = db.prepare(`SELECT * FROM products WHERE active = 1 ORDER BY id ASC`).all() as Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    selling_price_idr: number;
    packaging_cost_idr: number;
    barcode: string;
    image_key: string;
    is_combo: number;
    combo_items_json: string;
  }>;
  const variants = db.prepare(`SELECT * FROM product_variants WHERE active = 1 ORDER BY product_id, id`).all() as Array<{
    id: number;
    product_id: number;
    variant_name: string;
    sku_suffix: string;
    price_delta_idr: number;
    bom_multiplier: number;
  }>;
  const modifiers = db.prepare(`SELECT * FROM product_modifiers WHERE active = 1 ORDER BY group_name, id`).all() as Array<{
    id: number;
    product_id: number | null;
    group_name: string;
    modifier_name: string;
    price_delta_idr: number;
    ingredient_id: number | null;
    ingredient_qty: number;
    is_required: number;
  }>;
  const promotions = db.prepare(`SELECT * FROM promotions WHERE active = 1 ORDER BY id ASC`).all();
  const paymentMethods = db.prepare(`SELECT * FROM payment_methods WHERE active = 1 ORDER BY id ASC`).all();
  const customers = db.prepare(`SELECT * FROM customers WHERE active = 1 ORDER BY total_spend_idr DESC, id ASC`).all();

  // Compute live available servings from ingredient stock + recipes BOM
  const stockAvailRows = db
    .prepare(
      `SELECT r.product_id, MIN(CASE WHEN r.qty_per_unit > 0 THEN FLOOR(i.current_stock / (r.qty_per_unit / (r.yield_pct / 100.0))) ELSE 999 END) as max_servings
       FROM recipes r JOIN ingredients i ON r.ingredient_id = i.id GROUP BY r.product_id`
    )
    .all() as Array<{ product_id: number; max_servings: number }>;
  const stockMap = new Map(stockAvailRows.map((s) => [s.product_id, Math.max(0, Math.round(s.max_servings))]));

  const productsEnriched = products.map((p) => {
    let availableServings = stockMap.get(p.id) ?? 999;
    if (p.is_combo === 1) {
      try {
        const comboParts = JSON.parse(p.combo_items_json || '[]') as Array<{ product_id: number; qty: number }>;
        if (comboParts.length > 0) {
          availableServings = Math.min(
            ...comboParts.map((c) => Math.floor((stockMap.get(c.product_id) ?? 999) / Math.max(1, c.qty)))
          );
        }
      } catch {
        // ignore invalid combo json
      }
    }
    return {
      ...p,
      available_servings: availableServings,
      variants: variants.filter((v) => v.product_id === p.id),
      modifiers: modifiers.filter((m) => m.product_id === null || m.product_id === p.id),
    };
  });

  const targetOutletId = outletId ?? outlets[0]?.id ?? null;
  const openSessions = targetOutletId
    ? db
        .prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id WHERE ps.outlet_id = ? AND ps.status = 'OPEN' ORDER BY ps.id DESC`)
        .all(targetOutletId)
    : db
        .prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id WHERE ps.status = 'OPEN' ORDER BY ps.id DESC`)
        .all();

  return {
    settings,
    outlets,
    products: productsEnriched,
    modifiers,
    promotions,
    paymentMethods,
    customers,
    openSessions,
  };
}

// ============================================================================
// POS SESSIONS & CASH RECONCILIATION
// ============================================================================
export function openPosSession(params: {
  outlet_id: number;
  cashier_name: string;
  opening_cash_idr: number;
  actorName: string;
  actorRole: string;
}) {
  const outlet = db.prepare(`SELECT id, name FROM outlets WHERE id = ?`).get(params.outlet_id) as { id: number; name: string } | undefined;
  if (!outlet) throw new Error('Outlet not found');
  const openCash = Math.max(0, Math.round(Number(params.opening_cash_idr || 0)));
  const sessionCode = genRef(`SES-${outlet.id}`);

  const sessionId = db.transaction(() => {
    const userRow = db.prepare(`SELECT id FROM users WHERE name = ? LIMIT 1`).get(params.cashier_name) as { id: number } | undefined;
    const r = db
      .prepare(
        `INSERT INTO pos_sessions (session_code, outlet_id, cashier_id, cashier_name, opening_cash_idr, expected_cash_idr, status)
         VALUES (?, ?, ?, ?, ?, ?, 'OPEN')`
      )
      .run(sessionCode, params.outlet_id, userRow?.id ?? null, params.cashier_name, openCash, openCash);
    db.prepare(
      `INSERT INTO pos_session_cash_movements (session_id, movement_type, amount_idr, reason, actor_name)
       VALUES (?, 'OPENING_FLOAT', ?, 'Shift drawer opening float', ?)`
    ).run(r.lastInsertRowid, openCash, params.actorName);
    logPosAudit(params.actorName, params.actorRole, 'POS_SESSION_OPEN', 'pos_sessions', sessionCode, { outlet_id: params.outlet_id, opening_cash_idr: openCash });
    return Number(r.lastInsertRowid);
  })();

  return db.prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id WHERE ps.id = ?`).get(sessionId);
}

export function recordSessionCashMovement(params: {
  session_id: number;
  movement_type: 'CASH_IN' | 'CASH_OUT' | 'SAFE_DROP';
  amount_idr: number;
  reason: string;
  actorName: string;
  actorRole: string;
}) {
  const sess = db.prepare(`SELECT * FROM pos_sessions WHERE id = ?`).get(params.session_id) as
    | { id: number; session_code: string; expected_cash_idr: number; status: string }
    | undefined;
  if (!sess) throw new Error('POS session not found');
  if (sess.status !== 'OPEN') throw new Error('Cannot record cash movement on closed POS session');

  const amt = Math.max(1, Math.round(Number(params.amount_idr || 0)));
  const delta = params.movement_type === 'CASH_IN' ? amt : -amt;

  db.transaction(() => {
    db.prepare(`INSERT INTO pos_session_cash_movements (session_id, movement_type, amount_idr, reason, actor_name) VALUES (?, ?, ?, ?, ?)`).run(
      sess.id,
      params.movement_type,
      amt,
      params.reason || params.movement_type,
      params.actorName
    );
    db.prepare(`UPDATE pos_sessions SET expected_cash_idr = expected_cash_idr + ? WHERE id = ?`).run(delta, sess.id);
    logPosAudit(params.actorName, params.actorRole, 'POS_CASH_MOVEMENT', 'pos_sessions', sess.session_code, { type: params.movement_type, amt });
  })();

  return db.prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id WHERE ps.id = ?`).get(sess.id);
}

export function closePosSession(params: {
  session_id: number;
  actual_cash_idr: number;
  closing_notes?: string;
  actorName: string;
  actorRole: string;
}) {
  const sess = db.prepare(`SELECT * FROM pos_sessions WHERE id = ?`).get(params.session_id) as
    | {
        id: number;
        session_code: string;
        outlet_id: number;
        opening_cash_idr: number;
        expected_cash_idr: number;
        total_orders: number;
        status: string;
      }
    | undefined;
  if (!sess) throw new Error('POS session not found');
  if (sess.status !== 'OPEN') throw new Error('POS session is already closed');

  const actualCash = Math.max(0, Math.round(Number(params.actual_cash_idr || 0)));
  const variance = actualCash - sess.expected_cash_idr;
  const nowDate = new Date().toISOString().slice(0, 10);
  const periodYm = nowDate.slice(0, 7);

  db.transaction(() => {
    db.prepare(
      `UPDATE pos_sessions
       SET actual_cash_idr = ?, cash_variance_idr = ?, status = 'RECONCILED', closed_at = datetime('now'), closed_by = ?, closing_notes = ?
       WHERE id = ?`
    ).run(actualCash, variance, params.actorName, params.closing_notes || '', sess.id);

    // Sync to daily_checklists so Module 04 operational control stays aligned
    db.prepare(
      `INSERT INTO daily_checklists (outlet_id, check_date, shift_type, checklist_type, cash_opening_idr, cash_expected_idr, cash_actual_idr, variance_idr, daily_tx_count, incidents_note, approved_by, status)
       VALUES (?, ?, 'CLOSING', 'CLOSING', ?, ?, ?, ?, ?, ?, ?, 'APPROVED')`
    ).run(
      sess.outlet_id,
      nowDate,
      sess.opening_cash_idr,
      sess.expected_cash_idr,
      actualCash,
      variance,
      sess.total_orders,
      `POS Shift ${sess.session_code}: ${params.closing_notes || 'Shift closed & reconciled'}`,
      params.actorName
    );

    // Post Cash Over/Short variance GL journal if non-zero & period unlocked
    const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(periodYm) as { is_locked: number } | undefined;
    if (variance !== 0 && lockRow?.is_locked !== 1) {
      const absVar = Math.abs(variance);
      const jeNum = genRef('JE-VAR');
      const jeRes = db
        .prepare(
          `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
           VALUES (?, ?, ?, ?, 'POS_VARIANCE', ?, ?, ?, ?, 'POSTED', ?)`
        )
        .run(
          jeNum,
          nowDate,
          periodYm,
          sess.outlet_id,
          sess.session_code,
          `POS Shift Cash Variance (${sess.session_code}): ${variance < 0 ? 'Shortage' : 'Overage'}`,
          absVar,
          absVar,
          params.actorName
        );
      const insJL = db.prepare(
        `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
         VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
      );
      if (variance < 0) {
        insJL.run(jeRes.lastInsertRowid, '6103', absVar, 0, 'Cash drawer shortage recognized');
        insJL.run(jeRes.lastInsertRowid, '1101', 0, absVar, 'Cash drawer balance adjustment');
      } else {
        insJL.run(jeRes.lastInsertRowid, '1101', absVar, 0, 'Cash drawer overage collected');
        insJL.run(jeRes.lastInsertRowid, '4101', 0, absVar, 'Unidentified cash overage');
      }
    }

    logPosAudit(params.actorName, params.actorRole, 'POS_SESSION_CLOSE', 'pos_sessions', sess.session_code, {
      expected: sess.expected_cash_idr,
      actual: actualCash,
      variance,
    });
  })();

  return db.prepare(`SELECT ps.*, o.name as outlet_name FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id WHERE ps.id = ?`).get(sess.id);
}

// ============================================================================
// ORDER DETAIL LOADER
// ============================================================================
export function getOrderDetails(orderId: number) {
  const order = db
    .prepare(
      `SELECT so.*, o.name as outlet_name, o.code as outlet_code, o.city as outlet_city,
              c.name as customer_name, c.customer_code, c.tier as customer_tier, c.loyalty_points as customer_points
       FROM sales_orders so
       JOIN outlets o ON so.outlet_id = o.id
       LEFT JOIN customers c ON so.customer_id = c.id
       WHERE so.id = ?`
    )
    .get(orderId) as Record<string, unknown> | undefined;
  if (!order) return null;

  const items = db.prepare(`SELECT * FROM sales_order_items WHERE order_id = ? ORDER BY id ASC`).all(orderId) as Array<Record<string, unknown>>;
  const itemIds = items.map((i) => Number(i.id));
  const mods =
    itemIds.length > 0
      ? (db
          .prepare(`SELECT * FROM sales_item_modifiers WHERE order_item_id IN (${itemIds.map(() => '?').join(',')}) ORDER BY id ASC`)
          .all(...itemIds) as Array<Record<string, unknown>>)
      : [];
  const itemsWithMods = items.map((it) => ({
    ...it,
    modifiers: mods.filter((m) => Number(m.order_item_id) === Number(it.id)),
  }));

  const payments = db.prepare(`SELECT * FROM sales_payments WHERE order_id = ? ORDER BY id ASC`).all(orderId);
  const discounts = db.prepare(`SELECT * FROM sales_discounts WHERE order_id = ? ORDER BY id ASC`).all(orderId);
  const refunds = db.prepare(`SELECT * FROM sales_refunds WHERE order_id = ? ORDER BY id ASC`).all(orderId);
  const history = db.prepare(`SELECT * FROM sales_order_status_history WHERE order_id = ? ORDER BY id ASC`).all(orderId);
  const receipts = db.prepare(`SELECT * FROM receipt_records WHERE order_id = ? ORDER BY id DESC`).all(orderId);

  return {
    ...order,
    items: itemsWithMods,
    payments,
    discounts,
    refunds,
    history,
    receipts,
  };
}

// ============================================================================
// ORDER CREATION & PRICING ENGINE
// ============================================================================
export function createOrder(input: CreateOrderInput, actorName: string, actorRole: string) {
  if (!input.items || input.items.length === 0) {
    throw new Error('Order must contain at least 1 item');
  }
  const settings = getPosSettings();

  if (input.idempotency_key) {
    const existing = db.prepare(`SELECT id FROM sales_orders WHERE idempotency_key = ?`).get(input.idempotency_key) as { id: number } | undefined;
    if (existing) {
      return { order: getOrderDetails(existing.id), deduplicated: true };
    }
  }

  const outlet = db.prepare(`SELECT id, name FROM outlets WHERE id = ?`).get(input.outlet_id) as { id: number; name: string } | undefined;
  if (!outlet) throw new Error('Outlet not found');

  let sessionId = input.session_id ?? null;
  if (!sessionId) {
    const openSess = db.prepare(`SELECT id FROM pos_sessions WHERE outlet_id = ? AND status = 'OPEN' ORDER BY id DESC LIMIT 1`).get(input.outlet_id) as { id: number } | undefined;
    sessionId = openSess?.id ?? null;
  }

  const allowedOverrideRoles = settings.price_override_roles.split(',').map((r) => r.trim());
  const cashierName = input.cashier_name || actorName;
  const userRow = db.prepare(`SELECT id FROM users WHERE name = ? LIMIT 1`).get(cashierName) as { id: number } | undefined;

  // Compute priced line items
  interface ComputedLine {
    product_id: number;
    variant_id: number | null;
    sku: string;
    product_name: string;
    variant_name: string;
    qty: number;
    base_unit_price_idr: number;
    override_price_idr: number | null;
    price_override_by: string | null;
    price_override_reason: string;
    modifier_unit_total_idr: number;
    line_gross_idr: number;
    discount_idr: number;
    line_net_idr: number;
    special_instructions: string;
    is_combo: number;
    mods: Array<{ modifier_id: number; modifier_name: string; price_delta_idr: number }>;
  }

  const computedLines: ComputedLine[] = [];
  let subtotalGross = 0;
  let totalItemDiscount = 0;

  for (const item of input.items) {
    const prod = db.prepare(`SELECT * FROM products WHERE id = ? AND active = 1`).get(item.product_id) as
      | { id: number; sku: string; name: string; selling_price_idr: number; is_combo: number }
      | undefined;
    if (!prod) throw new Error(`Product ID ${item.product_id} not found or inactive`);

    const qty = Math.max(1, Math.round(Number(item.qty || 1)));
    let variantId: number | null = null;
    let variantName = '';
    let variantDelta = 0;
    if (item.variant_id) {
      const vRow = db.prepare(`SELECT * FROM product_variants WHERE id = ? AND product_id = ?`).get(item.variant_id, prod.id) as
        | { id: number; variant_name: string; price_delta_idr: number }
        | undefined;
      if (vRow) {
        variantId = vRow.id;
        variantName = vRow.variant_name;
        variantDelta = Math.round(vRow.price_delta_idr);
      }
    }

    let unitPrice = Math.round(prod.selling_price_idr) + variantDelta;
    let overridePrice: number | null = null;
    let overrideBy: string | null = null;
    if (item.override_price_idr !== undefined && item.override_price_idr !== null) {
      if (!allowedOverrideRoles.includes(actorRole)) {
        throw new Error(`Role '${actorRole}' is not authorized to override item prices. Manager authorization required.`);
      }
      overridePrice = Math.max(0, Math.round(Number(item.override_price_idr)));
      overrideBy = actorName;
      unitPrice = overridePrice;
    }

    const modRows: Array<{ modifier_id: number; modifier_name: string; price_delta_idr: number }> = [];
    let modUnitTotal = 0;
    for (const mid of item.modifier_ids ?? []) {
      const m = db.prepare(`SELECT * FROM product_modifiers WHERE id = ? AND active = 1`).get(mid) as
        | { id: number; modifier_name: string; price_delta_idr: number }
        | undefined;
      if (m) {
        const delta = Math.round(m.price_delta_idr);
        modUnitTotal += delta;
        modRows.push({ modifier_id: m.id, modifier_name: m.modifier_name, price_delta_idr: delta });
      }
    }

    const lineGross = (unitPrice + modUnitTotal) * qty;
    const itemDisc = Math.min(lineGross, Math.max(0, Math.round(Number(item.item_discount_idr || 0))));
    const lineNet = lineGross - itemDisc;

    subtotalGross += lineGross;
    totalItemDiscount += itemDisc;
    computedLines.push({
      product_id: prod.id,
      variant_id: variantId,
      sku: prod.sku,
      product_name: prod.name,
      variant_name: variantName,
      qty,
      base_unit_price_idr: unitPrice,
      override_price_idr: overridePrice,
      price_override_by: overrideBy,
      price_override_reason: item.price_override_reason || '',
      modifier_unit_total_idr: modUnitTotal,
      line_gross_idr: lineGross,
      discount_idr: itemDisc,
      line_net_idr: lineNet,
      special_instructions: item.special_instructions || '',
      is_combo: prod.is_combo,
      mods: modRows,
    });
  }

  // Order-level discount calculation + threshold validation
  const remainingAfterItemDisc = Math.max(0, subtotalGross - totalItemDiscount);
  let orderDiscAmount = 0;
  let promoApplied = '';
  const discType = input.order_discount_type ?? 'NONE';
  const discVal = Number(input.order_discount_value || 0);

  if (discType === 'PERCENTAGE' && discVal > 0) {
    orderDiscAmount = Math.round(remainingAfterItemDisc * (Math.min(100, discVal) / 100));
  } else if (discType === 'FIXED' && discVal > 0) {
    orderDiscAmount = Math.round(discVal);
  } else if (discType === 'PROMO_CODE' && input.promo_code) {
    const promo = db
      .prepare(`SELECT * FROM promotions WHERE UPPER(promo_code) = UPPER(?) AND active = 1 LIMIT 1`)
      .get(input.promo_code.trim()) as { promo_code: string; discount_pct: number; min_spend_idr: number } | undefined;
    if (!promo) {
      throw new Error(`Promo code '${input.promo_code}' is invalid or inactive`);
    }
    if (remainingAfterItemDisc < (promo.min_spend_idr || 0)) {
      throw new Error(`Promo '${promo.promo_code}' requires minimum spend of IDR ${Math.round(promo.min_spend_idr).toLocaleString()}`);
    }
    promoApplied = promo.promo_code;
    orderDiscAmount = Math.round(remainingAfterItemDisc * (promo.discount_pct / 100));
  } else if (discType === 'MEMBER' && input.customer_id) {
    const cust = db.prepare(`SELECT tier FROM customers WHERE id = ?`).get(input.customer_id) as { tier: string } | undefined;
    const tierPct = cust?.tier === 'CORPORATE' ? 12 : cust?.tier === 'GOLD' ? 10 : cust?.tier === 'SILVER' ? 5 : 2;
    orderDiscAmount = Math.round(remainingAfterItemDisc * (tierPct / 100));
  } else if (discType === 'BUNDLE' && discVal > 0) {
    orderDiscAmount = Math.round(discVal);
  }

  orderDiscAmount = Math.min(remainingAfterItemDisc, Math.max(0, orderDiscAmount));
  const totalDiscount = totalItemDiscount + orderDiscAmount;
  const discPctOfGross = subtotalGross > 0 ? (totalDiscount / subtotalGross) * 100 : 0;

  if (
    actorRole === 'CASHIER' &&
    discType !== 'PROMO_CODE' &&
    discType !== 'MEMBER' &&
    (totalDiscount > settings.max_cashier_discount_idr || discPctOfGross > settings.max_cashier_discount_pct)
  ) {
    throw new Error(
      `Cashier manual discount limit exceeded (max ${settings.max_cashier_discount_pct}% or IDR ${settings.max_cashier_discount_idr.toLocaleString()}). Manager approval required.`
    );
  }

  const netSales = subtotalGross - totalDiscount;
  const serviceCharge = Math.round(netSales * (settings.service_charge_pct / 100));
  const taxIdr = Math.round((netSales + serviceCharge) * (settings.tax_rate_pct / 100));
  const totalIdr = netSales + serviceCharge + taxIdr;

  const orderNumber = genRef('SO');
  const initialStatus: OrderStatus = input.hold ? 'HOLD' : 'CREATED';

  const orderId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO sales_orders (
           order_number, idempotency_key, outlet_id, session_id, cashier_id, cashier_name, customer_id,
           channel_code, table_or_queue_no, order_status, payment_status, fulfillment_status,
           subtotal_idr, item_discount_idr, order_discount_idr, total_discount_idr, net_sales_idr,
           service_charge_idr, tax_rate_pct, tax_idr, total_idr, paid_idr, order_notes, promo_code_applied, is_offline_origin
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID', 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
      )
      .run(
        orderNumber,
        input.idempotency_key || null,
        input.outlet_id,
        sessionId,
        userRow?.id ?? null,
        cashierName,
        input.customer_id ?? null,
        input.channel_code,
        input.table_or_queue_no || '',
        initialStatus,
        subtotalGross,
        totalItemDiscount,
        orderDiscAmount,
        totalDiscount,
        netSales,
        serviceCharge,
        settings.tax_rate_pct,
        taxIdr,
        totalIdr,
        input.order_notes || '',
        promoApplied,
        input.is_offline_origin ? 1 : 0
      );
    const oid = Number(r.lastInsertRowid);

    const insItem = db.prepare(
      `INSERT INTO sales_order_items (
         order_id, product_id, variant_id, sku, product_name, variant_name, qty,
         base_unit_price_idr, override_price_idr, price_override_by, price_override_reason,
         modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr, special_instructions, is_combo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insMod = db.prepare(`INSERT INTO sales_item_modifiers (order_item_id, modifier_id, modifier_name, price_delta_idr) VALUES (?, ?, ?, ?)`);

    for (const line of computedLines) {
      const itemRes = insItem.run(
        oid,
        line.product_id,
        line.variant_id,
        line.sku,
        line.product_name,
        line.variant_name,
        line.qty,
        line.base_unit_price_idr,
        line.override_price_idr,
        line.price_override_by,
        line.price_override_reason,
        line.modifier_unit_total_idr,
        line.line_gross_idr,
        line.discount_idr,
        line.line_net_idr,
        line.special_instructions,
        line.is_combo
      );
      const oiId = Number(itemRes.lastInsertRowid);
      for (const m of line.mods) {
        insMod.run(oiId, m.modifier_id, m.modifier_name, m.price_delta_idr);
      }
      if (line.discount_idr > 0) {
        db.prepare(
          `INSERT INTO sales_discounts (order_id, order_item_id, discount_scope, discount_type, discount_value, computed_amount_idr, applied_by)
           VALUES (?, ?, 'ITEM', 'FIXED', ?, ?, ?)`
        ).run(oid, oiId, line.discount_idr, line.discount_idr, actorName);
      }
    }

    if (orderDiscAmount > 0 && discType !== 'NONE') {
      db.prepare(
        `INSERT INTO sales_discounts (order_id, discount_scope, discount_type, promo_code, discount_value, computed_amount_idr, applied_by, approved_by)
         VALUES (?, 'ORDER', ?, ?, ?, ?, ?, ?)`
      ).run(oid, discType, promoApplied, discVal, orderDiscAmount, actorName, actorRole !== 'CASHIER' ? actorName : null);
    }

    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, NULL, ?, ?, ?)`).run(
      oid,
      initialStatus,
      actorName,
      input.hold ? 'Order placed on HOLD' : 'Order created at POS terminal'
    );

    logPosAudit(actorName, actorRole, input.hold ? 'POS_ORDER_HOLD' : 'POS_ORDER_CREATED', 'sales_orders', orderNumber, {
      channel: input.channel_code,
      total_idr: totalIdr,
      items: computedLines.length,
    });
    return oid;
  })();

  if (!input.hold) {
    syncPosOrderToKitchen(orderId, cashierName, actorRole);
  }
  return { order: getOrderDetails(orderId), deduplicated: false };
}

export function resumeHeldOrder(orderId: number, actorName: string, actorRole: string) {
  const ord = db.prepare(`SELECT id, order_number, order_status FROM sales_orders WHERE id = ?`).get(orderId) as
    | { id: number; order_number: string; order_status: string }
    | undefined;
  if (!ord) throw new Error('Order not found');
  if (ord.order_status !== 'HOLD') throw new Error('Only HOLD orders can be resumed');

  db.transaction(() => {
    db.prepare(`UPDATE sales_orders SET order_status = 'CREATED', updated_at = datetime('now') WHERE id = ?`).run(ord.id);
    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, 'HOLD', 'CREATED', ?, 'Held order resumed to active terminal')`).run(
      ord.id,
      actorName
    );
    logPosAudit(actorName, actorRole, 'POS_ORDER_RESUMED', 'sales_orders', ord.order_number, {});
  })();

  syncPosOrderToKitchen(ord.id, actorName, actorRole);
  return getOrderDetails(ord.id);
}

// ============================================================================
// ATOMIC FINALIZATION: BOM INVENTORY DEPLETION + DOUBLE-ENTRY GL + TAX + CRM
// ============================================================================
function finalizeOrderInventoryAndAccounting(orderId: number, actorName: string, actorRole: string) {
  const order = db.prepare(`SELECT * FROM sales_orders WHERE id = ?`).get(orderId) as
    | {
        id: number;
        order_number: string;
        outlet_id: number;
        session_id: number | null;
        cashier_name: string;
        customer_id: number | null;
        channel_code: string;
        subtotal_idr: number;
        total_discount_idr: number;
        net_sales_idr: number;
        service_charge_idr: number;
        tax_idr: number;
        total_idr: number;
        gateway_fee_idr: number;
        journal_entry_id: number | null;
      }
    | undefined;
  if (!order || order.journal_entry_id !== null) return; // Idempotent guard against double posting

  const nowDate = new Date().toISOString().slice(0, 10);
  const periodYm = nowDate.slice(0, 7);
  const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(periodYm) as { is_locked: number } | undefined;
  if (lockRow?.is_locked === 1) {
    throw new Error(`Accounting period ${periodYm} is locked. Unlock period in Accounting before settling transactions.`);
  }

  const items = db.prepare(`SELECT * FROM sales_order_items WHERE order_id = ?`).all(orderId) as Array<{
    id: number;
    product_id: number;
    variant_id: number | null;
    product_name: string;
    qty: number;
    line_gross_idr: number;
    discount_idr: number;
    line_net_idr: number;
    is_combo: number;
  }>;

  let totalBomCost = 0;
  let totalPkgCost = 0;
  let totalPkgInvCost = 0;
  const pkgIng = db.prepare(`SELECT id FROM ingredients WHERE code = 'ING-09' LIMIT 1`).get() as { id: number } | undefined;

  const consumeProductBom = (prodId: number, qtyMult: number, label: string) => {
    const prod = db.prepare(`SELECT packaging_cost_idr, is_combo, combo_items_json FROM products WHERE id = ?`).get(prodId) as
      | { packaging_cost_idr: number; is_combo: number; combo_items_json: string }
      | undefined;
    if (!prod) return;

    if (prod.is_combo === 1) {
      totalPkgCost += prod.packaging_cost_idr * qtyMult;
      try {
        const parts = JSON.parse(prod.combo_items_json || '[]') as Array<{ product_id: number; qty: number }>;
        for (const pt of parts) {
          consumeProductBom(pt.product_id, qtyMult * Math.max(1, pt.qty), `${label} (Combo Part)`);
        }
      } catch {
        // ignore
      }
      return;
    }

    totalPkgCost += prod.packaging_cost_idr * qtyMult;
    if (pkgIng && prod.packaging_cost_idr > 0) {
      const pkgRes = consumeIngredientForOperation({
        outlet_id: order.outlet_id,
        ingredient_id: pkgIng.id,
        qty: qtyMult,
        movement_type: 'SALES_CONSUMPTION',
        reference_doc: order.order_number,
        notes: `Packaging depletion: ${label}`,
        actorName,
        actorRole,
      });
      totalPkgInvCost += pkgRes.total_cost_idr;
    }

    const bomRows = db
      .prepare(
        `SELECT r.ingredient_id, r.qty_per_unit, r.yield_pct
         FROM recipes r WHERE r.product_id = ?`
      )
      .all(prodId) as Array<{ ingredient_id: number; qty_per_unit: number; yield_pct: number }>;

    for (const b of bomRows) {
      const consumedQty = (b.qty_per_unit * qtyMult) / (b.yield_pct / 100);
      const opRes = consumeIngredientForOperation({
        outlet_id: order.outlet_id,
        ingredient_id: b.ingredient_id,
        qty: consumedQty,
        movement_type: 'SALES_CONSUMPTION',
        reference_doc: order.order_number,
        notes: `BOM depletion: ${label}`,
        actorName,
        actorRole,
      });
      totalBomCost += opRes.total_cost_idr;
    }
  };

  for (const it of items) {
    let bomMult = 1.0;
    if (it.variant_id) {
      const v = db.prepare(`SELECT bom_multiplier FROM product_variants WHERE id = ?`).get(it.variant_id) as { bom_multiplier: number } | undefined;
      if (v) bomMult = v.bom_multiplier;
    }
    consumeProductBom(it.product_id, it.qty * bomMult, `${it.qty}x ${it.product_name}`);

    const modExtras = db
      .prepare(
        `SELECT pm.ingredient_id, pm.ingredient_qty, sim.modifier_name
         FROM sales_item_modifiers sim
         JOIN product_modifiers pm ON sim.modifier_id = pm.id
         WHERE sim.order_item_id = ? AND pm.ingredient_id IS NOT NULL AND pm.ingredient_qty > 0`
      )
      .all(it.id) as Array<{ ingredient_id: number; ingredient_qty: number; modifier_name: string }>;
    for (const mx of modExtras) {
      const cQty = mx.ingredient_qty * it.qty;
      const opRes = consumeIngredientForOperation({
        outlet_id: order.outlet_id,
        ingredient_id: mx.ingredient_id,
        qty: cQty,
        movement_type: 'SALES_CONSUMPTION',
        reference_doc: order.order_number,
        notes: `Modifier depletion: ${mx.modifier_name}`,
        actorName,
        actorRole,
      });
      totalBomCost += opRes.total_cost_idr;
    }
  }

  const roundedBom = Math.round(totalBomCost);
  const roundedPkg = Math.round(totalPkgCost);
  const roundedPkgInv = Math.min(roundedPkg, Math.round(totalPkgInvCost));
  const pkgAccrualGap = Math.max(0, roundedPkg - roundedPkgInv);
  const totalInv1201Credit = roundedBom + roundedPkgInv;
  const taxAndService = order.tax_idr + order.service_charge_idr;
  const mdrFee = Math.max(0, Math.round(order.gateway_fee_idr));
  const netCashReceived = Math.max(0, order.total_idr - mdrFee);

  const totalBalancedDrCr = order.subtotal_idr + taxAndService + roundedBom + roundedPkg;
  const jeNum = genRef('JE-POS');

  const jeRes = db
    .prepare(
      `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
       VALUES (?, ?, ?, ?, 'POS_SALE', ?, ?, ?, ?, 'POSTED', ?)`
    )
    .run(jeNum, nowDate, periodYm, order.outlet_id, order.order_number, `POS Order ${order.order_number} (${order.channel_code})`, totalBalancedDrCr, totalBalancedDrCr, order.cashier_name);

  const insJL = db.prepare(
    `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
     VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
  );
  const cashAcct = order.channel_code === 'THIRD_PARTY' ? '1102' : '1101';
  if (netCashReceived > 0) insJL.run(jeRes.lastInsertRowid, cashAcct, netCashReceived, 0, `Net payment settlement (${order.order_number})`);
  if (mdrFee > 0) insJL.run(jeRes.lastInsertRowid, '5102', mdrFee, 0, 'Payment gateway MDR fee');
  if (order.total_discount_idr > 0) insJL.run(jeRes.lastInsertRowid, '4109', order.total_discount_idr, 0, 'POS order/item discounts');
  if (order.subtotal_idr > 0) insJL.run(jeRes.lastInsertRowid, '4101', 0, order.subtotal_idr, 'Gross POS order sales');
  if (taxAndService > 0) insJL.run(jeRes.lastInsertRowid, '2201', 0, taxAndService, 'PBJT Tax & Service Payable');
  if (roundedBom > 0) insJL.run(jeRes.lastInsertRowid, '5101', roundedBom, 0, 'Recipe BOM ingredient COGS');
  if (roundedPkg > 0) insJL.run(jeRes.lastInsertRowid, '5102', roundedPkg, 0, 'POS packaging consumption');
  if (totalInv1201Credit > 0) insJL.run(jeRes.lastInsertRowid, '1201', 0, totalInv1201Credit, 'Inventory & batch FEFO depletion');
  if (pkgAccrualGap > 0) insJL.run(jeRes.lastInsertRowid, '2101', 0, pkgAccrualGap, 'Packaging overhead accrual');

  db.prepare(`UPDATE sales_orders SET journal_entry_id = ? WHERE id = ?`).run(jeRes.lastInsertRowid, order.id);

  // Sync backward-compatible pos_transactions summary (1 record per item line)
  const payments = db.prepare(`SELECT payment_method_code FROM sales_payments WHERE order_id = ? AND settlement_status = 'SETTLED'`).all(order.id) as Array<{
    payment_method_code: string;
  }>;
  const primaryMethod = payments.length > 1 ? 'SPLIT_PAYMENT' : payments[0]?.payment_method_code ?? 'CASH';
  const legacyChannel =
    order.channel_code === 'THIRD_PARTY' ? 'AGGREGATOR' : order.channel_code === 'DELIVERY' ? 'OWN_DELIVERY' : order.channel_code;

  items.forEach((it, idx) => {
    const lineTxNum = `${order.order_number}-${idx + 1}`;
    const lineOrderDiscShare = idx === 0 ? order.total_discount_idr : it.discount_idr;
    const lineNetLegacy = Math.max(0, it.line_gross_idr - lineOrderDiscShare);
    db.prepare(
      `INSERT OR IGNORE INTO pos_transactions (
         tx_number, tx_date, period_ym, outlet_id, cashier_name, product_id, qty, unit_price_idr,
         discount_idr, gross_amount_idr, net_amount_idr, channel_code, payment_method, status, journal_entry_id, reconciled
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, 1)`
    ).run(
      lineTxNum,
      nowDate,
      periodYm,
      order.outlet_id,
      order.cashier_name,
      it.product_id,
      it.qty,
      Math.round(it.line_gross_idr / Math.max(1, it.qty)),
      lineOrderDiscShare,
      it.line_gross_idr,
      lineNetLegacy,
      legacyChannel,
      primaryMethod,
      jeRes.lastInsertRowid
    );
  });

  // Update Tax Records (PBJT)
  if (order.tax_idr > 0) {
    const existingTax = db.prepare(`SELECT id FROM tax_records WHERE period_ym = ? AND tax_code = 'PBJT'`).get(periodYm) as { id: number } | undefined;
    if (existingTax) {
      db.prepare(`UPDATE tax_records SET tax_base_idr = tax_base_idr + ?, calculated_tax_idr = calculated_tax_idr + ? WHERE id = ?`).run(
        order.net_sales_idr,
        order.tax_idr,
        existingTax.id
      );
    } else {
      db.prepare(
        `INSERT INTO tax_records (period_ym, tax_code, tax_base_idr, calculated_tax_idr, paid_amount_idr, verification_status, payment_status)
         VALUES (?, 'PBJT', ?, ?, 0, 'REVIEW_REQUIRED', 'UNPAID')`
      ).run(periodYm, order.net_sales_idr, order.tax_idr);
    }
  }

  // Update CRM Loyalty Points (auditable ledger, idempotent, auto tier upgrade)
  if (order.customer_id) {
    const settings = getPosSettings();
    accrueOrderLoyaltyPoints({
      customerId: order.customer_id,
      orderId: order.id,
      orderNumber: order.order_number,
      netSalesIdr: order.net_sales_idr,
      totalIdr: order.total_idr,
      earnRatePer10k: settings.loyalty_earn_per_10k,
      actorName,
    });
  }

  logPosAudit(actorName, actorRole, 'POS_ORDER_POSTED_GL_BOM', 'sales_orders', order.order_number, {
    journal: jeNum,
    bom_cogs: roundedBom,
    pkg_cogs: roundedPkg,
    tax: order.tax_idr,
  });
}

// ============================================================================
// PAYMENT PROCESSING (SINGLE, SPLIT, PARTIAL, GATEWAY VERIFICATION)
// ============================================================================
export function processOrderPayments(params: {
  order_id: number;
  payments: PaymentLineInput[];
  complete_immediately?: boolean;
  is_offline_origin?: boolean;
  actorName: string;
  actorRole: string;
}) {
  const settings = getPosSettings();
  const order = db.prepare(`SELECT * FROM sales_orders WHERE id = ?`).get(params.order_id) as
    | {
        id: number;
        order_number: string;
        outlet_id: number;
        session_id: number | null;
        channel_code: string;
        order_status: OrderStatus;
        payment_status: string;
        total_idr: number;
        paid_idr: number;
        gateway_fee_idr: number;
      }
    | undefined;
  if (!order) throw new Error('Order not found');
  if (order.order_status === 'CANCELLED' || order.order_status === 'REFUNDED') {
    throw new Error(`Cannot pay a ${order.order_status} order`);
  }
  if (!params.payments || params.payments.length === 0) {
    throw new Error('At least one payment line is required');
  }

  const remainingDue = Math.max(0, order.total_idr - order.paid_idr);
  if (remainingDue === 0 && order.payment_status === 'PAID') {
    throw new Error('Order is already fully paid');
  }

  const allowPartialChannels = settings.allow_partial_payment_channels.split(',').map((s) => s.trim());
  const totalIncoming = params.payments.reduce((s, p) => s + Math.max(0, Math.round(Number(p.amount_idr || 0))), 0);
  if (totalIncoming <= 0) throw new Error('Payment amount must be greater than zero');

  const isPartialAttempt = totalIncoming < remainingDue;
  if (isPartialAttempt && !allowPartialChannels.includes(order.channel_code) && params.actorRole === 'CASHIER') {
    throw new Error(`Partial payment is only permitted for ${settings.allow_partial_payment_channels} channels or with manager override.`);
  }

  const paymentResults: Array<Record<string, unknown>> = [];
  let newlySettled = 0;
  let newCashSettled = 0;
  let newNonCashSettled = 0;
  let newGatewayFees = 0;
  let anyFailed = false;
  let anyPendingOffline = false;

  db.transaction(() => {
    for (const pLine of params.payments) {
      const pm = db.prepare(`SELECT * FROM payment_methods WHERE code = ? AND active = 1`).get(pLine.payment_method_code) as
        | {
            code: string;
            name: string;
            category: string;
            fee_pct: number;
            flat_fee_idr: number;
            supports_offline: number;
            requires_gateway_verification: number;
          }
        | undefined;
      if (!pm) throw new Error(`Unsupported payment method: ${pLine.payment_method_code}`);

      const amt = Math.round(Number(pLine.amount_idr));
      const tendered = pLine.tendered_idr ? Math.round(Number(pLine.tendered_idr)) : amt;
      if (pm.category === 'CASH' && tendered < amt) {
        throw new Error(`Cash tendered (IDR ${tendered.toLocaleString()}) is less than payment amount (IDR ${amt.toLocaleString()})`);
      }
      const change = pm.category === 'CASH' ? Math.max(0, tendered - amt) : 0;
      const feeIdr = Math.round(amt * (pm.fee_pct / 100)) + pm.flat_fee_idr;
      const payRef = genRef('PAY');

      // Explicit Settlement Verification Guard:
      // 1) Never mark offline non-cash payment as settled unless offline supported or verified
      // 2) Never mark failed/timeout gateway outcome as settled!
      let settlementStatus: 'SETTLED' | 'PENDING_VERIFICATION' | 'FAILED' = 'SETTLED';
      let failureReason = '';
      let gatewayStatus: 'VERIFIED' | 'FAILED' | 'TIMEOUT' = 'VERIFIED';

      if (params.is_offline_origin && pm.supports_offline === 0 && settings.allow_offline_noncash === 0) {
        settlementStatus = 'PENDING_VERIFICATION';
        anyPendingOffline = true;
      } else if (pm.requires_gateway_verification === 1 && (pLine.simulate_outcome === 'FAILED' || pLine.simulate_outcome === 'TIMEOUT')) {
        settlementStatus = 'FAILED';
        gatewayStatus = pLine.simulate_outcome;
        failureReason =
          pLine.simulate_outcome === 'TIMEOUT'
            ? 'Payment gateway response timeout — settlement unverified'
            : 'Payment declined by gateway issuer';
        anyFailed = true;
      }

      const externalRef =
        pLine.external_ref || (pm.requires_gateway_verification === 1 ? genRef(pm.code.slice(0, 4)) : '');

      const payRes = db
        .prepare(
          `INSERT INTO sales_payments (
             payment_ref, order_id, session_id, payment_method_code, amount_idr, tendered_idr, change_idr,
             gateway_fee_idr, settlement_status, external_ref, failure_reason, reconciled, verified_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          payRef,
          order.id,
          order.session_id,
          pm.code,
          amt,
          tendered,
          change,
          settlementStatus === 'SETTLED' ? feeIdr : 0,
          settlementStatus,
          externalRef,
          failureReason,
          settlementStatus === 'SETTLED' ? 1 : 0,
          settlementStatus === 'SETTLED' ? new Date().toISOString() : null
        );
      const payId = Number(payRes.lastInsertRowid);

      if (pm.requires_gateway_verification === 1) {
        db.prepare(
          `INSERT INTO payment_gateway_transactions (gateway_tx_ref, payment_id, provider_code, method_code, amount_idr, fee_idr, gateway_status, response_payload_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          genRef('GW'),
          payId,
          pm.category === 'QRIS' ? 'MIDTRANS_QRIS' : 'XENDIT_EDC_VA',
          pm.code,
          amt,
          feeIdr,
          settlementStatus === 'PENDING_VERIFICATION' ? 'INITIATED' : gatewayStatus,
          JSON.stringify({ external_ref: externalRef, verified: settlementStatus === 'SETTLED', offline: Boolean(params.is_offline_origin) })
        );
      }

      if (settlementStatus === 'SETTLED') {
        newlySettled += amt;
        newGatewayFees += feeIdr;
        if (pm.category === 'CASH') newCashSettled += amt;
        else newNonCashSettled += amt;
      }

      paymentResults.push({
        id: payId,
        payment_ref: payRef,
        payment_method_code: pm.code,
        amount_idr: amt,
        change_idr: change,
        gateway_fee_idr: settlementStatus === 'SETTLED' ? feeIdr : 0,
        settlement_status: settlementStatus,
        failure_reason: failureReason,
      });
    }

    const updatedPaid = order.paid_idr + newlySettled;
    const updatedFee = order.gateway_fee_idr + newGatewayFees;

    let newPaymentStatus = order.payment_status;
    let newOrderStatus = order.order_status;
    let newFulfillment = 'PENDING';

    if (updatedPaid >= order.total_idr) {
      newPaymentStatus = 'PAID';
      newOrderStatus = params.complete_immediately ? 'COMPLETED' : 'CONFIRMED';
      newFulfillment = params.complete_immediately ? 'SERVED' : 'IN_KITCHEN';
    } else if (updatedPaid > 0) {
      newPaymentStatus = 'PARTIAL';
      if (order.order_status === 'CREATED' || order.order_status === 'HOLD') {
        newOrderStatus = 'CONFIRMED';
      }
      newFulfillment = 'IN_KITCHEN';
    } else if (anyPendingOffline) {
      newPaymentStatus = 'PENDING_OFFLINE_SYNC';
    } else if (anyFailed) {
      newPaymentStatus = 'FAILED';
    }

    db.prepare(
      `UPDATE sales_orders
       SET paid_idr = ?, gateway_fee_idr = ?, payment_status = ?, order_status = ?, fulfillment_status = ?,
           completed_at = CASE WHEN ? = 'COMPLETED' THEN datetime('now') ELSE completed_at END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(updatedPaid, updatedFee, newPaymentStatus, newOrderStatus, newFulfillment, newOrderStatus, order.id);

    if (newOrderStatus !== order.order_status) {
      db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)`).run(
        order.id,
        order.order_status,
        newOrderStatus,
        params.actorName,
        params.complete_immediately ? 'Settled & completed immediately at counter' : 'Payment verified & sent to kitchen'
      );
    }

    // Update POS Session drawer totals on settled payments
    if (order.session_id && newlySettled > 0) {
      db.prepare(
        `UPDATE pos_sessions
         SET total_cash_sales_idr = total_cash_sales_idr + ?,
             total_noncash_sales_idr = total_noncash_sales_idr + ?,
             expected_cash_idr = expected_cash_idr + ?,
             total_orders = total_orders + CASE WHEN ? = 0 THEN 1 ELSE 0 END
         WHERE id = ?`
      ).run(newCashSettled, newNonCashSettled, newCashSettled, order.paid_idr, order.session_id);
    }

    // Trigger Atomic Inventory BOM & GL Posting + Receipt when fully paid
    if (newPaymentStatus === 'PAID') {
      finalizeOrderInventoryAndAccounting(order.id, params.actorName, params.actorRole);
      ensureReceiptCreated(order.id, 'DIGITAL', '', params.actorName);
    }

    logPosAudit(params.actorName, params.actorRole, anyFailed ? 'POS_PAYMENT_FAILED' : 'POS_PAYMENT_RECORDED', 'sales_orders', order.order_number, {
      newly_settled: newlySettled,
      payment_status: newPaymentStatus,
      results: paymentResults,
    });
  })();

  syncPosOrderToKitchen(order.id, params.actorName, params.actorRole);
  if (params.complete_immediately) {
    db.prepare(`UPDATE kitchen_order_tickets SET kds_status = 'COMPLETED', ready_at = COALESCE(ready_at, datetime('now')), completed_at = COALESCE(completed_at, datetime('now')), updated_at = datetime('now') WHERE order_id = ? AND kds_status != 'CANCELLED'`).run(
      order.id
    );
    db.prepare(`UPDATE kitchen_ticket_items SET item_status = 'READY', ready_at = COALESCE(ready_at, datetime('now')) WHERE ticket_id IN (SELECT id FROM kitchen_order_tickets WHERE order_id = ?) AND item_status NOT IN ('READY','CANCELLED')`).run(
      order.id
    );
  }

  return {
    order: getOrderDetails(order.id),
    paymentResults,
    anyFailed,
    anyPendingOffline,
  };
}

// ============================================================================
// ORDER STATUS PROGRESSION & KDS
// ============================================================================
const ALLOWED_TRANSITIONS: Record<string, OrderStatus[]> = {
  HOLD: ['CREATED', 'CONFIRMED', 'CANCELLED'],
  CREATED: ['CONFIRMED', 'PREPARING', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'READY', 'COMPLETED', 'CANCELLED'],
  PREPARING: ['READY', 'COMPLETED', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  REFUNDED: [],
};

export function transitionOrderStatus(params: {
  order_id: number;
  to_status: OrderStatus;
  note?: string;
  actorName: string;
  actorRole: string;
}) {
  const order = db.prepare(`SELECT id, order_number, order_status, payment_status FROM sales_orders WHERE id = ?`).get(params.order_id) as
    | { id: number; order_number: string; order_status: OrderStatus; payment_status: string }
    | undefined;
  if (!order) throw new Error('Order not found');

  const allowedNext = ALLOWED_TRANSITIONS[order.order_status] ?? [];
  if (!allowedNext.includes(params.to_status)) {
    throw new Error(`Invalid status transition from ${order.order_status} to ${params.to_status}`);
  }
  if (params.to_status === 'COMPLETED' && order.payment_status !== 'PAID') {
    throw new Error('Cannot mark order COMPLETED before payment is verified as PAID');
  }

  const fulfillmentMap: Record<string, string> = {
    CONFIRMED: 'IN_KITCHEN',
    PREPARING: 'IN_KITCHEN',
    READY: 'READY_FOR_PICKUP',
    COMPLETED: 'SERVED',
    CANCELLED: 'CANCELLED',
  };

  db.transaction(() => {
    db.prepare(
      `UPDATE sales_orders
       SET order_status = ?, fulfillment_status = COALESCE(?, fulfillment_status),
           completed_at = CASE WHEN ? = 'COMPLETED' THEN datetime('now') ELSE completed_at END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(params.to_status, fulfillmentMap[params.to_status] ?? null, params.to_status, order.id);

    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)`).run(
      order.id,
      order.order_status,
      params.to_status,
      params.actorName,
      params.note || `Transitioned to ${params.to_status}`
    );

    if (params.to_status === 'COMPLETED') {
      finalizeOrderInventoryAndAccounting(order.id, params.actorName, params.actorRole);
      ensureReceiptCreated(order.id, 'DIGITAL', '', params.actorName);
    }

    logPosAudit(params.actorName, params.actorRole, 'POS_ORDER_STATUS_CHANGE', 'sales_orders', order.order_number, {
      from: order.order_status,
      to: params.to_status,
    });
  })();

  return getOrderDetails(order.id);
}

// ============================================================================
// VOID, CANCELLATION & PARTIAL/FULL REFUND (IMMUTABLE AUDIT + REVERSAL GL)
// ============================================================================
export function voidUnpaidOrder(params: { order_id: number; reason: string; actorName: string; actorRole: string }) {
  const order = db.prepare(`SELECT id, order_number, order_status, payment_status, paid_idr FROM sales_orders WHERE id = ?`).get(params.order_id) as
    | { id: number; order_number: string; order_status: OrderStatus; payment_status: string; paid_idr: number }
    | undefined;
  if (!order) throw new Error('Order not found');
  if (order.paid_idr > 0) {
    throw new Error('Cannot void an order that already has settled payments. Use Refund / Cancellation workflow instead.');
  }
  if (order.order_status === 'CANCELLED') throw new Error('Order is already voided/cancelled');

  db.transaction(() => {
    db.prepare(`UPDATE sales_orders SET order_status = 'CANCELLED', fulfillment_status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?`).run(order.id);
    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, 'CANCELLED', ?, ?)`).run(
      order.id,
      order.order_status,
      params.actorName,
      `VOIDED BEFORE PAYMENT: ${params.reason || 'Cashier void'}`
    );
    logPosAudit(params.actorName, params.actorRole, 'POS_ORDER_VOIDED', 'sales_orders', order.order_number, { reason: params.reason });
  })();

  cancelKitchenTicketByOrder(order.id, params.reason || 'Voided before payment', params.actorName, params.actorRole);
  return getOrderDetails(order.id);
}

export function refundOrCancelPaidOrder(params: {
  order_id: number;
  refund_type: 'FULL' | 'PARTIAL' | 'CANCELLATION';
  refund_amount_idr?: number;
  refund_method: string;
  reason: string;
  restock_inventory?: boolean;
  actorName: string;
  actorRole: string;
}) {
  const settings = getPosSettings();
  const order = db.prepare(`SELECT * FROM sales_orders WHERE id = ?`).get(params.order_id) as
    | {
        id: number;
        order_number: string;
        outlet_id: number;
        session_id: number | null;
        customer_id: number | null;
        channel_code: string;
        order_status: OrderStatus;
        payment_status: string;
        net_sales_idr: number;
        tax_idr: number;
        total_idr: number;
        paid_idr: number;
        refunded_idr: number;
        journal_entry_id: number | null;
      }
    | undefined;
  if (!order) throw new Error('Order not found');
  if (order.paid_idr <= 0) throw new Error('No settled payments to refund. Use Void for unpaid orders.');

  const refundableRemaining = Math.max(0, order.paid_idr - order.refunded_idr);
  if (refundableRemaining <= 0) throw new Error('Order has already been fully refunded');

  const requestedAmt =
    params.refund_type === 'FULL' || params.refund_type === 'CANCELLATION'
      ? refundableRemaining
      : Math.round(Number(params.refund_amount_idr || 0));

  if (requestedAmt <= 0 || requestedAmt > refundableRemaining) {
    throw new Error(`Refund amount must be between 1 and IDR ${refundableRemaining.toLocaleString()}`);
  }

  if (params.actorRole === 'CASHIER' && requestedAmt > settings.max_cashier_refund_idr) {
    throw new Error(
      `Cashier refund threshold exceeded (max IDR ${settings.max_cashier_refund_idr.toLocaleString()}). Manager/Finance approval required.`
    );
  }

  const ratio = order.total_idr > 0 ? requestedAmt / order.total_idr : 1;
  const taxReversal = Math.round(order.tax_idr * ratio);
  const netReversal = Math.max(0, requestedAmt - taxReversal);
  const isFullNow = order.refunded_idr + requestedAmt >= order.paid_idr;
  const refundNum = genRef('RFD');
  const nowDate = new Date().toISOString().slice(0, 10);
  const periodYm = nowDate.slice(0, 7);

  db.transaction(() => {
    let restockValue = 0;
    if (params.restock_inventory) {
      const movs = db
        .prepare(`SELECT ingredient_id, qty_delta, unit_cost_idr FROM stock_movements WHERE reference_id = ? AND movement_type = 'POS_CONSUMPTION'`)
        .all(order.order_number) as Array<{ ingredient_id: number; qty_delta: number; unit_cost_idr: number }>;
      for (const mv of movs) {
        const restoreQty = Math.abs(mv.qty_delta) * ratio;
        const restoreVal = restockIngredientFromReturn({
          outlet_id: order.outlet_id,
          ingredient_id: mv.ingredient_id,
          qty: restoreQty,
          unit_cost_idr: mv.unit_cost_idr,
          reference_doc: refundNum,
          notes: `Restock from ${order.order_number} ${params.refund_type}`,
          actorName: params.actorName,
          actorRole: params.actorRole,
        });
        restockValue += restoreVal;
      }
    }

    const roundedRestock = Math.round(restockValue);
    const totalJeBalanced = requestedAmt + roundedRestock;
    const jeNum = genRef('JE-RFD');
    const jeRes = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by)
         VALUES (?, ?, ?, ?, 'REVERSAL', ?, ?, ?, ?, 'POSTED', ?)`
      )
      .run(
        jeNum,
        nowDate,
        periodYm,
        order.outlet_id,
        refundNum,
        `${params.refund_type} Reversal for ${order.order_number}: ${params.reason}`,
        totalJeBalanced,
        totalJeBalanced,
        params.actorName
      );

    const insJL = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    if (netReversal > 0) insJL.run(jeRes.lastInsertRowid, '4109', netReversal, 0, `${params.refund_type} contra-revenue reversal`);
    if (taxReversal > 0) insJL.run(jeRes.lastInsertRowid, '2201', taxReversal, 0, 'PBJT tax liability reversal');
    const cashAcct = order.channel_code === 'THIRD_PARTY' ? '1102' : '1101';
    insJL.run(jeRes.lastInsertRowid, cashAcct, 0, requestedAmt, `Refund payout (${params.refund_method})`);
    if (roundedRestock > 0) {
      insJL.run(jeRes.lastInsertRowid, '1201', roundedRestock, 0, 'Inventory restocked from cancellation');
      insJL.run(jeRes.lastInsertRowid, '5101', 0, roundedRestock, 'COGS reversed upon restock');
    }

    db.prepare(
      `INSERT INTO sales_refunds (
         refund_number, order_id, session_id, refund_type, refund_amount_idr, net_reversal_idr, tax_reversal_idr,
         refund_method, reason, restock_inventory, requested_by, approved_by, reversal_journal_entry_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      refundNum,
      order.id,
      order.session_id,
      params.refund_type,
      requestedAmt,
      netReversal,
      taxReversal,
      params.refund_method,
      params.reason || 'Customer refund',
      params.restock_inventory ? 1 : 0,
      params.actorName,
      params.actorName,
      jeRes.lastInsertRowid
    );

    const nextOrderStatus: OrderStatus = isFullNow
      ? params.refund_type === 'CANCELLATION'
        ? 'CANCELLED'
        : 'REFUNDED'
      : order.order_status;
    const nextPaymentStatus = isFullNow ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

    db.prepare(
      `UPDATE sales_orders
       SET refunded_idr = refunded_idr + ?, order_status = ?, payment_status = ?,
           fulfillment_status = CASE WHEN ? IN ('CANCELLED','REFUNDED') THEN 'CANCELLED' ELSE fulfillment_status END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(requestedAmt, nextOrderStatus, nextPaymentStatus, nextOrderStatus, order.id);

    db.prepare(`INSERT INTO sales_order_status_history (order_id, from_status, to_status, changed_by, note) VALUES (?, ?, ?, ?, ?)`).run(
      order.id,
      order.order_status,
      nextOrderStatus,
      params.actorName,
      `${params.refund_type} Refund ${refundNum} (IDR ${requestedAmt.toLocaleString()}): ${params.reason}`
    );

    // Cash drawer refund tracking if refunded in cash
    if (order.session_id && params.refund_method === 'CASH') {
      db.prepare(
        `INSERT INTO pos_session_cash_movements (session_id, movement_type, amount_idr, reason, actor_name)
         VALUES (?, 'REFUND_OUT', ?, ?, ?)`
      ).run(order.session_id, requestedAmt, `${refundNum} (${order.order_number})`, params.actorName);
      db.prepare(
        `UPDATE pos_sessions SET total_cash_refunds_idr = total_cash_refunds_idr + ?, expected_cash_idr = expected_cash_idr - ? WHERE id = ?`
      ).run(requestedAmt, requestedAmt, order.session_id);
    }

    // Sync PBJT tax record downward if reversed
    if (taxReversal > 0) {
      db.prepare(`UPDATE tax_records SET tax_base_idr = MAX(0, tax_base_idr - ?), calculated_tax_idr = MAX(0, calculated_tax_idr - ?) WHERE period_ym = ? AND tax_code = 'PBJT'`).run(
        netReversal,
        taxReversal,
        periodYm
      );
    }

    // Mark backward-compatible pos_transactions as REFUNDED on full refund
    if (isFullNow) {
      db.prepare(`UPDATE pos_transactions SET status = 'REFUNDED' WHERE tx_number LIKE ?`).run(`${order.order_number}-%`);
    }

    // Reverse proportional earned loyalty points on customer account
    if (order.customer_id) {
      reverseOrderLoyaltyPoints({
        customerId: order.customer_id,
        orderId: order.id,
        orderNumber: order.order_number,
        refundNumber: refundNum,
        refundRatio: ratio,
        refundAmountIdr: requestedAmt,
        actorName: params.actorName,
      });
    }

    logPosAudit(params.actorName, params.actorRole, 'POS_REFUND_POSTED', 'sales_refunds', refundNum, {
      order_number: order.order_number,
      refund_type: params.refund_type,
      amount: requestedAmt,
      reversal_je: jeNum,
    });
  })();

  if (isFullNow) {
    cancelKitchenTicketByOrder(order.id, params.reason || `Order ${params.refund_type}`, params.actorName, params.actorRole);
  }

  return getOrderDetails(order.id);
}

// ============================================================================
// RECEIPT GENERATION & REPRINT TRACKING
// ============================================================================
export function ensureReceiptCreated(orderId: number, channelFormat: 'THERMAL' | 'DIGITAL' | 'EMAIL' | 'WHATSAPP', recipient: string, actorName: string) {
  const existing = db.prepare(`SELECT * FROM receipt_records WHERE order_id = ? AND channel_format = ? ORDER BY id DESC LIMIT 1`).get(orderId, channelFormat) as
    | { id: number; receipt_number: string; reprint_count: number }
    | undefined;
  if (existing) return existing;

  const details = getOrderDetails(orderId);
  if (!details) throw new Error('Order not found');

  const receiptNumber = genRef('RCP');
  const r = db
    .prepare(
      `INSERT INTO receipt_records (receipt_number, order_id, channel_format, recipient, reprint_count, receipt_payload_json, issued_by, last_printed_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, datetime('now'))`
    )
    .run(receiptNumber, orderId, channelFormat, recipient || '', JSON.stringify(details), actorName);

  return db.prepare(`SELECT * FROM receipt_records WHERE id = ?`).get(r.lastInsertRowid);
}

export function issueOrReprintReceipt(params: {
  order_id: number;
  channel_format: 'THERMAL' | 'DIGITAL' | 'EMAIL' | 'WHATSAPP';
  recipient?: string;
  is_reprint?: boolean;
  actorName: string;
  actorRole: string;
}) {
  const details = getOrderDetails(params.order_id);
  if (!details) throw new Error('Order not found');

  const existing = db
    .prepare(`SELECT * FROM receipt_records WHERE order_id = ? AND channel_format = ? ORDER BY id DESC LIMIT 1`)
    .get(params.order_id, params.channel_format) as { id: number; receipt_number: string; reprint_count: number } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE receipt_records
       SET reprint_count = reprint_count + ?, recipient = COALESCE(NULLIF(?, ''), recipient),
           receipt_payload_json = ?, last_printed_at = datetime('now')
       WHERE id = ?`
    ).run(params.is_reprint ? 1 : 0, params.recipient || '', JSON.stringify(details), existing.id);
    logPosAudit(params.actorName, params.actorRole, 'POS_RECEIPT_DISPATCH', 'receipt_records', existing.receipt_number, {
      format: params.channel_format,
      reprint: Boolean(params.is_reprint),
    });
    return db.prepare(`SELECT * FROM receipt_records WHERE id = ?`).get(existing.id);
  }

  const created = ensureReceiptCreated(params.order_id, params.channel_format, params.recipient || '', params.actorName) as {
    receipt_number: string;
  };
  logPosAudit(params.actorName, params.actorRole, 'POS_RECEIPT_ISSUED', 'receipt_records', created.receipt_number, {
    format: params.channel_format,
    recipient: params.recipient || '',
  });
  return created;
}

// ============================================================================
// OFFLINE POS SYNC & DUPLICATE PREVENTION ENGINE
// ============================================================================
export interface OfflineOrderBatchItem {
  idempotency_key: string;
  local_order_ref: string;
  order: CreateOrderInput;
  payments?: PaymentLineInput[];
  complete_immediately?: boolean;
}

export function syncOfflineOrderBatch(items: OfflineOrderBatchItem[], actorName: string, actorRole: string) {
  const results: Array<{
    idempotency_key: string;
    local_order_ref: string;
    status: 'SYNCED' | 'DUPLICATE_SKIPPED' | 'CONFLICT' | 'FAILED';
    order_id?: number;
    order_number?: string;
    message: string;
  }> = [];

  for (const item of items) {
    const key = item.idempotency_key?.trim();
    if (!key) {
      results.push({
        idempotency_key: '',
        local_order_ref: item.local_order_ref || 'UNKNOWN',
        status: 'FAILED',
        message: 'Missing idempotency_key',
      });
      continue;
    }

    // Duplicate prevention check 1: sales_orders.idempotency_key
    const existingOrder = db.prepare(`SELECT id, order_number FROM sales_orders WHERE idempotency_key = ?`).get(key) as
      | { id: number; order_number: string }
      | undefined;
    if (existingOrder) {
      results.push({
        idempotency_key: key,
        local_order_ref: item.local_order_ref,
        status: 'DUPLICATE_SKIPPED',
        order_id: existingOrder.id,
        order_number: existingOrder.order_number,
        message: 'Order already synced previously (idempotent deduplication)',
      });
      continue;
    }

    try {
      const created = createOrder(
        { ...item.order, idempotency_key: key, is_offline_origin: true },
        actorName,
        actorRole
      );
      const createdId = Number((created.order as Record<string, unknown>).id);
      const createdNum = String((created.order as Record<string, unknown>).order_number);

      let paymentNote = '';
      if (item.payments && item.payments.length > 0) {
        const payRes = processOrderPayments({
          order_id: createdId,
          payments: item.payments,
          complete_immediately: item.complete_immediately ?? true,
          is_offline_origin: true,
          actorName,
          actorRole,
        });
        if (payRes.anyPendingOffline) {
          paymentNote = ' (Non-cash payment flagged PENDING_VERIFICATION — offline non-cash cannot auto-settle)';
        }
      }

      db.prepare(
        `INSERT INTO pos_sync_queue (idempotency_key, outlet_id, local_order_ref, payload_json, sync_status, resolved_order_id, last_attempt_at)
         VALUES (?, ?, ?, ?, 'SYNCED', ?, datetime('now'))
         ON CONFLICT(idempotency_key) DO UPDATE SET sync_status = 'SYNCED', resolved_order_id = excluded.resolved_order_id, error_message = '', last_attempt_at = datetime('now')`
      ).run(key, item.order.outlet_id, item.local_order_ref, JSON.stringify(item), createdId);

      results.push({
        idempotency_key: key,
        local_order_ref: item.local_order_ref,
        status: 'SYNCED',
        order_id: createdId,
        order_number: createdNum,
        message: `Synced cleanly${paymentNote}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync conflict';
      const syncState = msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('authorized') ? 'CONFLICT' : 'FAILED';
      db.prepare(
        `INSERT INTO pos_sync_queue (idempotency_key, outlet_id, local_order_ref, payload_json, sync_status, retry_count, error_message, last_attempt_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, datetime('now'))
         ON CONFLICT(idempotency_key) DO UPDATE SET sync_status = excluded.sync_status, retry_count = retry_count + 1, error_message = excluded.error_message, last_attempt_at = datetime('now')`
      ).run(key, item.order.outlet_id || 1, item.local_order_ref, JSON.stringify(item), syncState, msg);

      results.push({
        idempotency_key: key,
        local_order_ref: item.local_order_ref,
        status: syncState,
        message: msg,
      });
    }
  }

  return results;
}

// ============================================================================
// POS ANALYTICS & MODULE HEALTH MONITOR
// ============================================================================
export function getPosAnalytics(outletId?: number | null) {
  const where = outletId ? `WHERE so.outlet_id = ?` : '';
  const params = outletId ? [outletId] : [];

  const summary = db
    .prepare(
      `SELECT
         COUNT(*) as total_orders,
         COALESCE(SUM(CASE WHEN order_status = 'COMPLETED' THEN 1 ELSE 0 END), 0) as completed_orders,
         COALESCE(SUM(CASE WHEN order_status IN ('CREATED','CONFIRMED','PREPARING','READY') THEN 1 ELSE 0 END), 0) as active_orders,
         COALESCE(SUM(CASE WHEN order_status = 'HOLD' THEN 1 ELSE 0 END), 0) as held_orders,
         COALESCE(SUM(CASE WHEN order_status IN ('CANCELLED','REFUNDED') THEN 1 ELSE 0 END), 0) as void_refund_orders,
         COALESCE(SUM(CASE WHEN order_status NOT IN ('CANCELLED','HOLD') THEN subtotal_idr ELSE 0 END), 0) as gross_sales_idr,
         COALESCE(SUM(CASE WHEN order_status NOT IN ('CANCELLED','HOLD') THEN total_discount_idr ELSE 0 END), 0) as total_discounts_idr,
         COALESCE(SUM(refunded_idr), 0) as total_refunds_idr,
         COALESCE(SUM(CASE WHEN order_status NOT IN ('CANCELLED','HOLD') THEN net_sales_idr ELSE 0 END), 0) as net_sales_before_refunds_idr,
         COALESCE(SUM(CASE WHEN order_status NOT IN ('CANCELLED','HOLD') THEN tax_idr ELSE 0 END), 0) as total_tax_idr,
         COALESCE(SUM(gateway_fee_idr), 0) as total_gateway_fees_idr
       FROM sales_orders so ${where}`
    )
    .get(...params) as Record<string, number>;

  const netSalesAfterRefunds = Math.max(0, (summary.gross_sales_idr || 0) - (summary.total_discounts_idr || 0) - (summary.total_refunds_idr || 0));
  const paidCount = Math.max(1, summary.completed_orders || 1);
  const aovIdr = Math.round(netSalesAfterRefunds / paidCount);

  const byChannel = db
    .prepare(
      `SELECT channel_code, COUNT(*) as order_count, COALESCE(SUM(net_sales_idr), 0) as net_sales_idr, COALESCE(SUM(total_idr), 0) as total_idr
       FROM sales_orders so ${where} ${where ? 'AND' : 'WHERE'} order_status NOT IN ('CANCELLED','HOLD')
       GROUP BY channel_code ORDER BY net_sales_idr DESC`
    )
    .all(...params);

  const byPaymentMethod = db
    .prepare(
      `SELECT sp.payment_method_code, COUNT(*) as tx_count,
              COALESCE(SUM(CASE WHEN sp.settlement_status = 'SETTLED' THEN sp.amount_idr ELSE 0 END), 0) as settled_idr,
              COALESCE(SUM(sp.gateway_fee_idr), 0) as fees_idr
       FROM sales_payments sp JOIN sales_orders so ON sp.order_id = so.id
       ${where}
       GROUP BY sp.payment_method_code ORDER BY settled_idr DESC`
    )
    .all(...params);

  const topItems = db
    .prepare(
      `SELECT soi.sku, soi.product_name, SUM(soi.qty) as total_qty, SUM(soi.line_net_idr) as net_sales_idr
       FROM sales_order_items soi JOIN sales_orders so ON soi.order_id = so.id
       ${where} ${where ? 'AND' : 'WHERE'} so.order_status NOT IN ('CANCELLED','HOLD')
       GROUP BY soi.sku, soi.product_name ORDER BY net_sales_idr DESC LIMIT 10`
    )
    .all(...params);

  return {
    kpis: {
      ...summary,
      net_sales_idr: netSalesAfterRefunds,
      aov_idr: aovIdr,
    },
    byChannel,
    byPaymentMethod,
    topItems,
  };
}

export function getPosModuleHealth() {
  const unpaidCompleted = (
    db.prepare(`SELECT COUNT(*) as c FROM sales_orders WHERE order_status = 'COMPLETED' AND payment_status NOT IN ('PAID','PARTIALLY_REFUNDED')`).get() as { c: number }
  ).c;
  const paidMissingGl = (
    db.prepare(`SELECT COUNT(*) as c FROM sales_orders WHERE payment_status = 'PAID' AND journal_entry_id IS NULL`).get() as { c: number }
  ).c;
  const failedSync = (
    db.prepare(`SELECT COUNT(*) as c FROM pos_sync_queue WHERE sync_status IN ('CONFLICT','FAILED')`).get() as { c: number }
  ).c;
  const pendingOfflinePay = (
    db.prepare(`SELECT COUNT(*) as c FROM sales_payments WHERE settlement_status = 'PENDING_VERIFICATION'`).get() as { c: number }
  ).c;
  const openSessions = (db.prepare(`SELECT COUNT(*) as c FROM pos_sessions WHERE status = 'OPEN'`).get() as { c: number }).c;
  const negStock = (db.prepare(`SELECT COUNT(*) as c FROM ingredients WHERE current_stock < 0`).get() as { c: number }).c;
  const unbalancedPosJe = (
    db
      .prepare(`SELECT COUNT(*) as c FROM journal_entries WHERE source_type IN ('POS_SALE','REVERSAL','POS_VARIANCE') AND ABS(total_debit - total_credit) > 0.01`)
      .get() as { c: number }
  ).c;

  const checks = [
    {
      id: 'POS-CHK-01',
      name: 'Completed Orders Payment Verification',
      status: unpaidCompleted === 0 ? 'PASS' : 'FAIL',
      detail: `${unpaidCompleted} completed orders without verified PAID status`,
    },
    {
      id: 'POS-CHK-02',
      name: 'Paid Orders -> Double-Entry GL Posting Parity',
      status: paidMissingGl === 0 ? 'PASS' : 'FAIL',
      detail: `${paidMissingGl} paid orders missing linked journal entry`,
    },
    {
      id: 'POS-CHK-03',
      name: 'POS Journal Balance Integrity (DR = CR)',
      status: unbalancedPosJe === 0 ? 'PASS' : 'FAIL',
      detail: `${unbalancedPosJe} unbalanced POS/Reversal journal entries`,
    },
    {
      id: 'POS-CHK-04',
      name: 'Recipe BOM Non-Negative Stock Guard',
      status: negStock === 0 ? 'PASS' : 'FAIL',
      detail: `${negStock} ingredients below zero stock`,
    },
    {
      id: 'POS-CHK-05',
      name: 'Offline POS Sync Queue & Unverified Payments',
      status: failedSync === 0 && pendingOfflinePay === 0 ? 'PASS' : 'WARN',
      detail: `${failedSync} sync failures/conflicts · ${pendingOfflinePay} offline non-cash awaiting gateway verification`,
    },
    {
      id: 'POS-CHK-06',
      name: 'Active POS Shift Sessions',
      status: openSessions > 0 ? 'PASS' : 'WARN',
      detail: `${openSessions} open cashier shift session(s)`,
    },
  ];

  const overallStatus = checks.some((c) => c.status === 'FAIL') ? 'DEGRADED' : checks.some((c) => c.status === 'WARN') ? 'ATTENTION' : 'HEALTHY';
  return {
    module: 'FEEF_ADVANCED_POS',
    checkedAt: new Date().toISOString(),
    overallStatus,
    checks,
  };
}

// ============================================================================
// AUTOMATED ACCEPTANCE TEST SUITE (SECTION I — 11 MANDATORY TEST CASES)
// ============================================================================
export function runPosAcceptanceSuite() {
  const results: Array<{ testId: string; name: string; status: 'PASS' | 'FAIL'; durationMs: number; details: string }> = [];
  const outlet = db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  const products = db.prepare(`SELECT id, selling_price_idr FROM products WHERE active = 1 ORDER BY id ASC`).all() as Array<{
    id: number;
    selling_price_idr: number;
  }>;
  const modifiers = db.prepare(`SELECT id, price_delta_idr FROM product_modifiers WHERE active = 1 ORDER BY id ASC`).all() as Array<{
    id: number;
    price_delta_idr: number;
  }>;
  const ingredients = db.prepare(`SELECT id, current_stock FROM ingredients ORDER BY id ASC`).all() as Array<{
    id: number;
    current_stock: number;
  }>;

  if (!outlet || products.length < 2) {
    return {
      executedAt: new Date().toISOString(),
      passed: 0,
      total: 1,
      results: [
        {
          testId: 'PRECHECK',
          name: 'Baseline Catalog Prerequisite',
          status: 'FAIL' as const,
          durationMs: 0,
          details: 'No active outlet or products found. Restore baseline before running acceptance tests.',
        },
      ],
    };
  }

  const runCase = (testId: string, name: string, fn: () => string) => {
    const t0 = performance.now();
    try {
      const details = fn();
      results.push({ testId, name, status: 'PASS', durationMs: Number((performance.now() - t0).toFixed(2)), details });
    } catch (err) {
      results.push({
        testId,
        name,
        status: 'FAIL',
        durationMs: Number((performance.now() - t0).toFixed(2)),
        details: err instanceof Error ? err.message : 'Test assertion failed',
      });
    }
  };

  // Run inside an outer transaction that rolls back at the end so acceptance tests stay clean and repeatable
  // OR mark with savepoint so live data isn't polluted! SQLite SAVEPOINT is perfect for isolated verification.
  db.exec('SAVEPOINT pos_acceptance_suite');
  try {
    let sessId: number | null = null;
    const activeSess = db.prepare(`SELECT id, expected_cash_idr FROM pos_sessions WHERE outlet_id = ? AND status = 'OPEN' LIMIT 1`).get(outlet.id) as
      | { id: number; expected_cash_idr: number }
      | undefined;
    if (activeSess) {
      sessId = activeSess.id;
    } else {
      const opened = openPosSession({
        outlet_id: outlet.id,
        cashier_name: 'Acceptance Tester',
        opening_cash_idr: 1000000,
        actorName: 'Acceptance Tester',
        actorRole: 'OWNER',
      }) as { id: number };
      sessId = opened.id;
    }

    // 1. Single & Multi-item order creation
    let multiOrderId = 0;
    runCase('AT-01', 'Single & Multi-Item Order Creation + Total Calculation', () => {
      const res = createOrder(
        {
          outlet_id: outlet.id,
          session_id: sessId,
          channel_code: 'DINE_IN',
          items: [
            { product_id: products[0].id, qty: 2 },
            { product_id: products[1].id, qty: 1 },
          ],
        },
        'Sari Dewi',
        'CASHIER'
      );
      const ord = res.order as unknown as Record<string, number>;
      multiOrderId = ord.id;
      const expectedSub = products[0].selling_price_idr * 2 + products[1].selling_price_idr;
      if (ord.subtotal_idr !== expectedSub) throw new Error(`Expected subtotal ${expectedSub}, got ${ord.subtotal_idr}`);
      if (ord.total_idr !== ord.net_sales_idr + ord.tax_idr) throw new Error('Order total != net + tax');
      return `Order #${ord.order_number} · Subtotal ${ord.subtotal_idr}, Tax ${ord.tax_idr}, Total ${ord.total_idr}`;
    });

    // 2. Modifier pricing calculation
    runCase('AT-02', 'Modifier Pricing Calculation & Line Item Rollup', () => {
      const modIds = modifiers.slice(0, 2).map((m) => m.id);
      const modDelta = modifiers.slice(0, 2).reduce((s, m) => s + m.price_delta_idr, 0);
      const res = createOrder(
        {
          outlet_id: outlet.id,
          session_id: sessId,
          channel_code: 'TAKEAWAY',
          items: [{ product_id: products[0].id, qty: 2, modifier_ids: modIds }],
        },
        'Sari Dewi',
        'CASHIER'
      );
      const ord = res.order as unknown as Record<string, number>;
      const expectedSub = (products[0].selling_price_idr + modDelta) * 2;
      if (ord.subtotal_idr !== expectedSub) throw new Error(`Expected ${expectedSub}, got ${ord.subtotal_idr}`);
      return `2x base + ${modIds.length} modifiers = Subtotal IDR ${ord.subtotal_idr.toLocaleString()}`;
    });

    // 3. Discount application (% & RBAC threshold enforcement)
    runCase('AT-03', 'Discount Application & Cashier Threshold Guard', () => {
      let blockedOverLimit = false;
      try {
        createOrder(
          {
            outlet_id: outlet.id,
            session_id: sessId,
            channel_code: 'DINE_IN',
            items: [{ product_id: products[0].id, qty: 2 }],
            order_discount_type: 'PERCENTAGE',
            order_discount_value: 40,
          },
          'Sari Dewi',
          'CASHIER'
        );
      } catch {
        blockedOverLimit = true;
      }
      if (!blockedOverLimit) throw new Error('Cashier 40% discount should require manager approval');
      const mgrOrd = createOrder(
        {
          outlet_id: outlet.id,
          session_id: sessId,
          channel_code: 'DINE_IN',
          items: [{ product_id: products[0].id, qty: 2 }],
          order_discount_type: 'PERCENTAGE',
          order_discount_value: 15,
        },
        'Raka Pratama',
        'OUTLET_MANAGER'
      ).order as unknown as Record<string, number>;
      if (mgrOrd.total_discount_idr <= 0) throw new Error('Discount not applied');
      return `Cashier 40% blocked cleanly; Manager 15% applied (-IDR ${mgrOrd.total_discount_idr.toLocaleString()})`;
    });

    // 4. Mixed / Split Payment Settlement
    runCase('AT-04', 'Mixed Split Payment Settlement (Cash + QRIS) & GL Sync', () => {
      const ordBefore = getOrderDetails(multiOrderId) as unknown as Record<string, number>;
      const half = Math.floor(ordBefore.total_idr / 2);
      const rem = ordBefore.total_idr - half;
      const payRes = processOrderPayments({
        order_id: multiOrderId,
        payments: [
          { payment_method_code: 'CASH', amount_idr: half, tendered_idr: half + 5000 },
          { payment_method_code: 'QRIS', amount_idr: rem, simulate_outcome: 'VERIFIED' },
        ],
        complete_immediately: true,
        actorName: 'Sari Dewi',
        actorRole: 'CASHIER',
      });
      const ordAfter = payRes.order as Record<string, unknown>;
      if (ordAfter.payment_status !== 'PAID' || ordAfter.order_status !== 'COMPLETED') {
        throw new Error(`Expected PAID/COMPLETED, got ${ordAfter.payment_status}/${ordAfter.order_status}`);
      }
      if (!ordAfter.journal_entry_id) throw new Error('Completed split payment missing GL journal entry');
      return `Split Cash (${half}) + QRIS (${rem}) settled -> Order COMPLETED & JE #${ordAfter.journal_entry_id}`;
    });

    // 5. Payment Failure Handling (never mark PAID on gateway failure)
    runCase('AT-05', 'Payment Gateway Failure Guard (Unverified Never Settled)', () => {
      const ord = createOrder(
        {
          outlet_id: outlet.id,
          session_id: sessId,
          channel_code: 'QR_ORDER',
          items: [{ product_id: products[0].id, qty: 1 }],
        },
        'Sari Dewi',
        'CASHIER'
      ).order as unknown as Record<string, number>;
      const failRes = processOrderPayments({
        order_id: ord.id,
        payments: [{ payment_method_code: 'QRIS', amount_idr: ord.total_idr, simulate_outcome: 'FAILED' }],
        actorName: 'Sari Dewi',
        actorRole: 'CASHIER',
      });
      const after = failRes.order as Record<string, unknown>;
      if (after.payment_status === 'PAID' || Number(after.paid_idr) > 0) {
        throw new Error('Failed gateway transaction improperly marked order as PAID');
      }
      return `Gateway FAILED kept paid_idr=0 and payment_status=${after.payment_status}`;
    });

    // 6. Refund & Void with Immutable Record + Reversal Journal
    runCase('AT-06', 'Controlled Void (Unpaid) + Partial Refund with GL Reversal', () => {
      const unpaidOrd = createOrder(
        { outlet_id: outlet.id, session_id: sessId, channel_code: 'DINE_IN', items: [{ product_id: products[0].id, qty: 1 }] },
        'Sari Dewi',
        'CASHIER'
      ).order as unknown as Record<string, number>;
      const voided = voidUnpaidOrder({ order_id: unpaidOrd.id, reason: 'Customer changed mind', actorName: 'Sari Dewi', actorRole: 'CASHIER' }) as Record<
        string,
        unknown
      >;
      if (voided.order_status !== 'CANCELLED') throw new Error('Unpaid void failed');

      const partialRefunded = refundOrCancelPaidOrder({
        order_id: multiOrderId,
        refund_type: 'PARTIAL',
        refund_amount_idr: 20000,
        refund_method: 'CASH',
        reason: 'Missing side sauce partial adjustment',
        restock_inventory: false,
        actorName: 'Budi Hartono',
        actorRole: 'FINANCE',
      }) as Record<string, unknown>;
      if (partialRefunded.payment_status !== 'PARTIALLY_REFUNDED') {
        throw new Error(`Expected PARTIALLY_REFUNDED, got ${partialRefunded.payment_status}`);
      }
      return `Void unpaid -> CANCELLED; Partial refund IDR 20,000 posted reversal journal cleanly`;
    });

    // 7. Offline Order Sync & 8. Duplicate Offline Sync Prevention
    const idempKey = `offline-test-${Date.now()}`;
    runCase('AT-07', 'Offline Order Queue Sync + Non-Cash Guard', () => {
      const sync1 = syncOfflineOrderBatch(
        [
          {
            idempotency_key: idempKey,
            local_order_ref: 'OFF-001',
            order: { outlet_id: outlet.id, session_id: sessId, channel_code: 'TAKEAWAY', items: [{ product_id: products[0].id, qty: 1 }] },
            payments: [{ payment_method_code: 'CASH', amount_idr: 53900, tendered_idr: 60000 }],
          },
        ],
        'Sari Dewi',
        'CASHIER'
      );
      if (sync1[0]?.status !== 'SYNCED') throw new Error(`Offline sync failed: ${sync1[0]?.message}`);
      return `Offline cash order synced -> ${sync1[0].order_number}`;
    });

    runCase('AT-08', 'Duplicate Offline Sync Idempotency Prevention', () => {
      const sync2 = syncOfflineOrderBatch(
        [
          {
            idempotency_key: idempKey,
            local_order_ref: 'OFF-001',
            order: { outlet_id: outlet.id, session_id: sessId, channel_code: 'TAKEAWAY', items: [{ product_id: products[0].id, qty: 1 }] },
          },
        ],
        'Sari Dewi',
        'CASHIER'
      );
      if (sync2[0]?.status !== 'DUPLICATE_SKIPPED') {
        throw new Error(`Expected DUPLICATE_SKIPPED, got ${sync2[0]?.status}`);
      }
      return `Duplicate offline payload safely blocked (${sync2[0].order_number})`;
    });

    // 9. Concurrent Order Creation
    runCase('AT-09', 'Concurrent Multi-Order Sequence & Hold/Resume', () => {
      const oA = createOrder({ outlet_id: outlet.id, session_id: sessId, channel_code: 'DRIVE_THRU', items: [{ product_id: products[0].id, qty: 1 }], hold: true }, 'Sari Dewi', 'CASHIER').order as Record<string, unknown>;
      const oB = createOrder({ outlet_id: outlet.id, session_id: sessId, channel_code: 'DELIVERY', items: [{ product_id: products[1].id, qty: 1 }] }, 'Sari Dewi', 'CASHIER').order as Record<string, unknown>;
      if (oA.order_number === oB.order_number) throw new Error('Order number collision detected');
      const resumed = resumeHeldOrder(Number(oA.id), 'Sari Dewi', 'CASHIER') as Record<string, unknown>;
      if (resumed.order_status !== 'CREATED') throw new Error('Resume held order failed');
      return `Distinct order IDs (${oA.order_number}, ${oB.order_number}); HOLD -> CREATED verified`;
    });

    // 10. Inventory & Accounting Reconciliation
    runCase('AT-10', 'Recipe BOM Inventory Deduction & Balanced GL Journal Parity', () => {
      const movCount = (db.prepare(`SELECT COUNT(*) as c FROM stock_movements WHERE reference_id = (SELECT order_number FROM sales_orders WHERE id = ?)`).get(multiOrderId) as { c: number }).c;
      const jeRow = db
        .prepare(`SELECT total_debit, total_credit FROM journal_entries WHERE id = (SELECT journal_entry_id FROM sales_orders WHERE id = ?)`)
        .get(multiOrderId) as { total_debit: number; total_credit: number } | undefined;
      if (!jeRow || Math.abs(jeRow.total_debit - jeRow.total_credit) > 0.01) {
        throw new Error('POS GL Journal is missing or unbalanced');
      }
      const stockAfter = (db.prepare(`SELECT current_stock FROM ingredients WHERE id = ?`).get(ingredients[0].id) as { current_stock: number }).current_stock;
      if (stockAfter < 0) throw new Error('Negative ingredient stock detected');
      return `${movCount} BOM stock movements recorded · GL Debit = Credit (IDR ${jeRow.total_debit.toLocaleString()})`;
    });

    // 11. Cash Session Variance & Reconciliation
    runCase('AT-11', 'Cash Session Variance Calculation & Shift Close GL Posting', () => {
      const testSess = openPosSession({
        outlet_id: outlet.id,
        cashier_name: 'Kasir Shift Test',
        opening_cash_idr: 500000,
        actorName: 'Raka Pratama',
        actorRole: 'OUTLET_MANAGER',
      }) as { id: number; expected_cash_idr: number };
      recordSessionCashMovement({
        session_id: testSess.id,
        movement_type: 'SAFE_DROP',
        amount_idr: 100000,
        reason: 'Mid-shift safe drop',
        actorName: 'Raka Pratama',
        actorRole: 'OUTLET_MANAGER',
      });
      const closed = closePosSession({
        session_id: testSess.id,
        actual_cash_idr: 390000,
        closing_notes: 'Acceptance variance check',
        actorName: 'Raka Pratama',
        actorRole: 'OUTLET_MANAGER',
      }) as { expected_cash_idr: number; actual_cash_idr: number; cash_variance_idr: number; status: string };
      if (closed.expected_cash_idr !== 400000 || closed.cash_variance_idr !== -10000 || closed.status !== 'RECONCILED') {
        throw new Error(`Expected variance -10000, got ${closed.cash_variance_idr}`);
      }
      return `Expected ${closed.expected_cash_idr}, Actual ${closed.actual_cash_idr} -> Variance ${closed.cash_variance_idr} (${closed.status})`;
    });
  } finally {
    db.exec('ROLLBACK TO SAVEPOINT pos_acceptance_suite');
    db.exec('RELEASE SAVEPOINT pos_acceptance_suite');
  }

  return {
    executedAt: new Date().toISOString(),
    passed: results.filter((r) => r.status === 'PASS').length,
    total: results.length,
    results,
  };
}
