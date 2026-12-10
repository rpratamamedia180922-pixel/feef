import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { SectionCard, StatusIndicator } from '../../components/ui';
import type { FinanceControlOverviewResponse, Outlet } from '../../types/platform';
import { ArrowLeftRight, CheckCircle2, FileText, Lock, Plus, Play, RotateCcw, ShieldAlert } from 'lucide-react';

interface LedgerPagesProps {
  page: 'ledger' | 'journals' | 'statements';
  data: FinanceControlOverviewResponse;
  outlets: Outlet[];
  onChanged: () => Promise<void>;
  onBanner: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

type StatementTab = 'PNL' | 'BS' | 'CF' | 'TB' | 'AR' | 'AP' | 'EQUITY';

export function FinanceLedgerPages({ page, data, outlets, onChanged, onBanner }: LedgerPagesProps) {
  const [selectedAcctCode, setSelectedAcctCode] = useState<string>('1101');
  const [acctSearch, setAcctSearch] = useState('');
  const [stmtTab, setStmtTab] = useState<StatementTab>('PNL');

  // COA Form
  const [coaCode, setCoaCode] = useState('');
  const [coaName, setCoaName] = useState('');
  const [coaType, setCoaType] = useState<'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'COGS' | 'OPEX' | 'TAX'>('OPEX');
  const [coaNormal, setCoaNormal] = useState<'DEBIT' | 'CREDIT'>('DEBIT');
  const [coaParent, setCoaParent] = useState('');

  // Journal Entry Composer
  const [jeDate, setJeDate] = useState(new Date().toISOString().slice(0, 10));
  const [jeDesc, setJeDesc] = useState('');
  const [jeOutletId, setJeOutletId] = useState<string>('');
  const [jeDrAcct, setJeDrAcct] = useState('6103');
  const [jeCrAcct, setJeCrAcct] = useState('1101');
  const [jeAmount, setJeAmount] = useState('2500000');
  const [jeDraftMode, setJeDraftMode] = useState(false);

  // Automated Event Poster
  const [autoEvent, setAutoEvent] = useState('DEPRECIATION_RUN');
  const [autoAmount, setAutoAmount] = useState('0');
  const [busy, setBusy] = useState(false);

  const handleSaveCoa = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/coa', {
        method: 'POST',
        body: JSON.stringify({
          account_code: coaCode,
          account_name: coaName,
          account_type: coaType,
          normal_balance: coaNormal,
          parent_account: coaParent || null,
        }),
      });
      setCoaCode('');
      setCoaName('');
      onBanner('success', 'Chart of Accounts updated cleanly.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Failed to save COA');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateJournal = async () => {
    const amt = Number(jeAmount || 0);
    if (!jeDesc.trim() || amt <= 0) {
      onBanner('error', 'Provide a journal description and positive IDR amount.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/journals', {
        method: 'POST',
        body: JSON.stringify({
          entry_date: jeDate,
          outlet_id: jeOutletId ? Number(jeOutletId) : null,
          source_type: 'MANUAL',
          description: jeDesc,
          post_immediately: !jeDraftMode,
          lines: [
            { account_code: jeDrAcct, debit_idr: amt, credit_idr: 0, memo: jeDesc },
            { account_code: jeCrAcct, debit_idr: 0, credit_idr: amt, memo: jeDesc },
          ],
        }),
      });
      setJeDesc('');
      onBanner('success', jeDraftMode ? 'Draft journal submitted for Checker approval (SoD enforced).' : 'Balanced double-entry journal posted to GL.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Journal creation rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleJournalDecision = async (id: number, decision: 'APPROVE' | 'REJECT') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/finance/journals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: `Checker ${decision.toLowerCase()} via Finance Control Tower` }),
      });
      onBanner('success', `Journal #${id} ${decision === 'APPROVE' ? 'approved & posted' : 'rejected'}.`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Journal decision rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleReverseJournal = async (id: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/finance/journals/${id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Controlled finance correction reversal' }),
      });
      onBanner('success', `Reversal mirror entry posted; original journal #${id} marked REVERSED.`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Journal reversal failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoPost = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/auto-post', {
        method: 'POST',
        body: JSON.stringify({
          event_code: autoEvent,
          amount_idr: Number(autoAmount || 0),
          period_ym: data.filter.periodYm,
        }),
      });
      onBanner('success', `Automated ${autoEvent} journal generated and linked to source mapping.`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Automated posting failed');
    } finally {
      setBusy(false);
    }
  };

  // PAGE 2: GENERAL LEDGER, COA HIERARCHY & ACCOUNT DRILLDOWN
  if (page === 'ledger') {
    const filteredCoa = data.accounts.filter(
      (a) =>
        a.account_code.toLowerCase().includes(acctSearch.toLowerCase()) ||
        a.account_name.toLowerCase().includes(acctSearch.toLowerCase()) ||
        a.account_type.toLowerCase().includes(acctSearch.toLowerCase())
    );
    const drillLines = data.journalLines.filter((l) => l.account_code === selectedAcctCode);
    const tbMatch = data.cumulativeTrialBalance.find((t) => t.account_code === selectedAcctCode);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard
            title="Chart of Accounts & Cumulative Balances"
            subtitle="Hierarchical COA with parent accounts, statement mapping, and live posted GL balances"
            className="lg:col-span-2"
            headerRight={
              <input
                type="search"
                value={acctSearch}
                onChange={(e) => setAcctSearch(e.target.value)}
                placeholder="Filter code, name, or type..."
                className="min-h-[32px] px-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            }
          >
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="text-left py-2 px-2">Code</th>
                    <th className="text-left py-2 px-2">Account Name</th>
                    <th className="text-left py-2 px-2">Type</th>
                    <th className="text-left py-2 px-2">Parent</th>
                    <th className="text-left py-2 px-2">Stmt</th>
                    <th className="text-right py-2 px-2">Debit</th>
                    <th className="text-right py-2 px-2">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCoa.map((acct) => {
                    const tb = data.cumulativeTrialBalance.find((t) => t.account_code === acct.account_code);
                    const selected = acct.account_code === selectedAcctCode;
                    return (
                      <tr
                        key={acct.id}
                        onClick={() => setSelectedAcctCode(acct.account_code)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-blue-50 dark:bg-blue-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400">{acct.account_code}</td>
                        <td className="py-2 px-2 font-medium text-slate-800 dark:text-slate-200">{acct.account_name}</td>
                        <td className="py-2 px-2 font-mono text-[11px]">{acct.account_type}</td>
                        <td className="py-2 px-2 font-mono text-slate-500">{acct.parent_account || '—'}</td>
                        <td className="py-2 px-2 text-[11px] text-slate-500">{acct.statement_mapping === 'PROFIT_AND_LOSS' ? 'P&L' : 'BS'}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(tb?.total_debit ?? 0)}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(tb?.total_credit ?? 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard title="Add / Update COA Account" subtitle="Extend Chart of Accounts without altering historical postings">
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Account Code</label>
                <input
                  value={coaCode}
                  onChange={(e) => setCoaCode(e.target.value)}
                  placeholder="e.g. 6105"
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Account Name</label>
                <input
                  value={coaName}
                  onChange={(e) => setCoaName(e.target.value)}
                  placeholder="e.g. Store Cleaning & Pest Control"
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">Type</label>
                  <select
                    value={coaType}
                    onChange={(e) => setCoaType(e.target.value as typeof coaType)}
                    className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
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
                <div>
                  <label className="block text-slate-500 mb-1">Normal Balance</label>
                  <select
                    value={coaNormal}
                    onChange={(e) => setCoaNormal(e.target.value as typeof coaNormal)}
                    className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  >
                    <option value="DEBIT">DEBIT</option>
                    <option value="CREDIT">CREDIT</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Parent Account Code (Optional)</label>
                <input
                  value={coaParent}
                  onChange={(e) => setCoaParent(e.target.value)}
                  placeholder="e.g. 6100 or 1101"
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveCoa}
                className="w-full min-h-[36px] bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" /> Save Account
              </button>
            </div>
          </SectionCard>
        </div>

        <SectionCard
          title={`General Ledger Account Drilldown · ${selectedAcctCode} (${tbMatch?.account_name ?? ''})`}
          subtitle={`Cumulative Debit ${formatIDR(tbMatch?.total_debit ?? 0)} vs Credit ${formatIDR(tbMatch?.total_credit ?? 0)}`}
        >
          <div className="overflow-x-auto max-h-[300px]">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Journal #</th>
                  <th className="text-left py-2 px-2">Date</th>
                  <th className="text-left py-2 px-2">Source</th>
                  <th className="text-left py-2 px-2">Line Memo</th>
                  <th className="text-right py-2 px-2">Debit</th>
                  <th className="text-right py-2 px-2">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {drillLines.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No journal lines loaded in the recent window for account {selectedAcctCode}.
                    </td>
                  </tr>
                ) : (
                  drillLines.map((line) => {
                    const hdr = data.journals.find((j) => j.id === line.journal_entry_id);
                    return (
                      <tr key={line.id}>
                        <td className="py-2 px-2 font-mono font-medium">{hdr?.entry_number ?? `#${line.journal_entry_id}`}</td>
                        <td className="py-2 px-2 font-mono">{hdr?.entry_date ?? '—'}</td>
                        <td className="py-2 px-2 font-mono text-[11px]">{hdr?.source_type ?? '—'}</td>
                        <td className="py-2 px-2">{line.memo || hdr?.description}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{line.debit_idr > 0 ? formatIDR(line.debit_idr) : '—'}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">{line.credit_idr > 0 ? formatIDR(line.credit_idr) : '—'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Configurable Automated Accounting Mappings" subtitle="Live Debit/Credit rule engine linking POS, Inventory, Procurement, Payroll & Depreciation to GL">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Event Code</th>
                  <th className="text-left py-2 px-2">Module</th>
                  <th className="text-left py-2 px-2">Primary Dr</th>
                  <th className="text-left py-2 px-2">Primary Cr</th>
                  <th className="text-left py-2 px-2">Secondary</th>
                  <th className="text-left py-2 px-2">Rule Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.accountingMappings.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400">{m.event_code}</td>
                    <td className="py-2 px-2 font-mono text-[11px]">{m.source_module}</td>
                    <td className="py-2 px-2 font-mono">{m.debit_account_code}</td>
                    <td className="py-2 px-2 font-mono">{m.credit_account_code}</td>
                    <td className="py-2 px-2 font-mono text-slate-500">
                      {[m.secondary_debit_code, m.secondary_credit_code].filter(Boolean).join(' / ') || '—'}
                    </td>
                    <td className="py-2 px-2 text-slate-600 dark:text-slate-300">{m.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 3: JOURNAL MANAGEMENT (DOUBLE-ENTRY, MAKER-CHECKER, AUTO-POST, REVERSALS)
  if (page === 'journals') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard
            title="Double-Entry Journal Composer"
            subtitle="Enforces Debit = Credit, active COA validation, open period check & optional Maker-Checker draft"
            className="lg:col-span-2"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Posting Date</label>
                <input
                  type="date"
                  value={jeDate}
                  onChange={(e) => setJeDate(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Outlet Attribution</label>
                <select
                  value={jeOutletId}
                  onChange={(e) => setJeOutletId(e.target.value)}
                  className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                >
                  <option value="">HQ / Corporate Shared</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code} · {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Amount (IDR)</label>
                <input
                  type="number"
                  value={jeAmount}
                  onChange={(e) => setJeAmount(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Debit Account</label>
                <select
                  value={jeDrAcct}
                  onChange={(e) => setJeDrAcct(e.target.value)}
                  className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                >
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.account_code}>
                      {a.account_code} · {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Credit Account</label>
                <select
                  value={jeCrAcct}
                  onChange={(e) => setJeCrAcct(e.target.value)}
                  className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                >
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.account_code}>
                      {a.account_code} · {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 min-h-[34px] cursor-pointer">
                  <input type="checkbox" checked={jeDraftMode} onChange={(e) => setJeDraftMode(e.target.checked)} />
                  <span>Submit as Draft (SoD Approval)</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-500 mb-1">Journal Description & Reference</label>
                <input
                  value={jeDesc}
                  onChange={(e) => setJeDesc(e.target.value)}
                  placeholder="e.g. Monthly chiller maintenance & cold chain calibration"
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreateJournal}
                  className="w-full min-h-[36px] bg-blue-700 hover:bg-blue-800 text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" /> {jeDraftMode ? 'Create Draft JE' : 'Post Journal'}
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Automated Event GL Run" subtitle="Trigger mapped postings for Depreciation, Payroll, or Expense batches">
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Mapped Event</label>
                <select
                  value={autoEvent}
                  onChange={(e) => setAutoEvent(e.target.value)}
                  className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                >
                  <option value="DEPRECIATION_RUN">DEPRECIATION_RUN (6201 / 1509)</option>
                  <option value="PAYROLL_ACCRUAL">PAYROLL_ACCRUAL (6101 / 2102)</option>
                  <option value="OPERATING_EXPENSE">OPERATING_EXPENSE (6103 / 1101)</option>
                  <option value="TAX_ACCRUAL">TAX_ACCRUAL (8101 / 2201)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Override Amount (0 = Auto-Compute from Subledger)</label>
                <input
                  type="number"
                  value={autoAmount}
                  onChange={(e) => setAutoAmount(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleAutoPost}
                className="w-full min-h-[36px] bg-emerald-700 hover:bg-emerald-800 text-white font-medium rounded-md inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" /> Execute Automated Run
              </button>
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Journal Ledger & Immutability Control" subtitle="Posted entries are immutable; corrections use controlled mirror reversals with full audit history">
          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Entry #</th>
                  <th className="text-left py-2 px-2">Date</th>
                  <th className="text-left py-2 px-2">Source</th>
                  <th className="text-left py-2 px-2">Description</th>
                  <th className="text-right py-2 px-2">Debit</th>
                  <th className="text-right py-2 px-2">Credit</th>
                  <th className="text-left py-2 px-2">Maker / Approver</th>
                  <th className="text-left py-2 px-2">Status</th>
                  <th className="text-right py-2 px-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.journals.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-2 font-mono font-semibold">{j.entry_number}</td>
                    <td className="py-2 px-2 font-mono">{j.entry_date}</td>
                    <td className="py-2 px-2 font-mono text-[11px]">{j.source_type}</td>
                    <td className="py-2 px-2 max-w-[280px] truncate" title={j.description}>
                      {j.description}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(j.total_debit)}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{formatIDR(j.total_credit)}</td>
                    <td className="py-2 px-2 text-[11px] text-slate-500">
                      {j.created_by}
                      {j.approved_by ? ` → ${j.approved_by}` : ''}
                    </td>
                    <td className="py-2 px-2">
                      <StatusIndicator
                        kind={j.status === 'POSTED' ? 'success' : j.status === 'REVERSED' ? 'neutral' : 'warning'}
                        label={j.status}
                      />
                    </td>
                    <td className="py-2 px-2 text-right space-x-1 whitespace-nowrap">
                      {j.status === 'DRAFT' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleJournalDecision(j.id, 'APPROVE')}
                            className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleJournalDecision(j.id, 'REJECT')}
                            className="px-2 py-1 text-[11px] font-medium bg-rose-700 text-white rounded hover:bg-rose-800"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {j.status === 'POSTED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReverseJournal(j.id)}
                          className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Reverse
                        </button>
                      )}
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

  // PAGE 4: MULTI-PERIOD FINANCIAL STATEMENTS
  const pnl = data.financialStatements.profitAndLoss;
  const bs = data.financialStatements.balanceSheet;
  const cf = data.financialStatements.cashFlow;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['PNL', 'Profit & Loss'],
            ['BS', 'Balance Sheet'],
            ['CF', 'Cash Flow (Indirect)'],
            ['TB', 'Trial Balance'],
            ['AR', 'AR Ledger & Aging'],
            ['AP', 'AP Ledger & Aging'],
            ['EQUITY', 'Changes in Equity'],
          ] as Array<[StatementTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStmtTab(id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              stmtTab === id
                ? 'bg-slate-900 dark:bg-blue-700 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {stmtTab === 'PNL' && (
        <SectionCard title={`Income Statement (Profit & Loss) · ${data.financialStatements.periodLabel}`} subtitle="Actual posted GL data for selected period scope">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  ['Gross F&B Sales (4101)', pnl.grossSales, ''],
                  ['Less: Sales Discounts & Refunds (4109)', -pnl.discountsRefunds, ''],
                  ['Net Revenue', pnl.netRevenue, 'bold'],
                  ['Food & Ingredient COGS (5101)', -pnl.foodCogs, ''],
                  ['Packaging & Channel MDR Fees (5102)', -pnl.packagingAndCommissions, ''],
                  ['Waste & Shrinkage Loss (5103)', -pnl.wasteLoss, ''],
                  [`Gross Profit (${formatPct(pnl.grossMarginPct)})`, pnl.grossProfit, 'bold'],
                  ['Store Labor & Employer Load (6101)', -pnl.laborOpex, ''],
                  ['Outlet Lease Rent (6102)', -pnl.rentOpex, ''],
                  ['Utilities & Store Maintenance (6103)', -pnl.utilitiesOpex, ''],
                  ['Marketing & Corporate Overhead (6104)', -pnl.marketingHqOpex, ''],
                  [`EBITDA (${formatPct(pnl.ebitdaMarginPct)})`, pnl.ebitda, 'bold'],
                  ['Depreciation Expense (6201)', -pnl.depreciation, ''],
                  ['EBIT (Operating Profit)', pnl.ebit, ''],
                  ['Interest Expense (7101)', -pnl.interestExpense, ''],
                  ['Income Tax Provision (8101)', -pnl.incomeTax, ''],
                  ['Net Income', pnl.netIncome, 'bold'],
                ].map(([label, val, style]) => (
                  <tr key={String(label)} className={style === 'bold' ? 'bg-slate-50 dark:bg-slate-900/60 font-semibold' : ''}>
                    <td className="py-2 px-3">{label}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{formatIDR(Number(val))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {stmtTab === 'BS' && (
        <SectionCard
          title={`Statement of Financial Position (Balance Sheet) · As of ${data.filter.endDate}`}
          subtitle={`Identity Check (Assets − L&E): ${formatIDR(bs.bsVariance)}`}
          headerRight={<StatusIndicator kind={bs.isBalanced ? 'success' : 'danger'} label={bs.isBalanced ? 'BALANCED' : 'VARIANCE'} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left py-2">Assets</th>
                  <th className="text-right py-2">IDR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr><td className="py-2">Cash & Bank Operating (1101 + 1103)</td><td className="py-2 text-right font-mono">{formatIDR(bs.cashAndBank)}</td></tr>
                <tr><td className="py-2">Accounts Receivable & Aggregators (1102)</td><td className="py-2 text-right font-mono">{formatIDR(bs.accountsReceivable)}</td></tr>
                <tr><td className="py-2">F&B Inventory Asset (1201)</td><td className="py-2 text-right font-mono">{formatIDR(bs.inventory)}</td></tr>
                <tr><td className="py-2">Fixed Assets Gross (1501)</td><td className="py-2 text-right font-mono">{formatIDR(bs.fixedAssetsGross)}</td></tr>
                <tr><td className="py-2">Less: Accumulated Depreciation (1509)</td><td className="py-2 text-right font-mono">{formatIDR(-bs.accumulatedDepreciation)}</td></tr>
                <tr className="font-semibold bg-slate-50 dark:bg-slate-900/60"><td className="py-2">Total Assets</td><td className="py-2 text-right font-mono">{formatIDR(bs.totalAssets)}</td></tr>
              </tbody>
            </table>
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="text-left py-2">Liabilities & Equity</th>
                  <th className="text-right py-2">IDR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr><td className="py-2">Accounts Payable & Accrued Payroll (2101 + 2102)</td><td className="py-2 text-right font-mono">{formatIDR(bs.accountsPayable)}</td></tr>
                <tr><td className="py-2">Tax Payable DJP & Pemda (2201)</td><td className="py-2 text-right font-mono">{formatIDR(bs.taxPayable)}</td></tr>
                <tr><td className="py-2">Term Loan Debt (2301)</td><td className="py-2 text-right font-mono">{formatIDR(bs.termLoanDebt)}</td></tr>
                <tr><td className="py-2">Paid-In Share Capital (3101)</td><td className="py-2 text-right font-mono">{formatIDR(bs.paidInCapital)}</td></tr>
                <tr><td className="py-2">Retained Earnings & Current Net Income (3201)</td><td className="py-2 text-right font-mono">{formatIDR(bs.retainedEarningsPrior + bs.currentEarnings)}</td></tr>
                <tr className="font-semibold bg-slate-50 dark:bg-slate-900/60"><td className="py-2">Total Liabilities & Equity</td><td className="py-2 text-right font-mono">{formatIDR(bs.totalLiabilities + bs.totalEquity)}</td></tr>
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {stmtTab === 'CF' && (
        <SectionCard title={`Cash Flow Statement (Indirect Method) · ${data.financialStatements.periodLabel}`} subtitle="Reconciles operating income + non-cash add-backs + investing & financing flows">
          <table className="w-full text-xs">
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr><td className="py-2 px-2">Operating Net Income</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.operatingNetIncome)}</td></tr>
              <tr><td className="py-2 px-2">Add Back: Depreciation Expense</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.addBackDepreciation)}</td></tr>
              <tr className="font-semibold bg-slate-50 dark:bg-slate-900/60"><td className="py-2 px-2">Cash Flow from Operating Activities (CFO)</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.cfo)}</td></tr>
              <tr><td className="py-2 px-2">Cash Flow from Investing Activities (CFI · CapEx)</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.cfi)}</td></tr>
              <tr><td className="py-2 px-2">Cash Flow from Financing Activities (CFF · Debt/Equity)</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.cff)}</td></tr>
              <tr className="font-semibold"><td className="py-2 px-2">Net Change in Period Cash</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.netCashChange)}</td></tr>
              <tr className="font-semibold bg-blue-50 dark:bg-blue-950/30"><td className="py-2 px-2">Ending GL Cash & Bank Balance (Matches BS 1101+1103)</td><td className="py-2 px-2 text-right font-mono">{formatIDR(cf.endingCashBalance)}</td></tr>
            </tbody>
          </table>
        </SectionCard>
      )}

      {stmtTab === 'TB' && (
        <SectionCard
          title="Trial Balance (Cumulative Posted GL)"
          subtitle={`Total Debit ${formatIDR(data.trialBalanceTotals.totalDebit)} = Total Credit ${formatIDR(data.trialBalanceTotals.totalCredit)}`}
          headerRight={<StatusIndicator kind={data.trialBalanceTotals.isBalanced ? 'success' : 'danger'} label={data.trialBalanceTotals.isBalanced ? 'TB BALANCED' : 'OUT OF BALANCE'} />}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Code</th>
                  <th className="text-left py-2 px-2">Account</th>
                  <th className="text-left py-2 px-2">Type</th>
                  <th className="text-right py-2 px-2">Total Debit</th>
                  <th className="text-right py-2 px-2">Total Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.cumulativeTrialBalance.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 px-2 font-mono">{r.account_code}</td>
                    <td className="py-1.5 px-2">{r.account_name}</td>
                    <td className="py-1.5 px-2 font-mono text-[11px]">{r.account_type}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{formatIDR(r.total_debit)}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">{formatIDR(r.total_credit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {stmtTab === 'AR' && (
        <SectionCard title="Accounts Receivable Ledger & Aggregator Clearing (1102)" subtitle="Open third-party delivery & unpaid POS receivables">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Order Ref</th>
                <th className="text-left py-2 px-2">Channel</th>
                <th className="text-right py-2 px-2">Billed</th>
                <th className="text-right py-2 px-2">Paid</th>
                <th className="text-right py-2 px-2">Open AR</th>
                <th className="text-left py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.financialStatements.accountsReceivableLedger.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-slate-500">Zero open AR items; aggregator balance reconciled.</td></tr>
              ) : (
                data.financialStatements.accountsReceivableLedger.map((r) => (
                  <tr key={r.ref}>
                    <td className="py-2 px-2 font-mono font-medium">{r.ref}</td>
                    <td className="py-2 px-2">{r.counterparty}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(r.total_idr)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(r.paid_idr)}</td>
                    <td className="py-2 px-2 text-right font-mono font-semibold">{formatIDR(r.open_balance_idr)}</td>
                    <td className="py-2 px-2"><StatusIndicator kind={r.payment_status === 'PAID' ? 'success' : 'warning'} label={r.payment_status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </SectionCard>
      )}

      {stmtTab === 'AP' && (
        <SectionCard title="Accounts Payable Subledger & Aging (2101)" subtitle="Supplier invoices synced with 3-way match verification & due dates">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Invoice #</th>
                <th className="text-left py-2 px-2">Supplier</th>
                <th className="text-left py-2 px-2">Due Date</th>
                <th className="text-right py-2 px-2">Billed</th>
                <th className="text-left py-2 px-2">3-Way Match</th>
                <th className="text-left py-2 px-2">Payment Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.financialStatements.accountsPayableLedger.map((ap) => (
                <tr key={ap.id}>
                  <td className="py-2 px-2 font-mono font-semibold">{ap.invoice_number}</td>
                  <td className="py-2 px-2">{ap.supplier_name}</td>
                  <td className="py-2 px-2 font-mono">{ap.due_date}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatIDR(ap.total_billed_idr)}</td>
                  <td className="py-2 px-2"><StatusIndicator kind={ap.matching_status === 'MATCHED' ? 'success' : 'danger'} label={ap.matching_status} /></td>
                  <td className="py-2 px-2"><StatusIndicator kind={ap.payment_status === 'PAID' ? 'success' : ap.payment_status === 'BLOCKED' ? 'danger' : 'warning'} label={ap.payment_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      )}

      {stmtTab === 'EQUITY' && (
        <SectionCard title="Statement of Changes in Equity (3101 / 3201)" subtitle="Shareholder paid-in capital and retained earnings rollforward">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Shareholder / Instrument</th>
                <th className="text-left py-2 px-2">Class</th>
                <th className="text-right py-2 px-2">Ownership %</th>
                <th className="text-right py-2 px-2">Paid-In Capital</th>
                <th className="text-right py-2 px-2">Dividend Policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.financialStatements.equityChanges.map((sh) => (
                <tr key={sh.id}>
                  <td className="py-2 px-2 font-medium">{sh.shareholder_name}</td>
                  <td className="py-2 px-2 font-mono text-[11px]">{sh.investor_type}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatPct(sh.ownership_pct)}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatIDR(sh.paid_in_capital_idr)}</td>
                  <td className="py-2 px-2 text-right font-mono">{formatPct(sh.dividend_policy_pct)}</td>
                </tr>
              ))}
              <tr className="font-semibold bg-slate-50 dark:bg-slate-900/60">
                <td className="py-2 px-2" colSpan={3}>Current Cumulative Retained Earnings & Net Income</td>
                <td className="py-2 px-2 text-right font-mono">{formatIDR(bs.retainedEarningsPrior + bs.currentEarnings)}</td>
                <td className="py-2 px-2 text-right font-mono">Total Equity: {formatIDR(bs.totalEquity)}</td>
              </tr>
            </tbody>
          </table>
        </SectionCard>
      )}
    </div>
  );
}

// Keep unused lucide icon import satisfied cleanly if needed
void ArrowLeftRight;
void CheckCircle2;
void Lock;
void ShieldAlert;
