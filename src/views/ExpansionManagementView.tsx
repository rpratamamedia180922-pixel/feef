import React, { useCallback, useEffect, useState } from 'react';
import { FeedbackBanner, PageHeader, SectionCard } from '../components/ui';
import { apiFetch } from '../lib/api';
import type {
  ExpansionIntelOverviewResponse,
  ModelResponse,
  Outlet,
  UserRole,
} from '../types/platform';
import {
  ExpansionOverviewSubView,
  ExpansionPipelineSubView,
} from './expansion/ExpansionOverviewAndPipeline';
import {
  ExpansionCapexPlanningSubView,
  ExpansionLocationMapSubView,
  ExpansionSiteEvaluationSubView,
} from './expansion/ExpansionLocationAndEvaluation';
import {
  ExpansionFeasibilitySubView,
  ExpansionScenarioSimulatorSubView,
  ExpansionSensitivitySubView,
} from './expansion/ExpansionFeasibilityAndSimulator';
import {
  ExpansionApprovalSubView,
  ExpansionCannibalizationSubView,
  ExpansionPortfolioPerformanceSubView,
} from './expansion/ExpansionGovernanceAndPortfolio';
import {
  Activity,
  BarChart3,
  Building2,
  Calculator,
  ClipboardCheck,
  Compass,
  Download,
  GitBranch,
  Layers,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';

type ExpansionTabId =
  | 'overview'
  | 'pipeline'
  | 'map'
  | 'evaluation'
  | 'capex'
  | 'feasibility'
  | 'simulator'
  | 'sensitivity'
  | 'cannibalization'
  | 'approval'
  | 'portfolio';

const EXPANSION_TABS: Array<{ id: ExpansionTabId; label: string; icon: typeof Compass }> = [
  { id: 'overview', label: '1. Expansion Overview', icon: Compass },
  { id: 'pipeline', label: '2. Location Pipeline', icon: Building2 },
  { id: 'map', label: '3. Location Map', icon: MapPin },
  { id: 'evaluation', label: '4. Site Evaluation', icon: ClipboardCheck },
  { id: 'capex', label: '5. CAPEX Planning', icon: Layers },
  { id: 'feasibility', label: '6. Financial Feasibility', icon: Calculator },
  { id: 'simulator', label: '7. Scenario Simulator', icon: SlidersHorizontal },
  { id: 'sensitivity', label: '8. Sensitivity Analysis', icon: Activity },
  { id: 'cannibalization', label: '9. Cannibalization', icon: GitBranch },
  { id: 'approval', label: '10. Expansion Approval', icon: ShieldCheck },
  { id: 'portfolio', label: '11. Portfolio Performance', icon: BarChart3 },
];

interface ExpansionManagementViewProps {
  data: ModelResponse;
  outlets: Outlet[];
  activeRole?: UserRole;
  onChanged: () => void;
  darkMode?: boolean;
}

export function ExpansionManagementView({
  data,
  outlets,
  activeRole = 'OWNER',
  onChanged,
  darkMode = false,
}: ExpansionManagementViewProps) {
  const [activeTab, setActiveTab] = useState<ExpansionTabId>('overview');
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [overview, setOverview] = useState<ExpansionIntelOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (overrideSiteId?: number | null) => {
      setLoading(true);
      setError(null);
      try {
        const sid = overrideSiteId !== undefined ? overrideSiteId : selectedSiteId;
        const query = `scenario=${data.model.scenario}${sid ? `&siteId=${sid}` : ''}`;
        const res = await apiFetch<ExpansionIntelOverviewResponse>(`/api/v1/expansion-intel/overview?${query}`);
        setOverview(res);
        if (!sid && res.sites.length > 0) {
          setSelectedSiteId(res.sites[0].id);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load Expansion Intelligence Engine');
      } finally {
        setLoading(false);
      }
    },
    [data.model.scenario, selectedSiteId]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSelectSite = (id: number) => {
    setSelectedSiteId(id);
  };

  const handleMutated = (msg: string, newSiteId?: number) => {
    setError(null);
    setNotice(msg);
    loadOverview(newSiteId);
    onChanged();
  };

  const selectedSite = overview?.sites.find((s) => s.id === selectedSiteId) ?? overview?.sites[0] ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Module 12 · RasaOps Outlet Expansion & Investment Intelligence Engine"
        title="Multi-Outlet Expansion Planning, Location Intelligence & Capital Feasibility"
        subtitle={`Reusing Authoritative Financial Engine (${data.model.version} · ${data.model.scenario}) · Isolated Pipeline Simulations · Google Maps Geospatial Intelligence`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {overview && overview.sites.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs">
                <label htmlFor="exp-active-site" className="text-slate-500 dark:text-slate-400 font-medium">
                  Active Site:
                </label>
                <select
                  id="exp-active-site"
                  value={selectedSite?.id ?? ''}
                  onChange={(e) => handleSelectSite(Number(e.target.value))}
                  className="min-h-[34px] px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  {overview.sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name} ({s.approval_status})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <a
              href={`/api/v1/reports/export?type=expansion-portfolio&format=xlsx&scenario=${data.model.scenario}`}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export Pipeline Pack
            </a>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* 11-Page Navigation Ribbon */}
      <nav
        aria-label="Expansion Intelligence Sections"
        className="flex flex-wrap gap-1.5 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {EXPANSION_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {loading && !overview ? (
        <SectionCard title="Loading Expansion Intelligence Workspace...">
          <div className="h-48 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
        </SectionCard>
      ) : !overview ? (
        <SectionCard title="No Expansion Overview Loaded">
          <p className="text-xs text-slate-500">Restore baseline data in Synthetic Data Lab or register a new site.</p>
        </SectionCard>
      ) : (
        <>
          {activeTab === 'overview' && (
            <ExpansionOverviewSubView
              overview={overview}
              selectedSiteId={selectedSite?.id ?? null}
              onSelectSite={handleSelectSite}
              onNavigateTab={(tab) => setActiveTab(tab as ExpansionTabId)}
              onRefresh={() => loadOverview()}
              activeRole={activeRole}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'pipeline' && (
            <ExpansionPipelineSubView
              overview={overview}
              selectedSiteId={selectedSite?.id ?? null}
              onSelectSite={handleSelectSite}
              onMutated={handleMutated}
              onError={setError}
              activeRole={activeRole}
            />
          )}

          {activeTab === 'map' && (
            <ExpansionLocationMapSubView
              overview={overview}
              selectedSite={selectedSite}
              selectedEval={overview.selectedSiteEvaluation}
              onSelectSite={handleSelectSite}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'evaluation' && (
            <ExpansionSiteEvaluationSubView
              selectedSite={selectedSite}
              onMutated={handleMutated}
              onError={setError}
              activeRole={activeRole}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'capex' && (
            <ExpansionCapexPlanningSubView
              selectedSite={selectedSite}
              selectedEval={overview.selectedSiteEvaluation}
              onMutated={handleMutated}
              onError={setError}
              activeRole={activeRole}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'feasibility' && (
            <ExpansionFeasibilitySubView
              selectedSite={selectedSite}
              selectedEval={overview.selectedSiteEvaluation}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'simulator' && (
            <ExpansionScenarioSimulatorSubView
              overview={overview}
              selectedSite={selectedSite}
              selectedEval={overview.selectedSiteEvaluation}
              onMutated={handleMutated}
              onError={setError}
              activeRole={activeRole}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'sensitivity' && (
            <ExpansionSensitivitySubView overview={overview} darkMode={darkMode} />
          )}

          {activeTab === 'cannibalization' && (
            <ExpansionCannibalizationSubView
              selectedSite={selectedSite}
              selectedEval={overview.selectedSiteEvaluation}
              onMutated={handleMutated}
              onError={setError}
              activeRole={activeRole}
              darkMode={darkMode}
            />
          )}

          {activeTab === 'approval' && (
            <ExpansionApprovalSubView
              overview={overview}
              selectedSite={selectedSite}
              onMutated={handleMutated}
              onError={setError}
              activeRole={activeRole}
            />
          )}

          {activeTab === 'portfolio' && (
            <ExpansionPortfolioPerformanceSubView
              overview={overview}
              data={data}
              outlets={outlets}
              onChanged={onChanged}
              onMutated={handleMutated}
              onError={setError}
              darkMode={darkMode}
            />
          )}
        </>
      )}
    </div>
  );
}
