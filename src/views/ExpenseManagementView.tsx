import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../components/ui';
import type { Outlet } from '../types/platform';
import { CalendarClock, Plus, Receipt } from 'lucide-react';

interface ExpenseRequestRow {
  id: number;
  expense_number: string;
  outlet_name: string;
  expense_date: string;
  category_code: string;
  account_code: string;
  account_name?: string;
  vendor_name: string;
  description: string;
  amount_idr: number;
  tax_idr: number;
  total_idr: number;
  payment_method: string;
  receipt_ref: string;
  status: string;
  requested_by: string;
  approved_by: string;
  journal_entry_id: number | null;
}

interface RecurringExpenseRow {
  id: number;
  template_code: string;
  outlet_name: string;
  category_code: string;
  account_code: string;
  vendor_name: string;
  description: string;
  amount_idr: number;
  frequency: string;
  next_run_date: string;
  auto_approve: number;
}

interface ExpenseOverviewResponse {
  kpis: {
    totalRequests: number;
    pendingApprovalCount: number;
    pendingTotalIdr: number;
    approvedTotalIdr: number;
    recurringTemplatesCount: number;
  };
  byCategory: Array<{ category: string; totalIdr: number }>;
  requests: ExpenseRequestRow[];
  recurring: RecurringExpenseRow[];
  opexAccounts: Array<{ account_code: string; account_name: string }>;
}

