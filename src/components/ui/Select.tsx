import { useId, type SelectHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.ts';
import { ChevronDownIcon } from './icons.ts';

// Every Select needs an accessible name: a visible label, or an aria-label / aria-labelledby.
type SelectName =
  | { label: string }
  | { label?: undefined; 'aria-label': string }
  | { label?: undefined; 'aria-labelledby': string };

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'aria-label' | 'aria-labelledby'> & {
  controlSize?: 'sm' | 'md';
  className?: string;
} & SelectName;

const SIZES = { sm: 'h-8 px-2 text-sm', md: 'h-10 px-3 text-sm' };

export function Select({ label, controlSize = 'md', className, id, children, ...rest }: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label && (
        <label htmlFor={selectId} className="text-sm text-fg-muted">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={cn(
            'w-full appearance-none rounded-control border border-line bg-surface pr-8 text-fg focus:border-line-strong disabled:cursor-not-allowed disabled:opacity-50',
            SIZES[controlSize],
          )}
          {...rest}
        >
          {children}
        </select>
        <ChevronDownIcon size={16} aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted" />
      </div>
    </div>
  );
}
