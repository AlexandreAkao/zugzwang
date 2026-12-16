import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';
import { buttonClass, type ButtonVariant } from './buttonClasses.ts';
import { Spinner } from './Spinner.tsx';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  loading = false,
  disabled,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonClass(variant, size), className)}
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {/* The label never wraps (BUTTON_VARIANTS), so the icon must not be what gives way. */}
      {loading ? <Spinner size="sm" className="shrink-0" /> : Icon && <Icon size={16} aria-hidden="true" className="shrink-0" />}
      {children}
    </button>
  );
}
