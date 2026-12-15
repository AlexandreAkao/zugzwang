import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { Badge, Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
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
  type PuzzleFilters,
  type PuzzleOutcome,
  type TacticsStats,
} from './trainer.ts';

const FILTERS_KEY = 'tactics:filters';
const PUZZLE_IDS = new Set(PUZZLES.map((p) => p.id));
const BOARD_MAX_WIDTH = 'min(100%, 640px, calc(100vh - 15rem))';
const SETUP_DELAY_MS = 700;
const OPPONENT_DELAY_MS = 450;
const REVEAL_STEP_MS = 700;
const HINT_STYLE: CSSProperties = { boxShadow: 'inset 0 0 0 4px rgba(250, 204, 21, 0.9)', backgroundColor: 'rgba(250, 204, 21, 0.35)' };

type Phase = 'intro' | 'playing' | 'opponent' | 'revealing' | 'done';

interface Run {
  puzzle: Puzzle;
  review: boolean;
  fen: string;
  /** Index of the next move in puzzle.moves. */
  ply: number;
  lastMove: { from: string; to: string; san: string } | null;
  phase: Phase;
  wrong: boolean;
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
  return { puzzle, review, fen: puzzle.fen, ply: 0, lastMove: null, phase: 'intro', wrong: false, hint: false, hinted: false, revealed: false, outcome: null, delta: null };
}

/** Plays the next solution move (or `uci`) on the run's position. */
function advance(run: Run, uci: string): Run {
  const lastMove = tryUciMove(run.fen, uci);
  return { ...run, fen: lastMove?.after ?? run.fen, ply: run.ply + 1, lastMove };
}

/** The opponent's setup move, in figurine notation. */
function setupMoveText(p: Puzzle): string {
  const san = pvToSan(p.fen, p.moves.slice(0, 1))[0];
  return san ? displaySan(san) : '';
}

