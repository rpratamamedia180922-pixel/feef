import { db } from '../../db.ts';
import { getFoodCostVarianceOverview } from '../../foodCostEngine.ts';
import { getKdsCommandOverview } from '../../kdsEngine.ts';

export type DatePreset =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'LAST_WEEK'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'QUARTER'
  | 'YEAR'
  | 'CUSTOM';

export type P1DataScope = 'ACTUAL_ONLY' | 'INCLUDE_SYNTHETIC';

export interface P1FilterInput {
  datePreset?: DatePreset;
  startDate?: string;
  endDate?: string;
  outletId?: number | null;
  region?: string | null;
  category?: string | null;
  productId?: number | null;
  stationCode?: string | null;
  employeeId?: number | null;
  shiftType?: string | null;
  channelCode?: string | null;
  scope?: P1DataScope;
}

export interface ResolvedP1Filters {
  datePreset: DatePreset;
  startDate: string;
  endDate: string;
  outletId: number | null;
  region: string | null;
  category: string | null;
  productId: number | null;
  stationCode: string | null;
  employeeId: number | null;
  shiftType: string | null;
  channelCode: string | null;
  scope: P1DataScope;
}

export function resolveDateRange(preset: DatePreset = 'THIS_MONTH', customStart?: string, customEnd?: string): { startDate: string; endDate: string } {
  const now = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const today = iso(now);

  if (preset === 'CUSTOM' && customStart && customEnd) {
    return { startDate: customStart, endDate: customEnd };
  }
  if (preset === 'TODAY') return { startDate: today, endDate: today };
  if (preset === 'YESTERDAY') {
    const y = new Date(now.getTime() - 86400000);
    const yd = iso(y);
    return { startDate: yd, endDate: yd };
  }
  if (preset === 'THIS_WEEK') {
    const day = now.getDay();
    const diffToMon = (day + 6) % 7;
    const start = new Date(now.getTime() - diffToMon * 86400000);
    return { startDate: iso(start), endDate: today };
  }
  if (preset === 'LAST_WEEK') {
    const day = now.getDay();
    const diffToMon = (day + 6) % 7;
    const thisMon = new Date(now.getTime() - diffToMon * 86400000);
    const lastMon = new Date(thisMon.getTime() - 7 * 86400000);
    const lastSun = new Date(thisMon.getTime() - 86400000);
    return { startDate: iso(lastMon), endDate: iso(lastSun) };
  }
  if (preset === 'LAST_MONTH') {
    const firstLast = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const lastLast = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    return { startDate: iso(firstLast), endDate: iso(lastLast) };
  }
  if (preset === 'QUARTER') {
    const qStartMonth = Math.floor(now.getUTCMonth() / 3) * 3;
    const firstQ = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth, 1));
    const endQ = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth + 3, 0));
    return { startDate: iso(firstQ), endDate: iso(endQ) };
  }
  if (preset === 'YEAR') {
    return { startDate: `${now.getUTCFullYear()}-01-01`, endDate: `${now.getUTCFullYear()}-12-31` };
  }
  // THIS_MONTH
  const firstM = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lastM = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return { startDate: iso(firstM), endDate: iso(lastM) };
}

export function normalizeP1Filters(input: P1FilterInput = {}): ResolvedP1Filters {
  const datePreset: DatePreset = input.datePreset || (input.startDate && input.endDate ? 'CUSTOM' : 'THIS_MONTH');
  const { startDate, endDate } = resolveDateRange(datePreset, input.startDate, input.endDate);
  return {
    datePreset,
    startDate,
    endDate,
    outletId: input.outletId ? Number(input.outletId) : null,
    region: input.region && input.region !== 'ALL' ? input.region : null,
    category: input.category && input.category !== 'ALL' ? input.category : null,
    productId: input.productId ? Number(input.productId) : null,
    stationCode: input.stationCode && input.stationCode !== 'ALL' ? input.stationCode : null,
    employeeId: input.employeeId ? Number(input.employeeId) : null,
    shiftType: input.shiftType && input.shiftType !== 'ALL' ? input.shiftType : null,
    channelCode: input.channelCode && input.channelCode !== 'ALL' ? input.channelCode : null,
    scope: input.scope === 'INCLUDE_SYNTHETIC' ? 'INCLUDE_SYNTHETIC' : 'ACTUAL_ONLY',
  };
}

