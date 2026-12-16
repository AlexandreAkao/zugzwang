import { useEffect, useRef } from 'react';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { keepInView } from '../../lib/keepInView.ts';
import { ClassGlyph } from './ClassGlyph.tsx';
import { fig } from './format.ts';
import { CLASS_TEXT, LABELS } from './labels.ts';
import { GAME } from './messages.ts';
import type { ParsedGame } from './pgn.ts';
import type { GameReview } from './types.ts';
import { ClassLegend } from './ui.tsx';

/** The Lances section: the moves in rows of two, each with its class, and the class legend. */
export function ReviewMoveList({ parsed, review, ply, shown, onSelect }: {
  parsed: ParsedGame;
  review: GameReview | null;
  ply: number;
  /** The Lances tab is the open one; on desktop the list can only be measured then. */
  shown: boolean;
  onSelect: (ply: number) => void;
}) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const ref = useRef<HTMLOListElement>(null);
  // Keep the selected move in view. Below lg the list is its own box; from lg up only the panel body
  // scrolls, so the scroller is the tab panel around the list. `lg` is BoardWorkspace's desktop
  // breakpoint too.
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const scroller = list.closest<HTMLElement>('[role="tabpanel"]') ?? list;
    if (ply === 0) {
      scroller.scrollTop = 0;
      return;
    }
    const selected = list.querySelector<HTMLElement>(`[data-ply="${ply}"]`);
    if (selected) keepInView(scroller, selected, 'y');
  }, [ply, shown]);

  const rows: { no: number; white?: number; black?: number }[] = [];
  for (const p of parsed.plies) {
    const last = rows.at(-1);
    if (last && last.no === p.moveNumber && p.color === 'black') last.black = p.ply;
    else rows.push({ no: p.moveNumber, [p.color]: p.ply });
  }

  const cell = (n: number | undefined) => {
    if (n === undefined) return <span className="px-2 text-fg-muted">…</span>;
    const cls = review?.moves[n - 1]?.classification;
    return (
      <button
        type="button"
        data-ply={n}
        aria-current={ply === n ? 'step' : undefined}
        onClick={() => onSelect(n)}
        className={cn(
          'flex items-center justify-between gap-1 rounded-control px-2 py-0.5 text-left text-sm tabular-nums transition-colors duration-150',
          ply === n ? 'bg-accent-soft text-accent-on-soft' : 'text-fg hover:bg-surface-2',
        )}
      >
        <span>{fig(parsed.plies[n - 1].san)}</span>
        {cls && cls !== 'good' && (
          <span
            className={cn('text-xs', cls === 'book' ? 'text-fg-muted' : 'font-bold')}
            style={cls === 'book' ? undefined : { color: CLASS_TEXT[cls] }}
            role="img"
            title={l.classLabel[cls]}
            aria-label={l.classLabel[cls]}
            data-class={cls}
          >
            <ClassGlyph cls={cls} />
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <ol ref={ref} className="-m-1 grid max-h-64 scroll-py-1 grid-cols-[2.5rem_1fr_1fr] gap-y-0.5 overflow-y-auto p-1 lg:max-h-none lg:overflow-visible">
        {rows.map((r) => (
          <li key={`${r.no}-${r.white ?? r.black}`} className="contents">
            <span className="py-0.5 text-right text-sm text-fg-muted tabular-nums">{r.no}.</span>
            {cell(r.white)}
            {cell(r.black)}
          </li>
        ))}
      </ol>
      <details className="text-sm">
        <summary className="cursor-pointer text-fg-muted">{t.legend}</summary>
        <ClassLegend />
      </details>
    </div>
  );
}
