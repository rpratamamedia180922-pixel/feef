import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import { DataTable, type ColumnDef } from '../components/DataTable';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import type { Outlet } from '../types/platform';
import { Ban, BookOpenCheck, CheckCircle2, ClipboardCheck, PackageMinus, Receipt, RotateCcw } from 'lucide-react';

interface PosTx {
  id: number;
  tx_number: string;
  tx_date: string;
  outlet_name: string;
  cashier_name: string;
  product_name: string;
  sku: string;
  qty: number;
  unit_price_idr: number;
  discount_idr: number;
  net_amount_idr: number;
  channel_code: string;
  payment_method: string;
  status: string;
  reconciled?: number;
  journal_entry_id: number;
}

interface ProductOpt {
  id: number;
  sku: string;
  name: string;
  selling_price_idr: number;
}

interface ChecklistRow {
  id: number;
  outlet_name: string;
  check_date: string;
  shift_type: string;
  checklist_type: string;
  cash_expected_idr: number;
  cash_actual_idr: number;
  variance_idr: number;
  incidents_note: string;
  approved_by: string;
  status: string;
  opening_checklist_pct?: number;
  closing_checklist_pct?: number;
  cash_opening_idr?: number;
  daily_tx_count?: number;
  daily_traffic?: number;
  staff_present_count?: number;
  daily_opex_idr?: number;
  daily_waste_idr?: number;
  maintenance_log?: string;
}

