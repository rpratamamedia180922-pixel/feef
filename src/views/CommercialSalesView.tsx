import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import { Layers, Percent, Plus, Save, ShoppingBag, Tag, TrendingUp } from 'lucide-react';

interface ProductRow {
  id: number;
  sku: string;
  name: string;
  category: string;
  selling_price_idr: number;
  product_mix_pct: number;
  packaging_cost_idr: number;
  bom_cost_idr?: number;
  contribution_margin_idr?: number;
  margin_pct?: number;
  menu_engineering_class?: 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG';
  active: number;
}

interface ChannelRow {
  id: number;
  code: string;
  name: string;
  mix_pct: number;
  commission_pct: number;
  payment_fee_pct: number;
  delivery_fee_idr: number;
}

interface PromoRow {
  id: number;
  name: string;
  channel_code: string;
  discount_pct: number;
  incremental_tx_lift_pct: number;
  promo_cost_monthly_idr: number;
  promo_code?: string;
  min_spend_idr?: number;
  active?: number;
}

interface RevIntelResponse {
  compareMode: string;
  startRevenue: number;
  endRevenue: number;
  totalDelta: number;
  avgCustomerFrequencyMonthly: number;
  totalOperatingDaysAvg: number;
  channelAllocation: Array<{
    code: string;
    name: string;
    mixPct: number;
    allocated36MNetRevenue: number;
    netTakeRatePct: number;
  }>;
  factors: Array<{
    key: string;
    label: string;
    impactIdr: number;
    driverDetail: string;
  }>;
}

