import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { BoardWorkspace } from '../../components/BoardWorkspace.tsx';
import { PAGE_ROWS } from '../../components/boardLayout.ts';
import { BOARD_ARROW, SQUARE_STYLES } from '../../components/boardTheme.ts';
import {
  AnalyzeIcon,
  Badge,
  Button,
  CheckIcon,
  EmptyState,
  FeedbackBox,
  GamesIcon,
  HintIcon,
  LinkButton,
  NextIcon,
  SolutionIcon,
  Spinner,
  Stat,
  type FeedbackBoxProps,
} from '../../components/ui.tsx';
import { getEngine } from '../../engine/index.ts';
import { useLocale, useMessages, type Locale } from '../../i18n/index.ts';
import { displaySan, pvToSan } from '../../lib/chess.ts';
import { getGame, listGames } from '../../lib/games.ts';
import { paths, QUERY } from '../../lib/paths.ts';
import { displayLoss, formatScore } from './classify.ts';
import {
  BOX_INTERVAL_DAYS,
  NEW_PER_DAY,
  buildPuzzles,
  checkDrillMove,
  drillStats,
  duePuzzles,
  introduceDrill,
  loadDrillStates,
  matchingDrills,
  type DrillFilter,
  recheckDrillMove,
  recordDrillResult,
  type Puzzle,
} from './drills.ts';
import { asSentence, figLine, fixed, formatDate, moveLabel, moveNumberLabel, playerName } from './format.ts';
import { LABELS } from './labels.ts';
import { COMMON, DRILLS } from './messages.ts';
import { displayOpening } from './openings.ts';
import { opponentMoveBefore, type ParsedPly } from './pgn.ts';
import { loadIndex } from './store.ts';
import { ClassBadge, TabIntro } from './ui.tsx';

type Move = { from: string; to: string; san: string };
type WrongReason = { kind: 'played' } | { kind: 'notBest'; winLoss: number } | { kind: 'unverified' };
type DrillsText = (typeof DRILLS)['en'];

interface DrillRun {
  puzzle: Puzzle;
  phase: 'solving' | 'checking' | 'correct' | 'revealed';
  /** The puzzle's position, or the played one while it is checked and once it is accepted. */
  fen: string;
  /** The move being checked or the accepted one, shown as the last move. */
  tried: Move | null;
  /** The rejected attempt, marked on the board until a correct move, a hint, the solution or another puzzle. */
  wrong: (Move & { reason: WrongReason }) | null;
  verdict: 'best' | 'good' | 'alsoGood' | null;
  /** The ring on the piece to move is showing. */
  hint: boolean;
  /** A hint was asked for on this puzzle; the recorded result says so. */
  hinted: boolean;
  /** Rejected attempts on this puzzle; each one re-reads the verdict, even an identical one. */
  errors: number;
  /** Only the first result of a puzzle is recorded. */
  recorded: boolean;
}

interface Verdict {
  tone: FeedbackBoxProps['tone'];
  title: string;
  text: string | null;
}

function newRun(puzzle: Puzzle): DrillRun {
  return { puzzle, phase: 'solving', fen: puzzle.fen, tried: null, wrong: null, verdict: null, hint: false, hinted: false, errors: 0, recorded: false };
}

/** The engine's best move in SAN, worked out from its UCI when an older review did not store it. */
function bestSan(p: Puzzle): string {
  return p.bestSan ?? pvToSan(p.fen, [p.bestMove])[0] ?? p.bestMove;
}

function isAbort(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError';
}

/**
 * The verdict line for the run. `before` is the opponent's mistake it answers, if any. `san` spells each move: figurines on screen, plain SAN for the
 * live region, so screen readers read the move out.
 */
function verdictOf(
  run: DrillRun,
  before: ParsedPly | null,
  t: DrillsText,
  color: string,
  locale: Locale,
  san: (move: string) => string,
): Verdict {
  const { puzzle } = run;
  const best = san(bestSan(puzzle));
  switch (run.phase) {
    case 'checking':
      return { tone: 'info', title: t.checkingTitle(san(run.tried?.san ?? '')), text: null };
    case 'correct': {
      const played = san(run.tried?.san ?? '');
      const title = run.verdict === 'best' ? t.fbBest(played) : run.verdict === 'good' ? t.fbGood(played, best) : t.fbAlsoGood(played, best);
      return { tone: 'success', title, text: null };
    }
    case 'revealed':
      return { tone: 'danger', title: t.solutionShown, text: `${t.solution}${moveLabel(puzzle, best)}` };
    case 'solving': {
      const { wrong } = run;
      if (wrong) {
        const reason =
          wrong.reason.kind === 'played' ? t.wrongPlayed
          : wrong.reason.kind === 'notBest' ? t.wrongNotBest(fixed(wrong.reason.winLoss, 0, locale))
          : t.fbTryAnother;
        return { tone: 'danger', title: t.wrongTitle(san(wrong.san)), text: reason };
      }
      return {
        tone: 'neutral',
        title: before ? t.opponentPlayed(moveLabel(before, san(before.san))) : t.toMove(color, moveNumberLabel(puzzle)),
        text: run.hint ? t.hintText : before ? t.whatWasLeft(color) : t.findBest,
      };
    }
  }
}

