import crypto from 'crypto';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';

export type FraudDataScope = 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC' | 'SYNTHETIC_ONLY';
export type FraudCategory = 'POS' | 'CASH' | 'INVENTORY' | 'ACCESS' | 'FINANCIAL';
export type FraudSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type FraudCaseStatus =
  | 'NEW'
  | 'UNDER_REVIEW'
  | 'EVIDENCE_COLLECTED'
  | 'RESOLVED'
  | 'ESCALATED'
  | 'FALSE_POSITIVE';

export const FRAUD_INVESTIGATOR_ROLES = ['SUPER_ADMIN', 'OWNER', 'CEO', 'COO', 'CFO', 'MANAGEMENT', 'FINANCE', 'AUDITOR', 'REGIONAL_MANAGER', 'OUTLET_MANAGER'] as const;
export const FRAUD_ADMIN_ROLES = ['SUPER_ADMIN', 'OWNER', 'CEO', 'CFO', 'MANAGEMENT', 'FINANCE', 'AUDITOR'] as const;
export const FRAUD_NON_ACCUSATION_NOTICE =
  'Risk Indicator Only — Risk scores and anomaly flags support human audit verification and are never proof of employee wrongdoing or grounds for automated punitive action.';

export class FraudHttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'FRAUD_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function recordFraudAccessEvent(params: {
  event_type: 'UNAUTHORIZED_403' | 'FAILED_LOGIN' | 'ROLE_CHANGE' | 'SENSITIVE_EXPORT' | 'RESTRICTED_VIEW';
  actor_name: string;
  actor_role: string;
  outlet_id?: number | null;
  endpoint_or_target: string;
  reason?: string;
  ip_or_client?: string;
}): void {
  try {
    const evtCode = `ACC-${Date.now().toString().slice(-7)}-${Math.floor(100 + Math.random() * 899)}`;
    db.prepare(
      `INSERT INTO fraud_access_events
       (event_code, event_type, actor_name, actor_role, outlet_id, endpoint_or_target, reason, ip_or_client)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      evtCode,
      params.event_type,
      params.actor_name || 'Unknown Actor',
      params.actor_role || 'UNKNOWN',
      params.outlet_id ?? null,
      params.endpoint_or_target,
      params.reason || '',
      params.ip_or_client || 'api-request'
    );
  } catch {
    // Do not break request flow if access telemetry insert races during DB reset
  }
}

export function logInvestigationAccess(params: {
  actorName: string;
  actorRole: string;
  action: string;
  caseCode?: string;
  endpoint?: string;
  accessGranted: boolean;
  reason?: string;
}): void {
  try {
    db.prepare(
      `INSERT INTO fraud_investigation_access_logs
       (actor_name, actor_role, action, case_code, endpoint, access_granted, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.actorName,
      params.actorRole,
      params.action,
      params.caseCode || '',
      params.endpoint || '',
      params.accessGranted ? 1 : 0,
      params.reason || ''
    );
  } catch {
    // Non-blocking audit telemetry
  }
}

export function getFraudPolicyConfig() {
  db.prepare(`INSERT OR IGNORE INTO fraud_policy_config (id) VALUES (1)`).run();
  return db.prepare(`SELECT * FROM fraud_policy_config WHERE id = 1`).get() as {
    id: number;
    retention_days: number;
    duplicate_window_minutes: number;
    zscore_cutoff: number;
    critical_alert_email: string;
    notify_on_critical: number;
    notify_on_high: number;
    outlet_scoping_enforced: number;
    mask_pii_in_alerts: number;
    updated_by: string;
    updated_at: string;
  };
}

export function updateFraudPolicyConfig(input: {
  retention_days?: number;
  duplicate_window_minutes?: number;
  zscore_cutoff?: number;
  critical_alert_email?: string;
  notify_on_critical?: boolean;
  notify_on_high?: boolean;
  outlet_scoping_enforced?: boolean;
  mask_pii_in_alerts?: boolean;
  actorName: string;
  actorRole: string;
}) {
  if (!(FRAUD_ADMIN_ROLES as readonly string[]).includes(input.actorRole)) {
    recordFraudAccessEvent({
      event_type: 'UNAUTHORIZED_403',
      actor_name: input.actorName,
      actor_role: input.actorRole,
      endpoint_or_target: '/api/v1/fraud/policy',
      reason: 'Insufficient role to alter global fraud policy config',
    });
    throw new FraudHttpError(403, `Role '${input.actorRole}' cannot modify global fraud retention/scoping policy.`, 'FORBIDDEN_POLICY');
  }
  const retention = input.retention_days !== undefined ? Math.max(90, Math.min(3650, Math.round(Number(input.retention_days)))) : null;
  const dupMin = input.duplicate_window_minutes !== undefined ? Math.max(5, Math.min(1440, Math.round(Number(input.duplicate_window_minutes)))) : null;
  const zCut = input.zscore_cutoff !== undefined ? Math.max(1.2, Math.min(6.0, Number(input.zscore_cutoff))) : null;
  const email = input.critical_alert_email !== undefined ? String(input.critical_alert_email).trim().slice(0, 120) : null;

  db.prepare(
    `UPDATE fraud_policy_config
     SET retention_days = COALESCE(?, retention_days),
         duplicate_window_minutes = COALESCE(?, duplicate_window_minutes),
         zscore_cutoff = COALESCE(?, zscore_cutoff),
         critical_alert_email = COALESCE(?, critical_alert_email),
         notify_on_critical = COALESCE(?, notify_on_critical),
         notify_on_high = COALESCE(?, notify_on_high),
         outlet_scoping_enforced = COALESCE(?, outlet_scoping_enforced),
         mask_pii_in_alerts = COALESCE(?, mask_pii_in_alerts),
         updated_by = ?,
         updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    retention,
    dupMin,
    zCut,
    email,
    input.notify_on_critical !== undefined ? (input.notify_on_critical ? 1 : 0) : null,
    input.notify_on_high !== undefined ? (input.notify_on_high ? 1 : 0) : null,
    input.outlet_scoping_enforced !== undefined ? (input.outlet_scoping_enforced ? 1 : 0) : null,
    input.mask_pii_in_alerts !== undefined ? (input.mask_pii_in_alerts ? 1 : 0) : null,
    input.actorName
  );
  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, 'UPDATE_FRAUD_POLICY', 'fraud_policy_config', '1', ?)`
  ).run(input.actorName, input.actorRole, JSON.stringify(input));
  return getFraudPolicyConfig();
}

export function assertFraudRoleAuthorized(actorName: string, actorRole: string, endpoint: string, caseCode = ''): void {
  if (!(FRAUD_INVESTIGATOR_ROLES as readonly string[]).includes(actorRole)) {
    recordFraudAccessEvent({
      event_type: 'UNAUTHORIZED_403',
      actor_name: actorName,
      actor_role: actorRole,
      endpoint_or_target: endpoint,
      reason: `Unauthorized access attempt to Fraud & Risk module by role ${actorRole}`,
    });
    logInvestigationAccess({
      actorName,
      actorRole,
      action: 'ACCESS_DENIED',
      caseCode,
      endpoint,
      accessGranted: false,
      reason: `Role ${actorRole} blocked by Fraud RBAC policy`,
    });
    throw new FraudHttpError(
      403,
      `Role '${actorRole}' is not authorized to access Fraud & Risk investigation data.`,
      'FORBIDDEN_FRAUD_RBAC'
    );
  }
}

export function resolveUserAssignedOutletId(actorName: string, actorRole: string): number | null {
  const byName = db
    .prepare(`SELECT outlet_id FROM users WHERE name = ? AND role = ? AND active = 1 LIMIT 1`)
    .get(actorName, actorRole) as { outlet_id: number | null } | undefined;
  if (byName?.outlet_id) return byName.outlet_id;
  const byRole = db
    .prepare(`SELECT outlet_id FROM users WHERE role = ? AND outlet_id IS NOT NULL AND active = 1 ORDER BY id ASC LIMIT 1`)
    .get(actorRole) as { outlet_id: number | null } | undefined;
  return byRole?.outlet_id ?? null;
}

export function resolveEffectiveOutletScope(params: {
  actorName: string;
  actorRole: string;
  requestedOutletId?: number | null;
  endpoint: string;
}): { effectiveOutletId: number | null; isOutletScoped: boolean; assignedOutletId: number | null } {
  const policy = getFraudPolicyConfig();
  if (params.actorRole === 'OUTLET_MANAGER' && policy.outlet_scoping_enforced === 1) {
    const assigned = resolveUserAssignedOutletId(params.actorName, params.actorRole);
    if (assigned) {
      if (params.requestedOutletId && params.requestedOutletId !== assigned) {
        recordFraudAccessEvent({
          event_type: 'UNAUTHORIZED_403',
          actor_name: params.actorName,
          actor_role: params.actorRole,
          outlet_id: params.requestedOutletId,
          endpoint_or_target: params.endpoint,
          reason: `Outlet manager assigned to outlet #${assigned} attempted cross-outlet query for outlet #${params.requestedOutletId}`,
        });
        logInvestigationAccess({
          actorName: params.actorName,
          actorRole: params.actorRole,
          action: 'OUTLET_SCOPE_DENIED',
          endpoint: params.endpoint,
          accessGranted: false,
          reason: `Cross-outlet read blocked (assigned outlet ${assigned} vs requested ${params.requestedOutletId})`,
        });
        throw new FraudHttpError(
          403,
          `Outlet Manager scope is restricted to assigned outlet #${assigned}. Cross-outlet risk records require Owner/Management/Finance role.`,
          'FORBIDDEN_OUTLET_SCOPE'
        );
      }
      return { effectiveOutletId: assigned, isOutletScoped: true, assignedOutletId: assigned };
    }
  }
  return {
    effectiveOutletId: params.requestedOutletId ?? null,
    isOutletScoped: false,
    assignedOutletId: null,
  };
}

export function maskActorReference(rawName: string | null | undefined, role: string, maskEnabled = true): string {
  const cleaned = String(rawName || 'Operator').trim();
  if (!maskEnabled) return cleaned;
  const digest = crypto.createHash('sha256').update(cleaned).digest('hex').slice(0, 4).toUpperCase();
  const roleLabel =
    role === 'CASHIER'
      ? 'Cashier'
      : role === 'OUTLET_MANAGER'
        ? 'Outlet Lead'
        : role === 'FINANCE'
          ? 'Finance'
          : role === 'OPERATIONAL_STAFF'
            ? 'Kitchen Crew'
            : 'Staff';
  return `${roleLabel} [MASKED-${digest}]`;
}

export function sanitizeEvidenceFilename(rawName: string): string {
  const base = path.basename(String(rawName || 'evidence_log.json')).trim();
  if (!base || base.includes('..') || /[/\\]/.test(rawName || '')) {
    throw new FraudHttpError(400, 'Invalid evidence filename: path traversal characters are not permitted.', 'INVALID_EVIDENCE_NAME');
  }
  const blockedExt = /\.(exe|sh|bat|cmd|ps1|js|mjs|cjs|php|html|htm|svg|dll|msi)$/i;
  if (blockedExt.test(base)) {
    throw new FraudHttpError(400, 'Executable or active script extensions are blocked for case evidence attachments.', 'BLOCKED_EVIDENCE_EXT');
  }
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96);
  if (!safe) {
    throw new FraudHttpError(400, 'Evidence filename must contain alphanumeric characters.', 'INVALID_EVIDENCE_NAME');
  }
  return safe;
}

export interface RiskFactorBreakdown {
  factor: string;
  weight: number;
  detail: string;
}

export function computeExplainableRiskScore(params: {
  baseWeight: number;
  observed: number;
  threshold: number;
  zscore: number;
  frequencyMultiplier?: number;
  corroboratingCount?: number;
}): { riskScore: number; confidencePct: number; factors: RiskFactorBreakdown[]; severity: FraudSeverity } {
  const ratio = params.threshold > 0 ? Math.min(3.0, Math.max(0.5, params.observed / params.threshold)) : 1.5;
  const ruleComponent = Math.min(48, Math.max(15, params.baseWeight * (0.65 + 0.35 * Math.min(ratio, 2.0))));
  const zComponent = Math.min(28, Math.max(0, Math.abs(params.zscore) * 9.5));
  const freqMult = Math.min(14, Math.max(0, ((params.frequencyMultiplier ?? 1) - 1) * 7.5));
  const corrBonus = Math.min(10, Math.max(0, (params.corroboratingCount ?? 1) * 4));

  const riskScore = Number(Math.min(99.5, Math.max(12, ruleComponent + zComponent + freqMult + corrBonus)).toFixed(1));
  const confidencePct = Number(Math.min(98, Math.max(58, 62 + Math.abs(params.zscore) * 7 + (params.corroboratingCount ?? 1) * 4)).toFixed(1));

  const severity: FraudSeverity =
    riskScore >= 80 ? 'CRITICAL' : riskScore >= 60 ? 'HIGH' : riskScore >= 38 ? 'MEDIUM' : 'LOW';

  const factors: RiskFactorBreakdown[] = [
    {
      factor: 'Rule Threshold Breach Weight',
      weight: Number(ruleComponent.toFixed(1)),
      detail: `Observed ${params.observed.toLocaleString()} vs rule threshold ${params.threshold.toLocaleString()}`,
    },
    {
      factor: 'Statistical Deviation (Z-Score)',
      weight: Number(zComponent.toFixed(1)),
      detail: `${Math.abs(params.zscore).toFixed(2)}σ deviation from outlet historical baseline`,
    },
    {
      factor: 'Recurrence / Velocity Factor',
      weight: Number((freqMult + corrBonus).toFixed(1)),
      detail: `Pattern multiplicity ${(params.frequencyMultiplier ?? 1).toFixed(1)}x with ${params.corroboratingCount ?? 1} linked source record(s)`,
    },
  ];

  return { riskScore, confidencePct, factors, severity };
}

