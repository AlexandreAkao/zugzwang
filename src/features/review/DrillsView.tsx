import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { Button, Card, PageHeader, Spinner } from '../../components/ui.tsx';
import { getEngine } from '../../engine/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { listGames } from '../../lib/games.ts';
import { paths, QUERY } from '../../lib/paths.ts';
import { formatScore } from './classify.ts';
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
import { fig, figLine, fixed, formatDate, playerName } from './format.ts';
import { CLASS_COLOR, LABELS } from './labels.ts';
import { COMMON, DRILLS } from './messages.ts';
import { displayOpening } from './openings.ts';
import { loadIndex } from './store.ts';
import { LinkButton, StatTile } from './ui.tsx';

type Mode = 'solving' | 'checking' | 'correct' | 'wrong' | 'revealed';

/** Feedback kept as data and rendered in the current locale. */
type Feedback =
  | { kind: 'best'; san: string }
  | { kind: 'good'; san: string }
  | { kind: 'played'; san: string }
  | { kind: 'checking' }
  | { kind: 'alsoGood'; san: string }
  | { kind: 'notBest'; san: string; winLoss: number }
  | { kind: 'notExpected'; san: string }
  | { kind: 'tryAnother' };

const BEST_ARROW = 'rgba(34, 197, 94, 0.85)';

function filterKey<K extends string>(labels: Record<K, string>, key: string | null): K | undefined {
  return key && Object.hasOwn(labels, key) ? key as K : undefined;
}

export default function DrillsView() {
  const [params] = useSearchParams();
  const l = useMessages(LABELS);
  const motif = filterKey(l.motif, params.get(QUERY.motif));
  const phase = filterKey(l.phase, params.get(QUERY.phase));
  // A filter change starts a fresh queue, including when navigating back.
  return <DrillSession key={paths.reviewTrain({ motif, phase })} motif={motif} phase={phase} />;
}

