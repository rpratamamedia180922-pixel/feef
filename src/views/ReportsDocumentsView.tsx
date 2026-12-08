import React, { useState } from 'react';
import { apiFetch } from '../lib/api';
import { EmptyState, FeedbackBanner, PageHeader, SectionCard } from '../components/ui';
import { WorkflowDiagram } from '../components/diagrams/WorkflowDiagram';
import { formatIDR } from '../lib/formatters';
import type { ModelResponse } from '../types/platform';
import { Calculator, Database, Download, Eye, FileSpreadsheet, Printer, ShieldCheck, X } from 'lucide-react';

interface PreviewPayload {
  title: string;
  sheetName: string;
  rows: Array<Record<string, unknown>>;
}

const ENTERPRISE_REPORTS = [
  { id: 'daily-sales', title: '1. Daily Sales & POS Channel Report', sheetRef: 'POS Transactions · 26_Channel_Revenue', desc: 'Itemized POS tickets, channel split, payment methods, discounts, and PBJT classification.' },
  { id: 'daily-cash', title: '2. Daily Cash Reconciliation Report', sheetRef: '34_Daily_Ops · Shift Close', desc: 'Opening float, expected vs actual cash drawer totals, variance, and shift opex/waste logs.' },
  { id: 'daily-inventory', title: '3. Daily Inventory Stock & Reorder Report', sheetRef: '36_Inventory · Safety Stock', desc: 'Raw ingredient balances, reorder points, safety stock, waste %, and current valuation.' },
  { id: 'weekly-operational', title: '4. Weekly Operational Summary', sheetRef: 'Annual & Weekly Rollup', desc: 'Operational revenue, gross profit, store opex, and EBITDA margin run-rate performance.' },
  { id: 'monthly-management', title: '5. Monthly Management Package', sheetRef: '120_BI · Executive Review', desc: 'Consolidated management KPI pack bridging P&L, CapEx, FCFF, and closing cash.' },
  { id: 'income-statement', title: '6. 36-Month Income Statement', sheetRef: '54_Income_Statement', desc: 'Full 36-month Net Revenue, Food/Packaging/Channel COGS, Opex, EBITDA, and Net Income.' },
  { id: 'balance-sheet', title: '7. 36-Month Balance Sheet', sheetRef: '55_Balance_Sheet', desc: 'Cash, AR, Inventory, Net PP&E, AP, Term Debt, Equity, and Assets = L+E verification.' },
  { id: 'cash-flow', title: '8. 36-Month Cash Flow Statement', sheetRef: '56_Cash_Flow', desc: 'Indirect CFO, CFI CapEx, CFF Debt/Equity financing flows, Closing Cash, and Unlevered FCFF.' },
  { id: 'trial-balance', title: '9. General Ledger Trial Balance', sheetRef: '53_Trial_Balance', desc: 'Chart of Accounts debit & credit totals from immutable posted double-entry journals.' },
  { id: 'general-ledger', title: '10. General Ledger Entries Detail', sheetRef: '52_General_Ledger', desc: 'Line-by-line General Journal audit trail across POS, GRN, Payroll, Tax, and Manual JEs.' },
  { id: 'tax-compliance', title: '11. Tax Compliance & Payable Registry', sheetRef: '70_Tax_Master – 80_Tax_Rec', desc: 'PBJT, PPN, PPh 21, PPh 23, PPh 4(2) & PPh Badan bases, liabilities, and settlements.' },
  { id: 'outlet-performance', title: '12. Multi-Outlet Performance Scorecard', sheetRef: '123_Outlet_Scorecard', desc: 'Store-level revenue, transactions, food/labor %, store EBITDA margin, utilization & health status.' },
  { id: 'consolidated-financial', title: '13. Consolidated Financial Statement Pack', sheetRef: '103_Multi_Outlet_PnL', desc: 'Master 36M consolidated financial trajectory across all modeled active & planned outlets.' },
  { id: 'investment-analysis', title: '14. Investment Analysis & DCF Valuation', sheetRef: '88_WACC · 89_DCF · 90_TV', desc: 'WACC CAPM blend, PV(FCFF), PV(Terminal Value), Enterprise Value, Equity Value, IRR & ROIC.' },
  { id: 'expansion-feasibility', title: '15. Multi-Outlet Expansion Feasibility Report', sheetRef: '100_Expansion_Plan · 105_Gates', desc: 'Quantitative covenant gate status checking EBITDA margin, cash buffer, NPV & utilization.' },
];