function synthClause(alias: string | null, scope: P1DataScope) {
  const col = alias ? `${alias}.is_synthetic` : 'is_synthetic';
  return scope === 'INCLUDE_SYNTHETIC' ? '1=1' : `COALESCE(${col}, 0) = 0`;
}

export function getKpiCatalog() {
  return db.prepare(`SELECT * FROM p1_kpi_definitions WHERE active = 1 ORDER BY domain ASC, kpi_code ASC`).all();
}

export function upsertKpiDefinition(input: {
  kpi_code: string;
  target_value?: number;
  warning_threshold?: number;
  critical_threshold?: number;
  owner_role?: string;
}) {
  db.prepare(`
    UPDATE p1_kpi_definitions
    SET target_value = COALESCE(?, target_value),
        warning_threshold = COALESCE(?, warning_threshold),
        critical_threshold = COALESCE(?, critical_threshold),
        owner_role = COALESCE(?, owner_role),
        updated_at = datetime('now')
    WHERE kpi_code = ?
  `).run(
    input.target_value ?? null,
    input.warning_threshold ?? null,
    input.critical_threshold ?? null,
    input.owner_role ?? null,
    input.kpi_code
  );
  return db.prepare(`SELECT * FROM p1_kpi_definitions WHERE kpi_code = ?`).get(input.kpi_code);
}

export function getFilterOptions() {
  const outlets = db.prepare(`SELECT id, code, name, city, COALESCE(region, 'Jabodetabek') as region, status FROM outlets ORDER BY id ASC`).all();
  const regions = db.prepare(`SELECT DISTINCT COALESCE(region, 'Jabodetabek') as region FROM outlets ORDER BY region ASC`).all() as Array<{ region: string }>;
  const categories = db.prepare(`SELECT DISTINCT category FROM products WHERE active = 1 ORDER BY category ASC`).all() as Array<{ category: string }>;
  const products = db.prepare(`SELECT id, sku, name, category, default_station_code FROM products WHERE active = 1 ORDER BY sku ASC`).all();
  const stations = db.prepare(`SELECT DISTINCT code, name FROM kitchen_stations WHERE active = 1 ORDER BY display_order ASC`).all();
  const employees = db.prepare(`SELECT id, code, name, role_title, outlet_id FROM employees WHERE status = 'ACTIVE' ORDER BY name ASC`).all();
  const channels = db.prepare(`SELECT code, name FROM sales_channels ORDER BY mix_pct DESC`).all();
  return {
    outlets,
    regions: regions.map((r) => r.region),
    categories: categories.map((c) => c.category),
    products,
    stations,
    employees,
    channels,
    shiftTypes: ['MORNING', 'AFTERNOON', 'NIGHT', 'PART_TIME'],
    datePresets: ['TODAY', 'YESTERDAY', 'THIS_WEEK', 'LAST_WEEK', 'THIS_MONTH', 'LAST_MONTH', 'QUARTER', 'YEAR', 'CUSTOM'],
  };
}

