import { db } from '../../db.ts';
import {
  createSeededRng,
  sampleNormal,
  sampleLogNormal,
  sampleBeta,
  buildParetoCdf,
  buildWeightedCdf,
  sampleCdfIndex,
  type ActiveJobState,
  type SyntheticScenario,
} from '../../syntheticEngine.ts';
import {
  getIndustryTemplateById,
  type IndustryTemplateDefinition,
  type ValidChannelCode,
} from './industryTemplates.ts';

export type GenerationMode =
  | 'FULL_BUSINESS'
  | 'MASTER_ONLY'
  | 'TRANSACTIONAL_ONLY'
  | 'SELECTED_HUBS'
  | 'PERFORMANCE_STRESS'
  | 'CUSTOM_SCENARIO';

export type HubScopeKey =
  | 'ASSUMPTION_HUB'
  | 'POS_COMMERCIAL'
  | 'KDS_KITCHEN'
  | 'INVENTORY_BOM'
  | 'PROCUREMENT'
  | 'WORKFORCE_PAYROLL'
  | 'FINANCE_GL'
  | 'TAX_TREASURY'
  | 'CRM_LOYALTY'
  | 'BI_FORECAST';

export interface CustomShockInput {
  shock_code?: string;
  shock_name: string;
  start_date: string;
  end_date: string;
  affected_domain:
    | 'INGREDIENT_COST'
    | 'SALES_VOLUME'
    | 'PAYROLL'
    | 'RENT'
    | 'DELIVERY_COMMISSION'
    | 'SUPPLIER_DELAY'
    | 'WASTE_RATE'
    | 'OUTLET_DOWNTIME'
    | 'PAYMENT_FAILURE'
    | 'CUSTOMER_CHURN';
  affected_entities?: string;
  impact_magnitude_pct: number;
  recovery_behavior: 'IMMEDIATE' | 'GRADUAL_LINEAR' | 'PERSISTENT';
}

export interface UniversalSimConfig {
  templateId: string;
  datasetName?: string;
  generationMode: GenerationMode;
  selectedHubs?: HubScopeKey[];
  targetPrimaryTx: number;
  startDate: string;
  endDate: string;
  outletCount: number;
  centralKitchenEnabled?: boolean;
  scenario: SyntheticScenario;
  seed: number;
  chunkSize?: number;
  seasonalityStrength?: number;
  trendAnnualPct?: number;
  inflationPct?: number;
  discountRateAvg?: number;
  wasteMultiplier?: number;
  refundRate?: number;
  cancellationRate?: number;
  enableShocks?: boolean;
  customShocks?: CustomShockInput[];
  applyProfileToOrg?: boolean;
  replaceExistingSyntheticForTemplate?: boolean;
}

export interface SimulationImpactEstimate {
  templateId: string;
  templateName: string;
  generationMode: GenerationMode;
  estimatedPrimaryTx: number;
  estimatedTotalDbRows: number;
  estimatedMasterRows: number;
  estimatedTransactionalRows: number;
  estimatedGlLines: number;
  estimatedRuntimeSec: number;
  estimatedDbSizeKb: number;
  outletsPlanned: number;
  monthsSpan: number;
}

interface MasterRefs {
  template: IndustryTemplateDefinition;
  outlets: Array<{
    id: number;
    code: string;
    name: string;
    city: string;
    region: string;
    status: string;
    warehouseId: number;
    monthlyRent: number;
    monthlyUtilities: number;
    monthlyMarketing: number;
    stations: Array<{ id: number; code: string; station_type: string }>;
  }>;
  centralWarehouseId: number | null;
  products: Array<{
    id: number;
    sku: string;
    name: string;
    category: string;
    selling_price_idr: number;
    product_mix_pct: number;
    packaging_cost_idr: number;
    default_station_code: string;
    prep_time_min: number;
    cook_time_min: number;
    unitBomCostIdr: number;
    recipeLines: Array<{
      ingredientId: number;
      ingredientCode: string;
      qtyPerUnit: number;
      yieldPct: number;
      unitCostIdr: number;
      effectiveQty: number;
    }>;
  }>;
  ingredients: Array<{
    id: number;
    code: string;
    name: string;
    unit: string;
    unit_cost_idr: number;
    waste_rate_pct: number;
  }>;
  suppliers: Array<{ id: number; code: string; name: string; lead_time_days: number }>;
  employees: Array<{ id: number; code: string; name: string; outlet_id: number; base_salary_idr: number }>;
  customers: Array<{ id: number; customer_code: string; name: string; loyalty_account_id: number; preferred_outlet_id: number }>;
  channels: IndustryTemplateDefinition['commercial']['channels'];
  promotions: IndustryTemplateDefinition['commercial']['promotions'];
  acctMap: Record<string, number>;
  cashAccounts: Array<{ id: number; account_code: string; gl_account_code: string }>;
  masterRowsInserted: number;
}

const ALL_HUB_SCOPES: HubScopeKey[] = [
  'ASSUMPTION_HUB',
  'POS_COMMERCIAL',
  'KDS_KITCHEN',
  'INVENTORY_BOM',
  'PROCUREMENT',
  'WORKFORCE_PAYROLL',
  'FINANCE_GL',
  'TAX_TREASURY',
  'CRM_LOYALTY',
  'BI_FORECAST',
];

const universalJobs = new Map<string, ActiveJobState>();
const universalResumeHandlers = new Map<string, () => void>();

// Hook set after industryValidationService loads to avoid circular import
let postCompleteValidator: ((batchId: string) => { qualityScore: number; reconciliation: Record<string, unknown> }) | null = null;
export function registerPostCompleteValidator(
  fn: (batchId: string) => { qualityScore: number; reconciliation: Record<string, unknown> }
) {
  postCompleteValidator = fn;
}

const INDONESIAN_CITIES = [
  { city: 'Jakarta Selatan', district: 'Senopati', region: 'Jabodetabek', lat: -6.2297, lng: 106.8115 },
  { city: 'Jakarta Pusat', district: 'Menteng', region: 'Jabodetabek', lat: -6.1944, lng: 106.8294 },
  { city: 'Tangerang', district: 'BSD City', region: 'Jabodetabek', lat: -6.3019, lng: 106.6524 },
  { city: 'Bandung', district: 'Dago', region: 'Jawa Barat', lat: -6.8851, lng: 107.6138 },
  { city: 'Surabaya', district: 'Tunjungan', region: 'Jawa Timur', lat: -7.2623, lng: 112.7377 },
  { city: 'Jakarta Barat', district: 'Puri Indah', region: 'Jabodetabek', lat: -6.1872, lng: 106.7335 },
  { city: 'Bekasi', district: 'Summarecon', region: 'Jabodetabek', lat: -6.2255, lng: 107.0012 },
  { city: 'Medan', district: 'Polonia', region: 'Sumatera Utara', lat: 3.5752, lng: 98.6722 },
  { city: 'Semarang', district: 'Simpang Lima', region: 'Jawa Tengah', lat: -6.9904, lng: 110.4229 },
  { city: 'Yogyakarta', district: 'Sleman', region: 'DIY', lat: -7.7755, lng: 110.3749 },
  { city: 'Denpasar', district: 'Seminyak', region: 'Bali', lat: -8.6913, lng: 115.1682 },
  { city: 'Makassar', district: 'Panakkukang', region: 'Sulawesi Selatan', lat: -5.1583, lng: 119.4437 },
];

