import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export interface FeedbackBoxProps {
  tone: 'success' | 'danger' | 'warning' | 'info' | 'neutral';
  title?: ReactNode;
  icon?: LucideIcon;
  /** ARIA role for the box. Defaults to `alert` for danger, `status` otherwise. */
  role?: 'alert' | 'status';
  actions?: ReactNode;
  size?: 'md' | 'lg';
  className?: string;
  children?: ReactNode;
}

const ROOT_TONE: Record<FeedbackBoxProps['tone'], string> = {
  success: 'border-success bg-success-soft',
  danger: 'border-danger bg-danger-soft',
  warning: 'border-warning bg-warning-soft',
  info: 'border-info bg-info-soft',
  neutral: 'border-line-strong bg-surface-2',
};

const TITLE_TONE: Record<FeedbackBoxProps['tone'], string> = {
  success: 'text-success',
  danger: 'text-danger',
  warning: 'text-warning',
  info: 'text-info',
  neutral: 'text-fg',
};

export function FeedbackBox({
  tone,
  title,
  icon: Icon,
  role,
  actions,
  size = 'md',
  className,
  children,
}: FeedbackBoxProps) {
  const isLarge = size === 'lg';
  const iconSize = isLarge ? 20 : 16;
  return (
    <div
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
      className={cn(
        'rounded-control border-l-[3px]',
        ROOT_TONE[tone],
        isLarge ? 'p-4 text-reading' : 'px-3 py-2 text-sm',
        className,
      )}
    >
      <div className="flex items-start gap-2">
        {Icon && (
          <Icon
            size={iconSize}
            aria-hidden="true"
            className={cn('mt-0.5 shrink-0', TITLE_TONE[tone])}
          />
        )}
        <div className="min-w-0 flex-1">
          {title && <p className={cn('font-semibold', TITLE_TONE[tone])}>{title}</p>}
          {children && <div>{children}</div>}
          {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