function DrillSession({ motif, phase }: DrillFilter) {
  const l = useMessages(LABELS);
  const filters = [motif && l.motif[motif], phase && l.phase[phase]].filter(Boolean).join(' · ');
  const t = useMessages(DRILLS);
  const c = useMessages(COMMON);
  const locale = useLocale();
  const puzzles = useMemo(() => matchingDrills(buildPuzzles(listGames(), loadIndex()), { motif, phase }), [motif, phase]);
  const [states, setStates] = useState(() => loadDrillStates());
  // Session queue is fixed at start; finished items leave it, so failed ones don't loop forever.
  const [queue, setQueue] = useState<Puzzle[]>(() => duePuzzles(puzzles, states));
  const [solved, setSolved] = useState(0);
  const stats = drillStats(puzzles, states);
  const current = queue[0];

  function finish(p: Puzzle) {
    setQueue((q) => q.filter((x) => x.id !== p.id));
  }

  function record(p: Puzzle, correct: boolean, hinted: boolean) {
    recordDrillResult(p.id, correct, new Date(), hinted);
    setStates(loadDrillStates());
    if (correct) setSolved((n) => n + 1);
  }

  const [openedAt] = useState(() => Date.now());
  const futureDue = puzzles
    .map((p) => states[p.id])
    .filter(Boolean)
    .map((s) => new Date(s.due).setHours(0, 0, 0, 0))
    .filter((t) => t > openedAt);
  const nextDue = futureDue.length ? new Date(Math.min(...futureDue)) : null;

  return (
    <div>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
      />
      {filters && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-zinc-300">
          <span>{filters}</span>
          <LinkButton to={paths.reviewTrain()} variant="secondary">{t.clearFilters}</LinkButton>
        </div>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label={t.dueToday} value={queue.length} tone={queue.length > 0 ? 'bad' : 'good'} />
        <StatTile label={t.solvedNow} value={solved} />
        <StatTile label={t.mastered} value={`${stats.mastered}/${stats.total}`} hint={t.masteredHint} />
        <StatTile label={t.fresh} value={stats.fresh} hint={t.freshHint} />
      </div>

      {stats.waiting > 0 && <p className="mb-4 text-sm text-zinc-400">{t.waiting(stats.waiting, NEW_PER_DAY)}</p>}

      {puzzles.length === 0 && filters ? (
        <Card>{t.noMatches}</Card>
      ) : puzzles.length === 0 ? (
        <Card>
          <p className="text-zinc-300">{t.none}</p>
          <p className="mt-1 text-sm text-zinc-400">{t.noneHelp}</p>
          <div className="mt-4 flex gap-2">
            <LinkButton to={paths.review()} variant="primary">
              {c.myGames}
            </LinkButton>
            <LinkButton to={paths.reviewImport()} variant="secondary">
              {c.importGames}
            </LinkButton>
          </div>
        </Card>
      ) : !current ? (
        <Card>
          <p className="text-lg font-semibold text-emerald-300">{t.allDone}</p>
          <p className="mt-1 text-sm text-zinc-400">
            {t.noPending}
            {nextDue && t.nextReview(formatDate(nextDue.toISOString(), locale))}
            {t.intervals(BOX_INTERVAL_DAYS.slice(1).join(', '))}
          </p>
        </Card>
      ) : (
        <PuzzleCard key={current.id} puzzle={current} onRecord={record} onNext={finish} remaining={queue.length} />
      )}
    </div>
  );
}

function PuzzleCard({
  puzzle,
  onRecord,
  onNext,
  remaining,
}: {
  puzzle: Puzzle;
  onRecord: (p: Puzzle, correct: boolean, hinted: boolean) => void;
  onNext: (p: Puzzle) => void;
  remaining: number;
}) {
  const t = useMessages(DRILLS);
  const c = useMessages(COMMON);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const [fen, setFen] = useState(puzzle.fen);
  const [mode, setMode] = useState<Mode>('solving');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [tried, setTried] = useState<{ from: string; to: string } | null>(null);
  const [hint, setHint] = useState(false);
  const recorded = useRef(false);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => {
    introduceDrill(puzzle.id);
    return () => ctrl.current?.abort();
  }, [puzzle.id]);

  function recordOnce(correct: boolean) {
    if (recorded.current) return;
    recorded.current = true;
    onRecord(puzzle, correct, hint);
  }

  function onMove(m: BoardMove): boolean {
    if (mode !== 'solving' && mode !== 'wrong') return false;
    const chess = new Chess(puzzle.fen);
    let after: string;
    let uci: string;
    let san: string;
    try {
      const mv = chess.move({ from: m.from, to: m.to, promotion: m.promotion });
      after = mv.after;
      uci = mv.lan;
      san = mv.san;
    } catch {
      return false;
    }
    setFen(after);
    setTried({ from: m.from, to: m.to });
    const verdict = checkDrillMove(puzzle, uci);
    if (verdict === 'best' || verdict === 'good') {
      setMode('correct');
      setFeedback({ kind: verdict, san });
      recordOnce(true);
      return true;
    }
    if (verdict === 'played') {
      setMode('wrong');
      setFeedback({ kind: 'played', san });
      recordOnce(false);
      return true;
    }
    setMode('checking');
    setFeedback({ kind: 'checking' });
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    recheckDrillMove(puzzle, after, getEngine(), { depth: 14, signal: c.signal })
      .then((r) => {
        if (c.signal.aborted) return;
        if (r.accepted) {
          setMode('correct');
          setFeedback({ kind: 'alsoGood', san });
          recordOnce(true);
        } else {
          setMode('wrong');
          setFeedback({ kind: 'notBest', san, winLoss: r.winLoss });
          recordOnce(false);
        }
      })
      .catch((e: unknown) => {
        if (c.signal.aborted || (e instanceof Error && e.name === 'AbortError')) return;
        setMode('wrong');
        setFeedback({ kind: 'notExpected', san });
        recordOnce(false);
      });
    return true;
  }

  function retry() {
    setFen(puzzle.fen);
    setTried(null);
    setMode('wrong');
    setFeedback({ kind: 'tryAnother' });
  }

  function reveal() {
    ctrl.current?.abort();
    recordOnce(false);
    setFen(puzzle.fen);
    setTried(null);
    setMode('revealed');
    setFeedback(null);
  }

  const solvedOrRevealed = mode === 'correct' || mode === 'revealed';
  const arrows: BoardArrow[] = [];
  if (mode === 'revealed') arrows.push({ from: puzzle.bestMove.slice(0, 2), to: puzzle.bestMove.slice(2, 4), color: BEST_ARROW });
  const squareStyles: Record<string, CSSProperties> = {};
  if (hint && !solvedOrRevealed) squareStyles[puzzle.bestMove.slice(0, 2)] = { boxShadow: 'inset 0 0 0 4px rgba(250, 204, 21, 0.9)' };
  const showWrongBoard = mode === 'wrong' && fen !== puzzle.fen;
  const moveLabel = `${puzzle.moveNumber}${puzzle.color === 'white' ? '.' : '...'}`;
  const best = puzzle.bestSan ?? '';
  const feedbackText = (f: Feedback): string => {
    switch (f.kind) {
      case 'best':
        return t.fbBest(f.san);
      case 'good':
        return t.fbGood(f.san, best);
      case 'played':
        return t.fbPlayed(f.san);
      case 'checking':
        return t.fbChecking;
      case 'alsoGood':
        return t.fbAlsoGood(f.san, best);
      case 'notBest':
        return t.fbNotBest(f.san, fixed(f.winLoss, 0, locale));
      case 'notExpected':
        return t.fbNotExpected(f.san);
      case 'tryAnother':
        return t.fbTryAnother;
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]">
      <div className="min-w-0">
        <Board
          fen={fen}
          orientation={puzzle.color}
          onMove={onMove}
          interactive={mode === 'solving' || (mode === 'wrong' && !showWrongBoard)}
          arrows={arrows}
          lastMove={tried}
          squareStyles={squareStyles}
        />
        <p className="mt-2 text-xs text-zinc-500">{t.remaining(remaining)}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Card title={t.findBest}>
          <p className="text-lg font-semibold">{t.toMove(l.color[puzzle.color], moveLabel)}</p>
          <p className="mt-1 text-sm text-zinc-400">
            {t.gameAgainst(playerName(puzzle.opponent, locale))} · {l.phase[puzzle.phase]} · {displayOpening(puzzle.opening, locale)}
          </p>
          <p className="mt-1 text-sm text-zinc-400">
            {t.evalBefore}
            <span className="text-zinc-200">{formatScore(puzzle.evalBefore)}</span>
          </p>

          {feedback && (
            <div
              className={
                mode === 'correct'
                  ? 'mt-3 rounded-lg border border-emerald-800 bg-emerald-950/10 p-3 text-sm text-emerald-200'
                  : mode === 'checking'
                    ? 'mt-3 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-300'
                    : 'mt-3 rounded-lg border border-red-900 bg-red-950/10 p-3 text-sm text-red-200'
              }
              role="status"
            >
              {mode === 'checking' && <Spinner className="h-4 w-4" />}
              {fig(feedbackText(feedback))}
            </div>
          )}

          {solvedOrRevealed && (
            <div className="mt-3 space-y-2 text-sm">
              <p>
                <span className="text-zinc-400">{t.solution}</span>
                <span className="font-mono text-emerald-300">{figLine(puzzle.fen, puzzle.solutionSan.length ? puzzle.solutionSan : [puzzle.bestSan ?? ''])}</span>
              </p>
              <p>
                <span className="text-zinc-400">{t.youPlayed}</span>
                <span className="font-mono" style={{ color: CLASS_COLOR[puzzle.classification] }}>
                  {fig(puzzle.playedSan)}
                </span>{' '}
                <span className="text-zinc-400">
                  {t.playedDetail(l.classLabel[puzzle.classification], fixed(puzzle.winLoss, 0, locale))}
                </span>
              </p>
              {puzzle.motifs.length > 0 && (
                <p className="flex flex-wrap gap-1">
                  {puzzle.motifs.map((m) => (
                    <span key={m} className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                      {l.motif[m]}
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {mode === 'solving' && (
              <Button size="sm" onClick={() => setHint(true)} disabled={hint}>
                {t.hint}
              </Button>
            )}
            {showWrongBoard && (
              <Button size="sm" variant="primary" onClick={retry}>
                {t.retry}
              </Button>
            )}
            {!solvedOrRevealed && (
              <Button size="sm" variant="ghost" onClick={reveal} disabled={mode === 'checking'}>
                {t.reveal}
              </Button>
            )}
            {solvedOrRevealed && (
              <Button size="sm" variant="primary" onClick={() => onNext(puzzle)}>
                {t.next}
              </Button>
            )}
            {!solvedOrRevealed && (
              <Button size="sm" variant="ghost" onClick={() => onNext(puzzle)} disabled={mode === 'checking'}>
                {t.skip}
              </Button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1 border-t border-zinc-800 pt-3">
            <LinkButton to={paths.reviewGame(puzzle.gameId, puzzle.ply)}>{c.viewInGame}</LinkButton>
            <LinkButton to={paths.analysis({ fen: puzzle.fen })}>{c.analyzeOnBoard}</LinkButton>
          </div>
        </Card>
      </div>
    </div>
  );
}
