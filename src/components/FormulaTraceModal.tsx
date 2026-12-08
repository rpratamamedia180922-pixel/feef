import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatIDR, formatNum, formatPct } from '../lib/formatters';
import type { CalcVersion, FormulaTraceNode, FormulaTraceResponse, ScenarioType } from '../types/platform';
import { Calculator, X } from 'lucide-react';

interface FormulaTraceModalProps {
  open: boolean;
  onClose: () => void;
  version: CalcVersion;
  scenario: ScenarioType;
  outletId?: number | null;
  initialKey?: string;
}

export function FormulaTraceModal({
  open,
  onClose,
  version,
  scenario,
  outletId,
  initialKey,
}: FormulaTraceModalProps) {
  const [traceData, setTraceData] = useState<FormulaTraceResponse | null>(null);
  const [selectedKey, setSelectedKey] = useState<string>(initialKey || 'NET_REVENUE');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialKey) setSelectedKey(initialKey);
    setLoading(true);
    apiFetch<FormulaTraceResponse>(
      `/api/v1/models/trace?version=${version}&scenario=${scenario}${outletId ? `&outletId=${outletId}` : ''}`
    )
      .then((res) => {
        setTraceData(res);
        if (!initialKey && res.traces.length > 0) setSelectedKey(res.traces[0].traceKey);
      })
      .finally(() => setLoading(false));
  }, [open, version, scenario, outletId, initialKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeTrace: FormulaTraceNode | undefined =
    traceData?.traces.find((t) => t.traceKey === selectedKey) ?? traceData?.traces[0];

  const formatMetricVal = (val: number, unit: string) => {
    if (unit === 'IDR') return formatIDR(val, true);
    if (unit === '%') return formatPct(val, 2);
    return `${formatNum(val, 0)} ${unit}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trace-modal-title"
        className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h2 id="trace-modal-title" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Calculation Formula Traceability & Audit Inspector
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Active Engine: {version} · Scenario: {scenario} · Source-Linked Governance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close formula traceability inspector"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 flex-1 min-h-0 overflow-hidden">
          <div className="border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 overflow-y-auto p-2 space-y-1 bg-slate-50/70 dark:bg-slate-950/50">
            {traceData?.traces.map((t) => (
              <button
                key={t.traceKey}
                type="button"
                onClick={() => setSelectedKey(t.traceKey)}
                className={`w-full text-left px-3 py-2 rounded-md text-xs transition-colors ${
                  activeTrace?.traceKey === t.traceKey
                    ? 'bg-blue-700 text-white font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <div className="font-mono text-[10px] opacity-80">{t.formulaId}</div>
                <div className="truncate">{t.metricName}</div>
              </button>
            ))}
          </div>

          <div className="md:col-span-2 p-5 overflow-y-auto space-y-4 text-xs">
            {loading || !activeTrace ? (
              <div className="py-8 text-center text-slate-500">Loading live calculation trace...</div>
            ) : (
              <>
                <div>
                  <div className="text-[11px] font-mono text-blue-700 dark:text-blue-400">
                    {activeTrace.formulaId} · {activeTrace.worksheetRef}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    {activeTrace.metricName}
                  </h3>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Scope: {activeTrace.periodScope} · Evaluated {new Date(activeTrace.calculatedAt).toLocaleTimeString()}
                  </div>
                </div>

                <div className="p-3 rounded-md bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto">
                  {activeTrace.expression}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Original (vA)</div>
                    <div className="font-mono tabular-nums font-semibold text-sm mt-0.5">
                      {formatMetricVal(activeTrace.originalValue, activeTrace.unit)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20">
                    <div className="text-[11px] text-blue-700 dark:text-blue-300">Improved (vB)</div>
                    <div className="font-mono tabular-nums font-semibold text-sm mt-0.5">
                      {formatMetricVal(activeTrace.improvedValue, activeTrace.unit)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Delta (vB − vA)</div>
                    <div className="font-mono tabular-nums font-semibold text-sm mt-0.5">
                      {activeTrace.deltaValue >= 0 ? '+' : ''}
                      {formatMetricVal(activeTrace.deltaValue, activeTrace.unit)}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-slate-900 dark:text-white mb-1.5">Input Dependencies</div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                    {activeTrace.inputs.map((inp) => (
                      <div key={inp.label} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-800 dark:text-slate-200">{inp.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{inp.source}</div>
                        </div>
                        <div className="font-mono tabular-nums font-semibold">{inp.value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-white">Methodology Note: </span>
                  {activeTrace.methodologyDiff}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
