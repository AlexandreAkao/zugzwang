import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  /** The title's heading level. A page that is only an empty state uses `'h1'`. */
  titleAs?: 'h1' | 'h2' | 'h3';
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
  titleAs: Title = 'h3',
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
      <Title className={Title === 'h1' ? 'text-2xl font-semibold tracking-tight' : 'text-[15px] font-semibold'}>
        {title}
      </Title>
      {isShown(description) && <div className="max-w-md text-fg-muted">{description}</div>}
      {(isShown(action) || isShown(secondaryAction)) && (
        <div className="flex flex-wrap justify-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

/** A slot shows unless it is null, undefined or false, so a 0 is not dropped. */
function isShown(node: ReactNode) {
  return node !== null && node !== undefined && node !== false;
}