/** The full solution (after the setup move), numbered, in figurine notation. */
function solutionText(p: Puzzle): string {
  const start = applyUci(p.fen, p.moves[0]);
  if (!start) return '';
  return formatSanLine(start, pvToSan(start, p.moves.slice(1)).map((san) => displaySan(san)));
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
      if (run.outcome) {
        setRun({ ...run, wrong: true });
      } else {
        const delta = record(run.puzzle, 'failed');
        setRun({ ...run, wrong: true, outcome: 'failed', delta });
      }
      return false;
    }
    const next: Run = { ...advance(run, uci), wrong: false, hint: false };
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
    setRun({ ...run, hint: true, hinted: true });
  }

  function reveal() {
    if (!run || run.phase !== 'playing') return;
    const base: Run = { ...run, phase: 'revealing', revealed: true, wrong: false, hint: false };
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
  const squareStyles = run?.hint && expected ? { [expected.from]: HINT_STYLE } : undefined;
  const arrows: BoardArrow[] = run?.phase === 'revealing' && expected ? [{ from: expected.from, to: expected.to, color: 'rgba(250, 204, 21, 0.85)' }] : [];
  const color = run ? userColor(run.puzzle) : 'white';

  return (
    <div>
      <PageHeader title={m.title} subtitle={m.subtitle} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="w-full" style={{ maxWidth: BOARD_MAX_WIDTH }}>
          {!savedStats ? (
            <>
              <Card title={m.level} className="mb-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => start(900)}>{m.beginner}</Button>
                  <Button size="sm" onClick={() => start(1300)}>{m.intermediate}</Button>
                  <Button size="sm" onClick={() => start(1700)}>{m.advanced}</Button>
                  <Button size="sm" variant="ghost" onClick={() => start()}>{m.skip}</Button>
                </div>
              </Card>
              <Board fen={START_FEN} interactive={false} />
            </>
          ) : run ? (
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
            <Card>
              <p className="text-sm text-zinc-400">{m.noPuzzles}</p>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {run && (
            <Card>
              {run.review && <Badge size="sm" className="mb-2">{m.review}</Badge>}
              <Feedback run={run} color={color} rating={stats.rating} />
              <div className="mt-4 flex flex-wrap gap-2">
                {run.phase === 'done' ? (
                  <Button variant="primary" onClick={() => nextPuzzle()} data-testid="next-puzzle">
                    {m.next}
                  </Button>
                ) : (
                  <>
                    <Button size="sm" onClick={showHint} disabled={run.phase !== 'playing' || run.hint}>
                      {m.hint}
                    </Button>
                    <Button size="sm" onClick={reveal} disabled={run.phase !== 'playing'}>
                      {m.showSolution}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => nextPuzzle()}>
                      {m.skip}
                    </Button>
                  </>
                )}
                <Link
                  to={paths.analysis({ fen: run.fen })}
                  className="inline-flex h-8 items-center rounded-lg px-3 text-sm text-accent-400 hover:bg-zinc-800"
                >
                  {m.analyze}
                </Link>
              </div>
              {run.phase === 'done' && (
                <div className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                  <div className="flex flex-wrap gap-1.5">
                    {run.puzzle.themes.map((t) => (
                      <span key={t} className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-300">
                        {themeLabel(t, locale)}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2">
                    {m.puzzleInfo(run.puzzle.id, run.puzzle.rating)}{' '}
                    <a href={lichessPuzzleUrl(run.puzzle.id)} target="_blank" rel="noreferrer" className="text-accent-400 hover:underline">
                      {m.viewOnLichess}
                    </a>
                  </p>
                </div>
              )}
            </Card>
          )}

          {savedStats && <StatsCard stats={savedStats} />}

          <Card title={m.filters}>
            <label className="mb-1 block text-sm text-zinc-400" htmlFor="tactics-theme">
              {m.theme}
            </label>
            <select
              id="tactics-theme"
              value={filters.theme}
              onChange={(e) => changeFilters({ theme: e.target.value })}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-accent-500 focus:outline-none"
            >
              <option value="all">{m.allThemes(PUZZLES.length)}</option>
              {FILTER_THEMES.map((t) => (
                <option key={t} value={t}>
                  {themeLabel(t, locale)} ({themeCounts[t] ?? 0})
                </option>
              ))}
            </select>
            <p className="mb-1 mt-4 text-sm text-zinc-400">{m.difficulty}</p>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-zinc-950 p-1" role="radiogroup" aria-label={m.difficulty}>
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  disabled={!savedStats}
                  aria-checked={filters.difficulty === d.id}
                  onClick={() => changeFilters({ difficulty: d.id })}
                  className={cn(
                    'rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
                    filters.difficulty === d.id ? 'bg-zinc-800 text-fg' : 'text-zinc-400 hover:text-zinc-100',
                  )}
                >
                  {tx(d.label, locale)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              {tx(DIFFICULTIES.find((d) => d.id === filters.difficulty)?.description ?? '', locale)}
            </p>
          </Card>

          <p className="text-xs text-zinc-500">{m.source}</p>
        </div>
      </div>
    </div>
  );
}

function Feedback({ run, color, rating }: { run: Run; color: 'white' | 'black'; rating: number }) {
  const f = useMessages(tacticsMessages).feedback;
  let tone: 'neutral' | 'good' | 'bad' = 'neutral';
  let title: string;
  let text: string | null = null;

  switch (run.phase) {
    case 'intro':
      title = f.watch;
      break;
    case 'opponent':
      tone = 'good';
      title = f.correct;
      text = f.waitReply;
      break;
    case 'revealing':
      tone = 'bad';
      title = f.revealing;
      break;
    case 'playing':
      if (run.wrong) {
        tone = 'bad';
        title = f.wrong;
        text = f.tryAgain;
      } else if (run.ply > 1) {
        tone = 'good';
        title = f.keepGoing;
        text = f.findNext(color);
      } else {
        title = f.yourTurn(color);
        const setup = setupMoveText(run.puzzle);
        text = `${setup ? f.opponentPlayed(setup) : ''}${run.hint ? f.hintText : f.findBest}`;
      }
      break;
    default:
      if (run.revealed) {
        tone = 'bad';
        title = f.solutionShown;
      } else if (run.outcome === 'failed') {
        tone = 'bad';
        title = f.solvedWithError;
      } else if (run.outcome === 'assisted') {
        tone = 'good';
        title = f.solvedWithHint;
      } else {
        tone = 'good';
        title = f.solved;
      }
  }

  return (
    <div data-testid="puzzle-feedback">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={cn('text-lg font-semibold', tone === 'good' && 'text-accent-400', tone === 'bad' && 'text-red-400')}>{title}</p>
          {text && <p className="mt-0.5 text-sm text-zinc-400">{text}</p>}
        </div>
        <span className={cn('mt-1 h-4 w-4 shrink-0 rounded-sm ring-1 ring-zinc-600', color === 'white' ? 'bg-neutral-100' : 'bg-neutral-900')} title={f.youPlay(color)} />
      </div>
      {run.phase === 'intro' && <Spinner className="mt-2 h-4 w-4" />}
      {run.phase === 'done' && (
        <p className="mt-2 font-mono text-sm text-zinc-300" data-testid="puzzle-solution">
          <span className="font-sans text-zinc-500">{f.solution}</span>
          {solutionText(run.puzzle)}
        </p>
      )}
      {!run.review && run.delta !== null && run.phase === 'done' && (
        <p className="mt-2 text-sm text-zinc-400">
          {f.yourRating} <span className="font-semibold text-zinc-100">{rating}</span>{' '}
          <span className={cn('font-mono', run.delta > 0 ? 'text-accent-400' : run.delta < 0 ? 'text-red-400' : 'text-zinc-500')}>
            ({run.delta > 0 ? '+' : ''}
            {run.delta})
          </span>
        </p>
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
    <Card title={m.title}>
      <div className="grid grid-cols-3 gap-2">
        <MiniStat label={m.rating} value={String(stats.rating)} testId="tactics-rating" />
        <MiniStat label={m.streak} value={`${stats.streak}${stats.streak >= 3 ? ' 🔥' : ''}`} hint={m.best(stats.bestStreak)} />
        <MiniStat label={m.accuracy} value={accuracy === null ? '—' : `${accuracy}%`} hint={`${stats.solved}/${stats.played}`} />
      </div>
      {due > 0 && <p className="mt-3 text-sm text-zinc-400">{m.due(due)}</p>}
      {themes.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {themes.map(({ t, s }) => {
            const pct = Math.round((s.solved / s.attempts) * 100);
            return (
              <li key={t} className="text-sm">
                <div className="flex justify-between text-zinc-300">
                  <span>{themeLabel(t, locale)}</span>
                  <span className="tabular-nums text-zinc-500">
                    {s.solved}/{s.attempts} · {pct}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                  <div className={cn('h-full rounded-full', pct >= 70 ? 'bg-accent-500' : pct >= 40 ? 'bg-yellow-500' : 'bg-red-500')} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-zinc-500">{m.empty}</p>
      )}
    </Card>
  );
}

function MiniStat({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId?: string }) {
  return (
    <div className="rounded-lg bg-zinc-950/60 p-3">
      <div className="text-xl font-semibold tabular-nums text-zinc-100" data-testid={testId}>
        {value}
      </div>
      <div className="mt-0.5 text-xs text-zinc-500">{label}</div>
      {hint && <div className="text-[11px] text-zinc-500">{hint}</div>}
    </div>
  );
}
