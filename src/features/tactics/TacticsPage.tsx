import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { BoardWorkspace, type WorkspaceSection } from '../../components/BoardWorkspace.tsx';
import { BOARD_ARROW, SQUARE_STYLES } from '../../components/boardTheme.ts';
import {
  AnalyzeIcon,
  Badge,
  Button,
  EmptyState,
  FeedbackBox,
  HintIcon,
  LinkButton,
  NextIcon,
  PageHeader,
  ProgressBar,
  SegmentedControl,
  Select,
  SkipIcon,
  SolutionIcon,
  Spinner,
  Stat,
  TacticsIcon,
  type FeedbackBoxProps,
} from '../../components/ui.tsx';
import { tx, useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { playMoveSound } from '../../lib/moveSound.ts';
import { paths } from '../../lib/paths.ts';
import { START_FEN, displaySan, formatSanLine, pvToSan, uciToMove } from '../../lib/chess.ts';
import { loadJSON, saveJSON } from '../../lib/storage.ts';
import { PUZZLES, lichessPuzzleUrl, type Puzzle } from './puzzles.ts';
import { tacticsMessages } from './messages.ts';
import { FILTER_THEMES, THEME_PARAM, themeLabel } from './themes.ts';
import {
  DEFAULT_FILTERS,
  DIFFICULTIES,
  applyUci,
  dueReviews,
  emptyStats,
  initialFilters,
  isCorrectMove,
  loadSavedStats,
  pickPuzzle,
  recordAttempt,
  saveStats,
  tryUciMove,
  userColor,
  type Difficulty,
  type PuzzleFilters,
  type PuzzleOutcome,
  type TacticsStats,
} from './trainer.ts';

const FILTERS_KEY = 'tactics:filters';
const PUZZLE_IDS = new Set(PUZZLES.map((p) => p.id));
const SETUP_DELAY_MS = 700;
const OPPONENT_DELAY_MS = 450;
const REVEAL_STEP_MS = 700;

type Phase = 'intro' | 'playing' | 'opponent' | 'revealing' | 'done';
type Side = 'white' | 'black';
type Section = 'puzzle' | 'performance' | 'filters';
type FeedbackText = (typeof tacticsMessages)['en']['feedback'];

interface Run {
  puzzle: Puzzle;
  review: boolean;
  fen: string;
  /** Index of the next move in puzzle.moves. */
  ply: number;
  lastMove: { from: string; to: string; san: string } | null;
  phase: Phase;
  /** The rejected attempt, marked on the board until a correct move, a hint, the solution or another puzzle. */
  wrong: { from: string; to: string; san: string | null } | null;
  /** Rejected attempts on this puzzle; each one re-reads the verdict, even an identical one. */
  errors: number;
  hint: boolean;
  hinted: boolean;
  revealed: boolean;
  outcome: PuzzleOutcome | null;
  delta: number | null;
}

function newRun(filters: PuzzleFilters, stats: TacticsStats, bank = PUZZLES, excludeId?: string): Run | null {
  const puzzle = pickPuzzle(bank, filters, stats, excludeId);
  if (!puzzle) return null;
  const review = stats.reviews?.some((r) => r.id === puzzle.id) ?? false;
  return { puzzle, review, fen: puzzle.fen, ply: 0, lastMove: null, phase: 'intro', wrong: null, errors: 0, hint: false, hinted: false, revealed: false, outcome: null, delta: null };
}

/** Plays the next solution move (or `uci`) on the run's position. */
function advance(run: Run, uci: string): Run {
  const lastMove = tryUciMove(run.fen, uci);
  return { ...run, fen: lastMove?.after ?? run.fen, ply: run.ply + 1, lastMove };
}

/** The full solution (after the setup move), numbered, in figurine notation. */
function solutionText(p: Puzzle): string {
  const start = applyUci(p.fen, p.moves[0]);
  if (!start) return '';
  return formatSanLine(start, pvToSan(start, p.moves.slice(1)).map((san) => displaySan(san)));
}

/** A rejected attempt: its SAN through `san`, or source and target for a drop that is not a legal move. */
function attemptText(wrong: NonNullable<Run['wrong']>, san: (move: string) => string = (move) => move): string {
  return wrong.san ? san(wrong.san) : `${wrong.from}–${wrong.to}`;
}

/** The side to move's instruction: the first move of the puzzle, or a later one. */
function turnText(run: Run, color: Side, f: FeedbackText): string {
  return run.ply > 1 ? f.findNext(color) : f.yourTurn(color);
}

/** The finished puzzle's verdict. */
function doneVerdict(run: Run, f: FeedbackText): { tone: FeedbackBoxProps['tone']; title: string } {
  if (run.revealed) return { tone: 'danger', title: f.solutionShown };
  if (run.outcome === 'failed') return { tone: 'danger', title: f.solvedWithError };
  if (run.outcome === 'assisted') return { tone: 'success', title: f.solvedWithHint };
  return { tone: 'success', title: f.solved };
}

/**
 * What the workspace's live line reads: the opponent's move in SAN, the verdict on the user's move
 * and whose turn it is. Plain SAN, not figurines, so screen readers spell the move out.
 */
function announcementText(run: Run, color: Side, f: FeedbackText): string {
  switch (run.phase) {
    case 'intro':
      return '';
    case 'opponent':
      return `${f.correct} ${f.waitReply}`;
    case 'revealing':
      return f.revealing;
    case 'done':
      return doneVerdict(run, f).title;
    case 'playing':
      if (run.wrong) return `${attemptText(run.wrong)} ${f.wrong} ${turnText(run, color, f)}`;
      return `${run.lastMove ? f.opponentPlayed(run.lastMove.san) : ''}${turnText(run, color, f)}`;
  }
}

export default function TacticsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [init] = useState(() => {
    const saved = loadSavedStats();
    const reviews = saved?.reviews?.filter((r) => PUZZLE_IDS.has(r.id));
    const stats = saved && reviews?.length !== saved.reviews?.length ? { ...saved, reviews } : saved;
    const filters = initialFilters(loadJSON<Partial<PuzzleFilters>>(FILTERS_KEY, {}), searchParams.get(THEME_PARAM));
    if (!stats) filters.difficulty = 'auto';
    return { stats, pruned: stats !== saved, filters, run: stats ? newRun(filters, stats) : null };
  });
  useEffect(() => {
    if (init.pruned && init.stats) saveStats(init.stats);
  }, [init]);
  const seenReviews = useRef(new Set<string>());
  const [savedStats, setStats] = useState(init.stats);
  const stats = savedStats ?? emptyStats();
  const [filters, setFilters] = useState<PuzzleFilters>(init.filters);
  const [run, setRun] = useState<Run | null>(init.run);
  const [section, setSection] = useState<Section>('puzzle');
  const locale = useLocale();
  const m = useMessages(tacticsMessages);

  // Automatic moves: the opponent's setup move, opponent replies, and the solution playback.
  useEffect(() => {
    if (!run) return;
    const { phase, puzzle, ply } = run;
    if (phase !== 'intro' && phase !== 'opponent' && phase !== 'revealing') return;
    const delay = phase === 'intro' ? SETUP_DELAY_MS : phase === 'opponent' ? OPPONENT_DELAY_MS : REVEAL_STEP_MS;
    const timer = setTimeout(() => {
      const next = advance(run, puzzle.moves[ply]);
      const finished = next.ply >= puzzle.moves.length;
      setRun({ ...next, phase: finished ? 'done' : phase === 'revealing' ? 'revealing' : 'playing' });
      if (next.lastMove) playMoveSound(next.lastMove.san);
    }, delay);
    return () => clearTimeout(timer);
  }, [run]);

  function start(rating?: number) {
    const initial = emptyStats(rating);
    saveStats(initial);
    setStats(initial);
    setRun(newRun(filters, initial));
  }

  function record(puzzle: Puzzle, outcome: PuzzleOutcome): number {
    const res = recordAttempt(stats, puzzle, outcome);
    setStats(res.stats);
    saveStats(res.stats);
    return res.delta;
  }

  function onMove(move: BoardMove): boolean {
    if (!run || run.phase !== 'playing') return false;
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
    if (!isCorrectMove(run.puzzle, run.ply, run.fen, uci)) {
      // The position stays put and takes another move at once; only the first result is recorded.
      const wrong = { from: move.from, to: move.to, san: tryUciMove(run.fen, uci)?.san ?? null };
      const retry: Run = { ...run, wrong, errors: run.errors + 1, hint: false };
      if (run.outcome) setRun(retry);
      else setRun({ ...retry, outcome: 'failed', delta: record(run.puzzle, 'failed') });
      return false;
    }
    const next: Run = { ...advance(run, uci), wrong: null, hint: false };
    if (next.ply >= run.puzzle.moves.length) {
      if (run.outcome) {
        setRun({ ...next, phase: 'done' });
      } else {
        const outcome: PuzzleOutcome = run.hinted ? 'assisted' : 'solved';
        setRun({ ...next, phase: 'done', outcome, delta: record(run.puzzle, outcome) });
      }
    } else {
      setRun({ ...next, phase: 'opponent' });
    }
    return true;
  }

  function showHint() {
    if (!run || run.phase !== 'playing') return;
    setRun({ ...run, wrong: null, hint: true, hinted: true });
  }

  function reveal() {
    if (!run || run.phase !== 'playing') return;
    const base: Run = { ...run, phase: 'revealing', revealed: true, wrong: null, hint: false };
    if (run.outcome) setRun(base);
    else setRun({ ...base, outcome: 'failed', delta: record(run.puzzle, 'failed') });
  }

  function nextPuzzle(f: PuzzleFilters = filters) {
    // A failed puzzle can return at midnight. Keep skipped and completed reviews out for this visit.
    if (run?.review && run.outcome !== 'failed') seenReviews.current.add(run.puzzle.id);
    const seen = seenReviews.current;
    const bank = seen.size ? PUZZLES.filter((p) => !seen.has(p.id)) : PUZZLES;
    setRun(newRun(f, stats, bank, run?.outcome === 'failed' ? undefined : run?.puzzle.id));
  }

  function changeFilters(patch: Partial<PuzzleFilters>) {
    const f = { ...filters, ...patch };
    setFilters(f);
    saveJSON(FILTERS_KEY, f);
    if (savedStats) nextPuzzle(f);
    // The saved filters take over from a theme that came in through the URL.
    if (searchParams.has(THEME_PARAM)) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(THEME_PARAM);
          return next;
        },
        { replace: true },
      );
    }
  }

  const themeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of PUZZLES) for (const t of p.themes) counts[t] = (counts[t] ?? 0) + 1;
    return counts;
  }, []);

  const expected = run && run.ply < run.puzzle.moves.length ? uciToMove(run.puzzle.moves[run.ply]) : null;
  const squareStyles = run?.hint && expected ? { [expected.from]: SQUARE_STYLES.hint } : undefined;
  // The rejected attempt in danger; only the requested solution draws the correct move.
  const arrows: BoardArrow[] = run?.wrong
    ? [{ from: run.wrong.from, to: run.wrong.to, color: BOARD_ARROW.danger }]
    : run?.phase === 'revealing' && expected
      ? [{ from: expected.from, to: expected.to, color: BOARD_ARROW.success }]
      : [];
  const color = run ? userColor(run.puzzle) : 'white';

  const board = run ? (
    <Board
      key={run.puzzle.id}
      fen={run.fen}
      orientation={color}
      onMove={onMove}
      interactive={run.phase === 'playing'}
      lastMove={run.lastMove}
      squareStyles={squareStyles}
      arrows={arrows}
    />
  ) : (
    <Board fen={START_FEN} interactive={false} />
  );

  const actions = run && (
    <>
      {run.phase === 'done' ? (
        <Button variant="primary" size="sm" onClick={() => nextPuzzle()} data-testid="next-puzzle">
          {m.next}
          <NextIcon size={16} aria-hidden="true" />
        </Button>
      ) : (
        <>
          <Button size="sm" icon={HintIcon} onClick={showHint} disabled={run.phase !== 'playing' || run.hint}>
            {m.hint}
          </Button>
          <Button size="sm" icon={SolutionIcon} onClick={reveal} disabled={run.phase !== 'playing'}>
            {m.showSolution}
          </Button>
          <Button size="sm" variant="ghost" icon={SkipIcon} onClick={() => nextPuzzle()}>
            {m.skip}
          </Button>
        </>
      )}
      <LinkButton to={paths.analysis({ fen: run.fen })} variant="link" size="sm" icon={AnalyzeIcon}>
        {m.analyze}
      </LinkButton>
    </>
  );

  let puzzle: ReactNode;
  if (!savedStats) {
    puzzle = (
      <>
        <p className="mb-3 text-fg">{m.level}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => start(900)}>{m.beginner}</Button>
          <Button size="sm" onClick={() => start(1300)}>{m.intermediate}</Button>
          <Button size="sm" onClick={() => start(1700)}>{m.advanced}</Button>
          <Button size="sm" variant="ghost" onClick={() => start()}>{m.skip}</Button>
        </div>
      </>
    );
  } else if (run) {
    puzzle = <PuzzleDetails run={run} color={color} rating={stats.rating} filters={filters} />;
  } else {
    // The puzzle slot sits inside the workspace panel or a section card, so the empty state has no border of its own.
    puzzle = (
      <EmptyState
        bare
        icon={TacticsIcon}
        title={m.noPuzzles}
        description={m.noPuzzlesText}
        action={
          <Button size="sm" onClick={() => changeFilters(DEFAULT_FILTERS)}>
            {m.clearFilters}
          </Button>
        }
      />
    );
  }

  const filtersPanel = (
    <div className="flex flex-col gap-4">
      <Select label={m.theme} value={filters.theme} onChange={(e) => changeFilters({ theme: e.target.value })}>
        <option value="all">{m.allThemes(PUZZLES.length)}</option>
        {FILTER_THEMES.map((t) => (
          <option key={t} value={t}>
            {themeLabel(t, locale)} ({themeCounts[t] ?? 0})
          </option>
        ))}
      </Select>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-fg-muted">{m.difficulty}</p>
        <SegmentedControl<Difficulty>
          aria-label={m.difficulty}
          options={DIFFICULTIES.map((d) => ({ value: d.id, label: tx(d.label, locale), disabled: !savedStats }))}
          value={filters.difficulty}
          onChange={(difficulty) => changeFilters({ difficulty })}
        />
        <p className="mt-1 text-xs text-fg-muted">
          {tx(DIFFICULTIES.find((d) => d.id === filters.difficulty)?.description ?? '', locale)}
        </p>
      </div>
      <p className="text-xs text-fg-muted">{m.source}</p>
    </div>
  );

  const sections: WorkspaceSection<Section>[] = [
    { key: 'puzzle', label: m.puzzle, content: puzzle },
    ...(savedStats ? [{ key: 'performance' as const, label: m.performance, content: <StatsCard stats={savedStats} /> }] : []),
    { key: 'filters', label: m.filters, content: filtersPanel },
  ];

  return (
    <div>
      <PageHeader title={m.title} subtitle={m.subtitle} />
      <BoardWorkspace
        board={board}
        feedback={run && <Feedback run={run} color={color} rating={stats.rating} />}
        announcement={run ? announcementText(run, color, m.feedback) : ''}
        announcementKey={run?.errors}
        actions={actions}
        panelLabel={m.title}
        sections={sections}
        active={section}
        onChange={setSection}
      />
    </div>
  );
}

