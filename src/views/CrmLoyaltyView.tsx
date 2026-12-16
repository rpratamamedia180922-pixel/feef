import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatNum } from '../lib/formatters';
import { EmptyState, FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import type { CrmHealthResponse, CrmOverviewResponse, Outlet, UserRole } from '../types/platform';
import { CrmCorePages } from './crm/CrmCorePages';
import { CrmLoyaltyPromoPages } from './crm/CrmLoyaltyPromoPages';
import { CrmFeedbackAnalyticsPages } from './crm/CrmFeedbackAnalyticsPages';
import {
  Activity,
  Award,
  Gift,
  HeartHandshake,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  PieChart,
  RefreshCw,
  Ticket,
  UserCheck,
  Users,
} from 'lucide-react';

type CrmTabId =
  | 'overview'
  | 'directory'
  | 'customer360'
  | 'rfm'
  | 'loyalty'
  | 'rewards'
  | 'campaigns'
  | 'vouchers'
  | 'feedback'
  | 'analytics';

const CRM_TABS: Array<{ id: CrmTabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'CRM Overview', icon: LayoutDashboard },
  { id: 'directory', label: 'Customer Directory', icon: Users },
  { id: 'customer360', label: 'Customer 360', icon: UserCheck },
  { id: 'rfm', label: 'RFM Segmentation', icon: PieChart },
  { id: 'loyalty', label: 'Loyalty Program', icon: Award },
  { id: 'rewards', label: 'Reward Catalog', icon: Gift },
  { id: 'campaigns', label: 'Campaigns & Comms', icon: Megaphone },
  { id: 'vouchers', label: 'Vouchers & Stack', icon: Ticket },
  { id: 'feedback', label: 'Feedback & Recovery', icon: MessageSquare },
  { id: 'analytics', label: 'Analytics & Tests', icon: Activity },
];

export function CrmLoyaltyView({
  outlets,
  onChanged,
  darkMode = false,
  activeRole = 'OWNER',
  outletId = null,
  initialTab,
}: {
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
  activeRole?: UserRole;
  outletId?: number | null;
  initialTab?: CrmTabId;
}) {
  const [tab, setTab] = useState<CrmTabId>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [selectedOutletId, setSelectedOutletId] = useState<number | ''>(outletId ?? '');
  const [unmaskPii, setUnmaskPii] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number>(1);
  const [data, setData] = useState<CrmOverviewResponse | null>(null);
  const [health, setHealth] = useState<CrmHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (outletId !== null && outletId !== undefined) {
      setSelectedOutletId(outletId);
    }
  }, [outletId]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = new URLSearchParams({ unmask: unmaskPii ? 'true' : 'false' });
      if (selectedOutletId !== '') qs.set('outletId', String(selectedOutletId));
      const [ov, hl] = await Promise.all([
        apiFetch<CrmOverviewResponse>(`/api/v1/crm/overview?${qs.toString()}`),
        apiFetch<CrmHealthResponse>('/api/v1/crm/health'),
      ]);
      setData(ov);
      setHealth(hl);
      if (ov.customers.length > 0 && !ov.customers.some((c) => c.id === selectedCustomerId)) {
        setSelectedCustomerId(ov.customers[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load CRM & Customer Loyalty data');
    } finally {
      setLoading(false);
    }
  }, [selectedOutletId, unmaskPii, activeRole, selectedCustomerId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRefresh = async () => {
    await load();
    onChanged();
  };

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading Customer 360 and Loyalty Center">
        <div className="h-10 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Module 03B · CRM, Loyalty, RFM Segmentation & Promotions Engine"
        title="Customer 360 & Loyalty Center"
        subtitle="Unified member deduplication, auditable loyalty points ledger, deterministic RFM cohorts, promotion stacking, consent-gated campaigns, and service recovery."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`RASAOPS_CRM · ${health.status} (${formatNum(health.metrics.totalCustomers)} members)`}
              />
            )}
            <select
              aria-label="Filter CRM by preferred outlet"
              value={selectedOutletId}
              onChange={(e) => setSelectedOutletId(e.target.value ? Number(e.target.value) : '')}
              className="text-xs px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">All Outlets ({outlets.length})</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRefresh}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        }
      />

      {notice && <FeedbackBanner tone="success" title="CRM Action Completed" message={notice} onDismiss={() => setNotice(null)} />}
      {error && <FeedbackBanner tone="error" title="CRM Operation Notice" message={error} onDismiss={() => setError(null)} />}

      {/* 10-Tab CRM Sub-Navigation */}
      <div
        role="tablist"
        aria-label="CRM & Loyalty Pages"
        className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800"
      >
        {CRM_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 text-xs font-medium rounded-t-md inline-flex items-center gap-1.5 whitespace-nowrap transition-colors border-b-2 ${
                active
                  ? 'border-blue-700 text-blue-700 dark:text-blue-400 bg-blue-50/60 dark:bg-blue-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {t.label}
            </button>
          );
        })}
      </div>

      {!data ? (
        <EmptyState
          icon={<HeartHandshake className="w-5 h-5" />}
          title="CRM Data Unavailable"
          description="Restore baseline CRM records or register a new member to get started."
        />
      ) : tab === 'overview' || tab === 'directory' || tab === 'customer360' || tab === 'rfm' ? (
        <CrmCorePages
          page={tab}
          data={data}
          darkMode={darkMode}
          selectedCustomerId={selectedCustomerId}
          onSelectCustomer={setSelectedCustomerId}
          onOpenCustomer360={(cid) => {
            setSelectedCustomerId(cid);
            setTab('customer360');
          }}
          unmaskPii={unmaskPii}
          onToggleUnmaskPii={() => setUnmaskPii((v) => !v)}
          onRefresh={handleRefresh}
          onNotice={setNotice}
          onError={setError}
        />
      ) : tab === 'loyalty' || tab === 'rewards' || tab === 'campaigns' || tab === 'vouchers' ? (
        <CrmLoyaltyPromoPages
          page={tab}
          data={data}
          onRefresh={handleRefresh}
          onNotice={setNotice}
          onError={setError}
        />
      ) : (
        <CrmFeedbackAnalyticsPages
          page={tab}
          data={data}
          health={health}
          darkMode={darkMode}
          onRefresh={handleRefresh}
          onNotice={setNotice}
          onError={setError}
        />
      )}
    </div>
  );
}
