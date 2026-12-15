import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow, type BoardMove } from '../../../components/Board.tsx';
import { BoardWorkspace, type WorkspaceSection } from '../../../components/BoardWorkspace.tsx';
import { PAGE_ROWS } from '../../../components/boardLayout.ts';
import { BOARD_ARROW } from '../../../components/boardTheme.ts';
import {
  Button,
  Checkbox,
  FeedbackBox,
  FirstIcon,
  IconButton,
  LastIcon,
  LinkButton,
  NextIcon,
  PageHeader,
  PrevIcon,
  TacticsIcon,
} from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { keepInView } from '../../../lib/keepInView.ts';
import { playMoveSound } from '../../../lib/moveSound.ts';
import { ownsKeys } from '../../../lib/ownsKeys.ts';
import { QUERY, paths } from '../../../lib/paths.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { childrenAt, getLines, isUserPly, joinNames, lineId, moveLabel, moverAt, nodeAt, startFenOf } from '../model/lines.ts';
import { computePositions, playBoardMove, sanSquares } from '../model/position.ts';
import type { LocalizedText, MoveNode, Opening } from '../model/types.ts';
import { AnalyzeLink, SideBadge } from './common.tsx';
import { dLabel, dSan, dText } from './notation.ts';
import NotFound from './NotFound.tsx';

type Section = 'move' | 'moves';

/** A move played on the board that is not in the repertoire, marked until the next step. */
interface Wrong {
  san: string;
  from: string;
  to: string;
}

const SECTION_TITLE = 'text-[15px] font-semibold text-fg';

/** Adds a period unless the text already ends a sentence, so the live region reads two sentences. */
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

export default function StudyPage() {
  const { openingId = '' } = useParams();
  const [params] = useSearchParams();
  const opening = getOpening(openingId);
  if (!opening) return <NotFound />;
  const preset = getLines(opening).find((l) => l.id === params.get(QUERY.line));
  return <Study key={`${opening.id}|${preset?.id ?? ''}`} opening={opening} initialPath={preset?.sans ?? []} />;
}

function heaviest(nodes: MoveNode[]): MoveNode | undefined {
  return nodes.reduce<MoveNode | undefined>((best, n) => (!best || (n.weight ?? 1) > (best.weight ?? 1) ? n : best), undefined);
}

