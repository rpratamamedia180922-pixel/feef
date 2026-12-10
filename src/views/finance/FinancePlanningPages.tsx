import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { EChartBox } from '../../components/EChartBox';
import { SectionCard, StatusIndicator } from '../../components/ui';
import type { FinanceControlOverviewResponse, Outlet, ScenarioType } from '../../types/platform';
import { ArrowRightLeft, CheckCircle2, Lock, Plus, RefreshCw, ShieldCheck } from 'lucide-react';

interface PlanningPagesProps {
  page: 'budgets' | 'forecast' | 'cash' | 'bank_recon';
  data: FinanceControlOverviewResponse;
  outlets: Outlet[];
  darkMode: boolean;
  onChanged: () => Promise<void>;
  onBanner: (tone: 'success' | 'error' | 'info', msg: string) => void;
}

export function FinancePlanningPages({ page, data, outlets, darkMode, onChanged, onBanner }: PlanningPagesProps) {
  const [busy, setBusy] = useState(false);

  // Budget composer
  const [budName, setBudName] = useState('');
  const [budScope, setBudScope] = useState('MONTHLY');
  const [budPeriod, setBudPeriod] = useState(data.filter.periodYm || '2026-12');
  const [budOutletId, setBudOutletId] = useState('');
  const [budAcct, setBudAcct] = useState('6104');
  const [budCat, setBudCat] = useState('MARKETING');
  const [budAmt, setBudAmt] = useState('35000000');

  // Spending auth check
  const [authCat, setAuthCat] = useState('MARKETING');
  const [authAmt, setAuthAmt] = useState('5000000');
  const [authRes, setAuthRes] = useState<{ authorized: boolean; utilizationPct: number; remainingIdr: number } | null>(null);

  // Rolling Forecast creator
  const [fcstHorizon, setFcstHorizon] = useState<12 | 24 | 36>(12);
  const [fcstScenario, setFcstScenario] = useState<ScenarioType>('BASE');
  const [fcstName, setFcstName] = useState('');

  // Cash Transaction composer
  const [cashAcctId, setCashAcctId] = useState<number>(data.treasury.cashAccounts[0]?.id ?? 1);
  const [cashType, setCashType] = useState<'INFLOW' | 'OUTFLOW' | 'TRANSFER_OUT'>('OUTFLOW');
  const [cashTargetId, setCashTargetId] = useState<number>(data.treasury.cashAccounts[1]?.id ?? 2);
  const [cashOffset, setCashOffset] = useState('6103');
  const [cashAmt, setCashAmt] = useState('1500000');
  const [cashDesc, setCashDesc] = useState('');

  // Bank statement import
  const [stmtAcctId, setStmtAcctId] = useState<number>(data.treasury.cashAccounts[0]?.id ?? 1);
  const [stmtDir, setStmtDir] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [stmtAmt, setStmtAmt] = useState('12500000');
  const [stmtDesc, setStmtDesc] = useState('');

  const handleCreateBudget = async () => {
    const amt = Number(budAmt || 0);
    if (!budName.trim() || amt <= 0) {
      onBanner('error', 'Enter a budget title and positive amount.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/budgets', {
        method: 'POST',
        body: JSON.stringify({
          budget_name: budName,
          budget_scope: budScope,
          period_ym: budPeriod,
          outlet_id: budOutletId ? Number(budOutletId) : null,
          department: budScope === 'OUTLET' ? 'OPERATIONS' : 'CONSOLIDATED',
          lines: [{ account_code: budAcct, category: budCat, budget_amount_idr: amt }],
        }),
      });
      setBudName('');
      onBanner('success', 'Budget plan saved in DRAFT status.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Failed to create budget');
    } finally {
      setBusy(false);
    }
  };

  const handleBudgetDecision = async (id: number, action: 'SUBMIT' | 'APPROVE' | 'LOCK' | 'REVISE') => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/finance/budgets/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ action, notes: `Action ${action} via Finance Control Tower` }),
      });
      onBanner('success', `Budget #${id} transitioned (${action}).`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Budget workflow error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckAuth = async () => {
    try {
      const r = await apiFetch<{ authorized: boolean; utilizationPct: number; remainingIdr: number }>(
        `/api/v1/finance/budgets/check-authorization?periodYm=${budPeriod}&category=${authCat}&amount=${Number(authAmt || 0)}`
      );
      setAuthRes(r);
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Budget check failed');
    }
  };

  const handleSaveForecast = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/forecasts', {
        method: 'POST',
        body: JSON.stringify({
          version_name: fcstName.trim() || `${fcstHorizon}M Rolling Forecast (${fcstScenario})`,
          horizon_months: fcstHorizon,
          scenario_type: fcstScenario,
          calc_version: 'IMPROVED',
        }),
      });
      setFcstName('');
      onBanner('success', `Rolling ${fcstHorizon}M forecast snapshot generated and stored.`);
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Forecast generation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCashTx = async () => {
    const amt = Number(cashAmt || 0);
    if (!cashDesc.trim() || amt <= 0) {
      onBanner('error', 'Enter a cash transaction description and positive amount.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/cash-transactions', {
        method: 'POST',
        body: JSON.stringify({
          cash_account_id: cashAcctId,
          tx_type: cashType,
          target_cash_account_id: cashType === 'TRANSFER_OUT' ? cashTargetId : null,
          category: cashType === 'TRANSFER_OUT' ? 'TREASURY_TRANSFER' : 'OPERATING',
          amount_idr: amt,
          description: cashDesc,
          offset_account_code: cashOffset,
        }),
      });
      setCashDesc('');
      onBanner('success', 'Treasury cash movement & linked GL journal posted.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Treasury transaction rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleImportStmt = async () => {
    const amt = Number(stmtAmt || 0);
    if (!stmtDesc.trim() || amt <= 0) {
      onBanner('error', 'Enter statement narration and positive amount.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/bank-statements', {
        method: 'POST',
        body: JSON.stringify({
          cash_account_id: stmtAcctId,
          statement_date: new Date().toISOString().slice(0, 10),
          description: stmtDesc,
          amount_idr: amt,
          direction: stmtDir,
        }),
      });
      setStmtDesc('');
      onBanner('success', 'Bank statement line imported as UNMATCHED.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Statement import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoRecon = async (postFees: boolean) => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/finance/bank-reconciliations/auto-match', {
        method: 'POST',
        body: JSON.stringify({
          cash_account_id: stmtAcctId,
          period_ym: data.filter.periodYm,
          post_unmatched_bank_fees: postFees,
        }),
      });
      onBanner('success', 'Bank statement auto-matching and GL reconciliation completed.');
      await onChanged();
    } catch (err) {
      onBanner('error', err instanceof Error ? err.message : 'Auto-reconciliation failed');
    } finally {
      setBusy(false);
    }
  };

  const budgetChartOption = useMemo<EChartsOption>(() => {
    const primary = data.budgets[0];
    const lines = primary?.lines ?? [];
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Budget (IDR M)', 'Actual (IDR M)'], textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 } },
      grid: { left: 50, right: 20, top: 36, bottom: 32 },
      xAxis: { type: 'category' as const, data: lines.map((l) => `${l.account_code} ${l.category}`), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `${v}M` } },
      series: [
        {
          name: 'Budget (IDR M)',
          type: 'bar' as const,
          data: lines.map((l) => Number(((l.revised_amount_idr || l.budget_amount_idr) / 1e6).toFixed(2))),
          itemStyle: { color: '#2563eb' },
        },
        {
          name: 'Actual (IDR M)',
          type: 'bar' as const,
          data: lines.map((l) => Number((l.actual_idr / 1e6).toFixed(2))),
          itemStyle: { color: '#10b981' },
        },
      ],
    };
  }, [data.budgets, darkMode]);

  const forecastChartOption = useMemo<EChartsOption>(() => {
    const slice = data.rollingForecast.monthlySeries.slice(0, fcstHorizon);
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { data: ['Revenue (M)', 'EBITDA (M)', 'Closing Cash (M)'], textStyle: { color: darkMode ? '#cbd5e1' : '#334155', fontSize: 11 } },
      grid: { left: 55, right: 20, top: 36, bottom: 30 },
      xAxis: { type: 'category' as const, data: slice.map((m) => m.periodLabel), axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value' as const, axisLabel: { formatter: (v: number) => `${v}M` } },
      series: [
        { name: 'Revenue (M)', type: 'bar' as const, data: slice.map((m) => Math.round(m.netRevenue / 1e6)), itemStyle: { color: '#2563eb' } },
        { name: 'EBITDA (M)', type: 'line' as const, smooth: true, data: slice.map((m) => Math.round(m.ebitda / 1e6)), itemStyle: { color: '#10b981' } },
        { name: 'Closing Cash (M)', type: 'line' as const, smooth: true, data: slice.map((m) => Math.round(m.closingCash / 1e6)), itemStyle: { color: '#d97706' } },
      ],
    };
  }, [data.rollingForecast.monthlySeries, fcstHorizon, darkMode]);

  // PAGE 5: BUDGET CONTROL
  if (page === 'budgets') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SectionCard title="Budget vs Actual Variance Visualization" subtitle="Variance = Actual − Budget (GL actuals vs approved budget lines)" className="lg:col-span-2">
            <EChartBox option={budgetChartOption} height={260} darkMode={darkMode} isEmpty={data.budgets.length === 0} />
          </SectionCard>

          <SectionCard title="Spending Authorization Gate" subtitle="Pre-spend check against approved & locked period budgets">
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Expense Category</label>
                <select value={authCat} onChange={(e) => setAuthCat(e.target.value)} className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  <option value="COGS">COGS</option>
                  <option value="LABOR">LABOR</option>
                  <option value="OCCUPANCY">OCCUPANCY</option>
                  <option value="UTILITIES">UTILITIES</option>
                  <option value="MARKETING">MARKETING</option>
                  <option value="CAPEX">CAPEX</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Proposed Spend (IDR)</label>
                <input type="number" value={authAmt} onChange={(e) => setAuthAmt(e.target.value)} className="w-full min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <button type="button" onClick={handleCheckAuth} className="w-full min-h-[34px] bg-slate-900 dark:bg-blue-700 text-white rounded font-medium inline-flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Validate Spending Cap
              </button>
              {authRes && (
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-1">
                  <div className="flex justify-between">
                    <span>Authorization</span>
                    <StatusIndicator kind={authRes.authorized ? 'success' : 'danger'} label={authRes.authorized ? 'AUTHORIZED' : 'OVER BUDGET'} />
                  </div>
                  <div className="flex justify-between font-mono"><span>Projected Utilization</span><span>{formatPct(authRes.utilizationPct)}</span></div>
                  <div className="flex justify-between font-mono"><span>Remaining Headroom</span><span>{formatIDR(authRes.remainingIdr)}</span></div>
                </div>
              )}
            </div>
          </SectionCard>
        </div>

        <SectionCard title="Create Budget Plan" subtitle="Supports Annual, Monthly, Outlet, Department, Labor, Marketing & CapEx scopes">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
            <input value={budName} onChange={(e) => setBudName(e.target.value)} placeholder="Budget Name" className="sm:col-span-2 min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <select value={budScope} onChange={(e) => setBudScope(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="MONTHLY">MONTHLY</option>
              <option value="ANNUAL">ANNUAL</option>
              <option value="OUTLET">OUTLET</option>
              <option value="DEPARTMENT">DEPARTMENT</option>
              <option value="LABOR">LABOR</option>
              <option value="MARKETING">MARKETING</option>
              <option value="CAPEX">CAPEX</option>
            </select>
            <select value={budOutletId} onChange={(e) => setBudOutletId(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="">All Outlets</option>
              {outlets.map((o) => <option key={o.id} value={o.id}>{o.code}</option>)}
            </select>
            <select value={budAcct} onChange={(e) => { setBudAcct(e.target.value); setBudCat(e.target.value === '6101' ? 'LABOR' : e.target.value === '1501' ? 'CAPEX' : 'MARKETING'); }} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono">
              <option value="6104">6104 · Marketing</option>
              <option value="6101">6101 · Labor</option>
              <option value="5101">5101 · COGS</option>
              <option value="1501">1501 · CapEx</option>
            </select>
            <div className="flex gap-1.5">
              <input type="number" value={budAmt} onChange={(e) => setBudAmt(e.target.value)} className="w-full min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              <button type="button" disabled={busy} onClick={handleCreateBudget} className="px-3 min-h-[34px] bg-blue-700 text-white rounded font-medium inline-flex items-center gap-1 shrink-0">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Budget Portfolio & Approval Workflow (DRAFT → SUBMITTED → APPROVED → LOCKED)" subtitle="Maker-Checker Segregation of Duties enforced on budget approval">
          <div className="space-y-4">
            {data.budgets.map((b) => (
              <div key={b.id} className="border border-slate-200 dark:border-slate-800 rounded-md p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div>
                    <div className="text-xs font-semibold">{b.budget_code} · {b.budget_name}</div>
                    <div className="text-[11px] text-slate-500">
                      Scope: {b.budget_scope} · Period: {b.period_ym} · Rev #{b.revision_no} · Created by {b.created_by}
                      {b.approved_by ? ` · Approved by ${b.approved_by}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusIndicator kind={b.status === 'LOCKED' || b.status === 'APPROVED' ? 'success' : b.status === 'SUBMITTED' ? 'info' : 'warning'} label={b.status} />
                    {b.status === 'DRAFT' && <button type="button" disabled={busy} onClick={() => handleBudgetDecision(b.id, 'SUBMIT')} className="px-2 py-1 text-[11px] bg-blue-700 text-white rounded">Submit</button>}
                    {b.status === 'SUBMITTED' && <button type="button" disabled={busy} onClick={() => handleBudgetDecision(b.id, 'APPROVE')} className="px-2 py-1 text-[11px] bg-emerald-700 text-white rounded">Approve</button>}
                    {b.status === 'APPROVED' && <button type="button" disabled={busy} onClick={() => handleBudgetDecision(b.id, 'LOCK')} className="px-2 py-1 text-[11px] bg-slate-900 text-white rounded inline-flex items-center gap-1"><Lock className="w-3 h-3" /> Lock</button>}
                    {b.status === 'LOCKED' && <button type="button" disabled={busy} onClick={() => handleBudgetDecision(b.id, 'REVISE')} className="px-2 py-1 text-[11px] border border-slate-300 dark:border-slate-700 rounded">Revise</button>}
                  </div>
                </div>
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="text-left py-1">Account / Category</th>
                      <th className="text-right py-1">Budget</th>
                      <th className="text-right py-1">Actual GL</th>
                      <th className="text-right py-1">Variance</th>
                      <th className="text-right py-1">Variance %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {b.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-1.5 font-mono">{l.account_code} · {l.category}</td>
                        <td className="py-1.5 text-right font-mono">{formatIDR(l.revised_amount_idr || l.budget_amount_idr)}</td>
                        <td className="py-1.5 text-right font-mono">{formatIDR(l.actual_idr)}</td>
                        <td className={`py-1.5 text-right font-mono ${l.variance_idr > 0 && l.category !== 'REVENUE' ? 'text-rose-600' : 'text-emerald-600'}`}>{formatIDR(l.variance_idr)}</td>
                        <td className="py-1.5 text-right font-mono">{formatPct(l.variance_pct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  }

  // PAGE 6: ROLLING FORECAST (12M / 24M / 36M)
  if (page === 'forecast') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.rollingForecast.horizonSummary.map((h) => (
            <SectionCard
              key={h.horizonMonths}
              title={`${h.horizonMonths}-Month Forecast Horizon`}
              subtitle={`Scenario: ${data.provenanceBreakdown.activeScenario} (${data.provenanceBreakdown.calcVersion})`}
            >
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Projected Net Revenue</span><span className="font-mono font-semibold">{formatIDR(h.revenue)}</span></div>
                <div className="flex justify-between"><span>Projected COGS & Labor</span><span className="font-mono">{formatIDR(h.cogs + h.labor)}</span></div>
                <div className="flex justify-between"><span>Projected EBITDA</span><span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">{formatIDR(h.ebitda)}</span></div>
                <div className="flex justify-between"><span>Total CapEx</span><span className="font-mono">{formatIDR(h.capex)}</span></div>
                <div className="flex justify-between"><span>Ending Cash Runway</span><span className="font-mono font-semibold text-blue-700 dark:text-blue-400">{formatIDR(h.endingCash)}</span></div>
              </div>
            </SectionCard>
          ))}
        </div>

        <SectionCard
          title="Dynamic Rolling Forecast Trajectory (Model Engine + Historical Baseline)"
          subtitle="Switch horizon to preview 12M, 24M, or 36M Revenue, EBITDA & Cash trajectories or snapshot a Forecast Version"
          headerRight={
            <div className="flex flex-wrap items-center gap-1.5">
              {([12, 24, 36] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setFcstHorizon(h)}
                  className={`px-2.5 py-1 rounded text-xs font-medium ${fcstHorizon === h ? 'bg-blue-700 text-white' : 'border border-slate-200 dark:border-slate-700'}`}
                >
                  {h}M
                </button>
              ))}
            </div>
          }
        >
          <EChartBox option={forecastChartOption} height={300} darkMode={darkMode} isEmpty={data.rollingForecast.monthlySeries.length === 0} />

          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input value={fcstName} onChange={(e) => setFcstName(e.target.value)} placeholder="Version Name (e.g. Q1 Reforcast)" className="sm:col-span-2 min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <select value={fcstScenario} onChange={(e) => setFcstScenario(e.target.value as ScenarioType)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="BASE">BASE</option>
              <option value="UPSIDE">UPSIDE</option>
              <option value="DOWNSIDE">DOWNSIDE</option>
              <option value="STRESS">STRESS</option>
            </select>
            <button type="button" disabled={busy} onClick={handleSaveForecast} className="min-h-[34px] bg-blue-700 text-white rounded font-medium">
              Snapshot {fcstHorizon}M Forecast Version
            </button>
          </div>
        </SectionCard>

        <SectionCard title="Saved Forecast Versions vs Historical Audited Actuals" subtitle="Explicitly distinguishes Forecast snapshots from Audited Historical Actuals">
          <table className="w-full text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="text-left py-2 px-2">Version Code</th>
                <th className="text-left py-2 px-2">Name</th>
                <th className="text-left py-2 px-2">Horizon</th>
                <th className="text-left py-2 px-2">Scenario</th>
                <th className="text-left py-2 px-2">Baseline Source</th>
                <th className="text-left py-2 px-2">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.rollingForecast.versions.map((v) => (
                <tr key={v.id}>
                  <td className="py-2 px-2 font-mono font-semibold text-blue-700 dark:text-blue-400">{v.version_code}</td>
                  <td className="py-2 px-2">{v.version_name}</td>
                  <td className="py-2 px-2 font-mono">{v.horizon_months}M</td>
                  <td className="py-2 px-2 font-mono">{v.scenario_type}</td>
                  <td className="py-2 px-2 text-[11px] text-slate-500">{v.baseline_source}</td>
                  <td className="py-2 px-2">{v.created_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      </div>
    );
  }

  // PAGE 7: CASH & TREASURY MANAGEMENT
  if (page === 'cash') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.treasury.cashAccounts.map((ca) => (
            <SectionCard key={ca.id} title={ca.account_name} subtitle={`${ca.bank_name} · ${ca.account_number} (GL ${ca.gl_account_code})`}>
              <div className="text-lg font-mono font-bold text-slate-900 dark:text-white">{formatIDR(ca.current_balance_idr)}</div>
              <div className="text-[11px] text-slate-500 mt-1">Type: {ca.account_type}</div>
            </SectionCard>
          ))}
        </div>

        <SectionCard title="Record Treasury Cash Inflow / Outflow / Inter-Account Transfer" subtitle="Every cash transaction atomically posts a balanced GL journal entry">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
            <select value={cashAcctId} onChange={(e) => setCashAcctId(Number(e.target.value))} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.treasury.cashAccounts.map((ca) => <option key={ca.id} value={ca.id}>{ca.account_code}</option>)}
            </select>
            <select value={cashType} onChange={(e) => setCashType(e.target.value as typeof cashType)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="OUTFLOW">OUTFLOW</option>
              <option value="INFLOW">INFLOW</option>
              <option value="TRANSFER_OUT">TRANSFER</option>
            </select>
            {cashType === 'TRANSFER_OUT' ? (
              <select value={cashTargetId} onChange={(e) => setCashTargetId(Number(e.target.value))} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                {data.treasury.cashAccounts.filter((c) => c.id !== cashAcctId).map((ca) => <option key={ca.id} value={ca.id}>To {ca.account_code}</option>)}
              </select>
            ) : (
              <select value={cashOffset} onChange={(e) => setCashOffset(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono">
                <option value="6103">6103 · Utilities/Maint</option>
                <option value="6104">6104 · Marketing/HQ</option>
                <option value="4101">4101 · F&B Sales</option>
                <option value="1102">1102 · Aggregator Settlement</option>
              </select>
            )}
            <input type="number" value={cashAmt} onChange={(e) => setCashAmt(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            <input value={cashDesc} onChange={(e) => setCashDesc(e.target.value)} placeholder="Cash memo / counterparty" className="min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button type="button" disabled={busy} onClick={handleCashTx} className="min-h-[34px] bg-blue-700 text-white rounded font-medium inline-flex items-center justify-center gap-1">
              <ArrowRightLeft className="w-3.5 h-3.5" /> Execute
            </button>
          </div>
        </SectionCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Treasury Cash Ledger" subtitle="Real-time inflows, outflows & transfers across bank & drawer accounts">
            <div className="overflow-x-auto max-h-[300px]">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="text-left py-2 px-2">Ref</th>
                    <th className="text-left py-2 px-2">Account</th>
                    <th className="text-left py-2 px-2">Type</th>
                    <th className="text-right py-2 px-2">Amount</th>
                    <th className="text-left py-2 px-2">Recon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.treasury.cashTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-1.5 px-2 font-mono">{tx.tx_ref}</td>
                      <td className="py-1.5 px-2">{tx.account_code}</td>
                      <td className="py-1.5 px-2 font-mono text-[11px]">{tx.tx_type}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{formatIDR(tx.amount_idr)}</td>
                      <td className="py-1.5 px-2"><StatusIndicator kind={tx.reconciled ? 'success' : 'warning'} label={tx.reconciled ? 'MATCHED' : 'OPEN'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard title="Daily Outlet POS Cash Closing Monitor" subtitle="Synced with POS shifts & cash drawer variance tolerances">
            <div className="overflow-x-auto max-h-[300px]">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="text-left py-2 px-2">Session</th>
                    <th className="text-left py-2 px-2">Outlet</th>
                    <th className="text-right py-2 px-2">Expected Cash</th>
                    <th className="text-right py-2 px-2">Variance</th>
                    <th className="text-left py-2 px-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.treasury.posCashClosings.map((ps) => (
                    <tr key={ps.session_code}>
                      <td className="py-1.5 px-2 font-mono">{ps.session_code}</td>
                      <td className="py-1.5 px-2">{ps.outlet_name}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{formatIDR(ps.expected_cash_idr)}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{ps.cash_variance_idr != null ? formatIDR(ps.cash_variance_idr) : 'OPEN'}</td>
                      <td className="py-1.5 px-2"><StatusIndicator kind={ps.status === 'RECONCILED' ? 'success' : 'info'} label={ps.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  // PAGE 8: BANK RECONCILIATION
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Import Bank Statement Mutation" subtitle="Append bank statement debit/credit lines for period matching" className="lg:col-span-2">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
            <select value={stmtAcctId} onChange={(e) => setStmtAcctId(Number(e.target.value))} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              {data.treasury.cashAccounts.map((ca) => <option key={ca.id} value={ca.id}>{ca.account_code}</option>)}
            </select>
            <select value={stmtDir} onChange={(e) => setStmtDir(e.target.value as 'CREDIT' | 'DEBIT')} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
              <option value="CREDIT">CREDIT (Inflow)</option>
              <option value="DEBIT">DEBIT (Outflow)</option>
            </select>
            <input type="number" value={stmtAmt} onChange={(e) => setStmtAmt(e.target.value)} className="min-h-[34px] px-2 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
            <input value={stmtDesc} onChange={(e) => setStmtDesc(e.target.value)} placeholder="Bank narration" className="min-h-[34px] px-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
            <button type="button" disabled={busy} onClick={handleImportStmt} className="min-h-[34px] bg-slate-900 dark:bg-blue-700 text-white rounded font-medium">
              Import Line
            </button>
          </div>
        </SectionCard>

        <SectionCard title="Auto-Match & GL Reconciliation" subtitle="Reconcile statement lines against Treasury & GL book balances">
          <div className="space-y-2 text-xs">
            <button type="button" disabled={busy} onClick={() => handleAutoRecon(false)} className="w-full min-h-[34px] bg-blue-700 text-white rounded font-medium inline-flex items-center justify-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" /> Auto-Match Statements
            </button>
            <button type="button" disabled={busy} onClick={() => handleAutoRecon(true)} className="w-full min-h-[34px] bg-emerald-700 text-white rounded font-medium inline-flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Auto-Match + Post Bank Fees (GL 6104)
            </button>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Bank Reconciliation Summary" subtitle="Statement ending balance vs GL Book ending balance">
        <table className="w-full text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="text-left py-2 px-2">Recon #</th>
              <th className="text-left py-2 px-2">Account</th>
              <th className="text-left py-2 px-2">Period</th>
              <th className="text-right py-2 px-2">Statement Bal</th>
              <th className="text-right py-2 px-2">Book Bal</th>
              <th className="text-right py-2 px-2">Diff</th>
              <th className="text-left py-2 px-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.treasury.bankReconciliations.map((r) => (
              <tr key={r.id}>
                <td className="py-2 px-2 font-mono font-semibold">{r.recon_number}</td>
                <td className="py-2 px-2">{r.account_name}</td>
                <td className="py-2 px-2 font-mono">{r.period_ym}</td>
                <td className="py-2 px-2 text-right font-mono">{formatIDR(r.statement_ending_balance_idr)}</td>
                <td className="py-2 px-2 text-right font-mono">{formatIDR(r.book_ending_balance_idr)}</td>
                <td className="py-2 px-2 text-right font-mono">{formatIDR(r.unreconciled_diff_idr)}</td>
                <td className="py-2 px-2"><StatusIndicator kind={r.status === 'RECONCILED' ? 'success' : 'warning'} label={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>

      <SectionCard title="Bank Statement Lines" subtitle="Granular statement lines showing matched Treasury & GL links">
        <table className="w-full text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="text-left py-2 px-2">Statement Ref</th>
              <th className="text-left py-2 px-2">Date</th>
              <th className="text-left py-2 px-2">Description</th>
              <th className="text-left py-2 px-2">Direction</th>
              <th className="text-right py-2 px-2">Amount</th>
              <th className="text-left py-2 px-2">Match Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.treasury.bankStatements.map((s) => (
              <tr key={s.id}>
                <td className="py-1.5 px-2 font-mono">{s.statement_ref}</td>
                <td className="py-1.5 px-2 font-mono">{s.statement_date}</td>
                <td className="py-1.5 px-2">{s.description}</td>
                <td className="py-1.5 px-2 font-mono text-[11px]">{s.direction}</td>
                <td className="py-1.5 px-2 text-right font-mono">{formatIDR(s.amount_idr)}</td>
                <td className="py-1.5 px-2"><StatusIndicator kind={s.match_status === 'MATCHED' ? 'success' : 'warning'} label={s.match_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
    </div>
  );
}
