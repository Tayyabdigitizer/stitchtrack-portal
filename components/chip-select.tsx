'use client';

import { cn } from '@/lib/utils';

interface ChipSelectProps {
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
  name: string;
  columns?: boolean;
}

export function ChipSelect({ options, selected, onToggle, name, columns }: ChipSelectProps) {
  return (
    <div
      className={cn('flex flex-wrap gap-2', columns && 'grid grid-cols-2 sm:grid-cols-3')}
      role="group"
      aria-label={name}
    >
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(option)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all active:scale-95',
              active
                ? 'border-brand-800 bg-brand-800 text-white shadow-sm'
                : 'border-brand-200 bg-white text-brand-900 hover:border-brand-600 hover:bg-brand-50'
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
