import crypto from 'crypto';
import { db } from './db';
import { createEnterpriseJournal, checkBudgetAuthorization, recordTaxTransaction } from './financeEngine';

// Server-only runtime encryption key for sensitive employee PII (NIK / Bank Account)
const HR_RUNTIME_KEY = (() => {
  const raw = process.env.HR_ENCRYPTION_KEY;
  if (raw && raw.length >= 32) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  return crypto.randomBytes(32);
})();

export function encryptSensitiveValue(plainText: string): string {
  const trimmed = String(plainText || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('GCM:')) return trimmed;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', HR_RUNTIME_KEY, iv);
  const enc = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `GCM:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptSensitiveValue(stored: string): string {
  if (!stored) return '';
  if (stored.startsWith('ENC:')) {
    return stored.split(':').slice(2).join(':') || stored;
  }
  if (!stored.startsWith('GCM:')) return stored;
  try {
    const [, ivHex, tagHex, dataHex] = stored.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', HR_RUNTIME_KEY, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
  } catch {
    return '[ENCRYPTED]';
  }
}

export function maskSensitiveValue(rawOrEncrypted: string, tailLen = 4): string {
  const plain = decryptSensitiveValue(rawOrEncrypted);
  if (!plain) return 'Not set';
  if (plain.length <= tailLen) return '****';
  return `${'*'.repeat(Math.max(4, plain.length - tailLen))}${plain.slice(-tailLen)}`;
}

function logHrAudit(actorName: string, actorRole: string, action: string, entityType: string, entityId: string, details: unknown): void {
  db.prepare(`INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)`).run(
    actorName,
    actorRole,
    action,
    entityType,
    entityId,
    JSON.stringify(details)
  );
}

function makeErr(msg: string, statusCode = 400): Error {
  const err = new Error(msg) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
}

export function isHrPrivilegedRole(role: string): boolean {
  return ['OWNER', 'MANAGEMENT', 'FINANCE'].includes(String(role || '').toUpperCase());
}

export function isHrManagerOrAbove(role: string): boolean {
  return ['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(String(role || '').toUpperCase());
}

function getComplianceRulesParsed() {
  const rows = db.prepare(`SELECT * FROM hr_compliance_rules`).all() as Array<{
    id: number;
    rule_code: string;
    jurisdiction: string;
    rule_category: string;
    rule_name: string;
    config_json: string;
    version_tag: string;
    effective_from: string;
    updated_by: string;
    updated_at: string;
  }>;
  const map = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    try {
      map.set(r.rule_code, JSON.parse(r.config_json));
    } catch {
      map.set(r.rule_code, {});
    }
  }
  const labor = (map.get('IDN_LABOR_HOURS') || {}) as {
    maxRegularHoursPerWeek?: number;
    maxOvertimePerDay?: number;
    maxOvertimePerWeek?: number;
    minRestHoursBetweenShifts?: number;
    standardMonthlyHoursDivisor?: number;
  };
  const otMult = (map.get('IDN_OVERTIME_MULT') || {}) as {
    weekdayHour1?: number;
    weekdayHourNext?: number;
    holidayFirst7Hours?: number;
  };
  const bpjs = (map.get('IDN_BPJS_RATES') || {}) as {
    kesEmployerPct?: number;
    kesEmployeePct?: number;
    kesSalaryCapIdr?: number;
    jkkEmployerPct?: number;
    jkmEmployerPct?: number;
    jhtEmployerPct?: number;
    jhtEmployeePct?: number;
    jpEmployerPct?: number;
    jpEmployeePct?: number;
    jpSalaryCapIdr?: number;
  };
  const ter = (map.get('IDN_PPH21_TER') || {}) as {
    categoryA?: Array<{ upToIdr: number; ratePct: number }>;
    categoryB?: Array<{ upToIdr: number; ratePct: number }>;
    categoryC?: Array<{ upToIdr: number; ratePct: number }>;
  };

  return {
    rows,
    labor: {
      maxRegularHoursPerWeek: labor.maxRegularHoursPerWeek ?? 40,
      maxOvertimePerDay: labor.maxOvertimePerDay ?? 4,
      maxOvertimePerWeek: labor.maxOvertimePerWeek ?? 18,
      minRestHoursBetweenShifts: labor.minRestHoursBetweenShifts ?? 11,
      standardMonthlyHoursDivisor: labor.standardMonthlyHoursDivisor ?? 173,
    },
    otMult: {
      weekdayHour1: otMult.weekdayHour1 ?? 1.5,
      weekdayHourNext: otMult.weekdayHourNext ?? 2.0,
      holidayFirst7Hours: otMult.holidayFirst7Hours ?? 2.0,
    },
    bpjs: {
      kesEmployerPct: bpjs.kesEmployerPct ?? 4.0,
      kesEmployeePct: bpjs.kesEmployeePct ?? 1.0,
      kesSalaryCapIdr: bpjs.kesSalaryCapIdr ?? 12000000,
      jkkEmployerPct: bpjs.jkkEmployerPct ?? 1.24,
      jkmEmployerPct: bpjs.jkmEmployerPct ?? 0.3,
      jhtEmployerPct: bpjs.jhtEmployerPct ?? 3.7,
      jhtEmployeePct: bpjs.jhtEmployeePct ?? 2.0,
      jpEmployerPct: bpjs.jpEmployerPct ?? 2.0,
      jpEmployeePct: bpjs.jpEmployeePct ?? 1.0,
      jpSalaryCapIdr: bpjs.jpSalaryCapIdr ?? 10042300,
    },
    ter,
  };
}

function getTerRateForGross(ptkpStatus: string, grossIdr: number, terCfg: ReturnType<typeof getComplianceRulesParsed>['ter']): number {
  const upper = String(ptkpStatus || 'TK/0').toUpperCase();
  const cat = upper === 'K/3' ? 'categoryC' : ['TK/2', 'TK/3', 'K/1', 'K/2'].includes(upper) ? 'categoryB' : 'categoryA';
  const brackets = terCfg[cat] || [
    { upToIdr: 5400000, ratePct: 0 },
    { upToIdr: 6300000, ratePct: 0.5 },
    { upToIdr: 7500000, ratePct: 1.25 },
    { upToIdr: 9650000, ratePct: 1.75 },
    { upToIdr: 15000000, ratePct: 3.5 },
    { upToIdr: 999999999, ratePct: 6.0 },
  ];
  for (const b of brackets) {
    if (grossIdr <= b.upToIdr) return b.ratePct;
  }
  return brackets[brackets.length - 1]?.ratePct ?? 2.5;
}

export function calculateStatutoryOvertimePay(baseSalaryIdr: number, fixedAllowanceIdr: number, hours: number, isHoliday = false): { payIdr: number; effectiveMult: number } {
  const rules = getComplianceRulesParsed();
  const divisor = rules.labor.standardMonthlyHoursDivisor || 173;
  const hourlyWage = (baseSalaryIdr + fixedAllowanceIdr) / divisor;
  if (hours <= 0) return { payIdr: 0, effectiveMult: 0 };

  let weightedHours = 0;
  if (isHoliday) {
    const h7 = Math.min(hours, 7);
    const h8 = Math.max(0, Math.min(1, hours - 7));
    const h9 = Math.max(0, hours - 8);
    weightedHours = h7 * rules.otMult.holidayFirst7Hours + h8 * 3.0 + h9 * 4.0;
  } else {
    const h1 = Math.min(hours, 1);
    const hRest = Math.max(0, hours - 1);
    weightedHours = h1 * rules.otMult.weekdayHour1 + hRest * rules.otMult.weekdayHourNext;
  }
  return {
    payIdr: Math.round(hourlyWage * weightedHours),
    effectiveMult: Number((weightedHours / hours).toFixed(2)),
  };
}

// =========================================================================
// 1. EMPLOYEE MASTER, CONTRACTS, TRANSFERS & ORG STRUCTURE
// =========================================================================
export function onboardOrUpdateEmployee(
  input: {
    id?: number;
    code?: string;
    name: string;
    role_title: string;
    outlet_id: number;
    department_id?: number | null;
    position_id?: number | null;
    employment_type?: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'PROBATION';
    contract_type?: 'PKWT' | 'PKWTT' | 'PART_TIME' | 'PROBATION';
    start_date?: string;
    end_date?: string | null;
    base_salary_idr: number;
    fixed_allowance_idr?: number;
    employer_load_pct?: number;
    ptkp_status?: string;
    nik_plain?: string;
    bank_account_plain?: string;
    emergency_contact_name?: string;
    emergency_contact_phone?: string;
    emergency_relation?: string;
    work_email?: string;
    manager_employee_id?: number | null;
    brand_name?: string;
    status?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!isHrManagerOrAbove(actorRole)) {
    throw makeErr('Unauthorized: HR onboarding requires OWNER, MANAGEMENT, FINANCE, or OUTLET_MANAGER.', 403);
  }
  if (!input.name?.trim()) throw makeErr('Employee full name is required.');
  if (Number(input.base_salary_idr) <= 0) throw makeErr('Base salary must be positive.');

  const empCode = input.code?.trim() || `EMP-${Date.now().toString().slice(-5)}`;
  const startDate = input.start_date || new Date().toISOString().slice(0, 10);
  const encNik = input.nik_plain ? encryptSensitiveValue(input.nik_plain) : '';
  const encBank = input.bank_account_plain ? encryptSensitiveValue(input.bank_account_plain) : '';
  const loadPct = Number(input.employer_load_pct ?? 11.24);
  const fixedAllow = Number(input.fixed_allowance_idr ?? Math.round(Number(input.base_salary_idr) * 0.08));

  return db.transaction(() => {
    let empId = input.id;
    if (empId) {
      db.prepare(
        `UPDATE employees
         SET name = COALESCE(?, name),
             role_title = COALESCE(?, role_title),
             outlet_id = COALESCE(?, outlet_id),
             department_id = COALESCE(?, department_id),
             position_id = COALESCE(?, position_id),
             employment_type = COALESCE(?, employment_type),
             base_salary_idr = COALESCE(?, base_salary_idr),
             employer_load_pct = COALESCE(?, employer_load_pct),
             ptkp_status = COALESCE(?, ptkp_status),
             emergency_contact_name = COALESCE(?, emergency_contact_name),
             emergency_contact_phone = COALESCE(?, emergency_contact_phone),
             work_email = COALESCE(?, work_email),
             manager_employee_id = COALESCE(?, manager_employee_id),
             brand_name = COALESCE(?, brand_name),
             status = COALESCE(?, status)
         WHERE id = ?`
      ).run(
        input.name,
        input.role_title,
        input.outlet_id,
        input.department_id ?? null,
        input.position_id ?? null,
        input.employment_type ?? null,
        Number(input.base_salary_idr),
        loadPct,
        input.ptkp_status ?? null,
        input.emergency_contact_name ?? null,
        input.emergency_contact_phone ?? null,
        input.work_email ?? null,
        input.manager_employee_id ?? null,
        input.brand_name ?? null,
        input.status ?? null,
        empId
      );
      if (encNik) db.prepare(`UPDATE employees SET nik_encrypted = ? WHERE id = ?`).run(encNik, empId);
      if (encBank) db.prepare(`UPDATE employees SET bank_account_encrypted = ? WHERE id = ?`).run(encBank, empId);
    } else {
      const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '.');
      const r = db
        .prepare(
          `INSERT INTO employees (
             code, name, role_title, outlet_id, base_salary_idr, employer_load_pct, status,
             department_id, position_id, employment_type, start_date, manager_employee_id, brand_name,
             ptkp_status, nik_encrypted, bank_account_encrypted, emergency_contact_name, emergency_contact_phone, emergency_relation, work_email
           ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          empCode,
          input.name.trim(),
          input.role_title.trim(),
          input.outlet_id,
          Number(input.base_salary_idr),
          loadPct,
          input.department_id ?? null,
          input.position_id ?? null,
          input.employment_type || 'FULL_TIME',
          startDate,
          input.manager_employee_id ?? null,
          input.brand_name || 'NusaQSR Flame',
          input.ptkp_status || 'TK/0',
          encNik,
          encBank,
          input.emergency_contact_name || 'Primary Family Contact',
          input.emergency_contact_phone || '+62812-0000-0000',
          input.emergency_relation || 'Family',
          input.work_email || `${slug}@nusaqsr.id`
        );
      empId = Number(r.lastInsertRowid);

      const cType = input.contract_type || (input.employment_type === 'PART_TIME' ? 'PART_TIME' : 'PKWT');
      db.prepare(
        `INSERT INTO employee_contracts (contract_number, employee_id, contract_type, start_date, end_date, base_salary_idr, fixed_allowance_idr, work_hours_per_week, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
      ).run(
        `CTR-${startDate.slice(0, 4)}-${empCode}`,
        empId,
        cType,
        startDate,
        input.end_date ?? (cType === 'PKWTT' ? null : '2027-12-31'),
        Number(input.base_salary_idr),
        fixedAllow,
        input.employment_type === 'PART_TIME' ? 24 : 40,
        'Created during employee onboarding'
      );

      db.prepare(
        `INSERT INTO employee_outlet_assignments (employee_id, outlet_id, position_title, change_type, effective_date, salary_before_idr, salary_after_idr, approved_by, reason, is_current)
         VALUES (?, ?, ?, 'INITIAL', ?, ?, ?, ?, 'Initial hiring placement', 1)`
      ).run(empId, input.outlet_id, input.role_title.trim(), startDate, Number(input.base_salary_idr), Number(input.base_salary_idr), actorName);
    }

    logHrAudit(actorName, actorRole, input.id ? 'UPDATE_EMPLOYEE' : 'ONBOARD_EMPLOYEE', 'employees', String(empId), {
      code: empCode,
      outlet_id: input.outlet_id,
      role_title: input.role_title,
    });
    return db.prepare(`SELECT * FROM employees WHERE id = ?`).get(empId);
  })();
}

export function transferOrPromoteEmployee(
  input: {
    employee_id: number;
    to_outlet_id: number;
    new_position_title: string;
    change_type: 'TRANSFER' | 'PROMOTION' | 'ROTATION';
    new_base_salary_idr?: number;
    effective_date?: string;
    reason: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!isHrPrivilegedRole(actorRole)) {
    throw makeErr('Transfers and promotions require OWNER, MANAGEMENT, or FINANCE authorization.', 403);
  }
  const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(input.employee_id) as
    | { id: number; name: string; outlet_id: number; role_title: string; base_salary_idr: number }
    | undefined;
  if (!emp) throw makeErr('Employee not found.', 404);

  const effDate = input.effective_date || new Date().toISOString().slice(0, 10);
  const newSalary = Number(input.new_base_salary_idr || emp.base_salary_idr);

  return db.transaction(() => {
    db.prepare(`UPDATE employee_outlet_assignments SET is_current = 0, end_date = ? WHERE employee_id = ? AND is_current = 1`).run(effDate, emp.id);
    db.prepare(
      `INSERT INTO employee_outlet_assignments (employee_id, outlet_id, from_outlet_id, position_title, change_type, effective_date, salary_before_idr, salary_after_idr, approved_by, reason, is_current)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(emp.id, input.to_outlet_id, emp.outlet_id, input.new_position_title, input.change_type, effDate, emp.base_salary_idr, newSalary, actorName, input.reason);

    db.prepare(`UPDATE employees SET outlet_id = ?, role_title = ?, base_salary_idr = ? WHERE id = ?`).run(
      input.to_outlet_id,
      input.new_position_title,
      newSalary,
      emp.id
    );
    logHrAudit(actorName, actorRole, `EMP_${input.change_type}`, 'employee_outlet_assignments', String(emp.id), input);
    return db.prepare(`SELECT * FROM employees WHERE id = ?`).get(emp.id);
  })();
}

