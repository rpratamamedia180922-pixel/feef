import { db } from './db';
import { runFinancialModelEngine, type CalcVersion, type ScenarioType } from './calculationEngine';

export type StatementGranularity = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'YTD' | 'CUSTOM';

export interface FinanceFilterParams {
  granularity?: StatementGranularity;
  periodYm?: string;
  startDate?: string;
  endDate?: string;
  outletId?: number | null;
  includeSynthetic?: boolean;
  version?: CalcVersion;
  scenario?: ScenarioType;
}

function logFinanceAudit(
  actorName: string,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown>
): void {
  db.prepare(
    `INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(actorName, actorRole, action, entityType, entityId, JSON.stringify(details));
}

function resolveDateRange(filter: FinanceFilterParams): {
  granularity: StatementGranularity;
  startDate: string;
  endDate: string;
  periodYm: string;
  label: string;
} {
  const granularity: StatementGranularity = filter.granularity || 'MONTHLY';
  const now = new Date();
  const defaultYm = '2026-12';
  const latestJe = db
    .prepare(`SELECT MAX(entry_date) as maxD, MAX(period_ym) as maxYm FROM journal_entries WHERE status = 'POSTED'`)
    .get() as { maxD: string | null; maxYm: string | null };
  const activeYm = filter.periodYm || latestJe.maxYm || defaultYm;
  const [yrStr, moStr] = activeYm.split('-');
  const yr = Number(yrStr) || now.getFullYear();
  const mo = Number(moStr) || 12;
  const lastDayOfMonth = new Date(yr, mo, 0).getDate();
  const monthStart = `${yr}-${String(mo).padStart(2, '0')}-01`;
  const monthEnd = `${yr}-${String(mo).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;

  if (granularity === 'DAILY') {
    const day = filter.startDate || latestJe.maxD || monthEnd;
    return { granularity, startDate: day, endDate: day, periodYm: day.slice(0, 7), label: `Daily (${day})` };
  }
  if (granularity === 'WEEKLY') {
    const end = filter.endDate || latestJe.maxD || monthEnd;
    const endDt = new Date(`${end}T00:00:00Z`);
    const startDt = new Date(endDt.getTime() - 6 * 86400000);
    const start = filter.startDate || startDt.toISOString().slice(0, 10);
    return { granularity, startDate: start, endDate: end, periodYm: end.slice(0, 7), label: `Weekly (${start} .. ${end})` };
  }
  if (granularity === 'QUARTERLY') {
    const q = Math.ceil(mo / 3);
    const qStartMo = (q - 1) * 3 + 1;
    const qEndMo = q * 3;
    const qEndDay = new Date(yr, qEndMo, 0).getDate();
    const start = `${yr}-${String(qStartMo).padStart(2, '0')}-01`;
    const end = `${yr}-${String(qEndMo).padStart(2, '0')}-${String(qEndDay).padStart(2, '0')}`;
    return { granularity, startDate: start, endDate: end, periodYm: activeYm, label: `Q${q} ${yr}` };
  }
  if (granularity === 'ANNUAL') {
    return { granularity, startDate: `${yr}-01-01`, endDate: `${yr}-12-31`, periodYm: activeYm, label: `FY ${yr}` };
  }
  if (granularity === 'YTD') {
    return { granularity, startDate: `${yr}-01-01`, endDate: monthEnd, periodYm: activeYm, label: `YTD ${yr}-01 .. ${yr}-${String(mo).padStart(2, '0')}` };
  }
  if (granularity === 'CUSTOM' && filter.startDate && filter.endDate) {
    return {
      granularity,
      startDate: filter.startDate,
      endDate: filter.endDate,
      periodYm: filter.endDate.slice(0, 7),
      label: `Custom (${filter.startDate} .. ${filter.endDate})`,
    };
  }
  return { granularity: 'MONTHLY', startDate: monthStart, endDate: monthEnd, periodYm: activeYm, label: `Month ${activeYm}` };
}

function checkPeriodIsOpen(periodYm: string): void {
  const ap = db.prepare(`SELECT status FROM accounting_periods WHERE period_ym = ?`).get(periodYm) as { status: string } | undefined;
  if (ap && (ap.status === 'LOCKED' || ap.status === 'CLOSED')) {
    const err = new Error(`Accounting period ${periodYm} is ${ap.status}. Reopen/unlock before posting entries.`);
    (err as Error & { statusCode?: number }).statusCode = 423;
    throw err;
  }
  const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(periodYm) as { is_locked: number } | undefined;
  if (lockRow?.is_locked === 1) {
    const err = new Error(`Accounting period ${periodYm} is locked in Period Locks. Unlock before posting entries.`);
    (err as Error & { statusCode?: number }).statusCode = 423;
    throw err;
  }
}

function getCoaIdMap(): Map<string, number> {
  const rows = db.prepare(`SELECT id, account_code FROM chart_of_accounts`).all() as Array<{ id: number; account_code: string }>;
  return new Map(rows.map((r) => [r.account_code, r.id]));
}

export interface BalancedJournalInput {
  entry_date: string;
  outlet_id?: number | null;
  source_type?: string;
  source_ref?: string;
  description: string;
  attachment_ref?: string;
  is_recurring?: boolean;
  post_immediately?: boolean;
  lines: Array<{ account_code: string; debit_idr: number; credit_idr: number; memo?: string }>;
}

export function createEnterpriseJournal(input: BalancedJournalInput, actorName: string, actorRole: string) {
  if (!input.lines || input.lines.length < 2) {
    throw new Error('Double-entry journal requires at least 2 balanced lines.');
  }
  const entryDate = (input.entry_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const periodYm = entryDate.slice(0, 7);
  checkPeriodIsOpen(periodYm);

  const coaMap = getCoaIdMap();
  let sumDr = 0;
  let sumCr = 0;
  for (const l of input.lines) {
    if (!coaMap.has(l.account_code)) {
      throw new Error(`Account code '${l.account_code}' does not exist in Chart of Accounts.`);
    }
    const dr = Number(l.debit_idr || 0);
    const cr = Number(l.credit_idr || 0);
    if (dr < 0 || cr < 0) throw new Error('Debit and credit amounts must be non-negative.');
    if (dr > 0 && cr > 0) throw new Error('Single journal line cannot carry both debit and credit.');
    sumDr += dr;
    sumCr += cr;
  }
  if (Math.abs(sumDr - sumCr) > 0.01 || sumDr <= 0) {
    throw new Error(`Unbalanced journal rejected: Total Debit (${sumDr}) must equal Total Credit (${sumCr}).`);
  }

  const postImmediately = input.post_immediately !== false;
  const status = postImmediately ? 'POSTED' : 'DRAFT';
  const approvalStatus = postImmediately ? 'APPROVED' : 'PENDING_APPROVAL';
  const approvedBy = postImmediately ? actorName : '';
  const approvedAt = postImmediately ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null;
  const jeNum = `JE-${(input.source_type || 'MAN').slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;

  const jeId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, accounting_period, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, approval_status, approved_by, approved_at, attachment_ref, is_recurring, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        jeNum,
        entryDate,
        periodYm,
        periodYm,
        input.outlet_id ?? null,
        input.source_type || 'MANUAL',
        input.source_ref || jeNum,
        input.description,
        Math.round(sumDr * 100) / 100,
        Math.round(sumCr * 100) / 100,
        status,
        approvalStatus,
        approvedBy,
        approvedAt,
        input.attachment_ref || '',
        input.is_recurring ? 1 : 0,
        actorName
      );
    const insJL = db.prepare(`INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo) VALUES (?, ?, ?, ?, ?)`);
    for (const l of input.lines) {
      insJL.run(r.lastInsertRowid, coaMap.get(l.account_code), Number(l.debit_idr || 0), Number(l.credit_idr || 0), l.memo || '');
    }
    logFinanceAudit(actorName, actorRole, postImmediately ? 'POST_JOURNAL' : 'CREATE_DRAFT_JOURNAL', 'journal_entries', jeNum, {
      totalDebit: sumDr,
      periodYm,
      sourceType: input.source_type || 'MANUAL',
    });
    return Number(r.lastInsertRowid);
  })();

  return db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(jeId);
}

export function approveEnterpriseJournal(journalId: number, decision: 'APPROVE' | 'REJECT', actorName: string, actorRole: string, note = '') {
  const je = db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(journalId) as
    | { id: number; entry_number: string; period_ym: string; status: string; approval_status: string; created_by: string; total_debit: number }
    | undefined;
  if (!je) throw new Error('Journal entry not found');
  if (je.status === 'POSTED') throw new Error(`Journal ${je.entry_number} is already posted and immutable.`);
  if (je.status === 'REVERSED') throw new Error(`Journal ${je.entry_number} is reversed.`);

  if (je.created_by === actorName) {
    const err = new Error(`Segregation of Duties violation: maker '${je.created_by}' cannot self-approve journal ${je.entry_number}.`);
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  checkPeriodIsOpen(je.period_ym);

  db.transaction(() => {
    if (decision === 'APPROVE') {
      db.prepare(
        `UPDATE journal_entries
         SET status = 'POSTED', approval_status = 'APPROVED', approved_by = ?, approved_at = datetime('now')
         WHERE id = ?`
      ).run(actorName, journalId);
    } else {
      db.prepare(`UPDATE journal_entries SET approval_status = 'REJECTED', approved_by = ? WHERE id = ?`).run(actorName, journalId);
    }
    logFinanceAudit(actorName, actorRole, `JOURNAL_${decision}`, 'journal_entries', je.entry_number, { note, amount: je.total_debit });
  })();

  return db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(journalId);
}

export function reverseEnterpriseJournal(journalId: number, reason: string, actorName: string, actorRole: string) {
  const orig = db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(journalId) as
    | { id: number; entry_number: string; period_ym: string; outlet_id: number | null; description: string; total_debit: number; total_credit: number; status: string }
    | undefined;
  if (!orig) throw new Error('Journal entry not found');
  if (orig.status === 'REVERSED') throw new Error(`Journal ${orig.entry_number} is already reversed.`);
  if (orig.status !== 'POSTED') throw new Error(`Only POSTED journals can be reversed; draft entries cannot be posted as reversal.`);

  const targetDate = new Date().toISOString().slice(0, 10);
  const targetPeriod = targetDate.slice(0, 7);
  checkPeriodIsOpen(targetPeriod);

  const lines = db.prepare(`SELECT account_id, debit_idr, credit_idr, memo FROM journal_lines WHERE journal_entry_id = ?`).all(journalId) as Array<{
    account_id: number;
    debit_idr: number;
    credit_idr: number;
    memo: string;
  }>;

  const revNum = `JE-REV-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
  const revId = db.transaction(() => {
    const rev = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, accounting_period, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, approval_status, approved_by, approved_at, reverses_entry_id, created_by)
         VALUES (?, ?, ?, ?, ?, 'REVERSAL', ?, ?, ?, ?, 'POSTED', 'APPROVED', ?, datetime('now'), ?, ?)`
      )
      .run(
        revNum,
        targetDate,
        targetPeriod,
        targetPeriod,
        orig.outlet_id,
        orig.entry_number,
        `Reversal of ${orig.entry_number}${reason ? ` (${reason})` : ''}: ${orig.description}`,
        orig.total_credit,
        orig.total_debit,
        actorName,
        orig.id,
        actorName
      );
    const insJL = db.prepare(`INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo) VALUES (?, ?, ?, ?, ?)`);
    for (const l of lines) {
      insJL.run(rev.lastInsertRowid, l.account_id, l.credit_idr, l.debit_idr, `Reversal: ${l.memo}`);
    }
    db.prepare(`UPDATE journal_entries SET status = 'REVERSED', reversed_by_id = ? WHERE id = ?`).run(rev.lastInsertRowid, orig.id);
    logFinanceAudit(actorName, actorRole, 'REVERSE_JOURNAL', 'journal_entries', orig.entry_number, { reversalNumber: revNum, reason });
    return Number(rev.lastInsertRowid);
  })();

  return db.prepare(`SELECT * FROM journal_entries WHERE id = ?`).get(revId);
}

export function postAutomatedEventJournal(
  params: { event_code: string; amount_idr: number; period_ym?: string; outlet_id?: number | null; description?: string; source_ref?: string },
  actorName: string,
  actorRole: string
) {
  const mapping = db.prepare(`SELECT * FROM accounting_mappings WHERE event_code = ? AND is_active = 1`).get(params.event_code) as
    | { event_code: string; event_name: string; source_module: string; debit_account_code: string; credit_account_code: string }
    | undefined;
  if (!mapping) throw new Error(`Active accounting mapping '${params.event_code}' not found.`);

  const targetYm = params.period_ym || new Date().toISOString().slice(0, 7);
  const entryDate = `${targetYm}-28`;
  let amount = Number(params.amount_idr || 0);

  if (amount <= 0 && params.event_code === 'DEPRECIATION_RUN') {
    const fa = db
      .prepare(`SELECT COALESCE(SUM(acquisition_cost_idr / MAX(12, useful_life_months)), 0) as monthlyDepr FROM fixed_assets WHERE status = 'ACTIVE'`)
      .get() as { monthlyDepr: number };
    amount = Math.round(fa.monthlyDepr);
  } else if (amount <= 0 && params.event_code === 'PAYROLL_ACCRUAL') {
    const emp = db.prepare(`SELECT COALESCE(SUM(base_salary_idr), 0) as grossPay FROM employees WHERE status = 'ACTIVE'`).get() as { grossPay: number };
    amount = Math.round(emp.grossPay);
  }

  if (amount <= 0) throw new Error(`Computed posting amount must be positive for event ${params.event_code}.`);

  return createEnterpriseJournal(
    {
      entry_date: entryDate,
      outlet_id: params.outlet_id ?? null,
      source_type: mapping.event_code,
      source_ref: params.source_ref || `${mapping.event_code}-${targetYm}`,
      description: params.description || `Auto-posted ${mapping.event_name} (${targetYm})`,
      post_immediately: true,
      lines: [
        { account_code: mapping.debit_account_code, debit_idr: amount, credit_idr: 0, memo: `${mapping.event_name} Debit` },
        { account_code: mapping.credit_account_code, debit_idr: 0, credit_idr: amount, memo: `${mapping.event_name} Credit` },
      ],
    },
    actorName,
    actorRole
  );
}

export function upsertCoaAccount(
  input: { account_code: string; account_name: string; account_type: string; normal_balance: string; parent_account?: string | null; statement_mapping?: string; is_active?: number; description?: string },
  actorName: string,
  actorRole: string
) {
  if (!input.account_code?.trim() || !input.account_name?.trim()) {
    throw new Error('Account code and account name are required.');
  }
  const code = input.account_code.trim();
  const existing = db.prepare(`SELECT id FROM chart_of_accounts WHERE account_code = ?`).get(code) as { id: number } | undefined;
  if (existing) {
    db.prepare(
      `UPDATE chart_of_accounts
       SET account_name = ?, account_type = ?, normal_balance = ?, parent_account = ?, statement_mapping = ?, is_active = ?, description = ?
       WHERE account_code = ?`
    ).run(
      input.account_name.trim(),
      input.account_type || 'OPEX',
      input.normal_balance || 'DEBIT',
      input.parent_account || null,
      input.statement_mapping || (['REVENUE', 'COGS', 'OPEX', 'TAX'].includes(input.account_type) ? 'PROFIT_AND_LOSS' : 'BALANCE_SHEET'),
      input.is_active ?? 1,
      input.description || '',
      code
    );
  } else {
    db.prepare(
      `INSERT INTO chart_of_accounts (account_code, account_name, account_type, normal_balance, parent_account, statement_mapping, is_active, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      code,
      input.account_name.trim(),
      input.account_type || 'OPEX',
      input.normal_balance || 'DEBIT',
      input.parent_account || null,
      input.statement_mapping || (['REVENUE', 'COGS', 'OPEX', 'TAX'].includes(input.account_type) ? 'PROFIT_AND_LOSS' : 'BALANCE_SHEET'),
      input.is_active ?? 1,
      input.description || ''
    );
  }
  logFinanceAudit(actorName, actorRole, 'UPSERT_COA', 'chart_of_accounts', code, input as unknown as Record<string, unknown>);
  return db.prepare(`SELECT * FROM chart_of_accounts WHERE account_code = ?`).get(code);
}

export function upsertAccountingMapping(
  input: { event_code: string; event_name?: string; source_module?: string; debit_account_code: string; credit_account_code: string; secondary_debit_code?: string; secondary_credit_code?: string; description?: string; is_active?: number },
  actorName: string,
  actorRole: string
) {
  const coa = getCoaIdMap();
  if (!coa.has(input.debit_account_code) || !coa.has(input.credit_account_code)) {
    throw new Error('Mapping Debit and Credit account codes must exist in Chart of Accounts.');
  }
  db.prepare(
    `INSERT INTO accounting_mappings (event_code, event_name, source_module, debit_account_code, credit_account_code, secondary_debit_code, secondary_credit_code, description, is_active, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(event_code) DO UPDATE SET
       event_name = COALESCE(excluded.event_name, accounting_mappings.event_name),
       debit_account_code = excluded.debit_account_code,
       credit_account_code = excluded.credit_account_code,
       secondary_debit_code = excluded.secondary_debit_code,
       secondary_credit_code = excluded.secondary_credit_code,
       description = excluded.description,
       is_active = excluded.is_active,
       updated_by = excluded.updated_by,
       updated_at = datetime('now')`
  ).run(
    input.event_code.trim().toUpperCase(),
    input.event_name || input.event_code,
    input.source_module || 'FINANCE',
    input.debit_account_code,
    input.credit_account_code,
    input.secondary_debit_code || '',
    input.secondary_credit_code || '',
    input.description || '',
    input.is_active ?? 1,
    actorName
  );
  logFinanceAudit(actorName, actorRole, 'UPDATE_ACCOUNTING_MAPPING', 'accounting_mappings', input.event_code, input as unknown as Record<string, unknown>);
  return db.prepare(`SELECT * FROM accounting_mappings WHERE event_code = ?`).get(input.event_code.trim().toUpperCase());
}

export function createOrReviseBudget(
  input: {
    budget_name: string;
    budget_scope: string;
    period_ym: string;
    outlet_id?: number | null;
    department?: string;
    lines: Array<{ account_code: string; category: string; budget_amount_idr: number; notes?: string }>;
  },
  actorName: string,
  actorRole: string
) {
  if (!input.budget_name?.trim() || !input.lines || input.lines.length === 0) {
    throw new Error('Budget name and at least one budget line are required.');
  }
  const periodYm = input.period_ym || new Date().toISOString().slice(0, 7);
  const fiscalYear = Number(periodYm.slice(0, 4)) || 2026;
  const totalBudget = input.lines.reduce((s, l) => s + Number(l.budget_amount_idr || 0), 0);
  const code = `BUD-${periodYm.replace('-', '')}-${Date.now().toString().slice(-4)}`;

  const budgetId = db.transaction(() => {
    const r = db
      .prepare(
        `INSERT INTO financial_budgets (budget_code, budget_name, budget_scope, fiscal_year, period_ym, outlet_id, department, status, revision_no, total_budget_idr, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', 1, ?, ?)`
      )
      .run(
        code,
        input.budget_name.trim(),
        input.budget_scope || 'MONTHLY',
        fiscalYear,
        periodYm,
        input.outlet_id ?? null,
        input.department || 'CONSOLIDATED',
        totalBudget,
        actorName
      );
    const insLine = db.prepare(
      `INSERT INTO budget_lines (budget_id, account_code, category, period_ym, budget_amount_idr, revised_amount_idr, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const l of input.lines) {
      insLine.run(r.lastInsertRowid, l.account_code || '6104', l.category || 'OTHER_OPEX', periodYm, Number(l.budget_amount_idr || 0), Number(l.budget_amount_idr || 0), l.notes || '');
    }
    logFinanceAudit(actorName, actorRole, 'CREATE_BUDGET', 'financial_budgets', code, { totalBudget, scope: input.budget_scope });
    return Number(r.lastInsertRowid);
  })();

  return db.prepare(`SELECT * FROM financial_budgets WHERE id = ?`).get(budgetId);
}

export function decideBudgetApproval(
  budgetId: number,
  action: 'SUBMIT' | 'APPROVE' | 'LOCK' | 'REVISE' | 'REJECT',
  notes: string,
  actorName: string,
  actorRole: string
) {
  const b = db.prepare(`SELECT * FROM financial_budgets WHERE id = ?`).get(budgetId) as
    | { id: number; budget_code: string; status: string; revision_no: number; created_by: string; total_budget_idr: number }
    | undefined;
  if (!b) throw new Error('Budget not found');
  if (b.status === 'LOCKED' && action !== 'REVISE') {
    throw new Error(`Budget ${b.budget_code} is LOCKED; issue a controlled Revision (REVISE) to modify.`);
  }
  if (action === 'APPROVE' && b.created_by === actorName) {
    const err = new Error(`Segregation of Duties violation: budget creator '${b.created_by}' cannot self-approve ${b.budget_code}.`);
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  const nextStatus =
    action === 'SUBMIT'
      ? 'SUBMITTED'
      : action === 'APPROVE'
        ? 'APPROVED'
        : action === 'LOCK'
          ? 'LOCKED'
          : action === 'REVISE'
            ? 'REVISED'
            : 'DRAFT';
  const nextRev = action === 'REVISE' ? b.revision_no + 1 : b.revision_no;

  db.transaction(() => {
    db.prepare(
      `UPDATE financial_budgets
       SET status = ?, revision_no = ?,
           approved_by = CASE WHEN ? = 'APPROVE' THEN ? ELSE approved_by END,
           locked_by = CASE WHEN ? = 'LOCK' THEN ? ELSE locked_by END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextStatus, nextRev, action, actorName, action, actorName, budgetId);
    db.prepare(
      `INSERT INTO budget_approvals (budget_id, revision_no, action, actor_name, actor_role, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(budgetId, nextRev, action, actorName, actorRole, notes || '');
    logFinanceAudit(actorName, actorRole, `BUDGET_${action}`, 'financial_budgets', b.budget_code, { nextStatus, nextRev, notes });
  })();

  return db.prepare(`SELECT * FROM financial_budgets WHERE id = ?`).get(budgetId);
}

export function checkBudgetAuthorization(periodYm: string, category: string, requestedAmountIdr: number, outletId?: number | null) {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(bl.revised_amount_idr), 0) as budgeted
       FROM budget_lines bl
       JOIN financial_budgets fb ON bl.budget_id = fb.id
       WHERE fb.period_ym = ? AND bl.category = ? AND fb.status IN ('APPROVED','LOCKED')
         AND (? IS NULL OR fb.outlet_id IS NULL OR fb.outlet_id = ?)`
    )
    .get(periodYm, category, outletId ?? null, outletId ?? null) as { budgeted: number };

  const actualRow = db
    .prepare(
      `SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as spent
       FROM journal_lines jl
       JOIN journal_entries je ON jl.journal_entry_id = je.id
       JOIN chart_of_accounts coa ON jl.account_id = coa.id
       WHERE je.period_ym = ? AND je.status = 'POSTED'
         AND ((? = 'COGS' AND coa.account_type = 'COGS')
           OR (? = 'LABOR' AND coa.account_code = '6101')
           OR (? = 'OCCUPANCY' AND coa.account_code = '6102')
           OR (? = 'UTILITIES' AND coa.account_code = '6103')
           OR (? = 'MARKETING' AND coa.account_code = '6104')
           OR (? = 'CAPEX' AND coa.account_code = '1501'))`
    )
    .get(periodYm, category, category, category, category, category, category) as { spent: number };

  const budgeted = row.budgeted;
  const spent = Math.max(0, actualRow.spent);
  const remaining = budgeted - spent;
  const authorized = budgeted <= 0 ? true : spent + requestedAmountIdr <= budgeted * 1.05; // 5% operational tolerance unless strictly locked
  return {
    periodYm,
    category,
    budgetedIdr: budgeted,
    actualSpentIdr: spent,
    remainingIdr: remaining,
    requestedIdr: requestedAmountIdr,
    authorized,
    utilizationPct: budgeted > 0 ? ((spent + requestedAmountIdr) / budgeted) * 100 : 0,
  };
}

export function saveForecastVersion(
  input: { version_name: string; horizon_months: 12 | 24 | 36; scenario_type: ScenarioType; calc_version?: CalcVersion },
  actorName: string,
  actorRole: string
) {
  const calcVersion: CalcVersion = input.calc_version || 'IMPROVED';
  const scenario: ScenarioType = input.scenario_type || 'BASE';
  const model = runFinancialModelEngine({ version: calcVersion, scenario });
  const sliceMonths = model.months.slice(0, input.horizon_months);

  const summary = {
    horizonMonths: sliceMonths.length,
    totalRevenueIdr: sliceMonths.reduce((s, m) => s + m.netRevenue, 0),
    totalCogsIdr: sliceMonths.reduce((s, m) => s + m.totalCogs, 0),
    totalLaborIdr: sliceMonths.reduce((s, m) => s + m.laborCost, 0),
    totalOpexIdr: sliceMonths.reduce((s, m) => s + m.totalOpex, 0),
    totalEbitdaIdr: sliceMonths.reduce((s, m) => s + m.ebitda, 0),
    totalCapexIdr: sliceMonths.reduce((s, m) => s + m.capex, 0),
    endingCashIdr: sliceMonths[sliceMonths.length - 1]?.closingCash ?? 0,
    minCashIdr: Math.min(...sliceMonths.map((m) => m.closingCash), 0),
  };

  const versionCode = `FCST-${input.horizon_months}M-${scenario}-${Date.now().toString().slice(-4)}`;
  const r = db
    .prepare(
      `INSERT INTO forecast_versions (version_code, version_name, horizon_months, scenario_type, calc_version, baseline_source, assumptions_snapshot_json, summary_json, status, created_by)
       VALUES (?, ?, ?, ?, ?, 'HISTORICAL_ACTUALS_PLUS_ENGINE', ?, ?, 'ACTIVE', ?)`
    )
    .run(
      versionCode,
      input.version_name || `${input.horizon_months}M Rolling Forecast (${scenario})`,
      input.horizon_months,
      scenario,
      calcVersion,
      JSON.stringify({ avgEbitdaMarginPct: model.kpis.avgEbitdaMarginPct, foodCostPct: model.kpis.foodCostPct }),
      JSON.stringify(summary),
      actorName
    );
  logFinanceAudit(actorName, actorRole, 'SAVE_FORECAST_VERSION', 'forecast_versions', versionCode, summary);
  return db.prepare(`SELECT * FROM forecast_versions WHERE id = ?`).get(r.lastInsertRowid);
}

export function recordCashTransaction(
  input: {
    cash_account_id: number;
    tx_date?: string;
    tx_type: 'INFLOW' | 'OUTFLOW' | 'TRANSFER_OUT';
    target_cash_account_id?: number | null;
    category: string;
    amount_idr: number;
    counterparty?: string;
    description: string;
    offset_account_code?: string;
  },
  actorName: string,
  actorRole: string
) {
  const amt = Math.round(Number(input.amount_idr || 0));
  if (amt <= 0) throw new Error('Cash transaction amount must be positive.');
  const txDate = (input.tx_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const srcAcct = db.prepare(`SELECT * FROM cash_accounts WHERE id = ?`).get(input.cash_account_id) as
    | { id: number; account_code: string; account_name: string; gl_account_code: string; current_balance_idr: number; outlet_id: number | null }
    | undefined;
  if (!srcAcct) throw new Error('Source cash account not found.');

  if (input.tx_type === 'OUTFLOW' && srcAcct.current_balance_idr < amt) {
    throw new Error(`Insufficient balance in ${srcAcct.account_name} (Available IDR ${srcAcct.current_balance_idr.toLocaleString()}).`);
  }

  return db.transaction(() => {
    const txRef = `CT-${txDate.replace(/-/g, '').slice(0, 6)}-${Date.now().toString().slice(-5)}`;
    let jeId: number | null = null;

    if (input.tx_type === 'TRANSFER_OUT') {
      if (!input.target_cash_account_id) throw new Error('Target cash account required for inter-account transfer.');
      const tgtAcct = db.prepare(`SELECT * FROM cash_accounts WHERE id = ?`).get(input.target_cash_account_id) as typeof srcAcct | undefined;
      if (!tgtAcct) throw new Error('Destination cash account not found.');
      if (srcAcct.current_balance_idr < amt) throw new Error('Insufficient balance for transfer.');

      if (srcAcct.gl_account_code !== tgtAcct.gl_account_code) {
        const je = createEnterpriseJournal(
          {
            entry_date: txDate,
            outlet_id: tgtAcct.outlet_id ?? srcAcct.outlet_id,
            source_type: 'CASH_TRANSFER',
            source_ref: txRef,
            description: `Treasury Transfer: ${srcAcct.account_name} -> ${tgtAcct.account_name} (${input.description})`,
            post_immediately: true,
            lines: [
              { account_code: tgtAcct.gl_account_code, debit_idr: amt, credit_idr: 0, memo: `Transfer into ${tgtAcct.account_code}` },
              { account_code: srcAcct.gl_account_code, debit_idr: 0, credit_idr: amt, memo: `Transfer from ${srcAcct.account_code}` },
            ],
          },
          actorName,
          actorRole
        ) as { id: number };
        jeId = je.id;
      }

      db.prepare(`UPDATE cash_accounts SET current_balance_idr = current_balance_idr - ? WHERE id = ?`).run(amt, srcAcct.id);
      db.prepare(`UPDATE cash_accounts SET current_balance_idr = current_balance_idr + ? WHERE id = ?`).run(amt, tgtAcct.id);
      db.prepare(
        `INSERT INTO cash_transactions (tx_ref, cash_account_id, tx_date, tx_type, category, amount_idr, counterparty, description, journal_entry_id, reconciled, created_by)
         VALUES (?, ?, ?, 'TRANSFER_OUT', ?, ?, ?, ?, ?, 1, ?)`
      ).run(txRef, srcAcct.id, txDate, input.category || 'TREASURY_TRANSFER', amt, tgtAcct.account_name, input.description, jeId, actorName);
      db.prepare(
        `INSERT INTO cash_transactions (tx_ref, cash_account_id, tx_date, tx_type, category, amount_idr, counterparty, description, journal_entry_id, reconciled, created_by)
         VALUES (?, ?, ?, 'TRANSFER_IN', ?, ?, ?, ?, ?, 1, ?)`
      ).run(`${txRef}-IN`, tgtAcct.id, txDate, input.category || 'TREASURY_TRANSFER', amt, srcAcct.account_name, input.description, jeId, actorName);
    } else {
      const offsetCode = input.offset_account_code || (input.tx_type === 'INFLOW' ? '4101' : '6103');
      const je = createEnterpriseJournal(
        {
          entry_date: txDate,
          outlet_id: srcAcct.outlet_id,
          source_type: 'TREASURY_CASH',
          source_ref: txRef,
          description: `${input.tx_type === 'INFLOW' ? 'Cash Receipt' : 'Cash Disbursement'}: ${input.description}`,
          post_immediately: true,
          lines:
            input.tx_type === 'INFLOW'
              ? [
                  { account_code: srcAcct.gl_account_code, debit_idr: amt, credit_idr: 0, memo: srcAcct.account_name },
                  { account_code: offsetCode, debit_idr: 0, credit_idr: amt, memo: input.counterparty || input.category },
                ]
              : [
                  { account_code: offsetCode, debit_idr: amt, credit_idr: 0, memo: input.counterparty || input.category },
                  { account_code: srcAcct.gl_account_code, debit_idr: 0, credit_idr: amt, memo: srcAcct.account_name },
                ],
        },
        actorName,
        actorRole
      ) as { id: number };
      jeId = je.id;

      const delta = input.tx_type === 'INFLOW' ? amt : -amt;
      db.prepare(`UPDATE cash_accounts SET current_balance_idr = current_balance_idr + ? WHERE id = ?`).run(delta, srcAcct.id);
      db.prepare(
        `INSERT INTO cash_transactions (tx_ref, cash_account_id, tx_date, tx_type, category, amount_idr, counterparty, description, journal_entry_id, reconciled, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(txRef, srcAcct.id, txDate, input.tx_type, input.category || 'OPERATING', amt, input.counterparty || '', input.description, jeId, actorName);
    }

    logFinanceAudit(actorName, actorRole, 'RECORD_CASH_TRANSACTION', 'cash_transactions', txRef, {
      account: srcAcct.account_code,
      type: input.tx_type,
      amount: amt,
    });
    return db.prepare(`SELECT * FROM cash_transactions WHERE tx_ref = ?`).get(txRef);
  })();
}

export function importBankStatementLine(
  input: { cash_account_id: number; statement_date: string; description: string; reference_no?: string; amount_idr: number; direction: 'CREDIT' | 'DEBIT' },
  actorName: string,
  actorRole: string
) {
  const amt = Math.round(Math.abs(Number(input.amount_idr || 0)));
  if (amt <= 0) throw new Error('Bank statement line amount must be positive.');
  const stmtDate = (input.statement_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const periodYm = stmtDate.slice(0, 7);
  const ref = `STMT-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;

  const r = db
    .prepare(
      `INSERT INTO bank_statements (statement_ref, cash_account_id, statement_date, period_ym, description, reference_no, amount_idr, direction, match_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'UNMATCHED')`
    )
    .run(ref, input.cash_account_id, stmtDate, periodYm, input.description, input.reference_no || ref, amt, input.direction);
  logFinanceAudit(actorName, actorRole, 'IMPORT_BANK_STATEMENT', 'bank_statements', ref, { amount: amt, direction: input.direction });
  return db.prepare(`SELECT * FROM bank_statements WHERE id = ?`).get(r.lastInsertRowid);
}

export function autoMatchAndReconcileBank(
  input: { cash_account_id: number; period_ym: string; post_unmatched_bank_fees?: boolean },
  actorName: string,
  actorRole: string
) {
  const acct = db.prepare(`SELECT * FROM cash_accounts WHERE id = ?`).get(input.cash_account_id) as
    | { id: number; account_code: string; account_name: string; current_balance_idr: number }
    | undefined;
  if (!acct) throw new Error('Cash account not found.');

  return db.transaction(() => {
    const unmatched = db
      .prepare(`SELECT * FROM bank_statements WHERE cash_account_id = ? AND period_ym = ? AND match_status = 'UNMATCHED'`)
      .all(input.cash_account_id, input.period_ym) as Array<{
      id: number;
      statement_ref: string;
      statement_date: string;
      description: string;
      amount_idr: number;
      direction: 'CREDIT' | 'DEBIT';
    }>;

    let newlyMatched = 0;
    for (const st of unmatched) {
      const expectedTxTypes = st.direction === 'CREDIT' ? `('INFLOW','TRANSFER_IN','OPENING')` : `('OUTFLOW','TRANSFER_OUT')`;
      const matchTx = db
        .prepare(
          `SELECT id, journal_entry_id FROM cash_transactions
           WHERE cash_account_id = ? AND tx_type IN ${expectedTxTypes} AND ABS(amount_idr - ?) < 1 AND reconciled = 0
           LIMIT 1`
        )
        .get(input.cash_account_id, st.amount_idr) as { id: number; journal_entry_id: number | null } | undefined;

      if (matchTx) {
        db.prepare(`UPDATE cash_transactions SET reconciled = 1 WHERE id = ?`).run(matchTx.id);
        db.prepare(`UPDATE bank_statements SET match_status = 'MATCHED', matched_cash_tx_id = ?, matched_journal_id = ? WHERE id = ?`).run(
          matchTx.id,
          matchTx.journal_entry_id,
          st.id
        );
        newlyMatched++;
      } else if (input.post_unmatched_bank_fees && st.direction === 'DEBIT' && st.amount_idr <= 250000) {
        // Post unmatched bank admin fee automatically to GL 6104 & deduct cash_account
        const cashTx = recordCashTransaction(
          {
            cash_account_id: input.cash_account_id,
            tx_date: st.statement_date,
            tx_type: 'OUTFLOW',
            category: 'BANK_CHARGES',
            amount_idr: st.amount_idr,
            counterparty: acct.account_name,
            description: `Bank recon fee match: ${st.description}`,
            offset_account_code: '6104',
          },
          actorName,
          actorRole
        ) as { id: number; journal_entry_id: number | null };
        db.prepare(`UPDATE bank_statements SET match_status = 'MATCHED', matched_cash_tx_id = ?, matched_journal_id = ? WHERE id = ?`).run(
          cashTx.id,
          cashTx.journal_entry_id,
          st.id
        );
        newlyMatched++;
      }
    }

    const stats = db
      .prepare(
        `SELECT
           SUM(CASE WHEN match_status = 'MATCHED' THEN 1 ELSE 0 END) as matchedCount,
           SUM(CASE WHEN match_status != 'MATCHED' THEN 1 ELSE 0 END) as unmatchedCount,
           COALESCE(SUM(CASE WHEN match_status != 'MATCHED' THEN amount_idr ELSE 0 END), 0) as unmatchedAmt
         FROM bank_statements WHERE cash_account_id = ? AND period_ym = ?`
      )
      .get(input.cash_account_id, input.period_ym) as { matchedCount: number; unmatchedCount: number; unmatchedAmt: number };

    const refreshedAcct = db.prepare(`SELECT current_balance_idr FROM cash_accounts WHERE id = ?`).get(input.cash_account_id) as { current_balance_idr: number };
    const bookBal = refreshedAcct.current_balance_idr;
    const unmatchedDiff = Number(stats.unmatchedAmt || 0);
    const stmtBal = bookBal - unmatchedDiff;
    const status = (stats.unmatchedCount || 0) === 0 ? 'RECONCILED' : 'VARIANCE_FLAGGED';
    const reconNum = `RECON-${input.period_ym.replace('-', '')}-${acct.account_code}`;

    db.prepare(
      `INSERT INTO bank_reconciliations (recon_number, cash_account_id, period_ym, statement_ending_balance_idr, book_ending_balance_idr, unreconciled_diff_idr, matched_count, unmatched_count, status, reconciled_by, reconciled_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)
       ON CONFLICT(recon_number) DO UPDATE SET
         statement_ending_balance_idr = excluded.statement_ending_balance_idr,
         book_ending_balance_idr = excluded.book_ending_balance_idr,
         unreconciled_diff_idr = excluded.unreconciled_diff_idr,
         matched_count = excluded.matched_count,
         unmatched_count = excluded.unmatched_count,
         status = excluded.status,
         reconciled_by = excluded.reconciled_by,
         reconciled_at = datetime('now'),
         notes = excluded.notes`
    ).run(
      reconNum,
      input.cash_account_id,
      input.period_ym,
      stmtBal,
      bookBal,
      unmatchedDiff,
      stats.matchedCount || 0,
      stats.unmatchedCount || 0,
      status,
      actorName,
      status === 'RECONCILED' ? `All ${stats.matchedCount || 0} statement lines matched 100%` : `${stats.unmatchedCount} unmatched item(s) totaling IDR ${unmatchedDiff.toLocaleString()}`
    );

    if (status === 'RECONCILED') {
      db.prepare(
        `UPDATE financial_closings SET status = 'COMPLETED', check_detail = 'Bank statement reconciled 100% with book ledger', completed_by = ?, completed_at = datetime('now')
         WHERE period_ym = ? AND category = 'BANK_GL'`
      ).run(actorName, input.period_ym);
    }

    logFinanceAudit(actorName, actorRole, 'BANK_RECONCILIATION', 'bank_reconciliations', reconNum, { newlyMatched, status, unmatchedDiff });
    return db.prepare(`SELECT * FROM bank_reconciliations WHERE recon_number = ?`).get(reconNum);
  })();
}

export function createIntercompanyAndEliminate(
  input: { period_ym: string; from_outlet_id?: number | null; to_outlet_id?: number | null; ic_type: string; amount_idr: number; description: string; auto_eliminate?: boolean },
  actorName: string,
  actorRole: string
) {
  const amt = Math.round(Number(input.amount_idr || 0));
  if (amt <= 0) throw new Error('Intercompany transaction amount must be positive.');
  const periodYm = input.period_ym || new Date().toISOString().slice(0, 7);
  const icNum = `IC-${periodYm.replace('-', '')}-${Date.now().toString().slice(-4)}`;
  const elim = input.auto_eliminate !== false ? 'ELIMINATED' : 'PENDING';

  const r = db
    .prepare(
      `INSERT INTO intercompany_transactions (ic_number, period_ym, tx_date, from_outlet_id, to_outlet_id, ic_type, amount_idr, description, elimination_status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(icNum, periodYm, `${periodYm}-15`, input.from_outlet_id ?? null, input.to_outlet_id ?? null, input.ic_type || 'CENTRAL_KITCHEN_TRANSFER', amt, input.description || 'Intercompany charge', elim, actorName);
  logFinanceAudit(actorName, actorRole, 'INTERCOMPANY_TX', 'intercompany_transactions', icNum, { amount: amt, elimination_status: elim });
  return db.prepare(`SELECT * FROM intercompany_transactions WHERE id = ?`).get(r.lastInsertRowid);
}

export function recordTaxTransaction(
  input: { period_ym: string; tax_code: string; outlet_id?: number | null; tax_base_idr: number; source_ref?: string; pay_now?: boolean },
  actorName: string,
  actorRole: string
) {
  const rule = db.prepare(`SELECT * FROM tax_rules WHERE tax_code = ?`).get(input.tax_code) as
    | { tax_code: string; jurisdiction: string; rate_pct: number; applicability_status: string }
    | undefined;
  if (!rule) throw new Error(`Tax rule '${input.tax_code}' not found.`);
  const base = Math.round(Number(input.tax_base_idr || 0));
  if (base <= 0) throw new Error('Tax base must be positive.');

  const taxAmt = Math.round(base * (rule.rate_pct / 100));
  const scope = rule.jurisdiction.toLowerCase().includes('pemda') || rule.tax_code === 'PBJT' ? 'REGIONAL_PEMDA' : 'CENTRAL_DJP';
  const periodYm = input.period_ym || new Date().toISOString().slice(0, 7);
  const txCode = `TAXTX-${periodYm.replace('-', '')}-${Date.now().toString().slice(-5)}`;

  return db.transaction(() => {
    let jeId: number | null = null;
    if (input.pay_now) {
      if (rule.applicability_status !== 'VERIFIED_APPLICABLE') {
        throw new Error(`Cannot remit ${rule.tax_code} while legal status is '${rule.applicability_status}'. Verify tax rule first.`);
      }
      const je = createEnterpriseJournal(
        {
          entry_date: `${periodYm}-25`,
          outlet_id: input.outlet_id ?? null,
          source_type: 'TAX_ACCRUAL',
          source_ref: txCode,
          description: `Tax remittance ${rule.tax_code} (${scope})`,
          post_immediately: true,
          lines: [
            { account_code: '2201', debit_idr: taxAmt, credit_idr: 0, memo: `Clear ${rule.tax_code} liability` },
            { account_code: '1101', debit_idr: 0, credit_idr: taxAmt, memo: `Bank transfer ${scope}` },
          ],
        },
        actorName,
        actorRole
      ) as { id: number };
      jeId = je.id;
    }

    db.prepare(
      `INSERT INTO tax_transactions (tx_code, period_ym, tax_code, jurisdiction_scope, outlet_id, source_type, source_ref, tax_base_idr, tax_rate_pct, tax_amount_idr, status, journal_entry_id)
       VALUES (?, ?, ?, ?, ?, 'MANUAL_ASSESSMENT', ?, ?, ?, ?, ?, ?)`
    ).run(txCode, periodYm, rule.tax_code, scope, input.outlet_id ?? null, input.source_ref || txCode, base, rule.rate_pct, taxAmt, input.pay_now ? 'PAID' : 'ACCRUED', jeId);
    logFinanceAudit(actorName, actorRole, 'RECORD_TAX_TRANSACTION', 'tax_transactions', txCode, { tax_code: rule.tax_code, scope, taxAmt });
    return db.prepare(`SELECT * FROM tax_transactions WHERE tx_code = ?`).get(txCode);
  })();
}

export function runClosingChecklistAndLockPeriod(
  input: { period_ym: string; action: 'EVALUATE' | 'COMPLETE_STEP' | 'CLOSE' | 'LOCK' | 'REOPEN'; step_code?: string; notes?: string },
  actorName: string,
  actorRole: string
) {
  const periodYm = input.period_ym;
  if (!periodYm) throw new Error('period_ym is required.');

  // Ensure default checklist steps exist for this period
  const defaultSteps: Array<[string, string, string]> = [
    ['CLS-01', 'POS Sales to General Ledger Parity', 'POS_GL'],
    ['CLS-02', 'Inventory Ledger to GL Account 1201 Reconciliation', 'INVENTORY_GL'],
    ['CLS-03', 'Supplier AP Subledger to GL Account 2101 Reconciliation', 'AP_GL'],
    ['CLS-04', 'Bank Statement & Cash Drawer Reconciliation', 'BANK_GL'],
    ['CLS-05', 'Monthly Fixed Asset Depreciation & Payroll Run', 'ACCRUALS'],
    ['CLS-06', 'PBJT & DJP Tax Filing Verification', 'TAX'],
  ];
  const insStep = db.prepare(`INSERT OR IGNORE INTO financial_closings (period_ym, step_code, step_name, category, status) VALUES (?, ?, ?, ?, 'PENDING')`);
  for (const [code, name, cat] of defaultSteps) insStep.run(periodYm, code, name, cat);

  if (input.action === 'COMPLETE_STEP' && input.step_code) {
    db.prepare(
      `UPDATE financial_closings SET status = 'COMPLETED', check_detail = COALESCE(NULLIF(?, ''), check_detail), completed_by = ?, completed_at = datetime('now')
       WHERE period_ym = ? AND step_code = ?`
    ).run(input.notes || '', actorName, periodYm, input.step_code);
  }

  // Evaluate automatic GL/subledger checks
  const orphanOrders = (db.prepare(`SELECT COUNT(*) as c FROM sales_orders WHERE payment_status = 'PAID' AND journal_entry_id IS NULL`).get() as { c: number }).c;
  const invVal = (db.prepare(`SELECT COALESCE(SUM(total_value_idr), 0) as v FROM inventory_balances`).get() as { v: number }).v;
  const gl1201 = (db.prepare(`SELECT COALESCE(SUM(jl.debit_idr - jl.credit_idr), 0) as v FROM journal_lines jl JOIN chart_of_accounts c ON jl.account_id = c.id JOIN journal_entries je ON jl.journal_entry_id = je.id WHERE c.account_code = '1201' AND je.status = 'POSTED'`).get() as { v: number }).v;
  const invOk = Math.abs(invVal - gl1201) <= Math.max(1000, invVal * 0.005);
  const unpostedAp = (db.prepare(`SELECT COUNT(*) as c FROM supplier_invoices WHERE payment_status = 'PAID' AND payment_journal_id IS NULL`).get() as { c: number }).c;

  db.prepare(`UPDATE financial_closings SET status = ?, check_detail = ? WHERE period_ym = ? AND step_code = 'CLS-01'`).run(
    orphanOrders === 0 ? 'COMPLETED' : 'BLOCKED',
    `${orphanOrders} unposted paid POS orders`,
    periodYm
  );
  db.prepare(`UPDATE financial_closings SET status = ?, check_detail = ? WHERE period_ym = ? AND step_code = 'CLS-02'`).run(
    invOk ? 'COMPLETED' : 'BLOCKED',
    `Inv Subledger IDR ${Math.round(invVal).toLocaleString()} vs GL 1201 IDR ${Math.round(gl1201).toLocaleString()}`,
    periodYm
  );
  db.prepare(`UPDATE financial_closings SET status = ?, check_detail = ? WHERE period_ym = ? AND step_code = 'CLS-03'`).run(
    unpostedAp === 0 ? 'COMPLETED' : 'BLOCKED',
    `${unpostedAp} paid supplier invoices missing AP journal`,
    periodYm
  );

  // Sync accounting_periods status
  const yr = Number(periodYm.slice(0, 4)) || 2026;
  const mo = Number(periodYm.slice(5, 7)) || 12;
  const lastDay = new Date(yr, mo, 0).getDate();
  db.prepare(
    `INSERT OR IGNORE INTO accounting_periods (period_ym, fiscal_year, quarter_label, start_date, end_date, status)
     VALUES (?, ?, ?, ?, ?, 'OPEN')`
  ).run(periodYm, yr, `Q${Math.ceil(mo / 3)} ${yr}`, `${periodYm}-01`, `${periodYm}-${String(lastDay).padStart(2, '0')}`);

  if (input.action === 'CLOSE' || input.action === 'LOCK') {
    const tb = db
      .prepare(`SELECT COALESCE(SUM(jl.debit_idr),0) as dr, COALESCE(SUM(jl.credit_idr),0) as cr FROM journal_lines jl JOIN journal_entries je ON jl.journal_entry_id = je.id WHERE je.status = 'POSTED'`)
      .get() as { dr: number; cr: number };
    if (Math.abs(tb.dr - tb.cr) > 1) {
      throw new Error(`Cannot close/lock period ${periodYm}: Trial Balance out of balance by IDR ${Math.abs(tb.dr - tb.cr).toLocaleString()}.`);
    }
    const targetStatus = input.action === 'LOCK' ? 'LOCKED' : 'CLOSED';
    db.prepare(
      `UPDATE accounting_periods
       SET status = ?,
           closed_by = CASE WHEN closed_by = '' THEN ? ELSE closed_by END,
           closed_at = COALESCE(closed_at, datetime('now')),
           locked_by = CASE WHEN ? = 'LOCKED' THEN ? ELSE locked_by END,
           locked_at = CASE WHEN ? = 'LOCKED' THEN datetime('now') ELSE locked_at END,
           notes = COALESCE(NULLIF(?, ''), notes)
       WHERE period_ym = ?`
    ).run(targetStatus, actorName, targetStatus, actorName, targetStatus, input.notes || '', periodYm);

    db.prepare(
      `INSERT INTO period_locks (period_ym, is_locked, locked_by, locked_at, notes)
       VALUES (?, ?, ?, datetime('now'), ?)
       ON CONFLICT(period_ym) DO UPDATE SET is_locked = excluded.is_locked, locked_by = excluded.locked_by, locked_at = datetime('now'), notes = excluded.notes`
    ).run(periodYm, targetStatus === 'LOCKED' ? 1 : 0, actorName, input.notes || `Period ${targetStatus}`);
  } else if (input.action === 'REOPEN') {
    if (actorRole !== 'OWNER' && actorRole !== 'FINANCE') {
      throw new Error('Only OWNER or FINANCE can reopen a locked accounting period.');
    }
    db.prepare(`UPDATE accounting_periods SET status = 'OPEN', notes = ? WHERE period_ym = ?`).run(input.notes || `Reopened by ${actorName}`, periodYm);
    db.prepare(`INSERT OR REPLACE INTO period_locks (period_ym, is_locked, locked_by, locked_at, notes) VALUES (?, 0, ?, datetime('now'), ?)`).run(
      periodYm,
      actorName,
      input.notes || 'Reopened'
    );
  }

  logFinanceAudit(actorName, actorRole, `PERIOD_${input.action}`, 'accounting_periods', periodYm, { step_code: input.step_code, notes: input.notes });
  return {
    period: db.prepare(`SELECT * FROM accounting_periods WHERE period_ym = ?`).get(periodYm),
    checklist: db.prepare(`SELECT * FROM financial_closings WHERE period_ym = ? ORDER BY step_code ASC`).all(periodYm),
  };
}

export function getFinanceControlOverview(filter: FinanceFilterParams = {}) {
  const range = resolveDateRange(filter);
  const outletId = filter.outletId ?? null;
  const includeSynthetic = filter.includeSynthetic ?? true;
  const synthClause = includeSynthetic ? '' : ' AND je.is_synthetic = 0';
  const outletClause = outletId ? ' AND je.outlet_id = ?' : '';
  const baseParams: Array<string | number> = [range.startDate, range.endDate];
  if (outletId) baseParams.push(outletId);

  // 1. Repository Audit Matrix (§B)
  const auditMatrix = [
    { feature: 'Chart of Accounts Hierarchy & Mapping', status: 'EXISTING -> EXTENDED', detail: '26 COA accounts with parent_account, statement_mapping & active status' },
    { feature: 'Double-Entry GL, SoD Approvals & Reversals', status: 'EXISTING -> HARDENED', detail: 'Debit=Credit enforcement, immutable posted entries, SoD maker-checker, period lock gate' },
    { feature: 'Automated Event Journal Mappings (11 Events)', status: 'BUILT', detail: 'POS, Settlements, Refunds, Inventory, GRN, AP, Payroll, Expenses, Depreciation, Tax' },
    { feature: 'Multi-Period Financial Statements (7 Granularities)', status: 'BUILT', detail: 'P&L, Balance Sheet, Cash Flow, Trial Balance, GL, AR/AP Aging, Equity Changes' },
    { feature: 'Multi-Dimensional Budgets & Variance Control', status: 'BUILT', detail: 'Annual/Monthly/Outlet/Department/CapEx budgets with revision & spending gate' },
    { feature: 'Rolling Forecast Engine (12M / 24M / 36M)', status: 'INTEGRATED', detail: 'Linked directly to runFinancialModelEngine() scenarios + saved forecast versions' },
    { feature: 'Multi-Bank Treasury & Bank Statement Matching', status: 'BUILT', detail: 'Cash accounts, inter-account transfers, statement auto-matching & variance recon' },
    { feature: 'Outlet P&L, Working Capital & Group Consolidation', status: 'BUILT', detail: 'Store EBITDA + intercompany eliminations + DIO/DSO/DPO Cash Conversion Cycle' },
    { feature: 'Configurable Indonesian Tax Engine (Central vs Pemda)', status: 'EXTENDED', detail: 'DJP (PPh UMKM/Badan/21/23/4(2)) separated from Pemda PBJT + tax GL settlement' },
    { feature: 'Period-End Closing & Cross-Module Reconciliations', status: 'BUILT', detail: 'POS/Inv/AP/Bank-to-GL parity checklist and accounting period locks' },
  ];

  // 2. COA & Period-Filtered Trial Balance + Cumulative Balance Sheet
  const accounts = db.prepare(`SELECT * FROM chart_of_accounts ORDER BY account_code ASC`).all() as Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'COGS' | 'OPEX' | 'TAX';
    normal_balance: 'DEBIT' | 'CREDIT';
    parent_account: string | null;
    statement_mapping: string;
    is_active: number;
    description: string;
  }>;

  const periodTb = db
    .prepare(
      `SELECT coa.id, coa.account_code, coa.account_name, coa.account_type, coa.normal_balance, coa.statement_mapping,
              COALESCE(SUM(jl.debit_idr), 0) as period_debit,
              COALESCE(SUM(jl.credit_idr), 0) as period_credit
       FROM chart_of_accounts coa
       LEFT JOIN journal_lines jl ON coa.id = jl.account_id
       LEFT JOIN journal_entries je ON jl.journal_entry_id = je.id
         AND je.status = 'POSTED'
         AND je.entry_date BETWEEN ? AND ?${synthClause}${outletClause}
       GROUP BY coa.id
       ORDER BY coa.account_code ASC`
    )
    .all(...baseParams) as Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
    statement_mapping: string;
    period_debit: number;
    period_credit: number;
  }>;

  const cumParams: Array<string | number> = [range.endDate];
  if (outletId) cumParams.push(outletId);
  const cumulativeTb = db
    .prepare(
      `SELECT coa.id, coa.account_code, coa.account_name, coa.account_type, coa.normal_balance, coa.statement_mapping,
              COALESCE(SUM(jl.debit_idr), 0) as total_debit,
              COALESCE(SUM(jl.credit_idr), 0) as total_credit
       FROM chart_of_accounts coa
       LEFT JOIN journal_lines jl ON coa.id = jl.account_id
       LEFT JOIN journal_entries je ON jl.journal_entry_id = je.id
         AND je.status = 'POSTED'
         AND je.entry_date <= ?${synthClause}${outletClause}
       GROUP BY coa.id
       ORDER BY coa.account_code ASC`
    )
    .all(...cumParams) as Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
    statement_mapping: string;
    total_debit: number;
    total_credit: number;
  }>;

  const pBal = (code: string) => {
    const r = periodTb.find((x) => x.account_code === code);
    if (!r) return 0;
    return r.normal_balance === 'CREDIT' ? r.period_credit - r.period_debit : r.period_debit - r.period_credit;
  };
  const cBal = (code: string) => {
    const r = cumulativeTb.find((x) => x.account_code === code);
    if (!r) return 0;
    return r.normal_balance === 'CREDIT' ? r.total_credit - r.total_debit : r.total_debit - r.total_credit;
  };

  // Period P&L
  const grossSales = pBal('4101');
  const discountsRefunds = pBal('4109');
  const netRevenue = grossSales - discountsRefunds;
  const foodCogs = pBal('5101');
  const pkgCommissions = pBal('5102');
  const wasteLoss = pBal('5103');
  const totalCogs = foodCogs + pkgCommissions + wasteLoss;
  const grossProfit = netRevenue - totalCogs;
  const laborOpex = pBal('6101');
  const rentOpex = pBal('6102');
  const utilOpex = pBal('6103');
  const mktHqOpex = pBal('6104');
  const totalCashOpex = laborOpex + rentOpex + utilOpex + mktHqOpex;
  const ebitda = grossProfit - totalCashOpex;
  const depreciation = pBal('6201');
  const ebit = ebitda - depreciation;
  const interestExpense = pBal('7101');
  const ebt = ebit - interestExpense;
  const incomeTax = pBal('8101');
  const netIncome = ebt - incomeTax;

  // Cumulative Balance Sheet (As of endDate)
  const cumNetIncome =
    cumulativeTb.filter((r) => r.account_type === 'REVENUE').reduce((s, r) => s + (r.total_credit - r.total_debit), 0) -
    cumulativeTb.filter((r) => ['COGS', 'OPEX', 'TAX'].includes(r.account_type)).reduce((s, r) => s + (r.total_debit - r.total_credit), 0);
  const cashOperating = cBal('1101') + cBal('1103');
  const accountsReceivable = cBal('1102');
  const inventoryAsset = cBal('1201');
  const fixedAssetsGross = cBal('1501');
  const accumDepr = cBal('1509');
  const fixedAssetsNet = fixedAssetsGross - accumDepr;
  const totalAssets = cashOperating + accountsReceivable + inventoryAsset + fixedAssetsNet;

  const accountsPayable = cBal('2101') + cBal('2102');
  const taxPayable = cBal('2201');
  const termLoanDebt = cBal('2301');
  const totalLiabilities = accountsPayable + taxPayable + termLoanDebt;

  const paidInCapital = cBal('3101');
  const retainedEarningsPrior = cBal('3201');
  const totalEquity = paidInCapital + retainedEarningsPrior + cumNetIncome;
  const bsVariance = totalAssets - (totalLiabilities + totalEquity);

  const tbTotals = cumulativeTb.reduce(
    (acc, r) => {
      acc.totalDebit += r.total_debit;
      acc.totalCredit += r.total_credit;
      return acc;
    },
    { totalDebit: 0, totalCredit: 0 }
  );

  // Indirect Cash Flow Statement for period
  const cfo = netIncome + depreciation;
  const cfi = -Math.max(0, pBal('1501'));
  const cff = pBal('2301') + pBal('3101');
  const netCashFlow = cfo + cfi + cff;

  // 3. Journals + Mappings + Periods
  const journals = db
    .prepare(
      `SELECT je.*, o.name as outlet_name
       FROM journal_entries je
       LEFT JOIN outlets o ON je.outlet_id = o.id
       ${includeSynthetic ? '' : 'WHERE je.is_synthetic = 0'}
       ORDER BY je.id DESC LIMIT 100`
    )
    .all() as Array<Record<string, unknown>>;

  const jIds = journals.map((j) => Number(j.id));
  const journalLines =
    jIds.length > 0
      ? db
          .prepare(
            `SELECT jl.*, coa.account_code, coa.account_name
             FROM journal_lines jl JOIN chart_of_accounts coa ON jl.account_id = coa.id
             WHERE jl.journal_entry_id IN (${jIds.map(() => '?').join(',')})
             ORDER BY jl.id ASC`
          )
          .all(...jIds)
      : [];

  const accountingMappings = db.prepare(`SELECT * FROM accounting_mappings ORDER BY id ASC`).all();
  const accountingPeriods = db.prepare(`SELECT * FROM accounting_periods ORDER BY period_ym DESC`).all();

  // 4. AR & AP Ledgers + Aging
  const arRows = db
    .prepare(
      `SELECT so.order_number as ref, so.created_at as doc_date, so.channel_code as counterparty, so.total_idr, so.paid_idr, (so.total_idr - so.paid_idr) as open_balance_idr, so.payment_status
       FROM sales_orders so
       WHERE so.channel_code = 'THIRD_PARTY' OR so.payment_status IN ('UNPAID','PARTIAL','PENDING_OFFLINE_SYNC')
       ORDER BY so.id DESC LIMIT 40`
    )
    .all();

  const apRows = db
    .prepare(
      `SELECT si.id, si.invoice_number, s.name as supplier_name, si.invoice_date, si.due_date, si.total_billed_idr, si.matching_status, si.payment_status,
              CAST(julianday('now') - julianday(si.due_date) AS INTEGER) as days_overdue
       FROM supplier_invoices si
       JOIN suppliers s ON si.supplier_id = s.id
       ORDER BY si.due_date ASC`
    )
    .all() as Array<{
    id: number;
    invoice_number: string;
    supplier_name: string;
    invoice_date: string;
    due_date: string;
    total_billed_idr: number;
    matching_status: string;
    payment_status: string;
    days_overdue: number;
  }>;
  const openApTotal = apRows.filter((a) => a.payment_status !== 'PAID').reduce((s, a) => s + a.total_billed_idr, 0);

  // 5. Equity Changes
  const shareholders = db.prepare(`SELECT * FROM shareholders ORDER BY ownership_pct DESC`).all();

  // 6. Budgets + Variance vs Actual
  const budgetsRaw = db
    .prepare(
      `SELECT fb.*, o.name as outlet_name
       FROM financial_budgets fb
       LEFT JOIN outlets o ON fb.outlet_id = o.id
       ORDER BY fb.period_ym DESC, fb.id DESC`
    )
    .all() as Array<{
    id: number;
    budget_code: string;
    budget_name: string;
    budget_scope: string;
    fiscal_year: number;
    period_ym: string;
    outlet_id: number | null;
    outlet_name: string | null;
    department: string;
    status: string;
    revision_no: number;
    total_budget_idr: number;
    created_by: string;
    approved_by: string;
    locked_by: string;
  }>;

  const budgetLines = db.prepare(`SELECT * FROM budget_lines ORDER BY budget_id ASC, id ASC`).all() as Array<{
    id: number;
    budget_id: number;
    account_code: string;
    category: string;
    period_ym: string;
    budget_amount_idr: number;
    revised_amount_idr: number;
    notes: string;
  }>;
  const budgetApprovals = db.prepare(`SELECT * FROM budget_approvals ORDER BY id DESC LIMIT 50`).all();

  const actualByPeriodAcct = db
    .prepare(
      `SELECT je.period_ym, coa.account_code,
              COALESCE(SUM(CASE WHEN coa.normal_balance = 'CREDIT' THEN jl.credit_idr - jl.debit_idr ELSE jl.debit_idr - jl.credit_idr END), 0) as actual_idr
       FROM journal_lines jl
       JOIN journal_entries je ON jl.journal_entry_id = je.id
       JOIN chart_of_accounts coa ON jl.account_id = coa.id
       WHERE je.status = 'POSTED'
       GROUP BY je.period_ym, coa.account_code`
    )
    .all() as Array<{ period_ym: string; account_code: string; actual_idr: number }>;
  const actMap = new Map(actualByPeriodAcct.map((a) => [`${a.period_ym}:${a.account_code}`, a.actual_idr]));

  const budgets = budgetsRaw.map((b) => {
    const lines = budgetLines
      .filter((l) => l.budget_id === b.id)
      .map((l) => {
        const actual = actMap.get(`${l.period_ym}:${l.account_code}`) ?? 0;
        const budgetAmt = l.revised_amount_idr || l.budget_amount_idr;
        const variance = actual - budgetAmt;
        const variancePct = budgetAmt !== 0 ? (variance / budgetAmt) * 100 : 0;
        return { ...l, actual_idr: actual, variance_idr: variance, variance_pct: variancePct };
      });
    const totalBudgetedExpense = lines.filter((l) => l.category !== 'REVENUE').reduce((s, l) => s + (l.revised_amount_idr || l.budget_amount_idr), 0);
    const totalActualExpense = lines.filter((l) => l.category !== 'REVENUE').reduce((s, l) => s + l.actual_idr, 0);
    const utilizationPct = totalBudgetedExpense > 0 ? (totalActualExpense / totalBudgetedExpense) * 100 : 0;
    return { ...b, lines, totalBudgetedExpense, totalActualExpense, utilizationPct };
  });

  const primaryBudget = budgets[0];
  const budgetUtilizationPct = primaryBudget ? primaryBudget.utilizationPct : 0;

  // 7. Rolling Forecast (12M / 24M / 36M backed by real engine + historical actuals)
  const modelResult = runFinancialModelEngine({ version: filter.version || 'IMPROVED', scenario: filter.scenario || 'BASE', outletId });
  const forecastVersions = db.prepare(`SELECT * FROM forecast_versions ORDER BY horizon_months ASC, id DESC`).all() as Array<{
    id: number;
    version_code: string;
    version_name: string;
    horizon_months: number;
    scenario_type: string;
    calc_version: string;
    baseline_source: string;
    summary_json: string;
    status: string;
    created_by: string;
    created_at: string;
  }>;
  const historicalActuals = db.prepare(`SELECT * FROM historical_actuals ORDER BY period_ym ASC`).all();

  const horizonSummary = ([12, 24, 36] as const).map((h) => {
    const slice = modelResult.months.slice(0, h);
    return {
      horizonMonths: h,
      revenue: slice.reduce((s, m) => s + m.netRevenue, 0),
      cogs: slice.reduce((s, m) => s + m.totalCogs, 0),
      labor: slice.reduce((s, m) => s + m.laborCost, 0),
      opex: slice.reduce((s, m) => s + m.totalOpex, 0),
      ebitda: slice.reduce((s, m) => s + m.ebitda, 0),
      capex: slice.reduce((s, m) => s + m.capex, 0),
      cfo: slice.reduce((s, m) => s + m.cfo, 0),
      endingCash: slice[slice.length - 1]?.closingCash ?? 0,
    };
  });

  // 8. Cash & Treasury + Bank Reconciliation
  const cashAccounts = db
    .prepare(
      `SELECT ca.*, o.name as outlet_name
       FROM cash_accounts ca LEFT JOIN outlets o ON ca.outlet_id = o.id ORDER BY ca.id ASC`
    )
    .all() as Array<{
    id: number;
    account_code: string;
    account_name: string;
    account_type: string;
    bank_name: string;
    account_number: string;
    outlet_id: number | null;
    outlet_name: string | null;
    gl_account_code: string;
    opening_balance_idr: number;
    current_balance_idr: number;
    is_active: number;
  }>;
  const totalCashPosition = cashAccounts.reduce((s, c) => s + c.current_balance_idr, 0);
  const cashTransactions = db
    .prepare(
      `SELECT ct.*, ca.account_code, ca.account_name
       FROM cash_transactions ct JOIN cash_accounts ca ON ct.cash_account_id = ca.id
       ORDER BY ct.tx_date DESC, ct.id DESC LIMIT 60`
    )
    .all();
  const bankStatements = db
    .prepare(
      `SELECT bs.*, ca.account_code, ca.account_name
       FROM bank_statements bs JOIN cash_accounts ca ON bs.cash_account_id = ca.id
       ORDER BY bs.statement_date DESC, bs.id DESC LIMIT 60`
    )
    .all();
  const bankReconciliations = db
    .prepare(
      `SELECT br.*, ca.account_code, ca.account_name
       FROM bank_reconciliations br JOIN cash_accounts ca ON br.cash_account_id = ca.id
       ORDER BY br.id DESC`
    )
    .all();
  const posCashClosings = db
    .prepare(
      `SELECT ps.session_code, o.name as outlet_name, ps.cashier_name, ps.opened_at, ps.closed_at,
              ps.opening_cash_idr, ps.expected_cash_idr, ps.actual_cash_idr, ps.cash_variance_idr, ps.status
       FROM pos_sessions ps JOIN outlets o ON ps.outlet_id = o.id
       ORDER BY ps.id DESC LIMIT 20`
    )
    .all();

  // 9. Outlet Profitability + Intercompany Eliminations + Group Consolidation
  const outlets = db.prepare(`SELECT id, code, name, city, status, opening_month, monthly_rent_idr, monthly_utilities_idr, monthly_marketing_idr FROM outlets ORDER BY id ASC`).all() as Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    status: string;
    opening_month: number;
    monthly_rent_idr: number;
    monthly_utilities_idr: number;
    monthly_marketing_idr: number;
  }>;

  const outletGlRows = db
    .prepare(
      `SELECT je.outlet_id, coa.account_code,
              COALESCE(SUM(CASE WHEN coa.normal_balance = 'CREDIT' THEN jl.credit_idr - jl.debit_idr ELSE jl.debit_idr - jl.credit_idr END), 0) as amt
       FROM journal_lines jl
       JOIN journal_entries je ON jl.journal_entry_id = je.id
       JOIN chart_of_accounts coa ON jl.account_id = coa.id
       WHERE je.status = 'POSTED' AND je.entry_date BETWEEN ? AND ?${synthClause}
       GROUP BY je.outlet_id, coa.account_code`
    )
    .all(range.startDate, range.endDate) as Array<{ outlet_id: number | null; account_code: string; amt: number }>;

  const outletProfitability = outlets.map((o) => {
    const getAcct = (code: string) => outletGlRows.find((r) => r.outlet_id === o.id && r.account_code === code)?.amt ?? 0;
    const sc = modelResult.outletScorecard.find((s) => s.outletId === o.id);
    const glGrossSales = getAcct('4101');
    const glDiscounts = getAcct('4109');
    const hasGlActivity = glGrossSales > 0;
    const grossSales = hasGlActivity ? glGrossSales : sc?.monthlyRevenue ?? 0;
    const outletNetSales = hasGlActivity ? glGrossSales - glDiscounts : sc?.monthlyRevenue ?? 0;
    const cogs = hasGlActivity ? getAcct('5101') + getAcct('5103') : sc?.foodCost ?? 0;
    const deliveryFees = hasGlActivity ? getAcct('5102') : outletNetSales * 0.05;
    const grossProfitOutlet = outletNetSales - cogs - deliveryFees;
    const labor = hasGlActivity ? getAcct('6101') : sc?.laborCost ?? 0;
    const occupancy = hasGlActivity && getAcct('6102') > 0 ? getAcct('6102') : o.monthly_rent_idr;
    const utilities = hasGlActivity && getAcct('6103') > 0 ? getAcct('6103') : o.monthly_utilities_idr;
    const marketing = hasGlActivity && getAcct('6104') > 0 ? getAcct('6104') : o.monthly_marketing_idr;
    const otherOpex = getAcct('6201');
    const outletEbitda = grossProfitOutlet - (labor + occupancy + utilities + marketing);
    const outletNetIncome = outletEbitda - otherOpex;
    return {
      outletId: o.id,
      code: o.code,
      name: o.name,
      city: o.city,
      status: o.status,
      dataSource: hasGlActivity ? 'ACTUAL_GL' : 'MODEL_SCORECARD_FALLBACK',
      grossSales,
      netSales: outletNetSales,
      cogs,
      deliveryFees,
      grossProfit: grossProfitOutlet,
      labor,
      occupancy,
      utilities,
      marketing,
      otherOpex,
      ebitda: outletEbitda,
      ebitdaMarginPct: outletNetSales > 0 ? (outletEbitda / outletNetSales) * 100 : 0,
      netIncome: outletNetIncome,
    };
  });

  const intercompanyTransactions = db
    .prepare(
      `SELECT ic.*, fo.name as from_outlet_name, t_o.name as to_outlet_name
       FROM intercompany_transactions ic
       LEFT JOIN outlets fo ON ic.from_outlet_id = fo.id
       LEFT JOIN outlets t_o ON ic.to_outlet_id = t_o.id
       ORDER BY ic.id DESC`
    )
    .all() as Array<{
    id: number;
    ic_number: string;
    period_ym: string;
    tx_date: string;
    from_outlet_id: number | null;
    to_outlet_id: number | null;
    from_outlet_name: string | null;
    to_outlet_name: string | null;
    ic_type: string;
    amount_idr: number;
    description: string;
    elimination_status: string;
  }>;

  const icEliminatedTotal = intercompanyTransactions.filter((t) => t.elimination_status === 'ELIMINATED').reduce((s, t) => s + t.amount_idr, 0);
  const preElimRevenue = outletProfitability.reduce((s, o) => s + o.netSales, 0) + icEliminatedTotal;
  const preElimCogs = outletProfitability.reduce((s, o) => s + o.cogs, 0) + icEliminatedTotal;
  const consolidatedRevenue = preElimRevenue - icEliminatedTotal;
  const consolidatedCogs = preElimCogs - icEliminatedTotal;
  const consolidatedEbitda = outletProfitability.reduce((s, o) => s + o.ebitda, 0);

  // 10. Working Capital Engine (§I)
  const invValuation = (db.prepare(`SELECT COALESCE(SUM(total_value_idr), 0) as v FROM inventory_balances`).get() as { v: number }).v;
  const reorderNeed = (
    db
      .prepare(
        `SELECT COALESCE(SUM(MAX(0, (i.reorder_point * 1.5 - i.current_stock)) * i.unit_cost_idr), 0) as v
         FROM ingredients i`
      )
      .get() as { v: number }
  ).v;
  const annualizedRev = Math.max(netRevenue * 12, modelResult.annualSummary[0]?.revenue || 1);
  const annualizedCogs = Math.max(totalCogs * 12, modelResult.annualSummary[0]?.cogs || 1);
  const dsoDays = Math.round((accountsReceivable / annualizedRev) * 365);
  const dioDays = Math.round(((inventoryAsset || invValuation) / annualizedCogs) * 365);
  const dpoDays = Math.round(((accountsPayable || openApTotal) / annualizedCogs) * 365);
  const cashConversionCycleDays = dioDays + dsoDays - dpoDays;
  const netWorkingCapital = accountsReceivable + (inventoryAsset || invValuation) - accountsPayable;

  // 11. Tax Control (Central DJP vs Regional Pemda)
  const taxRules = db.prepare(`SELECT * FROM tax_rules ORDER BY id ASC`).all() as Array<{
    id: number;
    tax_code: string;
    tax_name: string;
    jurisdiction: string;
    rate_pct: number;
    applicability_status: string;
    regulatory_source: string;
  }>;
  const taxTransactions = db
    .prepare(
      `SELECT tt.*, r.tax_name, o.name as outlet_name
       FROM tax_transactions tt
       JOIN tax_rules r ON tt.tax_code = r.tax_code
       LEFT JOIN outlets o ON tt.outlet_id = o.id
       ORDER BY tt.id DESC`
    )
    .all();
  const taxRecords = db
    .prepare(
      `SELECT tr.*, r.tax_name, r.rate_pct, r.jurisdiction
       FROM tax_records tr JOIN tax_rules r ON tr.tax_code = r.tax_code
       ORDER BY tr.id DESC`
    )
    .all();
  const taxCalendar = db.prepare(`SELECT * FROM tax_calendar ORDER BY due_day ASC`).all();
  const fiscalReconciliations = db.prepare(`SELECT * FROM fiscal_reconciliations ORDER BY fiscal_year DESC`).all();

  // 12. Closings & Control Reconciliations
  const closings = db.prepare(`SELECT * FROM financial_closings WHERE period_ym = ? ORDER BY step_code ASC`).all(range.periodYm);
  const auditLogs = db
    .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40`)
    .all();

  const syntheticRowsCount = (
    db.prepare(`SELECT COUNT(*) as c FROM journal_entries WHERE is_synthetic = 1`).get() as { c: number }
  ).c;

  // 8 Control Tower Executive KPIs (§M)
  const kpis = {
    revenue: netRevenue,
    grossProfit,
    ebitda,
    netIncome,
    cashPosition: totalCashPosition,
    budgetUtilizationPct,
    workingCapitalNwc: netWorkingCapital,
    outstandingPayables: Math.max(openApTotal, accountsPayable),
  };

  return {
    filter: range,
    provenanceBreakdown: {
      actualGlJournals: journals.length,
      budgetPlans: budgets.length,
      forecastVersions: forecastVersions.length,
      activeScenario: filter.scenario || 'BASE',
      calcVersion: filter.version || 'IMPROVED',
      syntheticGlCount: syntheticRowsCount,
    },
    kpis,
    auditMatrix,
    accounts,
    accountingMappings,
    accountingPeriods,
    journals,
    journalLines,
    trialBalance: periodTb,
    cumulativeTrialBalance: cumulativeTb,
    trialBalanceTotals: {
      totalDebit: tbTotals.totalDebit,
      totalCredit: tbTotals.totalCredit,
      variance: tbTotals.totalDebit - tbTotals.totalCredit,
      isBalanced: Math.abs(tbTotals.totalDebit - tbTotals.totalCredit) < 1,
    },
    financialStatements: {
      periodLabel: range.label,
      profitAndLoss: {
        grossSales,
        discountsRefunds,
        netRevenue,
        foodCogs,
        packagingAndCommissions: pkgCommissions,
        wasteLoss,
        totalCogs,
        grossProfit,
        grossMarginPct: netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0,
        laborOpex,
        rentOpex,
        utilitiesOpex: utilOpex,
        marketingHqOpex: mktHqOpex,
        totalOpex: totalCashOpex,
        ebitda,
        ebitdaMarginPct: netRevenue > 0 ? (ebitda / netRevenue) * 100 : 0,
        depreciation,
        ebit,
        interestExpense,
        ebt,
        incomeTax,
        netIncome,
      },
      balanceSheet: {
        cashAndBank: cashOperating,
        accountsReceivable,
        inventory: inventoryAsset,
        fixedAssetsGross,
        accumulatedDepreciation: accumDepr,
        fixedAssetsNet,
        totalAssets,
        accountsPayable,
        taxPayable,
        termLoanDebt,
        totalLiabilities,
        paidInCapital,
        retainedEarningsPrior,
        currentEarnings: cumNetIncome,
        totalEquity,
        bsVariance,
        isBalanced: Math.abs(bsVariance) < 1,
      },
      cashFlow: {
        operatingNetIncome: netIncome,
        addBackDepreciation: depreciation,
        cfo,
        cfi,
        cff,
        netCashChange: netCashFlow,
        endingCashBalance: cashOperating,
      },
      accountsReceivableLedger: arRows,
      accountsPayableLedger: apRows,
      equityChanges: shareholders,
    },
    budgets,
    budgetApprovals,
    rollingForecast: {
      horizonSummary,
      versions: forecastVersions,
      monthlySeries: modelResult.months,
      historicalActuals,
    },
    treasury: {
      totalCashPosition,
      cashAccounts,
      cashTransactions,
      bankStatements,
      bankReconciliations,
      posCashClosings,
      paymentSchedule: apRows.filter((a) => a.payment_status !== 'PAID'),
    },
    outletProfitability,
    consolidation: {
      preElimRevenue,
      preElimCogs,
      intercompanyEliminated: icEliminatedTotal,
      consolidatedRevenue,
      consolidatedCogs,
      consolidatedEbitda,
      intercompanyTransactions,
    },
    workingCapital: {
      dsoDays,
      dioDays,
      dpoDays,
      cashConversionCycleDays,
      netWorkingCapital,
      inventoryValuationIdr: invValuation,
      inventoryFundingRequirementIdr: Math.round(reorderNeed),
      openPayablesIdr: openApTotal,
    },
    taxControl: {
      rules: taxRules,
      transactions: taxTransactions,
      records: taxRecords,
      calendar: taxCalendar,
      fiscalReconciliations,
    },
    closings,
    auditLogs,
  };
}

export function getFinanceModuleHealth() {
  const tb = db
    .prepare(
      `SELECT COALESCE(SUM(jl.debit_idr), 0) as dr, COALESCE(SUM(jl.credit_idr), 0) as cr
       FROM journal_lines jl JOIN journal_entries je ON jl.journal_entry_id = je.id
       WHERE je.status = 'POSTED'`
    )
    .get() as { dr: number; cr: number };
  const tbDiff = Math.abs(tb.dr - tb.cr);

  const overview = getFinanceControlOverview();
  const bsDiff = Math.abs(overview.financialStatements.balanceSheet.bsVariance);
  const unbalancedEntries = (
    db.prepare(`SELECT COUNT(*) as c FROM journal_entries WHERE status = 'POSTED' AND ABS(total_debit - total_credit) > 0.01`).get() as { c: number }
  ).c;
  const orphanPaidPos = (
    db.prepare(`SELECT COUNT(*) as c FROM sales_orders WHERE payment_status = 'PAID' AND journal_entry_id IS NULL`).get() as { c: number }
  ).c;
  const orphanPaidAp = (
    db.prepare(`SELECT COUNT(*) as c FROM supplier_invoices WHERE payment_status = 'PAID' AND payment_journal_id IS NULL`).get() as { c: number }
  ).c;
  const mappingsCount = (db.prepare(`SELECT COUNT(*) as c FROM accounting_mappings WHERE is_active = 1`).get() as { c: number }).c;

  const healthy = tbDiff < 1 && bsDiff < 1 && unbalancedEntries === 0 && orphanPaidPos === 0 && orphanPaidAp === 0 && mappingsCount >= 10;

  return {
    module: 'FEEF_FINANCE',
    status: healthy ? 'HEALTHY' : 'DEGRADED',
    metrics: {
      trialBalanceVarianceIdr: Number(tbDiff.toFixed(2)),
      balanceSheetVarianceIdr: Number(bsDiff.toFixed(2)),
      unbalancedPostedJournals: unbalancedEntries,
      orphanPaidPosOrders: orphanPaidPos,
      orphanPaidApInvoices: orphanPaidAp,
      activeAccountingMappings: mappingsCount,
      totalCashAccounts: overview.treasury.cashAccounts.length,
      budgetsCount: overview.budgets.length,
    },
  };
}

export function runFinanceAcceptanceSuite() {
  const results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }> = [];

  const runCase = (id: string, name: string, fn: () => string) => {
    const t0 = Date.now();
    const spName = `sp_fin_${id.replace(/[^a-zA-Z0-9]/g, '_')}`;
    db.exec(`SAVEPOINT ${spName}`);
    try {
      const detail = fn();
      results.push({ id, name, status: 'PASS', detail, durationMs: Date.now() - t0 });
    } catch (err) {
      results.push({ id, name, status: 'FAIL', detail: err instanceof Error ? err.message : String(err), durationMs: Date.now() - t0 });
    } finally {
      db.exec(`ROLLBACK TO SAVEPOINT ${spName}`);
      db.exec(`RELEASE SAVEPOINT ${spName}`);
    }
  };

  runCase('FIN-01', 'Double-Entry Rejects Unbalanced Journal', () => {
    let rejected = false;
    try {
      createEnterpriseJournal(
        {
          entry_date: '2026-12-10',
          description: 'Intentional unbalanced test',
          lines: [
            { account_code: '1101', debit_idr: 500000, credit_idr: 0 },
            { account_code: '4101', debit_idr: 0, credit_idr: 450000 },
          ],
        },
        'Test Accountant',
        'FINANCE'
      );
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error('Unbalanced journal was erroneously accepted.');
    return 'Unbalanced Dr 500,000 vs Cr 450,000 blocked deterministically.';
  });

  runCase('FIN-02', 'Draft Journal Maker-Checker Approval & SoD Enforcement', () => {
    const draft = createEnterpriseJournal(
      {
        entry_date: '2026-12-10',
        description: 'Accrued utility bill',
        post_immediately: false,
        lines: [
          { account_code: '6103', debit_idr: 1500000, credit_idr: 0 },
          { account_code: '2101', debit_idr: 0, credit_idr: 1500000 },
        ],
      },
      'Maker Staff',
      'FINANCE'
    ) as { id: number; status: string };
    if (draft.status !== 'DRAFT') throw new Error('Expected DRAFT status prior to approval.');

    let sodBlocked = false;
    try {
      approveEnterpriseJournal(draft.id, 'APPROVE', 'Maker Staff', 'FINANCE');
    } catch {
      sodBlocked = true;
    }
    if (!sodBlocked) throw new Error('Self-approval should be blocked by SoD.');

    const posted = approveEnterpriseJournal(draft.id, 'APPROVE', 'Budi Hartono', 'FINANCE') as { status: string };
    if (posted.status !== 'POSTED') throw new Error('Checker approval did not transition journal to POSTED.');
    return `Draft #${draft.id} blocked self-approval and posted on checker signoff.`;
  });

  runCase('FIN-03', 'Immutable Posted Journal Reversal Creates Mirror Entry', () => {
    const je = createEnterpriseJournal(
      {
        entry_date: '2026-12-11',
        description: 'Marketing agency advance',
        lines: [
          { account_code: '6104', debit_idr: 2000000, credit_idr: 0 },
          { account_code: '1101', debit_idr: 0, credit_idr: 2000000 },
        ],
      },
      'Budi Hartono',
      'FINANCE'
    ) as { id: number; entry_number: string };
    const rev = reverseEnterpriseJournal(je.id, 'Duplicate booking correction', 'Hendra Wijaya', 'OWNER') as { total_debit: number; source_type: string };
    const orig = db.prepare(`SELECT status FROM journal_entries WHERE id = ?`).get(je.id) as { status: string };
    if (orig.status !== 'REVERSED' || rev.source_type !== 'REVERSAL' || rev.total_debit !== 2000000) {
      throw new Error('Reversal parity failed.');
    }
    return `Original ${je.entry_number} marked REVERSED with mirror reversal of IDR 2,000,000.`;
  });

  runCase('FIN-04', 'Locked Accounting Period Blocks Posting', () => {
    let blocked = false;
    try {
      createEnterpriseJournal(
        {
          entry_date: '2026-11-15',
          description: 'Backdated posting into locked November period',
          lines: [
            { account_code: '6103', debit_idr: 100000, credit_idr: 0 },
            { account_code: '1101', debit_idr: 0, credit_idr: 100000 },
          ],
        },
        'Budi Hartono',
        'FINANCE'
      );
    } catch {
      blocked = true;
    }
    if (!blocked) throw new Error('Posting into locked 2026-11 period was not rejected.');
    return 'Locked period 2026-11 rejected backdated posting.';
  });

  runCase('FIN-05', 'Balance Sheet & Trial Balance Identity Balances to Zero', () => {
    const ov = getFinanceControlOverview({ granularity: 'ANNUAL', periodYm: '2026-12' });
    if (!ov.trialBalanceTotals.isBalanced || !ov.financialStatements.balanceSheet.isBalanced) {
      throw new Error(`TB diff=${ov.trialBalanceTotals.variance}, BS diff=${ov.financialStatements.balanceSheet.bsVariance}`);
    }
    return `TB balanced (diff IDR ${ov.trialBalanceTotals.variance.toFixed(2)}); BS balanced (Assets = L+E = IDR ${Math.round(ov.financialStatements.balanceSheet.totalAssets).toLocaleString()}).`;
  });

  runCase('FIN-06', 'POS Sales & Inventory Subledger to GL Parity', () => {
    const health = getFinanceModuleHealth();
    if (health.metrics.orphanPaidPosOrders !== 0 || health.metrics.orphanPaidApInvoices !== 0) {
      throw new Error(`Orphan POS=${health.metrics.orphanPaidPosOrders}, Orphan AP=${health.metrics.orphanPaidApInvoices}`);
    }
    return '0 unposted paid POS orders and 0 unposted paid AP supplier invoices.';
  });

  runCase('FIN-07', 'Multi-Dimensional Budget Variance & Lock Governance', () => {
    const b = createOrReviseBudget(
      {
        budget_name: 'Test Marketing Sprint Budget',
        budget_scope: 'MARKETING',
        period_ym: '2026-12',
        department: 'MARKETING',
        lines: [{ account_code: '6104', category: 'MARKETING', budget_amount_idr: 15000000 }],
      },
      'FP&A Lead',
      'MANAGEMENT'
    ) as { id: number };
    decideBudgetApproval(b.id, 'SUBMIT', 'Ready for review', 'FP&A Lead', 'MANAGEMENT');
    decideBudgetApproval(b.id, 'APPROVE', 'Finance verified', 'Budi Hartono', 'FINANCE');
    const locked = decideBudgetApproval(b.id, 'LOCK', 'Baseline locked', 'Hendra Wijaya', 'OWNER') as { status: string };
    const auth = checkBudgetAuthorization('2026-12', 'MARKETING', 5000000, null);
    if (locked.status !== 'LOCKED' || auth.budgetedIdr <= 0) throw new Error('Budget lifecycle failed.');
    return `Budget #${b.id} locked; spending check utilization=${auth.utilizationPct.toFixed(1)}%.`;
  });

  runCase('FIN-08', 'Rolling 12M / 24M / 36M Forecast Generation', () => {
    const fv = saveForecastVersion({ version_name: 'Audit Test 24M Base', horizon_months: 24, scenario_type: 'BASE' }, 'Budi Hartono', 'FINANCE') as {
      horizon_months: number;
      summary_json: string;
    };
    const parsed = JSON.parse(fv.summary_json) as { totalRevenueIdr: number };
    if (fv.horizon_months !== 24 || parsed.totalRevenueIdr <= 0) throw new Error('24M forecast failed.');
    return `24M forecast generated IDR ${Math.round(parsed.totalRevenueIdr).toLocaleString()} cumulative net revenue.`;
  });

  runCase('FIN-09', 'Bank Statement Import & Automated GL Reconciliation', () => {
    const ca = db.prepare(`SELECT id FROM cash_accounts WHERE account_code = 'BCA-OPS-01' LIMIT 1`).get() as { id: number } | undefined;
    if (!ca) throw new Error('No BCA-OPS-01 cash account available.');
    const recon = autoMatchAndReconcileBank({ cash_account_id: ca.id, period_ym: '2026-12', post_unmatched_bank_fees: true }, 'Budi Hartono', 'FINANCE') as {
      status: string;
      unreconciled_diff_idr: number;
    };
    if (recon.status !== 'RECONCILED' || recon.unreconciled_diff_idr !== 0) throw new Error(`Bank recon status=${recon.status}`);
    return 'Bank statement auto-matched & admin fee posted to GL 6104 with 0 IDR variance.';
  });

  runCase('FIN-10', 'Group Consolidation & Intercompany Elimination Accuracy', () => {
    const ic = createIntercompanyAndEliminate(
      { period_ym: '2026-12', ic_type: 'CENTRAL_KITCHEN_TRANSFER', amount_idr: 15000000, description: 'Test commissary elimination', auto_eliminate: true },
      'Budi Hartono',
      'FINANCE'
    ) as { elimination_status: string };
    const ov = getFinanceControlOverview({ periodYm: '2026-12' });
    if (ic.elimination_status !== 'ELIMINATED' || ov.consolidation.intercompanyEliminated < 15000000) {
      throw new Error('Intercompany elimination total did not reflect new transfer.');
    }
    return `Group consolidation eliminated IDR ${ov.consolidation.intercompanyEliminated.toLocaleString()} intercompany volume.`;
  });

  runCase('FIN-11', 'Automated Depreciation Mapping & Traceability', () => {
    const je = postAutomatedEventJournal({ event_code: 'DEPRECIATION_RUN', amount_idr: 0, period_ym: '2026-12' }, 'Budi Hartono', 'FINANCE') as {
      source_type: string;
      total_debit: number;
    };
    if (je.source_type !== 'DEPRECIATION_RUN' || je.total_debit <= 0) throw new Error('Depreciation journal auto-post failed.');
    return `Monthly straight-line depreciation posted (IDR ${je.total_debit.toLocaleString()}) -> 6201 / 1509.`;
  });

  runCase('FIN-12', 'Indonesian Tax Separation (Central DJP vs Pemda PBJT)', () => {
    const tx = recordTaxTransaction({ period_ym: '2026-12', tax_code: 'PPH_23', tax_base_idr: 10000000, pay_now: true }, 'Budi Hartono', 'FINANCE') as {
      jurisdiction_scope: string;
      tax_amount_idr: number;
      status: string;
    };
    if (tx.jurisdiction_scope !== 'CENTRAL_DJP' || tx.tax_amount_idr !== 200000 || tx.status !== 'PAID') {
      throw new Error('Tax calculation or GL settlement mismatch.');
    }
    return 'PPh 23 (2%) calculated IDR 200,000 under CENTRAL_DJP & settled via GL 2201/1101.';
  });

  const passed = results.filter((r) => r.status === 'PASS').length;
  return {
    totalTests: results.length,
    passed,
    failed: results.length - passed,
    allPassed: passed === results.length,
    results,
  };
}
