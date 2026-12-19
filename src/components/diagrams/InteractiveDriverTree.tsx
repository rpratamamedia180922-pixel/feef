import { useState } from 'react';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import type { ModelResponse } from '../../types/platform';
import { Calculator, ChevronDown, ChevronRight } from 'lucide-react';

interface InteractiveDriverTreeProps {
  data: ModelResponse;
  onInspectTrace?: (traceKey?: string) => void;
}

interface TreeNodeData {
  id: string;
  label: string;
  formula: string;
  value: string;
  subtext: string;
  traceKey?: string;
  tone?: 'primary' | 'success' | 'warning' | 'neutral';
}

const NODE_STYLE: Record<NonNullable<TreeNodeData['tone']>, string> = {
  primary: 'border-[#a9c9ed] dark:border-blue-800',
  success: 'border-[#a9d4b7] dark:border-emerald-800',
  warning: 'border-[#f5c88a] dark:border-amber-800',
  neutral: 'border-[#d5dde5] dark:border-slate-800',
};

const NODE_BG: Record<NonNullable<TreeNodeData['tone']>, string> = {
  primary: 'linear-gradient(180deg, #f3f9ff 0%, #e6f2fd 100%)',
  success: 'linear-gradient(180deg, #f3faf6 0%, #e7f4ec 100%)',
  warning: 'linear-gradient(180deg, #fffaf2 0%, #fdeed8 100%)',
  neutral: 'linear-gradient(180deg, #fbfcfd 0%, #f1f5f8 100%)',
};

function DriverNodeCard({
  node,
  onInspectTrace,
}: {
  node: TreeNodeData;
  onInspectTrace?: (traceKey?: string) => void;
}) {
  const tone = node.tone ?? 'neutral';
  return (
    <div className={`p-3 rounded-md border ${NODE_STYLE[tone]} space-y-1`} style={{ background: NODE_BG[tone] }}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-900 dark:text-white leading-tight">{node.label}</span>
        {onInspectTrace && node.traceKey && (
          <button
            type="button"
            onClick={() => onInspectTrace(node.traceKey)}
            className="text-[10px] font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 shrink-0"
            title={`Lihat rincian perhitungan ${node.label}`}
          >
            <Calculator className="w-3 h-3" aria-hidden="true" />
            Rincian
          </button>
        )}
      </div>
      <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white">{node.value}</div>
      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{node.formula}</div>
      <div className="text-[11px] text-slate-600 dark:text-slate-300">{node.subtext}</div>
    </div>
  );
}

