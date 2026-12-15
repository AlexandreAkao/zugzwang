import { cn } from '../../lib/cn.ts';

export interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: 'accent' | 'success' | 'danger' | 'warning' | 'info';
  'aria-label': string;
  showValue?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const FILL_TONE: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  accent: 'bg-accent',
  success: 'bg-success',
  danger: 'bg-danger',
  warning: 'bg-warning',
  info: 'bg-info',
};

/** Clamp to [0, max]; NaN and non-positive maxima collapse to 0. */
function clampValue(value: number, max: number): number {
  if (!(max > 0) || Number.isNaN(value)) return 0;
  return Math.min(Math.max(value, 0), max);
}

export function ProgressBar({
  value,
  max = 100,
  tone = 'accent',
  'aria-label': ariaLabel,
  showValue = false,
  size = 'md',
  className,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 0;
  const now = clampValue(value, safeMax);
  const pct = safeMax > 0 ? (now / safeMax) * 100 : 0;
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={now}
        className={cn(
          'flex-1 overflow-hidden rounded-full bg-surface-2',
          size === 'sm' ? 'h-1.5' : 'h-2.5',
        )}
      >
        <div className={cn('h-full rounded-full', FILL_TONE[tone])} style={{ width: `${pct}%` }} />
      </div>
      {showValue && <span className="tabular-nums text-xs text-fg-muted">{Math.round(pct)}%</span>}
    </div>
  );
}
