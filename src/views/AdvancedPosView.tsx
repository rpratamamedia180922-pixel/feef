import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { EmptyState, FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import { PosTerminalPanel } from './pos/PosTerminalPanel';
import { PosLoadingState } from './pos/PosLoadingState';
import { StatefulButton } from '../components/ui/StatefulButton';
import {
  PosAnalyticsHealthTab,
  PosOfflineSyncTab,
  PosOrdersKdsTab,
  PosPaymentsRefundsTab,
  PosSessionsCashTab,
} from './pos/PosManagementTabs';
import type {
  OfflineQueuedOrderPayload,
  PaymentGatewayTxRow,
  PosAnalyticsResponse,
  PosCashMovement,
  PosCatalogResponse,
  PosHealthResponse,
  PosSession,
  PosSyncQueueRow,
  SalesOrderSummary,
  SalesPaymentRow,
  SalesRefundRow,
  UserRole,
} from '../types/platform';
import {
  BarChart3,
  ChefHat,
  CreditCard,
  LayoutGrid,
  RefreshCw,
  Vault,
  WifiOff,
} from 'lucide-react';

type PosSubTab = 'terminal' | 'orders' | 'payments' | 'sessions' | 'sync' | 'analytics';

const OFFLINE_STORAGE_KEY = 'feef_pos_offline_queue_v1';

export function AdvancedPosView({
  activeRole,
  darkMode,
  onChanged,
  onNavigateAdminOrSynthetic,
  initialTab,
}: {
  activeRole: UserRole;
  darkMode: boolean;
  onChanged: () => void;
  onNavigateAdminOrSynthetic?: () => void;
  initialTab?: PosSubTab;
}) {
  const [subTab, setSubTab] = useState<PosSubTab>(initialTab ?? 'terminal');

  useEffect(() => {
    if (initialTab) setSubTab(initialTab);
  }, [initialTab]);
  const [selectedOutletId, setSelectedOutletId] = useState<number>(1);
  const [catalog, setCatalog] = useState<PosCatalogResponse | null>(null);
  const [orders, setOrders] = useState<SalesOrderSummary[]>([]);
  const [paymentsData, setPaymentsData] = useState<{
    payments: SalesPaymentRow[];
    gatewayLogs: PaymentGatewayTxRow[];
    refunds: SalesRefundRow[];
  }>({ payments: [], gatewayLogs: [], refunds: [] });
  const [sessionsData, setSessionsData] = useState<{ sessions: PosSession[]; movements: PosCashMovement[] }>({
    sessions: [],
    movements: [],
  });
  const [syncQueue, setSyncQueue] = useState<PosSyncQueueRow[]>([]);
  const [analytics, setAnalytics] = useState<PosAnalyticsResponse | null>(null);
  const [health, setHealth] = useState<PosHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [offlineMode, setOfflineMode] = useState(false);
  const [localOfflineQueue, setLocalOfflineQueue] = useState<OfflineQueuedOrderPayload[]>(() => {
    try {
      const raw = window.localStorage.getItem(OFFLINE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OfflineQueuedOrderPayload[]) : [];
    } catch {
      return [];
    }
  });

  const persistLocalQueue = (next: OfflineQueuedOrderPayload[]) => {
    setLocalOfflineQueue(next);
    try {
      window.localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const loadPosData = useCallback(
    async (refreshParent = false) => {
      setError(null);
      try {
        const [cat, ordList, payRes, sessRes, sq, an, hl] = await Promise.all([
          apiFetch<PosCatalogResponse>(`/api/v1/pos/catalog${selectedOutletId ? `?outletId=${selectedOutletId}` : ''}`),
          apiFetch<SalesOrderSummary[]>(`/api/v1/pos/orders`),
          apiFetch<{ payments: SalesPaymentRow[]; gatewayLogs: PaymentGatewayTxRow[]; refunds: SalesRefundRow[] }>(`/api/v1/pos/payments`),
          apiFetch<{ sessions: PosSession[]; movements: PosCashMovement[] }>(`/api/v1/pos/sessions`),
          apiFetch<PosSyncQueueRow[]>(`/api/v1/pos/sync-queue`),
          apiFetch<PosAnalyticsResponse>(`/api/v1/pos/analytics${selectedOutletId ? `?outletId=${selectedOutletId}` : ''}`),
          apiFetch<PosHealthResponse>(`/api/v1/pos/health`),
        ]);
        setCatalog(cat);
        if (cat.outlets.length > 0 && !cat.outlets.some((o) => o.id === selectedOutletId)) {
          setSelectedOutletId(cat.outlets[0].id);
        }
        setOrders(ordList);
        setPaymentsData(payRes);
        setSessionsData(sessRes);
        setSyncQueue(sq);
        setAnalytics(an);
        setHealth(hl);
        if (refreshParent) onChanged();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load POS workspace');
      } finally {
        setLoading(false);
      }
    },
    [selectedOutletId, onChanged]
  );

  useEffect(() => {
    loadPosData(false);
  }, [loadPosData]);

  const handleQueueOfflineOrder = (item: OfflineQueuedOrderPayload) => {
    persistLocalQueue([...localOfflineQueue, item]);
  };

  const handleSyncAllLocal = async () => {
    if (localOfflineQueue.length === 0) return;
    setError(null);
    try {
      const res = await apiFetch<{ results: Array<{ idempotency_key: string; status: string; message: string }> }>('/api/v1/pos/sync', {
        method: 'POST',
        body: JSON.stringify({ items: localOfflineQueue }),
      });
      const syncedKeys = new Set(
        res.results.filter((r) => r.status === 'SYNCED' || r.status === 'DUPLICATE_SKIPPED').map((r) => r.idempotency_key)
      );
      const remaining = localOfflineQueue.filter((q) => !syncedKeys.has(q.idempotency_key));
      persistLocalQueue(remaining);
      setNotice(`Synced ${syncedKeys.size} offline order(s) cleanly. ${remaining.length} remaining in local queue.`);
      await loadPosData(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Offline batch sync failed');
    }
  };

  const handleToggleOfflineMode = () => {
    const next = !offlineMode;
    setOfflineMode(next);
    if (!next && localOfflineQueue.length > 0) {
      handleSyncAllLocal();
    }
  };

  const TABS: Array<{ id: PosSubTab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'terminal', label: 'POS Terminal', icon: LayoutGrid },
    { id: 'orders', label: `${activeRole === 'CASHIER' ? 'Kitchen orders' : 'Orders & KDS'} (${orders.filter((o) => ['CREATED', 'CONFIRMED', 'PREPARING', 'READY'].includes(o.order_status)).length})`, icon: ChefHat },
    { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
    { id: 'sessions', label: 'Cashier Sessions', icon: Vault },
    { id: 'sync', label: `Offline Sync (${localOfflineQueue.length})`, icon: WifiOff },
    { id: 'analytics', label: 'Analytics, QA & Settings', icon: BarChart3 },
  ];
  const visibleTabs = TABS.filter((tab) => activeRole !== 'CASHIER' || tab.id !== 'analytics');

  useEffect(() => {
    if (activeRole === 'CASHIER' && subTab === 'analytics') setSubTab('terminal');
  }, [activeRole, subTab]);

  if (loading) {
    return <PosLoadingState />;
  }

  if (!catalog || catalog.outlets.length === 0 || catalog.products.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Module 04B · Operational Point of Sale"
          title={activeRole === 'CASHIER' ? 'Point of sale' : 'RasaOps Advanced POS & Order Management System'}
          subtitle={activeRole === 'CASHIER'
            ? 'Take customer orders, collect payment, and prepare each order for kitchen handoff.'
            : 'Integrated multi-channel QSR cashier terminal, KDS, split payments, BOM inventory depletion, GL journal posting & offline sync.'}
        />
        <EmptyState
          title="No Outlets or POS Menu Catalog Available"
          description={activeRole === 'CASHIER'
            ? 'There are no active outlets or menu items to sell yet. Ask an owner or administrator to finish setting up the point of sale.'
            : 'Database appears empty or missing active outlets/SKUs. Restore the baseline dataset or seed synthetic data in the Synthetic Data Lab.'}
          action={
            onNavigateAdminOrSynthetic ? (
              <button
                type="button"
                onClick={onNavigateAdminOrSynthetic}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                Open Synthetic Data Lab / Restore Baseline
              </button>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Module 04B · Operational Point of Sale"
        title={activeRole === 'CASHIER' ? 'Point of sale' : 'RasaOps Advanced POS & Order Management'}
        subtitle={activeRole === 'CASHIER'
          ? 'Take dine-in, takeaway, and delivery orders, collect payment, and send each order to the kitchen.'
          : 'Unified multi-channel checkout, KDS fulfillment, split/partial payments, controlled refunds, BOM stock deduction & double-entry GL integration.'}
        actions={
          <div className="flex items-center gap-2">
            {health && <StatusIndicator
              kind={health.overallStatus === 'HEALTHY' ? 'success' : 'warning'}
              label={activeRole === 'CASHIER'
                ? (health.overallStatus === 'HEALTHY' ? 'Checkout ready' : 'Checkout needs attention')
                : `POS ${health.overallStatus}`}
            />}
            <button
              type="button"
              onClick={() => loadPosData(false)}
              className="min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="POS Sync Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Offline Sync Complete" message={notice} onDismiss={() => setNotice(null)} />}

      {/* Sub-Module Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <StatefulButton
              key={t.id}
              type="button"
              selected={active}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[36px] px-3 py-1.5 text-xs rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 font-semibold shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </StatefulButton>
          );
        })}
      </div>

      {subTab === 'terminal' && (
        <PosTerminalPanel
          catalog={catalog}
          selectedOutletId={selectedOutletId}
          onSelectOutlet={setSelectedOutletId}
          activeRole={activeRole}
          orders={orders}
          offlineMode={offlineMode}
          onToggleOfflineMode={handleToggleOfflineMode}
          offlineQueueCount={localOfflineQueue.length}
          onQueueOfflineOrder={handleQueueOfflineOrder}
          onOpenSyncCenter={() => setSubTab('sync')}
          onOrderUpdated={() => loadPosData(true)}
        />
      )}

      {subTab === 'orders' && <PosOrdersKdsTab orders={orders} onChanged={() => loadPosData(true)} />}

      {subTab === 'payments' && (
        <PosPaymentsRefundsTab
          payments={paymentsData.payments}
          gatewayLogs={paymentsData.gatewayLogs}
          refunds={paymentsData.refunds}
          onChanged={() => loadPosData(true)}
        />
      )}

      {subTab === 'sessions' && (
        <PosSessionsCashTab
          catalog={catalog}
          sessions={sessionsData.sessions}
          movements={sessionsData.movements}
          selectedOutletId={selectedOutletId}
          onChanged={() => loadPosData(true)}
        />
      )}

      {subTab === 'sync' && (
        <PosOfflineSyncTab
          localQueue={localOfflineQueue}
          serverQueue={syncQueue}
          onSyncAllLocal={handleSyncAllLocal}
          onClearSyncedLocal={() => persistLocalQueue([])}
          onChanged={() => loadPosData(true)}
        />
      )}

      {subTab === 'analytics' && activeRole !== 'CASHIER' && (
        <PosAnalyticsHealthTab
          catalog={catalog}
          analytics={analytics}
          health={health}
          darkMode={darkMode}
          onChanged={() => loadPosData(true)}
        />
      )}
    </div>
  );
}
