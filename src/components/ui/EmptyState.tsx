import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  /** Inside a card: no border of its own and less vertical padding. */
  bare?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  bare = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 px-6 text-center',
        bare ? 'py-6' : 'rounded-card border border-dashed border-line py-10',
        className,
      )}
    >
      {Icon && (
        <span className="rounded-full bg-surface-2 p-3 text-fg-muted">
          <Icon size={24} aria-hidden="true" />
        </span>
      )}
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {description && <div className="max-w-md text-fg-muted">{description}</div>}
      {(action || secondaryAction) && (
        <div className="flex flex-wrap justify-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