/** The verdict line under the board. The workspace's live node reads it out; this node stays silent. */
function Feedback({ run, color, rating }: { run: Run; color: Side; rating: number }) {
  const f = useMessages(tacticsMessages).feedback;
  let tone: FeedbackBoxProps['tone'] = 'neutral';
  let title: ReactNode;
  let text: string | null = null;

  switch (run.phase) {
    case 'intro':
      tone = 'info';
      title = f.watch;
      break;
    case 'opponent':
      tone = 'success';
      title = f.correct;
      text = f.waitReply;
      break;
    case 'revealing':
      tone = 'info';
      title = f.revealing;
      break;
    case 'playing':
      if (run.wrong) {
        tone = 'danger';
        title = (
          <>
            <span className="tabular-nums">{attemptText(run.wrong, displaySan)}</span> {f.wrong}
          </>
        );
        text = f.tryAgain;
      } else {
        if (run.ply > 1) {
          tone = 'success';
          title = f.keepGoing;
        } else {
          title = f.yourTurn(color);
        }
        const opponent = run.lastMove ? f.opponentPlayed(displaySan(run.lastMove.san)) : '';
        text = `${opponent}${run.hint ? f.hintText : run.ply > 1 ? f.findNext(color) : f.findBest}`;
      }
      break;
    case 'done':
      ({ tone, title } = doneVerdict(run, f));
  }

  return (
    <div data-testid="puzzle-feedback">
      <FeedbackBox tone={tone} title={title}>
        {text && <p>{text}</p>}
        {/* The live line stays silent during the setup move, which is short; the spinner is only seen. */}
        {run.phase === 'intro' && <Spinner size="sm" decorative className="mt-1 align-top" />}
        {!run.review && run.delta !== null && run.phase === 'done' && (
          <p>
            {f.yourRating} <span className="font-semibold tabular-nums">{rating}</span>{' '}
            <span className={cn('tabular-nums', run.delta > 0 && 'text-success-text', run.delta < 0 && 'text-danger-text')}>
              ({run.delta > 0 ? '+' : ''}
              {run.delta})
            </span>
          </p>
        )}
      </FeedbackBox>
    </div>
  );
}

