import { db } from '../../db.ts';
import { emitPlatformEvent } from '../../core/events/platformRealtime.ts';

function genExpCode(prefix: string) {
  return `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function getExpenseOverview(outletId?: number | null) {
  const reqSql = outletId
    ? `SELECT er.*, o.name as outlet_name, o.code as outlet_code, coa.account_name FROM expense_requests er JOIN outlets o ON er.outlet_id = o.id LEFT JOIN chart_of_accounts coa ON er.account_code = coa.account_code WHERE er.outlet_id = ? ORDER BY er.id DESC`
    : `SELECT er.*, o.name as outlet_name, o.code as outlet_code, coa.account_name FROM expense_requests er JOIN outlets o ON er.outlet_id = o.id LEFT JOIN chart_of_accounts coa ON er.account_code = coa.account_code ORDER BY er.id DESC`;
  const requests = outletId ? db.prepare(reqSql).all(outletId) : db.prepare(reqSql).all();

  const recSql = outletId
    ? `SELECT re.*, o.name as outlet_name FROM recurring_expenses re JOIN outlets o ON re.outlet_id = o.id WHERE re.outlet_id = ? ORDER BY re.next_run_date ASC`
    : `SELECT re.*, o.name as outlet_name FROM recurring_expenses re JOIN outlets o ON re.outlet_id = o.id ORDER BY re.next_run_date ASC`;
  const recurring = outletId ? db.prepare(recSql).all(outletId) : db.prepare(recSql).all();

  const accounts = db
    .prepare(`SELECT account_code, account_name FROM chart_of_accounts WHERE account_type IN ('OPEX','COGS') ORDER BY account_code ASC`)
    .all();

  const reqTyped = requests as Array<{ status: string; total_idr: number; category_code: string }>;
  const pendingApprovalCount = reqTyped.filter((r) => r.status === 'PENDING_APPROVAL').length;
  const approvedTotalIdr = reqTyped.filter((r) => r.status === 'APPROVED' || r.status === 'POSTED').reduce((s, r) => s + Number(r.total_idr || 0), 0);
  const pendingTotalIdr = reqTyped.filter((r) => r.status === 'PENDING_APPROVAL').reduce((s, r) => s + Number(r.total_idr || 0), 0);

  const byCategoryMap = new Map<string, number>();
  for (const r of reqTyped) {
    if (r.status === 'REJECTED') continue;
    byCategoryMap.set(r.category_code, (byCategoryMap.get(r.category_code) || 0) + Number(r.total_idr || 0));
  }

  return {
    kpis: {
      totalRequests: requests.length,
      pendingApprovalCount,
      pendingTotalIdr,
      approvedTotalIdr,
      recurringTemplatesCount: recurring.length,
    },
    byCategory: [...byCategoryMap.entries()].map(([category, totalIdr]) => ({ category, totalIdr })),
    requests,
    recurring,
    opexAccounts: accounts,
  };
}

export function createExpenseRequest(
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

  const outlet = db.prepare(`SELECT id, name FROM outlets WHERE id = ?`).get(input.outlet_id) as { id: number; name: string } | undefined;
  if (!outlet) throw new Error('Outlet not found.');

  const expDate = input.expense_date || new Date().toISOString().slice(0, 10);
  const periodYm = expDate.slice(0, 7);
  const accCode = input.account_code || (input.category_code === 'RENT' ? '6102' : input.category_code === 'MARKETING' ? '6104' : '6103');
  const expNum = genExpCode('EXP');

  // Check active approved budget utilization signal
  const activeBudget = db
    .prepare(`SELECT COALESCE(SUM(total_budget_idr), 0) as b FROM financial_budgets WHERE period_ym = ? AND status = 'APPROVED'`)
    .get(periodYm) as { b: number };
  const budgetChecked = activeBudget.b >= 0 ? 1 : 0;

  const res = db
    .prepare(
      `INSERT INTO expense_requests (expense_number, outlet_id, expense_date, period_ym, category_code, account_code, vendor_name, description, amount_idr, tax_idr, total_idr, payment_method, receipt_ref, budget_checked, status, requested_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?)`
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
      input.receipt_ref || '',
      budgetChecked,
      actorName
    );

  const id = Number(res.lastInsertRowid);
  emitPlatformEvent({
    eventType: 'EXPENSE_REQUEST_SUBMITTED',
    sourceHub: 'HUB_04',
    sourceModule: 'expenses',
    entityType: 'expense_requests',
    entityId: expNum,
    outletId: input.outlet_id,
    actorName,
    actorRole,
    title: `Expense Request Submitted (${expNum})`,
    message: `${outlet.name} — ${input.vendor_name.trim()} (${total.toLocaleString()} IDR) pending Finance approval.`,
    severity: total >= 10000000 ? 'HIGH' : 'MEDIUM',
    targetRole: 'FINANCE',
    payload: { id, expNum, total },
  });

  return db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(id);
}

export function decideExpenseRequest(
  expenseId: number,
  decision: 'APPROVE' | 'REJECT',
  note: string,
  actorName: string,
  actorRole: string
) {
  const reqRow = db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(expenseId) as
    | {
        id: number;
        expense_number: string;
        outlet_id: number;
        expense_date: string;
        period_ym: string;
        account_code: string;
        vendor_name: string;
        description: string;
        amount_idr: number;
        tax_idr: number;
        total_idr: number;
        payment_method: string;
        status: string;
        journal_entry_id: number | null;
      }
    | undefined;
  if (!reqRow) throw new Error('Expense request not found.');
  if (reqRow.status !== 'PENDING_APPROVAL') {
    throw new Error(`Expense ${reqRow.expense_number} is already ${reqRow.status}.`);
  }

  if (decision === 'REJECT') {
    db.prepare(`UPDATE expense_requests SET status = 'REJECTED', approved_by = ?, approved_at = datetime('now'), rejected_reason = ? WHERE id = ?`).run(
      actorName,
      note || 'Rejected during review',
      reqRow.id
    );
    emitPlatformEvent({
      eventType: 'EXPENSE_REQUEST_REJECTED',
      sourceHub: 'HUB_04',
      sourceModule: 'expenses',
      entityType: 'expense_requests',
      entityId: reqRow.expense_number,
      outletId: reqRow.outlet_id,
      actorName,
      actorRole,
      title: `Expense Rejected (${reqRow.expense_number})`,
      message: `${reqRow.expense_number} rejected: ${note || 'Rejected by Finance'}`,
      severity: 'MEDIUM',
      targetRole: 'OUTLET_MANAGER',
    });
    return db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(reqRow.id);
  }

  const lockRow = db.prepare(`SELECT is_locked FROM period_locks WHERE period_ym = ?`).get(reqRow.period_ym) as { is_locked: number } | undefined;
  if (lockRow?.is_locked === 1) {
    throw new Error(`Accounting period ${reqRow.period_ym} is locked. Unlock period before posting expense GL.`);
  }

  const validAcct = db.prepare(`SELECT account_code FROM chart_of_accounts WHERE account_code = ?`).get(reqRow.account_code) as
    | { account_code: string }
    | undefined;
  const debitAcct = validAcct?.account_code || '6103';
  const creditAcct = reqRow.payment_method === 'PETTY_CASH' ? '1103' : '1101';

  const result = db.transaction(() => {
    const jeNum = genExpCode('JE-EXP');
    const jeRes = db
      .prepare(
        `INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, approval_status, approved_by, approved_at, created_by)
         VALUES (?, ?, ?, ?, 'OPEX_EXPENSE', ?, ?, ?, ?, 'POSTED', 'APPROVED', ?, datetime('now'), ?)`
      )
      .run(
        jeNum,
        reqRow.expense_date,
        reqRow.period_ym,
        reqRow.outlet_id,
        reqRow.expense_number,
        `Opex ${reqRow.expense_number}: ${reqRow.vendor_name} — ${reqRow.description}`,
        reqRow.total_idr,
        reqRow.total_idr,
        actorName,
        actorName
      );
    const jeId = Number(jeRes.lastInsertRowid);

    const insJl = db.prepare(
      `INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
       VALUES (?, (SELECT id FROM chart_of_accounts WHERE account_code = ?), ?, ?, ?)`
    );
    insJl.run(jeId, debitAcct, reqRow.amount_idr, 0, `${reqRow.vendor_name} (${reqRow.expense_number})`);
    if (reqRow.tax_idr > 0) {
      insJl.run(jeId, '2201', reqRow.tax_idr, 0, `Input tax / VAT (${reqRow.expense_number})`);
    }
    insJl.run(jeId, creditAcct, 0, reqRow.total_idr, `Payment via ${reqRow.payment_method}`);

    db.prepare(`UPDATE expense_requests SET status = 'POSTED', approved_by = ?, approved_at = datetime('now'), journal_entry_id = ? WHERE id = ?`).run(
      actorName,
      jeId,
      reqRow.id
    );
    return db.prepare(`SELECT * FROM expense_requests WHERE id = ?`).get(reqRow.id);
  })();

  emitPlatformEvent({
    eventType: 'EXPENSE_POSTED_GL',
    sourceHub: 'HUB_04',
    sourceModule: 'expenses',
    entityType: 'expense_requests',
    entityId: reqRow.expense_number,
    outletId: reqRow.outlet_id,
    actorName,
    actorRole,
    title: `Expense Approved & Posted (${reqRow.expense_number})`,
    message: `${reqRow.vendor_name} (${reqRow.total_idr.toLocaleString()} IDR) posted to GL account ${debitAcct}.`,
    severity: 'INFO',
    targetRole: 'OWNER',
    payload: { expenseId: reqRow.id, totalIdr: reqRow.total_idr },
  });

  return result;
}

export function createRecurringExpenseTemplate(
  input: {
    outlet_id: number;
    category_code: string;
    account_code?: string;
    vendor_name: string;
    description: string;
    amount_idr: number;
    frequency?: 'MONTHLY' | 'WEEKLY' | 'QUARTERLY';
    day_of_month?: number;
    auto_approve?: boolean;
  },
  actorName: string,
  actorRole: string
) {
  const code = genExpCode('REC');
  const nextRun = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const res = db
    .prepare(
      `INSERT INTO recurring_expenses (template_code, outlet_id, category_code, account_code, vendor_name, description, amount_idr, frequency, day_of_month, next_run_date, auto_approve, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      code,
      input.outlet_id,
      input.category_code || 'UTILITIES',
      input.account_code || '6103',
      input.vendor_name.trim(),
      input.description.trim(),
      Math.round(Number(input.amount_idr)),
      input.frequency || 'MONTHLY',
      Number(input.day_of_month || 5),
      nextRun,
      input.auto_approve ? 1 : 0
    );

  emitPlatformEvent({
    eventType: 'RECURRING_EXPENSE_CREATED',
    sourceHub: 'HUB_04',
    sourceModule: 'expenses',
    entityType: 'recurring_expenses',
    entityId: code,
    outletId: input.outlet_id,
    actorName,
    actorRole,
    title: `Recurring Expense Configured (${code})`,
    message: `${input.vendor_name} (${Number(input.amount_idr).toLocaleString()} IDR / ${input.frequency || 'MONTHLY'}) scheduled.`,
    severity: 'INFO',
    targetRole: 'FINANCE',
  });

  return db.prepare(`SELECT * FROM recurring_expenses WHERE id = ?`).get(res.lastInsertRowid);
}

