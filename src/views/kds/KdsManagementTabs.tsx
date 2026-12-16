import React, { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR } from '../../lib/formatters';
import { resolveKdsStationImage } from '../../lib/kdsImages';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type {
  KdsOverviewResponse,
  Outlet,
  PosAcceptanceResponse,
  PosHealthResponse,
  PosProduct,
  ProductionDashboardResponse,
  QcDashboardResponse,
} from '../../types/platform';
import { Play } from 'lucide-react';

// ============================================================================
// TAB 2: STATION MANAGEMENT, PREP STANDARDS & INGREDIENT OUTAGES
// ============================================================================
export function KdsStationsTab({
  overview,
  products,
  onMutated,
}: {
  overview: KdsOverviewResponse;
  products: PosProduct[];
  onMutated: () => Promise<void>;
}) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; title: string; message: string } | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [capInput, setCapInput] = useState(10);
  const [targetSecInput, setTargetSecInput] = useState(240);

  // Prep Standard form
  const [stdProdId, setStdProdId] = useState<number>(products[0]?.id ?? 1);
  const [stdStationId, setStdStationId] = useState<number>(overview.stations[0]?.id ?? 1);
  const [stdTargetSec, setStdTargetSec] = useState<number>(240);

  const saveStation = async (id: number) => {
    try {
      await apiFetch(`/api/v1/kds/stations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ capacity_slots: capInput, target_prep_sec: targetSecInput }),
      });
      setEditingId(null);
      setNotice({ tone: 'success', title: 'Station Updated', message: 'Capacity slots and target SLA saved.' });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Update Failed', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const savePrepStandard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/kds/prep-standards', {
        method: 'PUT',
        body: JSON.stringify({ product_id: stdProdId, station_id: stdStationId, target_prep_sec: stdTargetSec }),
      });
      setNotice({ tone: 'success', title: 'Prep Target Saved', message: 'Product × Station SLA target updated.' });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Save Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const toggleOutage = async (ingId: number, currentOutage: number) => {
    try {
      await apiFetch('/api/v1/kds/outages', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: ingId,
          outage: currentOutage === 0,
          reason: currentOutage === 0 ? 'Kitchen station depletion alert' : 'Restocked from Central Kitchen',
        }),
      });
      setNotice({
        tone: 'success',
        title: currentOutage === 0 ? 'Outage Flagged' : 'Ingredient Restored',
        message: 'Kitchen stations and POS availability synchronized via WebSocket.',
      });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      <SectionCard
        title="Multi-Station Kitchen Configuration"
        subtitle="Configure concurrent capacity slots, SLA preparation targets, and inspect live load across Frying, Grilling, Beverage, Assembly & Packing"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {overview.stations.map((st) => {
            const img = resolveKdsStationImage(st.code);
            const isEdit = editingId === st.id;
            return (
              <div key={st.id} className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950">
                <div className="relative h-28 bg-slate-900">
                  {img && <img src={img} alt={st.name} referrerPolicy="no-referrer" className="w-full h-full object-cover opacity-80" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between text-white">
                    <div>
                      <p className="text-xs font-mono opacity-80">{st.outlet_name}</p>
                      <h4 className="text-sm font-bold">{st.name}</h4>
                    </div>
                    <span className="text-sm font-mono font-bold tabular-nums">{st.utilization_pct}% Load</span>
                  </div>
                </div>
                <div className="p-3 space-y-2 text-xs">
                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-center">
                    <div className="rounded bg-slate-50 dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] text-slate-500">Queue</p>
                      <p className="font-bold text-slate-900 dark:text-slate-100">{st.queue_length}</p>
                    </div>
                    <div className="rounded bg-slate-50 dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] text-slate-500">Slots</p>
                      <p className="font-bold text-slate-900 dark:text-slate-100">{st.capacity_slots}</p>
                    </div>
                    <div className="rounded bg-slate-50 dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] text-slate-500">SLA Target</p>
                      <p className="font-bold text-slate-900 dark:text-slate-100">{st.target_prep_sec}s</p>
                    </div>
                  </div>

                  {isEdit ? (
                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[11px] text-slate-500">Capacity Slots</span>
                          <input
                            type="number"
                            value={capInput}
                            onChange={(e) => setCapInput(Number(e.target.value))}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-slate-500">Target Sec</span>
                          <input
                            type="number"
                            value={targetSecInput}
                            onChange={(e) => setTargetSecInput(Number(e.target.value))}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button type="button" onClick={() => setEditingId(null)} className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700">
                          Cancel
                        </button>
                        <button type="button" onClick={() => saveStation(st.id)} className="px-2.5 py-1 rounded bg-blue-700 text-white font-semibold">
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(st.id);
                        setCapInput(st.capacity_slots);
                        setTargetSecInput(st.target_prep_sec);
                      }}
                      className="w-full py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                    >
                      Configure Station SLA
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Product x Station Preparation Standards */}
        <SectionCard title="Preparation Time Standards" subtitle="Per-product and per-station SLA benchmarks triggering kitchen delay alerts">
          <form onSubmit={savePrepStandard} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4">
            <select
              value={stdProdId}
              onChange={(e) => setStdProdId(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs sm:col-span-2"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
            <select
              value={stdStationId}
              onChange={(e) => setStdStationId(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
            >
              {overview.stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={stdTargetSec}
                onChange={(e) => setStdTargetSec(Number(e.target.value))}
                className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-mono"
              />
              <button type="submit" className="px-3 py-1.5 rounded bg-blue-700 text-white text-xs font-semibold">
                Set
              </button>
            </div>
          </form>

          <DataTable
            rows={overview.prepStandards}
            rowKey={(r) => r.id}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono text-xs font-semibold">{r.sku}</span> },
              { key: 'station', header: 'Station', render: (r) => <span className="font-mono text-xs">{r.station_code}</span> },
              { key: 'target', header: 'Target SLA', align: 'right', render: (r) => `${r.target_prep_sec}s` },
              { key: 'warn', header: 'Warning', align: 'right', render: (r) => `${r.warning_threshold_sec}s` },
              { key: 'crit', header: 'Critical', align: 'right', render: (r) => `${r.critical_threshold_sec}s` },
            ]}
          />
        </SectionCard>

        {/* Low Stock & Ingredient Outage Switchboard */}
        <SectionCard title="Ingredient Availability & 86 Outages" subtitle="Toggle kitchen outage status to propagate immediately across KDS and POS menus">
          <DataTable
            rows={overview.lowStockIngredients}
            rowKey={(r) => r.id}
            columns={[
              {
                key: 'ing',
                header: 'Ingredient',
                render: (r) => (
                  <div>
                    <p className="text-xs font-semibold">{r.name}</p>
                    <p className="text-[11px] font-mono text-slate-500">{r.code}</p>
                  </div>
                ),
              },
              {
                key: 'stock',
                header: 'Stock / Reorder',
                align: 'right',
                render: (r) => (
                  <span className="font-mono text-xs tabular-nums">
                    {r.current_stock} / {r.reorder_point} {r.unit}
                  </span>
                ),
              },
              {
                key: 'state',
                header: 'Status',
                render: (r) => <StatusIndicator kind={r.kitchen_outage ? 'danger' : 'warning'} label={r.kitchen_outage ? 'OUTAGE (86)' : 'LOW STOCK'} />,
              },
              {
                key: 'act',
                header: 'Action',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => toggleOutage(r.id, r.kitchen_outage)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded ${
                      r.kitchen_outage
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                    }`}
                  >
                    {r.kitchen_outage ? 'Restore' : 'Flag 86 Outage'}
                  </button>
                ),
              },
            ]}
            emptyTitle="All Ingredients Stocked"
            emptyDescription="All ingredients above safety reorder levels with zero active outages."
          />
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// TAB 3: PRODUCTION PLANNING, BATCHES, CONSUMPTION & YIELD
// ============================================================================
export function KdsProductionTab({
  production,
  outlets,
  products,
  onMutated,
}: {
  production: ProductionDashboardResponse;
  outlets: Outlet[];
  products: PosProduct[];
  onMutated: () => Promise<void>;
}) {
  const [outletId, setOutletId] = useState<number>(outlets[0]?.id ?? 1);
  const [productId, setProductId] = useState<number>(products[0]?.id ?? 1);
  const [plannedQty, setPlannedQty] = useState<number>(50);
  const [sourceType, setSourceType] = useState<'DAILY_PLAN' | 'FORECAST_DEMAND' | 'LOW_STOCK_REPLENISHMENT'>('DAILY_PLAN');
  const [notes, setNotes] = useState('Morning pre-marination batch');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'warning'; title: string; message: string } | null>(null);

  // Batch complete modal state
  const [completeModalBatch, setCompleteModalBatch] = useState<ProductionDashboardResponse['batches'][number] | null>(null);
  const [actualQtyInput, setActualQtyInput] = useState<number>(48);
  const [wasteQtyInput, setWasteQtyInput] = useState<number>(2);

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/api/v1/kds/production/orders', {
        method: 'POST',
        body: JSON.stringify({ outlet_id: outletId, product_id: productId, planned_qty: plannedQty, source_type: sourceType, notes }),
      });
      setNotice({ tone: 'success', title: 'Production Order Scheduled', message: `Planned ${plannedQty} units queued for batch execution.` });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Schedule Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const startBatch = async (poId: number) => {
    setNotice(null);
    try {
      const b = await apiFetch<{ batch_code: string }>(`/api/v1/kds/production/orders/${poId}/start-batch`, {
        method: 'POST',
        body: JSON.stringify({ shelf_life_hours: 24 }),
      });
      setNotice({
        tone: 'success',
        title: 'Batch Started & BOM Consumed',
        message: `Batch ${b.batch_code} depleted recipe ingredients and locked pending QC Pass.`,
      });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Start Batch Failed', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const completeBatch = async () => {
    if (!completeModalBatch) return;
    try {
      const res = await apiFetch<{ batch_code: string; yield_pct: number }>(
        `/api/v1/kds/production/batches/${completeModalBatch.id}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({ actual_qty: actualQtyInput, waste_qty: wasteQtyInput }),
        }
      );
      setCompleteModalBatch(null);
      setNotice({
        tone: 'success',
        title: 'Batch Output & Yield Recorded',
        message: `Batch ${res.batch_code} completed (${res.yield_pct}% yield). Submit QC Inspection to unlock release.`,
      });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Completion Error', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const testReleaseGuard = async (batchId: number) => {
    setNotice(null);
    try {
      const res = await apiFetch<{ batch: { batch_code: string } }>(`/api/v1/kds/production/batches/${batchId}/release`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setNotice({
        tone: 'success',
        title: 'QC Verified — Release Authorized',
        message: `Batch ${res.batch.batch_code} passed QC and is approved for POS sale.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        title: 'QC Release Lock Triggered',
        message: err instanceof Error ? err.message : 'Release blocked',
      });
    }
  };

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Production Orders" value={String(production.summary.totalOrders)} subtext={`${production.summary.completedOrders} completed`} />
        <StatCard label="Planned vs Output" value={`${production.summary.totalActual} / ${production.summary.totalPlanned}`} subtext="Portions / batch units" tone="primary" />
        <StatCard label="Average Batch Yield" value={`${production.summary.avgYieldPct}%`} subtext={`${production.summary.totalWaste} total waste units`} tone="success" />
        <StatCard
          label="QC Blocked Batches"
          value={String(production.summary.blockedBatches)}
          subtext={`${production.summary.rejectedBatches} permanently rejected`}
          tone={production.summary.rejectedBatches > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Create Daily Production Order */}
      <SectionCard title="Schedule Production Order" subtitle="Connects planned dish batches directly to recipe BOM version & stock consumption">
        <form onSubmit={createPlan} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Outlet</label>
            <select
              value={outletId}
              onChange={(e) => setOutletId(Number(e.target.value))}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Menu / Prep Item</label>
            <select
              value={productId}
              onChange={(e) => setProductId(Number(e.target.value))}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Planned Qty</label>
            <input
              type="number"
              min={1}
              value={plannedQty}
              onChange={(e) => setPlannedQty(Number(e.target.value))}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Demand Source</label>
            <select
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as typeof sourceType)}
              className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
            >
              <option value="DAILY_PLAN">Daily Plan</option>
              <option value="FORECAST_DEMAND">Forecast Surge</option>
              <option value="LOW_STOCK_REPLENISHMENT">Low Stock Replenish</option>
            </select>
          </div>
          <button type="submit" className="py-2 px-4 rounded bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 whitespace-nowrap">
            Create Plan
          </button>
        </form>
      </SectionCard>

      {/* Production Batches & Release Guard */}
      <SectionCard title="Batch Production & QC Release Lock" subtitle="Every batch tracks expiration, yield, and blocks unauthorized release unless QC PASS">
        <DataTable
          rows={production.batches}
          rowKey={(r) => r.id}
          columns={[
            { key: 'code', header: 'Batch Code', render: (r) => <span className="font-mono text-xs font-bold">{r.batch_code}</span> },
            {
              key: 'prod',
              header: 'Product · Recipe',
              render: (r) => (
                <div>
                  <p className="text-xs font-semibold">{r.product_name}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {r.prod_order_number} · {r.recipe_version}
                  </p>
                </div>
              ),
            },
            {
              key: 'qty',
              header: 'Actual / Planned',
              align: 'right',
              render: (r) => (
                <span className="font-mono text-xs tabular-nums">
                  {r.actual_qty} / {r.planned_qty} ({r.yield_pct}%)
                </span>
              ),
            },
            {
              key: 'qc',
              header: 'QC Status',
              render: (r) => (
                <StatusIndicator
                  kind={r.qc_status === 'PASS' ? 'success' : r.qc_status === 'REJECT' ? 'danger' : 'warning'}
                  label={`${r.qc_status}${r.release_blocked ? ' · LOCKED' : ' · RELEASED'}`}
                />
              ),
            },
            { key: 'exp', header: 'Expires', render: (r) => <span className="font-mono text-[11px]">{r.expires_at.slice(0, 16)}</span> },
            {
              key: 'act',
              header: 'Actions',
              render: (r) => (
                <div className="flex items-center gap-1.5">
                  {r.actual_qty === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompleteModalBatch(r);
                        setActualQtyInput(Math.round(r.planned_qty * 0.96));
                        setWasteQtyInput(Math.max(0, r.planned_qty - Math.round(r.planned_qty * 0.96)));
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Record Output
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => testReleaseGuard(r.id)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Verify Release
                  </button>
                </div>
              ),
            },
          ]}
        />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Daily Production Orders" subtitle="Start production orders to atomically consume BOM stock and generate traceable batches">
          <DataTable
            rows={production.orders}
            rowKey={(r) => r.id}
            columns={[
              { key: 'num', header: 'Order #', render: (r) => <span className="font-mono text-xs font-semibold">{r.prod_order_number}</span> },
              { key: 'prod', header: 'Product', render: (r) => <span className="text-xs">{r.product_name}</span> },
              { key: 'qty', header: 'Planned', align: 'right', render: (r) => <span className="font-mono text-xs">{r.planned_qty}</span> },
              {
                key: 'st',
                header: 'Status',
                render: (r) => <StatusIndicator kind={r.status === 'COMPLETED' ? 'success' : 'warning'} label={r.status} />,
              },
              {
                key: 'run',
                header: 'Batch',
                render: (r) =>
                  r.status === 'PLANNED' ? (
                    <button
                      type="button"
                      onClick={() => startBatch(r.id)}
                      className="px-2.5 py-1 rounded bg-blue-700 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Start & Consume
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  ),
              },
            ]}
          />
        </SectionCard>

        <SectionCard title="Ingredient Consumption & Recipe Versions" subtitle="Traceable BOM deductions linked to stock ledger movements">
          <DataTable
            rows={production.consumption}
            rowKey={(r) => r.id}
            columns={[
              { key: 'po', header: 'Batch / Order', render: (r) => <span className="font-mono text-xs">{r.batch_code || r.prod_order_number}</span> },
              { key: 'ing', header: 'Ingredient', render: (r) => <span className="text-xs">{r.ingredient_name}</span> },
              { key: 'qty', header: 'Consumed', align: 'right', render: (r) => `${r.actual_qty} ${r.unit}` },
              { key: 'cost', header: 'Cost', align: 'right', render: (r) => formatIDR(r.total_cost_idr) },
              {
                key: 'mov',
                header: 'Stock Link',
                align: 'right',
                render: (r) => <span className="font-mono text-xs">{r.stock_movement_id ? `MOV-${r.stock_movement_id}` : 'SEED'}</span>,
              },
            ]}
          />
        </SectionCard>
      </div>

      {/* Record Batch Output Modal */}
      {completeModalBatch && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <h4 className="text-base font-semibold">Complete Production Batch {completeModalBatch.batch_code}</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Good Output Qty</label>
                <input
                  type="number"
                  min={0}
                  value={actualQtyInput}
                  onChange={(e) => setActualQtyInput(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Trim / Waste Qty</label>
                <input
                  type="number"
                  min={0}
                  value={wasteQtyInput}
                  onChange={(e) => setWasteQtyInput(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCompleteModalBatch(null)} className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700">
                Cancel
              </button>
              <button type="button" onClick={completeBatch} className="px-4 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white">
                Save Output & Yield
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// TAB 4: FOOD QUALITY CONTROL CENTER & TEMPERATURE LOGS
// ============================================================================
export function KdsQcCenterTab({
  qc,
  production,
  outlets,
  overview,
  onMutated,
}: {
  qc: QcDashboardResponse;
  production: ProductionDashboardResponse;
  outlets: Outlet[];
  overview: KdsOverviewResponse;
  onMutated: () => Promise<void>;
}) {
  const [outletId] = useState<number>(outlets[0]?.id ?? 1);
  const [templateId, setTemplateId] = useState<number>(qc.templates[0]?.id ?? 1);
  const [batchId, setBatchId] = useState<number | ''>(production.batches[0]?.id ?? '');
  const [measuredTemp, setMeasuredTemp] = useState<number>(72.5);
  const [holdingMin, setHoldingMin] = useState<number>(10);
  const [result, setResult] = useState<'PASS' | 'HOLD' | 'REJECT'>('PASS');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [checks, setChecks] = useState<Record<string, boolean>>({
    'QC-1': true,
    'QC-2': true,
    'QC-3': true,
    'QC-4': true,
    'QC-5': true,
    'QC-6': true,
    'QC-7': true,
    'QC-8': true,
  });
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'warning'; title: string; message: string } | null>(null);

  // Temp log form
  const [tempStationId, setTempStationId] = useState<number>(overview.stations[0]?.id ?? 1);
  const [tempItem, setTempItem] = useState('Grill Line Chicken Hold Pan');
  const [tempVal, setTempVal] = useState<number>(71.0);
  const [tempAction, setTempAction] = useState('');

  const activeTemplate = useMemo(() => qc.templates.find((t) => t.id === templateId) || qc.templates[0], [qc.templates, templateId]);

  const submitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/api/v1/kds/qc/inspections', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: outletId,
          template_id: templateId,
          batch_id: batchId || null,
          measured_temp_c: measuredTemp,
          holding_minutes: holdingMin,
          result,
          corrective_action: correctiveAction,
          checklist_results: (activeTemplate?.items || []).map((it) => ({
            code: it.code,
            passed: checks[it.code] ?? true,
          })),
        }),
      });
      setNotice({
        tone: result === 'REJECT' ? 'warning' : 'success',
        title: `QC Recorded: ${result}`,
        message:
          result === 'REJECT'
            ? 'Batch permanently locked from release or POS sale.'
            : result === 'PASS'
              ? 'Batch unlocked for active kitchen service & POS.'
              : 'Batch placed on HOLD pending corrective verification.',
      });
      setCorrectiveAction('');
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'QC Submission Failed', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  const submitTempLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/api/v1/kds/qc/temperature-logs', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: outletId,
          station_id: tempStationId,
          item_name: tempItem,
          target_min_c: 65,
          target_max_c: 85,
          recorded_temp_c: tempVal,
          holding_minutes: 15,
          max_hold_minutes: 45,
          corrective_action: tempAction,
        }),
      });
      setNotice({ tone: 'success', title: 'Temperature Logged', message: `Probe reading ${tempVal}°C saved to HACCP food safety audit.` });
      setTempAction('');
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Temperature Log Failed', message: err instanceof Error ? err.message : 'Failed' });
    }
  };

  return (
    <div className="space-y-4">
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="QC Inspections" value={String(qc.summary.totalInspections)} subtext={`Pass rate ${qc.summary.passRatePct}%`} />
        <StatCard label="Passed Batches" value={String(qc.summary.passedCount)} subtext="Authorized for service" tone="success" />
        <StatCard label="Held / Quarantined" value={`${qc.summary.holdCount} / ${qc.summary.rejectCount}`} subtext="Blocked from sale" tone="warning" />
        <StatCard
          label="Temp Excursions"
          value={String(qc.summary.outOfRangeTemps)}
          subtext="Readings outside HACCP safe band"
          tone={qc.summary.outOfRangeTemps > 0 ? 'danger' : 'default'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="8-Point Food QC Inspection" subtitle="Controls batch PASS release authorization and REJECT quarantine lock">
          <form onSubmit={submitInspection} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Checklist Template</label>
                <select
                  value={templateId}
                  onChange={(e) => setTemplateId(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  {qc.templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Production Batch</label>
                <select
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <option value="">General Line Check</option>
                  {production.batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_code} · {b.product_name} ({b.qc_status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded p-2.5">
              {(activeTemplate?.items || []).map((item) => (
                <label key={item.code} className="flex items-start gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checks[item.code] ?? true}
                    onChange={(e) => setChecks((prev) => ({ ...prev, [item.code]: e.target.checked }))}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="text-slate-800 dark:text-slate-200">{item.label}</strong>
                    <span className="block text-[10px] text-slate-500">{item.requirement}</span>
                  </span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Core Temp (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  value={measuredTemp}
                  onChange={(e) => setMeasuredTemp(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Hold Time (min)</label>
                <input
                  type="number"
                  min={0}
                  value={holdingMin}
                  onChange={(e) => setHoldingMin(Number(e.target.value))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">QC Verdict</label>
                <select
                  value={result}
                  onChange={(e) => setResult(e.target.value as 'PASS' | 'HOLD' | 'REJECT')}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="PASS">PASS (Release)</option>
                  <option value="HOLD">HOLD (Quarantine)</option>
                  <option value="REJECT">REJECT (Block & Discard)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Corrective Action {result !== 'PASS' ? '(Required)' : '(Optional)'}
              </label>
              <input
                type="text"
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                placeholder="Describe action taken or temperature adjustment..."
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </div>

            <button type="submit" className="w-full py-2 rounded bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800">
              Submit QC Inspection Record
            </button>
          </form>
        </SectionCard>

        <SectionCard title="Food Temperature & Holding Log" subtitle="HACCP probe log (Hot hold 65–85°C, Cold chiller 2–6°C)">
          <form onSubmit={submitTempLog} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
            <select
              value={tempStationId}
              onChange={(e) => setTempStationId(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            >
              {overview.stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={tempItem}
              onChange={(e) => setTempItem(e.target.value)}
              placeholder="Pan / cabinet item"
              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                step="0.1"
                value={tempVal}
                onChange={(e) => setTempVal(Number(e.target.value))}
                className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-mono"
              />
              <button type="submit" className="flex-1 px-3 py-1.5 rounded bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold">
                Log °C
              </button>
            </div>
            {tempVal < 65 || tempVal > 85 ? (
              <input
                type="text"
                value={tempAction}
                onChange={(e) => setTempAction(e.target.value)}
                placeholder="Out-of-range corrective action required..."
                className="sm:col-span-3 rounded border border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/30 px-2.5 py-1.5 text-xs"
              />
            ) : null}
          </form>

          <DataTable
            rows={qc.tempLogs}
            rowKey={(r) => r.id}
            columns={[
              { key: 'item', header: 'Item / Equipment', render: (r) => <span className="text-xs font-medium">{r.item_name}</span> },
              {
                key: 'temp',
                header: 'Measured',
                align: 'right',
                render: (r) => <span className="font-mono text-xs font-bold tabular-nums">{r.recorded_temp_c}°C</span>,
              },
              {
                key: 'band',
                header: 'Safe Range',
                align: 'right',
                render: (r) => (
                  <span className="font-mono text-[11px] text-slate-500">
                    {r.target_min_c}–{r.target_max_c}°C
                  </span>
                ),
              },
              {
                key: 'ok',
                header: 'Compliance',
                render: (r) => <StatusIndicator kind={r.in_range ? 'success' : 'danger'} label={r.in_range ? 'IN RANGE' : 'EXCURSION'} />,
              },
            ]}
          />
        </SectionCard>
      </div>

      <SectionCard title="Immutable QC Inspection Audit Ledger">
        <DataTable
          rows={qc.inspections}
          rowKey={(r) => r.id}
          columns={[
            { key: 'num', header: 'Inspection #', render: (r) => <span className="font-mono text-xs font-semibold">{r.inspection_number}</span> },
            { key: 'batch', header: 'Batch / Product', render: (r) => <span className="text-xs">{r.batch_code ? `${r.batch_code} (${r.product_name})` : 'Line Check'}</span> },
            { key: 'temp', header: 'Temp / Hold', align: 'right', render: (r) => <span className="font-mono text-xs">{r.measured_temp_c}°C · {r.holding_minutes}m</span> },
            {
              key: 'res',
              header: 'Result',
              render: (r) => <StatusIndicator kind={r.result === 'PASS' ? 'success' : r.result === 'REJECT' ? 'danger' : 'warning'} label={r.result} />,
            },
            { key: 'act', header: 'Corrective Action', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.corrective_action || '—'}</span> },
            { key: 'who', header: 'Inspector', render: (r) => <span className="text-xs">{r.inspector_name}</span> },
          ]}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// TAB 5: KITCHEN CAPACITY INTELLIGENCE, HEALTH MONITOR & 10 ACCEPTANCE TESTS
// ============================================================================
export function KdsAnalyticsHealthTab({
  overview,
  darkMode,
  onMutated,
}: {
  overview: KdsOverviewResponse;
  darkMode?: boolean;
  onMutated: () => Promise<void>;
}) {
  const [health, setHealth] = useState<PosHealthResponse | null>(null);
  const [tests, setTests] = useState<PosAcceptanceResponse | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  const loadHealth = async () => {
    const h = await apiFetch<PosHealthResponse>('/api/v1/kds/health');
    setHealth(h);
  };

  const runSuite = async () => {
    setRunningTests(true);
    try {
      const r = await apiFetch<PosAcceptanceResponse>('/api/v1/kds/run-acceptance-tests', { method: 'POST', body: JSON.stringify({}) });
      setTests(r);
      await loadHealth();
      await onMutated();
    } finally {
      setRunningTests(false);
    }
  };

  React.useEffect(() => {
    loadHealth().catch(() => {});
  }, []);

  const stationChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Utilization (%)', 'Target Prep (min)', 'Actual Avg Prep (min)'], bottom: 0 },
      grid: { top: 24, right: 20, bottom: 38, left: 42 },
      xAxis: {
        type: 'category' as const,
        data: overview.stations.slice(0, 5).map((s) => s.name.replace(' Station', '')),
      },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Utilization (%)',
          type: 'bar' as const,
          data: overview.stations.slice(0, 5).map((s) => s.utilization_pct),
          itemStyle: { color: '#1d4ed8' },
        },
        {
          name: 'Target Prep (min)',
          type: 'line' as const,
          data: overview.stations.slice(0, 5).map((s) => Number((s.target_prep_sec / 60).toFixed(1))),
          itemStyle: { color: '#64748b' },
        },
        {
          name: 'Actual Avg Prep (min)',
          type: 'line' as const,
          data: overview.stations.slice(0, 5).map((s) => Number((s.avg_processing_sec / 60).toFixed(1))),
          itemStyle: { color: '#d97706' },
        },
      ],
    }),
    [overview.stations]
  );

  const auditMatrix = [
    { area: 'POS Order Multi-Channel Cart & Variants', status: '[EXISTING]', notes: 'Extended POS create/void/refund to push real-time KDS tickets' },
    { area: 'Multi-Station KDS & WebSocket Sync', status: '[MISSING -> BUILT]', notes: 'Built /ws/kds hub + 5-station routing + parallel ready barrier' },
    { area: 'Cooking Time & Capacity Intelligence', status: '[MISSING -> BUILT]', notes: 'Added preparation_time_standards, median/avg prep & bottleneck engine' },
    { area: 'Production Orders, Batches & Yield', status: '[PARTIAL -> BUILT]', notes: 'Connected central kitchen to batch consumption, waste & expiry ledgers' },
    { area: 'Food QC Checklists & Temp Logs', status: '[MISSING -> BUILT]', notes: 'Added 8-point QC templates, HACCP temp logs & REJECT release guard' },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Station Utilization & Prep Time vs SLA" subtitle="Capacity bottleneck and processing speed across all 5 kitchen stations">
          <EChartBox option={stationChartOption} height={260} darkMode={darkMode} ariaLabel="Kitchen station utilization chart" />
        </SectionCard>

        <SectionCard title="Capacity Intelligence & Recommendations" subtitle="Historical data-driven kitchen batching and congestion adjustments">
          <div className="space-y-2.5">
            {overview.recommendations.map((rec, i) => (
              <div key={i} className="rounded-md border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{rec.area}</span>
                  <StatusIndicator
                    kind={rec.severity === 'CRITICAL' ? 'danger' : rec.severity === 'WARNING' ? 'warning' : 'success'}
                    label={rec.impact}
                  />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{rec.recommendation}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* Module Health Monitor + 10-Case Automated Acceptance Suite */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="RasaOps Module Health Monitor · Kitchen & Production"
          subtitle={health ? `Overall: ${health.overallStatus} · Checked ${new Date(health.checkedAt).toLocaleTimeString()}` : 'Checking invariants...'}
          headerRight={
            <button
              type="button"
              onClick={loadHealth}
              className="px-3 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Re-Check
            </button>
          }
        >
          <div className="space-y-2">
            {(health?.checks || []).map((chk) => (
              <div key={chk.id} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {chk.id} · {chk.name}
                  </p>
                  <p className="text-[11px] text-slate-500">{chk.detail}</p>
                </div>
                <StatusIndicator kind={chk.status === 'PASS' ? 'success' : chk.status === 'WARN' ? 'warning' : 'danger'} label={chk.status} />
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="10-Case Automated KDS & Production Acceptance Suite"
          subtitle="Tests WS sync, multi-station parallel prep barrier, delays, cancellations, 86 outages, BOM consumption & QC reject blocks"
          headerRight={
            <button
              type="button"
              disabled={runningTests}
              onClick={runSuite}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" /> {runningTests ? 'Running...' : 'Run All 10 Tests'}
            </button>
          }
        >
          {tests ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>
                  Result: {tests.passed} / {tests.total} Passed
                </span>
                <StatusIndicator kind={tests.passed === tests.total ? 'success' : 'danger'} label={tests.passed === tests.total ? 'ALL PASS' : 'FAILED'} />
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {tests.results.map((r) => (
                  <div key={r.testId} className="rounded border border-slate-200 dark:border-slate-800 p-2 text-xs flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {r.testId} · {r.name}
                      </p>
                      <p className="text-[11px] text-slate-500">{r.details}</p>
                    </div>
                    <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={`${r.status} (${r.durationMs}ms)`} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">Click "Run All 10 Tests" to verify all Section L & M invariants cleanly inside a transaction savepoint.</p>
          )}
        </SectionCard>
      </div>

      {/* Repository Audit Feature-Gap Matrix & API/User Guide */}
      <SectionCard title="Repository Feature-Gap Matrix & API Endpoint Reference" subtitle="Integrated with RasaOps POS, recipe BOM, stock ledger, and BI reconciliations (REC-09 & REC-10)">
        <DataTable
          rows={auditMatrix}
          rowKey={(r) => r.area}
          columns={[
            { key: 'area', header: 'Capability', render: (r) => <span className="text-xs font-semibold">{r.area}</span> },
            { key: 'status', header: 'Audit Classification', render: (r) => <span className="font-mono text-xs">{r.status}</span> },
            { key: 'notes', header: 'Integration Implementation', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.notes}</span> },
          ]}
        />
      </SectionCard>
    </div>
  );
}
