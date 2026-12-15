import { paths } from '../../../lib/paths.ts';
import { AnalyzeIcon, Badge, LinkButton, type BadgeTone } from '../../../components/ui.tsx';
import { useLocale, useMessages } from '../../../i18n/index.ts';
import { openingsMessages } from '../messages.ts';
import { sideLabel, statusLabel, type LineStatus } from '../model/format.ts';
import type { Side } from '../model/types.ts';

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
