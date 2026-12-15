import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { Wrench, Play, Plus } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  outletId: number | null;
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2MaintenanceIntelView({ outletId, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [readingForm, setReadingForm] = useState({
    equipment_id: '',
    operating_hours: '2400',
    temperature_c: '4.5',
    vibration_index: '1.8',
    sensor_source: 'MANUAL_LOG',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const qs = outletId ? `?outletId=${outletId}` : '';
      const res = await apiFetch<any>(`/api/v1/p2/maintenance/overview${qs}`);
      setData(res);
      if (res.equipment?.length && !readingForm.equipment_id) {
        setReadingForm((f) => ({ ...f, equipment_id: String(res.equipment[0].id) }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load predictive maintenance');
    }
  }, [outletId, readingForm.equipment_id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleScore = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>('/api/v1/p2/maintenance/score', {
        method: 'POST',
        body: JSON.stringify({ outlet_id: outletId }),
      });
      setNotice(`Scored ${res.scored} equipment asset(s). RUL estimates remain N/A where live IoT telemetry sensors are absent.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scoring failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readingForm.equipment_id) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/maintenance/readings', {
        method: 'POST',
        body: JSON.stringify({
          equipment_id: Number(readingForm.equipment_id),
          operating_hours: Number(readingForm.operating_hours),
          temperature_c: readingForm.temperature_c ? Number(readingForm.temperature_c) : null,
          vibration_index: readingForm.vibration_index ? Number(readingForm.vibration_index) : null,
          sensor_source: readingForm.sensor_source,
        }),
      });
      setNotice('Equipment reading logged. Re-run failure scoring to update risk & TCO.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to log equipment reading');
    } finally {
      setBusy(false);
    }
  };

  const handleSpawnWo = async (predictionId: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/v1/p2/maintenance/predictions/${predictionId}/work-order`, { method: 'POST' });
      setNotice(`Created Work Order ${res.workOrder?.wo_number} in HUB 03 Maintenance.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create work order');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  const predCols: ColumnDef<any>[] = [
    { key: 'asset', header: 'Equipment Asset', render: (r) => <div><div className="text-xs font-semibold">{r.equipment_name}</div><div className="font-mono text-[11px] text-slate-500">{r.asset_code} · {r.outlet_name}</div></div> },
    { key: 'failure_probability_pct', header: 'Failure Prob.', align: 'right', sortValue: (r) => r.failure_probability_pct, render: (r) => <span className="font-mono tabular-nums text-xs font-bold">{r.failure_probability_pct}%</span> },
    { key: 'rul', header: 'RUL Hours', align: 'right', render: (r) => <span className="font-mono text-xs">{r.rul_supported_by_sensors ? `${r.rul_hours_estimate}h (Sensor)` : 'N/A (No IoT Sensor)'}</span> },
    { key: 'tco', header: '24M TCO: Maintain vs Replace', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.tco_maintain_idr, true)} vs {formatIDR(r.tco_replace_idr, true)}</span> },
    { key: 'strategy', header: 'Strategy', render: (r) => <StatusIndicator kind={r.recommended_strategy === 'REPLACE_ASSET' ? 'danger' : r.recommended_strategy === 'REPAIR_NOW' ? 'warning' : 'success'} label={r.recommended_strategy} /> },
    {
      key: 'wo',
      header: 'Action',
      render: (r) =>
        r.status === 'OPEN' ? (
          <button type="button" disabled={busy} onClick={() => handleSpawnWo(r.id)} className="px-2.5 py-1 text-[11px] font-medium bg-blue-700 text-white rounded hover:bg-blue-800">
            Spawn Work Order
          </button>
        ) : (
          <StatusIndicator kind="info" label="WO CREATED" />
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M05 · ASSET & RELIABILITY INTELLIGENCE"
        title="Predictive Maintenance & Equipment Intelligence"
        subtitle="Failure probability scoring, sensor-gated Remaining Useful Life (RUL = N/A without calibrated telemetry), 24-month Repair vs Replace TCO, and one-click work orders."
        actions={
          <button type="button" onClick={handleScore} disabled={busy} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-md hover:bg-blue-800">
            <Play className="w-3.5 h-3.5" /> Run Failure Risk Scoring
          </button>
        }
      />

      {error && <FeedbackBanner tone="error" title="Error" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Maintenance Intelligence" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Fleet Health Score" value={`${s.equipmentHealthScore ?? 0}/100`} subtext={`${s.overdueSchedulesCount ?? 0} overdue PM schedules`} tone="primary" icon={<Wrench className="w-4 h-4" />} />
        <StatCard label="High / Critical Assets" value={s.highRiskAssetsCount ?? 0} subtext={`${s.replaceRecommendationsCount ?? 0} replace candidates`} tone={(s.highRiskAssetsCount ?? 0) > 0 ? 'warning' : 'success'} />
        <StatCard label="Revenue Disruption Risk" value={formatIDR(s.totalDisruptionExposureIdr ?? 0, true)} subtext="Expected downtime exposure" tone="danger" />
        <StatCard label="Open Work Orders" value={s.openWorkOrders ?? 0} subtext="Synced with HUB 03 Maintenance" tone="default" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4">
          <SectionCard title="Log Equipment Reading" subtitle="RUL estimates activate only when sensor_source = TELEMETRY_SENSOR">
            <form onSubmit={handleRecordReading} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Equipment Asset</label>
                <select value={readingForm.equipment_id} onChange={(e) => setReadingForm((f) => ({ ...f, equipment_id: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                  {(data?.equipment || []).map((eq: any) => (
                    <option key={eq.id} value={eq.id}>{eq.asset_code} — {eq.equipment_name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">Operating Hours</label>
                  <input type="number" required value={readingForm.operating_hours} onChange={(e) => setReadingForm((f) => ({ ...f, operating_hours: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Source</label>
                  <select value={readingForm.sensor_source} onChange={(e) => setReadingForm((f) => ({ ...f, sensor_source: e.target.value }))} className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950">
                    <option value="MANUAL_LOG">MANUAL_LOG</option>
                    <option value="TELEMETRY_SENSOR">TELEMETRY_SENSOR</option>
                    <option value="ALLOCATED_ESTIMATE">ALLOCATED_ESTIMATE</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">Temp (°C)</label>
                  <input type="number" step="0.1" value={readingForm.temperature_c} onChange={(e) => setReadingForm((f) => ({ ...f, temperature_c: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Vibration Index</label>
                  <input type="number" step="0.1" value={readingForm.vibration_index} onChange={(e) => setReadingForm((f) => ({ ...f, vibration_index: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
                </div>
              </div>
              <button type="submit" disabled={busy} className="w-full inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-slate-900 dark:bg-blue-700 text-white font-semibold rounded">
                <Plus className="w-3.5 h-3.5" /> Record Reading
              </button>
            </form>
          </SectionCard>
        </div>
        <div className="lg:col-span-8">
          <SectionCard title="Predictive Failure & TCO Strategy Matrix" noPadding>
            <DataTable rows={data?.predictions || []} columns={predCols} rowKey={(r) => r.id} pageSize={8} />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
