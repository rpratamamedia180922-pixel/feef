import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatCard } from '../components/ui';
import { CheckCircle2, ClipboardCheck, RefreshCw, XCircle } from 'lucide-react';

interface UnifiedApprovalItem {
  key: string;
  domain: string;
  entityId: number;
  refNumber: string;
  hubCode: string;
  moduleId: string;
  title: string;
  summary: string;
  amountIdr: number;
  requestedBy: string;
  createdAt: string;
  requiredRoles: string[];
}

export function ApprovalCenterView({ onChanged }: { onChanged?: () => void }) {
  const [items, setItems] = useState<UnifiedApprovalItem[]>([]);
  const [filterDomain, setFilterDomain] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ totalPending: number; items: UnifiedApprovalItem[] }>('/api/v1/platform/approvals');
      setItems(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load pending approvals');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDecide = async (item: UnifiedApprovalItem, decision: 'APPROVE' | 'REJECT') => {
    setBusyKey(item.key);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/platform/approvals/decide', {
        method: 'POST',
        body: JSON.stringify({
          domain: item.domain,
          entityId: item.entityId,
          decision,
          note: `${decision} from Unified Approval Center`,
        }),
      });
      setNotice(`${item.refNumber} (${item.domain}) marked ${decision}.`);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval action failed');
    } finally {
      setBusyKey(null);
    }
  };

  const domains = ['ALL', ...Array.from(new Set(items.map((i) => i.domain)))];
  const visible = filterDomain === 'ALL' ? items : items.filter((i) => i.domain === filterDomain);

  const cols: ColumnDef<UnifiedApprovalItem>[] = [
    {
      key: 'ref',
      header: 'Reference',
      render: (r) => (
        <div>
          <div className="font-mono font-semibold text-slate-900 dark:text-white">{r.refNumber}</div>
          <div className="text-[11px] font-mono text-slate-500">{r.hubCode} · {r.domain}</div>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Item & Summary',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.title}</div>
          <div className="text-xs text-slate-500">{r.summary}</div>
        </div>
      ),
    },
    { key: 'requestedBy', header: 'Requester', render: (r) => <span className="text-xs">{r.requestedBy}</span> },
    {
      key: 'amountIdr',
      header: 'Financial Impact',
      align: 'right',
      render: (r) => <span className="font-mono tabular-nums">{r.amountIdr > 0 ? formatIDR(r.amountIdr) : 'Operational'}</span>,
    },
    {
      key: 'roles',
      header: 'Authorized Roles',
      render: (r) => <span className="text-[11px] font-mono text-slate-500">{r.requiredRoles.slice(0, 3).join(', ')}</span>,
    },
    {
      key: 'actions',
      header: 'Decision',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busyKey === r.key}
            onClick={() => handleDecide(r, 'APPROVE')}
            className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
          </button>
          <button
            type="button"
            disabled={busyKey === r.key}
            onClick={() => handleDecide(r, 'REJECT')}
            className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1"
          >
            <XCircle className="w-3.5 h-3.5" /> Reject
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="S.2 · Unified Cross-Hub Approval Center"
        subtitle="Centralized authorization inbox aggregating pending Purchase Requisitions, POs, Expenses, Maintenance Work Orders, Budgets, Journals, Waste, HR Leaves, Recipes & Expansion Gates."
        eyebrow="SHARED PLATFORM SERVICE"
        actions={
          <button
            type="button"
            onClick={load}
            className="min-h-[36px] px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Queue
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" title="Authorization / Approval Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Decision Recorded" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Pending Approvals" value={formatNum(items.length)} icon={<ClipboardCheck className="w-4 h-4" />} tone={items.length > 0 ? 'warning' : 'success'} />
        <StatCard label="Total Pending Value" value={formatIDR(items.reduce((s, i) => s + i.amountIdr, 0))} />
        <StatCard label="Finance & Opex Items" value={formatNum(items.filter((i) => i.hubCode === 'HUB_04').length)} />
        <StatCard label="Operations & Supply Items" value={formatNum(items.filter((i) => i.hubCode === 'HUB_03').length)} />
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {domains.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setFilterDomain(d)}
            className={`px-2.5 py-1 rounded border text-xs font-mono ${
              filterDomain === d
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 bg-slate-100 dark:bg-slate-900 rounded-lg animate-pulse" />
      ) : visible.length === 0 ? (
        <EmptyState title="Approval queue clear" description="All pending items in this filter have been processed." />
      ) : (
        <SectionCard title="Pending Cross-Hub Authorization Queue">
          <DataTable rows={visible} columns={cols} rowKey={(r) => r.key} />
        </SectionCard>
      )}
    </div>
  );
}
