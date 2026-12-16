import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { SectionTitle } from './SectionTitle.tsx';

export interface CardProps {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  variant?: 'default' | 'inset';
  padding?: 'sm' | 'md';
  as?: 'section' | 'div';
  className?: string;
  children: ReactNode;
}

export function Card({
  title,
  description,
  actions,
  variant = 'default',
  padding = 'md',
  as: Tag = 'section',
  className,
  children,
}: CardProps) {
  return (
    <Tag
      className={cn(
        'rounded-card',
        variant === 'default' ? 'border border-line bg-surface' : 'bg-surface-2',
        padding === 'sm' ? 'p-3' : 'p-4',
        className,
      )}
    >
      {(title || description || actions) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <SectionTitle>{title}</SectionTitle>}
            {description && <p className="text-fg-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}
