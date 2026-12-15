import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Eye, EyeOff, Play, Shield, UserCheck, Plus } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2CustomerIntelView({ outletId, activeRole, darkMode, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'churn' | 'clv' | 'nba' | 'experiments'>('churn');
  const [unmask, setUnmask] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [expForm, setExpForm] = useState({
    campaign_name: '',
    segment_code: 'AT_RISK',
    channel: 'WHATSAPP',
    treatment_count: '100',
    holdout_count: '25',
    treatment_conv_pct: '28',
    holdout_conv_pct: '12',
    avg_order_idr: '88000',
    campaign_cost_idr: '1500000',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (outletId) qs.set('outletId', String(outletId));
      if (unmask) qs.set('unmask', 'true');
      const res = await apiFetch<any>(`/api/v1/p2/customer/overview?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load customer intelligence');
    }
  }, [outletId, unmask]);

  useEffect(() => {
    load();
  }, [load]);

  const handleScoreRun = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/customer/score', { method: 'POST' });
      setNotice(`Cohort-calibrated scoring completed: ${res.scored} customers scored (${res.highRiskCount} high/critical risk).`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scoring failed');
    } finally {
      setBusy(false);
    }
  };

  const handleInspectCustomer = async (customerId: number) => {
    try {
      const res = await apiFetch<any>(`/api/v1/p2/customer/${customerId}/360${unmask ? '?unmask=true' : ''}`);
      setSelectedCustomer(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Customer 360');
    }
  };

  const handleDecideNba = async (id: number, decision: 'APPROVED' | 'REJECTED' | 'DISPATCHED') => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/customer/nba/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setNotice(`Retention NBA #${id} marked ${decision}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expForm.campaign_name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/customer/experiments', {
        method: 'POST',
        body: JSON.stringify({
          campaign_name: expForm.campaign_name,
          segment_code: expForm.segment_code,
          channel: expForm.channel,
          treatment_count: Number(expForm.treatment_count),
          holdout_count: Number(expForm.holdout_count),
          treatment_conv_pct: Number(expForm.treatment_conv_pct),
          holdout_conv_pct: Number(expForm.holdout_conv_pct),
          avg_order_idr: Number(expForm.avg_order_idr),
          campaign_cost_idr: Number(expForm.campaign_cost_idr),
        }),
      });
      setNotice('Holdout campaign experiment logged & incremental ROMI computed.');
      setExpForm((f) => ({ ...f, campaign_name: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record experiment');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};
  const canAttemptUnmask = ['SUPER_ADMIN', 'OWNER', 'CEO', 'HR_MANAGER', 'FINANCE'].includes(activeRole);

  const churnCols: ColumnDef<any>[] = [
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => (
        <button type="button" onClick={() => handleInspectCustomer(r.customer_id)} className="text-left hover:underline">
          <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">{r.customer_name}</div>
          <div className="font-mono text-[11px] text-slate-500">{r.customer_code} · {r.cohort_label}</div>
        </button>
      ),
    },
    { key: 'recency_days', header: 'Recency / Cadence', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.recency_days}d / {r.avg_interpurchase_days}d</span> },
    { key: 'prob_7d', header: '7d Churn', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.prob_7d}%</span> },
    { key: 'prob_30d', header: '30d Churn', align: 'right', sortValue: (r) => r.prob_30d, render: (r) => <span className="font-mono tabular-nums text-xs font-semibold">{r.prob_30d}%</span> },
    { key: 'prob_60d', header: '60d / 90d', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.prob_60d}% / {r.prob_90d}%</span> },
    {
      key: 'risk_tier',
      header: 'Risk Tier',
      render: (r) => (
        <StatusIndicator
          kind={r.risk_tier === 'CRITICAL' ? 'danger' : r.risk_tier === 'HIGH' ? 'warning' : r.risk_tier === 'MEDIUM' ? 'info' : 'success'}
          label={r.risk_tier}
        />
      ),
    },
    { key: 'confidence_pct', header: 'Confidence', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.confidence_pct}%</span> },
  ];

  const clvCols: ColumnDef<any>[] = [
    { key: 'customer', header: 'Customer', render: (r) => <div className="text-xs font-semibold">{r.customer_name} <span className="font-mono text-slate-500">({r.tier})</span></div> },
    { key: 'hist_rev', header: 'Hist. Rev CLV', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.historical_revenue_clv_idr)}</span> },
    { key: 'pred_rev', header: 'Pred. Rev CLV (12M)', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.predicted_revenue_clv_idr)}</span> },
    { key: 'pred_cm', header: 'Pred. CM-CLV (12M)', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(r.predicted_cm_clv_idr)}</span> },
    { key: 'ret_clv', header: 'Retention-Adj CM', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.retention_adjusted_clv_idr)}</span> },
    { key: 'net_profit', header: 'Net Customer Profit', align: 'right', sortValue: (r) => r.net_customer_profit_idr, render: (r) => <span className="font-mono tabular-nums text-xs font-bold">{formatIDR(r.net_customer_profit_idr)}</span> },
  ];

  const nbaCols: ColumnDef<any>[] = [
    { key: 'rec_code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.rec_code}</span> },
    { key: 'customer_name', header: 'Customer / Segment', render: (r) => <div className="text-xs"><span className="font-semibold">{r.customer_name}</span> · {r.segment_code}</div> },
    { key: 'suggested_action', header: 'Next Best Action', render: (r) => <div className="text-xs max-w-md">{r.suggested_action}</div> },
    { key: 'expected_cm_idr', header: 'Expected CM', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">{formatIDR(r.expected_cm_idr)}</span> },
    { key: 'over_discount_risk', header: 'Margin Risk', render: (r) => <StatusIndicator kind={r.over_discount_risk === 'HIGH' ? 'danger' : r.over_discount_risk === 'MEDIUM' ? 'warning' : 'success'} label={r.over_discount_risk} /> },
    {
      key: 'actions',
      header: 'Approval Gate',
      render: (r) =>
        r.status === 'PENDING_APPROVAL' ? (
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={busy} onClick={() => handleDecideNba(r.id, 'APPROVED')} className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800">Approve</button>
            <button type="button" disabled={busy} onClick={() => handleDecideNba(r.id, 'REJECTED')} className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800">Reject</button>
          </div>
        ) : (
          <StatusIndicator kind={r.status === 'APPROVED' || r.status === 'DISPATCHED' ? 'success' : 'neutral'} label={r.status} />
        ),
    },
  ];

  const expCols: ColumnDef<any>[] = [
    { key: 'experiment_code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.experiment_code}</span> },
    { key: 'campaign_name', header: 'Campaign', render: (r) => <span className="text-xs font-semibold">{r.campaign_name}</span> },
    { key: 'split', header: 'Treatment vs Holdout', render: (r) => <span className="font-mono text-xs">{r.treatment_count} ({r.treatment_conv_pct}%) vs {r.holdout_count} ({r.holdout_conv_pct}%)</span> },
    { key: 'inc_gp', header: 'Incremental GP', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.incremental_gp_idr)}</span> },
    { key: 'cannib', header: 'Est. Cannib.', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.cannibalization_est_idr)}</span> },
    { key: 'romi_pct', header: 'Incremental ROMI', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">{r.romi_pct}%</span> },
  ];

  const riskChartOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 40, right: 16, top: 20, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: (data?.riskDistribution || []).map((x: any) => x.tier),
      axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 11 },
    },
    yAxis: { type: 'value' as const, axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 11 } },
    series: [
      {
        type: 'bar' as const,
        barWidth: 36,
        data: (data?.riskDistribution || []).map((x: any) => ({
          value: x.count,
          itemStyle: {
            color: x.tier === 'CRITICAL' ? '#dc2626' : x.tier === 'HIGH' ? '#d97706' : x.tier === 'MEDIUM' ? '#2563eb' : '#059669',
            borderRadius: [4, 4, 0, 0],
          },
        })),
      },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M01 · CUSTOMER INTELLIGENCE"
        title="Customer Churn Prediction & CLV Intelligence"
        subtitle="Cohort-calibrated multi-horizon churn risk (7/30/60/90d), Revenue vs Contribution-Margin CLV, Holdout ROMI experiments, and UU PDP No. 27/2022 PII masking."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canAttemptUnmask && (
              <button
                type="button"
                onClick={() => setUnmask((u) => !u)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                {unmask ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {unmask ? 'Mask PII' : 'Authorized Unmask'}
              </button>
            )}
            <button
              type="button"
              onClick={handleScoreRun}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800"
            >
              <Play className="w-3.5 h-3.5" />
              Run Cohort Scoring
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Updated" message={notice} onDismiss={() => setNotice(null)} />}

      <FeedbackBanner
        tone="info"
        title="UU PDP No. 27/2022 Privacy Safeguard"
        message={
          data?.privacyCompliance?.piiMaskedByDefault
            ? 'Customer PII (phone/email) is masked by default. Only authorized leadership roles may view unmasked records.'
            : 'Authorized PII view active — all Customer 360 accesses are logged in the immutable audit trail.'
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Customer Retention" value={formatPct(s.retentionRatePct ?? 0)} subtext={`${s.activeCustomers ?? 0} active / ${s.totalCustomers ?? 0} total`} tone="success" />
        <StatCard label="Avg 30d Churn Prob" value={formatPct(s.avgChurn30dPct ?? 0)} subtext={`${s.highCriticalChurnCount ?? 0} high/critical risk`} tone={(s.highCriticalChurnCount ?? 0) > 4 ? 'warning' : 'default'} />
        <StatCard label="Predicted Rev CLV (12M)" value={formatIDR(s.totalPredictedRevClvIdr ?? 0, true)} subtext="Gross revenue basis" tone="default" />
        <StatCard label="Predicted CM-CLV (12M)" value={formatIDR(s.totalPredictedCmClvIdr ?? 0, true)} subtext={`Ret-adj: ${formatIDR(s.totalRetentionAdjustedClvIdr ?? 0, true)}`} tone="primary" />
        <StatCard label="Retention NBA Queue" value={s.pendingNbaCount ?? 0} subtext="Pending manager approval" tone="warning" icon={<UserCheck className="w-4 h-4" />} />
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {[
          { k: 'churn', label: 'Multi-Horizon Churn Risk' },
          { k: 'clv', label: 'Revenue vs CM-CLV' },
          { k: 'nba', label: `Next Best Action (${s.pendingNbaCount ?? 0})` },
          { k: 'experiments', label: 'Campaign Holdout Experiments' },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setTab(t.k as any)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              tab === t.k
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'churn' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4">
            <SectionCard title="Churn Risk Distribution" subtitle="Cohort-calibrated tier cadence (not naive 7-day threshold)">
              <EChartBox option={riskChartOption} height={260} />
            </SectionCard>
          </div>
          <div className="lg:col-span-8">
            <SectionCard title="Customer Churn Forecasts (7d / 30d / 60d / 90d)" subtitle="Click any customer name to inspect Customer 360 timeline" noPadding>
              <DataTable rows={data?.churnPredictions || []} columns={churnCols} rowKey={(r) => r.id} pageSize={8} />
            </SectionCard>
          </div>
        </div>
      )}

      {tab === 'clv' && (
        <SectionCard title="Customer Lifetime Value: Revenue CLV vs Contribution-Margin CLV" subtitle="Retention-adjusted CLV minus CAC gives net expected customer profit" noPadding>
          <DataTable rows={data?.clvSnapshots || []} columns={clvCols} rowKey={(r) => r.id} pageSize={10} />
        </SectionCard>
      )}

      {tab === 'nba' && (
        <SectionCard title="Human-Gated Retention Recommendations" subtitle="Over-discounting guard evaluates margin risk before approval" noPadding>
          <DataTable rows={data?.nbaQueue || []} columns={nbaCols} rowKey={(r) => r.id} pageSize={10} />
        </SectionCard>
      )}

      {tab === 'experiments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4">
            <SectionCard title="Log Holdout Campaign Experiment" subtitle="Compare treatment vs randomized control holdout">
              <form onSubmit={handleCreateExperiment} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">Campaign Name</label>
                  <input required value={expForm.campaign_name} onChange={(e) => setExpForm((f) => ({ ...f, campaign_name: e.target.value }))} placeholder="e.g. Payday Combo Win-Back" className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Segment</label>
                    <select value={expForm.segment_code} onChange={(e) => setExpForm((f) => ({ ...f, segment_code: e.target.value }))} className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                      <option value="AT_RISK">AT_RISK</option>
                      <option value="CHAMPIONS">CHAMPIONS</option>
                      <option value="HIBERNATING">HIBERNATING</option>
                      <option value="POTENTIAL_LOYALIST">POTENTIAL_LOYALIST</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Channel</label>
                    <select value={expForm.channel} onChange={(e) => setExpForm((f) => ({ ...f, channel: e.target.value }))} className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                      <option value="WHATSAPP">WHATSAPP</option>
                      <option value="EMAIL">EMAIL</option>
                      <option value="APP_PUSH">APP_PUSH</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Treatment Group N</label>
                    <input type="number" value={expForm.treatment_count} onChange={(e) => setExpForm((f) => ({ ...f, treatment_count: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Holdout Group N</label>
                    <input type="number" value={expForm.holdout_count} onChange={(e) => setExpForm((f) => ({ ...f, holdout_count: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Treatment Conv %</label>
                    <input type="number" step="0.1" value={expForm.treatment_conv_pct} onChange={(e) => setExpForm((f) => ({ ...f, treatment_conv_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Holdout Conv %</label>
                    <input type="number" step="0.1" value={expForm.holdout_conv_pct} onChange={(e) => setExpForm((f) => ({ ...f, holdout_conv_pct: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Avg Order (IDR)</label>
                    <input type="number" value={expForm.avg_order_idr} onChange={(e) => setExpForm((f) => ({ ...f, avg_order_idr: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Campaign Cost (IDR)</label>
                    <input type="number" value={expForm.campaign_cost_idr} onChange={(e) => setExpForm((f) => ({ ...f, campaign_cost_idr: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                  </div>
                </div>
                <button type="submit" disabled={busy} className="w-full inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800">
                  <Plus className="w-3.5 h-3.5" /> Record Holdout Test
                </button>
              </form>
            </SectionCard>
          </div>
          <div className="lg:col-span-8">
            <SectionCard title="Campaign Holdout Experiments & Incremental ROMI" subtitle="Measures true incremental GP net of estimated cannibalization" noPadding>
              <DataTable rows={data?.experiments || []} columns={expCols} rowKey={(r) => r.id} pageSize={8} />
            </SectionCard>
          </div>
        </div>
      )}

      {selectedCustomer && (
        <SectionCard
          title={`Customer 360 Profile · ${selectedCustomer.customer?.name || ''}`}
          subtitle={`${selectedCustomer.customer?.customer_code || ''} · Phone: ${selectedCustomer.customer?.phone || 'MASKED'} · Tier: ${selectedCustomer.customer?.tier || ''}`}
          headerRight={
            <button type="button" onClick={() => setSelectedCustomer(null)} className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline">
              Close 360
            </button>
          }
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-slate-500">Loyalty Points</div>
              <div className="font-mono font-bold text-sm mt-0.5">{selectedCustomer.customer?.loyalty_points ?? 0}</div>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-slate-500">Lifetime Spend</div>
              <div className="font-mono font-bold text-sm mt-0.5">{formatIDR(selectedCustomer.customer?.total_spend_idr ?? 0)}</div>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-slate-500">Orders Recorded</div>
              <div className="font-mono font-bold text-sm mt-0.5">{selectedCustomer.orders?.length ?? 0}</div>
            </div>
            <div className="p-3 border border-slate-200 dark:border-slate-800 rounded">
              <div className="text-slate-500">Consent Status</div>
              <div className="font-semibold text-sm mt-0.5 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-emerald-600" />
                {selectedCustomer.customer?.marketing_consent ? 'OPT-IN' : 'RESTRICTED'}
              </div>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
