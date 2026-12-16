import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { BoardWorkspace, type WorkspaceSection } from '../../components/BoardWorkspace.tsx';
import { BOARD_ARROW } from '../../components/boardTheme.ts';
import { EvalBar } from '../../components/EvalBar.tsx';
import {
  Badge,
  Button,
  Checkbox,
  FeedbackBox,
  FirstIcon,
  FlipIcon,
  IconButton,
  LastIcon,
  NextIcon,
  PageHeader,
  PrevIcon,
  ProgressBar,
  Spinner,
  toast,
} from '../../components/ui.tsx';
import { createEngine, formatScore, getEngine, type AnalysisResult, type ChessEngine } from '../../engine/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displaySan, formatSanLine, gameOverReason, pvToSan, uciToMove } from '../../lib/chess.ts';
import { getGame, saveGame, type StoredGame } from '../../lib/games.ts';
import { keepInView } from '../../lib/keepInView.ts';
import { playMoveSound } from '../../lib/moveSound.ts';
import { ownsKeys } from '../../lib/ownsKeys.ts';
import { QUERY, paths } from '../../lib/paths.ts';
import { analyzePositions, buildGameReview, hashPgn } from '../review/analyze.ts';
import { ClassGlyph } from '../review/ClassGlyph.tsx';
import { asSentence } from '../review/format.ts';
import { CLASS_COLOR, CLASS_TEXT, hasCompactGlyph, LABELS } from '../review/labels.ts';
import { candidateFromParsed, detectPlayerColor, parseGame } from '../review/pgn.ts';
import { loadAnalysis, loadProfile } from '../review/store.ts';
import type { OpeningBook } from '../review/book.ts';
import type { GameReview, StoredAnalysis } from '../review/types.ts';
import { GAME } from '../review/messages.ts';
import { ClassLegend } from '../review/ui.tsx';
import { useBook } from '../review/useBook.ts';
import {
  BATCH_SETTINGS,
  MIN_CLASSIFY_DEPTH,
  classesFromReview,
  classifyLine,
  positionsToAnalyze,
  rememberEval,
  toPositionEval,
  type EvalCache,
  type LineMoveClass,
} from './classify.ts';
import { currentFen, goTo, linePgn, newLine, parseInput, playMove, reviewPgn, type MoveLine } from './line.ts';
import { analysisMessages, type AnalysisMessages } from './messages.ts';

/** Status line text, resolved at render time so it follows the current locale. */
type StatusMessage = { text: (m: AnalysisMessages) => string; tone: 'error' | 'ok' };

/** The Load section's outcome: what failed, or how many moves the last successful load brought. */
type LoadStatus = { urlError: boolean; inputError: boolean; loaded: number | null };

type Section = 'engine' | 'moves' | 'load';

const ANALYSIS_DEPTH = 22;
const MULTI_PV = 3;
/** Arrow and side-bar tone of each engine line, by `multipv`: best, second, third. */
const LINE_COLORS = [BOARD_ARROW.success, BOARD_ARROW.info, BOARD_ARROW.accent] as const;

function lineColor(multipv: number): string {
  return LINE_COLORS[Math.min(Math.max(multipv, 1), LINE_COLORS.length) - 1];
}

function initialLine(params: URLSearchParams): { line: MoveLine; error: boolean } {
  const raw = params.get(QUERY.pgn) ?? params.get(QUERY.fen);
  if (!raw) return { line: newLine(), error: false };
  const parsed = parseInput(raw);
  return parsed ? { line: parsed, error: false } : { line: newLine(), error: true };
}

/** A stored game and its review analysis, when the game still exists and its analysis matches its PGN. */
type ReviewLink = { game: StoredGame; analysis: StoredAnalysis };

function reviewLink(gameId: string | null): ReviewLink | null {
  const game = gameId ? getGame(gameId) : undefined;
  const analysis = game ? loadAnalysis(game.id) : null;
  return game && analysis && analysis.pgnHash === hashPgn(game.pgn) ? { game, analysis } : null;
}

/**
 * The review of a linked game, built the way the review page builds it (the book changes the
 * classes: Book moves). Pure: unlike `loadReview`, it writes nothing, so it can run during render.
 */
function linkedReview(link: ReviewLink | null, book: OpeningBook | null): GameReview | null {
  if (!link) return null;
  const { game, analysis } = link;
  try {
    return buildGameReview(game.id, game.pgn, analysis.positions, analysis.settings, analysis.analyzedAt, { book });
  } catch {
    return null;
  }
}