function filterKey<K extends string>(labels: Record<K, string>, key: string | null): K | undefined {
  return key && Object.hasOwn(labels, key) ? key as K : undefined;
}

export default function DrillsView() {
  const [params] = useSearchParams();
  const l = useMessages(LABELS);
  const motif = filterKey(l.motif, params.get(QUERY.motif));
  const phase = filterKey(l.phase, params.get(QUERY.phase));
  const chance = filterKey(l.chanceKind, params.get(QUERY.chance));
  // A filter change starts a fresh queue, including when navigating back.
  return <DrillSession key={paths.reviewTrain({ motif, phase, chance })} motif={motif} phase={phase} chance={chance} />;
}

function DrillSession({ motif, phase, chance }: DrillFilter) {
  const l = useMessages(LABELS);
  const t = useMessages(DRILLS);
  const filters = [motif && l.motif[motif], phase && l.phase[phase], chance && t.chanceFilter(l.chanceKind[chance])]
    .filter(Boolean)
    .join(' · ');
  const c = useMessages(COMMON);
  const locale = useLocale();
  const puzzles = useMemo(
    () => matchingDrills(buildPuzzles(listGames(), loadIndex()), { motif, phase, chance }),
    [motif, phase, chance],
  );
  const [states, setStates] = useState(() => loadDrillStates());
  // Session queue is fixed at start; finished items leave it, so failed ones don't loop forever.
  const [queue, setQueue] = useState<Puzzle[]>(() => duePuzzles(puzzles, states));
  // One run at a time, replaced in place, so the workspace and its live region stay mounted.
  const [run, setRun] = useState<DrillRun | null>(() => (queue[0] ? newRun(queue[0]) : null));
  const [solved, setSolved] = useState(0);
  const stats = drillStats(puzzles, states);

  // An engine check in flight; leaving the puzzle or the page aborts it.
  const ctrl = useRef<AbortController | null>(null);
  const currentId = run?.puzzle.id;
  useEffect(() => {
    if (!currentId) return;
    introduceDrill(currentId);
    return () => ctrl.current?.abort();
  }, [currentId]);

  function record(p: Puzzle, correct: boolean, hinted: boolean) {
    recordDrillResult(p.id, correct, new Date(), hinted);
    setStates(loadDrillStates());
    if (correct) setSolved((n) => n + 1);
  }

  function succeed(base: DrillRun, verdict: NonNullable<DrillRun['verdict']>) {
    setRun({ ...base, phase: 'correct', verdict, recorded: true });
    if (!base.recorded) record(base.puzzle, true, base.hinted);
  }

  // The board goes back to the puzzle at once and takes another move; the attempt stays marked.
  function fail(base: DrillRun, move: Move, reason: WrongReason) {
    setRun({
      ...base,
      phase: 'solving',
      fen: base.puzzle.fen,
      tried: null,
      wrong: { ...move, reason },
      hint: false,
      errors: base.errors + 1,
      recorded: true,
    });
    if (!base.recorded) record(base.puzzle, false, base.hinted);
  }

  function onMove(m: BoardMove): boolean {
    if (!run || run.phase !== 'solving') return false;
    const { puzzle } = run;
    let played;
    try {
      played = new Chess(puzzle.fen).move({ from: m.from, to: m.to, promotion: m.promotion });
    } catch {
      return false;
    }
    const move: Move = { from: m.from, to: m.to, san: played.san };
    const verdict = checkDrillMove(puzzle, played.lan);
    if (verdict === 'best' || verdict === 'good') {
      succeed({ ...run, fen: played.after, tried: move, wrong: null, hint: false }, verdict);
      return true;
    }
    if (verdict === 'played') {
      fail(run, move, { kind: 'played' });
      return false;
    }
    // Unknown to the review: the move stays on the board while the engine checks it.
    const checking: DrillRun = { ...run, phase: 'checking', fen: played.after, tried: move, wrong: null, hint: false };
    setRun(checking);
    ctrl.current?.abort();
    const controller = new AbortController();
    ctrl.current = controller;
    recheckDrillMove(puzzle, played.after, getEngine(), { depth: 14, signal: controller.signal })
      .then((r) => {
        if (controller.signal.aborted) return;
        if (r.accepted) succeed(checking, 'alsoGood');
        else fail(checking, move, { kind: 'notBest', winLoss: r.winLoss });
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted || isAbort(e)) return;
        fail(checking, move, { kind: 'unverified' });
      });
    return true;
  }

  function showHint() {
    if (run?.phase !== 'solving') return;
    setRun({ ...run, wrong: null, hint: true, hinted: true });
  }

  function reveal() {
    if (run?.phase !== 'solving') return;
    setRun({ ...run, phase: 'revealed', fen: run.puzzle.fen, tried: null, wrong: null, hint: false, recorded: true });
    if (!run.recorded) record(run.puzzle, false, run.hinted);
  }

  function next() {
    if (!run) return;
    const rest = queue.filter((p) => p.id !== run.puzzle.id);
    setQueue(rest);
    setRun(rest[0] ? newRun(rest[0]) : null);
  }

  const [openedAt] = useState(() => Date.now());
  const futureDue = puzzles
    .map((p) => states[p.id])
    .filter(Boolean)
    .map((s) => new Date(s.due).setHours(0, 0, 0, 0))
    .filter((d) => d > openedAt);
  const nextDue = futureDue.length ? new Date(Math.min(...futureDue)) : null;
  const waiting = stats.waiting > 0 ? t.waiting(stats.waiting, NEW_PER_DAY) : null;

  // Below the board on both sizes, so the stats never push it down.
  const statRow = (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat label={t.dueToday} value={queue.length} tone={queue.length > 0 ? 'accent' : 'success'} />
      <Stat label={t.solvedNow} value={solved} />
      <Stat label={t.mastered} value={`${stats.mastered}/${stats.total}`} hint={t.masteredHint} />
      <Stat label={t.fresh} value={stats.fresh} hint={t.freshHint} />
    </div>
  );

  let body: ReactNode;
  if (run) {
    body = (
      <DrillWorkspace
        run={run}
        remaining={queue.length}
        waiting={waiting}
        below={statRow}
        onMove={onMove}
        onHint={showHint}
        onReveal={reveal}
        onNext={next}
      />
    );
  } else {
    let empty: ReactNode;
    if (puzzles.length === 0 && filters) {
      empty = <EmptyState title={t.noMatches} titleAs="h2" />;
    } else if (puzzles.length === 0) {
      empty = (
        <EmptyState
          icon={GamesIcon}
          title={t.none}
          titleAs="h2"
          description={t.noneHelp}
          action={
            <LinkButton to={paths.review()} variant="primary">
              {c.myGames}
            </LinkButton>
          }
          secondaryAction={<LinkButton to={paths.reviewImport()}>{c.importGames}</LinkButton>}
        />
      );
    } else {
      empty = (
        <EmptyState
          icon={CheckIcon}
          title={t.allDone}
          titleAs="h2"
          description={
            <>
              <p>
                {t.noPending}
                {nextDue && t.nextReview(formatDate(nextDue.toISOString(), locale))}
                {t.intervals(BOX_INTERVAL_DAYS.slice(1).join(', '))}
              </p>
              {waiting && <p className="mt-2">{waiting}</p>}
            </>
          }
        />
      );
    }
    body = (
      <div className="flex flex-col gap-4">
        {statRow}
        {empty}
      </div>
    );
  }

  return (
    <div>
      {filters ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-fg">{filters}</span>
          <LinkButton to={paths.reviewTrain()} variant="link">
            {t.clearFilters}
          </LinkButton>
        </div>
      ) : (
        <TabIntro>{t.subtitle}</TabIntro>
      )}
      {body}
    </div>
  );
}

