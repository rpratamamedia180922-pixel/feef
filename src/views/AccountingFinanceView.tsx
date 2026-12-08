import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import { BookCheck, Eye, FileSpreadsheet, GitCompareArrows, Lock, Plus, RotateCcw, Scale, ShieldCheck, Unlock } from 'lucide-react';

interface AccountRow {
  id: number;
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
}

interface JournalRow {
  id: number;
  entry_number: string;
  entry_date: string;
  outlet_name: string | null;
  source_type: string;
  source_ref: string;
  description: string;
  total_debit: number;
  total_credit: number;
  status: string;
  attachment_ref?: string;
  is_recurring?: number;
  created_by: string;
}

interface TrialBalanceRow {
  id: number;
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  total_debit: number;
  total_credit: number;
}

interface ActualSummary {
  revenue: number;
  cogs: number;
  grossProfit: number;
  opex: number;
  ebitda: number;
  tax: number;
  netIncome: number;
  assets: number;
  liabilities: number;
  equity: number;
  bsVariance: number;
}

interface BudgetRow {
  id: number;
  period_ym: string;
  budget_revenue_idr: number;
  budget_cogs_idr: number;
  budget_opex_idr: number;
  budget_ebitda_idr: number;
  actual_revenue: number;
  actual_cogs: number;
  actual_opex: number;
  actual_ebitda: number;
  revenue_variance_idr: number;
  ebitda_variance_idr: number;
}

interface PeriodLockRow {
  id: number;
  period_ym: string;
  is_locked: number;
  locked_by: string;
  locked_at: string;
  notes: string;
}

interface LedgerDrilldown {
  account: AccountRow;
  entries: Array<{
    entry_number: string;
    entry_date: string;
    period_ym: string;
    source_type: string;
    description: string;
    status: string;
    debit_idr: number;
    credit_idr: number;
    memo: string;
  }>;
}

