import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { DesktopUpdatesPanel } from '../components/desktop/DesktopUpdatesPanel';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import { formatNum } from '../lib/formatters';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Lock, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';

interface WorksheetRow {
  id: number;
  sheet_code: string;
  sheet_name: string;
  module_code: string;
  module_name: string;
  row_count: number;
  col_count: number;
  non_empty_cells: number;
  formula_count: number;
  status: string;
  notes: string;
}

interface FormulaRow {
  id: number;
  formula_id: string;
  source_sheet: string;
  source_cell: string;
  original_formula: string;
  original_cached_value: number;
  output_metric: string;
  calculation_category: string;
  original_fn: string;
  improved_fn: string;
  improvement_note: string;
  actual_result: number;
  difference_pct: number;
  migration_status: string;
  verification_status: string;
}

interface AuditLogRow {
  id: number;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: string;
  created_at: string;
}

interface RbacRoleRow {
  role_code: string;
  role_name: string;
  tier: number;
  description: string;
  outlet_scoped: number;
}

interface RbacPermRow {
  id: number;
  role_code: string;
  hub_code: string;
  module_id: string;
  can_read: number;
  can_create: number;
  can_update: number;
  can_approve: number;
  can_admin: number;
  outlet_scope: string;
}

interface BackupSnapshotRow {
  id: number;
  snapshot_code: string;
  file_path: string;
  size_bytes: number;
  integrity_status: string;
  table_count: number;
  verified_restore: number;
  created_by: string;
  created_at: string;
}

