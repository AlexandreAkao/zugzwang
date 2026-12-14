import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { playMoveSound } from '../../../lib/moveSound.ts';
import { paths } from '../../../lib/paths.ts';
import { Board, type BoardArrow, type BoardMove } from '../../../components/Board.tsx';
import { Button, Card, Spinner } from '../../../components/ui.tsx';
import { formatScore, getEngine, type Score } from '../../../engine/index.ts';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { boxLabel, formatDue } from '../model/format.ts';
import { isUserPly, joinNames, nodeAt, startFenOf } from '../model/lines.ts';
import { dLabel, dMoves, dText } from './notation.ts';
import { computePositions, playBoardMove, sanSquares } from '../model/position.ts';
import type { LineProgress } from '../model/srs.ts';
import {
  applyOpponentMove,
  applyUserMove,
  initialTrainerState,
  mistakesOf,
  revealHint,
  type TrainerState,
} from '../model/training.ts';
import type { LocalizedText, Opening, OpeningLine } from '../model/types.ts';
import { recordLineResult, todayISO } from '../progressStore.ts';
import { AnalyzeLink, CommentBox, SideBadge } from './common.tsx';

const CORRECT_ARROW = 'rgba(16, 185, 129, 0.9)';
const WRONG_ARROW = 'rgba(239, 68, 68, 0.85)';
const OPPONENT_DELAY_MS = 650;
const ENGINE_DEPTH = 12;

interface SessionStats {
  completed: number;
  perfect: number;
}

export interface TrainerSessionProps {
  initialLine: OpeningLine;
  /** Next line after `previous` is finished/skipped, or null when the session is over. */
  pickNext: (previous: OpeningLine) => OpeningLine | null;
  exitLabel: string;
  onExit: () => void;
  /** Shown when pickNext returns null. */
  finishedMessage?: string;
}

export default function TrainerSession({ initialLine, pickNext, exitLabel, onExit, finishedMessage }: TrainerSessionProps) {
  const [line, setLine] = useState(initialLine);
  const [attempt, setAttempt] = useState(0);
  const [stats, setStats] = useState<SessionStats>({ completed: 0, perfect: 0 });
  const [finished, setFinished] = useState(false);
  const m = useMessages(openingsMessages).trainer;
  const opening = getOpening(line.openingId);
  const onCompleted = useCallback(
    (mistakes: number) => setStats((s) => ({ completed: s.completed + 1, perfect: s.perfect + (mistakes === 0 ? 1 : 0) })),
    [],
  );

  function next() {
    const n = pickNext(line);
    if (!n) {
      setFinished(true);
      return;
    }
    setLine(n);
    setAttempt((a) => a + 1);
  }

  if (finished || !opening) {
    return (
      <Card title={m.sessionDone}>
        <p className="mb-3 text-sm text-zinc-300">{finishedMessage ?? m.noMoreLines}</p>
        <p className="mb-4 text-sm text-zinc-400">{m.linesCompleted(stats.completed, stats.perfect)}</p>
        <Button variant="primary" onClick={onExit}>
          {exitLabel}
        </Button>
      </Card>
    );
  }

  return (
    <LineRun
      key={`${line.id}#${attempt}`}
      opening={opening}
      line={line}
      stats={stats}
      onCompleted={onCompleted}
      onNext={next}
      onRepeat={() => setAttempt((a) => a + 1)}
      exitLabel={exitLabel}
      onExit={onExit}
    />
  );
}

interface EngineCompare {
  status: 'loading' | 'done' | 'error';
  wrong?: Score | null;
  book?: Score | null;
}

function fromUserPov(score: Score | null | undefined, side: 'white' | 'black'): Score | null {
  if (!score) return null;
  return side === 'white' ? score : { type: score.type, value: -score.value };
}

