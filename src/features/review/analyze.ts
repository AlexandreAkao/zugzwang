import { Chess } from 'chess.js';
import type { ChessEngine, EngineLine } from '../../engine/types';
import { fenTurn, gameAccuracy, judgeMove, positionWhiteWin, reconcileGame, sameMove } from './classify';
import { msg } from '../../i18n/index.ts';
import { getLoadedBook, startsInBook, type OpeningBook } from './book';
import { explainReasons, renderReasons } from './explain';
import { classifyMove } from './moveClass';
import { ERRORS } from './messages';
import { parseGame, uciLineToSan } from './pgn';
import { detectPhases } from './phase';
import {
  ERROR_CLASSES,
  SERIOUS_CLASSES,
  emptyClassCounts,
  emptyPhaseCounts,
  type GameReview,
  type MistakeRecord,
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

/** Checkmate / draw detection straight from a FEN (no engine needed). */
export function terminalOf(fen: string): TerminalKind | undefined {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) return 'checkmate';
    if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isDraw()) return 'draw';
  } catch {
    /* invalid FEN: let the engine decide */
  }
  return undefined;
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

/**
 * Analyze every position of a game with `engine`, sequentially.
 * Terminal positions are scored without the engine. Rejects with an Error named
 * 'AbortError' when `signal` aborts.
 */
export async function analyzePositions(
  fens: string[],
  engine: ChessEngine,
  settings: ReviewSettings,
  opts: { signal?: AbortSignal; onProgress?: (p: AnalyzeProgress) => void } = {},
): Promise<PositionEval[]> {
  const { signal, onProgress } = opts;
  await engine.ready();
  const out: PositionEval[] = [];
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) throw abortError();
    const fen = fens[i];
    const terminal = terminalOf(fen);
    let pos: PositionEval;
    if (terminal) {
      pos = {
        fen,
        terminal,
        depth: 0,
        bestMove: null,
        lines: [],
        // Same convention as the engine: checkmate = mate ±1, the sign shows the winner.
        score: terminal === 'checkmate'
          ? { type: 'mate', value: fenTurn(fen) === 'white' ? -1 : 1 }
          : { type: 'cp', value: 0 },
      };
    } else {
      const res = await engine.analyze(fen, {
        depth: settings.movetimeMs ? undefined : settings.depth,
        movetimeMs: settings.movetimeMs ?? undefined,
        multiPv: Math.max(1, settings.multiPv),
        signal,
      });
      const lines: EngineLine[] = [...res.lines]
        .sort((a, b) => a.multipv - b.multipv)
        .map((l) => ({ multipv: l.multipv, depth: l.depth, score: l.score, pv: l.pv.slice(0, STORED_PV_LENGTH) }));
      const bestMove = res.bestMove ?? lines[0]?.pv[0] ?? null;
      pos = {
        fen,
        depth: res.depth || lines[0]?.depth || 0,
        bestMove,
        lines,
        score: lines[0]?.score ?? { type: 'cp', value: 0 },
      };
    }
    out.push(pos);
    onProgress?.({ done: i + 1, total: fens.length, position: pos });
  }
  return out;
}

/**
 * Classifier generation written into index entries (`ReviewIndexEntry.classifier`):
 * 1 = chess.com classes without the opening book, 2 = with it.
 */
export const CLASSIFIER_VERSION = 2;

export interface BuildOptions {
  /** Opening book for Book moves; defaults to the book if it has been loaded (`loadBook`). */
  book?: OpeningBook | null;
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
  if (positions.length !== game.fens.length) {
    throw new Error(msg(ERRORS).analysisMismatch(positions.length, game.fens.length));
  }
  const startPly =
    (game.startMoveNumber - 1) * 2 + (fenTurn(game.startFen) === 'black' ? 1 : 0);
  const phases = detectPhases(game.fens, startPly);
  const counts = { white: emptyClassCounts(), black: emptyClassCounts() };
  const phaseMoves = { white: emptyPhaseCounts(), black: emptyPhaseCounts() };

  const recon = reconcileGame(positions, game.plies);
  const moveAccs: number[] = [];
  let inBookSoFar = startsInBook(game.startFen, book);
  let prevLoss: number | null = null;
  const moves: MoveReview[] = game.plies.map((p, i) => {
    const eff = recon.moves[i];
    const after = recon.values[i + 1];
    const j = judgeMove(eff.pos, after, p.color, p.uci, eff.bestMove);
    const bestMove = eff.bestMove;
    const bestPv = eff.bestPv.length ? eff.bestPv : bestMove ? [bestMove] : [];
    const bestLineSan = uciLineToSan(p.fenBefore, bestPv, STORED_PV_LENGTH);
    const bestSan = bestMove ? (uciLineToSan(p.fenBefore, [bestMove], 1)[0] ?? null) : null;
    const replyPv = recon.moves[i + 1]?.bestPv ?? positions[i + 1].lines[0]?.pv ?? [];
    const replyLineSan = uciLineToSan(p.fenAfter, replyPv, 8);
    const goodMoves = eff.goodMoves.filter((m) => j.classification === 'best' || !sameMove(m, p.uci));
    moveAccs.push(j.accuracy);

    const classification = classifyMove({
      judgement: j,
      mover: p.color,
      fenBefore: p.fenBefore,
      fenAfter: p.fenAfter,
      uci: p.uci,
      inBook: inBookSoFar && !!book?.has(p.fenAfter),
      lines: positions[i].lines,
      replyPv,
      prevOpponentLoss: prevLoss,
    });
    inBookSoFar = classification === 'book';
    prevLoss = j.winLoss;

    const isBest = j.classification === 'best' || (!!bestMove && sameMove(p.uci, bestMove));
    const expl = explainReasons({
      mover: p.color,
      // Book moves need no explanation; every other move is explained from the engine bucket.
      classification: classification === 'book' ? 'book' : j.classification,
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
  const accuracy = gameAccuracy(whiteWins, fenTurn(game.startFen), moveAccs);
  const middle = phases.indexOf('middlegame');
  const end = phases.indexOf('endgame');

  return {
    gameId,
    analyzedAt,
    settings,
    startFen: game.startFen,
    positions,
    evals: recon.values.map((v) => ({ score: v.score, terminal: v.terminal, fen: v.fen })),
    whiteWins,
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

/** Compact per-game summary kept in `review:index`. */
export function toIndexEntry(review: GameReview): ReviewIndexEntry {
  return {
    gameId: review.gameId,
    analyzedAt: review.analyzedAt,
    plies: review.moves.length,
    accuracy: review.accuracy,
    counts: review.counts,
    phaseMoves: review.phaseMoves,
    mistakes: review.moves.filter(isMistakeMove).map(toMistakeRecord),
    classifier: review.withBook ? CLASSIFIER_VERSION : 1,
  };
}

/** Serious enough for drills / worst positions: mistake, miss, blunder, or a mate lost or allowed. */
export function isSeriousMove(m: Pick<MoveReview, 'classification' | 'missedMate' | 'allowedMate'>): boolean {
  return SERIOUS_CLASSES.includes(m.classification) || m.missedMate !== null || m.allowedMate !== null;
}