export function AccountingFinanceView({ onChanged, darkMode = false }: { onChanged: () => void; darkMode?: boolean }) {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [journals, setJournals] = useState<JournalRow[]>([]);
  const [tb, setTb] = useState<TrialBalanceRow[]>([]);
  const [actual, setActual] = useState<ActualSummary | null>(null);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [periodLocks, setPeriodLocks] = useState<PeriodLockRow[]>([]);
  const [drilldown, setDrilldown] = useState<LedgerDrilldown | null>(null);
  const [subTab, setSubTab] = useState<'tb' | 'journals' | 'budgets' | 'coa' | 'locks'>('tb');
  const [showNewJe, setShowNewJe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [bForm, setBForm] = useState({
    period_ym: '2026-12',
    budget_revenue_idr: 600000000,
    budget_cogs_idr: 234000000,
    budget_opex_idr: 220000000,
  });

  const [jeForm, setJeForm] = useState({
    entry_date: new Date().toISOString().slice(0, 10),
    source_type: 'MANUAL' as 'MANUAL' | 'RECURRING' | 'ADJUSTMENT',
    description: 'Monthly Store Maintenance Expense',
    drAccount: '6103',
    crAccount: '1101',
    debitAmount: 4500000,
    creditAmount: 4500000,
    attachment_ref: 'INV-MNT-2026-12',
    is_recurring: false,
  });

  const [coaForm, setCoaForm] = useState({
    account_code: '',
    account_name: '',
    account_type: 'OPEX',
    normal_balance: 'DEBIT',
  });

  const [lockForm, setLockForm] = useState({
    period_ym: new Date().toISOString().slice(0, 7),
    is_locked: true,
    notes: 'Month-end close finalized',
  });

  const load = async () => {
    const [res, bRes, lRes] = await Promise.all([
      apiFetch<{
        accounts: AccountRow[];
        journals: JournalRow[];
        trialBalance: TrialBalanceRow[];
        actualSummary: ActualSummary;
      }>('/api/v1/accounting/overview'),
      apiFetch<BudgetRow[]>('/api/v1/accounting/budgets'),
      apiFetch<PeriodLockRow[]>('/api/v1/accounting/period-locks'),
    ]);
    setAccounts(res.accounts);
    setJournals(res.journals);
    setTb(res.trialBalance);
    setActual(res.actualSummary);
    setBudgets(bRes);
    setPeriodLocks(lRes);
  };

  useEffect(() => {
    load();
  }, []);

  const jeUnbalanced = Math.abs(jeForm.debitAmount - jeForm.creditAmount) > 0.01 || jeForm.debitAmount <= 0;

  const handlePostManualJe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (jeUnbalanced) {
      setError(`Unbalanced journal rejected before commit: Debit (${jeForm.debitAmount}) must equal Credit (${jeForm.creditAmount}).`);
      return;
    }
    try {
      await apiFetch('/api/v1/journals', {
        method: 'POST',
        body: JSON.stringify({
          entry_date: jeForm.entry_date,
          source_type: jeForm.source_type,
          description: jeForm.description,
          attachment_ref: jeForm.attachment_ref,
          is_recurring: jeForm.is_recurring || jeForm.source_type === 'RECURRING',
          lines: [
            { account_code: jeForm.drAccount, debit_idr: jeForm.debitAmount, credit_idr: 0, memo: `${jeForm.source_type} Debit` },
            { account_code: jeForm.crAccount, debit_idr: 0, credit_idr: jeForm.creditAmount, memo: `${jeForm.source_type} Credit` },
          ],
        }),
      });
      setNotice(`Balanced ${jeForm.source_type} double-entry journal posted immutably to General Ledger.`);
      setShowNewJe(false);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Posting failed');
    }
  };

  const handleReverse = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/journals/${id}/reverse`, { method: 'POST' });
      setNotice('Journal reversed via auditable mirror entry (original record preserved).');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reversal failed');
    }
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/accounting/budgets', { method: 'POST', body: JSON.stringify(bForm) });
      setNotice(`Budget target saved for ${bForm.period_ym} and reconciled against posted GL actuals.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save budget');
    }
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/accounting/coa', {
        method: 'POST',
        body: JSON.stringify(coaForm),
      });
      setNotice(`Account ${coaForm.account_code} (${coaForm.account_name}) added to Chart of Accounts.`);
      setCoaForm({ account_code: '', account_name: '', account_type: 'OPEX', normal_balance: 'DEBIT' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add COA account');
    }
  };

  const handleSaveLock = async (periodYm: string, isLocked: boolean, notesText: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/accounting/period-locks', {
        method: 'POST',
        body: JSON.stringify({ period_ym: periodYm, is_locked: isLocked, notes: notesText }),
      });
      setNotice(`Accounting period ${periodYm} is now ${isLocked ? 'LOCKED (postings blocked)' : 'OPEN'}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update period lock');
    }
  };

  const handleOpenDrilldown = async (accountCode: string) => {
    setError(null);
    try {
      const res = await apiFetch<LedgerDrilldown>(`/api/v1/accounting/ledger/${encodeURIComponent(accountCode)}`);
      setDrilldown(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load account ledger');
    }
  };

  const totalTbDr = tb.reduce((s, r) => s + r.total_debit, 0);
  const totalTbCr = tb.reduce((s, r) => s + r.total_credit, 0);
  const tbBalanced = Math.abs(totalTbDr - totalTbCr) < 1;
  const postedCount = journals.filter((j) => j.status === 'POSTED').length;
  const reversalCount = journals.filter((j) => j.source_type === 'REVERSAL').length;
  const lockedPeriodCount = periodLocks.filter((p) => p.is_locked === 1).length;

  const tbTypeMap = new Map<string, { dr: number; cr: number }>();
  for (const row of tb) {
    const prev = tbTypeMap.get(row.account_type) ?? { dr: 0, cr: 0 };
    tbTypeMap.set(row.account_type, { dr: prev.dr + row.total_debit, cr: prev.cr + row.total_credit });
  }
  const tbTypeEntries = Array.from(tbTypeMap.entries());

  const tbChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 68, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: tbTypeEntries.map(([t]) => t), axisLabel: { fontSize: 10 } },
    yAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` },
    },
    series: [
      {
        name: 'Debit Movement',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: tbTypeEntries.map(([, v]) => Math.round(v.dr)),
      },
      {
        name: 'Credit Movement',
        type: 'bar' as const,
        itemStyle: { color: '#059669' },
        data: tbTypeEntries.map(([, v]) => Math.round(v.cr)),
      },
    ],
  };

  const budgetChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 68, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: budgets.map((b) => b.period_ym), axisLabel: { fontSize: 10 } },
    yAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` },
    },
    series: [
      { name: 'Budget Rev', type: 'bar' as const, itemStyle: { color: '#94a3b8' }, data: budgets.map((b) => Math.round(b.budget_revenue_idr)) },
      { name: 'Actual Rev', type: 'bar' as const, itemStyle: { color: '#1d4ed8' }, data: budgets.map((b) => Math.round(b.actual_revenue)) },
      { name: 'Budget EBITDA', type: 'bar' as const, itemStyle: { color: '#cbd5e1' }, data: budgets.map((b) => Math.round(b.budget_ebitda_idr)) },
      { name: 'Actual EBITDA', type: 'bar' as const, itemStyle: { color: '#059669' }, data: budgets.map((b) => Math.round(b.actual_ebitda)) },
    ],
  };

  const jeCols: ColumnDef<JournalRow>[] = [
    { key: 'num', header: 'Entry #', render: (r) => <span className="font-mono text-xs">{r.entry_number}</span> },
    { key: 'date', header: 'Date', render: (r) => <span className="font-mono text-xs">{r.entry_date}</span> },
    {
      key: 'desc',
      header: 'Description & Source',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{r.description}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {r.source_type} · {r.source_ref} · By {r.created_by}
            {r.attachment_ref ? ` · Ref: ${r.attachment_ref}` : ''}
          </div>
        </div>
      ),
    },
    { key: 'dr', header: 'Total Debit', align: 'right', render: (r) => formatIDR(r.total_debit) },
    { key: 'cr', header: 'Total Credit', align: 'right', render: (r) => formatIDR(r.total_credit) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusIndicator kind={r.status === 'POSTED' ? 'success' : 'warning'} label={r.status} />,
    },
    {
      key: 'act',
      header: 'Control',
      align: 'right',
      render: (r) =>
        r.status === 'POSTED' && r.source_type !== 'REVERSAL' ? (
          <button
            type="button"
            onClick={() => handleReverse(r.id)}
            className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" /> Reverse
          </button>
        ) : (
          <span className="text-xs text-slate-400">Immutable</span>
        ),
    },
  ];

  // Running balance for drilldown
  let runningBal = 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 07 · Worksheets 50_Chart_of_Accounts – 53_Trial_Balance"
        title="Double-Entry Accounting, General Ledger, Period Locks & Trial Balance"
        subtitle="Actual Ledger Books (Manual, Recurring, Adjustment & POS Auto-Postings · Period Close Controls)"
        actions={
          <button
            type="button"
            onClick={() => setShowNewJe((v) => !v)}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> {showNewJe ? 'Close Journal Form' : 'Post Journal Entry'}
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      {/* Actual Ledger Summary Cards */}
      {actual && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <StatCard label="Actual GL Revenue" value={formatIDR(actual.revenue, true)} />
          <StatCard label="Actual GL Assets" value={formatIDR(actual.assets, true)} />
          <StatCard label="Actual Liabilities" value={formatIDR(actual.liabilities, true)} />
          <StatCard label="Locked Periods" value={`${lockedPeriodCount} Period(s)`} subtext={`${periodLocks.length} tracked`} />
          <StatCard
            label="Trial Balance Check"
            value={`Diff ${formatIDR(totalTbDr - totalTbCr)}`}
            tone={tbBalanced ? 'success' : 'danger'}
            statusText={tbBalanced ? 'Balanced' : 'Out of Balance'}
          />
        </div>
      )}

      <WorkflowDiagram
        title="Immutable Double-Entry Accounting Cycle (50_COA → 51_General_Journal → 52_GL → 53_Trial_Balance)"
        subtitle="Enforces DR = CR parity and period-lock close controls before committing ledger movements."
        steps={[
          {
            id: 'gl-1',
            stepNumber: '01 · SOURCES',
            title: 'POS, GRN, Manual & Recurring',
            subtitle: 'Operational sub-ledgers, manual entries & period adjustments.',
            metric: `${journals.length} Journal Entries`,
            metricNote: `${accounts.length} COA accounts`,
            tone: 'primary',
            icon: <FileSpreadsheet className="w-4 h-4" />,
          },
          {
            id: 'gl-2',
            stepNumber: '02 · VALIDATION',
            title: 'DR = CR & Period Lock Gate',
            subtitle: 'Blocks unbalanced postings and entries dated inside locked months.',
            metric: `Diff ${formatIDR(totalTbDr - totalTbCr)}`,
            metricNote: `${lockedPeriodCount} locked close period(s)`,
            tone: tbBalanced ? 'success' : 'danger',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
          {
            id: 'gl-3',
            stepNumber: '03 · IMMUTABLE GL',
            title: 'Posted General Ledger',
            subtitle: 'Click any account in Trial Balance / COA to inspect full running ledger.',
            metric: `${postedCount} Posted`,
            metricNote: formatIDR(totalTbDr, true),
            tone: 'success',
            icon: <BookCheck className="w-4 h-4" />,
          },
          {
            id: 'gl-4',
            stepNumber: '04 · REVERSALS',
            title: 'Audit Mirror Reversals',
            subtitle: 'Voided transactions generate opposite-sign mirror entries.',
            metric: `${reversalCount} Reversals`,
            metricNote: 'Original audit trail intact',
            tone: 'neutral',
            icon: <GitCompareArrows className="w-4 h-4" />,
          },
          {
            id: 'gl-5',
            stepNumber: '05 · TRIAL BALANCE',
            title: 'Live Trial Balance & Budget',
            subtitle: 'Feeds Financial Statements Actual vs Budget vs Forecast matrix.',
            metric: formatIDR(actual?.assets ?? 0, true),
            metricNote: 'Total GL Assets',
            tone: 'primary',
            icon: <Scale className="w-4 h-4" />,
          },
        ]}
      />

      {showNewJe && (
        <SectionCard
          title="Post Double-Entry Journal (Manual / Recurring / Adjustment)"
          subtitle="Protected by DR = CR parity validation and accounting period locks."
          headerRight={
            <StatusIndicator
              kind={jeUnbalanced ? 'danger' : 'success'}
              label={jeUnbalanced ? `UNBALANCED (Δ ${formatIDR(jeForm.debitAmount - jeForm.creditAmount)})` : 'BALANCED DR = CR'}
            />
          }
        >
          <form onSubmit={handlePostManualJe} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="je-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Entry Date
                </label>
                <input
                  id="je-date"
                  type="date"
                  value={jeForm.entry_date}
                  onChange={(e) => setJeForm({ ...jeForm, entry_date: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label htmlFor="je-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Journal Type
                </label>
                <select
                  id="je-type"
                  value={jeForm.source_type}
                  onChange={(e) => setJeForm({ ...jeForm, source_type: e.target.value as 'MANUAL' | 'RECURRING' | 'ADJUSTMENT' })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="MANUAL">MANUAL</option>
                  <option value="RECURRING">RECURRING</option>
                  <option value="ADJUSTMENT">ADJUSTMENT</option>
                </select>
              </div>
              <div>
                <label htmlFor="je-ref" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Supporting Document Ref
                </label>
                <input
                  id="je-ref"
                  value={jeForm.attachment_ref}
                  onChange={(e) => setJeForm({ ...jeForm, attachment_ref: e.target.value })}
                  placeholder="INV / Memo Ref"
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label htmlFor="je-desc" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Journal Description
                </label>
                <input
                  id="je-desc"
                  required
                  value={jeForm.description}
                  onChange={(e) => setJeForm({ ...jeForm, description: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label htmlFor="je-dr" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Debit Account
                </label>
                <select
                  id="je-dr"
                  value={jeForm.drAccount}
                  onChange={(e) => setJeForm({ ...jeForm, drAccount: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.account_code}>
                      DR {a.account_code} {a.account_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="je-dramt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Debit Amount (IDR)
                </label>
                <input
                  id="je-dramt"
                  type="number"
                  min={0}
                  value={jeForm.debitAmount}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setJeForm({ ...jeForm, debitAmount: v, creditAmount: v });
                  }}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <div>
                <label htmlFor="je-cr" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Credit Account
                </label>
                <select
                  id="je-cr"
                  value={jeForm.crAccount}
                  onChange={(e) => setJeForm({ ...jeForm, crAccount: e.target.value })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.account_code}>
                      CR {a.account_code} {a.account_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="je-cramt" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Credit Amount (IDR)
                </label>
                <input
                  id="je-cramt"
                  type="number"
                  min={0}
                  value={jeForm.creditAmount}
                  onChange={(e) => setJeForm({ ...jeForm, creditAmount: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={jeUnbalanced}
                className="min-h-[36px] px-4 py-1.5 font-medium bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded whitespace-nowrap"
              >
                Post Journal Entry
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Segmented Sub-Tab Controls */}
      <div
        role="tablist"
        aria-label="Accounting ledger views"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'tb', label: 'Trial Balance & Drilldown (53_TB)' },
          { id: 'journals', label: `General Journal (${journals.length})` },
          { id: 'budgets', label: `Budget vs Actual (${budgets.length})` },
          { id: 'coa', label: `Chart of Accounts (${accounts.length})` },
          { id: 'locks', label: `Period Locks (${lockedPeriodCount} Locked)` },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={subTab === t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Account Ledger Drilldown Drawer/Panel */}
      {drilldown && (
        <SectionCard
          title={`General Ledger Account Drilldown: ${drilldown.account.account_code} — ${drilldown.account.account_name}`}
          subtitle={`Account Type: ${drilldown.account.account_type} · Normal Balance: ${drilldown.account.normal_balance} · ${drilldown.entries.length} ledger postings`}
          headerRight={
            <button
              type="button"
              onClick={() => setDrilldown(null)}
              className="px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Close Drilldown
            </button>
          }
        >
          {drilldown.entries.length === 0 ? (
            <EmptyState compact title="No Ledger Movements" description="This account has zero posted journal lines." />
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Entry #</th>
                    <th scope="col" className="py-2 text-left">Date</th>
                    <th scope="col" className="py-2 text-left">Type</th>
                    <th scope="col" className="py-2 text-left">Description / Memo</th>
                    <th scope="col" className="py-2 text-right">Debit</th>
                    <th scope="col" className="py-2 text-right">Credit</th>
                    <th scope="col" className="py-2 text-right">Running Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {drilldown.entries.map((e, idx) => {
                    const delta = drilldown.account.normal_balance === 'CREDIT' ? e.credit_idr - e.debit_idr : e.debit_idr - e.credit_idr;
                    runningBal += delta;
                    return (
                      <tr key={`${e.entry_number}-${idx}`}>
                        <td className="py-2">{e.entry_number}</td>
                        <td className="py-2">{e.entry_date}</td>
                        <td className="py-2 font-sans">{e.source_type}</td>
                        <td className="py-2 font-sans">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{e.description}</div>
                          {e.memo && <div className="text-[11px] text-slate-500 dark:text-slate-400">{e.memo}</div>}
                        </td>
                        <td className="py-2 text-right">{e.debit_idr > 0 ? formatIDR(e.debit_idr) : '—'}</td>
                        <td className="py-2 text-right">{e.credit_idr > 0 ? formatIDR(e.credit_idr) : '—'}</td>
                        <td className="py-2 text-right font-semibold">{formatIDR(runningBal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {subTab === 'tb' && (
        <div className="space-y-4">
          <SectionCard title="General Ledger Debit vs Credit Movements by Account Type">
            <EChartBox
              option={tbChart}
              height={230}
              darkMode={darkMode}
              ariaLabel="Grouped bar chart of debit and credit movements by chart of accounts classification"
              isEmpty={tbTypeEntries.length === 0 || (totalTbDr === 0 && totalTbCr === 0)}
            />
          </SectionCard>

          <SectionCard title="Live Trial Balance (Click any account to inspect running General Ledger)">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Code</th>
                    <th scope="col" className="py-2 text-left">Account Name</th>
                    <th scope="col" className="py-2 text-left">Type</th>
                    <th scope="col" className="py-2 text-right">Debit Movement</th>
                    <th scope="col" className="py-2 text-right">Credit Movement</th>
                    <th scope="col" className="py-2 text-right">Net Balance</th>
                    <th scope="col" className="py-2 text-right">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tb.map((r) => {
                    const net = r.normal_balance === 'CREDIT' ? r.total_credit - r.total_debit : r.total_debit - r.total_credit;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 font-mono">{r.account_code}</td>
                        <td className="py-2 font-medium">{r.account_name}</td>
                        <td className="py-2 text-slate-500 dark:text-slate-400">{r.account_type}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(r.total_debit)}</td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(r.total_credit)}</td>
                        <td className="py-2 text-right font-mono tabular-nums font-medium">{formatIDR(net)}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenDrilldown(r.account_code)}
                            className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3" aria-hidden="true" /> Ledger
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 dark:border-slate-700 font-semibold">
                    <td colSpan={3} className="py-2.5">
                      Trial Balance Totals (Debit = Credit Verified)
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(totalTbDr)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(totalTbCr)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatIDR(totalTbDr - totalTbCr)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {subTab === 'journals' && (
        <DataTable
          rows={journals}
          columns={jeCols}
          rowKey={(r) => r.id}
          pageSize={10}
          emptyTitle="No journal entries posted"
          emptyDescription="Post a manual journal or operational transaction to view General Journal lines."
        />
      )}

      {subTab === 'budgets' && (
        <div className="space-y-4">
          <SectionCard title="Budget vs Actual Revenue & EBITDA Performance">
            <EChartBox
              option={budgetChart}
              height={240}
              darkMode={darkMode}
              ariaLabel="Grouped bar chart comparing monthly budget targets against actual posted GL revenue and EBITDA"
              isEmpty={budgets.length === 0}
            />
          </SectionCard>

          <SectionCard title="Monthly Budget Targets vs Actual Posted GL">
            <form onSubmit={handleSaveBudget} className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <label htmlFor="bud-ym" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Period (YYYY-MM)
                </label>
                <input
                  id="bud-ym"
                  required
                  value={bForm.period_ym}
                  onChange={(e) => setBForm({ ...bForm, period_ym: e.target.value })}
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bud-rev" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Budget Revenue
                </label>
                <input
                  id="bud-rev"
                  type="number"
                  value={bForm.budget_revenue_idr}
                  onChange={(e) => setBForm({ ...bForm, budget_revenue_idr: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bud-cogs" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Budget COGS
                </label>
                <input
                  id="bud-cogs"
                  type="number"
                  value={bForm.budget_cogs_idr}
                  onChange={(e) => setBForm({ ...bForm, budget_cogs_idr: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bud-opex" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Budget Opex
                </label>
                <input
                  id="bud-opex"
                  type="number"
                  value={bForm.budget_opex_idr}
                  onChange={(e) => setBForm({ ...bForm, budget_opex_idr: Number(e.target.value) })}
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <button type="submit" className="min-h-[34px] px-3 py-1.5 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded whitespace-nowrap">
                Save Budget
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Period</th>
                    <th scope="col" className="py-2 text-right">Budget Rev</th>
                    <th scope="col" className="py-2 text-right">Actual Rev</th>
                    <th scope="col" className="py-2 text-right">Rev Variance</th>
                    <th scope="col" className="py-2 text-right">Budget EBITDA</th>
                    <th scope="col" className="py-2 text-right">Actual EBITDA</th>
                    <th scope="col" className="py-2 text-right">EBITDA Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {budgets.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 font-medium">{b.period_ym}</td>
                      <td className="py-2 text-right">{formatIDR(b.budget_revenue_idr, true)}</td>
                      <td className="py-2 text-right">{formatIDR(b.actual_revenue, true)}</td>
                      <td className={`py-2 text-right ${b.revenue_variance_idr >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {b.revenue_variance_idr >= 0 ? '+' : ''}
                        {formatIDR(b.revenue_variance_idr, true)}
                      </td>
                      <td className="py-2 text-right">{formatIDR(b.budget_ebitda_idr, true)}</td>
                      <td className="py-2 text-right">{formatIDR(b.actual_ebitda, true)}</td>
                      <td className={`py-2 text-right ${b.ebitda_variance_idr >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {b.ebitda_variance_idr >= 0 ? '+' : ''}
                        {formatIDR(b.ebitda_variance_idr, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {subTab === 'coa' && (
        <SectionCard title="Chart of Accounts Registry (50_Chart_of_Accounts)" subtitle="Add custom GL accounts and click any account to view its running General Ledger">
          <form onSubmit={handleAddAccount} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <label htmlFor="coa-code" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Account Code
              </label>
              <input
                id="coa-code"
                required
                value={coaForm.account_code}
                onChange={(e) => setCoaForm({ ...coaForm, account_code: e.target.value })}
                placeholder="e.g. 6105"
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="coa-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Account Name
              </label>
              <input
                id="coa-name"
                required
                value={coaForm.account_name}
                onChange={(e) => setCoaForm({ ...coaForm, account_name: e.target.value })}
                placeholder="e.g. Delivery Packaging Materials"
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="coa-type" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Classification
              </label>
              <select
                id="coa-type"
                value={coaForm.account_type}
                onChange={(e) => {
                  const t = e.target.value;
                  const nb = ['ASSET', 'COGS', 'OPEX', 'TAX'].includes(t) ? 'DEBIT' : 'CREDIT';
                  setCoaForm({ ...coaForm, account_type: t, normal_balance: nb });
                }}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                <option value="ASSET">ASSET</option>
                <option value="LIABILITY">LIABILITY</option>
                <option value="EQUITY">EQUITY</option>
                <option value="REVENUE">REVENUE</option>
                <option value="COGS">COGS</option>
                <option value="OPEX">OPEX</option>
                <option value="TAX">TAX</option>
              </select>
            </div>
            <button type="submit" className="min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium whitespace-nowrap">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Account
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Account Code</th>
                  <th scope="col" className="py-2 text-left">Account Name</th>
                  <th scope="col" className="py-2 text-left">Classification</th>
                  <th scope="col" className="py-2 text-left">Normal Balance</th>
                  <th scope="col" className="py-2 text-right">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 font-mono">{a.account_code}</td>
                    <td className="py-2 font-medium">{a.account_name}</td>
                    <td className="py-2">{a.account_type}</td>
                    <td className="py-2 font-mono">{a.normal_balance}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenDrilldown(a.account_code)}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {subTab === 'locks' && (
        <SectionCard
          title="Accounting Period Locking & Close Controls"
          subtitle="Locked periods strictly reject any journal entry dated inside that YYYY-MM month."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveLock(lockForm.period_ym, lockForm.is_locked, lockForm.notes);
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs"
          >
            <div>
              <label htmlFor="lock-ym" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Accounting Period (YYYY-MM)
              </label>
              <input
                id="lock-ym"
                type="month"
                required
                value={lockForm.period_ym}
                onChange={(e) => setLockForm({ ...lockForm, period_ym: e.target.value })}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label htmlFor="lock-state" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Lock Action
              </label>
              <select
                id="lock-state"
                value={lockForm.is_locked ? '1' : '0'}
                onChange={(e) => setLockForm({ ...lockForm, is_locked: e.target.value === '1' })}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                <option value="1">LOCK PERIOD (Freeze Posting)</option>
                <option value="0">OPEN PERIOD (Allow Posting)</option>
              </select>
            </div>
            <div>
              <label htmlFor="lock-notes" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Close Notes
              </label>
              <input
                id="lock-notes"
                value={lockForm.notes}
                onChange={(e) => setLockForm({ ...lockForm, notes: e.target.value })}
                className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <button type="submit" className="min-h-[34px] px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium whitespace-nowrap">
              Apply Period Control
            </button>
          </form>

          {periodLocks.length === 0 ? (
            <EmptyState compact title="No Period Locks Configured" description="Add a period above to lock or unlock monthly GL posting." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-2 text-left">Period</th>
                    <th scope="col" className="py-2 text-left">Status</th>
                    <th scope="col" className="py-2 text-left">Locked By</th>
                    <th scope="col" className="py-2 text-left">Notes</th>
                    <th scope="col" className="py-2 text-right">Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {periodLocks.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-mono font-semibold">{p.period_ym}</td>
                      <td className="py-2">
                        <StatusIndicator kind={p.is_locked === 1 ? 'warning' : 'success'} label={p.is_locked === 1 ? 'LOCKED' : 'OPEN'} />
                      </td>
                      <td className="py-2 text-slate-500 dark:text-slate-400">{p.locked_by}</td>
                      <td className="py-2">{p.notes}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSaveLock(p.period_ym, p.is_locked !== 1, p.notes)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap"
                        >
                          {p.is_locked === 1 ? (
                            <>
                              <Unlock className="w-3 h-3" aria-hidden="true" /> Unlock
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" aria-hidden="true" /> Lock
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}
