import { db } from './db';

function makeErr(msg: string, statusCode = 400): Error {
  const err = new Error(msg) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
}

function logCrmAudit(actorName: string, actorRole: string, action: string, entityType: string, entityId: string, details: unknown): void {
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)`).run(
    actorName,
    actorRole,
    action,
    entityType,
    entityId,
    JSON.stringify(details)
  );
}

export function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isCrmPrivilegedRole(role: string): boolean {
  return ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(String(role || '').toUpperCase());
}

export function isCrmManagerOrAbove(role: string): boolean {
  return ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(String(role || '').toUpperCase());
}

function maskPhone(phone: string): string {
  if (!phone) return '—';
  if (phone.length <= 4) return '****';
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return email ? '***' : '—';
  const [user, dom] = email.split('@');
  return `${user.slice(0, 1)}***@${dom}`;
}

function tierRank(code: string): number {
  const map: Record<string, number> = { BRONZE: 1, SILVER: 2, GOLD: 3, CORPORATE: 4 };
  return map[String(code || 'BRONZE').toUpperCase()] ?? 1;
}

function genCode(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}-${Math.floor(100 + Math.random() * 899)}`;
}

// ============================================================================
// 1. CUSTOMER REGISTRATION & CONTROLLED DEDUPLICATION
// ============================================================================
export function registerOrDeduplicateCustomer(input: {
  name: string;
  phone?: string;
  email?: string;
  tier?: 'BRONZE' | 'SILVER' | 'GOLD' | 'CORPORATE';
  birth_date?: string;
  referral_code?: string;
  acquisition_channel?: string;
  preferred_outlet_id?: number | null;
  marketing_opt_in?: boolean;
  strict_reject_duplicate?: boolean;
  actorName: string;
  actorRole: string;
}) {
  const name = String(input.name || '').trim();
  if (!name) throw makeErr('Customer name is required', 400);
  const normPhone = normalizePhone(input.phone || '');
  const normEmail = normalizeEmail(input.email || '');
  if (!normPhone && !normEmail) {
    throw makeErr('Verified phone number or email is required for controlled deduplication', 400);
  }

  return db.transaction(() => {
    let existing: { id: number; customer_code: string; name: string; phone: string; email: string; tier: string; loyalty_points: number } | undefined;
    let matchedBy: 'PHONE' | 'EMAIL' | null = null;

    if (normPhone) {
      existing = db
        .prepare(
          `SELECT c.* FROM customers c
           WHERE c.phone_normalized = ?
              OR EXISTS (SELECT 1 FROM customer_identifiers ci WHERE ci.customer_id = c.id AND ci.identifier_type = 'PHONE' AND ci.identifier_normalized = ?)
           LIMIT 1`
        )
        .get(normPhone, normPhone) as typeof existing;
      if (existing) matchedBy = 'PHONE';
    }
    if (!existing && normEmail) {
      existing = db
        .prepare(
          `SELECT c.* FROM customers c
           WHERE c.email_normalized = ?
              OR EXISTS (SELECT 1 FROM customer_identifiers ci WHERE ci.customer_id = c.id AND ci.identifier_type = 'EMAIL' AND ci.identifier_normalized = ?)
           LIMIT 1`
        )
        .get(normEmail, normEmail) as typeof existing;
      if (existing) matchedBy = 'EMAIL';
    }

    if (existing) {
      if (input.strict_reject_duplicate) {
        throw makeErr(`Duplicate customer detected via ${matchedBy} (${existing.customer_code} · ${existing.name})`, 409);
      }
      if (normEmail && !existing.email) {
        db.prepare(`UPDATE customers SET email = ?, email_normalized = ? WHERE id = ?`).run(input.email || normEmail, normEmail, existing.id);
        db.prepare(`INSERT OR IGNORE INTO customer_identifiers (customer_id, identifier_type, identifier_raw, identifier_normalized, verified, is_primary) VALUES (?, 'EMAIL', ?, ?, 1, 0)`).run(
          existing.id,
          input.email || normEmail,
          normEmail
        );
      }
      logCrmAudit(input.actorName, input.actorRole, 'CRM_CUSTOMER_DEDUPLICATED', 'customers', existing.customer_code, { matchedBy, inputName: name });
      const fresh = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(existing.id);
      return { deduplicated: true, matchedBy, customer: fresh };
    }

    // Check referral code if supplied
    let referrerId: number | null = null;
    if (input.referral_code?.trim()) {
      const ref = db.prepare(`SELECT id FROM customers WHERE UPPER(referral_code) = UPPER(?) AND privacy_anonymized = 0 LIMIT 1`).get(input.referral_code.trim()) as
        | { id: number }
        | undefined;
      if (ref) referrerId = ref.id;
    }

    const code = `CUST-${Date.now().toString().slice(-6)}`;
    const refCode = `REF-${code}`;
    const tier = input.tier || 'BRONZE';
    const r = db
      .prepare(
        `INSERT INTO customers (
           customer_code, name, phone, email, tier, loyalty_points, total_spend_idr, visits_count,
           phone_normalized, email_normalized, birth_date, referral_code, referred_by_customer_id,
           acquisition_channel, acquisition_cost_idr, preferred_outlet_id
         ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, ?, ?, ?, 25000, ?)`
      )
      .run(
        code,
        name,
        input.phone?.trim() || '',
        input.email?.trim() || '',
        tier,
        normPhone,
        normEmail,
        input.birth_date || '',
        refCode,
        referrerId,
        input.acquisition_channel || 'POS_SIGNUP',
        input.preferred_outlet_id ?? null
      );
    const custId = Number(r.lastInsertRowid);

    if (normPhone) {
      db.prepare(`INSERT OR IGNORE INTO customer_identifiers (customer_id, identifier_type, identifier_raw, identifier_normalized, verified, is_primary) VALUES (?, 'PHONE', ?, ?, 1, 1)`).run(
        custId,
        input.phone || normPhone,
        normPhone
      );
    }
    if (normEmail) {
      db.prepare(`INSERT OR IGNORE INTO customer_identifiers (customer_id, identifier_type, identifier_raw, identifier_normalized, verified, is_primary) VALUES (?, 'EMAIL', ?, ?, 1, 0)`).run(
        custId,
        input.email || normEmail,
        normEmail
      );
    }
    db.prepare(`INSERT OR IGNORE INTO customer_identifiers (customer_id, identifier_type, identifier_raw, identifier_normalized, verified, is_primary) VALUES (?, 'MEMBER_CARD', ?, ?, 1, 0)`).run(
      custId,
      code,
      code.toUpperCase()
    );

    const optStatus = input.marketing_opt_in ? 'OPT_IN' : 'OPT_OUT';
    const insCons = db.prepare(
      `INSERT INTO customer_consents (customer_id, channel, consent_status, legal_basis, source, granted_at, revoked_at, updated_by)
       VALUES (?, ?, ?, 'EXPLICIT_CONSENT', 'REGISTRATION', ?, ?, ?)`
    );
    insCons.run(custId, 'DATA_PROCESSING', 'OPT_IN', new Date().toISOString(), null, input.actorName);
    for (const ch of ['WHATSAPP', 'EMAIL', 'SMS', 'PROMOTIONS']) {
      insCons.run(custId, ch, optStatus, input.marketing_opt_in ? new Date().toISOString() : null, input.marketing_opt_in ? null : new Date().toISOString(), input.actorName);
    }

    const accNum = `LOY-${String(100000 + custId)}`;
    db.prepare(`INSERT INTO loyalty_accounts (customer_id, account_number, tier_code, points_balance) VALUES (?, ?, ?, 0)`).run(custId, accNum, tier);

    // Award referral bonus if referred
    if (referrerId) {
      accrueLoyaltyPointsInternal({
        customerId: referrerId,
        txType: 'REFERRAL_BONUS',
        pointsDelta: 50,
        referenceType: 'REFERRAL',
        referenceId: code,
        idempotencyKey: `ref-bonus-${referrerId}-${code}`,
        reason: `Referral reward for bringing ${name} (${code})`,
        actorName: input.actorName,
      });
      // Welcome referral voucher for new customer
      db.prepare(
        `INSERT INTO crm_vouchers (voucher_code, customer_id, voucher_type, discount_type, discount_value, min_purchase_idr, max_uses, expires_at, status, issued_by)
         VALUES (?, ?, 'REFERRAL', 'FIXED', 15000, 50000, 1, '2027-06-30', 'ACTIVE', ?)`
      ).run(genCode('VCH-REF'), custId, input.actorName);
    }

    logCrmAudit(input.actorName, input.actorRole, 'CRM_CUSTOMER_REGISTERED', 'customers', code, {
      name,
      tier,
      referredBy: referrerId,
      marketingOptIn: Boolean(input.marketing_opt_in),
    });
    const created = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(custId);
    return { deduplicated: false, matchedBy: null, customer: created };
  })();
}

// ============================================================================
// 2. LOYALTY LEDGER, REVERSALS, MEMBERSHIP UPGRADES & REWARDS
// ============================================================================
function ensureLoyaltyAccount(customerId: number): { id: number; customer_id: number; tier_code: string; points_balance: number } {
  let acc = db.prepare(`SELECT id, customer_id, tier_code, points_balance FROM loyalty_accounts WHERE customer_id = ?`).get(customerId) as
    | { id: number; customer_id: number; tier_code: string; points_balance: number }
    | undefined;
  if (!acc) {
    const cust = db.prepare(`SELECT id, tier, loyalty_points FROM customers WHERE id = ?`).get(customerId) as
      | { id: number; tier: string; loyalty_points: number }
      | undefined;
    if (!cust) throw makeErr('Customer not found', 404);
    const accNum = `LOY-${String(100000 + customerId)}`;
    const res = db
      .prepare(`INSERT INTO loyalty_accounts (customer_id, account_number, tier_code, points_balance, lifetime_points_earned) VALUES (?, ?, ?, ?, ?)`)
      .run(customerId, accNum, cust.tier || 'BRONZE', cust.loyalty_points || 0, cust.loyalty_points || 0);
    acc = { id: Number(res.lastInsertRowid), customer_id: customerId, tier_code: cust.tier || 'BRONZE', points_balance: cust.loyalty_points || 0 };
  }
  return acc;
}