function LineRun({
  opening,
  line,
  stats,
  onCompleted,
  onNext,
  onRepeat,
  exitLabel,
  onExit,
}: {
  opening: Opening;
  line: OpeningLine;
  stats: SessionStats;
  onCompleted: (mistakes: number) => void;
  onNext: () => void;
  onRepeat: () => void;
  exitLabel: string;
  onExit: () => void;
}) {
  const positions = useMemo(() => computePositions(startFenOf(opening), line.sans), [opening, line]);
  const [run, setRun] = useState<TrainerState>(initialTrainerState);
  const [result, setResult] = useState<LineProgress | null>(null);
  const [wrongMove, setWrongMove] = useState<{ from: string; to: string; san: string } | null>(null);
  const [compare, setCompare] = useState<EngineCompare | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const locale = useLocale();
  const { common, trainer: m } = useMessages(openingsMessages);

  const pos = positions[run.ply] ?? positions[positions.length - 1];
  const userTurn = !run.done && isUserPly(opening, run.ply);
  const expected = line.sans[run.ply];
  const expectedNode = expected ? nodeAt(opening, line.sans.slice(0, run.ply + 1)) : undefined;
  const lastNode = run.ply > 0 ? nodeAt(opening, line.sans.slice(0, run.ply)) : undefined;
  const revealedNames = line.sans
    .slice(0, run.ply)
    .map((_, i) => nodeAt(opening, line.sans.slice(0, i + 1))?.name)
    .filter((n): n is LocalizedText => Boolean(n));

  function complete(state: TrainerState) {
    const mistakes = mistakesOf(state);
    setResult(recordLineResult(line.id, mistakes));
    onCompleted(mistakes);
  }

  // The app plays the opponent's moves after a short pause.
  useEffect(() => {
    if (run.done || isUserPly(opening, run.ply)) return;
    const timer = window.setTimeout(() => {
      const nextState = applyOpponentMove(run, line);
      setRun(nextState);
      if (nextState.ply !== run.ply) playMoveSound(line.sans[run.ply]);
      if (nextState.done) {
        const mistakes = mistakesOf(nextState);
        setResult(recordLineResult(line.id, mistakes));
        onCompleted(mistakes);
      }
    }, OPPONENT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [run, line, opening, onCompleted]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function compareWithEngine(fen: string, wrongSan: string, bookSan: string) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const wrongFen = playBoardMoveSan(fen, wrongSan);
    const bookFen = playBoardMoveSan(fen, bookSan);
    if (!wrongFen || !bookFen) return;
    setCompare({ status: 'loading' });
    const engine = getEngine();
    (async () => {
      try {
        const a = await engine.analyze(wrongFen, { depth: ENGINE_DEPTH, signal: controller.signal });
        const b = await engine.analyze(bookFen, { depth: ENGINE_DEPTH, signal: controller.signal });
        if (controller.signal.aborted) return;
        setCompare({ status: 'done', wrong: a.lines[0]?.score ?? null, book: b.lines[0]?.score ?? null });
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') setCompare({ status: 'error' });
      }
    })();
  }

  function onMove(move: BoardMove): boolean {
    if (!userTurn) return false;
    const played = playBoardMove(pos.fen, move);
    if (!played) return false;
    const r = applyUserMove(run, line, played.san);
    setRun(r.state);
    if (r.correct) {
      setWrongMove(null);
      setCompare(null);
      abortRef.current?.abort();
      if (r.state.done) complete(r.state);
      return true;
    }
    setWrongMove({ from: played.from, to: played.to, san: played.san });
    if (expected) compareWithEngine(pos.fen, played.san, expected);
    return false;
  }

  const arrows: BoardArrow[] = [];
  if (userTurn && expected && (run.lastWrong || run.hintShown)) {
    const sq = sanSquares(pos.fen, expected);
    if (sq) arrows.push({ ...sq, color: CORRECT_ARROW });
  }
  if (userTurn && wrongMove && run.lastWrong) arrows.push({ from: wrongMove.from, to: wrongMove.to, color: WRONG_ARROW });

  const mistakes = mistakesOf(run);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
      <div>
        <Board fen={pos.fen} orientation={opening.side} lastMove={pos.lastMove} arrows={arrows} onMove={onMove} interactive={userTurn} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!run.done && (
            <>
              <Button size="sm" onClick={() => setRun((s) => revealHint(s))} disabled={!userTurn || run.hintShown || Boolean(run.lastWrong)}>
                {m.hint}
              </Button>
              <Button size="sm" onClick={onRepeat}>{m.restart}</Button>
              <Button size="sm" variant="ghost" onClick={onNext}>{m.skip}</Button>
            </>
          )}
          <AnalyzeLink fen={pos.fen} className="ml-auto" />
        </div>
      </div>

      <div className="space-y-4">
        <Card title={m.training}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="font-medium text-zinc-100">{tx(opening.name, locale)}</span>
            <SideBadge side={opening.side} />
          </div>
          <p className="text-sm text-zinc-400">
            {m.opponent}
            {revealedNames.length > 0 ? dText(joinNames(revealedNames), locale) : m.waitingVariation}
          </p>
          <p className="mt-2 font-mono text-xs text-zinc-500">{run.ply > 0 ? dMoves(opening, line.sans.slice(0, run.ply)) : m.startPosition}</p>
          <p className="mt-2 text-xs text-zinc-500">{m.stats(mistakes, stats.completed, stats.perfect)}</p>
        </Card>

        {result ? (
          <Card title={m.lineDone}>
            <p className={mistakes === 0 ? 'text-accent-300' : 'text-amber-300'}>{mistakes === 0 ? m.perfect : m.withMistakes(mistakes)}</p>
            <p className="mt-2 text-sm text-zinc-300">{dText(line.name, locale)}</p>
            <p className="mt-1 font-mono text-xs text-zinc-500">{dMoves(opening, line.sans)}</p>
            <p className="mt-2 text-sm text-zinc-400">{m.nextReview(boxLabel(result.box, locale), formatDue(result.due, todayISO(), locale))}</p>
            {lastNode?.comment && <p className="mt-3 text-sm text-zinc-300">{dText(lastNode.comment, locale)}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="primary" onClick={onNext}>{m.nextLine}</Button>
              <Button onClick={onRepeat}>{m.repeat}</Button>
              <Link to={paths.openingStudy(opening.id, line.id)}>
                <Button variant="ghost">{m.studyLine}</Button>
              </Link>
              <Button variant="ghost" onClick={onExit}>{exitLabel}</Button>
            </div>
          </Card>
        ) : run.lastWrong && expected ? (
          <div className="space-y-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4" role="alert">
            <p className="font-semibold text-red-300">❌ {common.outOfBook}</p>
            <p className="text-sm text-zinc-200">
              {m.wrongBefore(dLabel(opening, run.ply, run.lastWrong))}
              <strong className="text-accent-300">{dLabel(opening, run.ply, expected)}</strong>
              {m.wrongAfter}
            </p>
            {expectedNode?.comment && <p className="text-sm text-zinc-300">{dText(expectedNode.comment, locale)}</p>}
            {compare && <EngineVerdict compare={compare} opening={opening} ply={run.ply} wrong={run.lastWrong} book={expected} />}
            <p className="text-xs text-zinc-400">{m.tryAgain}</p>
          </div>
        ) : userTurn ? (
          <CommentBox
            title={m.yourTurn}
            text={run.hintShown && expected ? m.hintText(dLabel(opening, run.ply, expected)) : m.playAs(opening.side)}
            tone="info"
          />
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-sm text-zinc-400">
            <Spinner className="h-4 w-4" /> {m.opponentMoving}
          </div>
        )}

        {!result && lastNode?.comment && (
          <CommentBox title={m.about(dLabel(opening, run.ply - 1, lastNode.san))} text={lastNode.comment} />
        )}
      </div>
    </div>
  );
}

function playBoardMoveSan(fen: string, san: string): string | null {
  const sq = sanSquares(fen, san);
  if (!sq) return null;
  const promotion = /=([QRBN])/.exec(san)?.[1]?.toLowerCase();
  return playBoardMove(fen, { ...sq, promotion })?.fen ?? null;
}

function EngineVerdict({ compare, opening, ply, wrong, book }: { compare: EngineCompare; opening: Opening; ply: number; wrong: string; book: string }) {
  const m = useMessages(openingsMessages).trainer;
  if (compare.status === 'loading') {
    return (
      <p className="flex items-center gap-2 text-xs text-zinc-400">
        <Spinner className="h-3.5 w-3.5" /> {m.engineLoading}
      </p>
    );
  }
  if (compare.status === 'error') return <p className="text-xs text-zinc-500">{m.engineError}</p>;
  const w = fromUserPov(compare.wrong, opening.side);
  const b = fromUserPov(compare.book, opening.side);
  return (
    <div className="rounded-lg bg-zinc-950/50 p-2 text-xs text-zinc-300">
      <p className="mb-1 text-zinc-400">{m.engineHeader(ENGINE_DEPTH)}</p>
      <p>
        {m.yourMoveEval(dLabel(opening, ply, wrong))}
        <span className="font-mono text-red-300">{formatScore(w)}</span>
        {' · '}
        {m.bookEval(dLabel(opening, ply, book))}
        <span className="font-mono text-accent-300">{formatScore(b)}</span>
      </p>
    </div>
  );
}
