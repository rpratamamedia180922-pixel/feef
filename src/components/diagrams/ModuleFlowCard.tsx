import { useState } from 'react';
import { ChevronDown, ChevronUp, GitBranch } from 'lucide-react';
import type { NavModuleId } from '../../types/platform';
import { getModuleFlow } from '../../lib/moduleFlows';
import { WorkflowDiagram } from './WorkflowDiagram';

export function ModuleFlowCard({ moduleId }: { moduleId: NavModuleId }) {
  const [open, setOpen] = useState(true);
  const flow = getModuleFlow(moduleId);

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mb-2 inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        aria-expanded={open}
        aria-controls={`module-flow-${moduleId}`}
      >
        <GitBranch className="h-3.5 w-3.5 text-[#0070f2]" aria-hidden="true" />
        <span>{open ? 'Sembunyikan alur proses' : 'Tampilkan alur proses'}</span>
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div id={`module-flow-${moduleId}`}>
          <WorkflowDiagram title={flow.title} subtitle={flow.subtitle} steps={flow.steps} />
        </div>
      )}
    </div>
  );
}