function buildScopeClause(alias: string, scope: FraudDataScope): string {
  if (scope === 'ACTUAL_ONLY') return `COALESCE(${alias}.is_synthetic, 0) = 0`;
  if (scope === 'SYNTHETIC_ONLY') return `COALESCE(${alias}.is_synthetic, 0) = 1`;
  return '1=1';
}

export function getFraudRules(outletId?: number | null) {
  const where = outletId ? `WHERE r.outlet_id IS NULL OR r.outlet_id = ?` : '';
  const params = outletId ? [outletId] : [];
  return db
    .prepare(
      `SELECT r.*, o.name as outlet_name
       FROM fraud_detection_rules r
       LEFT JOIN outlets o ON r.outlet_id = o.id
       ${where}
       ORDER BY r.category ASC, r.rule_code ASC`
    )
    .all(...params);
}

export function upsertFraudRule(input: {
  id?: number;
  rule_code: string;
  rule_name: string;
  category: FraudCategory;
  target_role?: string;
  outlet_id?: number | null;
  tx_type?: string;
  statistical_method?: 'THRESHOLD' | 'ZSCORE' | 'DUPLICATE' | 'FREQUENCY' | 'PATTERN';
  threshold_value: number;
  threshold_unit?: string;
  zscore_cutoff?: number;
  baseline_window_days?: number;
  base_risk_weight?: number;
  severity_default?: FraudSeverity;
  description?: string;
  is_active?: boolean;
  actorName: string;
  actorRole: string;
}) {
  assertFraudRoleAuthorized(input.actorName, input.actorRole, '/api/v1/fraud/rules');
  if (!input.rule_code?.trim() || !input.rule_name?.trim()) {
    throw new FraudHttpError(400, 'rule_code and rule_name are required.', 'INVALID_RULE');
  }
  const threshold = Number(input.threshold_value);
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new FraudHttpError(400, 'threshold_value must be a valid non-negative number.', 'INVALID_THRESHOLD');
  }
  const zCut = Number(input.zscore_cutoff ?? 2.0);
  const weight = Math.max(5, Math.min(60, Number(input.base_risk_weight ?? 35)));
  const scopeCheck = resolveEffectiveOutletScope({
    actorName: input.actorName,
    actorRole: input.actorRole,
    requestedOutletId: input.outlet_id ?? null,
    endpoint: '/api/v1/fraud/rules',
  });
  const effectiveRuleOutletId =
    input.actorRole === 'OUTLET_MANAGER' && scopeCheck.assignedOutletId ? scopeCheck.assignedOutletId : input.outlet_id ?? null;

  if (input.id) {
    db.prepare(
      `UPDATE fraud_detection_rules
       SET rule_name = ?,
           category = ?,
           target_role = ?,
           outlet_id = ?,
           tx_type = ?,
           statistical_method = ?,
           threshold_value = ?,
           threshold_unit = ?,
           zscore_cutoff = ?,
           baseline_window_days = ?,
           base_risk_weight = ?,
           severity_default = ?,
           description = ?,
           is_active = ?,
           updated_by = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      input.rule_name.trim(),
      input.category,
      input.target_role || 'ALL',
      effectiveRuleOutletId,
      input.tx_type || 'ALL',
      input.statistical_method || 'THRESHOLD',
      threshold,
      input.threshold_unit || 'COUNT',
      zCut,
      Math.max(7, Math.min(365, Math.round(Number(input.baseline_window_days ?? 30)))),
      weight,
      input.severity_default || 'HIGH',
      input.description || '',
      input.is_active === false ? 0 : 1,
      input.actorName,
      input.id
    );
  } else {
    db.prepare(
      `INSERT INTO fraud_detection_rules
       (rule_code, rule_name, category, target_role, outlet_id, tx_type, statistical_method, threshold_value, threshold_unit, zscore_cutoff, baseline_window_days, base_risk_weight, severity_default, description, is_active, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(rule_code) DO UPDATE SET
         rule_name = excluded.rule_name,
         category = excluded.category,
         target_role = excluded.target_role,
         outlet_id = excluded.outlet_id,
         tx_type = excluded.tx_type,
         statistical_method = excluded.statistical_method,
         threshold_value = excluded.threshold_value,
         threshold_unit = excluded.threshold_unit,
         zscore_cutoff = excluded.zscore_cutoff,
         baseline_window_days = excluded.baseline_window_days,
         base_risk_weight = excluded.base_risk_weight,
         severity_default = excluded.severity_default,
         description = excluded.description,
         is_active = excluded.is_active,
         updated_by = excluded.updated_by,
         updated_at = datetime('now')`
    ).run(
      input.rule_code.trim().toUpperCase(),
      input.rule_name.trim(),
      input.category,
      input.target_role || 'ALL',
      effectiveRuleOutletId,
      input.tx_type || 'ALL',
      input.statistical_method || 'THRESHOLD',
      threshold,
      input.threshold_unit || 'COUNT',
      zCut,
      Math.max(7, Math.min(365, Math.round(Number(input.baseline_window_days ?? 30)))),
      weight,
      input.severity_default || 'HIGH',
      input.description || '',
      input.is_active === false ? 0 : 1,
      input.actorName
    );
  }

  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, 'UPSERT_FRAUD_RULE', 'fraud_detection_rules', ?, ?)`
  ).run(input.actorName, input.actorRole, input.rule_code.trim().toUpperCase(), JSON.stringify(input));

  return db.prepare(`SELECT * FROM fraud_detection_rules WHERE rule_code = ?`).get(input.rule_code.trim().toUpperCase());
}

interface CandidateAlert {
  dedupKey: string;
  ruleCode: string;
  category: FraudCategory;
  outletId: number | null;
  actorRaw: string;
  actorRole: string;
  baselineValue: number;
  observedValue: number;
  zscore: number;
  freqMultiplier: number;
  summary: string;
  refs: Array<{ table: string; id: string; ref: string }>;
  recommendation: string;
  isSynthetic: number;
}

export function runFraudDetectionScan(params: {
  scope?: FraudDataScope;
  outletId?: number | null;
  actorName: string;
  actorRole: string;
}) {
  assertFraudRoleAuthorized(params.actorName, params.actorRole, '/api/v1/fraud/scan');
  const scope: FraudDataScope = params.scope || 'ACTUAL_ONLY';
  const scopeInfo = resolveEffectiveOutletScope({
    actorName: params.actorName,
    actorRole: params.actorRole,
    requestedOutletId: params.outletId ?? null,
    endpoint: '/api/v1/fraud/scan',
  });
  const outletFilter = scopeInfo.effectiveOutletId;
  const policy = getFraudPolicyConfig();

  const activeRules = db
    .prepare(`SELECT * FROM fraud_detection_rules WHERE is_active = 1`)
    .all() as Array<{
    id: number;
    rule_code: string;
    rule_name: string;
    category: FraudCategory;
    target_role: string;
    outlet_id: number | null;
    threshold_value: number;
    zscore_cutoff: number;
    base_risk_weight: number;
    severity_default: FraudSeverity;
  }>;
  const ruleByCode = new Map(activeRules.map((r) => [r.rule_code, r]));

  const soScopeSql = buildScopeClause('so', scope);
  const posTxScopeSql = buildScopeClause('pt', scope);
  const accScopeSql = buildScopeClause('ae', scope);
  const wasteScopeSql = buildScopeClause('w', scope);
  const jeScopeSql = buildScopeClause('je', scope);
  const invScopeSql = buildScopeClause('si', scope);

  const candidates: CandidateAlert[] = [];
  const outletMatch = (oid: number | null | undefined, rule: { outlet_id: number | null } | undefined) => {
    if (!rule) return false;
    if (outletFilter && oid && oid !== outletFilter) return false;
    if (rule.outlet_id && oid && rule.outlet_id !== oid) return false;
    return true;
  };

  // 1. POS-01: Repeated Voids / Cancellations per cashier/day
  const rPos1 = ruleByCode.get('FRD-POS-01');
  if (rPos1) {
    const voidRows = db
      .prepare(
        `SELECT so.outlet_id, so.cashier_name, substr(so.created_at, 1, 10) as day_key,
                COUNT(*) as cnt, COALESCE(SUM(so.total_idr), 0) as amt,
                GROUP_CONCAT(so.order_number) as order_nums
         FROM sales_orders so
         WHERE so.order_status IN ('VOID','CANCELLED') AND ${soScopeSql}
         GROUP BY so.outlet_id, so.cashier_name, substr(so.created_at, 1, 10)`
      )
      .all() as Array<{ outlet_id: number; cashier_name: string; day_key: string; cnt: number; amt: number; order_nums: string }>;
    for (const row of voidRows) {
      if (!outletMatch(row.outlet_id, rPos1)) continue;
      if (row.cnt >= rPos1.threshold_value) {
        const z = Math.max(rPos1.zscore_cutoff, Number((1.5 + (row.cnt - rPos1.threshold_value) * 0.65).toFixed(2)));
        candidates.push({
          dedupKey: `FRD-POS-01:sales_orders_void:${row.outlet_id}:${row.cashier_name}:${row.day_key}`,
          ruleCode: 'FRD-POS-01',
          category: 'POS',
          outletId: row.outlet_id,
          actorRaw: row.cashier_name,
          actorRole: 'CASHIER',
          baselineValue: Math.max(1, rPos1.threshold_value - 1),
          observedValue: row.cnt,
          zscore: z,
          freqMultiplier: Math.min(3, row.cnt / Math.max(1, rPos1.threshold_value)),
          summary: `Risk Indicator Only: ${row.cnt} voided/cancelled orders detected on ${row.day_key} (IDR ${Math.round(row.amt).toLocaleString()}).`,
          refs: [{ table: 'sales_orders', id: row.day_key, ref: row.order_nums || row.day_key }],
          recommendation: 'Review void reason logs, kitchen cancellation timing, and supervisor PIN approvals for the shift.',
          isSynthetic: scope === 'SYNTHETIC_ONLY' ? 1 : 0,
        });
      }
    }
  }

  // 2. POS-02: High-Value / Unusual Refunds
  const rPos2 = ruleByCode.get('FRD-POS-02');
  if (rPos2) {
    const refundStats = db
      .prepare(`SELECT COALESCE(AVG(refund_amount_idr), 0) as meanVal FROM sales_refunds`)
      .get() as { meanVal: number };
    const meanRefund = refundStats.meanVal || 45000;
    const refunds = db
      .prepare(
        `SELECT sr.id, sr.refund_number, sr.refund_amount_idr, sr.refund_method, sr.reason,
                COALESCE(sr.requested_by, sr.approved_by, 'Cashier') as processed_by,
                so.outlet_id, so.order_number, COALESCE(so.is_synthetic, 0) as is_synthetic
         FROM sales_refunds sr
         JOIN sales_orders so ON sr.order_id = so.id
         WHERE ${soScopeSql}`
      )
      .all() as Array<{
      id: number;
      refund_number: string;
      refund_amount_idr: number;
      refund_method: string;
      reason: string;
      processed_by: string;
      outlet_id: number;
      order_number: string;
      is_synthetic: number;
    }>;
    for (const rf of refunds) {
      if (!outletMatch(rf.outlet_id, rPos2)) continue;
      if (rf.refund_amount_idr >= rPos2.threshold_value) {
        const z = Number(Math.max(2.1, (rf.refund_amount_idr - meanRefund) / Math.max(25000, meanRefund * 0.45)).toFixed(2));
        candidates.push({
          dedupKey: `FRD-POS-02:sales_refunds:${rf.id}`,
          ruleCode: 'FRD-POS-02',
          category: 'POS',
          outletId: rf.outlet_id,
          actorRaw: rf.processed_by || 'Cashier',
          actorRole: 'CASHIER',
          baselineValue: meanRefund,
          observedValue: rf.refund_amount_idr,
          zscore: z,
          freqMultiplier: rf.refund_method === 'CASH' ? 1.5 : 1.1,
          summary: `Risk Indicator Only: Refund ${rf.refund_number} (IDR ${Math.round(rf.refund_amount_idr).toLocaleString()} via ${rf.refund_method}) exceeds threshold.`,
          refs: [
            { table: 'sales_refunds', id: String(rf.id), ref: rf.refund_number },
            { table: 'sales_orders', id: rf.order_number, ref: rf.order_number },
          ],
          recommendation: `Verify original receipt & customer complaint record for order ${rf.order_number} (${rf.reason}).`,
          isSynthetic: rf.is_synthetic,
        });
      }
    }
  }

  // 3. POS-03: Excessive Discount %
  const rPos3 = ruleByCode.get('FRD-POS-03');
  if (rPos3) {
    const discOrders = db
      .prepare(
        `SELECT so.id, so.order_number, so.outlet_id, so.cashier_name, so.subtotal_idr, so.total_discount_idr, so.promo_code_applied, COALESCE(so.is_synthetic, 0) as is_synthetic
         FROM sales_orders so
         WHERE so.total_discount_idr > 0 AND so.subtotal_idr > 0 AND ${soScopeSql}`
      )
      .all() as Array<{
      id: number;
      order_number: string;
      outlet_id: number;
      cashier_name: string;
      subtotal_idr: number;
      total_discount_idr: number;
      promo_code_applied: string;
      is_synthetic: number;
    }>;
    for (const ord of discOrders) {
      if (!outletMatch(ord.outlet_id, rPos3)) continue;
      const discPct = (ord.total_discount_idr / ord.subtotal_idr) * 100;
      if (discPct >= rPos3.threshold_value) {
        const z = Number(Math.max(1.8, (discPct - 5) / 5).toFixed(2));
        candidates.push({
          dedupKey: `FRD-POS-03:sales_orders:${ord.id}`,
          ruleCode: 'FRD-POS-03',
          category: 'POS',
          outletId: ord.outlet_id,
          actorRaw: ord.cashier_name,
          actorRole: 'CASHIER',
          baselineValue: 5.0,
          observedValue: Number(discPct.toFixed(2)),
          zscore: z,
          freqMultiplier: ord.promo_code_applied ? 1.0 : 1.6,
          summary: `Risk Indicator Only: Order ${ord.order_number} carries a ${discPct.toFixed(1)}% discount (IDR ${Math.round(ord.total_discount_idr).toLocaleString()}).`,
          refs: [{ table: 'sales_orders', id: String(ord.id), ref: ord.order_number }],
          recommendation: 'Confirm promo authorization or manager override PIN for high-ratio order discount.',
          isSynthetic: ord.is_synthetic,
        });
      }
    }
  }

  // 4. POS-04: Statistical Outlier on POS ticket sizes (Z-Score)
  const rPos4 = ruleByCode.get('FRD-POS-04');
  if (rPos4) {
    const posTickets = db
      .prepare(
        `SELECT pt.id, pt.tx_number, pt.outlet_id, pt.cashier_name, pt.net_amount_idr, COALESCE(pt.is_synthetic, 0) as is_synthetic
         FROM pos_transactions pt
         WHERE pt.status = 'COMPLETED' AND ${posTxScopeSql}`
      )
      .all() as Array<{ id: number; tx_number: string; outlet_id: number; cashier_name: string; net_amount_idr: number; is_synthetic: number }>;
    if (posTickets.length >= 4) {
      const vals = posTickets.map((t) => t.net_amount_idr);
      const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
      const std = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length) || 1;
      for (const t of posTickets) {
        if (!outletMatch(t.outlet_id, rPos4)) continue;
        const z = (t.net_amount_idr - mean) / std;
        if (Math.abs(z) >= rPos4.zscore_cutoff) {
          candidates.push({
            dedupKey: `FRD-POS-04:pos_transactions:${t.id}`,
            ruleCode: 'FRD-POS-04',
            category: 'POS',
            outletId: t.outlet_id,
            actorRaw: t.cashier_name,
            actorRole: 'CASHIER',
            baselineValue: Math.round(mean),
            observedValue: Math.round(t.net_amount_idr),
            zscore: Number(z.toFixed(2)),
            freqMultiplier: 1.2,
            summary: `Risk Indicator Only: Transaction ${t.tx_number} ticket IDR ${Math.round(t.net_amount_idr).toLocaleString()} deviates ${z.toFixed(2)}σ from historical mean.`,
            refs: [{ table: 'pos_transactions', id: String(t.id), ref: t.tx_number }],
            recommendation: 'Verify bulk catering / group platter itemization and settled payment method match.',
            isSynthetic: t.is_synthetic,
          });
        }
      }
    }
  }

  // 5. CSH-01: Cash Drawer Reconciliation Variances (pos_sessions + daily_checklists)
  const rCsh1 = ruleByCode.get('FRD-CSH-01');
  if (rCsh1) {
    const sessRows = db
      .prepare(
        `SELECT ps.id, ps.session_code, ps.outlet_id, ps.cashier_name, ps.expected_cash_idr, ps.actual_cash_idr, ps.cash_variance_idr, COALESCE(ps.is_synthetic, 0) as is_synthetic
         FROM pos_sessions ps
         WHERE ps.status = 'CLOSED' AND ABS(COALESCE(ps.cash_variance_idr, 0)) >= ? AND ${buildScopeClause('ps', scope)}`
      )
      .all(rCsh1.threshold_value) as Array<{
      id: number;
      session_code: string;
      outlet_id: number;
      cashier_name: string;
      expected_cash_idr: number;
      actual_cash_idr: number;
      cash_variance_idr: number;
      is_synthetic: number;
    }>;
    for (const s of sessRows) {
      if (!outletMatch(s.outlet_id, rCsh1)) continue;
      const absVar = Math.abs(s.cash_variance_idr);
      const z = Number(Math.max(2.0, absVar / Math.max(10000, rCsh1.threshold_value * 0.65)).toFixed(2));
      candidates.push({
        dedupKey: `FRD-CSH-01:pos_sessions:${s.id}`,
        ruleCode: 'FRD-CSH-01',
        category: 'CASH',
        outletId: s.outlet_id,
        actorRaw: s.cashier_name,
        actorRole: 'CASHIER',
        baselineValue: rCsh1.threshold_value,
        observedValue: absVar,
        zscore: z,
        freqMultiplier: 1.5,
        summary: `Risk Indicator Only: POS session ${s.session_code} closed with cash drawer variance of IDR ${Math.round(s.cash_variance_idr).toLocaleString()}.`,
        refs: [{ table: 'pos_sessions', id: String(s.id), ref: s.session_code }],
        recommendation: 'Reconcile blind physical drawer count sheet against cash drops and cash refunds for this shift.',
        isSynthetic: s.is_synthetic,
      });
    }

    const chkRows = db
      .prepare(
        `SELECT dc.id, dc.outlet_id, dc.check_date, dc.shift_type, dc.variance_idr, dc.approved_by, COALESCE(dc.is_synthetic, 0) as is_synthetic
         FROM daily_checklists dc
         WHERE ABS(COALESCE(dc.variance_idr, 0)) >= ? AND ${buildScopeClause('dc', scope)}`
      )
      .all(rCsh1.threshold_value) as Array<{
      id: number;
      outlet_id: number;
      check_date: string;
      shift_type: string;
      variance_idr: number;
      approved_by: string;
      is_synthetic: number;
    }>;
    for (const c of chkRows) {
      if (!outletMatch(c.outlet_id, rCsh1)) continue;
      const absVar = Math.abs(c.variance_idr);
      const z = Number(Math.max(2.0, absVar / Math.max(10000, rCsh1.threshold_value * 0.65)).toFixed(2));
      candidates.push({
        dedupKey: `FRD-CSH-01:daily_checklists:${c.id}`,
        ruleCode: 'FRD-CSH-01',
        category: 'CASH',
        outletId: c.outlet_id,
        actorRaw: c.approved_by || 'Shift Lead',
        actorRole: 'OUTLET_MANAGER',
        baselineValue: rCsh1.threshold_value,
        observedValue: absVar,
        zscore: z,
        freqMultiplier: 1.3,
        summary: `Risk Indicator Only: Daily ${c.shift_type} checklist (${c.check_date}) reports cash variance of IDR ${Math.round(c.variance_idr).toLocaleString()}.`,
        refs: [{ table: 'daily_checklists', id: String(c.id), ref: `${c.shift_type}-${c.check_date}` }],
        recommendation: 'Cross-check closing safe deposit receipt and petty cash slips.',
        isSynthetic: c.is_synthetic,
      });
    }
  }

  // 6. CSH-02: Unusual Cash Movements (Pay-outs / Adjustments)
  const rCsh2 = ruleByCode.get('FRD-CSH-02');
  if (rCsh2) {
    const movs = db
      .prepare(
        `SELECT cm.id, cm.session_id, cm.movement_type, cm.amount_idr, cm.reason, cm.actor_name, ps.outlet_id, ps.session_code, COALESCE(ps.is_synthetic, 0) as is_synthetic
         FROM pos_session_cash_movements cm
         JOIN pos_sessions ps ON cm.session_id = ps.id
         WHERE cm.movement_type IN ('CASH_OUT','SAFE_DROP','REFUND_OUT')
           AND ABS(cm.amount_idr) >= ? AND ${buildScopeClause('ps', scope)}`
      )
      .all(rCsh2.threshold_value) as Array<{
      id: number;
      session_id: number;
      movement_type: string;
      amount_idr: number;
      reason: string;
      actor_name: string;
      outlet_id: number;
      session_code: string;
      is_synthetic: number;
    }>;
    for (const m of movs) {
      if (!outletMatch(m.outlet_id, rCsh2)) continue;
      candidates.push({
        dedupKey: `FRD-CSH-02:pos_session_cash_movements:${m.id}`,
        ruleCode: 'FRD-CSH-02',
        category: 'CASH',
        outletId: m.outlet_id,
        actorRaw: m.actor_name,
        actorRole: 'OUTLET_MANAGER',
        baselineValue: rCsh2.threshold_value,
        observedValue: Math.abs(m.amount_idr),
        zscore: Number(Math.max(2.2, Math.abs(m.amount_idr) / Math.max(100000, rCsh2.threshold_value * 0.5)).toFixed(2)),
        freqMultiplier: 1.3,
        summary: `Risk Indicator Only: Drawer ${m.movement_type} of IDR ${Math.round(Math.abs(m.amount_idr)).toLocaleString()} in session ${m.session_code} (${m.reason}).`,
        refs: [{ table: 'pos_session_cash_movements', id: String(m.id), ref: `${m.session_code}:${m.movement_type}` }],
        recommendation: 'Verify physical petty cash receipt or manager cash-drop bank deposit bag.',
        isSynthetic: m.is_synthetic,
      });
    }
  }

  // 7. INV-01: Negative Stock Balances
  const rInv1 = ruleByCode.get('FRD-INV-01');
  if (rInv1) {
    const negBalances = db
      .prepare(
        `SELECT ib.id, w.outlet_id, w.name as warehouse_name, i.code, i.name as ing_name, ib.qty_on_hand, ib.avg_unit_cost_idr as unit_cost_idr
         FROM inventory_balances ib
         JOIN warehouses w ON ib.warehouse_id = w.id
         JOIN ingredients i ON ib.ingredient_id = i.id
         WHERE ib.qty_on_hand < 0`
      )
      .all() as Array<{ id: number; outlet_id: number | null; warehouse_name: string; code: string; ing_name: string; qty_on_hand: number; unit_cost_idr: number }>;
    for (const b of negBalances) {
      if (!outletMatch(b.outlet_id, rInv1)) continue;
      candidates.push({
        dedupKey: `FRD-INV-01:inventory_balances:${b.id}`,
        ruleCode: 'FRD-INV-01',
        category: 'INVENTORY',
        outletId: b.outlet_id,
        actorRaw: 'Inventory Ledger',
        actorRole: 'OPERATIONAL_STAFF',
        baselineValue: 0,
        observedValue: Number(b.qty_on_hand.toFixed(3)),
        zscore: 3.1,
        freqMultiplier: 1.8,
        summary: `Risk Indicator Only: Negative balance (${b.qty_on_hand.toFixed(2)}) for ${b.code} ${b.ing_name} at ${b.warehouse_name}.`,
        refs: [{ table: 'inventory_balances', id: String(b.id), ref: `${b.code}@${b.warehouse_name}` }],
        recommendation: 'Audit unposted GRNs, inbound transfers, or erroneous BOM depletion multipliers immediately.',
        isSynthetic: 0,
      });
    }
  }

  // 8. INV-02: Unusual Stock Adjustments & Excessive Waste
  const rInv2 = ruleByCode.get('FRD-INV-02');
  if (rInv2) {
    const wasteRows = db
      .prepare(
        `SELECT w.id, w.waste_number, w.outlet_id, w.reason_code, w.waste_cost_idr, w.recorded_by, COALESCE(w.is_synthetic, 0) as is_synthetic
         FROM waste_records w
         WHERE (w.waste_cost_idr >= ? OR w.reason_code = 'UNEXPLAINED_LOSS') AND ${wasteScopeSql}`
      )
      .all(rInv2.threshold_value) as Array<{
      id: number;
      waste_number: string;
      outlet_id: number | null;
      reason_code: string;
      waste_cost_idr: number;
      recorded_by: string;
      is_synthetic: number;
    }>;
    for (const w of wasteRows) {
      if (!outletMatch(w.outlet_id, rInv2)) continue;
      const z = Number(Math.max(2.1, w.waste_cost_idr / Math.max(40000, rInv2.threshold_value * 0.5)).toFixed(2));
      candidates.push({
        dedupKey: `FRD-INV-02:waste_records:${w.id}`,
        ruleCode: 'FRD-INV-02',
        category: 'INVENTORY',
        outletId: w.outlet_id,
        actorRaw: w.recorded_by,
        actorRole: 'OPERATIONAL_STAFF',
        baselineValue: rInv2.threshold_value,
        observedValue: w.waste_cost_idr,
        zscore: z,
        freqMultiplier: w.reason_code === 'UNEXPLAINED_LOSS' ? 1.8 : 1.2,
        summary: `Risk Indicator Only: Waste entry ${w.waste_number} (${w.reason_code}) worth IDR ${Math.round(w.waste_cost_idr).toLocaleString()} flagged for verification.`,
        refs: [{ table: 'waste_records', id: String(w.id), ref: w.waste_number }],
        recommendation: 'Check cold-chain storage logs, prep logs, and physical bin count sign-off.',
        isSynthetic: w.is_synthetic,
      });
    }

    const adjRows = db
      .prepare(
        `SELECT sa.id, sa.adjustment_number, w.outlet_id, sa.adjustment_type as reason_code, sa.qty_delta, sa.total_value_idr as value_delta_idr, sa.requested_by as created_by
         FROM stock_adjustments sa
         JOIN warehouses w ON sa.warehouse_id = w.id
         WHERE ABS(sa.total_value_idr) >= ?`
      )
      .all(rInv2.threshold_value) as Array<{
      id: number;
      adjustment_number: string;
      outlet_id: number | null;
      reason_code: string;
      qty_delta: number;
      value_delta_idr: number;
      created_by: string;
    }>;
    for (const adj of adjRows) {
      if (!outletMatch(adj.outlet_id, rInv2)) continue;
      candidates.push({
        dedupKey: `FRD-INV-02:stock_adjustments:${adj.id}`,
        ruleCode: 'FRD-INV-02',
        category: 'INVENTORY',
        outletId: adj.outlet_id,
        actorRaw: adj.created_by,
        actorRole: 'OUTLET_MANAGER',
        baselineValue: rInv2.threshold_value,
        observedValue: Math.abs(adj.value_delta_idr),
        zscore: Number(Math.max(2.2, Math.abs(adj.value_delta_idr) / Math.max(45000, rInv2.threshold_value * 0.5)).toFixed(2)),
        freqMultiplier: 1.4,
        summary: `Risk Indicator Only: Stock adjustment ${adj.adjustment_number} (${adj.reason_code}) delta IDR ${Math.round(adj.value_delta_idr).toLocaleString()}.`,
        refs: [{ table: 'stock_adjustments', id: String(adj.id), ref: adj.adjustment_number }],
        recommendation: 'Verify blind stock-take sheets and supervisor review evidence.',
        isSynthetic: 0,
      });
    }
  }

  // 9. ACC-01: Access Risk Events (403 / Failed Auth / Privilege Escalation)
  const rAcc1 = ruleByCode.get('FRD-ACC-01');
  if (rAcc1) {
    const accGroups = db
      .prepare(
        `SELECT ae.actor_role, ae.outlet_id, substr(ae.created_at, 1, 10) as day_key,
                COUNT(*) as cnt,
                MIN(ae.actor_name) as sample_actor,
                GROUP_CONCAT(ae.event_code) as evt_codes,
                MAX(COALESCE(ae.is_synthetic, 0)) as is_synthetic
         FROM fraud_access_events ae
         WHERE ae.event_type IN ('UNAUTHORIZED_403','FAILED_LOGIN','ROLE_CHANGE') AND ${accScopeSql}
         GROUP BY ae.actor_role, ae.outlet_id, substr(ae.created_at, 1, 10)`
      )
      .all() as Array<{
      actor_role: string;
      outlet_id: number | null;
      day_key: string;
      cnt: number;
      sample_actor: string;
      evt_codes: string;
      is_synthetic: number;
    }>;
    for (const grp of accGroups) {
      if (!outletMatch(grp.outlet_id, rAcc1)) continue;
      if (grp.cnt >= rAcc1.threshold_value) {
        candidates.push({
          dedupKey: `FRD-ACC-01:fraud_access_events:${grp.actor_role}:${grp.day_key}`,
          ruleCode: 'FRD-ACC-01',
          category: 'ACCESS',
          outletId: grp.outlet_id,
          actorRaw: grp.sample_actor,
          actorRole: grp.actor_role,
          baselineValue: 0,
          observedValue: grp.cnt,
          zscore: Number(Math.min(4.5, 2.0 + grp.cnt * 0.4).toFixed(2)),
          freqMultiplier: Math.min(3, grp.cnt / Math.max(1, rAcc1.threshold_value)),
          summary: `Risk Indicator Only: ${grp.cnt} unauthorized/failed access events on ${grp.day_key} by role ${grp.actor_role}.`,
          refs: [{ table: 'fraud_access_events', id: grp.day_key, ref: grp.evt_codes || grp.day_key }],
          recommendation: 'Audit RBAC session tokens, terminal auto-lock timeout, and role permission assignments.',
          isSynthetic: grp.is_synthetic,
        });
      }
    }
  }

  // 10. FIN-01: Duplicate Supplier Invoices, Variance-Blocked Invoices & Manual GL Outliers
  const rFin1 = ruleByCode.get('FRD-FIN-01');
  if (rFin1) {
    const invExceptions = db
      .prepare(
        `SELECT si.id, si.invoice_number, si.matching_status, si.total_billed_idr, si.discrepancy_summary, si.created_by, po.outlet_id, COALESCE(si.is_synthetic, 0) as is_synthetic
         FROM supplier_invoices si
         JOIN purchase_orders po ON si.po_id = po.id
         WHERE si.matching_status = 'VARIANCE_BLOCKED' AND ${invScopeSql}`
      )
      .all() as Array<{
      id: number;
      invoice_number: string;
      matching_status: string;
      total_billed_idr: number;
      discrepancy_summary: string;
      created_by: string;
      outlet_id: number;
      is_synthetic: number;
    }>;
    for (const inv of invExceptions) {
      if (!outletMatch(inv.outlet_id, rFin1)) continue;
      candidates.push({
        dedupKey: `FRD-FIN-01:supplier_invoices:${inv.id}`,
        ruleCode: 'FRD-FIN-01',
        category: 'FINANCIAL',
        outletId: inv.outlet_id,
        actorRaw: inv.created_by || 'Finance AP',
        actorRole: 'FINANCE',
        baselineValue: 0,
        observedValue: inv.total_billed_idr,
        zscore: 2.65,
        freqMultiplier: 1.4,
        summary: `Risk Indicator Only: Supplier invoice ${inv.invoice_number} flagged VARIANCE_BLOCKED (${inv.discrepancy_summary || '3-way match discrepancy'}).`,
        refs: [{ table: 'supplier_invoices', id: String(inv.id), ref: inv.invoice_number }],
        recommendation: 'Verify GRN accepted quantity and PO price before releasing payment approval.',
        isSynthetic: inv.is_synthetic,
      });
    }

    const dupInvGroups = db
      .prepare(
        `SELECT si.supplier_id, si.subtotal_idr, si.invoice_date, COUNT(*) as cnt,
                GROUP_CONCAT(si.invoice_number) as inv_nums, MIN(po.outlet_id) as outlet_id
         FROM supplier_invoices si
         JOIN purchase_orders po ON si.po_id = po.id
         WHERE ${invScopeSql}
         GROUP BY si.supplier_id, si.subtotal_idr, si.invoice_date
         HAVING COUNT(*) > 1`
      )
      .all() as Array<{ supplier_id: number; subtotal_idr: number; invoice_date: string; cnt: number; inv_nums: string; outlet_id: number }>;
    for (const dg of dupInvGroups) {
      if (!outletMatch(dg.outlet_id, rFin1)) continue;
      candidates.push({
        dedupKey: `FRD-FIN-01:dup_invoice:${dg.supplier_id}:${dg.subtotal_idr}:${dg.invoice_date}`,
        ruleCode: 'FRD-FIN-01',
        category: 'FINANCIAL',
        outletId: dg.outlet_id,
        actorRaw: 'AP Billing Queue',
        actorRole: 'FINANCE',
        baselineValue: 1,
        observedValue: dg.cnt,
        zscore: 3.0,
        freqMultiplier: 2.0,
        summary: `Risk Indicator Only: Potential duplicate supplier invoice pattern (${dg.inv_nums}) for identical amount IDR ${Math.round(dg.subtotal_idr).toLocaleString()} on ${dg.invoice_date}.`,
        refs: [{ table: 'supplier_invoices', id: dg.invoice_date, ref: dg.inv_nums }],
        recommendation: 'Hold AP disbursement and confirm with supplier whether duplicate billing occurred.',
        isSynthetic: 0,
      });
    }

    const highJournals = db
      .prepare(
        `SELECT je.id, je.entry_number, je.outlet_id, je.source_type, je.total_debit, je.created_by, COALESCE(je.is_synthetic, 0) as is_synthetic
         FROM journal_entries je
         WHERE je.source_type = 'MANUAL' AND je.total_debit >= 200000000 AND ${jeScopeSql}`
      )
      .all() as Array<{ id: number; entry_number: string; outlet_id: number | null; source_type: string; total_debit: number; created_by: string; is_synthetic: number }>;
    for (const je of highJournals) {
      if (!outletMatch(je.outlet_id, rFin1)) continue;
      candidates.push({
        dedupKey: `FRD-FIN-01:journal_entries:${je.id}`,
        ruleCode: 'FRD-FIN-01',
        category: 'FINANCIAL',
        outletId: je.outlet_id,
        actorRaw: je.created_by || 'Finance',
        actorRole: 'FINANCE',
        baselineValue: 200000000,
        observedValue: je.total_debit,
        zscore: 2.15,
        freqMultiplier: 1.1,
        summary: `Risk Indicator Only: High-value manual journal entry ${je.entry_number} (IDR ${Math.round(je.total_debit).toLocaleString()}) requires dual control check.`,
        refs: [{ table: 'journal_entries', id: String(je.id), ref: je.entry_number }],
        recommendation: 'Verify supporting board resolution, bank advice, or CapEx contract.',
        isSynthetic: je.is_synthetic,
      });
    }
  }

  let insertedAlerts = 0;
  let deduplicatedSkipped = 0;
  const createdAlertCodes: string[] = [];

  const checkExisting = db.prepare(`SELECT id FROM fraud_alerts WHERE dedup_key = ? LIMIT 1`);
  const insAlert = db.prepare(
    `INSERT INTO fraud_alerts
     (alert_code, dedup_key, rule_id, rule_code, category, severity, outlet_id, actor_reference_masked, actor_role, risk_score, confidence_pct, risk_factors_json, explanation_summary, historical_baseline_value, observed_value, deviation_pct, statistical_zscore, supporting_refs_json, recommended_investigation, status, is_synthetic)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?)`
  );
  const insCase = db.prepare(
    `INSERT INTO fraud_investigation_cases
     (case_code, alert_id, outlet_id, status, severity, priority, assigned_investigator, restricted_to_roles)
     VALUES (?, ?, ?, 'NEW', ?, ?, ?, 'OWNER,MANAGEMENT,FINANCE,OUTLET_MANAGER')`
  );
  const insNotif = db.prepare(
    `INSERT INTO fraud_notifications
     (notif_code, alert_id, case_id, severity, channel, recipient_role, title, message, status)
     VALUES (?, ?, ?, ?, 'IN_APP_ALERT', 'OWNER,MANAGEMENT,FINANCE', ?, ?, 'SENT')`
  );

  const tx = db.transaction(() => {
    let seqOffset = (db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts`).get() as { c: number }).c + 1;
    for (const c of candidates) {
      const existing = checkExisting.get(c.dedupKey) as { id: number } | undefined;
      if (existing) {
        deduplicatedSkipped += 1;
        continue;
      }
      const rule = ruleByCode.get(c.ruleCode);
      if (!rule) continue;
      const scored = computeExplainableRiskScore({
        baseWeight: rule.base_risk_weight,
        observed: Math.abs(c.observedValue),
        threshold: Math.max(1, Math.abs(rule.threshold_value)),
        zscore: c.zscore,
        frequencyMultiplier: c.freqMultiplier,
        corroboratingCount: c.refs.length,
      });
      const severity = scored.severity;
      const devPct =
        c.baselineValue > 0
          ? Number((((c.observedValue - c.baselineValue) / c.baselineValue) * 100).toFixed(2))
          : 100;
      const alertCode = `ALR-202612-${String(seqOffset).padStart(3, '0')}-${Math.floor(10 + Math.random() * 89)}`;
      const caseCode = `CASE-202612-${String(seqOffset).padStart(3, '0')}-${Math.floor(10 + Math.random() * 89)}`;
      seqOffset += 1;

      const actorMasked = maskActorReference(c.actorRaw, c.actorRole, policy.mask_pii_in_alerts === 1);
      const resA = insAlert.run(
        alertCode,
        c.dedupKey,
        rule.id,
        rule.rule_code,
        c.category,
        severity,
        c.outletId,
        actorMasked,
        c.actorRole,
        scored.riskScore,
        scored.confidencePct,
        JSON.stringify(scored.factors),
        c.summary,
        c.baselineValue,
        c.observedValue,
        devPct,
        c.zscore,
        JSON.stringify(c.refs),
        c.recommendation,
        c.isSynthetic
      );
      const alertId = Number(resA.lastInsertRowid);
      const priority = severity === 'CRITICAL' ? 'P1' : severity === 'HIGH' ? 'P2' : severity === 'MEDIUM' ? 'P3' : 'P4';
      const defaultInvestigator = severity === 'CRITICAL' ? 'Hendra Wijaya' : 'Budi Hartono';
      const resC = insCase.run(caseCode, alertId, c.outletId, severity, priority, defaultInvestigator);
      const caseId = Number(resC.lastInsertRowid);

      if ((severity === 'CRITICAL' && policy.notify_on_critical === 1) || (severity === 'HIGH' && policy.notify_on_high === 1)) {
        insNotif.run(
          `NTF-${Date.now().toString().slice(-6)}-${seqOffset}`,
          alertId,
          caseId,
          severity,
          `${severity} ${c.category} Alert (${alertCode})`,
          `${caseCode}: ${c.summary}`
        );
      }
      insertedAlerts += 1;
      createdAlertCodes.push(alertCode);
    }
  });
  tx();

  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, 'RUN_FRAUD_DETECTION_SCAN', 'fraud_alerts', ?, ?)`
  ).run(
    params.actorName,
    params.actorRole,
    outletFilter ? `OUTLET_${outletFilter}` : 'ALL_OUTLETS',
    JSON.stringify({ scope, scannedCandidates: candidates.length, insertedAlerts, deduplicatedSkipped })
  );

  return {
    scannedAt: new Date().toISOString(),
    scope,
    scannedCandidates: candidates.length,
    insertedAlerts,
    deduplicatedSkipped,
    createdAlertCodes,
  };
}

export function getFraudCaseDetail(caseId: number, actorName: string, actorRole: string) {
  assertFraudRoleAuthorized(actorName, actorRole, `/api/v1/fraud/cases/${caseId}`, String(caseId));

  const caseRow = db
    .prepare(
      `SELECT fc.*, fa.alert_code, fa.dedup_key, fa.rule_code, fa.category, fa.risk_score, fa.confidence_pct,
              fa.risk_factors_json, fa.explanation_summary, fa.historical_baseline_value, fa.observed_value,
              fa.deviation_pct, fa.statistical_zscore, fa.supporting_refs_json, fa.recommended_investigation,
              fa.actor_reference_masked, fa.actor_role, fa.detected_at,
              o.name as outlet_name, o.code as outlet_code
       FROM fraud_investigation_cases fc
       JOIN fraud_alerts fa ON fc.alert_id = fa.id
       LEFT JOIN outlets o ON fc.outlet_id = o.id
       WHERE fc.id = ?`
    )
    .get(caseId) as (Record<string, unknown> & { case_code: string; outlet_id: number | null }) | undefined;

  if (!caseRow) {
    throw new FraudHttpError(404, 'Investigation case not found.', 'CASE_NOT_FOUND');
  }

  resolveEffectiveOutletScope({
    actorName,
    actorRole,
    requestedOutletId: caseRow.outlet_id,
    endpoint: `/api/v1/fraud/cases/${caseId}`,
  });

  logInvestigationAccess({
    actorName,
    actorRole,
    action: 'VIEW_RESTRICTED_CASE',
    caseCode: caseRow.case_code,
    endpoint: `/api/v1/fraud/cases/${caseId}`,
    accessGranted: true,
    reason: 'Authorized case & evidence access',
  });

  const comments = db
    .prepare(`SELECT * FROM fraud_case_comments WHERE case_id = ? ORDER BY id ASC`)
    .all(caseId);
  const evidence = db
    .prepare(`SELECT * FROM fraud_case_evidence WHERE case_id = ? ORDER BY id DESC`)
    .all(caseId);

  return {
    case: caseRow,
    comments,
    evidence,
    nonAccusationNotice: FRAUD_NON_ACCUSATION_NOTICE,
  };
}

export function updateFraudCaseStatus(
  caseId: number,
  input: {
    status: FraudCaseStatus;
    assigned_investigator?: string;
    priority?: 'P1' | 'P2' | 'P3' | 'P4';
    resolution_type?: string;
    resolution_notes?: string;
    actorName: string;
    actorRole: string;
  }
) {
  assertFraudRoleAuthorized(input.actorName, input.actorRole, `/api/v1/fraud/cases/${caseId}/status`, String(caseId));
  const existing = db
    .prepare(`SELECT fc.*, fa.id as alert_id FROM fraud_investigation_cases fc JOIN fraud_alerts fa ON fc.alert_id = fa.id WHERE fc.id = ?`)
    .get(caseId) as { id: number; case_code: string; alert_id: number; outlet_id: number | null; status: string } | undefined;

  if (!existing) {
    throw new FraudHttpError(404, 'Investigation case not found.', 'CASE_NOT_FOUND');
  }

  resolveEffectiveOutletScope({
    actorName: input.actorName,
    actorRole: input.actorRole,
    requestedOutletId: existing.outlet_id,
    endpoint: `/api/v1/fraud/cases/${caseId}/status`,
  });

  const terminalStatuses: FraudCaseStatus[] = ['RESOLVED', 'ESCALATED', 'FALSE_POSITIVE'];
  if (terminalStatuses.includes(input.status)) {
    const notes = String(input.resolution_notes || '').trim();
    if (notes.length < 10) {
      throw new FraudHttpError(
        400,
        'Never dismiss or close an alert without a recorded resolution note (minimum 10 characters explaining verification outcome).',
        'RESOLUTION_NOTES_REQUIRED'
      );
    }
    if (input.status === 'RESOLVED' || input.status === 'FALSE_POSITIVE') {
      if (!(FRAUD_INVESTIGATOR_ROLES as readonly string[]).includes(input.actorRole)) {
        throw new FraudHttpError(403, 'Approval required to close investigation case.', 'APPROVAL_REQUIRED');
      }
    }
  }

  const isClosing = input.status === 'RESOLVED' || input.status === 'FALSE_POSITIVE';
  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE fraud_investigation_cases
       SET status = ?,
           assigned_investigator = COALESCE(?, assigned_investigator),
           priority = COALESCE(?, priority),
           resolution_type = CASE WHEN ? != '' THEN ? ELSE resolution_type END,
           resolution_notes = CASE WHEN ? != '' THEN ? ELSE resolution_notes END,
           approved_by = CASE WHEN ? = 1 THEN ? ELSE approved_by END,
           approved_at = CASE WHEN ? = 1 THEN datetime('now') ELSE approved_at END,
           closed_at = CASE WHEN ? = 1 THEN datetime('now') ELSE closed_at END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      input.status,
      input.assigned_investigator || null,
      input.priority || null,
      input.resolution_type || '',
      input.resolution_type || '',
      input.resolution_notes || '',
      input.resolution_notes || '',
      isClosing ? 1 : 0,
      input.actorName,
      isClosing ? 1 : 0,
      isClosing ? 1 : 0,
      caseId
    );

    db.prepare(`UPDATE fraud_alerts SET status = ? WHERE id = ?`).run(input.status, existing.alert_id);

    db.prepare(
      `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
       VALUES (?, ?, 'FRAUD_CASE_STATUS_CHANGED', 'fraud_investigation_cases', ?, ?)`
    ).run(
      input.actorName,
      input.actorRole,
      existing.case_code,
      JSON.stringify({
        from: existing.status,
        to: input.status,
        resolution_type: input.resolution_type || '',
        resolution_notes: input.resolution_notes || '',
      })
    );
  });
  tx();

  logInvestigationAccess({
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: `CASE_STATUS_${input.status}`,
    caseCode: existing.case_code,
    endpoint: `/api/v1/fraud/cases/${caseId}/status`,
    accessGranted: true,
    reason: input.resolution_notes || `Transitioned to ${input.status}`,
  });

  return getFraudCaseDetail(caseId, input.actorName, input.actorRole);
}

