import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type {
  CrmCustomer360Response,
  CrmCustomerRow,
  CrmOverviewResponse,
} from '../../types/platform';
import {
  Download,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';

interface CoreProps {
  page: 'overview' | 'directory' | 'customer360' | 'rfm';
  data: CrmOverviewResponse;
  darkMode: boolean;
  selectedCustomerId: number;
  onSelectCustomer: (customerId: number) => void;
  onOpenCustomer360: (customerId: number) => void;
  unmaskPii: boolean;
  onToggleUnmaskPii: () => void;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function CrmCorePages({
  page,
  data,
  darkMode,
  selectedCustomerId,
  onSelectCustomer,
  onOpenCustomer360,
  unmaskPii,
  onToggleUnmaskPii,
  onRefresh,
  onNotice,
  onError,
}: CoreProps) {
  const [busy, setBusy] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    phone: '',
    email: '',
    birth_date: '1994-06-15',
    referral_code: '',
    acquisition_channel: 'POS_SIGNUP',
    preferred_outlet_id: data.outlets[0]?.id ?? 1,
    marketing_opt_in: true,
    strict_reject_duplicate: false,
  });

  // Customer 360 detailed record
  const [c360, setC360] = useState<CrmCustomer360Response | null>(null);
  const [c360Loading, setC360Loading] = useState(false);
  const [anonReason, setAnonReason] = useState('Customer requested right-to-erasure under UU PDP');

  // Segment editor state
  const [editingSegId, setEditingSegId] = useState<number | null>(null);
  const [segDraft, setSegDraft] = useState({
    recency_min: 1,
    recency_max: 5,
    frequency_min: 1,
    frequency_max: 5,
    monetary_min: 1,
    monetary_max: 5,
    auto_action: '',
  });

  useEffect(() => {
    if (page !== 'customer360' || !selectedCustomerId) return;
    let cancelled = false;
    setC360Loading(true);
    apiFetch<CrmCustomer360Response>(
      `/api/v1/crm/customers/${selectedCustomerId}?unmask=${unmaskPii ? 'true' : 'false'}`
    )
      .then((res) => {
        if (!cancelled) setC360(res);
      })
      .catch((err) => {
        if (!cancelled) onError(err instanceof Error ? err.message : 'Failed to load Customer 360');
      })
      .finally(() => {
        if (!cancelled) setC360Loading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, selectedCustomerId, unmaskPii, data.customers.length]);

  const passportCustomer = useMemo(() => {
    return (
      data.customers.find((c) => c.id === selectedCustomerId && !c.privacy_anonymized) ??
      data.customers.find((c) => !c.privacy_anonymized) ??
      null
    );
  }, [data.customers, selectedCustomerId]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regForm.name.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        deduplicated: boolean;
        matchedBy: string | null;
        customer: { id: number; customer_code: string; name: string };
      }>('/api/v1/crm/customers', {
        method: 'POST',
        body: JSON.stringify(regForm),
      });
      setShowRegister(false);
      setRegForm({ ...regForm, name: '', phone: '', email: '', referral_code: '' });
      onSelectCustomer(res.customer.id);
      if (res.deduplicated) {
        onNotice(
          `Controlled deduplication matched existing member ${res.customer.name} (${res.customer.customer_code}) via ${res.matchedBy}.`
        );
      } else {
        onNotice(`Registered member ${res.customer.name} (${res.customer.customer_code}) with loyalty account & consent record.`);
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Customer registration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleConsent = async (
    channel: 'WHATSAPP' | 'EMAIL' | 'SMS' | 'PROMOTIONS' | 'DATA_PROCESSING',
    currentStatus: 'OPT_IN' | 'OPT_OUT'
  ) => {
    if (!c360) return;
    setBusy(true);
    try {
      const next = currentStatus === 'OPT_IN' ? 'OPT_OUT' : 'OPT_IN';
      await apiFetch(`/api/v1/crm/customers/${c360.profile.id}/consents`, {
        method: 'POST',
        body: JSON.stringify({ channel, consent_status: next }),
      });
      const updated = await apiFetch<CrmCustomer360Response>(
        `/api/v1/crm/customers/${c360.profile.id}?unmask=${unmaskPii ? 'true' : 'false'}`
      );
      setC360(updated);
      onNotice(`Consent for ${channel} updated to ${next}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Consent update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPortability = async () => {
    if (!c360) return;
    setBusy(true);
    try {
      const exported = await apiFetch<Record<string, unknown>>(
        `/api/v1/crm/customers/${c360.profile.id}/export`
      );
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${c360.profile.customer_code}_portability_export.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotice(`Exported UU PDP portable JSON archive for ${c360.profile.customer_code}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Data portability export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAnonymize = async () => {
    if (!c360) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/crm/customers/${c360.profile.id}/anonymize`, {
        method: 'POST',
        body: JSON.stringify({ reason: anonReason }),
      });
      onNotice(`Anonymized customer PII for ${c360.profile.customer_code} while retaining ledger integrity.`);
      await onRefresh();
      const updated = await apiFetch<CrmCustomer360Response>(`/api/v1/crm/customers/${c360.profile.id}`);
      setC360(updated);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Customer anonymization failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecomputeRfm = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ segmented: number }>('/api/v1/crm/rfm/recompute', { method: 'POST' });
      onNotice(`Recomputed RFM quintile scores across ${res.segmented} active customers.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'RFM recomputation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSegRule = async (segId: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/crm/segments/${segId}`, {
        method: 'PATCH',
        body: JSON.stringify(segDraft),
      });
      setEditingSegId(null);
      onNotice('Updated RFM segment rule and refreshed customer memberships.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Segment update failed');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // PAGE 1: CRM OVERVIEW
  // ============================================================================
  if (page === 'overview') {
    const segChartOption = {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 40, right: 20, top: 24, bottom: 52 },
      xAxis: {
        type: 'category' as const,
        data: data.segments.map((s) => s.segment_name),
        axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 10, rotate: 18 },
      },
      yAxis: {
        type: 'value' as const,
        axisLabel: { color: darkMode ? '#94a3b8' : '#475569', fontSize: 10 },
        splitLine: { lineStyle: { color: darkMode ? '#1e293b' : '#e2e8f0' } },
      },
      series: [
        {
          name: 'Members',
          type: 'bar' as const,
          data: data.segments.map((s) => s.member_count),
          itemStyle: { color: '#1d4ed8', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };

    const nextTier =
      passportCustomer && passportCustomer.tier === 'BRONZE'
        ? data.membershipTiers.find((t) => t.tier_code === 'SILVER')
        : passportCustomer && passportCustomer.tier === 'SILVER'
          ? data.membershipTiers.find((t) => t.tier_code === 'GOLD')
          : null;
    const spendProgressPct = nextTier && passportCustomer
      ? Math.min(100, Math.round((passportCustomer.total_spend_idr / Math.max(1, nextTier.min_annual_spend_idr)) * 100))
      : 100;

    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard
            label="Total Customers"
            value={formatNum(data.kpis.totalCustomers)}
            subtext={`${formatNum(data.kpis.activeCustomers)} active (<=45d)`}
            tone="primary"
          />
          <StatCard
            label="Active Customers"
            value={formatNum(data.kpis.activeCustomers)}
            subtext={`Retention ${formatPct(data.kpis.retentionRatePct)}`}
            tone="success"
          />
          <StatCard
            label="Repeat Purchase Rate"
            value={formatPct(data.kpis.repeatPurchaseRatePct)}
            subtext="Customers with >= 2 orders"
            tone={data.kpis.repeatPurchaseRatePct >= 60 ? 'success' : 'warning'}
          />
          <StatCard
            label="Average Order Value"
            value={formatIDR(data.kpis.avgOrderValueIdr)}
            subtext="Realized POS spend / visits"
            tone="default"
          />
          <StatCard
            label="Customer Retention"
            value={formatPct(data.kpis.retentionRatePct)}
            subtext="Active cohort share"
            tone="success"
          />
          <StatCard
            label="Churn Risk"
            value={formatPct(data.kpis.churnRatePct)}
            subtext={`${data.kpis.churnRiskCount} At-Risk / Hibernating`}
            tone={data.kpis.churnRatePct > 35 ? 'danger' : 'warning'}
          />
          <StatCard
            label="Loyalty Points Outstanding"
            value={`${formatNum(data.kpis.loyaltyPointsOutstanding)} pts`}
            subtext={`Redemption rate ${formatPct(data.kpis.redemptionRatePct)}`}
            tone="primary"
          />
          <StatCard
            label="Campaign Conversion"
            value={formatPct(data.kpis.campaignConversionPct)}
            subtext={`${data.marketingEvents.length} dispatched campaigns`}
            tone="success"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <SectionCard
              title="RFM Customer Segmentation Distribution"
              subtitle="Live quintile breakdown across the 7 lifecycle segments"
              headerRight={
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRecomputeRfm}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Recompute RFM
                </button>
              }
            >
              <EChartBox option={segChartOption} height={270} darkMode={darkMode} />
            </SectionCard>
          </div>

          {/* Mobile-friendly Member Loyalty Passport */}
          <SectionCard
            title="Member Loyalty Passport"
            subtitle="Mobile-ready QR member card, points balance & tier progress"
            headerRight={<Smartphone className="w-4 h-4 text-blue-700 dark:text-blue-400" />}
          >
            {passportCustomer ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-4 space-y-3 border border-blue-800/40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-widest text-blue-300 font-semibold">
                        NusaQSR Member Pass
                      </div>
                      <div className="text-sm font-bold mt-0.5">{passportCustomer.name}</div>
                      <div className="text-[11px] font-mono text-blue-200">
                        {passportCustomer.customer_code} · {passportCustomer.tier}
                      </div>
                    </div>
                    <div className="bg-white/10 p-2 rounded-lg border border-white/15">
                      <QrCode className="w-7 h-7 text-white" />
                    </div>
                  </div>
                  <div className="flex items-end justify-between border-t border-white/15 pt-2.5">
                    <div>
                      <div className="text-[10px] text-blue-200 uppercase">Available Points</div>
                      <div className="font-mono text-lg font-bold tabular-nums">
                        {formatNum(passportCustomer.loyalty_points)} pts
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-blue-200 uppercase">Referral Code</div>
                      <div className="font-mono text-xs font-semibold">{passportCustomer.referral_code}</div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    <span>
                      {nextTier ? `Progress to ${nextTier.tier_code}` : 'Top Tier Achieved'}
                    </span>
                    <span className="font-mono font-semibold">{spendProgressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${spendProgressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <select
                    aria-label="Preview member loyalty passport"
                    value={passportCustomer.id}
                    onChange={(e) => onSelectCustomer(Number(e.target.value))}
                    className="flex-1 text-xs px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {data.customers
                      .filter((c) => !c.privacy_anonymized)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.tier})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onOpenCustomer360(passportCustomer.id)}
                    className="px-2.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 whitespace-nowrap"
                  >
                    Open 360
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500">No active members registered.</div>
            )}
          </SectionCard>
        </div>

        <SectionCard
          title="Customer Lifetime Value Discipline"
          subtitle="Strict governance separation between Historical Realized Margin and Estimated Predictive CLV"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20">
              <div className="font-semibold text-emerald-900 dark:text-emerald-300">
                Historical Customer Contribution (Realized)
              </div>
              <div className="font-mono text-xl font-bold text-emerald-800 dark:text-emerald-200 mt-1 tabular-nums">
                {formatIDR(data.kpis.totalHistoricalContributionIdr)}
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                Cumulative realized gross contribution from settled POS orders minus reversals.
              </p>
            </div>
            <div className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20">
              <div className="font-semibold text-blue-900 dark:text-blue-300">
                Estimated Predictive CLV (Modeled Forward)
              </div>
              <div className="font-mono text-xl font-bold text-blue-800 dark:text-blue-200 mt-1 tabular-nums">
                {formatIDR(data.kpis.totalEstimatedClvIdr)}
              </div>
              <p className="text-[11px] text-blue-700 dark:text-blue-400 mt-1">
                Forward expectation modeled from tier churn horizon (1 / monthly churn) × frequency × margin.
              </p>
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 2: CUSTOMER DIRECTORY & CONTROLLED DEDUPLICATION
  // ============================================================================
  if (page === 'directory') {
    const columns: ColumnDef<CrmCustomerRow>[] = [
      {
        key: 'code',
        header: 'Member',
        sortValue: (r) => r.name,
        render: (r) => (
          <div>
            <div className="font-medium text-slate-900 dark:text-white">{r.name}</div>
            <div className="font-mono text-[11px] text-slate-500">{r.customer_code}</div>
          </div>
        ),
      },
      {
        key: 'contact',
        header: 'Contact (Masked by Role)',
        render: (r) => (
          <div className="font-mono text-[11px]">
            <div>{r.phone_display}</div>
            <div className="text-slate-500">{r.email_display}</div>
          </div>
        ),
      },
      {
        key: 'tier',
        header: 'Tier & Segment',
        sortValue: (r) => r.tier,
        render: (r) => (
          <div className="space-y-0.5">
            <StatusIndicator
              kind={
                r.tier === 'CORPORATE' || r.tier === 'GOLD'
                  ? 'success'
                  : r.tier === 'SILVER'
                    ? 'info'
                    : 'neutral'
              }
              label={r.tier}
            />
            <div className="text-[11px] text-slate-500">{r.segment_name || 'Unassigned'}</div>
          </div>
        ),
      },
      {
        key: 'points',
        header: 'Points',
        align: 'right',
        sortValue: (r) => r.loyalty_points,
        render: (r) => <span className="font-mono font-semibold">{formatNum(r.loyalty_points)}</span>,
      },
      {
        key: 'spend',
        header: 'Total Spend',
        align: 'right',
        sortValue: (r) => r.total_spend_idr,
        render: (r) => (
          <div className="text-right font-mono">
            <div>{formatIDR(r.total_spend_idr)}</div>
            <div className="text-[11px] text-slate-500">{r.visits_count} orders</div>
          </div>
        ),
      },
      {
        key: 'clv',
        header: 'Hist. Margin vs Pred. CLV',
        align: 'right',
        sortValue: (r) => r.estimated_future_clv_idr,
        render: (r) => (
          <div className="text-right font-mono text-[11px]">
            <div className="text-emerald-700 dark:text-emerald-400">
              H: {formatIDR(r.historical_contribution_idr)}
            </div>
            <div className="text-blue-700 dark:text-blue-400">
              P: {formatIDR(r.estimated_future_clv_idr)}
            </div>
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Action',
        align: 'right',
        render: (r) => (
          <button
            type="button"
            onClick={() => onOpenCustomer360(r.id)}
            className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Customer 360
          </button>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <SectionCard
          title="Customer Directory & Deduplication Control"
          subtitle="Phone (+62/08x) and email normalization prevents duplicate member profiles across POS and CRM."
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              {data.access.canManagePromos ? (
                <button
                  type="button"
                  onClick={onToggleUnmaskPii}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {unmaskPii ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {unmaskPii ? 'Mask PII' : 'Reveal PII'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 px-2 py-1 rounded border border-amber-200 dark:border-amber-900">
                  <Lock className="w-3 h-3" /> PII Masked for {data.access.actorRole}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowRegister((s) => !s)}
                className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Register / Deduplicate Customer
              </button>
            </div>
          }
        >
          {showRegister && (
            <form
              onSubmit={handleRegister}
              className="mb-4 p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
            >
              <div>
                <label className="block font-medium mb-1">Full Name *</label>
                <input
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                  placeholder="e.g. Rina Kartika"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Phone Number (Normalized +62)</label>
                <input
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  placeholder="0812-3456-7890 or +62812..."
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Email</label>
                <input
                  type="email"
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  placeholder="member@mail.id"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Referral Code (Optional, +50 pts)</label>
                <input
                  value={regForm.referral_code}
                  onChange={(e) => setRegForm({ ...regForm, referral_code: e.target.value })}
                  placeholder="REF-CUST-..."
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Preferred Outlet</label>
                <select
                  value={regForm.preferred_outlet_id}
                  onChange={(e) => setRegForm({ ...regForm, preferred_outlet_id: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {data.outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col justify-end gap-1.5">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={regForm.marketing_opt_in}
                    onChange={(e) => setRegForm({ ...regForm, marketing_opt_in: e.target.checked })}
                  />
                  <span>Explicit Marketing Opt-In (WA / Email)</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={regForm.strict_reject_duplicate}
                    onChange={(e) => setRegForm({ ...regForm, strict_reject_duplicate: e.target.checked })}
                  />
                  <span>Reject duplicate instead of merging</span>
                </label>
              </div>
              <div className="sm:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800"
                >
                  Save Customer Profile
                </button>
              </div>
            </form>
          )}

          <DataTable
            rows={data.customers}
            columns={columns}
            rowKey={(r) => r.id}
            searchPlaceholder="Search by name, code, tier, or segment..."
            searchFilter={(r, q) =>
              r.name.toLowerCase().includes(q) ||
              r.customer_code.toLowerCase().includes(q) ||
              r.tier.toLowerCase().includes(q) ||
              (r.segment_name || '').toLowerCase().includes(q)
            }
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 3: CUSTOMER 360 PROFILE & PRIVACY GOVERNANCE
  // ============================================================================
  if (page === 'customer360') {
    return (
      <div className="space-y-4">
        <SectionCard
          title="Customer 360 Inspector"
          subtitle="Unified purchase history, favorite menu items, loyalty balance, consent matrix & UU PDP data controls"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select customer for 360 inspection"
                value={selectedCustomerId}
                onChange={(e) => onSelectCustomer(Number(e.target.value))}
                className="text-xs px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {data.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customer_code} · {c.name} ({c.tier})
                  </option>
                ))}
              </select>
              {data.access.canManagePromos && (
                <button
                  type="button"
                  onClick={onToggleUnmaskPii}
                  className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1"
                >
                  {unmaskPii ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {unmaskPii ? 'Mask PII' : 'Reveal PII'}
                </button>
              )}
              {data.access.canManagePromos && c360 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleExportPortability}
                  className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
              )}
            </div>
          }
        >
          {c360Loading || !c360 ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading Customer 360 profile...</div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard
                  label="Membership & Points"
                  value={`${formatNum(c360.profile.loyalty_points)} pts`}
                  subtext={`${c360.profile.tier} · ${c360.profile.referral_code}`}
                  tone="primary"
                />
                <StatCard
                  label="Historical Contribution"
                  value={formatIDR(c360.clvSummary.historical_contribution_idr)}
                  subtext={`Spend ${formatIDR(c360.clvSummary.historical_spend_idr)} (${c360.profile.visits_count} orders)`}
                  tone="success"
                />
                <StatCard
                  label="Estimated Predictive CLV"
                  value={formatIDR(c360.clvSummary.estimated_future_clv_idr)}
                  subtext={`LTV:CAC ${c360.clvSummary.ltv_to_cac_ratio}x · ${c360.clvSummary.predicted_retention_months}M`}
                  tone="default"
                />
                <StatCard
                  label="RFM Lifecycle Segment"
                  value={c360.segment?.segment_name || 'Unassigned'}
                  subtext={
                    c360.segment
                      ? `R:${c360.segment.rfm_r_score} F:${c360.segment.rfm_f_score} M:${c360.segment.rfm_m_score} (${c360.segment.recency_days}d ago)`
                      : 'Pending RFM calculation'
                  }
                  tone="warning"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-blue-600" /> Identity & Contact
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 text-[11px]">
                    <span className="text-slate-500">Customer Code</span>
                    <span className="font-mono">{c360.profile.customer_code}</span>
                    <span className="text-slate-500">Phone</span>
                    <span className="font-mono">{c360.profile.phone_display}</span>
                    <span className="text-slate-500">Email</span>
                    <span className="font-mono truncate">{c360.profile.email_display}</span>
                    <span className="text-slate-500">Registered</span>
                    <span>{c360.profile.created_at?.slice(0, 10)}</span>
                    <span className="text-slate-500">Channel</span>
                    <span>{c360.profile.acquisition_channel}</span>
                    <span className="text-slate-500">AOV</span>
                    <span className="font-mono">{formatIDR(c360.clvSummary.aov_idr)}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Favorite Menu Items
                  </div>
                  {c360.favoriteProducts.length === 0 ? (
                    <div className="text-slate-500 text-[11px]">No completed item history yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {c360.favoriteProducts.map((p) => (
                        <div key={p.sku} className="flex items-center justify-between text-[11px]">
                          <span className="truncate font-medium">{p.product_name}</span>
                          <span className="font-mono text-slate-600 dark:text-slate-300 shrink-0">
                            {p.total_qty}x · {formatIDR(p.total_spend_idr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" /> Consent Preferences (UU PDP)
                  </div>
                  <div className="space-y-1.5">
                    {c360.consents.map((co) => (
                      <div key={co.id} className="flex items-center justify-between text-[11px]">
                        <span className="font-medium">{co.channel}</span>
                        <button
                          type="button"
                          disabled={busy || c360.profile.privacy_anonymized === 1}
                          onClick={() => handleToggleConsent(co.channel, co.consent_status)}
                          className={`px-2 py-0.5 rounded font-mono font-semibold border ${
                            co.consent_status === 'OPT_IN'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                              : 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400'
                          }`}
                        >
                          {co.consent_status}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Orders & Vouchers & Ledger summary */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <div className="font-semibold mb-2">Recent POS Orders ({c360.orders.length})</div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {c360.orders.length === 0 ? (
                      <div className="text-slate-500">No linked POS orders.</div>
                    ) : (
                      c360.orders.map((o) => (
                        <div key={o.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                          <div>
                            <span className="font-mono font-medium">{o.order_number}</span>
                            <span className="text-slate-500 ml-2">{o.channel_code} · {o.outlet_name}</span>
                          </div>
                          <div className="font-mono font-semibold">{formatIDR(o.total_idr)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                  <div className="font-semibold mb-2">Active & Issued Vouchers ({c360.vouchers.length})</div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {c360.vouchers.length === 0 ? (
                      <div className="text-slate-500">No vouchers issued to this member.</div>
                    ) : (
                      c360.vouchers.map((v) => (
                        <div key={v.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                          <div>
                            <span className="font-mono font-medium">{v.voucher_code}</span>
                            <span className="text-slate-500 ml-2">{v.voucher_type} · Exp {v.expires_at}</span>
                          </div>
                          <StatusIndicator
                            kind={v.status === 'ACTIVE' ? 'success' : 'neutral'}
                            label={`${v.status} (${v.discount_type === 'PERCENTAGE' ? `${v.discount_value}%` : formatIDR(v.discount_value)})`}
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Privacy Anonymization Box (Privileged only) */}
              {data.access.canAdminister && !c360.profile.privacy_anonymized && (
                <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-red-900 dark:text-red-300">
                        Controlled Right-to-Erasure (Anonymize PII)
                      </div>
                      <div className="text-[11px] text-red-700 dark:text-red-400">
                        Scrubs phone, email, DOB & identifiers while preserving financial & loyalty ledger audit parity.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={anonReason}
                      onChange={(e) => setAnonReason(e.target.value)}
                      className="px-2 py-1 rounded border border-red-200 dark:border-red-800 bg-white dark:bg-slate-950 text-xs w-60"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleAnonymize}
                      className="px-3 py-1.5 rounded bg-red-700 text-white font-medium hover:bg-red-800 whitespace-nowrap"
                    >
                      Anonymize Customer PII
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 4: RFM SEGMENTATION
  // ============================================================================
  return (
    <div className="space-y-4">
      <SectionCard
        title="Configurable RFM Lifecycle Segments"
        subtitle="Deterministic quintile scoring (Recency, Frequency, Monetary 1–5) mapped to 7 actionable customer cohorts."
        headerRight={
          <button
            type="button"
            disabled={busy}
            onClick={handleRecomputeRfm}
            className="px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Recompute All RFM Scores
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">Segment</th>
                <th className="py-2 px-3">R Range</th>
                <th className="py-2 px-3">F Range</th>
                <th className="py-2 px-3">M Range</th>
                <th className="py-2 px-3 text-right">Members</th>
                <th className="py-2 px-3 text-right">Cohort Spend</th>
                <th className="py-2 px-3">Recommended Playbook</th>
                <th className="py-2 pl-3 text-right">Edit Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.segments.map((s) => {
                const isEditing = editingSegId === s.id;
                return (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{s.segment_name}</div>
                      <div className="font-mono text-[10px] text-slate-500">{s.segment_code}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={segDraft.recency_min}
                            onChange={(e) => setSegDraft({ ...segDraft, recency_min: Number(e.target.value) })}
                            className="w-10 px-1 py-0.5 border rounded bg-white dark:bg-slate-950"
                          />
                          <span>–</span>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={segDraft.recency_max}
                            onChange={(e) => setSegDraft({ ...segDraft, recency_max: Number(e.target.value) })}
                            className="w-10 px-1 py-0.5 border rounded bg-white dark:bg-slate-950"
                          />
                        </div>
                      ) : (
                        `${s.recency_min}–${s.recency_max}`
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={segDraft.frequency_min}
                            onChange={(e) => setSegDraft({ ...segDraft, frequency_min: Number(e.target.value) })}
                            className="w-10 px-1 py-0.5 border rounded bg-white dark:bg-slate-950"
                          />
                          <span>–</span>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={segDraft.frequency_max}
                            onChange={(e) => setSegDraft({ ...segDraft, frequency_max: Number(e.target.value) })}
                            className="w-10 px-1 py-0.5 border rounded bg-white dark:bg-slate-950"
                          />
                        </div>
                      ) : (
                        `${s.frequency_min}–${s.frequency_max}`
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={segDraft.monetary_min}
                            onChange={(e) => setSegDraft({ ...segDraft, monetary_min: Number(e.target.value) })}
                            className="w-10 px-1 py-0.5 border rounded bg-white dark:bg-slate-950"
                          />
                          <span>–</span>
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={segDraft.monetary_max}
                            onChange={(e) => setSegDraft({ ...segDraft, monetary_max: Number(e.target.value) })}
                            className="w-10 px-1 py-0.5 border rounded bg-white dark:bg-slate-950"
                          />
                        </div>
                      ) : (
                        `${s.monetary_min}–${s.monetary_max}`
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">{s.member_count}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatIDR(s.total_monetary_idr)}</td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-300">
                      {isEditing ? (
                        <input
                          value={segDraft.auto_action}
                          onChange={(e) => setSegDraft({ ...segDraft, auto_action: e.target.value })}
                          className="w-full px-2 py-0.5 border rounded bg-white dark:bg-slate-950"
                        />
                      ) : (
                        s.auto_action
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSaveSegRule(s.id)}
                            className="px-2 py-1 rounded bg-blue-700 text-white text-[11px]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSegId(null)}
                            className="px-2 py-1 rounded border text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!data.access.canManagePromos}
                          onClick={() => {
                            setEditingSegId(s.id);
                            setSegDraft({
                              recency_min: s.recency_min,
                              recency_max: s.recency_max,
                              frequency_min: s.frequency_min,
                              frequency_max: s.frequency_max,
                              monetary_min: s.monetary_min,
                              monetary_max: s.monetary_max,
                              auto_action: s.auto_action,
                            });
                          }}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] disabled:opacity-40"
                        >
                          Configure
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