function Study({ opening, initialPath }: { opening: Opening; initialPath: string[] }) {
  const [path, setPath] = useState<string[]>(initialPath);
  const [cursor, setCursor] = useState(0);
  const [showArrows, setShowArrows] = useState(true);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  // Each rejected move re-reads the warning, even an identical one.
  const [errors, setErrors] = useState(0);
  const [section, setSection] = useState<Section>('move');
  const locale = useLocale();
  const { common, study: m } = useMessages(openingsMessages);
  const name = tx(opening.name, locale);

  const positions = useMemo(() => computePositions(startFenOf(opening), path), [opening, path]);
  const sans = path.slice(0, cursor);
  const pos = positions[cursor];
  const node = nodeAt(opening, sans);
  const children = childrenAt(opening, sans);
  const userTurn = isUserPly(opening, cursor);
  const siblingsTotal = children.reduce((s, n) => s + (n.weight ?? 1), 0);
  const names = sans
    .map((_, i) => nodeAt(opening, sans.slice(0, i + 1))?.name)
    .filter((n): n is LocalizedText => Boolean(n));
  const canBack = cursor > 0;
  const canForward = cursor < path.length || children.length > 0;

  function goTo(ply: number) {
    setWrong(null);
    setCursor(ply);
  }

  function choose(san: string) {
    setWrong(null);
    if (path[cursor] !== san) setPath([...path.slice(0, cursor), san]);
    setCursor(cursor + 1);
  }

  function playChoice(san: string) {
    choose(san);
    playMoveSound(san);
  }

  function forward() {
    if (cursor < path.length) {
      goTo(cursor + 1);
      return;
    }
    const next = heaviest(children);
    if (next) choose(next.san);
  }

  function back() {
    goTo(Math.max(0, cursor - 1));
  }

  function onMove(move: BoardMove): boolean {
    const played = playBoardMove(pos.fen, move);
    if (!played) return false;
    if (children.some((c) => c.san === played.san)) {
      choose(played.san);
      return true;
    }
    setWrong({ san: played.san, from: played.from, to: played.to });
    setErrors((n) => n + 1);
    return false;
  }

  // ArrowLeft and ArrowRight step through the line, only where no control owns the key; a key with nothing to do
  // is left alone. Registered on every render, so the handlers always see the current position.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || ownsKeys(e.target)) return;
      if (e.key === 'ArrowLeft' && canBack) back();
      else if (e.key === 'ArrowRight' && canForward) forward();
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The arrows show the moves from here: the user's in accent, the opponent's in info. A rejected
  // move stays marked in danger until the next step.
  const arrows: BoardArrow[] = showArrows
    ? children.flatMap((c): BoardArrow[] => {
        const sq = sanSquares(pos.fen, c.san);
        return sq ? [{ ...sq, color: userTurn ? BOARD_ARROW.accent : BOARD_ARROW.info }] : [];
      })
    : [];
  if (wrong) arrows.push({ from: wrong.from, to: wrong.to, color: BOARD_ARROW.danger });

  const lastSan = sans.at(-1);
  // The verdict says whose turn it is; the Move section's heading captions the list under it.
  const turnText = children.length === 0 ? m.endOfLine : userTurn ? m.yourTurn : m.opponentTurn;
  const moveHeading = children.length === 0 ? m.endOfLine : userTurn ? m.yourMove : m.opponentReply;

  // The verdict line: figurines on screen, plain SAN for screen readers. The comment is not read,
  // so stepping through a line stays quick.
  let feedback: ReactNode;
  let announcement: string;
  if (wrong) {
    feedback = (
      <FeedbackBox tone="danger" title={<span className="tabular-nums">{m.notInRepertoire(dLabel(opening, cursor, wrong.san))}</span>}>
        <p>{m.chooseSuggested}</p>
      </FeedbackBox>
    );
    announcement = `${sentence(m.notInRepertoire(moveLabel(opening, cursor, wrong.san)))} ${sentence(m.chooseSuggested)}`;
  } else {
    const shownTitle = lastSan ? dLabel(opening, cursor - 1, lastSan) : m.startPosition;
    const spokenTitle = lastSan ? moveLabel(opening, cursor - 1, lastSan) : m.startPosition;
    feedback = (
      <FeedbackBox tone="neutral" title={<span className="tabular-nums">{shownTitle}</span>}>
        <p>{turnText}</p>
      </FeedbackBox>
    );
    announcement = `${sentence(spokenTitle)} ${sentence(turnText)}`;
  }

  const controls = (
    <>
      <IconButton icon={FirstIcon} aria-label={common.start} variant="secondary" onClick={() => goTo(0)} disabled={!canBack} />
      <IconButton icon={PrevIcon} aria-label={common.back} variant="secondary" onClick={back} disabled={!canBack} />
      <IconButton icon={NextIcon} aria-label={common.forward} variant="secondary" onClick={forward} disabled={!canForward} />
      <IconButton
        icon={LastIcon}
        aria-label={common.end}
        variant="secondary"
        onClick={() => goTo(path.length)}
        disabled={cursor === path.length}
      />
      <Checkbox label={m.showArrows} checked={showArrows} onChange={(e) => setShowArrows(e.target.checked)} />
    </>
  );

  const leafId = children.length === 0 && sans.length > 0 ? lineId(opening.id, sans) : null;

  let next: ReactNode;
  if (children.length === 0) {
    next = (
      <>
        <p className="text-fg">{m.reachedEnd}</p>
        <div className="flex flex-wrap gap-2">
          {leafId && (
            <LinkButton to={paths.openingTrain(opening.id, { line: leafId })} variant="primary" size="sm" icon={TacticsIcon}>
              {common.trainThisLine}
            </LinkButton>
          )}
          <Button size="sm" onClick={() => goTo(0)}>
            {m.backToStart}
          </Button>
        </div>
      </>
    );
  } else if (userTurn) {
    next = (
      <>
        <p className="text-fg-muted">{m.repertoireMove}</p>
        <div>
          <Button variant="primary" onClick={() => playChoice(children[0].san)}>
            <span className="tabular-nums">{m.play(dLabel(opening, cursor, children[0].san))}</span>
          </Button>
        </div>
      </>
    );
  } else {
    next = (
      <>
        {children.length > 1 && <p className="text-fg-muted">{m.chooseReply}</p>}
        <ul className="flex flex-col gap-2">
          {children.map((c) => {
            const active = path[cursor] === c.san;
            return (
              <li key={c.san}>
                <button
                  type="button"
                  onClick={() => playChoice(c.san)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-control border px-3 py-2 text-left text-sm text-fg transition-colors duration-150',
                    active ? 'border-info bg-info-soft' : 'border-line bg-surface hover:border-line-strong',
                  )}
                >
                  <span className="tabular-nums">{dLabel(opening, cursor, c.san)}</span>
                  <span className="flex-1">{c.name ? dText(c.name, locale) : m.mainMove}</span>
                  {children.length > 1 && (
                    <span className="text-xs tabular-nums text-fg-muted">{Math.round(((c.weight ?? 1) / siblingsTotal) * 100)}%</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  const moveSection = (
    <div className="flex flex-col gap-3 text-sm">
      <h3 className={SECTION_TITLE}>{moveHeading}</h3>
      {node?.comment ? (
        <FeedbackBox tone="neutral" title={<span className="tabular-nums">{m.comment(dLabel(opening, cursor - 1, node.san))}</span>}>
          <p className="text-reading">{dText(node.comment, locale)}</p>
        </FeedbackBox>
      ) : (
        lastSan && (
          <FeedbackBox tone="neutral" title={<span className="tabular-nums">{dLabel(opening, cursor - 1, lastSan)}</span>}>
            <p>{m.naturalMove}</p>
          </FeedbackBox>
        )
      )}
      {next}
      {/* Here rather than in the controls row, which has room for five items beside a 1024px board. */}
      <div>
        <AnalyzeLink fen={pos.fen} />
      </div>
    </div>
  );

  const sections: WorkspaceSection<Section>[] = [
    { key: 'move', label: m.move, content: moveSection },
    {
      key: 'moves',
      label: m.moves,
      content: (
        <MoveList
          opening={opening}
          path={path}
          cursor={cursor}
          shown={section === 'moves'}
          variation={names.length > 0 ? m.variation(dText(joinNames(names), locale)) : null}
          tip={m.tip}
          onSelect={goTo}
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={m.title(name)}
        backTo={paths.opening(opening.id)}
        backLabel={name}
        subtitle={<SideBadge side={opening.side} />}
      />
      <BoardWorkspace
        board={<Board fen={pos.fen} orientation={opening.side} lastMove={pos.lastMove} arrows={arrows} onMove={onMove} />}
        controls={controls}
        feedback={feedback}
        announcement={announcement}
        announcementKey={errors}
        extraHeight={PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback}
        panelLabel={m.title(name)}
        sections={sections}
        active={section}
        onChange={setSection}
      />
    </div>
  );
}

/** The Lances section: the line so far and ahead of the cursor, the variation's names and the tip. */
function MoveList({
  opening,
  path,
  cursor,
  shown,
  variation,
  tip,
  onSelect,
}: {
  opening: Opening;
  path: string[];
  cursor: number;
  /** The Lances tab is the open one; on desktop the list can only be measured then. */
  shown: boolean;
  variation: string | null;
  tip: string;
  onSelect: (ply: number) => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  // Keep the current move in view. From lg up the tab panel around the list is the scroller.
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const scroller = list.closest<HTMLElement>('[role="tabpanel"]') ?? list;
    if (cursor === 0) {
      scroller.scrollTop = 0;
      return;
    }
    const current = list.querySelector<HTMLElement>(`[data-ply="${cursor}"]`);
    if (current) keepInView(scroller, current, 'y');
  }, [cursor, shown]);

  return (
    <div className="flex flex-col gap-3 text-sm">
      {path.length > 0 && (
        <ol ref={ref} className="flex flex-wrap gap-1">
          {path.map((san, i) => (
            <li key={`${i}-${san}`}>
              <button
                type="button"
                data-ply={i + 1}
                aria-current={i + 1 === cursor ? 'step' : undefined}
                onClick={() => onSelect(i + 1)}
                className={cn(
                  'rounded-control px-1.5 py-0.5 tabular-nums transition-colors duration-150',
                  i + 1 === cursor
                    ? 'bg-accent-soft text-accent-on-soft'
                    : i < cursor
                      ? 'text-fg hover:bg-surface-2'
                      : 'text-fg-muted hover:bg-surface-2',
                )}
              >
                {i === 0 || moverAt(opening, i) === 'white' ? dLabel(opening, i, san) : dSan(san)}
              </button>
            </li>
          ))}
        </ol>
      )}
      {variation && <p className="text-fg-muted">{variation}</p>}
      <p className="text-xs text-fg-muted">{tip}</p>
    </div>
  );
}