export function ReportsDocumentsView({ data }: { data: ModelResponse }) {
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePreview = async (id: string, title: string, autoPrint = false) => {
    setError(null);
    setLoadingId(id);
    try {
      const res = await apiFetch<{ sheetName: string; rows: Array<Record<string, unknown>> }>(
        `/api/v1/reports/export?type=${encodeURIComponent(id)}&format=json&version=${data.model.version}&scenario=${data.model.scenario}`
      );
      setPreview({ title, sheetName: res.sheetName, rows: res.rows });
      if (autoPrint) {
        setTimeout(() => {
          window.print();
        }, 180);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report preview');
    } finally {
      setLoadingId(null);
    }
  };

  const previewCols = preview && preview.rows.length > 0 ? Object.keys(preview.rows[0]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module 14D · Enterprise Reporting & Audit Exports"
        title="Reports & Export Center (All 15 Standard Enterprise Reports)"
        subtitle="Download native XLSX / CSV, inspect live interactive table previews, or Print / Save as PDF directly from the Calculation Engine"
      />

      {error && <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <WorkflowDiagram
        title="Authoritative Data-to-Report Export Lineage (15 Enterprise Reports)"
        subtitle="Every XLSX workbook, CSV feed, and print-ready PDF preview compiles live from SQLite ledgers and the active Dual Engine state."
        steps={[
          { id: 'rep-1', stepNumber: '01 · DATABASE', title: 'SQLite Operational & GL Tables', subtitle: 'POS, GRN, Trial Balance, Tax Payables & CapEx registers.', metric: `${data.model.outletScorecard.length} Outlets`, metricNote: 'Authoritative single source', tone: 'neutral', icon: <Database className="w-4 h-4" /> },
          { id: 'rep-2', stepNumber: '02 · ENGINE', title: `Engine ${data.model.version} · ${data.model.scenario}`, subtitle: 'Applies active scenario drivers and CapEx/NWC schedules.', metric: formatIDR(data.model.kpis.total36MRevenue, true), metricNote: '36M modeled net revenue', tone: 'primary', icon: <Calculator className="w-4 h-4" /> },
          { id: 'rep-3', stepNumber: '03 · PARITY CHECK', title: '09_Model_Check Verification', subtitle: 'Validates BS identity & formula audit trace prior to packaging.', metric: `Diff ${data.model.months.reduce((m, row) => Math.max(m, Math.abs(row.balanceSheetCheck)), 0).toFixed(2)}`, metricNote: 'Audit integrity verified', tone: 'success', icon: <ShieldCheck className="w-4 h-4" /> },
          { id: 'rep-4', stepNumber: '04 · OUTPUTS', title: '15 Reports (XLSX · CSV · PDF)', subtitle: 'Native workbooks, interactive previews & print-ready PDF layouts.', metric: `${ENTERPRISE_REPORTS.length} Reports`, metricNote: 'Full audit lineage', tone: 'success', icon: <FileSpreadsheet className="w-4 h-4" /> },
        ]}
      />

      {/* Interactive Preview & Print-to-PDF Drawer */}
      {preview && (
        <SectionCard
          title={`Live Report Preview: ${preview.title}`}
          subtitle={`Worksheet: ${preview.sheetName} · ${preview.rows.length} rows · Engine ${data.model.version} (${data.model.scenario})`}
          headerRight={
            <div className="flex items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-slate-900 dark:bg-blue-700 text-white rounded"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" /> Print / Save as PDF
              </button>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" /> Close
              </button>
            </div>
          }
        >
          {preview.rows.length === 0 ? (
            <EmptyState compact title="No Rows in Report" description="Restore baseline or generate operational data to populate this report." />
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    {previewCols.map((col) => (
                      <th key={col} scope="col" className="py-2 px-2 text-left whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {preview.rows.slice(0, 60).map((row, idx) => (
                    <tr key={idx}>
                      {previewCols.map((col) => {
                        const val = row[col];
                        const formatted = typeof val === 'number' ? val.toLocaleString() : String(val ?? '—');
                        return (
                          <td key={col} className="py-1.5 px-2 whitespace-nowrap">
                            {formatted}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 print:hidden">
        {ENTERPRISE_REPORTS.map((rep) => (
          <SectionCard
            key={rep.id}
            title={rep.title}
            subtitle={rep.sheetRef}
            headerRight={<FileSpreadsheet className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />}
          >
            <div className="flex flex-col justify-between gap-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rep.desc}</p>
              <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <a
                  href={`/api/v1/reports/export?type=${rep.id}&format=xlsx&version=${data.model.version}&scenario=${data.model.scenario}`}
                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-md"
                >
                  <Download className="w-3 h-3" aria-hidden="true" /> XLSX
                </a>
                <a
                  href={`/api/v1/reports/export?type=${rep.id}&format=csv&version=${data.model.version}&scenario=${data.model.scenario}`}
                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3 h-3" aria-hidden="true" /> CSV
                </a>
                <button
                  type="button"
                  disabled={loadingId === rep.id}
                  onClick={() => handlePreview(rep.id, rep.title, false)}
                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Eye className="w-3 h-3" aria-hidden="true" /> Preview
                </button>
                <button
                  type="button"
                  disabled={loadingId === rep.id}
                  onClick={() => handlePreview(rep.id, rep.title, true)}
                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Printer className="w-3 h-3" aria-hidden="true" /> PDF
                </button>
              </div>
            </div>
          </SectionCard>
        ))}
      </div>
    </div>
  );
}