/** One line of the Puzzle section's figures: the muted label, then the value. */
function PuzzleFigure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="text-fg tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * The Puzzle section: the side to play, the user's rating and the active filter, the review badge,
 * and once finished the solution and the puzzle's details.
 */
function PuzzleDetails({ run, color, rating, filters }: { run: Run; color: Side; rating: number; filters: PuzzleFilters }) {
  const locale = useLocale();
  const m = useMessages(tacticsMessages);
  const done = run.phase === 'done';
  const difficulty = DIFFICULTIES.find((d) => d.id === filters.difficulty);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-fg">{m.feedback.youPlay(color)}</p>
      <dl className="flex flex-col gap-1">
        <PuzzleFigure label={m.yourRating}>{rating}</PuzzleFigure>
        <PuzzleFigure label={m.theme}>{filters.theme === 'all' ? m.anyTheme : themeLabel(filters.theme, locale)}</PuzzleFigure>
        <PuzzleFigure label={m.difficulty}>{difficulty ? tx(difficulty.label, locale) : ''}</PuzzleFigure>
      </dl>
      {run.review && (
        <div>
          <Badge size="sm">{m.review}</Badge>
        </div>
      )}
      {done && (
        <p className="text-reading text-fg" data-testid="puzzle-solution">
          <span className="text-fg-muted">{m.feedback.solution}</span>
          <span className="tabular-nums">{solutionText(run.puzzle)}</span>
        </p>
      )}
      {done && (
        <div className="flex flex-col gap-2 border-t border-line pt-3 text-xs text-fg-muted">
          <div className="flex flex-wrap gap-1.5">
            {run.puzzle.themes.map((t) => (
              <Badge key={t} size="sm">
                {themeLabel(t, locale)}
              </Badge>
            ))}
          </div>
          <p>
            {m.puzzleInfo(run.puzzle.id, run.puzzle.rating)}{' '}
            <a href={lichessPuzzleUrl(run.puzzle.id)} target="_blank" rel="noreferrer" className="text-accent-text hover:underline">
              {m.viewOnLichess}
            </a>
          </p>
        </div>
      )}
    </div>
  );
}

