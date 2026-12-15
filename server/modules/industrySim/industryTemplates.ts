import { db } from '../../db.ts';

export type IndustryFilterCategory =
  | 'All Industries'
  | 'Restaurant'
  | 'Fast Food'
  | 'Coffee & Bakery'
  | 'Beverage'
  | 'Custom';

export type StationType = 'FRYING' | 'GRILLING' | 'BEVERAGE' | 'ASSEMBLY' | 'PACKING';
export type ValidChannelCode = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'DRIVE_THRU' | 'QR_ORDER' | 'THIRD_PARTY';

export interface TemplateProductDef {
  sku: string;
  name: string;
  category: string;
  selling_price_idr: number;
  product_mix_pct: number;
  packaging_cost_idr: number;
  default_station: StationType;
  prep_time_min: number;
  cook_time_min: number;
  is_inventory_controlled?: boolean;
}

export interface TemplateIngredientDef {
  code: string;
  name: string;
  unit: string;
  unit_cost_idr: number;
  reorder_point: number;
  safety_stock: number;
  waste_rate_pct: number;
  is_perishable: number;
  shelf_life_days: number;
  item_category: string;
  storage_requirement: string;
  allergen_info: string;
}

export interface TemplateRecipeLineDef {
  ingredient_code: string;
  qty_per_unit: number;
  yield_pct: number;
  standard_portion_g: number;
}

export interface TemplateSupplierDef {
  code: string;
  name: string;
  category: string;
  lead_time_days: number;
  payment_terms_days: number;
  rating: number;
}

export interface IndustryTemplateDefinition {
  template_id: string;
  template_name: string;
  industry_category: Exclude<IndustryFilterCategory, 'All Industries'>;
  business_concept: string;
  concepts_supported: string[];
  description: string;
  version: string;
  currency: string;
  country: string;
  default_tax_profile: string;
  default_operating_model: string;
  business_profile: {
    company_name: string;
    legal_entity: string;
    business_category: string;
    restaurant_concept: string;
    business_model: string;
    opening_date: string;
    outlet_count: number;
    operating_days_month: number;
    business_hours: string;
  };
  commercial: {
    product_categories: string[];
    products: TemplateProductDef[];
    channels: Array<{
      code: ValidChannelCode;
      name: string;
      mix_pct: number;
      commission_pct: number;
      payment_fee_pct: number;
      delivery_fee_idr: number;
    }>;
    payment_methods: Array<{ code: string; weight: number }>;
    promotions: Array<{
      code: string;
      name: string;
      channel_code: ValidChannelCode;
      discount_pct: number;
      min_spend_idr: number;
    }>;
  };
  operational: {
    seating_capacity: number;
    kitchen_capacity_hourly: number;
    target_prep_sec: number;
    stations: Array<{ code: string; name: string; station_type: StationType; capacity_slots: number }>;
    employee_positions: Array<{ role_title: string; base_salary_idr: number; headcount_per_outlet: number }>;
  };
  inventory: {
    ingredients: TemplateIngredientDef[];
    recipes: Record<string, TemplateRecipeLineDef[]>;
    suppliers: TemplateSupplierDef[];
  };
  financial: {
    startup_capex_per_outlet_idr: number;
    monthly_rent_base_idr: number;
    monthly_utilities_base_idr: number;
    monthly_marketing_base_idr: number;
    corporate_opex_monthly_idr: number;
    target_ebitda_margin_pct: number;
    tam_idr: number;
    sam_idr: number;
    som_idr: number;
    cac_idr: number;
    repeat_rate_pct: number;
    pbjt_tax_rate_pct: number;
    pph_corporate_rate_pct: number;
    risk_free_rate_pct: number;
    equity_risk_premium_pct: number;
    debt_weight_pct: number;
    terminal_growth_pct: number;
  };
  simulation_defaults: {
    default_daily_tx: number;
    base_aov_idr: number;
    seasonality_strength: number;
    growth_rate_annual_pct: number;
    inflation_pct: number;
    discount_rate_avg: number;
    waste_multiplier: number;
    refund_rate: number;
    cancellation_rate: number;
    customer_repeat_rate: number;
  };
}

export interface TemplateValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    productCount: number;
    ingredientCount: number;
    recipeCoveragePct: number;
    channelMixSumPct: number;
    productMixSumPct: number;
  };
}

const DEFAULT_PAYMENTS = [
  { code: 'QRIS', weight: 0.42 },
  { code: 'CASH', weight: 0.16 },
  { code: 'DEBIT_CARD', weight: 0.14 },
  { code: 'GOPAY_SETTLEMENT', weight: 0.22 },
  { code: 'BANK_TRANSFER', weight: 0.06 },
];

const DEFAULT_CHANNELS: IndustryTemplateDefinition['commercial']['channels'] = [
  { code: 'DINE_IN', name: 'Dine-In Service', mix_pct: 42, commission_pct: 0, payment_fee_pct: 0.7, delivery_fee_idr: 0 },
  { code: 'TAKEAWAY', name: 'Takeaway Counter', mix_pct: 18, commission_pct: 0, payment_fee_pct: 0.7, delivery_fee_idr: 0 },
  { code: 'QR_ORDER', name: 'Table QR Self-Order', mix_pct: 10, commission_pct: 0, payment_fee_pct: 0.7, delivery_fee_idr: 0 },
  { code: 'DELIVERY', name: 'Own Direct Delivery', mix_pct: 8, commission_pct: 0, payment_fee_pct: 1.0, delivery_fee_idr: 4500 },
  { code: 'THIRD_PARTY', name: 'Food Aggregators (Grab/GoFood/Shopee)', mix_pct: 22, commission_pct: 20, payment_fee_pct: 0, delivery_fee_idr: 0 },
];

function makePkgIngredient(cost = 1900): TemplateIngredientDef {
  return {
    code: 'ING-PKG',
    name: 'Food-Grade Takeaway Packaging & Cutlery Set',
    unit: 'set',
    unit_cost_idr: cost,
    reorder_point: 800,
    safety_stock: 400,
    waste_rate_pct: 1.0,
    is_perishable: 0,
    shelf_life_days: 365,
    item_category: 'Packaging',
    storage_requirement: 'Dry Room',
    allergen_info: 'None',
  };
}