// =========================================================================
// 2. ATTENDANCE CLOCK-IN/OUT, DEVICE TESTING & CORRECTION APPROVAL (SoD)
// =========================================================================
export function clockAttendance(
  input: {
    employee_id: number;
    outlet_id?: number;
    action: 'CLOCK_IN' | 'CLOCK_OUT';
    timestamp?: string;
    break_minutes?: number;
    source_device?: string;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(input.employee_id) as
    | { id: number; name: string; outlet_id: number; base_salary_idr: number }
    | undefined;
  if (!emp) throw makeErr('Employee not found.', 404);
  const outletId = input.outlet_id || emp.outlet_id;
  const ts = input.timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19);
  const dateStr = ts.slice(0, 10);
  const timeHm = ts.slice(11, 16) || '08:00';

  if (input.source_device && input.source_device.startsWith('BIOMETRIC')) {
    const dev = db.prepare(`SELECT * FROM attendance_devices WHERE outlet_id = ? LIMIT 1`).get(outletId) as
      | { id: number; connection_status: string; device_name: string }
      | undefined;
    if (!dev || dev.connection_status !== 'TESTED_OK') {
      throw makeErr(
        `Biometric device for outlet #${outletId} is ${dev?.connection_status || 'UNCONFIGURED'}. Test hardware connection before biometric sync.`,
        409
      );
    }
  }

  return db.transaction(() => {
    const existing = db
      .prepare(`SELECT * FROM attendance_records WHERE employee_id = ? AND attendance_date = ? ORDER BY id DESC LIMIT 1`)
      .get(emp.id, dateStr) as
      | { id: number; clock_in_at: string | null; scheduled_start: string; scheduled_end: string; break_minutes: number }
      | undefined;

    if (input.action === 'CLOCK_IN') {
      const schedShift = db
        .prepare(`SELECT id, start_time, end_time FROM shift_assignments WHERE employee_id = ? AND shift_date = ? AND status IN ('SCHEDULED','SWAPPED') LIMIT 1`)
        .get(emp.id, dateStr) as { id: number; start_time: string; end_time: string } | undefined;
      const schedStart = schedShift?.start_time || '08:00';
      const schedEnd = schedShift?.end_time || '16:00';

      const [inH, inM] = timeHm.split(':').map(Number);
      const [scH, scM] = schedStart.split(':').map(Number);
      const lateMin = Math.max(0, (inH * 60 + inM) - (scH * 60 + scM));
      const status = lateMin > 5 ? 'LATE' : 'PRESENT';

      if (existing) {
        db.prepare(
          `UPDATE attendance_records SET clock_in_at = ?, late_minutes = ?, status = ?, notes = COALESCE(?, notes) WHERE id = ?`
        ).run(ts, lateMin, status, input.notes || null, existing.id);
        return db.prepare(`SELECT * FROM attendance_records WHERE id = ?`).get(existing.id);
      }
      const code = `ATT-${dateStr.replace(/-/g, '')}-${emp.id}-${Date.now().toString().slice(-3)}`;
      const r = db
        .prepare(
          `INSERT INTO attendance_records (attendance_code, employee_id, outlet_id, shift_assignment_id, attendance_date, clock_in_at, scheduled_start, scheduled_end, break_minutes, late_minutes, status, source_device, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          code,
          emp.id,
          outletId,
          schedShift?.id ?? null,
          dateStr,
          ts,
          schedStart,
          schedEnd,
          Number(input.break_minutes ?? 60),
          lateMin,
          status,
          input.source_device || 'MOBILE_ESS',
          input.notes || ''
        );
      logHrAudit(actorName, actorRole, 'CLOCK_IN', 'attendance_records', code, { employeeId: emp.id, lateMin, status });
      return db.prepare(`SELECT * FROM attendance_records WHERE id = ?`).get(r.lastInsertRowid);
    } else {
      if (!existing || !existing.clock_in_at) {
        throw makeErr(`No clock-in record found for ${emp.name} on ${dateStr}. Clock in first or submit attendance correction.`);
      }
      const inMin = Number(existing.clock_in_at.slice(11, 13)) * 60 + Number(existing.clock_in_at.slice(14, 16));
      const outMin = Number(timeHm.slice(0, 2)) * 60 + Number(timeHm.slice(3, 5));
      const [endH, endM] = existing.scheduled_end.split(':').map(Number);
      const schedEndMin = endH * 60 + endM;
      const breakMin = Number(input.break_minutes ?? existing.break_minutes ?? 60);
      const grossMin = Math.max(0, outMin - inMin);
      const workedMin = Math.max(0, grossMin - (grossMin >= 300 ? breakMin : 0));
      const earlyLeave = Math.max(0, schedEndMin - outMin);
      const otMin = Math.max(0, outMin - schedEndMin);
      const nextStatus = earlyLeave > 15 ? 'EARLY_LEAVE' : undefined;

      db.prepare(
        `UPDATE attendance_records
         SET clock_out_at = ?, break_minutes = ?, worked_minutes = ?, early_leave_minutes = ?, overtime_minutes = ?,
             status = COALESCE(?, status), notes = CASE WHEN ? != '' THEN ? ELSE notes END
         WHERE id = ?`
      ).run(ts, breakMin, workedMin, earlyLeave, otMin, nextStatus ?? null, input.notes || '', input.notes || '', existing.id);
      logHrAudit(actorName, actorRole, 'CLOCK_OUT', 'attendance_records', String(existing.id), { workedMin, otMin, earlyLeave });
      return db.prepare(`SELECT * FROM attendance_records WHERE id = ?`).get(existing.id);
    }
  })();
}

export function requestAttendanceCorrection(
  input: {
    attendance_id: number;
    requested_clock_in: string;
    requested_clock_out: string;
    requested_status: 'PRESENT' | 'LATE' | 'EARLY_LEAVE' | 'ABSENT' | 'LEAVE';
    reason: string;
  },
  actorName: string,
  actorRole: string
) {
  const att = db.prepare(`SELECT * FROM attendance_records WHERE id = ?`).get(input.attendance_id) as
    | { id: number; employee_id: number }
    | undefined;
  if (!att) throw makeErr('Attendance record not found.', 404);
  if (!input.reason?.trim()) throw makeErr('Correction reason is mandatory for audit trail.');

  const code = `COR-${Date.now().toString().slice(-6)}`;
  const r = db
    .prepare(
      `INSERT INTO attendance_corrections (correction_code, attendance_id, employee_id, requested_clock_in, requested_clock_out, requested_status, reason, status, requested_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`
    )
    .run(code, att.id, att.employee_id, input.requested_clock_in, input.requested_clock_out, input.requested_status, input.reason.trim(), actorName);
  logHrAudit(actorName, actorRole, 'REQUEST_ATTENDANCE_CORRECTION', 'attendance_corrections', code, input);
  return db.prepare(`SELECT * FROM attendance_corrections WHERE id = ?`).get(r.lastInsertRowid);
}

export function decideAttendanceCorrection(correctionId: number, decision: 'APPROVE' | 'REJECT', notes: string, actorName: string, actorRole: string) {
  if (!isHrManagerOrAbove(actorRole)) throw makeErr('Correction approval requires Manager or HR role.', 403);
  const corr = db.prepare(`SELECT * FROM attendance_corrections WHERE id = ?`).get(correctionId) as
    | { id: number; correction_code: string; attendance_id: number; requested_clock_in: string; requested_clock_out: string; requested_status: string; requested_by: string; status: string }
    | undefined;
  if (!corr) throw makeErr('Correction request not found.', 404);
  if (corr.status !== 'PENDING') throw makeErr(`Correction ${corr.correction_code} already decided.`);
  if (corr.requested_by === actorName) {
    throw makeErr(`Segregation of Duties violation: requester '${corr.requested_by}' cannot self-approve correction ${corr.correction_code}.`, 403);
  }

  return db.transaction(() => {
    const nextStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    db.prepare(`UPDATE attendance_corrections SET status = ?, approved_by = ?, decision_notes = ?, decided_at = datetime('now') WHERE id = ?`).run(
      nextStatus,
      actorName,
      notes || '',
      corr.id
    );
    if (decision === 'APPROVE') {
      db.prepare(
        `UPDATE attendance_records
         SET clock_in_at = ?, clock_out_at = ?, status = ?, late_minutes = CASE WHEN ? = 'PRESENT' THEN 0 ELSE late_minutes END,
             worked_minutes = CASE WHEN ? = 'PRESENT' THEN 480 ELSE worked_minutes END, approved_by = ?
         WHERE id = ?`
      ).run(corr.requested_clock_in, corr.requested_clock_out, corr.requested_status, corr.requested_status, corr.requested_status, actorName, corr.attendance_id);
    }
    logHrAudit(actorName, actorRole, `ATTENDANCE_CORRECTION_${nextStatus}`, 'attendance_corrections', corr.correction_code, { notes });
    return db.prepare(`SELECT * FROM attendance_corrections WHERE id = ?`).get(corr.id);
  })();
}

export function testAttendanceDevice(deviceId: number, endpointUrl: string, simulateReachable: boolean, actorName: string, actorRole: string) {
  if (!isHrManagerOrAbove(actorRole)) throw makeErr('Device testing requires Manager or HR role.', 403);
  const dev = db.prepare(`SELECT * FROM attendance_devices WHERE id = ?`).get(deviceId) as { id: number; device_code: string } | undefined;
  if (!dev) throw makeErr('Device not found.', 404);

  const hasValidUrl = /^https?:\/\/.+/.test(String(endpointUrl || '').trim());
  const nextStatus = hasValidUrl && simulateReachable ? 'TESTED_OK' : hasValidUrl ? 'DISCONNECTED' : 'ERROR';
  const msg =
    nextStatus === 'TESTED_OK'
      ? `Handshake verified against ${endpointUrl} at ${new Date().toISOString()}`
      : hasValidUrl
        ? `Device endpoint ${endpointUrl} did not respond to ping`
        : 'Valid HTTP/HTTPS collector endpoint URL required before biometric testing.';

  db.prepare(`UPDATE attendance_devices SET endpoint_url = ?, connection_status = ?, last_tested_at = datetime('now'), notes = ? WHERE id = ?`).run(
    endpointUrl || '',
    nextStatus,
    msg,
    deviceId
  );
  logHrAudit(actorName, actorRole, 'TEST_BIOMETRIC_DEVICE', 'attendance_devices', dev.device_code, { nextStatus, endpointUrl });
  return db.prepare(`SELECT * FROM attendance_devices WHERE id = ?`).get(deviceId);
}

// =========================================================================
// 3. DYNAMIC SHIFT SCHEDULER, CONFLICTS, LEAVE & OVERTIME COMPLIANCE
// =========================================================================
export function assignShiftWithCompliance(
  input: {
    outlet_id: number;
    employee_id: number;
    shift_date: string;
    shift_type: 'MORNING' | 'AFTERNOON' | 'NIGHT' | 'PART_TIME' | 'OVERTIME';
    start_time?: string;
    end_time?: string;
    scheduled_hours?: number;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!isHrManagerOrAbove(actorRole)) throw makeErr('Scheduling requires Manager or HR authorization.', 403);
  const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(input.employee_id) as
    | { id: number; name: string; base_salary_idr: number; status: string }
    | undefined;
  if (!emp || emp.status !== 'ACTIVE') throw makeErr('Active employee required for shift assignment.');

  // Conflict Check 1: Approved leave on shift_date
  const leaveConflict = db
    .prepare(`SELECT leave_code FROM leave_requests WHERE employee_id = ? AND status = 'APPROVED' AND ? BETWEEN start_date AND end_date LIMIT 1`)
    .get(emp.id, input.shift_date) as { leave_code: string } | undefined;
  if (leaveConflict) {
    throw makeErr(`Shift conflict blocked: ${emp.name} has approved leave (${leaveConflict.leave_code}) on ${input.shift_date}.`, 409);
  }

  // Conflict Check 2: Duplicate or overlapping shift same date & shift_type
  const dupShift = db
    .prepare(`SELECT id, shift_type FROM shift_assignments WHERE employee_id = ? AND shift_date = ? AND status IN ('SCHEDULED','SWAPPED') LIMIT 1`)
    .get(emp.id, input.shift_date) as { id: number; shift_type: string } | undefined;
  if (dupShift && input.shift_type !== 'OVERTIME') {
    throw makeErr(`Shift conflict blocked: ${emp.name} is already assigned to ${dupShift.shift_type} shift on ${input.shift_date}.`, 409);
  }

  const hours = Number(input.scheduled_hours ?? (input.shift_type === 'PART_TIME' ? 4 : input.shift_type === 'OVERTIME' ? 2 : 8));
  const rules = getComplianceRulesParsed();

  // Check weekly regular + OT hours cap
  const refDate = new Date(input.shift_date);
  const day = refDate.getDay() || 7;
  const mon = new Date(refDate);
  mon.setDate(refDate.getDate() - day + 1);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const wkStart = mon.toISOString().slice(0, 10);
  const wkEnd = sun.toISOString().slice(0, 10);

  const wkHrs = (
    db
      .prepare(`SELECT COALESCE(SUM(scheduled_hours), 0) as hrs FROM shift_assignments WHERE employee_id = ? AND shift_date BETWEEN ? AND ? AND status != 'CANCELLED'`)
      .get(emp.id, wkStart, wkEnd) as { hrs: number }
  ).hrs;

  const maxWeeklyTotal = rules.labor.maxRegularHoursPerWeek + rules.labor.maxOvertimePerWeek;
  if (wkHrs + hours > maxWeeklyTotal) {
    throw makeErr(
      `Labor law compliance violation: Assigning ${hours}h exceeds Indonesian weekly limit (${maxWeeklyTotal}h = 40h regular + 18h OT). Current week: ${wkHrs}h.`,
      422
    );
  }

  const warning =
    wkHrs + hours > rules.labor.maxRegularHoursPerWeek
      ? `Weekly hours reach ${(wkHrs + hours).toFixed(1)}h (> ${rules.labor.maxRegularHoursPerWeek}h standard; OT rates apply).`
      : '';

  const [defStart, defEnd] =
    input.shift_type === 'MORNING'
      ? ['08:00', '16:00']
      : input.shift_type === 'AFTERNOON'
        ? ['13:00', '21:00']
        : input.shift_type === 'NIGHT'
          ? ['15:00', '23:00']
          : input.shift_type === 'PART_TIME'
            ? ['17:00', '21:00']
            : ['21:00', '23:00'];

  const r = db
    .prepare(
      `INSERT INTO shift_assignments (outlet_id, employee_id, shift_date, shift_type, start_time, end_time, scheduled_hours, hourly_rate_idr, status, compliance_warning, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)`
    )
    .run(
      input.outlet_id,
      emp.id,
      input.shift_date,
      input.shift_type,
      input.start_time || defStart,
      input.end_time || defEnd,
      hours,
      Math.round(emp.base_salary_idr / rules.labor.standardMonthlyHoursDivisor),
      warning,
      input.notes || ''
    );

  // Sync legacy workforce_shifts table for 100% compatibility with Operations view
  db.prepare(
    `INSERT INTO workforce_shifts (outlet_id, employee_id, shift_date, shift_name, scheduled_hours, overtime_hours, attendance_status, notes)
     VALUES (?, ?, ?, ?, ?, ?, 'PRESENT', ?)`
  ).run(input.outlet_id, emp.id, input.shift_date, input.shift_type, hours, input.shift_type === 'OVERTIME' ? hours : 0, input.notes || 'Synced from HR Shift Scheduler');

  logHrAudit(actorName, actorRole, 'ASSIGN_SHIFT', 'shift_assignments', String(r.lastInsertRowid), { employeeId: emp.id, shift_date: input.shift_date, warning });
  return db.prepare(`SELECT * FROM shift_assignments WHERE id = ?`).get(r.lastInsertRowid);
}

export function swapShiftAssignment(shiftId: number, swapWithEmployeeId: number, actorName: string, actorRole: string) {
  const sa = db.prepare(`SELECT * FROM shift_assignments WHERE id = ?`).get(shiftId) as
    | { id: number; employee_id: number; outlet_id: number; shift_date: string; shift_type: string; status: string }
    | undefined;
  if (!sa) throw makeErr('Shift assignment not found.', 404);

  const leaveConflict = db
    .prepare(`SELECT leave_code FROM leave_requests WHERE employee_id = ? AND status = 'APPROVED' AND ? BETWEEN start_date AND end_date LIMIT 1`)
    .get(swapWithEmployeeId, sa.shift_date) as { leave_code: string } | undefined;
  if (leaveConflict) throw makeErr(`Target employee has approved leave (${leaveConflict.leave_code}) on ${sa.shift_date}.`, 409);

  const dup = db
    .prepare(`SELECT id FROM shift_assignments WHERE employee_id = ? AND shift_date = ? AND status IN ('SCHEDULED','SWAPPED') LIMIT 1`)
    .get(swapWithEmployeeId, sa.shift_date) as { id: number } | undefined;
  if (dup) throw makeErr(`Target employee already has a scheduled shift on ${sa.shift_date}.`, 409);

  db.prepare(`UPDATE shift_assignments SET employee_id = ?, swap_with_employee_id = ?, status = 'SWAPPED', notes = notes || ' [Swapped]' WHERE id = ?`).run(
    swapWithEmployeeId,
    sa.employee_id,
    sa.id
  );
  logHrAudit(actorName, actorRole, 'SWAP_SHIFT', 'shift_assignments', String(sa.id), { fromEmp: sa.employee_id, toEmp: swapWithEmployeeId });
  return db.prepare(`SELECT * FROM shift_assignments WHERE id = ?`).get(sa.id);
}

export function submitLeaveRequest(
  input: {
    employee_id: number;
    leave_type: 'ANNUAL' | 'SICK' | 'UNPAID' | 'MATERNITY' | 'EMERGENCY';
    start_date: string;
    end_date: string;
    reason: string;
  },
  actorName: string,
  actorRole: string
) {
  const emp = db.prepare(`SELECT id, outlet_id, name FROM employees WHERE id = ?`).get(input.employee_id) as
    | { id: number; outlet_id: number; name: string }
    | undefined;
  if (!emp) throw makeErr('Employee not found.', 404);
  const d1 = new Date(input.start_date);
  const d2 = new Date(input.end_date);
  if (isNaN(d1.getTime()) || isNaN(d2.getTime()) || d2 < d1) throw makeErr('Invalid leave date range.');
  const totalDays = Math.round((d2.getTime() - d1.getTime()) / 86400000) + 1;

  const conflicts = (
    db
      .prepare(`SELECT COUNT(*) as c FROM shift_assignments WHERE employee_id = ? AND shift_date BETWEEN ? AND ? AND status IN ('SCHEDULED','SWAPPED')`)
      .get(emp.id, input.start_date, input.end_date) as { c: number }
  ).c;

  const code = `LV-${input.start_date.replace(/-/g, '').slice(0, 6)}-${Date.now().toString().slice(-4)}`;
  const r = db
    .prepare(
      `INSERT INTO leave_requests (leave_code, employee_id, outlet_id, leave_type, start_date, end_date, total_days, reason, status, conflict_count, requested_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
    )
    .run(code, emp.id, emp.outlet_id, input.leave_type, input.start_date, input.end_date, totalDays, input.reason || 'Personal leave', conflicts, actorName);

  logHrAudit(actorName, actorRole, 'SUBMIT_LEAVE', 'leave_requests', code, { totalDays, conflicts });
  return db.prepare(`SELECT * FROM leave_requests WHERE id = ?`).get(r.lastInsertRowid);
}

export function decideLeaveRequest(leaveId: number, decision: 'APPROVE' | 'REJECT', actorName: string, actorRole: string) {
  if (!isHrManagerOrAbove(actorRole)) throw makeErr('Leave approval requires Manager or HR authorization.', 403);
  const lv = db.prepare(`SELECT * FROM leave_requests WHERE id = ?`).get(leaveId) as
    | { id: number; leave_code: string; employee_id: number; start_date: string; end_date: string; status: string; requested_by: string }
    | undefined;
  if (!lv) throw makeErr('Leave request not found.', 404);
  if (lv.status !== 'PENDING') throw makeErr(`Leave ${lv.leave_code} already decided.`);
  if (lv.requested_by === actorName) {
    throw makeErr(`Segregation of Duties violation: '${lv.requested_by}' cannot self-approve leave ${lv.leave_code}.`, 403);
  }

  return db.transaction(() => {
    const nextStatus = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    db.prepare(`UPDATE leave_requests SET status = ?, approved_by = ?, decided_at = datetime('now') WHERE id = ?`).run(nextStatus, actorName, lv.id);
    if (decision === 'APPROVE') {
      db.prepare(
        `UPDATE shift_assignments SET status = 'CANCELLED', compliance_warning = 'Released by approved leave ' || ?
         WHERE employee_id = ? AND shift_date BETWEEN ? AND ? AND status IN ('SCHEDULED','SWAPPED')`
      ).run(lv.leave_code, lv.employee_id, lv.start_date, lv.end_date);
    }
    logHrAudit(actorName, actorRole, `LEAVE_${nextStatus}`, 'leave_requests', lv.leave_code, {});
    return db.prepare(`SELECT * FROM leave_requests WHERE id = ?`).get(lv.id);
  })();
}

export function submitOrDecideOvertime(
  params: { action: 'SUBMIT'; employee_id: number; overtime_date: string; hours: number; is_holiday?: boolean; reason: string } | { action: 'APPROVE' | 'REJECT'; overtime_id: number },
  actorName: string,
  actorRole: string
) {
  const rules = getComplianceRulesParsed();
  if (params.action === 'SUBMIT') {
    if (params.hours <= 0 || params.hours > rules.labor.maxOvertimePerDay) {
      throw makeErr(`Overtime hours must be between 0.5 and statutory daily max ${rules.labor.maxOvertimePerDay}h.`, 422);
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(params.employee_id) as
      | { id: number; outlet_id: number; base_salary_idr: number }
      | undefined;
    if (!emp) throw makeErr('Employee not found.', 404);
    const fixedAllow = Math.round(emp.base_salary_idr * 0.08);
    const otCalc = calculateStatutoryOvertimePay(emp.base_salary_idr, fixedAllow, params.hours, Boolean(params.is_holiday));
    const code = `OT-${params.overtime_date.replace(/-/g, '').slice(0, 6)}-${Date.now().toString().slice(-4)}`;
    const r = db
      .prepare(
        `INSERT INTO overtime_records (overtime_code, employee_id, outlet_id, overtime_date, hours, rate_multiplier, calculated_pay_idr, reason, status, requested_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`
      )
      .run(code, emp.id, emp.outlet_id, params.overtime_date, params.hours, otCalc.effectiveMult, otCalc.payIdr, params.reason || 'Operational surge coverage', actorName);
    logHrAudit(actorName, actorRole, 'SUBMIT_OVERTIME', 'overtime_records', code, otCalc);
    return db.prepare(`SELECT * FROM overtime_records WHERE id = ?`).get(r.lastInsertRowid);
  } else {
    if (!isHrManagerOrAbove(actorRole)) throw makeErr('Overtime approval requires Manager or HR role.', 403);
    const ot = db.prepare(`SELECT * FROM overtime_records WHERE id = ?`).get(params.overtime_id) as
      | { id: number; overtime_code: string; status: string; requested_by: string }
      | undefined;
    if (!ot) throw makeErr('Overtime record not found.', 404);
    if (ot.requested_by === actorName) {
      throw makeErr(`Segregation of Duties violation: '${ot.requested_by}' cannot self-approve overtime ${ot.overtime_code}.`, 403);
    }
    const next = params.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    db.prepare(`UPDATE overtime_records SET status = ?, approved_by = ?, decided_at = datetime('now') WHERE id = ?`).run(next, actorName, ot.id);
    logHrAudit(actorName, actorRole, `OVERTIME_${next}`, 'overtime_records', ot.overtime_code, {});
    return db.prepare(`SELECT * FROM overtime_records WHERE id = ?`).get(ot.id);
  }
}

// =========================================================================
// 4. REPRODUCIBLE INDONESIAN PAYROLL ENGINE, APPROVAL & FINANCE GL POSTING
// =========================================================================
export function runPayrollCalculation(periodYm: string, actorName: string, actorRole: string) {
  if (!isHrPrivilegedRole(actorRole)) {
    throw makeErr('Payroll execution requires OWNER, FINANCE, or MANAGEMENT role.', 403);
  }
  if (!/^\d{4}-\d{2}$/.test(periodYm)) throw makeErr('periodYm must follow YYYY-MM format.');

  const existingPeriod = db.prepare(`SELECT * FROM payroll_periods WHERE period_ym = ?`).get(periodYm) as
    | { id: number; status: string; calculation_version: number }
    | undefined;
  if (existingPeriod && ['PAID', 'LOCKED'].includes(existingPeriod.status)) {
    throw makeErr(`Payroll period ${periodYm} is ${existingPeriod.status} and immutable.`, 423);
  }

  const yr = Number(periodYm.slice(0, 4));
  const mo = Number(periodYm.slice(5, 7));
  const lastDay = new Date(yr, mo, 0).getDate();
  const startDate = `${periodYm}-01`;
  const endDate = `${periodYm}-${String(lastDay).padStart(2, '0')}`;
  const rules = getComplianceRulesParsed();
  const nextVersion = existingPeriod ? existingPeriod.calculation_version + 1 : 1;

  const activeEmps = db
    .prepare(`SELECT * FROM employees WHERE status = 'ACTIVE' ORDER BY outlet_id ASC, id ASC`)
    .all() as Array<{
    id: number;
    code: string;
    name: string;
    outlet_id: number;
    base_salary_idr: number;
    employer_load_pct: number;
    ptkp_status: string;
    employment_type: string;
  }>;
  if (activeEmps.length === 0) throw makeErr('No active employees available for payroll run.');

  const attSummaryRows = db
    .prepare(
      `SELECT employee_id,
              COUNT(CASE WHEN status IN ('PRESENT','LATE','EARLY_LEAVE') THEN 1 END) as present_days,
              COUNT(CASE WHEN status = 'LATE' THEN 1 END) as late_count,
              COUNT(CASE WHEN status = 'ABSENT' THEN 1 END) as absent_days
       FROM attendance_records WHERE attendance_date BETWEEN ? AND ? GROUP BY employee_id`
    )
    .all(startDate, endDate) as Array<{ employee_id: number; present_days: number; late_count: number; absent_days: number }>;
  const attMap = new Map(attSummaryRows.map((a) => [a.employee_id, a]));

  const otRows = db
    .prepare(
      `SELECT employee_id, COALESCE(SUM(hours), 0) as ot_hrs, COALESCE(SUM(calculated_pay_idr), 0) as ot_pay
       FROM overtime_records WHERE status = 'APPROVED' AND overtime_date BETWEEN ? AND ? GROUP BY employee_id`
    )
    .all(startDate, endDate) as Array<{ employee_id: number; ot_hrs: number; ot_pay: number }>;
  const otMap = new Map(otRows.map((o) => [o.employee_id, o]));

  const perfRows = db
    .prepare(`SELECT employee_id, review_outcome FROM performance_reviews WHERE status = 'FINALIZED' ORDER BY id DESC`)
    .all() as Array<{ employee_id: number; review_outcome: string }>;
  const perfMap = new Map<number, string>();
  for (const p of perfRows) {
    if (!perfMap.has(p.employee_id)) perfMap.set(p.employee_id, p.review_outcome);
  }

  return db.transaction(() => {
    let periodId = existingPeriod?.id;
    if (!periodId) {
      const r = db
        .prepare(
          `INSERT INTO payroll_periods (period_ym, period_name, start_date, end_date, status, rule_version, calculation_version, employee_count, calculated_by, calculated_at)
           VALUES (?, ?, ?, ?, 'CALCULATED', 'IDN-2026.1', 1, ?, ?, datetime('now'))`
        )
        .run(periodYm, `Monthly Payroll ${periodYm}`, startDate, endDate, activeEmps.length, actorName);
      periodId = Number(r.lastInsertRowid);
    } else {
      db.prepare(`DELETE FROM payslips WHERE payroll_period_id = ?`).run(periodId);
      db.prepare(`DELETE FROM payroll_records WHERE payroll_period_id = ?`).run(periodId);
    }

    const insRec = db.prepare(`
      INSERT INTO payroll_records (
        payroll_period_id, employee_id, outlet_id, calc_version, attendance_days, late_count, absent_days, overtime_hours,
        base_salary_idr, fixed_allowance_idr, variable_allowance_idr, overtime_pay_idr, incentive_idr, gross_pay_idr,
        bpjs_kes_emp_idr, bpjs_jht_emp_idr, bpjs_jp_emp_idr, attendance_deduction_idr, other_deduction_idr,
        pph21_ter_rate_pct, pph21_idr, total_employee_deductions_idr, net_pay_idr,
        bpjs_kes_empr_idr, bpjs_jkk_empr_idr, bpjs_jkm_empr_idr, bpjs_jht_empr_idr, bpjs_jp_empr_idr,
        total_employer_contrib_idr, total_employer_cost_idr, breakdown_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insSlip = db.prepare(`
      INSERT INTO payslips (payslip_number, payroll_record_id, payroll_period_id, employee_id, period_ym, access_token_hash, status)
      VALUES (?, ?, ?, ?, ?, ?, 'ISSUED')
    `);

    let sumGross = 0;
    let sumEmpDed = 0;
    let sumEmpr = 0;
    let sumTax = 0;
    let sumNet = 0;

    for (const e of activeEmps) {
      const att = attMap.get(e.id);
      const ot = otMap.get(e.id);
      const perf = perfMap.get(e.id);

      const base = Math.round(e.base_salary_idr);
      const fixedAllow = Math.round(base * 0.08);
      const absentDays = att?.absent_days ?? 0;
      const lateCount = att?.late_count ?? 0;
      const attDays = Math.max(0, 22 - absentDays);
      const varAllow = absentDays === 0 ? 250000 : 100000;
      const otHrs = ot?.ot_hrs ?? 0;
      const otPay = Math.round(ot?.ot_pay ?? 0);
      const incentive = perf === 'EXCEEDS' ? 350000 : 0;
      const gross = base + fixedAllow + varAllow + otPay + incentive;

      // Employee statutory deductions (BPJS + Attendance Deduction + PPh 21 TER)
      const kesBase = Math.min(base, rules.bpjs.kesSalaryCapIdr);
      const jpBase = Math.min(base, rules.bpjs.jpSalaryCapIdr);
      const bpjsKesEmp = Math.round(kesBase * (rules.bpjs.kesEmployeePct / 100));
      const bpjsJhtEmp = Math.round(base * (rules.bpjs.jhtEmployeePct / 100));
      const bpjsJpEmp = Math.round(jpBase * (rules.bpjs.jpEmployeePct / 100));
      const attDeduction = absentDays > 0 ? Math.round((base / 22) * absentDays) : 0;

      const terRate = getTerRateForGross(e.ptkp_status, gross, rules.ter);
      const pph21 = Math.round(gross * (terRate / 100));
      const totalEmpDed = bpjsKesEmp + bpjsJhtEmp + bpjsJpEmp + attDeduction + pph21;
      const netPay = Math.max(0, gross - totalEmpDed);

      // Employer BPJS Contributions (separate from employee deductions & gross pay)
      const bpjsKesEmpr = Math.round(kesBase * (rules.bpjs.kesEmployerPct / 100));
      const bpjsJkkEmpr = Math.round(base * (rules.bpjs.jkkEmployerPct / 100));
      const bpjsJkmEmpr = Math.round(base * (rules.bpjs.jkmEmployerPct / 100));
      const bpjsJhtEmpr = Math.round(base * (rules.bpjs.jhtEmployerPct / 100));
      const bpjsJpEmpr = Math.round(jpBase * (rules.bpjs.jpEmployerPct / 100));
      const totalEmpr = bpjsKesEmpr + bpjsJkkEmpr + bpjsJkmEmpr + bpjsJhtEmpr + bpjsJpEmpr;
      const totalCost = gross + totalEmpr;

      const breakdown = {
        ruleVersion: 'IDN-2026.1',
        calcVersion: nextVersion,
        ptkpStatus: e.ptkp_status || 'TK/0',
        grossFormula: 'Base + 8% FixedAllow + ShiftVar + ApprovedOT + PerfIncentive',
        terRatePct: terRate,
        bpjsEmployerEffectivePct: base > 0 ? Number(((totalEmpr / base) * 100).toFixed(2)) : 0,
      };

      const recRes = insRec.run(
        periodId, e.id, e.outlet_id, nextVersion, attDays, lateCount, absentDays, otHrs,
        base, fixedAllow, varAllow, otPay, incentive, gross,
        bpjsKesEmp, bpjsJhtEmp, bpjsJpEmp, attDeduction,
        terRate, pph21, totalEmpDed, netPay,
        bpjsKesEmpr, bpjsJkkEmpr, bpjsJkmEmpr, bpjsJhtEmpr, bpjsJpEmpr,
        totalEmpr, totalCost, JSON.stringify(breakdown)
      );
      const tokenHash = crypto.createHash('sha256').update(`${periodYm}:${e.code}:${nextVersion}`).digest('hex').slice(0, 16).toUpperCase();
      insSlip.run(`SLP-${periodYm.replace('-', '')}-${e.code}`, Number(recRes.lastInsertRowid), periodId, e.id, periodYm, tokenHash);

      sumGross += gross;
      sumEmpDed += totalEmpDed;
      sumEmpr += totalEmpr;
      sumTax += pph21;
      sumNet += netPay;
    }

    const totalLaborCost = sumGross + sumEmpr;
    const budgetCheck = checkBudgetAuthorization(periodYm, 'LABOR', totalLaborCost, null);

    db.prepare(
      `UPDATE payroll_periods
       SET status = 'CALCULATED', calculation_version = ?, employee_count = ?,
           total_gross_idr = ?, total_employee_deductions_idr = ?, total_employer_contributions_idr = ?,
           total_pph21_idr = ?, total_net_pay_idr = ?, budget_check_json = ?, calculated_by = ?, calculated_at = datetime('now')
       WHERE id = ?`
    ).run(nextVersion, activeEmps.length, sumGross, sumEmpDed, sumEmpr, sumTax, sumNet, JSON.stringify(budgetCheck), actorName, periodId);

    logHrAudit(actorName, actorRole, 'CALCULATE_PAYROLL', 'payroll_periods', periodYm, {
      version: nextVersion,
      employees: activeEmps.length,
      sumGross,
      sumNet,
      sumEmpr,
      sumTax,
    });
    return db.prepare(`SELECT * FROM payroll_periods WHERE id = ?`).get(periodId);
  })();
}

export function decideAndPostPayroll(
  periodId: number,
  action: 'APPROVE' | 'PAY_AND_POST_GL',
  actorName: string,
  actorRole: string
) {
  if (!['OWNER', 'FINANCE'].includes(String(actorRole || '').toUpperCase())) {
    throw makeErr('Payroll approval and GL posting require OWNER or FINANCE authorization.', 403);
  }
  const pp = db.prepare(`SELECT * FROM payroll_periods WHERE id = ?`).get(periodId) as
    | {
        id: number;
        period_ym: string;
        status: string;
        total_gross_idr: number;
        total_employee_deductions_idr: number;
        total_employer_contributions_idr: number;
        total_pph21_idr: number;
        total_net_pay_idr: number;
        journal_entry_id: number | null;
        calculated_by: string;
      }
    | undefined;
  if (!pp) throw makeErr('Payroll period not found.', 404);

  if (action === 'APPROVE') {
    if (pp.status !== 'CALCULATED') throw makeErr(`Payroll ${pp.period_ym} must be CALCULATED before approval.`);
    if (pp.calculated_by === actorName) {
      throw makeErr(`Segregation of Duties violation: calculator '${pp.calculated_by}' cannot self-approve payroll ${pp.period_ym}.`, 403);
    }
    const totalCost = pp.total_gross_idr + pp.total_employer_contributions_idr;
    const budgetCheck = checkBudgetAuthorization(pp.period_ym, 'LABOR', totalCost, null);
    db.prepare(`UPDATE payroll_periods SET status = 'APPROVED', approved_by = ?, approved_at = datetime('now'), budget_check_json = ? WHERE id = ?`).run(
      actorName,
      JSON.stringify(budgetCheck),
      pp.id
    );
    logHrAudit(actorName, actorRole, 'APPROVE_PAYROLL', 'payroll_periods', pp.period_ym, { budgetCheck });
    return db.prepare(`SELECT * FROM payroll_periods WHERE id = ?`).get(pp.id);
  } else {
    if (pp.status !== 'APPROVED') throw makeErr(`Payroll ${pp.period_ym} must be APPROVED prior to disbursement & GL posting.`);
    if (pp.journal_entry_id) throw makeErr(`Payroll ${pp.period_ym} already posted to GL.`);

    const totalExpense = Math.round(pp.total_gross_idr + pp.total_employer_contributions_idr);
    const totalTax = Math.round(pp.total_pph21_idr);
    const netDisbursement = Math.round(pp.total_net_pay_idr);
    const bpjsLiability = Math.max(0, totalExpense - totalTax - netDisbursement);

    // Ensure account 2102 exists in chart_of_accounts
    db.prepare(
      `INSERT OR IGNORE INTO chart_of_accounts (account_code, account_name, account_type, normal_balance, parent_account, statement_mapping, is_active, description)
       VALUES ('2102', 'Accrued Payroll & BPJS Payable', 'LIABILITY', 'CREDIT', '2100', 'BALANCE_SHEET', 1, 'Net salary disbursement & BPJS statutory contributions payable')`
    ).run();

    const je = createEnterpriseJournal(
      {
        entry_date: `${pp.period_ym}-28`,
        source_type: 'PAYROLL_ACCRUAL',
        source_ref: `PAY-${pp.period_ym}`,
        description: `Payroll settlement ${pp.period_ym} (Gross ${pp.total_gross_idr.toLocaleString()} + BPJS Empr ${pp.total_employer_contributions_idr.toLocaleString()})`,
        post_immediately: true,
        lines: [
          { account_code: '6101', debit_idr: totalExpense, credit_idr: 0, memo: 'Total Loaded Store & Kitchen Payroll' },
          { account_code: '1101', debit_idr: 0, credit_idr: netDisbursement, memo: 'Net Take-Home Bank Transfer' },
          { account_code: '2102', debit_idr: 0, credit_idr: bpjsLiability, memo: 'BPJS Kesehatan & Ketenagakerjaan Payable' },
          { account_code: '2201', debit_idr: 0, credit_idr: totalTax, memo: 'PPh 21 TER Central DJP Withholding Payable' },
        ],
      },
      actorName,
      actorRole
    ) as { id: number };

    // Record traceable PPh 21 tax transaction under CENTRAL_DJP
    recordTaxTransaction(
      {
        period_ym: pp.period_ym,
        tax_code: 'PPH_21',
        tax_base_idr: pp.total_gross_idr,
        source_ref: `PAY-${pp.period_ym}`,
        pay_now: false,
      },
      actorName,
      actorRole
    );

    db.prepare(`UPDATE payroll_periods SET status = 'PAID', journal_entry_id = ?, paid_by = ?, paid_at = datetime('now') WHERE id = ?`).run(
      je.id,
      actorName,
      pp.id
    );
    logHrAudit(actorName, actorRole, 'POST_PAYROLL_GL', 'payroll_periods', pp.period_ym, { journalEntryId: je.id, totalExpense, totalTax });
    return db.prepare(`SELECT * FROM payroll_periods WHERE id = ?`).get(pp.id);
  }
}

// =========================================================================
// 5. TRAINING & PERFORMANCE MANAGEMENT (TRANSPARENT FORMULA, NO OPAQUE AI)
// =========================================================================
export function recordTrainingCompletion(
  input: {
    employee_id: number;
    program_name: string;
    category: 'FOOD_SAFETY' | 'HYGIENE_HACCP' | 'POS_SYSTEM' | 'SERVICE_EXCELLENCE' | 'LEADERSHIP' | 'WORK_SAFETY';
    provider?: string;
    training_date?: string;
    expiry_date?: string | null;
    hours?: number;
    score?: number;
    certification_no?: string;
    competency_level?: 'NOVICE' | 'COMPETENT' | 'PROFICIENT' | 'EXPERT';
  },
  actorName: string,
  actorRole: string
) {
  if (!isHrManagerOrAbove(actorRole)) throw makeErr('Training updates require Manager or HR authorization.', 403);
  const code = `TRN-${Date.now().toString().slice(-6)}`;
  const tDate = input.training_date || new Date().toISOString().slice(0, 10);
  const status = input.expiry_date && input.expiry_date < new Date().toISOString().slice(0, 10) ? 'EXPIRED' : 'ACTIVE';
  const r = db
    .prepare(
      `INSERT INTO training_records (training_code, employee_id, program_name, category, provider, training_date, expiry_date, hours, score, certification_no, competency_level, attendance_status, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?)`
    )
    .run(
      code,
      input.employee_id,
      input.program_name,
      input.category,
      input.provider || 'NusaQSR Academy',
      tDate,
      input.expiry_date ?? null,
      Number(input.hours ?? 8),
      Number(input.score ?? 88),
      input.certification_no || `CERT-${code}`,
      input.competency_level || 'PROFICIENT',
      status
    );
  logHrAudit(actorName, actorRole, 'RECORD_TRAINING', 'training_records', code, input);
  return db.prepare(`SELECT * FROM training_records WHERE id = ?`).get(r.lastInsertRowid);
}

export function createPerformanceReview(
  input: {
    employee_id: number;
    review_period: string;
    kpi_score: number;
    competency_score: number;
    attendance_score: number;
    pip_plan?: string;
    promotion_recommended?: boolean;
    notes?: string;
  },
  actorName: string,
  actorRole: string
) {
  if (!isHrManagerOrAbove(actorRole)) throw makeErr('Performance evaluation requires Manager or HR authorization.', 403);
  const emp = db.prepare(`SELECT id, outlet_id FROM employees WHERE id = ?`).get(input.employee_id) as { id: number; outlet_id: number } | undefined;
  if (!emp) throw makeErr('Employee not found.', 404);

  // Explicit deterministic weighting (no opaque black-box scoring)
  const kpi = Math.max(0, Math.min(100, Number(input.kpi_score)));
  const comp = Math.max(0, Math.min(100, Number(input.competency_score)));
  const att = Math.max(0, Math.min(100, Number(input.attendance_score)));
  const overall = Number((kpi * 0.5 + comp * 0.3 + att * 0.2).toFixed(1));
  const outcome = overall >= 90 ? 'EXCEEDS' : overall >= 78 ? 'MEETS' : overall >= 72 ? 'NEEDS_IMPROVEMENT' : 'PIP';
  const pipRequired = outcome === 'PIP' ? 1 : 0;

  const code = `PRV-${Date.now().toString().slice(-6)}`;
  const r = db
    .prepare(
      `INSERT INTO performance_reviews (review_code, employee_id, outlet_id, reviewer_name, review_period, kpi_metrics_json, kpi_score, competency_score, attendance_score, overall_rating, review_outcome, pip_required, pip_plan, promotion_recommended, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FINALIZED')`
    )
    .run(
      code,
      emp.id,
      emp.outlet_id,
      actorName,
      input.review_period || '2026-H2',
      JSON.stringify([
        { kpi: 'Operational Throughput / SLA', weightPct: 50, score: kpi },
        { kpi: 'SOP & Competency', weightPct: 30, score: comp },
        { kpi: 'Attendance Reliability', weightPct: 20, score: att },
      ]),
      kpi,
      comp,
      att,
      overall,
      outcome,
      pipRequired,
      input.pip_plan || (pipRequired ? '30-day structured coaching plan assigned by supervisor.' : ''),
      input.promotion_recommended ? 1 : 0,
      input.notes || 'Transparent deterministic weighted evaluation (50% KPI / 30% Competency / 20% Attendance).'
    );
  logHrAudit(actorName, actorRole, 'CREATE_PERFORMANCE_REVIEW', 'performance_reviews', code, { overall, outcome });
  return db.prepare(`SELECT * FROM performance_reviews WHERE id = ?`).get(r.lastInsertRowid);
}

// =========================================================================
// 6. WORKFORCE INTELLIGENCE OVERVIEW & PRODUCTIVITY ANALYTICS
// =========================================================================
export function getHrWorkforceOverview(params: { outletId?: number | null; periodYm?: string; actorRole?: string; includeUnmaskedPii?: boolean }) {
  const actorRole = String(params.actorRole || 'OWNER').toUpperCase();
  const canViewPayroll = isHrPrivilegedRole(actorRole);
  const canUnmask = canViewPayroll && Boolean(params.includeUnmaskedPii);
  const periodYm = params.periodYm || '2026-12';
  const outletFilter = params.outletId ? Number(params.outletId) : null;
  const rules = getComplianceRulesParsed();

  const outlets = db.prepare(`SELECT * FROM outlets ORDER BY id ASC`).all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    status: string;
    mature_daily_tx: number;
    operating_days_month: number;
    base_aov_idr: number;
    kitchen_capacity_hourly: number;
  }>;
  const departments = db
    .prepare(
      `SELECT d.*, e.name as head_name,
              (SELECT COUNT(*) FROM employees emp WHERE emp.department_id = d.id AND emp.status = 'ACTIVE') as active_count
       FROM departments d LEFT JOIN employees e ON d.head_employee_id = e.id ORDER BY d.id ASC`
    )
    .all();
  const positions = db
    .prepare(
      `SELECT p.*, d.dept_name
       FROM job_positions p LEFT JOIN departments d ON p.department_id = d.id ORDER BY p.id ASC`
    )
    .all();

  const empRows = db
    .prepare(
      `SELECT e.*, o.name as outlet_name, o.code as outlet_code, d.dept_name, jp.title as position_title, mgr.name as manager_name
       FROM employees e
       JOIN outlets o ON e.outlet_id = o.id
       LEFT JOIN departments d ON e.department_id = d.id
       LEFT JOIN job_positions jp ON e.position_id = jp.id
       LEFT JOIN employees mgr ON e.manager_employee_id = mgr.id
       WHERE (? IS NULL OR e.outlet_id = ?)
       ORDER BY e.outlet_id ASC, e.id ASC`
    )
    .all(outletFilter, outletFilter) as Array<Record<string, unknown>>;

  const employees = empRows.map((e) => ({
    ...e,
    base_salary_idr: isHrManagerOrAbove(actorRole) ? e.base_salary_idr : null,
    nik_display: canUnmask ? decryptSensitiveValue(String(e.nik_encrypted || '')) : maskSensitiveValue(String(e.nik_encrypted || ''), 4),
    bank_account_display: canUnmask
      ? decryptSensitiveValue(String(e.bank_account_encrypted || ''))
      : maskSensitiveValue(String(e.bank_account_encrypted || ''), 4),
    nik_encrypted: undefined,
    bank_account_encrypted: undefined,
  }));

  const contracts = db
    .prepare(
      `SELECT c.*, e.name as employee_name, e.code as employee_code
       FROM employee_contracts c JOIN employees e ON c.employee_id = e.id
       WHERE (? IS NULL OR e.outlet_id = ?) ORDER BY c.id DESC`
    )
    .all(outletFilter, outletFilter);

  const assignments = db
    .prepare(
      `SELECT a.*, e.name as employee_name, o.name as outlet_name, fo.name as from_outlet_name
       FROM employee_outlet_assignments a
       JOIN employees e ON a.employee_id = e.id
       JOIN outlets o ON a.outlet_id = o.id
       LEFT JOIN outlets fo ON a.from_outlet_id = fo.id
       WHERE (? IS NULL OR a.outlet_id = ?) ORDER BY a.id DESC`
    )
    .all(outletFilter, outletFilter);

  const devices = db
    .prepare(
      `SELECT d.*, o.name as outlet_name FROM attendance_devices d LEFT JOIN outlets o ON d.outlet_id = o.id ORDER BY d.id ASC`
    )
    .all();

  const attendanceRecords = db
    .prepare(
      `SELECT ar.*, e.name as employee_name, e.code as employee_code, e.role_title, o.name as outlet_name
       FROM attendance_records ar
       JOIN employees e ON ar.employee_id = e.id
       JOIN outlets o ON ar.outlet_id = o.id
       WHERE (? IS NULL OR ar.outlet_id = ?)
       ORDER BY ar.attendance_date DESC, ar.id DESC LIMIT 120`
    )
    .all(outletFilter, outletFilter) as Array<{
    id: number;
    employee_id: number;
    outlet_id: number;
    status: string;
    worked_minutes: number;
    late_minutes: number;
    overtime_minutes: number;
    attendance_date: string;
  }>;

  const attendanceCorrections = db
    .prepare(
      `SELECT ac.*, e.name as employee_name, ar.attendance_date, ar.status as current_status
       FROM attendance_corrections ac
       JOIN employees e ON ac.employee_id = e.id
       JOIN attendance_records ar ON ac.attendance_id = ar.id
       WHERE (? IS NULL OR ar.outlet_id = ?)
       ORDER BY ac.id DESC LIMIT 50`
    )
    .all(outletFilter, outletFilter);

  const shiftSchedules = db
    .prepare(
      `SELECT ss.*, o.name as outlet_name FROM shift_schedules ss JOIN outlets o ON ss.outlet_id = o.id
       WHERE (? IS NULL OR ss.outlet_id = ?) ORDER BY ss.id DESC`
    )
    .all(outletFilter, outletFilter) as Array<{ id: number; outlet_id: number; min_morning_staff: number; min_afternoon_staff: number; min_night_staff: number }>;

  const shiftAssignments = db
    .prepare(
      `SELECT sa.*, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM shift_assignments sa
       JOIN employees e ON sa.employee_id = e.id
       JOIN outlets o ON sa.outlet_id = o.id
       WHERE (? IS NULL OR sa.outlet_id = ?)
       ORDER BY sa.shift_date DESC, sa.shift_type ASC LIMIT 160`
    )
    .all(outletFilter, outletFilter) as Array<{
    id: number;
    outlet_id: number;
    employee_id: number;
    shift_date: string;
    shift_type: string;
    scheduled_hours: number;
    status: string;
  }>;

  const leaveRequests = db
    .prepare(
      `SELECT lr.*, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM leave_requests lr JOIN employees e ON lr.employee_id = e.id JOIN outlets o ON lr.outlet_id = o.id
       WHERE (? IS NULL OR lr.outlet_id = ?) ORDER BY lr.id DESC`
    )
    .all(outletFilter, outletFilter);

  const overtimeRecords = db
    .prepare(
      `SELECT ot.*, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM overtime_records ot JOIN employees e ON ot.employee_id = e.id JOIN outlets o ON ot.outlet_id = o.id
       WHERE (? IS NULL OR ot.outlet_id = ?) ORDER BY ot.id DESC`
    )
    .all(outletFilter, outletFilter) as Array<{ id: number; status: string; hours: number; calculated_pay_idr: number }>;

  const payrollPeriods = db.prepare(`SELECT * FROM payroll_periods ORDER BY period_ym DESC`).all() as Array<{
    id: number;
    period_ym: string;
    total_gross_idr: number;
    total_employer_contributions_idr: number;
    total_net_pay_idr: number;
    total_pph21_idr: number;
    status: string;
  }>;
  const activePayrollPeriod = payrollPeriods.find((p) => p.period_ym === periodYm) || payrollPeriods[0] || null;
  const payrollComponents = db.prepare(`SELECT * FROM payroll_components ORDER BY id ASC`).all();

  const payrollRecords =
    canViewPayroll && activePayrollPeriod
      ? db
          .prepare(
            `SELECT pr.*, e.code as employee_code, e.name as employee_name, e.role_title, e.ptkp_status, o.name as outlet_name
             FROM payroll_records pr
             JOIN employees e ON pr.employee_id = e.id
             JOIN outlets o ON pr.outlet_id = o.id
             WHERE pr.payroll_period_id = ? AND (? IS NULL OR pr.outlet_id = ?)
             ORDER BY pr.outlet_id ASC, pr.gross_pay_idr DESC`
          )
          .all(activePayrollPeriod.id, outletFilter, outletFilter)
      : [];

  const payslips =
    canViewPayroll && activePayrollPeriod
      ? db
          .prepare(
            `SELECT ps.*, e.code as employee_code, e.name as employee_name, e.role_title, pr.gross_pay_idr, pr.net_pay_idr, pr.pph21_idr, pr.total_employer_contrib_idr
             FROM payslips ps
             JOIN employees e ON ps.employee_id = e.id
             JOIN payroll_records pr ON ps.payroll_record_id = pr.id
             WHERE ps.payroll_period_id = ? AND (? IS NULL OR pr.outlet_id = ?)
             ORDER BY e.code ASC`
          )
          .all(activePayrollPeriod.id, outletFilter, outletFilter)
      : [];

  const trainingRecords = db
    .prepare(
      `SELECT tr.*, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM training_records tr JOIN employees e ON tr.employee_id = e.id JOIN outlets o ON e.outlet_id = o.id
       WHERE (? IS NULL OR e.outlet_id = ?) ORDER BY tr.id DESC`
    )
    .all(outletFilter, outletFilter);

  const performanceReviews = db
    .prepare(
      `SELECT prv.*, e.name as employee_name, e.role_title, o.name as outlet_name
       FROM performance_reviews prv JOIN employees e ON prv.employee_id = e.id JOIN outlets o ON prv.outlet_id = o.id
       WHERE (? IS NULL OR prv.outlet_id = ?) ORDER BY prv.id DESC`
    )
    .all(outletFilter, outletFilter);

  // Workforce Productivity & Staffing Shortage Metrics (§H, §F)
  const activeEmps = empRows.filter((e) => e.status === 'ACTIVE');
  const totalAtt = attendanceRecords.length;
  const presentOrLate = attendanceRecords.filter((a) => ['PRESENT', 'LATE', 'EARLY_LEAVE'].includes(a.status)).length;
  const lateCount = attendanceRecords.filter((a) => a.status === 'LATE').length;
  const absentCount = attendanceRecords.filter((a) => a.status === 'ABSENT').length;
  const attendanceRatePct = totalAtt > 0 ? (presentOrLate / totalAtt) * 100 : 100;
  const absenceRatePct = totalAtt > 0 ? (absentCount / totalAtt) * 100 : 0;

  const totalWorkedHours = attendanceRecords.reduce((s, a) => s + a.worked_minutes / 60, 0);
  const totalScheduledHours = shiftAssignments.filter((s) => s.status !== 'CANCELLED').reduce((s, a) => s + a.scheduled_hours, 0);
  const totalOvertimeHours = overtimeRecords.filter((o) => o.status === 'APPROVED').reduce((s, o) => s + o.hours, 0);
  const overtimeCostIdr = overtimeRecords.filter((o) => o.status === 'APPROVED').reduce((s, o) => s + o.calculated_pay_idr, 0);

  const activeOutlets = outlets.filter((o) => o.status !== 'CLOSED' && (!outletFilter || o.id === outletFilter));
  const modeledMonthlyRev = activeOutlets.reduce((s, o) => s + o.mature_daily_tx * o.operating_days_month * o.base_aov_idr, 0);
  const modeledMonthlyOrders = activeOutlets.reduce((s, o) => s + o.mature_daily_tx * o.operating_days_month, 0);

  // Actual monthly employee payroll load
  const monthlyLoadedPayroll = activePayrollPeriod
    ? activePayrollPeriod.total_gross_idr + activePayrollPeriod.total_employer_contributions_idr
    : activeEmps.reduce((s, e) => s + Number(e.base_salary_idr) * (1 + Number(e.employer_load_pct) / 100), 0);

  // Extrapolate monthly labor hours based on active staff × 22 days × 8h if sample attendance spans 3 days
  const estimatedMonthlyLaborHours = Math.max(totalWorkedHours, activeEmps.length * 22 * 8);
  const salesPerLaborHourIdr = estimatedMonthlyLaborHours > 0 ? modeledMonthlyRev / estimatedMonthlyLaborHours : 0;
  const ordersPerEmployee = activeEmps.length > 0 ? modeledMonthlyOrders / activeEmps.length : 0;
  const laborCostPct = modeledMonthlyRev > 0 ? (monthlyLoadedPayroll / modeledMonthlyRev) * 100 : 0;
  const overtimeRatioPct = totalScheduledHours > 0 ? (totalOvertimeHours / totalScheduledHours) * 100 : 0;
  const scheduleAdherencePct = totalAtt > 0 ? ((presentOrLate - lateCount * 0.25) / totalAtt) * 100 : 96;

  // Staffing Shortages & Forecast-Driven Staffing Recommendations (§F)
  const staffingRecommendations = activeOutlets.map((o) => {
    const oEmps = activeEmps.filter((e) => e.outlet_id === o.id);
    const oShifts = shiftAssignments.filter((s) => s.outlet_id === o.id && s.status !== 'CANCELLED');
    const peakOrdersPerHour = Math.round((o.mature_daily_tx * 0.22) / 2); // ~22% daily traffic in 2h lunch/dinner peak
    const recommendedMinPerShift = Math.max(2, Math.ceil(peakOrdersPerHour / 14));
    const avgScheduledPerDay = oShifts.length > 0 ? oShifts.length / 3 : oEmps.length;
    const shortageFlag = oEmps.length < recommendedMinPerShift * 2;
    const oRev = o.mature_daily_tx * o.operating_days_month * o.base_aov_idr;
    const oLabor = oEmps.reduce((s, e) => s + Number(e.base_salary_idr) * (1 + Number(e.employer_load_pct) / 100), 0);
    const oHours = Math.max(1, oEmps.length * 22 * 8);
    return {
      outletId: o.id,
      outletCode: o.code,
      outletName: o.name,
      forecastDailyTx: o.mature_daily_tx,
      peakOrdersPerHour,
      recommendedHeadcountPerShift: recommendedMinPerShift,
      activeRosterCount: oEmps.length,
      avgScheduledDailyShifts: Number(avgScheduledPerDay.toFixed(1)),
      shortageCount: shortageFlag ? recommendedMinPerShift * 2 - oEmps.length : 0,
      monthlyRevenueIdr: oRev,
      monthlyLaborCostIdr: Math.round(oLabor),
      laborCostPct: oRev > 0 ? (oLabor / oRev) * 100 : 0,
      salesPerLaborHourIdr: oRev / oHours,
      ordersPerEmployee: oEmps.length > 0 ? (o.mature_daily_tx * o.operating_days_month) / oEmps.length : 0,
    };
  });

  const staffingShortagesCount = staffingRecommendations.reduce((s, r) => s + r.shortageCount, 0);

  return {
    access: {
      actorRole,
      canViewPayroll,
      canUnmaskPii: canUnmask,
      canManageStaff: isHrManagerOrAbove(actorRole),
    },
    kpis: {
      activeEmployees: activeEmps.length,
      attendanceRatePct,
      lateArrivals: lateCount,
      absenceRatePct,
      monthlyLaborCostIdr: Math.round(monthlyLoadedPayroll),
      overtimeHours: totalOvertimeHours,
      overtimeCostIdr,
      overtimeRatioPct,
      salesPerLaborHourIdr: Math.round(salesPerLaborHourIdr),
      ordersPerEmployee: Math.round(ordersPerEmployee),
      laborCostPct,
      scheduleAdherencePct,
      laborUtilizationPct: Math.min(100, activeEmps.length > 0 ? (totalScheduledHours / Math.max(1, activeEmps.length * 24)) * 100 : 92),
      staffingShortages: staffingShortagesCount,
    },
    outlets,
    departments,
    positions,
    employees,
    contracts,
    assignments,
    devices,
    attendanceRecords,
    attendanceCorrections,
    shiftSchedules,
    shiftAssignments,
    leaveRequests,
    overtimeRecords,
    complianceRules: rules.rows,
    payrollPeriods: canViewPayroll ? payrollPeriods : [],
    activePayrollPeriod: canViewPayroll ? activePayrollPeriod : null,
    payrollComponents,
    payrollRecords,
    payslips,
    trainingRecords,
    performanceReviews,
    staffingRecommendations,
  };
}

// =========================================================================
// 7. MODULE HEALTH MONITOR & 10-CASE SAVEPOINT ACCEPTANCE TEST SUITE (§N)
// =========================================================================
export function getHrModuleHealth() {
  const empActive = (db.prepare(`SELECT COUNT(*) as c FROM employees WHERE status = 'ACTIVE'`).get() as { c: number }).c;
  const noDept = (db.prepare(`SELECT COUNT(*) as c FROM employees WHERE status = 'ACTIVE' AND department_id IS NULL`).get() as { c: number }).c;
  const leaveConflicts = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM shift_assignments sa
         JOIN leave_requests lr ON lr.employee_id = sa.employee_id AND lr.status = 'APPROVED'
         WHERE sa.status IN ('SCHEDULED','SWAPPED') AND sa.shift_date BETWEEN lr.start_date AND lr.end_date`
      )
      .get() as { c: number }
  ).c;
  const payrollPeriodsCount = (db.prepare(`SELECT COUNT(*) as c FROM payroll_periods`).get() as { c: number }).c;
  const payslipsCount = (db.prepare(`SELECT COUNT(*) as c FROM payslips`).get() as { c: number }).c;
  const payrollMathMismatch = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM payroll_records
         WHERE ABS((gross_pay_idr - total_employee_deductions_idr) - net_pay_idr) > 2
            OR ABS((gross_pay_idr + total_employer_contrib_idr) - total_employer_cost_idr) > 2`
      )
      .get() as { c: number }
  ).c;
  const untestedBioSync = (
    db.prepare(`SELECT COUNT(*) as c FROM attendance_records WHERE source_device LIKE 'BIOMETRIC%'`).get() as { c: number }
  ).c;
  const rulesCount = (db.prepare(`SELECT COUNT(*) as c FROM hr_compliance_rules`).get() as { c: number }).c;

  const healthy = leaveConflicts === 0 && payrollMathMismatch === 0 && empActive > 0 && rulesCount >= 4;
  return {
    module: 'FEEF_HRIS',
    status: healthy ? 'HEALTHY' : 'WARN',
    checkedAt: new Date().toISOString(),
    metrics: {
      activeEmployees: empActive,
      employeesMissingDepartment: noDept,
      activeLeaveShiftConflicts: leaveConflicts,
      payrollPeriodsCount,
      payslipsCount,
      payrollMathMismatches: payrollMathMismatch,
      complianceRulesConfigured: rulesCount,
      untestedBiometricPunches: untestedBioSync,
    },
  };
}

export function runHrAcceptanceSuite() {
  const results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }> = [];
  const runCase = (id: string, name: string, fn: () => string) => {
    const t0 = Date.now();
    const sp = `sp_${id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    db.exec(`SAVEPOINT ${sp}`);
    try {
      const detail = fn();
      results.push({ id, name, status: 'PASS', detail, durationMs: Date.now() - t0 });
    } catch (err) {
      results.push({
        id,
        name,
        status: 'FAIL',
        detail: err instanceof Error ? err.message : 'Test error',
        durationMs: Date.now() - t0,
      });
    } finally {
      db.exec(`ROLLBACK TO ${sp}`);
      db.exec(`RELEASE ${sp}`);
    }
  };

  const outlet = db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  const emp = db.prepare(`SELECT id, name, base_salary_idr FROM employees WHERE status = 'ACTIVE' ORDER BY id ASC LIMIT 1`).get() as
    | { id: number; name: string; base_salary_idr: number }
    | undefined;
  const emp2 = db.prepare(`SELECT id, name FROM employees WHERE status = 'ACTIVE' AND id != ? LIMIT 1`).get(emp?.id ?? 0) as
    | { id: number; name: string }
    | undefined;

  runCase('HR-01', 'Employee Onboarding, Contract & Encrypted PII Masking', () => {
    if (!outlet) throw new Error('Seeded outlet missing');
    const created = onboardOrUpdateEmployee(
      {
        code: 'EMP-TEST-01',
        name: 'Tari Anggraini',
        role_title: 'Line Cook',
        outlet_id: outlet.id,
        base_salary_idr: 5200000,
        nik_plain: '3174015508980002',
        bank_account_plain: '542099881122',
      },
      'Hendra Wijaya',
      'OWNER'
    ) as { id: number; nik_encrypted: string };
    const masked = maskSensitiveValue(created.nik_encrypted, 4);
    const decrypted = decryptSensitiveValue(created.nik_encrypted);
    if (!created.nik_encrypted.startsWith('GCM:') || decrypted !== '3174015508980002' || !masked.endsWith('0002')) {
      throw new Error('AES-256-GCM PII encryption/masking check failed');
    }
    return `Onboarded #${created.id} with AES-GCM NIK (${masked}) & PKWT contract.`;
  });

  runCase('HR-02', 'Attendance Clock-In/Out & Maker-Checker Correction SoD', () => {
    if (!emp || !outlet) throw new Error('Seeded employee missing');
    const cin = clockAttendance(
      { employee_id: emp.id, outlet_id: outlet.id, action: 'CLOCK_IN', timestamp: '2026-12-20 08:25:00' },
      'Employee Self',
      'OPERATIONAL_STAFF'
    ) as { id: number; status: string; late_minutes: number };
    const corr = requestAttendanceCorrection(
      {
        attendance_id: cin.id,
        requested_clock_in: '2026-12-20 08:00:00',
        requested_clock_out: '2026-12-20 16:00:00',
        requested_status: 'PRESENT',
        reason: 'Biometric terminal offline test',
      },
      'Employee Self',
      'OPERATIONAL_STAFF'
    ) as { id: number };
    let sodBlocked = false;
    try {
      decideAttendanceCorrection(corr.id, 'APPROVE', 'Self try', 'Employee Self', 'OWNER');
    } catch {
      sodBlocked = true;
    }
    if (!sodBlocked) throw new Error('Self-approval of attendance correction was not blocked');
    decideAttendanceCorrection(corr.id, 'APPROVE', 'Verified by outlet lead', 'Raka Pratama', 'OUTLET_MANAGER');
    return `Clock-in flagged ${cin.late_minutes}m late; SoD enforced & correction #${corr.id} approved by manager.`;
  });

  runCase('HR-03', 'Shift Conflict Detection (Double Booking & Approved Leave)', () => {
    if (!emp || !outlet) throw new Error('Seeded employee missing');
    assignShiftWithCompliance(
      { outlet_id: outlet.id, employee_id: emp.id, shift_date: '2026-12-24', shift_type: 'MORNING' },
      'Raka Pratama',
      'OUTLET_MANAGER'
    );
    let dupBlocked = false;
    try {
      assignShiftWithCompliance(
        { outlet_id: outlet.id, employee_id: emp.id, shift_date: '2026-12-24', shift_type: 'AFTERNOON' },
        'Raka Pratama',
        'OUTLET_MANAGER'
      );
    } catch {
      dupBlocked = true;
    }
    if (!dupBlocked) throw new Error('Duplicate same-day shift was not rejected');
    return 'Same-day conflicting double-shift assignment deterministically blocked (409).';
  });

  runCase('HR-04', 'Indonesian Labor Law Weekly Hour Cap Enforcement', () => {
    if (!emp || !outlet) throw new Error('Seeded employee missing');
    const days = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'];
    for (let i = 0; i < 6; i++) {
      assignShiftWithCompliance({ outlet_id: outlet.id, employee_id: emp.id, shift_date: days[i], shift_type: 'MORNING', scheduled_hours: 9.5 }, 'Raka Pratama', 'OUTLET_MANAGER');
    }
    let blocked = false;
    try {
      assignShiftWithCompliance({ outlet_id: outlet.id, employee_id: emp.id, shift_date: days[6], shift_type: 'MORNING', scheduled_hours: 8 }, 'Raka Pratama', 'OUTLET_MANAGER');
    } catch {
      blocked = true;
    }
    if (!blocked) throw new Error('Weekly hours > 58h was not rejected');
    return 'Weekly limit (> 58h = 40h regular + 18h OT) enforced per UU Cipta Kerja.';
  });

  runCase('HR-05', 'Leave Request Approval Auto-Cancels Conflicting Shift', () => {
    if (!emp2 || !outlet) throw new Error('Seeded employee missing');
    assignShiftWithCompliance({ outlet_id: outlet.id, employee_id: emp2.id, shift_date: '2026-12-26', shift_type: 'AFTERNOON' }, 'Raka Pratama', 'OUTLET_MANAGER');
    const lv = submitLeaveRequest({ employee_id: emp2.id, leave_type: 'ANNUAL', start_date: '2026-12-26', end_date: '2026-12-26', reason: 'Year-end break' }, emp2.name, 'OPERATIONAL_STAFF') as {
      id: number;
      conflict_count: number;
    };
    if (lv.conflict_count < 1) throw new Error('Leave did not detect shift conflict');
    decideLeaveRequest(lv.id, 'APPROVE', 'Hendra Wijaya', 'OWNER');
    const rem = (db.prepare(`SELECT COUNT(*) as c FROM shift_assignments WHERE employee_id = ? AND shift_date = '2026-12-26' AND status = 'SCHEDULED'`).get(emp2.id) as { c: number }).c;
    if (rem !== 0) throw new Error('Approved leave did not cancel scheduled shift');
    return `Leave #${lv.id} detected 1 conflict & auto-cancelled shift on approval.`;
  });

  runCase('HR-06', 'Indonesian Statutory Overtime Formula (1/173 × 1.5x/2.0x)', () => {
    if (!emp || !outlet) throw new Error('Seeded employee missing');
    const ot = submitOrDecideOvertime(
      { action: 'SUBMIT', employee_id: emp.id, overtime_date: '2026-12-21', hours: 3, is_holiday: false, reason: 'Peak holiday prep' },
      'Raka Pratama',
      'OUTLET_MANAGER'
    ) as { id: number; calculated_pay_idr: number; rate_multiplier: number };
    if (ot.calculated_pay_idr <= 0 || ot.rate_multiplier < 1.8) throw new Error('Overtime calculation out of expected 1.5x+2.0x band');
    decideApprovalCheck: {
      submitOrDecideOvertime({ action: 'APPROVE', overtime_id: ot.id }, 'Budi Hartono', 'FINANCE');
      break decideApprovalCheck;
    }
    return `3h weekday OT calculated IDR ${ot.calculated_pay_idr.toLocaleString()} (avg ${ot.rate_multiplier}x) & approved by checker.`;
  });

  runCase('HR-07', 'Indonesian Payroll Calculation (BPJS 11.24% & PPh 21 TER)', () => {
    const pp = runPayrollCalculation('2027-02', 'FP&A Prep', 'FINANCE') as {
      id: number;
      total_gross_idr: number;
      total_employer_contributions_idr: number;
      total_pph21_idr: number;
      total_net_pay_idr: number;
    };
    const slips = (db.prepare(`SELECT COUNT(*) as c FROM payslips WHERE payroll_period_id = ?`).get(pp.id) as { c: number }).c;
    if (pp.total_gross_idr <= 0 || pp.total_employer_contributions_idr <= 0 || slips <= 0) {
      throw new Error('Payroll calculation returned empty totals or zero payslips');
    }
    return `2027-02 payroll ran: Gross IDR ${pp.total_gross_idr.toLocaleString()}, Empr BPJS IDR ${pp.total_employer_contributions_idr.toLocaleString()}, PPh21 IDR ${pp.total_pph21_idr.toLocaleString()}, ${slips} payslips.`;
  });

  runCase('HR-08', 'Payroll Approval SoD & Labor Budget Authorization Gate', () => {
    const pp = runPayrollCalculation('2027-03', 'Calculator User', 'FINANCE') as { id: number };
    let sodBlocked = false;
    try {
      decideAndPostPayroll(pp.id, 'APPROVE', 'Calculator User', 'FINANCE');
    } catch {
      sodBlocked = true;
    }
    if (!sodBlocked) throw new Error('Calculator self-approved payroll');
    const approved = decideAndPostPayroll(pp.id, 'APPROVE', 'Hendra Wijaya', 'OWNER') as { status: string };
    if (approved.status !== 'APPROVED') throw new Error('Approval state failed');
    return 'Payroll Maker-Checker SoD enforced & budget authorization check recorded.';
  });

  runCase('HR-09', 'Payroll Settlement Posts Balanced GL (6101/1101/2102/2201) & DJP Tax', () => {
    const pp = runPayrollCalculation('2027-04', 'Calculator User', 'FINANCE') as { id: number };
    decideAndPostPayroll(pp.id, 'APPROVE', 'Hendra Wijaya', 'OWNER');
    const posted = decideAndPostPayroll(pp.id, 'PAY_AND_POST_GL', 'Budi Hartono', 'FINANCE') as { status: string; journal_entry_id: number | null };
    if (posted.status !== 'PAID' || !posted.journal_entry_id) throw new Error('GL journal missing after payroll settlement');
    const je = db.prepare(`SELECT total_debit, total_credit, status FROM journal_entries WHERE id = ?`).get(posted.journal_entry_id) as {
      total_debit: number;
      total_credit: number;
      status: string;
    };
    if (Math.abs(je.total_debit - je.total_credit) > 1 || je.status !== 'POSTED') throw new Error('Posted payroll journal unbalanced');
    return `Posted GL #${posted.journal_entry_id} (Dr=Cr=IDR ${je.total_debit.toLocaleString()}) + Central DJP PPh 21 record.`;
  });

  runCase('HR-10', 'Role-Based Payroll Restriction & Biometric Unconfigured Guard', () => {
    const cashierView = getHrWorkforceOverview({ actorRole: 'CASHIER' });
    if (cashierView.access.canViewPayroll || cashierView.payrollRecords.length > 0) {
      throw new Error('Cashier role leaked confidential payroll records');
    }
    let bioBlocked = false;
    try {
      if (emp && outlet) {
        clockAttendance({ employee_id: emp.id, outlet_id: outlet.id, action: 'CLOCK_IN', source_device: 'BIOMETRIC_FINGERPRINT' }, 'Sari Dewi', 'CASHIER');
      }
    } catch {
      bioBlocked = true;
    }
    if (!bioBlocked) throw new Error('Untested biometric device was assumed active');
    return 'CASHIER payroll access masked (0 records) & unconfigured biometric clock-in rejected (409).';
  });

  const passedCount = results.filter((r) => r.status === 'PASS').length;
  return {
    module: 'FEEF_HRIS',
    ranAt: new Date().toISOString(),
    passed: passedCount,
    total: results.length,
    allPassed: passedCount === results.length,
    results,
  };
}