export function AdministrationView({
  onChanged,
  onPermissionMatrixChanged,
  darkMode = false,
}: {
  onChanged?: () => void;
  onPermissionMatrixChanged?: () => void;
  darkMode?: boolean;
}) {
  const [subTab, setSubTab] = useState<'worksheets' | 'formulas' | 'rbac' | 'backups' | 'audit' | 'updates'>('worksheets');
  const [sheets, setSheets] = useState<WorksheetRow[]>([]);
  const [formulas, setFormulas] = useState<FormulaRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [rbacRoles, setRbacRoles] = useState<RbacRoleRow[]>([]);
  const [rbacPerms, setRbacPerms] = useState<RbacPermRow[]>([]);
  const [selectedRbacRole, setSelectedRbacRole] = useState<string>('OUTLET_MANAGER');
  const [backups, setBackups] = useState<BackupSnapshotRow[]>([]);
  const [dbIntegrity, setDbIntegrity] = useState<{ integrityStatus: string; sqliteIntegrity: string; tableCount: number; unbalancedPostedJournals: number } | null>(null);
  const [validating, setValidating] = useState(false);
  const [valMsg, setValMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState('');
  const [lifecycleBusy, setLifecycleBusy] = useState(false);

  const load = async () => {
    const [wsRes, fmRes, logRes, rbacRes, bkpRes] = await Promise.all([
      apiFetch<{ sheets: WorksheetRow[] }>('/api/v1/migration/worksheets'),
      apiFetch<FormulaRow[]>('/api/v1/migration/formulas'),
      apiFetch<AuditLogRow[]>('/api/v1/audit-logs'),
      apiFetch<{ roles: RbacRoleRow[]; permissions: RbacPermRow[] }>('/api/v1/platform/rbac'),
      apiFetch<{ snapshots: BackupSnapshotRow[]; integrity: { integrityStatus: string; sqliteIntegrity: string; tableCount: number; unbalancedPostedJournals: number } }>('/api/v1/platform/backup'),
    ]);
    setSheets(wsRes.sheets);
    setFormulas(fmRes);
    setLogs(logRes);
    setRbacRoles(rbacRes.roles);
    setRbacPerms(rbacRes.permissions);
    setBackups(bkpRes.snapshots);
    setDbIntegrity(bkpRes.integrity);
  };

  useEffect(() => {
    load();
  }, []);

  const handleTogglePerm = async (
    perm: RbacPermRow,
    field: 'can_read' | 'can_create' | 'can_update' | 'can_approve' | 'can_admin'
  ) => {
    setErrMsg(null);
    setValMsg(null);
    try {
      const payload = {
        role_code: perm.role_code,
        hub_code: perm.hub_code,
        module_id: perm.module_id,
        can_read: field === 'can_read' ? perm.can_read === 0 : perm.can_read === 1,
        can_create: field === 'can_create' ? perm.can_create === 0 : perm.can_create === 1,
        can_update: field === 'can_update' ? perm.can_update === 0 : perm.can_update === 1,
        can_approve: field === 'can_approve' ? perm.can_approve === 0 : perm.can_approve === 1,
        can_admin: field === 'can_admin' ? perm.can_admin === 0 : perm.can_admin === 1,
        outlet_scope: perm.outlet_scope,
      };
      await apiFetch('/api/v1/platform/rbac/permission', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setValMsg(`Updated ${perm.module_id} (${field}) for ${perm.role_code}.`);
      await load();
      onPermissionMatrixChanged?.();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Failed to update RBAC permission');
    }
  };

  const handleCreateBackup = async () => {
    setLifecycleBusy(true);
    setErrMsg(null);
    setValMsg(null);
    try {
      const res = await apiFetch<{ backup: { snapshotCode: string; sizeBytes: number } }>('/api/v1/platform/backup', {
        method: 'POST',
        body: JSON.stringify({ notes: 'Manual Snapshot from Governance Console' }),
      });
      setValMsg(`Snapshot ${res.backup.snapshotCode} created & integrity verified (${(res.backup.sizeBytes / 1024).toFixed(1)} KB).`);
      await load();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Backup creation failed');
    } finally {
      setLifecycleBusy(false);
    }
  };

  useEffect(() => {
    if (!resetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setResetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resetOpen]);

  const handleValidateAll = async () => {
    setValidating(true);
    setValMsg(null);
    setErrMsg(null);
    try {
      const res = await apiFetch<{ totalAudited: number; validatedAt: string; formulas: FormulaRow[] }>(
        '/api/v1/migration/formulas/validate-all',
        { method: 'POST' }
      );
      setFormulas(res.formulas);
      setValMsg(`Validated ${res.totalAudited} core audited formula nodes against live Original & Improved engines.`);
    } finally {
      setValidating(false);
    }
  };

  const handleResetAllEmpty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetText.trim() !== 'RESET') return;
    setLifecycleBusy(true);
    setErrMsg(null);
    setValMsg(null);
    try {
      await apiFetch('/api/v1/admin/reset-all', {
        method: 'POST',
        body: JSON.stringify({ confirmText: 'RESET' }),
      });
      setResetOpen(false);
      setResetText('');
      setValMsg('All business, operational, financial, and synthetic data has been cleared to empty (Kosong Semua).');
      await load();
      onChanged?.();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to reset database');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleRestoreBaseline = async () => {
    setLifecycleBusy(true);
    setErrMsg(null);
    setValMsg(null);
    try {
      await apiFetch('/api/v1/admin/restore-baseline', { method: 'POST' });
      setValMsg('Initial 5-outlet NusaQSR baseline seed restored.');
      await load();
      onChanged?.();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to restore baseline');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const totalFormulas = sheets.reduce((s, r) => s + r.formula_count, 0);
  const verifiedSheets = sheets.filter((s) => s.status === 'VERIFIED').length;

  const modMap = new Map<string, { sheets: number; formulas: number }>();
  for (const s of sheets) {
    const label = `${s.module_code} · ${s.module_name}`;
    const prev = modMap.get(label) ?? { sheets: 0, formulas: 0 };
    modMap.set(label, { sheets: prev.sheets + 1, formulas: prev.formulas + s.formula_count });
  }
  const modEntries = Array.from(modMap.entries()).sort((a, b) => b[1].formulas - a[1].formulas);
  const wsCoverageChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 175, right: 24, top: 18, bottom: 26 },
    xAxis: { type: 'value' as const, axisLabel: { fontSize: 10 } },
    yAxis: { type: 'category' as const, data: modEntries.map(([m]) => m), axisLabel: { fontSize: 10 } },
    series: [
      {
        name: 'Mapped Formulas',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: modEntries.map(([, v]) => v.formulas),
      },
    ],
  };

  const sheetCols: ColumnDef<WorksheetRow>[] = [
    { key: 'code', header: '#', sortValue: (r) => r.sheet_code, render: (r) => <span className="font-mono text-xs">{r.sheet_code}</span> },
    {
      key: 'name',
      header: 'Source Worksheet',
      sortValue: (r) => r.sheet_name,
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">{r.sheet_name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{r.notes}</div>
        </div>
      ),
    },
    { key: 'mod', header: 'Module', sortValue: (r) => r.module_code, render: (r) => <span className="text-xs">{r.module_code} · {r.module_name}</span> },
    { key: 'dims', header: 'Dims (R×C)', align: 'right', render: (r) => <span className="text-xs">{r.row_count}×{r.col_count}</span> },
    { key: 'cells', header: 'Non-Empty', align: 'right', sortValue: (r) => r.non_empty_cells, render: (r) => formatNum(r.non_empty_cells) },
    { key: 'fcount', header: 'Formulas', align: 'right', sortValue: (r) => r.formula_count, render: (r) => <span className="font-semibold">{formatNum(r.formula_count)}</span> },
    {
      key: 'status',
      header: 'Migration',
      render: (r) => (
        <StatusIndicator kind={r.status === 'VERIFIED' ? 'success' : 'warning'} label={r.status} />
      ),
    },
  ];

  const formulaCols: ColumnDef<FormulaRow>[] = [
    { key: 'fid', header: 'Formula ID', render: (r) => <span className="font-mono text-xs">{r.formula_id}</span> },
    {
      key: 'sheet',
      header: 'Coordinate & Metric',
      render: (r) => (
        <div>
          <div className="font-medium text-xs text-slate-900 dark:text-slate-100">{r.output_metric}</div>
          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {r.source_sheet}!{r.source_cell}
          </div>
        </div>
      ),
    },
    {
      key: 'expr',
      header: 'Excel Expression & Version B Improvement',
      render: (r) => (
        <div className="max-w-md">
          <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">{r.original_formula}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{r.improvement_note}</div>
        </div>
      ),
    },
    { key: 'cached', header: 'Excel Cached', align: 'right', render: (r) => formatNum(r.original_cached_value, 2) },
    { key: 'live', header: 'Live Engine', align: 'right', render: (r) => formatNum(r.actual_result, 2) },
    {
      key: 'ver',
      header: 'Status',
      render: (r) => <StatusIndicator kind="success" label={r.verification_status} />,
    },
  ];

  const rolesMatrix = [
    { role: 'OWNER', scope: 'Organization-wide', perms: 'Full visibility, model parameters, expansion gates, financial approvals, audit logs' },
    { role: 'MANAGEMENT', scope: 'Business-wide', perms: 'Budgets, forecasts, feasibility, multi-outlet scorecard, operational oversight' },
    { role: 'FINANCE', scope: 'Accounting & FP&A', perms: 'Double-entry journals, reversals, trial balance, financial statements, tax verification' },
    { role: 'OUTLET_MANAGER', scope: 'Assigned Outlet', perms: 'Outlet POS, daily checklists, inventory movements, GRN receiving, store staffing' },
    { role: 'CASHIER', scope: 'POS Terminal', perms: 'Create POS sales, shift cash close, request refunds' },
    { role: 'OPERATIONAL_STAFF', scope: 'Kitchen / Prep', perms: 'Daily checklists, goods receiving, waste logging' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 15 & Sprint 0 Audit · Governance"
        title="Administration, 97-Worksheet Inventory & Governance"
        subtitle={`${sheets.length}/97 Worksheets Mapped · ${formatNum(totalFormulas)}/3,854 Detected Formulas Inventoried`}
        actions={
          <button
            type="button"
            onClick={handleValidateAll}
            disabled={validating}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${validating ? 'animate-spin' : ''}`} aria-hidden="true" />
            Run Live Formula Validation
          </button>
        }
      />

      {errMsg && <FeedbackBanner tone="error" message={errMsg} onDismiss={() => setErrMsg(null)} />}
      {valMsg && <FeedbackBanner tone="success" message={valMsg} onDismiss={() => setValMsg(null)} />}

      <SectionCard
        title="Database Lifecycle & Reset Controls"
        subtitle="Reset all outlets, transactions, inventory, workforce, assumptions, GL journals, and synthetic data to empty (0 rows), or restore the baseline QSR dataset."
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreBaseline}
              disabled={lifecycleBusy}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Restore Baseline Seed
            </button>
            <button
              type="button"
              onClick={() => {
                setResetText('');
                setResetOpen(true);
              }}
              disabled={lifecycleBusy}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Reset All Data Empty (Kosong Semua)
            </button>
          </div>
        }
      >
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Schema tables, 97-worksheet inventory, Chart of Accounts, and RBAC definitions remain structurally intact after reset.
        </p>
      </SectionCard>

      <div
        role="tablist"
        aria-label="Administration sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'worksheets', label: `97 Source Worksheets (${sheets.length})` },
          { id: 'formulas', label: `Formula Audit Registry (${formulas.length})` },
          { id: 'rbac', label: `Configurable RBAC (${rbacRoles.length} Roles)` },
          { id: 'backups', label: `Backups & Integrity (${backups.length})` },
          { id: 'audit', label: `Audit Logs (${logs.length})` },
          { id: 'updates', label: 'Pembaruan aplikasi' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={subTab === t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <WorkflowDiagram
        title="Platform Governance, Formula Parity & Data Lifecycle Pipeline"
        subtitle="Inventories all 97 workbook tabs, validates live Original vs Improved formula parity, enforces 6-role RBAC, and supports clean empty resets."
        steps={[
          {
            id: 'adm-1',
            stepNumber: '01 · INVENTORY',
            title: '97 Source Worksheets',
            subtitle: 'Complete workbook cell & module lineage mapped to SQLite tables.',
            metric: `${verifiedSheets}/${sheets.length} Verified`,
            metricNote: `${formatNum(totalFormulas)} formulas`,
            tone: 'primary',
            icon: <FileSpreadsheet className="w-4 h-4" />,
          },
          {
            id: 'adm-2',
            stepNumber: '02 · FORMULA AUDIT',
            title: 'Live Engine Validation',
            subtitle: 'Compares Excel cached values against TypeScript Original/Improved engines.',
            metric: `${formulas.length} Core Nodes`,
            metricNote: 'Automated parity check',
            tone: 'success',
            icon: <CheckCircle2 className="w-4 h-4" />,
          },
          {
            id: 'adm-3',
            stepNumber: '03 · ACCESS & AUDIT',
            title: 'RBAC & Immutable Log',
            subtitle: '6-role permissions with full actor/timestamp mutation history.',
            metric: `${logs.length} Audit Events`,
            metricNote: '6 enforced RBAC roles',
            tone: 'neutral',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
          {
            id: 'adm-4',
            stepNumber: '04 · LIFECYCLE',
            title: 'Kosong Semua / Baseline',
            subtitle: 'Clean wipe to 0 business rows or instant 5-outlet seed restore.',
            metric: 'Schema Preserved',
            metricNote: 'Safe zero-state & seed recovery',
            tone: 'warning',
            icon: <Lock className="w-4 h-4" />,
          },
        ]}
      />

      {subTab === 'updates' && <DesktopUpdatesPanel />}

      {subTab === 'worksheets' && (
        <div className="space-y-4">
          <SectionCard title="Mapped Formulas & Worksheet Coverage by Business Module">
            <EChartBox
              option={wsCoverageChart}
              height={Math.max(240, modEntries.length * 24)}
              darkMode={darkMode}
              ariaLabel="Horizontal bar chart of mapped Excel formulas across business modules"
              isEmpty={modEntries.length === 0}
            />
          </SectionCard>

          <DataTable
            rows={sheets}
            columns={sheetCols}
            rowKey={(r) => r.id}
            searchFilter={(r, q) => r.sheet_name.toLowerCase().includes(q) || r.module_name.toLowerCase().includes(q)}
            searchPlaceholder="Search all 97 worksheets by name or module..."
            pageSize={15}
          />
        </div>
      )}

      {subTab === 'formulas' && (
        <DataTable
          rows={formulas}
          columns={formulaCols}
          rowKey={(r) => r.id}
          searchFilter={(r, q) =>
            r.formula_id.toLowerCase().includes(q) ||
            r.output_metric.toLowerCase().includes(q) ||
            r.source_sheet.toLowerCase().includes(q)
          }
          searchPlaceholder="Search formula ID, sheet, or output metric..."
          pageSize={12}
        />
      )}

      {subTab === 'rbac' && (
        <SectionCard
          title="Configurable Enterprise RBAC Permission Matrix (16 Roles)"
          subtitle="Granular Hub, Module, Action (Read / Create / Update / Approve / Admin) and Outlet-scope controls enforced by backend middleware."
          headerRight={
            <select
              value={selectedRbacRole}
              onChange={(e) => setSelectedRbacRole(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            >
              {rbacRoles.map((r) => (
                <option key={r.role_code} value={r.role_code}>
                  {r.role_code} — {r.role_name}
                </option>
              ))}
            </select>
          }
        >
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Hub</th>
                  <th scope="col" className="py-2 text-left">Module ID</th>
                  <th scope="col" className="py-2 text-center">Read</th>
                  <th scope="col" className="py-2 text-center">Create</th>
                  <th scope="col" className="py-2 text-center">Update</th>
                  <th scope="col" className="py-2 text-center">Approve</th>
                  <th scope="col" className="py-2 text-center">Admin</th>
                  <th scope="col" className="py-2 text-left">Outlet Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rbacPerms
                  .filter((p) => p.role_code === selectedRbacRole)
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-mono text-[11px] text-slate-500">{p.hub_code}</td>
                      <td className="py-2 font-mono font-semibold">{p.module_id}</td>
                      {(['can_read', 'can_create', 'can_update', 'can_approve', 'can_admin'] as const).map((col) => (
                        <td key={col} className="py-2 text-center">
                          <input
                            type="checkbox"
                            checked={p[col] === 1}
                            onChange={() => handleTogglePerm(p, col)}
                            className="h-3.5 w-3.5 accent-blue-700 cursor-pointer"
                            aria-label={`${p.role_code} ${p.module_id} ${col}`}
                          />
                        </td>
                      ))}
                      <td className="py-2 font-mono text-[11px]">{p.outlet_scope}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {subTab === 'backups' && (
        <SectionCard
          title="SQLite Database Backup & Integrity Verification"
          subtitle={
            dbIntegrity
              ? `Live Integrity: ${dbIntegrity.integrityStatus} (${dbIntegrity.sqliteIntegrity}) · ${dbIntegrity.tableCount} tables · ${dbIntegrity.unbalancedPostedJournals} unbalanced posted JEs`
              : 'Database health status'
          }
          headerRight={
            <button
              type="button"
              disabled={lifecycleBusy}
              onClick={handleCreateBackup}
              className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded hover:bg-blue-800 disabled:opacity-50"
            >
              Create Verified SQLite Snapshot
            </button>
          }
        >
          {backups.length === 0 ? (
            <EmptyState
              compact
              title="No Backup Snapshots Created Yet"
              description="Click 'Create Verified SQLite Snapshot' to write an atomic VACUUM INTO backup and verify restore integrity."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left">Snapshot Code</th>
                    <th className="py-2 text-left">Path</th>
                    <th className="py-2 text-right">Size</th>
                    <th className="py-2 text-left">Integrity</th>
                    <th className="py-2 text-left">Restore Verified</th>
                    <th className="py-2 text-left">Created At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {backups.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 font-semibold">{b.snapshot_code}</td>
                      <td className="py-2 text-slate-500">{b.file_path}</td>
                      <td className="py-2 text-right">{(b.size_bytes / 1024).toFixed(1)} KB</td>
                      <td className="py-2">{b.integrity_status}</td>
                      <td className="py-2">{b.verified_restore ? 'VERIFIED' : 'PENDING'}</td>
                      <td className="py-2 text-slate-500">{b.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {subTab === 'audit' && (
        <SectionCard title="Immutable Governance Audit Log">
          {logs.length === 0 ? (
            <EmptyState
              compact
              title="No Audit Events Recorded Yet"
              description="Perform any POS, Journal, Assumption, or Expansion action to log an entry."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Timestamp</th>
                    <th scope="col" className="py-2 text-left">Actor & Role</th>
                    <th scope="col" className="py-2 text-left">Action</th>
                    <th scope="col" className="py-2 text-left">Entity</th>
                    <th scope="col" className="py-2 text-left">Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 font-mono text-slate-500 dark:text-slate-400">{l.created_at}</td>
                      <td className="py-2 font-medium">
                        {l.actor_name} · {l.actor_role}
                      </td>
                      <td className="py-2 font-mono">{l.action}</td>
                      <td className="py-2 font-mono">
                        {l.entity_type}#{l.entity_id}
                      </td>
                      <td className="py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {l.details_json}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {resetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setResetOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-reset-title"
            onSubmit={handleResetAllEmpty}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 id="admin-reset-title" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Confirm Reset All Data to Empty (Kosong Semua)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  All outlets, POS sales, products, inventory, employees, journal entries, budgets, assumptions, risks, Monte Carlo runs, and synthetic datasets will be permanently cleared to 0 rows.
                </p>
              </div>
            </div>
            <div className="text-xs">
              <label htmlFor="admin-reset-input" className="block text-slate-600 dark:text-slate-300 mb-1">
                Type <span className="font-mono font-bold text-red-600">RESET</span> to confirm:
              </label>
              <input
                id="admin-reset-input"
                autoFocus
                value={resetText}
                onChange={(e) => setResetText(e.target.value)}
                placeholder="RESET"
                className="w-full min-h-[38px] px-3 py-2 text-sm font-mono border border-slate-300 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="min-h-[34px] px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetText.trim() !== 'RESET' || lifecycleBusy}
                className="min-h-[34px] px-4 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded disabled:opacity-40"
              >
                {lifecycleBusy ? 'Clearing...' : 'Reset Empty Now'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
