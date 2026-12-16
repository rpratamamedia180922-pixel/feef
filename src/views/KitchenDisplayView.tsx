import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { EmptyState, FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import { KitchenCommandBoardTab } from './kds/KitchenCommandBoardTab';
import {
  KdsAnalyticsHealthTab,
  KdsProductionTab,
  KdsQcCenterTab,
  KdsStationsTab,
} from './kds/KdsManagementTabs';
import type {
  KdsOverviewResponse,
  Outlet,
  PosCatalogResponse,
  ProductionDashboardResponse,
  QcDashboardResponse,
  UserRole,
} from '../types/platform';
import {
  BarChart3,
  ChefHat,
  Factory,
  Flame,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';

type KdsSubTab = 'board' | 'stations' | 'production' | 'qc' | 'analytics';

interface QueuedKdsAction {
  id: string;
  kind: 'TICKET_ACTION' | 'ITEM_STATUS';
  url: string;
  body: Record<string, unknown>;
  label: string;
  createdAt: string;
}

const KDS_OFFLINE_STORAGE_KEY = 'feef_kds_offline_actions_v1';

export function KitchenDisplayView({
  outlets,
  outletId,
  activeRole,
  darkMode,
  onChanged,
  onNavigateAdminOrSynthetic,
  initialTab,
}: {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged: () => void;
  onNavigateAdminOrSynthetic?: () => void;
  initialTab?: KdsSubTab;
}) {
  const [subTab, setSubTab] = useState<KdsSubTab>(initialTab ?? 'board');

  useEffect(() => {
    if (initialTab) setSubTab(initialTab);
  }, [initialTab]);
  const [localOutletId, setLocalOutletId] = useState<number | null>(outletId ?? outlets[0]?.id ?? null);
  const [stationFilter, setStationFilter] = useState<string>('ALL');

  const [overview, setOverview] = useState<KdsOverviewResponse | null>(null);
  const [production, setProduction] = useState<ProductionDashboardResponse | null>(null);
  const [qc, setQc] = useState<QcDashboardResponse | null>(null);
  const [catalog, setCatalog] = useState<PosCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Real-time WebSocket status
  const [wsConnected, setWsConnected] = useState(false);
  const [lastLiveEvent, setLastLiveEvent] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Offline action queue
  const [offlineQueue, setOfflineQueue] = useState<QueuedKdsAction[]>(() => {
    try {
      const raw = window.localStorage.getItem(KDS_OFFLINE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as QueuedKdsAction[]) : [];
    } catch {
      return [];
    }
  });
  const [flushingQueue, setFlushingQueue] = useState(false);

  const persistOfflineQueue = useCallback((next: QueuedKdsAction[]) => {
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(KDS_OFFLINE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  useEffect(() => {
    setLocalOutletId(outletId ?? outlets[0]?.id ?? null);
  }, [outletId, outlets]);

  const loadKdsData = useCallback(
    async (notifyParent = false) => {
      setError(null);
      try {
        const oQuery = localOutletId ? `outletId=${localOutletId}` : '';
        const stQuery = stationFilter && stationFilter !== 'ALL' ? `stationCode=${encodeURIComponent(stationFilter)}` : '';
        const ovParams = [oQuery, stQuery].filter(Boolean).join('&');
        const ovQs = ovParams ? `?${ovParams}` : '';
        const oQs = oQuery ? `?${oQuery}` : '';

        const [ov, pr, qcd, cat] = await Promise.all([
          apiFetch<KdsOverviewResponse>(`/api/v1/kds/overview${ovQs}`),
          apiFetch<ProductionDashboardResponse>(`/api/v1/kds/production${oQs}`),
          apiFetch<QcDashboardResponse>(`/api/v1/kds/qc${oQs}`),
          apiFetch<PosCatalogResponse>(`/api/v1/pos/catalog${oQs}`),
        ]);

        setOverview(ov);
        setProduction(pr);
        setQc(qcd);
        setCatalog(cat);
        if (notifyParent) onChanged();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Kitchen Display System');
      } finally {
        setLoading(false);
      }
    },
    [localOutletId, stationFilter, onChanged]
  );

  useEffect(() => {
    loadKdsData(false);
  }, [loadKdsData]);

  const flushOfflineQueue = useCallback(async () => {
    if (offlineQueue.length === 0 || flushingQueue) return;
    setFlushingQueue(true);
    const remaining: QueuedKdsAction[] = [];
    for (const item of offlineQueue) {
      try {
        await apiFetch(item.url, { method: 'POST', body: JSON.stringify(item.body) });
      } catch {
        remaining.push(item);
      }
    }
    persistOfflineQueue(remaining);
    setFlushingQueue(false);
    await loadKdsData(true);
  }, [offlineQueue, flushingQueue, persistOfflineQueue, loadKdsData]);

  // WebSocket real-time hub subscription with exponential backoff
  useEffect(() => {
    let closedByCleanup = false;
    let attempt = 0;
    let retryTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (closedByCleanup) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams();
      if (localOutletId) qs.set('outletId', String(localOutletId));
      if (stationFilter && stationFilter !== 'ALL') qs.set('stationCode', stationFilter);
      const wsUrl = `${proto}//${window.location.host}/ws/kds${qs.toString() ? `?${qs.toString()}` : ''}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'subscribe',
            outletId: localOutletId,
            stationCode: stationFilter,
          })
        );
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as { type?: string; timestamp?: string };
          if (
            msg.type &&
            msg.type !== 'pong' &&
            msg.type !== 'kds:init' &&
            msg.type !== 'kds:subscribed'
          ) {
            setLastLiveEvent(`${msg.type} @ ${new Date(msg.timestamp || Date.now()).toLocaleTimeString()}`);
            loadKdsData(false);
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) window.clearInterval(pingTimer);
        if (!closedByCleanup) {
          const delay = Math.min(15000, 1000 * Math.pow(2, attempt));
          attempt += 1;
          retryTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [localOutletId, stationFilter, loadKdsData]);

  // Fallback polling only while WebSocket is disconnected
  useEffect(() => {
    if (wsConnected) return;
    const id = window.setInterval(() => {
      loadKdsData(false);
    }, 10000);
    return () => window.clearInterval(id);
  }, [wsConnected, loadKdsData]);

  // Auto-flush offline queue when connection returns
  useEffect(() => {
    if (wsConnected && offlineQueue.length > 0) {
      flushOfflineQueue();
    }
  }, [wsConnected, offlineQueue.length, flushOfflineQueue]);

  useEffect(() => {
    const onOnline = () => {
      if (offlineQueue.length > 0) flushOfflineQueue();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [offlineQueue.length, flushOfflineQueue]);

  const handleQueueOfflineAction = (actionPayload: {
    kind: 'TICKET_ACTION' | 'ITEM_STATUS';
    url: string;
    body: Record<string, unknown>;
    label: string;
  }) => {
    const next: QueuedKdsAction[] = [
      ...offlineQueue,
      {
        id: `kds-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...actionPayload,
        createdAt: new Date().toISOString(),
      },
    ];
    persistOfflineQueue(next);
  };

  if (loading && !overview) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-10 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (outlets.length === 0) {
    return (
      <EmptyState
        icon={<ChefHat className="w-5 h-5" aria-hidden="true" />}
        title="Kitchen Display Waiting for Outlet Baseline"
        description="The workspace database is currently empty. Restore the QSR baseline or generate synthetic operational data to activate multi-station KDS, batch production, and food QC workflows."
        action={
          onNavigateAdminOrSynthetic && (
            <button
              type="button"
              onClick={onNavigateAdminOrSynthetic}
              className="px-4 py-2 rounded-md bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
            >
              Open Synthetic Data Lab
            </button>
          )
        }
      />
    );
  }

  const tabs: Array<{ id: KdsSubTab; label: string; icon: typeof ChefHat }> = [
    { id: 'board', label: 'Kitchen Overview', icon: ChefHat },
    { id: 'stations', label: 'Stations & Outages', icon: Flame },
    { id: 'production', label: 'Production & Batches', icon: Factory },
    { id: 'qc', label: 'QC Center', icon: ShieldCheck },
    { id: 'analytics', label: 'Analytics, Health & Tests', icon: BarChart3 },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="RasaOps Real-Time Kitchen Execution & Production"
        title="Kitchen Display & Production Management"
        subtitle="WebSocket-synchronized multi-station ticket routing, BOM batch production, HACCP food QC release locks & SLA capacity intelligence"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="KDS Outlet Filter"
              value={localOutletId ?? ''}
              onChange={(e) => setLocalOutletId(e.target.value ? Number(e.target.value) : null)}
              className="min-h-[34px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-medium"
            >
              <option value="">All Outlets ({outlets.length})</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs">
              {wsConnected ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
              )}
              <StatusIndicator
                kind={wsConnected ? 'success' : 'warning'}
                label={wsConnected ? 'WS Live' : 'Polling Fallback'}
              />
            </div>

            <button
              type="button"
              onClick={() => loadKdsData(false)}
              className="min-h-[34px] px-3 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Sync
            </button>
          </div>
        }
      />

      {error && (
        <FeedbackBanner
          tone="error"
          title="Kitchen Sync Error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {offlineQueue.length > 0 && (
        <FeedbackBanner
          tone="warning"
          title={`${offlineQueue.length} Offline Kitchen Action(s) Queued`}
          message={`Queued during network interruption (${offlineQueue.map((q) => q.label).join(', ')}).`}
          action={
            <button
              type="button"
              disabled={flushingQueue}
              onClick={flushOfflineQueue}
              className="px-3 py-1 rounded bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 disabled:opacity-50"
            >
              {flushingQueue ? 'Syncing...' : 'Flush Queue Now'}
            </button>
          }
        />
      )}

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="KDS sub-modules">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Role: <strong className="text-slate-800 dark:text-slate-200">{activeRole}</strong>
          {lastLiveEvent ? ` · Last WS: ${lastLiveEvent}` : ''}
        </div>
      </div>

      {subTab === 'board' && overview && (
        <KitchenCommandBoardTab
          overview={overview}
          production={production}
          qc={qc}
          stationFilter={stationFilter}
          setStationFilter={setStationFilter}
          wsConnected={wsConnected}
          onNavigateTab={setSubTab}
          onMutated={() => loadKdsData(true)}
          onQueueOfflineAction={handleQueueOfflineAction}
        />
      )}

      {subTab === 'stations' && overview && (
        <KdsStationsTab
          overview={overview}
          products={catalog?.products ?? []}
          onMutated={() => loadKdsData(true)}
        />
      )}

      {subTab === 'production' && production && (
        <KdsProductionTab
          production={production}
          outlets={outlets}
          products={catalog?.products ?? []}
          onMutated={() => loadKdsData(true)}
        />
      )}

      {subTab === 'qc' && qc && production && overview && (
        <KdsQcCenterTab
          qc={qc}
          production={production}
          outlets={outlets}
          overview={overview}
          onMutated={() => loadKdsData(true)}
        />
      )}

      {subTab === 'analytics' && overview && (
        <KdsAnalyticsHealthTab
          overview={overview}
          darkMode={darkMode}
          onMutated={() => loadKdsData(true)}
        />
      )}
    </div>
  );
}
