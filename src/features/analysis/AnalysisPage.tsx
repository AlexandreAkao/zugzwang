import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Board, type BoardArrow, type BoardMove } from '../../components/Board.tsx';
import { EvalBar } from '../../components/EvalBar.tsx';
import { Button, Card, FeedbackBox, PageHeader, Spinner } from '../../components/ui.tsx';
import { createEngine, formatScore, getEngine, type AnalysisResult, type ChessEngine } from '../../engine/index.ts';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { displaySan, formatSanLine, gameOverReason, pvToSan, uciToMove } from '../../lib/chess.ts';
import { saveGame } from '../../lib/games.ts';
import { playMoveSound } from '../../lib/moveSound.ts';
import { QUERY, paths } from '../../lib/paths.ts';
import { analyzePositions } from '../review/analyze.ts';
import { ClassGlyph } from '../review/ClassGlyph.tsx';
import { CLASS_COLOR, CLASS_TEXT, hasCompactGlyph, LABELS } from '../review/labels.ts';
import { candidateFromParsed, detectPlayerColor, parseGame } from '../review/pgn.ts';
import { loadProfile } from '../review/store.ts';
import { ClassLegend } from '../review/ui.tsx';
import { useBook } from '../review/useBook.ts';
import {
  BATCH_SETTINGS,
  MIN_CLASSIFY_DEPTH,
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

const ANALYSIS_DEPTH = 22;
const MULTI_PV = 3;
const BOARD_MAX_WIDTH = 'min(100%, 640px, calc(100vh - 15rem))';
const LINE_COLORS = ['rgba(16, 185, 129, 0.85)', 'rgba(56, 189, 248, 0.7)', 'rgba(250, 204, 21, 0.6)'];

function initialLine(params: URLSearchParams): { line: MoveLine; error: boolean } {
  const raw = params.get(QUERY.pgn) ?? params.get(QUERY.fen);
  if (!raw) return { line: newLine(), error: false };
  const parsed = parseInput(raw);
  return parsed ? { line: parsed, error: false } : { line: newLine(), error: true };
}

export default function AnalysisPage() {
  const [params] = useSearchParams();
  const key = `${params.get(QUERY.fen) ?? ''}|${params.get(QUERY.pgn) ?? ''}`;
  // Remount when the URL position changes so state re-initializes from it.
  return <AnalysisBoard key={key} params={params} />;
}

function AnalysisBoard({ params }: { params: URLSearchParams }) {
  const locale = useLocale();
  const m = useMessages(analysisMessages);
  const l = useMessages(LABELS);
  const navigate = useNavigate();
  const book = useBook();
  /** Engine results per position, for move classification (live analysis + batch). */
  const [evals, setEvals] = useState<EvalCache>({});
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
  const [message, setMessage] = useState<StatusMessage | null>(
    init.error ? { text: (t) => t.urlError, tone: 'error' } : null,
  );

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

  // Keyboard navigation.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === 'ArrowLeft') setLine((l) => goTo(l, l.index - 1));
      else if (e.key === 'ArrowRight') setLine((l) => goTo(l, l.index + 1));
      else if (e.key === 'Home') setLine((l) => goTo(l, 0));
      else if (e.key === 'End') setLine((l) => goTo(l, l.plies.length));
      else if (e.key === 'f') setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const current = engineOn && analysis && analysis.fen === fen ? analysis : null;
  const topScore = current?.lines[0]?.score ?? null;

  const arrows = useMemo<BoardArrow[]>(() => {
    if (!current || !showArrows) return [];
    return current.lines
      .filter((l) => l.pv.length > 0)
      .map((l, i) => {
        const mv = uciToMove(l.pv[0]);
        return { from: mv.from, to: mv.to, color: LINE_COLORS[i] ?? LINE_COLORS[2] };
      })
      .reverse(); // draw the best line last (on top)
  }, [current, showArrows]);

  const lastPly = line.index > 0 ? line.plies[line.index - 1] : null;
  const { startFen, plies, headers } = line;
  const classes = useMemo(() => classifyLine({ startFen, plies, index: plies.length, headers }, evals, book), [startFen, plies, headers, evals, book]);
  const lastClass = line.index > 0 ? classes[line.index - 1] : null;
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
    const targets = positionsToAnalyze(line, evals);
    if (targets.length === 0) {
      setMessage({ text: (t) => t.classifyDone, tone: 'ok' });
      return;
    }
    const ctrl = new AbortController();
    const engine = createEngine();
    const run = { ctrl, engine };
    batchRun.current = run;
    setBatch({ done: 0, total: targets.length });
    setMessage(null);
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
        if (batchRun.current === run) setMessage({ text: (t) => t.classifyDone, tone: 'ok' });
      })
      .catch((err: Error) => {
        if (batchRun.current === run && err.name !== 'AbortError') {
          const detail = err.message;
          setMessage({ text: (t) => t.classifyError(detail), tone: 'error' });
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

  function cancelBatch() {
    stopBatch();
    setBatch(null);
    setMessage({ text: (t) => t.classifyCancelled, tone: 'ok' });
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
      else setMessage({ text: (t) => t.saveFailed, tone: 'error' });
    } catch {
      setMessage({ text: (t) => t.invalidInput, tone: 'error' });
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
      setMessage({ text: (t) => t.invalidInput, tone: 'error' });
      return;
    }
    setLine(parsed);
    setInput('');
    const n = parsed.plies.length;
    setMessage({ text: (t) => (n ? t.loadedGame(n) : t.loadedPosition), tone: 'ok' });
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: (t) => t.copied(label), tone: 'ok' });
    } catch {
      setMessage({ text: (t) => t.copyFailed(label), tone: 'error' });
    }
  }

  return (
    <div>
      <PageHeader
        title={m.title}
        subtitle={m.subtitle}
        actions={
          <>
            <Button size="sm" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))} title={m.flipHint}>
              {m.flip}
            </Button>
            <Button size="sm" onClick={() => setLine(newLine())}>
              {m.newAnalysis}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="w-full" style={{ maxWidth: BOARD_MAX_WIDTH }}>
          <div className="flex gap-2">
            {engineOn && <EvalBar score={topScore} orientation={orientation} className="self-stretch" />}
            <div className="min-w-0 flex-1">
              <Board fen={fen} orientation={orientation} onMove={onMove} arrows={arrows} lastMove={lastPly} squareBadge={badge} />
            </div>
          </div>
          <div>
            <div className="mt-3 flex items-center justify-center gap-2">
              <NavButton label={m.nav.start} onClick={() => setLine((l) => goTo(l, 0))} disabled={line.index === 0}>⏮</NavButton>
              <NavButton label={m.nav.prev} onClick={() => setLine((l) => goTo(l, l.index - 1))} disabled={line.index === 0}>◀</NavButton>
              <NavButton label={m.nav.next} onClick={() => setLine((l) => goTo(l, l.index + 1))} disabled={line.index >= line.plies.length}>▶</NavButton>
              <NavButton label={m.nav.end} onClick={() => setLine((l) => goTo(l, l.plies.length))} disabled={line.index >= line.plies.length}>⏭</NavButton>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card
            title={m.engine}
            actions={
              <div className="flex items-center gap-3 text-xs text-zinc-400">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={showArrows} onChange={(e) => setShowArrows(e.target.checked)} className="accent-emerald-500" />
                  {m.arrows}
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={engineOn} onChange={(e) => setEngineOn(e.target.checked)} className="accent-emerald-500" />
                  Stockfish
                </label>
              </div>
            }
          >
            {!engineOn ? (
              <p className="text-sm text-zinc-500">{m.engineOff}</p>
            ) : engineError !== null ? (
              <FeedbackBox
                tone="danger"
                role="alert"
                title={engineError || m.engineError}
                actions={<Button size="sm" onClick={retryAnalysis}>{m.retry}</Button>}
              />
            ) : gameOver ? (
              <p className="text-sm text-zinc-300">
                {gameOver.reason}
                {gameOver.checkmate && (fen.split(' ')[1] === 'w' ? m.blackWon : m.whiteWon)}
              </p>
            ) : !current || current.lines.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Spinner className="h-4 w-4" /> {m.calculating}
              </div>
            ) : (
              <div>
                <div className="mb-2 flex items-baseline justify-between text-xs text-zinc-500">
                  <span>Stockfish 19 · lite</span>
                  <span data-testid="engine-depth">{m.depth(current.depth)}</span>
                </div>
                <ul className="space-y-1.5">
                  {current.lines.map((l, i) => {
                    const sans = pvToSan(fen, l.pv, 12).map((san) => displaySan(san));
                    return (
                      <li key={l.multipv}>
                        <button
                          type="button"
                          onClick={() => l.pv[0] && playUci(l.pv[0])}
                          className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-zinc-800"
                          title={m.playFirstMove}
                        >
                          <span
                            className={cn(
                              'mt-0.5 min-w-14 rounded px-1.5 py-0.5 text-center font-mono text-xs font-semibold',
                              l.score.type === 'mate' || Math.abs(l.score.value) >= 50
                                ? l.score.value >= 0
                                  ? 'bg-neutral-100 text-neutral-900'
                                  : 'bg-neutral-900 text-neutral-100 ring-1 ring-zinc-700'
                                : 'bg-zinc-700 text-zinc-100',
                            )}
                            style={{ borderLeft: `3px solid ${LINE_COLORS[i] ?? LINE_COLORS[2]}` }}
                          >
                            {formatScore(l.score)}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-mono text-sm text-zinc-300" title={formatSanLine(fen, sans)}>
                            {formatSanLine(fen, sans)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>

          <Card title={m.moves}>
            {lastPly && lastClass && (
              <p
                className="mb-2 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold"
                style={{ backgroundColor: CLASS_COLOR[lastClass.classification], color: 'var(--zz-class-fg)' }}
                data-testid="move-class"
                title={l.classHelp[lastClass.classification]}
              >
                <ClassGlyph cls={lastClass.classification} />
                <span>{l.classSentence[lastClass.classification](displaySan(lastPly.san))}</span>
              </p>
            )}
            <MoveList line={line} classes={classes} onSelect={(i) => setLine((l) => goTo(l, i))} />
            {line.plies.length > 0 && (
              <div className="mt-3 border-t border-zinc-800 pt-3">
                {batch ? (
                  <div className="flex items-center gap-3">
                    <Spinner className="h-4 w-4" />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex justify-between text-xs text-zinc-400">
                        <span>{m.classifying(Math.min(batch.done + 1, batch.total), batch.total)}</span>
                        <span>{batch.total ? Math.round((batch.done / batch.total) * 100) : 0}%</span>
                      </div>
                      <div
                        className="h-1.5 overflow-hidden rounded-full bg-zinc-800"
                        role="progressbar"
                        aria-valuenow={batch.total ? Math.round((batch.done / batch.total) * 100) : 0}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div className="h-full bg-accent-500 transition-[width]" style={{ width: `${batch.total ? (batch.done / batch.total) * 100 : 0}%` }} />
                      </div>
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
                <ClassLegend />
              </div>
            )}
          </Card>

          <Card title={m.load}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={m.placeholder}
              rows={3}
              className="w-full resize-y rounded-lg border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-accent-500 focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-2">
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
            {message && (
              <p className={cn('mt-2 text-xs', message.tone === 'error' ? 'text-red-400' : 'text-accent-400')}>{message.text(m)}</p>
            )}
            <p className="mt-2 break-all font-mono text-[11px] text-zinc-500">{fen}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function NavButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Button size="sm" variant="secondary" onClick={onClick} disabled={disabled} aria-label={label} title={label} className="w-12">
      {children}
    </Button>
  );
}

function MoveList({
  line,
  classes,
  onSelect,
}: {
  line: MoveLine;
  classes: (LineMoveClass | null)[];
  onSelect: (index: number) => void;
}) {
  const m = useMessages(analysisMessages);
  const l = useMessages(LABELS);
  if (line.plies.length === 0) return <p className="text-sm text-zinc-500">{m.makeAMove}</p>;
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
    if (i === null) return <span className="px-2 text-zinc-600">…</span>;
    const cls = classes[i]?.classification;
    return (
      <button
        type="button"
        data-ply={i + 1}
        onClick={() => onSelect(i + 1)}
        className={cn(
          'flex items-center justify-between gap-1 rounded px-2 py-0.5 text-left font-mono text-sm',
          line.index === i + 1 ? 'bg-accent-500/20 text-accent-300' : 'text-zinc-200 hover:bg-zinc-800',
        )}
      >
        <span>{displaySan(line.plies[i].san)}</span>
        {cls && cls !== 'good' && (
          <span
            className="text-xs font-bold"
            style={{ color: CLASS_TEXT[cls] }}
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
    <div className="max-h-64 overflow-y-auto">
      <ol className="grid grid-cols-[2.5rem_1fr_1fr] gap-y-0.5">
        {rows.map((r) => (
          <li key={r.no} className="contents">
            <span className="py-0.5 text-right font-mono text-sm text-zinc-500">{r.no}.</span>
            {cell(r.white)}
            {cell(r.black)}
          </li>
        ))}
      </ol>
    </div>
  );
}