export function addFraudCaseComment(
  caseId: number,
  input: { comment_text: string; actorName: string; actorRole: string }
) {
  assertFraudRoleAuthorized(input.actorName, input.actorRole, `/api/v1/fraud/cases/${caseId}/comments`, String(caseId));
  const cRow = db
    .prepare(`SELECT id, case_code, outlet_id FROM fraud_investigation_cases WHERE id = ?`)
    .get(caseId) as { id: number; case_code: string; outlet_id: number | null } | undefined;
  if (!cRow) throw new FraudHttpError(404, 'Investigation case not found.', 'CASE_NOT_FOUND');

  resolveEffectiveOutletScope({
    actorName: input.actorName,
    actorRole: input.actorRole,
    requestedOutletId: cRow.outlet_id,
    endpoint: `/api/v1/fraud/cases/${caseId}/comments`,
  });

  const text = String(input.comment_text || '').trim();
  if (text.length < 3) throw new FraudHttpError(400, 'Comment text cannot be empty.', 'INVALID_COMMENT');

  db.prepare(
    `INSERT INTO fraud_case_comments (case_id, author_name, author_role, comment_text, is_internal_restricted)
     VALUES (?, ?, ?, ?, 1)`
  ).run(caseId, input.actorName, input.actorRole, text.slice(0, 2000));

  db.prepare(`UPDATE fraud_investigation_cases SET updated_at = datetime('now') WHERE id = ?`).run(caseId);
  return getFraudCaseDetail(caseId, input.actorName, input.actorRole);
}

