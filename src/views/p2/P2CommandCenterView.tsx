import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator, type StatusKind } from '../../components/ui';
import type { NavModuleId, Outlet, UserRole } from '../../types/platform';
import { Download, RefreshCw, ArrowUpRight, Layers, ShieldCheck, Cpu } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onNavigate?: (id: NavModuleId) => void;
}

export function P2CommandCenterView({ outlets, outletId, darkMode, onNavigate }: Props) {
  const [selectedOutlet, setSelectedOutlet] = useState<string>(outletId ? String(outletId) : '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedOutlet(outletId ? String(outletId) : '');
  }, [outletId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = selectedOutlet ? `?outletId=${selectedOutlet}` : '';
      const res = await apiFetch<any>(`/api/v1/p2/command/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Enterprise Intelligence Command Center');
    } finally {
      setLoading(false);
    }
  }, [selectedOutlet]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `feef-p2-command-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cards = data?.cards || {};

  const domainShortcuts: Array<{
    title: string;
    metric: string;
    detail: string;
    nav: NavModuleId;
    tone: StatusKind;
    status: string;
  }> = [
    {
      title: 'M01 · Customer Churn & CLV',
      metric: `${formatPct(cards.customerHealthRetentionPct ?? 0)} Retention`,
      detail: `${cards.highCriticalChurnCount ?? 0} high/critical risk · CM-CLV ${formatIDR(cards.totalPredictedCmClvIdr ?? 0, true)}`,
      nav: 'p2_customer',
      tone: (cards.highCriticalChurnCount ?? 0) > 4 ? 'warning' : 'success',
      status: 'ACTIVE',
    },
    {
      title: 'M02 · Dynamic Pricing & Margin',
      metric: `${formatPct(cards.avgContributionMarginPct ?? 0)} Avg CM`,
      detail: `${cards.pendingPriceApprovals ?? 0} pricing proposal(s) awaiting CFO review`,
      nav: 'p2_pricing',
      tone: (cards.pendingPriceApprovals ?? 0) > 0 ? 'info' : 'success',
      status: 'GATED',
    },
    {
      title: 'M03 · Outlet Location Intel',
      metric: cards.topExpansionSite ? `${cards.topExpansionSite} (${cards.topExpansionScore} pts)` : '0 Candidates',
      detail: 'Weighted multi-factor scoring + Haversine cannibalization',
      nav: 'p2_location',
      tone: 'success',
      status: 'ACTIVE',
    },
    {
      title: 'M04 · Fraud & Anomaly Risk',
      metric: `${cards.openFraudCases ?? 0} Open Cases`,
      detail: `Est. exposure ${formatIDR(cards.fraudExposureIdr ?? 0, true)} (correlation signal only)`,
      nav: 'p2_fraud',
      tone: (cards.openFraudCases ?? 0) > 0 ? 'warning' : 'success',
      status: 'AUDITED',
    },
    {
      title: 'M05 · Predictive Maintenance',
      metric: `${cards.equipmentHealthScore ?? 0}/100 Health`,
      detail: `${cards.highRiskAssets ?? 0} high-risk kitchen assets monitored`,
      nav: 'p2_maintenance',
      tone: (cards.highRiskAssets ?? 0) > 0 ? 'warning' : 'success',
      status: 'SENSOR-GATED',
    },
    {
      title: 'M06 · Sustainability & ESG',
      metric: `${(cards.totalCo2eKg ?? 0).toLocaleString()} kg CO2e`,
      detail: `Approved waste ${formatIDR(cards.wasteCostIdr ?? 0, true)} · Internal estimate`,
      nav: 'p2_sustainability',
      tone: 'info',
      status: 'TRACKED',
    },
    {
      title: 'M07 · Competitive & Market',
      metric: `${formatIDR(cards.marketOpportunityValueIdr ?? 0, true)} Opp`,
      detail: 'SKU dine-in vs delivery benchmarks with source provenance',
      nav: 'p2_market',
      tone: 'info',
      status: 'LIVE',
    },
    {
      title: 'M08 · Scenario Simulation Lab',
      metric: `${cards.scenariosSimulated ?? 0} Scenarios`,
      detail: 'Base/Bull/Bear P&L, cash flow & constrained CM optimizer',
      nav: 'p2_simulation',
      tone: 'success',
      status: 'ACTIVE',
    },
    {
      title: 'M09 · AI Operations Copilot',
      metric: `${cards.pendingAiRecommendations ?? 0} Drafts Pending`,
      detail: 'Cross-HUB grounded Q&A with prompt-injection & RBAC shield',
      nav: 'p2_copilot',
      tone: 'success',
      status: 'PROTECTED',
    },
    {
      title: 'M10 · AI Governance & Control',
      metric: `${cards.activeAiModels ?? 0} Models · ${cards.openDriftAlerts ?? 0} Drift`,
      detail: 'Model registry, rollback controls & P2-T01–T10 test runner',
      nav: 'p2_governance',
      tone: (cards.openDriftAlerts ?? 0) > 0 ? 'warning' : 'success',
      status: 'GOVERNED',
    },
  ];

  const modelColumns: ColumnDef<any>[] = [
    { key: 'model_code', header: 'Model', render: (r) => <span className="font-mono text-xs font-semibold">{r.model_code}</span> },
    { key: 'domain', header: 'Domain', render: (r) => <span className="text-xs font-medium">{r.domain}</span> },
    { key: 'model_type', header: 'Methodology', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.model_type}</span> },
    { key: 'active_version', header: 'Version', render: (r) => <span className="font-mono text-xs">{r.active_version}</span> },
    {
      key: 'metric',
      header: 'Primary Metric',
      align: 'right',
      render: (r) => (
        <span className="font-mono tabular-nums text-xs">
          {r.primary_metric_name}: {r.primary_metric_value}
        </span>
      ),
    },
    {
      key: 'deployment_status',
      header: 'Status',
      render: (r) => <StatusIndicator kind={r.deployment_status === 'ACTIVE' ? 'success' : 'warning'} label={r.deployment_status} />,
    },
  ];

  const domainChartOption = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 48, right: 20, top: 24, bottom: 32 },
    xAxis: {
      type: 'category' as const,
      data: ['Retention %', 'Avg CM %', 'Location Top', 'Equip Health', 'Models Active'],
      axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 11 },
    },
    yAxis: {
      type: 'value' as const,
      max: 100,
      axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 11 },
    },
    series: [
      {
        type: 'bar' as const,
        barWidth: 34,
        itemStyle: { color: '#1d4ed8', borderRadius: [4, 4, 0, 0] },
        data: [
          Number(cards.customerHealthRetentionPct ?? 0),
          Number(cards.avgContributionMarginPct ?? 0),
          Number(cards.topExpansionScore ?? 0),
          Number(cards.equipmentHealthScore ?? 0),
          Math.min(100, Number(cards.activeAiModels ?? 0) * 10),
        ],
      },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="HUB P2 · ADVANCED ENTERPRISE INTELLIGENCE"
        title="Unified Enterprise Intelligence Command Center"
        subtitle="Cross-HUB predictive, prescriptive, and decision-intelligence cockpit spanning Customer, Pricing, Expansion, Fraud, Maintenance, ESG, Market, Simulation, and Governed AI."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedOutlet}
              onChange={(e) => setSelectedOutlet(e.target.value)}
              aria-label="Filter Command Center by outlet"
              className="px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            >
              <option value="">All Outlets (Enterprise)</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} — {o.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export Snapshot
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Load Error" message={error} />}

      {/* 6 Enterprise Intelligence Maturity Levels */}
      <SectionCard
        title="6-Stage Enterprise Intelligence Maturity Architecture"
        subtitle="Every intelligence output flows through audited SQL grounding, statistical transparency, and human-approval governance."
        headerRight={<StatusIndicator kind="success" label="All 6 Tiers Active" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {(data?.maturityLevels || []).map((m: any) => (
            <div key={m.level} className="border border-slate-200 dark:border-slate-800 rounded-md p-3 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-center justify-between text-[11px] font-mono text-blue-700 dark:text-blue-400 font-semibold">
                <span>TIER {m.level}</span>
                <span>{m.status}</span>
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1">{m.name}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">{m.detail}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Top Executive KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Predicted CM-CLV Portfolio"
          value={formatIDR(cards.totalPredictedCmClvIdr ?? 0, true)}
          subtext={`${cards.highCriticalChurnCount ?? 0} high/critical churn customers`}
          tone="primary"
        />
        <StatCard
          label="Menu Contribution Margin"
          value={formatPct(cards.avgContributionMarginPct ?? 0)}
          subtext={`${cards.pendingPriceApprovals ?? 0} price reviews pending`}
          tone="success"
        />
        <StatCard
          label="Risk & Asset Exposure"
          value={formatIDR((cards.fraudExposureIdr ?? 0) + (cards.wasteCostIdr ?? 0), true)}
          subtext={`${cards.openFraudCases ?? 0} open cases · ${cards.highRiskAssets ?? 0} risky assets`}
          tone={(cards.openFraudCases ?? 0) > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Governed AI & Market Opp"
          value={formatIDR(cards.marketOpportunityValueIdr ?? 0, true)}
          subtext={`${cards.activeAiModels ?? 0} active models · ${cards.openDriftAlerts ?? 0} drift alerts`}
          tone="default"
          icon={<Cpu className="w-4 h-4" />}
        />
      </div>

      {/* 10 P2 Intelligence Modules Matrix */}
      <SectionCard
        title="P2 Intelligence Domain Cockpit (M01–M10)"
        subtitle="Click any domain card to open its dedicated workbench, analytics, and approval queues."
        headerRight={<Layers className="w-4 h-4 text-slate-400" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {domainShortcuts.map((d) => (
            <button
              key={d.nav}
              type="button"
              onClick={() => onNavigate?.(d.nav)}
              className="text-left border border-slate-200 dark:border-slate-800 rounded-md p-3.5 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">{d.title}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
              </div>
              <div className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white mt-1.5">{d.metric}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-snug">{d.detail}</div>
              <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <StatusIndicator kind={d.tone} label={d.status} />
              </div>
            </button>
          ))}
        </div>
      </SectionCard>

      {/* Chart + Active Governed Models */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <SectionCard title="Enterprise Intelligence Health Scores" subtitle="Normalized 0–100 benchmark across core P2 capabilities">
            <EChartBox option={domainChartOption} height={280} />
          </SectionCard>
        </div>
        <div className="lg:col-span-7">
          <SectionCard
            title="Governed Model Registry Overview"
            subtitle="Active predictive & optimization engines tracked under M10"
            headerRight={
              <button
                type="button"
                onClick={() => onNavigate?.('p2_governance')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Open Governance Center
              </button>
            }
            noPadding
          >
            <DataTable
              rows={data?.models || []}
              columns={modelColumns}
              rowKey={(r) => r.model_code}
              pageSize={5}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