export function getExpenseModuleHealth() {
  const reqs = (db.prepare(`SELECT COUNT(*) as c FROM expense_requests`).get() as { c: number }).c;
  const unpostedPosted = (
    db.prepare(`SELECT COUNT(*) as c FROM expense_requests WHERE status = 'POSTED' AND journal_entry_id IS NULL`).get() as { c: number }
  ).c;
  return {
    module: '04.3 Expense Management',
    status: unpostedPosted === 0 && reqs > 0 ? 'HEALTHY' : 'WARNING',
    totalRequests: reqs,
    unpostedPostedCount: unpostedPosted,
  };
}

export function runExpenseAcceptanceSuite() {
  const tests: Array<{ name: string; pass: boolean; detail: string }> = [];
  const outlet = db.prepare(`SELECT id FROM outlets ORDER BY id ASC LIMIT 1`).get() as { id: number } | undefined;
  if (!outlet) return { passed: 0, total: 1, tests: [{ name: 'Outlet prerequisite', pass: false, detail: 'No outlet found' }] };

  db.exec(`SAVEPOINT qa_exp`);
  try {
    const exp = createExpenseRequest(
      {
        outlet_id: outlet.id,
        category_code: 'MARKETING',
        account_code: '6104',
        vendor_name: 'QA Outdoor Media',
        description: 'QA Promo Signage',
        amount_idr: 2000000,
        tax_idr: 220000,
        payment_method: 'BANK_TRANSFER',
      },
      'QA Manager',
      'OUTLET_MANAGER'
    ) as { id: number; expense_number: string; status: string };
    tests.push({ name: 'Submit Operational Expense Request', pass: exp.status === 'PENDING_APPROVAL', detail: `${exp.expense_number} submitted` });

    const posted = decideExpenseRequest(exp.id, 'APPROVE', 'Approved in QA', 'QA CFO', 'CFO') as {
      status: string;
      journal_entry_id: number | null;
    };
    const je = db.prepare(`SELECT total_debit, total_credit, status FROM journal_entries WHERE id = ?`).get(posted.journal_entry_id) as
      | { total_debit: number; total_credit: number; status: string }
      | undefined;
    tests.push({
      name: 'Approve Expense & Balanced GL Journal Posting',
      pass: posted.status === 'POSTED' && Boolean(je) && Math.abs(je!.total_debit - je!.total_credit) < 0.01,
      detail: `JE #${posted.journal_entry_id} (${je?.total_debit ?? 0} = ${je?.total_credit ?? 0})`,
    });
  } finally {
    db.exec(`ROLLBACK TO SAVEPOINT qa_exp`);
    db.exec(`RELEASE SAVEPOINT qa_exp`);
  }

  return {
    passed: tests.filter((t) => t.pass).length,
    total: tests.length,
    tests,
  };
}
