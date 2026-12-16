import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Check } from 'lucide-react';

type StatefulButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  selected: boolean;
  children: ReactNode;
};

export function StatefulButton({ selected, className = '', children, ...buttonProps }: StatefulButtonProps) {
  return (
    <button
      {...buttonProps}
      aria-pressed={selected}
      className={`feef-state-control ${className}`}
    >
      {children}
      {selected && (
        <Check
          aria-hidden="true"
          data-selection-indicator="true"
          className="w-3.5 h-3.5 shrink-0"
        />
      )}
    </button>
  );
}
