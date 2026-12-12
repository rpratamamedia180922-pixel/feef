import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  FraudAlertRow,
  FraudDataScope,
  FraudLiveFeedRow,
  FraudOverviewResponse,
  UserRole,
} from '../../types/platform';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { FeedbackBanner, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { Activity, RefreshCw, ShieldAlert } from 'lucide-react';

export interface FraudPageProps {
  overview: FraudOverviewResponse;
  scope: FraudDataScope;
  outletId: number | null;
  darkMode: boolean;
  activeRole: UserRole;
  onRefresh: () => void;
  onOpenCase: (caseId: number) => void;
}

export function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function severityKind(sev: string): 'danger' | 'warning' | 'info' | 'neutral' | 'success' {
  if (sev === 'CRITICAL') return 'danger';
  if (sev === 'HIGH') return 'warning';
  if (sev === 'MEDIUM') return 'info';
  return 'neutral';
}

export function caseStatusKind(st: string): 'danger' | 'warning' | 'info' | 'neutral' | 'success' {
  if (st === 'ESCALATED') return 'danger';
  if (st === 'NEW') return 'warning';
  if (st === 'UNDER_REVIEW' || st === 'EVIDENCE_COLLECTED') return 'info';
  if (st === 'RESOLVED') return 'success';
  return 'neutral';
}

// ============================================================================
// PAGE 01 · RISK OVERVIEW (7 KPIs + 6 VISUALIZATIONS)
// ============================================================================
export function FraudRiskOverviewPage({ overview, darkMode, onOpenCase }: FraudPageProps) {
  const { kpis, charts } = overview;

  const trendOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Alert Count', 'Avg Risk Score'], top: 0 },
      grid: { left: 48, right: 48, top: 34, bottom: 26 },
      xAxis: {
        type: 'category' as const,
        data: charts.riskTrendSeries.map((d) => d.date),
      },
      yAxis: [
        { type: 'value' as const, name: 'Alerts', minInterval: 1 },
        { type: 'value' as const, name: 'Risk Score', min: 0, max: 100 },
      ],
      series: [
        {
          name: 'Alert Count',
          type: 'bar' as const,
          barMaxWidth: 24,
          itemStyle: { color: '#2563eb' },
          data: charts.riskTrendSeries.map((d) => d.alertCount),
        },
        {
          name: 'Avg Risk Score',
          type: 'line' as const,
          yAxisIndex: 1,
          smooth: true,
          itemStyle: { color: '#dc2626' },
          data: charts.riskTrendSeries.map((d) => d.avgRiskScore),
        },
      ],
    }),
    [charts.riskTrendSeries]
  );

  const severityOption = useMemo(
    () => ({
      tooltip: { trigger: 'item' as const },
      legend: { bottom: 0 },
      series: [
        {
          name: 'Alert Severity',
          type: 'pie' as const,
          radius: ['46%', '72%'],
          center: ['50%', '44%'],
          itemStyle: { borderRadius: 4, borderWidth: 1, borderColor: darkMode ? '#0f172a' : '#ffffff' },
          label: { show: true, formatter: '{b}: {c}' },
          data: charts.severityDistribution.map((s) => ({
            name: s.severity,
            value: s.count,
            itemStyle: {
              color:
                s.severity === 'CRITICAL'
                  ? '#dc2626'
                  : s.severity === 'HIGH'
                    ? '#d97706'
                    : s.severity === 'MEDIUM'
                      ? '#2563eb'
                      : '#64748b',
            },
          })),
        },
      ],
    }),
    [charts.severityDistribution, darkMode]
  );

  const outletRankOption = useMemo(
    () => ({
      tooltip: {
        trigger: 'axis' as const,
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const p = arr[0] as { dataIndex?: number } | undefined;
          const row = charts.outletRiskRanking[p?.dataIndex ?? 0];
          if (!row) return '';
          return `<strong>${escHtml(row.name)}</strong><br/>Risk Index: ${row.compositeRiskIndex}<br/>Open Alerts: ${row.openAlerts} (Critical: ${row.criticalAlerts})<br/>Max Alert Score: ${row.maxRiskScore}`;
        },
      },
      grid: { left: 120, right: 24, top: 18, bottom: 26 },
      xAxis: { type: 'value' as const, name: 'Composite Risk Index' },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: charts.outletRiskRanking.map((o) => o.name),
      },
      series: [
        {
          name: 'Composite Risk Index',
          type: 'bar' as const,
          barMaxWidth: 20,
          data: charts.outletRiskRanking.map((o) => ({
            value: o.compositeRiskIndex,
            itemStyle: {
              color: o.criticalAlerts > 0 ? '#dc2626' : o.openAlerts > 0 ? '#d97706' : '#059669',
            },
          })),
        },
      ],
    }),
    [charts.outletRiskRanking]
  );

  const heatmapOption = useMemo(() => {
    const outletNames = Array.from(new Set(charts.categoryHeatmap.map((h) => h.outletName)));
    const cats = ['POS', 'CASH', 'INVENTORY', 'ACCESS', 'FINANCIAL'];
    const dataPoints = charts.categoryHeatmap.map((h) => [
      cats.indexOf(h.category),
      outletNames.indexOf(h.outletName),
      h.maxScore > 0 ? h.maxScore : h.alertCount,
    ]);
    return {
      tooltip: {
        position: 'top' as const,
        formatter: (params: unknown) => {
          const p = params as { value?: [number, number, number] };
          const cIdx = p.value?.[0] ?? 0;
          const oIdx = p.value?.[1] ?? 0;
          const cell = charts.categoryHeatmap.find(
            (h) => h.category === cats[cIdx] && h.outletName === outletNames[oIdx]
          );
          if (!cell) return '';
          return `${escHtml(cell.outletName)} · ${escHtml(cell.category)}<br/>Alerts: ${cell.alertCount} · Max Risk Score: ${cell.maxScore}`;
        },
      },
      grid: { left: 118, right: 20, top: 16, bottom: 40 },
      xAxis: { type: 'category' as const, data: cats, splitArea: { show: true } },
      yAxis: { type: 'category' as const, data: outletNames, splitArea: { show: true } },
      visualMap: {
        min: 0,
        max: 100,
        calculable: false,
        orient: 'horizontal' as const,
        left: 'center',
        bottom: 0,
        itemWidth: 12,
        itemHeight: 110,
        inRange: { color: [darkMode ? '#1e293b' : '#f1f5f9', '#fbbf24', '#ea580c', '#dc2626'] },
      },
      series: [
        {
          name: 'Risk Intensity',
          type: 'heatmap' as const,
          data: dataPoints,
          label: {
            show: true,
            formatter: (p: unknown) => {
              const v = (p as { value?: unknown }).value;
              return Array.isArray(v) && v[2] !== undefined ? String(Math.round(Number(v[2]))) : '0';
            },
          },
        },
      ],
    };
  }, [charts.categoryHeatmap, darkMode]);

  const agingOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 42, right: 16, top: 20, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: charts.investigationAging.map((b) => b.bucket),
      },
      yAxis: { type: 'value' as const, minInterval: 1 },
      series: [
        {
          name: 'Open Cases',
          type: 'bar' as const,
          barMaxWidth: 32,
          data: charts.investigationAging.map((b, i) => ({
            value: b.count,
            itemStyle: { color: i >= 2 ? '#dc2626' : i === 1 ? '#d97706' : '#2563eb' },
          })),
        },
      ],
    }),
    [charts.investigationAging]
  );

  const alertCols: ColumnDef<FraudAlertRow>[] = [
    {
      key: 'code',
      header: 'Alert / Case',
      sortValue: (r) => r.alert_code,
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{r.alert_code}</div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {r.case_code || 'Unassigned'} · {r.rule_code}
          </div>
        </div>
      ),
    },
    {
      key: 'domain',
      header: 'Domain & Outlet',
      sortValue: (r) => r.category,
      render: (r) => (
        <div>
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">{r.category}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{r.outlet_name || 'HQ / Consolidated'}</div>
        </div>
      ),
    },
    {
      key: 'severity',
      header: 'Severity',
      sortValue: (r) => r.severity,
      render: (r) => <StatusIndicator kind={severityKind(r.severity)} label={r.severity} />,
    },
    {
      key: 'score',
      header: 'Risk Score',
      align: 'right',
      sortValue: (r) => r.risk_score,
      render: (r) => (
        <div>
          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{r.risk_score.toFixed(1)} / 100</div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Conf {r.confidence_pct}% · {r.statistical_zscore.toFixed(2)}σ
          </div>
        </div>
      ),
    },
    {
      key: 'summary',
      header: 'Signal Summary (Masked Actor)',
      render: (r) => (
        <div className="max-w-md">
          <div className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2">{r.explanation_summary}</div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">Actor: {r.actor_reference_masked}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      render: (r) => <StatusIndicator kind={caseStatusKind(r.status)} label={r.status} />,
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) =>
        r.case_id ? (
          <button
            type="button"
            onClick={() => onOpenCase(r.case_id!)}
            className="min-h-[30px] px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Investigate
          </button>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <FeedbackBanner
        tone="info"
        title="Internal Control & Risk Indicator Policy"
        message={overview.nonAccusationNotice}
      />

      {/* 7 Required KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <StatCard
          label="Open Alerts"
          value={formatNum(kpis.openAlerts)}
          subtext={`of ${kpis.totalAlerts} total signals`}
          tone={kpis.openAlerts > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Critical Alerts"
          value={formatNum(kpis.criticalAlerts)}
          subtext="P1 immediate review"
          tone={kpis.criticalAlerts > 0 ? 'danger' : 'success'}
        />
        <StatCard
          label="Cash Variance"
          value={formatIDR(kpis.cashVarianceIdr)}
          subtext="Sessions & shift closes"
          tone={kpis.cashVarianceIdr > 50000 ? 'warning' : 'default'}
        />
        <StatCard
          label="Suspicious Refunds"
          value={formatIDR(kpis.suspiciousRefundsIdr)}
          subtext="Cash / threshold refunds"
          tone={kpis.suspiciousRefundsIdr > 100000 ? 'warning' : 'default'}
        />
        <StatCard
          label="Unusual Discounts"
          value={formatIDR(kpis.unusualDiscountsIdr)}
          subtext=">=10% order subtotal"
        />
        <StatCard
          label="Inventory Exceptions"
          value={formatNum(kpis.inventoryExceptionsCount)}
          subtext="Neg stock, high waste/adj"
          tone={kpis.inventoryExceptionsCount > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Avg Investigation Time"
          value={`${kpis.avgInvestigationHours}h`}
          subtext={`${kpis.resolvedCount} resolved · ${kpis.falsePositiveCount} FP`}
        />
      </div>

      {/* Visualizations Row 1: Risk Trend + Severity Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard title="Risk Trend Over Time" subtitle="Daily detected signal volume & average explainable risk score">
            <EChartBox option={trendOption} darkMode={darkMode} height={260} />
          </SectionCard>
        </div>
        <SectionCard title="Alert Severity Distribution" subtitle="Stratified by CRITICAL / HIGH / MEDIUM / LOW">
          <EChartBox option={severityOption} darkMode={darkMode} height={260} />
        </SectionCard>
      </div>

      {/* Visualizations Row 2: Outlet Risk Ranking + Risk Category Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Outlet Risk Ranking" subtitle="Composite risk exposure combining open signals & average score">
          <EChartBox option={outletRankOption} darkMode={darkMode} height={260} />
        </SectionCard>
        <SectionCard title="Risk Category Heatmap" subtitle="Outlet x Risk Domain max alert score matrix">
          <EChartBox option={heatmapOption} darkMode={darkMode} height={260} />
        </SectionCard>
      </div>

      {/* Visualizations Row 3: Investigation Aging + Anomaly Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Investigation Aging" subtitle="Open case SLA queue by age bucket">
          <EChartBox option={agingOption} darkMode={darkMode} height={260} />
        </SectionCard>
        <div className="lg:col-span-2">
          <SectionCard title="Anomaly Timeline" subtitle="Chronological risk signals awaiting or completing human verification">
            <div className="max-h-[260px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
              {charts.anomalyTimeline.map((item) => {
                const matched = overview.alerts.find((a) => a.alert_code === item.alert_code);
                return (
                  <div key={item.alert_code} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{item.alert_code}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{item.category}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">{item.outlet_name}</span>
                        <StatusIndicator kind={severityKind(item.severity)} label={`${item.severity} (${item.risk_score.toFixed(1)})`} />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{item.explanation_summary}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[11px] font-mono text-slate-400">{item.detected_at}</div>
                      {matched?.case_id && (
                        <button
                          type="button"
                          onClick={() => onOpenCase(matched.case_id!)}
                          className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          Open Case
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Active & Historical Risk Signals Queue" subtitle="Deduplicated operational risk alerts with full source traceability">
        <DataTable
          rows={overview.alerts}
          columns={alertCols}
          rowKey={(r) => r.id}
          searchPlaceholder="Filter by alert code, category, outlet, or summary..."
          searchFilter={(r, q) =>
            `${r.alert_code} ${r.case_code || ''} ${r.category} ${r.outlet_name || ''} ${r.explanation_summary} ${r.status}`
              .toLowerCase()
              .includes(q)
          }
          pageSize={8}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 02 · LIVE TRANSACTION MONITORING
// ============================================================================
export function FraudLiveMonitoringPage({ scope, outletId, onRefresh, onOpenCase, overview }: FraudPageProps) {
  const [feed, setFeed] = useState<FraudLiveFeedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const qs = new URLSearchParams({ scope });
      if (outletId) qs.set('outletId', String(outletId));
      const rows = await apiFetch<FraudLiveFeedRow[]>(`/api/v1/fraud/live-feed?${qs.toString()}`);
      setFeed(rows);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load live monitoring feed');
    } finally {
      setLoading(false);
    }
  }, [scope, outletId]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleRunScan = async () => {
    setScanning(true);
    setErr(null);
    try {
      const res = await apiFetch<{ scannedCandidates: number; insertedAlerts: number; deduplicatedSkipped: number }>('/api/v1/fraud/scan', {
        method: 'POST',
        body: JSON.stringify({ scope, outletId }),
      });
      setScanMsg(
        `Scan complete: evaluated ${res.scannedCandidates} candidate signals · ${res.insertedAlerts} new alert(s) created · ${res.deduplicatedSkipped} deduplicated (zero duplicates).`
      );
      await loadFeed();
      onRefresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Detection scan failed');
    } finally {
      setScanning(false);
    }
  };

  const flaggedCount = feed.filter((r) => r.risk_flag || r.risk_score >= 25).length;
  const cols: ColumnDef<FraudLiveFeedRow>[] = [
    {
      key: 'order',
      header: 'Order / Timestamp',
      sortValue: (r) => r.created_at,
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">{r.order_number}</div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{r.created_at}</div>
        </div>
      ),
    },
    {
      key: 'outlet',
      header: 'Outlet & Channel',
      sortValue: (r) => r.outlet_name,
      render: (r) => (
        <div>
          <div className="text-xs font-medium text-slate-800 dark:text-slate-200">{r.outlet_name}</div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {r.channel_code} · {r.cashier_masked}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Order / Pay Status',
      render: (r) => (
        <div className="text-xs font-mono">
          <span>{r.order_status}</span> · <span className="text-slate-500">{r.payment_status}</span>
        </div>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      align: 'right',
      sortValue: (r) => r.discount_pct,
      render: (r) => (
        <div>
          <div className="font-mono text-xs">{formatIDR(r.total_discount_idr)}</div>
          <div className={`text-[11px] font-mono ${r.discount_pct >= 15 ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-400'}`}>
            {formatPct(r.discount_pct)}
          </div>
        </div>
      ),
    },
    {
      key: 'total',
      header: 'Total (IDR)',
      align: 'right',
      sortValue: (r) => r.total_idr,
      render: (r) => <span className="font-mono font-semibold">{formatIDR(r.total_idr)}</span>,
    },
    {
      key: 'risk',
      header: 'Risk Indicator',
      align: 'right',
      sortValue: (r) => r.risk_score,
      render: (r) => (
        <div className="flex items-center justify-end gap-2">
          <StatusIndicator
            kind={r.risk_severity === 'CRITICAL' ? 'danger' : r.risk_severity === 'HIGH' ? 'warning' : r.risk_score >= 25 ? 'info' : 'success'}
            label={`${r.risk_flag ? `${r.risk_flag} · ` : ''}${r.risk_score.toFixed(0)}/100`}
          />
          {r.risk_flag && (() => {
            const found = overview.alerts.find((a) => a.alert_code === r.risk_flag);
            return found?.case_id ? (
              <button
                type="button"
                onClick={() => onOpenCase(found.case_id!)}
                className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
              >
                Case
              </button>
            ) : null;
          })()}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {err && <FeedbackBanner tone="error" title="Monitoring Error" message={err} onDismiss={() => setErr(null)} />}
      {scanMsg && <FeedbackBanner tone="success" title="Deduplicated Detection Scan" message={scanMsg} onDismiss={() => setScanMsg(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard label="Orders Streamed" value={formatNum(feed.length)} subtext="Live POS order window" />
        <StatCard
          label="Signals Above Baseline"
          value={formatNum(flaggedCount)}
          subtext="Score >= 25 or rule match"
          tone={flaggedCount > 0 ? 'warning' : 'success'}
        />
        <StatCard label="PII Protection" value="MASKED" subtext="Cashier identifiers tokenized in monitor" tone="success" />
      </div>

      <SectionCard
        title="Live Transaction Monitoring Stream"
        subtitle="Real-time POS order scoring across voids, excessive discounts, and outlier ticket deviations"
        headerRight={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadFeed}
              disabled={loading}
              className="min-h-[32px] px-3 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Stream
            </button>
            <button
              type="button"
              onClick={handleRunScan}
              disabled={scanning}
              className="min-h-[32px] px-3 py-1 text-xs font-semibold bg-slate-900 dark:bg-blue-700 text-white rounded hover:bg-slate-800 dark:hover:bg-blue-800 inline-flex items-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {scanning ? 'Scanning...' : 'Run Cross-Domain Scan'}
            </button>
          </div>
        }
      >
        <DataTable
          rows={feed}
          columns={cols}
          rowKey={(r) => r.id}
          searchPlaceholder="Search order #, outlet, channel..."
          searchFilter={(r, q) =>
            `${r.order_number} ${r.outlet_name} ${r.channel_code} ${r.order_status} ${r.risk_flag || ''}`.toLowerCase().includes(q)
          }
          pageSize={12}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 03 · POS ANOMALY ANALYSIS
// ============================================================================
export function FraudPosAnomalyPage({ overview, darkMode }: FraudPageProps) {
  const { posAnalysis } = overview;
  const m = posAnalysis.metrics;

  const posChartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 68, right: 20, top: 24, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: ['Void / Cancelled Value', 'Unusual Discounts (>=10%)', 'All Promo Discounts', 'Total Refunds'],
      },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'IDR Exposure',
          type: 'bar' as const,
          barMaxWidth: 36,
          data: [
            { value: m.void_cancel_idr, itemStyle: { color: '#dc2626' } },
            { value: m.unusual_discounts_idr, itemStyle: { color: '#d97706' } },
            { value: m.total_discounts_idr, itemStyle: { color: '#2563eb' } },
            {
              value: posAnalysis.refunds.reduce((s, r) => s + r.refund_amount_idr, 0),
              itemStyle: { color: '#7c3aed' },
            },
          ],
        },
      ],
    }),
    [m, posAnalysis.refunds]
  );

  const abnormalCols: ColumnDef<FraudOverviewResponse['posAnalysis']['abnormalOrders'][number]>[] = [
    {
      key: 'ord',
      header: 'Order #',
      sortValue: (r) => r.order_number,
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.order_number}</div>
          <div className="text-[11px] font-mono text-slate-400">{r.created_at}</div>
        </div>
      ),
    },
    {
      key: 'outlet',
      header: 'Outlet',
      render: (r) => <span className="text-xs">{r.outlet_name}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusIndicator
          kind={r.order_status === 'VOID' || r.order_status === 'CANCELLED' ? 'danger' : 'info'}
          label={r.order_status}
        />
      ),
    },
    {
      key: 'promo',
      header: 'Promo Applied',
      render: (r) => <span className="font-mono text-xs">{r.promo_code_applied || 'MANUAL_OR_NONE'}</span>,
    },
    {
      key: 'disc',
      header: 'Discount (IDR)',
      align: 'right',
      sortValue: (r) => r.total_discount_idr,
      render: (r) => <span className="font-mono">{formatIDR(r.total_discount_idr)}</span>,
    },
    {
      key: 'total',
      header: 'Net Total',
      align: 'right',
      sortValue: (r) => r.total_idr,
      render: (r) => <span className="font-mono font-semibold">{formatIDR(r.total_idr)}</span>,
    },
  ];

  const refundCols: ColumnDef<FraudOverviewResponse['posAnalysis']['refunds'][number]>[] = [
    {
      key: 'ref',
      header: 'Refund #',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.refund_number}</div>
          <div className="text-[11px] font-mono text-slate-400">{r.order_number}</div>
        </div>
      ),
    },
    { key: 'outlet', header: 'Outlet', render: (r) => <span className="text-xs">{r.outlet_name}</span> },
    {
      key: 'method',
      header: 'Method / Type',
      render: (r) => (
        <span className="font-mono text-xs">
          {r.refund_method} ({r.refund_type})
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Refund Amount',
      align: 'right',
      sortValue: (r) => r.refund_amount_idr,
      render: (r) => <span className="font-mono font-semibold text-red-700 dark:text-red-400">{formatIDR(r.refund_amount_idr)}</span>,
    },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.reason}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Void / Cancelled Orders" value={formatNum(m.void_cancel_count)} subtext={formatIDR(m.void_cancel_idr)} tone={m.void_cancel_count > 0 ? 'warning' : 'default'} />
        <StatCard label="Total Refunds" value={formatNum(posAnalysis.refunds.length)} subtext={formatIDR(posAnalysis.refunds.reduce((s, r) => s + r.refund_amount_idr, 0))} />
        <StatCard label="High-Discount Orders" value={formatNum(m.high_discount_orders)} subtext=">=10% of order subtotal" />
        <StatCard label="POS Fraud Alerts" value={formatNum(overview.alerts.filter((a) => a.category === 'POS').length)} subtext="Linked to rule FRD-POS-01..04" icon={<Activity className="w-4 h-4" />} />
      </div>

      <SectionCard title="POS Leakage & Exception Exposure" subtitle="Gross exposure across voids, excessive discounts, and customer refunds">
        <EChartBox option={posChartOption} darkMode={darkMode} height={240} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Voids, Cancellations & Discounted Orders" subtitle="Orders subject to POS anomaly inspection">
          <DataTable
            rows={posAnalysis.abnormalOrders}
            columns={abnormalCols}
            rowKey={(r) => r.id}
            pageSize={6}
            emptyTitle="No void or discounted exceptions"
            emptyDescription="All orders in the active scope settled without void or elevated discount ratios."
          />
        </SectionCard>
        <SectionCard title="POS Refund Audit Ledger" subtitle="Full and partial refunds traced to sales_refunds">
          <DataTable
            rows={posAnalysis.refunds}
            columns={refundCols}
            rowKey={(r) => r.id}
            pageSize={6}
            emptyTitle="No POS refunds recorded"
            emptyDescription="No customer refund transactions found for the active filter."
          />
        </SectionCard>
      </div>
    </div>
  );
}
