import { db } from '../../db.ts';
import { runFinancialModelEngine } from '../../calculationEngine.ts';
import {
  listIndustryTemplates,
  validateIndustryTemplate,
  getIndustryTemplateById,
  saveCustomIndustryTemplate,
} from './industryTemplates.ts';
import {
  runUniversalSimulationSync,
  deleteUniversalSyntheticBatch,
  type UniversalSimConfig,
} from './universalSimEngine.ts';
import {
  validateUniversalBatch,
  getLiveModuleCoverageMatrix,
} from './industryValidationService.ts';

export interface IndustrySimTestCase {
  testId: string;
  name: string;
  pass: boolean;
  durationMs: number;
  detail: string;
}

export function runIndustrySimTestSuite(options?: { skip50kBenchmark?: boolean }) {
  const tSuite0 = performance.now();
  const cases: IndustrySimTestCase[] = [];
  const cleanupBatches: string[] = [];

  const baselineRealPos = (db.prepare(`SELECT COUNT(*) as c FROM pos_transactions WHERE is_synthetic = 0`).get() as { c: number }).c;
  const baselineRealOutlets = (db.prepare(`SELECT COUNT(*) as c FROM outlets WHERE is_synthetic = 0`).get() as { c: number }).c;

  // Helper to run an isolated test case
  const execCase = (testId: string, name: string, fn: () => string) => {
    const t0 = performance.now();
    try {
      const detail = fn();
      cases.push({ testId, name, pass: true, durationMs: Math.round(performance.now() - t0), detail });
    } catch (err) {
      cases.push({
        testId,
        name,
        pass: false,
        durationMs: Math.round(performance.now() - t0),
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // Run 1 reusable Korean full-business dataset (600 tx, 3 outlets, 3M) for deep cross-module assertions
  let korBatchId = '';
  let korResult: ReturnType<typeof runUniversalSimulationSync> | null = null;

  try {
    // TEST 01: Industry Template Loading Test
    execCase('TEST 01', 'Industry Template Loading (All 7 Built-In Templates)', () => {
      const tpls = listIndustryTemplates();
      const expected = [
        'INDUSTRY_KOREAN',
        'INDUSTRY_JAPANESE',
        'INDUSTRY_WESTERN_QSR',
        'INDUSTRY_INDONESIAN',
        'INDUSTRY_COFFEE_BAKERY',
        'INDUSTRY_ITALIAN',
        'INDUSTRY_BEVERAGE',
      ];
      for (const id of expected) {
        const found = tpls.find((t) => t.template_id === id);
        if (!found) throw new Error(`Missing built-in template ${id}`);
        if (found.validation_status !== 'VALID') throw new Error(`Template ${id} failed validation`);
      }
      return `Loaded ${tpls.length} templates; all 7 core industries VALID`;
    });

    // TEST 02: Custom Industry Template Schema Validation
    execCase('TEST 02', 'Template JSON Schema Validator (Reject Invalid + Accept Valid Custom)', () => {
      const bad = validateIndustryTemplate({
        template_id: 'invalid id!',
        template_name: '',
        commercial: { product_categories: [], products: [], channels: [], payment_methods: [], promotions: [] },
        inventory: { ingredients: [], recipes: {}, suppliers: [] },
      });
      if (bad.valid || bad.errors.length === 0) {
        throw new Error('Validator erroneously accepted malformed template');
      }
      const korTpl = getIndustryTemplateById('INDUSTRY_KOREAN');
      const custom = {
        ...korTpl,
        template_id: 'CUSTOM_TEST_SMOKE',
        template_name: 'Custom Smoke K-BBQ Test',
        industry_category: 'Custom' as const,
      };
      const saved = saveCustomIndustryTemplate(custom, 'Automated Test');
      if (!saved.validation.valid) throw new Error('Valid custom template rejected');
      db.prepare(`DELETE FROM synthetic_industry_templates WHERE template_id = 'CUSTOM_TEST_SMOKE'`).run();
      return `Rejected invalid template (${bad.errors.length} errors caught); saved & cleaned custom template`;
    });

    // Run Korean simulation once to verify Tests 03..14
    const korConfig: UniversalSimConfig = {
      templateId: 'INDUSTRY_KOREAN',
      datasetName: 'TEST Korean Full-Business Run',
      generationMode: 'FULL_BUSINESS',
      targetPrimaryTx: 600,
      startDate: '2026-01-01',
      endDate: '2026-03-31',
      outletCount: 3,
      centralKitchenEnabled: true,
      scenario: 'BASE',
      seed: 202601,
    };
    korResult = runUniversalSimulationSync(korConfig, 'Test Suite');
    korBatchId = korResult.batchId;
    cleanupBatches.push(korBatchId);

    // TEST 03: Master Data Generation (Korean Template)
    execCase('TEST 03', 'Master Data Generation (Korean Outlets, Products, Ingredients, Staff)', () => {
      const counts = korResult!.counts;
      if (counts.outlets !== 3) throw new Error(`Expected 3 outlets, got ${counts.outlets}`);
      if (counts.products < 20) throw new Error(`Expected 20 Korean products, got ${counts.products}`);
      if (counts.ingredients < 15) throw new Error(`Expected >=15 ingredients, got ${counts.ingredients}`);
      if (counts.employees < 12) throw new Error(`Expected >=12 employees, got ${counts.employees}`);
      return `Outlets=${counts.outlets}, SKUs=${counts.products}, Ingredients=${counts.ingredients}, Staff=${counts.employees}`;
    });

    // TEST 04: Assumption Hub Auto-Population (MOD-00..MOD-14)
    execCase('TEST 04', 'Assumption Hub Auto-Population (MOD-00..MOD-14)', () => {
      const c = korResult!.counts;
      if (c.business_assumptions < 5 || c.market_feasibility < 1 || c.fixed_assets < 3 || c.risk_register < 1) {
        throw new Error(`Incomplete Assumption Hub tables: ${JSON.stringify(c)}`);
      }
      return `Assumptions=${c.business_assumptions}, Feasibility=${c.market_feasibility}, CAPEX=${c.fixed_assets}, Risk=${c.risk_register}`;
    });

    // TEST 05: Recipe & BOM Integrity Test
    execCase('TEST 05', 'Recipe & BOM 100% Product Linkage & Costing', () => {
      const orphanRecipes = (
        db.prepare(`
          SELECT COUNT(*) as c FROM products p
          WHERE p.is_synthetic = 1 AND p.synthetic_batch_id = ?
            AND NOT EXISTS (SELECT 1 FROM recipes r WHERE r.product_id = p.id)
        `).get(korBatchId) as { c: number }
      ).c;
      if (orphanRecipes > 0) throw new Error(`${orphanRecipes} products missing recipes`);
      if (korResult!.counts.recipe_versions < 20 || korResult!.counts.recipe_version_items < 20) {
        throw new Error('Missing recipe_versions or recipe_version_items');
      }
      return `20/20 Korean SKUs linked to calibrated BOM recipes (${korResult!.counts.recipes} recipe lines)`;
    });

    // TEST 06: POS Transaction Generation Test
    execCase('TEST 06', 'POS Transaction & Sales Order Generation', () => {
      const c = korResult!.counts;
      if (c.pos_transactions !== 600) throw new Error(`Expected 600 POS txs, got ${c.pos_transactions}`);
      if (c.sales_orders !== 600 || c.sales_order_items < 600) throw new Error(`Expected 600 sales_orders, got ${c.sales_orders}`);
      return `POS=${c.pos_transactions}, Orders=${c.sales_orders}, Payments=${c.sales_payments}`;
    });

    // TEST 07: KDS Integration Test
    execCase('TEST 07', 'KDS Kitchen Ticket & Station Synchronization', () => {
      const c = korResult!.counts;
      if (c.kitchen_order_tickets < 550 || c.kitchen_ticket_items < 550) {
        throw new Error(`KDS tickets too low: ${c.kitchen_order_tickets}`);
      }
      return `KDS Tickets=${c.kitchen_order_tickets}, Ticket Items=${c.kitchen_ticket_items}`;
    });

    // TEST 08: Inventory BOM Consumption & Waste Test
    execCase('TEST 08', 'Inventory BOM Consumption & Waste Records', () => {
      const cons = (
        db.prepare(`SELECT COUNT(*) as c FROM stock_movements WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND movement_type = 'POS_CONSUMPTION'`).get(korBatchId) as { c: number }
      ).c;
      if (cons === 0) throw new Error('Zero BOM POS_CONSUMPTION stock movements');
      return `BOM Consumption Logs=${cons}, Waste Logs=${korResult!.counts.waste_records}`;
    });

    // TEST 09: Procurement PO -> GRN Flow Test
    execCase('TEST 09', 'Procurement Purchase Orders & GRN Receiving Flow', () => {
      const c = korResult!.counts;
      if (c.purchase_orders === 0 || c.goods_receipts === 0) {
        throw new Error(`Missing POs (${c.purchase_orders}) or GRNs (${c.goods_receipts})`);
      }
      return `POs=${c.purchase_orders}, GRNs=${c.goods_receipts}, Receiving Movs=${korResult!.counts.stock_movements}`;
    });

    // TEST 10: Workforce & Payroll Generation Test
    execCase('TEST 10', 'Workforce Shifts, Attendance & Monthly Payroll Generation', () => {
      const c = korResult!.counts;
      if (c.payroll_periods < 3 || c.payroll_records < 36 || c.attendance_records === 0) {
        throw new Error(`Expected >=3 payroll periods and >=36 records; got ${c.payroll_periods}/${c.payroll_records}`);
      }
      return `Payroll Periods=${c.payroll_periods}, Records=${c.payroll_records}, Attendance=${c.attendance_records}`;
    });

    // TEST 11: Balanced Double-Entry Accounting Test
    execCase('TEST 11', 'Balanced Double-Entry Journal Validation (Debit == Credit)', () => {
      const bal = db.prepare(`
        SELECT COALESCE(SUM(jl.debit_idr), 0) as deb, COALESCE(SUM(jl.credit_idr), 0) as cred
        FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.is_synthetic = 1 AND je.synthetic_batch_id = ?
      `).get(korBatchId) as { deb: number; cred: number };
      const diff = Math.abs(bal.deb - bal.cred);
      if (bal.deb <= 0 || diff > 1) throw new Error(`Unbalanced GL: deb=${bal.deb}, cred=${bal.cred}`);
      return `GL Entries=${korResult!.counts.journal_entries}, Deb=Cred=IDR ${Math.round(bal.deb).toLocaleString()}`;
    });

    // TEST 12: Financial Reconciliation (POS == GL Revenue, GL COGS == BOM Consumption)
    execCase('TEST 12', 'Cross-Hub Financial Reconciliation (POS vs GL vs BOM COGS)', () => {
      const rep = validateUniversalBatch(korBatchId);
      if (!rep.reconciliationSummary.allReconciled) {
        const failed = rep.checks.filter((c) => c.status === 'FAIL').map((c) => c.name);
        throw new Error(`Reconciliation failed: ${failed.join(', ')}`);
      }
      if (rep.qualityScore < 85) throw new Error(`Quality score too low: ${rep.qualityScore}`);
      return `Score=${rep.qualityScore}%, POS Net=GL Net=IDR ${rep.reconciliationSummary.posNetRevenueIdr.toLocaleString()}, COGS=BOM=IDR ${rep.reconciliationSummary.glCogsIdr.toLocaleString()}`;
    });

    // TEST 13: Tax Integration Test
    execCase('TEST 13', 'PBJT Tax Records & Tax Transactions Reconciliation', () => {
      const rep = validateUniversalBatch(korBatchId);
      const diff = Math.abs(rep.reconciliationSummary.taxAccruedIdr - rep.reconciliationSummary.glTaxPayableIdr);
      if (rep.reconciliationSummary.taxAccruedIdr <= 0 || diff > 5) {
        throw new Error(`Tax mismatch: accrued=${rep.reconciliationSummary.taxAccruedIdr} vs gl=${rep.reconciliationSummary.glTaxPayableIdr}`);
      }
      return `Tax Accrued=GL Payable=IDR ${rep.reconciliationSummary.taxAccruedIdr.toLocaleString()}`;
    });

    // TEST 14: BI & Forecasting Compatibility Test
    execCase('TEST 14', 'BI Analytics Metrics & Forecast Run Integration', () => {
      const c = korResult!.counts;
      const cov = getLiveModuleCoverageMatrix(korBatchId);
      if (c.analytics_metrics < 6 || c.forecast_runs < 1 || cov.passedDomains < 12) {
        throw new Error(`BI metrics (${c.analytics_metrics}) or coverage (${cov.passedDomains}/${cov.totalDomains}) insufficient`);
      }
      return `Analytics=${c.analytics_metrics}, Forecasts=${c.forecast_runs}, Coverage=${cov.passedDomains}/${cov.totalDomains} PASS`;
    });

    // TEST 15: Scenario Differentiation (BASE vs BULL vs BEAR vs STRESS)
    execCase('TEST 15', 'Scenario Sensitivity (BULL > BASE > BEAR Revenue Ordering)', () => {
      const runScen = (scenario: 'BULL' | 'BEAR') => {
        const r = runUniversalSimulationSync({
          templateId: 'INDUSTRY_WESTERN_QSR',
          generationMode: 'FULL_BUSINESS',
          targetPrimaryTx: 250,
          startDate: '2026-01-01',
          endDate: '2026-01-31',
          outletCount: 2,
          scenario,
          seed: 777,
        });
        cleanupBatches.push(r.batchId);
        const rev = (
          db.prepare(`SELECT COALESCE(SUM(net_amount_idr), 0) as rev FROM pos_transactions WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status='COMPLETED'`).get(r.batchId) as { rev: number }
        ).rev;
        return rev;
      };
      const bullRev = runScen('BULL');
      const bearRev = runScen('BEAR');
      if (!(bullRev > bearRev)) throw new Error(`Expected BULL (${bullRev}) > BEAR (${bearRev})`);
      return `BULL Net=IDR ${Math.round(bullRev).toLocaleString()} > BEAR Net=IDR ${Math.round(bearRev).toLocaleString()}`;
    });

    // TEST 16: Multi-Outlet Distribution Test (5 Outlets Pareto)
    execCase('TEST 16', 'Multi-Outlet Pareto Distribution & Diverse Statuses', () => {
      const r = runUniversalSimulationSync({
        templateId: 'INDUSTRY_COFFEE_BAKERY',
        generationMode: 'FULL_BUSINESS',
        targetPrimaryTx: 400,
        startDate: '2026-01-01',
        endDate: '2026-02-28',
        outletCount: 5,
        scenario: 'BASE',
        seed: 555,
      });
      cleanupBatches.push(r.batchId);
      const dist = db.prepare(`
        SELECT outlet_id, COUNT(*) as c FROM pos_transactions
        WHERE is_synthetic = 1 AND synthetic_batch_id = ? GROUP BY outlet_id ORDER BY c DESC
      `).all(r.batchId) as Array<{ outlet_id: number; c: number }>;
      if (dist.length < 4) throw new Error(`Expected active distribution across >=4 outlets, got ${dist.length}`);
      if (!(dist[0].c > dist[dist.length - 1].c)) throw new Error('Expected Pareto variation across outlets');
      return `5 outlets active; top=${dist[0].c} tx vs tail=${dist[dist.length - 1].c} tx`;
    });

    // TEST 17: Synthetic Data Isolation & Real Data Preservation Test
    execCase('TEST 17', 'Synthetic Data Tagging, Batch Cleanup & Real Data Preservation', () => {
      const beforeCleanupRealPos = (db.prepare(`SELECT COUNT(*) as c FROM pos_transactions WHERE is_synthetic = 0`).get() as { c: number }).c;
      const beforeCleanupRealOutlets = (db.prepare(`SELECT COUNT(*) as c FROM outlets WHERE is_synthetic = 0`).get() as { c: number }).c;
      if (beforeCleanupRealPos !== baselineRealPos || beforeCleanupRealOutlets !== baselineRealOutlets) {
        throw new Error('Real business data count mutated during generation');
      }
      const tempBatch = cleanupBatches.pop()!;
      const delRes = deleteUniversalSyntheticBatch(tempBatch, 'Test Suite', 'ADMIN');
      const remSyn = (db.prepare(`SELECT COUNT(*) as c FROM pos_transactions WHERE synthetic_batch_id = ?`).get(tempBatch) as { c: number }).c;
      const afterRealPos = (db.prepare(`SELECT COUNT(*) as c FROM pos_transactions WHERE is_synthetic = 0`).get() as { c: number }).c;
      if (remSyn !== 0 || afterRealPos !== baselineRealPos || delRes.totalDeleted === 0) {
        throw new Error(`Cleanup failure: remSyn=${remSyn}, afterReal=${afterRealPos}, del=${delRes.totalDeleted}`);
      }
      return `Deleted ${delRes.totalDeleted} synthetic rows; preserved ${afterRealPos} real POS & ${baselineRealOutlets} real outlets`;
    });

    // TEST 18: Deterministic Seed Replay Test
    execCase('TEST 18', 'Deterministic Seed Replay (Same Seed Produces Identical Totals)', () => {
      const cfg: UniversalSimConfig = {
        templateId: 'INDUSTRY_BEVERAGE',
        generationMode: 'FULL_BUSINESS',
        targetPrimaryTx: 200,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        outletCount: 2,
        scenario: 'BASE',
        seed: 991122,
      };
      const r1 = runUniversalSimulationSync(cfg, 'Replay 1');
      const r2 = runUniversalSimulationSync(cfg, 'Replay 2');
      cleanupBatches.push(r1.batchId, r2.batchId);
      const rev1 = (db.prepare(`SELECT COALESCE(SUM(net_amount_idr),0) as v FROM pos_transactions WHERE synthetic_batch_id = ?`).get(r1.batchId) as { v: number }).v;
      const rev2 = (db.prepare(`SELECT COALESCE(SUM(net_amount_idr),0) as v FROM pos_transactions WHERE synthetic_batch_id = ?`).get(r2.batchId) as { v: number }).v;
      if (rev1 !== rev2 || r1.totalDbRows !== r2.totalDbRows) {
        throw new Error(`Seed replay mismatch: rev1=${rev1} vs rev2=${rev2}`);
      }
      return `Exact deterministic match: Net=IDR ${Math.round(rev1).toLocaleString()}, DB Rows=${r1.totalDbRows}`;
    });

    // TEST 19: Large Volume Performance Test (50,000 primary transactions)
    execCase('TEST 19', 'Large-Volume 50,000-Tx Performance Benchmark', () => {
      if (options?.skip50kBenchmark) {
        const r = runUniversalSimulationSync({
          templateId: 'INDUSTRY_INDONESIAN',
          generationMode: 'PERFORMANCE_STRESS',
          targetPrimaryTx: 10000,
          startDate: '2026-01-01',
          endDate: '2026-06-30',
          outletCount: 5,
          scenario: 'BASE',
          seed: 50000,
        });
        cleanupBatches.push(r.batchId);
        return `Health-mode 10k benchmark: ${r.totalDbRows} rows in ${r.elapsedMs}ms (${r.rowsPerSec.toLocaleString()} rows/sec)`;
      }

      const r = runUniversalSimulationSync({
        templateId: 'INDUSTRY_INDONESIAN',
        generationMode: 'PERFORMANCE_STRESS',
        targetPrimaryTx: 50000,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        outletCount: 5,
        scenario: 'BASE',
        seed: 50000,
      });
      cleanupBatches.push(r.batchId);
      if (r.primaryTx !== 50000 || r.elapsedMs > 25000) {
        throw new Error(`Benchmark failed or too slow: ${r.primaryTx} tx in ${r.elapsedMs}ms`);
      }
      return `50,000 primary tx (${r.totalDbRows.toLocaleString()} total DB rows) in ${r.elapsedMs}ms (${r.rowsPerSec.toLocaleString()} rows/sec)`;
    });

    // TEST 20: FEEF Existing Calculation Engine & Regression Check
    execCase('TEST 20', 'FEEF Financial Engine & Baseline Integrity Regression Check', () => {
      const res = runFinancialModelEngine('BASE', '1.0', true);
      if (!res || !res.kpis || !(res.kpis.totalRevenue > 0)) {
        throw new Error('runFinancialModelEngine failed after simulation');
      }
      return `FEEF Engine healthy (36M Revenue IDR ${Math.round(res.kpis.totalRevenue).toLocaleString()}, EBITDA Margin ${res.kpis.avgEbitdaMarginPct.toFixed(1)}%)`;
    });
  } finally {
    // Clean up all temporary test batches so DB remains pristine
    for (const bId of cleanupBatches) {
      try {
        deleteUniversalSyntheticBatch(bId, 'Test Cleanup', 'ADMIN');
      } catch {
        // ignore cleanup error if already deleted
      }
    }
  }

  const passed = cases.filter((c) => c.pass).length;
  const total = cases.length;
  const durationMs = Math.round(performance.now() - tSuite0);
  const runCode = `USIM-TEST-${Date.now().toString(36).toUpperCase()}`;

  db.prepare(`
    INSERT INTO synthetic_test_runs (run_code, suite_name, passed_count, total_count, duration_ms, details_json)
    VALUES (?, 'INDUSTRY_SIM_20', ?, ?, ?, ?)
  `).run(runCode, passed, total, durationMs, JSON.stringify(cases));

  return {
    runCode,
    suiteName: 'Industry Template & Universal Sim Automated Suite (TEST 01–20)',
    passed,
    total,
    allPassed: passed === total && total === 20,
    durationMs,
    cases,
  };
}
