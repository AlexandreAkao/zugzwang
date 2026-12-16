import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Board, type BoardArrow, type BoardMove } from '../../../components/Board.tsx';
import { BoardWorkspace, type WorkspaceSection } from '../../../components/BoardWorkspace.tsx';
import { PAGE_ROWS } from '../../../components/boardLayout.ts';
import { BOARD_ARROW, SQUARE_STYLES } from '../../../components/boardTheme.ts';
import {
  BookIcon,
  Button,
  CheckIcon,
  EmptyState,
  FeedbackBox,
  HintIcon,
  LinkButton,
  SkipIcon,
  SolutionIcon,
  Spinner,
  type FeedbackBoxProps,
} from '../../../components/ui.tsx';
import { formatScore, getEngine, type Score } from '../../../engine/index.ts';
import { tx, useLocale, useMessages } from '../../../i18n/index.ts';
import { playMoveSound } from '../../../lib/moveSound.ts';
import { paths } from '../../../lib/paths.ts';
import { getOpening } from '../data/index.ts';
import { openingsMessages } from '../messages.ts';
import { boxLabel, formatDue } from '../model/format.ts';
import { isUserPly, joinNames, moveLabel, nodeAt, startFenOf } from '../model/lines.ts';
import { computePositions, playBoardMove, sanSquares } from '../model/position.ts';
import type { LineProgress } from '../model/srs.ts';
import {
  applyOpponentMove,
  applyUserMove,
  initialTrainerState,
  mistakesOf,
  revealHint,
  revealSolution,
  type TrainerState,
} from '../model/training.ts';
import type { LocalizedText, OpeningLine } from '../model/types.ts';
import { recordLineResult, todayISO } from '../progressStore.ts';
import { AnalyzeLink, SideBadge } from './common.tsx';
import { dLabel, dMoves, dText } from './notation.ts';

const OPPONENT_DELAY_MS = 650;
const ENGINE_DEPTH = 12;
const SECTION_TITLE = 'text-[15px] font-semibold text-fg';

type Section = 'training' | 'line';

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

/** A rejected move, marked on the board in danger until the user plays again or asks for help. */
interface Wrong {
  san: string;
  from: string;
  to: string;
  /** Stockfish's scores for the rejected and the repertoire move, from White's side, once known. */
  engine: { mine: Score | null; book: Score | null } | null;
}

/** One pass through a line. A new line or a restart replaces it, so the workspace stays mounted. */
interface LineRun {
  line: OpeningLine;
  state: TrainerState;
  result: LineProgress | null;
  wrong: Wrong | null;
  /** Rejected moves in this pass; each one re-reads the verdict, even an identical one. */
  errors: number;
}

function newRun(line: OpeningLine): LineRun {
  return { line, state: initialTrainerState(), result: null, wrong: null, errors: 0 };
}

function fromUserPov(score: Score | null, side: 'white' | 'black'): Score | null {
  if (!score) return null;
  return side === 'white' ? score : { type: score.type, value: -score.value };
}

/** Adds a period unless the text already ends a sentence, so the live region reads two sentences. */
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

function playSan(fen: string, san: string): string | null {
  const sq = sanSquares(fen, san);
  if (!sq) return null;
  const promotion = /=([QRBN])/.exec(san)?.[1]?.toLowerCase();
  return playBoardMove(fen, { ...sq, promotion })?.fen ?? null;
}

