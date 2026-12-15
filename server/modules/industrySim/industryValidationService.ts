import * as XLSX from 'xlsx';
import { db } from '../../db.ts';
import { registerPostCompleteValidator } from './universalSimEngine.ts';

export type CoverageStatus =
  | 'NOT CONNECTED'
  | 'NOT GENERATED'
  | 'GENERATED'
  | 'PASS'
  | 'WARNING'
  | 'FAILED';

export interface ModuleCoverageRow {
  moduleCode: string;
  moduleName: string;
  hubGroup: string;
  tables: string[];
  syntheticRowCount: number;
  realRowCount: number;
  status: CoverageStatus;
  integrityDetail: string;
}

export interface UniversalValidationCheck {
  category: 'STRUCTURAL' | 'BUSINESS_LOGIC' | 'RECONCILIATION' | 'TEMPORAL' | 'STATISTICAL' | 'CROSS_MODULE';
  name: string;
  expected: string;
  actual: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  variancePct?: number;
}

export interface UniversalValidationReport {
  batchId: string;
  validatedAt: string;
  qualityScore: number;
  passedCount: number;
  failedCount: number;
  warnCount: number;
  totalChecks: number;
  reconciliationSummary: {
    posGrossIdr: number;
    posDiscountIdr: number;
    posNetRevenueIdr: number;
    glNetRevenueIdr: number;
    glCogsIdr: number;
    inventoryConsumptionIdr: number;
    glTotalDebitIdr: number;
    glTotalCreditIdr: number;
    poReceivedIdr: number;
    grnReceivedIdr: number;
    payrollEmployerCostIdr: number;
    glPayrollCostIdr: number;
    taxAccruedIdr: number;
    glTaxPayableIdr: number;
    allReconciled: boolean;
  };
  statistics: {
    txCount: number;
    completedCount: number;
    meanNetIdr: number;
    medianNetIdr: number;
    p25NetIdr: number;
    p75NetIdr: number;
    p95NetIdr: number;
    stdDevNetIdr: number;
    skewness: number;
    paretoTop20SharePct: number;
    weekdayTxPct: number;
    weekendTxPct: number;
    channelMix: Array<{ channel: string; count: number; sharePct: number; revenueIdr: number }>;
  };
  checks: UniversalValidationCheck[];
}

function tableExists(name: string): boolean {
  const row = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name = ?`).get(name) as { name: string } | undefined;
  return Boolean(row);
}

function tableHasBatchCols(name: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${name})`).all() as Array<{ name: string }>;
  return cols.some((c) => c.name === 'is_synthetic') && cols.some((c) => c.name === 'synthetic_batch_id');
}

function countRows(tbl: string, batchId?: string): { synthetic: number; real: number } {
  if (!tableExists(tbl)) return { synthetic: 0, real: 0 };
  if (tableHasBatchCols(tbl)) {
    const synSql = batchId
      ? `SELECT COUNT(*) as c FROM ${tbl} WHERE is_synthetic = 1 AND synthetic_batch_id = ?`
      : `SELECT COUNT(*) as c FROM ${tbl} WHERE is_synthetic = 1`;
    const syn = (batchId ? db.prepare(synSql).get(batchId) : db.prepare(synSql).get()) as { c: number };
    const real = db.prepare(`SELECT COUNT(*) as c FROM ${tbl} WHERE is_synthetic = 0`).get() as { c: number };
    return { synthetic: syn.c, real: real.c };
  }
  const tot = db.prepare(`SELECT COUNT(*) as c FROM ${tbl}`).get() as { c: number };
  return { synthetic: 0, real: tot.c };
}