export function OperationsPosView({
  outlets,
  onChanged,
  darkMode = false,
}: {
  outlets: Outlet[];
  onChanged: () => void;
  darkMode?: boolean;
}) {
  const [subTab, setSubTab] = useState<'pos' | 'control' | 'outlets'>('pos');
  const [txs, setTxs] = useState<PosTx[]>([]);
  const [products, setProducts] = useState<ProductOpt[]>([]);
  const [checklists, setChecklists] = useState<ChecklistRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Outlet inline editing
  const [editingOutletId, setEditingOutletId] = useState<number | null>(null);
  const [outletEdit, setOutletEdit] = useState({
    status: 'ACTIVE',
    manager_name: '',
    operating_hours: '10:00 - 22:00 (12h)',
    seating_capacity: 40,
    table_turnover: 4.2,
    kitchen_capacity_hourly: 48,
    operating_days_month: 30,
    mature_daily_tx: 340,
    base_aov_idr: 53000,
    monthly_rent_idr: 25000000,
    monthly_maintenance_idr: 2500000,
  });

  const [posForm, setPosForm] = useState({
    outlet_id: outlets[0]?.id ?? 1,
    product_id: 1,
    qty: 4,
    discount_idr: 0,
    channel_code: 'DINE_IN',
    payment_method: 'QRIS',
    cashier_name: 'Sari Dewi',
  });

  const [chkForm, setChkForm] = useState({
    outlet_id: outlets[0]?.id ?? 1,
    check_date: new Date().toISOString().slice(0, 10),
    shift_type: 'CLOSING',
    checklist_type: 'CLOSING',
    opening_checklist_pct: 100,
    closing_checklist_pct: 100,
    cash_opening_idr: 2500000,
    cash_expected_idr: 12500000,
    cash_actual_idr: 12500000,
    daily_tx_count: 325,
    daily_traffic: 440,
    staff_present_count: 8,
    daily_opex_idr: 420000,
    daily_waste_idr: 115000,
    maintenance_log: 'Fryer & chiller temps verified nominal',
    incidents_note: 'All POS batches settled, chiller nominal.',
  });

  const load = async () => {
    const [txRes, commRes, opsRes] = await Promise.all([
      apiFetch<PosTx[]>('/api/v1/transactions'),
      apiFetch<{ products: ProductOpt[] }>('/api/v1/commercial'),
      apiFetch<{ checklists: ChecklistRow[] }>('/api/v1/operations/overview'),
    ]);
    setTxs(txRes);
    setProducts(commRes.products);
    setChecklists(opsRes.checklists);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (outlets.length > 0 && !outlets.some((o) => o.id === posForm.outlet_id)) {
      setPosForm((p) => ({ ...p, outlet_id: outlets[0].id }));
    }
    if (outlets.length > 0 && !outlets.some((o) => o.id === chkForm.outlet_id)) {
      setChkForm((c) => ({ ...c, outlet_id: outlets[0].id }));
    }
  }, [outlets, posForm.outlet_id, chkForm.outlet_id]);

  useEffect(() => {
    if (products.length > 0 && !products.some((p) => p.id === posForm.product_id)) {
      setPosForm((p) => ({ ...p, product_id: products[0].id }));
    }
  }, [products, posForm.product_id]);

  const handlePosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const created = await apiFetch<PosTx>('/api/v1/transactions', {
        method: 'POST',
        body: JSON.stringify(posForm),
      });
      setNotice(
        `Posted ${created.tx_number} (${formatIDR(created.net_amount_idr)}). Recipe BOM stock depleted & Double-Entry Journal created automatically.`
      );
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'POS error');
    }
  };

  const handleRefund = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/transactions/${id}/refund`, { method: 'POST' });
      setNotice('Transaction refunded with auditable reversal journal entry.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed');
    }
  };

  const handleVoid = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/transactions/${id}/void`, { method: 'POST' });
      setNotice('Transaction voided with contra-revenue reversal journal.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Void failed');
    }
  };

  const handleReconcile = async (row: PosTx) => {
    setError(null);
    try {
      const next = (row.reconciled ?? 0) === 1 ? 0 : 1;
      await apiFetch(`/api/v1/transactions/${row.id}/reconcile`, {
        method: 'PATCH',
        body: JSON.stringify({ reconciled: next === 1 }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reconciliation toggle failed');
    }
  };

  const handleChecklistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/v1/operations/checklists', {
        method: 'POST',
        body: JSON.stringify(chkForm),
      });
      setNotice('15-point daily operational control & cash reconciliation submitted.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checklist failed');
    }
  };

  const handleApproveChecklist = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/operations/checklists/${id}/approve`, { method: 'POST' });
      setNotice('Daily operational shift checklist approved by manager.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    }
  };

  const handleSaveOutlet = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/outlets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(outletEdit),
      });
      setEditingOutletId(null);
      setNotice('Outlet profile, capacity & unit economics updated and propagated across Financial Engine.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update outlet');
    }
  };

  const txCols: ColumnDef<PosTx>[] = [
    { key: 'num', header: 'Tx #', render: (r) => <span className="font-mono text-xs">{r.tx_number}</span> },
    {
      key: 'outlet',
      header: 'Outlet & Product',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-slate-100">{r.product_name}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {r.outlet_name} · {r.channel_code} · {r.payment_method}
          </div>
        </div>
      ),
    },
    { key: 'qty', header: 'Qty', align: 'right', render: (r) => formatNum(r.qty) },
    { key: 'net', header: 'Net Amount', align: 'right', render: (r) => formatIDR(r.net_amount_idr) },
    {
      key: 'rec',
      header: 'Recon',
      render: (r) => (
        <button
          type="button"
          onClick={() => handleReconcile(r)}
          className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
            (r.reconciled ?? 0) === 1
              ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
              : 'border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          {(r.reconciled ?? 0) === 1 ? 'RECONCILED' : 'UNRECONCILED'}
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusIndicator kind={r.status === 'COMPLETED' ? 'success' : r.status === 'VOIDED' ? 'danger' : 'warning'} label={r.status} />
      ),
    },
    {
      key: 'act',
      header: 'Actions',
      align: 'right',
      render: (r) =>
        r.status === 'COMPLETED' ? (
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleRefund(r.id)}
              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" /> Refund
            </button>
            <button
              type="button"
              onClick={() => handleVoid(r.id)}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 hover:underline"
            >
              <Ban className="w-3 h-3" aria-hidden="true" /> Void
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Reversed</span>
        ),
    },
  ];

  const completedTxs = txs.filter((t) => t.status === 'COMPLETED');
  const totalPosNet = completedTxs.reduce((s, t) => s + t.net_amount_idr, 0);
  const totalCheckVariance = checklists.reduce((s, c) => s + c.variance_idr, 0);

  const channelRevMap = new Map<string, number>();
  const payRevMap = new Map<string, number>();
  for (const t of completedTxs) {
    channelRevMap.set(t.channel_code, (channelRevMap.get(t.channel_code) ?? 0) + t.net_amount_idr);
    payRevMap.set(t.payment_method, (payRevMap.get(t.payment_method) ?? 0) + t.net_amount_idr);
  }
  const channelEntries = Array.from(channelRevMap.entries()).sort((a, b) => b[1] - a[1]);
  const payEntries = Array.from(payRevMap.entries()).sort((a, b) => b[1] - a[1]);

  const posChannelChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    grid: { left: 64, right: 16, top: 20, bottom: 26 },
    xAxis: { type: 'category' as const, data: channelEntries.map(([k]) => k), axisLabel: { fontSize: 10 } },
    yAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` },
    },
    series: [
      {
        name: 'Completed POS Sales',
        type: 'bar' as const,
        itemStyle: { color: '#1d4ed8' },
        data: channelEntries.map(([, v]) => Math.round(v)),
      },
    ],
  };

  const reconEntries = checklists.slice(0, 10).reverse();
  const cashReconChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 64, right: 16, top: 34, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: reconEntries.map((c) => `${c.outlet_name.slice(0, 10)} (${c.check_date.slice(5)})`),
      axisLabel: { fontSize: 10 },
    },
    yAxis: {
      type: 'value' as const,
      axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` },
    },
    series: [
      { name: 'Expected Cash', type: 'bar' as const, itemStyle: { color: '#64748b' }, data: reconEntries.map((c) => c.cash_expected_idr) },
      { name: 'Actual Count', type: 'bar' as const, itemStyle: { color: '#059669' }, data: reconEntries.map((c) => c.cash_actual_idr) },
    ],
  };

  // Capacity Utilization Engine Chart (Seating Max vs Kitchen Max vs Target Monthly Tx)
  const capMetrics = outlets.map((o) => {
    const turnover = o.table_turnover_rate ?? 4.2;
    const seatingMax = o.seating_capacity * turnover * o.operating_days_month;
    const kitchenMax = o.kitchen_capacity_hourly * 12 * o.operating_days_month;
    const targetTx = o.mature_daily_tx * o.operating_days_month;
    const effectiveCap = Math.min(seatingMax, kitchenMax);
    const bottleneck = kitchenMax < seatingMax ? 'KITCHEN' : seatingMax < kitchenMax ? 'SEATING' : 'BALANCED';
    const utilPct = effectiveCap > 0 ? (targetTx / effectiveCap) * 100 : 0;
    return { outlet: o, seatingMax, kitchenMax, targetTx, bottleneck, utilPct };
  });

  const capacityChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 16, top: 34, bottom: 28 },
    xAxis: { type: 'category' as const, data: capMetrics.map((c) => c.outlet.code), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${(v / 1000).toFixed(0)}k` } },
    series: [
      { name: 'Target Monthly Tx', type: 'bar' as const, itemStyle: { color: '#1D4ED8' }, data: capMetrics.map((c) => Math.round(c.targetTx)) },
      { name: 'Seating Capacity', type: 'bar' as const, itemStyle: { color: '#94A3B8' }, data: capMetrics.map((c) => Math.round(c.seatingMax)) },
      { name: 'Kitchen Capacity', type: 'bar' as const, itemStyle: { color: '#D97706' }, data: capMetrics.map((c) => Math.round(c.kitchenMax)) },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Modules 04A–C & 07A · Worksheets 30_Outlet_Master – 33_Capacity_Model & 50_Transaction_Input"
        title="Outlet Operations, Capacity Control & Live POS Terminal"
        subtitle="Configure outlet parameters, daily 15-point operational controls, capacity bottlenecks, and POS → BOM → GL execution"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Live POS Transaction & Operational Control Flow (POS → Recipe BOM → Double-Entry Ledger)"
        subtitle="Every completed POS order automatically depletes recipe ingredient stock and posts balanced revenue + COGS journal entries."
        steps={[
          {
            id: 'pos-1',
            stepNumber: '01 · POS ORDER',
            title: 'Front-of-House Sale',
            subtitle: 'Cashier records SKU, qty, discount, channel & tender; supports Void/Refund.',
            metric: `${completedTxs.length} Completed Tx`,
            metricNote: `${outlets.length} outlets`,
            tone: 'primary',
            icon: <Receipt className="w-4 h-4" />,
          },
          {
            id: 'pos-2',
            stepNumber: '02 · BOM DEPLETION',
            title: 'Auto Stock Deduction',
            subtitle: 'Sub-recipe yields deduct raw gram/kg balances per portion sold.',
            metric: `${payEntries.length} Tenders`,
            metricNote: 'Real-time kitchen inventory sync',
            tone: 'warning',
            icon: <PackageMinus className="w-4 h-4" />,
          },
          {
            id: 'pos-3',
            stepNumber: '03 · GENERAL LEDGER',
            title: 'Auto Double-Entry Journal',
            subtitle: 'Posts DR Cash/QRIS Receivable, CR Revenue, DR COGS / CR Inventory.',
            metric: formatIDR(totalPosNet, true),
            metricNote: 'Cumulative completed POS net sales',
            tone: 'success',
            icon: <BookOpenCheck className="w-4 h-4" />,
          },
          {
            id: 'pos-4',
            stepNumber: '04 · 15-PT CONTROL',
            title: 'Shift Control & Approval',
            subtitle: '15-item daily checklist, cash reconciliation & manager sign-off.',
            metric: `${checklists.length} Logs`,
            metricNote: `Net variance: ${formatIDR(totalCheckVariance, true)}`,
            tone: totalCheckVariance < 0 ? 'danger' : 'neutral',
            icon: <ClipboardCheck className="w-4 h-4" />,
          },
        ]}
      />

      {/* Submodule Tabs */}
      <div
        role="tablist"
        aria-label="Outlet operations submodules"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
      >
        {[
          { id: 'pos', label: 'A. Live POS Terminal & Transaction Control' },
          { id: 'control', label: 'B. 15-Item Daily Operational Control & Approval' },
          { id: 'outlets', label: 'C. Outlet Master & Capacity Utilization Engine' },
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

      {subTab === 'pos' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Record Actual POS Sale" headerRight={<span className="text-xs text-slate-500 dark:text-slate-400">Auto-posts BOM & GL</span>}>
              <form onSubmit={handlePosSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pos-outlet" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Outlet
                    </label>
                    <select id="pos-outlet" value={posForm.outlet_id} onChange={(e) => setPosForm({ ...posForm, outlet_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.code} · {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pos-sku" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Menu SKU
                    </label>
                    <select id="pos-sku" value={posForm.product_id} onChange={(e) => setPosForm({ ...posForm, product_id: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {p.name} ({formatIDR(p.selling_price_idr)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pos-qty" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Quantity
                    </label>
                    <input id="pos-qty" type="number" min={1} value={posForm.qty} onChange={(e) => setPosForm({ ...posForm, qty: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="pos-disc" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Discount (IDR)
                    </label>
                    <input id="pos-disc" type="number" min={0} value={posForm.discount_idr} onChange={(e) => setPosForm({ ...posForm, discount_idr: Number(e.target.value) })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="pos-chan" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Sales Channel
                    </label>
                    <select id="pos-chan" value={posForm.channel_code} onChange={(e) => setPosForm({ ...posForm, channel_code: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      <option value="DINE_IN">Dine-in</option>
                      <option value="TAKEAWAY">Takeaway Counter</option>
                      <option value="OWN_DELIVERY">Own Direct Delivery</option>
                      <option value="AGGREGATOR">Food Aggregators</option>
                      <option value="CATERING">Corporate Catering</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pos-pay" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Payment Method
                    </label>
                    <select id="pos-pay" value={posForm.payment_method} onChange={(e) => setPosForm({ ...posForm, payment_method: e.target.value })} className="w-full min-h-[36px] px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      <option value="QRIS">QRIS Instant</option>
                      <option value="CASH">Cash Drawer</option>
                      <option value="DEBIT_CARD">EDC Debit/Credit</option>
                      <option value="GOPAY_SETTLEMENT">Aggregator Settlement</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={outlets.length === 0 || products.length === 0}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-40"
                  >
                    <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                    {outlets.length === 0 || products.length === 0 ? 'Add Outlet & SKU First' : 'Post POS Transaction'}
                  </button>
                </div>
              </form>
            </SectionCard>

            <SectionCard
              title="Completed POS Revenue by Channel"
              headerRight={<span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{payEntries.map(([p, v]) => `${p}: ${formatIDR(v, true)}`).slice(0, 2).join(' · ') || 'No tenders'}</span>}
            >
              <EChartBox
                option={posChannelChart}
                height={240}
                darkMode={darkMode}
                ariaLabel="Bar chart of completed POS revenue by sales channel"
                isEmpty={channelEntries.length === 0}
              />
            </SectionCard>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              POS Transaction Ledger (Void, Refund & Payment Reconciliation Controls)
            </h2>
            <DataTable
              rows={txs}
              columns={txCols}
              rowKey={(r) => r.id}
              pageSize={10}
              emptyTitle="No POS transactions recorded"
              emptyDescription="Post a POS transaction above or generate synthetic POS data to inspect ledger entries."
            />
          </div>
        </>
      )}

      {subTab === 'control' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="15-Point Daily Operational Control Submission" headerRight={<span className="text-xs text-slate-500 dark:text-slate-400">Requires Manager Sign-off</span>}>
              <form onSubmit={handleChecklistSubmit} className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="chk-outlet" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Outlet
                    </label>
                    <select id="chk-outlet" value={chkForm.outlet_id} onChange={(e) => setChkForm({ ...chkForm, outlet_id: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      {outlets.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="chk-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Shift / Checklist Type
                    </label>
                    <select id="chk-type" value={chkForm.checklist_type} onChange={(e) => setChkForm({ ...chkForm, checklist_type: e.target.value, shift_type: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                      <option value="OPENING">Opening Checklist</option>
                      <option value="CLOSING">Closing Cash Recon</option>
                      <option value="QUALITY">Food & Service QC</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="chk-open-pct" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Open / Close %
                    </label>
                    <div className="flex gap-1">
                      <input id="chk-open-pct" type="number" max={100} value={chkForm.opening_checklist_pct} onChange={(e) => setChkForm({ ...chkForm, opening_checklist_pct: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                      <input aria-label="Closing %" type="number" max={100} value={chkForm.closing_checklist_pct} onChange={(e) => setChkForm({ ...chkForm, closing_checklist_pct: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="chk-exp" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Expected Cash (IDR)
                    </label>
                    <input id="chk-exp" type="number" value={chkForm.cash_expected_idr} onChange={(e) => setChkForm({ ...chkForm, cash_expected_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="chk-act" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Actual Cash (IDR)
                    </label>
                    <input id="chk-act" type="number" value={chkForm.cash_actual_idr} onChange={(e) => setChkForm({ ...chkForm, cash_actual_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="chk-tx" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Daily Tx / Traffic
                    </label>
                    <div className="flex gap-1">
                      <input id="chk-tx" type="number" value={chkForm.daily_tx_count} onChange={(e) => setChkForm({ ...chkForm, daily_tx_count: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                      <input aria-label="Traffic" type="number" value={chkForm.daily_traffic} onChange={(e) => setChkForm({ ...chkForm, daily_traffic: Number(e.target.value) })} className="w-1/2 min-h-[34px] px-1.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="chk-staff" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Staff Present
                    </label>
                    <input id="chk-staff" type="number" value={chkForm.staff_present_count} onChange={(e) => setChkForm({ ...chkForm, staff_present_count: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="chk-opex" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Daily Petty Opex
                    </label>
                    <input id="chk-opex" type="number" value={chkForm.daily_opex_idr} onChange={(e) => setChkForm({ ...chkForm, daily_opex_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div>
                    <label htmlFor="chk-waste" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Daily Waste (IDR)
                    </label>
                    <input id="chk-waste" type="number" value={chkForm.daily_waste_idr} onChange={(e) => setChkForm({ ...chkForm, daily_waste_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <label htmlFor="chk-maint" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Equipment Maintenance & Incident Notes
                    </label>
                    <input id="chk-maint" value={chkForm.maintenance_log} onChange={(e) => setChkForm({ ...chkForm, maintenance_log: e.target.value, incidents_note: e.target.value })} className="w-full min-h-[34px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button type="submit" disabled={outlets.length === 0} className="min-h-[36px] px-4 py-2 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md disabled:opacity-40">
                    Submit Daily Control Log
                  </button>
                </div>
              </form>
            </SectionCard>

            <SectionCard title="Shift Cash Reconciliation (Expected vs Actual Count)">
              <EChartBox
                option={cashReconChart}
                height={270}
                darkMode={darkMode}
                ariaLabel="Grouped bar chart comparing expected cash vs actual count across shift logs"
                isEmpty={reconEntries.length === 0}
              />
            </SectionCard>
          </div>

          <SectionCard title="Recent 15-Item Daily Operational Logs & Manager Approval">
            {checklists.length === 0 ? (
              <EmptyState compact title="No Checklists Logged" description="Submit an opening or closing shift checklist above." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Date & Outlet</th>
                      <th scope="col" className="py-2 text-right">Open/Close %</th>
                      <th scope="col" className="py-2 text-right">Tx / Staff</th>
                      <th scope="col" className="py-2 text-right">Cash Variance</th>
                      <th scope="col" className="py-2 text-right">Daily Waste</th>
                      <th scope="col" className="py-2 text-left pl-3">Status</th>
                      <th scope="col" className="py-2 text-right">Approval</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {checklists.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2">
                          <div className="font-medium">{c.outlet_name}</div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {c.check_date} · {c.checklist_type}
                          </div>
                        </td>
                        <td className="py-2 text-right font-mono">{c.opening_checklist_pct ?? 100}% / {c.closing_checklist_pct ?? 100}%</td>
                        <td className="py-2 text-right font-mono">{c.daily_tx_count ?? 0} tx · {c.staff_present_count ?? 6} staff</td>
                        <td className={`py-2 text-right font-mono tabular-nums ${c.variance_idr < 0 ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400'}`}>
                          {formatIDR(c.variance_idr)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formatIDR(c.daily_waste_idr ?? 0)}</td>
                        <td className="py-2 pl-3">
                          <StatusIndicator kind={c.status === 'APPROVED' ? 'success' : 'warning'} label={c.status} />
                        </td>
                        <td className="py-2 text-right">
                          {c.status !== 'APPROVED' ? (
                            <button
                              type="button"
                              onClick={() => handleApproveChecklist(c.id)}
                              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline font-medium"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Approve
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">{c.approved_by}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {subTab === 'outlets' && (
        <div className="space-y-4">
          <SectionCard title="Capacity Utilization Engine — Seating Max vs Kitchen Hourly Cap (33_Capacity_Model)">
            <EChartBox
              option={capacityChart}
              height={240}
              darkMode={darkMode}
              ariaLabel="Grouped bar chart comparing target monthly transactions vs seating and kitchen capacity per outlet"
              isEmpty={capMetrics.length === 0}
            />
          </SectionCard>

          <SectionCard title="Outlet Master Configurator & Bottleneck Analysis (30_Outlet_Master)">
            {outlets.length === 0 ? (
              <EmptyState compact title="No Outlets Configured" description="Add outlets in Module 12 Expansion or restore baseline." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th scope="col" className="py-2 text-left">Outlet & Manager</th>
                      <th scope="col" className="py-2 text-left">Status & Hours</th>
                      <th scope="col" className="py-2 text-right">Seats / Kitchen/hr</th>
                      <th scope="col" className="py-2 text-right">Daily Tx / AOV</th>
                      <th scope="col" className="py-2 text-right">Rent & Maint / Mo</th>
                      <th scope="col" className="py-2 text-left pl-3">Bottleneck / Util</th>
                      <th scope="col" className="py-2 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {capMetrics.map(({ outlet: o, bottleneck, utilPct }) => (
                      <tr key={o.id}>
                        <td className="py-2.5">
                          <div className="font-medium">{o.code} · {o.name}</div>
                          {editingOutletId === o.id ? (
                            <input aria-label="Manager name" value={outletEdit.manager_name} onChange={(e) => setOutletEdit({ ...outletEdit, manager_name: e.target.value })} className="mt-1 w-32 px-1.5 py-0.5 text-[11px] border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {o.city} · Mgr: {o.manager_name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5">
                          {editingOutletId === o.id ? (
                            <div className="space-y-1">
                              <select aria-label="Status" value={outletEdit.status} onChange={(e) => setOutletEdit({ ...outletEdit, status: e.target.value })} className="px-1.5 py-0.5 text-[11px] border border-blue-500 rounded bg-white dark:bg-slate-950">
                                <option value="ACTIVE">ACTIVE</option>
                                <option value="RAMPING">RAMPING</option>
                                <option value="PLANNED">PLANNED</option>
                                <option value="CLOSED">CLOSED</option>
                              </select>
                              <input aria-label="Hours" value={outletEdit.operating_hours} onChange={(e) => setOutletEdit({ ...outletEdit, operating_hours: e.target.value })} className="block w-32 px-1.5 py-0.5 text-[11px] border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                            </div>
                          ) : (
                            <div>
                              <StatusIndicator kind={o.status === 'ACTIVE' ? 'success' : o.status === 'CLOSED' ? 'danger' : 'info'} label={o.status} />
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{o.operating_hours ?? '10:00 - 22:00 (12h)'}</div>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          {editingOutletId === o.id ? (
                            <div className="inline-flex gap-1">
                              <input aria-label="Seating" type="number" value={outletEdit.seating_capacity} onChange={(e) => setOutletEdit({ ...outletEdit, seating_capacity: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                              <input aria-label="Kitchen/hr" type="number" value={outletEdit.kitchen_capacity_hourly} onChange={(e) => setOutletEdit({ ...outletEdit, kitchen_capacity_hourly: Number(e.target.value) })} className="w-12 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                            </div>
                          ) : (
                            `${o.seating_capacity} seats · ${o.kitchen_capacity_hourly}/hr`
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          {editingOutletId === o.id ? (
                            <div className="inline-flex gap-1">
                              <input aria-label="Daily tx" type="number" value={outletEdit.mature_daily_tx} onChange={(e) => setOutletEdit({ ...outletEdit, mature_daily_tx: Number(e.target.value) })} className="w-14 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                              <input aria-label="AOV" type="number" value={outletEdit.base_aov_idr} onChange={(e) => setOutletEdit({ ...outletEdit, base_aov_idr: Number(e.target.value) })} className="w-20 px-1 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                            </div>
                          ) : (
                            `${o.mature_daily_tx} tx · ${formatIDR(o.base_aov_idr)}`
                          )}
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          {editingOutletId === o.id ? (
                            <input aria-label="Monthly rent" type="number" value={outletEdit.monthly_rent_idr} onChange={(e) => setOutletEdit({ ...outletEdit, monthly_rent_idr: Number(e.target.value) })} className="w-24 px-1.5 py-0.5 text-right border border-blue-500 rounded bg-white dark:bg-slate-950" />
                          ) : (
                            `${formatIDR(o.monthly_rent_idr, true)} + ${formatIDR(o.monthly_maintenance_idr ?? 2500000, true)}`
                          )}
                        </td>
                        <td className="py-2.5 pl-3 font-mono text-[11px]">
                          <span className={utilPct > 95 ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                            {formatPct(utilPct)}
                          </span>
                          <div className="text-slate-500 dark:text-slate-400">Cap: {bottleneck}</div>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {editingOutletId === o.id ? (
                            <div className="inline-flex gap-1.5">
                              <button type="button" onClick={() => handleSaveOutlet(o.id)} className="text-blue-700 dark:text-blue-400 font-medium hover:underline">
                                Save
                              </button>
                              <button type="button" onClick={() => setEditingOutletId(null)} className="text-slate-500">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOutletId(o.id);
                                setOutletEdit({
                                  status: o.status,
                                  manager_name: o.manager_name,
                                  operating_hours: o.operating_hours ?? '10:00 - 22:00 (12h)',
                                  seating_capacity: o.seating_capacity,
                                  table_turnover: o.table_turnover_rate ?? 4.2,
                                  kitchen_capacity_hourly: o.kitchen_capacity_hourly,
                                  operating_days_month: o.operating_days_month,
                                  mature_daily_tx: o.mature_daily_tx,
                                  base_aov_idr: o.base_aov_idr,
                                  monthly_rent_idr: o.monthly_rent_idr,
                                  monthly_maintenance_idr: o.monthly_maintenance_idr ?? 2500000,
                                });
                              }}
                              className="text-blue-700 dark:text-blue-400 hover:underline font-medium"
                            >
                              Configure
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  );
}
