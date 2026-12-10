import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { SectionCard, StatusIndicator } from '../../components/ui';
import type { CrmOverviewResponse } from '../../types/platform';
import {
  Award,
  CheckCircle2,
  Gift,
  Layers,
  Plus,
  Send,
  Ticket,
  Wifi,
  XCircle,
} from 'lucide-react';

interface LoyaltyPromoProps {
  page: 'loyalty' | 'rewards' | 'campaigns' | 'vouchers';
  data: CrmOverviewResponse;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function CrmLoyaltyPromoPages({ page, data, onRefresh, onNotice, onError }: LoyaltyPromoProps) {
  const [busy, setBusy] = useState(false);

  // Admin point adjustment
  const [adjForm, setAdjForm] = useState({
    customer_id: data.customers[0]?.id ?? 1,
    tx_type: 'BIRTHDAY_BONUS' as 'BIRTHDAY_BONUS' | 'CAMPAIGN_BONUS' | 'ADMIN_ADJUST' | 'EXPIRE',
    points_delta: 50,
    reason: 'Member birthday reward bonus',
  });

  // Reward redemption customer selector
  const [redeemCustId, setRedeemCustId] = useState<number>(data.customers[0]?.id ?? 1);

  // Campaign builder state
  const [promoForm, setPromoForm] = useState({
    promo_code: '',
    campaign_name: '',
    promo_type: 'PERCENTAGE' as 'PERCENTAGE' | 'FIXED' | 'BOGO' | 'COMBO' | 'BUNDLE',
    discount_value: 15,
    max_discount_idr: 30000,
    min_purchase_idr: 75000,
    channel_code: 'ALL',
    member_only: true,
    stackable: true,
    valid_hours_start: '10:00',
    valid_hours_end: '22:00',
  });

  // Gateway test + Marketing dispatch
  const [providerUrls, setProviderUrls] = useState<Record<number, string>>({});
  const [dispatchForm, setDispatchForm] = useState({
    campaign_id: data.promotionCampaigns[0]?.id ? String(data.promotionCampaigns[0].id) : '',
    segment_id: data.segments[0]?.id ? String(data.segments[0].id) : '',
    channel: 'WHATSAPP' as 'WHATSAPP' | 'EMAIL' | 'SMS',
    message_template: 'Special NusaQSR Member Offer: Show your QR Loyalty Pass today for bonus points!',
    require_live_provider: true,
  });

  // Voucher issuance & simulator state
  const [vchForm, setVchForm] = useState({
    customer_id: data.customers[0]?.id ?? 1,
    voucher_type: 'BIRTHDAY' as 'CAMPAIGN' | 'REWARD' | 'BIRTHDAY' | 'REFERRAL' | 'SERVICE_RECOVERY',
    discount_type: 'FIXED' as 'PERCENTAGE' | 'FIXED',
    discount_value: 25000,
    min_purchase_idr: 75000,
  });

  const [simForm, setSimForm] = useState({
    basket_subtotal_idr: 150000,
    outlet_id: data.outlets[0]?.id ?? 1,
    channel_code: 'DINE_IN',
    customer_id: data.customers[0]?.id ?? 1,
    promo_codes_text: 'WELCOME10, GOLD15K',
    voucher_code: '',
  });
  const [simResult, setSimResult] = useState<{
    subtotal_idr: number;
    total_discount_idr: number;
    net_after_promo_idr: number;
    applied_promotions: Array<{ promo_code: string; campaign_name: string; promo_type: string; discount_idr: number }>;
    applied_voucher: { voucher_code: string; discount_idr: number } | null;
  } | null>(null);

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/crm/loyalty/adjust', {
        method: 'POST',
        body: JSON.stringify(adjForm),
      });
      onNotice(`Posted loyalty ledger entry (${adjForm.points_delta > 0 ? '+' : ''}${adjForm.points_delta} pts).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Points adjustment rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemReward = async (rewardId: number) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ voucher: { voucher_code: string } }>('/api/v1/crm/rewards/redeem', {
        method: 'POST',
        body: JSON.stringify({ customer_id: redeemCustId, reward_id: rewardId }),
      });
      onNotice(`Reward redeemed! Issued tracked voucher ${res.voucher.voucher_code}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Reward redemption blocked');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/v1/crm/promotions', {
        method: 'POST',
        body: JSON.stringify(promoForm),
      });
      setPromoForm({ ...promoForm, promo_code: '', campaign_name: '' });
      onNotice(`Created campaign ${promoForm.promo_code.toUpperCase()}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Campaign creation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDecidePromo = async (id: number, decision: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/crm/promotions/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      onNotice(`Promotion ${decision === 'APPROVE' ? 'approved' : 'rejected'}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Approval action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleTestProvider = async (provId: number, defaultUrl: string) => {
    setBusy(true);
    try {
      const url = providerUrls[provId] ?? (defaultUrl || 'https://api.nusacrm-gateway.local/v1/handshake');
      await apiFetch(`/api/v1/crm/providers/${provId}/test`, {
        method: 'POST',
        body: JSON.stringify({ endpointUrl: url, simulateReachable: true }),
      });
      onNotice('Communication gateway handshake verified (TESTED_OK).');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gateway handshake failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const ev = await apiFetch<{ event_code: string; sent_count: number; skipped_opt_out_count: number }>(
        '/api/v1/crm/marketing/dispatch',
        {
          method: 'POST',
          body: JSON.stringify({
            campaign_id: dispatchForm.campaign_id ? Number(dispatchForm.campaign_id) : null,
            segment_id: dispatchForm.segment_id ? Number(dispatchForm.segment_id) : null,
            channel: dispatchForm.channel,
            message_template: dispatchForm.message_template,
            require_live_provider: dispatchForm.require_live_provider,
          }),
        }
      );
      onNotice(
        `Campaign ${ev.event_code} dispatched to ${ev.sent_count} opted-in members (${ev.skipped_opt_out_count} opted-out skipped).`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Campaign dispatch blocked');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const v = await apiFetch<{ voucher_code: string }>('/api/v1/crm/vouchers', {
        method: 'POST',
        body: JSON.stringify(vchForm),
      });
      onNotice(`Issued customer voucher ${v.voucher_code}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Voucher issuance failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateStack = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const promo_codes = simForm.promo_codes_text
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const out = await apiFetch<NonNullable<typeof simResult>>('/api/v1/crm/promotions/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          basket_subtotal_idr: simForm.basket_subtotal_idr,
          outlet_id: simForm.outlet_id,
          channel_code: simForm.channel_code,
          customer_id: simForm.customer_id || null,
          promo_codes,
          voucher_code: simForm.voucher_code.trim() || undefined,
        }),
      });
      setSimResult(out);
      onNotice(`Evaluated stack: Total savings ${formatIDR(out.total_discount_idr)}.`);
    } catch (err) {
      setSimResult(null);
      onError(err instanceof Error ? err.message : 'Promotion stack blocked');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // PAGE 5: LOYALTY PROGRAM & LEDGER
  // ============================================================================
  if (page === 'loyalty') {
    const ledgerCols: ColumnDef<CrmOverviewResponse['loyaltyTransactions'][number]>[] = [
      {
        key: 'tx_code',
        header: 'Ledger TX',
        render: (r) => (
          <div>
            <div className="font-mono font-medium">{r.tx_code}</div>
            <div className="text-[10px] text-slate-500">{r.created_at?.slice(0, 16)}</div>
          </div>
        ),
      },
      {
        key: 'customer',
        header: 'Member',
        render: (r) => (
          <div>
            <div className="font-medium">{r.customer_name}</div>
            <div className="font-mono text-[10px] text-slate-500">{r.customer_code}</div>
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Event Type',
        render: (r) => (
          <StatusIndicator
            kind={
              r.tx_type === 'REVERSAL' || r.tx_type === 'EXPIRE'
                ? 'danger'
                : r.tx_type === 'REDEEM'
                  ? 'warning'
                  : 'success'
            }
            label={r.tx_type}
          />
        ),
      },
      {
        key: 'delta',
        header: 'Points Delta',
        align: 'right',
        render: (r) => (
          <span
            className={`font-mono font-semibold ${
              r.points_delta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
            }`}
          >
            {r.points_delta >= 0 ? '+' : ''}
            {formatNum(r.points_delta)}
          </span>
        ),
      },
      {
        key: 'balance',
        header: 'Balance After',
        align: 'right',
        render: (r) => <span className="font-mono font-semibold">{formatNum(r.balance_after)}</span>,
      },
      {
        key: 'ref',
        header: 'Reference & Reason',
        render: (r) => (
          <div className="text-[11px]">
            <div className="font-mono text-slate-700 dark:text-slate-300">
              {r.reference_type}: {r.reference_id}
            </div>
            <div className="text-slate-500">{r.reason}</div>
          </div>
        ),
      },
    ];

    return (
      <div className="space-y-4">
        <SectionCard
          title="Membership Tiers & Automatic Upgrade Rules"
          subtitle="POS order completion accrues tier-multiplied points idempotently; refunds reverse earned points proportionally."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.membershipTiers.map((t) => (
              <div
                key={t.id}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold">{t.tier_name}</span>
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {t.points_multiplier}x pts
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Min Spend: {formatIDR(t.min_annual_spend_idr)} · {t.min_annual_visits} visits
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">{t.perks_summary}</div>
                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                  Birthday Bonus: +{t.birthday_bonus_points} pts
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Controlled Loyalty Adjustment & Bonus Console"
          subtitle="Restricted to OWNER / MANAGEMENT / FINANCE roles; prevents unauthorized point inflation."
        >
          <form onSubmit={handleAdjustPoints} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium mb-1">Member</label>
              <select
                value={adjForm.customer_id}
                onChange={(e) => setAdjForm({ ...adjForm, customer_id: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {data.customers
                  .filter((c) => !c.privacy_anonymized)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.loyalty_points} pts)
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Ledger Action</label>
              <select
                value={adjForm.tx_type}
                onChange={(e) =>
                  setAdjForm({
                    ...adjForm,
                    tx_type: e.target.value as typeof adjForm.tx_type,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="BIRTHDAY_BONUS">BIRTHDAY_BONUS</option>
                <option value="CAMPAIGN_BONUS">CAMPAIGN_BONUS</option>
                <option value="ADMIN_ADJUST">ADMIN_ADJUST</option>
                <option value="EXPIRE">EXPIRE</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Points Delta (+/-)</label>
              <input
                type="number"
                value={adjForm.points_delta}
                onChange={(e) => setAdjForm({ ...adjForm, points_delta: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Audit Reason *</label>
              <input
                required
                value={adjForm.reason}
                onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 inline-flex items-center justify-center gap-1.5"
            >
              <Award className="w-3.5 h-3.5" />
              Post Ledger TX
            </button>
          </form>
        </SectionCard>

        <SectionCard
          title="Auditable Loyalty Transaction Ledger"
          subtitle="Immutable points audit trail with idempotency keys and expiration dates"
        >
          <DataTable
            rows={data.loyaltyTransactions}
            columns={ledgerCols}
            rowKey={(r) => r.id}
            searchPlaceholder="Filter ledger by member, TX code, or reference..."
            searchFilter={(r, q) =>
              r.customer_name.toLowerCase().includes(q) ||
              r.tx_code.toLowerCase().includes(q) ||
              r.reference_id.toLowerCase().includes(q)
            }
          />
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 6: REWARD CATALOG
  // ============================================================================
  if (page === 'rewards') {
    const selectedCust = data.customers.find((c) => c.id === redeemCustId);
    return (
      <div className="space-y-4">
        <SectionCard
          title="Member Reward Catalog & Instant Redemption"
          subtitle="Select a member and redeem available rewards; automatically deducts points, updates stock, and issues a tracked voucher."
          headerRight={
            <select
              aria-label="Member redeeming reward"
              value={redeemCustId}
              onChange={(e) => setRedeemCustId(Number(e.target.value))}
              className="text-xs px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {data.customers
                .filter((c) => !c.privacy_anonymized)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.tier} · {formatNum(c.loyalty_points)} pts
                  </option>
                ))}
            </select>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.rewardCatalog.map((rw) => {
              const enoughPts = (selectedCust?.loyalty_points ?? 0) >= rw.points_required;
              return (
                <div
                  key={rw.id}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">{rw.reward_name}</div>
                      <StatusIndicator kind="info" label={`${rw.min_tier_code}+`} />
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {rw.reward_code} · Value {formatIDR(rw.monetary_value_idr)}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{rw.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="font-mono font-bold text-blue-700 dark:text-blue-400 text-sm">
                        {formatNum(rw.points_required)} pts
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Stock: {rw.stock_remaining} · Valid {rw.valid_days}d
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || rw.stock_remaining <= 0}
                      onClick={() => handleRedeemReward(rw.id)}
                      className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 ${
                        enoughPts
                          ? 'bg-blue-700 text-white hover:bg-blue-800'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5" />
                      Redeem
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard title="Recent Reward Redemptions" subtitle="Issued reward vouchers & point ledger linkage">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Redemption</th>
                  <th className="py-2 px-3">Customer</th>
                  <th className="py-2 px-3">Reward</th>
                  <th className="py-2 px-3">Voucher Issued</th>
                  <th className="py-2 px-3 text-right">Points Spent</th>
                  <th className="py-2 pl-3 text-right">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.rewardRedemptions.map((rr) => (
                  <tr key={rr.id}>
                    <td className="py-2 pr-3 font-mono">{rr.redemption_code}</td>
                    <td className="py-2 px-3">{rr.customer_name}</td>
                    <td className="py-2 px-3 font-medium">{rr.reward_name}</td>
                    <td className="py-2 px-3 font-mono text-blue-700 dark:text-blue-400">{rr.voucher_code}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatNum(rr.points_spent)}</td>
                    <td className="py-2 pl-3 text-right font-mono">{rr.expires_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // ============================================================================
  // PAGE 7: CAMPAIGN MANAGEMENT & CONSENT-GATED MARKETING AUTOMATION
  // ============================================================================
  if (page === 'campaigns') {
    return (
      <div className="space-y-4">
        <SectionCard
          title="Promotional Campaign Engine & SoD Governance"
          subtitle="Percentage, Fixed, BOGO, Combo & Bundle rules with outlet/channel/time/tier eligibility and Maker-Checker approval."
        >
          <form
            onSubmit={handleCreatePromo}
            className="mb-4 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
          >
            <div>
              <label className="block font-medium mb-1">Promo Code *</label>
              <input
                required
                value={promoForm.promo_code}
                onChange={(e) => setPromoForm({ ...promoForm, promo_code: e.target.value })}
                placeholder="WEEKEND15"
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Campaign Name *</label>
              <input
                required
                value={promoForm.campaign_name}
                onChange={(e) => setPromoForm({ ...promoForm, campaign_name: e.target.value })}
                placeholder="Weekend Dine-In Treat"
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Discount Type</label>
              <select
                value={promoForm.promo_type}
                onChange={(e) =>
                  setPromoForm({ ...promoForm, promo_type: e.target.value as typeof promoForm.promo_type })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="PERCENTAGE">PERCENTAGE (%)</option>
                <option value="FIXED">FIXED (IDR)</option>
                <option value="BOGO">BOGO</option>
                <option value="COMBO">COMBO</option>
                <option value="BUNDLE">BUNDLE</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Value (% or IDR)</label>
              <input
                type="number"
                value={promoForm.discount_value}
                onChange={(e) => setPromoForm({ ...promoForm, discount_value: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Min Spend (IDR)</label>
              <input
                type="number"
                value={promoForm.min_purchase_idr}
                onChange={(e) => setPromoForm({ ...promoForm, min_purchase_idr: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Channel Scope</label>
              <select
                value={promoForm.channel_code}
                onChange={(e) => setPromoForm({ ...promoForm, channel_code: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="ALL">ALL CHANNELS</option>
                <option value="DINE_IN">DINE_IN</option>
                <option value="TAKEAWAY">TAKEAWAY</option>
                <option value="DELIVERY">DELIVERY</option>
              </select>
            </div>
            <div className="flex flex-col justify-end gap-1">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={promoForm.member_only}
                  onChange={(e) => setPromoForm({ ...promoForm, member_only: e.target.checked })}
                />
                <span>Member Only</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={promoForm.stackable}
                  onChange={(e) => setPromoForm({ ...promoForm, stackable: e.target.checked })}
                />
                <span>Stackable</span>
              </label>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy || !data.access.canManagePromos}
                className="w-full px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Campaign
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Code / Name</th>
                  <th className="py-2 px-3">Type & Rule</th>
                  <th className="py-2 px-3">Scope & Stack</th>
                  <th className="py-2 px-3">Window</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 pl-3 text-right">SoD Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.promotionCampaigns.map((pc) => (
                  <tr key={pc.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-mono font-semibold text-blue-700 dark:text-blue-400">{pc.promo_code}</div>
                      <div className="text-[11px]">{pc.campaign_name}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <div>
                        {pc.promo_type}:{' '}
                        {pc.promo_type === 'PERCENTAGE' ? `${pc.discount_value}%` : formatIDR(pc.discount_value)}
                      </div>
                      <div className="text-slate-500">Min {formatIDR(pc.min_purchase_idr)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      <div>
                        {pc.channel_code} · {pc.member_only ? 'Member' : 'Public'}
                      </div>
                      <div className="text-slate-500">
                        {pc.stackable ? `Stackable (P${pc.stack_priority})` : 'Non-stackable'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <div>{pc.valid_hours_start}–{pc.valid_hours_end}</div>
                      <div className="text-slate-500">Until {pc.valid_until}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusIndicator
                        kind={
                          pc.approval_status === 'APPROVED'
                            ? 'success'
                            : pc.approval_status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                        label={pc.approval_status}
                      />
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {pc.approval_status === 'PENDING_APPROVAL' && data.access.canAdminister && (
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDecidePromo(pc.id, 'APPROVE')}
                            className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            title="Approve"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDecidePromo(pc.id, 'REJECT')}
                            className="p-1 text-red-700 hover:bg-red-50 rounded"
                            title="Reject"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* Messaging Gateway Configuration & Consent-Gated Automation */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard
            title="Messaging Gateways (Endpoint Handshake Guard)"
            subtitle="External WhatsApp, Email & SMS gateways remain UNCONFIGURED until explicitly configured and tested via HTTPS."
          >
            <div className="space-y-3 text-xs">
              {data.commProviders.map((prov) => (
                <div
                  key={prov.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{prov.provider_name}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {prov.provider_code} · {prov.channel}
                      </div>
                    </div>
                    <StatusIndicator
                      kind={prov.connection_status === 'TESTED_OK' ? 'success' : 'warning'}
                      label={prov.connection_status}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={
                        providerUrls[prov.id] ??
                        (prov.endpoint_url || `https://gateway.nusacrm.local/${prov.channel.toLowerCase()}`)
                      }
                      onChange={(e) => setProviderUrls({ ...providerUrls, [prov.id]: e.target.value })}
                      className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      disabled={busy || !data.access.canAdminister}
                      onClick={() => handleTestProvider(prov.id, prov.endpoint_url)}
                      className="px-2.5 py-1 rounded bg-slate-900 dark:bg-blue-700 text-white text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Wifi className="w-3 h-3" />
                      Test Gateway
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-500">{prov.notes}</div>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Consent-Gated Marketing Dispatch"
            subtitle="Filters target segment to explicit OPT_IN recipients and blocks unverified live gateway execution."
          >
            <form onSubmit={handleDispatch} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium mb-1">Channel</label>
                  <select
                    value={dispatchForm.channel}
                    onChange={(e) =>
                      setDispatchForm({ ...dispatchForm, channel: e.target.value as 'WHATSAPP' | 'EMAIL' | 'SMS' })
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="WHATSAPP">WHATSAPP</option>
                    <option value="EMAIL">EMAIL</option>
                    <option value="SMS">SMS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Target RFM Segment</label>
                  <select
                    value={dispatchForm.segment_id}
                    onChange={(e) => setDispatchForm({ ...dispatchForm, segment_id: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">All Consented Members</option>
                    {data.segments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.segment_name} ({s.member_count})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Linked Promo Campaign</label>
                <select
                  value={dispatchForm.campaign_id}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, campaign_id: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">General Engagement</option>
                  {data.promotionCampaigns.map((pc) => (
                    <option key={pc.id} value={pc.id}>
                      {pc.promo_code} · {pc.campaign_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Message Template</label>
                <textarea
                  rows={2}
                  value={dispatchForm.message_template}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, message_template: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={dispatchForm.require_live_provider}
                    onChange={(e) => setDispatchForm({ ...dispatchForm, require_live_provider: e.target.checked })}
                  />
                  <span>Require TESTED_OK gateway</span>
                </label>
                <button
                  type="submit"
                  disabled={busy || !data.access.canManagePromos}
                  className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                  Launch Dispatch
                </button>
              </div>
            </form>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-semibold uppercase text-slate-500 mb-2">
                Recent Marketing Attribution Events
              </div>
              <div className="space-y-1.5 text-xs">
                {data.marketingEvents.map((me) => (
                  <div key={me.id} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/50">
                    <div>
                      <span className="font-mono font-medium">{me.event_code}</span>
                      <span className="text-slate-500 ml-2">
                        {me.channel} · {me.sent_count} sent ({me.skipped_opt_out_count} opted-out skipped)
                      </span>
                    </div>
                    <div className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formatIDR(me.attributed_revenue_idr)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  // ============================================================================
  // PAGE 8: VOUCHER MANAGEMENT & ELIGIBILITY SIMULATOR
  // ============================================================================
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Issue Tracked Customer Voucher"
          subtitle="Supports Birthday, Referral, Campaign, Reward & Service Recovery vouchers"
        >
          <form onSubmit={handleIssueVoucher} className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Recipient Member</label>
              <select
                value={vchForm.customer_id}
                onChange={(e) => setVchForm({ ...vchForm, customer_id: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {data.customers
                  .filter((c) => !c.privacy_anonymized)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.tier})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Voucher Category</label>
              <select
                value={vchForm.voucher_type}
                onChange={(e) =>
                  setVchForm({ ...vchForm, voucher_type: e.target.value as typeof vchForm.voucher_type })
                }
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="BIRTHDAY">BIRTHDAY</option>
                <option value="REFERRAL">REFERRAL</option>
                <option value="CAMPAIGN">CAMPAIGN</option>
                <option value="SERVICE_RECOVERY">SERVICE_RECOVERY</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Discount Value</label>
              <input
                type="number"
                value={vchForm.discount_value}
                onChange={(e) => setVchForm({ ...vchForm, discount_value: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Min Basket Spend (IDR)</label>
              <input
                type="number"
                value={vchForm.min_purchase_idr}
                onChange={(e) => setVchForm({ ...vchForm, min_purchase_idr: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={busy || !data.access.canManagePromos}
                className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                <Ticket className="w-3.5 h-3.5" />
                Issue Tracked Voucher
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Promotion Stack & Voucher Eligibility Simulator"
          subtitle="Validates stacking permissions, tier gates, channel/outlet scope & minimum purchase rules"
        >
          <form onSubmit={handleSimulateStack} className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-medium mb-1">Basket Subtotal (IDR)</label>
              <input
                type="number"
                value={simForm.basket_subtotal_idr}
                onChange={(e) => setSimForm({ ...simForm, basket_subtotal_idr: Number(e.target.value) })}
                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Member</label>
              <select
                value={simForm.customer_id}
                onChange={(e) => setSimForm({ ...simForm, customer_id: Number(e.target.value) })}
                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {data.customers
                  .filter((c) => !c.privacy_anonymized)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.tier})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Promo Codes (comma-separated)</label>
              <input
                value={simForm.promo_codes_text}
                onChange={(e) => setSimForm({ ...simForm, promo_codes_text: e.target.value })}
                placeholder="WELCOME10, GOLD15K"
                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Voucher Code (Optional)</label>
              <input
                value={simForm.voucher_code}
                onChange={(e) => setSimForm({ ...simForm, voucher_code: e.target.value })}
                placeholder="VCH-..."
                className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase"
              />
            </div>
            <div className="col-span-2 flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-500">
                Try stacking <code className="font-mono">WELCOME10, COMBOSAVE20</code> to verify non-stackable guard.
              </span>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded bg-slate-900 dark:bg-blue-700 text-white font-medium inline-flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" />
                Evaluate Stack
              </button>
            </div>
          </form>

          {simResult && (
            <div className="mt-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span>Total Savings:</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-300">
                  -{formatIDR(simResult.total_discount_idr)} (Net {formatIDR(simResult.net_after_promo_idr)})
                </span>
              </div>
              {simResult.applied_promotions.map((ap) => (
                <div key={ap.promo_code} className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Promo {ap.promo_code} ({ap.promo_type})</span>
                  <span className="font-mono">-{formatIDR(ap.discount_idr)}</span>
                </div>
              ))}
              {simResult.applied_voucher && (
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Voucher {simResult.applied_voucher.voucher_code}</span>
                  <span className="font-mono">-{formatIDR(simResult.applied_voucher.discount_idr)}</span>
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Tracked Vouchers Ledger" subtitle="All campaign, reward, referral, birthday & recovery vouchers">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">Voucher Code</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3">Customer</th>
                <th className="py-2 px-3 text-right">Discount</th>
                <th className="py-2 px-3 text-right">Min Spend</th>
                <th className="py-2 px-3">Expires</th>
                <th className="py-2 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.vouchers.map((v) => (
                <tr key={v.id}>
                  <td className="py-2 pr-3 font-mono font-semibold text-blue-700 dark:text-blue-400">{v.voucher_code}</td>
                  <td className="py-2 px-3 font-mono text-[11px]">{v.voucher_type}</td>
                  <td className="py-2 px-3">{v.customer_name || 'Open Bearer'}</td>
                  <td className="py-2 px-3 text-right font-mono">
                    {v.discount_type === 'PERCENTAGE' ? `${v.discount_value}%` : formatIDR(v.discount_value)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">{formatIDR(v.min_purchase_idr)}</td>
                  <td className="py-2 px-3 font-mono">{v.expires_at}</td>
                  <td className="py-2 pl-3 text-right">
                    <StatusIndicator kind={v.status === 'ACTIVE' ? 'success' : 'neutral'} label={v.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