export function getLiveModuleCoverageMatrix(batchId?: string): {
  batchId: string | null;
  generatedAt: string;
  connectedDomains: number;
  passedDomains: number;
  totalDomains: number;
  modules: ModuleCoverageRow[];
} {
  let effectiveBatchId = batchId || null;
  if (!effectiveBatchId) {
    const latest = db
      .prepare(`SELECT batch_id FROM synthetic_provenance_registry ORDER BY id DESC LIMIT 1`)
      .get() as { batch_id: string } | undefined;
    effectiveBatchId = latest?.batch_id || null;
  }

  const specs: Array<{ moduleCode: string; moduleName: string; hubGroup: string; tables: string[] }> = [
    { moduleCode: 'MOD-00', moduleName: 'Business Concept & Template Profile', hubGroup: 'Assumption Hub', tables: ['synthetic_industry_templates', 'organizations'] },
    { moduleCode: 'MOD-01', moduleName: 'Strategy, KPI & Risk Registry', hubGroup: 'Assumption Hub', tables: ['kpi_framework', 'risk_register'] },
    { moduleCode: 'MOD-02', moduleName: 'Sales Channels & Promotions', hubGroup: 'Commercial', tables: ['sales_channels', 'promotions'] },
    { moduleCode: 'MOD-03', moduleName: 'Market Feasibility & Expansion Sites', hubGroup: 'Assumption Hub', tables: ['market_feasibility', 'location_candidates', 'expansion_proposed_outlets'] },
    { moduleCode: 'MOD-04', moduleName: 'Assumptions & Commercial Parameters', hubGroup: 'Assumption Hub', tables: ['business_assumptions', 'benchmarks'] },
    { moduleCode: 'MOD-05', moduleName: 'Products, Recipe & BOM Costing', hubGroup: 'Supply & Cost', tables: ['products', 'recipes', 'recipe_versions'] },
    { moduleCode: 'MOD-06', moduleName: 'Multi-Outlet Network & Kitchen Stations', hubGroup: 'Operations', tables: ['outlets', 'warehouses', 'kitchen_stations'] },
    { moduleCode: 'MOD-07', moduleName: 'POS Transactions & Sales Orders', hubGroup: 'POS & KDS', tables: ['pos_transactions', 'sales_orders', 'daily_checklists'] },
    { moduleCode: 'MOD-08', moduleName: 'Kitchen Display System (KDS)', hubGroup: 'POS & KDS', tables: ['kitchen_order_tickets'] },
    { moduleCode: 'MOD-09', moduleName: 'Inventory Stock Movements & Waste', hubGroup: 'Supply & Cost', tables: ['ingredients', 'stock_movements', 'waste_records'] },
    { moduleCode: 'MOD-10', moduleName: 'Procurement (PO & GRN Receiving)', hubGroup: 'Supply & Cost', tables: ['suppliers', 'purchase_orders', 'goods_receipts'] },
    { moduleCode: 'MOD-11', moduleName: 'Workforce Shifts, Attendance & Payroll', hubGroup: 'Workforce HR', tables: ['employees', 'shift_assignments', 'attendance_records', 'payroll_periods', 'payroll_records'] },
    { moduleCode: 'MOD-12', moduleName: 'General Ledger & Double-Entry Accounting', hubGroup: 'Finance & Tax', tables: ['journal_entries', 'budget_targets'] },
    { moduleCode: 'MOD-13', moduleName: 'CAPEX, Fixed Assets, Loans & Treasury', hubGroup: 'Finance & Tax', tables: ['fixed_assets', 'loans', 'shareholders', 'cash_transactions'] },
    { moduleCode: 'MOD-14', moduleName: 'Tax Compliance, CRM Loyalty & BI Forecast', hubGroup: 'Tax, CRM & BI', tables: ['tax_records', 'tax_transactions', 'customers', 'loyalty_transactions', 'analytics_metrics', 'forecast_runs'] },
  ];

  // Fetch validation status if batch exists
  let reconAllPass: boolean | null = null;
  if (effectiveBatchId) {
    const prov = db.prepare(`SELECT reconciliation_json FROM synthetic_provenance_registry WHERE batch_id = ?`).get(effectiveBatchId) as
      | { reconciliation_json: string }
      | undefined;
    if (prov?.reconciliation_json) {
      try {
        const parsed = JSON.parse(prov.reconciliation_json);
        if (typeof parsed.allReconciled === 'boolean') reconAllPass = parsed.allReconciled;
      } catch {
        // ignore
      }
    }
  }

  const modules: ModuleCoverageRow[] = specs.map((sp) => {
    const missingTables = sp.tables.filter((t) => !tableExists(t));
    if (missingTables.length > 0) {
      return {
        ...sp,
        syntheticRowCount: 0,
        realRowCount: 0,
        status: 'NOT CONNECTED',
        integrityDetail: `Missing schema tables: ${missingTables.join(', ')}`,
      };
    }

    let synSum = 0;
    let realSum = 0;
    const perTbl: string[] = [];
    for (const t of sp.tables) {
      const c = countRows(t, effectiveBatchId || undefined);
      synSum += c.synthetic;
      realSum += c.real;
      perTbl.push(`${t}:${c.synthetic}`);
    }

    let status: CoverageStatus = 'NOT GENERATED';
    let integrityDetail = `No synthetic records generated yet (real rows: ${realSum.toLocaleString()})`;

    if (sp.moduleCode === 'MOD-00') {
      const tplCnt = (db.prepare(`SELECT COUNT(*) as c FROM synthetic_industry_templates`).get() as { c: number }).c;
      synSum = tplCnt;
      status = tplCnt >= 7 ? 'PASS' : 'WARNING';
      integrityDetail = `${tplCnt} validated industry templates registered`;
    } else if (synSum > 0) {
      if (sp.moduleCode === 'MOD-07' || sp.moduleCode === 'MOD-12' || sp.moduleCode === 'MOD-14') {
        status = reconAllPass === true ? 'PASS' : reconAllPass === false ? 'FAILED' : 'GENERATED';
      } else {
        status = 'PASS';
      }
      integrityDetail = `${synSum.toLocaleString()} synthetic rows (${perTbl.join(', ')})`;
    }

    return {
      ...sp,
      syntheticRowCount: synSum,
      realRowCount: realSum,
      status,
      integrityDetail,
    };
  });

  const connectedDomains = modules.filter((m) => m.status !== 'NOT CONNECTED').length;
  const passedDomains = modules.filter((m) => m.status === 'PASS').length;

  return {
    batchId: effectiveBatchId,
    generatedAt: new Date().toISOString(),
    connectedDomains,
    passedDomains,
    totalDomains: modules.length,
    modules,
  };
}

