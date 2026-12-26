import { Chess } from 'chess.js';
import type { ChessEngine, EngineLine, PositionHistory } from '../../engine/types';
import { uciToMove } from '../../lib/chess.ts';
import { fenTurn, gameAccuracy, judgeMove, positionWhiteWin, ratedWhiteWin, reconcileGame, sameMove } from './classify';
import { gameCurve, type GameCurve } from './ratingCurve.ts';
import { msg } from '../../i18n/index.ts';
import { getLoadedBook, startsInBook, type OpeningBook } from './book';
import { chancesOfReview, keepMistakesOf } from './chances';
import { explainReasons, renderReasons } from './explain';
import { classifyMove, explainClass, materialLost } from './moveClass';
import { ERRORS } from './messages';
import { parseGame, uciLineToSan } from './pgn';
import { detectPhases } from './phase';
import {
  ERROR_CLASSES,
  SERIOUS_CLASSES,
  emptyClassCounts,
  emptyPhaseCounts,
  type Color,
  type GameReview,
  type MistakeRecord,
  type MoveClass,
  type MoveReview,
  type PositionEval,
  type ReviewIndexEntry,
  type ReviewSettings,
  type TerminalKind,
} from './types';

/** Max win% gap to the best line for a move to count as "also good" in drills. */
export { GOOD_WINDOW as GOOD_MOVE_WINDOW } from './classify';
const STORED_PV_LENGTH = 10;

