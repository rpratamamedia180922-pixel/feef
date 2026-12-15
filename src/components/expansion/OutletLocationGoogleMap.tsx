/// <reference types="@types/google.maps" />
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMapCanvas,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { EChartBox } from '../EChartBox';
import { formatIDR, formatPct } from '../../lib/formatters';
import type { ProposedOutletRow, PipelineRankingRow } from '../../types/platform';
import { Layers, MapPin, Radar } from 'lucide-react';

export interface ExistingMapOutlet {
  id: number;
  code: string;
  name: string;
  city: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  status: string;
  mature_daily_tx: number;
  base_aov_idr: number;
  delivery_radius_km: number;
}

interface OutletLocationGoogleMapProps {
  existingOutlets: ExistingMapOutlet[];
  proposedSites: ProposedOutletRow[];
  rankings: PipelineRankingRow[];
  selectedSiteId: number | null;
  onSelectSite: (siteId: number) => void;
  showCatchmentCircles: boolean;
  darkMode?: boolean;
}

interface CircleSpec {
  id: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  strokeColor: string;
  fillColor: string;
  fillOpacity: number;
}

function CatchmentCirclesLayer({ circles }: { circles: CircleSpec[] }) {
  const map = useMap();
  const circleRefs = useRef<google.maps.Circle[]>([]);
  const serialized = useMemo(() => JSON.stringify(circles), [circles]);

  useEffect(() => {
    circleRefs.current.forEach((c) => c.setMap(null));
    circleRefs.current = [];
    const g = (globalThis as unknown as { google?: typeof google }).google;
    if (!map || !g?.maps?.Circle) return;

    const specs = JSON.parse(serialized) as CircleSpec[];
    circleRefs.current = specs.map(
      (spec) =>
        new g.maps.Circle({
          map,
          center: { lat: spec.lat, lng: spec.lng },
          radius: spec.radiusMeters,
          strokeColor: spec.strokeColor,
          strokeOpacity: 0.75,
          strokeWeight: 1.5,
          fillColor: spec.fillColor,
          fillOpacity: spec.fillOpacity,
          clickable: false,
        })
    );

    return () => {
      circleRefs.current.forEach((c) => c.setMap(null));
      circleRefs.current = [];
    };
  }, [map, serialized]);

  return null;
}

function MapViewportRecenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);
  return null;
}

const APPROVAL_PIN_COLORS: Record<string, { bg: string; border: string; glyph: string }> = {
  APPROVED: { bg: '#059669', border: '#064e3b', glyph: '#ffffff' },
  MANAGEMENT_APPROVED: { bg: '#0284c7', border: '#0c4a6e', glyph: '#ffffff' },
  FINANCE_APPROVED: { bg: '#2563eb', border: '#1e3a8a', glyph: '#ffffff' },
  UNDER_REVIEW: { bg: '#d97706', border: '#78350f', glyph: '#ffffff' },
  DRAFT: { bg: '#475569', border: '#1e293b', glyph: '#ffffff' },
  REJECTED: { bg: '#dc2626', border: '#7f1d1d', glyph: '#ffffff' },
};