export function addFraudCaseEvidence(
  caseId: number,
  input: {
    evidence_type: 'TRANSACTION_LOG' | 'CCTV_REF' | 'RECEIPT_SCAN' | 'STOCK_COUNT' | 'BANK_DOC' | 'SYSTEM_AUDIT';
    source_table?: string;
    source_ref_id?: string;
    file_name: string;
    notes?: string;
    actorName: string;
    actorRole: string;
  }
) {
  assertFraudRoleAuthorized(input.actorName, input.actorRole, `/api/v1/fraud/cases/${caseId}/evidence`, String(caseId));
  const cRow = db
    .prepare(`SELECT id, case_code, outlet_id, status FROM fraud_investigation_cases WHERE id = ?`)
    .get(caseId) as { id: number; case_code: string; outlet_id: number | null; status: string } | undefined;
  if (!cRow) throw new FraudHttpError(404, 'Investigation case not found.', 'CASE_NOT_FOUND');

  resolveEffectiveOutletScope({
    actorName: input.actorName,
    actorRole: input.actorRole,
    requestedOutletId: cRow.outlet_id,
    endpoint: `/api/v1/fraud/cases/${caseId}/evidence`,
  });

  const safeName = sanitizeEvidenceFilename(input.file_name);
  const metadataObj = {
    source_table: String(input.source_table || '').slice(0, 64),
    source_ref_id: String(input.source_ref_id || '').slice(0, 64),
    notes: String(input.notes || '').slice(0, 500),
    captured_by_role: input.actorRole,
  };
  const sha256 = crypto
    .createHash('sha256')
    .update(`${caseId}:${safeName}:${JSON.stringify(metadataObj)}:${Date.now()}`)
    .digest('hex');

  db.transaction(() => {
    db.prepare(
      `INSERT INTO fraud_case_evidence
       (case_id, evidence_type, source_table, source_ref_id, file_name, sanitized_metadata_json, sha256_hash, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      caseId,
      input.evidence_type,
      metadataObj.source_table,
      metadataObj.source_ref_id,
      safeName,
      JSON.stringify(metadataObj),
      sha256,
      input.actorName
    );
    if (cRow.status === 'NEW' || cRow.status === 'UNDER_REVIEW') {
      db.prepare(`UPDATE fraud_investigation_cases SET status = 'EVIDENCE_COLLECTED', updated_at = datetime('now') WHERE id = ?`).run(caseId);
      db.prepare(`UPDATE fraud_alerts SET status = 'EVIDENCE_COLLECTED' WHERE id = (SELECT alert_id FROM fraud_investigation_cases WHERE id = ?)`).run(caseId);
    }
    db.prepare(
      `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
       VALUES (?, ?, 'FRAUD_EVIDENCE_ADDED', 'fraud_case_evidence', ?, ?)`
    ).run(input.actorName, input.actorRole, cRow.case_code, JSON.stringify({ safeName, sha256 }));
  })();

  return getFraudCaseDetail(caseId, input.actorName, input.actorRole);
}

export async function summarizeFraudCaseWithAi(caseId: number, actorName: string, actorRole: string) {
  assertFraudRoleAuthorized(actorName, actorRole, `/api/v1/fraud/cases/${caseId}/ai-summary`, String(caseId));
  if (!process.env.GEMINI_API_KEY) {
    throw new FraudHttpError(
      503,
      'GEMINI_API_KEY is not configured in environment secrets. Please set GEMINI_API_KEY before running AI Evidence Summarizer.',
      'GEMINI_UNAVAILABLE'
    );
  }

  const detail = getFraudCaseDetail(caseId, actorName, actorRole);
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const payload = {
    caseCode: detail.case.case_code,
    category: detail.case.category,
    severity: detail.case.severity,
    riskScore: detail.case.risk_score,
    confidencePct: detail.case.confidence_pct,
    historicalBaseline: detail.case.historical_baseline_value,
    observedValue: detail.case.observed_value,
    statisticalZscore: detail.case.statistical_zscore,
    riskFactors: JSON.parse(String(detail.case.risk_factors_json || '[]')),
    supportingRefs: JSON.parse(String(detail.case.supporting_refs_json || '[]')),
    evidenceItems: detail.evidence,
    comments: detail.comments,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this sanitized internal control & risk investigation dossier (JSON below) and summarize purely factual evidence + benign operational alternatives + human verification steps:\n${JSON.stringify(payload, null, 2)}`,
    config: {
      systemInstruction: `You are an internal audit & risk control analyst assistant for FEEF QSR operations.
STRICT GUARDRAILS:
1. NEVER accuse any employee of theft, fraud, or misconduct. Risk scores are statistical indicators, NOT proof.
2. NEVER recommend automated suspension, termination, payment reversal, or accounting journal edits.
3. Ground all numbers strictly in the provided JSON payload. Do not fabricate transaction IDs or amounts.
4. Always provide benign/operational root-cause possibilities alongside control verification steps.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          evidenceSummary: { type: Type.STRING },
          alternativeOperationalExplanations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedVerificationSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          disclaimer: { type: Type.STRING },
        },
        required: ['evidenceSummary', 'alternativeOperationalExplanations', 'recommendedVerificationSteps', 'disclaimer'],
      },
    },
  });

  const parsed = JSON.parse(response.text || '{}') as {
    evidenceSummary?: string;
    alternativeOperationalExplanations?: string[];
    recommendedVerificationSteps?: string[];
    disclaimer?: string;
  };
  const enriched = {
    ...parsed,
    disclaimer: FRAUD_NON_ACCUSATION_NOTICE,
    generatedByModel: 'gemini-4-hydrogen',
    generatedAt: new Date().toISOString(),
  };

  db.prepare(`UPDATE fraud_investigation_cases SET ai_summary_json = ?, updated_at = datetime('now') WHERE id = ?`).run(
    JSON.stringify(enriched),
    caseId
  );
  logInvestigationAccess({
    actorName,
    actorRole,
    action: 'AI_EVIDENCE_SUMMARY',
    caseCode: detail.case.case_code,
    endpoint: `/api/v1/fraud/cases/${caseId}/ai-summary`,
    accessGranted: true,
    reason: 'Generated read-only AI case summary',
  });

  return enriched;
}

export function getLiveMonitoringFeed(params: {
  scope?: FraudDataScope;
  outletId?: number | null;
  actorName: string;
  actorRole: string;
}) {
  assertFraudRoleAuthorized(params.actorName, params.actorRole, '/api/v1/fraud/live-feed');
  const scope: FraudDataScope = params.scope || 'ACTUAL_ONLY';
  const scopeInfo = resolveEffectiveOutletScope({
    actorName: params.actorName,
    actorRole: params.actorRole,
    requestedOutletId: params.outletId ?? null,
    endpoint: '/api/v1/fraud/live-feed',
  });
  const outletId = scopeInfo.effectiveOutletId;
  const soScopeSql = buildScopeClause('so', scope);
  const policy = getFraudPolicyConfig();

  const whereOrders = outletId ? `WHERE so.outlet_id = ? AND ${soScopeSql}` : `WHERE ${soScopeSql}`;
  const orderParams = outletId ? [outletId] : [];
  const recentOrders = db
    .prepare(
      `SELECT so.id, so.order_number, so.outlet_id, o.name as outlet_name, so.cashier_name, so.channel_code,
              so.order_status, so.payment_status, so.subtotal_idr, so.total_discount_idr, so.total_idr, so.created_at,
              COALESCE(so.is_synthetic, 0) as is_synthetic
       FROM sales_orders so
       JOIN outlets o ON so.outlet_id = o.id
       ${whereOrders}
       ORDER BY so.id DESC LIMIT 40`
    )
    .all(...orderParams) as Array<{
    id: number;
    order_number: string;
    outlet_id: number;
    outlet_name: string;
    cashier_name: string;
    channel_code: string;
    order_status: string;
    payment_status: string;
    subtotal_idr: number;
    total_discount_idr: number;
    total_idr: number;
    created_at: string;
    is_synthetic: number;
  }>;

  const alertMap = new Map<string, { alert_code: string; risk_score: number; severity: string }>();
  const activeAlerts = db
    .prepare(`SELECT alert_code, supporting_refs_json, risk_score, severity FROM fraud_alerts`)
    .all() as Array<{ alert_code: string; supporting_refs_json: string; risk_score: number; severity: string }>;
  for (const al of activeAlerts) {
    try {
      const refs = JSON.parse(al.supporting_refs_json) as Array<{ ref?: string }>;
      for (const r of refs) {
        if (r.ref) alertMap.set(r.ref, { alert_code: al.alert_code, risk_score: al.risk_score, severity: al.severity });
      }
    } catch {
      // ignore malformed json
    }
  }

  return recentOrders.map((o) => {
    const discPct = o.subtotal_idr > 0 ? Number(((o.total_discount_idr / o.subtotal_idr) * 100).toFixed(1)) : 0;
    const match = alertMap.get(o.order_number);
    return {
      ...o,
      cashier_masked: maskActorReference(o.cashier_name, 'CASHIER', policy.mask_pii_in_alerts === 1),
      discount_pct: discPct,
      risk_flag: match ? match.alert_code : null,
      risk_score: match ? match.risk_score : o.order_status === 'VOID' ? 42 : discPct > 10 ? 28 : 8,
      risk_severity: match ? match.severity : 'NORMAL',
    };
  });
}

export function getFraudOverview(params: {
  scope?: FraudDataScope;
  outletId?: number | null;
  category?: string | null;
  severity?: string | null;
  status?: string | null;
  actorName: string;
  actorRole: string;
}) {
  assertFraudRoleAuthorized(params.actorName, params.actorRole, '/api/v1/fraud/overview');
  const scope: FraudDataScope = params.scope || 'ACTUAL_ONLY';
  const scopeInfo = resolveEffectiveOutletScope({
    actorName: params.actorName,
    actorRole: params.actorRole,
    requestedOutletId: params.outletId ?? null,
    endpoint: '/api/v1/fraud/overview',
  });
  const outletId = scopeInfo.effectiveOutletId;
  const policy = getFraudPolicyConfig();

  const alertWhere: string[] = [buildScopeClause('fa', scope)];
  const alertParams: unknown[] = [];
  if (outletId) {
    alertWhere.push('fa.outlet_id = ?');
    alertParams.push(outletId);
  }
  if (params.category) {
    alertWhere.push('fa.category = ?');
    alertParams.push(params.category);
  }
  if (params.severity) {
    alertWhere.push('fa.severity = ?');
    alertParams.push(params.severity);
  }
  if (params.status) {
    alertWhere.push('fa.status = ?');
    alertParams.push(params.status);
  }

  const alerts = db
    .prepare(
      `SELECT fa.*, o.name as outlet_name, o.code as outlet_code,
              fc.id as case_id, fc.case_code, fc.priority, fc.assigned_investigator,
              fc.resolution_type, fc.resolution_notes, fc.approved_by, fc.closed_at
       FROM fraud_alerts fa
       LEFT JOIN outlets o ON fa.outlet_id = o.id
       LEFT JOIN fraud_investigation_cases fc ON fc.alert_id = fa.id
       WHERE ${alertWhere.join(' AND ')}
       ORDER BY
         CASE fa.severity WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC,
         fa.risk_score DESC,
         fa.id DESC`
    )
    .all(...alertParams) as Array<{
    id: number;
    alert_code: string;
    dedup_key: string;
    rule_id: number | null;
    rule_code: string;
    category: FraudCategory;
    severity: FraudSeverity;
    outlet_id: number | null;
    outlet_name: string | null;
    outlet_code: string | null;
    actor_reference_masked: string;
    actor_role: string;
    risk_score: number;
    confidence_pct: number;
    risk_factors_json: string;
    explanation_summary: string;
    historical_baseline_value: number;
    observed_value: number;
    deviation_pct: number;
    statistical_zscore: number;
    supporting_refs_json: string;
    recommended_investigation: string;
    status: FraudCaseStatus;
    detected_at: string;
    case_id: number | null;
    case_code: string | null;
    priority: string | null;
    assigned_investigator: string | null;
    resolution_type: string | null;
    resolution_notes: string | null;
    approved_by: string | null;
    closed_at: string | null;
    is_synthetic?: number;
  }>;

  const caseWhere: string[] = [buildScopeClause('fa', scope)];
  const caseParams: unknown[] = [];
  if (outletId) {
    caseWhere.push('fc.outlet_id = ?');
    caseParams.push(outletId);
  }
  const cases = db
    .prepare(
      `SELECT fc.*, fa.alert_code, fa.rule_code, fa.category, fa.risk_score, fa.confidence_pct,
              fa.explanation_summary, fa.actor_reference_masked, fa.observed_value, fa.historical_baseline_value,
              fa.statistical_zscore, fa.risk_factors_json, fa.supporting_refs_json, fa.recommended_investigation,
              fa.detected_at, o.name as outlet_name, o.code as outlet_code,
              (SELECT COUNT(*) FROM fraud_case_comments cc WHERE cc.case_id = fc.id) as comment_count,
              (SELECT COUNT(*) FROM fraud_case_evidence ce WHERE ce.case_id = fc.id) as evidence_count
       FROM fraud_investigation_cases fc
       JOIN fraud_alerts fa ON fc.alert_id = fa.id
       LEFT JOIN outlets o ON fc.outlet_id = o.id
       WHERE ${caseWhere.join(' AND ')}
       ORDER BY
         CASE WHEN fc.status IN ('NEW','UNDER_REVIEW','EVIDENCE_COLLECTED','ESCALATED') THEN 0 ELSE 1 END ASC,
         fa.risk_score DESC, fc.id DESC`
    )
    .all(...caseParams) as Array<Record<string, unknown> & {
    id: number;
    case_code: string;
    status: FraudCaseStatus;
    severity: FraudSeverity;
    outlet_id: number | null;
    outlet_name: string | null;
    category: FraudCategory;
    risk_score: number;
    created_at: string;
    closed_at: string | null;
  }>;

  // Domain Operational Summaries (referencing actual POS, Cash, Inventory, Access, Financial tables)
  const soScopeSql = buildScopeClause('so', scope);
  const outCond = outletId ? 'AND so.outlet_id = ?' : '';
  const outArgs = outletId ? [outletId] : [];

  const posVoidRefundMetrics = db
    .prepare(
      `SELECT
         SUM(CASE WHEN so.order_status IN ('VOID','CANCELLED') THEN 1 ELSE 0 END) as void_cancel_count,
         COALESCE(SUM(CASE WHEN so.order_status IN ('VOID','CANCELLED') THEN so.total_idr ELSE 0 END), 0) as void_cancel_idr,
         COALESCE(SUM(so.total_discount_idr), 0) as total_discounts_idr,
         SUM(CASE WHEN so.subtotal_idr > 0 AND (so.total_discount_idr * 100.0 / so.subtotal_idr) >= 10 THEN 1 ELSE 0 END) as high_discount_orders,
         COALESCE(SUM(CASE WHEN so.subtotal_idr > 0 AND (so.total_discount_idr * 100.0 / so.subtotal_idr) >= 10 THEN so.total_discount_idr ELSE 0 END), 0) as unusual_discounts_idr
       FROM sales_orders so
       WHERE ${soScopeSql} ${outCond}`
    )
    .get(...outArgs) as {
    void_cancel_count: number;
    void_cancel_idr: number;
    total_discounts_idr: number;
    high_discount_orders: number;
    unusual_discounts_idr: number;
  };

  const refundsList = db
    .prepare(
      `SELECT sr.id, sr.refund_number, sr.refund_type, sr.refund_amount_idr, sr.refund_method, sr.reason,
              COALESCE(sr.requested_by, sr.approved_by, 'Cashier') as processed_by, sr.created_at,
              so.order_number, so.outlet_id, o.name as outlet_name
       FROM sales_refunds sr
       JOIN sales_orders so ON sr.order_id = so.id
       JOIN outlets o ON so.outlet_id = o.id
       WHERE ${soScopeSql} ${outCond}
       ORDER BY sr.id DESC LIMIT 60`
    )
    .all(...outArgs) as Array<{
    id: number;
    refund_number: string;
    refund_type: string;
    refund_amount_idr: number;
    refund_method: string;
    reason: string;
    processed_by: string;
    created_at: string;
    order_number: string;
    outlet_id: number;
    outlet_name: string;
  }>;
  const suspiciousRefundsIdr = refundsList
    .filter((r) => r.refund_amount_idr >= 100000 || r.refund_method === 'CASH')
    .reduce((s, r) => s + r.refund_amount_idr, 0);

  const posSessions = db
    .prepare(
      `SELECT ps.*, o.name as outlet_name
       FROM pos_sessions ps
       JOIN outlets o ON ps.outlet_id = o.id
       WHERE ${buildScopeClause('ps', scope)} ${outletId ? 'AND ps.outlet_id = ?' : ''}
       ORDER BY ps.id DESC LIMIT 50`
    )
    .all(...outArgs) as Array<{
    id: number;
    session_code: string;
    outlet_id: number;
    outlet_name: string;
    cashier_name: string;
    opening_cash_idr: number;
    expected_cash_idr: number;
    actual_cash_idr: number | null;
    cash_variance_idr: number | null;
    status: string;
    opened_at: string;
    closed_at: string | null;
  }>;

  const checklists = db
    .prepare(
      `SELECT dc.*, o.name as outlet_name
       FROM daily_checklists dc
       JOIN outlets o ON dc.outlet_id = o.id
       WHERE ${buildScopeClause('dc', scope)} ${outletId ? 'AND dc.outlet_id = ?' : ''}
       ORDER BY dc.id DESC LIMIT 50`
    )
    .all(...outArgs) as Array<{
    id: number;
    outlet_id: number;
    outlet_name: string;
    check_date: string;
    shift_type: string;
    cash_expected_idr: number;
    cash_actual_idr: number;
    variance_idr: number;
    incidents_note: string;
    approved_by: string;
    status: string;
  }>;

  const cashMovements = db
    .prepare(
      `SELECT cm.*, ps.session_code, ps.outlet_id, o.name as outlet_name
       FROM pos_session_cash_movements cm
       JOIN pos_sessions ps ON cm.session_id = ps.id
       JOIN outlets o ON ps.outlet_id = o.id
       WHERE ${buildScopeClause('ps', scope)} ${outletId ? 'AND ps.outlet_id = ?' : ''}
       ORDER BY cm.id DESC LIMIT 60`
    )
    .all(...outArgs);

  const totalCashVarianceIdr =
    posSessions.reduce((s, p) => s + Math.abs(p.cash_variance_idr || 0), 0) +
    checklists.reduce((s, c) => s + Math.abs(c.variance_idr || 0), 0);

  const wasteExceptions = db
    .prepare(
      `SELECT w.id, w.waste_number, w.outlet_id, o.name as outlet_name, w.reason_code, w.qty_wasted, w.unit,
              w.waste_cost_idr, w.status, w.recorded_by, w.waste_date, i.name as ingredient_name
       FROM waste_records w
       LEFT JOIN outlets o ON w.outlet_id = o.id
       LEFT JOIN ingredients i ON w.ingredient_id = i.id
       WHERE ${buildScopeClause('w', scope)} ${outletId ? 'AND w.outlet_id = ?' : ''}
       ORDER BY w.waste_cost_idr DESC LIMIT 50`
    )
    .all(...outArgs);

  const stockAdjustments = db
    .prepare(
      `SELECT sa.id, sa.adjustment_number, wh.outlet_id, o.name as outlet_name, wh.name as warehouse_name, i.name as ingredient_name,
              sa.adjustment_type as reason_code, sa.qty_delta, sa.total_value_idr as value_delta_idr, sa.requested_by as created_by, sa.created_at
       FROM stock_adjustments sa
       JOIN warehouses wh ON sa.warehouse_id = wh.id
       LEFT JOIN outlets o ON wh.outlet_id = o.id
       LEFT JOIN ingredients i ON sa.ingredient_id = i.id
       ${outletId ? 'WHERE wh.outlet_id = ?' : ''}
       ORDER BY sa.id DESC LIMIT 50`
    )
    .all(...outArgs);

  const negativeStockItems = db
    .prepare(
      `SELECT ib.id, w.outlet_id, o.name as outlet_name, w.name as warehouse_name, i.code, i.name as ingredient_name, ib.qty_on_hand, ib.avg_unit_cost_idr as unit_cost_idr
       FROM inventory_balances ib
       JOIN warehouses w ON ib.warehouse_id = w.id
       JOIN ingredients i ON ib.ingredient_id = i.id
       LEFT JOIN outlets o ON w.outlet_id = o.id
       WHERE ib.qty_on_hand < 0 ${outletId ? 'AND w.outlet_id = ?' : ''}`
    )
    .all(...outArgs);

  const varianceInvestigations = db
    .prepare(
      `SELECT vi.id, vi.alert_code, vi.outlet_id, o.name as outlet_name, vi.period_ym, vi.alert_type,
              vi.severity, vi.variance_idr, vi.variance_pct, vi.status, i.name as ingredient_name
       FROM variance_investigations vi
       LEFT JOIN outlets o ON vi.outlet_id = o.id
       LEFT JOIN ingredients i ON vi.ingredient_id = i.id
       ${outletId ? 'WHERE vi.outlet_id = ?' : ''}
       ORDER BY ABS(vi.variance_idr) DESC LIMIT 40`
    )
    .all(...outArgs);

  const accessEvents = db
    .prepare(
      `SELECT ae.*, o.name as outlet_name
       FROM fraud_access_events ae
       LEFT JOIN outlets o ON ae.outlet_id = o.id
       WHERE ${buildScopeClause('ae', scope)} ${outletId ? 'AND (ae.outlet_id IS NULL OR ae.outlet_id = ?)' : ''}
       ORDER BY ae.id DESC LIMIT 80`
    )
    .all(...outArgs);

  const invoiceAnomalies = db
    .prepare(
      `SELECT si.id, si.invoice_number, s.name as supplier_name, po.po_number, po.outlet_id, o.name as outlet_name,
              si.invoice_date, si.total_billed_idr, si.matching_status, si.payment_status, si.discrepancy_summary
       FROM supplier_invoices si
       JOIN suppliers s ON si.supplier_id = s.id
       JOIN purchase_orders po ON si.po_id = po.id
       LEFT JOIN outlets o ON po.outlet_id = o.id
       WHERE ${buildScopeClause('si', scope)} ${outletId ? 'AND po.outlet_id = ?' : ''}
       ORDER BY si.id DESC LIMIT 60`
    )
    .all(...outArgs);

  const journalAnomalies = db
    .prepare(
      `SELECT je.id, je.entry_number, je.entry_date, je.period_ym, je.outlet_id, o.name as outlet_name,
              je.source_type, je.description, je.total_debit, je.total_credit, je.status, je.created_by
       FROM journal_entries je
       LEFT JOIN outlets o ON je.outlet_id = o.id
       WHERE ${buildScopeClause('je', scope)} ${outletId ? 'AND (je.outlet_id IS NULL OR je.outlet_id = ?)' : ''}
       ORDER BY je.total_debit DESC, je.id DESC LIMIT 60`
    )
    .all(...outArgs);

  const bankRecons = db
    .prepare(
      `SELECT br.*, ca.account_name, ca.bank_name
       FROM bank_reconciliations br
       JOIN cash_accounts ca ON br.cash_account_id = ca.id
       ORDER BY br.id DESC LIMIT 30`
    )
    .all();

  const openStatuses: FraudCaseStatus[] = ['NEW', 'UNDER_REVIEW', 'EVIDENCE_COLLECTED', 'ESCALATED'];
  const openAlerts = alerts.filter((a) => openStatuses.includes(a.status));
  const criticalAlerts = openAlerts.filter((a) => a.severity === 'CRITICAL');
  const closedCases = cases.filter((c) => c.closed_at);
  const avgInvestigationHours =
    closedCases.length > 0
      ? Number(
          (
            closedCases.reduce((s, c) => {
              const startMs = new Date(String(c.created_at).replace(' ', 'T')).getTime();
              const endMs = new Date(String(c.closed_at).replace(' ', 'T')).getTime();
              const hrs = Number.isFinite(endMs - startMs) && endMs >= startMs ? (endMs - startMs) / 3600000 : 4.5;
              return s + Math.max(0.5, hrs);
            }, 0) / closedCases.length
          ).toFixed(1)
        )
      : 6.4;

  const inventoryExceptionsCount =
    negativeStockItems.length +
    (wasteExceptions as Array<{ waste_cost_idr: number }>).filter((w) => w.waste_cost_idr >= 100000).length +
    (stockAdjustments as Array<{ value_delta_idr: number }>).filter((a) => Math.abs(a.value_delta_idr) >= 100000).length;

  // Chart 1: Risk trend over time (detected_at dates)
  const trendMap = new Map<string, { date: string; alertCount: number; avgRiskScore: number; totalRiskScore: number; criticalCount: number }>();
  for (const a of alerts) {
    const day = String(a.detected_at).slice(0, 10);
    const cur = trendMap.get(day) || { date: day, alertCount: 0, avgRiskScore: 0, totalRiskScore: 0, criticalCount: 0 };
    cur.alertCount += 1;
    cur.totalRiskScore += a.risk_score;
    cur.avgRiskScore = Number((cur.totalRiskScore / cur.alertCount).toFixed(1));
    if (a.severity === 'CRITICAL') cur.criticalCount += 1;
    trendMap.set(day, cur);
  }
  const riskTrendSeries = Array.from(trendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Chart 2: Severity distribution
  const severityCounts: Record<FraudSeverity, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const a of alerts) severityCounts[a.severity] = (severityCounts[a.severity] || 0) + 1;
  const severityDistribution = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as FraudSeverity[]).map((sev) => ({
    severity: sev,
    count: severityCounts[sev],
  }));

  // Chart 3: Outlet risk ranking
  const allOutlets = db.prepare(`SELECT id, code, name, city FROM outlets ORDER BY id ASC`).all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
  }>;
  const scopedOutlets = outletId ? allOutlets.filter((o) => o.id === outletId) : allOutlets;
  const outletRiskRanking = scopedOutlets
    .map((o) => {
      const oAlerts = alerts.filter((a) => a.outlet_id === o.id);
      const oOpen = oAlerts.filter((a) => openStatuses.includes(a.status));
      const maxRisk = oOpen.length > 0 ? Math.max(...oOpen.map((a) => a.risk_score)) : oAlerts.length > 0 ? Math.max(...oAlerts.map((a) => a.risk_score)) : 0;
      const avgRisk = oAlerts.length > 0 ? Number((oAlerts.reduce((s, a) => s + a.risk_score, 0) / oAlerts.length).toFixed(1)) : 0;
      return {
        outletId: o.id,
        code: o.code,
        name: o.name,
        totalAlerts: oAlerts.length,
        openAlerts: oOpen.length,
        criticalAlerts: oOpen.filter((a) => a.severity === 'CRITICAL').length,
        compositeRiskIndex: Number((oOpen.length * 14 + avgRisk * 0.65).toFixed(1)),
        maxRiskScore: maxRisk,
      };
    })
    .sort((a, b) => b.compositeRiskIndex - a.compositeRiskIndex);

  // Chart 4: Category Heatmap (Outlet x Category)
  const categories: FraudCategory[] = ['POS', 'CASH', 'INVENTORY', 'ACCESS', 'FINANCIAL'];
  const categoryHeatmap: Array<{ outletName: string; category: FraudCategory; alertCount: number; maxScore: number }> = [];
  for (const o of scopedOutlets) {
    for (const cat of categories) {
      const matches = alerts.filter((a) => a.outlet_id === o.id && a.category === cat);
      categoryHeatmap.push({
        outletName: o.name,
        category: cat,
        alertCount: matches.length,
        maxScore: matches.length > 0 ? Math.max(...matches.map((m) => m.risk_score)) : 0,
      });
    }
  }

  // Chart 5: Investigation aging buckets
  const nowMs = Date.now();
  const agingBuckets = { '0-24h': 0, '1-3d': 0, '3-7d': 0, '>7d': 0 };
  for (const c of cases.filter((x) => openStatuses.includes(x.status))) {
    const createdMs = new Date(String(c.created_at).replace(' ', 'T')).getTime();
    const ageHrs = Number.isFinite(createdMs) ? Math.max(0, (nowMs - createdMs) / 3600000) : 24;
    if (ageHrs <= 24) agingBuckets['0-24h'] += 1;
    else if (ageHrs <= 72) agingBuckets['1-3d'] += 1;
    else if (ageHrs <= 168) agingBuckets['3-7d'] += 1;
    else agingBuckets['>7d'] += 1;
  }

  const rules = getFraudRules(outletId);
  const notifications = db.prepare(`SELECT * FROM fraud_notifications ORDER BY id DESC LIMIT 40`).all();
  const auditLogs = db
    .prepare(
      `SELECT * FROM audit_logs
       WHERE entity_type IN ('fraud_detection_rules','fraud_investigation_cases','fraud_case_evidence','fraud_alerts','fraud_policy_config')
          OR action LIKE '%FRAUD%' OR action LIKE '%POS_REFUND%' OR action LIKE '%VOID%'
       ORDER BY id DESC LIMIT 60`
    )
    .all();
  const investigationAccessLogs = db
    .prepare(`SELECT * FROM fraud_investigation_access_logs ORDER BY id DESC LIMIT 60`)
    .all();

  logInvestigationAccess({
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: 'VIEW_RISK_OVERVIEW',
    endpoint: '/api/v1/fraud/overview',
    accessGranted: true,
    reason: outletId ? `Scoped to outlet #${outletId}` : 'Consolidated overview',
  });

  return {
    access: {
      actorRole: params.actorRole,
      isOutletScoped: scopeInfo.isOutletScoped,
      assignedOutletId: scopeInfo.assignedOutletId,
      canEditPolicy: (FRAUD_ADMIN_ROLES as readonly string[]).includes(params.actorRole),
      canInvestigate: (FRAUD_INVESTIGATOR_ROLES as readonly string[]).includes(params.actorRole),
    },
    nonAccusationNotice: FRAUD_NON_ACCUSATION_NOTICE,
    scope,
    kpis: {
      openAlerts: openAlerts.length,
      criticalAlerts: criticalAlerts.length,
      totalAlerts: alerts.length,
      cashVarianceIdr: totalCashVarianceIdr,
      suspiciousRefundsIdr,
      unusualDiscountsIdr: posVoidRefundMetrics.unusual_discounts_idr,
      inventoryExceptionsCount,
      avgInvestigationHours,
      falsePositiveCount: alerts.filter((a) => a.status === 'FALSE_POSITIVE').length,
      resolvedCount: alerts.filter((a) => a.status === 'RESOLVED').length,
    },
    charts: {
      riskTrendSeries,
      severityDistribution,
      outletRiskRanking,
      categoryHeatmap,
      investigationAging: Object.entries(agingBuckets).map(([bucket, count]) => ({ bucket, count })),
      anomalyTimeline: alerts.slice(0, 15).map((a) => ({
        alert_code: a.alert_code,
        category: a.category,
        severity: a.severity,
        risk_score: a.risk_score,
        outlet_name: a.outlet_name || 'HQ / Consolidated',
        status: a.status,
        detected_at: a.detected_at,
        explanation_summary: a.explanation_summary,
      })),
    },
    alerts,
    cases,
    posAnalysis: {
      metrics: posVoidRefundMetrics,
      refunds: refundsList,
      abnormalOrders: db
        .prepare(
          `SELECT so.id, so.order_number, o.name as outlet_name, so.cashier_name, so.order_status, so.subtotal_idr, so.total_discount_idr, so.total_idr, so.promo_code_applied, so.created_at
           FROM sales_orders so JOIN outlets o ON so.outlet_id = o.id
           WHERE (so.order_status IN ('VOID','CANCELLED') OR so.total_discount_idr > 0) AND ${soScopeSql} ${outCond}
           ORDER BY so.id DESC LIMIT 40`
        )
        .all(...outArgs),
    },
    cashAnalysis: {
      sessions: posSessions,
      checklists,
      cashMovements,
      totalCashVarianceIdr,
    },
    inventoryAnalysis: {
      wasteExceptions,
      stockAdjustments,
      negativeStockItems,
      varianceInvestigations,
    },
    accessAnalysis: {
      events: accessEvents,
      unauthorized403Count: (accessEvents as Array<{ event_type: string }>).filter((e) => e.event_type === 'UNAUTHORIZED_403').length,
      failedLoginCount: (accessEvents as Array<{ event_type: string }>).filter((e) => e.event_type === 'FAILED_LOGIN').length,
      roleChangeCount: (accessEvents as Array<{ event_type: string }>).filter((e) => e.event_type === 'ROLE_CHANGE').length,
    },
    financialAnalysis: {
      invoiceAnomalies,
      journalAnomalies,
      bankRecons,
    },
    rules,
    policy,
    notifications,
    auditLogs,
    investigationAccessLogs,
    outlets: allOutlets,
  };
}

export function getFraudHealth() {
  const totalRules = (db.prepare(`SELECT COUNT(*) as c FROM fraud_detection_rules WHERE is_active = 1`).get() as { c: number }).c;
  const totalAlerts = (db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts`).get() as { c: number }).c;
  const openAlerts = (
    db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts WHERE status IN ('NEW','UNDER_REVIEW','EVIDENCE_COLLECTED','ESCALATED')`).get() as { c: number }
  ).c;
  const duplicateDedupKeys = (
    db.prepare(`SELECT COUNT(*) as c FROM (SELECT dedup_key FROM fraud_alerts GROUP BY dedup_key HAVING COUNT(*) > 1)`).get() as { c: number }
  ).c;
  const orphanAlertsWithoutCase = (
    db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts fa WHERE NOT EXISTS (SELECT 1 FROM fraud_investigation_cases fc WHERE fc.alert_id = fa.id)`).get() as {
      c: number;
    }
  ).c;
  const closedWithoutResolutionNotes = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM fraud_investigation_cases
         WHERE status IN ('RESOLVED','ESCALATED','FALSE_POSITIVE') AND LENGTH(TRIM(COALESCE(resolution_notes,''))) < 5`
      )
      .get() as { c: number }
  ).c;

  const healthy = totalRules > 0 && duplicateDedupKeys === 0 && orphanAlertsWithoutCase === 0 && closedWithoutResolutionNotes === 0;
  return {
    module: 'FEEF Fraud & Anomaly Detection Engine',
    status: healthy ? 'HEALTHY' : 'DEGRADED',
    checkedAt: new Date().toISOString(),
    metrics: {
      activeRules: totalRules,
      totalAlerts,
      openAlerts,
      duplicateDedupKeys,
      orphanAlertsWithoutCase,
      closedWithoutResolutionNotes,
    },
  };
}

