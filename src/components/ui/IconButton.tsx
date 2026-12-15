import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.ts';
import { BUTTON_BASE, BUTTON_VARIANTS } from './buttonClasses.ts';
import type { LucideIcon } from './icons.ts';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  icon: LucideIcon;
  /** The button shows only an icon, so its name lives here and is echoed in the tooltip. */
  'aria-label': string;
  variant?: 'ghost' | 'secondary' | 'primary' | 'danger';
  size?: 'sm' | 'md';
}

export function IconButton({
  icon: Icon,
  'aria-label': ariaLabel,
  variant = 'ghost',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={cn(BUTTON_BASE, size === 'sm' ? 'h-8 w-8' : 'h-10 w-10', 'px-0', BUTTON_VARIANTS[variant], className)}
      {...rest}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