export function validateUniversalBatch(batchId: string): UniversalValidationReport {
  const prov = db.prepare(`SELECT * FROM synthetic_provenance_registry WHERE batch_id = ?`).get(batchId) as any;
  if (!prov) {
    throw new Error(`Synthetic batch '${batchId}' not found in provenance registry.`);
  }

  const checks: UniversalValidationCheck[] = [];

  // 1. Structural integrity counts
  const cnt = (sql: string) => (db.prepare(sql).get(batchId) as { c: number }).c;
  const outletCnt = cnt(`SELECT COUNT(*) as c FROM outlets WHERE is_synthetic = 1 AND synthetic_batch_id = ?`);
  const productCnt = cnt(`SELECT COUNT(*) as c FROM products WHERE is_synthetic = 1 AND synthetic_batch_id = ?`);
  const ingCnt = cnt(`SELECT COUNT(*) as c FROM ingredients WHERE is_synthetic = 1 AND synthetic_batch_id = ?`);
  const recipeCnt = cnt(`SELECT COUNT(*) as c FROM recipes WHERE is_synthetic = 1 AND synthetic_batch_id = ?`);
  const posCnt = cnt(`SELECT COUNT(*) as c FROM pos_transactions WHERE is_synthetic = 1 AND synthetic_batch_id = ?`);
  const jeCnt = cnt(`SELECT COUNT(*) as c FROM journal_entries WHERE is_synthetic = 1 AND synthetic_batch_id = ?`);

  checks.push({
    category: 'STRUCTURAL',
    name: 'Master Entities Seeded (Outlets, Products, Ingredients, Recipes)',
    expected: 'All > 0',
    actual: `Outlets=${outletCnt}, Products=${productCnt}, Ingredients=${ingCnt}, Recipes=${recipeCnt}`,
    status: outletCnt > 0 && productCnt > 0 && ingCnt > 0 && recipeCnt > 0 ? 'PASS' : 'FAIL',
  });

  const orphanPos = cnt(`
    SELECT COUNT(*) as c FROM pos_transactions p
    LEFT JOIN outlets o ON o.id = p.outlet_id
    LEFT JOIN products pr ON pr.id = p.product_id
    WHERE p.is_synthetic = 1 AND p.synthetic_batch_id = ? AND (o.id IS NULL OR pr.id IS NULL)
  `);
  checks.push({
    category: 'STRUCTURAL',
    name: 'POS Foreign-Key Integrity (Outlet & Product)',
    expected: '0 orphan records',
    actual: `${orphanPos} orphans`,
    status: orphanPos === 0 ? 'PASS' : 'FAIL',
  });

  // 2. Business logic checks
  const negPos = cnt(`
    SELECT COUNT(*) as c FROM pos_transactions
    WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND (net_amount_idr < 0 OR gross_amount_idr < net_amount_idr OR qty <= 0)
  `);
  checks.push({
    category: 'BUSINESS_LOGIC',
    name: 'Non-Negative Amounts & Valid Discount Bounds',
    expected: '0 violations',
    actual: `${negPos} violations`,
    status: negPos === 0 ? 'PASS' : 'FAIL',
  });

  const uncoveredProducts = (db.prepare(`
    SELECT COUNT(*) as c FROM products p
    WHERE p.is_synthetic = 1 AND p.synthetic_batch_id = ?
      AND NOT EXISTS (SELECT 1 FROM recipes r WHERE r.product_id = p.id AND r.is_synthetic = 1)
  `).get(batchId) as { c: number }).c;
  checks.push({
    category: 'BUSINESS_LOGIC',
    name: '100% Product-to-Recipe BOM Coverage',
    expected: '0 unlinked SKUs',
    actual: `${uncoveredProducts} unlinked SKUs`,
    status: uncoveredProducts === 0 ? 'PASS' : 'WARN',
  });

  // 3. Financial reconciliation checks
  const posAgg = db.prepare(`
    SELECT
      COALESCE(SUM(gross_amount_idr), 0) as gross,
      COALESCE(SUM(discount_idr), 0) as disc,
      COALESCE(SUM(net_amount_idr), 0) as net
    FROM pos_transactions
    WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status = 'COMPLETED'
  `).get(batchId) as { gross: number; disc: number; net: number };

  const glPosRev = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN coa.account_code = '4101' THEN jl.credit_idr - jl.debit_idr ELSE 0 END), 0) as gross_rev,
      COALESCE(SUM(CASE WHEN coa.account_code = '4109' THEN jl.debit_idr - jl.credit_idr ELSE 0 END), 0) as disc,
      COALESCE(SUM(CASE WHEN coa.account_code = '5101' THEN jl.debit_idr - jl.credit_idr ELSE 0 END), 0) as cogs,
      COALESCE(SUM(CASE WHEN coa.account_code = '2201' THEN jl.credit_idr - jl.debit_idr ELSE 0 END), 0) as tax_cr
    FROM journal_lines jl
    JOIN journal_entries je ON je.id = jl.journal_entry_id
    JOIN chart_of_accounts coa ON coa.id = jl.account_id
    WHERE je.is_synthetic = 1 AND je.synthetic_batch_id = ? AND je.source_type = 'POS_SALE'
  `).get(batchId) as { gross_rev: number; disc: number; cogs: number; tax_cr: number };

  const glNetRevenueIdr = glPosRev.gross_rev - glPosRev.disc;

  const glTotals = db.prepare(`
    SELECT
      COALESCE(SUM(jl.debit_idr), 0) as sum_deb,
      COALESCE(SUM(jl.credit_idr), 0) as sum_cred
    FROM journal_lines jl
    JOIN journal_entries je ON je.id = jl.journal_entry_id
    WHERE je.is_synthetic = 1 AND je.synthetic_batch_id = ?
  `).get(batchId) as { sum_deb: number; sum_cred: number };

  const invCons = db.prepare(`
    SELECT COALESCE(SUM(ABS(total_value_idr)), 0) as cogs_val
    FROM stock_movements
    WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND movement_type = 'POS_CONSUMPTION'
  `).get(batchId) as { cogs_val: number };

  const poAgg = db.prepare(`
    SELECT COALESCE(SUM(total_idr), 0) as po_val
    FROM purchase_orders
    WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status = 'RECEIVED'
  `).get(batchId) as { po_val: number };

  const grnAgg = db.prepare(`
    SELECT COALESCE(SUM(total_received_value_idr), 0) as grn_val
    FROM goods_receipts
    WHERE is_synthetic = 1 AND synthetic_batch_id = ?
  `).get(batchId) as { grn_val: number };

  const payAgg = db.prepare(`
    SELECT COALESCE(SUM(total_employer_cost_idr), 0) as pay_cost
    FROM payroll_records
    WHERE is_synthetic = 1 AND synthetic_batch_id = ?
  `).get(batchId) as { pay_cost: number };

  const glPayAgg = db.prepare(`
    SELECT COALESCE(SUM(jl.debit_idr), 0) as gl_pay
    FROM journal_lines jl
    JOIN journal_entries je ON je.id = jl.journal_entry_id
    JOIN chart_of_accounts coa ON coa.id = jl.account_id
    WHERE je.is_synthetic = 1 AND je.synthetic_batch_id = ? AND je.source_type = 'PAYROLL' AND coa.account_code = '6101'
  `).get(batchId) as { gl_pay: number };

  const taxAgg = db.prepare(`
    SELECT COALESCE(SUM(tax_amount_idr), 0) as tax_amt
    FROM tax_transactions
    WHERE is_synthetic = 1 AND synthetic_batch_id = ?
  `).get(batchId) as { tax_amt: number };

  const isMasterOnly = prov.generation_mode === 'MASTER_ONLY';
  let allReconciled = true;

  if (!isMasterOnly && posCnt > 0) {
    const revVar = posAgg.net > 0 ? Math.abs(posAgg.net - glNetRevenueIdr) / posAgg.net : 0;
    const revPass = revVar <= 0.005;
    if (!revPass) allReconciled = false;
    checks.push({
      category: 'RECONCILIATION',
      name: 'POS Net Revenue vs GL (4101 - 4109)',
      expected: `IDR ${Math.round(posAgg.net).toLocaleString()} (±0.5%)`,
      actual: `IDR ${Math.round(glNetRevenueIdr).toLocaleString()} (${(revVar * 100).toFixed(3)}% diff)`,
      status: revPass ? 'PASS' : 'FAIL',
      variancePct: Number((revVar * 100).toFixed(4)),
    });

    if (jeCnt > 0) {
      const balDiff = Math.abs(glTotals.sum_deb - glTotals.sum_cred);
      const balPass = balDiff <= 1;
      if (!balPass) allReconciled = false;
      checks.push({
        category: 'RECONCILIATION',
        name: 'Double-Entry General Ledger Balance (Debit == Credit)',
        expected: '0 IDR imbalance',
        actual: `Deb=${Math.round(glTotals.sum_deb).toLocaleString()}, Cred=${Math.round(glTotals.sum_cred).toLocaleString()}, Diff=${Math.round(balDiff)}`,
        status: balPass ? 'PASS' : 'FAIL',
      });
    }

    if (invCons.cogs_val > 0 || glPosRev.cogs > 0) {
      const cogsBase = Math.max(1, glPosRev.cogs, invCons.cogs_val);
      const cogsVar = Math.abs(glPosRev.cogs - invCons.cogs_val) / cogsBase;
      const cogsPass = cogsVar <= 0.01;
      if (!cogsPass) allReconciled = false;
      checks.push({
        category: 'RECONCILIATION',
        name: 'GL COGS (5101) vs BOM Inventory Depletion',
        expected: `IDR ${Math.round(glPosRev.cogs).toLocaleString()} (±1%)`,
        actual: `IDR ${Math.round(invCons.cogs_val).toLocaleString()} (${(cogsVar * 100).toFixed(3)}% diff)`,
        status: cogsPass ? 'PASS' : 'FAIL',
        variancePct: Number((cogsVar * 100).toFixed(4)),
      });
    }

    if (poAgg.po_val > 0 || grnAgg.grn_val > 0) {
      const poBase = Math.max(1, poAgg.po_val, grnAgg.grn_val);
      const poVar = Math.abs(poAgg.po_val - grnAgg.grn_val) / poBase;
      const poPass = poVar <= 0.01;
      if (!poPass) allReconciled = false;
      checks.push({
        category: 'RECONCILIATION',
        name: 'Received PO Total vs GRN Receipt Value',
        expected: `IDR ${Math.round(poAgg.po_val).toLocaleString()}`,
        actual: `IDR ${Math.round(grnAgg.grn_val).toLocaleString()} (${(poVar * 100).toFixed(3)}% diff)`,
        status: poPass ? 'PASS' : 'FAIL',
      });
    }

    if (payAgg.pay_cost > 0 || glPayAgg.gl_pay > 0) {
      const payBase = Math.max(1, payAgg.pay_cost, glPayAgg.gl_pay);
      const payVar = Math.abs(payAgg.pay_cost - glPayAgg.gl_pay) / payBase;
      const payPass = payVar <= 0.01;
      if (!payPass) allReconciled = false;
      checks.push({
        category: 'RECONCILIATION',
        name: 'Payroll Employer Cost vs GL (6101)',
        expected: `IDR ${Math.round(payAgg.pay_cost).toLocaleString()}`,
        actual: `IDR ${Math.round(glPayAgg.gl_pay).toLocaleString()} (${(payVar * 100).toFixed(3)}% diff)`,
        status: payPass ? 'PASS' : 'FAIL',
      });
    }

    if (taxAgg.tax_amt > 0 || glPosRev.tax_cr > 0) {
      const taxBase = Math.max(1, glPosRev.tax_cr, taxAgg.tax_amt);
      const taxVar = Math.abs(glPosRev.tax_cr - taxAgg.tax_amt) / taxBase;
      const taxPass = taxVar <= 0.01;
      if (!taxPass) allReconciled = false;
      checks.push({
        category: 'RECONCILIATION',
        name: 'PBJT Tax Accrued vs GL Tax Payable (2201)',
        expected: `IDR ${Math.round(glPosRev.tax_cr).toLocaleString()}`,
        actual: `IDR ${Math.round(taxAgg.tax_amt).toLocaleString()} (${(taxVar * 100).toFixed(3)}% diff)`,
        status: taxPass ? 'PASS' : 'FAIL',
      });
    }
  }

  // 4. Statistical & Temporal Metrics
  const completedRows = db.prepare(`
    SELECT net_amount_idr, tx_date, channel_code
    FROM pos_transactions
    WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status = 'COMPLETED'
    ORDER BY net_amount_idr ASC
  `).all(batchId) as Array<{ net_amount_idr: number; tx_date: string; channel_code: string }>;

  let meanNetIdr = 0;
  let medianNetIdr = 0;
  let p25NetIdr = 0;
  let p75NetIdr = 0;
  let p95NetIdr = 0;
  let stdDevNetIdr = 0;
  let skewness = 0;
  let paretoTop20SharePct = 0;
  let weekdayTxPct = 0;
  let weekendTxPct = 0;
  const chanAgg = new Map<string, { count: number; rev: number }>();

  if (completedRows.length > 0) {
    const n = completedRows.length;
    const vals = completedRows.map((r) => r.net_amount_idr);
    const sum = vals.reduce((s, v) => s + v, 0);
    meanNetIdr = sum / n;
    p25NetIdr = vals[Math.floor(n * 0.25)];
    medianNetIdr = vals[Math.floor(n * 0.5)];
    p75NetIdr = vals[Math.floor(n * 0.75)];
    p95NetIdr = vals[Math.floor(n * 0.95)];

    let m2 = 0;
    let m3 = 0;
    for (const v of vals) {
      const d = v - meanNetIdr;
      m2 += d * d;
      m3 += d * d * d;
    }
    const variance = m2 / n;
    stdDevNetIdr = Math.sqrt(variance);
    skewness = stdDevNetIdr > 0 ? m3 / n / Math.pow(stdDevNetIdr, 3) : 0;

    const top20Count = Math.max(1, Math.floor(n * 0.2));
    const top20Sum = vals.slice(n - top20Count).reduce((s, v) => s + v, 0);
    paretoTop20SharePct = sum > 0 ? (top20Sum / sum) * 100 : 0;

    let wknd = 0;
    for (const r of completedRows) {
      const dow = new Date(`${r.tx_date}T00:00:00Z`).getUTCDay();
      if (dow === 5 || dow === 6 || dow === 0) wknd++;
      const c = chanAgg.get(r.channel_code) || { count: 0, rev: 0 };
      c.count++;
      c.rev += r.net_amount_idr;
      chanAgg.set(r.channel_code, c);
    }
    weekendTxPct = (wknd / n) * 100;
    weekdayTxPct = 100 - weekendTxPct;

    checks.push({
      category: 'STATISTICAL',
      name: 'Ticket Distribution Realism (StdDev > 0, Positive/Balanced Spread)',
      expected: 'StdDev > 0 & Mean > 0',
      actual: `Mean=IDR ${Math.round(meanNetIdr).toLocaleString()}, StdDev=IDR ${Math.round(stdDevNetIdr).toLocaleString()}, Skew=${skewness.toFixed(2)}`,
      status: stdDevNetIdr > 0 && meanNetIdr > 0 ? 'PASS' : 'WARN',
    });

    checks.push({
      category: 'TEMPORAL',
      name: 'Weekend vs Weekday Seasonality Split',
      expected: 'Weekend share >= 35%',
      actual: `Weekend=${weekendTxPct.toFixed(1)}%, Weekday=${weekdayTxPct.toFixed(1)}%`,
      status: weekendTxPct >= 35 ? 'PASS' : 'WARN',
    });
  }

  const coverage = getLiveModuleCoverageMatrix(batchId);
  checks.push({
    category: 'CROSS_MODULE',
    name: 'FEEF Cross-Module Domain Coverage',
    expected: '>= 10 of 15 domains populated',
    actual: `${coverage.passedDomains} PASS / ${coverage.connectedDomains} connected (${coverage.modules.filter((m) => m.syntheticRowCount > 0).length} populated)`,
    status: coverage.modules.filter((m) => m.syntheticRowCount > 0).length >= 10 ? 'PASS' : 'WARN',
  });

  const passedCount = checks.filter((c) => c.status === 'PASS').length;
  const failedCount = checks.filter((c) => c.status === 'FAIL').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const totalChecks = checks.length || 1;

  let qualityScore = ((passedCount + warnCount * 0.6) / totalChecks) * 100;
  const hasReconFail = checks.some((c) => c.category === 'RECONCILIATION' && c.status === 'FAIL');
  if (hasReconFail) {
    qualityScore = Math.min(59, qualityScore);
  }
  qualityScore = Number(qualityScore.toFixed(1));

  const channelMix = Array.from(chanAgg.entries()).map(([channel, d]) => ({
    channel,
    count: d.count,
    sharePct: completedRows.length > 0 ? Number(((d.count / completedRows.length) * 100).toFixed(1)) : 0,
    revenueIdr: Math.round(d.rev),
  }));

  const report: UniversalValidationReport = {
    batchId,
    validatedAt: new Date().toISOString(),
    qualityScore,
    passedCount,
    failedCount,
    warnCount,
    totalChecks: checks.length,
    reconciliationSummary: {
      posGrossIdr: Math.round(posAgg.gross),
      posDiscountIdr: Math.round(posAgg.disc),
      posNetRevenueIdr: Math.round(posAgg.net),
      glNetRevenueIdr: Math.round(glNetRevenueIdr),
      glCogsIdr: Math.round(glPosRev.cogs),
      inventoryConsumptionIdr: Math.round(invCons.cogs_val),
      glTotalDebitIdr: Math.round(glTotals.sum_deb),
      glTotalCreditIdr: Math.round(glTotals.sum_cred),
      poReceivedIdr: Math.round(poAgg.po_val),
      grnReceivedIdr: Math.round(grnAgg.grn_val),
      payrollEmployerCostIdr: Math.round(payAgg.pay_cost),
      glPayrollCostIdr: Math.round(glPayAgg.gl_pay),
      taxAccruedIdr: Math.round(taxAgg.tax_amt),
      glTaxPayableIdr: Math.round(glPosRev.tax_cr),
      allReconciled,
    },
    statistics: {
      txCount: posCnt,
      completedCount: completedRows.length,
      meanNetIdr: Math.round(meanNetIdr),
      medianNetIdr: Math.round(medianNetIdr),
      p25NetIdr: Math.round(p25NetIdr),
      p75NetIdr: Math.round(p75NetIdr),
      p95NetIdr: Math.round(p95NetIdr),
      stdDevNetIdr: Math.round(stdDevNetIdr),
      skewness: Number(skewness.toFixed(3)),
      paretoTop20SharePct: Number(paretoTop20SharePct.toFixed(1)),
      weekdayTxPct: Number(weekdayTxPct.toFixed(1)),
      weekendTxPct: Number(weekendTxPct.toFixed(1)),
      channelMix,
    },
    checks,
  };

  db.prepare(`UPDATE synthetic_datasets SET quality_score = ?, validation_json = ? WHERE batch_id = ?`).run(
    qualityScore,
    JSON.stringify(report),
    batchId
  );
  db.prepare(`UPDATE synthetic_provenance_registry SET reconciliation_json = ? WHERE batch_id = ?`).run(
    JSON.stringify(report.reconciliationSummary),
    batchId
  );

  return report;
}

registerPostCompleteValidator((batchId) => {
  const rep = validateUniversalBatch(batchId);
  return {
    qualityScore: rep.qualityScore,
    reconciliation: rep.reconciliationSummary as unknown as Record<string, unknown>,
  };
});

export const EXPLORABLE_TABLES: Record<string, { dateCol?: string; outletCol?: string; label: string }> = {
  pos_transactions: { dateCol: 'tx_date', outletCol: 'outlet_id', label: 'POS Transactions' },
  sales_orders: { dateCol: 'created_at', outletCol: 'outlet_id', label: 'Sales Orders' },
  kitchen_order_tickets: { dateCol: 'created_at', outletCol: 'outlet_id', label: 'KDS Kitchen Tickets' },
  stock_movements: { dateCol: 'created_at', outletCol: 'outlet_id', label: 'Inventory Stock Movements' },
  waste_records: { dateCol: 'waste_date', outletCol: 'outlet_id', label: 'Food Waste Records' },
  purchase_orders: { dateCol: 'order_date', outletCol: 'outlet_id', label: 'Purchase Orders' },
  goods_receipts: { dateCol: 'receipt_date', outletCol: 'outlet_id', label: 'Goods Receipts (GRN)' },
  payroll_records: { outletCol: 'outlet_id', label: 'Payroll Records' },
  journal_entries: { dateCol: 'entry_date', outletCol: 'outlet_id', label: 'General Ledger Journals' },
  cash_transactions: { dateCol: 'tx_date', label: 'Cash Treasury Movements' },
  tax_transactions: { dateCol: 'created_at', outletCol: 'outlet_id', label: 'Tax Transactions' },
  outlets: { label: 'Outlets Master' },
  products: { label: 'Products Menu Master' },
  ingredients: { label: 'Ingredients Master' },
  recipes: { label: 'Recipe BOM Lines' },
  employees: { outletCol: 'outlet_id', label: 'Employees Master' },
  customers: { outletCol: 'preferred_outlet_id', label: 'Customers 360' },
  business_assumptions: { label: 'Assumption Hub Parameters' },
  analytics_metrics: { dateCol: 'period_date', outletCol: 'outlet_id', label: 'BI Analytics Metrics' },
};

export function exploreSyntheticDataset(params: {
  tableName: string;
  batchId?: string;
  outletId?: number;
  startDate?: string;
  endDate?: string;
  syntheticOnly?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const tableKey = params.tableName in EXPLORABLE_TABLES ? params.tableName : 'pos_transactions';
  const meta = EXPLORABLE_TABLES[tableKey];
  const page = Math.max(1, Number(params.page || 1));
  const pageSize = Math.max(10, Math.min(100, Number(params.pageSize || 25)));
  const offset = (page - 1) * pageSize;

  const where: string[] = [];
  const bind: Array<string | number> = [];

  if (params.syntheticOnly !== false) {
    where.push(`is_synthetic = 1`);
  }
  if (params.batchId) {
    where.push(`synthetic_batch_id = ?`);
    bind.push(params.batchId);
  }
  if (params.outletId && meta.outletCol) {
    where.push(`${meta.outletCol} = ?`);
    bind.push(params.outletId);
  }
  if (params.startDate && meta.dateCol) {
    where.push(`substr(${meta.dateCol}, 1, 10) >= ?`);
    bind.push(params.startDate);
  }
  if (params.endDate && meta.dateCol) {
    where.push(`substr(${meta.dateCol}, 1, 10) <= ?`);
    bind.push(params.endDate);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const total = (db.prepare(`SELECT COUNT(*) as c FROM ${tableKey} ${whereSql}`).get(...bind) as { c: number }).c;
  const rows = db
    .prepare(`SELECT * FROM ${tableKey} ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...bind, pageSize, offset) as Array<Record<string, unknown>>;

  const columns =
    rows.length > 0
      ? Object.keys(rows[0])
      : (db.prepare(`PRAGMA table_info(${tableKey})`).all() as Array<{ name: string }>).map((c) => c.name);

  return {
    tableName: tableKey,
    tableLabel: meta.label,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    columns,
    rows,
  };
}

