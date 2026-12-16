import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';
import { BUTTON_BASE, BUTTON_VARIANTS, type ButtonVariant } from './buttonClasses.ts';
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
      className={cn(
        BUTTON_BASE,
        'text-sm',
        // The link variant sizes itself; fixed height and padding would fight its `h-auto px-0`.
        variant !== 'link' && (size === 'sm' ? 'h-8 px-3' : 'h-10 px-4'),
        BUTTON_VARIANTS[variant],
        className,
      )}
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
