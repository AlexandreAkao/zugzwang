import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';
import { Spinner } from './Spinner.tsx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';

// Shared with IconButton.
export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors duration-150 disabled:cursor-not-allowed';

// Not a component, so Fast Refresh needs the opt-out.
// eslint-disable-next-line react-refresh/only-export-components
export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-50',
  secondary: 'border border-line bg-surface-2 text-fg hover:border-line-strong disabled:opacity-50',
  ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50',
  danger: 'border border-danger/30 bg-danger-soft text-danger hover:bg-danger hover:text-white disabled:opacity-50',
  link: 'h-auto px-0 text-accent-text underline-offset-4 hover:underline',
};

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
      {loading ? <Spinner size="sm" /> : Icon && <Icon size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}
