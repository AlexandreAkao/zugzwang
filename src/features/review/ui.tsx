import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui.tsx';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { outcomeFor, outcomeLabel } from './format.ts';
import { ClassGlyph } from './ClassGlyph.tsx';
import { CLASS_COLOR, CLASS_TEXT, LABELS } from './labels.ts';
import { GAME } from './messages.ts';
import { MOVE_CLASSES, type Color, type MoveClass } from './types.ts';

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
        variant === 'ghost' && 'text-zinc-300 hover:bg-zinc-800 hover:text-fg',
        variant === 'secondary' && 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700',
        variant === 'primary' && 'bg-accent-500 text-accent-fg hover:bg-accent-hover',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** The tab's description, at the top of its body under the games area's header. */
export function TabIntro({ children }: { children: ReactNode }) {
  return <p className="mb-4 text-fg-muted">{children}</p>;
}

/** "1-0 · Vitória" / "1-0 · Win" badge from the user's point of view. */
export function ResultBadge({ result, color }: { result: string; color: Color | null }) {
  const locale = useLocale();
  const o = outcomeFor(result, color);
  const label = outcomeLabel(o, locale);
  return (
    <Badge tone={o === 'win' ? 'success' : o === 'loss' ? 'danger' : 'neutral'}>
      {result === '1/2-1/2' ? '½-½' : result}
      {label && <span>· {label}</span>}
    </Badge>
  );
}

/** Classes of a text field in this feature. */
export const INPUT_CLASS =
  'h-10 w-full rounded-control border border-line bg-surface px-3 text-sm text-fg placeholder:text-fg-muted focus:border-line-strong';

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

/** Filled pill of a move class: its glyph and label (or `children`) in the class colour. */
export function ClassBadge({ cls, children, className }: { cls: MoveClass; children?: ReactNode; className?: string }) {
  const l = useMessages(LABELS);
  return (
    <span
      className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', className)}
      style={{ backgroundColor: CLASS_COLOR[cls], color: 'var(--zz-class-fg)' }}
    >
      <ClassGlyph cls={cls} />
      {children ?? l.classLabel[cls]}
    </span>
  );
}

/** Class glyph in its color, fixed width so labels line up. */
export function ClassIcon({ cls, className }: { cls: MoveClass; className?: string }) {
  return (
    <span className={cn('inline-block w-6 text-center font-bold', className)} style={{ color: CLASS_TEXT[cls] }} aria-hidden>
      <ClassGlyph cls={cls} />
    </span>
  );
}

/** Legend of every class with its meaning (tooltip). */
export function ClassLegend() {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  return (
    <div className="mt-2 text-xs text-fg-muted" aria-label={t.legend}>
      {MOVE_CLASSES.map((c) => (
        <span key={c} className="mr-3 inline-block whitespace-nowrap" title={l.classHelp[c]}>
          <span className="font-bold" style={{ color: CLASS_TEXT[c] }}>
            <ClassGlyph cls={c} />
          </span>{' '}
          {l.classLabel[c]}
        </span>
      ))}
    </div>
  );
}