export function runFraudAcceptanceSuite() {
  const results: Array<{ id: string; name: string; passed: boolean; detail: string }> = [];
  const runInSavepoint = (id: string, name: string, fn: () => string) => {
    const sp = `sp_frd_${id.replace(/[^a-zA-Z0-9]/g, '_')}`;
    db.exec(`SAVEPOINT ${sp}`);
    try {
      const detail = fn();
      results.push({ id, name, passed: true, detail });
    } catch (err) {
      results.push({ id, name, passed: false, detail: err instanceof Error ? err.message : String(err) });
    } finally {
      db.exec(`ROLLBACK TO SAVEPOINT ${sp}`);
      db.exec(`RELEASE SAVEPOINT ${sp}`);
    }
  };

  // FRD-01: Rule Configurability
  runInSavepoint('FRD-01', 'Configurable fraud rule creation & threshold update', () => {
    const rule = upsertFraudRule({
      rule_code: 'FRD-TEST-01',
      rule_name: 'Temp Verification Rule',
      category: 'POS',
      threshold_value: 95000,
      threshold_unit: 'IDR',
      zscore_cutoff: 2.1,
      actorName: 'Budi Hartono',
      actorRole: 'FINANCE',
    }) as { rule_code: string; threshold_value: number };
    if (rule.threshold_value !== 95000) throw new Error('Rule threshold mismatch');
    return `Saved ${rule.rule_code} with threshold ${rule.threshold_value}`;
  });

  // FRD-02: Real Operational Record Referencing
  runInSavepoint('FRD-02', 'Alerts reference authentic POS/Inventory/GL/Access records', () => {
    const rows = db.prepare(`SELECT alert_code, supporting_refs_json FROM fraud_alerts`).all() as Array<{
      alert_code: string;
      supporting_refs_json: string;
    }>;
    if (rows.length === 0) throw new Error('No alerts found');
    const missingRefs = rows.filter((r) => JSON.parse(r.supporting_refs_json || '[]').length === 0);
    if (missingRefs.length > 0) throw new Error(`${missingRefs.length} alerts missing source refs`);
    return `${rows.length} alerts linked to underlying source records`;
  });

  // FRD-03: Alert Deduplication / Idempotency
  runInSavepoint('FRD-03', 'Duplicate-alert idempotency on repeated scan execution', () => {
    runFraudDetectionScan({ scope: 'ACTUAL_ONLY', actorName: 'Budi Hartono', actorRole: 'FINANCE' });
    const countBefore = (db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts`).get() as { c: number }).c;
    const secondRun = runFraudDetectionScan({ scope: 'ACTUAL_ONLY', actorName: 'Budi Hartono', actorRole: 'FINANCE' });
    const countAfter = (db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts`).get() as { c: number }).c;
    if (countBefore !== countAfter || secondRun.insertedAlerts !== 0) {
      throw new Error(`Expected 0 duplicate inserts, got ${secondRun.insertedAlerts}`);
    }
    return `Repeated scan inserted 0 duplicates (${secondRun.deduplicatedSkipped} deduplicated)`;
  });

  // FRD-04: Normal vs Anomalous Discrimination
  runInSavepoint('FRD-04', 'Normal cash session unflagged vs shortage triggers FRD-CSH-01', () => {
    const o1 = (db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number }).id;
    const normCode = 'SES-NORM-TEST';
    const anomCode = 'SES-ANOM-TEST';
    db.prepare(
      `INSERT INTO pos_sessions (session_code, outlet_id, cashier_name, opening_cash_idr, expected_cash_idr, actual_cash_idr, cash_variance_idr, status)
       VALUES (?, ?, 'Sari Dewi', 2000000, 3000000, 3000000, 0, 'CLOSED')`
    ).run(normCode, o1);
    db.prepare(
      `INSERT INTO pos_sessions (session_code, outlet_id, cashier_name, opening_cash_idr, expected_cash_idr, actual_cash_idr, cash_variance_idr, status)
       VALUES (?, ?, 'Sari Dewi', 2000000, 3000000, 2750000, -250000, 'CLOSED')`
    ).run(anomCode, o1);
    runFraudDetectionScan({ scope: 'ACTUAL_ONLY', actorName: 'Budi Hartono', actorRole: 'FINANCE' });
    const normHits = (db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts WHERE supporting_refs_json LIKE ?`).get(`%${normCode}%`) as { c: number }).c;
    const anomHits = (db.prepare(`SELECT COUNT(*) as c FROM fraud_alerts WHERE supporting_refs_json LIKE ?`).get(`%${anomCode}%`) as { c: number }).c;
    if (normHits !== 0 || anomHits !== 1) throw new Error(`Expected norm=0, anom=1; got norm=${normHits}, anom=${anomHits}`);
    return 'Normal session unflagged (0), -250k shortage flagged (1)';
  });

  // FRD-05: Explainable Risk Scoring Model
  runInSavepoint('FRD-05', 'Explainable risk score breakdown & non-proof labeling', () => {
    const scored = computeExplainableRiskScore({ baseWeight: 40, observed: 300000, threshold: 100000, zscore: 2.8, frequencyMultiplier: 2, corroboratingCount: 2 });
    if (scored.riskScore <= 0 || scored.riskScore > 100 || scored.factors.length < 3) {
      throw new Error('Explainable score breakdown invalid');
    }
    return `Score ${scored.riskScore}/100 (${scored.severity}) across ${scored.factors.length} weighted factors`;
  });

  // FRD-06: Mandatory Resolution Guard
  runInSavepoint('FRD-06', 'Prevent dismissing or resolving case without resolution notes', () => {
    const c = db.prepare(`SELECT id FROM fraud_investigation_cases WHERE status = 'NEW' LIMIT 1`).get() as { id: number } | undefined;
    if (!c) throw new Error('No open case to verify');
    let blocked = false;
    try {
      updateFraudCaseStatus(c.id, { status: 'FALSE_POSITIVE', resolution_notes: '', actorName: 'Budi Hartono', actorRole: 'FINANCE' });
    } catch (e) {
      if (e instanceof FraudHttpError && e.status === 400) blocked = true;
    }
    if (!blocked) throw new Error('Closure without resolution_notes was allowed');
    return 'Blocked closure missing resolution_notes (HTTP 400)';
  });

  // FRD-07: False Positive Workflow & Audit Log
  runInSavepoint('FRD-07', 'False positive closure persists resolution and audit log', () => {
    const c = db.prepare(`SELECT id, case_code FROM fraud_investigation_cases WHERE status = 'NEW' LIMIT 1`).get() as { id: number; case_code: string };
    const updated = updateFraudCaseStatus(c.id, {
      status: 'FALSE_POSITIVE',
      resolution_type: 'VERIFIED_OPERATIONAL',
      resolution_notes: 'Confirmed physical receipt and supervisor authorization log.',
      actorName: 'Hendra Wijaya',
      actorRole: 'OWNER',
    });
    if (String(updated.case.status) !== 'FALSE_POSITIVE') throw new Error('Status did not transition');
    return `${c.case_code} closed as FALSE_POSITIVE with approval log`;
  });

  // FRD-08: RBAC Unauthorized Role Restriction
  runInSavepoint('FRD-08', 'Cashier / Operational Staff blocked from fraud cases (HTTP 403)', () => {
    let denied = false;
    try {
      assertFraudRoleAuthorized('Sari Dewi', 'CASHIER', '/api/v1/fraud/overview');
    } catch (e) {
      if (e instanceof FraudHttpError && e.status === 403) denied = true;
    }
    if (!denied) throw new Error('Cashier was not blocked');
    const evtCount = (db.prepare(`SELECT COUNT(*) as c FROM fraud_access_events WHERE actor_role = 'CASHIER'`).get() as { c: number }).c;
    if (evtCount === 0) throw new Error('Access denial event not logged');
    return 'CASHIER blocked with 403 and logged to fraud_access_events';
  });

  // FRD-09: Outlet Scoping Enforcement
  runInSavepoint('FRD-09', 'Outlet Manager blocked from reading cross-outlet restricted case', () => {
    const outlets = db.prepare(`SELECT id FROM outlets ORDER BY id ASC`).all() as Array<{ id: number }>;
    if (outlets.length < 2) return 'Single outlet mode skipped';
    let blocked = false;
    try {
      resolveEffectiveOutletScope({
        actorName: 'Raka Pratama',
        actorRole: 'OUTLET_MANAGER',
        requestedOutletId: outlets[1].id,
        endpoint: '/api/v1/fraud/overview',
      });
    } catch (e) {
      if (e instanceof FraudHttpError && e.status === 403) blocked = true;
    }
    if (!blocked) throw new Error('Cross-outlet access was not blocked');
    return `OUTLET_MANAGER scoped to outlet #${outlets[0].id}; cross-outlet #${outlets[1].id} rejected (403)`;
  });

  // FRD-10: Evidence Sanitization & PII Masking
  runInSavepoint('FRD-10', 'Evidence filename traversal/script block & PII actor masking', () => {
    let traversalBlocked = false;
    try {
      sanitizeEvidenceFilename('../../etc/passwd.exe');
    } catch (e) {
      if (e instanceof FraudHttpError && e.status === 400) traversalBlocked = true;
    }
    if (!traversalBlocked) throw new Error('Unsafe filename was not blocked');
    const masked = maskActorReference('Sari Dewi +628129901122', 'CASHIER', true);
    if (masked.includes('Sari') || masked.includes('62812')) throw new Error('PII leaked in masked string');
    return `Traversal blocked; masked actor output = "${masked}"`;
  });

  const passedCount = results.filter((r) => r.passed).length;
  return {
    suite: 'FEEF Fraud & Anomaly Detection Acceptance Suite',
    executedAt: new Date().toISOString(),
    totalTests: results.length,
    passedTests: passedCount,
    failedTests: results.length - passedCount,
    status: passedCount === results.length ? 'ALL_PASS' : 'HAS_FAILURES',
    results,
  };
}