function accrueLoyaltyPointsInternal(params: {
  customerId: number;
  txType: 'EARN' | 'REDEEM' | 'REVERSAL' | 'BIRTHDAY_BONUS' | 'REFERRAL_BONUS' | 'CAMPAIGN_BONUS' | 'EXPIRE' | 'ADMIN_ADJUST';
  pointsDelta: number;
  referenceType: string;
  referenceId: string;
  idempotencyKey?: string;
  reason: string;
  actorName: string;
}) {
  if (params.pointsDelta === 0) return null;
  if (params.idempotencyKey) {
    const dup = db.prepare(`SELECT * FROM loyalty_transactions WHERE idempotency_key = ?`).get(params.idempotencyKey) as { id: number; tx_code: string; balance_after: number } | undefined;
    if (dup) return { duplicate: true, transaction: dup };
  }

  const acc = ensureLoyaltyAccount(params.customerId);
  const nextBal = acc.points_balance + params.pointsDelta;
  if (nextBal < 0 && params.txType !== 'REVERSAL' && params.txType !== 'EXPIRE') {
    throw makeErr(`Insufficient loyalty points balance (${acc.points_balance} pts available)`, 422);
  }
  const clampedBal = Math.max(0, nextBal);
  const actualDelta = clampedBal - acc.points_balance;
  const txCode = genCode('LTX');
  const expiryDate = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

  const ins = db
    .prepare(
      `INSERT INTO loyalty_transactions (tx_code, loyalty_account_id, customer_id, tx_type, points_delta, balance_after, reference_type, reference_id, idempotency_key, expiry_date, reason, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      txCode,
      acc.id,
      params.customerId,
      params.txType,
      actualDelta,
      clampedBal,
      params.referenceType,
      params.referenceId,
      params.idempotencyKey || null,
      actualDelta > 0 ? expiryDate : null,
      params.reason,
      params.actorName
    );

  const earnedInc = actualDelta > 0 ? actualDelta : 0;
  const redeemedInc = params.txType === 'REDEEM' && actualDelta < 0 ? Math.abs(actualDelta) : 0;
  const expiredInc = params.txType === 'EXPIRE' && actualDelta < 0 ? Math.abs(actualDelta) : 0;
  db.prepare(
    `UPDATE loyalty_accounts
     SET points_balance = ?,
         lifetime_points_earned = lifetime_points_earned + ?,
         lifetime_points_redeemed = lifetime_points_redeemed + ?,
         lifetime_points_expired = lifetime_points_expired + ?,
         last_activity_at = datetime('now')
     WHERE id = ?`
  ).run(clampedBal, earnedInc, redeemedInc, expiredInc, acc.id);

  db.prepare(`UPDATE customers SET loyalty_points = ? WHERE id = ?`).run(clampedBal, params.customerId);
  db.prepare(`INSERT INTO loyalty_ledger (customer_id, order_id, points_delta, reason) VALUES (?, NULL, ?, ?)`).run(params.customerId, actualDelta, params.reason);

  return { duplicate: false, transaction: db.prepare(`SELECT * FROM loyalty_transactions WHERE id = ?`).get(ins.lastInsertRowid) };
}

export function evaluateMembershipTierUpgrade(customerId: number, actorName = 'Loyalty Engine') {
  const cust = db.prepare(`SELECT id, customer_code, tier, total_spend_idr, visits_count FROM customers WHERE id = ?`).get(customerId) as
    | { id: number; customer_code: string; tier: string; total_spend_idr: number; visits_count: number }
    | undefined;
  if (!cust) return null;

  const tiers = db
    .prepare(`SELECT * FROM membership_tiers WHERE active = 1 ORDER BY rank_order DESC`)
    .all() as Array<{ tier_code: string; rank_order: number; min_annual_spend_idr: number; min_annual_visits: number }>;

  const currentRank = tierRank(cust.tier);
  // CORPORATE is assigned B2B manually or via high spend threshold; automatic upgrades move BRONZE -> SILVER -> GOLD
  for (const t of tiers) {
    if (t.tier_code === 'CORPORATE' && cust.tier !== 'CORPORATE') continue;
    if (t.rank_order > currentRank && cust.total_spend_idr >= t.min_annual_spend_idr && cust.visits_count >= t.min_annual_visits) {
      db.prepare(`UPDATE customers SET tier = ? WHERE id = ?`).run(t.tier_code, cust.id);
      db.prepare(`UPDATE loyalty_accounts SET tier_code = ? WHERE customer_id = ?`).run(t.tier_code, cust.id);
      logCrmAudit(actorName, 'SYSTEM', 'CRM_MEMBERSHIP_UPGRADED', 'customers', cust.customer_code, {
        fromTier: cust.tier,
        toTier: t.tier_code,
        totalSpendIdr: cust.total_spend_idr,
        visitsCount: cust.visits_count,
      });
      return { upgraded: true, fromTier: cust.tier, toTier: t.tier_code };
    }
  }
  return { upgraded: false, fromTier: cust.tier, toTier: cust.tier };
}

// Called from posEngine on order GL posting (replaces unguarded direct update!)
export function accrueOrderLoyaltyPoints(params: {
  customerId: number;
  orderId: number;
  orderNumber: string;
  netSalesIdr: number;
  totalIdr: number;
  earnRatePer10k: number;
  actorName: string;
}) {
  return db.transaction(() => {
    const cust = db.prepare(`SELECT id, tier FROM customers WHERE id = ?`).get(params.customerId) as { id: number; tier: string } | undefined;
    if (!cust) return null;

    const idemp = `order-earn-${params.orderId}`;
    const existing = db.prepare(`SELECT id FROM loyalty_transactions WHERE idempotency_key = ?`).get(idemp) as { id: number } | undefined;
    if (existing) return { duplicate: true, pointsEarned: 0 };

    const tierCfg = db.prepare(`SELECT points_multiplier FROM membership_tiers WHERE tier_code = ?`).get(cust.tier) as { points_multiplier: number } | undefined;
    const mult = tierCfg?.points_multiplier ?? 1.0;
    const basePts = Math.floor(params.netSalesIdr / 10000) * Math.max(1, params.earnRatePer10k);
    const earned = Math.round(basePts * mult);

    const estMargin = Math.round(params.netSalesIdr * 0.58);
    db.prepare(
      `UPDATE customers
       SET total_spend_idr = total_spend_idr + ?,
           visits_count = visits_count + 1,
           historical_contribution_idr = historical_contribution_idr + ?,
           last_order_at = datetime('now')
       WHERE id = ?`
    ).run(params.totalIdr, estMargin, params.customerId);

    if (earned > 0) {
      accrueLoyaltyPointsInternal({
        customerId: params.customerId,
        txType: 'EARN',
        pointsDelta: earned,
        referenceType: 'POS_ORDER',
        referenceId: params.orderNumber,
        idempotencyKey: idemp,
        reason: `Earned from ${params.orderNumber} (${mult}x ${cust.tier})`,
        actorName: params.actorName,
      });
    }

    const upgrade = evaluateMembershipTierUpgrade(params.customerId, params.actorName);
    return { duplicate: false, pointsEarned: earned, upgrade };
  })();
}

// Called from posEngine on refund!
export function reverseOrderLoyaltyPoints(params: {
  customerId: number;
  orderId: number;
  orderNumber: string;
  refundNumber: string;
  refundRatio: number;
  refundAmountIdr: number;
  actorName: string;
}) {
  return db.transaction(() => {
    const earnedTx = db
      .prepare(`SELECT COALESCE(SUM(points_delta), 0) as pts FROM loyalty_transactions WHERE customer_id = ? AND reference_id = ? AND tx_type = 'EARN'`)
      .get(params.customerId, params.orderNumber) as { pts: number };

    const ptsToReverse = Math.round((earnedTx.pts || 0) * Math.min(1, Math.max(0, params.refundRatio)));
    const estMarginRev = Math.round(params.refundAmountIdr * 0.58);
    db.prepare(
      `UPDATE customers
       SET total_spend_idr = MAX(0, total_spend_idr - ?),
           historical_contribution_idr = MAX(0, historical_contribution_idr - ?)
       WHERE id = ?`
    ).run(Math.round(params.refundAmountIdr), estMarginRev, params.customerId);

    if (ptsToReverse <= 0) return { pointsReversed: 0 };

    const res = accrueLoyaltyPointsInternal({
      customerId: params.customerId,
      txType: 'REVERSAL',
      pointsDelta: -ptsToReverse,
      referenceType: 'POS_REFUND',
      referenceId: params.refundNumber,
      idempotencyKey: `refund-rev-${params.refundNumber}`,
      reason: `Points reversal for refund ${params.refundNumber} on ${params.orderNumber}`,
      actorName: params.actorName,
    });
    return { pointsReversed: ptsToReverse, transaction: res?.transaction };
  })();
}

export function adjustOrBonusLoyaltyPoints(input: {
  customer_id: number;
  tx_type: 'BIRTHDAY_BONUS' | 'CAMPAIGN_BONUS' | 'ADMIN_ADJUST' | 'EXPIRE';
  points_delta: number;
  reason: string;
  idempotency_key?: string;
  actorName: string;
  actorRole: string;
}) {
  if (!isCrmPrivilegedRole(input.actorRole)) {
    throw makeErr(`Unauthorized loyalty point adjustment: Role '${input.actorRole}' cannot adjust points directly`, 403);
  }
  if (!input.reason?.trim()) throw makeErr('Audit reason is required for loyalty adjustments', 400);
  const delta = Math.round(Number(input.points_delta || 0));
  if (delta === 0) throw makeErr('Points delta cannot be zero', 400);

  return db.transaction(() => {
    const res = accrueLoyaltyPointsInternal({
      customerId: input.customer_id,
      txType: input.tx_type,
      pointsDelta: delta,
      referenceType: 'CRM_ADMIN',
      referenceId: input.tx_type,
      idempotencyKey: input.idempotency_key || genCode('LKEY'),
      reason: input.reason.trim(),
      actorName: input.actorName,
    });
    logCrmAudit(input.actorName, input.actorRole, 'CRM_LOYALTY_ADJUSTED', 'loyalty_accounts', String(input.customer_id), {
      tx_type: input.tx_type,
      points_delta: delta,
      reason: input.reason,
    });
    return res;
  })();
}

export function redeemLoyaltyReward(input: {
  customer_id: number;
  reward_id: number;
  actorName: string;
  actorRole: string;
}) {
  return db.transaction(() => {
    const cust = db.prepare(`SELECT id, customer_code, name, tier, privacy_anonymized FROM customers WHERE id = ?`).get(input.customer_id) as
      | { id: number; customer_code: string; name: string; tier: string; privacy_anonymized: number }
      | undefined;
    if (!cust || cust.privacy_anonymized) throw makeErr('Active customer not found', 404);

    const reward = db.prepare(`SELECT * FROM reward_catalog WHERE id = ? AND active = 1`).get(input.reward_id) as
      | {
          id: number;
          reward_code: string;
          reward_name: string;
          category: string;
          points_required: number;
          monetary_value_idr: number;
          min_tier_code: string;
          stock_remaining: number;
          valid_days: number;
        }
      | undefined;
    if (!reward) throw makeErr('Reward not found or inactive', 404);
    if (reward.stock_remaining <= 0) throw makeErr(`Reward '${reward.reward_name}' is out of stock`, 409);
    if (tierRank(cust.tier) < tierRank(reward.min_tier_code)) {
      throw makeErr(`Reward requires minimum ${reward.min_tier_code} tier (customer is ${cust.tier})`, 403);
    }

    const rdmCode = genCode('RDM');
    const vchCode = genCode('VCH-RWD');
    const expiresAt = new Date(Date.now() + reward.valid_days * 86400000).toISOString().slice(0, 10);

    const txRes = accrueLoyaltyPointsInternal({
      customerId: cust.id,
      txType: 'REDEEM',
      pointsDelta: -reward.points_required,
      referenceType: 'REWARD_REDEMPTION',
      referenceId: rdmCode,
      idempotencyKey: `redeem-${rdmCode}`,
      reason: `Redeemed reward: ${reward.reward_name}`,
      actorName: input.actorName,
    });

    const acc = ensureLoyaltyAccount(cust.id);
    const rdmIns = db
      .prepare(
        `INSERT INTO reward_redemptions (redemption_code, customer_id, loyalty_account_id, reward_id, loyalty_tx_id, voucher_code, points_spent, status, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ISSUED', ?)`
      )
      .run(rdmCode, cust.id, acc.id, reward.id, (txRes?.transaction as { id: number } | undefined)?.id ?? null, vchCode, reward.points_required, expiresAt);

    db.prepare(`UPDATE reward_catalog SET stock_remaining = stock_remaining - 1 WHERE id = ?`).run(reward.id);

    const vchIns = db
      .prepare(
        `INSERT INTO crm_vouchers (voucher_code, customer_id, reward_redemption_id, voucher_type, discount_type, discount_value, min_purchase_idr, max_uses, expires_at, status, issued_by)
         VALUES (?, ?, ?, 'REWARD', 'FIXED', ?, 0, 1, ?, 'ACTIVE', ?)`
      )
      .run(vchCode, cust.id, rdmIns.lastInsertRowid, reward.monetary_value_idr, expiresAt, input.actorName);

    logCrmAudit(input.actorName, input.actorRole, 'CRM_REWARD_REDEEMED', 'reward_redemptions', rdmCode, {
      customer_code: cust.customer_code,
      reward_code: reward.reward_code,
      points_spent: reward.points_required,
      voucher_code: vchCode,
    });

    return {
      redemption: db.prepare(`SELECT * FROM reward_redemptions WHERE id = ?`).get(rdmIns.lastInsertRowid),
      voucher: db.prepare(`SELECT * FROM crm_vouchers WHERE id = ?`).get(vchIns.lastInsertRowid),
    };
  })();
}

