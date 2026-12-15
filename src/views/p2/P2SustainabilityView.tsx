import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { EChartBox } from '../../components/EChartBox';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Leaf, Plus } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
}

export function P2SustainabilityView({ outlets, outletId, darkMode }: Props) {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [form, setForm] = useState({
    outlet_id: outletId ? String(outletId) : '1',
    resource_type: 'ELECTRICITY',
    quantity: '450',
    unit: 'kWh',
    cost_idr: '650250',
    data_basis: 'MEASURED',
    factor_code: 'EF-ELEC-ID',
    is_recyclable: false,
  });

  useEffect(() => {
    if (outletId) setForm((f) => ({ ...f, outlet_id: String(outletId) }));
  }, [outletId]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p2/sustainability/overview${qs}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load ESG analytics');
    }
  }, [outletId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/sustainability/logs', {
        method: 'POST',
        body: JSON.stringify({
          outlet_id: Number(form.outlet_id || 1),
          resource_type: form.resource_type,
          quantity: Number(form.quantity),
          unit: form.unit,
          cost_idr: Number(form.cost_idr || 0),
          data_basis: form.data_basis,
          factor_code: form.factor_code,
          is_recyclable: form.is_recyclable,
        }),
      });
      setNotice('Resource utilization & CO2e estimate recorded cleanly.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record log');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  const co2Chart = {
    tooltip: { trigger: 'axis' as const },
    grid: { left: 48, right: 16, top: 20, bottom: 28 },
    xAxis: {
      type: 'category' as const,
      data: (data?.co2eBySource || []).map((x: any) => x.source),
      axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 10 },
    },
    yAxis: { type: 'value' as const, axisLabel: { color: darkMode ? '#cbd5e1' : '#475569', fontSize: 11 } },
    series: [
      {
        name: 'kg CO2e',
        type: 'bar' as const,
        barWidth: 32,
        itemStyle: { color: '#059669', borderRadius: [4, 4, 0, 0] },
        data: (data?.co2eBySource || []).map((x: any) => x.co2eKg),
      },
    ],
  };

  const logCols: ColumnDef<any>[] = [
    { key: 'log_code', header: 'Log Code', render: (r) => <span className="font-mono text-xs">{r.log_code}</span> },
    { key: 'outlet_name', header: 'Outlet', render: (r) => <span className="text-xs font-semibold">{r.outlet_name}</span> },
    { key: 'resource_type', header: 'Resource', render: (r) => <span className="text-xs">{r.resource_type}</span> },
    { key: 'qty', header: 'Quantity', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.quantity} {r.unit}</span> },
    { key: 'co2e', header: 'Est. CO2e (kg)', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs font-bold">{r.estimated_co2e_kg} kg</span> },
    { key: 'basis', header: 'Data Basis', render: (r) => <StatusIndicator kind={r.data_basis === 'MEASURED' ? 'success' : 'warning'} label={r.data_basis} /> },
  ];

  const efCols: ColumnDef<any>[] = [
    { key: 'factor_code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.factor_code}</span> },
    { key: 'factor_name', header: 'Emission Factor', render: (r) => <span className="text-xs font-semibold">{r.factor_name}</span> },
    { key: 'kg_co2e_per_unit', header: 'kg CO2e / Unit', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.kg_co2e_per_unit} / {r.unit}</span> },
    { key: 'uncertainty_pct', header: 'Uncertainty', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">±{r.uncertainty_pct}%</span> },
    { key: 'source_reference', header: 'Source Reference', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.source_reference}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M06 · SUSTAINABILITY & ESG ANALYTICS"
        title="Sustainability, ESG & Waste Valuation Analytics"
        subtitle="Food waste valuation integrated with inventory/food-cost records, utility & packaging intensity, documented emission factors, and clear MEASURED vs ALLOCATED_ESTIMATE separation."
      />

      {error && <FeedbackBanner tone="error" title="Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="ESG Log Saved" message={notice} onDismiss={() => setNotice(null)} />}

      <FeedbackBanner
        tone="info"
        title="ESG Estimation Transparency Notice"
        message={data?.regulatoryNotice || 'Internal operational carbon estimates use documented emission factors and do not constitute third-party audited certification.'}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Est. CO2e" value={`${(s.totalCo2eKg ?? 0).toLocaleString()} kg`} subtext={`${s.carbonIntensityKgPerTx ?? 0} kg CO2e / tx`} tone="success" icon={<Leaf className="w-4 h-4" />} />
        <StatCard label="Approved Food Waste" value={formatIDR(s.totalWasteCostIdr ?? 0, true)} subtext={`${s.totalWasteQtyKg ?? 0} kg (${formatIDR(s.wastePerTxIdr ?? 0)}/tx)`} tone="warning" />
        <StatCard label="Energy & Water" value={`${s.totalEnergyKwh ?? 0} kWh`} subtext={`${s.totalWaterM3 ?? 0} m³ water · ${s.energyPerTxKwh ?? 0} kWh/tx`} tone="default" />
        <StatCard label="Measured Meter Basis" value={formatPct(s.measuredDataCompletenessPct ?? 0)} subtext={`${formatPct(s.recyclablePackagingPct ?? 0)} recyclable/reusable pkg`} tone="primary" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <SectionCard title="CO2e Emissions by Operational Source (kg)">
            <EChartBox option={co2Chart} height={260} />
          </SectionCard>
        </div>
        <div className="lg:col-span-7">
          <SectionCard title="Record Utility / Packaging / Fuel Utilization" subtitle="Computes CO2e using documented emission factor registry">
            <form onSubmit={handleLog} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Outlet</label>
                <select value={form.outlet_id} onChange={(e) => setForm((f) => ({ ...f, outlet_id: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  {outlets.map((o) => <option key={o.id} value={o.id}>{o.code} — {o.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Resource Type</label>
                <select value={form.resource_type} onChange={(e) => setForm((f) => ({ ...f, resource_type: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  <option value="ELECTRICITY">ELECTRICITY</option>
                  <option value="WATER">WATER</option>
                  <option value="PACKAGING">PACKAGING</option>
                  <option value="FUEL">FUEL</option>
                  <option value="REFRIGERATION">REFRIGERATION</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Emission Factor</label>
                <select value={form.factor_code} onChange={(e) => setForm((f) => ({ ...f, factor_code: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  {(data?.emissionFactors || []).map((ef: any) => (
                    <option key={ef.factor_code} value={ef.factor_code}>{ef.factor_code} ({ef.kg_co2e_per_unit} kg/{ef.unit})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Quantity</label>
                <input type="number" step="0.1" required value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Unit</label>
                <input required value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-medium mb-1">Data Basis</label>
                <select value={form.data_basis} onChange={(e) => setForm((f) => ({ ...f, data_basis: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  <option value="MEASURED">MEASURED</option>
                  <option value="ALLOCATED_ESTIMATE">ALLOCATED_ESTIMATE</option>
                </select>
              </div>
              <div className="sm:col-span-3 flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={form.is_recyclable} onChange={(e) => setForm((f) => ({ ...f, is_recyclable: e.target.checked }))} />
                  <span>Recyclable / Reusable Material</span>
                </label>
                <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800">
                  <Plus className="w-3.5 h-3.5" /> Record Utilization Log
                </button>
              </div>
            </form>
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Sustainability & Utility Logs" noPadding>
        <DataTable rows={data?.sustainabilityLogs || []} columns={logCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>

      <SectionCard title="Documented Emission Factors Registry" noPadding>
        <DataTable rows={data?.emissionFactors || []} columns={efCols} rowKey={(r) => r.id} pageSize={6} />
      </SectionCard>
    </div>
  );
}
