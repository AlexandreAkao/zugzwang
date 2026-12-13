import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export interface StatProps {
  label: string;
  value: ReactNode;
  tone?: 'neutral' | 'success' | 'danger' | 'accent';
  hint?: ReactNode;
  icon?: LucideIcon;
  className?: string;
}

const VALUE_TONE: Record<NonNullable<StatProps['tone']>, string> = {
  neutral: 'text-fg',
  success: 'text-success',
  danger: 'text-danger',
  accent: 'text-accent-text',
};

export function Stat({ label, value, tone = 'neutral', hint, icon: Icon, className }: StatProps) {
  return (
    <div className={cn('rounded-card border border-line bg-surface p-4', className)}>
      <div className="flex items-center gap-1.5">
        {Icon && <Icon size={14} aria-hidden="true" className="text-fg-muted" />}
        <span className="text-label font-semibold uppercase tracking-wide text-fg-muted">
          {label}
        </span>
      </div>
      <span className={cn('block text-2xl font-semibold tabular-nums', VALUE_TONE[tone])}>
        {value}
      </span>
      {hint && <span className="mt-1 block text-xs text-fg-muted">{hint}</span>}
    </div>
  );
}