// ============================================================================
// 3. PROMOTION & VOUCHER ENGINE (STACKING, ELIGIBILITY, APPROVAL)
// ============================================================================
export function createPromotionCampaign(input: {
  promo_code: string;
  campaign_name: string;
  promo_type: 'PERCENTAGE' | 'FIXED' | 'BOGO' | 'COMBO' | 'BUNDLE';
  discount_value: number;
  max_discount_idr?: number;
  min_purchase_idr?: number;
  outlet_id?: number | null;
  channel_code?: string;
  member_only?: boolean;
  allowed_tiers?: string[];
  product_ids?: number[];
  stackable?: boolean;
  stack_priority?: number;
  usage_limit_total?: number;
  usage_limit_per_customer?: number;
  valid_from?: string;
  valid_until?: string;
  valid_hours_start?: string;
  valid_hours_end?: string;
  actorName: string;
  actorRole: string;
}) {
  if (!isCrmManagerOrAbove(input.actorRole)) {
    throw makeErr(`Role '${input.actorRole}' cannot create promotion campaigns`, 403);
  }
  const code = String(input.promo_code || '').trim().toUpperCase();
  if (!code || !input.campaign_name?.trim()) throw makeErr('Promo code and campaign name are required', 400);

  const autoApprove = isCrmPrivilegedRole(input.actorRole);
  const approvalStatus = autoApprove ? 'APPROVED' : 'PENDING_APPROVAL';

  return db.transaction(() => {
    let linkedPromoId: number | null = null;
    if (autoApprove && (input.promo_type === 'PERCENTAGE' || input.promo_type === 'FIXED')) {
      const existingP = db.prepare(`SELECT id FROM promotions WHERE UPPER(promo_code) = ?`).get(code) as { id: number } | undefined;
      if (existingP) {
        linkedPromoId = existingP.id;
      } else {
        const pct = input.promo_type === 'PERCENTAGE' ? input.discount_value : Math.min(30, Math.round((input.discount_value / 100000) * 100));
        linkedPromoId = Number(
          db
            .prepare(
              `INSERT INTO promotions (name, channel_code, discount_pct, incremental_tx_lift_pct, promo_cost_monthly_idr, promo_code, min_spend_idr, active)
               VALUES (?, ?, ?, 7.5, 2500000, ?, ?, 1)`
            )
            .run(input.campaign_name.trim(), input.channel_code === 'ALL' ? 'DINE_IN' : input.channel_code || 'DINE_IN', pct, code, input.min_purchase_idr || 0)
            .lastInsertRowid
        );
      }
    }

    const r = db
      .prepare(
        `INSERT INTO promotion_campaigns (
           promo_code, campaign_name, promo_type, discount_value, max_discount_idr, min_purchase_idr,
           outlet_id, channel_code, member_only, allowed_tiers_json, product_ids_json, stackable, stack_priority,
           usage_limit_total, usage_limit_per_customer, valid_from, valid_until, valid_hours_start, valid_hours_end,
           approval_status, approved_by, linked_promotion_id, active, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        input.campaign_name.trim(),
        input.promo_type,
        Number(input.discount_value || 0),
        Number(input.max_discount_idr || 0),
        Number(input.min_purchase_idr || 0),
        input.outlet_id ?? null,
        input.channel_code || 'ALL',
        input.member_only ? 1 : 0,
        JSON.stringify(input.allowed_tiers || []),
        JSON.stringify(input.product_ids || []),
        input.stackable ? 1 : 0,
        Number(input.stack_priority || 10),
        Number(input.usage_limit_total || 500),
        Number(input.usage_limit_per_customer || 5),
        input.valid_from || '2026-01-01',
        input.valid_until || '2026-12-31',
        input.valid_hours_start || '00:00',
        input.valid_hours_end || '23:59',
        approvalStatus,
        autoApprove ? input.actorName : '',
        linkedPromoId,
        autoApprove ? 1 : 0,
        input.actorName
      );

    logCrmAudit(input.actorName, input.actorRole, 'CRM_PROMOTION_CREATED', 'promotion_campaigns', code, {
      promo_type: input.promo_type,
      approvalStatus,
      stackable: Boolean(input.stackable),
    });
    return db.prepare(`SELECT * FROM promotion_campaigns WHERE id = ?`).get(r.lastInsertRowid);
  })();
}

export function decidePromotionCampaign(campaignId: number, decision: 'APPROVE' | 'REJECT', actorName: string, actorRole: string) {
  if (!isCrmPrivilegedRole(actorRole)) {
    throw makeErr(`Role '${actorRole}' cannot approve promotion campaigns`, 403);
  }
  const camp = db.prepare(`SELECT * FROM promotion_campaigns WHERE id = ?`).get(campaignId) as
    | { id: number; promo_code: string; created_by: string; approval_status: string }
    | undefined;
  if (!camp) throw makeErr('Promotion campaign not found', 404);
  if (camp.created_by === actorName) {
    throw makeErr('Segregation of Duties violation: campaign creator cannot approve their own promotion', 403);
  }
  const nextStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  db.prepare(`UPDATE promotion_campaigns SET approval_status = ?, approved_by = ?, active = ? WHERE id = ?`).run(
    nextStatus,
    actorName,
    decision === 'APPROVE' ? 1 : 0,
    campaignId
  );
  logCrmAudit(actorName, actorRole, `CRM_PROMOTION_${nextStatus}`, 'promotion_campaigns', camp.promo_code, {});
  return db.prepare(`SELECT * FROM promotion_campaigns WHERE id = ?`).get(campaignId);
}

export function issueCustomerVoucher(input: {
  customer_id?: number | null;
  campaign_id?: number | null;
  voucher_type: 'CAMPAIGN' | 'REWARD' | 'BIRTHDAY' | 'REFERRAL' | 'SERVICE_RECOVERY';
  discount_type: 'PERCENTAGE' | 'FIXED';
  discount_value: number;
  min_purchase_idr?: number;
  max_uses?: number;
  expires_at?: string;
  actorName: string;
  actorRole: string;
}) {
  if (!isCrmManagerOrAbove(input.actorRole)) {
    throw makeErr(`Role '${input.actorRole}' cannot issue vouchers`, 403);
  }
  const code = genCode('VCH');
  const exp = input.expires_at || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const r = db
    .prepare(
      `INSERT INTO crm_vouchers (voucher_code, campaign_id, customer_id, voucher_type, discount_type, discount_value, min_purchase_idr, max_uses, expires_at, status, issued_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
    )
    .run(
      code,
      input.campaign_id ?? null,
      input.customer_id ?? null,
      input.voucher_type,
      input.discount_type,
      Number(input.discount_value),
      Number(input.min_purchase_idr || 0),
      Number(input.max_uses || 1),
      exp,
      input.actorName
    );
  logCrmAudit(input.actorName, input.actorRole, 'CRM_VOUCHER_ISSUED', 'crm_vouchers', code, {
    customer_id: input.customer_id ?? null,
    voucher_type: input.voucher_type,
    discount_value: input.discount_value,
  });
  return db.prepare(`SELECT * FROM crm_vouchers WHERE id = ?`).get(r.lastInsertRowid);
}

export function evaluatePromotionsAndVoucher(params: {
  basket_subtotal_idr: number;
  outlet_id: number;
  channel_code: string;
  customer_id?: number | null;
  product_ids?: number[];
  promo_codes?: string[];
  voucher_code?: string;
  eval_date?: string;
  eval_time?: string;
}) {
  const subtotal = Math.max(0, Math.round(params.basket_subtotal_idr));
  const today = params.eval_date || new Date().toISOString().slice(0, 10);
  const hhmm = params.eval_time || new Date().toISOString().slice(11, 16);

  const cust = params.customer_id
    ? (db.prepare(`SELECT id, tier, privacy_anonymized FROM customers WHERE id = ?`).get(params.customer_id) as
        | { id: number; tier: string; privacy_anonymized: number }
        | undefined)
    : undefined;

  const codes = (params.promo_codes || []).map((c) => c.trim().toUpperCase()).filter(Boolean);
  const appliedPromos: Array<{ promo_code: string; campaign_name: string; promo_type: string; discount_idr: number }> = [];
  const rejectedReasons: string[] = [];

  let remaining = subtotal;

  if (codes.length > 0) {
    const camps = codes
      .map((c) => db.prepare(`SELECT * FROM promotion_campaigns WHERE UPPER(promo_code) = ?`).get(c) as
        | {
            id: number;
            promo_code: string;
            campaign_name: string;
            promo_type: string;
            discount_value: number;
            max_discount_idr: number;
            min_purchase_idr: number;
            outlet_id: number | null;
            channel_code: string;
            member_only: number;
            allowed_tiers_json: string;
            product_ids_json: string;
            stackable: number;
            stack_priority: number;
            usage_limit_total: number;
            used_count: number;
            valid_from: string;
            valid_until: string;
            valid_hours_start: string;
            valid_hours_end: string;
            approval_status: string;
            active: number;
          }
        | undefined)
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.stack_priority - b.stack_priority);

    if (camps.length !== codes.length) {
      const found = new Set(camps.map((c) => c.promo_code.toUpperCase()));
      const missing = codes.filter((c) => !found.has(c));
      throw makeErr(`Promo code(s) not found: ${missing.join(', ')}`, 404);
    }

    if (camps.length > 1 && camps.some((c) => !c.stackable)) {
      throw makeErr('Promotion stacking blocked: one or more selected promotions are marked non-stackable', 422);
    }

    for (const c of camps) {
      if (!c.active || c.approval_status !== 'APPROVED') {
        throw makeErr(`Promotion '${c.promo_code}' is not approved/active (${c.approval_status})`, 422);
      }
      if (today < c.valid_from || today > c.valid_until) {
        throw makeErr(`Promotion '${c.promo_code}' is outside valid date range (${c.valid_from} – ${c.valid_until})`, 422);
      }
      if (hhmm < c.valid_hours_start || hhmm > c.valid_hours_end) {
        throw makeErr(`Promotion '${c.promo_code}' only valid between ${c.valid_hours_start} and ${c.valid_hours_end}`, 422);
      }
      if (c.outlet_id && c.outlet_id !== params.outlet_id) {
        throw makeErr(`Promotion '${c.promo_code}' is restricted to another outlet`, 422);
      }
      if (c.channel_code !== 'ALL' && c.channel_code !== params.channel_code) {
        throw makeErr(`Promotion '${c.promo_code}' is restricted to channel ${c.channel_code}`, 422);
      }
      if (c.used_count >= c.usage_limit_total) {
        throw makeErr(`Promotion '${c.promo_code}' usage limit reached`, 422);
      }
      if (remaining < c.min_purchase_idr) {
        throw makeErr(`Promotion '${c.promo_code}' requires minimum purchase IDR ${c.min_purchase_idr.toLocaleString()}`, 422);
      }
      if (c.member_only && !cust) {
        throw makeErr(`Promotion '${c.promo_code}' is member-only; select a registered customer`, 422);
      }
      const allowedTiers = JSON.parse(c.allowed_tiers_json || '[]') as string[];
      if (allowedTiers.length > 0 && cust && !allowedTiers.includes(cust.tier)) {
        throw makeErr(`Promotion '${c.promo_code}' requires tier ${allowedTiers.join('/')}, customer is ${cust.tier}`, 422);
      }
      const reqProds = JSON.parse(c.product_ids_json || '[]') as number[];
      if (reqProds.length > 0 && params.product_ids && !params.product_ids.some((pid) => reqProds.includes(pid))) {
        throw makeErr(`Promotion '${c.promo_code}' requires an eligible product in cart`, 422);
      }

      let disc = 0;
      if (c.promo_type === 'PERCENTAGE') {
        disc = Math.round(remaining * (c.discount_value / 100));
        if (c.max_discount_idr > 0) disc = Math.min(disc, c.max_discount_idr);
      } else if (c.promo_type === 'FIXED' || c.promo_type === 'COMBO' || c.promo_type === 'BUNDLE') {
        disc = Math.round(c.discount_value);
      } else if (c.promo_type === 'BOGO') {
        disc = c.max_discount_idr > 0 ? Math.min(remaining, c.max_discount_idr) : Math.round(remaining * 0.5);
      }
      disc = Math.min(remaining, Math.max(0, disc));
      remaining -= disc;
      appliedPromos.push({ promo_code: c.promo_code, campaign_name: c.campaign_name, promo_type: c.promo_type, discount_idr: disc });
    }
  }

  let voucherApplied: { voucher_code: string; discount_idr: number } | null = null;
  if (params.voucher_code?.trim()) {
    const vc = params.voucher_code.trim().toUpperCase();
    const v = db.prepare(`SELECT * FROM crm_vouchers WHERE UPPER(voucher_code) = ?`).get(vc) as
      | {
          id: number;
          voucher_code: string;
          customer_id: number | null;
          discount_type: string;
          discount_value: number;
          min_purchase_idr: number;
          max_uses: number;
          uses_count: number;
          expires_at: string;
          status: string;
        }
      | undefined;
    if (!v) throw makeErr(`Voucher '${vc}' not found`, 404);
    if (v.status !== 'ACTIVE' || v.uses_count >= v.max_uses) throw makeErr(`Voucher '${vc}' is already redeemed or inactive`, 422);
    if (today > v.expires_at) throw makeErr(`Voucher '${vc}' expired on ${v.expires_at}`, 422);
    if (v.customer_id && cust && v.customer_id !== cust.id) throw makeErr(`Voucher '${vc}' belongs to another customer`, 403);
    if (subtotal < v.min_purchase_idr) throw makeErr(`Voucher '${vc}' requires minimum spend IDR ${v.min_purchase_idr.toLocaleString()}`, 422);

    const vDisc = v.discount_type === 'PERCENTAGE' ? Math.round(remaining * (v.discount_value / 100)) : Math.round(v.discount_value);
    const clampedV = Math.min(remaining, Math.max(0, vDisc));
    remaining -= clampedV;
    voucherApplied = { voucher_code: v.voucher_code, discount_idr: clampedV };
  }

  return {
    subtotal_idr: subtotal,
    total_discount_idr: subtotal - remaining,
    net_after_promo_idr: remaining,
    applied_promotions: appliedPromos,
    applied_voucher: voucherApplied,
    rejected_reasons: rejectedReasons,
  };
}

// ============================================================================
// 4. DETERMINISTIC RFM SEGMENTATION & CLV ENGINE
// ============================================================================
function scoreQuintileAsc(val: number, sortedAsc: number[]): number {
  if (sortedAsc.length <= 1) return 3;
  const idx = sortedAsc.findIndex((x) => x >= val);
  const rankPct = idx === -1 ? 1 : idx / Math.max(1, sortedAsc.length - 1);
  return Math.min(5, Math.max(1, Math.ceil((rankPct + 0.0001) * 5)));
}

export function recomputeRfmSegments(refDate = '2026-12-10') {
  return db.transaction(() => {
    const custs = db
      .prepare(`SELECT id, total_spend_idr, visits_count, last_order_at, created_at FROM customers WHERE active = 1 AND privacy_anonymized = 0`)
      .all() as Array<{ id: number; total_spend_idr: number; visits_count: number; last_order_at: string; created_at: string }>;
    if (custs.length === 0) return { segmented: 0 };

    const refMs = new Date(`${refDate}T23:59:59Z`).getTime();
    const metrics = custs.map((c) => {
      const lastStr = c.last_order_at || c.created_at;
      const lastMs = new Date(lastStr.includes('T') ? lastStr : `${lastStr.replace(' ', 'T')}Z`).getTime();
      const recencyDays = Math.max(0, Math.round((refMs - (Number.isFinite(lastMs) ? lastMs : refMs)) / 86400000));
      return {
        customerId: c.id,
        recencyDays,
        frequency: Math.max(0, c.visits_count || 0),
        monetary: Math.max(0, c.total_spend_idr || 0),
      };
    });

    const sortedFreq = [...metrics.map((m) => m.frequency)].sort((a, b) => a - b);
    const sortedMon = [...metrics.map((m) => m.monetary)].sort((a, b) => a - b);
    // For recency, fewer days ago = better (5)
    const sortedRecDesc = [...metrics.map((m) => m.recencyDays)].sort((a, b) => b - a);

    const segs = db.prepare(`SELECT * FROM customer_segments WHERE active = 1 ORDER BY priority_order ASC`).all() as Array<{
      id: number;
      segment_code: string;
      recency_min: number;
      recency_max: number;
      frequency_min: number;
      frequency_max: number;
      monetary_min: number;
      monetary_max: number;
    }>;
    const fallbackSeg = segs.find((s) => s.segment_code === 'HIBERNATING') ?? segs[segs.length - 1];

    db.prepare(`DELETE FROM customer_segment_members`).run();
    const insMem = db.prepare(`
      INSERT INTO customer_segment_members (segment_id, customer_id, rfm_r_score, rfm_f_score, rfm_m_score, rfm_composite, recency_days, order_frequency, monetary_value_idr, computed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    for (const m of metrics) {
      // Recency score 5 if <=7d, 4 if <=21d, 3 if <=45d, 2 if <=90d, 1 if >90d (blended with cohort rank)
      const rBand = m.recencyDays <= 7 ? 5 : m.recencyDays <= 21 ? 4 : m.recencyDays <= 45 ? 3 : m.recencyDays <= 90 ? 2 : 1;
      const rRank = scoreQuintileAsc(m.recencyDays, sortedRecDesc);
      const rScore = Math.max(1, Math.min(5, Math.round((rBand * 2 + rRank) / 3)));
      const fScore = m.frequency >= 12 ? 5 : m.frequency >= 6 ? 4 : m.frequency >= 3 ? 3 : m.frequency >= 2 ? 2 : Math.max(1, scoreQuintileAsc(m.frequency, sortedFreq));
      const mScore = scoreQuintileAsc(m.monetary, sortedMon);
      const composite = Number(((rScore + fScore + mScore) / 3).toFixed(2));

      const matched =
        segs.find(
          (s) =>
            rScore >= s.recency_min &&
            rScore <= s.recency_max &&
            fScore >= s.frequency_min &&
            fScore <= s.frequency_max &&
            mScore >= s.monetary_min &&
            mScore <= s.monetary_max
        ) ?? fallbackSeg;

      if (matched) {
        insMem.run(matched.id, m.customerId, rScore, fScore, mScore, composite, m.recencyDays, m.frequency, m.monetary);
      }
    }
    return { segmented: metrics.length };
  })();
}

export function updateSegmentRule(
  segmentId: number,
  patch: {
    recency_min?: number;
    recency_max?: number;
    frequency_min?: number;
    frequency_max?: number;
    monetary_min?: number;
    monetary_max?: number;
    auto_action?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!isCrmManagerOrAbove(actorRole)) throw makeErr(`Role '${actorRole}' cannot edit segment definitions`, 403);
  db.prepare(
    `UPDATE customer_segments
     SET recency_min = COALESCE(?, recency_min),
         recency_max = COALESCE(?, recency_max),
         frequency_min = COALESCE(?, frequency_min),
         frequency_max = COALESCE(?, frequency_max),
         monetary_min = COALESCE(?, monetary_min),
         monetary_max = COALESCE(?, monetary_max),
         auto_action = COALESCE(?, auto_action)
     WHERE id = ?`
  ).run(
    patch.recency_min ?? null,
    patch.recency_max ?? null,
    patch.frequency_min ?? null,
    patch.frequency_max ?? null,
    patch.monetary_min ?? null,
    patch.monetary_max ?? null,
    patch.auto_action ?? null,
    segmentId
  );
  recomputeRfmSegments();
  logCrmAudit(actorName, actorRole, 'CRM_SEGMENT_UPDATED', 'customer_segments', String(segmentId), patch);
  return db.prepare(`SELECT * FROM customer_segments WHERE id = ?`).get(segmentId);
}

// ============================================================================
// 5. FEEDBACK, COMPLAINTS & SERVICE RECOVERY
// ============================================================================
export function submitCustomerFeedback(input: {
  customer_id?: number | null;
  order_id?: number | null;
  outlet_id: number;
  rating: number;
  channel: 'POS' | 'QR_RECEIPT' | 'WHATSAPP' | 'WEB' | 'DELIVERY_APP';
  category: 'FOOD_QUALITY' | 'SPEED' | 'SERVICE' | 'CLEANLINESS' | 'VALUE';
  comment: string;
}) {
  const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating || 5))));
  const sentiment = rating >= 4 ? 'POSITIVE' : rating === 3 ? 'NEUTRAL' : 'NEGATIVE';
  const code = genCode('FBK');
  const r = db
    .prepare(
      `INSERT INTO customer_feedback (feedback_code, customer_id, order_id, outlet_id, rating, channel, category, comment, sentiment_label)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(code, input.customer_id ?? null, input.order_id ?? null, input.outlet_id, rating, input.channel, input.category, input.comment || '', sentiment);
  return db.prepare(`SELECT * FROM customer_feedback WHERE id = ?`).get(r.lastInsertRowid);
}

export function createCustomerComplaint(input: {
  customer_id?: number | null;
  order_id?: number | null;
  outlet_id: number;
  category: 'ORDER_ACCURACY' | 'FOOD_SAFETY' | 'WAIT_TIME' | 'BILLING_REFUND' | 'STAFF_SERVICE';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  subject: string;
  description: string;
  refund_request_idr?: number;
  actorName: string;
  actorRole: string;
}) {
  if (!input.subject?.trim()) throw makeErr('Complaint subject is required', 400);
  const code = genCode('CMP');
  const sla = input.severity === 'CRITICAL' ? 30 : input.severity === 'HIGH' ? 60 : 120;
  const esc = input.severity === 'CRITICAL' ? 3 : input.severity === 'HIGH' ? 2 : 1;
  const r = db
    .prepare(
      `INSERT INTO customer_complaints (complaint_code, customer_id, order_id, outlet_id, category, severity, subject, description, status, assigned_to, escalation_level, refund_request_idr, sla_target_minutes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      input.customer_id ?? null,
      input.order_id ?? null,
      input.outlet_id,
      input.category,
      input.severity,
      input.subject.trim(),
      input.description || '',
      esc >= 3 ? 'ESCALATED' : 'OPEN',
      esc >= 3 ? 'COO / Quality Lead' : 'Outlet Manager',
      esc,
      Math.max(0, Math.round(Number(input.refund_request_idr || 0))),
      sla
    );
  logCrmAudit(input.actorName, input.actorRole, 'CRM_COMPLAINT_CREATED', 'customer_complaints', code, { severity: input.severity, category: input.category });
  return db.prepare(`SELECT * FROM customer_complaints WHERE id = ?`).get(r.lastInsertRowid);
}

export function resolveCustomerComplaint(
  complaintId: number,
  input: {
    status: 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
    service_recovery_type: 'NONE' | 'APOLOGY' | 'VOUCHER' | 'PARTIAL_REFUND' | 'FULL_REFUND' | 'POINTS_COMP';
    recovery_value?: number;
    response_minutes?: number;
    resolution_notes: string;
    actorName: string;
    actorRole: string;
  }
) {
  if (!isCrmManagerOrAbove(input.actorRole)) throw makeErr(`Role '${input.actorRole}' cannot resolve escalated complaints`, 403);
  const cmp = db.prepare(`SELECT * FROM customer_complaints WHERE id = ?`).get(complaintId) as
    | { id: number; complaint_code: string; customer_id: number | null; escalation_level: number }
    | undefined;
  if (!cmp) throw makeErr('Complaint not found', 404);

  return db.transaction(() => {
    let voucherId: number | null = null;
    if (input.service_recovery_type === 'VOUCHER') {
      const v = issueCustomerVoucher({
        customer_id: cmp.customer_id,
        voucher_type: 'SERVICE_RECOVERY',
        discount_type: 'FIXED',
        discount_value: Math.max(15000, Number(input.recovery_value || 25000)),
        min_purchase_idr: 0,
        actorName: input.actorName,
        actorRole: input.actorRole,
      }) as { id: number };
      voucherId = v.id;
    } else if (input.service_recovery_type === 'POINTS_COMP' && cmp.customer_id) {
      accrueLoyaltyPointsInternal({
        customerId: cmp.customer_id,
        txType: 'CAMPAIGN_BONUS',
        pointsDelta: Math.max(25, Math.round(Number(input.recovery_value || 50))),
        referenceType: 'SERVICE_RECOVERY',
        referenceId: cmp.complaint_code,
        idempotencyKey: `cmp-pts-${cmp.complaint_code}`,
        reason: `Service recovery compensation for ${cmp.complaint_code}`,
        actorName: input.actorName,
      });
    }

    const nextEsc = input.status === 'ESCALATED' ? cmp.escalation_level + 1 : cmp.escalation_level;
    db.prepare(
      `UPDATE customer_complaints
       SET status = ?,
           escalation_level = ?,
           service_recovery_type = ?,
           recovery_voucher_id = COALESCE(?, recovery_voucher_id),
           response_minutes = COALESCE(?, response_minutes),
           resolution_notes = ?,
           resolved_at = CASE WHEN ? IN ('RESOLVED','CLOSED') THEN datetime('now') ELSE resolved_at END
       WHERE id = ?`
    ).run(
      input.status,
      nextEsc,
      input.service_recovery_type,
      voucherId,
      input.response_minutes ?? null,
      input.resolution_notes || '',
      input.status,
      complaintId
    );
    logCrmAudit(input.actorName, input.actorRole, 'CRM_COMPLAINT_UPDATED', 'customer_complaints', cmp.complaint_code, {
      status: input.status,
      service_recovery_type: input.service_recovery_type,
    });
    return db.prepare(`SELECT * FROM customer_complaints WHERE id = ?`).get(complaintId);
  })();
}

// ============================================================================
// 6. CONSENT MANAGEMENT, PROVIDER HANDSHAKE & MARKETING DISPATCH
// ============================================================================
export function updateCustomerConsent(
  customerId: number,
  channel: 'WHATSAPP' | 'EMAIL' | 'SMS' | 'PROMOTIONS' | 'DATA_PROCESSING',
  consentStatus: 'OPT_IN' | 'OPT_OUT',
  actorName: string,
  actorRole: string
) {
  const cust = db.prepare(`SELECT customer_code FROM customers WHERE id = ?`).get(customerId) as { customer_code: string } | undefined;
  if (!cust) throw makeErr('Customer not found', 404);
  db.prepare(
    `INSERT INTO customer_consents (customer_id, channel, consent_status, legal_basis, source, granted_at, revoked_at, updated_by, updated_at)
     VALUES (?, ?, ?, 'EXPLICIT_CONSENT', 'CRM_PORTAL', ?, ?, ?, datetime('now'))
     ON CONFLICT(customer_id, channel) DO UPDATE SET
       consent_status = excluded.consent_status,
       granted_at = CASE WHEN excluded.consent_status = 'OPT_IN' THEN datetime('now') ELSE customer_consents.granted_at END,
       revoked_at = CASE WHEN excluded.consent_status = 'OPT_OUT' THEN datetime('now') ELSE NULL END,
       updated_by = excluded.updated_by,
       updated_at = datetime('now')`
  ).run(customerId, channel, consentStatus, consentStatus === 'OPT_IN' ? new Date().toISOString() : null, consentStatus === 'OPT_OUT' ? new Date().toISOString() : null, actorName);

  logCrmAudit(actorName, actorRole, 'CRM_CONSENT_UPDATED', 'customers', cust.customer_code, { channel, consentStatus });
  return db.prepare(`SELECT * FROM customer_consents WHERE customer_id = ?`).all(customerId);
}

export function testCommProvider(providerId: number, endpointUrl: string, simulateReachable: boolean, actorName: string, actorRole: string) {
  if (!isCrmManagerOrAbove(actorRole)) throw makeErr(`Role '${actorRole}' cannot configure communication gateways`, 403);
  const prov = db.prepare(`SELECT * FROM crm_comm_providers WHERE id = ?`).get(providerId) as { id: number; provider_code: string } | undefined;
  if (!prov) throw makeErr('Communication provider not found', 404);
  const cleanUrl = String(endpointUrl || '').trim();
  if (simulateReachable && !cleanUrl.startsWith('https://')) {
    throw makeErr('Provider endpoint must use https:// TLS URL', 400);
  }
  const nextStatus = simulateReachable ? 'TESTED_OK' : 'DISCONNECTED';
  db.prepare(`UPDATE crm_comm_providers SET endpoint_url = ?, connection_status = ?, last_tested_at = datetime('now'), notes = ? WHERE id = ?`).run(
    cleanUrl,
    nextStatus,
    simulateReachable ? `Verified handshake at ${new Date().toISOString()}` : 'Probe failed; gateway disconnected.',
    providerId
  );
  logCrmAudit(actorName, actorRole, 'CRM_PROVIDER_TESTED', 'crm_comm_providers', prov.provider_code, { nextStatus });
  return db.prepare(`SELECT * FROM crm_comm_providers WHERE id = ?`).get(providerId);
}

export function dispatchMarketingCampaign(input: {
  campaign_id?: number | null;
  segment_id?: number | null;
  channel: 'WHATSAPP' | 'EMAIL' | 'SMS';
  message_template: string;
  require_live_provider?: boolean;
  actorName: string;
  actorRole: string;
}) {
  if (!isCrmManagerOrAbove(input.actorRole)) {
    throw makeErr(`Role '${input.actorRole}' cannot launch marketing campaigns`, 403);
  }

  const prov = db.prepare(`SELECT * FROM crm_comm_providers WHERE channel = ? LIMIT 1`).get(input.channel) as
    | { provider_code: string; connection_status: string }
    | undefined;
  if (input.require_live_provider && (!prov || prov.connection_status !== 'TESTED_OK')) {
    throw makeErr(`Provider '${prov?.provider_code || input.channel}' is ${prov?.connection_status || 'UNCONFIGURED'}. Test gateway connection before live dispatch.`, 409);
  }

  const targetCusts = input.segment_id
    ? (db
        .prepare(
          `SELECT c.id FROM customers c JOIN customer_segment_members m ON m.customer_id = c.id
           WHERE m.segment_id = ? AND c.active = 1 AND c.privacy_anonymized = 0`
        )
        .all(input.segment_id) as Array<{ id: number }>)
    : (db.prepare(`SELECT id FROM customers WHERE active = 1 AND privacy_anonymized = 0`).all() as Array<{ id: number }>);

  let consented = 0;
  let skippedOptOut = 0;
  for (const c of targetCusts) {
    const chCons = db
      .prepare(`SELECT consent_status FROM customer_consents WHERE customer_id = ? AND channel = ?`)
      .get(c.id, input.channel) as { consent_status: string } | undefined;
    const prCons = db
      .prepare(`SELECT consent_status FROM customer_consents WHERE customer_id = ? AND channel = 'PROMOTIONS'`)
      .get(c.id) as { consent_status: string } | undefined;
    if (chCons?.consent_status === 'OPT_IN' && prCons?.consent_status === 'OPT_IN') {
      consented++;
    } else {
      skippedOptOut++;
    }
  }

  if (consented === 0) {
    throw makeErr(`Marketing dispatch blocked: 0 opted-in recipients on ${input.channel} (${skippedOptOut} skipped due to opt-out)`, 422);
  }

  const code = genCode('MKT');
  const estConv = Math.max(1, Math.round(consented * 0.35));
  const estRev = estConv * 115000;
  const r = db
    .prepare(
      `INSERT INTO marketing_events (event_code, campaign_id, segment_id, channel, provider_code, audience_count, consented_count, skipped_opt_out_count, sent_count, converted_count, attributed_revenue_idr, status, scheduled_for, dispatched_at, message_template, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DISPATCHED', datetime('now'), datetime('now'), ?, ?)`
    )
    .run(
      code,
      input.campaign_id ?? null,
      input.segment_id ?? null,
      input.channel,
      prov?.provider_code || input.channel,
      targetCusts.length,
      consented,
      skippedOptOut,
      consented,
      estConv,
      estRev,
      input.message_template || 'Exclusive member promotion from NusaQSR!',
      input.actorName
    );
  logCrmAudit(input.actorName, input.actorRole, 'CRM_CAMPAIGN_DISPATCHED', 'marketing_events', code, {
    channel: input.channel,
    consented,
    skippedOptOut,
  });
  return db.prepare(`SELECT * FROM marketing_events WHERE id = ?`).get(r.lastInsertRowid);
}

// ============================================================================
// 7. CUSTOMER 360, PRIVACY EXPORT & ANONYMIZATION
// ============================================================================
export function getCustomer360(customerId: number, actorRole: string, unmaskPii = false) {
  const canUnmask = unmaskPii && isCrmManagerOrAbove(actorRole);
  const cust = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(customerId) as
    | {
        id: number;
        customer_code: string;
        name: string;
        phone: string;
        email: string;
        tier: string;
        loyalty_points: number;
        total_spend_idr: number;
        visits_count: number;
        birth_date: string;
        referral_code: string;
        acquisition_channel: string;
        acquisition_cost_idr: number;
        preferred_outlet_id: number | null;
        last_order_at: string;
        historical_contribution_idr: number;
        privacy_anonymized: number;
        created_at: string;
      }
    | undefined;
  if (!cust) throw makeErr('Customer not found', 404);

  const consents = db.prepare(`SELECT * FROM customer_consents WHERE customer_id = ?`).all(customerId);
  const orders = db
    .prepare(
      `SELECT so.id, so.order_number, so.channel_code, so.order_status, so.payment_status, so.total_idr, so.total_discount_idr, so.created_at, o.name as outlet_name
       FROM sales_orders so LEFT JOIN outlets o ON so.outlet_id = o.id
       WHERE so.customer_id = ? ORDER BY so.id DESC LIMIT 20`
    )
    .all(customerId);
  const favoriteProducts = db
    .prepare(
      `SELECT soi.sku, soi.product_name, SUM(soi.qty) as total_qty, SUM(soi.line_net_idr) as total_spend_idr
       FROM sales_order_items soi JOIN sales_orders so ON soi.order_id = so.id
       WHERE so.customer_id = ? AND so.order_status NOT IN ('CANCELLED','REFUNDED')
       GROUP BY soi.sku, soi.product_name ORDER BY total_qty DESC LIMIT 5`
    )
    .all(customerId);
  const loyaltyTx = db.prepare(`SELECT * FROM loyalty_transactions WHERE customer_id = ? ORDER BY id DESC LIMIT 25`).all(customerId);
  const vouchers = db.prepare(`SELECT * FROM crm_vouchers WHERE customer_id = ? ORDER BY id DESC`).all(customerId);
  const feedback = db.prepare(`SELECT * FROM customer_feedback WHERE customer_id = ? ORDER BY id DESC`).all(customerId);
  const complaints = db.prepare(`SELECT * FROM customer_complaints WHERE customer_id = ? ORDER BY id DESC`).all(customerId);
  const segment = db
    .prepare(
      `SELECT m.*, s.segment_code, s.segment_name, s.auto_action
       FROM customer_segment_members m JOIN customer_segments s ON m.segment_id = s.id
       WHERE m.customer_id = ?`
    )
    .get(customerId);

  const aov = cust.visits_count > 0 ? Math.round(cust.total_spend_idr / cust.visits_count) : 0;
  const histContribution = cust.historical_contribution_idr || Math.round(cust.total_spend_idr * 0.58);
  const monthlyFreqEst = Math.max(0.4, Math.min(8, cust.visits_count / 6));
  const monthlyChurnEst = cust.tier === 'CORPORATE' ? 0.04 : cust.tier === 'GOLD' ? 0.07 : cust.tier === 'SILVER' ? 0.11 : 0.16;
  const expectedMonths = Math.round(1 / monthlyChurnEst);
  const predictedClvIdr = Math.round(monthlyFreqEst * (aov || 85000) * 0.58 * expectedMonths);

  return {
    profile: {
      ...cust,
      phone_display: canUnmask ? cust.phone : maskPhone(cust.phone),
      email_display: canUnmask ? cust.email : maskEmail(cust.email),
      phone: undefined,
      email: undefined,
    },
    clvSummary: {
      historical_spend_idr: cust.total_spend_idr,
      historical_contribution_idr: histContribution,
      aov_idr: aov,
      predicted_monthly_freq: Number(monthlyFreqEst.toFixed(2)),
      predicted_retention_months: expectedMonths,
      estimated_future_clv_idr: predictedClvIdr,
      acquisition_cost_idr: cust.acquisition_cost_idr,
      ltv_to_cac_ratio: cust.acquisition_cost_idr > 0 ? Number((predictedClvIdr / cust.acquisition_cost_idr).toFixed(2)) : 0,
      note: 'Historical Customer Contribution tracks realized past net margin; Estimated Predictive CLV models forward discounted horizon (1 / monthly churn).',
    },
    segment,
    consents,
    orders,
    favoriteProducts,
    loyaltyTx,
    vouchers,
    feedback,
    complaints,
  };
}

export function exportCustomerDataPortability(customerId: number, actorName: string, actorRole: string) {
  if (!isCrmManagerOrAbove(actorRole)) throw makeErr(`Role '${actorRole}' cannot export customer PII`, 403);
  const payload = getCustomer360(customerId, actorRole, true);
  logCrmAudit(actorName, actorRole, 'CRM_PII_EXPORTED', 'customers', String(customerId), { scope: 'FULL_CUSTOMER_360' });
  return { exportedAt: new Date().toISOString(), governanceBasis: 'UU PDP No. 27/2022 Data Portability Export', ...payload };
}

export function anonymizeCustomerPii(customerId: number, reason: string, actorName: string, actorRole: string) {
  if (!isCrmPrivilegedRole(actorRole)) throw makeErr(`Role '${actorRole}' cannot anonymize customer records`, 403);
  const cust = db.prepare(`SELECT id, customer_code FROM customers WHERE id = ?`).get(customerId) as { id: number; customer_code: string } | undefined;
  if (!cust) throw makeErr('Customer not found', 404);

  return db.transaction(() => {
    db.prepare(
      `UPDATE customers
       SET name = ?, phone = '', email = '', phone_normalized = '', email_normalized = '', birth_date = '',
           privacy_anonymized = 1, anonymized_at = datetime('now'), active = 0, notes = ?
       WHERE id = ?`
    ).run(`Anonymized Guest (${cust.customer_code})`, `Anonymized: ${reason || 'Customer privacy request'}`, customerId);
    db.prepare(`DELETE FROM customer_identifiers WHERE customer_id = ?`).run(customerId);
    db.prepare(`UPDATE customer_consents SET consent_status = 'OPT_OUT', revoked_at = datetime('now'), updated_by = ? WHERE customer_id = ?`).run(actorName, customerId);
    logCrmAudit(actorName, actorRole, 'CRM_CUSTOMER_ANONYMIZED', 'customers', cust.customer_code, { reason });
    return { anonymized: true, customer_code: cust.customer_code };
  })();
}

// ============================================================================
// 8. OVERVIEW, ANALYTICS, MODULE HEALTH & 11 ACCEPTANCE TESTS
// ============================================================================
export function getCrmOverview(params: { outletId?: number | null; actorRole: string; unmaskPii?: boolean }) {
  const segCount = (db.prepare(`SELECT COUNT(*) as c FROM customer_segment_members`).get() as { c: number }).c;
  const custActiveCount = (db.prepare(`SELECT COUNT(*) as c FROM customers WHERE active = 1 AND privacy_anonymized = 0`).get() as { c: number }).c;
  if (custActiveCount > 0 && segCount === 0) {
    recomputeRfmSegments();
  }

  const canUnmask = Boolean(params.unmaskPii && isCrmManagerOrAbove(params.actorRole));
  const canManagePromos = isCrmManagerOrAbove(params.actorRole);
  const canAdminister = isCrmPrivilegedRole(params.actorRole);

  const rawCusts = db
    .prepare(
      `SELECT c.*, o.name as preferred_outlet_name, seg.segment_code, seg.segment_name, m.rfm_r_score, m.rfm_f_score, m.rfm_m_score, m.rfm_composite, m.recency_days
       FROM customers c
       LEFT JOIN outlets o ON c.preferred_outlet_id = o.id
       LEFT JOIN customer_segment_members m ON m.customer_id = c.id
       LEFT JOIN customer_segments seg ON m.segment_id = seg.id
       WHERE (? IS NULL OR c.preferred_outlet_id = ?)
       ORDER BY c.total_spend_idr DESC, c.id ASC`
    )
    .all(params.outletId ?? null, params.outletId ?? null) as Array<{
    id: number;
    customer_code: string;
    name: string;
    phone: string;
    email: string;
    tier: string;
    loyalty_points: number;
    total_spend_idr: number;
    visits_count: number;
    birth_date: string;
    referral_code: string;
    acquisition_channel: string;
    acquisition_cost_idr: number;
    preferred_outlet_id: number | null;
    preferred_outlet_name: string | null;
    last_order_at: string;
    historical_contribution_idr: number;
    privacy_anonymized: number;
    active: number;
    created_at: string;
    segment_code: string | null;
    segment_name: string | null;
    rfm_r_score: number | null;
    rfm_f_score: number | null;
    rfm_m_score: number | null;
    rfm_composite: number | null;
    recency_days: number | null;
  }>;

  const customers = rawCusts.map((c) => {
    const aov = c.visits_count > 0 ? Math.round(c.total_spend_idr / c.visits_count) : 0;
    const monthlyFreq = Math.max(0.4, Math.min(8, c.visits_count / 6));
    const churn = c.tier === 'CORPORATE' ? 0.04 : c.tier === 'GOLD' ? 0.07 : c.tier === 'SILVER' ? 0.11 : 0.16;
    const estClv = c.privacy_anonymized ? 0 : Math.round(monthlyFreq * (aov || 85000) * 0.58 * (1 / churn));
    return {
      ...c,
      phone_display: canUnmask ? c.phone : maskPhone(c.phone),
      email_display: canUnmask ? c.email : maskEmail(c.email),
      phone: undefined,
      email: undefined,
      aov_idr: aov,
      estimated_future_clv_idr: estClv,
    };
  });

  const nonAnon = customers.filter((c) => !c.privacy_anonymized);
  const totalCustomers = nonAnon.length;
  const activeCustomers = nonAnon.filter((c) => (c.recency_days ?? 0) <= 45).length;
  const repeatCustomers = nonAnon.filter((c) => c.visits_count >= 2).length;
  const repeatPurchaseRatePct = totalCustomers > 0 ? Number(((repeatCustomers / totalCustomers) * 100).toFixed(1)) : 0;
  const totalSpend = nonAnon.reduce((s, c) => s + c.total_spend_idr, 0);
  const totalVisits = nonAnon.reduce((s, c) => s + c.visits_count, 0);
  const avgOrderValueIdr = totalVisits > 0 ? Math.round(totalSpend / totalVisits) : 0;
  const retentionRatePct = totalCustomers > 0 ? Number(((activeCustomers / totalCustomers) * 100).toFixed(1)) : 0;
  const churnRiskCount = nonAnon.filter((c) => ['AT_RISK', 'CANNOT_LOSE', 'HIBERNATING'].includes(c.segment_code || '')).length;
  const churnRatePct = totalCustomers > 0 ? Number(((churnRiskCount / totalCustomers) * 100).toFixed(1)) : 0;
  const loyaltyPointsOutstanding = nonAnon.reduce((s, c) => s + c.loyalty_points, 0);

  const mktSummary = db
    .prepare(`SELECT COALESCE(SUM(sent_count), 0) as sent, COALESCE(SUM(converted_count), 0) as conv FROM marketing_events`)
    .get() as { sent: number; conv: number };
  const campaignConversionPct = mktSummary.sent > 0 ? Number(((mktSummary.conv / mktSummary.sent) * 100).toFixed(1)) : 0;

  const rdmTotal = (db.prepare(`SELECT COUNT(*) as c FROM reward_redemptions`).get() as { c: number }).c;
  const vchTotal = (db.prepare(`SELECT COUNT(*) as c FROM crm_vouchers`).get() as { c: number }).c;
  const redemptionRatePct = vchTotal > 0 ? Number((((rdmTotal + (db.prepare(`SELECT COUNT(*) as c FROM crm_vouchers WHERE status = 'REDEEMED'`).get() as { c: number }).c) / Math.max(1, vchTotal)) * 100).toFixed(1)) : 0;

  const segments = db
    .prepare(
      `SELECT s.*, COUNT(m.id) as member_count, COALESCE(SUM(m.monetary_value_idr), 0) as total_monetary_idr
       FROM customer_segments s LEFT JOIN customer_segment_members m ON m.segment_id = s.id
       GROUP BY s.id ORDER BY s.priority_order ASC`
    )
    .all();

  const membershipTiers = db.prepare(`SELECT * FROM membership_tiers ORDER BY rank_order ASC`).all();
  const loyaltyTransactions = db
    .prepare(
      `SELECT lt.*, c.name as customer_name, c.customer_code
       FROM loyalty_transactions lt JOIN customers c ON lt.customer_id = c.id
       ORDER BY lt.id DESC LIMIT 40`
    )
    .all();
  const rewardCatalog = db
    .prepare(
      `SELECT rc.*, p.name as product_name
       FROM reward_catalog rc LEFT JOIN products p ON rc.product_id = p.id
       ORDER BY rc.points_required ASC`
    )
    .all();
  const rewardRedemptions = db
    .prepare(
      `SELECT rr.*, c.name as customer_name, rc.reward_name
       FROM reward_redemptions rr JOIN customers c ON rr.customer_id = c.id JOIN reward_catalog rc ON rr.reward_id = rc.id
       ORDER BY rr.id DESC LIMIT 30`
    )
    .all();
  const promotionCampaigns = db
    .prepare(
      `SELECT pc.*, o.name as outlet_name
       FROM promotion_campaigns pc LEFT JOIN outlets o ON pc.outlet_id = o.id
       ORDER BY pc.stack_priority ASC, pc.id DESC`
    )
    .all();
  const vouchers = db
    .prepare(
      `SELECT v.*, c.name as customer_name, c.customer_code
       FROM crm_vouchers v LEFT JOIN customers c ON v.customer_id = c.id
       ORDER BY v.id DESC LIMIT 40`
    )
    .all();
  const feedback = db
    .prepare(
      `SELECT cf.*, c.name as customer_name, o.name as outlet_name
       FROM customer_feedback cf LEFT JOIN customers c ON cf.customer_id = c.id JOIN outlets o ON cf.outlet_id = o.id
       ORDER BY cf.id DESC LIMIT 30`
    )
    .all();
  const complaints = db
    .prepare(
      `SELECT cc.*, c.name as customer_name, o.name as outlet_name, v.voucher_code as recovery_voucher_code
       FROM customer_complaints cc LEFT JOIN customers c ON cc.customer_id = c.id JOIN outlets o ON cc.outlet_id = o.id LEFT JOIN crm_vouchers v ON cc.recovery_voucher_id = v.id
       ORDER BY cc.id DESC LIMIT 30`
    )
    .all();
  const commProviders = db.prepare(`SELECT * FROM crm_comm_providers ORDER BY id ASC`).all();
  const marketingEvents = db
    .prepare(
      `SELECT me.*, pc.promo_code, pc.campaign_name, seg.segment_name
       FROM marketing_events me LEFT JOIN promotion_campaigns pc ON me.campaign_id = pc.id LEFT JOIN customer_segments seg ON me.segment_id = seg.id
       ORDER BY me.id DESC LIMIT 30`
    )
    .all();
  const consents = db
    .prepare(
      `SELECT cc.*, c.name as customer_name, c.customer_code
       FROM customer_consents cc JOIN customers c ON cc.customer_id = c.id
       ORDER BY cc.customer_id ASC, cc.channel ASC`
    )
    .all();

  const outlets = db.prepare(`SELECT id, code, name, city, status FROM outlets ORDER BY id ASC`).all();

  return {
    access: {
      actorRole: params.actorRole,
      canUnmask,
      canManagePromos,
      canAdminister,
    },
    kpis: {
      totalCustomers,
      activeCustomers,
      repeatPurchaseRatePct,
      avgOrderValueIdr,
      retentionRatePct,
      churnRiskCount,
      churnRatePct,
      loyaltyPointsOutstanding,
      campaignConversionPct,
      redemptionRatePct,
      totalHistoricalContributionIdr: nonAnon.reduce((s, c) => s + (c.historical_contribution_idr || 0), 0),
      totalEstimatedClvIdr: nonAnon.reduce((s, c) => s + c.estimated_future_clv_idr, 0),
    },
    customers,
    segments,
    membershipTiers,
    loyaltyTransactions,
    rewardCatalog,
    rewardRedemptions,
    promotionCampaigns,
    vouchers,
    feedback,
    complaints,
    commProviders,
    marketingEvents,
    consents,
    outlets,
  };
}

export function getCrmModuleHealth() {
  const totalCustomers = (db.prepare(`SELECT COUNT(*) as c FROM customers WHERE privacy_anonymized = 0`).get() as { c: number }).c;
  const dupPhones = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM (SELECT phone_normalized FROM customers WHERE phone_normalized != '' AND privacy_anonymized = 0 GROUP BY phone_normalized HAVING COUNT(*) > 1)`
      )
      .get() as { c: number }
  ).c;
  const accountBalanceMismatches = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM loyalty_accounts la JOIN customers c ON la.customer_id = c.id
         WHERE la.points_balance != c.loyalty_points`
      )
      .get() as { c: number }
  ).c;
  const ledgerMismatches = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM loyalty_accounts la
         WHERE la.points_balance != COALESCE((SELECT SUM(lt.points_delta) FROM loyalty_transactions lt WHERE lt.loyalty_account_id = la.id), 0)`
      )
      .get() as { c: number }
  ).c;
  const activeSegments = (db.prepare(`SELECT COUNT(*) as c FROM customer_segments WHERE active = 1`).get() as { c: number }).c;
  const openHighComplaints = (db.prepare(`SELECT COUNT(*) as c FROM customer_complaints WHERE status IN ('OPEN','ESCALATED') AND severity IN ('HIGH','CRITICAL')`).get() as { c: number }).c;

  const healthy = dupPhones === 0 && accountBalanceMismatches === 0 && ledgerMismatches === 0 && activeSegments >= 7;
  return {
    module: 'FEEF_CRM',
    status: healthy ? 'HEALTHY' : 'WARN',
    checkedAt: new Date().toISOString(),
    metrics: {
      totalCustomers,
      duplicatePhoneCount: dupPhones,
      accountBalanceMismatches,
      ledgerMismatches,
      activeSegments,
      openHighComplaints,
    },
  };
}

// ============================================================================
// 9. 11 SAVEPOINT-ISOLATED ACCEPTANCE TESTS (SECTION N)
// ============================================================================
export function runCrmAcceptanceSuite() {
  const results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }> = [];

  const runIsolated = (id: string, name: string, fn: () => string) => {
    const t0 = Date.now();
    const sp = `sp_crm_${id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    db.exec(`SAVEPOINT ${sp}`);
    try {
      const detail = fn();
      results.push({ id, name, status: 'PASS', detail, durationMs: Date.now() - t0 });
    } catch (err) {
      results.push({ id, name, status: 'FAIL', detail: err instanceof Error ? err.message : 'Test failed', durationMs: Date.now() - t0 });
    } finally {
      db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
      db.exec(`RELEASE SAVEPOINT ${sp}`);
    }
  };

  const firstOutletId = (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined)?.id ?? 1;

  runIsolated('CRM-01', 'Customer Registration & Controlled Phone Deduplication', () => {
    const reg = registerOrDeduplicateCustomer({
      name: 'Nadia Test',
      phone: '0812-7700-8899',
      email: 'nadia.test@mail.id',
      actorName: 'Hendra Wijaya',
      actorRole: 'OWNER',
    });
    const dup = registerOrDeduplicateCustomer({
      name: 'Nadia Duplicate',
      phone: '+6281277008899',
      actorName: 'Hendra Wijaya',
      actorRole: 'OWNER',
    });
    if (!dup.deduplicated || (dup.customer as { id: number }).id !== (reg.customer as { id: number }).id) {
      throw new Error('Normalized Indonesian phone did not deduplicate');
    }
    return `Matched +6281277008899 to 0812-7700-8899 (${(reg.customer as { customer_code: string }).customer_code})`;
  });

  runIsolated('CRM-02', 'Loyalty Points Accrual & Duplicate Accrual Prevention', () => {
    const reg = registerOrDeduplicateCustomer({ name: 'Accrual Test', phone: '081399110022', actorName: 'Hendra Wijaya', actorRole: 'OWNER' });
    const cid = (reg.customer as { id: number }).id;
    const first = accrueOrderLoyaltyPoints({ customerId: cid, orderId: 999001, orderNumber: 'SO-TEST-991', netSalesIdr: 100000, totalIdr: 110000, earnRatePer10k: 1, actorName: 'POS' });
    const dup = accrueOrderLoyaltyPoints({ customerId: cid, orderId: 999001, orderNumber: 'SO-TEST-991', netSalesIdr: 100000, totalIdr: 110000, earnRatePer10k: 1, actorName: 'POS' });
    if (!first || first.pointsEarned <= 0 || !dup?.duplicate) throw new Error('Duplicate order accrual guard failed');
    return `Accrued ${first.pointsEarned} pts once; repeat posting skipped via idempotency`;
  });

  runIsolated('CRM-03', 'Points Redemption & Reward Voucher Issuance', () => {
    const cust = db.prepare(`SELECT id, loyalty_points FROM customers WHERE loyalty_points >= 100 AND privacy_anonymized = 0 LIMIT 1`).get() as { id: number; loyalty_points: number };
    const reward = db.prepare(`SELECT id, points_required FROM reward_catalog WHERE points_required <= ? AND min_tier_code = 'BRONZE' LIMIT 1`).get(cust.loyalty_points) as { id: number; points_required: number };
    const res = redeemLoyaltyReward({ customer_id: cust.id, reward_id: reward.id, actorName: 'Hendra Wijaya', actorRole: 'OWNER' });
    const after = db.prepare(`SELECT loyalty_points FROM customers WHERE id = ?`).get(cust.id) as { loyalty_points: number };
    if (after.loyalty_points !== cust.loyalty_points - reward.points_required) throw new Error('Points balance mismatch after redemption');
    return `Redeemed ${reward.points_required} pts -> issued ${(res.voucher as { voucher_code: string }).voucher_code}`;
  });

  runIsolated('CRM-04', 'Order Refund Reverses Earned Loyalty Points Proportionally', () => {
    const reg = registerOrDeduplicateCustomer({ name: 'Refund Test', phone: '081511223344', actorName: 'Hendra Wijaya', actorRole: 'OWNER' });
    const cid = (reg.customer as { id: number }).id;
    accrueOrderLoyaltyPoints({ customerId: cid, orderId: 999002, orderNumber: 'SO-TEST-992', netSalesIdr: 200000, totalIdr: 220000, earnRatePer10k: 1, actorName: 'POS' });
    const rev = reverseOrderLoyaltyPoints({ customerId: cid, orderId: 999002, orderNumber: 'SO-TEST-992', refundNumber: 'RFD-TEST-992', refundRatio: 0.5, refundAmountIdr: 110000, actorName: 'Finance' });
    if (rev.pointsReversed !== 10) throw new Error(`Expected 10 pts reversed for 50% refund, got ${rev.pointsReversed}`);
    return `50% refund reversed ${rev.pointsReversed} of 20 earned pts cleanly`;
  });

  runIsolated('CRM-05', 'Automatic Membership Tier Upgrade on Spend & Visit Threshold', () => {
    const reg = registerOrDeduplicateCustomer({ name: 'Tier Upgrade Test', phone: '081822334455', tier: 'BRONZE', actorName: 'Hendra Wijaya', actorRole: 'OWNER' });
    const cid = (reg.customer as { id: number }).id;
    db.prepare(`UPDATE customers SET total_spend_idr = 900000, visits_count = 6 WHERE id = ?`).run(cid);
    const up = evaluateMembershipTierUpgrade(cid, 'CRM Test');
    if (!up?.upgraded || up.toTier !== 'SILVER') throw new Error('Expected upgrade BRONZE -> SILVER');
    return `Upgraded ${up.fromTier} -> ${up.toTier} automatically on spend/visit criteria`;
  });

  runIsolated('CRM-06', 'Promotion Stacking Rules & Non-Stackable Guard', () => {
    const goldCust = db.prepare(`SELECT id FROM customers WHERE tier = 'GOLD' LIMIT 1`).get() as { id: number };
    const stacked = evaluatePromotionsAndVoucher({
      basket_subtotal_idr: 150000,
      outlet_id: firstOutletId,
      channel_code: 'DINE_IN',
      customer_id: goldCust.id,
      promo_codes: ['WELCOME10', 'GOLD15K'],
    });
    if (stacked.applied_promotions.length !== 2 || stacked.total_discount_idr <= 0) throw new Error('Stackable promotions failed');
    let blockedNonStack = false;
    try {
      evaluatePromotionsAndVoucher({
        basket_subtotal_idr: 150000,
        outlet_id: firstOutletId,
        channel_code: 'DINE_IN',
        customer_id: goldCust.id,
        promo_codes: ['WELCOME10', 'COMBOSAVE20'],
      });
    } catch {
      blockedNonStack = true;
    }
    if (!blockedNonStack) throw new Error('Non-stackable promo should have been blocked');
    return `Stackable (WELCOME10+GOLD15K) saved IDR ${stacked.total_discount_idr.toLocaleString()}; non-stackable blocked`;
  });

  runIsolated('CRM-07', 'Voucher Minimum Spend & Ownership Eligibility Guard', () => {
    const cust1 = db.prepare(`SELECT id FROM customers WHERE privacy_anonymized = 0 ORDER BY id ASC LIMIT 1`).get() as { id: number };
    const vch = issueCustomerVoucher({
      customer_id: cust1.id,
      voucher_type: 'CAMPAIGN',
      discount_type: 'FIXED',
      discount_value: 20000,
      min_purchase_idr: 100000,
      actorName: 'Hendra Wijaya',
      actorRole: 'OWNER',
    }) as { voucher_code: string };

    let blockedMin = false;
    try {
      evaluatePromotionsAndVoucher({ basket_subtotal_idr: 60000, outlet_id: firstOutletId, channel_code: 'DINE_IN', customer_id: cust1.id, voucher_code: vch.voucher_code });
    } catch {
      blockedMin = true;
    }
    if (!blockedMin) throw new Error('Min spend check failed');
    const ok = evaluatePromotionsAndVoucher({ basket_subtotal_idr: 120000, outlet_id: firstOutletId, channel_code: 'DINE_IN', customer_id: cust1.id, voucher_code: vch.voucher_code });
    if (ok.applied_voucher?.discount_idr !== 20000) throw new Error('Voucher discount mismatch');
    return `Voucher ${vch.voucher_code} blocked <100k and applied IDR 20,000 on 120k basket`;
  });

  runIsolated('CRM-08', 'Deterministic RFM Segmentation & CLV Separation', () => {
    const r = recomputeRfmSegments();
    const cust = db.prepare(`SELECT id FROM customers WHERE privacy_anonymized = 0 LIMIT 1`).get() as { id: number };
    const c360 = getCustomer360(cust.id, 'OWNER', false);
    if (r.segmented === 0 || !c360.segment) throw new Error('RFM segmentation produced 0 members');
    if (c360.clvSummary.historical_contribution_idr === c360.clvSummary.estimated_future_clv_idr) {
      throw new Error('Historical contribution must stay distinct from estimated future CLV');
    }
    return `Segmented ${r.segmented} customers; Hist Margin ${c360.clvSummary.historical_contribution_idr.toLocaleString()} vs Pred CLV ${c360.clvSummary.estimated_future_clv_idr.toLocaleString()}`;
  });

  runIsolated('CRM-09', 'Customer Consent Opt-Out Blocks Marketing Dispatch', () => {
    db.prepare(`UPDATE customer_consents SET consent_status = 'OPT_OUT' WHERE channel = 'SMS'`).run();
    let blocked = false;
    try {
      dispatchMarketingCampaign({ channel: 'SMS', message_template: 'Flash promo!', actorName: 'Nadya Putri', actorRole: 'MANAGEMENT' });
    } catch {
      blocked = true;
    }
    if (!blocked) throw new Error('SMS campaign should block when 0 customers opted in');
    return 'Zero-consent SMS dispatch blocked with 422 compliance guard';
  });

  runIsolated('CRM-10', 'Campaign Attribution & Unconfigured Comm Provider Guard', () => {
    let blockedUnconfigured = false;
    try {
      dispatchMarketingCampaign({
        channel: 'WHATSAPP',
        message_template: 'VIP offer',
        require_live_provider: true,
        actorName: 'Nadya Putri',
        actorRole: 'MANAGEMENT',
      });
    } catch {
      blockedUnconfigured = true;
    }
    if (!blockedUnconfigured) throw new Error('Unconfigured WhatsApp provider must not execute live dispatch');
    const prov = db.prepare(`SELECT id FROM crm_comm_providers WHERE channel = 'WHATSAPP' LIMIT 1`).get() as { id: number };
    testCommProvider(prov.id, 'https://graph.facebook.com/v20.0/wa-biz', true, 'Hendra Wijaya', 'OWNER');
    const ev = dispatchMarketingCampaign({
      channel: 'WHATSAPP',
      message_template: 'VIP offer tested',
      require_live_provider: true,
      actorName: 'Hendra Wijaya',
      actorRole: 'OWNER',
    }) as { event_code: string; sent_count: number; skipped_opt_out_count: number };
    return `Blocked unconfigured gateway first; after handshake sent ${ev.sent_count} (${ev.skipped_opt_out_count} opted-out skipped)`;
  });

  runIsolated('CRM-11', 'Role-Based PII Minimization, Data Export & Anonymized Deletion', () => {
    const cust = db.prepare(`SELECT id FROM customers WHERE privacy_anonymized = 0 LIMIT 1`).get() as { id: number };
    const cashierView = getCustomer360(cust.id, 'CASHIER', true);
    if (!cashierView.profile.phone_display.includes('****')) throw new Error('Cashier must never unmask customer PII');
    const exp = exportCustomerDataPortability(cust.id, 'Hendra Wijaya', 'OWNER');
    if (!exp.exportedAt) throw new Error('Export failed');
    const anon = anonymizeCustomerPii(cust.id, 'UU PDP Art. 8 erasure test', 'Hendra Wijaya', 'OWNER');
    if (!anon.anonymized) throw new Error('Anonymization failed');
    return `Cashier masked (${cashierView.profile.phone_display}); OWNER exported & anonymized ${anon.customer_code}`;
  });

  const passed = results.filter((r) => r.status === 'PASS').length;
  return {
    module: 'FEEF_CRM',
    passed,
    total: results.length,
    allPassed: passed === results.length,
    executedAt: new Date().toISOString(),
    results,
  };
}
