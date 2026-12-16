import { BarChart3, Database, Download, FileText, Package, Receipt, ShoppingBag, Sparkles, TrendingUp, Truck, Users, Wallet } from 'lucide-react';
import { EmptyState, PageHeader, SectionCard, StatCard } from '../components/ui';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type { ModelResponse, NavModuleId } from '../types/platform';

interface ExecutiveOverviewViewProps {
  data: ModelResponse;
  darkMode: boolean;
  onNavigate: (tab: NavModuleId) => void;
  onOpenCopilot: () => void;
  onInspectTrace?: (traceKey?: string) => void;
  availableModules: ReadonlySet<NavModuleId>;
}

export function ExecutiveOverviewView({
  data,
  onNavigate,
  onOpenCopilot,
  availableModules,
}: ExecutiveOverviewViewProps) {
  const { model } = data;
  const { kpis } = model;
  const isEmpty = kpis.totalModeledOutlets === 0 && kpis.total36MRevenue === 0;

  const workspaces = [
    { id: 'pos', label: 'Sales and orders', detail: 'Start a sale or review orders', icon: ShoppingBag },
    { id: 'kds', label: 'Kitchen workflow', detail: 'Check tickets and production', icon: Receipt },
    { id: 'inventory', label: 'Stock control', detail: 'Review inventory and waste', icon: Package },
    { id: 'workforce', label: 'Team and shifts', detail: 'Open workforce operations', icon: Users },
    { id: 'procurement', label: 'Purchasing', detail: 'Manage supplier orders', icon: Truck },
    { id: 'finance', label: 'Finance', detail: 'Review accounts and cash flow', icon: Wallet },
  ] as const;

  const planningLinks = [
    { id: 'finance', label: 'Finance and accounts' },
    { id: 'bi', label: 'Business insights' },
    { id: 'valuation', label: 'Growth planning' },
    { id: 'reports', label: 'Reports and documents' },
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Restaurant business workspace"
        title="Business overview"
        subtitle={`Operating snapshot for the ${model.scenario.toLowerCase()} planning scenario. Detailed financial forecasts and model checks are in Finance and Insights.`}
        actions={
          <button
            type="button"
            onClick={onOpenCopilot}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Ask AI Copilot
          </button>
        }
      />

      <section className="space-y-3" aria-labelledby="daily-work-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="daily-work-title" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Open a business workspace
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Shortcuts reflect the selected role preview.
          </p>
        </div>
        <div className="feef-task-grid">
          {workspaces.filter((workspace) => availableModules.has(workspace.id)).map((workspace) => {
            const Icon = workspace.icon;
            return (
              <button
                key={workspace.id}
                type="button"
                onClick={() => onNavigate(workspace.id)}
                className="feef-task-link"
              >
                <span className="feef-task-icon" aria-hidden="true">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{workspace.label}</span>
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{workspace.detail}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {isEmpty ? (
        <EmptyState
          icon={<Database className="h-5 w-5" aria-hidden="true" />}
          title="No business data available"
          description="Restore the baseline dataset or create sample outlet data to populate the business overview."
          action={
            availableModules.has('synthetic') ? (
              <button
                type="button"
                onClick={() => onNavigate('synthetic')}
                className="min-h-[36px] rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Open data setup
              </button>
            ) : undefined
          }
        />
      ) : (
        <section className="space-y-3" aria-labelledby="snapshot-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="snapshot-title" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Restaurant operating snapshot
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {model.version === 'ORIGINAL' ? 'Original plan' : 'Updated plan'} · {model.scenario}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Active outlets"
              value={`${formatNum(kpis.activeOutletCount)} / ${formatNum(kpis.totalModeledOutlets)}`}
              subtext="Open in the current plan"
              tone="primary"
            />
            <StatCard
              label="Monthly orders"
              value={formatNum(kpis.avgMonthlyTransactions)}
              subtext="Average across the plan"
            />
            <StatCard
              label="Average order value"
              value={formatIDR(kpis.weightedAov, true)}
              subtext="Weighted across outlets"
            />
            <StatCard
              label="Food cost"
              value={formatPct(kpis.foodCostPct)}
              subtext={`Labor ${formatPct(kpis.laborPct)}`}
              tone={kpis.foodCostPct <= 35 ? 'success' : 'warning'}
            />
          </div>
        </section>
      )}

      <SectionCard
        title="Planning and reporting"
        subtitle="Open a dedicated workspace for detailed forecasts, performance analysis, or business reports."
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {planningLinks.filter((link) => availableModules.has(link.id)).map((link) => {
            const Icon = link.id === 'bi'
              ? BarChart3
              : link.id === 'valuation'
                ? TrendingUp
                : link.id === 'reports'
                  ? FileText
                  : Wallet;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigate(link.id)}
                className="min-h-[32px] inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {link.label}
              </button>
            );
          })}
          {availableModules.has('finance') && (
            <a
              href={`/api/v1/reports/export?type=income-statement&format=xlsx&version=${model.version}&scenario=${model.scenario}`}
              className="min-h-[32px] inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:underline dark:text-slate-200"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download financial report
            </a>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
