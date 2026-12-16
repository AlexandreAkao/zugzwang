import { useId, type ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export interface StatProps {
  label: string;
  value: ReactNode;
  tone?: 'neutral' | 'success' | 'danger' | 'accent';
  hint?: ReactNode;
  icon?: LucideIcon;
  /** `inset` sits inside a card: surface-2 fill, no border, tighter padding. */
  variant?: 'default' | 'inset';
  /** Compact padding and value on phones, for a row of three; only the `default` variant. */
  dense?: boolean;
  className?: string;
}

const VALUE_TONE: Record<NonNullable<StatProps['tone']>, string> = {
  neutral: 'text-fg',
  success: 'text-success',
  danger: 'text-danger-text',
  accent: 'text-accent-text',
};

const VARIANT_CLASSES: Record<NonNullable<StatProps['variant']>, string> = {
  default: 'border border-line bg-surface p-4',
  inset: 'bg-surface-2 p-3',
};
const DENSE_CLASSES = 'border border-line bg-surface p-3 sm:p-4';

export function Stat({
  label,
  value,
  tone = 'neutral',
  hint,
  icon: Icon,
  variant = 'default',
  dense = false,
  className,
}: StatProps) {
  const compact = dense && variant === 'default';
  const labelId = useId();
  return (
    // A group named by its label, so a screen reader reads the value with what it measures.
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn('rounded-card', compact ? DENSE_CLASSES : VARIANT_CLASSES[variant], className)}
    >
      <div className="flex items-center gap-1.5">
        {Icon && <Icon size={14} aria-hidden="true" className="text-fg-muted" />}
        <span id={labelId} className="text-label font-semibold uppercase tracking-wide text-fg-muted">
          {label}
        </span>
      </div>
      <span
        className={cn(
          'block font-semibold tabular-nums',
          compact ? 'text-xl sm:text-2xl' : 'text-2xl',
          VALUE_TONE[tone],
        )}
      >
        {value}
      </span>
      {hint != null && <div className="mt-1 block text-xs text-fg-muted">{hint}</div>}
    </div>
  );
}