/** Cheap stable hash (djb2) to detect a stale cache when a game's PGN changes. */
export function hashPgn(pgn: string): string {
  let h = 5381;
  for (let i = 0; i < pgn.length; i++) h = ((h << 5) + h + pgn.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Checkmate or draw (stalemate, insufficient material, 50-move rule, threefold repetition if `chess` has the history). */
function chessTerminal(chess: Chess): TerminalKind | undefined {
  if (chess.isCheckmate()) return 'checkmate';
  if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isDraw()) return 'draw';
  return undefined;
}

/**
 * Checkmate / draw detection straight from a FEN (no engine needed). A FEN has
 * no history, so threefold repetition is invisible here: see `terminalsAlong`.
 */
export function terminalOf(fen: string): TerminalKind | undefined {
  try {
    return chessTerminal(new Chess(fen));
  } catch {
    /* invalid FEN: let the engine decide */
  }
  return undefined;
}

/**
 * Terminal flag of every position of a game (`[start, after move 1, …]`). The
 * moves are replayed, so the position reached for the third time is a draw.
 * Stops at the first illegal move: the result then has fewer than
 * `moves.length + 1` entries and the caller falls back to `terminalOf`.
 */
export function terminalsAlong(startFen: string, moves: readonly string[]): (TerminalKind | undefined)[] {
  const out: (TerminalKind | undefined)[] = [];
  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch {
    return out;
  }
  out.push(chessTerminal(chess));
  for (const uci of moves) {
    try {
      chess.move(uciToMove(uci));
    } catch {
      break;
    }
    out.push(chessTerminal(chess));
  }
  return out;
}

/** Evaluation of a terminal position, without the engine: checkmate = mate ±1 (the sign shows the winner), draw = 0. */
export function terminalPosition(fen: string, terminal: TerminalKind): PositionEval {
  return {
    fen,
    terminal,
    depth: 0,
    bestMove: null,
    lines: [],
    score: terminal === 'checkmate' ? { type: 'mate', value: fenTurn(fen) === 'white' ? -1 : 1 } : { type: 'cp', value: 0 },
  };
}

function abortError(): Error {
  const e = new Error(msg(ERRORS).analysisCancelled);
  e.name = 'AbortError';
  return e;
}

export interface AnalyzeProgress {
  done: number;
  total: number;
  /** Latest finished position (for live eval graph updates). */
  position: PositionEval;
}

export interface AnalyzePositionsOptions {
  signal?: AbortSignal;
  onProgress?: (p: AnalyzeProgress) => void;
  /**
   * Moves of the game when `fens` are its consecutive positions (`moves[i]` leads
   * from `fens[i]` to `fens[i + 1]`). Every search then gets the history and a
   * threefold repetition is a terminal draw. Ignored when the lengths disagree.
   */
  moves?: readonly string[];
  /** History per position (aligned with `fens`) when they are not consecutive; ignored when `moves` applies. */
  histories?: readonly (PositionHistory | undefined)[];
}

// Shared by the analysis board and the game review pool. Callers handle terminal positions.
export async function analyzePosition(
  fen: string,
  engine: ChessEngine,
  settings: ReviewSettings,
  signal?: AbortSignal,
  history?: PositionHistory,
): Promise<PositionEval> {
  const res = await engine.analyze(fen, {
    depth: settings.movetimeMs ? undefined : settings.depth,
    movetimeMs: settings.movetimeMs ?? undefined,
    multiPv: Math.max(1, settings.multiPv),
    signal,
    history,
  });
  const lines: EngineLine[] = [...res.lines]
    .sort((a, b) => a.multipv - b.multipv)
    .map((l) => ({ multipv: l.multipv, depth: l.depth, score: l.score, pv: l.pv.slice(0, STORED_PV_LENGTH) }));
  const bestMove = res.bestMove ?? lines[0]?.pv[0] ?? null;
  return {
    fen,
    depth: res.depth || lines[0]?.depth || 0,
    bestMove,
    lines,
    score: lines[0]?.score ?? { type: 'cp', value: 0 },
  };
}

/**
 * Analyze every position of a game with `engine`, sequentially.
 * Terminal positions are scored without the engine. Rejects with an Error named
 * 'AbortError' when `signal` aborts.
 */
export async function analyzePositions(
  fens: string[],
  engine: ChessEngine,
  settings: ReviewSettings,
  opts: AnalyzePositionsOptions = {},
): Promise<PositionEval[]> {
  const { signal, onProgress } = opts;
  const moves = opts.moves && opts.moves.length === fens.length - 1 ? opts.moves : null;
  const terminals = moves ? terminalsAlong(fens[0], moves) : [];
  await engine.ready();
  const out: PositionEval[] = [];
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) throw abortError();
    const fen = fens[i];
    const terminal = i < terminals.length ? terminals[i] : terminalOf(fen);
    let pos: PositionEval;
    if (terminal) {
      pos = terminalPosition(fen, terminal);
    } else {
      const history = moves ? (i > 0 ? { start: fens[0], moves: moves.slice(0, i) } : undefined) : opts.histories?.[i];
      pos = await analyzePosition(fen, engine, settings, signal, history);
    }
    out.push(pos);
    onProgress?.({ done: i + 1, total: fens.length, position: pos });
  }
  return out;
}

/**
 * Classifier generation written into index entries (`ReviewIndexEntry.classifier`):
 * 1 = chess.com classes without the opening book, 2 = with it; 3 and 4 = the
 * same once threefold repetition became a terminal draw. Entries below the
 * current generation are rebuilt from the cached evaluations (no re-analysis).
 * 5 and 6 are the classes by rating (without / with the book). Recalibrating
 * the rating curve must raise both constants by 2, or entries already at the
 * current generation are not rebuilt.
 */
export const CLASSIFIER_VERSION = 6;
/** Generation of entries built without the opening book (see `CLASSIFIER_VERSION`). */
export const CLASSIFIER_VERSION_NO_BOOK = 5;

export interface BuildOptions {
  /** Opening book for Book moves; defaults to the book if it has been loaded (`loadBook`). */
  book?: OpeningBook | null;
  /** Rating curve of the game; defaults to `gameCurve(headers)`. */
  curve?: GameCurve;
}

/**
 * Turn a game + its engine evaluations into the full per-move review. Every
 * class is derived here from the stored evaluations, so reviews cached by
 * older versions get the current classes without re-analysis.
 */