export function CommercialSalesView({ darkMode, onChanged }: { darkMode: boolean; onChanged: () => void }) {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [channels, setChannels] = useState<ChannelRow[]>([]);
  const [promotions, setPromotions] = useState<PromoRow[]>([]);
  const [revIntel, setRevIntel] = useState<RevIntelResponse | null>(null);
  const [compareFrom, setCompareFrom] = useState<'M1' | 'DOWNSIDE'>('M1');

  const [showAddSku, setShowAddSku] = useState(false);
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [prodPriceEdit, setProdPriceEdit] = useState<number>(0);
  const [prodMixEdit, setProdMixEdit] = useState<number>(0);
  const [editingChanId, setEditingChanId] = useState<number | null>(null);
  const [chanMixEdit, setChanMixEdit] = useState<number>(0);
  const [chanCommEdit, setChanCommEdit] = useState<number>(0);
  const [chanPayEdit, setChanPayEdit] = useState<number>(0);

  // Promo create & edit
  const [showAddPromo, setShowAddPromo] = useState(false);
  const [promoForm, setPromoForm] = useState({
    name: '',
    promo_code: 'PAYDAY15',
    channel_code: 'DINE_IN',
    discount_pct: 12,
    incremental_tx_lift_pct: 8.5,
    promo_cost_monthly_idr: 3500000,
    min_spend_idr: 75000,
  });
  const [editingPromoId, setEditingPromoId] = useState<number | null>(null);
  const [promoEdit, setPromoEdit] = useState({
    discount_pct: 0,
    incremental_tx_lift_pct: 0,
    promo_cost_monthly_idr: 0,
  });

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [skuForm, setSkuForm] = useState({
    sku: 'SKU-07',
    name: '',
    category: 'Signature Bowls',
    selling_price_idr: 52000,
    product_mix_pct: 5,
    packaging_cost_idr: 2500,
  });

  const load = async (mode: 'M1' | 'DOWNSIDE' = compareFrom) => {
    const [data, intel] = await Promise.all([
      apiFetch<{ products: ProductRow[]; channels: ChannelRow[]; promotions: PromoRow[] }>('/api/v1/commercial'),
      apiFetch<RevIntelResponse>(`/api/v1/commercial/revenue-intelligence?compareFrom=${mode}`),
    ]);
    setProducts(data.products);
    setChannels(data.channels);
    setPromotions(data.promotions);
    setRevIntel(intel);
  };

  useEffect(() => {
    load(compareFrom);
  }, [compareFrom]);

  const handleAddSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuForm.name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/products', { method: 'POST', body: JSON.stringify(skuForm) });
      setShowAddSku(false);
      setSkuForm((f) => ({ ...f, name: '' }));
      setNotice('Added menu SKU and recalculated Menu Engineering & Weighted AOV.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add SKU');
    }
  };

  const handleSaveProduct = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ selling_price_idr: prodPriceEdit, product_mix_pct: prodMixEdit }),
      });
      setEditingProdId(null);
      setNotice('Updated product pricing/mix and recalculated financial model.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update product');
    }
  };

  const handleSaveChannel = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/sales/channels/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ mix_pct: chanMixEdit, commission_pct: chanCommEdit, payment_fee_pct: chanPayEdit }),
      });
      setEditingChanId(null);
      setNotice('Updated channel mix, commission & MDR structure and recalculated COGS & Unit Economics.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update channel');
    }
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoForm.name.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/v1/promotions', { method: 'POST', body: JSON.stringify(promoForm) });
      setShowAddPromo(false);
      setPromoForm({ ...promoForm, name: '' });
      setNotice('Promotional campaign created and added to incremental lift analysis.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add promotion');
    }
  };

  const handleSavePromo = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/promotions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(promoEdit),
      });
      setEditingPromoId(null);
      setNotice('Promotion discount, lift % & budget updated.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update promotion');
    }
  };

  const handleTogglePromo = async (p: PromoRow) => {
    setError(null);
    try {
      const nextActive = (p.active ?? 1) === 1 ? 0 : 1;
      await apiFetch(`/api/v1/promotions/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: nextActive }),
      });
      setNotice(`Promotion '${p.name}' ${nextActive === 1 ? 'activated' : 'paused'}.`);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle promotion');
    }
  };

  const totalMix = products.reduce((s, p) => s + p.product_mix_pct, 0) || 100;
  const weightedAov = products.reduce((s, p) => s + p.selling_price_idr * (p.product_mix_pct / totalMix), 0);
  const weightedFoodCost = products.reduce(
    (s, p) => s + ((p.bom_cost_idr ?? 0) + p.packaging_cost_idr) * (p.product_mix_pct / totalMix),
    0
  );
  const weightedFoodPct = weightedAov > 0 ? (weightedFoodCost / weightedAov) * 100 : 0;
  const totalChanMix = channels.reduce((s, c) => s + c.mix_pct, 0) || 100;
  const blendedCommPct = channels.reduce(
    (s, c) => s + (c.commission_pct + c.payment_fee_pct) * (c.mix_pct / totalChanMix),
    0
  );
  const activePromos = promotions.filter((p) => (p.active ?? 1) === 1);
  const totalPromoBudget = activePromos.reduce((s, p) => s + p.promo_cost_monthly_idr, 0);

  const avgMix = products.length > 0 ? products.reduce((s, p) => s + p.product_mix_pct, 0) / products.length : 15;
  const avgMargin = products.length > 0 ? products.reduce((s, p) => s + (p.margin_pct ?? 60), 0) / products.length : 60;

  // Promo incremental ROI estimator (assuming 18,000 monthly base transactions across outlets at current CM%)
  const contribPct = Math.max(0.1, (100 - weightedFoodPct - blendedCommPct) / 100);
  const estBaseRevMonth = 18000 * (weightedAov || 52000);

  const classColor = (cls?: string) => {
    if (cls === 'STAR') return '#059669';
    if (cls === 'PLOWHORSE') return '#1d4ed8';
    if (cls === 'PUZZLE') return '#d97706';
    return '#64748b';
  };

  const revBridgeChart = revIntel
    ? {
        tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
        grid: { left: 74, right: 20, top: 24, bottom: 42 },
        xAxis: {
          type: 'category' as const,
          data: [
            compareFrom === 'DOWNSIDE' ? 'Downside 36M' : 'M1 Baseline',
            ...revIntel.factors.map((f) => f.label.split(' ')[0]),
            compareFrom === 'DOWNSIDE' ? 'Base 36M' : 'M36 Target',
          ],
          axisLabel: { fontSize: 10, rotate: 20 },
        },
        yAxis: {
          type: 'value' as const,
          axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1e6).toFixed(0)}M` },
        },
        series: [
          {
            name: 'Revenue Impact (IDR)',
            type: 'bar' as const,
            data: [
              { value: Math.round(revIntel.startRevenue), itemStyle: { color: '#64748B' } },
              ...revIntel.factors.map((f) => ({
                value: Math.round(f.impactIdr),
                itemStyle: { color: f.impactIdr >= 0 ? '#059669' : '#DC2626' },
              })),
              { value: Math.round(revIntel.endRevenue), itemStyle: { color: '#1D4ED8' } },
            ],
          },
        ],
      }
    : {};

  const matrixChart = {
    tooltip: {
      trigger: 'item' as const,
      formatter: (params: unknown) => {
        const p = params as { data?: { name: string; value: [number, number, number]; cls: string; price: number } };
        if (!p.data) return '';
        const [mix, margin, contrib] = p.data.value;
        return `${p.data.name} [${p.data.cls}]<br/>Mix: ${mix.toFixed(1)}% · Margin: ${margin.toFixed(1)}%<br/>Price: ${formatIDR(p.data.price)} · CM: ${formatIDR(contrib)}`;
      },
    },
    grid: { left: 48, right: 24, top: 28, bottom: 40 },
    xAxis: {
      type: 'value' as const,
      name: 'Menu Mix %',
      nameLocation: 'middle' as const,
      nameGap: 24,
      axisLabel: { formatter: '{value}%', fontSize: 10 },
    },
    yAxis: {
      type: 'value' as const,
      name: 'Gross Margin %',
      axisLabel: { formatter: '{value}%', fontSize: 10 },
      scale: true,
    },
    series: [
      {
        type: 'scatter' as const,
        symbolSize: (val: number[]) => Math.max(12, Math.min(34, Math.sqrt((val[2] ?? 20000) / 120))),
        data: products.map((p) => ({
          name: `${p.sku} · ${p.name}`,
          value: [Number(p.product_mix_pct.toFixed(2)), Number((p.margin_pct ?? 0).toFixed(2)), Math.round(p.contribution_margin_idr ?? 0)],
          cls: p.menu_engineering_class ?? 'STAR',
          price: p.selling_price_idr,
          itemStyle: { color: classColor(p.menu_engineering_class), opacity: 0.88 },
        })),
        markLine: {
          silent: true,
          lineStyle: { type: 'dashed' as const, color: '#94a3b8' },
          data: [
            { xAxis: Number(avgMix.toFixed(2)), name: 'Avg Mix' },
            { yAxis: Number(avgMargin.toFixed(2)), name: 'Avg Margin' },
          ],
        },
      },
    ],
  };

  const channelUnitChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 52, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: channels.map((c) => c.name), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, max: 100, axisLabel: { formatter: '{value}%', fontSize: 10 } },
    series: [
      { name: 'BOM + Pkg %', type: 'bar' as const, stack: 'unit', itemStyle: { color: '#64748b' }, data: channels.map(() => Number(weightedFoodPct.toFixed(1))) },
      { name: 'Platform Comm %', type: 'bar' as const, stack: 'unit', itemStyle: { color: '#d97706' }, data: channels.map((c) => Number(c.commission_pct.toFixed(1))) },
      {
        name: 'MDR & Delivery %',
        type: 'bar' as const,
        stack: 'unit',
        itemStyle: { color: '#dc2626' },
        data: channels.map((c) =>
          Number((c.payment_fee_pct + (weightedAov > 0 ? (c.delivery_fee_idr / weightedAov) * 100 : 0)).toFixed(1))
        ),
      },
      {
        name: 'Net Channel Margin %',
        type: 'bar' as const,
        stack: 'unit',
        itemStyle: { color: '#059669' },
        data: channels.map((c) => {
          const delivPct = weightedAov > 0 ? (c.delivery_fee_idr / weightedAov) * 100 : 0;
          return Number(Math.max(0, 100 - weightedFoodPct - c.commission_pct - c.payment_fee_pct - delivPct).toFixed(1));
        }),
      },
    ],
  };

  const channelChart = {
    tooltip: { trigger: 'item' as const },
    series: [
      {
        type: 'pie' as const,
        radius: ['48%', '76%'],
        data: channels.map((c) => ({ name: c.name, value: c.mix_pct })),
        label: { fontSize: 11, formatter: '{b}: {d}%' },
      },
    ],
  };

  const classTone = (cls?: string): 'success' | 'info' | 'warning' | 'neutral' => {
    if (cls === 'STAR') return 'success';
    if (cls === 'PLOWHORSE') return 'info';
    if (cls === 'PUZZLE') return 'warning';
    return 'neutral';
  };

  const prodCols: ColumnDef<ProductRow>[] = [
    { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs">{r.sku}</span> },
    {
      key: 'name',
      header: 'Menu Item',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-medium">{r.name}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.category}</div>
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      sortValue: (r) => r.selling_price_idr,
      render: (r) =>
        editingProdId === r.id ? (
          <input
            aria-label={`Price for ${r.name}`}
            type="number"
            value={prodPriceEdit}
            onChange={(e) => setProdPriceEdit(Number(e.target.value))}
            className="w-24 px-2 py-1 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
          />
        ) : (
          formatIDR(r.selling_price_idr)
        ),
    },
    { key: 'bom', header: 'BOM + Pkg', align: 'right', render: (r) => formatIDR((r.bom_cost_idr ?? 0) + r.packaging_cost_idr) },
    { key: 'margin', header: 'Margin %', align: 'right', sortValue: (r) => r.margin_pct ?? 0, render: (r) => formatPct(r.margin_pct ?? 0) },
    {
      key: 'mix',
      header: 'Mix %',
      align: 'right',
      sortValue: (r) => r.product_mix_pct,
      render: (r) =>
        editingProdId === r.id ? (
          <input
            aria-label={`Mix % for ${r.name}`}
            type="number"
            step="0.5"
            value={prodMixEdit}
            onChange={(e) => setProdMixEdit(Number(e.target.value))}
            className="w-16 px-2 py-1 text-right text-xs font-mono border border-blue-500 rounded bg-white dark:bg-slate-950"
          />
        ) : (
          formatPct(r.product_mix_pct)
        ),
    },
    {
      key: 'eng',
      header: 'Quadrant',
      render: (r) => <StatusIndicator kind={classTone(r.menu_engineering_class)} label={r.menu_engineering_class ?? 'STAR'} />,
    },
    {
      key: 'act',
      header: 'Edit',
      align: 'right',
      render: (r) =>
        editingProdId === r.id ? (
          <div className="inline-flex items-center gap-1.5">
            <button type="button" onClick={() => handleSaveProduct(r.id)} className="px-2 py-1 text-xs bg-blue-700 text-white rounded" aria-label={`Save ${r.name}`}>
              <Save className="w-3 h-3" />
            </button>
            <button type="button" onClick={() => setEditingProdId(null)} className="text-xs text-slate-500">
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setEditingProdId(r.id);
              setProdPriceEdit(r.selling_price_idr);
              setProdMixEdit(r.product_mix_pct);
            }}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            Edit
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 03 · Worksheets 22_Foot_Traffic – 27_Channel_Model"
        title="Commercial, Menu Engineering, Promo ROI & Revenue Intelligence"
        subtitle={`Weighted AOV: ${formatIDR(weightedAov)} · ${products.length} SKUs · Blended Channel Fee: ${formatPct(blendedCommPct)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAddPromo((v) => !v)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddPromo ? 'Close Promo Form' : 'New Promo Campaign'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddSku((v) => !v)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddSku ? 'Close SKU Form' : 'Add Menu SKU'}
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Commercial Revenue & Unit Economics Pipeline (22_Foot_Traffic → 27_Channel_Model)"
        subtitle="Foot traffic & conversion feed transaction volume; Menu BOM, channel commissions & promo ROI govern contribution."
        steps={[
          {
            id: 'com-1',
            stepNumber: '01 · MENU BOM',
            title: 'Weighted Menu AOV',
            subtitle: 'Product mix-weighted selling price across active SKUs.',
            metric: products.length > 0 ? formatIDR(weightedAov) : 'IDR 0',
            metricNote: `${products.length} active SKUs`,
            tone: 'primary',
            icon: <ShoppingBag className="w-4 h-4" />,
          },
          {
            id: 'com-2',
            stepNumber: '02 · FOOD & PKG',
            title: 'Weighted Food + Packaging',
            subtitle: 'Recipe BOM cost + yield loss + disposable packaging.',
            metric: `${formatIDR(weightedFoodCost)} (${formatPct(weightedFoodPct)})`,
            metricNote: 'Blended prime food cost',
            tone: 'warning',
            icon: <Layers className="w-4 h-4" />,
          },
          {
            id: 'com-3',
            stepNumber: '03 · CHANNELS',
            title: 'Platform Comm & MDR',
            subtitle: 'Weighted aggregator commission + QRIS/EDC fees.',
            metric: formatPct(blendedCommPct),
            metricNote: `${channels.length} sales channels`,
            tone: 'neutral',
            icon: <Percent className="w-4 h-4" />,
          },
          {
            id: 'com-4',
            stepNumber: '04 · PROMOS',
            title: 'Promo Lift & ROI',
            subtitle: 'Incremental traffic contribution net of promo budget.',
            metric: formatIDR(totalPromoBudget, true),
            metricNote: `${activePromos.length}/${promotions.length} active promos`,
            tone: 'success',
            icon: <Tag className="w-4 h-4" />,
          },
          {
            id: 'com-5',
            stepNumber: '05 · CONTRIBUTION',
            title: 'Net Contribution Margin',
            subtitle: 'Available store margin after food, packaging & fees.',
            metric: formatPct(Math.max(0, 100 - weightedFoodPct - blendedCommPct)),
            metricNote: `Avg Freq ${revIntel?.avgCustomerFrequencyMonthly.toFixed(1) ?? '3.0'}x/mo`,
            tone: 'success',
            icon: <TrendingUp className="w-4 h-4" />,
          },
        ]}
      />

      {/* Revenue Intelligence Engine (9-Factor Decomposition) */}
      <SectionCard
        title="Revenue Intelligence Engine — Multi-Factor Revenue Variance Bridge"
        subtitle="Decomposes net revenue change across Outlet Count, Volume, AOV, Product Mix, Channel Mix, Customer Frequency, Operating Days, and Discounts"
        headerRight={
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setCompareFrom('M1')}
              className={`px-2 py-1 rounded ${compareFrom === 'M1' ? 'bg-white dark:bg-slate-900 font-semibold shadow-sm' : 'text-slate-500'}`}
            >
              M1 → M36 Growth
            </button>
            <button
              type="button"
              onClick={() => setCompareFrom('DOWNSIDE')}
              className={`px-2 py-1 rounded ${compareFrom === 'DOWNSIDE' ? 'bg-white dark:bg-slate-900 font-semibold shadow-sm' : 'text-slate-500'}`}
            >
              Downside → Base
            </button>
          </div>
        }
      >
        {!revIntel ? (
          <EmptyState compact title="Loading Revenue Intelligence" description="Computing 9-factor revenue decomposition..." />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <EChartBox
                option={revBridgeChart}
                height={260}
                darkMode={darkMode}
                ariaLabel="Revenue bridge decomposing variance across outlet count, volume, AOV, mix, frequency, and discounts"
                isEmpty={revIntel.factors.length === 0}
              />
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded flex justify-between font-mono">
                <span className="font-sans text-slate-600 dark:text-slate-400">Net Revenue Variance</span>
                <span className={revIntel.totalDelta >= 0 ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'font-bold text-red-700 dark:text-red-400'}>
                  {revIntel.totalDelta >= 0 ? '+' : ''}
                  {formatIDR(revIntel.totalDelta, true)}
                </span>
              </div>
              {revIntel.factors.map((f) => (
                <div key={f.key} className="py-1.5 px-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{f.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{f.driverDetail}</div>
                  </div>
                  <span className={`font-mono tabular-nums font-medium ${f.impactIdr >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                    {f.impactIdr >= 0 ? '+' : ''}
                    {formatIDR(f.impactIdr, true)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      {showAddSku && (
        <SectionCard title="New Menu Item SKU">
          <form onSubmit={handleAddSku} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label htmlFor="sku-code" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                SKU Code
              </label>
              <input id="sku-code" required value={skuForm.sku} onChange={(e) => setSkuForm({ ...skuForm, sku: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sku-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Menu Item Name
              </label>
              <input id="sku-name" required placeholder="e.g. Spicy Teriyaki Rice Bowl" value={skuForm.name} onChange={(e) => setSkuForm({ ...skuForm, name: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="sku-price" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Selling Price (IDR)
              </label>
              <input id="sku-price" type="number" min={1000} value={skuForm.selling_price_idr} onChange={(e) => setSkuForm({ ...skuForm, selling_price_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <button type="submit" className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded">
              Save SKU
            </button>
          </form>
        </SectionCard>
      )}

      {showAddPromo && (
        <SectionCard title="Launch Promotion Campaign & ROI Target">
          <form onSubmit={handleAddPromo} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="sm:col-span-2">
              <label htmlFor="pr-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Campaign Name
              </label>
              <input id="pr-name" required placeholder="e.g. Weekday Lunch Bundle 12%" value={promoForm.name} onChange={(e) => setPromoForm({ ...promoForm, name: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="pr-chan" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Channel
              </label>
              <select id="pr-chan" value={promoForm.channel_code} onChange={(e) => setPromoForm({ ...promoForm, channel_code: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="DINE_IN">DINE_IN</option>
                <option value="TAKEAWAY">TAKEAWAY</option>
                <option value="OWN_DELIVERY">OWN_DELIVERY</option>
                <option value="AGGREGATOR">AGGREGATOR</option>
                <option value="CATERING">CATERING</option>
              </select>
            </div>
            <div>
              <label htmlFor="pr-disc" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Disc % / Lift %
              </label>
              <div className="flex gap-1">
                <input id="pr-disc" type="number" step="0.5" value={promoForm.discount_pct} onChange={(e) => setPromoForm({ ...promoForm, discount_pct: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                <input aria-label="Incremental tx lift %" type="number" step="0.5" value={promoForm.incremental_tx_lift_pct} onChange={(e) => setPromoForm({ ...promoForm, incremental_tx_lift_pct: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div>
              <label htmlFor="pr-cost" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Monthly Budget (IDR)
              </label>
              <input id="pr-cost" type="number" value={promoForm.promo_cost_monthly_idr} onChange={(e) => setPromoForm({ ...promoForm, promo_cost_monthly_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="submit" className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded whitespace-nowrap">
              Save Promo
            </button>
          </form>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-2">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Product Mix, BOM Margin & Menu Engineering Matrix (24_Product_Mix · 25_Pricing_Model)
          </h2>
          <DataTable
            rows={products}
            columns={prodCols}
            rowKey={(r) => r.id}
            pageSize={10}
            emptyTitle="No menu SKUs registered"
            emptyDescription="Add a menu SKU above or restore baseline to populate commercial pricing."
          />
        </div>

        <SectionCard title="Sales Channel Mix & 36M Allocation (27_Channel_Model)">
          <EChartBox
            option={channelChart}
            height={220}
            darkMode={darkMode}
            ariaLabel="Sales channel mix donut chart"
            isEmpty={channels.length === 0}
          />
          {revIntel && revIntel.channelAllocation.length > 0 && (
            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs">
              {revIntel.channelAllocation.map((ca) => (
                <div key={ca.code} className="flex justify-between font-mono tabular-nums">
                  <span className="font-sans text-slate-600 dark:text-slate-300">{ca.name}</span>
                  <span>{formatIDR(ca.allocated36MNetRevenue, true)}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Menu Engineering Matrix & Channel Unit Economics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Menu Engineering 4-Quadrant Matrix (24_Product_Mix)"
          headerRight={<span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Avg Mix {avgMix.toFixed(1)}% · Avg Margin {avgMargin.toFixed(1)}%</span>}
        >
          <EChartBox
            option={matrixChart}
            height={270}
            darkMode={darkMode}
            ariaLabel="Menu engineering scatter plot of product mix percentage vs gross margin percentage"
            isEmpty={products.length === 0}
          />
        </SectionCard>

        <SectionCard
          title="Channel Unit Economics Breakdown (46_Delivery_Fee · 47_Payment_Fee)"
          headerRight={<span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">Share of Weighted AOV</span>}
        >
          <EChartBox
            option={channelUnitChart}
            height={270}
            darkMode={darkMode}
            ariaLabel="Stacked bar chart of channel cost breakdown and net channel margin percentage"
            isEmpty={channels.length === 0 || products.length === 0}
          />
        </SectionCard>
      </div>

      {/* Channel Commissions & Editable Promotions with Promo ROI */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Channel Fee Structure — Editable Mix, Commissions & MDR">
          {channels.length === 0 ? (
            <EmptyState compact title="No Channels Configured" description="Restore baseline to load channel commissions and MDR rates." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Channel</th>
                    <th scope="col" className="py-2 text-right">Mix %</th>
                    <th scope="col" className="py-2 text-right">Comm %</th>
                    <th scope="col" className="py-2 text-right">MDR %</th>
                    <th scope="col" className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {channels.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 font-medium">{c.name}</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {editingChanId === c.id ? (
                          <input aria-label={`Channel mix for ${c.name}`} type="number" step="0.5" value={chanMixEdit} onChange={(e) => setChanMixEdit(Number(e.target.value))} className="w-16 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          formatPct(c.mix_pct)
                        )}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {editingChanId === c.id ? (
                          <input aria-label={`Commission for ${c.name}`} type="number" step="0.5" value={chanCommEdit} onChange={(e) => setChanCommEdit(Number(e.target.value))} className="w-16 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          formatPct(c.commission_pct)
                        )}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {editingChanId === c.id ? (
                          <input aria-label={`MDR for ${c.name}`} type="number" step="0.1" value={chanPayEdit} onChange={(e) => setChanPayEdit(Number(e.target.value))} className="w-14 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                        ) : (
                          formatPct(c.payment_fee_pct)
                        )}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        {editingChanId === c.id ? (
                          <div className="inline-flex gap-1.5">
                            <button type="button" onClick={() => handleSaveChannel(c.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
                              Save
                            </button>
                            <button type="button" onClick={() => setEditingChanId(null)} className="text-slate-500">
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingChanId(c.id);
                              setChanMixEdit(c.mix_pct);
                              setChanCommEdit(c.commission_pct);
                              setChanPayEdit(c.payment_fee_pct);
                            }}
                            className="text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Promotion Campaigns, Incremental Contribution & ROI (26_Promotion_Model)">
          {promotions.length === 0 ? (
            <EmptyState compact title="No Promotions Active" description="Create a promotional campaign or restore baseline." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Campaign</th>
                    <th scope="col" className="py-2 text-right">Disc %</th>
                    <th scope="col" className="py-2 text-right">Lift %</th>
                    <th scope="col" className="py-2 text-right">Budget / Mo</th>
                    <th scope="col" className="py-2 text-right">Est. ROI</th>
                    <th scope="col" className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {promotions.map((p) => {
                    const incContrib = estBaseRevMonth * (p.incremental_tx_lift_pct / 100) * Math.max(0.05, contribPct - p.discount_pct / 100);
                    const promoRoi = p.promo_cost_monthly_idr > 0 ? ((incContrib - p.promo_cost_monthly_idr) / p.promo_cost_monthly_idr) * 100 : 0;
                    const isActive = (p.active ?? 1) === 1;
                    return (
                      <tr key={p.id} className={!isActive ? 'opacity-60' : ''}>
                        <td className="py-2">
                          <div className="font-medium">{p.name}</div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {p.channel_code} · {isActive ? 'ACTIVE' : 'PAUSED'}
                          </div>
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {editingPromoId === p.id ? (
                            <input aria-label="Discount %" type="number" step="0.5" value={promoEdit.discount_pct} onChange={(e) => setPromoEdit({ ...promoEdit, discount_pct: Number(e.target.value) })} className="w-14 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            formatPct(p.discount_pct)
                          )}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {editingPromoId === p.id ? (
                            <input aria-label="Lift %" type="number" step="0.5" value={promoEdit.incremental_tx_lift_pct} onChange={(e) => setPromoEdit({ ...promoEdit, incremental_tx_lift_pct: Number(e.target.value) })} className="w-14 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `+${formatPct(p.incremental_tx_lift_pct)}`
                          )}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          {editingPromoId === p.id ? (
                            <input aria-label="Promo cost" type="number" value={promoEdit.promo_cost_monthly_idr} onChange={(e) => setPromoEdit({ ...promoEdit, promo_cost_monthly_idr: Number(e.target.value) })} className="w-20 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            formatIDR(p.promo_cost_monthly_idr, true)
                          )}
                        </td>
                        <td className={`py-2 text-right font-mono tabular-nums font-semibold ${promoRoi >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                          {promoRoi >= 0 ? '+' : ''}
                          {promoRoi.toFixed(0)}%
                        </td>
                        <td className="py-2 text-right space-x-2 whitespace-nowrap">
                          {editingPromoId === p.id ? (
                            <>
                              <button type="button" onClick={() => handleSavePromo(p.id)} className="text-blue-700 dark:text-blue-400 font-medium">
                                Save
                              </button>
                              <button type="button" onClick={() => setEditingPromoId(null)} className="text-slate-500">
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPromoId(p.id);
                                  setPromoEdit({
                                    discount_pct: p.discount_pct,
                                    incremental_tx_lift_pct: p.incremental_tx_lift_pct,
                                    promo_cost_monthly_idr: p.promo_cost_monthly_idr,
                                  });
                                }}
                                className="text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                Edit
                              </button>
                              <button type="button" onClick={() => handleTogglePromo(p)} className="text-slate-600 dark:text-slate-300 hover:underline">
                                {isActive ? 'Pause' : 'Resume'}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
