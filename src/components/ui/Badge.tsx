import type { ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import type { LucideIcon } from './icons.ts';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'danger' | 'warning' | 'info';

export interface BadgeProps {
  tone?: BadgeTone;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  /** Arbitrary CSS colour (e.g. move-class colours from data). Overrides `tone`. */
  color?: string;
  className?: string;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-fg-muted',
  accent: 'bg-accent-soft text-accent-on-soft',
  success: 'bg-success-soft text-success-text',
  danger: 'bg-danger-soft text-danger-text',
  warning: 'bg-warning-soft text-warning-text',
  info: 'bg-info-soft text-info-text',
};

export function Badge({
  tone = 'neutral',
  size = 'md',
  icon: Icon,
  color,
  className,
  children,
}: BadgeProps) {
  const style = color
    ? { color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }
    : undefined;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full font-medium',
        size === 'sm' ? 'h-5 px-2 text-[11px]' : 'h-6 px-2.5 text-xs',
        !color && TONE_CLASSES[tone],
        className,
      )}
      style={style}
    >
      {Icon && <Icon size={size === 'sm' ? 12 : 14} aria-hidden="true" />}
      {children}
    </span>
  );
}
