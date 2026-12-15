import { Link } from 'react-router-dom';
import { paths } from '../../../lib/paths.ts';
import { AnalyzeIcon, Badge, LinkButton, type BadgeTone } from '../../../components/ui.tsx';
import { useLocale, useMessages, type LocalizedText } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { openingsMessages } from '../messages.ts';
import { sideLabel, statusLabel, type LineStatus } from '../model/format.ts';
import type { Side } from '../model/types.ts';
import { dText } from './notation.ts';

/** Classes of the catalogue search field (the same field as the games area's `INPUT_CLASS`). */
export const SEARCH_CLASS =
  'h-10 w-full rounded-control border border-line bg-surface px-3 text-sm text-fg placeholder:text-fg-muted focus:border-line-strong';

export function SideBadge({ side }: { side: Side }) {
  const locale = useLocale();
  return (
    <Badge size="sm">
      <span aria-hidden="true">{side === 'white' ? '♔' : '♚'}</span>
      {sideLabel(side, locale)}
    </Badge>
  );
}

const STATUS_TONE: Record<LineStatus, BadgeTone> = {
  nova: 'neutral',
  aprendendo: 'warning',
  revisar: 'info',
  'em-dia': 'success',
};

export function StatusBadge({ status }: { status: LineStatus }) {
  const locale = useLocale();
  return (
    <Badge size="sm" tone={STATUS_TONE[status]} className="whitespace-nowrap">
      {statusLabel(status, locale)}
    </Badge>
  );
}

export function AnalyzeLink({ fen, className }: { fen: string; className?: string }) {
  const m = useMessages(openingsMessages).common;
  return (
    <LinkButton to={paths.analysis({ fen })} variant="link" size="sm" icon={AnalyzeIcon} className={className}>
      {m.analyze}
    </LinkButton>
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