export function compareSyntheticBatches(batchIdA: string, batchIdB: string) {
  const getSummary = (bId: string) => {
    const prov = db.prepare(`SELECT * FROM synthetic_provenance_registry WHERE batch_id = ?`).get(bId) as any;
    const ds = db.prepare(`SELECT quality_score, rows_per_sec, status FROM synthetic_datasets WHERE batch_id = ?`).get(bId) as any;
    if (!prov) throw new Error(`Batch '${bId}' not found.`);
    const pos = db.prepare(`
      SELECT COUNT(*) as tx_cnt, COALESCE(SUM(net_amount_idr), 0) as net_rev, COALESCE(AVG(net_amount_idr), 0) as aov
      FROM pos_transactions WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status = 'COMPLETED'
    `).get(bId) as { tx_cnt: number; net_rev: number; aov: number };
    const gl = db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN coa.account_code='5101' THEN jl.debit_idr ELSE 0 END),0) as cogs
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id
      JOIN chart_of_accounts coa ON coa.id = jl.account_id
      WHERE je.is_synthetic = 1 AND je.synthetic_batch_id = ?
    `).get(bId) as { cogs: number };

    return {
      batchId: bId,
      datasetName: prov.dataset_name,
      datasetVersion: prov.dataset_version,
      templateId: prov.template_id,
      scenario: prov.scenario,
      seed: prov.seed,
      outletCount: prov.outlet_count,
      primaryTx: prov.actual_primary_tx,
      totalDbRows: prov.total_db_rows,
      qualityScore: ds?.quality_score ?? null,
      netRevenueIdr: Math.round(pos.net_rev),
      cogsIdr: Math.round(gl.cogs),
      grossMarginPct: pos.net_rev > 0 ? Number((((pos.net_rev - gl.cogs) / pos.net_rev) * 100).toFixed(1)) : 0,
      avgOrderValueIdr: Math.round(pos.aov),
      hubCounts: JSON.parse(prov.hub_counts_json || '{}'),
    };
  };

  const a = getSummary(batchIdA);
  const b = getSummary(batchIdB);
  return {
    batchA: a,
    batchB: b,
    deltas: {
      netRevenueDeltaIdr: b.netRevenueIdr - a.netRevenueIdr,
      netRevenueDeltaPct: a.netRevenueIdr > 0 ? Number((((b.netRevenueIdr - a.netRevenueIdr) / a.netRevenueIdr) * 100).toFixed(1)) : 0,
      aovDeltaIdr: b.avgOrderValueIdr - a.avgOrderValueIdr,
      grossMarginDeltaPts: Number((b.grossMarginPct - a.grossMarginPct).toFixed(1)),
      totalDbRowsDelta: b.totalDbRows - a.totalDbRows,
    },
  };
}

export function exportUniversalBatch(params: {
  batchId: string;
  format: 'json' | 'csv' | 'xlsx';
  scope: 'complete' | 'table' | 'validation' | 'metadata';
  tableName?: string;
}) {
  const prov = db.prepare(`SELECT * FROM synthetic_provenance_registry WHERE batch_id = ?`).get(params.batchId) as any;
  if (!prov) throw new Error(`Batch '${params.batchId}' not found.`);

  if (params.scope === 'metadata') {
    const payload = {
      provenance: prov,
      hubCounts: JSON.parse(prov.hub_counts_json || '{}'),
      reconciliation: JSON.parse(prov.reconciliation_json || '{}'),
    };
    return {
      filename: `${params.batchId}_metadata.json`,
      mimeType: 'application/json',
      content: JSON.stringify(payload, null, 2),
      isBinary: false,
    };
  }

  if (params.scope === 'validation') {
    const val = validateUniversalBatch(params.batchId);
    if (params.format === 'csv') {
      const ws = XLSX.utils.json_to_sheet(val.checks);
      return {
        filename: `${params.batchId}_validation.csv`,
        mimeType: 'text/csv',
        content: XLSX.utils.sheet_to_csv(ws),
        isBinary: false,
      };
    }
    return {
      filename: `${params.batchId}_validation.json`,
      mimeType: 'application/json',
      content: JSON.stringify(val, null, 2),
      isBinary: false,
    };
  }

  const tablesToDump =
    params.scope === 'table' && params.tableName && params.tableName in EXPLORABLE_TABLES
      ? [params.tableName]
      : ['outlets', 'products', 'ingredients', 'pos_transactions', 'journal_entries', 'payroll_records', 'tax_transactions'];

  const sheets: Record<string, Array<Record<string, unknown>>> = {};
  for (const t of tablesToDump) {
    sheets[t] = db
      .prepare(`SELECT * FROM ${t} WHERE is_synthetic = 1 AND synthetic_batch_id = ? LIMIT 10000`)
      .all(params.batchId) as Array<Record<string, unknown>>;
  }

  if (params.format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    for (const [name, rows] of Object.entries(sheets)) {
      const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ notice: 'No rows' }]);
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    }
    const buf = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
    return {
      filename: `${params.batchId}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      content: buf,
      isBinary: true,
    };
  }

  if (params.format === 'csv') {
    const firstKey = tablesToDump[0];
    const ws = XLSX.utils.json_to_sheet(sheets[firstKey].length > 0 ? sheets[firstKey] : [{ notice: 'No rows' }]);
    return {
      filename: `${params.batchId}_${firstKey}.csv`,
      mimeType: 'text/csv',
      content: XLSX.utils.sheet_to_csv(ws),
      isBinary: false,
    };
  }

  return {
    filename: `${params.batchId}.json`,
    mimeType: 'application/json',
    content: JSON.stringify({ provenance: prov, tables: sheets }, null, 2),
    isBinary: false,
  };
}
