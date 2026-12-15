import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Calculator, Sparkles, CheckCircle2 } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2PricingIntelView({ outletId, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'simulator' | 'recommendations' | 'elasticity' | 'bundles'>('simulator');
  const [simResult, setSimResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [simInput, setSimInput] = useState({
    product_id: '',
    sim_price_idr: '',
    ingredient_cost_delta_pct: '0',
    channel_commission_pct: '15',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p2/pricing/overview${qs}`);
      setData(res);
      if (res.menuItems?.length && !simInput.product_id) {
        const first = res.menuItems[0];
        setSimInput((s) => ({
          ...s,
          product_id: String(first.product_id),
          sim_price_idr: String(Math.round(first.net_selling_price_idr * 1.05)),
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load pricing intelligence');
    }
  }, [outletId, simInput.product_id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInput.product_id) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/pricing/simulate', {
        method: 'POST',
        body: JSON.stringify({
          product_id: Number(simInput.product_id),
          sim_price_idr: Number(simInput.sim_price_idr),
          ingredient_cost_delta_pct: Number(simInput.ingredient_cost_delta_pct),
          channel_commission_pct: Number(simInput.channel_commission_pct),
          save_simulation: true,
        }),
      });
      setSimResult(res);
      setNotice('Price elasticity & channel-commission simulation saved.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Simulation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRecs = async (objective: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/pricing/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ objective }),
      });
      setNotice(`Generated ${res.generated} candidate pricing recommendation(s) routed to CFO/Owner approval queue.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Recommendation generation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDecideRec = async (id: number, decision: 'APPROVED' | 'REJECTED' | 'APPLIED') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/pricing/recommendations/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: `Decided via P2 Dynamic Pricing console` }),
      });
      setNotice(`Pricing proposal #${id} marked ${decision}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision blocked or failed');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  const recCols: ColumnDef<any>[] = [
    { key: 'rec_code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.rec_code}</span> },
    { key: 'product', header: 'Menu Item', render: (r) => <div className="text-xs font-semibold">{r.product_name} <span className="font-mono text-slate-500">({r.sku})</span></div> },
    { key: 'prices', header: 'Current -> Proposed', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.current_price_idr)} → <strong>{formatIDR(r.recommended_price_idr)}</strong></span> },
    { key: 'margin', header: 'Est. CM Delta', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">+{formatIDR(r.expected_cm_delta_idr)}</span> },
    { key: 'rationale', header: 'Evidence Basis', render: (r) => <div className="text-xs max-w-md text-slate-600 dark:text-slate-300">{r.rationale}</div> },
    {
      key: 'gate',
      header: 'Approval Gate',
      render: (r) =>
        r.status === 'PENDING_APPROVAL' ? (
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={busy} onClick={() => handleDecideRec(r.id, 'APPROVED')} className="px-2 py-1 text-[11px] bg-blue-700 text-white rounded hover:bg-blue-800">Approve</button>
            <button type="button" disabled={busy} onClick={() => handleDecideRec(r.id, 'APPLIED')} className="px-2 py-1 text-[11px] bg-emerald-700 text-white rounded hover:bg-emerald-800">Apply Live</button>
            <button type="button" disabled={busy} onClick={() => handleDecideRec(r.id, 'REJECTED')} className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded">Reject</button>
          </div>
        ) : (
          <StatusIndicator kind={r.status === 'APPLIED' || r.status === 'APPROVED' ? 'success' : 'neutral'} label={r.status} />
        ),
    },
  ];

  const elastCols: ColumnDef<any>[] = [
    { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs">{r.sku}</span> },
    { key: 'product_name', header: 'Product', render: (r) => <span className="text-xs font-semibold">{r.product_name}</span> },
    { key: 'selling_price_idr', header: 'Base Price', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.selling_price_idr)}</span> },
    { key: 'elasticity_coeff', header: 'Elasticity (ε)', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.elasticity_coeff}</span> },
    { key: 'evidence_label', header: 'Statistical Label', render: (r) => <StatusIndicator kind={r.evidence_label === 'CONTROLLED_EXPERIMENT' ? 'success' : 'info'} label={r.evidence_label} /> },
    { key: 'sample_size', header: 'Sample N', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.sample_size}</span> },
  ];

  const bundleCols: ColumnDef<any>[] = [
    { key: 'pair', header: 'Co-Purchased Pair', render: (r) => <span className="text-xs font-semibold">{r.nameA} + {r.nameB}</span> },
    { key: 'pairOrders', header: 'Co-Orders', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.pairOrders}</span> },
    { key: 'attachRatePct', header: 'Attach Rate', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.attachRatePct}%</span> },
    { key: 'pairNetRevenueIdr', header: 'Pair Net Revenue', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">{formatIDR(r.pairNetRevenueIdr)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M02 · REVENUE & MARGIN INTELLIGENCE"
        title="Dynamic Pricing & Revenue Optimization"
        subtitle="BOM-grounded unit contribution margin, elasticity simulation labeled OBSERVED_CORRELATION vs CONTROLLED_EXPERIMENT, delivery commission pass-through, and approval-gated price changes."
        actions={
          <button
            type="button"
            onClick={() => handleGenerateRecs('MAX_CONTRIBUTION_MARGIN')}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Generate Pricing Proposals
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" title="Pricing Action Blocked" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Pricing Engine" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Avg Menu Margin" value={formatPct(s.avgContributionMarginPct ?? 0)} subtext={`${s.activeProducts ?? 0} active menu items`} tone="success" />
        <StatCard label="Total Menu CM" value={formatIDR(s.totalMenuCmIdr ?? 0, true)} subtext="BOM variable cost validated" tone="primary" />
        <StatCard label="Pending Price Approvals" value={s.pendingPriceApprovals ?? 0} subtext="Never auto-mutates live POS prices" tone={(s.pendingPriceApprovals ?? 0) > 0 ? 'warning' : 'default'} />
        <StatCard label="Active Margin Guardrails" value={s.activePricingRules ?? 0} subtext={`${s.bundlePairsAnalyzed ?? 0} combo pairs analyzed`} tone="default" />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {[
          { k: 'simulator', label: 'Price & Channel Simulator' },
          { k: 'recommendations', label: `Approval Queue (${s.pendingPriceApprovals ?? 0})` },
          { k: 'elasticity', label: 'Elasticity & Pricing Rules' },
          { k: 'bundles', label: 'Bundle & Cross-Sell Matrix' },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setTab(t.k as any)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              tab === t.k ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5">
            <SectionCard title="Interactive Price & Delivery Commission Simulator" subtitle="Checks active recipe/BOM variable unit cost before projecting net contribution">
              <form onSubmit={handleSimulate} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">Menu SKU</label>
                  <select
                    value={simInput.product_id}
                    onChange={(e) => {
                      const prod = (data?.menuItems || []).find((m: any) => String(m.product_id) === e.target.value);
                      setSimInput((s) => ({
                        ...s,
                        product_id: e.target.value,
                        sim_price_idr: prod ? String(Math.round(prod.net_selling_price_idr * 1.05)) : s.sim_price_idr,
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    {(data?.menuItems || []).map((m: any) => (
                      <option key={m.product_id} value={m.product_id}>
                        {m.sku} — {m.name} (Base {formatIDR(m.net_selling_price_idr)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Proposed Selling Price (IDR)</label>
                  <input type="number" required value={simInput.sim_price_idr} onChange={(e) => setSimInput((s) => ({ ...s, sim_price_idr: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Ingredient Cost Shock %</label>
                    <input type="number" step="0.5" value={simInput.ingredient_cost_delta_pct} onChange={(e) => setSimInput((s) => ({ ...s, ingredient_cost_delta_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">3P Channel Commission %</label>
                    <input type="number" step="1" value={simInput.channel_commission_pct} onChange={(e) => setSimInput((s) => ({ ...s, channel_commission_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                </div>
                <button type="submit" disabled={busy} className="w-full inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800">
                  <Calculator className="w-3.5 h-3.5" /> Run Sensitivity Simulation
                </button>
              </form>
            </SectionCard>
          </div>
          <div className="lg:col-span-7">
            <SectionCard title="Simulated Unit Economics & Channel Net Margin" subtitle="Sensitivity output only — requires human pricing sign-off to publish">
              {simResult ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-slate-500">Baseline Unit CM</div>
                    <div className="font-mono font-bold text-sm mt-0.5">{formatIDR(simResult.baseline.cmIdr)} ({simResult.baseline.cmPct}%)</div>
                  </div>
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-slate-500">Simulated Unit CM</div>
                    <div className="font-mono font-bold text-sm mt-0.5 text-emerald-700 dark:text-emerald-400">{formatIDR(simResult.simulated.cmIdr)} ({simResult.simulated.cmPct}%)</div>
                  </div>
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-slate-500">Total CM Delta</div>
                    <div className="font-mono font-bold text-sm mt-0.5">{simResult.simulated.totalCmDeltaIdr >= 0 ? '+' : ''}{formatIDR(simResult.simulated.totalCmDeltaIdr)}</div>
                  </div>
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-slate-500">Projected Units</div>
                    <div className="font-mono font-bold text-sm mt-0.5">{simResult.simulated.estimatedUnits}</div>
                  </div>
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-slate-500">Net Rev After {simResult.channelCommissionImpact.commissionPct}% Comm</div>
                    <div className="font-mono font-bold text-sm mt-0.5">{formatIDR(simResult.channelCommissionImpact.netRevenueAfterCommissionIdr)}</div>
                  </div>
                  <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
                    <div className="text-slate-500">Net CM After Commission</div>
                    <div className="font-mono font-bold text-sm mt-0.5 text-blue-700 dark:text-blue-400">{formatIDR(simResult.channelCommissionImpact.netCmAfterCommissionIdr)}</div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500 py-8 text-center">Select a product and run a simulation to inspect margin sensitivity and delivery commission pass-through.</div>
              )}
            </SectionCard>
          </div>
        </div>
      )}

      {tab === 'recommendations' && (
        <SectionCard title="Human-Gated Pricing Recommendation Queue" subtitle="Policy guardrail rejects any live price update violating the minimum margin floor" noPadding>
          <DataTable rows={data?.recommendations || []} columns={recCols} rowKey={(r) => r.id} pageSize={10} />
        </SectionCard>
      )}

      {tab === 'elasticity' && (
        <div className="space-y-5">
          <SectionCard title="SKU Price Elasticity Registry" subtitle="Panel elasticity estimates clearly distinguished from controlled price experiments" noPadding>
            <DataTable rows={data?.elasticityModels || []} columns={elastCols} rowKey={(r) => r.id} pageSize={8} />
          </SectionCard>
          <SectionCard title="Dynamic Pricing Guardrail Rules" subtitle="Margin floor, competitor cap, and psychological rounding boundaries">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(data?.pricingRules || []).map((rule: any) => (
                <div key={rule.id} className="border border-slate-200 dark:border-slate-800 rounded p-3 text-xs">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                    <span>{rule.rule_code}</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-1">{rule.rule_name}</div>
                  <div className="text-slate-500 mt-1">Min Margin: {rule.min_margin_pct}% · Max Price Delta: ±{rule.max_price_change_pct}% · Channel: {rule.channel_scope}</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'bundles' && (
        <SectionCard title="Market Basket & Bundle Engineering Pairs" subtitle="Computed from live co-purchase history in sales_orders" noPadding>
          <DataTable rows={data?.bundles || []} columns={bundleCols} rowKey={(r, i) => `${r.product_a_id}-${r.product_b_id}-${i}`} pageSize={10} />
        </SectionCard>
      )}
    </div>
  );
}