export default function TrainerSession({ initialLine, pickNext, exitLabel, onExit, finishedMessage }: TrainerSessionProps) {
  const [run, setRun] = useState<LineRun>(() => newRun(initialLine));
  const [stats, setStats] = useState<SessionStats>({ completed: 0, perfect: 0 });
  const [finished, setFinished] = useState(false);
  const [section, setSection] = useState<Section>('training');
  const locale = useLocale();
  const m = useMessages(openingsMessages).trainer;

  // The engine comparison in flight; a new attempt, a correct move, another line or leaving aborts it.
  const engineRef = useRef<AbortController | null>(null);
  const stopEngine = useCallback(() => {
    engineRef.current?.abort();
    engineRef.current = null;
  }, []);
  useEffect(() => stopEngine, [stopEngine]);

  const { line, state } = run;
  const opening = getOpening(line.openingId);
  const positions = useMemo(() => (opening ? computePositions(startFenOf(opening), line.sans) : []), [opening, line]);

  const complete = useCallback((done: TrainerState, lineId: string): LineProgress => {
    const mistakes = mistakesOf(done);
    setStats((s) => ({ completed: s.completed + 1, perfect: s.perfect + (mistakes === 0 ? 1 : 0) }));
    return recordLineResult(lineId, mistakes);
  }, []);

  // The app plays the opponent's moves after a short pause; a new line or a restart cancels it.
  useEffect(() => {
    if (!opening || state.done || isUserPly(opening, state.ply)) return;
    const timer = window.setTimeout(() => {
      const next = applyOpponentMove(state, line);
      if (next.ply !== state.ply) playMoveSound(line.sans[state.ply]);
      const result = next.done ? complete(next, line.id) : null;
      setRun((r) => (r.state === state ? { ...r, state: next, result } : r));
    }, OPPONENT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [opening, line, state, complete]);

  function start(next: OpeningLine) {
    stopEngine();
    setRun(newRun(next));
  }

  function goNext() {
    const n = pickNext(line);
    if (!n) {
      stopEngine();
      setFinished(true);
      return;
    }
    start(n);
  }

  if (finished || !opening) {
    return (
      // Once the session ends, the button that ended it is gone, so focus moves to the title, which is read out.
      <EmptyState
        icon={CheckIcon}
        title={m.sessionDone}
        titleAs="h2"
        focusOnMount={finished}
        description={
          <>
            <p>{finishedMessage ?? m.noMoreLines}</p>
            <p className="mt-2">{m.linesCompleted(stats.completed, stats.perfect)}</p>
          </>
        }
        action={
          <Button variant="primary" onClick={onExit}>
            {exitLabel}
          </Button>
        }
      />
    );
  }

  const { side } = opening;
  const pos = positions[state.ply] ?? positions[positions.length - 1];
  const userTurn = !state.done && isUserPly(opening, state.ply);
  const expected = line.sans[state.ply];
  const expectedSquares = userTurn && expected ? sanSquares(pos.fen, expected) : null;
  const mistakes = mistakesOf(state);

  function compareWithEngine(fen: string, wrong: Wrong, book: string) {
    stopEngine();
    const mineFen = playSan(fen, wrong.san);
    const bookFen = playSan(fen, book);
    if (!mineFen || !bookFen) return;
    const controller = new AbortController();
    engineRef.current = controller;
    const engine = getEngine();
    (async () => {
      try {
        const a = await engine.analyze(mineFen, { depth: ENGINE_DEPTH, signal: controller.signal });
        const b = await engine.analyze(bookFen, { depth: ENGINE_DEPTH, signal: controller.signal });
        if (controller.signal.aborted) return;
        const scores = { mine: a.lines[0]?.score ?? null, book: b.lines[0]?.score ?? null };
        setRun((r) => (r.wrong === wrong ? { ...r, wrong: { ...wrong, engine: scores } } : r));
      } catch {
        // No comparison: the verdict keeps its plain text.
      }
    })();
  }

  // A wrong move goes back at once (`false`); the attempt stays marked until the next one.
  function onMove(move: BoardMove): boolean {
    if (!userTurn) return false;
    const played = playBoardMove(pos.fen, move);
    if (!played) return false;
    const r = applyUserMove(state, line, played.san);
    if (r.correct) {
      stopEngine();
      const result = r.state.done ? complete(r.state, line.id) : null;
      setRun({ ...run, state: r.state, result, wrong: null });
      return true;
    }
    const wrong: Wrong = { san: played.san, from: played.from, to: played.to, engine: null };
    setRun({ ...run, state: r.state, wrong, errors: run.errors + 1 });
    if (expected) compareWithEngine(pos.fen, wrong, expected);
    return false;
  }

  function help(reveal: (s: TrainerState) => TrainerState) {
    stopEngine();
    setRun({ ...run, state: reveal(state), wrong: null });
  }

  // Only the user's request draws the answer: the hint marks the piece, the solution the move.
  const arrows: BoardArrow[] = [];
  if (run.wrong) arrows.push({ from: run.wrong.from, to: run.wrong.to, color: BOARD_ARROW.danger });
  if (state.solutionShown && expectedSquares) arrows.push({ ...expectedSquares, color: BOARD_ARROW.success });
  const squareStyles = state.hintShown && expectedSquares ? { [expectedSquares.from]: SQUARE_STYLES.hint } : undefined;

  // The verdict: figurines on screen, plain SAN for screen readers, and the engine only on screen.
  let tone: FeedbackBoxProps['tone'] = 'neutral';
  let shownTitle: string;
  let spokenTitle: string;
  let text: ReactNode;
  let spokenText = '';
  if (run.result) {
    tone = mistakes === 0 ? 'success' : 'warning';
    shownTitle = spokenTitle = mistakes === 0 ? m.perfect : m.withMistakes(mistakes);
    text = spokenText = m.nextReview(boxLabel(run.result.box, locale), formatDue(run.result.due, todayISO(), locale));
  } else if (run.wrong) {
    tone = 'danger';
    shownTitle = m.wrongTitle(dLabel(opening, state.ply, run.wrong.san));
    spokenTitle = m.wrongTitle(moveLabel(opening, state.ply, run.wrong.san));
    const scores = run.wrong.engine;
    text = scores
      ? m.engineReason(formatScore(fromUserPov(scores.mine, side)), formatScore(fromUserPov(scores.book, side)))
      : m.tryAnother;
    spokenText = m.tryAnother;
  } else if (userTurn && state.solutionShown && expected) {
    tone = 'info';
    shownTitle = m.solutionTitle(dLabel(opening, state.ply, expected));
    spokenTitle = m.solutionTitle(moveLabel(opening, state.ply, expected));
    text = spokenText = m.playIt;
  } else if (userTurn) {
    const last = line.sans[state.ply - 1];
    shownTitle = last ? m.opponentPlayed(dLabel(opening, state.ply - 1, last)) : m.yourTurn;
    spokenTitle = last ? m.opponentPlayed(moveLabel(opening, state.ply - 1, last)) : m.yourTurn;
    text = spokenText = state.hintShown ? m.hintText : m.playAs(side);
  } else {
    shownTitle = spokenTitle = m.opponentMoving;
    text = <Spinner size="sm" decorative className="mt-1 align-top" />;
  }

  const feedback = (
    <FeedbackBox tone={tone} title={<span className="tabular-nums">{shownTitle}</span>}>
      {typeof text === 'string' ? <p className="tabular-nums">{text}</p> : text}
    </FeedbackBox>
  );
  const announcement = spokenText ? `${sentence(spokenTitle)} ${sentence(spokenText)}` : spokenTitle;

  // Four actions of equal width: a 2×2 grid where two 10rem columns fit, one column below. Each column
  // is also at least half the row, so a wide phone row never spreads them over three or four columns.
  const actions = run.result ? (
    <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(max(10rem,calc(50%_-_0.5rem)),1fr))] gap-2">
      <Button size="sm" variant="primary" onClick={goNext} className="w-full">
        {m.nextLine}
      </Button>
      <Button size="sm" onClick={() => start(line)} className="w-full">
        {m.repeat}
      </Button>
      <LinkButton to={paths.openingStudy(opening.id, line.id)} variant="ghost" size="sm" icon={BookIcon} className="w-full">
        {m.studyLine}
      </LinkButton>
      <Button size="sm" variant="ghost" onClick={onExit} className="w-full">
        {exitLabel}
      </Button>
    </div>
  ) : (
    <>
      <Button size="sm" icon={HintIcon} onClick={() => help(revealHint)} disabled={!userTurn || state.hintShown || state.solutionShown}>
        {m.hint}
      </Button>
      <Button size="sm" icon={SolutionIcon} onClick={() => help(revealSolution)} disabled={!userTurn || state.solutionShown}>
        {m.solution}
      </Button>
      <Button size="sm" onClick={() => start(line)}>
        {m.restart}
      </Button>
      <Button size="sm" variant="ghost" icon={SkipIcon} onClick={goNext}>
        {m.skip}
      </Button>
    </>
  );

  const played = line.sans.slice(0, state.ply);
  const revealedNames = played
    .map((_, i) => nodeAt(opening, played.slice(0, i + 1))?.name)
    .filter((n): n is LocalizedText => Boolean(n));
  const lastNode = state.ply > 0 ? nodeAt(opening, played) : undefined;

  const trainingSection = (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-fg">{tx(opening.name, locale)}</span>
        <SideBadge side={side} />
      </div>
      <p className="text-fg-muted">
        {m.opponent}
        <span className="text-fg">{revealedNames.length > 0 ? dText(joinNames(revealedNames), locale) : m.waitingVariation}</span>
      </p>
      <p className="text-xs tabular-nums text-fg-muted">{m.stats(mistakes, stats.completed, stats.perfect)}</p>
      <div>
        <AnalyzeLink fen={pos.fen} />
      </div>
    </div>
  );

  const lineSection = (
    <div className="flex flex-col gap-3 text-sm">
      {run.result && <h3 className={SECTION_TITLE}>{dText(line.name, locale)}</h3>}
      <p className="tabular-nums text-fg">{played.length > 0 ? dMoves(opening, played) : m.startPosition}</p>
      {lastNode?.comment && (
        <FeedbackBox tone="neutral" title={<span className="tabular-nums">{m.about(dLabel(opening, state.ply - 1, lastNode.san))}</span>}>
          <p className="text-reading">{dText(lastNode.comment, locale)}</p>
        </FeedbackBox>
      )}
    </div>
  );

  const sections: WorkspaceSection<Section>[] = [
    { key: 'training', label: m.training, content: trainingSection },
    { key: 'line', label: m.line, content: lineSection },
  ];

  return (
    <BoardWorkspace
      board={
        <Board
          fen={pos.fen}
          orientation={side}
          lastMove={pos.lastMove}
          arrows={arrows}
          squareStyles={squareStyles}
          onMove={onMove}
          interactive={userTurn}
        />
      }
      feedback={feedback}
      announcement={announcement}
      announcementKey={run.errors}
      actions={actions}
      extraHeight={PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback}
      panelLabel={m.training}
      sections={sections}
      active={section}
      onChange={setSection}
    />
  );
}