export function OutletLocationGoogleMap({
  existingOutlets,
  proposedSites,
  rankings,
  selectedSiteId,
  onSelectSite,
  showCatchmentCircles,
  darkMode = false,
}: OutletLocationGoogleMapProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
  const hasRealKey = Boolean(apiKey && !apiKey.includes('MY_GOOGLE_MAPS_API_KEY'));

  const [viewMode, setViewMode] = useState<'google' | 'schematic'>(hasRealKey ? 'google' : 'schematic');
  const [mapsQuotaHit, setMapsQuotaHit] = useState(false);
  const [activeInfoKey, setActiveInfoKey] = useState<string | null>(null);

  useEffect(() => {
    const onQuota = () => {
      setMapsQuotaHit(true);
      setViewMode('schematic');
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const rankingBySiteId: Record<number, PipelineRankingRow> = {};
  for (const r of rankings) {
    rankingBySiteId[r.id] = r;
  }

  const selectedSite = proposedSites.find((s) => s.id === selectedSiteId) ?? proposedSites[0] ?? null;
  const centerLat = selectedSite?.latitude ?? existingOutlets[0]?.latitude ?? -6.2297;
  const centerLng = selectedSite?.longitude ?? existingOutlets[0]?.longitude ?? 106.8295;

  const catchmentCircles: CircleSpec[] = showCatchmentCircles
    ? [
        ...existingOutlets.map((eo) => ({
          id: `existing-${eo.id}`,
          lat: eo.latitude,
          lng: eo.longitude,
          radiusMeters: (eo.delivery_radius_km || 4) * 1000,
          strokeColor: '#0f172a',
          fillColor: '#64748b',
          fillOpacity: 0.08,
        })),
        ...proposedSites.map((s) => ({
          id: `proposed-${s.id}`,
          lat: s.latitude,
          lng: s.longitude,
          radiusMeters: (s.delivery_radius_km || 4) * 1000,
          strokeColor: s.id === selectedSite?.id ? '#1d4ed8' : '#059669',
          fillColor: s.id === selectedSite?.id ? '#3b82f6' : '#10b981',
          fillOpacity: s.id === selectedSite?.id ? 0.16 : 0.07,
        })),
      ]
    : [];

  const activeExisting = activeInfoKey?.startsWith('existing:')
    ? existingOutlets.find((o) => `existing:${o.id}` === activeInfoKey) ?? null
    : null;
  const activeProposed = activeInfoKey?.startsWith('proposed:')
    ? proposedSites.find((s) => `proposed:${s.id}` === activeInfoKey) ?? null
    : null;

  // ECharts Geospatial Scatter fallback / schematic mode
  const allLats = [...existingOutlets.map((o) => o.latitude), ...proposedSites.map((s) => s.latitude)];
  const allLngs = [...existingOutlets.map((o) => o.longitude), ...proposedSites.map((s) => s.longitude)];
  const minLat = allLats.length ? Math.min(...allLats) - 0.03 : -6.35;
  const maxLat = allLats.length ? Math.max(...allLats) + 0.03 : -6.12;
  const minLng = allLngs.length ? Math.min(...allLngs) - 0.04 : 106.65;
  const maxLng = allLngs.length ? Math.max(...allLngs) + 0.04 : 107.0;

  const schematicChartOption = {
    tooltip: {
      trigger: 'item' as const,
      formatter: (p: unknown) => {
        const m = (p as { data?: { meta?: Record<string, string | number> } })?.data?.meta;
        if (!m) return '';
        return `<div class="text-xs space-y-0.5">
          <div><b>${m.code} · ${m.name}</b></div>
          <div>Type: ${m.kind} · Status: ${m.status}</div>
          <div>Coords: ${m.lat}, ${m.lng}</div>
          ${m.npv ? `<div>NPV: ${m.npv} · IRR: ${m.irr}%</div>` : ''}
          ${m.rent ? `<div>Rent/Mo: ${m.rent}</div>` : ''}
        </div>`;
      },
    },
    legend: { top: 0, textStyle: { fontSize: 11 } },
    grid: { left: 60, right: 24, top: 38, bottom: 42 },
    xAxis: {
      type: 'value' as const,
      name: 'Longitude (°E)',
      min: Number(minLng.toFixed(3)),
      max: Number(maxLng.toFixed(3)),
      axisLabel: { fontSize: 10 },
    },
    yAxis: {
      type: 'value' as const,
      name: 'Latitude (°S)',
      min: Number(minLat.toFixed(3)),
      max: Number(maxLat.toFixed(3)),
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        name: 'Existing Live Outlets',
        type: 'scatter' as const,
        symbolSize: 18,
        itemStyle: { color: '#0f172a', borderColor: '#38bdf8', borderWidth: 2 },
        label: {
          show: true,
          position: 'top' as const,
          formatter: (p: unknown) => (p as { data?: { meta?: { code?: string } } })?.data?.meta?.code ?? '',
          fontSize: 10,
        },
        data: existingOutlets.map((eo) => ({
          value: [eo.longitude, eo.latitude],
          meta: {
            code: eo.code,
            name: eo.name,
            kind: 'LIVE OUTLET',
            status: eo.status,
            lat: eo.latitude.toFixed(4),
            lng: eo.longitude.toFixed(4),
          },
        })),
      },
      {
        name: 'Proposed Expansion Sites',
        type: 'effectScatter' as const,
        symbolSize: (val: number[]) => (val[2] ? 22 : 15),
        rippleEffect: { scale: 2.2, brushType: 'stroke' as const },
        itemStyle: { color: '#1d4ed8', borderColor: '#ffffff', borderWidth: 2 },
        label: {
          show: true,
          position: 'bottom' as const,
          formatter: (p: unknown) => (p as { data?: { meta?: { code?: string } } })?.data?.meta?.code ?? '',
          fontSize: 10,
        },
        data: proposedSites.map((s) => {
          const r = rankingBySiteId[s.id];
          return {
            value: [s.longitude, s.latitude, s.id === selectedSite?.id ? 1 : 0],
            meta: {
              code: s.code,
              name: s.name,
              kind: s.data_verification_status,
              status: s.approval_status,
              lat: s.latitude.toFixed(4),
              lng: s.longitude.toFixed(4),
              npv: r ? formatIDR(r.npvIdr, true) : '',
              irr: r ? r.irrPct : '',
              rent: formatIDR(s.rent_idr_monthly, true),
            },
          };
        }),
      },
    ],
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-200 border border-sky-400" />
            Existing Live Outlets ({existingOutlets.length})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Approved Proposed
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
            Finance / Mgmt Review
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
            Draft
          </span>
        </div>

        <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
          {hasRealKey && !mapsQuotaHit && (
            <button
              type="button"
              onClick={() => setViewMode('google')}
              className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
                viewMode === 'google'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <MapPin className="w-3 h-3" aria-hidden="true" /> Google Maps Live
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewMode('schematic')}
            className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap ${
              viewMode === 'schematic'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Radar className="w-3 h-3" aria-hidden="true" /> Coordinate Catchment Grid
          </button>
        </div>
      </div>

      {viewMode === 'google' && hasRealKey && !mapsQuotaHit ? (
        <div className="w-full h-[460px] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 relative">
          <APIProvider apiKey={apiKey} language="id" region="ID">
            <GoogleMapCanvas
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: centerLat, lng: centerLng }}
              defaultZoom={11}
              gestureHandling="greedy"
              disableDefaultUI={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <MapViewportRecenter lat={centerLat} lng={centerLng} />
              <CatchmentCirclesLayer circles={catchmentCircles} />

              {existingOutlets.map((eo) => (
                <AdvancedMarker
                  key={`eo-${eo.id}`}
                  position={{ lat: eo.latitude, lng: eo.longitude }}
                  title={`${eo.code} · ${eo.name}`}
                  onClick={() => setActiveInfoKey(`existing:${eo.id}`)}
                >
                  <Pin background="#0f172a" borderColor="#38bdf8" glyphColor="#ffffff" />
                </AdvancedMarker>
              ))}

              {proposedSites.map((site) => {
                const pinStyle = APPROVAL_PIN_COLORS[site.approval_status] ?? APPROVAL_PIN_COLORS.DRAFT;
                const isSelected = site.id === selectedSite?.id;
                return (
                  <AdvancedMarker
                    key={`prop-${site.id}`}
                    position={{ lat: site.latitude, lng: site.longitude }}
                    title={`${site.code} · ${site.name}`}
                    zIndex={isSelected ? 40 : 20}
                    onClick={() => {
                      onSelectSite(site.id);
                      setActiveInfoKey(`proposed:${site.id}`);
                    }}
                  >
                    <Pin
                      background={pinStyle.bg}
                      borderColor={isSelected ? '#facc15' : pinStyle.border}
                      glyphColor={pinStyle.glyph}
                      scale={isSelected ? 1.2 : 1.0}
                    />
                  </AdvancedMarker>
                );
              })}

              {activeExisting && (
                <InfoWindow
                  position={{ lat: activeExisting.latitude, lng: activeExisting.longitude }}
                  onCloseClick={() => setActiveInfoKey(null)}
                >
                  <div className="text-xs text-slate-900 space-y-1 max-w-[230px]">
                    <div className="font-semibold">
                      {activeExisting.code} · {activeExisting.name}
                    </div>
                    <div className="text-[11px] text-slate-600">{activeExisting.address}</div>
                    <div className="font-mono text-[11px]">
                      Status: {activeExisting.status} · Radius: {activeExisting.delivery_radius_km} km
                    </div>
                    <div className="font-mono text-[11px]">
                      Mature Tx/Day: {activeExisting.mature_daily_tx} · AOV: {formatIDR(activeExisting.base_aov_idr)}
                    </div>
                  </div>
                </InfoWindow>
              )}

              {activeProposed && (
                <InfoWindow
                  position={{ lat: activeProposed.latitude, lng: activeProposed.longitude }}
                  onCloseClick={() => setActiveInfoKey(null)}
                >
                  <div className="text-xs text-slate-900 space-y-1 max-w-[250px]">
                    <div className="font-semibold">
                      {activeProposed.code} · {activeProposed.name}
                    </div>
                    <div className="text-[11px] text-slate-600">{activeProposed.address}</div>
                    <div className="font-mono text-[11px]">
                      {activeProposed.approval_status} ·{' '}
                      {activeProposed.data_verification_status === 'VERIFIED_EXTERNAL' ? 'Verified Ext' : 'Manual Est.'}
                    </div>
                    {rankingBySiteId[activeProposed.id] && (
                      <div className="font-mono text-[11px] pt-0.5 border-t border-slate-200">
                        NPV: {formatIDR(rankingBySiteId[activeProposed.id].npvIdr, true)} · IRR:{' '}
                        {formatPct(rankingBySiteId[activeProposed.id].irrPct)} · Nearest:{' '}
                        {rankingBySiteId[activeProposed.id].nearestOutletKm} km
                      </div>
                    )}
                    <div className="text-[11px] text-slate-600">
                      Rent: {formatIDR(activeProposed.rent_idr_monthly, true)}/mo · Traffic:{' '}
                      {activeProposed.estimated_foot_traffic_daily.toLocaleString()}/day
                    </div>
                  </div>
                </InfoWindow>
              )}
            </GoogleMapCanvas>
          </APIProvider>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
              Geospatial Coordinate Catchment Projection (Latitude / Longitude Grid)
            </span>
            {!hasRealKey && <span>Maps API key inactive — displaying coordinate grid projection</span>}
          </div>
          <EChartBox
            option={schematicChartOption}
            height={420}
            darkMode={darkMode}
            ariaLabel="Interactive scatter plot mapping existing live outlets and proposed expansion sites by latitude and longitude"
            isEmpty={existingOutlets.length === 0 && proposedSites.length === 0}
          />
        </div>
      )}
    </div>
  );
}
