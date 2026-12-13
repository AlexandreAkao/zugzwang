import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-dashed border-line px-6 py-10 text-center',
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