export function InteractiveDriverTree({ data, onInspectTrace }: InteractiveDriverTreeProps) {
  const [branchFilter, setBranchFilter] = useState<'ALL' | 'REVENUE' | 'MARGIN' | 'VALUATION'>('ALL');
  const [showMathNotes, setShowMathNotes] = useState(true);

  const { kpis, valuation, months, version, scenario } = data.model;
  const totalGrossRev = months.reduce((s, m) => s + m.grossRevenue, 0);
  const totalDiscounts = months.reduce((s, m) => s + m.discounts, 0);
  const totalFood = months.reduce((s, m) => s + m.foodCost, 0);
  const totalPkgMdr = months.reduce((s, m) => s + m.packagingCost + m.channelAndPaymentFees, 0);
  const totalGrossProfit = months.reduce((s, m) => s + m.grossProfit, 0);
  const totalStoreOpex = months.reduce(
    (s, m) => s + m.laborCost + m.rentCost + m.utilitiesCost + m.marketingCost,
    0
  );
  const totalCorpCk = months.reduce((s, m) => s + m.corporateOpex + m.centralKitchenOpex, 0);
  const totalFcff = months.reduce((s, m) => s + m.fcff, 0);
  const totalCapex = months.reduce((s, m) => s + m.capex, 0);

  const rootNode: TreeNodeData = {
    id: 'equity_val',
    label: 'Equity Value (Shareholder Value)',
    formula: 'PV(FCFF) + PV(Terminal Value) − Net Debt',
    value: formatIDR(valuation.equityValue, true),
    subtext: `EV ${formatIDR(valuation.enterpriseValue, true)} · Net Debt ${formatIDR(valuation.netDebt, true)} · IRR ${formatPct(valuation.irrPct)}`,
    traceKey: 'ENTERPRISE_VALUE',
    tone: 'success',
  };

  const tier2Nodes: TreeNodeData[] = [
    {
      id: 'net_rev',
      label: '1. 36M Net Revenue',
      formula: 'Active Outlets × Daily Tx × Days × AOV − Discounts',
      value: formatIDR(kpis.total36MRevenue, true),
      subtext: `Gross ${formatIDR(totalGrossRev, true)} · Disc (${formatIDR(totalDiscounts, true)})`,
      traceKey: 'NET_REVENUE',
      tone: 'primary',
    },
    {
      id: 'ebitda',
      label: '2. 36M Consolidated EBITDA',
      formula: 'Net Revenue − Total COGS − Total Opex',
      value: formatIDR(kpis.total36MEbitda, true),
      subtext: `EBITDA Margin ${formatPct(kpis.avgEbitdaMarginPct)} · Gross Margin ${formatPct(
        kpis.total36MRevenue > 0 ? (totalGrossProfit / kpis.total36MRevenue) * 100 : 0
      )}`,
      traceKey: 'EBITDA',
      tone: 'primary',
    },
    {
      id: 'fcff',
      label: '3. 36M Unlevered FCFF & EV',
      formula: 'EBIT(1 − t) + D&A − CapEx − ΔNWC',
      value: formatIDR(totalFcff, true),
      subtext: `PV FCFF ${formatIDR(valuation.pvExplicitFcff, true)} + PV TV ${formatIDR(valuation.pvTerminalValue, true)} @ WACC ${formatPct(valuation.waccPct, 2)}`,
      traceKey: 'FCFF',
      tone: 'success',
    },
  ];

  const revenueLeaves: TreeNodeData[] = [
    {
      id: 'outlets',
      label: 'Scale: Modeled Outlets & Ramp',
      formula: 'Active/Ramping Outlets × Operating Days',
      value: `${kpis.totalModeledOutlets} Outlets`,
      subtext: `${kpis.activeOutletCount} Active/Ramping · Central Kitchen ${data.centralKitchen.active ? 'ON' : 'OFF'}`,
      tone: 'neutral',
    },
    {
      id: 'tx',
      label: 'Volume: Avg Monthly Transactions',
      formula: 'MIN(Target Tx × Ramp × Seasonality, Kitchen Cap)',
      value: `${formatNum(kpis.avgMonthlyTransactions)} tx/mo`,
      subtext: `Break-even ${formatNum(kpis.breakEvenTxPerOutletMonth)} tx/outlet/mo`,
      traceKey: 'TRANSACTIONS',
      tone: 'neutral',
    },
    {
      id: 'aov',
      label: 'Ticket: Weighted AOV (Net)',
      formula: 'Σ(Product Price × Mix %) × Scenario Multiplier',
      value: formatIDR(kpis.weightedAov),
      subtext: `Gross Profit ${formatIDR(totalGrossProfit, true)}`,
      tone: 'neutral',
    },
  ];

  const marginLeaves: TreeNodeData[] = [
    {
      id: 'food',
      label: 'Food Cost (BOM + Waste − CK)',
      formula: 'Net Rev × (Base Food% + Waste% − CK Savings%)',
      value: formatIDR(totalFood, true),
      subtext: `${formatPct(kpis.foodCostPct)} of Net Revenue`,
      traceKey: 'FOOD_COST',
      tone: 'warning',
    },
    {
      id: 'pkg_mdr',
      label: 'Packaging, Aggregator & MDR',
      formula: 'Channel Mix × (Commission% + MDR%) + Pkg/Tx',
      value: formatIDR(totalPkgMdr, true),
      subtext: `${formatPct(kpis.total36MRevenue > 0 ? (totalPkgMdr / kpis.total36MRevenue) * 100 : 0)} of Net Revenue`,
      tone: 'warning',
    },
    {
      id: 'opex',
      label: 'Store Labor, Rent, HQ & CK Opex',
      formula: 'Labor(BPJS) + Rent + Util + Mkt + HQ + CK',
      value: formatIDR(totalStoreOpex + totalCorpCk, true),
      subtext: `Labor ${formatPct(kpis.laborPct)} · Rent ${formatPct(kpis.rentPct)} · HQ/CK ${formatIDR(totalCorpCk, true)}`,
      tone: 'neutral',
    },
  ];

  const valuationLeaves: TreeNodeData[] = [
    {
      id: 'capex',
      label: 'Capital Intensity & NWC',
      formula: 'Initial CapEx + Expansion CapEx + Incremental Assets',
      value: formatIDR(totalCapex, true),
      subtext: `Payback ${valuation.paybackMonths} mo · ROIC ${formatPct(valuation.roicPct)}`,
      tone: 'neutral',
    },
    {
      id: 'wacc',
      label: 'Blended Discount Rate (WACC)',
      formula: 'Ke × (E/V) + Kd × (1 − t) × (D/V)',
      value: formatPct(valuation.waccPct, 2),
      subtext: `Ke ${formatPct(valuation.costOfEquityPct, 2)} · Kd(AT) ${formatPct(valuation.afterTaxCostOfDebtPct, 2)}`,
      traceKey: 'WACC',
      tone: 'primary',
    },
    {
      id: 'tv',
      label: 'Terminal Value (Gordon Growth)',
      formula: 'FCFF_Y3 × (1 + g) / (WACC − g)',
      value: formatIDR(valuation.terminalValue, true),
      subtext: `Growth g = ${formatPct(valuation.terminalGrowthPct)} · PV = ${formatIDR(valuation.pvTerminalValue, true)}`,
      traceKey: 'TERMINAL_VALUE',
      tone: 'success',
    },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Peta Pemicu Nilai Bisnis
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Dekomposisi sebab-akibat metrik utama ({scenario}). Klik node untuk melihat rincian perhitungan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter driver tree branch"
            className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
          >
            {(['ALL', 'REVENUE', 'MARGIN', 'VALUATION'] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={branchFilter === b}
                onClick={() => setBranchFilter(b)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                  branchFilter === b
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {b === 'ALL' ? 'Full Tree' : b === 'REVENUE' ? 'Revenue' : b === 'MARGIN' ? 'Cost & EBITDA' : 'FCFF & DCF'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowMathNotes((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {showMathNotes ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            {showMathNotes ? 'Compact Leaves' : 'Expand Leaves'}
          </button>
        </div>
      </div>

      {/* Tier 1: Root Equity Value */}
      <div className="max-w-xl mx-auto">
        <DriverNodeCard node={rootNode} onInspectTrace={onInspectTrace} />
      </div>

      {/* Connector SVG Lines */}
      <div className="hidden md:flex justify-center" aria-hidden="true">
        <svg width="640" height="24" viewBox="0 0 640 24" className="text-slate-300 dark:text-slate-700">
          <line x1="320" y1="0" x2="320" y2="12" stroke="currentColor" strokeWidth="1.5" />
          <line x1="106" y1="12" x2="534" y2="12" stroke="currentColor" strokeWidth="1.5" />
          <line x1="106" y1="12" x2="106" y2="24" stroke="currentColor" strokeWidth="1.5" />
          <line x1="320" y1="12" x2="320" y2="24" stroke="currentColor" strokeWidth="1.5" />
          <line x1="534" y1="12" x2="534" y2="24" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </div>

      {/* Tier 2: Three Core Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {tier2Nodes.map((n) => (
          <DriverNodeCard key={n.id} node={n} onInspectTrace={onInspectTrace} />
        ))}
      </div>

      {/* Tier 3: Leaf Drivers */}
      {showMathNotes && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(branchFilter === 'ALL' || branchFilter === 'REVENUE') && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 px-1">
                Revenue & Traffic Drivers
              </div>
              {revenueLeaves.map((leaf) => (
                <DriverNodeCard key={leaf.id} node={leaf} onInspectTrace={onInspectTrace} />
              ))}
            </div>
          )}

          {(branchFilter === 'ALL' || branchFilter === 'MARGIN') && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 px-1">
                Cost Structure & Leverage Drivers
              </div>
              {marginLeaves.map((leaf) => (
                <DriverNodeCard key={leaf.id} node={leaf} onInspectTrace={onInspectTrace} />
              ))}
            </div>
          )}

          {(branchFilter === 'ALL' || branchFilter === 'VALUATION') && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 px-1">
                Capital, Discounting & Terminal Drivers
              </div>
              {valuationLeaves.map((leaf) => (
                <DriverNodeCard key={leaf.id} node={leaf} onInspectTrace={onInspectTrace} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
