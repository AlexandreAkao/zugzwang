import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';
import { buttonClass, type ButtonVariant } from './buttonClasses.ts';

export interface LinkButtonProps {
  to: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  title?: string;
  /** Replaces the text for screen readers; it must contain the text on the button. */
  'aria-label'?: string;
  className?: string;
  children: ReactNode;
}

/** A router link that looks like the Button of the same variant and size. */
export function LinkButton({ to, variant = 'secondary', size = 'md', icon: Icon, title, 'aria-label': label, className, children }: LinkButtonProps) {
  return (
    <Link
      to={to}
      title={title}
      aria-label={label}
      className={cn(buttonClass(variant, size), className)}
    >
      {Icon && <Icon size={16} aria-hidden="true" className="shrink-0" />}
      {children}
    </Link>
  );
}