const FIRST_NAMES = ['Aditya', 'Bima', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hana', 'Ilham', 'Jihan', 'Kevin', 'Laras', 'Mega', 'Nadia', 'Oscar', 'Putri', 'Raka', 'Sari', 'Taufik', 'Vina'];
const LAST_NAMES = ['Pratama', 'Wijaya', 'Santoso', 'Kusuma', 'Permata', 'Saputra', 'Hartono', 'Lestari', 'Nugroho', 'Utami', 'Gunawan', 'Rahmawati', 'Hidayat', 'Suryani', 'Setiawan'];

function buildDateRange(startDate: string, endDate: string): string[] {
  const s = new Date(`${startDate}T00:00:00Z`);
  const e = new Date(`${endDate}T00:00:00Z`);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) {
    throw new Error(`Invalid date range: ${startDate} .. ${endDate}`);
  }
  const dates: string[] = [];
  const cur = new Date(s);
  while (cur <= e && dates.length <= 1850) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

function resolveHubMask(config: UniversalSimConfig): Set<HubScopeKey> {
  if (config.generationMode === 'MASTER_ONLY') {
    return new Set(['ASSUMPTION_HUB']);
  }
  if (config.generationMode === 'SELECTED_HUBS' && config.selectedHubs && config.selectedHubs.length > 0) {
    const s = new Set<HubScopeKey>(config.selectedHubs);
    s.add('POS_COMMERCIAL');
    return s;
  }
  return new Set(ALL_HUB_SCOPES);
}

function getScenarioProfile(scenario: SyntheticScenario) {
  switch (scenario) {
    case 'BULL':
      return { volMult: 1.24, priceMult: 1.04, wasteMult: 0.90, trendBias: 0.14 };
    case 'BEAR':
      return { volMult: 0.78, priceMult: 0.96, wasteMult: 1.18, trendBias: -0.09 };
    case 'STRESS':
      return { volMult: 0.72, priceMult: 0.94, wasteMult: 1.45, trendBias: -0.14 };
    case 'RECOVERY':
      return { volMult: 1.04, priceMult: 1.01, wasteMult: 1.05, trendBias: 0.18 };
    default:
      return { volMult: 1.0, priceMult: 1.0, wasteMult: 1.0, trendBias: 0.06 };
  }
}

interface DayMultipliers {
  volumeMult: number;
  priceMult: number;
  cogsMult: number;
  wasteMult: number;
  payrollMult: number;
  downtimeClosed: boolean;
}

function computeDayModifiers(
  dateStr: string,
  dayIdx: number,
  totalDays: number,
  config: UniversalSimConfig,
  tpl: IndustryTemplateDefinition,
  shocks: CustomShockInput[]
): DayMultipliers {
  const scen = getScenarioProfile(config.scenario);
  const dt = new Date(`${dateStr}T00:00:00Z`);
  const dow = dt.getUTCDay();
  const dom = dt.getUTCDate();
  const seasonality = config.seasonalityStrength ?? tpl.simulation_defaults.seasonality_strength ?? 0.72;
  const weekendBoost = dow === 5 || dow === 6 || dow === 0 ? 1 + 0.30 * seasonality : 1 - 0.10 * seasonality;
  const paydayBoost = dom >= 25 || dom <= 4 ? 1 + 0.15 * seasonality : 1.0;

  const progress = totalDays > 1 ? dayIdx / (totalDays - 1) : 0;
  const annualTrend = (config.trendAnnualPct ?? tpl.simulation_defaults.growth_rate_annual_pct) / 100;
  const years = totalDays / 365;
  let scenarioCurve = 1 + (annualTrend + scen.trendBias) * years * progress;
  if (config.scenario === 'RECOVERY') {
    scenarioCurve = progress < 0.35 ? 0.74 + progress * 0.35 : 0.86 + (progress - 0.35) * 0.60;
  } else if (config.scenario === 'STRESS') {
    const dip = Math.exp(-Math.pow((progress - 0.52) / 0.18, 2));
    scenarioCurve *= 1 - 0.38 * dip;
  }

  let volMult = Math.max(0.15, weekendBoost * paydayBoost * scenarioCurve * scen.volMult);
  let priceMult = scen.priceMult * (1 + ((config.inflationPct ?? tpl.simulation_defaults.inflation_pct) / 100) * years * progress);
  let cogsMult = 1 + ((config.inflationPct ?? tpl.simulation_defaults.inflation_pct) / 100) * years * progress;
  let wasteMult = scen.wasteMult * (config.wasteMultiplier ?? tpl.simulation_defaults.waste_multiplier ?? 1);
  let payrollMult = 1.0;
  let downtimeClosed = false;

  if (config.enableShocks && shocks.length > 0) {
    const tCur = dt.getTime();
    for (const sh of shocks) {
      const tStart = new Date(`${sh.start_date}T00:00:00Z`).getTime();
      const tEnd = new Date(`${sh.end_date}T00:00:00Z`).getTime();
      if (isNaN(tStart) || isNaN(tEnd)) continue;

      let factor = 0;
      if (tCur >= tStart && tCur <= tEnd) {
        factor = 1;
      } else if (tCur > tEnd) {
        if (sh.recovery_behavior === 'PERSISTENT') factor = 0.65;
        else if (sh.recovery_behavior === 'GRADUAL_LINEAR') {
          const daysPast = (tCur - tEnd) / 86400000;
          factor = Math.max(0, 1 - daysPast / 30);
        }
      }

      if (factor > 0) {
        const mag = (sh.impact_magnitude_pct / 100) * factor;
        switch (sh.affected_domain) {
          case 'SALES_VOLUME':
          case 'CUSTOMER_CHURN':
            volMult *= Math.max(0.1, 1 + mag);
            break;
          case 'INGREDIENT_COST':
            cogsMult *= Math.max(0.4, 1 + mag);
            break;
          case 'WASTE_RATE':
            wasteMult *= Math.max(0.4, 1 + mag);
            break;
          case 'PAYROLL':
            payrollMult *= Math.max(0.5, 1 + mag);
            break;
          case 'OUTLET_DOWNTIME':
            if (factor > 0.7 && Math.abs(sh.impact_magnitude_pct) >= 80) downtimeClosed = true;
            else volMult *= Math.max(0.05, 1 + mag);
            break;
          default:
            break;
        }
      }
    }
  }

  return {
    volumeMult: Math.max(0.05, volMult),
    priceMult: Math.max(0.5, priceMult),
    cogsMult: Math.max(0.5, cogsMult),
    wasteMult: Math.max(0.5, wasteMult),
    payrollMult: Math.max(0.6, payrollMult),
    downtimeClosed,
  };
}

export function estimateSimulationImpact(config: UniversalSimConfig): SimulationImpactEstimate {
  const tpl = getIndustryTemplateById(config.templateId);
  const dates = buildDateRange(config.startDate, config.endDate);
  const monthsSpan = Math.max(1, Math.round(dates.length / 30));
  const outlets = Math.max(1, Math.min(100, Math.floor(config.outletCount || tpl.business_profile.outlet_count || 5)));

  if (config.generationMode === 'MASTER_ONLY') {
    const masterRows = outlets * 12 + tpl.commercial.products.length + tpl.inventory.ingredients.length * 2 + 45;
    return {
      templateId: tpl.template_id,
      templateName: tpl.template_name,
      generationMode: config.generationMode,
      estimatedPrimaryTx: 0,
      estimatedTotalDbRows: masterRows,
      estimatedMasterRows: masterRows,
      estimatedTransactionalRows: 0,
      estimatedGlLines: 0,
      estimatedRuntimeSec: 0.4,
      estimatedDbSizeKb: Math.round(masterRows * 0.45),
      outletsPlanned: outlets,
      monthsSpan,
    };
  }

  const targetTx = Math.max(100, Math.floor(config.targetPrimaryTx || 5000));
  const detailRatio = targetTx <= 15000 ? 1 : Math.min(1, 5000 / targetTx);
  const masterRows = outlets * 14 + tpl.commercial.products.length * 2 + tpl.inventory.ingredients.length * 3 + 55;
  const detailRows = Math.round(targetTx * detailRatio * 4.4); // sales_orders + items + payments + kds + items
  const posAndInvRows = Math.round(targetTx * 1.18) + monthsSpan * outlets * 28;
  const glLines = monthsSpan * outlets * 18;
  const totalRows = masterRows + detailRows + posAndInvRows + glLines;
  const estSec = Math.max(0.5, Number((totalRows / 22000).toFixed(1)));

  return {
    templateId: tpl.template_id,
    templateName: tpl.template_name,
    generationMode: config.generationMode,
    estimatedPrimaryTx: targetTx,
    estimatedTotalDbRows: totalRows,
    estimatedMasterRows: masterRows,
    estimatedTransactionalRows: detailRows + posAndInvRows,
    estimatedGlLines: glLines,
    estimatedRuntimeSec: estSec,
    estimatedDbSizeKb: Math.round(totalRows * 0.42),
    outletsPlanned: outlets,
    monthsSpan,
  };
}

function getAccountMap(): Record<string, number> {
  const rows = db.prepare(`SELECT id, account_code FROM chart_of_accounts`).all() as Array<{ id: number; account_code: string }>;
  const map: Record<string, number> = {};
  for (const r of rows) map[r.account_code] = r.id;
  return map;
}

function seedTemplateMasterEntities(
  batchId: string,
  batchTag: string,
  tpl: IndustryTemplateDefinition,
  config: UniversalSimConfig,
  rng: () => number
): MasterRefs {
  const hubMask = resolveHubMask(config);
  const acctMap = getAccountMap();
  const cashAccounts = db.prepare(`SELECT id, account_code, gl_account_code FROM cash_accounts WHERE is_active = 1`).all() as Array<{
    id: number;
    account_code: string;
    gl_account_code: string;
  }>;

  let masterRowsInserted = 0;

  // Optionally save custom shocks
  if (config.customShocks && config.customShocks.length > 0) {
    const insShock = db.prepare(`
      INSERT INTO synthetic_custom_shocks (
        shock_code, shock_name, start_date, end_date, affected_domain,
        affected_entities, impact_magnitude_pct, recovery_behavior, simulation_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(shock_code) DO UPDATE SET
        impact_magnitude_pct = excluded.impact_magnitude_pct,
        start_date = excluded.start_date,
        end_date = excluded.end_date
    `);
    config.customShocks.forEach((sh, idx) => {
      const code = sh.shock_code || `SHK-${batchTag}-${idx + 1}`;
      insShock.run(
        code,
        sh.shock_name,
        sh.start_date,
        sh.end_date,
        sh.affected_domain,
        sh.affected_entities || 'ALL',
        sh.impact_magnitude_pct,
        sh.recovery_behavior,
        tpl.version
      );
      masterRowsInserted++;
    });
  }

  // Ensure channels exist (non-destructive)
  const insChan = db.prepare(`
    INSERT OR IGNORE INTO sales_channels (code, name, mix_pct, commission_pct, payment_fee_pct, delivery_fee_idr, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  for (const ch of tpl.commercial.channels) {
    const r = insChan.run(ch.code, ch.name, ch.mix_pct, ch.commission_pct, ch.payment_fee_pct, ch.delivery_fee_idr, batchId);
    masterRowsInserted += r.changes;
  }

  const outCount = Math.max(1, Math.min(100, Math.floor(config.outletCount || tpl.business_profile.outlet_count || 5)));
  const outlets: MasterRefs['outlets'] = [];

  const insOutlet = db.prepare(`
    INSERT INTO outlets (
      code, name, city, opening_month, status, seating_capacity, kitchen_capacity_hourly,
      operating_days_month, ramp_up_months, mature_daily_tx, base_aov_idr, monthly_rent_idr,
      monthly_utilities_idr, monthly_marketing_idr, initial_capex_idr, is_central_kitchen_linked,
      manager_name, operating_hours, table_turnover, monthly_maintenance_idr, notes,
      latitude, longitude, address, district, brand_name, delivery_radius_km, region, floor_area_sqm,
      is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 4, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.2, 2800000, ?, ?, ?, ?, ?, ?, 4.5, ?, 115, 1, ?)
  `);
  const insWh = db.prepare(`
    INSERT INTO warehouses (code, name, warehouse_type, outlet_id, city, temperature_band, capacity_units, manager_name, active, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
  `);
  const insStation = db.prepare(`
    INSERT INTO kitchen_stations (outlet_id, code, name, station_type, capacity_slots, target_prep_sec, display_order, image_key, active, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
  `);

  let centralWarehouseId: number | null = null;
  if (config.centralKitchenEnabled !== false) {
    const ckCode = `WH-CK-${batchTag}`;
    const ckRes = insWh.run(
      ckCode,
      `${tpl.business_profile.company_name} Central Kitchen (${batchTag})`,
      'CENTRAL',
      null,
      'Jakarta Selatan',
      'Cold & Dry Hub (0-24C)',
      25000,
      'Central Commissary Lead',
      batchId
    );
    centralWarehouseId = Number(ckRes.lastInsertRowid);
    masterRowsInserted++;
  }

  for (let i = 0; i < outCount; i++) {
    const geo = INDONESIAN_CITIES[i % INDONESIAN_CITIES.length];
    const outCode = `OUT-${batchTag}-${String(i + 1).padStart(2, '0')}`;
    let status: 'ACTIVE' | 'RAMPING' | 'PLANNED' | 'CLOSED' = 'ACTIVE';
    if (outCount >= 4 && i === outCount - 1) status = 'RAMPING';
    if (outCount >= 8 && i === outCount - 2) status = 'RAMPING';
    if (outCount >= 12 && i === outCount - 1) status = 'PLANNED';

    const rentJitter = 0.9 + rng() * 0.22;
    const txJitter = 0.85 + rng() * 0.35;
    const rent = Math.round((tpl.financial.monthly_rent_base_idr * rentJitter) / 100000) * 100000;
    const util = Math.round((tpl.financial.monthly_utilities_base_idr * rentJitter) / 50000) * 50000;
    const mkt = tpl.financial.monthly_marketing_base_idr;
    const dailyTx = Math.round(tpl.simulation_defaults.default_daily_tx * txJitter);
    const mgrName = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`;

    const outRes = insOutlet.run(
      outCode,
      `${tpl.business_profile.company_name.split(' ')[0]} ${geo.district} #${i + 1}`,
      geo.city,
      status === 'RAMPING' ? 2 : status === 'PLANNED' ? 4 : 1,
      status,
      tpl.operational.seating_capacity,
      tpl.operational.kitchen_capacity_hourly,
      tpl.business_profile.operating_days_month || 30,
      dailyTx,
      tpl.simulation_defaults.base_aov_idr,
      rent,
      util,
      mkt,
      tpl.financial.startup_capex_per_outlet_idr,
      config.centralKitchenEnabled !== false ? 1 : 0,
      mgrName,
      tpl.business_profile.business_hours || '10:00 - 22:00',
      `Synthetic ${tpl.template_id} outlet`,
      geo.lat + (rng() - 0.5) * 0.02,
      geo.lng + (rng() - 0.5) * 0.02,
      `Jl. Utama ${geo.district} No. ${12 + i * 7}`,
      geo.district,
      tpl.business_profile.company_name,
      geo.region,
      batchId
    );
    const outletId = Number(outRes.lastInsertRowid);
    masterRowsInserted++;

    const whRes = insWh.run(
      `WH-${batchTag}-${String(i + 1).padStart(2, '0')}`,
      `${geo.district} Store Storage`,
      'OUTLET',
      outletId,
      geo.city,
      'Chiller & Dry (2-24C)',
      6000,
      mgrName,
      batchId
    );
    const warehouseId = Number(whRes.lastInsertRowid);
    masterRowsInserted++;

    const stations: Array<{ id: number; code: string; station_type: string }> = [];
    tpl.operational.stations.forEach((st, stIdx) => {
      const stRes = insStation.run(
        outletId,
        st.code,
        st.name,
        st.station_type,
        st.capacity_slots,
        tpl.operational.target_prep_sec,
        stIdx + 1,
        st.station_type.toLowerCase(),
        batchId
      );
      stations.push({ id: Number(stRes.lastInsertRowid), code: st.code, station_type: st.station_type });
      masterRowsInserted++;
    });

    outlets.push({
      id: outletId,
      code: outCode,
      name: `${tpl.business_profile.company_name.split(' ')[0]} ${geo.district} #${i + 1}`,
      city: geo.city,
      region: geo.region,
      status,
      warehouseId,
      monthlyRent: rent,
      monthlyUtilities: util,
      monthlyMarketing: mkt,
      stations,
    });
  }

  // Suppliers
  const insSupplier = db.prepare(`
    INSERT INTO suppliers (code, name, category, lead_time_days, rating, payment_terms_days, city, is_approved_vendor, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, ?, ?, 'Jakarta', 1, 1, ?)
  `);
  const suppliers: MasterRefs['suppliers'] = [];
  tpl.inventory.suppliers.forEach((sup, idx) => {
    const code = `${sup.code}-${batchTag}-${idx + 1}`;
    const res = insSupplier.run(code, sup.name, sup.category, sup.lead_time_days, sup.rating, sup.payment_terms_days, batchId);
    suppliers.push({ id: Number(res.lastInsertRowid), code, name: sup.name, lead_time_days: sup.lead_time_days });
    masterRowsInserted++;
  });

  // Ingredients + Opening Inventory Balances
  const insIng = db.prepare(`
    INSERT INTO ingredients (
      code, name, unit, unit_cost_idr, current_stock, reorder_point, safety_stock,
      waste_rate_pct, item_category, is_perishable, default_shelf_life_days,
      preferred_supplier_id, standard_cost_idr, purchase_unit, consumption_unit,
      latest_purchase_price_idr, storage_requirement, allergen_info, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insBal = db.prepare(`
    INSERT INTO inventory_balances (ingredient_id, warehouse_id, qty_on_hand, qty_reserved, avg_unit_cost_idr, total_value_idr)
    VALUES (?, ?, ?, 0, ?, ?)
  `);

  const ingByTplCode = new Map<string, { id: number; code: string; name: string; unit: string; unit_cost_idr: number; waste_rate_pct: number }>();
  const ingredients: MasterRefs['ingredients'] = [];
  tpl.inventory.ingredients.forEach((ing, idx) => {
    const ingCode = `${ing.code}-${batchTag}`;
    const openQtyPerWh = Math.max(ing.reorder_point * 2.5, 450);
    const totalInitStock = openQtyPerWh * outlets.length;
    const prefSup = suppliers[idx % suppliers.length]?.id || null;

    const res = insIng.run(
      ingCode,
      ing.name,
      ing.unit,
      ing.unit_cost_idr,
      totalInitStock,
      ing.reorder_point,
      ing.safety_stock,
      ing.waste_rate_pct,
      ing.item_category,
      ing.is_perishable,
      ing.shelf_life_days,
      prefSup,
      ing.unit_cost_idr,
      ing.unit,
      ing.unit,
      ing.unit_cost_idr,
      ing.storage_requirement,
      ing.allergen_info,
      batchId
    );
    const ingId = Number(res.lastInsertRowid);
    const ingObj = {
      id: ingId,
      code: ingCode,
      name: ing.name,
      unit: ing.unit,
      unit_cost_idr: ing.unit_cost_idr,
      waste_rate_pct: ing.waste_rate_pct,
    };
    ingByTplCode.set(ing.code, ingObj);
    ingredients.push(ingObj);
    masterRowsInserted++;

    for (const out of outlets) {
      insBal.run(ingId, out.warehouseId, openQtyPerWh, ing.unit_cost_idr, Math.round(openQtyPerWh * ing.unit_cost_idr));
      masterRowsInserted++;
    }
    if (centralWarehouseId) {
      insBal.run(ingId, centralWarehouseId, openQtyPerWh * 2, ing.unit_cost_idr, Math.round(openQtyPerWh * 2 * ing.unit_cost_idr));
      masterRowsInserted++;
    }
  });

  // Products + Recipes + Recipe Versions
  const insProd = db.prepare(`
    INSERT INTO products (
      sku, name, category, selling_price_idr, product_mix_pct, packaging_cost_idr,
      active, default_station_code, finished_goods_stock, kitchen_available, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 100, 1, 1, ?)
  `);
  const insRecipe = db.prepare(`
    INSERT INTO recipes (product_id, ingredient_id, qty_per_unit, yield_pct, recipe_version, standard_portion_g, effective_from, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, 'v1.0', ?, ?, 1, ?)
  `);
  const insRecVer = db.prepare(`
    INSERT INTO recipe_versions (
      product_id, version_code, effective_from, standard_portion_g, yield_pct,
      standard_food_cost_idr, packaging_cost_idr, approval_status, change_notes,
      created_by, approved_by, approved_at, recipe_code, recipe_name, batch_size_units,
      prep_time_min, cook_time_min, expected_yield_units, workflow_stage,
      direct_variable_cost_idr, is_synthetic, synthetic_batch_id
    ) VALUES (?, 'v1.0', ?, ?, ?, ?, ?, 'APPROVED', 'Calibrated industry template BOM', 'Industry Sim', 'Head Chef', datetime('now'), ?, ?, 1, ?, ?, 1, 'APPROVED', ?, 1, ?)
  `);
  const insRecVerItem = db.prepare(`
    INSERT INTO recipe_version_items (
      recipe_version_id, ingredient_id, qty_per_unit, yield_pct, standard_unit_cost_idr,
      line_standard_cost_idr, input_unit, prep_loss_pct, net_qty_per_unit
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const products: MasterRefs['products'] = [];
  for (const p of tpl.commercial.products) {
    const skuCode = `${p.sku}-${batchTag}`;
    const stationMatch = tpl.operational.stations.find((s) => s.station_type === p.default_station);
    const stationCode = stationMatch?.code || tpl.operational.stations[0]?.code || 'ST-ASM';

    const pRes = insProd.run(
      skuCode,
      p.name,
      p.category,
      p.selling_price_idr,
      p.product_mix_pct,
      p.packaging_cost_idr,
      stationCode,
      batchId
    );
    const productId = Number(pRes.lastInsertRowid);
    masterRowsInserted++;

    const rawLines = tpl.inventory.recipes[p.sku] || [];
    const resolvedLines: MasterRefs['products'][number]['recipeLines'] = [];
    let unitBomCostIdr = 0;
    let totalPortionG = 0;

    for (const rl of rawLines) {
      const ing = ingByTplCode.get(rl.ingredient_code);
      if (!ing) continue;
      const effectiveQty = rl.qty_per_unit / Math.max(0.05, rl.yield_pct / 100);
      const lineCost = Math.round(effectiveQty * ing.unit_cost_idr);
      unitBomCostIdr += lineCost;
      totalPortionG += rl.standard_portion_g || 100;

      insRecipe.run(productId, ing.id, rl.qty_per_unit, rl.yield_pct, rl.standard_portion_g || 100, config.startDate, batchId);
      masterRowsInserted++;

      resolvedLines.push({
        ingredientId: ing.id,
        ingredientCode: ing.code,
        qtyPerUnit: rl.qty_per_unit,
        yieldPct: rl.yield_pct,
        unitCostIdr: ing.unit_cost_idr,
        effectiveQty,
      });
    }

    const rvRes = insRecVer.run(
      productId,
      config.startDate,
      totalPortionG || 250,
      96,
      unitBomCostIdr,
      p.packaging_cost_idr,
      `RCP-${skuCode}`,
      `${p.name} Standard BOM`,
      p.prep_time_min,
      p.cook_time_min,
      unitBomCostIdr + p.packaging_cost_idr,
      batchId
    );
    const rvId = Number(rvRes.lastInsertRowid);
    masterRowsInserted++;

    for (const rl of resolvedLines) {
      const lineCost = Math.round(rl.effectiveQty * rl.unitCostIdr);
      insRecVerItem.run(
        rvId,
        rl.ingredientId,
        rl.qtyPerUnit,
        rl.yieldPct,
        rl.unitCostIdr,
        lineCost,
        'unit',
        Number((100 - rl.yieldPct).toFixed(2)),
        rl.effectiveQty
      );
      masterRowsInserted++;
    }

    products.push({
      id: productId,
      sku: skuCode,
      name: p.name,
      category: p.category,
      selling_price_idr: p.selling_price_idr,
      product_mix_pct: p.product_mix_pct,
      packaging_cost_idr: p.packaging_cost_idr,
      default_station_code: stationCode,
      prep_time_min: p.prep_time_min,
      cook_time_min: p.cook_time_min,
      unitBomCostIdr,
      recipeLines: resolvedLines,
    });
  }

  // Promotions
  const insPromo = db.prepare(`
    INSERT INTO promotions (name, channel_code, discount_pct, incremental_tx_lift_pct, promo_cost_monthly_idr, active, promo_code, min_spend_idr, start_date, end_date, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, 8, 2500000, 1, ?, ?, ?, ?, 1, ?)
  `);
  for (const pr of tpl.commercial.promotions) {
    insPromo.run(pr.name, pr.channel_code, pr.discount_pct, `${pr.code}-${batchTag}`, pr.min_spend_idr, config.startDate, config.endDate, batchId);
    masterRowsInserted++;
  }

  // Employees
  const insEmp = db.prepare(`
    INSERT INTO employees (code, name, role_title, outlet_id, base_salary_idr, employer_load_pct, status, employment_type, start_date, brand_name, ptkp_status, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, ?, 10.24, 'ACTIVE', 'FULL_TIME', ?, ?, 'TK/0', 1, ?)
  `);
  const employees: MasterRefs['employees'] = [];
  let empSeq = 0;
  for (const out of outlets) {
    for (const pos of tpl.operational.employee_positions) {
      for (let h = 0; h < pos.headcount_per_outlet; h++) {
        empSeq++;
        const eCode = `EMP-${batchTag}-${String(empSeq).padStart(3, '0')}`;
        const eName = `${FIRST_NAMES[empSeq % FIRST_NAMES.length]} ${LAST_NAMES[(empSeq * 5) % LAST_NAMES.length]}`;
        const res = insEmp.run(eCode, eName, pos.role_title, out.id, pos.base_salary_idr, config.startDate, tpl.business_profile.company_name, batchId);
        employees.push({
          id: Number(res.lastInsertRowid),
          code: eCode,
          name: eName,
          outlet_id: out.id,
          base_salary_idr: pos.base_salary_idr,
        });
        masterRowsInserted++;
      }
    }
  }

  // Customers + Loyalty Accounts (100-400 per batch)
  const customerPoolCount = Math.max(40, Math.min(350, Math.round((config.targetPrimaryTx || 500) / 25)));
  const insCust = db.prepare(`
    INSERT INTO customers (customer_code, name, phone, email, tier, loyalty_points, total_spend_idr, visits_count, active, acquisition_channel, preferred_outlet_id, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, ?, ?, 100, 0, 0, 1, ?, ?, 1, ?)
  `);
  const insLoyAcc = db.prepare(`
    INSERT INTO loyalty_accounts (customer_id, account_number, tier_code, points_balance, lifetime_points_earned, status, is_synthetic, synthetic_batch_id)
    VALUES (?, ?, ?, 100, 100, 'ACTIVE', 1, ?)
  `);
  const customers: MasterRefs['customers'] = [];
  for (let i = 0; i < customerPoolCount; i++) {
    const cCode = `CUST-${batchTag}-${String(i + 1).padStart(4, '0')}`;
    const cName = `${FIRST_NAMES[(i * 7) % FIRST_NAMES.length]} ${LAST_NAMES[(i * 11) % LAST_NAMES.length]}`;
    const tier = i % 15 === 0 ? 'GOLD' : i % 4 === 0 ? 'SILVER' : 'BRONZE';
    const prefOut = outlets[i % outlets.length];
    const cRes = insCust.run(
      cCode,
      cName,
      `0812${String(10000000 + i * 137).slice(0, 8)}`,
      `${cCode.toLowerCase()}@sim.feef.id`,
      tier,
      tpl.commercial.channels[i % tpl.commercial.channels.length]?.code || 'DINE_IN',
      prefOut.id,
      batchId
    );
    const custId = Number(cRes.lastInsertRowid);
    const laRes = insLoyAcc.run(custId, `LOY-${cCode}`, tier, batchId);
    customers.push({
      id: custId,
      customer_code: cCode,
      name: cName,
      loyalty_account_id: Number(laRes.lastInsertRowid),
      preferred_outlet_id: prefOut.id,
    });
    masterRowsInserted += 2;
  }

  // Assumption Hub MOD-00 .. MOD-14 Population
  if (hubMask.has('ASSUMPTION_HUB')) {
    const insAssump = db.prepare(`
      INSERT OR IGNORE INTO business_assumptions (
        param_key, param_name, param_value, unit, source_classification, category,
        effective_period, responsible_user, verification_status, module_code, submodule_name,
        source_ref, notes, is_synthetic, synthetic_batch_id
      ) VALUES (?, ?, ?, ?, 'SIMULATION_TEMPLATE', ?, 'FY2026', 'Industry Sim', 'VERIFIED', ?, ?, ?, ?, 1, ?)
    `);
    const assumpItems: Array<[string, string, number, string, string, string, string]> = [
      [`sim_${batchTag}_daily_tx`, `${tpl.template_id} Daily Tx / Outlet`, tpl.simulation_defaults.default_daily_tx, 'tx/day', 'Commercial', 'MOD-04', 'Demand Model'],
      [`sim_${batchTag}_base_aov`, `${tpl.template_id} Base AOV`, tpl.simulation_defaults.base_aov_idr, 'IDR', 'Commercial', 'MOD-04', 'Pricing'],
      [`sim_${batchTag}_target_ebitda`, `${tpl.template_id} Target EBITDA Margin`, tpl.financial.target_ebitda_margin_pct, '%', 'Financial', 'MOD-01', 'Strategy'],
      [`sim_${batchTag}_pbjt_rate`, `${tpl.template_id} PBJT Rate`, tpl.financial.pbjt_tax_rate_pct, '%', 'Tax', 'MOD-12', 'Taxation'],
      [`sim_${batchTag}_capex_outlet`, `${tpl.template_id} CAPEX per Outlet`, tpl.financial.startup_capex_per_outlet_idr, 'IDR', 'Capital', 'MOD-08', 'CAPEX'],
      [`sim_${batchTag}_wacc_rf`, `${tpl.template_id} Risk-Free Rate`, tpl.financial.risk_free_rate_pct, '%', 'Valuation', 'MOD-13', 'WACC'],
      [`sim_${batchTag}_corp_opex`, `${tpl.template_id} Corporate Overhead Monthly`, tpl.financial.corporate_opex_monthly_idr, 'IDR/mo', 'OPEX', 'MOD-07', 'Overhead'],
    ];
    for (const [k, n, v, u, cat, mod, sub] of assumpItems) {
      const r = insAssump.run(k, n, v, u, cat, mod, sub, tpl.template_id, `Template ${tpl.template_name}`, batchId);
      masterRowsInserted += r.changes;
    }

    const insKpi = db.prepare(`
      INSERT OR IGNORE INTO kpi_framework (kpi_code, kpi_name, category, unit, target_value, warning_threshold, critical_threshold, direction, formula_ref, owner, is_synthetic, synthetic_batch_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'HIGHER_BETTER', ?, 'FP&A', 1, ?)
    `);
    const rKpi = insKpi.run(
      `KPI-EBITDA-${batchTag}`,
      `${tpl.business_concept} EBITDA Margin`,
      'Profitability',
      '%',
      tpl.financial.target_ebitda_margin_pct,
      tpl.financial.target_ebitda_margin_pct - 4,
      tpl.financial.target_ebitda_margin_pct - 8,
      'EBITDA / Net Revenue',
      batchId
    );
    masterRowsInserted += rKpi.changes;

    // MOD-03 Market Feasibility
    db.prepare(`
      INSERT INTO market_feasibility (
        segment_name, tam_idr, sam_idr, som_idr, market_growth_pct, penetration_pct,
        avg_order_value, purchase_freq_monthly, cac_idr, repeat_rate_pct, ltv_idr,
        feasibility_status, geographic_market, target_market, source_ref, is_synthetic, synthetic_batch_id
      ) VALUES (?, ?, ?, ?, ?, 1.8, ?, 2.6, ?, ?, ?, 'FEASIBLE', ?, ?, ?, 1, ?)
    `).run(
      `${tpl.business_concept} (${batchTag})`,
      tpl.financial.tam_idr,
      tpl.financial.sam_idr,
      tpl.financial.som_idr,
      tpl.simulation_defaults.growth_rate_annual_pct,
      tpl.simulation_defaults.base_aov_idr,
      tpl.financial.cac_idr,
      tpl.financial.repeat_rate_pct,
      Math.round(tpl.simulation_defaults.base_aov_idr * 2.6 * 12 * (tpl.financial.repeat_rate_pct / 100)),
      'Indonesia Tier-1 & Tier-2 Metro',
      tpl.business_concept,
      tpl.template_id,
      batchId
    );
    masterRowsInserted++;

    // MOD-03 Location Candidates & MOD-14 Expansion Proposed Outlets
    const candGeo = INDONESIAN_CITIES[(outCount + 1) % INDONESIAN_CITIES.length];
    db.prepare(`
      INSERT INTO location_candidates (
        location_name, city_zone, est_daily_foot_traffic, conversion_rate_pct,
        accessibility_score, target_density_score, competitor_proximity_score,
        monthly_rent_idr, capex_estimate_idr, composite_score, decision_status, notes, is_synthetic, synthetic_batch_id
      ) VALUES (?, ?, 4800, 6.2, 8.6, 8.4, 7.8, ?, ?, 84.5, 'APPROVED', ?, 1, ?)
    `).run(
      `${tpl.business_profile.company_name.split(' ')[0]} ${candGeo.district} Pipeline (${batchTag})`,
      candGeo.city,
      tpl.financial.monthly_rent_base_idr,
      tpl.financial.startup_capex_per_outlet_idr,
      `Template ${tpl.template_id} pipeline site`,
      batchId
    );
    masterRowsInserted++;

    db.prepare(`
      INSERT INTO expansion_proposed_outlets (
        code, name, brand_name, address, city, district, latitude, longitude,
        rent_idr_monthly, mature_daily_tx, base_aov_idr, approval_status, linked_outlet_id,
        is_synthetic, synthetic_batch_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?, 1, ?)
    `).run(
      `EXP-${batchTag}-01`,
      `${tpl.business_profile.company_name.split(' ')[0]} Expansion Site`,
      tpl.business_profile.company_name,
      `Jl. Ekspansi ${candGeo.district} No. 88`,
      candGeo.city,
      candGeo.district,
      candGeo.lat,
      candGeo.lng,
      tpl.financial.monthly_rent_base_idr,
      tpl.simulation_defaults.default_daily_tx,
      tpl.simulation_defaults.base_aov_idr,
      outlets[0]?.id || null,
      batchId
    );
    masterRowsInserted++;

    // MOD-05 Benchmarks
    db.prepare(`
      INSERT INTO benchmarks (metric_name, category, industry_benchmark, market_benchmark, target_value, unit, source_ref, is_synthetic, synthetic_batch_id)
      VALUES (?, 'Margin', ?, ?, ?, '%', ?, 1, ?)
    `).run(
      `${tpl.business_concept} EBITDA (${batchTag})`,
      tpl.financial.target_ebitda_margin_pct - 1.5,
      tpl.financial.target_ebitda_margin_pct - 3.0,
      tpl.financial.target_ebitda_margin_pct,
      tpl.template_id,
      batchId
    );
    masterRowsInserted++;

    // MOD-08 CAPEX, Loans & Shareholders
    const insFa = db.prepare(`
      INSERT INTO fixed_assets (asset_code, outlet_id, name, category, acquisition_cost_idr, useful_life_months, acquisition_date, status, budget_idr, is_synthetic, synthetic_batch_id)
      VALUES (?, ?, ?, 'Kitchen & Fit-Out', ?, 60, ?, 'ACTIVE', ?, 1, ?)
    `);
    for (const out of outlets) {
      insFa.run(
        `FA-${out.code}`,
        out.id,
        `${out.name} Fit-Out & Equipment`,
        tpl.financial.startup_capex_per_outlet_idr,
        config.startDate,
        tpl.financial.startup_capex_per_outlet_idr,
        batchId
      );
      masterRowsInserted++;
    }

    const totalCapex = tpl.financial.startup_capex_per_outlet_idr * outlets.length;
    const debtPrincipal = Math.round(totalCapex * (tpl.financial.debt_weight_pct / 100));
    if (debtPrincipal > 0) {
      db.prepare(`
        INSERT INTO loans (loan_code, lender, principal_idr, annual_interest_rate_pct, tenor_months, start_month, status, is_synthetic, synthetic_batch_id)
        VALUES (?, 'Bank Mandiri SME Growth Facility', ?, 9.5, 48, 1, 'ACTIVE', 1, ?)
      `).run(`LN-${batchTag}`, debtPrincipal, batchId);
      masterRowsInserted++;
    }
    db.prepare(`
      INSERT INTO shareholders (shareholder_name, investor_type, ownership_pct, paid_in_capital_idr, dividend_policy_pct, entry_date, is_synthetic, synthetic_batch_id)
      VALUES (?, 'Founder & Operating HoldCo', 100, ?, 25, ?, 1, ?)
    `).run(`${tpl.business_profile.company_name} Sponsors (${batchTag})`, Math.max(500000000, totalCapex - debtPrincipal), config.startDate, batchId);
    masterRowsInserted++;

    // MOD-10 Risk Register
    db.prepare(`
      INSERT INTO risk_register (risk_code, risk_title, category, owner, probability_1_5, impact_1_5, mitigation, action_plan, due_date, status, residual_score, is_synthetic, synthetic_batch_id)
      VALUES (?, ?, 'Supply Chain', 'Procurement Lead', 3, 4, 'Dual-source protein & chilled SKUs', 'Quarterly contract price locks', ?, 'MITIGATING', 6, 1, ?)
    `).run(`RSK-${batchTag}-01`, `${tpl.industry_category} Raw Material Price Volatility`, config.endDate, batchId);
    masterRowsInserted++;

    // MOD-11 Budget Targets (monthly for simulation window, non-destructive)
    const startYm = config.startDate.slice(0, 7);
    const estMonthlyRev = outlets.length * tpl.simulation_defaults.default_daily_tx * tpl.simulation_defaults.base_aov_idr * 30;
    db.prepare(`
      INSERT OR IGNORE INTO budget_targets (
        period_ym, budget_revenue_idr, budget_cogs_idr, budget_opex_idr, budget_ebitda_idr,
        owner, budget_code, is_synthetic, synthetic_batch_id
      ) VALUES (?, ?, ?, ?, ?, 'FP&A Lead', ?, 1, ?)
    `).run(
      startYm,
      Math.round(estMonthlyRev),
      Math.round(estMonthlyRev * 0.35),
      Math.round(estMonthlyRev * 0.42),
      Math.round(estMonthlyRev * (tpl.financial.target_ebitda_margin_pct / 100)),
      `BDG-${batchTag}-${startYm}`,
      batchId
    );
    masterRowsInserted++;

    // MOD-14 Data Sources
    db.prepare(`
      INSERT INTO data_sources (source_code, source_name, category, refresh_cadence, owner, verification_status, data_type, version_tag, is_synthetic, synthetic_batch_id)
      VALUES (?, ?, 'Simulation Engine', 'On-Demand', 'Industry Sim', 'VERIFIED', 'SYNTHETIC', ?, 1, ?)
    `).run(`SRC-${batchTag}`, `${tpl.template_name} Registry`, tpl.version, batchId);
    masterRowsInserted++;
  }

  return {
    template: tpl,
    outlets,
    centralWarehouseId,
    products,
    ingredients,
    suppliers,
    employees,
    customers,
    channels: tpl.commercial.channels,
    promotions: tpl.commercial.promotions,
    acctMap,
    cashAccounts,
    masterRowsInserted,
  };
}

function generateTransactionalChunkSync(params: {
  batchId: string;
  batchTag: string;
  startIndex: number;
  count: number;
  detailStep: number;
  config: UniversalSimConfig;
  hubMask: Set<HubScopeKey>;
  rng: () => number;
  refs: MasterRefs;
  dates: string[];
  dayMods: DayMultipliers[];
  dateCdf: number[];
  outletCdf: number[];
  productCdf: number[];
  channelCdf: number[];
  paymentCdf: number[];
  customerCdf: number[];
}) {
  const { batchId, batchTag, startIndex, count, detailStep, config, hubMask, rng, refs, dates, dayMods, dateCdf, outletCdf, productCdf, channelCdf, paymentCdf, customerCdf } = params;
  const tpl = refs.template;
  const pbjtRate = (tpl.financial.pbjt_tax_rate_pct || 10) / 100;
  const refundRate = config.refundRate ?? tpl.simulation_defaults.refund_rate ?? 0.015;
  const cancelRate = config.cancellationRate ?? tpl.simulation_defaults.cancellation_rate ?? 0.007;
  const discRateAvg = config.discountRateAvg ?? tpl.simulation_defaults.discount_rate_avg ?? 0.032;

  const insPos = db.prepare(`
    INSERT INTO pos_transactions (
      tx_number, tx_date, period_ym, outlet_id, cashier_name, product_id, qty,
      unit_price_idr, discount_idr, gross_amount_idr, net_amount_idr,
      channel_code, payment_method, tax_classification, status, journal_entry_id,
      customer_code, tax_treatment, reconciled, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PBJT_10_REVIEW', ?, NULL, ?, 'PBJT_10_EXCLUDED', 1, 1, ?)
  `);

  const insSo = db.prepare(`
    INSERT INTO sales_orders (
      order_number, outlet_id, cashier_name, customer_id, channel_code, table_or_queue_no,
      order_status, payment_status, fulfillment_status, subtotal_idr, item_discount_idr,
      order_discount_idr, total_discount_idr, net_sales_idr, service_charge_idr, tax_rate_pct,
      tax_idr, total_idr, paid_idr, refunded_idr, gateway_fee_idr, promo_code_applied,
      created_at, updated_at, completed_at, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const insSoItem = db.prepare(`
    INSERT INTO sales_order_items (
      order_id, product_id, sku, product_name, qty, base_unit_price_idr,
      modifier_unit_total_idr, line_gross_idr, discount_idr, line_net_idr
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `);

  const insPay = db.prepare(`
    INSERT INTO sales_payments (
      payment_ref, order_id, payment_method_code, amount_idr, tendered_idr,
      change_idr, gateway_fee_idr, settlement_status, external_ref, reconciled, created_at
    ) VALUES (?, ?, ?, ?, ?, 0, ?, 'SETTLED', ?, 1, ?)
  `);

  const insKot = db.prepare(`
    INSERT INTO kitchen_order_tickets (
      ticket_number, order_id, outlet_id, order_number, channel_code, table_or_queue_no,
      kds_status, priority, target_prep_sec, accepted_at, started_at, ready_at, completed_at,
      notes, created_at, updated_at, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'NORMAL', ?, ?, ?, ?, ?, 'Sim KDS Ticket', ?, ?, 1, ?)
  `);

  const insKotItem = db.prepare(`
    INSERT INTO kitchen_ticket_items (
      ticket_id, order_item_id, product_id, sku, product_name, qty,
      station_id, station_code, item_status, target_prep_sec, started_at, ready_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insJe = db.prepare(`
    INSERT INTO journal_entries (
      entry_number, entry_date, period_ym, outlet_id, source_type, source_ref,
      description, total_debit, total_credit, status, created_by, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'POSTED', 'Universal Sim', 1, ?)
  `);
  const insJl = db.prepare(`
    INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insMov = db.prepare(`
    INSERT INTO stock_movements (
      outlet_id, ingredient_id, movement_type, qty_delta, unit_cost_idr,
      total_value_idr, reference_id, notes, created_at, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const insWaste = db.prepare(`
    INSERT INTO waste_records (
      waste_number, warehouse_id, outlet_id, ingredient_id, waste_scope, reason_code,
      qty_wasted, unit, unit_cost_idr, waste_cost_idr, status, recorded_by,
      waste_date, notes, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, 'INGREDIENT', ?, ?, ?, ?, ?, 'APPROVED', 'Kitchen Lead', ?, ?, 1, ?)
  `);

  const insPo = db.prepare(`
    INSERT INTO purchase_orders (
      po_number, supplier_id, outlet_id, ingredient_id, qty, unit_cost_idr,
      total_idr, status, order_date, received_date, warehouse_id, subtotal_idr,
      fulfillment_status, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insPoItem = db.prepare(`
    INSERT INTO purchase_order_items (
      po_id, ingredient_id, ordered_qty, received_accepted_qty, unit, unit_cost_idr,
      standard_unit_cost_idr, line_total_idr, line_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insGrn = db.prepare(`
    INSERT INTO goods_receipts (
      grn_number, po_id, supplier_id, warehouse_id, outlet_id, receipt_date,
      expected_date, qc_overall_result, total_received_value_idr, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PASS', ?, 1, ?)
  `);
  const insGrnItem = db.prepare(`
    INSERT INTO goods_receipt_items (
      grn_id, po_item_id, ingredient_id, ordered_qty, received_qty, accepted_qty,
      unit_cost_idr, accepted_value_idr, batch_number, inspection_result
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PASS')
  `);

  const insCashTx = db.prepare(`
    INSERT INTO cash_transactions (
      tx_ref, cash_account_id, tx_date, tx_type, category, amount_idr,
      counterparty, description, journal_entry_id, reconciled, created_by, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, 'INFLOW', 'POS_SETTLEMENT', ?, ?, ?, ?, 1, 'Universal Sim', 1, ?)
  `);

  const insLoyTx = db.prepare(`
    INSERT INTO loyalty_transactions (
      tx_code, loyalty_account_id, customer_id, tx_type, points_delta, balance_after,
      reference_type, reference_id, reason, created_by, created_at, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, 'EARN', ?, ?, 'ORDER', ?, 'Order earn points', 'Universal Sim', ?, 1, ?)
  `);

  const insFb = db.prepare(`
    INSERT INTO customer_feedback (
      feedback_code, customer_id, order_id, outlet_id, rating, channel, category,
      comment, sentiment_label, submitted_at, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, ?, ?, ?, 'QR_RECEIPT', ?, ?, ?, ?, 1, ?)
  `);

  const insChk = db.prepare(`
    INSERT INTO daily_checklists (
      outlet_id, check_date, shift_type, checklist_type, cash_expected_idr,
      cash_actual_idr, variance_idr, incidents_note, approved_by, status,
      daily_tx_count, daily_opex_idr, is_synthetic, synthetic_batch_id
    ) VALUES (?, ?, 'CLOSING', 'CLOSING', ?, ?, ?, 'Sim daily close', 'Outlet Manager', 'APPROVED', ?, ?, 1, ?)
  `);

  // Aggregators for 100% exact GL & BOM reconciliation
  const glPosBuckets = new Map<
    string,
    {
      periodYm: string;
      entryDate: string;
      outletId: number;
      isAgg: boolean;
      gross: number;
      disc: number;
      net: number;
      tax: number;
      cogs: number;
    }
  >();

  // Ingredient consumption accumulator per (outletId, warehouseId, ingredientId)
  const bomConsump = new Map<
    string,
    { outletId: number; warehouseId: number; ingredientId: number; unitCostIdr: number; qty: number; totalCostIdr: number }
  >();

  let rowsInserted = 0;
  const chunkNo = Math.floor(startIndex / Math.max(1, count)) + 1;
  const includeKds = hubMask.has('KDS_KITCHEN');
  const includeInv = hubMask.has('INVENTORY_BOM');
  const includeProc = hubMask.has('PROCUREMENT');
  const includeFin = hubMask.has('FINANCE_GL');
  const includeTreasury = hubMask.has('TAX_TREASURY');
  const includeCrm = hubMask.has('CRM_LOYALTY');

  const execChunk = db.transaction(() => {
    for (let i = 0; i < count; i++) {
      const seq = startIndex + i + 1;
      const dIdx = sampleCdfIndex(rng, dateCdf);
      const txDate = dates[dIdx];
      const mod = dayMods[dIdx];
      const periodYm = txDate.slice(0, 7);

      const outlet = refs.outlets[sampleCdfIndex(rng, outletCdf)];
      const prod = refs.products[sampleCdfIndex(rng, productCdf)];
      const chan = refs.channels[sampleCdfIndex(rng, channelCdf)];
      const pay = tpl.commercial.payment_methods[sampleCdfIndex(rng, paymentCdf)];
      const cust = refs.customers[sampleCdfIndex(rng, customerCdf)];

      // Qty: log-normal rounded 1..4
      const qty = Math.max(1, Math.min(4, Math.round(sampleLogNormal(rng, 0.22, 0.42))));
      // Price fluctuation +/- 2.5% + inflation
      const unitPrice = Math.max(5000, Math.round((prod.selling_price_idr * mod.priceMult * (0.985 + rng() * 0.03)) / 500) * 500);
      const gross = qty * unitPrice;

      // Beta-distributed discount (triggered ~24% of orders)
      let discount = 0;
      let promoApplied = '';
      if (rng() < 0.24) {
        const dRatio = sampleBeta(rng, 1.5, 8) * Math.max(1, discRateAvg / 0.14);
        discount = Math.min(Math.round(gross * 0.25), Math.round((gross * dRatio) / 500) * 500);
        promoApplied = refs.promotions[0]?.code || 'PROMO';
      }

      const net = Math.max(0, gross - discount);
      const taxIdr = Math.round(net * pbjtRate);
      const totalPaid = net + taxIdr;
      const commRate = ((chan.commission_pct || 0) + (chan.payment_fee_pct || 0)) / 100;
      const gatewayFee = Math.round(totalPaid * commRate);

      const rStat = rng();
      const status: 'COMPLETED' | 'REFUNDED' | 'CANCELLED' =
        rStat < cancelRate ? 'CANCELLED' : rStat < cancelRate + refundRate ? 'REFUNDED' : 'COMPLETED';

      const hour = 10 + Math.floor(rng() * 12);
      const min = Math.floor(rng() * 60);
      const tsStr = `${txDate} ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00`;
      const txNum = `USIM-${batchTag}-${String(seq).padStart(6, '0')}`;
      const payMethod = chan.code === 'THIRD_PARTY' ? 'GOPAY_SETTLEMENT' : pay.code;
      const cashierName = refs.employees[seq % refs.employees.length]?.name || 'Sim Cashier';

      insPos.run(
        txNum,
        txDate,
        periodYm,
        outlet.id,
        cashierName,
        prod.id,
        qty,
        unitPrice,
        discount,
        gross,
        net,
        chan.code,
        payMethod,
        status,
        cust.customer_code,
        batchId
      );
      rowsInserted++;

      // Detailed sales_orders + KDS chain (full 1:1 <= 15k, representative sampling above)
      let createdOrderId: number | null = null;
      if (seq % detailStep === 0) {
        const orderStatus = status;
        const payStatus = status === 'COMPLETED' ? 'PAID' : status === 'REFUNDED' ? 'REFUNDED' : 'FAILED';
        const fulStatus = status === 'CANCELLED' ? 'CANCELLED' : 'SERVED';

        const soRes = insSo.run(
          txNum,
          outlet.id,
          cashierName,
          cust.id,
          chan.code,
          chan.code === 'DINE_IN' ? `T-${1 + (seq % 18)}` : `Q-${seq % 99}`,
          orderStatus,
          payStatus,
          fulStatus,
          gross,
          discount,
          discount,
          net,
          tpl.financial.pbjt_tax_rate_pct,
          taxIdr,
          totalPaid,
          status === 'COMPLETED' ? totalPaid : 0,
          status === 'REFUNDED' ? totalPaid : 0,
          gatewayFee,
          promoApplied,
          tsStr,
          tsStr,
          status === 'COMPLETED' ? tsStr : null,
          batchId
        );
        createdOrderId = Number(soRes.lastInsertRowid);
        rowsInserted++;

        const soiRes = insSoItem.run(
          createdOrderId,
          prod.id,
          prod.sku,
          prod.name,
          qty,
          unitPrice,
          gross,
          discount,
          net
        );
        const orderItemId = Number(soiRes.lastInsertRowid);
        rowsInserted++;

        if (status === 'COMPLETED') {
          insPay.run(
            `PAY-${txNum}`,
            createdOrderId,
            payMethod,
            totalPaid,
            totalPaid,
            gatewayFee,
            `EXT-${txNum}`,
            tsStr
          );
          rowsInserted++;
        }

        if (includeKds && status !== 'CANCELLED') {
          const kdsStatus = status === 'COMPLETED' ? 'COMPLETED' : 'READY';
          const kotRes = insKot.run(
            `KOT-${txNum}`,
            createdOrderId,
            outlet.id,
            txNum,
            chan.code,
            chan.code === 'DINE_IN' ? `T-${1 + (seq % 18)}` : `Q-${seq % 99}`,
            kdsStatus,
            tpl.operational.target_prep_sec,
            tsStr,
            tsStr,
            tsStr,
            status === 'COMPLETED' ? tsStr : null,
            tsStr,
            tsStr,
            batchId
          );
          const ticketId = Number(kotRes.lastInsertRowid);
          const stObj = outlet.stations.find((s) => s.code === prod.default_station_code) || outlet.stations[0];
          insKotItem.run(
            ticketId,
            orderItemId,
            prod.id,
            prod.sku,
            prod.name,
            qty,
            stObj?.id || null,
            stObj?.code || prod.default_station_code,
            'READY',
            tpl.operational.target_prep_sec,
            tsStr,
            tsStr
          );
          rowsInserted += 2;
        }
      }

      // Compute EXACT BOM COGS & accumulate GL + Inventory Consumption for COMPLETED sales
      if (status === 'COMPLETED') {
        let exactOrderCogs = 0;
        if (prod.recipeLines.length > 0) {
          for (const rl of prod.recipeLines) {
            const consumedQty = Number((qty * rl.effectiveQty).toFixed(4));
            const adjUnitCost = Math.round(rl.unitCostIdr * mod.cogsMult);
            const lineCogs = Math.round(consumedQty * adjUnitCost);
            exactOrderCogs += lineCogs;

            if (includeInv) {
              const key = `${outlet.id}|${outlet.warehouseId}|${rl.ingredientId}`;
              const prev = bomConsump.get(key);
              if (prev) {
                prev.qty += consumedQty;
                prev.totalCostIdr += lineCogs;
              } else {
                bomConsump.set(key, {
                  outletId: outlet.id,
                  warehouseId: outlet.warehouseId,
                  ingredientId: rl.ingredientId,
                  unitCostIdr: adjUnitCost,
                  qty: consumedQty,
                  totalCostIdr: lineCogs,
                });
              }
            }
          }
        } else {
          exactOrderCogs = Math.round(net * 0.34);
        }

        const isAgg = chan.code === 'THIRD_PARTY' ? 1 : 0;
        const bKey = `${periodYm}|${outlet.id}|${isAgg}`;
        let b = glPosBuckets.get(bKey);
        if (!b) {
          b = { periodYm, entryDate: txDate, outletId: outlet.id, isAgg: isAgg === 1, gross: 0, disc: 0, net: 0, tax: 0, cogs: 0 };
          glPosBuckets.set(bKey, b);
        }
        if (txDate > b.entryDate) b.entryDate = txDate;
        b.gross += gross;
        b.disc += discount;
        b.net += net;
        b.tax += taxIdr;
        b.cogs += exactOrderCogs;

        // Occasional loyalty & feedback
        if (includeCrm && seq % 20 === 0) {
          const pts = Math.max(5, Math.floor(net / 5000));
          insLoyTx.run(`LTX-${txNum}`, cust.loyalty_account_id, cust.id, pts, 100 + pts, txNum, tsStr, batchId);
          rowsInserted++;
          if (seq % 60 === 0) {
            const rating = rng() < 0.78 ? 5 : rng() < 0.94 ? 4 : 3;
            insFb.run(
              `FB-${txNum}`,
              cust.id,
              createdOrderId,
              outlet.id,
              rating,
              rating >= 4 ? 'FOOD_QUALITY' : 'SPEED',
              rating >= 4 ? `Great ${prod.name} quality and fast prep.` : 'Slight wait during rush hour.',
              rating >= 4 ? 'POSITIVE' : 'NEUTRAL',
              tsStr,
              batchId
            );
            rowsInserted++;
          }
        }
      }
    }

    // Flush BOM Inventory Consumptions (exact 1:1 with GL COGS)
    if (includeInv) {
      const updBal = db.prepare(`UPDATE inventory_balances SET qty_on_hand = MAX(0, qty_on_hand - ?), total_value_idr = MAX(0, total_value_idr - ?), updated_at = datetime('now') WHERE ingredient_id = ? AND warehouse_id = ?`);
      for (const c of bomConsump.values()) {
        insMov.run(
          c.outletId,
          c.ingredientId,
          'POS_CONSUMPTION',
          -Number(c.qty.toFixed(4)),
          c.unitCostIdr,
          -c.totalCostIdr,
          `${batchId}-C${chunkNo}`,
          'Exact BOM consumption matching COMPLETED POS sales',
          `${dates[dates.length - 1]} 22:00:00`,
          batchId
        );
        updBal.run(c.qty, c.totalCostIdr, c.ingredientId, c.warehouseId);
        rowsInserted++;
      }
    }

    // Balanced GL Entries for COMPLETED POS Sales + Cash Inflow
    if (includeFin) {
      let jeSeq = 0;
      const acctCashId = refs.acctMap['1101'];
      const acctArId = refs.acctMap['1102'];
      const acctInvId = refs.acctMap['1201'];
      const acctTaxId = refs.acctMap['2201'];
      const acctRevId = refs.acctMap['4101'];
      const acctDiscId = refs.acctMap['4109'];
      const acctCogsId = refs.acctMap['5101'];
      const primaryCashAccId = refs.cashAccounts[0]?.id || 1;

      for (const g of glPosBuckets.values()) {
        jeSeq++;
        const collected = g.net + g.tax;
        const totalDeb = collected + g.disc + g.cogs;
        const totalCred = g.gross + g.tax + g.cogs; // mathematically equal to totalDeb!
        const jeRes = insJe.run(
          `JE-POS-${batchTag}-C${chunkNo}-${jeSeq}`,
          g.entryDate,
          g.periodYm,
          g.outletId,
          'POS_SALE',
          batchId,
          `POS Sales + Tax + BOM COGS (${g.periodYm}, Outlet #${g.outletId})`,
          totalDeb,
          totalCred,
          batchId
        );
        const jeId = Number(jeRes.lastInsertRowid);
        rowsInserted++;

        insJl.run(jeId, g.isAgg ? acctArId : acctCashId, collected, 0, 'POS Cash/Aggregator Settlement incl PBJT');
        if (g.disc > 0) insJl.run(jeId, acctDiscId, g.disc, 0, 'POS Discounts');
        insJl.run(jeId, acctRevId, 0, g.gross, 'Gross F&B Sales');
        if (g.tax > 0) insJl.run(jeId, acctTaxId, 0, g.tax, 'PBJT 10% Tax Liability');
        insJl.run(jeId, acctCogsId, g.cogs, 0, 'Exact BOM COGS');
        insJl.run(jeId, acctInvId, 0, g.cogs, 'BOM Inventory Depletion');
        rowsInserted += g.disc > 0 ? 6 : 5;

        if (includeTreasury && !g.isAgg && collected > 0) {
          insCashTx.run(
            `CT-POS-${batchTag}-C${chunkNo}-${jeSeq}`,
            primaryCashAccId,
            g.entryDate,
            collected,
            `Outlet #${g.outletId} POS`,
            `Daily/Period POS Cash Settlement (${g.periodYm})`,
            jeId,
            batchId
          );
          rowsInserted++;
        }
      }
    }

    // Procurement PO + GRN + Receiving + Waste per chunk
    if (includeProc || includeInv) {
      const procOps = Math.max(2, Math.min(18, Math.ceil(count / 350)));
      const updBalAdd = db.prepare(`UPDATE inventory_balances SET qty_on_hand = qty_on_hand + ?, total_value_idr = total_value_idr + ?, updated_at = datetime('now') WHERE ingredient_id = ? AND warehouse_id = ?`);
      for (let k = 0; k < procOps; k++) {
        const sup = refs.suppliers[k % refs.suppliers.length];
        const out = refs.outlets[sampleCdfIndex(rng, outletCdf)];
        const ing = refs.ingredients[(startIndex + k) % refs.ingredients.length];
        const dIdx = sampleCdfIndex(rng, dateCdf);
        const orderDate = dates[dIdx];
        const recDate = dates[Math.min(dates.length - 1, dIdx + Math.max(1, sup.lead_time_days))];
        const qty = Math.max(25, Math.round(sampleLogNormal(rng, 4.2, 0.45)));
        const totalIdr = qty * ing.unit_cost_idr;
        const poNum = `PO-${batchTag}-${startIndex + k + 1}`;
        const received = rng() < 0.85;

        const poRes = insPo.run(
          poNum,
          sup.id,
          out.id,
          ing.id,
          qty,
          ing.unit_cost_idr,
          totalIdr,
          received ? 'RECEIVED' : 'APPROVED',
          orderDate,
          received ? recDate : null,
          out.warehouseId,
          totalIdr,
          received ? 'FULFILLED' : 'OPEN',
          batchId
        );
        const poId = Number(poRes.lastInsertRowid);
        const poiRes = insPoItem.run(
          poId,
          ing.id,
          qty,
          received ? qty : 0,
          ing.unit,
          ing.unit_cost_idr,
          ing.unit_cost_idr,
          totalIdr,
          received ? 'RECEIVED' : 'OPEN'
        );
        const poItemId = Number(poiRes.lastInsertRowid);
        rowsInserted += 2;

        if (received) {
          const grnNum = `GRN-${batchTag}-${startIndex + k + 1}`;
          const grnRes = insGrn.run(grnNum, poId, sup.id, out.warehouseId, out.id, recDate, recDate, totalIdr, batchId);
          const grnId = Number(grnRes.lastInsertRowid);
          insGrnItem.run(grnId, poItemId, ing.id, qty, qty, qty, ing.unit_cost_idr, totalIdr, `LOT-${batchTag}-${k + 1}`);
          insMov.run(out.id, ing.id, 'RECEIVING', qty, ing.unit_cost_idr, totalIdr, grnNum, `GRN Receipt for ${poNum}`, `${recDate} 09:30:00`, batchId);
          updBalAdd.run(qty, totalIdr, ing.id, out.warehouseId);
          rowsInserted += 3;

          if (includeFin && refs.acctMap['1201'] && refs.acctMap['2101']) {
            const jeRes = insJe.run(
              `JE-GRN-${batchTag}-${startIndex + k + 1}`,
              recDate,
              recDate.slice(0, 7),
              out.id,
              'PURCHASE_GRN',
              grnNum,
              `GRN Inventory Receipt (${grnNum})`,
              totalIdr,
              totalIdr,
              batchId
            );
            const jeId = Number(jeRes.lastInsertRowid);
            insJl.run(jeId, refs.acctMap['1201'], totalIdr, 0, `Inventory receipt ${ing.name}`);
            insJl.run(jeId, refs.acctMap['2101'], 0, totalIdr, `AP accrual ${sup.name}`);
            rowsInserted += 3;
          }
        } else {
          const wQty = Math.max(1, Number((qty * 0.025 * (config.wasteMultiplier ?? 1)).toFixed(2)));
          const wCost = Math.round(wQty * ing.unit_cost_idr);
          insWaste.run(
            `WST-${batchTag}-${startIndex + k + 1}`,
            out.warehouseId,
            out.id,
            ing.id,
            rng() < 0.5 ? 'PREP_WASTE' : 'SPOILAGE',
            wQty,
            ing.unit,
            ing.unit_cost_idr,
            wCost,
            orderDate,
            'Simulated kitchen prep trim & spoilage',
            batchId
          );
          insMov.run(out.id, ing.id, 'WASTE', -wQty, ing.unit_cost_idr, -wCost, `WST-${batchTag}-${startIndex + k + 1}`, 'Waste deduction', `${orderDate} 21:30:00`, batchId);
          rowsInserted += 2;
        }
      }
    }

    // Daily checklists
    const chkOps = Math.max(1, Math.min(10, Math.ceil(count / 500)));
    for (let k = 0; k < chkOps; k++) {
      const out = refs.outlets[k % refs.outlets.length];
      const cDate = dates[sampleCdfIndex(rng, dateCdf)];
      const exp = Math.round(sampleNormal(rng, tpl.simulation_defaults.default_daily_tx * tpl.simulation_defaults.base_aov_idr, 1200000) / 1000) * 1000;
      const safeExp = Math.max(1500000, exp);
      const act = safeExp + Math.round(sampleNormal(rng, 0, 12000) / 500) * 500;
      insChk.run(out.id, cDate, safeExp, Math.max(0, act), act - safeExp, Math.round(tpl.simulation_defaults.default_daily_tx), Math.round((out.monthlyRent + out.monthlyUtilities) / 30), batchId);
      rowsInserted++;
    }
  });

  execChunk();
  return rowsInserted;
}

function finalizePeriodModules(
  batchId: string,
  batchTag: string,
  config: UniversalSimConfig,
  hubMask: Set<HubScopeKey>,
  refs: MasterRefs,
  dates: string[],
  rng: () => number
): number {
  let extraRows = 0;
  const tpl = refs.template;
  const months = Array.from(new Set(dates.map((d) => d.slice(0, 7)))).sort();

  const txFinalize = db.transaction(() => {
    // 1. Workforce Shifts, Attendance & Monthly Payroll + Balanced Payroll GL
    if (hubMask.has('WORKFORCE_PAYROLL') && refs.employees.length > 0 && config.generationMode !== 'MASTER_ONLY') {
      const insShift = db.prepare(`
        INSERT INTO shift_assignments (outlet_id, employee_id, shift_date, shift_type, start_time, end_time, scheduled_hours, hourly_rate_idr, status, is_synthetic, synthetic_batch_id)
        VALUES (?, ?, ?, 'MORNING', '09:00', '17:00', 8, ?, 'COMPLETED', 1, ?)
      `);
      const insAtt = db.prepare(`
        INSERT INTO attendance_records (attendance_code, employee_id, outlet_id, shift_assignment_id, attendance_date, worked_minutes, late_minutes, overtime_minutes, status, is_synthetic, synthetic_batch_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      const insPayPer = db.prepare(`
        INSERT INTO payroll_periods (
          period_ym, period_name, start_date, end_date, status, employee_count,
          total_gross_idr, total_employee_deductions_idr, total_employer_contributions_idr,
          total_pph21_idr, total_net_pay_idr, journal_entry_id, calculated_by, approved_by, paid_by,
          calculated_at, approved_at, paid_at, is_synthetic, synthetic_batch_id
        ) VALUES (?, ?, ?, ?, 'PAID', ?, ?, ?, ?, ?, ?, ?, 'Universal Sim', 'HR Director', 'Treasury', datetime('now'), datetime('now'), datetime('now'), 1, ?)
      `);
      const insPayRec = db.prepare(`
        INSERT INTO payroll_records (
          payroll_period_id, employee_id, outlet_id, attendance_days, late_count, absent_days,
          overtime_hours, base_salary_idr, fixed_allowance_idr, overtime_pay_idr, gross_pay_idr,
          bpjs_kes_emp_idr, bpjs_jht_emp_idr, bpjs_jp_emp_idr, pph21_ter_rate_pct, pph21_idr,
          total_employee_deductions_idr, net_pay_idr, bpjs_kes_empr_idr, bpjs_jkk_empr_idr,
          bpjs_jkm_empr_idr, bpjs_jht_empr_idr, bpjs_jp_empr_idr, total_employer_contrib_idr,
          total_employer_cost_idr, is_synthetic, synthetic_batch_id
        ) VALUES (?, ?, ?, 26, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 2.5, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);
      const insJe = db.prepare(`
        INSERT INTO journal_entries (entry_number, entry_date, period_ym, outlet_id, source_type, source_ref, description, total_debit, total_credit, status, created_by, is_synthetic, synthetic_batch_id)
        VALUES (?, ?, ?, ?, 'PAYROLL', ?, ?, ?, ?, 'POSTED', 'Universal Sim', 1, ?)
      `);
      const insJl = db.prepare(`INSERT INTO journal_lines (journal_entry_id, account_id, debit_idr, credit_idr, memo) VALUES (?, ?, ?, ?, ?)`);

      // Sample up to 6 days per employee for shift/attendance rows so large multi-year runs stay crisp
      const shiftSampleDays = dates.filter((_, idx) => idx % Math.max(1, Math.floor(dates.length / 8)) === 0).slice(0, 10);
      for (const sd of shiftSampleDays) {
        for (let ei = 0; ei < Math.min(refs.employees.length, 35); ei++) {
          const emp = refs.employees[ei];
          const hrRate = Math.round(emp.base_salary_idr / 173);
          const shRes = insShift.run(emp.outlet_id, emp.id, sd, hrRate, batchId);
          const isLate = rng() < 0.08 ? 1 : 0;
          insAtt.run(
            `ATT-${batchTag}-${sd.replace(/-/g, '')}-${emp.id}`,
            emp.id,
            emp.outlet_id,
            Number(shRes.lastInsertRowid),
            sd,
            480,
            isLate ? 15 : 0,
            rng() < 0.15 ? 60 : 0,
            isLate ? 'LATE' : 'PRESENT',
            batchId
          );
          extraRows += 2;
        }
      }

      for (const ym of months) {
        const mDates = dates.filter((d) => d.startsWith(ym));
        const pStart = mDates[0] || `${ym}-01`;
        const pEnd = mDates[mDates.length - 1] || `${ym}-28`;

        let totalGross = 0;
        let totalEmpDed = 0;
        let totalEmprContrib = 0;
        let totalPph21 = 0;
        let totalNet = 0;
        let totalEmprCost = 0;

        const recPayloads: Array<{ empId: number; outletId: number; late: number; otHours: number; base: number; allow: number; otPay: number; gross: number; kesE: number; jhtE: number; jpE: number; pph21: number; empDed: number; net: number; kesR: number; jkkR: number; jkmR: number; jhtR: number; jpR: number; emprContrib: number; emprCost: number }> = [];

        for (const emp of refs.employees) {
          const allow = Math.round(emp.base_salary_idr * 0.1);
          const otHours = rng() < 0.25 ? Math.round(rng() * 8) : 0;
          const otPay = Math.round(otHours * (emp.base_salary_idr / 173) * 1.5);
          const gross = emp.base_salary_idr + allow + otPay;
          const kesE = Math.round(gross * 0.01);
          const jhtE = Math.round(gross * 0.02);
          const jpE = Math.round(gross * 0.01);
          const pph21 = Math.round(gross * 0.025);
          const empDed = kesE + jhtE + jpE + pph21;
          const net = gross - empDed;

          const kesR = Math.round(gross * 0.04);
          const jkkR = Math.round(gross * 0.0024);
          const jkmR = Math.round(gross * 0.003);
          const jhtR = Math.round(gross * 0.037);
          const jpR = Math.round(gross * 0.02);
          const emprContrib = kesR + jkkR + jkmR + jhtR + jpR;
          const emprCost = gross + emprContrib;

          totalGross += gross;
          totalEmpDed += empDed;
          totalEmprContrib += emprContrib;
          totalPph21 += pph21;
          totalNet += net;
          totalEmprCost += emprCost;

          recPayloads.push({
            empId: emp.id,
            outletId: emp.outlet_id,
            late: rng() < 0.15 ? 1 : 0,
            otHours,
            base: emp.base_salary_idr,
            allow,
            otPay,
            gross,
            kesE,
            jhtE,
            jpE,
            pph21,
            empDed,
            net,
            kesR,
            jkkR,
            jkmR,
            jhtR,
            jpR,
            emprContrib,
            emprCost,
          });
        }

        let jeId: number | null = null;
        if (hubMask.has('FINANCE_GL') && refs.acctMap['6101'] && refs.acctMap['2102']) {
          const jeRes = insJe.run(
            `JE-PAY-${batchTag}-${ym}`,
            pEnd,
            ym,
            refs.outlets[0]?.id || null,
            `PAY-${batchTag}-${ym}`,
            `Monthly Payroll & Employer BPJS (${ym})`,
            totalEmprCost,
            totalEmprCost,
            batchId
          );
          jeId = Number(jeRes.lastInsertRowid);
          insJl.run(jeId, refs.acctMap['6101'], totalEmprCost, 0, 'Store Labor & Employer BPJS Load');
          insJl.run(jeId, refs.acctMap['2102'], 0, totalEmprCost, 'Accrued Payroll & BPJS Payable');
          extraRows += 3;
        }

        const ppRes = insPayPer.run(
          `SIM-${batchTag}-${ym}`,
          `${tpl.template_name} Payroll ${ym}`,
          pStart,
          pEnd,
          refs.employees.length,
          totalGross,
          totalEmpDed,
          totalEmprContrib,
          totalPph21,
          totalNet,
          jeId,
          batchId
        );
        const ppId = Number(ppRes.lastInsertRowid);
        extraRows++;

        for (const pr of recPayloads) {
          insPayRec.run(
            ppId,
            pr.empId,
            pr.outletId,
            pr.late,
            pr.otHours,
            pr.base,
            pr.allow,
            pr.otPay,
            pr.gross,
            pr.kesE,
            pr.jhtE,
            pr.jpE,
            pr.pph21,
            pr.empDed,
            pr.net,
            pr.kesR,
            pr.jkkR,
            pr.jkmR,
            pr.jhtR,
            pr.jpR,
            pr.emprContrib,
            pr.emprCost,
            batchId
          );
          extraRows++;
        }
      }
    }

    // 2. Tax Records & Tax Transactions matching exact POS net revenue per period
    if (hubMask.has('TAX_TREASURY') && config.generationMode !== 'MASTER_ONLY') {
      const posPeriods = db.prepare(`
        SELECT period_ym, outlet_id, COALESCE(SUM(net_amount_idr), 0) as net_sales
        FROM pos_transactions
        WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status = 'COMPLETED'
        GROUP BY period_ym, outlet_id
      `).all(batchId) as Array<{ period_ym: string; outlet_id: number; net_sales: number }>;

      const pbjtPct = tpl.financial.pbjt_tax_rate_pct || 10;
      const insTaxTx = db.prepare(`
        INSERT INTO tax_transactions (
          tx_code, period_ym, tax_code, jurisdiction_scope, outlet_id, source_type,
          source_ref, tax_base_idr, tax_rate_pct, tax_amount_idr, status, is_synthetic, synthetic_batch_id
        ) VALUES (?, ?, 'PBJT', 'REGIONAL_PEMDA', ?, 'POS_BATCH', ?, ?, ?, ?, 'ACCRUED', 1, ?)
      `);
      const insTaxRec = db.prepare(`
        INSERT INTO tax_records (period_ym, tax_code, tax_base_idr, calculated_tax_idr, paid_amount_idr, verification_status, payment_status, is_synthetic, synthetic_batch_id)
        VALUES (?, 'PBJT', ?, ?, 0, 'VERIFIED', 'UNPAID', 1, ?)
      `);

      const byPeriod = new Map<string, { base: number; tax: number }>();
      for (const p of posPeriods) {
        const taxAmt = Math.round(p.net_sales * (pbjtPct / 100));
        insTaxTx.run(
          `TAX-${batchTag}-${p.period_ym}-${p.outlet_id}`,
          p.period_ym,
          p.outlet_id,
          batchId,
          p.net_sales,
          pbjtPct,
          taxAmt,
          batchId
        );
        extraRows++;
        const cur = byPeriod.get(p.period_ym) || { base: 0, tax: 0 };
        cur.base += p.net_sales;
        cur.tax += taxAmt;
        byPeriod.set(p.period_ym, cur);
      }

      for (const [ym, agg] of byPeriod.entries()) {
        insTaxRec.run(ym, agg.base, agg.tax, batchId);
        extraRows++;
      }
    }

    // 3. BI Analytics Metrics & Forecast Runs
    if (hubMask.has('BI_FORECAST') && config.generationMode !== 'MASTER_ONLY') {
      const posStats = db.prepare(`
        SELECT period_ym, outlet_id, COUNT(*) as tx_cnt, COALESCE(SUM(net_amount_idr), 0) as net_sales
        FROM pos_transactions
        WHERE is_synthetic = 1 AND synthetic_batch_id = ? AND status = 'COMPLETED'
        GROUP BY period_ym, outlet_id
      `).all(batchId) as Array<{ period_ym: string; outlet_id: number; tx_cnt: number; net_sales: number }>;

      const insMetric = db.prepare(`
        INSERT INTO analytics_metrics (
          metric_code, period_ym, period_date, outlet_id, brand_name, channel_code,
          data_status, source_system, metric_value, validation_status, is_synthetic, synthetic_batch_id
        ) VALUES (?, ?, ?, ?, ?, 'ALL', 'SYNTHETIC', ?, ?, 'VERIFIED', 1, ?)
      `);
      for (const ps of posStats) {
        insMetric.run('NET_REVENUE_IDR', ps.period_ym, `${ps.period_ym}-28`, ps.outlet_id, tpl.business_profile.company_name, tpl.template_id, ps.net_sales, batchId);
        insMetric.run('TX_COUNT', ps.period_ym, `${ps.period_ym}-28`, ps.outlet_id, tpl.business_profile.company_name, tpl.template_id, ps.tx_cnt, batchId);
        extraRows += 2;
      }

      const modelRow = db.prepare(`SELECT id FROM forecast_models LIMIT 1`).get() as { id: number } | undefined;
      if (modelRow) {
        db.prepare(`
          INSERT INTO forecast_runs (
            run_code, model_id, target_domain, method_type, outlet_id, entity_ref,
            data_scope, horizon_steps, sample_size, status, mae, rmse, mape_pct, r2_score,
            explanation, executed_by, is_synthetic, synthetic_batch_id
          ) VALUES (?, ?, 'REVENUE', 'SEASONAL_HOLT_WINTERS', ?, ?, 'INCLUDE_SYNTHETIC', 30, ?, 'COMPLETED', 142000, 198000, 6.4, 0.91, ?, 'Universal Sim', 1, ?)
        `).run(
          `FC-${batchTag}`,
          modelRow.id,
          refs.outlets[0]?.id || null,
          tpl.template_id,
          Math.max(30, dates.length),
          `Synthetic BI forecast calibrated for ${tpl.template_name}`,
          batchId
        );
        extraRows++;
      }
    }
  });

  txFinalize();
  return extraRows;
}

function collectHubCounts(batchId: string) {
  const countTable = (tbl: string) => {
    const r = db.prepare(`SELECT COUNT(*) as c FROM ${tbl} WHERE is_synthetic = 1 AND synthetic_batch_id = ?`).get(batchId) as { c: number };
    return r.c;
  };
  const counts: Record<string, number> = {
    outlets: countTable('outlets'),
    warehouses: countTable('warehouses'),
    kitchen_stations: countTable('kitchen_stations'),
    products: countTable('products'),
    ingredients: countTable('ingredients'),
    recipes: countTable('recipes'),
    recipe_versions: countTable('recipe_versions'),
    suppliers: countTable('suppliers'),
    employees: countTable('employees'),
    customers: countTable('customers'),
    loyalty_accounts: countTable('loyalty_accounts'),
    loyalty_transactions: countTable('loyalty_transactions'),
    customer_feedback: countTable('customer_feedback'),
    business_assumptions: countTable('business_assumptions'),
    kpi_framework: countTable('kpi_framework'),
    market_feasibility: countTable('market_feasibility'),
    location_candidates: countTable('location_candidates'),
    expansion_proposed_outlets: countTable('expansion_proposed_outlets'),
    benchmarks: countTable('benchmarks'),
    fixed_assets: countTable('fixed_assets'),
    loans: countTable('loans'),
    shareholders: countTable('shareholders'),
    risk_register: countTable('risk_register'),
    budget_targets: countTable('budget_targets'),
    data_sources: countTable('data_sources'),
    pos_transactions: countTable('pos_transactions'),
    sales_orders: countTable('sales_orders'),
    kitchen_order_tickets: countTable('kitchen_order_tickets'),
    stock_movements: countTable('stock_movements'),
    waste_records: countTable('waste_records'),
    purchase_orders: countTable('purchase_orders'),
    goods_receipts: countTable('goods_receipts'),
    shift_assignments: countTable('shift_assignments'),
    attendance_records: countTable('attendance_records'),
    payroll_periods: countTable('payroll_periods'),
    payroll_records: countTable('payroll_records'),
    journal_entries: countTable('journal_entries'),
    cash_transactions: countTable('cash_transactions'),
    tax_records: countTable('tax_records'),
    tax_transactions: countTable('tax_transactions'),
    daily_checklists: countTable('daily_checklists'),
    analytics_metrics: countTable('analytics_metrics'),
    forecast_runs: countTable('forecast_runs'),
  };

  // Child tables without direct synthetic_batch_id
  const childCounts = {
    sales_order_items: (db.prepare(`SELECT COUNT(*) as c FROM sales_order_items WHERE order_id IN (SELECT id FROM sales_orders WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
    sales_payments: (db.prepare(`SELECT COUNT(*) as c FROM sales_payments WHERE order_id IN (SELECT id FROM sales_orders WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
    kitchen_ticket_items: (db.prepare(`SELECT COUNT(*) as c FROM kitchen_ticket_items WHERE ticket_id IN (SELECT id FROM kitchen_order_tickets WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
    purchase_order_items: (db.prepare(`SELECT COUNT(*) as c FROM purchase_order_items WHERE po_id IN (SELECT id FROM purchase_orders WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
    goods_receipt_items: (db.prepare(`SELECT COUNT(*) as c FROM goods_receipt_items WHERE grn_id IN (SELECT id FROM goods_receipts WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
    recipe_version_items: (db.prepare(`SELECT COUNT(*) as c FROM recipe_version_items WHERE recipe_version_id IN (SELECT id FROM recipe_versions WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
    journal_lines: (db.prepare(`SELECT COUNT(*) as c FROM journal_lines WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE is_synthetic = 1 AND synthetic_batch_id = ?)`).get(batchId) as { c: number }).c,
  };

  const merged = { ...counts, ...childCounts };
  const totalDbRows = Object.values(merged).reduce((s, v) => s + v, 0);
  return { counts: merged, totalDbRows };
}

function applyProfileBackup(batchId: string, tpl: IndustryTemplateDefinition) {
  const existingOrg = db
    .prepare(`SELECT name, legal_entity, business_category, restaurant_concept, currency FROM organizations WHERE id = 1`)
    .get() as Record<string, unknown> | undefined;
  const backupJson = JSON.stringify({ organizations: existingOrg });

  db.prepare(`
    UPDATE organizations
    SET name = ?, legal_entity = ?, business_category = ?, restaurant_concept = ?, currency = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(
    tpl.business_profile.company_name,
    tpl.business_profile.legal_entity,
    tpl.business_profile.business_category,
    tpl.business_profile.restaurant_concept,
    tpl.currency || 'IDR'
  );

  db.prepare(`
    UPDATE synthetic_provenance_registry SET profile_applied = 1, profile_backup_json = ? WHERE batch_id = ?
  `).run(backupJson, batchId);
}

function prepareSimulationContext(config: UniversalSimConfig, actorName: string) {
  const tpl = getIndustryTemplateById(config.templateId);
  const dates = buildDateRange(config.startDate, config.endDate);
  const shocks = config.customShocks || [];
  const dayMods = dates.map((d, i) => computeDayModifiers(d, i, dates.length, config, tpl, shocks));
  const dateWeights = dayMods.map((m) => (m.downtimeClosed ? 0.01 : m.volumeMult));
  const dateCdf = buildWeightedCdf(dateWeights);

  const batchTag = Math.floor(10000 + Math.random() * 89999).toString(36).toUpperCase();
  const batchId = `USIM-${tpl.template_id.replace('INDUSTRY_', '').slice(0, 4)}-${Date.now().toString(36).toUpperCase()}-${batchTag}`;

  if (config.replaceExistingSyntheticForTemplate) {
    const oldBatches = db
      .prepare(`SELECT batch_id FROM synthetic_provenance_registry WHERE template_id = ?`)
      .all(tpl.template_id) as Array<{ batch_id: string }>;
    for (const ob of oldBatches) {
      deleteUniversalSyntheticBatch(ob.batch_id, actorName, 'SYSTEM');
    }
  }

  const verRow = db.prepare(`SELECT COALESCE(MAX(dataset_version), 0) + 1 as nextVer FROM synthetic_datasets`).get() as { nextVer: number };
  const targetPrimaryTx = config.generationMode === 'MASTER_ONLY' ? 0 : Math.max(100, Math.min(500000, Math.floor(config.targetPrimaryTx || 5000)));
  const datasetName = config.datasetName?.trim() || `${tpl.template_name} · ${config.scenario} · ${targetPrimaryTx.toLocaleString()} tx`;

  db.prepare(`
    INSERT INTO synthetic_datasets (
      batch_id, dataset_version, domain, module, scenario, seed, target_records,
      generated_records, start_date, end_date, status, config_json
    ) VALUES (?, ?, 'ALL_MODULES', ?, ?, ?, ?, 0, ?, ?, 'RUNNING', ?)
  `).run(batchId, verRow.nextVer, tpl.template_id, config.scenario, config.seed, targetPrimaryTx, config.startDate, config.endDate, JSON.stringify(config));

  db.prepare(`
    INSERT INTO synthetic_provenance_registry (
      batch_id, dataset_name, dataset_version, template_id, template_version,
      business_concept, scenario, seed, generation_mode, simulation_period,
      outlet_count, target_primary_tx, actual_primary_tx, total_db_rows,
      source_classification, generation_engine_version, shocks_json, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'SYNTHETIC', 'FEEF-USIM-v2.0', ?, ?)
  `).run(
    batchId,
    datasetName,
    verRow.nextVer,
    tpl.template_id,
    tpl.version,
    tpl.business_concept,
    config.scenario,
    config.seed,
    config.generationMode,
    `${config.startDate}..${config.endDate}`,
    Math.max(1, Math.floor(config.outletCount || tpl.business_profile.outlet_count)),
    targetPrimaryTx,
    JSON.stringify(shocks),
    actorName
  );

  if (config.applyProfileToOrg) {
    applyProfileBackup(batchId, tpl);
  }

  const rng = createSeededRng(config.seed);
  const refs = db.transaction(() => seedTemplateMasterEntities(batchId, batchTag, tpl, config, rng))();
  const outletCdf = buildParetoCdf(refs.outlets.length, 1.15);
  const productCdf = buildWeightedCdf(refs.products.map((p) => p.product_mix_pct || 10));
  const channelCdf = buildWeightedCdf(refs.channels.map((c) => c.mix_pct || 20));
  const paymentCdf = buildWeightedCdf(tpl.commercial.payment_methods.map((pm) => pm.weight || 0.2));
  const customerCdf = buildParetoCdf(refs.customers.length, 1.05);
  const detailStep = targetPrimaryTx <= 15000 ? 1 : Math.max(2, Math.floor(targetPrimaryTx / 4500));

  return {
    tpl,
    batchId,
    batchTag,
    targetPrimaryTx,
    detailStep,
    dates,
    dayMods,
    dateCdf,
    outletCdf,
    productCdf,
    channelCdf,
    paymentCdf,
    customerCdf,
    refs,
    rng,
    hubMask: resolveHubMask(config),
  };
}

export function startUniversalSimulation(config: UniversalSimConfig, actorName = 'Operator'): ActiveJobState {
  const ctx = prepareSimulationContext(config, actorName);
  const chunkSize = Math.max(500, Math.min(8000, config.chunkSize ?? (ctx.targetPrimaryTx >= 50000 ? 5000 : 2500)));

  const job: ActiveJobState = {
    batchId: ctx.batchId,
    status: 'RUNNING',
    pauseRequested: false,
    cancelRequested: false,
    targetRecords: ctx.targetPrimaryTx,
    generatedRecords: 0,
    currentPhase: `Seeded ${ctx.refs.masterRowsInserted} template master records`,
    startedAtMs: performance.now(),
    elapsedMs: 0,
    rowsPerSec: 0,
  };
  universalJobs.set(ctx.batchId, job);

  const updProg = db.prepare(`UPDATE synthetic_datasets SET generated_records = ?, rows_per_sec = ?, status = ? WHERE batch_id = ?`);

  const runNext = () => {
    if (job.cancelRequested) {
      job.status = 'CANCELLED';
      job.elapsedMs = Math.round(performance.now() - job.startedAtMs);
      job.currentPhase = 'Cancelled by operator';
      db.prepare(`UPDATE synthetic_datasets SET status = 'CANCELLED', completed_at = datetime('now') WHERE batch_id = ?`).run(ctx.batchId);
      return;
    }
    if (job.pauseRequested) {
      job.status = 'PAUSED';
      job.currentPhase = 'Paused cleanly between batch transactions';
      db.prepare(`UPDATE synthetic_datasets SET status = 'PAUSED' WHERE batch_id = ?`).run(ctx.batchId);
      return;
    }

    if (job.generatedRecords >= ctx.targetPrimaryTx) {
      job.currentPhase = 'Finalizing Payroll, Tax, BI Metrics & Reconciliation Validation';
      finalizePeriodModules(ctx.batchId, ctx.batchTag, config, ctx.hubMask, ctx.refs, ctx.dates, ctx.rng);
      const { counts, totalDbRows } = collectHubCounts(ctx.batchId);

      let qualityScore = 95;
      let recJson: Record<string, unknown> = {};
      if (postCompleteValidator) {
        const val = postCompleteValidator(ctx.batchId);
        qualityScore = val.qualityScore;
        recJson = val.reconciliation;
      }

      job.status = 'COMPLETED';
      job.elapsedMs = Math.round(performance.now() - job.startedAtMs);
      job.rowsPerSec = job.elapsedMs > 0 ? Math.round((totalDbRows / job.elapsedMs) * 1000) : totalDbRows;
      job.currentPhase = `Completed (${totalDbRows.toLocaleString()} DB rows, ${qualityScore.toFixed(1)}% quality)`;

      db.prepare(`
        UPDATE synthetic_datasets
        SET status = 'COMPLETED', generated_records = ?, rows_per_sec = ?, quality_score = ?,
            completed_at = datetime('now')
        WHERE batch_id = ?
      `).run(ctx.targetPrimaryTx, job.rowsPerSec, qualityScore, ctx.batchId);

      db.prepare(`
        UPDATE synthetic_provenance_registry
        SET actual_primary_tx = ?, total_db_rows = ?, hub_counts_json = ?, reconciliation_json = ?
        WHERE batch_id = ?
      `).run(ctx.targetPrimaryTx, totalDbRows, JSON.stringify(counts), JSON.stringify(recJson), ctx.batchId);

      db.prepare(`
        INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
        VALUES (?, 'OPERATOR', 'UNIVERSAL_SIM_COMPLETED', 'synthetic_provenance_registry', ?, ?)
      `).run(actorName, ctx.batchId, JSON.stringify({ templateId: config.templateId, primaryTx: ctx.targetPrimaryTx, totalDbRows, qualityScore }));
      return;
    }

    try {
      const rem = ctx.targetPrimaryTx - job.generatedRecords;
      const batchCount = Math.min(chunkSize, rem);
      job.currentPhase = `Simulating ${config.templateId} tx ${job.generatedRecords + 1}..${job.generatedRecords + batchCount}`;

      generateTransactionalChunkSync({
        batchId: ctx.batchId,
        batchTag: ctx.batchTag,
        startIndex: job.generatedRecords,
        count: batchCount,
        detailStep: ctx.detailStep,
        config,
        hubMask: ctx.hubMask,
        rng: ctx.rng,
        refs: ctx.refs,
        dates: ctx.dates,
        dayMods: ctx.dayMods,
        dateCdf: ctx.dateCdf,
        outletCdf: ctx.outletCdf,
        productCdf: ctx.productCdf,
        channelCdf: ctx.channelCdf,
        paymentCdf: ctx.paymentCdf,
        customerCdf: ctx.customerCdf,
      });

      job.generatedRecords += batchCount;
      job.elapsedMs = Math.round(performance.now() - job.startedAtMs);
      job.rowsPerSec = job.elapsedMs > 0 ? Math.round((job.generatedRecords / job.elapsedMs) * 1000) : job.generatedRecords;
      updProg.run(job.generatedRecords, job.rowsPerSec, 'RUNNING', ctx.batchId);
      setImmediate(runNext);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Simulation batch failure';
      job.status = 'FAILED';
      job.errorMessage = msg;
      job.currentPhase = `Failed: ${msg}`;
      db.prepare(`UPDATE synthetic_datasets SET status = 'FAILED', error_message = ? WHERE batch_id = ?`).run(msg, ctx.batchId);
    }
  };

  setImmediate(runNext);

  universalResumeHandlers.set(ctx.batchId, () => {
    if (job.status === 'PAUSED') {
      job.pauseRequested = false;
      job.status = 'RUNNING';
      job.currentPhase = 'Resuming simulation batches';
      db.prepare(`UPDATE synthetic_datasets SET status = 'RUNNING' WHERE batch_id = ?`).run(ctx.batchId);
      setImmediate(runNext);
    }
  });

  return job;
}

export function runUniversalSimulationSync(config: UniversalSimConfig, actorName = 'Test Runner') {
  const t0 = performance.now();
  const ctx = prepareSimulationContext(config, actorName);
  const chunkSize = Math.max(500, Math.min(8000, config.chunkSize ?? 4000));

  let generated = 0;
  while (generated < ctx.targetPrimaryTx) {
    const batchCount = Math.min(chunkSize, ctx.targetPrimaryTx - generated);
    generateTransactionalChunkSync({
      batchId: ctx.batchId,
      batchTag: ctx.batchTag,
      startIndex: generated,
      count: batchCount,
      detailStep: ctx.detailStep,
      config,
      hubMask: ctx.hubMask,
      rng: ctx.rng,
      refs: ctx.refs,
      dates: ctx.dates,
      dayMods: ctx.dayMods,
      dateCdf: ctx.dateCdf,
      outletCdf: ctx.outletCdf,
      productCdf: ctx.productCdf,
      channelCdf: ctx.channelCdf,
      paymentCdf: ctx.paymentCdf,
      customerCdf: ctx.customerCdf,
    });
    generated += batchCount;
  }

  finalizePeriodModules(ctx.batchId, ctx.batchTag, config, ctx.hubMask, ctx.refs, ctx.dates, ctx.rng);
  const { counts, totalDbRows } = collectHubCounts(ctx.batchId);

  let qualityScore = 95;
  let recJson: Record<string, unknown> = {};
  if (postCompleteValidator) {
    const val = postCompleteValidator(ctx.batchId);
    qualityScore = val.qualityScore;
    recJson = val.reconciliation;
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
  const rowsPerSec = Math.round((totalDbRows / elapsedMs) * 1000);

  db.prepare(`
    UPDATE synthetic_datasets
    SET status = 'COMPLETED', generated_records = ?, rows_per_sec = ?, quality_score = ?, completed_at = datetime('now')
    WHERE batch_id = ?
  `).run(ctx.targetPrimaryTx, rowsPerSec, qualityScore, ctx.batchId);

  db.prepare(`
    UPDATE synthetic_provenance_registry
    SET actual_primary_tx = ?, total_db_rows = ?, hub_counts_json = ?, reconciliation_json = ?
    WHERE batch_id = ?
  `).run(ctx.targetPrimaryTx, totalDbRows, JSON.stringify(counts), JSON.stringify(recJson), ctx.batchId);

  return {
    batchId: ctx.batchId,
    templateId: config.templateId,
    primaryTx: ctx.targetPrimaryTx,
    totalDbRows,
    elapsedMs,
    rowsPerSec,
    qualityScore,
    counts,
    reconciliation: recJson,
  };
}

export function getUniversalJobStatus(batchId: string): ActiveJobState | null {
  const mem = universalJobs.get(batchId);
  if (mem) return mem;

  const row = db.prepare(`SELECT batch_id, status, target_records, generated_records, rows_per_sec, error_message FROM synthetic_datasets WHERE batch_id = ?`).get(batchId) as
    | { batch_id: string; status: string; target_records: number; generated_records: number; rows_per_sec: number; error_message: string | null }
    | undefined;
  if (!row) return null;

  return {
    batchId: row.batch_id,
    status: row.status as ActiveJobState['status'],
    pauseRequested: false,
    cancelRequested: false,
    targetRecords: row.target_records,
    generatedRecords: row.generated_records,
    currentPhase: row.status === 'COMPLETED' ? 'Completed' : row.status,
    startedAtMs: 0,
    elapsedMs: 0,
    rowsPerSec: row.rows_per_sec,
    errorMessage: row.error_message || undefined,
  };
}

export function controlUniversalJob(batchId: string, action: 'pause' | 'resume' | 'cancel') {
  const job = universalJobs.get(batchId);
  if (!job) throw new Error(`No active runtime job found for batch ${batchId}`);
  if (action === 'pause') {
    job.pauseRequested = true;
  } else if (action === 'cancel') {
    job.cancelRequested = true;
  } else if (action === 'resume') {
    const fn = universalResumeHandlers.get(batchId);
    if (fn) fn();
  }
  return job;
}

export function listUniversalBatches() {
  return db
    .prepare(`
      SELECT p.*, d.status as job_status, d.quality_score, d.rows_per_sec, d.completed_at, d.validation_json
      FROM synthetic_provenance_registry p
      LEFT JOIN synthetic_datasets d ON d.batch_id = p.batch_id
      ORDER BY p.id DESC
    `)
    .all()
    .map((r: any) => ({
      ...r,
      shocks: JSON.parse(r.shocks_json || '[]'),
      hubCounts: JSON.parse(r.hub_counts_json || '{}'),
      reconciliation: JSON.parse(r.reconciliation_json || '{}'),
    }));
}

export function deleteUniversalSyntheticBatch(batchId: string, actorName = 'Operator', actorRole = 'ADMIN') {
  const prov = db.prepare(`SELECT * FROM synthetic_provenance_registry WHERE batch_id = ?`).get(batchId) as any;
  let totalDeleted = 0;

  const delTx = db.transaction(() => {
    // 1. Delete child rows without direct synthetic_batch_id first (strict FK safety, ONLY for synthetic parent IDs)
    const childDeletes: Array<{ sql: string }> = [
      { sql: `DELETE FROM sales_order_items WHERE order_id IN (SELECT id FROM sales_orders WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM sales_payments WHERE order_id IN (SELECT id FROM sales_orders WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM kitchen_ticket_items WHERE ticket_id IN (SELECT id FROM kitchen_order_tickets WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM purchase_order_items WHERE po_id IN (SELECT id FROM purchase_orders WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM goods_receipt_items WHERE grn_id IN (SELECT id FROM goods_receipts WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM recipe_version_items WHERE recipe_version_id IN (SELECT id FROM recipe_versions WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM journal_lines WHERE journal_entry_id IN (SELECT id FROM journal_entries WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
      { sql: `DELETE FROM inventory_balances WHERE warehouse_id IN (SELECT id FROM warehouses WHERE is_synthetic = 1 AND synthetic_batch_id = ?)` },
    ];
    for (const c of childDeletes) {
      totalDeleted += db.prepare(c.sql).run(batchId).changes;
    }

    // 2. Delete transactional & master tables strictly where is_synthetic = 1 AND synthetic_batch_id = ?
    const orderedTables = [
      'loyalty_transactions',
      'customer_feedback',
      'cash_transactions',
      'tax_transactions',
      'tax_records',
      'analytics_metrics',
      'forecast_runs',
      'daily_checklists',
      'attendance_records',
      'shift_assignments',
      'payroll_records',
      'payroll_periods',
      'waste_records',
      'stock_movements',
      'goods_receipts',
      'purchase_orders',
      'kitchen_order_tickets',
      'pos_transactions',
      'sales_orders',
      'journal_entries',
      'loyalty_accounts',
      'customers',
      'recipe_versions',
      'recipes',
      'products',
      'ingredients',
      'suppliers',
      'employees',
      'promotions',
      'sales_channels',
      'kitchen_stations',
      'warehouses',
      'expansion_proposed_outlets',
      'fixed_assets',
      'loans',
      'shareholders',
      'risk_register',
      'budget_targets',
      'data_sources',
      'location_candidates',
      'market_feasibility',
      'benchmarks',
      'kpi_framework',
      'business_assumptions',
      'outlets',
    ];
    for (const tbl of orderedTables) {
      totalDeleted += db.prepare(`DELETE FROM ${tbl} WHERE is_synthetic = 1 AND synthetic_batch_id = ?`).run(batchId).changes;
    }

    // Restore backed up org profile if applied
    if (prov?.profile_applied === 1 && prov?.profile_backup_json) {
      try {
        const parsed = JSON.parse(prov.profile_backup_json);
        if (parsed.organizations) {
          const o = parsed.organizations;
          db.prepare(`
            UPDATE organizations SET name = ?, legal_entity = ?, business_category = ?, restaurant_concept = ?, currency = ?, updated_at = datetime('now') WHERE id = 1
          `).run(o.name, o.legal_entity, o.business_category, o.restaurant_concept, o.currency || 'IDR');
        }
      } catch {
        // ignore parse errors
      }
    }

    totalDeleted += db.prepare(`DELETE FROM synthetic_provenance_registry WHERE batch_id = ?`).run(batchId).changes;
    totalDeleted += db.prepare(`DELETE FROM synthetic_datasets WHERE batch_id = ?`).run(batchId).changes;

    db.prepare(`
      INSERT INTO audit_logs (actor_name, actor_role, action, entity_type, entity_id, details_json)
      VALUES (?, ?, 'SYNTHETIC_BATCH_DELETED', 'synthetic_provenance_registry', ?, ?)
    `).run(actorName, actorRole, batchId, JSON.stringify({ totalDeleted }));
  });

  delTx();
  universalJobs.delete(batchId);
  universalResumeHandlers.delete(batchId);
  return { batchId, totalDeleted, realDataPreserved: true };
}

export function resetAllUniversalSyntheticData(actorName = 'Operator', actorRole = 'ADMIN') {
  const batches = db.prepare(`SELECT batch_id FROM synthetic_provenance_registry`).all() as Array<{ batch_id: string }>;
  let deletedRows = 0;
  for (const b of batches) {
    deletedRows += deleteUniversalSyntheticBatch(b.batch_id, actorName, actorRole).totalDeleted;
  }
  return { batchesDeleted: batches.length, deletedRows, realDataPreserved: true };
}
