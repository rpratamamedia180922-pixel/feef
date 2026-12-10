import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatusIndicator } from '../../components/ui';
import type { FinanceControlOverviewResponse, Outlet } from '../../types/platform';
import { CheckCircle2, Lock, Play, RefreshCw, ShieldCheck, Unlock } from 'lucide-react';

interface ConsolidationPagesProps {
  page: 'outlet_pnl' | 'tax' | 'consolidation' | 'audit_close';
  data: FinanceControlOverviewResponse;
  outlets: Outlet[];
  darkMode: boolean;
  onChanged: () => Promise<void>;
  onBanner: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function FinanceConsolidationPages({ page, data, outlets, darkMode, onChanged, onBanner }: ConsolidationPagesProps) {
  const [busy, setBusy] = useState(false);

  // Intercompany entry
  const [icType, setIcType] = useState('CENTRAL_KITCHEN_TRANSFER');
  const [icFrom, setIcFrom] = useState<string>(String(outlets[0]?.id ?? ''));
  const [icTo, setIcTo] = useState<string>(String(outlets[1]?.id ?? ''));
  const [icAmt, setIcAmt] = useState('18000000');
  const [icDesc, setIcDesc] = useState('');

  // Tax recording
  const [taxCode, setTaxCode] = useState('PBJT');
  const [taxOutletId, setTaxOutletId] = useState<string>(String(outlets[0]?.id ?? ''));
  const [taxBase, setTaxBase] = useState('150000000');
  const [taxPayNow, setTaxPayNow] = useState(false);

  // Acceptance suite results
  const [testResult, setTestResult] = useState<{
    totalTests: number;
    passed: number;
    failed: number;
    allPassed: boolean;
    results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail: string; durationMs: number }>;
  } | null>(null);

