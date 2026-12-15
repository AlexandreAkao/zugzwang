import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow, type BoardMove } from '../../../components/Board.tsx';
import { Button, Card } from '../../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { cn } from '../../../lib/cn.ts';
import { playMoveSound } from '../../../lib/moveSound.ts';
import { QUERY, paths } from '../../../lib/paths.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { childrenAt, getLines, isUserPly, joinNames, lineId, moverAt, nodeAt, startFenOf } from '../model/lines.ts';
import { dLabel, dSan, dText } from './notation.ts';
import { computePositions, playBoardMove, sanSquares } from '../model/position.ts';
import type { LocalizedText, MoveNode, Opening } from '../model/types.ts';
import { AnalyzeLink, BackLink, CommentBox, SideBadge } from './common.tsx';
import { useDocumentTitle } from '../../../components/useDocumentTitle.ts';
import NotFound from './NotFound.tsx';

const USER_ARROW = 'rgba(16, 185, 129, 0.85)';
const OPPONENT_ARROW = 'rgba(59, 130, 246, 0.75)';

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
  const [wrongSan, setWrongSan] = useState<string | null>(null);
  const locale = useLocale();
  const { common, study: m } = useMessages(openingsMessages);
  const name = tx(opening.name, locale);
  useDocumentTitle(m.title(name));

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
  const message = wrongSan === null ? null : m.notInRepertoire(dLabel(opening, cursor, wrongSan));

  function choose(san: string) {
    setWrongSan(null);
    if (path[cursor] !== san) setPath([...path.slice(0, cursor), san]);
    setCursor(cursor + 1);
  }

  function playChoice(san: string) {
    choose(san);
    playMoveSound(san);
  }

  function forward() {
    if (cursor < path.length) {
      setWrongSan(null);
      setCursor(cursor + 1);
      return;
    }
    const next = heaviest(children);
    if (next) choose(next.san);
  }

  function back() {
    setWrongSan(null);
    setCursor((c) => Math.max(0, c - 1));
  }

  function onMove(move: BoardMove): boolean {
    const played = playBoardMove(pos.fen, move);
    if (!played) return false;
    if (children.some((c) => c.san === played.san)) {
      choose(played.san);
      return true;
    }
    setWrongSan(played.san);
    return false;
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        document.getElementById('study-back')?.click();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        document.getElementById('study-forward')?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const arrows: BoardArrow[] = showArrows
    ? children.flatMap((c): BoardArrow[] => {
        const sq = sanSquares(pos.fen, c.san);
        return sq ? [{ ...sq, color: userTurn ? USER_ARROW : OPPONENT_ARROW }] : [];
      })
    : [];

  const leafId = children.length === 0 && sans.length > 0 ? lineId(opening.id, sans) : null;

  return (
    <div>
      <BackLink to={paths.opening(opening.id)}>{name}</BackLink>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{m.title(name)}</h1>
        <SideBadge side={opening.side} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
        <div>
          <Board fen={pos.fen} orientation={opening.side} lastMove={pos.lastMove} arrows={arrows} onMove={onMove} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => { setWrongSan(null); setCursor(0); }} disabled={cursor === 0} aria-label={common.start}>⏮</Button>
            <Button id="study-back" size="sm" onClick={back} disabled={cursor === 0} aria-label={common.back}>◀</Button>
            <Button id="study-forward" size="sm" onClick={forward} disabled={cursor >= path.length && children.length === 0} aria-label={common.forward}>▶</Button>
            <Button size="sm" onClick={() => { setWrongSan(null); setCursor(path.length); }} disabled={cursor === path.length} aria-label={common.end}>⏭</Button>
            <label className="ml-2 flex items-center gap-1.5 text-xs text-zinc-400">
              <input type="checkbox" checked={showArrows} onChange={(e) => setShowArrows(e.target.checked)} />
              {m.showArrows}
            </label>
            <AnalyzeLink fen={pos.fen} className="ml-auto" />
          </div>
          <p className="mt-1 text-xs text-zinc-500">{m.tip}</p>
        </div>

        <div className="space-y-4">
          <Card title={m.moves}>
            {path.length === 0 ? (
              <p className="text-sm text-zinc-500">{m.startPosition}</p>
            ) : (
              <ol className="flex flex-wrap gap-x-1 gap-y-1 font-mono text-sm">
                {path.map((san, i) => (
                  <li key={`${i}-${san}`}>
                    <button
                      type="button"
                      onClick={() => { setWrongSan(null); setCursor(i + 1); }}
                      className={cn(
                        'rounded px-1.5 py-0.5',
                        i + 1 === cursor ? 'bg-accent-500/25 text-fg' : i < cursor ? 'text-zinc-200 hover:bg-zinc-800' : 'text-zinc-600 hover:bg-zinc-800',
                      )}
                    >
                      {i === 0 || moverAt(opening, i) === 'white' ? dLabel(opening, i, san) : dSan(san)}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {names.length > 0 && <p className="mt-3 text-xs text-zinc-400">{m.variation(dText(joinNames(names), locale))}</p>}
          </Card>

          {node?.comment ? (
            <CommentBox title={m.comment(dLabel(opening, cursor - 1, node.san))} text={node.comment} />
          ) : (
            sans.length > 0 && <CommentBox title={dLabel(opening, cursor - 1, node?.san ?? '')} text={m.naturalMove} />
          )}

          {message && <CommentBox title={common.outOfBook} text={message} tone="bad" />}

          <Card title={children.length === 0 ? m.endOfLine : userTurn ? m.yourMove : m.opponentReply}>
            {children.length === 0 ? (
              <div className="space-y-2 text-sm text-zinc-300">
                <p>{m.reachedEnd}</p>
                <div className="flex flex-wrap gap-2">
                  {leafId && (
                    <Link to={paths.openingTrain(opening.id, { line: leafId })}>
                      <Button variant="primary" size="sm">{common.trainThisLine}</Button>
                    </Link>
                  )}
                  <Button size="sm" onClick={() => setCursor(0)}>{m.backToStart}</Button>
                </div>
              </div>
            ) : userTurn ? (
              <div className="space-y-2">
                <p className="text-sm text-zinc-400">{m.repertoireMove}</p>
                <Button variant="primary" onClick={() => playChoice(children[0].san)}>
                  {m.play(dLabel(opening, cursor, children[0].san))}
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {children.length > 1 && (
                  <p className="text-sm text-zinc-400">{m.chooseReply}</p>
                )}
                <ul className="space-y-2">
                  {children.map((c) => {
                    const active = path[cursor] === c.san;
                    return (
                      <li key={c.san}>
                        <button
                          type="button"
                          onClick={() => playChoice(c.san)}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                            active ? 'border-sky-500/60 bg-sky-500/10' : 'border-zinc-800 bg-zinc-950/40 hover:border-zinc-600',
                          )}
                        >
                          <span className="font-mono text-zinc-300">{dLabel(opening, cursor, c.san)}</span>
                          <span className="flex-1 text-zinc-100">{c.name ? dText(c.name, locale) : m.mainMove}</span>
                          {children.length > 1 && (
                            <span className="text-xs text-zinc-500">{Math.round(((c.weight ?? 1) / siblingsTotal) * 100)}%</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
