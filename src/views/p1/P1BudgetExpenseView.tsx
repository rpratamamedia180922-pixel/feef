import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator, type StatusKind } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Plus, RefreshCw, ShieldCheck } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

type TabKey = 'overview' | 'expenses' | 'matrix' | 'budgets';

export function P1BudgetExpenseView({ outlets, outletId, darkMode, onChanged }: Props) {
  const [tab, setTab] = useState<TabKey>('overview');
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [expForm, setExpForm] = useState({
    outlet_id: String(outletId || outlets[0]?.id || 1),
    category_code: 'UTILITIES',
    vendor_name: 'PLN Persero',
    description: 'Monthly outlet electricity invoice',
    amount_idr: '3200000',
    tax_idr: '352000',
    payment_method: 'BANK_TRANSFER',
    invoice_number: '',
    receipt_ref: '',
  });

  useEffect(() => {
    if (outletId) setExpForm((f) => ({ ...f, outlet_id: String(outletId) }));
  }, [outletId]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p1/budget-expense/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Budget & Expense Control');
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p1/budget-expense/expenses', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: Number(expForm.outlet_id),
          category_code: expForm.category_code,
          vendor_name: expForm.vendor_name,
          description: expForm.description,
          amount_idr: Number(expForm.amount_idr),
          tax_idr: Number(expForm.tax_idr || 0),
          payment_method: expForm.payment_method,
          invoice_number: expForm.invoice_number,
          receipt_ref: expForm.receipt_ref,
        }),
      });
      setNotice(`Expense ${res.expense_number} submitted at stage ${res.workflow_stage} (Budget commitment recorded).`);
      setExpForm((f) => ({ ...f, invoice_number: '', receipt_ref: '' }));
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create expense');
    } finally {
      setBusy(false);
    }
  };

  const advanceStage = async (id: number, nextStage: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/v1/p1/budget-expense/expenses/${id}/advance`, {
        method: 'POST',
        body: JSON.stringify({ next_stage: nextStage, note: `Advanced to ${nextStage} in P1 Control` }),
      });
      setNotice(`Expense ${res.expense_number} transitioned to ${res.workflow_stage}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stage advance blocked');
    } finally {
      setBusy(false);
    }
  };

  const k = data?.kpis;
  const stageNext: Record<string, string[]> = {
    EXPENSE_REQUEST: ['DOCUMENT_SUBMITTED', 'MANAGER_REVIEW'],
    DOCUMENT_SUBMITTED: ['MANAGER_REVIEW', 'APPROVED'],
    MANAGER_REVIEW: ['APPROVED', 'REJECTED'],
    PENDING_APPROVAL: ['APPROVED', 'REJECTED'],
    APPROVED: ['RECORDED', 'PAID'],
    RECORDED: ['PAID'],
    PAID: ['POSTED_TO_GL'],
    POSTED_TO_GL: ['RECONCILED'],
    POSTED: ['RECONCILED'],
    RECONCILED: [],
    REJECTED: [],
  };

  const statusKind = (st: string): StatusKind => {
    if (['RECONCILED', 'POSTED_TO_GL', 'POSTED', 'APPROVED', 'LOCKED'].includes(st)) return 'success';
    if (['PAID', 'RECORDED', 'MANAGER_REVIEW', 'DOCUMENT_SUBMITTED'].includes(st)) return 'info';
    if (['REJECTED'].includes(st)) return 'danger';
    return 'warning';
  };

  const chartOpt = k
    ? {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 68, right: 20, top: 24, bottom: 28 },
        xAxis: { type: 'category' as const, data: ['Approved Budget', 'Committed', 'Actual Posted', 'Paid', 'Remaining'] },
        yAxis: { type: 'value' as const, name: 'IDR' },
        series: [
          {
            name: 'Amount (IDR)',
            type: 'bar' as const,
            data: [
              { value: k.approvedBudgetIdr, itemStyle: { color: '#1d4ed8' } },
              { value: k.committedIdr, itemStyle: { color: '#d97706' } },
              { value: k.actualPostedIdr, itemStyle: { color: '#059669' } },
              { value: k.paidIdr, itemStyle: { color: '#0ea5e9' } },
              { value: k.remainingBudgetIdr, itemStyle: { color: k.remainingBudgetIdr >= 0 ? '#64748b' : '#dc2626' } },
            ],
          },
        ],
      }
    : {};

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="HUB P1 · M06 BUDGET, EXPENSE & OPERATIONAL COST CONTROL"
        title="P1.6 · Budget Commitments & 8-Stage Expense Workflow"
        subtitle="Strict accounting separation: Approved Budget vs Committed vs Actual Posted to GL vs Paid. Enforces Approval Matrix, SoD & duplicate invoice guard."
        actions={
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <StatCard label="Approved Budget" value={formatIDR(k?.approvedBudgetIdr ?? 0, true)} subtext={`Period ${k?.periodYm ?? ''}`} tone="primary" />
        <StatCard label="Committed (PO + Exp)" value={formatIDR(k?.committedIdr ?? 0, true)} tone="warning" />
        <StatCard label="Actual Posted GL" value={formatIDR(k?.actualPostedIdr ?? 0, true)} tone="success" />
        <StatCard label="Settled / Paid" value={formatIDR(k?.paidIdr ?? 0, true)} />
        <StatCard label="Budget Utilization" value={formatPct(k?.utilizationPct ?? 0)} subtext={`Rem: ${formatIDR(k?.remainingBudgetIdr ?? 0, true)}`} tone={(k?.utilizationPct ?? 0) > 100 ? 'danger' : 'default'} />
        <StatCard label="Compliance Alerts" value={`${k?.duplicateInvoiceCount ?? 0} Dup / ${k?.missingDocCount ?? 0} NoDoc`} tone={(k?.duplicateInvoiceCount ?? 0) + (k?.missingDocCount ?? 0) > 0 ? 'warning' : 'success'} />
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['overview', 'Budget vs Committed vs Actual Control'],
            ['expenses', `8-Stage Expense Queue (${data?.expenses?.length ?? 0})`],
            ['matrix', `Approval Matrix & SoD (${data?.approvalMatrix?.length ?? 0})`],
            ['budgets', `Active Budgets (${data?.budgets?.length ?? 0})`],
          ] as Array<[TabKey, string]>
        ).map(([key, lbl]) => (
          <button key={key} onClick={() => setTab(key)} className={`px-3 py-1.5 rounded-md text-xs font-medium ${tab === key ? 'bg-blue-700 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Submit Expense Request (Duplicate Invoice Guard)" subtitle="Creates a tracked budget commitment before approval or GL posting">
            <form onSubmit={handleCreateExpense} className="space-y-2.5 text-xs">
              <select value={expForm.outlet_id} onChange={(e) => setExpForm((f) => ({ ...f, outlet_id: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={expForm.category_code} onChange={(e) => setExpForm((f) => ({ ...f, category_code: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['UTILITIES', 'RENT', 'MARKETING', 'MAINTENANCE', 'SUPPLIES', 'OTHER'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input required placeholder="Vendor Name" value={expForm.vendor_name} onChange={(e) => setExpForm((f) => ({ ...f, vendor_name: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <input required placeholder="Expense Description" value={expForm.description} onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" min="1000" placeholder="Amount (IDR)" value={expForm.amount_idr} onChange={(e) => setExpForm((f) => ({ ...f, amount_idr: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input placeholder="Invoice # (dup check)" value={expForm.invoice_number} onChange={(e) => setExpForm((f) => ({ ...f, invoice_number: e.target.value }))} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-blue-700 text-white font-medium">
                <Plus className="w-3.5 h-3.5" /> Submit Expense Request
              </button>
            </form>
          </SectionCard>
          <SectionCard title="Budget Control Funnel (No Double Counting)" className="lg:col-span-2">
            <EChartBox option={chartOpt} darkMode={darkMode} height={260} />
          </SectionCard>
        </div>
      )}

      {tab === 'expenses' && (
        <SectionCard title="8-Stage Expense Lifecycle Control" subtitle="EXPENSE_REQUEST → DOCUMENT_SUBMITTED → MANAGER_REVIEW → APPROVED → RECORDED → PAID → POSTED_TO_GL → RECONCILED">
          <DataTable
            rows={data?.expenses ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'num', header: 'Expense #', render: (r: any) => <div><div className="font-mono text-xs">{r.expense_number}</div><div className="text-[11px] text-slate-500">{r.outlet_name} · {r.expense_date}</div></div> },
              { key: 'vendor', header: 'Vendor & Invoice', render: (r: any) => <div><div className="text-xs font-medium">{r.vendor_name}</div><div className="text-[11px] text-slate-500">Inv: {r.invoice_number || r.receipt_ref || 'MISSING DOC'}</div></div> },
              { key: 'amt', header: 'Total (IDR)', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.total_idr)}</span> },
              { key: 'stage', header: 'Stage', render: (r: any) => <StatusIndicator kind={statusKind(r.workflow_stage || r.status)} label={r.workflow_stage || r.status} /> },
              {
                key: 'act',
                header: 'Advance Stage',
                render: (r: any) => (
                  <div className="flex flex-wrap gap-1">
                    {(stageNext[r.workflow_stage || r.status] ?? []).map((ns) => (
                      <button
                        key={ns}
                        onClick={() => advanceStage(r.id, ns)}
                        disabled={busy}
                        className={`px-2 py-1 text-[11px] rounded border ${ns === 'REJECTED' ? 'border-red-300 text-red-700' : 'border-blue-300 text-blue-700 dark:text-blue-300'}`}
                      >
                        {ns}
                      </button>
                    ))}
                  </div>
                ),
              },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'matrix' && (
        <SectionCard title="Tiered Approval Matrix & Segregation of Duties Rules">
          <DataTable
            rows={data?.approvalMatrix ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'tier', header: 'Tier', render: (r: any) => <span className="text-xs font-semibold">{r.tier_name}</span> },
              { key: 'range', header: 'Amount Range (IDR)', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.min_amount_idr)} – {formatIDR(r.max_amount_idr)}</span> },
              { key: 'req', header: 'Approver Role', render: (r: any) => <span className="font-mono text-xs">{r.required_approver_role}</span> },
              { key: 'pay', header: 'Payment Role', render: (r: any) => <span className="font-mono text-xs">{r.payment_authorizer_role}</span> },
              { key: 'sod', header: 'SoD Enforced', render: (r: any) => <StatusIndicator kind={r.enforce_sod ? 'success' : 'warning'} label={r.enforce_sod ? 'Strict SoD' : 'Optional'} /> },
            ]}
          />
        </SectionCard>
      )}

      {tab === 'budgets' && (
        <SectionCard title="Approved Financial Budgets & Commitments">
          <DataTable
            rows={data?.budgets ?? []}
            rowKey={(r) => r.id}
            columns={[
              { key: 'code', header: 'Code', render: (r: any) => <span className="font-mono text-xs">{r.budget_code}</span> },
              { key: 'name', header: 'Budget Name', render: (r: any) => <span className="text-xs font-medium">{r.budget_name} ({r.period_ym})</span> },
              { key: 'tot', header: 'Approved Cap', align: 'right', render: (r: any) => <span className="font-mono text-xs">{formatIDR(r.total_budget_idr)}</span> },
              { key: 'st', header: 'Status', render: (r: any) => <StatusIndicator kind={statusKind(r.status)} label={r.status} /> },
            ]}
          />
        </SectionCard>
      )}
    </div>
  );
}
