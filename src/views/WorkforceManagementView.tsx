import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatPct } from '../lib/formatters';
import { EmptyState, FeedbackBanner, PageHeader, StatusIndicator } from '../components/ui';
import type { HrHealthResponse, HrWorkforceOverviewResponse, Outlet, UserRole } from '../types/platform';
import { HrCorePages } from './hr/HrCorePages';
import { HrOperationsPages } from './hr/HrOperationsPages';
import { HrPayrollAndTalentPages } from './hr/HrPayrollAndTalentPages';
import {
  Activity,
  Award,
  Building2,
  Calendar,
  CalendarClock,
  Clock,
  DollarSign,
  GraduationCap,
  LayoutDashboard,
  RefreshCw,
  Users,
} from 'lucide-react';

type HrTabId =
  | 'overview'
  | 'directory'
  | 'organization'
  | 'attendance'
  | 'scheduler'
  | 'leave'
  | 'payroll'
  | 'performance'
  | 'training'
  | 'analytics';

const HR_TABS: Array<{ id: HrTabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'HR Overview', icon: LayoutDashboard },
  { id: 'directory', label: 'Employee Directory', icon: Users },
  { id: 'organization', label: 'Organization', icon: Building2 },
  { id: 'attendance', label: 'Attendance & Biometrics', icon: Clock },
  { id: 'scheduler', label: 'Shift Scheduler', icon: Calendar },
  { id: 'leave', label: 'Leave & Overtime', icon: CalendarClock },
  { id: 'payroll', label: 'Indonesian Payroll', icon: DollarSign },
  { id: 'performance', label: 'Performance & PIP', icon: Award },
  { id: 'training', label: 'Training & Certs', icon: GraduationCap },
  { id: 'analytics', label: 'Analytics & Docs', icon: Activity },
];

export function WorkforceManagementView({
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
  initialTab?: HrTabId;
}) {
  const [tab, setTab] = useState<HrTabId>(initialTab ?? 'overview');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [selectedOutletId, setSelectedOutletId] = useState<number | ''>(outletId ?? '');
  const [periodYm, setPeriodYm] = useState<string>('2026-12');
  const [data, setData] = useState<HrWorkforceOverviewResponse | null>(null);
  const [health, setHealth] = useState<HrHealthResponse | null>(null);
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
      const qs = new URLSearchParams({ periodYm });
      if (selectedOutletId !== '') qs.set('outletId', String(selectedOutletId));
      const [ov, hl] = await Promise.all([
        apiFetch<HrWorkforceOverviewResponse>(`/api/v1/hr/overview?${qs.toString()}`),
        apiFetch<HrHealthResponse>('/api/v1/hr/health'),
      ]);
      setData(ov);
      setHealth(hl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load HRIS & Workforce Intelligence data');
    } finally {
      setLoading(false);
    }
  }, [periodYm, selectedOutletId, activeRole]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRefresh = async () => {
    await load();
    onChanged();
  };

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading Workforce Intelligence Center">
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
        eyebrow="Module 04D · Human Capital & Workforce Intelligence (34_Staffing + 35_Labor + HRIS)"
        title="Workforce Intelligence Center"
        subtitle={
          data
            ? `${data.kpis.activeEmployees} Active Staff · Monthly Loaded Labor: ${formatIDR(data.kpis.monthlyLaborCostIdr)} (${formatPct(data.kpis.laborCostPct)} of net sales) · Role: ${data.access.actorRole}`
            : 'Multi-outlet HRIS, biometric attendance, dynamic shift scheduling & Indonesian statutory payroll'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {health && (
              <StatusIndicator
                kind={health.status === 'HEALTHY' ? 'success' : 'warning'}
                label={`HRIS ${health.status}`}
              />
            )}
            <select
              aria-label="Filter by outlet"
              value={selectedOutletId}
              onChange={(e) => setSelectedOutletId(e.target.value ? Number(e.target.value) : '')}
              className="min-h-[34px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
            >
              <option value="">All Outlets ({outlets.length})</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>
            <input
              aria-label="Payroll & HR Period"
              type="month"
              value={periodYm}
              onChange={(e) => setPeriodYm(e.target.value)}
              className="min-h-[34px] px-2 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={load}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
            </button>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* 10-Page Navigation Strip */}
      <nav aria-label="Workforce Intelligence Submodules" className="flex flex-wrap gap-1.5 pb-1 border-b border-slate-200 dark:border-slate-800">
        {HR_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                active
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </nav>

      {!data ? (
        <EmptyState
          title="HRIS Workspace Unavailable"
          description="No employee or outlet records found. Ensure baseline outlets are active or refresh."
        />
      ) : (
        <>
          {(tab === 'overview' || tab === 'directory' || tab === 'organization') && (
            <HrCorePages
              page={tab}
              data={data}
              health={health}
              darkMode={darkMode}
              onRefresh={handleRefresh}
              onNotice={setNotice}
              onError={setError}
            />
          )}

          {(tab === 'attendance' || tab === 'scheduler' || tab === 'leave') && (
            <HrOperationsPages
              page={tab}
              data={data}
              onRefresh={handleRefresh}
              onNotice={setNotice}
              onError={setError}
            />
          )}

          {(tab === 'payroll' || tab === 'performance' || tab === 'training' || tab === 'analytics') && (
            <HrPayrollAndTalentPages
              page={tab}
              data={data}
              health={health}
              darkMode={darkMode}
              onRefresh={handleRefresh}
              onNotice={setNotice}
              onError={setError}
            />
          )}
        </>
      )}
    </div>
  );
}
