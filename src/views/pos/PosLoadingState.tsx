export function PosLoadingState() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading point of sale" className="space-y-4">
      <span className="sr-only">Loading point of sale...</span>
      <div className="h-10 w-64 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
      <div className="h-96 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
    </div>
  );
}
