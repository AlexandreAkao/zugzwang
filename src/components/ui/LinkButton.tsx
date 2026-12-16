import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';
import { BUTTON_BASE, BUTTON_VARIANTS, type ButtonVariant } from './buttonClasses.ts';

export interface LinkButtonProps {
  to: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  title?: string;
  className?: string;
  children: ReactNode;
}

/** A router link that looks like the Button of the same variant and size. */
export function LinkButton({ to, variant = 'secondary', size = 'md', icon: Icon, title, className, children }: LinkButtonProps) {
  return (
    <Link
      to={to}
      title={title}
      className={cn(
        BUTTON_BASE,
        'text-sm',
        // As in Button: the link variant sizes itself.
        variant !== 'link' && (size === 'sm' ? 'h-8 px-3' : 'h-10 px-4'),
        BUTTON_VARIANTS[variant],
        className,
      )}
    >
      {Icon && <Icon size={16} aria-hidden="true" className="shrink-0" />}
      {children}
    </Link>
  );
}