function StatsCard({ stats }: { stats: TacticsStats }) {
  const locale = useLocale();
  const m = useMessages(tacticsMessages).stats;
  const due = dueReviews(stats).length;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => setNow(new Date()), midnight.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [now]);
  const accuracy = stats.played > 0 ? Math.round((stats.solved / stats.played) * 100) : null;
  const themes = FILTER_THEMES.map((t) => ({ t, s: stats.themes[t] }))
    .filter((x) => x.s && x.s.attempts > 0)
    .sort((a, b) => b.s.attempts - a.s.attempts)
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Stat variant="inset" label={m.rating} value={<span data-testid="tactics-rating">{stats.rating}</span>} />
        <Stat
          variant="inset"
          label={m.streak}
          value={stats.streak}
          tone={stats.streak >= 3 ? 'success' : 'neutral'}
          hint={m.best(stats.bestStreak)}
        />
        <Stat
          variant="inset"
          label={m.accuracy}
          value={accuracy === null ? '—' : `${accuracy}%`}
          hint={`${stats.solved}/${stats.played}`}
        />
      </div>
      {due > 0 && <p className="text-sm text-fg-muted">{m.due(due)}</p>}
      {themes.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {themes.map(({ t, s }) => {
            const pct = Math.round((s.solved / s.attempts) * 100);
            const label = themeLabel(t, locale);
            return (
              <li key={t} className="text-sm">
                <div className="flex justify-between text-fg">
                  <span>{label}</span>
                  <span className="tabular-nums text-fg-muted">
                    {s.solved}/{s.attempts} · {pct}%
                  </span>
                </div>
                <ProgressBar
                  className="mt-1"
                  size="sm"
                  aria-label={label}
                  value={pct}
                  tone={pct >= 70 ? 'success' : pct >= 40 ? 'warning' : 'danger'}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{m.empty}</p>
      )}
    </div>
  );
}
