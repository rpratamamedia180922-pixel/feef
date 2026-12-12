import { useEffect, useMemo, useState } from 'react';
import type {
  MenuEngineeringOverviewResponse,
  MenuSimulationResult,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { resolvePosProductImage } from '../../lib/posImages';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { AlertTriangle, Calculator, Layers, Megaphone, Save, UtensilsCrossed } from 'lucide-react';

interface PageProps {
  overview: MenuEngineeringOverviewResponse;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
}

// ============================================================================
// PAGE 05 · PRODUCT PERFORMANCE & COMBINATION INTELLIGENCE
// ============================================================================
export function MenuProductPerformanceComboPage({ overview, darkMode }: PageProps) {
  const [selectedId, setSelectedId] = useState<number>(overview.items[0]?.product_id ?? 0);
  const [imgErr, setImgErr] = useState(false);

  const item = overview.items.find((i) => i.product_id === selectedId) ?? overview.items[0] ?? null;
  const combo = overview.combinations;

  useEffect(() => {
    setImgErr(false);
  }, [selectedId]);

  const imgUrl = item ? resolvePosProductImage(item.image_key, item.sku) : null;

  const modChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Modifier Revenue', 'Estimated Cost', 'Modifier CM'], top: 0 },
      grid: { left: 64, right: 20, top: 36, bottom: 32 },
      xAxis: {
        type: 'category' as const,
        data: combo.modifierPerformance.map((m) => m.modifierName.slice(0, 18)),
        axisLabel: { fontSize: 11 },
      },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Modifier Revenue',
          type: 'bar' as const,
          data: combo.modifierPerformance.map((m) => m.revenueIdr),
          itemStyle: { color: '#2563eb', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Estimated Cost',
          type: 'bar' as const,
          data: combo.modifierPerformance.map((m) => m.estCostIdr),
          itemStyle: { color: '#94a3b8', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Modifier CM',
          type: 'bar' as const,
          data: combo.modifierPerformance.map((m) => m.contributionIdr),
          itemStyle: { color: '#059669', borderRadius: [4, 4, 0, 0] },
        },
      ],
    }),
    [combo.modifierPerformance]
  );

  type PairRow = MenuEngineeringOverviewResponse['combinations']['frequentPairs'][number];
  const pairCols: ColumnDef<PairRow>[] = [
    {
      key: 'pair',
      header: 'Co-Purchased Pair',
      sortValue: (r) => r.pairOrders,
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-slate-900 dark:text-white">
            {r.skuA} {r.nameA} + {r.skuB} {r.nameB}
          </div>
          <div className="text-[11px] text-slate-500">{r.upsellOpportunity}</div>
        </div>
      ),
    },
    { key: 'orders', header: 'Joint Orders', align: 'right', sortValue: (r) => r.pairOrders, render: (r) => formatNum(r.pairOrders) },
    { key: 'attach', header: 'Attach Rate', align: 'right', sortValue: (r) => r.attachRatePct, render: (r) => formatPct(r.attachRatePct, 1) },
    { key: 'rev', header: 'Combined Net Rev', align: 'right', sortValue: (r) => r.pairNetRevenueIdr, render: (r) => formatIDR(r.pairNetRevenueIdr) },
    { key: 'cost', header: 'Combined Unit Cost', align: 'right', sortValue: (r) => r.combinedUnitCostIdr, render: (r) => formatIDR(r.combinedUnitCostIdr) },
  ];

  type ComboRow = MenuEngineeringOverviewResponse['combinations']['comboProfitability'][number];
  const comboCols: ColumnDef<ComboRow>[] = [
    {
      key: 'combo',
      header: 'Bundle SKU',
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-slate-900 dark:text-white">{r.sku} · {r.name}</div>
          <div className="text-[11px] text-slate-500">{r.componentsSummary}</div>
        </div>
      ),
    },
    { key: 'list', header: 'Unbundled Price', align: 'right', render: (r) => formatIDR(r.unbundledListPriceIdr) },
    { key: 'bundle', header: 'Combo Price', align: 'right', render: (r) => formatIDR(r.comboPriceIdr) },
    { key: 'disc', header: 'Bundle Discount', align: 'right', render: (r) => formatIDR(r.bundleDiscountIdr) },
    { key: 'cost', header: 'Exploded BOM Cost', align: 'right', render: (r) => formatIDR(r.comboVariableCostIdr) },
    {
      key: 'cm',
      header: 'Combo Unit CM',
      align: 'right',
      render: (r) => <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(r.comboCmIdr)} ({formatPct(r.comboCmPct, 1)})</span>,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Product Deep-Dive Card" subtitle="Select any SKU to review unit economics & availability">
          <select
            value={item?.product_id ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            aria-label="Select SKU for deep-dive performance"
            className="w-full min-h-[34px] px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 mb-3"
          >
            {overview.items.map((i) => (
              <option key={i.product_id} value={i.product_id}>
                {i.sku} · {i.name}
              </option>
            ))}
          </select>

          {item && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                {imgUrl && !imgErr ? (
                  <img
                    src={imgUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgErr(true)}
                    className="w-20 h-20 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <UtensilsCrossed className="w-6 h-6 text-slate-400" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</div>
                  <div className="text-xs text-slate-500">{item.sku} · {item.category} · {item.lifecycle_stage}</div>
                  <div className="text-xs font-mono mt-1">
                    Catalog {formatIDR(item.catalog_price_idr)} · Net ASP {formatIDR(item.net_selling_price_idr)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                <div>
                  <span className="text-slate-500 block">Food Cost ({item.recipe_version_code})</span>
                  <span className="font-mono font-semibold">{formatIDR(item.food_cost_unit_idr)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Packaging Cost</span>
                  <span className="font-mono font-semibold">{formatIDR(item.packaging_cost_unit_idr)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Unit Contribution</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatIDR(item.contribution_margin_idr)} ({formatPct(item.cm_pct, 1)})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Kitchen Servings Ready</span>
                  <span className="font-mono font-semibold">{formatNum(item.available_servings)}</span>
                </div>
              </div>

              <div className="text-xs p-2.5 rounded bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Recommended Action ({item.quadrant})</div>
                <p className="text-slate-600 dark:text-slate-300">{item.strategy_action}</p>
              </div>
            </div>
          )}
        </SectionCard>

        <div className="lg:col-span-2">
          <SectionCard
            title="Modifier Attachment & Margin Contribution"
            subtitle={`Observed across ${formatNum(combo.totalOrdersAnalyzed)} completed POS orders`}
          >
            <EChartBox
              option={modChartOption}
              height={290}
              darkMode={darkMode}
              isEmpty={combo.modifierPerformance.length === 0}
              ariaLabel="Modifier attachment revenue and contribution margin"
            />
          </SectionCard>
        </div>
      </div>

      <SectionCard
        title="Frequently Co-Purchased Item Pairs & Upsell Attach Rates"
        subtitle="Basket co-occurrence telemetry from POS order line pairs"
        noPadding
      >
        <DataTable rows={combo.frequentPairs} columns={pairCols} rowKey={(r) => r.pairKey} pageSize={8} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Combo Bundle Economics vs Standalone Pricing" noPadding>
          <DataTable rows={combo.comboProfitability} columns={comboCols} rowKey={(r) => String(r.productId)} pageSize={5} />
        </SectionCard>

        <SectionCard title="Product Substitution & CRM Cross-Sell Opportunities" subtitle="Margin-accretive swaps & active CRM promo hooks">
          <div className="space-y-2.5">
            {combo.substitutions.map((sub) => (
              <div
                key={`${sub.fromSku}-${sub.toSku}`}
                className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                  <span>
                    {sub.fromSku} {sub.fromName} → {sub.toSku} {sub.toName}
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">+{formatIDR(sub.cmDeltaIdr)}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{sub.reason}</p>
              </div>
            ))}

            {combo.crmCampaignLinks.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Linked Active CRM Loyalty Campaigns</span>
                </div>
                <div className="space-y-1">
                  {combo.crmCampaignLinks.map((c) => (
                    <div key={c.promo_code} className="flex items-center justify-between text-xs">
                      <span>
                        <strong className="font-mono">{c.promo_code}</strong> · {c.campaign_name} ({c.channel_code})
                      </span>
                      <span className="font-mono text-slate-500">{c.used_count} uses · {c.approval_status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 06 · PRICE OPTIMIZATION SIMULATOR
// ============================================================================
export function MenuPriceSimulatorPage({ overview, darkMode, activeRole, onRefresh }: PageProps) {
  const firstSku = overview.items[0];
  const [productId, setProductId] = useState<number>(firstSku?.product_id ?? 1);
  const selectedBaseline = overview.items.find((i) => i.product_id === productId) ?? firstSku;

  const [simPrice, setSimPrice] = useState<number>(selectedBaseline?.net_selling_price_idr ?? 45000);
  const [ingDeltaPct, setIngDeltaPct] = useState<number>(0);
  const [promoDiscPct, setPromoDiscPct] = useState<number>(0);
  const [bundlePrice, setBundlePrice] = useState<number>(0);
  const [elasticity, setElasticity] = useState<number>(overview.config.default_price_elasticity);
  const [scenarioName, setScenarioName] = useState<string>('Margin Optimization Test');
  const [simResult, setSimResult] = useState<MenuSimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (selectedBaseline) {
      setSimPrice(selectedBaseline.net_selling_price_idr);
    }
  }, [productId]);

  const runSimulation = async (save: boolean) => {
    setRunning(true);
    setErr(null);
    setSavedMsg(null);
    try {
      const res = await apiFetch<MenuSimulationResult>('/api/v1/menu-engineering/simulate', {
        method: 'POST',
        body: JSON.stringify({
          product_id: productId,
          sim_price_idr: simPrice,
          ingredient_cost_change_pct: ingDeltaPct,
          promo_discount_pct: promoDiscPct,
          bundle_price_idr: bundlePrice,
          elasticity,
          scenario_name: scenarioName,
          save_simulation: save,
        }),
      });
      setSimResult(res);
      if (save) {
        setSavedMsg(`Saved simulation "${scenarioName}" to Menu Engineering workspace.`);
        onRefresh();
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Simulation failed');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (productId) {
      runSimulation(false);
    }
  }, [productId]);

  // Sensitivity curve across -15% to +20% price steps
  const curveOption = useMemo(() => {
    if (!simResult) return {};
    const baseP = simResult.baseline.priceIdr;
    const baseU = simResult.baseline.units;
    const simC = simResult.simulated.variableCostIdr;
    const steps = [-15, -10, -5, 0, 5, 10, 15, 20];
    const pts = steps.map((pct) => {
      const p = Math.round(baseP * (1 + pct / 100) * (1 - promoDiscPct / 100));
      const u = Math.max(0.05, 1 + elasticity * ((p - baseP) / Math.max(1, baseP))) * baseU;
      return {
        label: `${pct >= 0 ? '+' : ''}${pct}%`,
        totalCm: Math.round((p - simC) * u),
        totalRev: Math.round(p * u),
      };
    });
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Modeled Total CM (IDR)', 'Modeled Revenue (IDR)'], top: 0 },
      grid: { left: 68, right: 20, top: 36, bottom: 28 },
      xAxis: { type: 'category' as const, data: pts.map((x) => x.label) },
      yAxis: { type: 'value' as const },
      series: [
        { name: 'Modeled Total CM (IDR)', type: 'line' as const, smooth: true, data: pts.map((x) => x.totalCm), itemStyle: { color: '#059669' } },
        { name: 'Modeled Revenue (IDR)', type: 'line' as const, smooth: true, data: pts.map((x) => x.totalRev), itemStyle: { color: '#2563eb' } },
      ],
    };
  }, [simResult, elasticity, promoDiscPct]);

  type SavedSimRow = MenuEngineeringOverviewResponse['savedSimulations'][number];
  const savedCols: ColumnDef<SavedSimRow>[] = [
    { key: 'code', header: 'Ref', render: (r) => <span className="font-mono text-xs">{r.sim_code}</span> },
    { key: 'sku', header: 'Item', render: (r) => `${r.sku} · ${r.product_name}` },
    { key: 'scenario', header: 'Scenario', render: (r) => r.scenario_name },
    { key: 'price', header: 'Base → Sim Price', align: 'right', render: (r) => `${formatIDR(r.base_price_idr)} → ${formatIDR(r.sim_price_idr)}` },
    { key: 'cm', header: 'Base → Sim Unit CM', align: 'right', render: (r) => `${formatIDR(r.base_cm_idr)} → ${formatIDR(r.new_cm_idr)} (${formatPct(r.new_cm_pct, 1)})` },
    { key: 'vol', header: 'Est. / Maintain Vol', align: 'right', render: (r) => `${r.estimated_units} / ${r.maintain_cm_units}` },
    { key: 'tot', header: 'Expected Total CM', align: 'right', render: (r) => <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(r.expected_total_cm_idr)}</span> },
  ];

  return (
    <div className="space-y-4">
      <FeedbackBanner
        tone="warning"
        title="Planning Assumption Notice"
        message={
          simResult?.assumptions.disclaimer ??
          'Assumed price elasticity is a configurable planning sensitivity assumption and does NOT represent guaranteed actual customer demand behavior.'
        }
      />

      {err && <FeedbackBanner tone="error" message={err} onDismiss={() => setErr(null)} />}
      {savedMsg && <FeedbackBanner tone="success" message={savedMsg} onDismiss={() => setSavedMsg(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Price, Cost & Promo Parameters" subtitle="Test price increases, recipe cost deltas, bundles & elasticity">
          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="sim-sku" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Menu Item
              </label>
              <select
                id="sim-sku"
                value={productId}
                onChange={(e) => setProductId(Number(e.target.value))}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {overview.items.map((i) => (
                  <option key={i.product_id} value={i.product_id}>
                    {i.sku} · {i.name} (Base {formatIDR(i.net_selling_price_idr)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="sim-price" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Simulated Net Price (IDR)
                </label>
                <input
                  id="sim-price"
                  type="number"
                  step={500}
                  value={simPrice}
                  onChange={(e) => setSimPrice(Number(e.target.value))}
                  className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label htmlFor="sim-ing-delta" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ingredient Cost Δ (%)
                </label>
                <input
                  id="sim-ing-delta"
                  type="number"
                  step={1}
                  value={ingDeltaPct}
                  onChange={(e) => setIngDeltaPct(Number(e.target.value))}
                  className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label htmlFor="sim-promo" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Promo Discount (%)
                </label>
                <input
                  id="sim-promo"
                  type="number"
                  min={0}
                  max={80}
                  value={promoDiscPct}
                  onChange={(e) => setPromoDiscPct(Number(e.target.value))}
                  className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label htmlFor="sim-bundle" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bundle Override (IDR, 0=Off)
                </label>
                <input
                  id="sim-bundle"
                  type="number"
                  min={0}
                  step={1000}
                  value={bundlePrice}
                  onChange={(e) => setBundlePrice(Number(e.target.value))}
                  className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sim-elasticity" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assumed Price Elasticity ({elasticity.toFixed(2)})
              </label>
              <input
                id="sim-elasticity"
                type="number"
                step={0.05}
                min={-4}
                max={0}
                value={elasticity}
                onChange={(e) => setElasticity(Number(e.target.value))}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>

            <div>
              <label htmlFor="sim-name" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Scenario Label
              </label>
              <input
                id="sim-name"
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                className="w-full min-h-[34px] px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={running}
                onClick={() => runSimulation(false)}
                className="flex-1 min-h-[34px] px-3 py-1.5 rounded bg-slate-900 dark:bg-blue-700 text-white font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Simulate</span>
              </button>
              <button
                type="button"
                disabled={running || !['OWNER', 'MANAGEMENT', 'FINANCE', 'OUTLET_MANAGER'].includes(activeRole)}
                onClick={() => runSimulation(true)}
                className="flex-1 min-h-[34px] px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Scenario</span>
              </button>
            </div>
          </div>
        </SectionCard>

        <div className="lg:col-span-2 space-y-4">
          {simResult && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <StatCard
                  label="New Unit CM"
                  value={formatIDR(simResult.simulated.cmIdr)}
                  subtext={`Base ${formatIDR(simResult.baseline.cmIdr)} · CM% ${formatPct(simResult.simulated.cmPct, 1)}`}
                  tone={simResult.simulated.cmIdr >= simResult.baseline.cmIdr ? 'success' : 'warning'}
                />
                <StatCard
                  label="Break-Even Volume"
                  value={`${simResult.simulated.breakEvenUnits} units`}
                  subtext={`Maintain Current CM: ${simResult.simulated.maintainCmUnits} units`}
                  tone="primary"
                />
                <StatCard
                  label="Expected Total CM (Assumed)"
                  value={formatIDR(simResult.simulated.expectedTotalCmIdr)}
                  subtext={`Δ ${simResult.simulated.totalCmDeltaIdr >= 0 ? '+' : ''}${formatIDR(simResult.simulated.totalCmDeltaIdr)} (${simResult.simulated.estimatedUnits} est. units)`}
                  tone={simResult.simulated.totalCmDeltaIdr >= 0 ? 'success' : 'danger'}
                />
              </div>

              <SectionCard
                title="Price Change Sensitivity Curve (-15% to +20%)"
                subtitle={`Assumed elasticity ${elasticity.toFixed(2)} · Ingredient cost Δ ${ingDeltaPct >= 0 ? '+' : ''}${ingDeltaPct}%`}
              >
                <EChartBox
                  option={curveOption}
                  height={235}
                  darkMode={darkMode}
                  ariaLabel="Price sensitivity modeled contribution margin curve"
                />
              </SectionCard>
            </>
          )}
        </div>
      </div>

      <SectionCard title="Saved Pricing & Margin Simulations" noPadding>
        <DataTable rows={overview.savedSimulations} columns={savedCols} rowKey={(r) => String(r.id)} pageSize={8} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 07 · PROMOTION IMPACT ANALYSIS
// ============================================================================
export function MenuPromotionImpactPage({ overview, darkMode }: PageProps) {
  const promo = overview.promotionImpact;

  const promoChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Observed Net Sales', 'Discount Cost', 'Est. Contribution After Promo'], top: 0 },
      grid: { left: 64, right: 20, top: 36, bottom: 28 },
      xAxis: { type: 'category' as const, data: promo.campaigns.map((c) => c.promoCode) },
      yAxis: { type: 'value' as const },
      series: [
        { name: 'Observed Net Sales', type: 'bar' as const, data: promo.campaigns.map((c) => c.observedNetSalesIdr), itemStyle: { color: '#2563eb' } },
        { name: 'Discount Cost', type: 'bar' as const, data: promo.campaigns.map((c) => c.observedDiscountIdr), itemStyle: { color: '#f59e0b' } },
        { name: 'Est. Contribution After Promo', type: 'bar' as const, data: promo.campaigns.map((c) => c.estimatedContributionAfterPromoIdr), itemStyle: { color: '#059669' } },
      ],
    }),
    [promo.campaigns]
  );

  type PosPromoRow = MenuEngineeringOverviewResponse['promotionImpact']['posPromoBreakdown'][number];
  const posCols: ColumnDef<PosPromoRow>[] = [
    { key: 'code', header: 'POS Promo Applied', render: (r) => <span className="font-mono font-semibold">{r.promo_code}</span> },
    { key: 'orders', header: 'Orders', align: 'right', render: (r) => formatNum(r.orders_count) },
    { key: 'gross', header: 'Gross Subtotal', align: 'right', render: (r) => formatIDR(r.gross_subtotal_idr) },
    { key: 'disc', header: 'Discount Given', align: 'right', render: (r) => <span className="text-amber-700 dark:text-amber-400">-{formatIDR(r.discount_given_idr)}</span> },
    { key: 'net', header: 'Net Sales', align: 'right', render: (r) => <span className="font-semibold">{formatIDR(r.net_sales_idr)}</span> },
    { key: 'ref', header: 'Refunded', align: 'right', render: (r) => formatIDR(r.refunded_idr) },
  ];

  type CampRow = MenuEngineeringOverviewResponse['promotionImpact']['campaigns'][number];
  const campCols: ColumnDef<CampRow>[] = [
    {
      key: 'name',
      header: 'Campaign',
      render: (r) => (
        <div>
          <div className="font-semibold text-xs text-slate-900 dark:text-white">{r.name}</div>
          <div className="text-[11px] font-mono text-slate-500">{r.promoCode} · {r.channelCode}</div>
        </div>
      ),
    },
    { key: 'disc', header: 'Offer %', align: 'right', render: (r) => formatPct(r.discountPct, 1) },
    { key: 'orders', header: 'POS Orders', align: 'right', render: (r) => formatNum(r.observedOrders) },
    { key: 'net', header: 'Observed Net', align: 'right', render: (r) => formatIDR(r.observedNetSalesIdr) },
    { key: 'budget', header: 'Monthly Spend', align: 'right', render: (r) => formatIDR(r.monthlyBudgetIdr) },
    {
      key: 'cm',
      header: 'Net Contribution',
      align: 'right',
      render: (r) => <span className={r.estimatedContributionAfterPromoIdr >= 0 ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-red-700 font-semibold'}>{formatIDR(r.estimatedContributionAfterPromoIdr)}</span>,
    },
    { key: 'roi', header: 'Promo ROI', align: 'right', render: (r) => formatPct(r.roiPct, 1) },
    { key: 'active', header: 'Status', render: (r) => <StatusIndicator kind={r.active ? 'success' : 'neutral'} label={r.active ? 'ACTIVE' : 'PAUSED'} /> },
  ];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Promotional Sales & Net Margin Contribution"
        subtitle="Compares POS promo redemptions against discount cannibalization & campaign marketing budgets"
        headerRight={<Megaphone className="w-4 h-4 text-slate-400" />}
      >
        <EChartBox
          option={promoChartOption}
          height={270}
          darkMode={darkMode}
          isEmpty={promo.campaigns.length === 0}
          ariaLabel="Promotion campaign net sales and contribution impact"
        />
      </SectionCard>

      <SectionCard title="Observed POS Orders by Applied Promo Code" noPadding>
        <DataTable rows={promo.posPromoBreakdown} columns={posCols} rowKey={(r) => r.promo_code} pageSize={8} />
      </SectionCard>

      <SectionCard title="Commercial Promotion Campaigns & ROI" noPadding>
        <DataTable rows={promo.campaigns} columns={campCols} rowKey={(r) => String(r.id)} pageSize={8} />
      </SectionCard>
    </div>
  );
}