export function buildGameReview(
  gameId: string,
  pgn: string,
  positions: PositionEval[],
  settings: ReviewSettings,
  analyzedAt: string,
  opts: BuildOptions = {},
): GameReview {
  const book = opts.book === undefined ? getLoadedBook() : opts.book;
  const game = parseGame(pgn);
  const curve = opts.curve ?? gameCurve(game.headers);
  if (positions.length !== game.fens.length) {
    throw new Error(msg(ERRORS).analysisMismatch(positions.length, game.fens.length));
  }
  // Terminal flags come from the game itself, so analyses cached before threefold
  // repetition was detected get the draw without re-analysis.
  const terminals = terminalsAlong(game.startFen, game.plies.map((p) => p.uci));
  const evaluated = positions.map((p, i) => {
    const t = terminals[i];
    return t && p.terminal !== t ? terminalPosition(p.fen, t) : p;
  });
  const startPly =
    (game.startMoveNumber - 1) * 2 + (fenTurn(game.startFen) === 'black' ? 1 : 0);
  const phases = detectPhases(game.fens, startPly);
  const counts = { white: emptyClassCounts(), black: emptyClassCounts() };
  const phaseMoves = { white: emptyPhaseCounts(), black: emptyPhaseCounts() };

  const recon = reconcileGame(evaluated, game.plies);
  const moveAccs: number[] = [];
  let inBookSoFar = startsInBook(game.startFen, book);
  let prevClass: MoveClass | null = null;
  const moves: MoveReview[] = game.plies.map((p, i) => {
    const eff = recon.moves[i];
    const after = recon.values[i + 1];
    const j = judgeMove(eff.pos, after, p.color, p.uci, eff.bestMove, curve[p.color]);
    const bestMove = eff.bestMove;
    const bestPv = eff.bestPv.length ? eff.bestPv : bestMove ? [bestMove] : [];
    const bestLineSan = uciLineToSan(p.fenBefore, bestPv, STORED_PV_LENGTH);
    const bestSan = bestMove ? (uciLineToSan(p.fenBefore, [bestMove], 1)[0] ?? null) : null;
    const replyPv = recon.moves[i + 1]?.bestPv ?? evaluated[i + 1].lines[0]?.pv ?? [];
    const replyLineSan = uciLineToSan(p.fenAfter, replyPv, 8);
    const goodMoves = eff.goodMoves.filter((m) => j.classification === 'best' || !sameMove(m, p.uci));
    moveAccs.push(j.accuracy);

    const lost = materialLost(p.fenBefore, p.uci, replyPv, p.color);
    const classification = classifyMove({
      judgement: j,
      mover: p.color,
      fenBefore: p.fenBefore,
      fenAfter: p.fenAfter,
      uci: p.uci,
      inBook: inBookSoFar && !!book?.has(p.fenAfter),
      lines: evaluated[i].lines,
      replyPv,
      prevOpponentClass: prevClass,
    });
    inBookSoFar = classification === 'book';
    prevClass = classification;

    const isBest = j.classification === 'best' || (!!bestMove && sameMove(p.uci, bestMove));
    const expl = explainReasons({
      mover: p.color,
      classification: explainClass(classification, j.classification),
      fenBefore: p.fenBefore,
      fenAfter: p.fenAfter,
      san: p.san,
      to: p.to,
      captured: p.captured,
      winBefore: j.winBefore,
      winAfter: j.winAfter,
      missedMate: j.missedMate,
      allowedMate: j.allowedMate,
      bestSan,
      bestPv,
      replyPv,
      isBest,
    });

    counts[p.color][classification]++;
    phaseMoves[p.color][phases[i]]++;

    return {
      ply: p.ply,
      moveNumber: p.moveNumber,
      color: p.color,
      san: p.san,
      uci: p.uci,
      piece: p.piece,
      captured: p.captured,
      from: p.from,
      to: p.to,
      fenBefore: p.fenBefore,
      fenAfter: p.fenAfter,
      evalBefore: eff.pos.score,
      evalAfter: after.score,
      terminalAfter: after.terminal,
      winBefore: j.winBefore,
      winAfter: j.winAfter,
      winLoss: j.winLoss,
      ratedWinBefore: j.rated.winBefore,
      ratedWinAfter: j.rated.winAfter,
      ratedWinLoss: j.rated.winLoss,
      materialLost: lost,
      accuracy: j.accuracy,
      classification,
      judged: j.classification,
      missedMate: j.missedMate,
      allowedMate: j.allowedMate,
      bestMove,
      bestSan,
      bestLineSan,
      replyLineSan,
      goodMoves,
      phase: phases[i],
      motifs: expl.motifs,
      reasons: expl.reasons,
      // Rendered on access, so a cached review follows the current locale.
      get explanation() {
        return renderReasons(expl.reasons);
      },
    };
  });

  const whiteWins = recon.values.map((p) => positionWhiteWin(p));
  const graphWins = curve.rated ? recon.values.map((p) => ratedWhiteWin(p, curve.average)) : whiteWins;
  const accuracy = gameAccuracy(whiteWins, fenTurn(game.startFen), moveAccs);
  const middle = phases.indexOf('middlegame');
  const end = phases.indexOf('endgame');

  return {
    gameId,
    analyzedAt,
    settings,
    startFen: game.startFen,
    positions: evaluated,
    evals: recon.values.map((v) => ({ score: v.score, terminal: v.terminal, fen: v.fen })),
    whiteWins,
    graphWins,
    curve,
    moves,
    accuracy,
    counts,
    phaseMoves,
    phaseStart: { middlegame: middle >= 0 ? middle + 1 : null, endgame: end >= 0 ? end + 1 : null },
    withBook: !!book,
  };
}