function DrillWorkspace({
  run,
  remaining,
  waiting,
  below,
  onMove,
  onHint,
  onReveal,
  onNext,
}: {
  run: DrillRun;
  remaining: number;
  waiting: string | null;
  below: ReactNode;
  onMove: (m: BoardMove) => boolean;
  onHint: () => void;
  onReveal: () => void;
  onNext: () => void;
}) {
  const t = useMessages(DRILLS);
  const c = useMessages(COMMON);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const { puzzle } = run;
  const done = run.phase === 'correct' || run.phase === 'revealed';
  const color = l.color[puzzle.color];
  const before = useMemo(
    () => (puzzle.chance ? opponentMoveBefore(getGame(puzzle.gameId)?.pgn ?? '', puzzle.ply) : null),
    [puzzle],
  );

  const squareStyles = run.hint ? { [puzzle.bestMove.slice(0, 2)]: SQUARE_STYLES.hint } : undefined;
  // The rejected attempt in danger; only the requested solution draws the best move.
  const arrows: BoardArrow[] = run.wrong
    ? [{ from: run.wrong.from, to: run.wrong.to, color: BOARD_ARROW.danger }]
    : run.phase === 'revealed'
      ? [{ from: puzzle.bestMove.slice(0, 2), to: puzzle.bestMove.slice(2, 4), color: BOARD_ARROW.success }]
      : [];

  const shown = verdictOf(run, before, t, color, locale, displaySan);
  const spoken = verdictOf(run, before, t, color, locale, (san) => san);
  const announcement = spoken.text ? `${asSentence(spoken.title)} ${asSentence(spoken.text)}` : spoken.title;

  const feedback = (
    <FeedbackBox tone={shown.tone} title={<span className="tabular-nums">{shown.title}</span>}>
      {shown.text && <p className="tabular-nums">{shown.text}</p>}
      {run.phase === 'checking' && <Spinner size="sm" decorative className="mt-1 align-top" />}
    </FeedbackBox>
  );

  const actions = done ? (
    <Button size="sm" variant="primary" onClick={onNext}>
      {t.next}
      <NextIcon size={16} aria-hidden="true" />
    </Button>
  ) : (
    <>
      <Button size="sm" icon={HintIcon} onClick={onHint} disabled={run.phase !== 'solving' || run.hint}>
        {t.hint}
      </Button>
      <Button size="sm" icon={SolutionIcon} onClick={onReveal} disabled={run.phase !== 'solving'}>
        {t.reveal}
      </Button>
      <Button size="sm" variant="ghost" onClick={onNext}>
        {t.skip}
      </Button>
    </>
  );

  const details = (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-fg">
        {t.gameAgainst(playerName(puzzle.opponent, locale))} · {l.phase[puzzle.phase]} · {displayOpening(puzzle.opening, locale)}
      </p>
      <p className="text-fg-muted">
        {t.evalBefore}
        <span className="tabular-nums text-fg">{formatScore(puzzle.evalBefore)}</span>
      </p>
      {done && (
        <>
          <p className="text-reading text-fg">
            <span className="text-fg-muted">{t.solution}</span>
            <span className="tabular-nums">{figLine(puzzle.fen, puzzle.solutionSan.length ? puzzle.solutionSan : [bestSan(puzzle)])}</span>
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-fg">
            <span>
              <span className="text-fg-muted">{t.youPlayed}</span>
              <span className="tabular-nums">{displaySan(puzzle.playedSan)}</span>
            </span>
            <ClassBadge cls={puzzle.classification} />
            <span className="tabular-nums text-fg-muted">{t.playedDetail(fixed(displayLoss(puzzle.ratedWinLoss, 0), 0, locale))}</span>
          </p>
          {puzzle.motifs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {puzzle.motifs.map((m) => (
                <Badge key={m} size="sm">
                  {l.motif[m]}
                </Badge>
              ))}
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3">
        <LinkButton to={paths.reviewGame(puzzle.gameId, puzzle.ply)} variant="link">
          {c.viewInGame}
        </LinkButton>
        <LinkButton to={paths.analysis({ fen: puzzle.fen })} variant="link" icon={AnalyzeIcon}>
          {c.analyzeOnBoard}
        </LinkButton>
      </div>
      <p className="text-xs text-fg-muted">{t.remaining(remaining)}</p>
      {waiting && <p className="text-xs text-fg-muted">{waiting}</p>}
    </div>
  );

  return (
    <BoardWorkspace
      board={
        <Board
          key={puzzle.id}
          fen={run.fen}
          orientation={puzzle.color}
          onMove={onMove}
          interactive={run.phase === 'solving'}
          arrows={arrows}
          lastMove={run.tried ?? before}
          squareStyles={squareStyles}
        />
      }
      feedback={feedback}
      announcement={announcement}
      announcementKey={run.errors}
      actions={actions}
      below={below}
      extraHeight={PAGE_ROWS.tabsAndIntro}
      panelLabel={t.title}
      sections={[{ key: 'puzzle', label: t.puzzle, content: details }]}
      active="puzzle"
      onChange={() => {}}
    />
  );
}