export function ExpenseManagementView({
  outlets,
  outletId,
  darkMode = false,
  onChanged,
}: {
  outlets: Outlet[];
  outletId: number | null;
  darkMode?: boolean;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<ExpenseOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [form, setForm] = useState({
    outlet_id: outletId ?? outlets[0]?.id ?? 1,
    category_code: 'UTILITIES',
    account_code: '6103',
    vendor_name: '',
    description: '',
    amount_idr: 1500000,
    tax_idr: 0,
    payment_method: 'BANK_TRANSFER' as 'BANK_TRANSFER' | 'PETTY_CASH' | 'CORPORATE_CARD',
    receipt_ref: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<ExpenseOverviewResponse>(
        `/api/v1/expenses/overview${outletId ? `?outletId=${outletId}` : ''}`
      );
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load expense requests');
    } finally {
      setLoading(false);
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/expenses/requests', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowNew(false);
      setForm((f) => ({ ...f, vendor_name: '', description: '', receipt_ref: '' }));
      setNotice('Operational expense request submitted for Finance approval.');
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit expense request');
    }
  };

  const handleDecide = async (id: number, decision: 'APPROVE' | 'REJECT') => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/v1/expenses/requests/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, note: `${decision} via Expense Management` }),
      });
      setNotice(
        decision === 'APPROVE'
          ? 'Expense approved and double-entry GL journal posted automatically.'
          : 'Expense request rejected.'
      );
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to decide expense');
    }
  };

  const reqCols: ColumnDef<ExpenseRequestRow>[] = [
    { key: 'expense_number', header: 'Expense #', render: (r) => <span className="font-mono font-semibold">{r.expense_number}</span> },
    {
      key: 'vendor',
      header: 'Vendor & Outlet',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.vendor_name}</div>
          <div className="text-[11px] text-slate-500">{r.outlet_name} · {r.description}</div>
        </div>
      ),
    },
    { key: 'account_code', header: 'GL Account', render: (r) => <span className="font-mono text-xs">{r.account_code} · {r.category_code}</span> },
    { key: 'total_idr', header: 'Total (IDR)', align: 'right', render: (r) => <span className="font-mono tabular-nums font-semibold">{formatIDR(r.total_idr)}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusIndicator
          kind={r.status === 'POSTED' || r.status === 'APPROVED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'}
          label={r.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Workflow',
      render: (r) =>
        r.status === 'PENDING_APPROVAL' ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleDecide(r.id, 'APPROVE')}
              className="px-2 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 whitespace-nowrap"
            >
              Approve & Post GL
            </button>
            <button
              type="button"
              onClick={() => handleDecide(r.id, 'REJECT')}
              className="px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Reject
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-mono text-slate-500">
            {r.journal_entry_id ? `JE #${r.journal_entry_id}` : r.approved_by || 'Closed'}
          </span>
        ),
    },
  ];

  const kpis = data?.kpis;

  return (
    <div className="space-y-5">
      <PageHeader
        title="04.3 · Operational Expense Management"
        subtitle="Store & corporate Opex requests, recurring lease/facility templates, Finance approval gates, and automated double-entry GL posting."
        eyebrow="HUB 04 · FINANCE"
        actions={
          <button
            type="button"
            onClick={() => setShowNew((s) => !s)}
            className="min-h-[36px] px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Submit Expense Request
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" title="Expense Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Expense Processed" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Expense Requests" value={formatNum(kpis?.totalRequests ?? 0)} icon={<Receipt className="w-4 h-4" />} />
        <StatCard label="Pending Approval" value={formatNum(kpis?.pendingApprovalCount ?? 0)} subtext={formatIDR(kpis?.pendingTotalIdr ?? 0)} tone={(kpis?.pendingApprovalCount ?? 0) > 0 ? 'warning' : 'success'} />
        <StatCard label="Approved & Posted Opex" value={formatIDR(kpis?.approvedTotalIdr ?? 0)} tone="success" />
        <StatCard label="Recurring Schedules" value={formatNum(kpis?.recurringTemplatesCount ?? 0)} icon={<CalendarClock className="w-4 h-4" />} />
      </div>

      {showNew && (
        <SectionCard title="New Operational Expense Request">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Outlet</label>
              <select
                value={form.outlet_id}
                onChange={(e) => setForm({ ...form, outlet_id: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>{o.code} · {o.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">GL Expense Account</label>
              <select
                value={form.account_code}
                onChange={(e) => setForm({ ...form, account_code: e.target.value })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                {(data?.opexAccounts ?? []).map((a) => (
                  <option key={a.account_code} value={a.account_code}>{a.account_code} · {a.account_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Vendor / Payee</label>
              <input
                required
                value={form.vendor_name}
                onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                placeholder="e.g., PLN / GrabAds / Vendor"
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Amount (IDR)</label>
              <input
                required
                type="number"
                min={1000}
                value={form.amount_idr}
                onChange={(e) => setForm({ ...form, amount_idr: Number(e.target.value) })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-slate-500 mb-1">Business Purpose / Description</label>
              <input
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Reason and period covered"
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Payment Method</label>
              <select
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value as 'BANK_TRANSFER' | 'PETTY_CASH' | 'CORPORATE_CARD' })}
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              >
                <option value="BANK_TRANSFER">BANK_TRANSFER (1101)</option>
                <option value="PETTY_CASH">PETTY_CASH (1103)</option>
                <option value="CORPORATE_CARD">CORPORATE_CARD (1101)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Receipt / Invoice Ref</label>
              <input
                value={form.receipt_ref}
                onChange={(e) => setForm({ ...form, receipt_ref: e.target.value })}
                placeholder="INV-2026-..."
                className="w-full px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="md:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNew(false)} className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded">Cancel</button>
              <button type="submit" className="px-3 py-1.5 bg-blue-700 text-white rounded font-medium">Submit for Approval</button>
            </div>
          </form>
        </SectionCard>
      )}

      {loading ? (
        <div className="h-48 bg-slate-100 dark:bg-slate-900 rounded-lg animate-pulse" />
      ) : !data ? (
        <EmptyState title="No expenses recorded" description="Submit an operational expense to begin." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2">
              <SectionCard title="Operational Expense Ledger & Approval Queue">
                <DataTable rows={data.requests} columns={reqCols} rowKey={(r) => r.id} />
              </SectionCard>
            </div>
            <SectionCard title="Expense Spend by Category">
              <EChartBox
                darkMode={darkMode}
                height={260}
                option={{
                  tooltip: { trigger: 'item' },
                  series: [
                    {
                      type: 'pie',
                      radius: ['42%', '70%'],
                      data: data.byCategory.map((c) => ({ name: c.category, value: c.totalIdr })),
                    },
                  ],
                }}
              />
            </SectionCard>
          </div>

          <SectionCard title="Recurring Outlet & Corporate Expense Schedules">
            <DataTable
              rows={data.recurring}
              rowKey={(r) => r.id}
              columns={[
                { key: 'template_code', header: 'Template', render: (r) => <span className="font-mono font-semibold">{r.template_code}</span> },
                { key: 'outlet_name', header: 'Outlet', render: (r) => <span>{r.outlet_name}</span> },
                { key: 'vendor_name', header: 'Vendor', render: (r) => <span>{r.vendor_name}</span> },
                { key: 'description', header: 'Description', render: (r) => <span className="text-xs">{r.description}</span> },
                { key: 'frequency', header: 'Cadence', render: (r) => <span className="font-mono text-xs">{r.frequency}</span> },
                { key: 'next_run_date', header: 'Next Run', render: (r) => <span className="font-mono text-xs">{r.next_run_date}</span> },
                { key: 'amount_idr', header: 'Amount', align: 'right', render: (r) => <span className="font-mono tabular-nums">{formatIDR(r.amount_idr)}</span> },
              ]}
            />
          </SectionCard>
        </div>
      )}
    </div>
  );
}
