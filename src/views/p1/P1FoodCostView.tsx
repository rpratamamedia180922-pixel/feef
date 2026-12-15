import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Camera, Layers, RefreshCw } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'fiveway' | 'drilldown' | 'menu' | 'snapshots';

export function P1FoodCostView({ outletId, darkMode }: Props) {
  const [tab, setTab] = useState<TabKey>('fiveway');
  const [data, setData] = useState<any>(null);
  const [drill, setDrill] = useState<any>(null);
  const [selProductId, setSelProductId] = useState<string>('');
  const [selIngredientId, setSelIngredientId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const dQs = new URLSearchParams();
      if (outletId) dQs.set('outletId', String(outletId));
      if (selProductId) dQs.set('productId', selProductId);
      if (selIngredientId) dQs.set('ingredientId', selIngredientId);
      const [fcRes, drRes] = await Promise.all([
        apiFetch<any>(`/api/v1/p1/food-cost/overview${qs}`),
        apiFetch<any>(`/api/v1/p1/food-cost/drilldown?${dQs.toString()}`),
      ]);
      setData(fcRes);
      setDrill(drRes?.levels);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load P1 Food Cost Intelligence');
    }
  }, [outletId, selProductId, selIngredientId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSnapshot = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/food-cost/snapshots', {
        method: 'POST',
        body: JSON.stringify({ outlet_id: outletId ?? null, period_ym: new Date().toISOString().slice(0, 7) }),
      });
      setNotice(`Saved immutable 5-way variance snapshot ${res.snapshot_code}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save snapshot');
    } finally {
      setBusy(false);
    }
  };

  const fv = data?.fiveWayDecomposition;
  const chartOpt = fv
    ? {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 64, right: 20, top: 24, bottom: 32 },
        xAxis: { type: 'category' as const, data: ['Price (PPV)', 'Quantity', 'Yield', 'Waste', 'Mix Drift', 'Total Variance'] },
        yAxis: { type: 'value' as const, name: 'IDR' },
        series: [
          {
            name: 'Variance (IDR)',
            type: 'bar' as const,
            data: [
              fv.priceVarianceIdr,
              fv.quantityVarianceIdr,
              fv.yieldVarianceIdr,
              fv.wasteVarianceIdr,
              fv.mixVarianceIdr,
              fv.totalVarianceIdr,
            ].map((v, idx) => ({
              value: v,
              itemStyle: { color: idx === 5 ? '#1d4ed8' : v > 0 ? '#dc2626' : '#059669' },
            })),
          },
        ],
      }
    : {};

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M05 FOOD COST VARIANCE & PROFITABILITY INTELLIGENCE"
        title="P1.5 · 5-Way Food Cost Variance & 8-Level Drill-Down"
        subtitle="Strict reconciliation: Price + Quantity + Yield + Waste + Mix = Total Variance. Preserves historical recipe versions & flags negative variance anomalies."
        actions={
          <div className="flex gap-2">
            <button onClick={handleSaveSnapshot} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-blue-700 text-white hover:bg-blue-800">
              <Camera className="w-3.5 h-3.5" /> Save 5-Way Snapshot
            </button>
            <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}
      {fv?.negativeVarianceAnomaly && <FeedbackBanner tone="warning" message={fv.negativeVarianceNotice} />}

      {fv && (
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          <StatCard label="Theoretical COGS" value={formatIDR(fv.theoreticalCogsIdr, true)} subtext={`${formatPct(data?.summary?.theoreticalFoodCostPct ?? 0)}`} />
          <StatCard label="Actual COGS" value={formatIDR(fv.actualCogsIdr, true)} subtext={`${formatPct(data?.summary?.actualFoodCostPct ?? 0)}`} tone="primary" />
          <StatCard label="Total Variance" value={formatIDR(fv.totalVarianceIdr, true)} subtext={`Diff: ${fv.reconciliationDiffIdr} IDR`} tone={fv.totalVarianceIdr > 0 ? 'danger' : 'success'} />
          <StatCard label="Price (PPV)" value={formatIDR(fv.priceVarianceIdr, true)} />
          <StatCard label="Waste + Yield" value={formatIDR(fv.wasteVarianceIdr + fv.yieldVarianceIdr, true)} subtext={`W:${formatIDR(fv.wasteVarianceIdr, true)} Y:${formatIDR(fv.yieldVarianceIdr, true)}`} />
          <StatCard label="Qty + Mix Drift" value={formatIDR(fv.quantityVarianceIdr + fv.mixVarianceIdr, true)} subtext={`Q:${formatIDR(fv.quantityVarianceIdr, true)} M:${formatIDR(fv.mixVarianceIdr, true)}`} />
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['fiveway', '5-Way Variance Reconciliation'],
            ['drilldown', '8-Level Financial → PO Drill-Down'],
            ['menu', `Menu Profitability Matrix (${data?.menuProfitability?.length ?? 0})`],
            ['snapshots', `Period Variance Snapshots (${data?.snapshots?.length ?? 0})`],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'fiveway' && fv && (
        <div className="space-y-4">
          <SectionCard title="5-Way Food Cost Variance Waterfall" subtitle={`Reconciled sum = ${formatIDR(fv.reconciledSumIdr)} (Equation error: ${fv.reconciliationDiffIdr} IDR)`}>
            <EChartBox option={chartOpt} darkMode={darkMode} height={270} />
          </SectionCard>
          <SectionCard title="Outlet Food Cost Breakdown">
            <DataTable
              rows={data?.outletBreakdown ?? []}
              rowKey={(r) => r.outlet_id}
              columns={[
                { key: 'outlet', header: 'Outlet', render: (r: any) => <span className="text-xs font-medium">{r.outlet_name}</span> },
                { key: 'sales', header: 'Net Sales', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.net_sales_idr)}</span> },
                { key: 'theo', header: 'Theo COGS', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.theoretical_cogs_idr)}</span> },
                { key: 'act', header: 'Actual COGS', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.actual_cogs_idr)}</span> },
                { key: 'fc', header: 'Food Cost %', align: 'right', render: (r: any) => <StatusIndicator kind={r.food_cost_pct <= 36 ? 'success' : 'warning'} label={formatPct(r.food_cost_pct)} /> },
                { key: 'var', header: 'Variance', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.variance_idr)}</span> },
              ]}
            />
          </SectionCard>
        </div>
      )}

      {tab === 'drilldown' && drill && (
        <div className="space-y-4">
          <SectionCard
            title="8-Level Operational Traceability Explorer"
            subtitle="Corporate → Region → Outlet → Product → Recipe BOM → Ingredient → Inventory Ledger → Supplier PO"
            headerRight={
              <div className="flex gap-2 text-xs">
                <select value={selProductId} onChange={(e) => setSelProductId(e.target.value)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Auto Select Product</option>
                  {(drill.level4Products ?? []).map((p: any) => <option key={p.product_id} value={p.product_id}>{p.sku} · {p.product_name}</option>)}
                </select>
                <select value={selIngredientId} onChange={(e) => setSelIngredientId(e.target.value)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Auto Select Ingredient</option>
                  {(drill.level6Ingredients ?? []).map((i: any) => <option key={i.ingredient_id} value={i.ingredient_id}>{i.ingredient_name}</option>)}
                </select>
              </div>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="text-xs font-semibold mb-2 flex items-center gap-1.5"><Layers className="w-3.5 h-3.5 text-blue-600" /> Level 5 · Active Recipe BOM Lines</h3>
                <DataTable
                  rows={drill.level5RecipeBom ?? []}
                  pageSize={6}
                  rowKey={(r) => r.id}
                  columns={[
                    { key: 'ing', header: 'Ingredient', render: (r: any) => <span className="text-xs">{r.ingredient_code} · {r.ingredient_name}</span> },
                    { key: 'qty', header: 'Qty / Unit', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.qty_per_unit} ({r.yield_pct}% yield)</span> },
                    { key: 'cost', header: 'Unit Cost', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.unit_cost_idr)}</span> },
                  ]}
                />
              </div>
              <div>
                <h3 className="text-xs font-semibold mb-2">Level 8 · Supplier PO & Price Variance (PPV)</h3>
                <DataTable
                  rows={drill.level8SupplierPurchases ?? []}
                  pageSize={6}
                  rowKey={(r, i) => `${r.po_id}-${i}`}
                  columns={[
                    { key: 'po', header: 'PO & Supplier', render: (r: any) => <div><div className="font-mono text-xs">{r.po_number}</div><div className="text-[11px] text-slate-500">{r.supplier_name} · {r.order_date}</div></div> },
                    { key: 'uc', header: 'Actual vs Std Cost', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.unit_cost_idr)} / {formatIDR(r.standard_unit_cost_idr)}</span> },
                    { key: 'ppv', header: 'PPV', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.ppv_idr)}</span> },
                  ]}
                />
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-xs font-semibold mb-2">Level 7 · Inventory Ledger Movements Trace</h3>
              <DataTable
                rows={drill.level7InventoryLedger ?? []}
                pageSize={8}
                rowKey={(r) => r.id}
                columns={[
                  { key: 'dt', header: 'Created', render: (r: any) => <span className="font-mono text-xs">{r.created_at}</span> },
                  { key: 'wh', header: 'Warehouse', render: (r: any) => <span className="text-xs">{r.warehouse_name}</span> },
                  { key: 'type', header: 'Movement Type', render: (r: any) => <span className="font-mono text-xs">{r.movement_type}</span> },
                  { key: 'qty', header: 'Qty Delta', align: 'right', render: (r: any) => <span className="font-mono text-xs">{r.qty_change}</span> },
                  { key: 'ref', header: 'Reference', render: (r: any) => <span className="font-mono text-xs">{r.reference_code || r.notes}</span> },
                ]}
              />
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'menu' && (
        <SectionCard title="Menu Engineering Margin & Quadrant Intelligence">
          <DataTable
            rows={data?.menuProfitability ?? []}
            rowKey={(r) => r.product_id}
            columns={[
              { key: 'sku', header: 'SKU', render: (r: any) => <span className="font-mono text-xs">{r.sku}</span> },
              { key: 'name', header: 'Product', render: (r: any) => <span className="text-xs font-medium">{r.name}</span> },
              { key: 'price', header: 'Price', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.selling_price_idr)}</span> },
              { key: 'cm', header: 'Unit Margin', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.contribution_margin_idr)} ({formatPct(r.margin_pct)})</span> },
              { key: 'quad', header: 'Quadrant', render: (r: any) => <StatusIndicator kind={r.quadrant === 'STAR' ? 'success' : r.quadrant === 'DOG' ? 'danger' : 'info'} label={r.quadrant} /> },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'snapshots' && (
        <SectionCard title="Archived 5-Way Variance Snapshots">
          <DataTable
            rows={data?.snapshots ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'code', header: 'Snapshot', render: (r: any) => <span className="font-mono text-xs">{r.snapshot_code}</span> },
              { key: 'period', header: 'Period & Outlet', render: (r: any) => <span className="text-xs">{r.period_ym} · {r.outlet_name || 'Consolidated'}</span> },
              { key: 'cogs', header: 'Theo → Actual', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.theoretical_cogs_idr, true)} → {formatIDR(r.actual_cogs_idr, true)}</span> },
              { key: 'tot', header: 'Total Variance', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.total_variance_idr)}</span> },
            ]}
          />
        </SectionCard>
      )}
    </div>
  );
}