export function computeCommandCenterKpis(rawFilters: P1FilterInput = {}) {
  const filters = normalizeP1Filters(rawFilters);
  const { startDate, endDate, outletId, region, category, productId, stationCode, employeeId, shiftType, channelCode, scope } = filters;

  // Resolve allowed outlets based on outletId + region filter
  const allOutlets = db
    .prepare(`SELECT id, code, name, city, COALESCE(region, 'Jabodetabek') as region, status, operating_days_month FROM outlets ORDER BY id ASC`)
    .all() as Array<{ id: number; code: string; name: string; city: string; region: string; status: string; operating_days_month: number }>;

  const matchingOutlets = allOutlets.filter((o) => {
    if (outletId && o.id !== outletId) return false;
    if (region && o.region !== region) return false;
    return true;
  });
  const allowedOutletIds = matchingOutlets.map((o) => o.id);
  const outletPlaceholders = allowedOutletIds.length > 0 ? allowedOutletIds.map(() => '?').join(',') : '-1';

  // 1. BUSINESS OPERATIONS DOMAIN (Strict aggregate numerator / aggregate denominator)
  const itemCond: string[] = [
    `so.order_status NOT IN ('CANCELLED', 'REFUNDED')`,
    `so.payment_status IN ('PAID', 'PARTIAL', 'PARTIALLY_REFUNDED')`,
    `COALESCE(substr(so.completed_at, 1, 10), substr(so.created_at, 1, 10)) BETWEEN ? AND ?`,
    `so.outlet_id IN (${outletPlaceholders})`,
    synthClause('so', scope),
  ];
  const itemParams: unknown[] = [startDate, endDate, ...allowedOutletIds];
  if (channelCode) { itemCond.push('so.channel_code = ?'); itemParams.push(channelCode); }
  if (productId) { itemCond.push('soi.product_id = ?'); itemParams.push(productId); }
  if (category) { itemCond.push('p.category = ?'); itemParams.push(category); }
  if (stationCode) { itemCond.push('p.default_station_code = ?'); itemParams.push(stationCode); }

  const soAgg = db
    .prepare(
      `SELECT COUNT(DISTINCT so.id) as order_count,
              COALESCE(SUM(soi.line_net_idr), 0) as net_sales_idr,
              COALESCE(SUM(soi.line_gross_idr), 0) as gross_sales_idr,
              COALESCE(SUM(soi.discount_idr), 0) as discount_idr,
              COALESCE(SUM(soi.qty), 0) as units_sold
       FROM sales_order_items soi
       JOIN sales_orders so ON soi.order_id = so.id
       JOIN products p ON soi.product_id = p.id
       WHERE ${itemCond.join(' AND ')}`
    )
    .get(...itemParams) as { order_count: number; net_sales_idr: number; gross_sales_idr: number; discount_idr: number; units_sold: number };

  const legCond: string[] = [
    `pt.status = 'COMPLETED'`,
    `pt.tx_date BETWEEN ? AND ?`,
    `pt.outlet_id IN (${outletPlaceholders})`,
    `NOT EXISTS (SELECT 1 FROM sales_orders so WHERE pt.tx_number LIKE so.order_number || '%')`,
    synthClause('pt', scope),
  ];
  const legParams: unknown[] = [startDate, endDate, ...allowedOutletIds];
  if (channelCode) { legCond.push('pt.channel_code = ?'); legParams.push(channelCode); }
  if (productId) { legCond.push('pt.product_id = ?'); legParams.push(productId); }
  if (category) { legCond.push('p.category = ?'); legParams.push(category); }
  if (stationCode) { legCond.push('p.default_station_code = ?'); legParams.push(stationCode); }

  const legAgg = db
    .prepare(
      `SELECT COUNT(*) as order_count,
              COALESCE(SUM(pt.net_amount_idr), 0) as net_sales_idr,
              COALESCE(SUM(pt.gross_amount_idr), 0) as gross_sales_idr,
              COALESCE(SUM(pt.discount_idr), 0) as discount_idr,
              COALESCE(SUM(pt.qty), 0) as units_sold
       FROM pos_transactions pt
       JOIN products p ON pt.product_id = p.id
       WHERE ${legCond.join(' AND ')}`
    )
    .get(...legParams) as { order_count: number; net_sales_idr: number; gross_sales_idr: number; discount_idr: number; units_sold: number };

  const totalOrders = Number(soAgg.order_count || 0) + Number(legAgg.order_count || 0);
  const netSalesIdr = Math.round(Number(soAgg.net_sales_idr || 0) + Number(legAgg.net_sales_idr || 0));
  const grossSalesIdr = Math.round(Number(soAgg.gross_sales_idr || 0) + Number(legAgg.gross_sales_idr || 0));
  const discountIdr = Math.round(Number(soAgg.discount_idr || 0) + Number(legAgg.discount_idr || 0));
  const unitsSold = Number(soAgg.units_sold || 0) + Number(legAgg.units_sold || 0);
  const aovIdr = totalOrders > 0 ? Math.round(netSalesIdr / totalOrders) : 0;

  const kdsOverview = getKdsCommandOverview(outletId ?? null, stationCode ?? null);

  // 2. PRODUCTION DOMAIN (P1 Production Plans + Existing KDS Production Batches)
  const planAgg = db
    .prepare(
      `SELECT COALESCE(SUM(ppi.recommended_qty), 0) as recommended_qty,
              COALESCE(SUM(ppi.manager_adjusted_qty), 0) as planned_qty,
              COALESCE(SUM(ppi.produced_good_qty), 0) as good_qty,
              COALESCE(SUM(ppi.rejected_qty), 0) as rejected_qty
       FROM p1_production_plan_items ppi
       JOIN p1_production_plans pp ON ppi.plan_id = pp.id
       WHERE pp.outlet_id IN (${outletPlaceholders})
         AND pp.plan_date BETWEEN ? AND ?
         ${productId ? 'AND ppi.product_id = ?' : ''}
         ${stationCode ? 'AND ppi.station_code = ?' : ''}`
    )
    .get(...allowedOutletIds, startDate, endDate, ...(productId ? [productId] : []), ...(stationCode ? [stationCode] : [])) as {
    recommended_qty: number;
    planned_qty: number;
    good_qty: number;
    rejected_qty: number;
  };

  const legacyProdAgg = db
    .prepare(
      `SELECT COALESCE(SUM(planned_qty), 0) as planned_qty,
              COALESCE(SUM(actual_output_qty), 0) as actual_qty,
              COALESCE(SUM(waste_qty), 0) as waste_qty,
              COUNT(*) as order_count
       FROM production_orders
       WHERE outlet_id IN (${outletPlaceholders})
         AND scheduled_date BETWEEN ? AND ?
         ${productId ? 'AND product_id = ?' : ''}`
    )
    .get(...allowedOutletIds, startDate, endDate, ...(productId ? [productId] : [])) as {
    planned_qty: number;
    actual_qty: number;
    waste_qty: number;
    order_count: number;
  };

  const totalPlannedProd = Number(planAgg.planned_qty || 0) + Number(legacyProdAgg.planned_qty || 0);
  const totalGoodProd = Number(planAgg.good_qty || 0) + Number(legacyProdAgg.actual_qty || 0);
  const totalRejectedProd = Number(planAgg.rejected_qty || 0) + Number(legacyProdAgg.waste_qty || 0);
  const planAdherencePct = totalPlannedProd > 0 ? Number(((totalGoodProd / totalPlannedProd) * 100).toFixed(1)) : 100;
  const prodEfficiencyPct = totalGoodProd + totalRejectedProd > 0
    ? Number(((totalGoodProd / (totalGoodProd + totalRejectedProd)) * 100).toFixed(1))
    : 100;

  const schedCap = db
    .prepare(
      `SELECT COUNT(*) as slot_count,
              COALESCE(AVG(utilization_pct), 0) as avg_util,
              SUM(CASE WHEN is_bottleneck = 1 THEN 1 ELSE 0 END) as bottleneck_count
       FROM p1_production_schedules
       WHERE outlet_id IN (${outletPlaceholders})
         AND schedule_date BETWEEN ? AND ?
         ${stationCode ? 'AND station_code = ?' : ''}
         ${shiftType ? 'AND shift_type = ?' : ''}`
    )
    .get(...allowedOutletIds, startDate, endDate, ...(stationCode ? [stationCode] : []), ...(shiftType ? [shiftType] : [])) as {
    slot_count: number;
    avg_util: number;
    bottleneck_count: number;
  };
  const stationUtilizationPct = schedCap.slot_count > 0 ? Number(schedCap.avg_util.toFixed(1)) : kdsOverview.kpis.stationUtilizationPct;

  // 3. WORKFORCE DOMAIN
  const shiftCond = [
    `sa.outlet_id IN (${outletPlaceholders})`,
    `sa.shift_date BETWEEN ? AND ?`,
    `sa.status IN ('SCHEDULED','SWAPPED','COMPLETED')`,
    synthClause('sa', scope),
  ];
  const shiftParams: unknown[] = [...allowedOutletIds, startDate, endDate];
  if (employeeId) { shiftCond.push('sa.employee_id = ?'); shiftParams.push(employeeId); }
  if (shiftType) { shiftCond.push('sa.shift_type = ?'); shiftParams.push(shiftType); }

  const shiftAgg = db
    .prepare(
      `SELECT COUNT(*) as shift_count,
              COUNT(DISTINCT sa.employee_id) as scheduled_headcount,
              COALESCE(SUM(sa.scheduled_hours), 0) as scheduled_hours,
              COALESCE(SUM(sa.scheduled_hours * sa.hourly_rate_idr), 0) as est_labor_cost_idr
       FROM shift_assignments sa
       WHERE ${shiftCond.join(' AND ')}`
    )
    .get(...shiftParams) as { shift_count: number; scheduled_headcount: number; scheduled_hours: number; est_labor_cost_idr: number };

  const attAgg = db
    .prepare(
      `SELECT COALESCE(SUM(worked_minutes), 0) / 60.0 as worked_hours,
              COALESCE(SUM(overtime_minutes), 0) / 60.0 as overtime_hours
       FROM attendance_records
       WHERE outlet_id IN (${outletPlaceholders})
         AND attendance_date BETWEEN ? AND ?
         ${employeeId ? 'AND employee_id = ?' : ''}
         AND ${synthClause(null, scope)}`
    )
    .get(...allowedOutletIds, startDate, endDate, ...(employeeId ? [employeeId] : [])) as { worked_hours: number; overtime_hours: number };

  const laborHours = Number(attAgg.worked_hours || 0) > 0 ? Number(attAgg.worked_hours) : Number(shiftAgg.scheduled_hours || 0);
  const overtimePct = laborHours > 0 ? Number(((Number(attAgg.overtime_hours || 0) / laborHours) * 100).toFixed(1)) : 0;
  const salesPerLaborHourIdr = laborHours > 0 ? Math.round(netSalesIdr / laborHours) : 0;
  const ordersPerLaborHour = laborHours > 0 ? Number((totalOrders / laborHours).toFixed(2)) : 0;
  const unitsPerLaborHour = laborHours > 0 ? Number((unitsSold / laborHours).toFixed(2)) : 0;
  const estLaborCostIdr = Math.round(Number(shiftAgg.est_labor_cost_idr || 0));
  const laborCostPct = netSalesIdr > 0 ? Number(((estLaborCostIdr / netSalesIdr) * 100).toFixed(2)) : 0;

  // 4. INVENTORY & WASTE DOMAIN
  const foodCostOverview = getFoodCostVarianceOverview({
    outletId: outletId ?? null,
    startDate,
    endDate,
    scope: scope === 'INCLUDE_SYNTHETIC' ? 'INCLUDE_SYNTHETIC' : 'ACTUAL_ONLY',
  });

  const yieldAgg = db
    .prepare(
      `SELECT COALESCE(SUM(expected_output_qty), 0) as expected_qty,
              COALESCE(SUM(actual_output_qty), 0) as actual_qty,
              COALESCE(SUM(variance_cost_idr), 0) as variance_cost_idr,
              COUNT(*) as sample_count
       FROM p1_yield_measurements
       WHERE outlet_id IN (${outletPlaceholders})
         AND measurement_date BETWEEN ? AND ?
         ${productId ? 'AND product_id = ?' : ''}`
    )
    .get(...allowedOutletIds, startDate, endDate, ...(productId ? [productId] : [])) as {
    expected_qty: number;
    actual_qty: number;
    variance_cost_idr: number;
    sample_count: number;
  };
  const kitchenYieldPct = yieldAgg.expected_qty > 0 ? Number(((yieldAgg.actual_qty / yieldAgg.expected_qty) * 100).toFixed(2)) : 100;

  const invAlertStats = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ingredients WHERE current_stock <= reorder_point OR kitchen_outage = 1) as low_stock_count,
         (SELECT COUNT(*) FROM inventory_batches WHERE batch_status IN ('EXPIRING_SOON', 'EXPIRED') AND qty_available > 0) as expiring_batch_count`
    )
    .get() as { low_stock_count: number; expiring_batch_count: number };

  const approvedWasteIdr = Math.round(foodCostOverview.summary.waste_cost_idr || 0);
  const actualCogsIdr = Math.round(foodCostOverview.summary.actual_cogs_with_ppv_idr || 0);
  const theoreticalCogsIdr = Math.round(foodCostOverview.summary.theoretical_cogs_idr || 0);
  const foodCostDenominator = Math.max(actualCogsIdr, theoreticalCogsIdr);
  const wastePctOfFood = foodCostDenominator > 0 ? Number(((approvedWasteIdr / foodCostDenominator) * 100).toFixed(2)) : 0;

  // 5. COST & FINANCIAL CONTROL DOMAIN
  const budgetPeriodYm = endDate.slice(0, 7);
  const budgetRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_budget_idr), 0) as total_budget
       FROM financial_budgets
       WHERE period_ym = ? AND status IN ('APPROVED', 'LOCKED')
         ${outletId ? 'AND (outlet_id = ? OR outlet_id IS NULL)' : ''}`
    )
    .get(budgetPeriodYm, ...(outletId ? [outletId] : [])) as { total_budget: number };

  const expenseAgg = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN status IN ('APPROVED', 'RECORDED', 'PAID', 'POSTED', 'POSTED_TO_GL', 'RECONCILED') THEN total_idr ELSE 0 END), 0) as posted_idr,
              COALESCE(SUM(CASE WHEN status IN ('PENDING_APPROVAL', 'DOCUMENT_SUBMITTED', 'MANAGER_REVIEW', 'EXPENSE_REQUEST') THEN total_idr ELSE 0 END), 0) as committed_idr,
              COUNT(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 END) as pending_count
       FROM expense_requests
       WHERE outlet_id IN (${outletPlaceholders})
         AND expense_date BETWEEN ? AND ?`
    )
    .get(...allowedOutletIds, startDate, endDate) as { posted_idr: number; committed_idr: number; pending_count: number };

  const totalBudgetIdr = Math.round(Number(budgetRow.total_budget || 0));
  const totalUtilizedBudgetIdr = Math.round(Number(expenseAgg.posted_idr || 0) + Number(expenseAgg.committed_idr || 0));
  const budgetUtilizationPct = totalBudgetIdr > 0 ? Number(((totalUtilizedBudgetIdr / totalBudgetIdr) * 100).toFixed(1)) : 0;

  // 6. FORECASTING DOMAIN
  const latestRun = db
    .prepare(
      `SELECT fr.*, me.bias_pct
       FROM forecast_runs fr
       LEFT JOIN model_evaluations me ON me.run_id = fr.id
       WHERE fr.status IN ('COMPLETED', 'DRIFT_ALERT')
       ORDER BY fr.id DESC LIMIT 1`
    )
    .get() as { run_code: string; mape_pct: number; mae: number; rmse: number; bias_pct: number | null; status: string } | undefined;

  const pendingOpsPlans = (
    db.prepare(`SELECT COUNT(*) as c FROM p1_forecast_operational_plans WHERE decision_status = 'PENDING_APPROVAL'`).get() as { c: number }
  ).c;

  // Outlet-level trend / comparison series
  const byOutlet = matchingOutlets.map((o) => {
    const oSo = db
      .prepare(
        `SELECT COUNT(*) as orders, COALESCE(SUM(net_sales_idr), 0) as net_sales
         FROM sales_orders
         WHERE outlet_id = ? AND order_status NOT IN ('CANCELLED','REFUNDED') AND payment_status IN ('PAID','PARTIAL')
           AND COALESCE(substr(completed_at, 1, 10), substr(created_at, 1, 10)) BETWEEN ? AND ?
           AND ${synthClause(null, scope)}`
      )
      .get(o.id, startDate, endDate) as { orders: number; net_sales: number };
    const oLeg = db
      .prepare(
        `SELECT COUNT(*) as orders, COALESCE(SUM(net_amount_idr), 0) as net_sales
         FROM pos_transactions
         WHERE outlet_id = ? AND status = 'COMPLETED' AND tx_date BETWEEN ? AND ? AND ${synthClause(null, scope)}`
      )
      .get(o.id, startDate, endDate) as { orders: number; net_sales: number };
    const oWst = db
      .prepare(
        `SELECT COALESCE(SUM(wr.waste_cost_idr), 0) as waste_idr
         FROM waste_records wr JOIN warehouses w ON wr.warehouse_id = w.id
         WHERE COALESCE(wr.outlet_id, w.outlet_id) = ? AND wr.status = 'APPROVED'
           AND COALESCE(NULLIF(wr.waste_date,''), substr(wr.created_at,1,10)) BETWEEN ? AND ?`
      )
      .get(o.id, startDate, endDate) as { waste_idr: number };
    const rev = Math.round(Number(oSo.net_sales || 0) + Number(oLeg.net_sales || 0));
    const ords = Number(oSo.orders || 0) + Number(oLeg.orders || 0);
    return {
      outletId: o.id,
      code: o.code,
      name: o.name,
      region: o.region,
      orders: ords,
      netSalesIdr: rev,
      aovIdr: ords > 0 ? Math.round(rev / ords) : 0,
      wasteCostIdr: Math.round(Number(oWst.waste_idr || 0)),
    };
  });

  // Historical audited periods clearly separated for context
  const histPeriods = db
    .prepare(`SELECT period_ym, net_revenue_idr, food_cost_idr, labor_cost_idr, ebitda_idr, transactions FROM historical_actuals WHERE ${synthClause(null, scope)} ORDER BY period_ym ASC`)
    .all();

  const kpiCatalog = getKpiCatalog() as Array<{
    kpi_code: string;
    domain: string;
    kpi_name: string;
    unit: string;
    target_value: number;
    warning_threshold: number;
    critical_threshold: number;
    higher_is_better: number;
  }>;

  const liveValues: Record<string, number> = {
    'KPI-OPS-001': netSalesIdr,
    'KPI-OPS-002': kdsOverview.kpis.onTimeRatePct,
    'KPI-PRD-001': planAdherencePct,
    'KPI-PRD-002': stationUtilizationPct,
    'KPI-WKF-001': salesPerLaborHourIdr,
    'KPI-WKF-002': laborCostPct,
    'KPI-WST-001': wastePctOfFood,
    'KPI-WST-002': kitchenYieldPct,
    'KPI-CST-001': foodCostOverview.summary.actual_food_cost_pct,
    'KPI-CST-002': budgetUtilizationPct,
    'KPI-FCT-001': Number(latestRun?.mape_pct ?? 0),
    'KPI-BNC-001': Number(
      Math.max(
        40,
        Math.min(
          100,
          kdsOverview.kpis.onTimeRatePct * 0.35 +
            planAdherencePct * 0.25 +
            kitchenYieldPct * 0.2 +
            (100 - Math.min(50, wastePctOfFood * 5)) * 0.2
        )
      ).toFixed(1)
    ),
  };

  const evaluatedKpis = kpiCatalog.map((def) => {
    const val = liveValues[def.kpi_code] ?? 0;
    let status: 'HEALTHY' | 'WARNING' | 'CRITICAL' = 'HEALTHY';
    if (def.higher_is_better === 1) {
      if (val < def.critical_threshold && (def.kpi_code !== 'KPI-OPS-001' || totalOrders > 0)) status = 'CRITICAL';
      else if (val < def.warning_threshold && (def.kpi_code !== 'KPI-OPS-001' || totalOrders > 0)) status = 'WARNING';
    } else {
      if (val > def.critical_threshold) status = 'CRITICAL';
      else if (val > def.warning_threshold) status = 'WARNING';
    }
    return {
      ...def,
      currentValue: val,
      status,
    };
  });

  return {
    filters,
    dataSeparationNotice:
      'Live Operational POS & Ledger KPIs cover the selected filter range; Audited Historical Financials (historical_actuals) and Modeled Forecasts are reported separately.',
    domains: {
      businessOperations: {
        netSalesIdr,
        grossSalesIdr,
        discountIdr,
        totalOrders,
        unitsSold,
        aovIdr,
        fulfillmentRatePct: kdsOverview.kpis.onTimeRatePct,
        avgPrepSec: kdsOverview.kpis.avgPrepSec,
        delayedTickets: kdsOverview.kpis.delayedCount,
      },
      production: {
        totalPlannedQty: totalPlannedProd,
        totalGoodQty: totalGoodProd,
        totalRejectedQty: totalRejectedProd,
        planAdherencePct,
        productionEfficiencyPct: prodEfficiencyPct,
        stationUtilizationPct,
        bottleneckCount: Number(schedCap.bottleneck_count || 0),
        bottleneckStation: kdsOverview.bottleneckStation?.code ?? 'NONE',
      },
      workforce: {
        scheduledHeadcount: Number(shiftAgg.scheduled_headcount || 0),
        laborHours: Number(laborHours.toFixed(1)),
        overtimePct,
        salesPerLaborHourIdr,
        ordersPerLaborHour,
        unitsPerLaborHour,
        estLaborCostIdr,
        laborCostPct,
      },
      inventoryWaste: {
        approvedWasteCostIdr: approvedWasteIdr,
        pendingWasteCostIdr: Math.round(foodCostOverview.summary.pending_waste_cost_idr || 0),
        wastePctOfFood,
        kitchenYieldPct,
        lowStockCount: invAlertStats.low_stock_count,
        expiringBatchCount: invAlertStats.expiring_batch_count,
      },
      costFinancial: {
        theoreticalCogsIdr,
        actualCogsIdr,
        foodCostVarianceIdr: Math.round(foodCostOverview.summary.total_variance_idr || 0),
        actualFoodCostPct: foodCostOverview.summary.actual_food_cost_pct,
        theoreticalFoodCostPct: foodCostOverview.summary.theoretical_food_cost_pct,
        approvedBudgetIdr: totalBudgetIdr,
        postedExpenseIdr: Math.round(expenseAgg.posted_idr || 0),
        committedExpenseIdr: Math.round(expenseAgg.committed_idr || 0),
        budgetUtilizationPct,
        pendingExpenseApprovals: Number(expenseAgg.pending_count || 0),
      },
      forecasting: {
        latestRunCode: latestRun?.run_code ?? 'NOT_RUN',
        wapeOrMapePct: Number(latestRun?.mape_pct ?? 0),
        biasPct: Number(latestRun?.bias_pct ?? 0),
        driftStatus: latestRun?.status ?? 'PENDING',
        pendingOpsPlans,
      },
    },
    evaluatedKpis,
    byOutlet,
    historicalAuditedPeriods: histPeriods,
  };
}
