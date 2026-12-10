import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { resolvePosProductImage } from '../../lib/posImages';
import { resolveKdsStationImage } from '../../lib/kdsImages';
import { FeedbackBanner, StatusIndicator } from '../../components/ui';
import type {
  KdsOverviewResponse,
  KitchenOrderTicket,
  ProductionDashboardResponse,
  QcDashboardResponse,
} from '../../types/platform';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ShieldAlert,
  UtensilsCrossed,
  X,
} from 'lucide-react';

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const COLUMNS: Array<{
  key: 'NEW' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'COMPLETED';
  label: string;
  headerBg: string;
}> = [
  { key: 'NEW', label: 'NEW', headerBg: 'bg-emerald-700 text-white' },
  { key: 'ACCEPTED', label: 'ACCEPTED', headerBg: 'bg-blue-700 text-white' },
  { key: 'PREPARING', label: 'PREPARING', headerBg: 'bg-amber-600 text-white' },
  { key: 'READY', label: 'READY', headerBg: 'bg-teal-700 text-white' },
  { key: 'COMPLETED', label: 'COMPLETED', headerBg: 'bg-slate-700 text-white' },
];

export function KitchenCommandBoardTab({
  overview,
  production,
  qc,
  stationFilter,
  setStationFilter,
  wsConnected,
  onNavigateTab,
  onMutated,
  onQueueOfflineAction,
}: {
  overview: KdsOverviewResponse;
  production: ProductionDashboardResponse | null;
  qc: QcDashboardResponse | null;
  stationFilter: string;
  setStationFilter: (s: string) => void;
  wsConnected: boolean;
  onNavigateTab: (tab: 'board' | 'stations' | 'production' | 'qc' | 'analytics') => void;
  onMutated: () => Promise<void>;
  onQueueOfflineAction: (actionPayload: { kind: 'TICKET_ACTION' | 'ITEM_STATUS'; url: string; body: Record<string, unknown>; label: string }) => void;
}) {
  const [tickNow, setTickNow] = useState(0);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(() => {
    const prep = overview.tickets.find((t) => t.kds_status === 'PREPARING') || overview.tickets[0];
    return prep?.id ?? null;
  });
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [fullScreen, setFullScreen] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'warning'; title: string; message: string } | null>(null);

  // Delay flag modal
  const [delayModalTicket, setDelayModalTicket] = useState<KitchenOrderTicket | null>(null);
  const [delayReason, setDelayReason] = useState('High lunch peak volume on Grill line');

  // Outage quick report modal
  const [outageModalOpen, setOutageModalOpen] = useState(false);
  const [outageIngredientId, setOutageIngredientId] = useState<number | ''>('');
  const [outageReason, setOutageReason] = useState('Ingredient depleted at prep station');

  useEffect(() => {
    const id = window.setInterval(() => setTickNow((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const selectedTicket = useMemo(() => {
    if (!selectedTicketId) return null;
    return overview.tickets.find((t) => t.id === selectedTicketId) ?? overview.tickets[0] ?? null;
  }, [overview.tickets, selectedTicketId]);

  const liveElapsedFor = (t: KitchenOrderTicket) => {
    if (['READY', 'COMPLETED', 'CANCELLED', 'PAUSED'].includes(t.kds_status)) return t.elapsed_sec;
    return t.elapsed_sec + tickNow;
  };

  const runTicketAction = async (
    ticketId: number,
    action: 'ACCEPT' | 'START_PREP' | 'PAUSE' | 'RESUME' | 'MARK_READY' | 'COMPLETE' | 'CANCEL',
    note?: string
  ) => {
    const key = `t-${ticketId}-${action}`;
    setBusyKey(key);
    setNotice(null);
    const url = `/api/v1/kds/tickets/${ticketId}/action`;
    const body = { action, note };
    try {
      await apiFetch(url, { method: 'POST', body: JSON.stringify(body) });
      setTickNow(0);
      await onMutated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ticket action failed';
      if (!navigator.onLine || msg.toLowerCase().includes('network') || msg.toLowerCase().includes('fetch')) {
        onQueueOfflineAction({ kind: 'TICKET_ACTION', url, body, label: `Ticket #${ticketId} -> ${action}` });
        setNotice({ tone: 'warning', title: 'Queued Offline', message: `Network unreachable. Action ${action} queued for auto-sync.` });
      } else {
        setNotice({ tone: 'error', title: 'Kitchen Action Blocked', message: msg });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const runItemAction = async (itemId: number, toStatus: 'PREPARING' | 'READY' | 'UNAVAILABLE', note?: string) => {
    const key = `i-${itemId}-${toStatus}`;
    setBusyKey(key);
    setNotice(null);
    const url = `/api/v1/kds/ticket-items/${itemId}/status`;
    const body = { to_status: toStatus, note };
    try {
      const res = await apiFetch<{ autoTicketPromotedToReady?: boolean }>(url, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (res.autoTicketPromotedToReady) {
        setNotice({ tone: 'success', title: 'All Stations Complete', message: 'Final item marked ready — order promoted to READY column.' });
      }
      await onMutated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Item status update failed';
      if (!navigator.onLine || msg.toLowerCase().includes('network') || msg.toLowerCase().includes('fetch')) {
        onQueueOfflineAction({ kind: 'ITEM_STATUS', url, body, label: `Item #${itemId} -> ${toStatus}` });
        setNotice({ tone: 'warning', title: 'Queued Offline', message: `Queued item update (${toStatus}) for reconnect sync.` });
      } else {
        setNotice({ tone: 'error', title: 'Item Update Failed', message: msg });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const submitDelayFlag = async () => {
    if (!delayModalTicket) return;
    setBusyKey(`delay-${delayModalTicket.id}`);
    try {
      await apiFetch(`/api/v1/kds/tickets/${delayModalTicket.id}/delay`, {
        method: 'POST',
        body: JSON.stringify({ reason: delayReason }),
      });
      setDelayModalTicket(null);
      setNotice({ tone: 'warning', title: 'Delay Escalated', message: `Ticket #${delayModalTicket.ticket_number} escalated to RUSH.` });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Error', message: err instanceof Error ? err.message : 'Unable to flag delay' });
    } finally {
      setBusyKey(null);
    }
  };

  const submitQuickOutage = async () => {
    if (!outageIngredientId) return;
    setBusyKey('quick-outage');
    try {
      const res = await apiFetch<{ ingredient_name: string; affectedProducts: Array<{ sku: string }> }>('/api/v1/kds/outages', {
        method: 'POST',
        body: JSON.stringify({ ingredient_id: Number(outageIngredientId), outage: true, reason: outageReason }),
      });
      setOutageModalOpen(false);
      setNotice({
        tone: 'warning',
        title: 'Ingredient Outage Broadcast',
        message: `${res.ingredient_name} marked unavailable across KDS & POS (${res.affectedProducts.length} SKU affected).`,
      });
      await onMutated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Outage Update Failed', message: err instanceof Error ? err.message : 'Failed' });
    } finally {
      setBusyKey(null);
    }
  };

  const uniqueStations = useMemo(() => {
    const map = new Map<string, (typeof overview.stations)[number]>();
    for (const s of overview.stations) {
      if (!map.has(s.code)) map.set(s.code, s);
    }
    return Array.from(map.values());
  }, [overview.stations]);

  const topBatch = production?.batches?.[0] ?? null;

  return (
    <div className={fullScreen ? 'fixed inset-0 z-50 overflow-y-auto bg-slate-950 text-slate-100 p-4 space-y-4' : 'space-y-4'}>
      {notice && <FeedbackBanner tone={notice.tone} title={notice.title} message={notice.message} onDismiss={() => setNotice(null)} />}

      {/* Top 5-KPI Operational Strip (Matches Command Center Mockup) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Orders</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">{overview.kpis.totalTickets}</p>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{overview.kpis.ordersPerHour} orders/hr pace</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-700 dark:text-blue-400">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg Prep Time</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {(overview.kpis.avgPrepSec / 60).toFixed(1)} min
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">Median {(overview.kpis.medianPrepSec / 60).toFixed(1)}m · Wait {overview.kpis.avgWaitSec}s</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">On-Time Rate</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">{overview.kpis.onTimeRatePct}%</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">Delayed rate {overview.kpis.delayedRatePct}%</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Station Utilization</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">{overview.kpis.stationUtilizationPct}%</p>
            <p className="text-xs text-blue-700 dark:text-blue-400 truncate max-w-[140px]">
              Peak: {overview.bottleneckStation?.code || 'BALANCED'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-700 dark:text-indigo-400">
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 flex items-center justify-between col-span-2 sm:col-span-1">
          <div>
            <p className="text-xs font-medium text-rose-700 dark:text-rose-300">Active Alerts</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
              {overview.kpis.delayedCount + overview.kpis.lowStockCount}
            </p>
            <p className="text-xs text-rose-700/90 dark:text-rose-300/90 font-mono tabular-nums">
              {overview.kpis.delayedCount} Delayed · {overview.kpis.lowStockCount} Low Stock
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-rose-100 dark:bg-rose-900/60 flex items-center justify-center text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Station Filter Toolbar + Touch Screen & Live WS Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStationFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              stationFilter === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-blue-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            All Stations
          </button>
          {uniqueStations.map((st) => (
            <button
              key={st.code}
              type="button"
              onClick={() => setStationFilter(st.code)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                stationFilter === st.code
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {st.name.replace(' Station', '')} ({st.queue_length})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-mono text-slate-600 dark:text-slate-300 px-2">
            <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            {wsConnected ? 'WS Live Sync' : 'Reconnecting'}
          </span>
          <button
            type="button"
            onClick={() => setOutageModalOpen(true)}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap shrink-0"
          >
            Report Unavailable Ingredient
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {drawerOpen ? 'Hide Detail Drawer' : 'Show Detail Drawer'}
          </button>
          <button
            type="button"
            onClick={() => setFullScreen((f) => !f)}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {fullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {fullScreen ? 'Exit Full Screen' : 'Full Screen KDS'}
          </button>
        </div>
      </div>

      {/* Main Kitchen Kanban Board + Docked Order Detail Drawer */}
      <div className={`grid gap-4 ${drawerOpen && selectedTicket ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'}`}>
        {/* 5-Column Kitchen Kanban */}
        <div className={`${drawerOpen && selectedTicket ? 'xl:col-span-9' : ''} grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3`}>
          {COLUMNS.map((col) => {
            const colTickets = overview.tickets.filter((t) =>
              col.key === 'PREPARING' ? t.kds_status === 'PREPARING' || t.kds_status === 'PAUSED' : t.kds_status === col.key
            );
            return (
              <div
                key={col.key}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-col min-h-[420px]"
              >
                <div className={`px-3 py-2.5 rounded-t-lg flex items-center justify-between ${col.headerBg}`}>
                  <span className="text-xs font-bold tracking-wide">{col.label}</span>
                  <span className="text-xs font-mono tabular-nums font-bold">{colTickets.length}</span>
                </div>

                <div className="p-2.5 space-y-2.5 flex-1 overflow-y-auto max-h-[540px]">
                  {colTickets.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">No orders in {col.label}</div>
                  ) : (
                    colTickets.map((t) => {
                      const elSec = liveElapsedFor(t);
                      const isOver = elSec > (t.target_prep_sec || 300) || t.is_delayed === 1;
                      const isWarn = !isOver && elSec > (t.target_prep_sec || 300) * 0.75;
                      const timerColor = isOver
                        ? 'text-rose-600 dark:text-rose-400'
                        : isWarn
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400';
                      const firstItem = t.items[0];
                      const thumbUrl = firstItem ? resolvePosProductImage(firstItem.image_key, firstItem.sku) : null;
                      const isSelected = selectedTicket?.id === t.id;

                      return (
                        <div
                          key={t.id}
                          onClick={() => {
                            setSelectedTicketId(t.id);
                            setDrawerOpen(true);
                          }}
                          className={`rounded-md border p-3 cursor-pointer transition-colors bg-white dark:bg-slate-950 ${
                            isSelected
                              ? 'border-blue-600 ring-2 ring-blue-600/20'
                              : isOver && !['READY', 'COMPLETED'].includes(t.kds_status)
                                ? 'border-rose-400 dark:border-rose-700'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                #{t.ticket_number.replace('KDS-', '')}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {t.channel_code.replace('_', ' ')} {t.table_or_queue_no ? `· ${t.table_or_queue_no}` : ''}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className={`text-xs font-mono tabular-nums font-bold ${timerColor}`}>
                                {fmtClock(elSec)}
                              </p>
                              <p className="text-[10px] font-mono tabular-nums text-slate-400">
                                / {fmtClock(t.target_prep_sec)}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2 flex items-center gap-2">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={firstItem?.product_name || 'Dish'}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-800"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                <ChefHat className="w-4 h-4 text-slate-500" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1 text-xs">
                              {t.items.slice(0, 2).map((it) => (
                                <div key={it.id} className="flex items-center justify-between gap-1 truncate">
                                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                    {it.qty}x {it.product_name}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                    {it.item_status === 'READY' ? '✓' : it.item_status === 'UNAVAILABLE' ? '86!' : it.station_code.slice(0, 4)}
                                  </span>
                                </div>
                              ))}
                              {t.items.length > 2 && (
                                <p className="text-[10px] text-slate-400">+{t.items.length - 2} more item(s)</p>
                              )}
                            </div>
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums">
                              {t.ready_items_count}/{t.total_items_count} Ready {t.kds_status === 'PAUSED' ? '· PAUSED' : ''}
                            </span>
                            {(t.is_delayed === 1 || t.priority !== 'NORMAL') && (
                              <span className="font-bold text-rose-600 dark:text-rose-400">
                                {t.is_delayed === 1 ? 'DELAYED' : t.priority}
                              </span>
                            )}
                          </div>

                          {/* Touch Action Button */}
                          <div className="mt-2.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {t.kds_status === 'NEW' && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => runTicketAction(t.id, 'ACCEPT')}
                                className="flex-1 py-1.5 px-2 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 min-h-[36px]"
                              >
                                Accept
                              </button>
                            )}
                            {t.kds_status === 'ACCEPTED' && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => runTicketAction(t.id, 'START_PREP')}
                                className="flex-1 py-1.5 px-2 text-xs font-semibold rounded bg-amber-600 text-white hover:bg-amber-700 min-h-[36px]"
                              >
                                Start Prep
                              </button>
                            )}
                            {t.kds_status === 'PREPARING' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => runTicketAction(t.id, 'MARK_READY')}
                                  className="flex-1 py-1.5 px-2 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 min-h-[36px]"
                                >
                                  Mark Ready
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => runTicketAction(t.id, 'PAUSE')}
                                  title="Pause preparation"
                                  className="p-2 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
                                >
                                  <Pause className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {t.kds_status === 'PAUSED' && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => runTicketAction(t.id, 'RESUME')}
                                className="flex-1 py-1.5 px-2 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 flex items-center justify-center gap-1 min-h-[36px]"
                              >
                                <Play className="w-3.5 h-3.5" /> Resume
                              </button>
                            )}
                            {t.kds_status === 'READY' && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => runTicketAction(t.id, 'COMPLETE')}
                                className="flex-1 py-1.5 px-2 text-xs font-semibold rounded bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 min-h-[36px]"
                              >
                                Complete Order
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Docked Order Detail Drawer */}
        {drawerOpen && selectedTicket && (
          <div className="xl:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Order Detail</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <h3 className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      #{selectedTicket.ticket_number.replace('KDS-', '')}
                    </h3>
                    <StatusIndicator
                      kind={
                        selectedTicket.kds_status === 'COMPLETED' || selectedTicket.kds_status === 'READY'
                          ? 'success'
                          : selectedTicket.is_delayed === 1 || selectedTicket.kds_status === 'CANCELLED'
                            ? 'danger'
                            : 'warning'
                      }
                      label={selectedTicket.kds_status}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {selectedTicket.channel_code.replace('_', ' ')} · {selectedTicket.table_or_queue_no || 'Counter'} · {selectedTicket.order_number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                  aria-label="Close detail drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Station-routed Line Items with Individual Item Ready / Unavailable Controls */}
              <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
                {selectedTicket.items.map((it) => {
                  const img = resolvePosProductImage(it.image_key, it.sku);
                  return (
                    <div key={it.id} className="rounded-md border border-slate-200 dark:border-slate-800 p-2.5 space-y-2">
                      <div className="flex items-start gap-2.5">
                        {img ? (
                          <img
                            src={img}
                            alt={it.product_name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-800"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            <UtensilsCrossed className="w-4 h-4 text-slate-500" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {it.product_name} ×{it.qty}
                            </p>
                            <StatusIndicator
                              kind={
                                it.item_status === 'READY'
                                  ? 'success'
                                  : it.item_status === 'UNAVAILABLE' || it.item_status === 'CANCELLED'
                                    ? 'danger'
                                    : 'warning'
                              }
                              label={it.item_status}
                            />
                          </div>
                          <p className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                            Station: {it.station_code} {it.variant_name ? `· ${it.variant_name}` : ''}
                          </p>
                          {it.modifiers_text && <p className="text-[11px] text-slate-600 dark:text-slate-300">{it.modifiers_text}</p>}
                          {it.special_instructions && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Note: {it.special_instructions}</p>
                          )}
                        </div>
                      </div>

                      {!['COMPLETED', 'CANCELLED'].includes(selectedTicket.kds_status) && (
                        <div className="flex items-center gap-1.5">
                          {it.item_status === 'PENDING' && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => runItemAction(it.id, 'PREPARING')}
                              className="flex-1 py-1.5 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-700"
                            >
                              Start Station
                            </button>
                          )}
                          {it.item_status !== 'READY' && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => runItemAction(it.id, 'READY')}
                              className="flex-1 py-1.5 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              Mark Item Ready
                            </button>
                          )}
                          {it.item_status !== 'UNAVAILABLE' && it.item_status !== 'READY' && (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() => runItemAction(it.id, 'UNAVAILABLE', 'Reported unavailable at station')}
                              className="px-2 py-1.5 text-xs font-medium rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              86
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Preparation Progress Stepper & Elapsed Timer */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Preparation Progress</p>
                <div className="grid grid-cols-5 gap-1 text-center text-[10px]">
                  {(['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'] as const).map((step, idx) => {
                    const orderIdx = ['NEW', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'].indexOf(
                      selectedTicket.kds_status === 'PAUSED' ? 'PREPARING' : selectedTicket.kds_status
                    );
                    const done = orderIdx >= idx;
                    return (
                      <div key={step} className="space-y-1">
                        <div className={`h-1.5 rounded-full ${done ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-800'}`} />
                        <span className={done ? 'font-semibold text-blue-700 dark:text-blue-400' : 'text-slate-400'}>
                          {step.slice(0, 4)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1">
                    <span className="text-slate-500 dark:text-slate-400">Elapsed / Target</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {fmtClock(liveElapsedFor(selectedTicket))} / {fmtClock(selectedTicket.target_prep_sec)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        liveElapsedFor(selectedTicket) > selectedTicket.target_prep_sec ? 'bg-rose-600' : 'bg-blue-600'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((liveElapsedFor(selectedTicket) / Math.max(1, selectedTicket.target_prep_sec)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                {selectedTicket.delay_reason && (
                  <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded p-2">
                    Delay Alert: {selectedTicket.delay_reason}
                  </p>
                )}
              </div>
            </div>

            {/* Bottom Action Buttons inside Drawer */}
            {!['COMPLETED', 'CANCELLED'].includes(selectedTicket.kds_status) && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => runTicketAction(selectedTicket.id, selectedTicket.kds_status === 'READY' ? 'COMPLETE' : 'MARK_READY')}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 transition-colors"
                >
                  {selectedTicket.kds_status === 'READY' ? 'Complete & Serve Order' : 'Mark Whole Order Ready'}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDelayModalTicket(selectedTicket)}
                    className="py-1.5 px-3 text-xs font-medium rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    Flag Delayed
                  </button>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => runTicketAction(selectedTicket.id, selectedTicket.kds_status === 'PAUSED' ? 'RESUME' : 'PAUSE')}
                    className="py-1.5 px-3 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {selectedTicket.kds_status === 'PAUSED' ? 'Resume Prep' : 'Pause Ticket'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom 3-Panel Command Strip: Kitchen Stations + Production Snapshot + Quality Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 5 Kitchen Station Photo Cards */}
        <div className="lg:col-span-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Kitchen Stations</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Click a station card to filter active tickets</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('stations')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              Configure <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {uniqueStations.map((st) => {
              const stImg = resolveKdsStationImage(st.code);
              const active = stationFilter === st.code;
              return (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => setStationFilter(active ? 'ALL' : st.code)}
                  className={`rounded-md overflow-hidden border text-left transition-colors ${
                    active
                      ? 'border-blue-600 ring-2 ring-blue-600/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="relative h-20 bg-slate-900">
                    {stImg && (
                      <img
                        src={stImg}
                        alt={st.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-80"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                    <span className="absolute bottom-1.5 left-2 right-2 text-xs font-semibold text-white truncate">
                      {st.name.replace(' Station', '')}
                    </span>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-950 text-center space-y-0.5">
                    <p
                      className={`text-sm font-bold font-mono tabular-nums ${
                        st.utilization_pct >= 85
                          ? 'text-rose-600 dark:text-rose-400'
                          : st.utilization_pct >= 65
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {st.utilization_pct}%
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {Math.round(st.avg_processing_sec / 60)}/{Math.round(st.target_prep_sec / 60)} min
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Production Management Snapshot */}
        <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Production Management</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('production')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Plan & Batches
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded bg-slate-50 dark:bg-slate-950 p-2 border border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Orders</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {production?.summary.totalOrders ?? 0}
                </p>
              </div>
              <div className="rounded bg-slate-50 dark:bg-slate-950 p-2 border border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Completed</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {production?.summary.completedOrders ?? 0}
                </p>
              </div>
              <div className="rounded bg-slate-50 dark:bg-slate-950 p-2 border border-slate-200 dark:border-slate-800">
                <p className="text-[11px] text-slate-500">Yield</p>
                <p className="text-lg font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                  {production?.summary.avgYieldPct ?? 100}%
                </p>
              </div>
            </div>
          </div>

          {topBatch && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{topBatch.batch_code}</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {topBatch.actual_qty}/{topBatch.planned_qty} pcs
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{topBatch.product_name}</p>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${Math.min(100, Math.round((topBatch.actual_qty / Math.max(1, topBatch.planned_qty)) * 100))}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Food Quality Control Snapshot */}
        <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Quality Control</h3>
              <span className="text-xs font-mono text-slate-500">Today</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mx-auto mb-1" />
                <p className="text-[11px] text-slate-600 dark:text-slate-300">Passed</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {qc?.summary.passedCount ?? 0}
                </p>
              </div>
              <div className="rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-2.5">
                <Pause className="w-5 h-5 text-amber-600 dark:text-amber-400 mx-auto mb-1" />
                <p className="text-[11px] text-slate-600 dark:text-slate-300">Hold</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {qc?.summary.holdCount ?? 0}
                </p>
              </div>
              <div className="rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-2.5">
                <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 mx-auto mb-1" />
                <p className="text-[11px] text-slate-600 dark:text-slate-300">Rejected</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {qc?.summary.rejectCount ?? 0}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('qc')}
            className="mt-3 w-full py-2 px-3 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5"
          >
            View QC Center <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Delay Escalation Modal */}
      {delayModalTicket && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Flag Delayed Order #{delayModalTicket.ticket_number}
              </h4>
              <button type="button" onClick={() => setDelayModalTicket(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Delay Reason</label>
              <input
                type="text"
                value={delayReason}
                onChange={(e) => setDelayReason(e.target.value)}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDelayModalTicket(null)}
                className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={submitDelayFlag}
                className="px-4 py-1.5 text-xs font-semibold rounded bg-rose-600 text-white hover:bg-rose-700"
              >
                Escalate to RUSH
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Outage Modal */}
      {outageModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">Report Unavailable Ingredient (86 Alert)</h4>
              <button type="button" onClick={() => setOutageModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a low-stock or depleted ingredient to alert all stations and update POS availability via WebSocket.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Ingredient</label>
                <select
                  value={outageIngredientId}
                  onChange={(e) => setOutageIngredientId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="">Choose ingredient...</option>
                  {overview.lowStockIngredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.code} · {ing.name} (Stock: {ing.current_stock} {ing.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Reason</label>
                <input
                  type="text"
                  value={outageReason}
                  onChange={(e) => setOutageReason(e.target.value)}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOutageModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!outageIngredientId || busyKey !== null}
                onClick={submitQuickOutage}
                className="px-4 py-1.5 text-xs font-semibold rounded bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Broadcast Outage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
