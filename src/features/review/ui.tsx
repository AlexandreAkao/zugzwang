import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLocale } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { outcomeFor, outcomeLabel } from './format.ts';
import type { Color } from './types.ts';

/** Router link styled like the shared ghost/secondary Button. */
export function LinkButton({
  to,
  children,
  variant = 'ghost',
  className,
}: {
  to: string;
  children: ReactNode;
  variant?: 'ghost' | 'secondary' | 'primary';
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex h-8 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
        variant === 'ghost' && 'text-zinc-300 hover:bg-zinc-800 hover:text-white',
        variant === 'secondary' && 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700',
        variant === 'primary' && 'bg-accent-500 text-zinc-950 hover:bg-accent-400',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** "1-0 · Vitória" / "1-0 · Win" badge from the user's point of view. */
export function ResultBadge({ result, color }: { result: string; color: Color | null }) {
  const locale = useLocale();
  const o = outcomeFor(result, color);
  const label = outcomeLabel(o, locale);
  const tone =
    o === 'win' ? 'bg-emerald-500/15 text-emerald-300' : o === 'loss' ? 'bg-red-500/15 text-red-300' : 'bg-zinc-700/60 text-zinc-300';
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', tone)}>
      {result === '1/2-1/2' ? '½-½' : result}
      {label && <span>· {label}</span>}
    </span>
  );
}

/** Small stat tile. */
export function StatTile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
      <div className="text-xs uppercase tracking-wide text-zinc-400">{label}</div>
      <div className={cn('mt-1 text-2xl font-semibold tabular-nums', tone === 'good' && 'text-emerald-300', tone === 'bad' && 'text-red-300')}>
        {value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}

/** Horizontal bar used by the insight lists. */
export function Bar({ value, max, color = '#ef4444' }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
      <div className="h-full rounded-full" style={{ width: `${value > 0 ? pct : 0}%`, backgroundColor: color }} />
    </div>
  );
}
