import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { ShieldAlert, ScanSearch } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2FraudIntelView({ outletId, darkMode, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p2/fraud/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load fraud & anomaly intelligence');
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleScan = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/fraud/scan', {
        method: 'POST',
        body: JSON.stringify({ outlet_id: outletId }),
      });
      setNotice(`Cross-6-domain scan finished: ${res.workforceAlertsCreated ?? 0} new workforce correlation alert(s) logged.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Anomaly scan failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCaseTransition = async (caseId: number, nextStatus: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/fraud/cases/${caseId}/transition`, {
        method: 'PATCH',
        body: JSON.stringify({
          next_status: nextStatus,
          resolution_notes: `Reviewed under human-in-the-loop protocol -> ${nextStatus}`,
        }),
      });
      setNotice(`Investigation case #${caseId} transitioned to ${nextStatus}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Case transition failed');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  const domainChart = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 40, right: 16, top: 20, bottom: 32 },
    xAxis: {
      type: 'category' as const,
      data: (data?.domainBreakdown || []).map((d: any) => d.domain),
      axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 10 },
    },
    yAxis: { type: 'value' as const, axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 11 } },
    series: [
      {
        name: 'Alerts',
        type: 'bar' as const,
        barWidth: 28,
        itemStyle: { color: '#b45309', borderRadius: [4, 4, 0, 0] },
        data: (data?.domainBreakdown || []).map((d: any) => d.count),
      },
    ],
  };

  const caseCols: ColumnDef<any>[] = [
    { key: 'case_code', header: 'Case Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.case_code}</span> },
    { key: 'alert', header: 'Signal Category', render: (r) => <div className="text-xs">{r.rule_code || r.category || 'ANOMALY'} · Priority {r.priority}</div> },
    { key: 'assigned', header: 'Investigator', render: (r) => <span className="text-xs">{r.assigned_investigator || 'Unassigned'}</span> },
    {
      key: 'status',
      header: 'Workflow Status',
      render: (r) => (
        <StatusIndicator
          kind={r.status === 'RESOLVED' ? 'success' : r.status === 'FALSE_POSITIVE' ? 'neutral' : r.status === 'ESCALATED' ? 'danger' : 'warning'}
          label={r.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Human Audit Actions',
      render: (r) =>
        !['RESOLVED', 'FALSE_POSITIVE'].includes(r.status) ? (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={busy} onClick={() => handleCaseTransition(r.id, 'UNDER_INVESTIGATION')} className="px-2 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded">Investigate</button>
            <button type="button" disabled={busy} onClick={() => handleCaseTransition(r.id, 'RESOLVED')} className="px-2 py-0.5 text-[11px] bg-emerald-700 text-white rounded">Resolve</button>
            <button type="button" disabled={busy} onClick={() => handleCaseTransition(r.id, 'FALSE_POSITIVE')} className="px-2 py-0.5 text-[11px] bg-slate-700 text-white rounded">False Positive</button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">Closed</span>
        ),
    },
  ];

  const alertCols: ColumnDef<any>[] = [
    { key: 'alert_code', header: 'Alert', render: (r) => <span className="font-mono text-xs">{r.alert_code}</span> },
    { key: 'category', header: 'Domain', render: (r) => <span className="text-xs font-semibold">{r.category}</span> },
    { key: 'explanation_summary', header: 'Statistical Signal Summary', render: (r) => <div className="text-xs max-w-md">{r.explanation_summary}</div> },
    { key: 'risk_score', header: 'Risk Score', align: 'right', sortValue: (r) => r.risk_score, render: (r) => <span className="font-mono tabular-nums text-xs font-bold">{r.risk_score}/100</span> },
    { key: 'zscore', header: 'Z-Score', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.statistical_zscore ?? '—'}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M04 · RISK & ANOMALY INTELLIGENCE"
        title="Advanced Fraud, Anomaly & Risk Intelligence"
        subtitle="Cross-6-domain statistical scan covering POS, Inventory, Procurement, Finance/GL, Workforce overtime, and Access security."
        actions={
          <button
            type="button"
            onClick={handleScan}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800"
          >
            <ScanSearch className="w-3.5 h-3.5" /> Run Cross-Domain Anomaly Scan
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" title="Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Scan Complete" message={notice} onDismiss={() => setNotice(null)} />}

      <FeedbackBanner
        tone="warning"
        title="Statistical Correlation Safeguard"
        message={data?.safeguardNotice || 'Anomalies are statistical correlation signals requiring human verification — never automatic penalties or POS blocks.'}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Alerts Tracked" value={s.totalAlerts ?? 0} subtext={`Avg risk score ${s.avgRiskScore ?? 0}/100`} tone="default" icon={<ShieldAlert className="w-4 h-4" />} />
        <StatCard label="Open Investigation Cases" value={s.openCases ?? 0} subtext={`${s.resolvedCases ?? 0} resolved/escalated`} tone={(s.openCases ?? 0) > 0 ? 'warning' : 'success'} />
        <StatCard label="False Positive Rate" value={formatPct(s.falsePositiveRatePct ?? 0)} subtext={`${s.falsePositiveCount ?? 0} cleared cases`} tone="primary" />
        <StatCard label="Est. Risk Exposure" value={formatIDR(s.estFinancialExposureIdr ?? 0, true)} subtext="Unresolved deviation value" tone="danger" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <SectionCard title="Alerts Across 6 Enterprise Domains" subtitle="POS · Inventory · Procurement · Finance · Workforce · Access">
            <EChartBox option={domainChart} height={260} />
          </SectionCard>
        </div>
        <div className="lg:col-span-7">
          <SectionCard title="Investigation Case Lifecycle Queue" subtitle="DETECTED -> UNDER_INVESTIGATION -> RESOLVED / FALSE_POSITIVE" noPadding>
            <DataTable rows={data?.cases || []} columns={caseCols} rowKey={(r) => r.id} pageSize={6} />
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Detected Anomaly Signals & Baseline Deviations" noPadding>
        <DataTable rows={data?.alerts || []} columns={alertCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>
    </div>
  );
}
