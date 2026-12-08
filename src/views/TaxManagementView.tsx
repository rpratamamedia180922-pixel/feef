import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard, StatusIndicator } from '../components/ui';
import { EChartBox } from '../components/EChartBox';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { formatIDR, formatPct } from '../lib/formatters';
import { Calculator, CalendarCheck, Landmark, Plus, Save, Scale, ShieldAlert } from 'lucide-react';

interface TaxRuleRow {
  id: number;
  tax_code: string;
  tax_name: string;
  jurisdiction: string;
  taxpayer_type: string;
  tax_object: string;
  rate_pct: number;
  effective_date: string;
  eligibility_condition: string;
  applicability_status: 'VERIFIED_APPLICABLE' | 'PENDING_VERIFICATION' | 'REVIEW_REQUIRED' | 'EXEMPT';
  regulatory_source: string;
  rule_version: string;
}

interface TaxRecordRow {
  id: number;
  period_ym: string;
  tax_code: string;
  tax_name: string;
  rate_pct: number;
  tax_base_idr: number;
  calculated_tax_idr: number;
  paid_amount_idr: number;
  verification_status: string;
  payment_status: string;
}

interface TaxpayerProfile {
  npwp: string;
  legal_name: string;
  pkp_status: string;
  active_tax_regime: string;
  turnover_threshold_idr: number;
  fiscal_year_start_month: number;
}

interface TaxCalendarRow {
  id: number;
  period_ym: string;
  tax_code: string;
  due_day: number;
  filing_status: 'OPEN' | 'FILED' | 'EXTENDED';
  payment_status: 'UNPAID' | 'PAID';
  notes: string;
}

interface FiscalReconciliationRow {
  id: number;
  fiscal_year: number;
  commercial_ebt_idr: number;
  positive_corrections_idr: number;
  negative_corrections_idr: number;
  taxable_income_idr: number;
  tax_regime: string;
  effective_rate_pct: number;
  calculated_cit_idr: number;
  tax_credits_idr: number;
  net_tax_payable_idr: number;
  notes: string;
}

