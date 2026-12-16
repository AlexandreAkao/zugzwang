import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

export interface SectionTitleProps {
  as?: 'h2' | 'h3';
  id?: string;
  className?: string;
  children: ReactNode;
}

/** A section's 15px semibold heading: a card's title, a panel section's, a part of a page. */
export function SectionTitle({ as: Tag = 'h2', id, className, children }: SectionTitleProps) {
  return (
    <Tag id={id} className={cn('text-[15px] font-semibold text-fg', className)}>
      {children}
    </Tag>
  );
}
