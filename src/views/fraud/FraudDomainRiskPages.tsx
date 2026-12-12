import { useMemo } from 'react';
import type { FraudOverviewResponse } from '../../types/platform';
import { formatIDR, formatNum, formatPct } from '../../lib/formatters';
import { SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import { EChartBox } from '../../components/EChartBox';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { type FraudPageProps, severityKind } from './FraudOverviewMonitoringPages';

// ============================================================================
// PAGE 04 · CASH VARIANCE
// ============================================================================
export function FraudCashVariancePage({ overview, darkMode }: FraudPageProps) {
  const { cashAnalysis } = overview;

  const varianceChartOption = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of cashAnalysis.sessions) {
      map.set(s.outlet_name, (map.get(s.outlet_name) || 0) + Math.abs(s.cash_variance_idr || 0));
    }
    for (const c of cashAnalysis.checklists) {
      map.set(c.outlet_name, (map.get(c.outlet_name) || 0) + Math.abs(c.variance_idr || 0));
    }
    const entries = Array.from(map.entries());
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 68, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: entries.map((e) => e[0]) },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Absolute Cash Variance (IDR)',
          type: 'bar' as const,
          barMaxWidth: 34,
          data: entries.map((e) => ({
            value: e[1],
            itemStyle: { color: e[1] > 25000 ? '#dc2626' : '#059669' },
          })),
        },
      ],
    };
  }, [cashAnalysis]);

  const sessionCols: ColumnDef<FraudOverviewResponse['cashAnalysis']['sessions'][number]>[] = [
    {
      key: 'sess',
      header: 'Session / Outlet',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.session_code}</div>
          <div className="text-xs text-slate-500">{r.outlet_name}</div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusIndicator kind={r.status === 'OPEN' ? 'info' : 'neutral'} label={r.status} /> },
    { key: 'exp', header: 'Expected Cash', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.expected_cash_idr)}</span> },
    {
      key: 'act',
      header: 'Actual Count',
      align: 'right',
      render: (r) => <span className="font-mono">{r.actual_cash_idr !== null ? formatIDR(r.actual_cash_idr) : 'OPEN SHIFT'}</span>,
    },
    {
      key: 'var',
      header: 'Variance (IDR)',
      align: 'right',
      sortValue: (r) => Math.abs(r.cash_variance_idr || 0),
      render: (r) => {
        const v = r.cash_variance_idr ?? 0;
        return (
          <span className={`font-mono font-semibold ${Math.abs(v) >= 25000 ? 'text-red-700 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}`}>
            {formatIDR(v)}
          </span>
        );
      },
    },
  ];

  const checklistCols: ColumnDef<FraudOverviewResponse['cashAnalysis']['checklists'][number]>[] = [
    {
      key: 'date',
      header: 'Shift Date / Outlet',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.check_date} ({r.shift_type})</div>
          <div className="text-xs text-slate-500">{r.outlet_name}</div>
        </div>
      ),
    },
    { key: 'exp', header: 'Expected', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.cash_expected_idr)}</span> },
    { key: 'act', header: 'Actual', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.cash_actual_idr)}</span> },
    {
      key: 'var',
      header: 'Variance',
      align: 'right',
      sortValue: (r) => Math.abs(r.variance_idr),
      render: (r) => (
        <span className={`font-mono font-semibold ${Math.abs(r.variance_idr) > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
          {formatIDR(r.variance_idr)}
        </span>
      ),
    },
    { key: 'note', header: 'Shift Note', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.incidents_note}</span> },
  ];

  const movementCols: ColumnDef<FraudOverviewResponse['cashAnalysis']['cashMovements'][number]>[] = [
    { key: 'sess', header: 'Session', render: (r) => <span className="font-mono text-xs">{r.session_code} · {r.outlet_name}</span> },
    { key: 'type', header: 'Movement Type', render: (r) => <span className="font-mono text-xs font-semibold">{r.movement_type}</span> },
    { key: 'amt', header: 'Amount', align: 'right', sortValue: (r) => r.amount_idr, render: (r) => <span className="font-mono">{formatIDR(r.amount_idr)}</span> },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs">{r.reason}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Cumulative Cash Variance"
          value={formatIDR(cashAnalysis.totalCashVarianceIdr)}
          subtext="POS sessions + daily shift closes"
          tone={cashAnalysis.totalCashVarianceIdr > 25000 ? 'warning' : 'success'}
        />
        <StatCard label="POS Drawer Sessions" value={formatNum(cashAnalysis.sessions.length)} subtext="Tracked shift drawers" />
        <StatCard label="Daily Cash Checklists" value={formatNum(cashAnalysis.checklists.length)} subtext="Opening & closing sign-offs" />
        <StatCard label="Cash Drawer Movements" value={formatNum(cashAnalysis.cashMovements.length)} subtext="Floats, drops, payouts" />
      </div>

      <SectionCard title="Absolute Cash Variance by Outlet" subtitle="Reconciliation deviation summed across POS session closings & daily shift checklists">
        <EChartBox option={varianceChartOption} darkMode={darkMode} height={220} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="POS Session Reconciliation" subtitle="Expected drawer cash vs blind physical count">
          <DataTable rows={cashAnalysis.sessions} columns={sessionCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>
        <SectionCard title="Daily Shift Checklist Variances" subtitle="Manager closing cash counts & incident annotations">
          <DataTable rows={cashAnalysis.checklists} columns={checklistCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>
      </div>

      <SectionCard title="Cash Drawer Movements & Pay-outs Audit" subtitle="Pay-outs, cash drops, and manual drawer adjustments">
        <DataTable rows={cashAnalysis.cashMovements} columns={movementCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 05 · INVENTORY RISK
// ============================================================================
export function FraudInventoryRiskPage({ overview, darkMode }: FraudPageProps) {
  const { inventoryAnalysis } = overview;

  const wasteChartOption = useMemo(() => {
    const byReason = new Map<string, number>();
    for (const w of inventoryAnalysis.wasteExceptions) {
      byReason.set(w.reason_code, (byReason.get(w.reason_code) || 0) + w.waste_cost_idr);
    }
    const items = Array.from(byReason.entries());
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 68, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: items.map((x) => x[0]) },
      yAxis: { type: 'value' as const },
      series: [
        {
          name: 'Waste Cost (IDR)',
          type: 'bar' as const,
          barMaxWidth: 36,
          itemStyle: { color: '#d97706' },
          data: items.map((x) => x[1]),
        },
      ],
    };
  }, [inventoryAnalysis.wasteExceptions]);

  const wasteCols: ColumnDef<FraudOverviewResponse['inventoryAnalysis']['wasteExceptions'][number]>[] = [
    {
      key: 'num',
      header: 'Waste # / Date',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.waste_number}</div>
          <div className="text-[11px] font-mono text-slate-400">{r.waste_date}</div>
        </div>
      ),
    },
    { key: 'ing', header: 'Item & Outlet', render: (r) => <span className="text-xs">{r.ingredient_name || 'Finished SKU'} · {r.outlet_name || 'Central'}</span> },
    { key: 'reason', header: 'Reason', render: (r) => <span className="font-mono text-xs">{r.reason_code}</span> },
    { key: 'qty', header: 'Qty', align: 'right', render: (r) => <span className="font-mono">{r.qty_wasted} {r.unit}</span> },
    {
      key: 'cost',
      header: 'Value (IDR)',
      align: 'right',
      sortValue: (r) => r.waste_cost_idr,
      render: (r) => <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">{formatIDR(r.waste_cost_idr)}</span>,
    },
    { key: 'status', header: 'Approval', render: (r) => <StatusIndicator kind={r.status === 'APPROVED' ? 'success' : 'warning'} label={r.status} /> },
  ];

  const varCols: ColumnDef<FraudOverviewResponse['inventoryAnalysis']['varianceInvestigations'][number]>[] = [
    { key: 'code', header: 'Alert Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.alert_code}</span> },
    { key: 'type', header: 'Variance Type', render: (r) => <span className="text-xs">{r.alert_type} ({r.ingredient_name || 'Aggregate'})</span> },
    { key: 'sev', header: 'Severity', render: (r) => <StatusIndicator kind={severityKind(r.severity)} label={r.severity} /> },
    { key: 'pct', header: 'Var %', align: 'right', render: (r) => <span className="font-mono">{formatPct(r.variance_pct)}</span> },
    { key: 'idr', header: 'Variance (IDR)', align: 'right', render: (r) => <span className="font-mono font-semibold">{formatIDR(r.variance_idr)}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Negative Stock SKUs"
          value={formatNum(inventoryAnalysis.negativeStockItems.length)}
          subtext="Must equal 0 for clean ledger"
          tone={inventoryAnalysis.negativeStockItems.length > 0 ? 'danger' : 'success'}
        />
        <StatCard label="Waste Records Audited" value={formatNum(inventoryAnalysis.wasteExceptions.length)} subtext="Cross-referenced with Food Cost" />
        <StatCard label="Manual Stock Adjustments" value={formatNum(inventoryAnalysis.stockAdjustments.length)} subtext="Count & correction entries" />
        <StatCard label="Unexplained Usage Flags" value={formatNum(inventoryAnalysis.varianceInvestigations.length)} subtext="Theoretical vs Actual alerts" />
      </div>

      <SectionCard title="Waste Exception Exposure by Reason Category" subtitle="Identifies abnormal spoilage, cooking defects, or unexplained losses">
        <EChartBox option={wasteChartOption} darkMode={darkMode} height={220} />
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Waste & Shrinkage Exception Log" subtitle="Ranked by IDR impact">
          <DataTable rows={inventoryAnalysis.wasteExceptions} columns={wasteCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>
        <SectionCard title="Consumption & BOM Variance Signals" subtitle="Linked to Master Prompt 02 Food Cost Variance Engine">
          <DataTable rows={inventoryAnalysis.varianceInvestigations} columns={varCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 06 · ACCESS RISK
// ============================================================================
export function FraudAccessRiskPage({ overview }: FraudPageProps) {
  const { accessAnalysis } = overview;

  const cols: ColumnDef<FraudOverviewResponse['accessAnalysis']['events'][number]>[] = [
    {
      key: 'evt',
      header: 'Event / Timestamp',
      sortValue: (r) => r.created_at,
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.event_code}</div>
          <div className="text-[11px] font-mono text-slate-400">{r.created_at}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Event Type',
      sortValue: (r) => r.event_type,
      render: (r) => (
        <StatusIndicator
          kind={r.event_type === 'UNAUTHORIZED_403' ? 'danger' : r.event_type === 'FAILED_LOGIN' ? 'warning' : 'info'}
          label={r.event_type}
        />
      ),
    },
    {
      key: 'actor',
      header: 'Actor & Role',
      render: (r) => (
        <div>
          <div className="text-xs font-medium">{r.actor_name}</div>
          <div className="text-[11px] font-mono text-slate-500">{r.actor_role} · {r.outlet_name || 'Global'}</div>
        </div>
      ),
    },
    { key: 'target', header: 'Endpoint / Target', render: (r) => <span className="font-mono text-xs">{r.endpoint_or_target}</span> },
    { key: 'reason', header: 'Audit Detail', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.reason}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="HTTP 403 Denials"
          value={formatNum(accessAnalysis.unauthorized403Count)}
          subtext="Blocked RBAC attempts"
          tone={accessAnalysis.unauthorized403Count > 0 ? 'warning' : 'success'}
        />
        <StatCard label="Failed Auth / Token Retries" value={formatNum(accessAnalysis.failedLoginCount)} subtext="Session authentication anomalies" />
        <StatCard label="Role / Permission Edits" value={formatNum(accessAnalysis.roleChangeCount)} subtext="Tracked privilege mutations" />
        <StatCard label="Total Security Events" value={formatNum(accessAnalysis.events.length)} subtext="Live RBAC & audit telemetry" />
      </div>

      <SectionCard
        title="Access & Authentication Security Event Log"
        subtitle="Real-time capture of HTTP 403 RBAC blocks, cross-outlet scope denials, sensitive exports, and failed authentications"
      >
        <DataTable
          rows={accessAnalysis.events}
          columns={cols}
          rowKey={(r) => r.id}
          searchPlaceholder="Filter by actor role, endpoint, or event type..."
          searchFilter={(r, q) =>
            `${r.event_code} ${r.event_type} ${r.actor_name} ${r.actor_role} ${r.endpoint_or_target} ${r.reason}`.toLowerCase().includes(q)
          }
          pageSize={10}
        />
      </SectionCard>
    </div>
  );
}

// ============================================================================
// PAGE 07 · FINANCIAL ANOMALY
// ============================================================================
export function FraudFinancialAnomalyPage({ overview }: FraudPageProps) {
  const { financialAnalysis } = overview;

  const invCols: ColumnDef<FraudOverviewResponse['financialAnalysis']['invoiceAnomalies'][number]>[] = [
    { key: 'inv', header: 'Invoice # / Date', render: (r) => <div><div className="font-mono text-xs font-semibold">{r.invoice_number}</div><div className="text-[11px] font-mono text-slate-400">{r.invoice_date}</div></div> },
    { key: 'sup', header: 'Supplier / PO', render: (r) => <span className="text-xs">{r.supplier_name} ({r.po_number})</span> },
    { key: 'amt', header: 'Billed (IDR)', align: 'right', render: (r) => <span className="font-mono font-semibold">{formatIDR(r.total_billed_idr)}</span> },
    {
      key: 'match',
      header: '3-Way Match',
      render: (r) => <StatusIndicator kind={r.matching_status === 'VARIANCE_BLOCKED' ? 'danger' : 'success'} label={r.matching_status} />,
    },
    { key: 'pay', header: 'Payment', render: (r) => <span className="font-mono text-xs">{r.payment_status}</span> },
  ];

  const jeCols: ColumnDef<FraudOverviewResponse['financialAnalysis']['journalAnomalies'][number]>[] = [
    { key: 'je', header: 'Journal # / Date', render: (r) => <div><div className="font-mono text-xs font-semibold">{r.entry_number}</div><div className="text-[11px] font-mono text-slate-400">{r.entry_date}</div></div> },
    { key: 'src', header: 'Source Type', render: (r) => <span className="font-mono text-xs">{r.source_type}</span> },
    { key: 'desc', header: 'Description', render: (r) => <span className="text-xs">{r.description}</span> },
    { key: 'dr', header: 'Total Debit', align: 'right', sortValue: (r) => r.total_debit, render: (r) => <span className="font-mono font-semibold">{formatIDR(r.total_debit)}</span> },
    { key: 'st', header: 'Status', render: (r) => <StatusIndicator kind={r.status === 'POSTED' ? 'success' : 'warning'} label={r.status} /> },
  ];

  const bankCols: ColumnDef<FraudOverviewResponse['financialAnalysis']['bankRecons'][number]>[] = [
    { key: 'rec', header: 'Recon #', render: (r) => <span className="font-mono text-xs font-semibold">{r.recon_number}</span> },
    { key: 'acct', header: 'Account', render: (r) => <span className="text-xs">{r.account_name} ({r.bank_name})</span> },
    { key: 'stmt', header: 'Bank Ending', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.statement_ending_balance_idr)}</span> },
    { key: 'book', header: 'Book Ending', align: 'right', render: (r) => <span className="font-mono">{formatIDR(r.book_ending_balance_idr)}</span> },
    {
      key: 'diff',
      header: 'Unreconciled Diff',
      align: 'right',
      render: (r) => <span className={`font-mono font-semibold ${Math.abs(r.unreconciled_diff_idr) > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{formatIDR(r.unreconciled_diff_idr)}</span>,
    },
    { key: 'st', header: 'Status', render: (r) => <StatusIndicator kind={r.status === 'VARIANCE_FLAGGED' ? 'danger' : 'success'} label={r.status} /> },
  ];

  const blockedInvCount = financialAnalysis.invoiceAnomalies.filter((i) => i.matching_status === 'VARIANCE_BLOCKED').length;
  const manualJeCount = financialAnalysis.journalAnomalies.filter((j) => j.source_type === 'MANUAL').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="3-Way Match Blocked Invoices"
          value={formatNum(blockedInvCount)}
          subtext="Flagged by Procurement match gate"
          tone={blockedInvCount > 0 ? 'warning' : 'success'}
        />
        <StatCard label="Manual GL Postings Audited" value={formatNum(manualJeCount)} subtext="Subject to dual-control threshold" />
        <StatCard label="Bank Reconciliations" value={formatNum(financialAnalysis.bankRecons.length)} subtext="Statement vs Book parity" />
        <StatCard label="Financial Risk Alerts" value={formatNum(overview.alerts.filter((a) => a.category === 'FINANCIAL').length)} subtext="Rule FRD-FIN-01 detections" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Supplier Invoice 3-Way Match & Duplicate Watch" subtitle="Monitors AP invoice variances and duplicate billing patterns">
          <DataTable rows={financialAnalysis.invoiceAnomalies} columns={invCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>
        <SectionCard title="General Ledger High-Value & Manual Entries" subtitle="Ranked by IDR posting size">
          <DataTable rows={financialAnalysis.journalAnomalies} columns={jeCols} rowKey={(r) => r.id} pageSize={6} />
        </SectionCard>
      </div>

      <SectionCard title="Treasury Bank Statement Reconciliation Exceptions" subtitle="Monitors unreconciled differences between bank feeds and GL cash accounts">
        <DataTable rows={financialAnalysis.bankRecons} columns={bankCols} rowKey={(r) => r.id} pageSize={5} />
      </SectionCard>
    </div>
  );
}