export function TaxManagementView({ onChanged, darkMode = false }: { onChanged: () => void; darkMode?: boolean }) {
  const [rules, setRules] = useState<TaxRuleRow[]>([]);
  const [records, setRecords] = useState<TaxRecordRow[]>([]);
  const [calendar, setCalendar] = useState<TaxCalendarRow[]>([]);
  const [reconciliations, setReconciliations] = useState<FiscalReconciliationRow[]>([]);
  const [profile, setProfile] = useState<TaxpayerProfile>({
    npwp: '01.234.567.8-019.000',
    legal_name: 'PT Nusa Kuliner Cepat',
    pkp_status: 'NON_PKP_PBJT_OBJECT',
    active_tax_regime: 'AUTO_UMKM_TO_PASAL_31E',
    turnover_threshold_idr: 4800000000,
    fiscal_year_start_month: 1,
  });

  const [ruleRateDrafts, setRuleRateDrafts] = useState<Record<number, string>>({});
  const [newRule, setNewRule] = useState({
    tax_code: '',
    tax_name: '',
    jurisdiction: 'National (DJP)',
    tax_object: 'Service Fee / Rent',
    rate_pct: 2.0,
    eligibility_condition: '',
  });

  const [whForm, setWhForm] = useState({
    period_ym: new Date().toISOString().slice(0, 7),
    tax_code: 'PPH_23',
    tax_base_idr: 25000000,
  });

  const [payrollPeriod, setPayrollPeriod] = useState(new Date().toISOString().slice(0, 7));

  // Fiscal Reconciliation form
  const [fyYear, setFyYear] = useState('2026');
  const [commEbt, setCommEbt] = useState('1450000000');
  const [posCorr, setPosCorr] = useState('85000000');
  const [negCorr, setNegCorr] = useState('15000000');
  const [taxRegime, setTaxRegime] = useState('PASAL_31E_11PCT');
  const [effRate, setEffRate] = useState('11');
  const [taxCredits, setTaxCredits] = useState('42000000');
  const [notes, setNotes] = useState('Annual fiscal correction for entertainment & non-deductible allowances.');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    const [overview, recRows] = await Promise.all([
      apiFetch<{
        rules: TaxRuleRow[];
        records: TaxRecordRow[];
        profile?: TaxpayerProfile;
        calendar?: TaxCalendarRow[];
      }>('/api/v1/tax/overview'),
      apiFetch<FiscalReconciliationRow[]>('/api/v1/tax/reconciliation'),
    ]);
    setRules(overview.rules);
    setRecords(overview.records);
    if (overview.profile) setProfile(overview.profile);
    setCalendar(overview.calendar ?? []);
    setReconciliations(recRows);
    const rd: Record<number, string> = {};
    for (const r of overview.rules) rd[r.id] = String(r.rate_pct);
    setRuleRateDrafts(rd);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/tax/profile', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });
      setNotice('Taxpayer Entity Profile & Regime threshold saved.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save taxpayer profile');
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/tax/rules', {
        method: 'POST',
        body: JSON.stringify(newRule),
      });
      setNotice(`Added tax master rule ${newRule.tax_code}.`);
      setNewRule({ tax_code: '', tax_name: '', jurisdiction: 'National (DJP)', tax_object: 'Service Fee / Rent', rate_pct: 2.0, eligibility_condition: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add tax rule');
    }
  };

  const handleRuleUpdate = async (id: number, patch: Partial<TaxRuleRow>) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/tax/rules/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setNotice('Tax rule configuration updated.');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleWithholding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/tax/withholding', {
        method: 'POST',
        body: JSON.stringify(whForm),
      });
      setNotice(`Calculated and accrued ${whForm.tax_code} tax payable for ${whForm.period_ym}.`);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withholding calculation failed');
    }
  };

  const handleCalendarUpdate = async (id: number, patch: Partial<TaxCalendarRow>) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/tax/calendar/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setNotice('Tax calendar obligation status updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calendar update failed');
    }
  };

  const handlePayTax = async (id: number) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/v1/tax/records/${id}/pay`, { method: 'POST' });
      setNotice('Tax settlement recorded and posted to General Journal (DR Tax Payable / CR Bank).');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tax payment blocked');
    }
  };

  const handleGeneratePph21 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/tax/calculate-payroll', {
        method: 'POST',
        body: JSON.stringify({ period_ym: payrollPeriod }),
      });
      setNotice(`PPh 21 withholding accrual generated for period ${payrollPeriod}.`);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate PPh 21');
    }
  };

  const handleSaveReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/v1/tax/reconciliation', {
        method: 'POST',
        body: JSON.stringify({
          fiscal_year: Number(fyYear),
          commercial_ebt_idr: Number(commEbt),
          positive_corrections_idr: Number(posCorr),
          negative_corrections_idr: Number(negCorr),
          tax_regime: taxRegime,
          effective_rate_pct: Number(effRate),
          tax_credits_idr: Number(taxCredits),
          notes,
        }),
      });
      setNotice(`Corporate Tax Fiscal Reconciliation saved for FY ${fyYear}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fiscal reconciliation');
    }
  };

  const verifiedRules = rules.filter((r) => r.applicability_status === 'VERIFIED_APPLICABLE').length;
  const totalTaxAccrued = records.reduce((s, r) => s + r.calculated_tax_idr, 0);
  const totalTaxPaid = records.reduce((s, r) => s + r.paid_amount_idr, 0);
  const latestRec = reconciliations[0];
  const selectedWhRule = rules.find((r) => r.tax_code === whForm.tax_code);
  const whPreviewAmt = selectedWhRule ? Math.round(whForm.tax_base_idr * (selectedWhRule.rate_pct / 100)) : 0;

  const taxCodeAgg = new Map<string, { accrued: number; paid: number }>();
  for (const r of records) {
    const prev = taxCodeAgg.get(r.tax_code) ?? { accrued: 0, paid: 0 };
    taxCodeAgg.set(r.tax_code, { accrued: prev.accrued + r.calculated_tax_idr, paid: prev.paid + r.paid_amount_idr });
  }
  const taxCodeEntries = Array.from(taxCodeAgg.entries());

  const taxPayableChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 64, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: taxCodeEntries.map(([c]) => c), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` } },
    series: [
      { name: 'Accrued Tax', type: 'bar' as const, itemStyle: { color: '#d97706' }, data: taxCodeEntries.map(([, v]) => Math.round(v.accrued)) },
      { name: 'Paid / Settled', type: 'bar' as const, itemStyle: { color: '#059669' }, data: taxCodeEntries.map(([, v]) => Math.round(v.paid)) },
    ],
  };

  const fiscalBridgeChart = {
    tooltip: { trigger: 'axis' as const, axisPointer: { type: 'shadow' as const } },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 68, right: 16, top: 34, bottom: 26 },
    xAxis: { type: 'category' as const, data: reconciliations.map((f) => `FY ${f.fiscal_year}`), axisLabel: { fontSize: 10 } },
    yAxis: { type: 'value' as const, axisLabel: { fontSize: 10, formatter: (v: number) => `${Math.round(v / 1_000_000)}M` } },
    series: [
      { name: 'Commercial EBT', type: 'bar' as const, itemStyle: { color: '#64748b' }, data: reconciliations.map((f) => Math.round(f.commercial_ebt_idr)) },
      { name: 'Taxable Income (PKP)', type: 'bar' as const, itemStyle: { color: '#1d4ed8' }, data: reconciliations.map((f) => Math.round(f.taxable_income_idr)) },
      { name: 'Net CIT Payable', type: 'bar' as const, itemStyle: { color: '#059669' }, data: reconciliations.map((f) => Math.round(f.net_tax_payable_idr)) },
    ],
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 10 · Worksheets 70_Tax_Master – 80_Tax_Reconciliation"
        title="Tax Profile, Withholding Calculators, Tax Calendar & Compliance"
        subtitle="Configurable Taxpayer Entity, PBJT / PPN / PPh 21 / PPh 23 / PPh 4(2) / PPh Badan & Fiscal Reconciliation"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <WorkflowDiagram
        title="Indonesian QSR Tax Governance & Settlement Workflow (70_Tax_Master → 80_Tax_Reconciliation)"
        subtitle="Tax payments are strictly gated by regulatory verification flags before posting DR Tax Payable / CR Bank journals."
        steps={[
          { id: 'tax-1', stepNumber: '01 · REGISTRY GATE', title: 'Eligibility Verification', subtitle: 'PBJT 10%, PPN 11% turnover threshold, PPh 21 & Pasal 31E flags.', metric: `${verifiedRules}/${rules.length} Verified`, metricNote: 'Active compliance rules', tone: verifiedRules === rules.length && rules.length > 0 ? 'success' : 'warning', icon: <ShieldAlert className="w-4 h-4" /> },
          { id: 'tax-2', stepNumber: '02 · ACCRUAL', title: 'Withholding & Monthly Tax', subtitle: 'Calculates PPh 21, PPh 23, PPh 4(2), PBJT & PPh Final.', metric: formatIDR(totalTaxAccrued, true), metricNote: `${records.length} payable periods`, tone: 'primary', icon: <Calculator className="w-4 h-4" /> },
          { id: 'tax-3', stepNumber: '03 · SETTLEMENT', title: 'Payment & GL Journal', subtitle: 'Approved settlements post DR Tax Payable / CR Cash & Bank.', metric: formatIDR(totalTaxPaid, true), metricNote: `Outstanding: ${formatIDR(Math.max(0, totalTaxAccrued - totalTaxPaid), true)}`, tone: totalTaxAccrued > totalTaxPaid ? 'warning' : 'success', icon: <Landmark className="w-4 h-4" /> },
          { id: 'tax-4', stepNumber: '04 · CIT BRIDGE', title: 'Annual Fiscal Reconciliation', subtitle: 'Commercial EBT +/- fiscal corrections -> Taxable PKP & CIT.', metric: latestRec ? formatIDR(latestRec.net_tax_payable_idr, true) : 'No FY Filed', metricNote: latestRec ? `FY ${latestRec.fiscal_year} (${latestRec.tax_regime})` : 'Awaiting reconciliation', tone: 'neutral', icon: <Scale className="w-4 h-4" /> },
        ]}
      />

      {/* Taxpayer Profile & Withholding Tax Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Taxpayer Profile Configuration (70_Taxpayer_Profile)">
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label htmlFor="tp-npwp" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">NPWP</label>
              <input id="tp-npwp" value={profile.npwp} onChange={(e) => setProfile({ ...profile, npwp: e.target.value })} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div>
              <label htmlFor="tp-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Legal Entity Name</label>
              <input id="tp-name" value={profile.legal_name} onChange={(e) => setProfile({ ...profile, legal_name: e.target.value })} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="tp-pkp" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">PKP Status</label>
              <select id="tp-pkp" value={profile.pkp_status} onChange={(e) => setProfile({ ...profile, pkp_status: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="NON_PKP_PBJT_OBJECT">NON_PKP_PBJT_OBJECT</option>
                <option value="PKP_REGISTERED">PKP_REGISTERED</option>
              </select>
            </div>
            <div>
              <label htmlFor="tp-regime" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">CIT / UMKM Regime</label>
              <select id="tp-regime" value={profile.active_tax_regime} onChange={(e) => setProfile({ ...profile, active_tax_regime: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="AUTO_UMKM_TO_PASAL_31E">AUTO_UMKM_TO_PASAL_31E</option>
                <option value="STANDARD_CIT_22PCT">STANDARD_CIT_22PCT</option>
                <option value="UMKM_FINAL_0_5PCT">UMKM_FINAL_0_5PCT</option>
              </select>
            </div>
            <div>
              <label htmlFor="tp-cap" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">UMKM Turnover Cap (IDR)</label>
              <input id="tp-cap" type="number" value={profile.turnover_threshold_idr} onChange={(e) => setProfile({ ...profile, turnover_threshold_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 font-mono" />
            </div>
            <div className="flex items-end">
              <button type="submit" className="w-full min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
                <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Taxpayer Profile
              </button>
            </div>
          </form>
        </SectionCard>

        <SectionCard title="Withholding & Transaction Tax Calculator (PPh 23 · PPh 4(2) · PBJT)" subtitle="Calculates tax payable using live configured rate from Tax Master and queues it in Tax Payables.">
          <form onSubmit={handleWithholding} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="wh-period" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Period</label>
                <input id="wh-period" type="month" value={whForm.period_ym} onChange={(e) => setWhForm({ ...whForm, period_ym: e.target.value })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="wh-code" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tax Type</label>
                <select id="wh-code" value={whForm.tax_code} onChange={(e) => setWhForm({ ...whForm, tax_code: e.target.value })} className="w-full min-h-[34px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                  {rules.map((r) => (
                    <option key={r.id} value={r.tax_code}>
                      {r.tax_code} ({r.rate_pct}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wh-base" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">DPP / Tax Base (IDR)</label>
                <input id="wh-base" type="number" min={1000} value={whForm.tax_base_idr} onChange={(e) => setWhForm({ ...whForm, tax_base_idr: Number(e.target.value) })} className="w-full min-h-[34px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
              </div>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Preview Calculated Tax ({selectedWhRule?.rate_pct ?? 0}%)</div>
                <div className="text-sm font-mono font-semibold text-blue-700 dark:text-blue-400">{formatIDR(whPreviewAmt)}</div>
              </div>
              <button type="submit" disabled={rules.length === 0} className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded font-medium whitespace-nowrap">
                <Calculator className="w-3.5 h-3.5" aria-hidden="true" /> Post Tax Accrual
              </button>
            </div>
          </form>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Tax Payables Accrued vs Settled by Tax Code">
          <EChartBox option={taxPayableChart} height={230} darkMode={darkMode} ariaLabel="Grouped bar chart comparing accrued tax vs paid tax by tax code" isEmpty={taxCodeEntries.length === 0} />
        </SectionCard>
        <SectionCard title="Commercial EBT vs Taxable Income (PKP) & Net CIT Payable">
          <EChartBox option={fiscalBridgeChart} height={230} darkMode={darkMode} ariaLabel="Grouped bar chart comparing commercial EBT, taxable income PKP, and net CIT payable" isEmpty={reconciliations.length === 0} />
        </SectionCard>
      </div>

      <SectionCard title="Tax Master & Regulatory Eligibility Registry (70_Tax_Master · Editable Rates & Flags)">
        <form onSubmit={handleAddRule} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <label htmlFor="nr-code" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tax Code</label>
            <input id="nr-code" required value={newRule.tax_code} onChange={(e) => setNewRule({ ...newRule, tax_code: e.target.value })} placeholder="e.g. PPH_26" className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="nr-name" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tax Name</label>
            <input id="nr-name" required value={newRule.tax_name} onChange={(e) => setNewRule({ ...newRule, tax_name: e.target.value })} placeholder="e.g. PPh 26 Foreign Licensing" className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <div>
            <label htmlFor="nr-rate" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Rate %</label>
            <input id="nr-rate" type="number" step="0.1" value={newRule.rate_pct} onChange={(e) => setNewRule({ ...newRule, rate_pct: Number(e.target.value) })} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <div>
            <label htmlFor="nr-cond" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Legal Condition</label>
            <input id="nr-cond" value={newRule.eligibility_condition} onChange={(e) => setNewRule({ ...newRule, eligibility_condition: e.target.value })} placeholder="Perda / UU clause" className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
          </div>
          <button type="submit" className="min-h-[32px] inline-flex items-center justify-center gap-1 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Rule
          </button>
        </form>

        {rules.length === 0 ? (
          <EmptyState compact title="No Tax Rules Registered" description="Restore baseline or initialize tax rules to manage compliance." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Tax Code</th>
                  <th scope="col" className="py-2 text-left">Object & Legal Condition</th>
                  <th scope="col" className="py-2 text-left">Jurisdiction</th>
                  <th scope="col" className="py-2 text-right">Rate %</th>
                  <th scope="col" className="py-2 text-left pl-4">Verification Flag</th>
                  <th scope="col" className="py-2 text-right">Governance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5">
                      <div className="font-mono font-semibold">{r.tax_code}</div>
                      <div className="text-slate-500 dark:text-slate-400">{r.rule_version} · {r.effective_date}</div>
                    </td>
                    <td className="py-2.5 max-w-md">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{r.tax_name}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">{r.eligibility_condition}</div>
                    </td>
                    <td className="py-2.5">{r.jurisdiction}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <label htmlFor={`tr-rate-${r.id}`} className="sr-only">Rate pct for {r.tax_code}</label>
                        <input
                          id={`tr-rate-${r.id}`}
                          type="number"
                          step="0.1"
                          value={ruleRateDrafts[r.id] ?? String(r.rate_pct)}
                          onChange={(e) => setRuleRateDrafts((p) => ({ ...p, [r.id]: e.target.value }))}
                          className="w-16 px-1.5 py-1 text-right font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => handleRuleUpdate(r.id, { rate_pct: Number(ruleRateDrafts[r.id] ?? r.rate_pct) })}
                          className="px-2 py-1 text-[11px] bg-slate-900 dark:bg-blue-700 text-white rounded"
                        >
                          Set
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 pl-4">
                      <StatusIndicator
                        kind={r.applicability_status === 'VERIFIED_APPLICABLE' ? 'success' : r.applicability_status === 'EXEMPT' ? 'neutral' : 'warning'}
                        label={r.applicability_status}
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <label htmlFor={`tax-rule-${r.id}`} className="sr-only">Applicability status for {r.tax_code}</label>
                      <select
                        id={`tax-rule-${r.id}`}
                        value={r.applicability_status}
                        onChange={(e) => handleRuleUpdate(r.id, { applicability_status: e.target.value as TaxRuleRow['applicability_status'] })}
                        className="min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="VERIFIED_APPLICABLE">VERIFIED_APPLICABLE</option>
                        <option value="REVIEW_REQUIRED">REVIEW_REQUIRED</option>
                        <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
                        <option value="EXEMPT">EXEMPT</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Interactive Tax Compliance Calendar */}
      <SectionCard
        title="Monthly Tax Filing & Payment Calendar (79_Tax_Calendar)"
        subtitle="Track DJP / Pemda due dates and toggle filing & settlement statuses."
        headerRight={<CalendarCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />}
      >
        {calendar.length === 0 ? (
          <EmptyState compact title="No Tax Calendar Entries" description="Restore baseline to populate monthly tax compliance deadlines." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Period</th>
                  <th scope="col" className="py-2 text-left">Tax Obligation</th>
                  <th scope="col" className="py-2 text-right">Due Day</th>
                  <th scope="col" className="py-2 text-left pl-4">Filing Status</th>
                  <th scope="col" className="py-2 text-left pl-4">Payment Status</th>
                  <th scope="col" className="py-2 text-left pl-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {calendar.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-mono">{c.period_ym}</td>
                    <td className="py-2 font-mono font-semibold">{c.tax_code}</td>
                    <td className="py-2 text-right font-mono">Day {c.due_day}</td>
                    <td className="py-2 pl-4">
                      <label htmlFor={`cal-f-${c.id}`} className="sr-only">Filing status for {c.tax_code}</label>
                      <select
                        id={`cal-f-${c.id}`}
                        value={c.filing_status}
                        onChange={(e) => handleCalendarUpdate(c.id, { filing_status: e.target.value as TaxCalendarRow['filing_status'] })}
                        className="min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="FILED">FILED</option>
                        <option value="EXTENDED">EXTENDED</option>
                      </select>
                    </td>
                    <td className="py-2 pl-4">
                      <label htmlFor={`cal-p-${c.id}`} className="sr-only">Payment status for {c.tax_code}</label>
                      <select
                        id={`cal-p-${c.id}`}
                        value={c.payment_status}
                        onChange={(e) => handleCalendarUpdate(c.id, { payment_status: e.target.value as TaxCalendarRow['payment_status'] })}
                        className="min-h-[30px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="UNPAID">UNPAID</option>
                        <option value="PAID">PAID</option>
                      </select>
                    </td>
                    <td className="py-2 pl-4 text-slate-500 dark:text-slate-400">{c.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Tax Payables & Payment Settlement (74_PPh_21 · 78_Tax_Payable · 79_Tax_Payment)"
        headerRight={
          <form onSubmit={handleGeneratePph21} className="flex items-center gap-2">
            <label htmlFor="pph21-period" className="text-[11px] text-slate-500 dark:text-slate-400">
              Payroll Period:
            </label>
            <input
              id="pph21-period"
              type="month"
              value={payrollPeriod}
              onChange={(e) => setPayrollPeriod(e.target.value)}
              className="min-h-[30px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-800 text-white rounded whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5" aria-hidden="true" /> Accrue Monthly PPh 21
            </button>
          </form>
        }
      >
        {records.length === 0 ? (
          <EmptyState compact title="No Tax Payables Generated" description="Accrue monthly PPh 21 payroll tax or restore baseline to view tax payables." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">Period</th>
                  <th scope="col" className="py-2 text-left">Tax Type</th>
                  <th scope="col" className="py-2 text-right">Tax Base</th>
                  <th scope="col" className="py-2 text-right">Calculated Tax</th>
                  <th scope="col" className="py-2 text-right">Paid</th>
                  <th scope="col" className="py-2 text-left pl-4">Verification</th>
                  <th scope="col" className="py-2 text-right">Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 font-mono">{rec.period_ym}</td>
                    <td className="py-2.5 font-medium">{rec.tax_name} ({rec.tax_code})</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(rec.tax_base_idr)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-medium">{formatIDR(rec.calculated_tax_idr)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formatIDR(rec.paid_amount_idr)}</td>
                    <td className="py-2.5 pl-4">
                      <StatusIndicator kind={rec.verification_status === 'VERIFIED_APPLICABLE' ? 'success' : 'warning'} label={rec.verification_status} />
                    </td>
                    <td className="py-2.5 text-right">
                      {rec.payment_status === 'PAID' ? (
                        <StatusIndicator kind="success" label="PAID" />
                      ) : (
                        <button type="button" onClick={() => handlePayTax(rec.id)} className="min-h-[30px] px-2.5 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded whitespace-nowrap">
                          Pay & Post JE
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

      <SectionCard
        title="Corporate Income Tax & Commercial-to-Fiscal Reconciliation (77_Corporate_Tax · 80_Tax_Reconciliation)"
        subtitle="Annual reconciliation of Commercial EBT to Taxable Income (PKP), Pasal 31E / CIT 22% calculation & tax credits"
      >
        {reconciliations.length > 0 && (
          <div className="overflow-x-auto mb-4">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 text-left">FY</th>
                  <th scope="col" className="py-2 text-left">Regime</th>
                  <th scope="col" className="py-2 text-right">Commercial EBT</th>
                  <th scope="col" className="py-2 text-right">+ Corr</th>
                  <th scope="col" className="py-2 text-right">− Corr</th>
                  <th scope="col" className="py-2 text-right">Taxable Income</th>
                  <th scope="col" className="py-2 text-right">Rate</th>
                  <th scope="col" className="py-2 text-right">CIT</th>
                  <th scope="col" className="py-2 text-right">Credits</th>
                  <th scope="col" className="py-2 text-right">Net Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {reconciliations.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2 font-semibold">{f.fiscal_year}</td>
                    <td className="py-2 font-sans text-slate-600 dark:text-slate-300">{f.tax_regime}</td>
                    <td className="py-2 text-right">{formatIDR(f.commercial_ebt_idr, true)}</td>
                    <td className="py-2 text-right">{formatIDR(f.positive_corrections_idr, true)}</td>
                    <td className="py-2 text-right">{formatIDR(f.negative_corrections_idr, true)}</td>
                    <td className="py-2 text-right font-semibold">{formatIDR(f.taxable_income_idr, true)}</td>
                    <td className="py-2 text-right">{formatPct(f.effective_rate_pct)}</td>
                    <td className="py-2 text-right">{formatIDR(f.calculated_cit_idr, true)}</td>
                    <td className="py-2 text-right">{formatIDR(f.tax_credits_idr, true)}</td>
                    <td className="py-2 text-right font-semibold text-blue-700 dark:text-blue-400">{formatIDR(f.net_tax_payable_idr, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form onSubmit={handleSaveReconciliation} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            <div>
              <label htmlFor="fy-year" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Fiscal Year</label>
              <input id="fy-year" type="number" value={fyYear} onChange={(e) => setFyYear(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="fy-ebt" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Commercial EBT</label>
              <input id="fy-ebt" type="number" value={commEbt} onChange={(e) => setCommEbt(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="fy-pos" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Positive Corr (+)</label>
              <input id="fy-pos" type="number" value={posCorr} onChange={(e) => setPosCorr(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="fy-neg" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Negative Corr (−)</label>
              <input id="fy-neg" type="number" value={negCorr} onChange={(e) => setNegCorr(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="fy-regime" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tax Regime</label>
              <select
                id="fy-regime"
                value={taxRegime}
                onChange={(e) => {
                  const val = e.target.value;
                  setTaxRegime(val);
                  if (val === 'PASAL_31E_11PCT') setEffRate('11');
                  else if (val === 'STANDARD_CIT_22PCT') setEffRate('22');
                  else setEffRate('0.5');
                }}
                className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              >
                <option value="PASAL_31E_11PCT">PASAL_31E_11PCT</option>
                <option value="STANDARD_CIT_22PCT">STANDARD_CIT_22PCT</option>
                <option value="PPH_FINAL_0_5PCT">PPH_FINAL_0_5PCT</option>
              </select>
            </div>
            <div>
              <label htmlFor="fy-rate" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Eff Rate %</label>
              <input id="fy-rate" type="number" step="0.1" value={effRate} onChange={(e) => setEffRate(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="fy-credits" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Tax Credits</label>
              <input id="fy-credits" type="number" value={taxCredits} onChange={(e) => setTaxCredits(e.target.value)} className="w-full min-h-[32px] px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
            <div className="flex-1">
              <label htmlFor="fy-notes" className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Fiscal Adjustment Rationale / Audit Notes</label>
              <input id="fy-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full min-h-[32px] px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <button type="submit" className="min-h-[32px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded font-medium whitespace-nowrap">
              <Save className="w-3.5 h-3.5" aria-hidden="true" /> Compute & Save Fiscal Reconciliation
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
