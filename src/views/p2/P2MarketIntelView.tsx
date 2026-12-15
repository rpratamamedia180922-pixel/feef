import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { UserRole } from '../../types/platform';
import { Globe, Plus, ExternalLink } from 'lucide-react';

interface Props {
  activeRole: UserRole;
  darkMode: boolean;
}

export function P2MarketIntelView(_props: Props) {
  const [data, setData] = useState<any>(null);
  const [staleDays, setStaleDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [obsForm, setObsForm] = useState({
    competitor_id: '',
    comparable_product_id: '',
    competitor_item_name: '',
    dine_in_price_idr: '34000',
    delivery_price_idr: '41000',
    source_name: 'Public Delivery Menu Audit',
    source_url: 'https://example.com/menu-benchmark',
    observation_date: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/v1/p2/market/overview?staleDays=${staleDays}`);
      setData(res);
      if (res.competitors?.length && !obsForm.competitor_id) {
        setObsForm((f) => ({
          ...f,
          competitor_id: String(res.competitors[0].id),
          comparable_product_id: res.products?.[0] ? String(res.products[0].id) : '',
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load market intelligence');
    }
  }, [staleDays, obsForm.competitor_id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddObs = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/market/observations', {
        method: 'POST',
        body: JSON.stringify({
          competitor_id: Number(obsForm.competitor_id),
          comparable_product_id: obsForm.comparable_product_id ? Number(obsForm.comparable_product_id) : null,
          competitor_item_name: obsForm.competitor_item_name,
          dine_in_price_idr: Number(obsForm.dine_in_price_idr),
          delivery_price_idr: Number(obsForm.delivery_price_idr),
          source_name: obsForm.source_name,
          source_url: obsForm.source_url,
          observation_date: obsForm.observation_date,
        }),
      });
      setNotice('Attributable competitor price observation logged cleanly.');
      setObsForm((f) => ({ ...f, competitor_item_name: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Observation rejected');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  const obsCols: ColumnDef<any>[] = [
    { key: 'competitor_brand', header: 'Competitor & SKU', render: (r) => <div><div className="text-xs font-semibold">{r.competitor_brand} — {r.competitor_item_name}</div><div className="text-[11px] text-slate-500">Comparable: {r.own_product_name || 'Category Benchmark'}</div></div> },
    { key: 'own_price', header: 'Own Price', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.own_price_idr ? formatIDR(r.own_price_idr) : '—'}</span> },
    { key: 'dine_in', header: 'Comp Dine-In', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.dine_in_price_idr)}</span> },
    { key: 'delivery', header: 'Comp Delivery', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.delivery_price_idr)}</span> },
    { key: 'gap', header: 'Price Gap %', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.priceGapPct >= 0 ? `+${r.priceGapPct}%` : `${r.priceGapPct}%`}</span> },
    {
      key: 'freshness',
      header: 'Freshness & Source',
      render: (r) => (
        <div className="space-y-0.5">
          <StatusIndicator kind={r.isStale ? 'warning' : 'success'} label={r.isStale ? `STALE (${r.ageDays}d)` : `FRESH (${r.ageDays}d)`} />
          <a href={r.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline">
            {r.source_name} <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      ),
    },
  ];

  const oppCols: ColumnDef<any>[] = [
    { key: 'opportunity_code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.opportunity_code}</span> },
    { key: 'title', header: 'Market Opportunity', render: (r) => <div className="text-xs font-semibold">{r.title}</div> },
    { key: 'category', header: 'Category', render: (r) => <span className="text-xs">{r.category}</span> },
    { key: 'val', header: 'Est. Annual Value', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">{formatIDR(r.estimated_annual_value_idr)}</span> },
    { key: 'action', header: 'Recommended Play', render: (r) => <div className="text-xs max-w-md">{r.recommended_action}</div> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M07 · COMPETITIVE & MARKET INTELLIGENCE"
        title="Competitive & Market Intelligence"
        subtitle="Lawful competitor price tracking with mandatory http/https source attribution, observation date tracking, and automated >30-day stale benchmark detection."
        actions={
          <div className="flex items-center gap-2 text-xs">
            <label className="font-medium">Stale Threshold (days):</label>
            <input type="number" min="7" max="180" value={staleDays} onChange={(e) => setStaleDays(Number(e.target.value || 30))} className="w-16 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 font-mono" />
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Validation Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Observation Recorded" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Competitors Tracked" value={s.competitorsTracked ?? 0} subtext={`${s.priceObservations ?? 0} SKU observations`} tone="primary" icon={<Globe className="w-4 h-4" />} />
        <StatCard label="Stale Benchmarks" value={s.staleObservationsCount ?? 0} subtext={`Older than ${staleDays} days`} tone={(s.staleObservationsCount ?? 0) > 0 ? 'warning' : 'success'} />
        <StatCard label="Market Trends Logged" value={s.trendsTracked ?? 0} subtext="Demand & channel shifts" tone="default" />
        <StatCard label="Total Opportunity Pool" value={formatIDR(s.totalOpportunityValueIdr ?? 0, true)} subtext={`${s.opportunitiesCount ?? 0} quantified initiatives`} tone="success" />
      </div>

      <SectionCard title="Log Attributable Competitor Price Observation" subtitle="Rejects entries lacking valid http/https source URL or observation date">
        <form onSubmit={handleAddObs} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Competitor Brand</label>
            <select value={obsForm.competitor_id} onChange={(e) => setObsForm((f) => ({ ...f, competitor_id: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {(data?.competitors || []).map((c: any) => <option key={c.id} value={c.id}>{c.brand_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Comparable Own SKU</label>
            <select value={obsForm.comparable_product_id} onChange={(e) => setObsForm((f) => ({ ...f, comparable_product_id: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {(data?.products || []).map((p: any) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Competitor Item Name</label>
            <input required value={obsForm.competitor_item_name} onChange={(e) => setObsForm((f) => ({ ...f, competitor_item_name: e.target.value }))} placeholder="e.g. Spicy Chicken Rice Bowl" className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-medium mb-1">Observation Date</label>
            <input type="date" required value={obsForm.observation_date} onChange={(e) => setObsForm((f) => ({ ...f, observation_date: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="block font-medium mb-1">Dine-In Price (IDR)</label>
            <input type="number" required value={obsForm.dine_in_price_idr} onChange={(e) => setObsForm((f) => ({ ...f, dine_in_price_idr: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="block font-medium mb-1">Delivery Price (IDR)</label>
            <input type="number" required value={obsForm.delivery_price_idr} onChange={(e) => setObsForm((f) => ({ ...f, delivery_price_idr: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div>
            <label className="block font-medium mb-1">Source Name</label>
            <input required value={obsForm.source_name} onChange={(e) => setObsForm((f) => ({ ...f, source_name: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-medium mb-1">Source URL (http/https)</label>
            <input required value={obsForm.source_url} onChange={(e) => setObsForm((f) => ({ ...f, source_url: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-4 flex justify-end">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800">
              <Plus className="w-3.5 h-3.5" /> Add Verified Observation
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title="Equivalent SKU Price Benchmark Matrix" noPadding>
        <DataTable rows={data?.priceObservations || []} columns={obsCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>

      <SectionCard title="Quantified Market Opportunities" noPadding>
        <DataTable rows={data?.opportunities || []} columns={oppCols} rowKey={(r) => r.id} pageSize={6} />
      </SectionCard>
    </div>
  );
}