export function isMistakeMove(m: Pick<MoveReview, 'classification' | 'missedMate' | 'allowedMate'>): boolean {
  return ERROR_CLASSES.includes(m.classification) || m.missedMate !== null || m.allowedMate !== null;
}

export function toMistakeRecord(m: MoveReview): MistakeRecord {
  return {
    ply: m.ply,
    moveNumber: m.moveNumber,
    color: m.color,
    san: m.san,
    uci: m.uci,
    piece: m.piece,
    classification: m.classification,
    phase: m.phase,
    motifs: m.motifs,
    winLoss: m.winLoss,
    winBefore: m.winBefore,
    winAfter: m.winAfter,
    judged: m.judged,
    materialLost: m.materialLost,
    ratedWinLoss: m.ratedWinLoss,
    fenBefore: m.fenBefore,
    evalBefore: m.evalBefore,
    evalAfter: m.evalAfter,
    bestMove: m.bestMove,
    bestSan: m.bestSan,
    bestLineSan: m.bestLineSan.slice(0, 8),
    goodMoves: m.goodMoves,
    missedMate: m.missedMate,
    allowedMate: m.allowedMate,
    reasons: m.reasons,
  };
}

/** Compact per-game summary kept in `review:index`: only `color`'s mistakes when the user's color is known. */
export function toIndexEntry(review: GameReview, color: Color | null = null): ReviewIndexEntry {
  const entry: ReviewIndexEntry = {
    gameId: review.gameId,
    analyzedAt: review.analyzedAt,
    plies: review.moves.length,
    accuracy: review.accuracy,
    counts: review.counts,
    phaseMoves: review.phaseMoves,
    mistakes: review.moves.filter(isMistakeMove).map(toMistakeRecord),
    chances: chancesOfReview(review.moves),
    classifier: review.withBook ? CLASSIFIER_VERSION : CLASSIFIER_VERSION_NO_BOOK,
  };
  return keepMistakesOf(entry, color) ?? entry;
}

/** Serious enough for drills / worst positions: mistake, miss, blunder, or a mate lost or allowed. */
export function isSeriousMove(m: Pick<MoveReview, 'classification' | 'missedMate' | 'allowedMate'>): boolean {
  return SERIOUS_CLASSES.includes(m.classification) || m.missedMate !== null || m.allowedMate !== null;
}
