import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR, formatPct } from '../../lib/formatters';
import { DataTable, type ColumnDef } from '../../components/DataTable';
import { FeedbackBanner, PageHeader, SectionCard, StatCard, StatusIndicator } from '../../components/ui';
import type { Outlet, UserRole } from '../../types/platform';
import { MapPin, Plus, Sliders } from 'lucide-react';

interface Props {
  outlets: Outlet[];
  activeRole: UserRole;
  darkMode: boolean;
  onChanged?: () => void;
}

export function P2LocationIntelView({ onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [radiusKm, setRadiusKm] = useState(3.0);
  const [weights, setWeights] = useState<Array<{ criterion_key: string; criterion_label: string; weight_pct: number }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [compForm, setCompForm] = useState({
    brand_name: '',
    city: 'Jakarta',
    district: 'Kemang',
    latitude: '-6.261',
    longitude: '106.814',
    category: 'QSR',
    price_tier: 'MID',
    source_provenance: 'Manual Field Audit 2026-12',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/v1/p2/location/overview?radiusKm=${radiusKm}`);
      setData(res);
      setWeights(res.weights || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load location intelligence');
    }
  }, [radiusKm]);

  useEffect(() => {
    load();
  }, [load]);

  const weightTotal = weights.reduce((s, w) => s + Number(w.weight_pct || 0), 0);

  const handleSaveWeights = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/location/weights', {
        method: 'PUT',
        body: JSON.stringify({ weights: weights.map((w) => ({ criterion_key: w.criterion_key, weight_pct: Number(w.weight_pct) })) }),
      });
      setNotice('Location scoring model weights updated (sum = 100%) and site scores recalculated.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save weights');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compForm.brand_name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/v1/p2/location/competitors', {
        method: 'POST',
        body: JSON.stringify({
          ...compForm,
          latitude: Number(compForm.latitude),
          longitude: Number(compForm.longitude),
        }),
      });
      setNotice(`Registered competitor ${compForm.brand_name} with documented field provenance.`);
      setCompForm((c) => ({ ...c, brand_name: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add competitor');
    } finally {
      setBusy(false);
    }
  };

  const handleDecideSite = async (siteId: number, targetStatus: string) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/p2/location/sites/${siteId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ target_status: targetStatus, reason: `P2 Location Intelligence review -> ${targetStatus}` }),
      });
      setNotice(`Expansion site #${siteId} transitioned to ${targetStatus}.`);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Site transition blocked');
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  const siteCols: ColumnDef<any>[] = [
    { key: 'code', header: 'Candidate Site', render: (r) => <div><div className="text-xs font-semibold">{r.name}</div><div className="font-mono text-[11px] text-slate-500">{r.code} · {r.city} ({r.latitude}, {r.longitude})</div></div> },
    { key: 'compositeScore', header: 'Weighted Score', align: 'right', sortValue: (r) => r.compositeScore, render: (r) => <span className="font-mono tabular-nums text-xs font-bold text-blue-700 dark:text-blue-400">{r.compositeScore} / 100</span> },
    { key: 'nearbyCompetitorCount', header: `Comps (<=${radiusKm}km)`, align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{r.nearbyCompetitorCount}</span> },
    { key: 'irr', header: 'Proj. IRR', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatPct(r.financials?.annualIrrPct ?? 0)}</span> },
    { key: 'rev', header: 'Steady Rev/Mo', align: 'right', render: (r) => <span className="font-mono tabular-nums text-xs">{formatIDR(r.financials?.steadyMonthlyRevenueIdr ?? 0, true)}</span> },
    { key: 'provenance', header: 'Verification', render: (r) => <StatusIndicator kind={r.isSimulatedOrProxyTraffic ? 'warning' : 'success'} label={r.isSimulatedOrProxyTraffic ? 'PROXY/ESTIMATE' : 'VERIFIED_SURVEY'} /> },
    {
      key: 'approval',
      header: 'Expansion Gate',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <StatusIndicator kind={r.approval_status === 'MANAGEMENT_APPROVED' ? 'success' : r.approval_status === 'REJECTED' ? 'danger' : 'info'} label={r.approval_status} />
          {r.approval_status !== 'MANAGEMENT_APPROVED' && (
            <button type="button" disabled={busy} onClick={() => handleDecideSite(r.id, 'MANAGEMENT_APPROVED')} className="px-2 py-0.5 text-[11px] bg-blue-700 text-white rounded hover:bg-blue-800">Approve</button>
          )}
        </div>
      ),
    },
  ];

  const compCols: ColumnDef<any>[] = [
    { key: 'competitor_code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.competitor_code}</span> },
    { key: 'brand_name', header: 'Competitor Brand', render: (r) => <span className="text-xs font-semibold">{r.brand_name}</span> },
    { key: 'coords', header: 'City / Coords', render: (r) => <span className="font-mono text-xs">{r.city} ({r.latitude}, {r.longitude})</span> },
    { key: 'price_tier', header: 'Tier', render: (r) => <span className="text-xs">{r.category} · {r.price_tier}</span> },
    { key: 'source_provenance', header: 'Source Provenance', render: (r) => <span className="text-xs text-slate-600 dark:text-slate-300">{r.source_provenance}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="M03 · SPATIAL & EXPANSION INTELLIGENCE"
        title="Outlet Location & Expansion Intelligence"
        subtitle="Re-weightable multi-factor site scoring (strict sum = 100%), Haversine competitor radius & cannibalization overlap, and lawful source-provenance tracking."
        actions={
          <div className="flex items-center gap-2 text-xs">
            <label className="font-medium">Radius (km):</label>
            <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded">
              <option value={1.5}>1.5 km</option>
              <option value={3.0}>3.0 km</option>
              <option value={5.0}>5.0 km</option>
            </select>
          </div>
        }
      />

      {error && <FeedbackBanner tone="error" title="Validation Blocked" message={error} onDismiss={() => setError(null)} />}
      {notice && <FeedbackBanner tone="success" title="Location Model" message={notice} onDismiss={() => setNotice(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Candidate Sites" value={s.candidateCount ?? 0} subtext={`Top: ${s.topSiteCode || 'N/A'} (${s.topSiteScore ?? 0} pts)`} tone="primary" icon={<MapPin className="w-4 h-4" />} />
        <StatCard label="Avg Projected IRR" value={formatPct(s.avgProjectedIrrPct ?? 0)} subtext="Financial feasibility link" tone="success" />
        <StatCard label="Mapped Competitors" value={s.competitorBenchmarksCount ?? 0} subtext="Audited field & public sources" tone="default" />
        <StatCard label="Active Outlets" value={s.activeOutletsCount ?? 0} subtext="Checked for cannibalization overlap" tone="default" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <SectionCard
            title="Configurable Scoring Criteria Weights"
            subtitle="Weights must total exactly 100% before saving"
            headerRight={<StatusIndicator kind={Math.abs(weightTotal - 100) < 0.01 ? 'success' : 'danger'} label={`Sum: ${weightTotal.toFixed(1)}%`} />}
          >
            <div className="space-y-2.5 text-xs">
              {weights.map((w, idx) => (
                <div key={w.criterion_key} className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{w.criterion_label}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={w.weight_pct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setWeights((prev) => prev.map((item, i) => (i === idx ? { ...item, weight_pct: val } : item)));
                      }}
                      className="w-20 px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono text-right"
                    />
                    <span className="text-slate-500">%</span>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={handleSaveWeights}
                disabled={busy}
                className="w-full mt-2 inline-flex justify-center items-center gap-1.5 py-2 px-3 bg-blue-700 text-white font-semibold rounded hover:bg-blue-800"
              >
                <Sliders className="w-3.5 h-3.5" /> Save Weights & Rescore Sites
              </button>
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-7">
          <SectionCard title="Register Competitor Benchmark Location" subtitle="Requires lawful source provenance (manual audit / public registry)">
            <form onSubmit={handleAddCompetitor} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Brand Name</label>
                <input required value={compForm.brand_name} onChange={(e) => setCompForm((c) => ({ ...c, brand_name: e.target.value }))} placeholder="e.g. Kopi Nusantara Senopati" className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-medium mb-1">City</label>
                <input required value={compForm.city} onChange={(e) => setCompForm((c) => ({ ...c, city: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-medium mb-1">Latitude</label>
                <input required type="number" step="0.0001" value={compForm.latitude} onChange={(e) => setCompForm((c) => ({ ...c, latitude: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div>
                <label className="block font-medium mb-1">Longitude</label>
                <input required type="number" step="0.0001" value={compForm.longitude} onChange={(e) => setCompForm((c) => ({ ...c, longitude: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Lawful Source Provenance</label>
                <input required value={compForm.source_provenance} onChange={(e) => setCompForm((c) => ({ ...c, source_provenance: e.target.value }))} className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 py-2 px-4 bg-slate-900 dark:bg-blue-700 text-white font-semibold rounded hover:opacity-90">
                  <Plus className="w-3.5 h-3.5" /> Add Competitor Location
                </button>
              </div>
            </form>
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Ranked Candidate Locations & Cannibalization Summary" subtitle="Weighted feasibility scorecard sorted highest to lowest" noPadding>
        <DataTable rows={data?.sites || []} columns={siteCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>

      <SectionCard title="Geolocated Competitor Database" noPadding>
        <DataTable rows={data?.competitors || []} columns={compCols} rowKey={(r) => r.id} pageSize={8} />
      </SectionCard>
    </div>
  );
}
