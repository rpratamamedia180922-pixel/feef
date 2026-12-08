import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Moon, Search, Sun, X } from 'lucide-react';
import type { CalcVersion, NavModuleId, ScenarioType } from '../types/platform';

export interface CommandPaletteNavItem {
  id: NavModuleId;
  label: string;
  group: string;
  keywords?: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: CommandPaletteNavItem[];
  activeNav: NavModuleId;
  onSelectNav: (id: NavModuleId) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  version: CalcVersion;
  onSetVersion: (v: CalcVersion) => void;
  scenario: ScenarioType;
  onSetScenario: (s: ScenarioType) => void;
}

interface ActionEntry {
  key: string;
  label: string;
  category: string;
  hint?: string;
  active?: boolean;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  navItems,
  activeNav,
  onSelectNav,
  darkMode,
  onToggleDarkMode,
  version,
  onSetVersion,
  scenario,
  onSetScenario,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const actions = useMemo<ActionEntry[]>(() => {
    const navActions: ActionEntry[] = navItems.map((item) => ({
      key: `nav-${item.id}`,
      label: item.label,
      category: item.group,
      hint: activeNav === item.id ? 'Current view' : 'Jump to module',
      active: activeNav === item.id,
      run: () => {
        onSelectNav(item.id);
        onClose();
      },
    }));

    const systemActions: ActionEntry[] = [
      {
        key: 'theme-toggle',
        label: darkMode ? 'Switch to Light Workspace Theme' : 'Switch to Dark Workspace Theme',
        category: 'Workspace Controls',
        hint: 'Appearance',
        run: () => {
          onToggleDarkMode();
          onClose();
        },
      },
      {
        key: 'ver-original',
        label: 'Use Calculation Version: Original (vA)',
        category: 'Workspace Controls',
        hint: version === 'ORIGINAL' ? 'Active' : 'Switch',
        active: version === 'ORIGINAL',
        run: () => {
          onSetVersion('ORIGINAL');
          onClose();
        },
      },
      {
        key: 'ver-improved',
        label: 'Use Calculation Version: Improved (vB)',
        category: 'Workspace Controls',
        hint: version === 'IMPROVED' ? 'Active' : 'Switch',
        active: version === 'IMPROVED',
        run: () => {
          onSetVersion('IMPROVED');
          onClose();
        },
      },
      ...(['BASE', 'UPSIDE', 'DOWNSIDE', 'STRESS', 'CUSTOM'] as ScenarioType[]).map((s) => ({
        key: `scen-${s}`,
        label: `Activate ${s} Financial Scenario`,
        category: 'Scenario Controls',
        hint: scenario === s ? 'Active' : 'Switch',
        active: scenario === s,
        run: () => {
          onSetScenario(s);
          onClose();
        },
      })),
    ];

    const all = [...navActions, ...systemActions];
    if (!query.trim()) return all;
    const q = query.trim().toLowerCase();
    return all.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.hint && a.hint.toLowerCase().includes(q))
    );
  }, [
    navItems,
    activeNav,
    darkMode,
    version,
    scenario,
    query,
    onSelectNav,
    onClose,
    onToggleDarkMode,
    onSetVersion,
    onSetScenario,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (actions.length ? (i + 1) % actions.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (actions.length ? (i - 1 + actions.length) % actions.length : 0));
      } else if (e.key === 'Enter' && actions[selectedIdx]) {
        e.preventDefault();
        actions[selectedIdx].run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, actions, selectedIdx, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-start justify-center pt-[12vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick navigation and workspace commands"
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search modules, scenarios, or commands"
            placeholder="Jump to module, scenario, or command..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5" role="listbox">
          {actions.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching modules or commands found.
            </div>
          ) : (
            actions.map((entry, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={entry.key}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={entry.run}
                  className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate flex items-center gap-2">
                      {entry.key === 'theme-toggle' &&
                        (darkMode ? <Sun className="w-3.5 h-3.5 shrink-0" /> : <Moon className="w-3.5 h-3.5 shrink-0" />)}
                      <span>{entry.label}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{entry.category}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                    {entry.hint && <span>{entry.hint}</span>}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Use ↑ ↓ arrows and Enter to execute</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
}