export default function AnalysisPage() {
  const [params] = useSearchParams();
  const key = `${params.get(QUERY.fen) ?? ''}|${params.get(QUERY.pgn) ?? ''}|${params.get(QUERY.game) ?? ''}`;
  // Remount when the URL position changes so state re-initializes from it.
  return <AnalysisBoard key={key} params={params} />;
}

function AnalysisBoard({ params }: { params: URLSearchParams }) {
  const locale = useLocale();
  const m = useMessages(analysisMessages);
  const l = useMessages(LABELS);
  const g = useMessages(GAME);
  const navigate = useNavigate();
  const book = useBook();
  /**
   * The game this board was opened from, with its review analysis (`?game=`). Its review's classes
   * label the moves the line shares with it; loading or starting another line drops the link.
   */
  const [link, setLink] = useState(() => reviewLink(params.get(QUERY.game)));
  /**
   * Engine results per position, for move classification (live analysis + batch). A game opened
   * from its review starts with the review's raw evaluations (those deep enough to keep), so the
   * batch does not search those positions again.
   */
  const [evals, setEvals] = useState<EvalCache>(() => link?.analysis.positions.reduce(rememberEval, {}) ?? {});
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null);
  const batchRun = useRef<{ ctrl: AbortController; engine: ChessEngine } | null>(null);
  const [init] = useState(() => initialLine(params));
  const [line, setLine] = useState<MoveLine>(init.line);
  const [orientation, setOrientation] = useState<'white' | 'black'>(() =>
    init.line.startFen.split(' ')[1] === 'b' && init.line.plies.length === 0 ? 'black' : 'white',
  );
  const [engineOn, setEngineOn] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  /** Raw engine error message ('' → generic localized text), or null. */
  const [engineError, setEngineError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState('');
  const [loadStatus, setLoadStatus] = useState<LoadStatus>({ urlError: init.error, inputError: false, loaded: null });
  /** The label ('FEN' or 'PGN') of a copy that failed, until the next copy succeeds. */
  const [copyError, setCopyError] = useState<string | null>(null);
  /** The outcome of classifying or opening the full review, shown in the Moves section. */
  const [batchNote, setBatchNote] = useState<StatusMessage | null>(null);
  const [section, setSection] = useState<Section>(init.error ? 'load' : 'engine');

  const fen = currentFen(line);
  const gameOver = useMemo(() => {
    try {
      const chess = new Chess(fen);
      const reason = gameOverReason(chess, locale);
      return reason ? { reason, checkmate: chess.isCheckmate() } : null;
    } catch {
      return null;
    }
  }, [fen, locale]);
  // Moves of the line up to the cursor: the engine gets them so it sees repetitions.
  const lineStart = line.startFen;
  const movesToHere = useMemo(() => line.plies.slice(0, line.index).map((p) => p.uci).join(' '), [line.plies, line.index]);

  // Live engine analysis of the current position.
  useEffect(() => {
    if (!engineOn) return;
    const ctrl = new AbortController();
    const engine = getEngine();
    const remember = (res: AnalysisResult) => {
      if (res.fen === fen && res.depth >= MIN_CLASSIFY_DEPTH) setEvals((c) => rememberEval(c, toPositionEval(res)));
    };
    engine
      .analyze(fen, {
        depth: ANALYSIS_DEPTH,
        multiPv: MULTI_PV,
        signal: ctrl.signal,
        history: movesToHere ? { start: lineStart, moves: movesToHere.split(' ') } : undefined,
        onUpdate: (partial) => {
          setAnalysis(partial);
          remember(partial);
        },
      })
      .then((res) => {
        setAnalysis(res);
        setEngineError(null);
        remember(res);
      })
      .catch((err: Error) => {
        if (err.name !== 'AbortError') setEngineError(err.message || '');
      });
    return () => ctrl.abort();
  }, [fen, engineOn, lineStart, movesToHere, attempt]);

  function retryAnalysis() {
    setEngineError(null);
    setAttempt((n) => n + 1);
  }

  // Keyboard shortcuts, only where no control owns the key; a key with nothing to do is left alone.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || ownsKeys(e.target)) return;
      if (e.key === 'f') {
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
        e.preventDefault();
        return;
      }
      const to =
        e.key === 'ArrowLeft' ? line.index - 1
        : e.key === 'ArrowRight' ? line.index + 1
        : e.key === 'Home' ? 0
        : e.key === 'End' ? line.plies.length
        : null;
      if (to === null || to < 0 || to > line.plies.length || to === line.index) return;
      setLine(goTo(line, to));
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [line]);

  const current = engineOn && analysis && analysis.fen === fen ? analysis : null;
  const topScore = current?.lines[0]?.score ?? null;

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!current || !showArrows) return [];
    return current.lines
      .filter((l) => l.pv.length > 0)
      .sort((a, b) => b.multipv - a.multipv) // draw the best line last (on top)
      .map((l) => {
        const mv = uciToMove(l.pv[0]);
        return { from: mv.from, to: mv.to, color: lineColor(l.multipv) };
      });
  }, [current, showArrows]);

  // A game opened from its review shows the review's classes for the moves it shares with it.
  const reviewed = useMemo(() => linkedReview(link, book), [link, book]);

  const lastPly = line.index > 0 ? line.plies[line.index - 1] : null;
  const { startFen, plies, headers } = line;
  const fixed = useMemo(() => (reviewed ? classesFromReview(reviewed.moves, { startFen, plies }) : []), [reviewed, startFen, plies]);
  const classes = useMemo(
    () => classifyLine({ startFen, plies, index: plies.length, headers }, evals, book, undefined, fixed),
    [startFen, plies, headers, evals, book, fixed],
  );
  const lastClass = line.index > 0 ? classes[line.index - 1] : null;
  const lastFromReview = line.index > 0 && line.index <= fixed.length;
  const badge =
    lastPly && lastClass
      ? {
          square: lastPly.to,
          icon: <ClassGlyph cls={lastClass.classification} />,
          color: CLASS_COLOR[lastClass.classification],
          label: l.classLabel[lastClass.classification],
          compact: hasCompactGlyph(lastClass.classification),
        }
      : null;

  const stopBatch = useCallback(() => {
    const run = batchRun.current;
    batchRun.current = null;
    if (run) {
      run.ctrl.abort();
      run.engine.dispose();
    }
  }, []);
  // Never leave a batch engine running after leaving the page.
  useEffect(() => stopBatch, [stopBatch]);

  /** "Classificar lances": quick batch analysis of every position of the line with a dedicated engine. */
  function classifyAll() {
    stopBatch();
    const targets = positionsToAnalyze(line, evals, undefined, fixed.length);
    if (targets.length === 0) {
      setBatchNote({ text: (t) => t.classifyDone, tone: 'ok' });
      return;
    }
    const ctrl = new AbortController();
    const engine = createEngine();
    const run = { ctrl, engine };
    batchRun.current = run;
    setBatch({ done: 0, total: targets.length });
    setBatchNote(null);
    analyzePositions(targets.map((t) => t.fen), engine, BATCH_SETTINGS, {
      signal: ctrl.signal,
      histories: targets.map((t) => t.history),
      onProgress: (p) => {
        if (batchRun.current !== run) return;
        setBatch({ done: p.done, total: p.total });
        setEvals((c) => rememberEval(c, p.position));
      },
    })
      .then(() => {
        if (batchRun.current === run) setBatchNote({ text: (t) => t.classifyDone, tone: 'ok' });
      })
      .catch((err: Error) => {
        if (batchRun.current === run && err.name !== 'AbortError') {
          const detail = err.message;
          setBatchNote({ text: (t) => t.classifyError(detail), tone: 'error' });
        }
      })
      .finally(() => {
        if (batchRun.current === run) {
          batchRun.current = null;
          engine.dispose();
        }
        setBatch((b) => (batchRun.current ? b : null));
      });
  }

  /** A whole new line: the old one's notes and any classification still running go with it. */
  function replaceLine(next: MoveLine) {
    stopBatch();
    setLink(null);
    setBatch(null);
    setBatchNote(null);
    setCopyError(null);
    setLine(next);
  }

  /** "Nova análise": an empty board, and the Load section forgets the last load's outcome. */
  function startNewAnalysis() {
    replaceLine(newLine());
    setLoadStatus({ urlError: false, inputError: false, loaded: null });
  }

  function cancelBatch() {
    stopBatch();
    setBatch(null);
    setBatchNote({ text: (t) => t.classifyCancelled, tone: 'ok' });
  }

  /** "Revisar partida completa": save the line as a game and open its full review. */
  function fullReview() {
    try {
      const pgn = reviewPgn(line);
      const cand = candidateFromParsed(pgn, parseGame(pgn));
      const game = saveGame({
        pgn: cand.pgn,
        white: cand.white,
        black: cand.black,
        result: cand.result,
        playerColor: detectPlayerColor(cand.white, cand.black, loadProfile().usernames),
        source: 'pgn',
        playedAt: cand.playedAt,
        opening: cand.opening,
      });
      if (game) navigate(paths.reviewGame(game.id));
      else setBatchNote({ text: (t) => t.saveFailed, tone: 'error' });
    } catch {
      setBatchNote({ text: (t) => t.invalidInput, tone: 'error' });
    }
  }

  function onMove(move: BoardMove): boolean {
    const next = playMove(line, move);
    if (!next) return false;
    setLine(next);
    return true;
  }

  function playUci(uci: string) {
    const next = playMove(line, uci);
    if (!next) return;
    setLine(next);
    playMoveSound(next.plies[next.index - 1].san);
  }

  function loadInput() {
    const parsed = parseInput(input);
    if (!parsed) {
      setLoadStatus((st) => ({ ...st, inputError: true, loaded: null }));
      return;
    }
    replaceLine(parsed);
    setInput('');
    setLoadStatus({ urlError: false, inputError: false, loaded: parsed.plies.length });
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(null);
      toast(m.copied(label));
    } catch {
      setCopyError(label);
    }
  }

  const flip = () => setOrientation((o) => (o === 'white' ? 'black' : 'white'));
  const atStart = line.index === 0;
  const atEnd = line.index >= line.plies.length;

  // The cursor's position: whose turn it is, or how the game ended.
  const status = gameOver
    ? `${gameOver.reason}${gameOver.checkmate ? (fen.split(' ')[1] === 'w' ? m.blackWon : m.whiteWon) : ''}`
    : fen.split(' ')[1] === 'w'
      ? m.whiteTurn
      : m.blackTurn;
  // Plain SAN for screen readers; a deeper search re-reads the line only if it changes the class.
  const moveSentence = lastPly && (lastClass ? l.classSentence[lastClass.classification](lastPly.san) : lastPly.san);
  const announcement = moveSentence ? `${asSentence(moveSentence)} ${status}` : status;

  let feedback: ReactNode = null;
  if (lastPly && lastClass) {
    const cls = lastClass.classification;
    feedback = (
      <div className="flex flex-col items-start gap-1">
        <p
          className="inline-flex items-center gap-1.5 rounded-control px-2 py-0.5 text-sm font-semibold tabular-nums"
          style={{ backgroundColor: CLASS_COLOR[cls], color: 'var(--zz-class-fg)' }}
          data-testid="move-class"
        >
          <ClassGlyph cls={cls} />
          <span>{l.classSentence[cls](displaySan(lastPly.san))}</span>
        </p>
        <p className="text-xs text-fg-muted">{l.classHelp[cls]}</p>
        {lastFromReview && <p className="text-xs text-fg-muted">{m.fromReview}</p>}
      </div>
    );
  } else if (lastPly) {
    feedback = <p className="text-sm font-semibold text-fg tabular-nums">{displaySan(lastPly.san)}</p>;
  }

  const controls = (
    <>
      <IconButton icon={FirstIcon} aria-label={m.nav.start} variant="secondary" onClick={() => setLine((l) => goTo(l, 0))} disabled={atStart} />
      <IconButton icon={PrevIcon} aria-label={m.nav.prev} variant="secondary" onClick={() => setLine((l) => goTo(l, l.index - 1))} disabled={atStart} />
      <IconButton icon={NextIcon} aria-label={m.nav.next} variant="secondary" onClick={() => setLine((l) => goTo(l, l.index + 1))} disabled={atEnd} />
      <IconButton icon={LastIcon} aria-label={m.nav.end} variant="secondary" onClick={() => setLine((l) => goTo(l, l.plies.length))} disabled={atEnd} />
      <IconButton icon={FlipIcon} aria-label={m.flip} title={`${m.flip}. ${m.flipHint}`} aria-keyshortcuts="F" onClick={flip} />
    </>
  );

  let engineBody: ReactNode;
  if (!engineOn) engineBody = <p className="text-sm text-fg-muted">{m.engineOff}</p>;
  else if (engineError !== null) {
    engineBody = (
      <FeedbackBox
        tone="danger"
        role="alert"
        title={engineError || m.engineError}
        actions={<Button size="sm" onClick={retryAnalysis}>{m.retry}</Button>}
      />
    );
  } else if (gameOver) engineBody = <p className="text-sm text-fg">{status}</p>;
  else if (!current || current.lines.length === 0) {
    engineBody = (
      <div className="flex items-center gap-2 text-sm text-fg-muted">
        {/* The text says the same; the spinner is only seen. */}
        <Spinner size="sm" decorative className="shrink-0" />
        {m.calculating}
      </div>
    );
  } else {
    engineBody = (
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between text-xs text-fg-muted">
          <span>{m.engineName}</span>
          <span data-testid="engine-depth" className="tabular-nums">{m.depth(current.depth)}</span>
        </div>
        <ul className="flex flex-col gap-1.5">
          {current.lines.map((pvLine) => {
            const sans = pvToSan(fen, pvLine.pv, 12).map((san) => displaySan(san));
            return (
              <li key={pvLine.multipv}>
                <button
                  type="button"
                  onClick={() => pvLine.pv[0] && playUci(pvLine.pv[0])}
                  className="flex w-full items-start gap-2 rounded-control border-l-[3px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-surface-2"
                  style={{ borderLeftColor: lineColor(pvLine.multipv) }}
                  title={m.playFirstMove}
                >
                  <Badge size="sm" className="mt-0.5 shrink-0 tabular-nums">
                    {formatScore(pvLine.score)}
                  </Badge>
                  <span className="min-w-0 flex-1 break-words text-sm text-fg tabular-nums">{formatSanLine(fen, sans)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const enginePanel = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4">
        <Checkbox label={m.arrows} checked={showArrows} onChange={(e) => setShowArrows(e.target.checked)} />
        <Checkbox label={m.stockfish} checked={engineOn} onChange={(e) => setEngineOn(e.target.checked)} />
      </div>
      {engineBody}
    </div>
  );

  const movesPanel = (
    <div className="flex flex-col gap-3">
      {line.plies.length > 0 && (
        <div className="flex flex-col gap-3 border-b border-line pb-3">
          {batch ? (
            <div className="flex items-center gap-3">
              <Spinner size="sm" decorative className="shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-xs text-fg-muted tabular-nums">
                  {m.classifying(Math.min(batch.done + 1, batch.total), batch.total)}
                </span>
                <ProgressBar value={batch.done} max={batch.total} aria-label={m.classify} showValue size="sm" />
              </div>
              <Button size="sm" variant="danger" onClick={cancelBatch}>
                {m.cancel}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={classifyAll} title={m.classifyHint}>
                {m.classify}
              </Button>
              <Button size="sm" variant="ghost" onClick={fullReview} title={m.fullReviewHint}>
                {m.fullReview}
              </Button>
            </div>
          )}
          {batchNote &&
            (batchNote.tone === 'error' ? (
              <FeedbackBox tone="danger" role="alert" title={batchNote.text(m)} />
            ) : (
              <p className="text-sm text-fg-muted">{batchNote.text(m)}</p>
            ))}
        </div>
      )}
      {fixed.length > 0 && <p className="text-xs text-fg-muted">{m.reviewNote}</p>}
      <MoveList line={line} classes={classes} shown={section === 'moves'} onSelect={(i) => setLine((l) => goTo(l, i))} />
      {line.plies.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-fg-muted">{g.legend}</summary>
          <ClassLegend />
        </details>
      )}
    </div>
  );

  const loadPanel = (
    <div className="flex flex-col gap-3">
      <textarea
        aria-label={m.load}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={m.placeholder}
        rows={3}
        className="w-full resize-y rounded-control border border-line bg-surface p-2 font-mono text-xs text-fg placeholder:text-fg-muted focus:border-line-strong"
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={loadInput} disabled={!input.trim()}>
          {m.loadButton}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => copy(fen, 'FEN')}>
          {m.copyFen}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => copy(linePgn(line), 'PGN')} disabled={line.plies.length === 0}>
          {m.copyPgn}
        </Button>
      </div>
      {(loadStatus.urlError || loadStatus.inputError) && (
        <FeedbackBox tone="danger" role="alert">
          {loadStatus.urlError && <p>{m.urlError}</p>}
          {loadStatus.inputError && <p>{m.invalidInput}</p>}
        </FeedbackBox>
      )}
      {copyError && <FeedbackBox tone="danger" role="alert" title={m.copyFailed(copyError)} />}
      {loadStatus.loaded !== null && (
        <p className="text-sm text-fg-muted">{loadStatus.loaded ? m.loadedGame(loadStatus.loaded) : m.loadedPosition}</p>
      )}
      <p className="break-all font-mono text-xs text-fg-muted">{fen}</p>
    </div>
  );

  const sections: WorkspaceSection<Section>[] = [
    { key: 'engine', label: m.engine, content: enginePanel },
    { key: 'moves', label: m.moves, content: movesPanel },
    { key: 'load', label: m.loadTab, content: loadPanel },
  ];

  return (
    <div>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
        actions={
          <Button size="sm" onClick={startNewAnalysis}>
            {m.newAnalysis}
          </Button>
        }
      />
      <BoardWorkspace
        board={<Board fen={fen} orientation={orientation} onMove={onMove} arrows={arrows} lastMove={lastPly} squareBadge={badge} />}
        evalBar={engineOn ? <EvalBar score={topScore} orientation={orientation} /> : undefined}
        controls={controls}
        feedback={feedback}
        announcement={announcement}
        panelLabel={m.title}
        sections={sections}
        active={section}
        onChange={setSection}
      />
    </div>
  );
}

function MoveList({
  line,
  classes,
  shown,
  onSelect,
}: {
  line: MoveLine;
  classes: (LineMoveClass | null)[];
  /** The Moves tab is the open one; on desktop the list can only be measured then. */
  shown: boolean;
  onSelect: (index: number) => void;
}) {
  const m = useMessages(analysisMessages);
  const l = useMessages(LABELS);
  const ref = useRef<HTMLOListElement>(null);
  const { index } = line;
  // Keep the selected move in view. Below lg the list is its own box; from lg up only the panel body
  // scrolls, so the scroller is the tab panel around the list. `lg` is BoardWorkspace's desktop
  // breakpoint too.
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const scroller = list.closest<HTMLElement>('[role="tabpanel"]') ?? list;
    if (index === 0) {
      scroller.scrollTop = 0;
      return;
    }
    const selected = list.querySelector<HTMLElement>(`[data-ply="${index}"]`);
    if (selected) keepInView(scroller, selected, 'y');
  }, [index, shown]);
  if (line.plies.length === 0) return <p className="text-sm text-fg-muted">{m.makeAMove}</p>;
  const fenParts = line.startFen.split(' ');
  const blackFirst = fenParts[1] === 'b';
  const firstNo = Number(fenParts[5]) || 1;
  const rows: Array<{ no: number; white: number | null; black: number | null }> = [];
  line.plies.forEach((_, i) => {
    const ply = i + (blackFirst ? 1 : 0);
    const no = firstNo + Math.floor(ply / 2);
    if (ply % 2 === 0) rows.push({ no, white: i, black: null });
    else if (rows.length && rows[rows.length - 1].no === no) rows[rows.length - 1].black = i;
    else rows.push({ no, white: null, black: i });
  });

  const cell = (i: number | null) => {
    if (i === null) return <span className="px-2 text-fg-muted">…</span>;
    const cls = classes[i]?.classification;
    return (
      <button
        type="button"
        data-ply={i + 1}
        onClick={() => onSelect(i + 1)}
        className={cn(
          'flex items-center justify-between gap-1 rounded-control px-2 py-0.5 text-left text-sm tabular-nums transition-colors duration-150',
          line.index === i + 1 ? 'bg-accent-soft text-accent-on-soft' : 'text-fg hover:bg-surface-2',
        )}
      >
        <span>{displaySan(line.plies[i].san)}</span>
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
    <ol ref={ref} className="-m-1 grid max-h-64 scroll-py-1 grid-cols-[2.5rem_1fr_1fr] gap-y-0.5 overflow-y-auto p-1 lg:max-h-none lg:overflow-visible">
      {rows.map((r) => (
        <li key={r.no} className="contents">
          <span className="py-0.5 text-right text-sm text-fg-muted tabular-nums">{r.no}.</span>
          {cell(r.white)}
          {cell(r.black)}
        </li>
      ))}
    </ol>
  );
}
