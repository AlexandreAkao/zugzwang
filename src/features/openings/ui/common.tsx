import { Link } from 'react-router-dom';
import { paths } from '../../../lib/paths.ts';
import { useLocale, useMessages, type LocalizedText } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { openingsMessages } from '../messages.ts';
import { sideLabel, statusLabel, type LineStatus } from '../model/format.ts';
import type { Side } from '../model/types.ts';
import { dText } from './notation.ts';

export function ProgressBar({ value, total, className, label }: { value: number; total: number; className?: string; label?: string }) {
  const m = useMessages(openingsMessages).common;
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className={cn('w-full', className)}>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={value}
        aria-label={label ?? m.progress}
      >
        <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SideBadge({ side }: { side: Side }) {
  const locale = useLocale();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium',
        side === 'white' ? 'bg-neutral-100 text-neutral-900' : 'bg-neutral-900 text-neutral-100 ring-1 ring-zinc-600',
      )}
    >
      <span aria-hidden>{side === 'white' ? '♔' : '♚'}</span>
      {sideLabel(side, locale)}
    </span>
  );
}

const STATUS_STYLE: Record<LineStatus, string> = {
  nova: 'bg-zinc-800 text-zinc-300',
  aprendendo: 'bg-amber-500/15 text-amber-300',
  revisar: 'bg-sky-500/15 text-sky-300',
  'em-dia': 'bg-accent-500/15 text-accent-300',
};

export function StatusBadge({ status }: { status: LineStatus }) {
  const locale = useLocale();
  return (
    <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', STATUS_STYLE[status])}>{statusLabel(status, locale)}</span>
  );
}

export function AnalyzeLink({ fen, className }: { fen: string; className?: string }) {
  const m = useMessages(openingsMessages).common;
  return (
    <Link to={paths.analysis({ fen })} className={cn('text-sm text-accent-400 hover:underline', className)}>
      {m.analyze}
    </Link>
  );
}

export function BackLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="mb-3 inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200">
      ← {children}
    </Link>
  );
}

export function CommentBox({
  title,
  text,
  tone = 'neutral',
}: {
  title: string;
  text: LocalizedText | string;
  tone?: 'neutral' | 'good' | 'bad' | 'info';
}) {
  const locale = useLocale();
  const tones = {
    neutral: 'border-zinc-800 bg-zinc-900/60',
    good: 'border-accent-500/40 bg-accent-500/10',
    bad: 'border-red-500/40 bg-red-500/10',
    info: 'border-sky-500/40 bg-sky-500/10',
  } as const;
  return (
    <div className={cn('rounded-lg border p-3 text-sm', tones[tone])}>
      <p className="mb-1 text-xs font-semibold text-zinc-400">{title}</p>
      <p className="leading-relaxed text-zinc-200">{dText(text, locale)}</p>
    </div>
  );
}