export const BUILTIN_INDUSTRY_TEMPLATES: IndustryTemplateDefinition[] = [
  // 1. KOREAN RESTAURANT
  {
    template_id: 'INDUSTRY_KOREAN',
    template_name: 'Korean Restaurant & K-Food Chain',
    industry_category: 'Restaurant',
    business_concept: 'Korean Fried Chicken & Modern Casual Dining',
    concepts_supported: [
      'Korean BBQ',
      'Korean Fried Chicken',
      'Korean Casual Dining',
      'Korean Street Food',
      'Korean Hotpot',
      'Korean Rice Bowl',
      'Korean Noodle Restaurant',
    ],
    description:
      'Complete Korean QSR & Casual Dining model covering BBQ, Yangnyeom Chicken, Bibimbap, Jjigae stews, Banchan sides, Korean beverages, and calibrated BOM recipes.',
    version: '1.2.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + PP 55/TER Payroll Assumption',
    default_operating_model: 'Multi-Outlet Casual Dining + Delivery + Central Sauce Kitchen',
    business_profile: {
      company_name: 'SeoulBite Nusantara Group',
      legal_entity: 'PT SeoulBite Kuliner Indonesia',
      business_category: 'Restaurant',
      restaurant_concept: 'Korean Casual Dining & Fried Chicken',
      business_model: 'Multi-Outlet Company-Owned + Central Marinade Kitchen',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '10:00 - 22:00',
    },
    commercial: {
      product_categories: ['Main Dishes', 'Korean Fried Chicken', 'Hotpot & Soup', 'Side Dishes', 'Beverages'],
      products: [
        { sku: 'KOR-01', name: 'Bulgogi Beef Rice Bowl', category: 'Main Dishes', selling_price_idr: 68000, product_mix_pct: 10, packaging_cost_idr: 2800, default_station: 'GRILLING', prep_time_min: 4, cook_time_min: 6 },
        { sku: 'KOR-02', name: 'Spicy Pork Bulgogi (Jeyuk Bokkeum)', category: 'Main Dishes', selling_price_idr: 66000, product_mix_pct: 4, packaging_cost_idr: 2800, default_station: 'GRILLING', prep_time_min: 4, cook_time_min: 6 },
        { sku: 'KOR-03', name: 'Galbi Beef Short Rib Platter', category: 'Main Dishes', selling_price_idr: 118000, product_mix_pct: 5, packaging_cost_idr: 3800, default_station: 'GRILLING', prep_time_min: 5, cook_time_min: 8 },
        { sku: 'KOR-04', name: 'Korean Fried Chicken Original (6 pcs)', category: 'Korean Fried Chicken', selling_price_idr: 62000, product_mix_pct: 11, packaging_cost_idr: 2600, default_station: 'FRYING', prep_time_min: 3, cook_time_min: 8 },
        { sku: 'KOR-05', name: 'Korean Fried Chicken Yangnyeom (6 pcs)', category: 'Korean Fried Chicken', selling_price_idr: 66000, product_mix_pct: 12, packaging_cost_idr: 2800, default_station: 'FRYING', prep_time_min: 3, cook_time_min: 9 },
        { sku: 'KOR-06', name: 'Korean Fried Chicken Soy Garlic (6 pcs)', category: 'Korean Fried Chicken', selling_price_idr: 66000, product_mix_pct: 9, packaging_cost_idr: 2800, default_station: 'FRYING', prep_time_min: 3, cook_time_min: 9 },
        { sku: 'KOR-07', name: 'Classic Dolsot Bibimbap', category: 'Main Dishes', selling_price_idr: 59000, product_mix_pct: 8, packaging_cost_idr: 2700, default_station: 'ASSEMBLY', prep_time_min: 5, cook_time_min: 4 },
        { sku: 'KOR-08', name: 'Kimchi Fried Rice & Fried Egg', category: 'Main Dishes', selling_price_idr: 54000, product_mix_pct: 6, packaging_cost_idr: 2400, default_station: 'GRILLING', prep_time_min: 3, cook_time_min: 5 },
        { sku: 'KOR-09', name: 'Cheesy Tteokbokki Street Bowl', category: 'Main Dishes', selling_price_idr: 48000, product_mix_pct: 5, packaging_cost_idr: 2300, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 6 },
        { sku: 'KOR-10', name: 'Jajangmyeon Black Bean Noodles', category: 'Main Dishes', selling_price_idr: 56000, product_mix_pct: 4, packaging_cost_idr: 2500, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 6 },
        { sku: 'KOR-11', name: 'Spicy Seafood Ramyeon', category: 'Hotpot & Soup', selling_price_idr: 52000, product_mix_pct: 4, packaging_cost_idr: 2600, default_station: 'ASSEMBLY', prep_time_min: 2, cook_time_min: 5 },
        { sku: 'KOR-12', name: 'Sundubu Jjigae Soft Tofu Stew', category: 'Hotpot & Soup', selling_price_idr: 64000, product_mix_pct: 4, packaging_cost_idr: 3000, default_station: 'ASSEMBLY', prep_time_min: 4, cook_time_min: 7 },
        { sku: 'KOR-13', name: 'Kimchi Jjigae Pork/Beef Stew', category: 'Hotpot & Soup', selling_price_idr: 65000, product_mix_pct: 3, packaging_cost_idr: 3000, default_station: 'ASSEMBLY', prep_time_min: 4, cook_time_min: 7 },
        { sku: 'KOR-14', name: 'House Fermented Napa Kimchi', category: 'Side Dishes', selling_price_idr: 22000, product_mix_pct: 3, packaging_cost_idr: 1200, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'KOR-15', name: 'Crispy Mandu Dumplings (5 pcs)', category: 'Side Dishes', selling_price_idr: 32000, product_mix_pct: 3, packaging_cost_idr: 1500, default_station: 'FRYING', prep_time_min: 2, cook_time_min: 5 },
        { sku: 'KOR-16', name: 'Korean Fish Cake Skewers (Odeng)', category: 'Side Dishes', selling_price_idr: 28000, product_mix_pct: 2, packaging_cost_idr: 1400, default_station: 'ASSEMBLY', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'KOR-17', name: 'Korean Milkis Sparkling Yogurt', category: 'Beverages', selling_price_idr: 24000, product_mix_pct: 2, packaging_cost_idr: 900, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'KOR-18', name: 'Korean Banana Milk', category: 'Beverages', selling_price_idr: 26000, product_mix_pct: 2, packaging_cost_idr: 900, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'KOR-19', name: 'Honey Citron Yuja Iced Tea', category: 'Beverages', selling_price_idr: 28000, product_mix_pct: 2, packaging_cost_idr: 1200, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'KOR-20', name: 'Korean Strawberry Ade', category: 'Beverages', selling_price_idr: 32000, product_mix_pct: 1, packaging_cost_idr: 1400, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
      ],
      channels: DEFAULT_CHANNELS,
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [
        { code: 'CHIMAEK15', name: 'K-Chicken Combo Night -15%', channel_code: 'DINE_IN', discount_pct: 15, min_spend_idr: 120000 },
        { code: 'KFOODLUNCH', name: 'Weekday Bibimbap Lunch -10%', channel_code: 'THIRD_PARTY', discount_pct: 10, min_spend_idr: 75000 },
      ],
    },
    operational: {
      seating_capacity: 52,
      kitchen_capacity_hourly: 55,
      target_prep_sec: 420,
      stations: [
        { code: 'ST-FRY', name: 'Double-Fry Korean Chicken Station', station_type: 'FRYING', capacity_slots: 8 },
        { code: 'ST-GRL', name: 'Bulgogi & Galbi Grill Line', station_type: 'GRILLING', capacity_slots: 6 },
        { code: 'ST-ASM', name: 'Jjigae, Bibimbap & Noodle Assembly', station_type: 'ASSEMBLY', capacity_slots: 6 },
        { code: 'ST-BEV', name: 'Korean Ade & Milk Beverage Bar', station_type: 'BEVERAGE', capacity_slots: 4 },
        { code: 'ST-PCK', name: 'Banchan & Aggregator Packing', station_type: 'PACKING', capacity_slots: 5 },
      ],
      employee_positions: [
        { role_title: 'Outlet Manager', base_salary_idr: 9200000, headcount_per_outlet: 1 },
        { role_title: 'Head Korean Wok & Grill Chef', base_salary_idr: 6800000, headcount_per_outlet: 1 },
        { role_title: 'Fryer & Prep Line Cook', base_salary_idr: 5100000, headcount_per_outlet: 2 },
        { role_title: 'Cashier & Floor Server', base_salary_idr: 4800000, headcount_per_outlet: 2 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'KOR-ING-01', name: 'Sliced Beef Shortplate & Rib', unit: 'kg', unit_cost_idr: 142000, reorder_point: 80, safety_stock: 40, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 7, item_category: 'Meat & Poultry', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'KOR-ING-02', name: 'Boneless Chicken Thigh & Wings', unit: 'kg', unit_cost_idr: 54000, reorder_point: 180, safety_stock: 90, waste_rate_pct: 3.0, is_perishable: 1, shelf_life_days: 5, item_category: 'Meat & Poultry', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'KOR-ING-03', name: 'Pork Collar Slices', unit: 'kg', unit_cost_idr: 98000, reorder_point: 45, safety_stock: 20, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 6, item_category: 'Meat & Poultry', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'KOR-ING-04', name: 'Short-Grain Korean Rice', unit: 'kg', unit_cost_idr: 21000, reorder_point: 250, safety_stock: 120, waste_rate_pct: 1.2, is_perishable: 0, shelf_life_days: 180, item_category: 'Dry Goods', storage_requirement: 'Dry Room', allergen_info: 'None' },
        { code: 'KOR-ING-05', name: 'Tteokbokki Rice Cake', unit: 'kg', unit_cost_idr: 36000, reorder_point: 60, safety_stock: 30, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 30, item_category: 'Dry & Chilled', storage_requirement: 'Chiller 2-6C', allergen_info: 'None' },
        { code: 'KOR-ING-06', name: 'Aged Napa Cabbage Kimchi', unit: 'kg', unit_cost_idr: 44000, reorder_point: 90, safety_stock: 45, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 28, item_category: 'Fermented Produce', storage_requirement: 'Chiller 2-5C', allergen_info: 'Fish Sauce' },
        { code: 'KOR-ING-07', name: 'Gochujang & Gochugaru Paste Mix', unit: 'kg', unit_cost_idr: 62000, reorder_point: 55, safety_stock: 25, waste_rate_pct: 1.0, is_perishable: 0, shelf_life_days: 180, item_category: 'Sauces & Condiments', storage_requirement: 'Cool Pantry', allergen_info: 'Soy, Wheat' },
        { code: 'KOR-ING-08', name: 'Korean Soy Sauce & Sesame Oil Blend', unit: 'liter', unit_cost_idr: 48000, reorder_point: 60, safety_stock: 30, waste_rate_pct: 1.0, is_perishable: 0, shelf_life_days: 240, item_category: 'Sauces & Condiments', storage_requirement: 'Dry Room', allergen_info: 'Soy, Sesame' },
        { code: 'KOR-ING-09', name: 'Fresh Garlic, Ginger & Spring Onion', unit: 'kg', unit_cost_idr: 34000, reorder_point: 50, safety_stock: 25, waste_rate_pct: 4.5, is_perishable: 1, shelf_life_days: 10, item_category: 'Produce', storage_requirement: 'Chiller 4-8C', allergen_info: 'None' },
        { code: 'KOR-ING-10', name: 'Korean Frying Flour & Batter Mix', unit: 'kg', unit_cost_idr: 22000, reorder_point: 110, safety_stock: 55, waste_rate_pct: 1.5, is_perishable: 0, shelf_life_days: 180, item_category: 'Dry Goods', storage_requirement: 'Dry Room', allergen_info: 'Gluten' },
        { code: 'KOR-ING-11', name: 'High-Smoke Cooking Oil', unit: 'liter', unit_cost_idr: 21500, reorder_point: 140, safety_stock: 70, waste_rate_pct: 3.0, is_perishable: 0, shelf_life_days: 180, item_category: 'Oils', storage_requirement: 'Dry Room', allergen_info: 'None' },
        { code: 'KOR-ING-12', name: 'Mozzarella Stretch Cheese', unit: 'kg', unit_cost_idr: 96000, reorder_point: 40, safety_stock: 20, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 45, item_category: 'Dairy', storage_requirement: 'Chiller 2-4C', allergen_info: 'Milk' },
        { code: 'KOR-ING-13', name: 'Korean Noodles, Odeng & Soft Tofu', unit: 'kg', unit_cost_idr: 38000, reorder_point: 70, safety_stock: 35, waste_rate_pct: 3.5, is_perishable: 1, shelf_life_days: 14, item_category: 'Fresh Prep', storage_requirement: 'Chiller 2-5C', allergen_info: 'Soy, Wheat, Fish' },
        { code: 'KOR-ING-14', name: 'Korean Beverage Concentrates & RTD Cans', unit: 'unit', unit_cost_idr: 9800, reorder_point: 200, safety_stock: 100, waste_rate_pct: 0.5, is_perishable: 0, shelf_life_days: 270, item_category: 'Beverages', storage_requirement: 'Chiller 4-8C', allergen_info: 'Milk (select SKUs)' },
        makePkgIngredient(2200),
      ],
      recipes: {
        'KOR-01': [{ ingredient_code: 'KOR-ING-01', qty_per_unit: 0.14, yield_pct: 95, standard_portion_g: 140 }, { ingredient_code: 'KOR-ING-04', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'KOR-ING-08', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }],
        'KOR-02': [{ ingredient_code: 'KOR-ING-03', qty_per_unit: 0.15, yield_pct: 95, standard_portion_g: 150 }, { ingredient_code: 'KOR-ING-04', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'KOR-ING-07', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }],
        'KOR-03': [{ ingredient_code: 'KOR-ING-01', qty_per_unit: 0.28, yield_pct: 92, standard_portion_g: 280 }, { ingredient_code: 'KOR-ING-08', qty_per_unit: 0.05, yield_pct: 98, standard_portion_g: 50 }, { ingredient_code: 'KOR-ING-09', qty_per_unit: 0.04, yield_pct: 94, standard_portion_g: 40 }],
        'KOR-04': [{ ingredient_code: 'KOR-ING-02', qty_per_unit: 0.28, yield_pct: 94, standard_portion_g: 280 }, { ingredient_code: 'KOR-ING-10', qty_per_unit: 0.08, yield_pct: 97, standard_portion_g: 80 }, { ingredient_code: 'KOR-ING-11', qty_per_unit: 0.06, yield_pct: 95, standard_portion_g: 60 }],
        'KOR-05': [{ ingredient_code: 'KOR-ING-02', qty_per_unit: 0.28, yield_pct: 94, standard_portion_g: 280 }, { ingredient_code: 'KOR-ING-10', qty_per_unit: 0.08, yield_pct: 97, standard_portion_g: 80 }, { ingredient_code: 'KOR-ING-07', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }],
        'KOR-06': [{ ingredient_code: 'KOR-ING-02', qty_per_unit: 0.28, yield_pct: 94, standard_portion_g: 280 }, { ingredient_code: 'KOR-ING-10', qty_per_unit: 0.08, yield_pct: 97, standard_portion_g: 80 }, { ingredient_code: 'KOR-ING-08', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }],
        'KOR-07': [{ ingredient_code: 'KOR-ING-04', qty_per_unit: 0.20, yield_pct: 99, standard_portion_g: 200 }, { ingredient_code: 'KOR-ING-01', qty_per_unit: 0.09, yield_pct: 95, standard_portion_g: 90 }, { ingredient_code: 'KOR-ING-06', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }],
        'KOR-08': [{ ingredient_code: 'KOR-ING-04', qty_per_unit: 0.20, yield_pct: 99, standard_portion_g: 200 }, { ingredient_code: 'KOR-ING-06', qty_per_unit: 0.11, yield_pct: 98, standard_portion_g: 110 }, { ingredient_code: 'KOR-ING-08', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }],
        'KOR-09': [{ ingredient_code: 'KOR-ING-05', qty_per_unit: 0.22, yield_pct: 98, standard_portion_g: 220 }, { ingredient_code: 'KOR-ING-07', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }, { ingredient_code: 'KOR-ING-12', qty_per_unit: 0.06, yield_pct: 99, standard_portion_g: 60 }],
        'KOR-10': [{ ingredient_code: 'KOR-ING-13', qty_per_unit: 0.22, yield_pct: 98, standard_portion_g: 220 }, { ingredient_code: 'KOR-ING-08', qty_per_unit: 0.05, yield_pct: 98, standard_portion_g: 50 }, { ingredient_code: 'KOR-ING-09', qty_per_unit: 0.05, yield_pct: 94, standard_portion_g: 50 }],
        'KOR-11': [{ ingredient_code: 'KOR-ING-13', qty_per_unit: 0.20, yield_pct: 98, standard_portion_g: 200 }, { ingredient_code: 'KOR-ING-07', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }, { ingredient_code: 'KOR-ING-09', qty_per_unit: 0.03, yield_pct: 95, standard_portion_g: 30 }],
        'KOR-12': [{ ingredient_code: 'KOR-ING-13', qty_per_unit: 0.26, yield_pct: 97, standard_portion_g: 260 }, { ingredient_code: 'KOR-ING-07', qty_per_unit: 0.05, yield_pct: 98, standard_portion_g: 50 }, { ingredient_code: 'KOR-ING-09', qty_per_unit: 0.04, yield_pct: 95, standard_portion_g: 40 }],
        'KOR-13': [{ ingredient_code: 'KOR-ING-06', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }, { ingredient_code: 'KOR-ING-01', qty_per_unit: 0.08, yield_pct: 95, standard_portion_g: 80 }, { ingredient_code: 'KOR-ING-13', qty_per_unit: 0.12, yield_pct: 97, standard_portion_g: 120 }],
        'KOR-14': [{ ingredient_code: 'KOR-ING-06', qty_per_unit: 0.14, yield_pct: 98, standard_portion_g: 140 }],
        'KOR-15': [{ ingredient_code: 'KOR-ING-13', qty_per_unit: 0.18, yield_pct: 97, standard_portion_g: 180 }, { ingredient_code: 'KOR-ING-11', qty_per_unit: 0.04, yield_pct: 96, standard_portion_g: 40 }],
        'KOR-16': [{ ingredient_code: 'KOR-ING-13', qty_per_unit: 0.16, yield_pct: 97, standard_portion_g: 160 }, { ingredient_code: 'KOR-ING-08', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }],
        'KOR-17': [{ ingredient_code: 'KOR-ING-14', qty_per_unit: 1.0, yield_pct: 100, standard_portion_g: 250 }],
        'KOR-18': [{ ingredient_code: 'KOR-ING-14', qty_per_unit: 1.0, yield_pct: 100, standard_portion_g: 240 }],
        'KOR-19': [{ ingredient_code: 'KOR-ING-14', qty_per_unit: 0.85, yield_pct: 98, standard_portion_g: 300 }],
        'KOR-20': [{ ingredient_code: 'KOR-ING-14', qty_per_unit: 0.95, yield_pct: 98, standard_portion_g: 300 }],
      },
      suppliers: [
        { code: 'KOR-SUP-01', name: 'PT Hanbok Meat & Cold Chain', category: 'Proteins & Poultry', lead_time_days: 2, payment_terms_days: 21, rating: 4.8 },
        { code: 'KOR-SUP-02', name: 'CV K-Mart Foodservice Import', category: 'Korean Sauces & Pantry', lead_time_days: 4, payment_terms_days: 30, rating: 4.7 },
        { code: 'KOR-SUP-03', name: 'PT Agro Segar Nusantara', category: 'Fresh Produce & Dairy', lead_time_days: 1, payment_terms_days: 14, rating: 4.9 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 680000000,
      monthly_rent_base_idr: 36000000,
      monthly_utilities_base_idr: 11500000,
      monthly_marketing_base_idr: 9500000,
      corporate_opex_monthly_idr: 55000000,
      target_ebitda_margin_pct: 21.5,
      tam_idr: 2450000000000,
      sam_idr: 520000000000,
      som_idr: 48000000000,
      cac_idr: 42000,
      repeat_rate_pct: 38,
      pbjt_tax_rate_pct: 10,
      pph_corporate_rate_pct: 11,
      risk_free_rate_pct: 6.75,
      equity_risk_premium_pct: 8.5,
      debt_weight_pct: 25,
      terminal_growth_pct: 3.5,
    },
    simulation_defaults: {
      default_daily_tx: 280,
      base_aov_idr: 78000,
      seasonality_strength: 0.78,
      growth_rate_annual_pct: 14.0,
      inflation_pct: 3.5,
      discount_rate_avg: 0.036,
      waste_multiplier: 1.0,
      refund_rate: 0.015,
      cancellation_rate: 0.007,
      customer_repeat_rate: 0.38,
    },
  },

  // 2. JAPANESE RESTAURANT
  {
    template_id: 'INDUSTRY_JAPANESE',
    template_name: 'Japanese Ramen, Sushi & Donburi',
    industry_category: 'Restaurant',
    business_concept: 'Japanese Ramen & Donburi Bar',
    concepts_supported: ['Japanese Ramen', 'Sushi Restaurant', 'Japanese Bento', 'Donburi', 'Japanese Izakaya', 'Japanese Curry'],
    description: 'Japanese fast-casual & dining template featuring Ramen broths, Salmon Sushi, Gyudon, Chicken Katsu, Matcha Latte, and fresh cold-chain BOMs.',
    version: '1.1.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + PPh 21/25 Assumption',
    default_operating_model: 'Multi-Outlet Express Dining + Sushi Cold Prep Line',
    business_profile: {
      company_name: 'Kuroshio Ramen & Bento ID',
      legal_entity: 'PT Kuroshio Kuliner Jepang',
      business_category: 'Restaurant',
      restaurant_concept: 'Japanese Ramen & Donburi',
      business_model: 'Multi-Outlet Casual Dining + Central Dashi Commissary',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '10:30 - 22:00',
    },
    commercial: {
      product_categories: ['Ramen', 'Donburi & Bento', 'Sushi', 'Sides', 'Beverages'],
      products: [
        { sku: 'JPN-01', name: 'Shoyu Classic Ramen', category: 'Ramen', selling_price_idr: 58000, product_mix_pct: 12, packaging_cost_idr: 2800, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 5 },
        { sku: 'JPN-02', name: 'Sapporo Miso Ramen', category: 'Ramen', selling_price_idr: 64000, product_mix_pct: 10, packaging_cost_idr: 2800, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 5 },
        { sku: 'JPN-03', name: 'Rich Tonkotsu Ramen', category: 'Ramen', selling_price_idr: 69000, product_mix_pct: 12, packaging_cost_idr: 3000, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 6 },
        { sku: 'JPN-04', name: 'Crispy Chicken Katsu Curry', category: 'Donburi & Bento', selling_price_idr: 62000, product_mix_pct: 14, packaging_cost_idr: 2700, default_station: 'FRYING', prep_time_min: 3, cook_time_min: 7 },
        { sku: 'JPN-05', name: 'US Beef Gyudon Bowl', category: 'Donburi & Bento', selling_price_idr: 66000, product_mix_pct: 13, packaging_cost_idr: 2600, default_station: 'GRILLING', prep_time_min: 3, cook_time_min: 5 },
        { sku: 'JPN-06', name: 'Aburi Salmon Sushi Set (6 pcs)', category: 'Sushi', selling_price_idr: 78000, product_mix_pct: 8, packaging_cost_idr: 2900, default_station: 'ASSEMBLY', prep_time_min: 5, cook_time_min: 1 },
        { sku: 'JPN-07', name: 'California Crunch Roll (8 pcs)', category: 'Sushi', selling_price_idr: 56000, product_mix_pct: 7, packaging_cost_idr: 2500, default_station: 'ASSEMBLY', prep_time_min: 4, cook_time_min: 0 },
        { sku: 'JPN-08', name: 'Chicken Teriyaki Bento', category: 'Donburi & Bento', selling_price_idr: 64000, product_mix_pct: 8, packaging_cost_idr: 3100, default_station: 'GRILLING', prep_time_min: 4, cook_time_min: 6 },
        { sku: 'JPN-09', name: 'Ebi Tempura Platter', category: 'Sides', selling_price_idr: 48000, product_mix_pct: 5, packaging_cost_idr: 1900, default_station: 'FRYING', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'JPN-10', name: 'Pan-Seared Chicken Gyoza (5 pcs)', category: 'Sides', selling_price_idr: 34000, product_mix_pct: 5, packaging_cost_idr: 1500, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'JPN-11', name: 'Uji Matcha Oat Latte', category: 'Beverages', selling_price_idr: 34000, product_mix_pct: 6, packaging_cost_idr: 1500, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
      ],
      channels: DEFAULT_CHANNELS,
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [{ code: 'GYOZASET', name: 'Ramen + Gyoza Lunch Bundle -12%', channel_code: 'DINE_IN', discount_pct: 12, min_spend_idr: 85000 }],
    },
    operational: {
      seating_capacity: 46,
      kitchen_capacity_hourly: 52,
      target_prep_sec: 390,
      stations: [
        { code: 'ST-FRY', name: 'Katsu & Tempura Fryer', station_type: 'FRYING', capacity_slots: 6 },
        { code: 'ST-GRL', name: 'Gyudon, Teriyaki & Gyoza Grill', station_type: 'GRILLING', capacity_slots: 6 },
        { code: 'ST-ASM', name: 'Ramen Boiler & Sushi Cold Line', station_type: 'ASSEMBLY', capacity_slots: 8 },
        { code: 'ST-BEV', name: 'Matcha & Ocha Bar', station_type: 'BEVERAGE', capacity_slots: 4 },
        { code: 'ST-PCK', name: 'Bento Packing Station', station_type: 'PACKING', capacity_slots: 4 },
      ],
      employee_positions: [
        { role_title: 'Outlet Manager', base_salary_idr: 9000000, headcount_per_outlet: 1 },
        { role_title: 'Ramen & Sushi Chef', base_salary_idr: 6600000, headcount_per_outlet: 1 },
        { role_title: 'Kitchen Line Cook', base_salary_idr: 5000000, headcount_per_outlet: 2 },
        { role_title: 'Cashier & Service Crew', base_salary_idr: 4700000, headcount_per_outlet: 2 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'JPN-ING-01', name: 'Japanese Japonica Rice', unit: 'kg', unit_cost_idr: 26000, reorder_point: 200, safety_stock: 100, waste_rate_pct: 1.5, is_perishable: 0, shelf_life_days: 180, item_category: 'Dry Goods', storage_requirement: 'Dry Room', allergen_info: 'None' },
        { code: 'JPN-ING-02', name: 'Fresh Norwegian Salmon Fillet', unit: 'kg', unit_cost_idr: 245000, reorder_point: 35, safety_stock: 15, waste_rate_pct: 3.5, is_perishable: 1, shelf_life_days: 4, item_category: 'Seafood', storage_requirement: 'Chiller 0-2C', allergen_info: 'Fish' },
        { code: 'JPN-ING-03', name: 'Boneless Chicken Breast & Thigh', unit: 'kg', unit_cost_idr: 54000, reorder_point: 140, safety_stock: 70, waste_rate_pct: 2.8, is_perishable: 1, shelf_life_days: 5, item_category: 'Poultry', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'JPN-ING-04', name: 'Sliced US Beef Belly', unit: 'kg', unit_cost_idr: 136000, reorder_point: 65, safety_stock: 30, waste_rate_pct: 2.4, is_perishable: 1, shelf_life_days: 6, item_category: 'Beef', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'JPN-ING-05', name: 'Fresh Ramen Noodles', unit: 'kg', unit_cost_idr: 34000, reorder_point: 120, safety_stock: 60, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 10, item_category: 'Noodles', storage_requirement: 'Chiller 2-5C', allergen_info: 'Gluten, Egg' },
        { code: 'JPN-ING-06', name: 'Dashi, Miso & Shoyu Broth Base', unit: 'liter', unit_cost_idr: 42000, reorder_point: 110, safety_stock: 50, waste_rate_pct: 1.5, is_perishable: 1, shelf_life_days: 21, item_category: 'Broth & Sauces', storage_requirement: 'Chiller 2-5C', allergen_info: 'Soy, Fish' },
        { code: 'JPN-ING-07', name: 'Nori Seaweed, Panko & Mirin', unit: 'kg', unit_cost_idr: 68000, reorder_point: 45, safety_stock: 20, waste_rate_pct: 1.0, is_perishable: 0, shelf_life_days: 240, item_category: 'Pantry', storage_requirement: 'Dry Room', allergen_info: 'Gluten, Soy' },
        { code: 'JPN-ING-08', name: 'Ceremonial Matcha Powder & Milk', unit: 'kg', unit_cost_idr: 165000, reorder_point: 20, safety_stock: 10, waste_rate_pct: 1.5, is_perishable: 1, shelf_life_days: 90, item_category: 'Beverage Base', storage_requirement: 'Chiller 2-6C', allergen_info: 'Milk/Oat' },
        makePkgIngredient(2300),
      ],
      recipes: {
        'JPN-01': [{ ingredient_code: 'JPN-ING-05', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }, { ingredient_code: 'JPN-ING-06', qty_per_unit: 0.35, yield_pct: 96, standard_portion_g: 350 }],
        'JPN-02': [{ ingredient_code: 'JPN-ING-05', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }, { ingredient_code: 'JPN-ING-06', qty_per_unit: 0.38, yield_pct: 96, standard_portion_g: 380 }],
        'JPN-03': [{ ingredient_code: 'JPN-ING-05', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }, { ingredient_code: 'JPN-ING-06', qty_per_unit: 0.40, yield_pct: 96, standard_portion_g: 400 }, { ingredient_code: 'JPN-ING-03', qty_per_unit: 0.06, yield_pct: 95, standard_portion_g: 60 }],
        'JPN-04': [{ ingredient_code: 'JPN-ING-03', qty_per_unit: 0.18, yield_pct: 95, standard_portion_g: 180 }, { ingredient_code: 'JPN-ING-01', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'JPN-ING-07', qty_per_unit: 0.05, yield_pct: 96, standard_portion_g: 50 }],
        'JPN-05': [{ ingredient_code: 'JPN-ING-04', qty_per_unit: 0.14, yield_pct: 95, standard_portion_g: 140 }, { ingredient_code: 'JPN-ING-01', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'JPN-ING-06', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }],
        'JPN-06': [{ ingredient_code: 'JPN-ING-02', qty_per_unit: 0.12, yield_pct: 92, standard_portion_g: 120 }, { ingredient_code: 'JPN-ING-01', qty_per_unit: 0.14, yield_pct: 99, standard_portion_g: 140 }, { ingredient_code: 'JPN-ING-07', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }],
        'JPN-07': [{ ingredient_code: 'JPN-ING-01', qty_per_unit: 0.15, yield_pct: 99, standard_portion_g: 150 }, { ingredient_code: 'JPN-ING-02', qty_per_unit: 0.06, yield_pct: 94, standard_portion_g: 60 }, { ingredient_code: 'JPN-ING-07', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }],
        'JPN-08': [{ ingredient_code: 'JPN-ING-03', qty_per_unit: 0.18, yield_pct: 95, standard_portion_g: 180 }, { ingredient_code: 'JPN-ING-01', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'JPN-ING-06', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }],
        'JPN-09': [{ ingredient_code: 'JPN-ING-02', qty_per_unit: 0.08, yield_pct: 93, standard_portion_g: 80 }, { ingredient_code: 'JPN-ING-07', qty_per_unit: 0.06, yield_pct: 96, standard_portion_g: 60 }],
        'JPN-10': [{ ingredient_code: 'JPN-ING-03', qty_per_unit: 0.12, yield_pct: 96, standard_portion_g: 120 }, { ingredient_code: 'JPN-ING-07', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }],
        'JPN-11': [{ ingredient_code: 'JPN-ING-08', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }],
      },
      suppliers: [
        { code: 'JPN-SUP-01', name: 'PT Tsukiji Fresh Seafood ID', category: 'Seafood & Cold Chain', lead_time_days: 1, payment_terms_days: 14, rating: 4.9 },
        { code: 'JPN-SUP-02', name: 'CV Nippon Pantry Supply', category: 'Broths, Rice & Nori', lead_time_days: 3, payment_terms_days: 21, rating: 4.7 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 710000000,
      monthly_rent_base_idr: 38000000,
      monthly_utilities_base_idr: 12000000,
      monthly_marketing_base_idr: 8500000,
      corporate_opex_monthly_idr: 52000000,
      target_ebitda_margin_pct: 20.5,
      tam_idr: 2100000000000,
      sam_idr: 440000000000,
      som_idr: 42000000000,
      cac_idr: 45000,
      repeat_rate_pct: 36,
      pbjt_tax_rate_pct: 10,
      pph_corporate_rate_pct: 11,
      risk_free_rate_pct: 6.75,
      equity_risk_premium_pct: 8.5,
      debt_weight_pct: 25,
      terminal_growth_pct: 3.5,
    },
    simulation_defaults: { default_daily_tx: 270, base_aov_idr: 74000, seasonality_strength: 0.72, growth_rate_annual_pct: 12.5, inflation_pct: 3.5, discount_rate_avg: 0.03, waste_multiplier: 1.0, refund_rate: 0.014, cancellation_rate: 0.006, customer_repeat_rate: 0.36 },
  },

  // 3. WESTERN FAST FOOD
  {
    template_id: 'INDUSTRY_WESTERN_QSR',
    template_name: 'Western Fast Food & Burger QSR',
    industry_category: 'Fast Food',
    business_concept: 'Smash Burger & Crispy Chicken QSR',
    concepts_supported: ['Burger Restaurant', 'Fried Chicken', 'Sandwich Shop', 'Hotdog', 'Chicken Wings'],
    description: 'High-throughput Western QSR template with Classic Beef Burgers, Double Cheeseburgers, Crispy Chicken Burgers, Fries, Wings, Milkshakes & Drive-Thru readiness.',
    version: '1.1.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + Corporate PPh Assumption',
    default_operating_model: 'High-Speed Counter + Drive-Thru + Aggregator Delivery',
    business_profile: {
      company_name: 'MetroBurger QSR Indonesia',
      legal_entity: 'PT MetroBurger Cepat Saji',
      business_category: 'Fast Food',
      restaurant_concept: 'Burger & Crispy Wings QSR',
      business_model: 'High-Throughput Standardized QSR',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '09:00 - 23:00',
    },
    commercial: {
      product_categories: ['Burgers', 'Chicken & Wings', 'Sides', 'Beverages'],
      products: [
        { sku: 'WST-01', name: 'Classic Smash Beef Burger', category: 'Burgers', selling_price_idr: 49000, product_mix_pct: 18, packaging_cost_idr: 2100, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'WST-02', name: 'Double Cheddar Cheeseburger', category: 'Burgers', selling_price_idr: 65000, product_mix_pct: 15, packaging_cost_idr: 2300, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 5 },
        { sku: 'WST-03', name: 'Crispy Spicy Chicken Burger', category: 'Burgers', selling_price_idr: 46000, product_mix_pct: 15, packaging_cost_idr: 2100, default_station: 'FRYING', prep_time_min: 2, cook_time_min: 5 },
        { sku: 'WST-04', name: 'Buffalo Chicken Wings (6 pcs)', category: 'Chicken & Wings', selling_price_idr: 54000, product_mix_pct: 12, packaging_cost_idr: 2400, default_station: 'FRYING', prep_time_min: 2, cook_time_min: 7 },
        { sku: 'WST-05', name: 'Golden Chicken Nuggets (9 pcs)', category: 'Chicken & Wings', selling_price_idr: 39000, product_mix_pct: 9, packaging_cost_idr: 1800, default_station: 'FRYING', prep_time_min: 1, cook_time_min: 4 },
        { sku: 'WST-06', name: 'Crinkle Cut French Fries (L)', category: 'Sides', selling_price_idr: 26000, product_mix_pct: 14, packaging_cost_idr: 1100, default_station: 'FRYING', prep_time_min: 1, cook_time_min: 3 },
        { sku: 'WST-07', name: 'Creamy House Coleslaw', category: 'Sides', selling_price_idr: 19000, product_mix_pct: 4, packaging_cost_idr: 1000, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'WST-08', name: 'Vanilla Bean Thick Milkshake', category: 'Beverages', selling_price_idr: 32000, product_mix_pct: 7, packaging_cost_idr: 1500, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'WST-09', name: 'Fountain Soft Drink (L)', category: 'Beverages', selling_price_idr: 18000, product_mix_pct: 6, packaging_cost_idr: 900, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 0 },
      ],
      channels: [
        { code: 'DINE_IN', name: 'Dine-In', mix_pct: 32, commission_pct: 0, payment_fee_pct: 0.7, delivery_fee_idr: 0 },
        { code: 'TAKEAWAY', name: 'Takeaway', mix_pct: 22, commission_pct: 0, payment_fee_pct: 0.7, delivery_fee_idr: 0 },
        { code: 'DRIVE_THRU', name: 'Drive-Thru Lane', mix_pct: 18, commission_pct: 0, payment_fee_pct: 0.7, delivery_fee_idr: 0 },
        { code: 'DELIVERY', name: 'Direct Delivery', mix_pct: 6, commission_pct: 0, payment_fee_pct: 1.0, delivery_fee_idr: 4000 },
        { code: 'THIRD_PARTY', name: 'Aggregators', mix_pct: 22, commission_pct: 20, payment_fee_pct: 0, delivery_fee_idr: 0 },
      ],
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [{ code: 'BURGERTWO', name: 'Double Burger + Fries Combo -12%', channel_code: 'DRIVE_THRU', discount_pct: 12, min_spend_idr: 80000 }],
    },
    operational: {
      seating_capacity: 44,
      kitchen_capacity_hourly: 70,
      target_prep_sec: 240,
      stations: [
        { code: 'ST-GRL', name: 'Flat-Top Smash Grill', station_type: 'GRILLING', capacity_slots: 8 },
        { code: 'ST-FRY', name: 'High-Output Fries & Wings Bank', station_type: 'FRYING', capacity_slots: 10 },
        { code: 'ST-ASM', name: 'Burger Dressing Assembly', station_type: 'ASSEMBLY', capacity_slots: 6 },
        { code: 'ST-BEV', name: 'Shake & Fountain Station', station_type: 'BEVERAGE', capacity_slots: 5 },
        { code: 'ST-PCK', name: 'Drive-Thru & Bagging', station_type: 'PACKING', capacity_slots: 6 },
      ],
      employee_positions: [
        { role_title: 'Outlet Manager', base_salary_idr: 8800000, headcount_per_outlet: 1 },
        { role_title: 'Grill & Fryer Crew', base_salary_idr: 4900000, headcount_per_outlet: 3 },
        { role_title: 'Counter & Drive-Thru Cashier', base_salary_idr: 4700000, headcount_per_outlet: 2 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'WST-ING-01', name: 'Ground Beef Chuck Patty (80/20)', unit: 'kg', unit_cost_idr: 118000, reorder_point: 140, safety_stock: 70, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 5, item_category: 'Beef', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'WST-ING-02', name: 'Chicken Fillet & Wings Cut', unit: 'kg', unit_cost_idr: 52000, reorder_point: 180, safety_stock: 90, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 5, item_category: 'Poultry', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'WST-ING-03', name: 'Brioche Burger Buns', unit: 'unit', unit_cost_idr: 3400, reorder_point: 600, safety_stock: 300, waste_rate_pct: 3.0, is_perishable: 1, shelf_life_days: 4, item_category: 'Bakery', storage_requirement: 'Dry Room', allergen_info: 'Gluten, Egg, Milk' },
        { code: 'WST-ING-04', name: 'Cheddar Cheese Slices', unit: 'kg', unit_cost_idr: 105000, reorder_point: 45, safety_stock: 20, waste_rate_pct: 1.5, is_perishable: 1, shelf_life_days: 45, item_category: 'Dairy', storage_requirement: 'Chiller 2-4C', allergen_info: 'Milk' },
        { code: 'WST-ING-05', name: 'Frozen Shoestring/Crinkle Potato', unit: 'kg', unit_cost_idr: 29000, reorder_point: 220, safety_stock: 110, waste_rate_pct: 1.8, is_perishable: 1, shelf_life_days: 180, item_category: 'Frozen', storage_requirement: 'Freezer -18C', allergen_info: 'None' },
        { code: 'WST-ING-06', name: 'Lettuce, Cabbage & Burger Sauce Mix', unit: 'kg', unit_cost_idr: 36000, reorder_point: 80, safety_stock: 40, waste_rate_pct: 4.0, is_perishable: 1, shelf_life_days: 7, item_category: 'Produce & Sauce', storage_requirement: 'Chiller 2-6C', allergen_info: 'Egg, Mustard' },
        { code: 'WST-ING-07', name: 'Ice Cream Mix & Fountain Syrup', unit: 'liter', unit_cost_idr: 28000, reorder_point: 120, safety_stock: 60, waste_rate_pct: 1.0, is_perishable: 1, shelf_life_days: 60, item_category: 'Beverages', storage_requirement: 'Chiller 2-6C', allergen_info: 'Milk' },
        makePkgIngredient(1800),
      ],
      recipes: {
        'WST-01': [{ ingredient_code: 'WST-ING-01', qty_per_unit: 0.11, yield_pct: 96, standard_portion_g: 110 }, { ingredient_code: 'WST-ING-03', qty_per_unit: 1.0, yield_pct: 99, standard_portion_g: 70 }, { ingredient_code: 'WST-ING-06', qty_per_unit: 0.05, yield_pct: 95, standard_portion_g: 50 }],
        'WST-02': [{ ingredient_code: 'WST-ING-01', qty_per_unit: 0.21, yield_pct: 96, standard_portion_g: 210 }, { ingredient_code: 'WST-ING-03', qty_per_unit: 1.0, yield_pct: 99, standard_portion_g: 70 }, { ingredient_code: 'WST-ING-04', qty_per_unit: 0.04, yield_pct: 99, standard_portion_g: 40 }],
        'WST-03': [{ ingredient_code: 'WST-ING-02', qty_per_unit: 0.14, yield_pct: 95, standard_portion_g: 140 }, { ingredient_code: 'WST-ING-03', qty_per_unit: 1.0, yield_pct: 99, standard_portion_g: 70 }, { ingredient_code: 'WST-ING-06', qty_per_unit: 0.05, yield_pct: 95, standard_portion_g: 50 }],
        'WST-04': [{ ingredient_code: 'WST-ING-02', qty_per_unit: 0.28, yield_pct: 94, standard_portion_g: 280 }, { ingredient_code: 'WST-ING-06', qty_per_unit: 0.05, yield_pct: 97, standard_portion_g: 50 }],
        'WST-05': [{ ingredient_code: 'WST-ING-02', qty_per_unit: 0.20, yield_pct: 97, standard_portion_g: 200 }],
        'WST-06': [{ ingredient_code: 'WST-ING-05', qty_per_unit: 0.19, yield_pct: 95, standard_portion_g: 190 }],
        'WST-07': [{ ingredient_code: 'WST-ING-06', qty_per_unit: 0.14, yield_pct: 95, standard_portion_g: 140 }],
        'WST-08': [{ ingredient_code: 'WST-ING-07', qty_per_unit: 0.30, yield_pct: 98, standard_portion_g: 300 }],
        'WST-09': [{ ingredient_code: 'WST-ING-07', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 350 }],
      },
      suppliers: [
        { code: 'WST-SUP-01', name: 'PT Nusantara Patty & Cold Storage', category: 'Beef & Frozen Potato', lead_time_days: 2, payment_terms_days: 21, rating: 4.8 },
        { code: 'WST-SUP-02', name: 'PT Artisan Bun Bakery', category: 'Bakery & Dairy', lead_time_days: 1, payment_terms_days: 14, rating: 4.7 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 620000000, monthly_rent_base_idr: 32000000, monthly_utilities_base_idr: 10500000, monthly_marketing_base_idr: 8000000, corporate_opex_monthly_idr: 48000000, target_ebitda_margin_pct: 22.0,
      tam_idr: 3200000000000, sam_idr: 680000000000, som_idr: 54000000000, cac_idr: 36000, repeat_rate_pct: 40, pbjt_tax_rate_pct: 10, pph_corporate_rate_pct: 11, risk_free_rate_pct: 6.75, equity_risk_premium_pct: 8.5, debt_weight_pct: 30, terminal_growth_pct: 3.5,
    },
    simulation_defaults: { default_daily_tx: 380, base_aov_idr: 58000, seasonality_strength: 0.75, growth_rate_annual_pct: 13.0, inflation_pct: 3.5, discount_rate_avg: 0.032, waste_multiplier: 1.0, refund_rate: 0.012, cancellation_rate: 0.006, customer_repeat_rate: 0.40 },
  },

  // 4. INDONESIAN RESTAURANT
  {
    template_id: 'INDUSTRY_INDONESIAN',
    template_name: 'Indonesian Heritage & Ayam Geprek QSR',
    industry_category: 'Restaurant',
    business_concept: 'Indonesian Rice Bowl & Ayam Geprek',
    concepts_supported: ['Warung Makan', 'Padang Restaurant', 'Ayam Geprek', 'Indonesian Casual Dining', 'Rice Bowl', 'Indonesian Street Food'],
    description: 'Local Indonesian culinary template featuring Rendang, Ayam Bakar, Ayam Geprek, Nasi Goreng, Soto Ayam, Rawon, Sate Ayam, Gado-Gado, and Es Teh/Jeruk.',
    version: '1.1.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + UMKM / Corporate PPh Assumption',
    default_operating_model: 'High-Volume Local QSR + Central Spice Paste Kitchen',
    business_profile: {
      company_name: 'Nusantara Rasa Group',
      legal_entity: 'PT Nusantara Rasa Kuliner',
      business_category: 'Restaurant',
      restaurant_concept: 'Indonesian Modern QSR & Rice Bowls',
      business_model: 'Central Bumbu Commissary + Multi-Outlet Express',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '08:00 - 22:00',
    },
    commercial: {
      product_categories: ['Heritage Mains', 'Geprek & Grill', 'Noodles & Soup', 'Beverages'],
      products: [
        { sku: 'IDN-01', name: 'Nasi Rendang Sapi Minang', category: 'Heritage Mains', selling_price_idr: 56000, product_mix_pct: 13, packaging_cost_idr: 2400, default_station: 'ASSEMBLY', prep_time_min: 2, cook_time_min: 3 },
        { sku: 'IDN-02', name: 'Ayam Bakar Madu & Sambal Terasi', category: 'Geprek & Grill', selling_price_idr: 44000, product_mix_pct: 15, packaging_cost_idr: 2200, default_station: 'GRILLING', prep_time_min: 3, cook_time_min: 6 },
        { sku: 'IDN-03', name: 'Ayam Geprek Sambal Bawang', category: 'Geprek & Grill', selling_price_idr: 36000, product_mix_pct: 18, packaging_cost_idr: 2000, default_station: 'FRYING', prep_time_min: 2, cook_time_min: 5 },
        { sku: 'IDN-04', name: 'Nasi Goreng Kampung Spesial', category: 'Heritage Mains', selling_price_idr: 42000, product_mix_pct: 11, packaging_cost_idr: 2100, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 5 },
        { sku: 'IDN-05', name: 'Mie Goreng Tek-Tek Jawa', category: 'Noodles & Soup', selling_price_idr: 39000, product_mix_pct: 7, packaging_cost_idr: 2000, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'IDN-06', name: 'Soto Ayam Lamongan Koya', category: 'Noodles & Soup', selling_price_idr: 41000, product_mix_pct: 7, packaging_cost_idr: 2400, default_station: 'ASSEMBLY', prep_time_min: 2, cook_time_min: 3 },
        { sku: 'IDN-07', name: 'Rawon Daging Surabaya', category: 'Noodles & Soup', selling_price_idr: 54000, product_mix_pct: 5, packaging_cost_idr: 2500, default_station: 'ASSEMBLY', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'IDN-08', name: 'Sate Ayam Madura (10 Tusuk)', category: 'Geprek & Grill', selling_price_idr: 46000, product_mix_pct: 9, packaging_cost_idr: 2200, default_station: 'GRILLING', prep_time_min: 3, cook_time_min: 7 },
        { sku: 'IDN-09', name: 'Gado-Gado Siram Kacang', category: 'Heritage Mains', selling_price_idr: 35000, product_mix_pct: 4, packaging_cost_idr: 2000, default_station: 'PACKING', prep_time_min: 3, cook_time_min: 0 },
        { sku: 'IDN-10', name: 'Es Teh Manis Melati (Jumbo)', category: 'Beverages', selling_price_idr: 12000, product_mix_pct: 7, packaging_cost_idr: 800, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'IDN-11', name: 'Es Jeruk Peras Murni', category: 'Beverages', selling_price_idr: 18000, product_mix_pct: 4, packaging_cost_idr: 900, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
      ],
      channels: DEFAULT_CHANNELS,
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [{ code: 'GEPREKHEMAT', name: 'Paket Geprek + Es Teh Hemat 10%', channel_code: 'DINE_IN', discount_pct: 10, min_spend_idr: 45000 }],
    },
    operational: {
      seating_capacity: 50,
      kitchen_capacity_hourly: 65,
      target_prep_sec: 300,
      stations: [
        { code: 'ST-FRY', name: 'Ayam Geprek Fryer Line', station_type: 'FRYING', capacity_slots: 8 },
        { code: 'ST-GRL', name: 'Sate, Ayam Bakar & Wok Station', station_type: 'GRILLING', capacity_slots: 8 },
        { code: 'ST-ASM', name: 'Rendang, Soto & Rawon Hot Well', station_type: 'ASSEMBLY', capacity_slots: 6 },
        { code: 'ST-BEV', name: 'Tea & Fresh Citrus Bar', station_type: 'BEVERAGE', capacity_slots: 4 },
        { code: 'ST-PCK', name: 'Takeaway & Online Order Packing', station_type: 'PACKING', capacity_slots: 5 },
      ],
      employee_positions: [
        { role_title: 'Outlet Manager', base_salary_idr: 8200000, headcount_per_outlet: 1 },
        { role_title: 'Wok & Grill Cook', base_salary_idr: 4900000, headcount_per_outlet: 2 },
        { role_title: 'Cashier & Runner', base_salary_idr: 4500000, headcount_per_outlet: 2 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'IDN-ING-01', name: 'Daging Sapi Sengkel & Sandung Lamur', unit: 'kg', unit_cost_idr: 132000, reorder_point: 80, safety_stock: 40, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 5, item_category: 'Beef', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'IDN-ING-02', name: 'Ayam Fillet & Potong Segar', unit: 'kg', unit_cost_idr: 46000, reorder_point: 220, safety_stock: 110, waste_rate_pct: 2.8, is_perishable: 1, shelf_life_days: 4, item_category: 'Poultry', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        { code: 'IDN-ING-03', name: 'Beras Pandan Wangi Premium', unit: 'kg', unit_cost_idr: 15500, reorder_point: 350, safety_stock: 150, waste_rate_pct: 1.2, is_perishable: 0, shelf_life_days: 180, item_category: 'Dry Goods', storage_requirement: 'Dry Room', allergen_info: 'None' },
        { code: 'IDN-ING-04', name: 'Bumbu Rendang, Soto, Rawon & Sambal', unit: 'kg', unit_cost_idr: 38000, reorder_point: 120, safety_stock: 60, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 14, item_category: 'Spices & Sambal', storage_requirement: 'Chiller 2-6C', allergen_info: 'Peanuts (select)' },
        { code: 'IDN-ING-05', name: 'Mie Kuning & Sayuran Segar', unit: 'kg', unit_cost_idr: 22000, reorder_point: 90, safety_stock: 45, waste_rate_pct: 4.5, is_perishable: 1, shelf_life_days: 5, item_category: 'Produce & Noodles', storage_requirement: 'Chiller 4-8C', allergen_info: 'Gluten' },
        { code: 'IDN-ING-06', name: 'Daun Teh Melati & Jeruk Peras', unit: 'kg', unit_cost_idr: 24000, reorder_point: 70, safety_stock: 35, waste_rate_pct: 3.0, is_perishable: 1, shelf_life_days: 14, item_category: 'Beverage Produce', storage_requirement: 'Chiller 4-8C', allergen_info: 'None' },
        makePkgIngredient(1700),
      ],
      recipes: {
        'IDN-01': [{ ingredient_code: 'IDN-ING-01', qty_per_unit: 0.14, yield_pct: 94, standard_portion_g: 140 }, { ingredient_code: 'IDN-ING-03', qty_per_unit: 0.20, yield_pct: 99, standard_portion_g: 200 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }],
        'IDN-02': [{ ingredient_code: 'IDN-ING-02', qty_per_unit: 0.22, yield_pct: 93, standard_portion_g: 220 }, { ingredient_code: 'IDN-ING-03', qty_per_unit: 0.20, yield_pct: 99, standard_portion_g: 200 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.05, yield_pct: 97, standard_portion_g: 50 }],
        'IDN-03': [{ ingredient_code: 'IDN-ING-02', qty_per_unit: 0.19, yield_pct: 95, standard_portion_g: 190 }, { ingredient_code: 'IDN-ING-03', qty_per_unit: 0.20, yield_pct: 99, standard_portion_g: 200 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.05, yield_pct: 97, standard_portion_g: 50 }],
        'IDN-04': [{ ingredient_code: 'IDN-ING-03', qty_per_unit: 0.22, yield_pct: 99, standard_portion_g: 220 }, { ingredient_code: 'IDN-ING-02', qty_per_unit: 0.08, yield_pct: 95, standard_portion_g: 80 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }],
        'IDN-05': [{ ingredient_code: 'IDN-ING-05', qty_per_unit: 0.20, yield_pct: 97, standard_portion_g: 200 }, { ingredient_code: 'IDN-ING-02', qty_per_unit: 0.07, yield_pct: 95, standard_portion_g: 70 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }],
        'IDN-06': [{ ingredient_code: 'IDN-ING-02', qty_per_unit: 0.14, yield_pct: 95, standard_portion_g: 140 }, { ingredient_code: 'IDN-ING-03', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.05, yield_pct: 97, standard_portion_g: 50 }],
        'IDN-07': [{ ingredient_code: 'IDN-ING-01', qty_per_unit: 0.13, yield_pct: 94, standard_portion_g: 130 }, { ingredient_code: 'IDN-ING-03', qty_per_unit: 0.18, yield_pct: 99, standard_portion_g: 180 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.06, yield_pct: 97, standard_portion_g: 60 }],
        'IDN-08': [{ ingredient_code: 'IDN-ING-02', qty_per_unit: 0.20, yield_pct: 94, standard_portion_g: 200 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.07, yield_pct: 98, standard_portion_g: 70 }],
        'IDN-09': [{ ingredient_code: 'IDN-ING-05', qty_per_unit: 0.22, yield_pct: 94, standard_portion_g: 220 }, { ingredient_code: 'IDN-ING-04', qty_per_unit: 0.09, yield_pct: 98, standard_portion_g: 90 }],
        'IDN-10': [{ ingredient_code: 'IDN-ING-06', qty_per_unit: 0.02, yield_pct: 99, standard_portion_g: 20 }],
        'IDN-11': [{ ingredient_code: 'IDN-ING-06', qty_per_unit: 0.18, yield_pct: 92, standard_portion_g: 180 }],
      },
      suppliers: [
        { code: 'IDN-SUP-01', name: 'PT Agro Ternak Jawa', category: 'Beef & Poultry', lead_time_days: 1, payment_terms_days: 14, rating: 4.8 },
        { code: 'IDN-SUP-02', name: 'CV Rempah Nusantara Sentosa', category: 'Rice & Spices', lead_time_days: 2, payment_terms_days: 21, rating: 4.9 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 480000000, monthly_rent_base_idr: 25000000, monthly_utilities_base_idr: 8500000, monthly_marketing_base_idr: 6500000, corporate_opex_monthly_idr: 42000000, target_ebitda_margin_pct: 23.0,
      tam_idr: 4500000000000, sam_idr: 920000000000, som_idr: 64000000000, cac_idr: 28000, repeat_rate_pct: 46, pbjt_tax_rate_pct: 10, pph_corporate_rate_pct: 11, risk_free_rate_pct: 6.75, equity_risk_premium_pct: 8.5, debt_weight_pct: 20, terminal_growth_pct: 3.5,
    },
    simulation_defaults: { default_daily_tx: 410, base_aov_idr: 47000, seasonality_strength: 0.70, growth_rate_annual_pct: 11.5, inflation_pct: 3.5, discount_rate_avg: 0.028, waste_multiplier: 1.0, refund_rate: 0.011, cancellation_rate: 0.005, customer_repeat_rate: 0.46 },
  },

  // 5. COFFEE SHOP & BAKERY
  {
    template_id: 'INDUSTRY_COFFEE_BAKERY',
    template_name: 'Specialty Coffee Shop & Artisan Bakery',
    industry_category: 'Coffee & Bakery',
    business_concept: 'Specialty Coffee & Pastry',
    concepts_supported: ['Specialty Coffee', 'Modern Coffee Shop', 'Artisan Bakery', 'Dessert Cafe', 'Coffee & Pastry'],
    description: 'High-margin espresso bar & viennoiserie model with Espresso, Americano, Latte, Cappuccino, Matcha, Croissants, Cinnamon Rolls, Donuts, Cheesecake, and Sandwiches.',
    version: '1.1.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + Bakery Retail Assumption',
    default_operating_model: 'Morning Peak Espresso Bar + Central Bakehouse Supply',
    business_profile: {
      company_name: 'KopiLoom & Bakehouse',
      legal_entity: 'PT KopiLoom Artisan Indonesia',
      business_category: 'Coffee & Bakery',
      restaurant_concept: 'Specialty Coffee & Viennoiserie',
      business_model: 'Central Pastry Commissary + Neighborhood Coffee Bars',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '07:00 - 22:00',
    },
    commercial: {
      product_categories: ['Espresso & Coffee', 'Non-Coffee', 'Bakery & Pastry', 'Cakes & Savoury'],
      products: [
        { sku: 'COF-01', name: 'Double Espresso Shot', category: 'Espresso & Coffee', selling_price_idr: 25000, product_mix_pct: 6, packaging_cost_idr: 1100, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 1 },
        { sku: 'COF-02', name: 'Iced Americano Single Origin', category: 'Espresso & Coffee', selling_price_idr: 29000, product_mix_pct: 12, packaging_cost_idr: 1300, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 1 },
        { sku: 'COF-03', name: 'Signature Cafe Latte', category: 'Espresso & Coffee', selling_price_idr: 36000, product_mix_pct: 22, packaging_cost_idr: 1400, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 1 },
        { sku: 'COF-04', name: 'Velvet Cappuccino', category: 'Espresso & Coffee', selling_price_idr: 36000, product_mix_pct: 10, packaging_cost_idr: 1400, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 1 },
        { sku: 'COF-05', name: 'Kyoto Matcha Cream Latte', category: 'Non-Coffee', selling_price_idr: 39000, product_mix_pct: 9, packaging_cost_idr: 1500, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'COF-06', name: 'Belgian Dark Chocolate', category: 'Non-Coffee', selling_price_idr: 38000, product_mix_pct: 7, packaging_cost_idr: 1400, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'COF-07', name: 'French Butter Croissant', category: 'Bakery & Pastry', selling_price_idr: 32000, product_mix_pct: 11, packaging_cost_idr: 1200, default_station: 'ASSEMBLY', prep_time_min: 1, cook_time_min: 2 },
        { sku: 'COF-08', name: 'Glazed Cinnamon Roll', category: 'Bakery & Pastry', selling_price_idr: 34000, product_mix_pct: 7, packaging_cost_idr: 1300, default_station: 'ASSEMBLY', prep_time_min: 1, cook_time_min: 2 },
        { sku: 'COF-09', name: 'Artisan Brioche Donut', category: 'Bakery & Pastry', selling_price_idr: 24000, product_mix_pct: 6, packaging_cost_idr: 1100, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'COF-10', name: 'Burnt Basque Cheesecake Slice', category: 'Cakes & Savoury', selling_price_idr: 48000, product_mix_pct: 5, packaging_cost_idr: 1800, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'COF-11', name: 'Smoked Beef Cheese Sandwich', category: 'Cakes & Savoury', selling_price_idr: 49000, product_mix_pct: 5, packaging_cost_idr: 1900, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 3 },
      ],
      channels: DEFAULT_CHANNELS,
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [{ code: 'MORNINGPAIR', name: 'Coffee + Croissant Morning Bundle -15%', channel_code: 'TAKEAWAY', discount_pct: 15, min_spend_idr: 55000 }],
    },
    operational: {
      seating_capacity: 38,
      kitchen_capacity_hourly: 60,
      target_prep_sec: 180,
      stations: [
        { code: 'ST-BEV', name: 'Espresso & Pour-Over Bar', station_type: 'BEVERAGE', capacity_slots: 8 },
        { code: 'ST-ASM', name: 'Pastry Warming Oven', station_type: 'ASSEMBLY', capacity_slots: 5 },
        { code: 'ST-GRL', name: 'Panini & Sandwich Press', station_type: 'GRILLING', capacity_slots: 4 },
        { code: 'ST-PCK', name: 'Grab & Go Pastry Counter', station_type: 'PACKING', capacity_slots: 4 },
      ],
      employee_positions: [
        { role_title: 'Cafe Store Manager', base_salary_idr: 8400000, headcount_per_outlet: 1 },
        { role_title: 'Head Barista & Roastery Liaison', base_salary_idr: 5500000, headcount_per_outlet: 2 },
        { role_title: 'Pastry & Cashier Crew', base_salary_idr: 4600000, headcount_per_outlet: 2 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'COF-ING-01', name: 'Arabica Specialty Espresso Roast Beans', unit: 'kg', unit_cost_idr: 235000, reorder_point: 45, safety_stock: 20, waste_rate_pct: 1.5, is_perishable: 0, shelf_life_days: 90, item_category: 'Coffee Beans', storage_requirement: 'Cool Pantry', allergen_info: 'None' },
        { code: 'COF-ING-02', name: 'Fresh Full-Cream & Oat Barista Milk', unit: 'liter', unit_cost_idr: 24500, reorder_point: 260, safety_stock: 120, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 14, item_category: 'Dairy & Alt Milk', storage_requirement: 'Chiller 2-5C', allergen_info: 'Milk, Oat' },
        { code: 'COF-ING-03', name: 'French Pastry Butter, Flour & Sugar', unit: 'kg', unit_cost_idr: 58000, reorder_point: 110, safety_stock: 50, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 45, item_category: 'Bakery Base', storage_requirement: 'Chiller / Dry', allergen_info: 'Gluten, Milk' },
        { code: 'COF-ING-04', name: 'Belgian Chocolate & Matcha Base', unit: 'kg', unit_cost_idr: 155000, reorder_point: 35, safety_stock: 15, waste_rate_pct: 1.5, is_perishable: 0, shelf_life_days: 180, item_category: 'Beverage Powder', storage_requirement: 'Cool Pantry', allergen_info: 'Milk (Choc)' },
        { code: 'COF-ING-05', name: 'Cream Cheese, Smoked Beef & Sourdough', unit: 'kg', unit_cost_idr: 112000, reorder_point: 45, safety_stock: 20, waste_rate_pct: 3.5, is_perishable: 1, shelf_life_days: 10, item_category: 'Cold Kitchen', storage_requirement: 'Chiller 2-4C', allergen_info: 'Gluten, Milk' },
        makePkgIngredient(1400),
      ],
      recipes: {
        'COF-01': [{ ingredient_code: 'COF-ING-01', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }],
        'COF-02': [{ ingredient_code: 'COF-ING-01', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }],
        'COF-03': [{ ingredient_code: 'COF-ING-01', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }, { ingredient_code: 'COF-ING-02', qty_per_unit: 0.22, yield_pct: 96, standard_portion_g: 220 }],
        'COF-04': [{ ingredient_code: 'COF-ING-01', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }, { ingredient_code: 'COF-ING-02', qty_per_unit: 0.18, yield_pct: 96, standard_portion_g: 180 }],
        'COF-05': [{ ingredient_code: 'COF-ING-04', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }, { ingredient_code: 'COF-ING-02', qty_per_unit: 0.22, yield_pct: 96, standard_portion_g: 220 }],
        'COF-06': [{ ingredient_code: 'COF-ING-04', qty_per_unit: 0.04, yield_pct: 98, standard_portion_g: 40 }, { ingredient_code: 'COF-ING-02', qty_per_unit: 0.22, yield_pct: 96, standard_portion_g: 220 }],
        'COF-07': [{ ingredient_code: 'COF-ING-03', qty_per_unit: 0.14, yield_pct: 95, standard_portion_g: 140 }],
        'COF-08': [{ ingredient_code: 'COF-ING-03', qty_per_unit: 0.16, yield_pct: 95, standard_portion_g: 160 }],
        'COF-09': [{ ingredient_code: 'COF-ING-03', qty_per_unit: 0.11, yield_pct: 96, standard_portion_g: 110 }],
        'COF-10': [{ ingredient_code: 'COF-ING-05', qty_per_unit: 0.14, yield_pct: 96, standard_portion_g: 140 }],
        'COF-11': [{ ingredient_code: 'COF-ING-05', qty_per_unit: 0.16, yield_pct: 95, standard_portion_g: 160 }],
      },
      suppliers: [
        { code: 'COF-SUP-01', name: 'PT Gayo Roastery Collective', category: 'Coffee Beans', lead_time_days: 3, payment_terms_days: 21, rating: 4.9 },
        { code: 'COF-SUP-02', name: 'CV Dairy & Butter Artisan', category: 'Milk, Butter & Cheese', lead_time_days: 2, payment_terms_days: 14, rating: 4.8 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 440000000, monthly_rent_base_idr: 29000000, monthly_utilities_base_idr: 7800000, monthly_marketing_base_idr: 6800000, corporate_opex_monthly_idr: 40000000, target_ebitda_margin_pct: 25.0,
      tam_idr: 2900000000000, sam_idr: 610000000000, som_idr: 46000000000, cac_idr: 26000, repeat_rate_pct: 52, pbjt_tax_rate_pct: 10, pph_corporate_rate_pct: 11, risk_free_rate_pct: 6.75, equity_risk_premium_pct: 8.5, debt_weight_pct: 20, terminal_growth_pct: 3.5,
    },
    simulation_defaults: { default_daily_tx: 340, base_aov_idr: 46000, seasonality_strength: 0.65, growth_rate_annual_pct: 14.5, inflation_pct: 3.5, discount_rate_avg: 0.03, waste_multiplier: 1.0, refund_rate: 0.01, cancellation_rate: 0.005, customer_repeat_rate: 0.52 },
  },

  // 6. PIZZA & ITALIAN RESTAURANT
  {
    template_id: 'INDUSTRY_ITALIAN',
    template_name: 'Pizza & Italian Casual Dining',
    industry_category: 'Restaurant',
    business_concept: 'Wood-Fired Pizza & Pasta Kitchen',
    concepts_supported: ['Pizza Restaurant', 'Italian Casual Dining', 'Pasta Bar', 'Delivery Pizzeria'],
    description: 'High-AOV sharing pizza & handmade pasta concept featuring Margherita, Pepperoni, Meat Lovers, Carbonara, Bolognese, Lasagna, Garlic Bread, and Tiramisu.',
    version: '1.0.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + Corporate PPh Assumption',
    default_operating_model: 'Stone-Oven Kitchen + Group Sharing Dine-In & Delivery',
    business_profile: {
      company_name: 'FornoVeloce Pizza ID',
      legal_entity: 'PT FornoVeloce Italia Nusantara',
      business_category: 'Restaurant',
      restaurant_concept: 'Artisan Pizza & Pasta Dining',
      business_model: 'Multi-Outlet Pizza & Pasta Chain',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '11:00 - 22:30',
    },
    commercial: {
      product_categories: ['Artisan Pizza', 'Pasta & Baked', 'Appetizer', 'Dessert'],
      products: [
        { sku: 'ITA-01', name: 'Classic Pizza Margherita (12")', category: 'Artisan Pizza', selling_price_idr: 88000, product_mix_pct: 16, packaging_cost_idr: 3600, default_station: 'GRILLING', prep_time_min: 4, cook_time_min: 6 },
        { sku: 'ITA-02', name: 'Crispy Beef Pepperoni Pizza (12")', category: 'Artisan Pizza', selling_price_idr: 108000, product_mix_pct: 22, packaging_cost_idr: 3800, default_station: 'GRILLING', prep_time_min: 4, cook_time_min: 6 },
        { sku: 'ITA-03', name: 'Loaded Meat Lovers Pizza (12")', category: 'Artisan Pizza', selling_price_idr: 124000, product_mix_pct: 15, packaging_cost_idr: 3800, default_station: 'GRILLING', prep_time_min: 5, cook_time_min: 7 },
        { sku: 'ITA-04', name: 'Creamy Smoked Beef Carbonara', category: 'Pasta & Baked', selling_price_idr: 68000, product_mix_pct: 14, packaging_cost_idr: 2500, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 6 },
        { sku: 'ITA-05', name: 'Slow-Cooked Beef Bolognese', category: 'Pasta & Baked', selling_price_idr: 66000, product_mix_pct: 12, packaging_cost_idr: 2500, default_station: 'ASSEMBLY', prep_time_min: 3, cook_time_min: 6 },
        { sku: 'ITA-06', name: 'Baked Beef Lasagna Al Forno', category: 'Pasta & Baked', selling_price_idr: 78000, product_mix_pct: 8, packaging_cost_idr: 2800, default_station: 'GRILLING', prep_time_min: 3, cook_time_min: 8 },
        { sku: 'ITA-07', name: 'Herb Butter Garlic Bread (4 pcs)', category: 'Appetizer', selling_price_idr: 34000, product_mix_pct: 7, packaging_cost_idr: 1400, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'ITA-08', name: 'Espresso Mascarpone Tiramisu', category: 'Dessert', selling_price_idr: 48000, product_mix_pct: 6, packaging_cost_idr: 1800, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
      ],
      channels: DEFAULT_CHANNELS,
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [{ code: 'PIZZANIGHT', name: 'Pizza + Garlic Bread Weekend -12%', channel_code: 'DELIVERY', discount_pct: 12, min_spend_idr: 110000 }],
    },
    operational: {
      seating_capacity: 54,
      kitchen_capacity_hourly: 48,
      target_prep_sec: 480,
      stations: [
        { code: 'ST-GRL', name: 'Deck Pizza Oven & Bake Line', station_type: 'GRILLING', capacity_slots: 8 },
        { code: 'ST-ASM', name: 'Pasta Saute & Dough Stretch', station_type: 'ASSEMBLY', capacity_slots: 6 },
        { code: 'ST-PCK', name: 'Pizza Box & Dessert Station', station_type: 'PACKING', capacity_slots: 5 },
      ],
      employee_positions: [
        { role_title: 'Outlet Manager', base_salary_idr: 9200000, headcount_per_outlet: 1 },
        { role_title: 'Pizzaiolo & Pasta Chef', base_salary_idr: 6500000, headcount_per_outlet: 2 },
        { role_title: 'Cashier & Floor Server', base_salary_idr: 4800000, headcount_per_outlet: 2 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'ITA-ING-01', name: '00 Pizza Dough Flour & Dry Pasta', unit: 'kg', unit_cost_idr: 29000, reorder_point: 180, safety_stock: 80, waste_rate_pct: 2.0, is_perishable: 0, shelf_life_days: 180, item_category: 'Flour & Pasta', storage_requirement: 'Dry Room', allergen_info: 'Gluten' },
        { code: 'ITA-ING-02', name: 'Fior di Latte & Mozzarella Cheese', unit: 'kg', unit_cost_idr: 108000, reorder_point: 95, safety_stock: 45, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 30, item_category: 'Dairy', storage_requirement: 'Chiller 2-4C', allergen_info: 'Milk' },
        { code: 'ITA-ING-03', name: 'San Marzano Tomato Passata & Cream', unit: 'liter', unit_cost_idr: 44000, reorder_point: 110, safety_stock: 50, waste_rate_pct: 1.5, is_perishable: 1, shelf_life_days: 60, item_category: 'Sauces & Dairy', storage_requirement: 'Chiller 2-6C', allergen_info: 'Milk (Cream)' },
        { code: 'ITA-ING-04', name: 'Halal Beef Pepperoni, Sausage & Minced Beef', unit: 'kg', unit_cost_idr: 142000, reorder_point: 80, safety_stock: 40, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 14, item_category: 'Meat', storage_requirement: 'Chiller 0-4C', allergen_info: 'None' },
        makePkgIngredient(3200),
      ],
      recipes: {
        'ITA-01': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.28, yield_pct: 96, standard_portion_g: 280 }, { ingredient_code: 'ITA-ING-02', qty_per_unit: 0.14, yield_pct: 98, standard_portion_g: 140 }, { ingredient_code: 'ITA-ING-03', qty_per_unit: 0.10, yield_pct: 98, standard_portion_g: 100 }],
        'ITA-02': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.28, yield_pct: 96, standard_portion_g: 280 }, { ingredient_code: 'ITA-ING-02', qty_per_unit: 0.14, yield_pct: 98, standard_portion_g: 140 }, { ingredient_code: 'ITA-ING-04', qty_per_unit: 0.10, yield_pct: 97, standard_portion_g: 100 }],
        'ITA-03': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.28, yield_pct: 96, standard_portion_g: 280 }, { ingredient_code: 'ITA-ING-02', qty_per_unit: 0.15, yield_pct: 98, standard_portion_g: 150 }, { ingredient_code: 'ITA-ING-04', qty_per_unit: 0.16, yield_pct: 96, standard_portion_g: 160 }],
        'ITA-04': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }, { ingredient_code: 'ITA-ING-03', qty_per_unit: 0.12, yield_pct: 97, standard_portion_g: 120 }, { ingredient_code: 'ITA-ING-04', qty_per_unit: 0.06, yield_pct: 97, standard_portion_g: 60 }],
        'ITA-05': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }, { ingredient_code: 'ITA-ING-03', qty_per_unit: 0.14, yield_pct: 97, standard_portion_g: 140 }, { ingredient_code: 'ITA-ING-04', qty_per_unit: 0.09, yield_pct: 96, standard_portion_g: 90 }],
        'ITA-06': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.15, yield_pct: 96, standard_portion_g: 150 }, { ingredient_code: 'ITA-ING-02', qty_per_unit: 0.10, yield_pct: 98, standard_portion_g: 100 }, { ingredient_code: 'ITA-ING-04', qty_per_unit: 0.11, yield_pct: 96, standard_portion_g: 110 }],
        'ITA-07': [{ ingredient_code: 'ITA-ING-01', qty_per_unit: 0.14, yield_pct: 97, standard_portion_g: 140 }],
        'ITA-08': [{ ingredient_code: 'ITA-ING-03', qty_per_unit: 0.12, yield_pct: 97, standard_portion_g: 120 }, { ingredient_code: 'ITA-ING-02', qty_per_unit: 0.06, yield_pct: 98, standard_portion_g: 60 }],
      },
      suppliers: [
        { code: 'ITA-SUP-01', name: 'PT Bella Importir Keju & Tepung', category: 'Italian Dry & Dairy', lead_time_days: 3, payment_terms_days: 21, rating: 4.8 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 690000000, monthly_rent_base_idr: 37000000, monthly_utilities_base_idr: 12500000, monthly_marketing_base_idr: 9000000, corporate_opex_monthly_idr: 49000000, target_ebitda_margin_pct: 22.5,
      tam_idr: 1900000000000, sam_idr: 410000000000, som_idr: 39000000000, cac_idr: 44000, repeat_rate_pct: 37, pbjt_tax_rate_pct: 10, pph_corporate_rate_pct: 11, risk_free_rate_pct: 6.75, equity_risk_premium_pct: 8.5, debt_weight_pct: 25, terminal_growth_pct: 3.5,
    },
    simulation_defaults: { default_daily_tx: 215, base_aov_idr: 112000, seasonality_strength: 0.80, growth_rate_annual_pct: 11.0, inflation_pct: 3.5, discount_rate_avg: 0.034, waste_multiplier: 1.0, refund_rate: 0.013, cancellation_rate: 0.006, customer_repeat_rate: 0.37 },
  },

  // 7. BEVERAGE & DESSERT
  {
    template_id: 'INDUSTRY_BEVERAGE',
    template_name: 'Tea, Boba & Dessert Bar',
    industry_category: 'Beverage',
    business_concept: 'Milk Tea, Fruit Tea & Sweet Desserts',
    concepts_supported: ['Boba Milk Tea', 'Thai & Fruit Tea', 'Fresh Juice & Smoothies', 'Dessert & Waffle Kiosk'],
    description: 'Lean kiosk/inline beverage & dessert model featuring Brown Sugar Boba, Thai Tea, Fruit Tea, Matcha, Fresh Smoothies, Ice Cream, Waffles, and Caramel Pudding.',
    version: '1.0.0',
    currency: 'IDR',
    country: 'Indonesia',
    default_tax_profile: 'PBJT 10% Simulation + Small-Footprint Kiosk Assumption',
    default_operating_model: 'High-Density Mall Kiosk + Rapid Grab & Go',
    business_profile: {
      company_name: 'BobaCraft & Sweet Co.',
      legal_entity: 'PT BobaCraft Minuman Nusantara',
      business_category: 'Beverage',
      restaurant_concept: 'Modern Tea, Boba & Sweet Bar',
      business_model: 'High-Margin Kiosk Chain',
      opening_date: '2026-01-01',
      outlet_count: 5,
      operating_days_month: 30,
      business_hours: '10:00 - 22:00',
    },
    commercial: {
      product_categories: ['Milk & Boba Tea', 'Fruit & Fresh', 'Sweet Desserts'],
      products: [
        { sku: 'BEV-01', name: 'Brown Sugar Boba Fresh Milk', category: 'Milk & Boba Tea', selling_price_idr: 32000, product_mix_pct: 24, packaging_cost_idr: 1400, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'BEV-02', name: 'Authentic Cha Yen Thai Tea', category: 'Milk & Boba Tea', selling_price_idr: 26000, product_mix_pct: 18, packaging_cost_idr: 1300, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'BEV-03', name: 'Jasmine Peach Fruit Tea', category: 'Fruit & Fresh', selling_price_idr: 27000, product_mix_pct: 12, packaging_cost_idr: 1300, default_station: 'BEVERAGE', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'BEV-04', name: 'Uji Matcha Cheese Foam', category: 'Milk & Boba Tea', selling_price_idr: 34000, product_mix_pct: 11, packaging_cost_idr: 1500, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'BEV-05', name: 'Mango Passion Yogurt Smoothie', category: 'Fruit & Fresh', selling_price_idr: 34000, product_mix_pct: 10, packaging_cost_idr: 1400, default_station: 'BEVERAGE', prep_time_min: 2, cook_time_min: 0 },
        { sku: 'BEV-06', name: 'Belgian Crispy Bubble Waffle', category: 'Sweet Desserts', selling_price_idr: 31000, product_mix_pct: 10, packaging_cost_idr: 1500, default_station: 'GRILLING', prep_time_min: 2, cook_time_min: 4 },
        { sku: 'BEV-07', name: 'Hokkaido Soft Serve Ice Cream', category: 'Sweet Desserts', selling_price_idr: 22000, product_mix_pct: 9, packaging_cost_idr: 1000, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
        { sku: 'BEV-08', name: 'Silky Caramel Custard Pudding', category: 'Sweet Desserts', selling_price_idr: 24000, product_mix_pct: 6, packaging_cost_idr: 1100, default_station: 'PACKING', prep_time_min: 1, cook_time_min: 0 },
      ],
      channels: DEFAULT_CHANNELS,
      payment_methods: DEFAULT_PAYMENTS,
      promotions: [{ code: 'BOBA2GET1', name: 'Buy 2 Boba Free Pudding Topping', channel_code: 'QR_ORDER', discount_pct: 12, min_spend_idr: 60000 }],
    },
    operational: {
      seating_capacity: 16,
      kitchen_capacity_hourly: 80,
      target_prep_sec: 150,
      stations: [
        { code: 'ST-BEV', name: 'Tea Brewing & Boba Shaker Line', station_type: 'BEVERAGE', capacity_slots: 10 },
        { code: 'ST-GRL', name: 'Bubble Waffle Iron Bank', station_type: 'GRILLING', capacity_slots: 4 },
        { code: 'ST-PCK', name: 'Soft Serve & Cup Sealing', station_type: 'PACKING', capacity_slots: 6 },
      ],
      employee_positions: [
        { role_title: 'Kiosk Supervisor', base_salary_idr: 6500000, headcount_per_outlet: 1 },
        { role_title: 'Tearista & Dessert Crew', base_salary_idr: 4400000, headcount_per_outlet: 3 },
      ],
    },
    inventory: {
      ingredients: [
        { code: 'BEV-ING-01', name: 'Tapioca Boba Pearls & Brown Sugar Syrup', unit: 'kg', unit_cost_idr: 36000, reorder_point: 140, safety_stock: 70, waste_rate_pct: 3.0, is_perishable: 1, shelf_life_days: 30, item_category: 'Toppings & Syrup', storage_requirement: 'Dry / Cool', allergen_info: 'None' },
        { code: 'BEV-ING-02', name: 'Loose Leaf Thai, Jasmine & Matcha Tea', unit: 'kg', unit_cost_idr: 145000, reorder_point: 30, safety_stock: 15, waste_rate_pct: 1.0, is_perishable: 0, shelf_life_days: 270, item_category: 'Tea Leaves', storage_requirement: 'Dry Room', allergen_info: 'None' },
        { code: 'BEV-ING-03', name: 'Fresh Milk, Cream & Soft Serve Base', unit: 'liter', unit_cost_idr: 25500, reorder_point: 280, safety_stock: 120, waste_rate_pct: 2.5, is_perishable: 1, shelf_life_days: 14, item_category: 'Dairy', storage_requirement: 'Chiller 2-4C', allergen_info: 'Milk' },
        { code: 'BEV-ING-04', name: 'Mango Puree, Peach & Waffle Mix', unit: 'kg', unit_cost_idr: 54000, reorder_point: 90, safety_stock: 40, waste_rate_pct: 2.0, is_perishable: 1, shelf_life_days: 60, item_category: 'Fruit & Batter', storage_requirement: 'Chiller 2-6C', allergen_info: 'Gluten, Egg' },
        makePkgIngredient(1250),
      ],
      recipes: {
        'BEV-01': [{ ingredient_code: 'BEV-ING-01', qty_per_unit: 0.09, yield_pct: 96, standard_portion_g: 90 }, { ingredient_code: 'BEV-ING-03', qty_per_unit: 0.22, yield_pct: 98, standard_portion_g: 220 }],
        'BEV-02': [{ ingredient_code: 'BEV-ING-02', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }, { ingredient_code: 'BEV-ING-03', qty_per_unit: 0.16, yield_pct: 98, standard_portion_g: 160 }],
        'BEV-03': [{ ingredient_code: 'BEV-ING-02', qty_per_unit: 0.02, yield_pct: 98, standard_portion_g: 20 }, { ingredient_code: 'BEV-ING-04', qty_per_unit: 0.07, yield_pct: 97, standard_portion_g: 70 }],
        'BEV-04': [{ ingredient_code: 'BEV-ING-02', qty_per_unit: 0.025, yield_pct: 98, standard_portion_g: 25 }, { ingredient_code: 'BEV-ING-03', qty_per_unit: 0.20, yield_pct: 97, standard_portion_g: 200 }],
        'BEV-05': [{ ingredient_code: 'BEV-ING-04', qty_per_unit: 0.14, yield_pct: 96, standard_portion_g: 140 }, { ingredient_code: 'BEV-ING-03', qty_per_unit: 0.10, yield_pct: 98, standard_portion_g: 100 }],
        'BEV-06': [{ ingredient_code: 'BEV-ING-04', qty_per_unit: 0.16, yield_pct: 96, standard_portion_g: 160 }],
        'BEV-07': [{ ingredient_code: 'BEV-ING-03', qty_per_unit: 0.15, yield_pct: 96, standard_portion_g: 150 }],
        'BEV-08': [{ ingredient_code: 'BEV-ING-03', qty_per_unit: 0.13, yield_pct: 97, standard_portion_g: 130 }, { ingredient_code: 'BEV-ING-01', qty_per_unit: 0.03, yield_pct: 98, standard_portion_g: 30 }],
      },
      suppliers: [
        { code: 'BEV-SUP-01', name: 'PT Taiwan Boba & Syrup Distributor', category: 'Tea & Toppings', lead_time_days: 3, payment_terms_days: 21, rating: 4.8 },
      ],
    },
    financial: {
      startup_capex_per_outlet_idr: 290000000, monthly_rent_base_idr: 21000000, monthly_utilities_base_idr: 5800000, monthly_marketing_base_idr: 5500000, corporate_opex_monthly_idr: 32000000, target_ebitda_margin_pct: 26.5,
      tam_idr: 2600000000000, sam_idr: 540000000000, som_idr: 36000000000, cac_idr: 21000, repeat_rate_pct: 49, pbjt_tax_rate_pct: 10, pph_corporate_rate_pct: 11, risk_free_rate_pct: 6.75, equity_risk_premium_pct: 8.5, debt_weight_pct: 15, terminal_growth_pct: 3.5,
    },
    simulation_defaults: { default_daily_tx: 390, base_aov_idr: 38000, seasonality_strength: 0.68, growth_rate_annual_pct: 15.0, inflation_pct: 3.5, discount_rate_avg: 0.025, waste_multiplier: 1.0, refund_rate: 0.009, cancellation_rate: 0.004, customer_repeat_rate: 0.49 },
  },
];

// ============================================================================
// TEMPLATE SCHEMA VALIDATOR
// ============================================================================
export function validateIndustryTemplate(def: Partial<IndustryTemplateDefinition>): TemplateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!def.template_id?.trim() || !/^[A-Z0-9_]+$/.test(def.template_id.trim())) {
    errors.push('template_id is required and must be uppercase alphanumeric with underscores (e.g. INDUSTRY_KOREAN or CUSTOM_BAKERY).');
  }
  if (!def.template_name?.trim()) errors.push('template_name is required.');
  if (!def.business_concept?.trim()) errors.push('business_concept is required.');
  if (!def.version?.trim()) errors.push('version is required.');
  if (!def.business_profile?.company_name?.trim()) errors.push('business_profile.company_name is required.');

  const products = def.commercial?.products || [];
  const ingredients = def.inventory?.ingredients || [];
  const recipes = def.inventory?.recipes || {};
  const channels = def.commercial?.channels || [];

  if (products.length < 2) errors.push('At least 2 products are required in commercial.products.');
  if (ingredients.length < 2) errors.push('At least 2 ingredients are required in inventory.ingredients.');
  if (channels.length < 1) errors.push('At least 1 sales channel is required in commercial.channels.');

  const ingCodes = new Set(ingredients.map((i) => i.code));
  const skuSet = new Set<string>();
  let coveredProducts = 0;
  let prodMixSum = 0;

  for (const p of products) {
    if (!p.sku?.trim() || !p.name?.trim()) {
      errors.push('Every product must specify sku and name.');
    }
    if (skuSet.has(p.sku)) errors.push(`Duplicate product SKU: ${p.sku}`);
    skuSet.add(p.sku);
    if (!(Number(p.selling_price_idr) > 0)) errors.push(`Product ${p.sku} selling_price_idr must be > 0.`);
    prodMixSum += Number(p.product_mix_pct || 0);

    const isInv = p.is_inventory_controlled !== false;
    const recLines = recipes[p.sku] || [];
    if (isInv && recLines.length === 0) {
      errors.push(`Inventory-controlled product ${p.sku} (${p.name}) is missing recipe BOM entries.`);
    } else if (recLines.length > 0) {
      coveredProducts++;
      for (const line of recLines) {
        if (!ingCodes.has(line.ingredient_code)) {
          errors.push(`Recipe for ${p.sku} references unknown ingredient_code '${line.ingredient_code}'.`);
        }
        if (!(Number(line.qty_per_unit) > 0)) {
          errors.push(`Recipe line ${p.sku} -> ${line.ingredient_code} qty_per_unit must be > 0.`);
        }
        if (Number(line.yield_pct) <= 0 || Number(line.yield_pct) > 100) {
          errors.push(`Recipe line ${p.sku} -> ${line.ingredient_code} yield_pct must be within (0, 100].`);
        }
      }
    }
  }

  const chanMixSum = channels.reduce((s, c) => s + Number(c.mix_pct || 0), 0);
  if (Math.abs(chanMixSum - 100) > 2) {
    warnings.push(`Channel mix sum is ${chanMixSum.toFixed(1)}% (recommended 100%).`);
  }
  if (Math.abs(prodMixSum - 100) > 2) {
    warnings.push(`Product mix sum is ${prodMixSum.toFixed(1)}% (will normalize dynamically during sampling).`);
  }
  if ((def.operational?.stations || []).length === 0) {
    errors.push('operational.stations must include at least 1 kitchen preparation station.');
  }
  if ((def.inventory?.suppliers || []).length === 0) {
    errors.push('inventory.suppliers must include at least 1 supplier.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      productCount: products.length,
      ingredientCount: ingredients.length,
      recipeCoveragePct: products.length > 0 ? Number(((coveredProducts / products.length) * 100).toFixed(1)) : 0,
      channelMixSumPct: Number(chanMixSum.toFixed(1)),
      productMixSumPct: Number(prodMixSum.toFixed(1)),
    },
  };
}

export function seedBuiltinIndustryTemplates() {
  const upsert = db.prepare(`
    INSERT INTO synthetic_industry_templates (
      template_id, template_name, industry_category, business_concept, description,
      version, currency, country, is_custom, is_active, definition_json, validation_status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, 'VALID', 'FEEF System')
    ON CONFLICT(template_id) DO UPDATE SET
      template_name = excluded.template_name,
      industry_category = excluded.industry_category,
      business_concept = excluded.business_concept,
      description = excluded.description,
      version = excluded.version,
      definition_json = excluded.definition_json,
      validation_status = 'VALID',
      updated_at = datetime('now')
    WHERE is_custom = 0
  `);

  db.transaction(() => {
    for (const tpl of BUILTIN_INDUSTRY_TEMPLATES) {
      const val = validateIndustryTemplate(tpl);
      if (!val.valid) {
        throw new Error(`Builtin template ${tpl.template_id} invalid: ${val.errors.join('; ')}`);
      }
      upsert.run(
        tpl.template_id,
        tpl.template_name,
        tpl.industry_category,
        tpl.business_concept,
        tpl.description,
        tpl.version,
        tpl.currency,
        tpl.country,
        JSON.stringify(tpl)
      );
    }
  })();
}

export function listIndustryTemplates(categoryFilter?: string) {
  seedBuiltinIndustryTemplates();
  const rows = db
    .prepare(`SELECT * FROM synthetic_industry_templates WHERE is_active = 1 ORDER BY is_custom ASC, id ASC`)
    .all() as Array<{
    id: number;
    template_id: string;
    template_name: string;
    industry_category: string;
    business_concept: string;
    description: string;
    version: string;
    currency: string;
    country: string;
    is_custom: number;
    definition_json: string;
    validation_status: string;
    created_by: string;
    updated_at: string;
  }>;

  return rows
    .map((r) => {
      const def = JSON.parse(r.definition_json) as IndustryTemplateDefinition;
      const val = validateIndustryTemplate(def);
      const recipeCount = Object.values(def.inventory.recipes || {}).filter((x) => x.length > 0).length;
      return {
        id: r.id,
        template_id: r.template_id,
        template_name: r.template_name,
        industry_category: r.industry_category,
        business_concept: r.business_concept,
        concepts_supported: def.concepts_supported || [r.business_concept],
        description: r.description,
        version: r.version,
        currency: r.currency,
        country: r.country,
        is_custom: r.is_custom === 1,
        validation_status: val.valid ? 'VALID' : 'INVALID',
        validation: val,
        productCount: def.commercial.products.length,
        ingredientCount: def.inventory.ingredients.length,
        recipeCount,
        defaultOutletCount: def.business_profile.outlet_count,
        estimatedAvgRowsPerTx: 4.6,
        moduleCoverageCount: 15,
        updated_at: r.updated_at,
        definition: def,
      };
    })
    .filter((t) => {
      if (!categoryFilter || categoryFilter === 'All Industries') return true;
      if (categoryFilter === 'Custom') return t.is_custom;
      return t.industry_category === categoryFilter;
    });
}

export function getIndustryTemplateById(templateId: string): IndustryTemplateDefinition {
  seedBuiltinIndustryTemplates();
  const row = db
    .prepare(`SELECT definition_json FROM synthetic_industry_templates WHERE template_id = ? AND is_active = 1`)
    .get(templateId) as { definition_json: string } | undefined;
  if (!row) {
    throw new Error(`Industry template '${templateId}' not found.`);
  }
  return JSON.parse(row.definition_json) as IndustryTemplateDefinition;
}

export function saveCustomIndustryTemplate(def: IndustryTemplateDefinition, actorName: string) {
  const normalized: IndustryTemplateDefinition = {
    ...def,
    template_id: def.template_id.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
  };
  const validation = validateIndustryTemplate(normalized);
  if (!validation.valid) {
    throw new Error(`Template validation failed: ${validation.errors.join(' | ')}`);
  }

  db.prepare(`
    INSERT INTO synthetic_industry_templates (
      template_id, template_name, industry_category, business_concept, description,
      version, currency, country, is_custom, is_active, definition_json, validation_status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, 'VALID', ?)
    ON CONFLICT(template_id) DO UPDATE SET
      template_name = excluded.template_name,
      industry_category = excluded.industry_category,
      business_concept = excluded.business_concept,
      description = excluded.description,
      version = excluded.version,
      definition_json = excluded.definition_json,
      validation_status = 'VALID',
      is_custom = 1,
      updated_at = datetime('now')
  `).run(
    normalized.template_id,
    normalized.template_name,
    normalized.industry_category || 'Custom',
    normalized.business_concept,
    normalized.description || 'Custom user-configured FEEF industry template',
    normalized.version || '1.0.0',
    normalized.currency || 'IDR',
    normalized.country || 'Indonesia',
    JSON.stringify(normalized),
    actorName
  );

  return {
    template: getIndustryTemplateById(normalized.template_id),
    validation,
  };
}