  const outletChartOption = useMemo<EChartsOption>(() => {
    const rows = data.outletProfitability;
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Net Sales (M)', 'COGS + Delivery (M)', 'Store EBITDA (M)'], textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 } },
      grid: { left: 52, right: 20, top: 36, bottom: 32 },
      xAxis: { type: 'category' as const, data: rows.map((r) => r.code) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `${v}M` } },
      series: [
        { name: 'Net Sales (M)', type: 'bar' as const, data: rows.map((r) => Math.round(r.netSales / 1e6)), itemStyle: { color: '#2563eb' } },
        { name: 'COGS + Delivery (M)', type: 'bar' as const, data: rows.map((r) => Math.round((r.cogs + r.deliveryFees) / 1e6)), itemStyle: { color: '#f59e0b' } },
        { name: 'Store EBITDA (M)', type: 'bar' as const, data: rows.map((r) => Math.round(r.ebitda / 1e6)), itemStyle: { color: '#10b981' } },
      ],
    };
  }, [data.outletProfitability, darkMode]);

  const handlePostIntercompany = async () => {
    const amt = Number(icAmt || 0);
    if (!icDesc.trim() || amt <= 0) {
      onBanner('error', 'Enter intercompany description and positive amount.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/intercompany', {
        method: 'POST',
        body: JSON.stringify({
          period_ym: data.filter.periodYm,
          from_outlet_id: icFrom ? Number(icFrom) : null,
          to_outlet_id: icTo ? Number(icTo) : null,
          ic_type: icType,
          amount_idr: amt,
          description: icDesc,
          auto_eliminate: true,
        }),
      });
      setIcDesc('');
      onBanner('success', 'Intercompany charge recorded and eliminated in consolidated group reporting.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Intercompany transaction failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordTax = async () => {
    const base = Number(taxBase || 0);
    if (base <= 0) {
      onBanner('error', 'Tax base must be positive.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/tax-transactions', {
        method: 'POST',
        body: JSON.stringify({
          period_ym: data.filter.periodYm,
          tax_code: taxCode,
          outlet_id: taxOutletId ? Number(taxOutletId) : null,
          tax_base_idr: base,
          pay_now: taxPayNow,
        }),
      });
      onBanner('success', `${taxCode} tax assessment recorded${taxPayNow ? ' and remitted via GL 2201/1101' : ''}.`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Tax transaction failed');
    } finally {
      setBusy(false);
    }
  };

  const handleClosingAction = async (action: 'EVALUATE' | 'COMPLETE_STEP' | 'CLOSE' | 'LOCK' | 'REOPEN', periodYm: string, stepCode?: string) => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/closings/action', {
        method: 'POST',
        body: JSON.stringify({ period_ym: periodYm, action, step_code: stepCode }),
      });
      onBanner('success', `Period ${periodYm} ${action.toLowerCase()} completed.`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Closing action rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleRunAcceptance = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<NonNullable<typeof testResult>>('/api/v1/finance/run-acceptance-tests', { method: 'POST' });
      setTestResult(res);
      onBanner(res.allPassed ? 'success' : 'error', `Enterprise Finance Acceptance Suite: ${res.passed}/${res.totalTests} PASS.`);
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Failed to run acceptance suite');
    } finally {
      setBusy(false);
    }
  };

  // PAGE 9: OUTLET PROFITABILITY
  if (page === 'outlet_pnl') {
    return (
      <div className="space-y-4">
        <SectionCard title="Outlet Revenue, Cost & Store EBITDA Comparison" subtitle="Per-outlet profitability combining GL postings and operational scorecard">
          <EChartBox option={outletChartOption} height={280} darkMode={darkMode} isEmpty={data.outletProfitability.length === 0} />
        </SectionCard>

        <SectionCard title="Outlet-Level Profit & Loss Breakdown" subtitle="Tracks Gross Sales, Net Sales, COGS, Labor, Occupancy, Utilities, Marketing, Delivery Fees, EBITDA & Net Income">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Outlet</th>
                  <th className="text-left py-2 px-2">Source</th>
                  <th className="text-right py-2 px-2">Net Sales</th>
                  <th className="text-right py-2 px-2">COGS</th>
                  <th className="text-right py-2 px-2">Delivery Fees</th>
                  <th className="text-right py-2 px-2">Labor</th>
                  <th className="text-right py-2 px-2">Occupancy</th>
                  <th className="text-right py-2 px-2">Util & Mkt</th>
                  <th className="text-right py-2 px-2">EBITDA</th>
                  <th className="text-right py-2 px-2">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.outletProfitability.map((o) => (
                  <tr key={o.outletId}>
                    <td className="py-2 px-2 font-medium">{o.code} · {o.name}</td>
                    <td className="py-2 px-2"><StatusIndicator kind={o.dataSource === 'ACTUAL_GL' ? 'success' : 'info'} label={o.dataSource === 'ACTUAL_GL' ? 'ACTUAL GL' : 'SCORECARD'} /></td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(o.netSales)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(o.cogs)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(o.deliveryFees)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(o.labor)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(o.occupancy)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatIDR(o.utilities + o.marketing)}</td>
                    <td className="py-2 px-2 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(o.ebitda)}</td>
                    <td className="py-2 px-2 text-right font-mono">{formatPct(o.ebitdaMarginPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 10: TAX MANAGEMENT (CENTRAL DJP VS REGIONAL PEMDA)
  if (page === 'tax') {
    const centralRules = data.taxControl.rules.filter((r) => !r.jurisdiction.toLowerCase().includes('jakarta') && r.tax_code !== 'PBJT');
    const regionalRules = data.taxControl.rules.filter((r) => r.jurisdiction.toLowerCase().includes('jakarta') || r.tax_code === 'PBJT');

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Central Tax Rules (DJP National)" subtitle="Configurable statutory rates for PPh Final UMKM, PPh Badan (Pasal 17/31E), PPh 21 TER, PPh 23 & PPh 4(2)">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-1.5">Code</th>
                  <th className="text-left py-1.5">Tax Name</th>
                  <th className="text-right py-1.5">Rate</th>
                  <th className="text-left py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {centralRules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 font-mono font-semibold">{r.tax_code}</td>
                    <td className="py-1.5">{r.tax_name}</td>
                    <td className="py-1.5 text-right font-mono">{formatPct(r.rate_pct)}</td>
                    <td className="py-1.5"><StatusIndicator kind={r.applicability_status === 'VERIFIED_APPLICABLE' ? 'success' : 'warning'} label={r.applicability_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SectionCard>

          <SectionCard title="Regional Tax Rules (Pemda PBJT)" subtitle="UU HKPD No. 1/2022 Restaurant Sales Tax separated strictly from Central DJP">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-1.5">Code</th>
                  <th className="text-left py-1.5">Jurisdiction</th>
                  <th className="text-right py-1.5">Rate</th>
                  <th className="text-left py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {regionalRules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 font-mono font-semibold">{r.tax_code}</td>
                    <td className="py-1.5">{r.jurisdiction}</td>
                    <td className="py-1.5 text-right font-mono">{formatPct(r.rate_pct)}</td>
                    <td className="py-1.5"><StatusIndicator kind={r.applicability_status === 'VERIFIED_APPLICABLE' ? 'success' : 'warning'} label={r.applicability_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              <select value={taxCode} onChange={(e) => setTaxCode(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono">
                {data.taxControl.rules.map((r) => <option key={r.id} value={r.tax_code}>{r.tax_code} ({r.rate_pct}%)</option>)}
              </select>
              <select value={taxOutletId} onChange={(e) => setTaxOutletId(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                <option value="">Corporate HQ</option>
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.code}</option>)}
              </select>
              <input type="number" value={taxBase} onChange={(e) => setTaxBase(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={taxPayNow} onChange={(e) => setTaxPayNow(e.target.checked)} /> Pay</label>
                <button type="button" disabled={busy} onClick={handleRecordTax} className="flex-1 min-h-[34px] bg-blue-700 text-white rounded font-medium">Post Tax</button>
              </div>
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Tax Transaction Ledger & Filing Calendar" subtitle="Traceable Central DJP vs Regional Pemda tax assessments and GL settlements">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="text-left py-2 px-2">Tx Code</th>
                  <th className="text-left py-2 px-2">Scope</th>
                  <th className="text-left py-2 px-2">Tax</th>
                  <th className="text-left py-2 px-2">Outlet</th>
                  <th className="text-right py-2 px-2">Tax Base</th>
                  <th className="text-right py-2 px-2">Rate</th>
                  <th className="text-right py-2 px-2">Tax Amount</th>
                  <th className="text-left py-2 px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.taxControl.transactions.map((tt) => (
                  <tr key={tt.id}>
                    <td className="py-1.5 px-2 font-mono font-semibold">{tt.tx_code}</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind={tt.jurisdiction_scope === 'CENTRAL_DJP' ? 'info' : 'warning'} label={tt.jurisdiction_scope} /></td>
                    <td className="py-1.5 px-2 font-mono">{tt.tax_code}</td>
                    <td className="py-1.5 px-2">{tt.outlet_name || 'Consolidated HQ'}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatIDR(tt.tax_base_idr)}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{formatPct(tt.tax_rate_pct)}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold">{formatIDR(tt.tax_amount_idr)}</td>
                    <td className="py-1.5 px-2"><StatusIndicator kind={tt.status === 'PAID' ? 'success' : 'warning'} label={tt.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 11: FINANCIAL CONSOLIDATION & WORKING CAPITAL
  if (page === 'consolidation') {
    const wc = data.workingCapital;
    const c = data.consolidation;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SectionCard title="DIO (Inventory Days)" subtitle="Inventory / Daily COGS"><div className="text-xl font-mono font-bold">{wc.dioDays} days</div></SectionCard>
          <SectionCard title="DSO (Receivables Days)" subtitle="Aggregator AR / Daily Rev"><div className="text-xl font-mono font-bold">{wc.dsoDays} days</div></SectionCard>
          <SectionCard title="DPO (Payables Days)" subtitle="Supplier AP / Daily COGS"><div className="text-xl font-mono font-bold">{wc.dpoDays} days</div></SectionCard>
          <SectionCard title="Cash Conversion Cycle" subtitle="DIO + DSO − DPO"><div className="text-xl font-mono font-bold text-blue-700 dark:text-blue-400">{wc.cashConversionCycleDays} days</div></SectionCard>
        </div>

        <SectionCard title="Group Consolidation Bridge (Pre-Elimination → Intercompany Elimination → Group Total)" subtitle="Prevents double-counting of Central Kitchen transfers and HQ shared management charges">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs mb-4">
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Pre-Elimination Revenue</div><div className="text-base font-mono font-semibold">{formatIDR(c.preElimRevenue)}</div></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Intercompany Eliminations</div><div className="text-base font-mono font-semibold text-amber-600">−{formatIDR(c.intercompanyEliminated)}</div></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Consolidated Group Revenue</div><div className="text-base font-mono font-bold text-blue-700 dark:text-blue-400">{formatIDR(c.consolidatedRevenue)}</div></div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Inventory Funding Need</div><div className="text-base font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(wc.inventoryFundingRequirementIdr)}</div></div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs mb-4">
            <select value={icType} onChange={(e) => setIcType(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="CENTRAL_KITCHEN_TRANSFER">CENTRAL_KITCHEN_TRANSFER</option>
              <option value="HQ_MANAGEMENT_FEE">HQ_MANAGEMENT_FEE</option>
              <option value="SHARED_SERVICE">SHARED_SERVICE</option>
            </select>
            <select value={icFrom} onChange={(e) => setIcFrom(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="">HQ</option>
              {outlets.map((o) => <option key={o.id} value={o.id}>From {o.code}</option>)}
            </select>
            <select value={icTo} onChange={(e) => setIcTo(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {outlets.map((o) => <option key={o.id} value={o.id}>To {o.code}</option>)}
            </select>
            <input type="number" value={icAmt} onChange={(e) => setIcAmt(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            <input value={icDesc} onChange={(e) => setIcDesc(e.target.value)} placeholder="Elimination memo" className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button type="button" disabled={busy} onClick={handlePostIntercompany} className="min-h-[34px] bg-blue-700 text-white rounded font-medium">Post & Eliminate</button>
          </div>

          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">IC #</th>
                <th className="text-left py-2 px-2">Type</th>
                <th className="text-left py-2 px-2">Route</th>
                <th className="text-left py-2 px-2">Description</th>
                <th className="text-right py-2 px-2">Amount</th>
                <th className="text-left py-2 px-2">Elimination Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {c.intercompanyTransactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-1.5 px-2 font-mono font-semibold">{t.ic_number}</td>
                  <td className="py-1.5 px-2 font-mono text-[11px]">{t.ic_type}</td>
                  <td className="py-1.5 px-2">{t.from_outlet_name || 'HQ'} → {t.to_outlet_name || 'Group'}</td>
                  <td className="py-1.5 px-2">{t.description}</td>
                  <td className="py-1.5 px-2 text-right font-mono">{formatIDR(t.amount_idr)}</td>
                  <td className="py-1.5 px-2"><StatusIndicator kind={t.elimination_status === 'ELIMINATED' ? 'success' : 'warning'} label={t.elimination_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      </div>
    );
  }

  // PAGE 12: AUDIT, CLOSING & ACCEPTANCE SUITE
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title={`Period-End Closing Checklist · ${data.filter.periodYm}`}
          subtitle="Automated POS, Inventory, AP & Bank-to-GL verification before closing"
          headerRight={
            <button type="button" disabled={busy} onClick={() => handleClosingAction('EVALUATE', data.filter.periodYm)} className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded inline-flex items-center gap-1">
              <RefreshCw className="w-3 h-3" /> Re-Evaluate
            </button>
          }
        >
          <div className="space-y-2">
            {data.closings.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="font-medium">{c.step_code} · {c.step_name}</div>
                  <div className="text-[11px] text-slate-500">{c.check_detail}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <StatusIndicator kind={c.status === 'COMPLETED' ? 'success' : c.status === 'BLOCKED' ? 'danger' : 'warning'} label={c.status} />
                  {c.status !== 'COMPLETED' && (
                    <button type="button" disabled={busy} onClick={() => handleClosingAction('COMPLETE_STEP', c.period_ym, c.step_code)} className="px-2 py-1 text-[11px] bg-blue-700 text-white rounded">
                      Sign Off
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Accounting Periods & Lock Governance" subtitle="Locked periods strictly reject backdated or unauthorized journal postings">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Period</th>
                <th className="text-left py-2 px-2">Quarter</th>
                <th className="text-left py-2 px-2">Status</th>
                <th className="text-right py-2 px-2">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.accountingPeriods.map((p) => (
                <tr key={p.id}>
                  <td className="py-2 px-2 font-mono font-semibold">{p.period_ym}</td>
                  <td className="py-2 px-2">{p.quarter_label}</td>
                  <td className="py-2 px-2"><StatusIndicator kind={p.status === 'LOCKED' ? 'success' : p.status === 'CLOSED' ? 'info' : 'warning'} label={p.status} /></td>
                  <td className="py-2 px-2 text-right space-x-1">
                    {p.status === 'OPEN' && (
                      <>
                        <button type="button" disabled={busy} onClick={() => handleClosingAction('CLOSE', p.period_ym)} className="px-2 py-1 text-[11px] bg-slate-800 text-white rounded">Close</button>
                        <button type="button" disabled={busy} onClick={() => handleClosingAction('LOCK', p.period_ym)} className="px-2 py-1 text-[11px] bg-emerald-700 text-white rounded inline-flex items-center gap-1"><Lock className="w-3 h-3" /> Lock</button>
                      </>
                    )}
                    {(p.status === 'CLOSED' || p.status === 'LOCKED') && (
                      <button type="button" disabled={busy} onClick={() => handleClosingAction('REOPEN', p.period_ym)} className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded inline-flex items-center gap-1"><Unlock className="w-3 h-3" /> Reopen</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      </div>

      <SectionCard
        title="Enterprise Financial Control Acceptance Suite (12 Savepoint-Isolated Tests)"
        subtitle="Verifies double-entry, SoD, immutability, period locks, TB/BS balancing, subledger links, budgets, forecasts, bank recon, eliminations & tax"
        headerRight={
          <button type="button" disabled={busy} onClick={handleRunAcceptance} className="px-3 py-1.5 text-xs bg-blue-700 hover:bg-blue-800 text-white rounded font-medium inline-flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5" /> Run 12 Finance Acceptance Tests
          </button>
        }
      >
        {testResult && (
          <div className="space-y-2 mb-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Execution Result: {testResult.passed}/{testResult.totalTests} Passed</span>
              <StatusIndicator kind={testResult.allPassed ? 'success' : 'danger'} label={testResult.allPassed ? 'ALL PASS' : 'FAILED'} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {testResult.results.map((r) => (
                <div key={r.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold font-mono">{r.id} · {r.name}</div>
                    <div className="text-[11px] text-slate-500">{r.detail}</div>
                  </div>
                  <StatusIndicator kind={r.status === 'PASS' ? 'success' : 'danger'} label={r.status} />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="text-xs font-semibold mb-2">Recent Immutable Financial Audit Trail</div>
        <div className="overflow-x-auto max-h-[260px]">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-1.5 px-2">Timestamp</th>
                <th className="text-left py-1.5 px-2">Actor (Role)</th>
                <th className="text-left py-1.5 px-2">Action</th>
                <th className="text-left py-1.5 px-2">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.auditLogs.map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5 px-2 font-mono">{a.created_at}</td>
                  <td className="py-1.5 px-2">{a.actor_name} ({a.actor_role})</td>
                  <td className="py-1.5 px-2 font-mono font-semibold">{a.action}</td>
                  <td className="py-1.5 px-2 font-mono">{a.entity_type} · {a.entity_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

void CheckCircle2;
void ShieldCheck;
