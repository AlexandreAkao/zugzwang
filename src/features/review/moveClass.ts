import { Chess, type Move, type Square } from 'chess.js';
import type { Score } from '../../engine/types';
import { effectiveBefore, judgeMove, positionWinFor, sameMove, severity, worse, type MoveJudgement } from './classify';
import { materialBalance, replayUci } from './explain';
import { SERIOUS_CLASSES, type Color, type MoveClass, type PieceKind, type PositionEval } from './types';

/**
 * chess.com-style move classes on top of the lichess judgement (`judgeMove`).
 *
 * Win% values are lichess win% (0..100) for the side that moved; the accuracy
 * math is untouched. A move is classified in three stages (spec §7.4):
 *
 * **1. Special classes**, on the objective judgement (`j.classification` and the
 * objective win%), first match wins:
 *
 * 1. **Book** — the position after the move is in the opening book, every
 *    earlier move of the game was Book too (a contiguous prefix from move 1),
 *    and the engine judges the move no worse than an inaccuracy (no mate lost
 *    or allowed). A mistake or blunder in a book position ends the prefix
 *    (e.g. 2.g4?? in the "Fool's Mate" line of the Lichess dataset).
 * 2. **Forced** — the only legal move.
 * 3. **Brilliant** — a sound sacrifice (see `isSacrifice`, including one
 *    regained by a tactic): the move is Best or Excellent, gives up ≥ 2 pawns
 *    of material, the mover is not already completely winning without it and
 *    is not worse than roughly equal after.
 * 4. **Great** — the engine's move, when the best alternative (2nd MultiPV
 *    line) is much worse: the only good move. Needs MultiPV ≥ 2; delivering
 *    mate is just Best.
 * 5. **Miss** — failed to punish: the best move kept a big advantage, the
 *    played move gave most of it away, right after an opponent's move whose
 *    final class is Mistake, Miss or Blunder (or while holding a forced mate),
 *    without leaving the mover lost.
 *
 * **2. The loss band on the mover's rating curve** (`j.rated.classification`):
 * Best, Excellent, Good, Inaccuracy, Mistake, Blunder.
 *
 * **3. Material floor** — only when the objective class is Inaccuracy or worse:
 * a move that loses ≥ 1 pawn of material (see `materialLost`) is at least an
 * Inaccuracy, ≥ 3 at least a Mistake, never worse than the objective class.
 */
export const CLASS_THRESHOLDS = {
  /** Book: worst engine bucket still accepted as a book move. */
  bookWorst: 'inaccuracy' as MoveClass,
  /**
   * Brilliant: the mover must be below this win% before the move — measured on
   * the best alternative line when MultiPV gives one (a sacrifice that is the
   * only way to a won game still counts), otherwise on the pre-move eval.
   * 95% ≈ +8.0, so no brilliants when already +10.
   */
  brilliantMaxWinBefore: 95,
  /** Brilliant: win% after the sacrifice must be at least this (roughly equal or better; 45% ≈ −0.55). */
  brilliantMinWinAfter: 45,
  /** Brilliant: material given up, in pawns (a minor piece or the exchange — never just pawns). */
  sacrificeMin: 2,
  /** Brilliant (PV test): plies of the engine line replayed to measure the material given up. */
  sacrificePlies: 8,
  /** Great: the best alternative must lose at least this much win% compared with the played move. */
  greatGap: 12,
  /** Great: … and must not keep a clearly winning game itself (80% ≈ +3.8), else the move is just Best. */
  greatMaxAltWin: 80,
  /** Great: … and the move must not leave the mover lost (30% ≈ −2.3). */
  greatMinWinAfter: 30,
  /** Miss: the best move would have given at least this win% (≈ +3.0) … */
  missMinBestWin: 75,
  /** … the played move kept at most this share of the advantage over 50% … */
  missKeptShare: 0.5,
  /** … without leaving the mover lost (40% ≈ −1.1; worse stays Mistake/Blunder). */
  missMinWinAfter: 40,
  /** Floor: material lost (pawns, see `materialLost`) that makes a move at least an Inaccuracy … */
  floorInaccuracy: 1,
  /** … and at least a Mistake. */
  floorMistake: 3,
  /** Floor: plies replayed to measure the material lost (the move, the reply and the mover's next move). */
  floorPlies: 3,
} as const;

/** One pre-move MultiPV line (White-POV score, UCI pv). */
export interface ClassifyLine {
  score: Score;
  pv: string[];
}

export interface ClassifyContext {
  /** Lichess judgement of the move (`judgeMove`). */
  judgement: MoveJudgement;
  mover: Color;
  fenBefore: string;
  fenAfter: string;
  /** Played move (UCI). */
  uci: string;
  /** The position after the move is a book position and every earlier move was Book. */
  inBook: boolean;
  /** Pre-move MultiPV lines, best first. */
  lines: ClassifyLine[];
  /** Engine's continuation after the played move (UCI, opponent to move first). */
  replyPv: string[];
  /** Final class of the opponent's previous move; null on the first move (or when unknown). */
  prevOpponentClass: MoveClass | null;
}

const VALUE: Record<PieceKind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function safeChess(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

/** Number of legal moves in `fen` (0 when invalid). */
export function legalMoveCount(fen: string): number {
  return safeChess(fen)?.moves().length ?? 0;
}

/** Best MultiPV line whose first move is not `uci`. */
export function bestAlternative(lines: readonly ClassifyLine[], uci: string): ClassifyLine | null {
  return lines.find((l) => l.pv[0] && !sameMove(l.pv[0], uci)) ?? null;
}

function lineWin(l: ClassifyLine, fen: string, mover: Color): number {
  return positionWinFor({ score: l.score, fen }, mover);
}

// ---------------------------------------------------------------- static exchange

/**
 * Static exchange evaluation on `square` for the side to move: the material it
 * nets by capturing there with its least valuable piece first, both sides free
 * to stop (≥ 0). Uses legal moves, so pins count and x-rays appear as pieces
 * get exchanged off.
 */
export function staticExchange(chess: Chess, square: Square): number {
  const target = chess.get(square);
  if (!target) return 0;
  let best: Move | null = null;
  for (const from of chess.attackers(square, chess.turn())) {
    for (const m of chess.moves({ square: from, verbose: true })) {
      if (m.to !== square || !m.captured) continue;
      if (m.promotion && m.promotion !== 'q') continue;
      if (!best || VALUE[m.piece as PieceKind] < VALUE[best.piece as PieceKind]) best = m;
    }
  }
  if (!best) return 0;
  chess.move({ from: best.from, to: best.to, promotion: best.promotion });
  const won = VALUE[target.type as PieceKind] + (best.promotion ? VALUE.q - VALUE.p : 0);
  const gain = won - staticExchange(chess, square);
  chess.undo();
  return Math.max(0, gain);
}

interface Hanging {
  square: Square;
  piece: PieceKind;
  /** Material the side to move nets by capturing it (static exchange). */
  gain: number;
}

/** Pieces (not pawns or the king) of `owner` that the side to move can win material on. */
function hangingPieces(chess: Chess, owner: 'w' | 'b'): Hanging[] {
  const out: Hanging[] = [];
  const enemy = chess.turn();
  if (enemy === owner) return out;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== owner || sq.type === 'p' || sq.type === 'k') continue;
      // Cheap filter before the exact exchange: attacked at all?
      if (chess.attackers(sq.square, enemy).length === 0) continue;
      const gain = staticExchange(chess, sq.square);
      if (gain > 0) out.push({ square: sq.square, piece: sq.type as PieceKind, gain });
    }
  }
  return out;
}

/** `fen` with the other side to move (a "null move"; en passant cleared). */
export function passTurn(fen: string): string {
  const p = fen.split(' ');
  p[1] = p[1] === 'w' ? 'b' : 'w';
  p[3] = '-';
  return p.join(' ');
}

/** Material captured by `uci` in `fenBefore` (en passant = 1, promotions add the upgrade). */
function capturedBy(before: Chess, uci: string): number {
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const piece = before.get(from);
  const victim = before.get(to);
  let v = victim ? VALUE[victim.type as PieceKind] : 0;
  if (!victim && piece?.type === 'p' && from[0] !== to[0]) v = 1;
  if (uci.length > 4) v += VALUE[uci[4] as PieceKind] - VALUE.p;
  return v;
}

/**
 * After the opponent captures the sacrificed piece, can the mover simply take
 * back as much material elsewhere, or (for a sacrifice below a rook) mate in 1?
 * Then the "sacrifice" was a plain tactic, not a brilliancy.
 */
function captureIsRefuted(chess: Chess, square: Square, lost: number, pieceValue: number): boolean {
  if (pieceValue < VALUE.r && chess.moves().some((san) => san.endsWith('#'))) return true;
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured || m.to === square) continue;
    chess.move({ from: m.from, to: m.to, promotion: m.promotion });
    const back = VALUE[m.captured as PieceKind] - staticExchange(chess, m.to as Square);
    chess.undo();
    if (back >= lost) return true;
  }
  return false;
}

/**
 * Static test: after the move a piece is left en prise — the opponent nets
 * ≥ `sacrificeMin` more material than the move itself captured and than it
 * could already win before the move (pieces that were hanging anyway don't
 * count) — and at least one way of taking it is not refuted on the spot.
 */
function leavesPieceEnPrise(fenBefore: string, fenAfter: string, uci: string, mover: Color): boolean {
  const before = safeChess(fenBefore);
  const after = safeChess(fenAfter);
  if (!before || !after) return false;
  const own = mover === 'white' ? 'w' : 'b';
  const captured = capturedBy(before, uci);
  const hanging = hangingPieces(after, own).filter((h) => h.gain - captured >= CLASS_THRESHOLDS.sacrificeMin);
  if (hanging.length === 0) return false;

  const passed = safeChess(passTurn(fenBefore));
  const threatBefore = passed ? Math.max(0, ...hangingPieces(passed, own).map((h) => h.gain)) : 0;

  for (const h of hanging) {
    if (h.gain - captured - threatBefore < CLASS_THRESHOLDS.sacrificeMin) continue;
    for (const from of after.attackers(h.square, after.turn())) {
      for (const m of after.moves({ square: from, verbose: true })) {
        if (m.to !== h.square || !m.captured) continue;
        if (m.promotion && m.promotion !== 'q') continue;
        after.move({ from: m.from, to: m.to, promotion: m.promotion });
        const refuted = captureIsRefuted(after, h.square, h.gain, VALUE[h.piece]);
        after.undo();
        if (!refuted) return true;
      }
    }
  }
  return false;
}

/**
 * Material the mover is down along a line from `fenBefore`, compared with the
 * position before the move. Read conservatively at the end of the line: the
 * better of the last two positions, so a capture whose recapture fell beyond
 * the line's end does not count.
 */
export function materialGivenUp(fenBefore: string, line: string[], mover: Color, plies: number): number {
  const r = replayUci(fenBefore, line, plies);
  if (r.fens.length < 2) return 0;
  const base = materialBalance(fenBefore, mover);
  const last = materialBalance(r.fens[r.fens.length - 1], mover);
  const prev = r.fens.length > 2 ? materialBalance(r.fens[r.fens.length - 2], mover) : last;
  return base - Math.max(last, prev);
}

/**
 * Material (pawns) the mover loses with the move, for the floor: the move, the
 * opponent's best reply and the mover's next move from the engine line
 * (`floorPlies`), read conservatively as in `materialGivenUp`. With no engine
 * reply (last move of the game) a quiet move loses nothing.
 */
export function materialLost(fenBefore: string, uci: string, replyPv: readonly string[], mover: Color): number {
  const { floorPlies } = CLASS_THRESHOLDS;
  return materialGivenUp(fenBefore, [uci, ...replyPv.slice(0, floorPlies - 1)], mover, floorPlies);
}

/** Play a UCI move on `chess`; null when it is illegal. */
function playUci(chess: Chess, uci: string): Move | null {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined });
  } catch {
    return null;
  }
}

/**
 * Engine line: a sacrifice regained by a tactic (spec §7.6). The opponent's
 * first reply captures, leaving the mover ≥ `sacrificeMin` pawns down against
 * the position before the move (what the move itself captured included); the
 * mover's next move is forcing — a check, or a capture elsewhere than on the
 * square just taken; and the captured piece was safe before the move (static
 * exchange 0 on the square it came from, with the turn passed), so a desperado
 * cashing in a piece that was lost anyway does not count.
 */
function regainedByTactic(fenBefore: string, fenAfter: string, uci: string, mover: Color, replyPv: readonly string[]): boolean {
  if (replyPv.length < 2) return false;
  const line = safeChess(fenAfter);
  if (!line) return false;
  const take = playUci(line, replyPv[0]);
  if (!take?.captured) return false;
  if (materialBalance(line.fen(), mover) > materialBalance(fenBefore, mover) - CLASS_THRESHOLDS.sacrificeMin) return false;
  const next = playUci(line, replyPv[1]);
  if (!next) return false;
  if (next.to === take.to) return false; // a retake, with or without check (§7.6.3)
  if (!line.inCheck() && !next.captured) return false;
  // The taken piece is the one that just moved (it came from `uci`'s origin), or one that stood there already.
  const origin = (take.to === uci.slice(2, 4) ? uci.slice(0, 2) : take.to) as Square;
  const passed = safeChess(passTurn(fenBefore));
  if (!passed) return false;
  // Fail closed when the origin holds no piece of the mover (castled rook taken, en passant).
  if (passed.get(origin)?.color !== mover[0]) return false;
  return staticExchange(passed, origin) === 0;
}

/**
 * Is the move a sacrifice (≥ `sacrificeMin` pawns given up)? Either:
 * - static: it leaves a piece en prise (see `leavesPieceEnPrise`);
 * - regained by a tactic: see `regainedByTactic` (needs no alternative line); or
 * - engine line: the opponent's first reply captures, the line after the move
 *   ends ≥ `sacrificeMin` pawns down, and the best alternative line gives up at
 *   least `sacrificeMin` less — so the material is given up by choice, not lost anyway.
 */
export function isSacrifice(
  fenBefore: string,
  fenAfter: string,
  uci: string,
  mover: Color,
  replyPv: string[],
  alternative: ClassifyLine | null,
): boolean {
  if (leavesPieceEnPrise(fenBefore, fenAfter, uci, mover)) return true;
  if (regainedByTactic(fenBefore, fenAfter, uci, mover, replyPv)) return true;
  if (!alternative || replyPv.length === 0) return false;
  const firstReply = replayUci(fenAfter, replyPv, 1);
  if (firstReply.fens.length < 2 || materialBalance(firstReply.fens[1], mover) >= materialBalance(fenAfter, mover)) return false;
  const { sacrificeMin, sacrificePlies } = CLASS_THRESHOLDS;
  const given = materialGivenUp(fenBefore, [uci, ...replyPv], mover, sacrificePlies);
  if (given < sacrificeMin) return false;
  return materialGivenUp(fenBefore, alternative.pv, mover, sacrificePlies) <= given - sacrificeMin;
}

// ---------------------------------------------------------------- classes

function bookAllowed(j: MoveJudgement): boolean {
  return j.missedMate === null && j.allowedMate === null && severity(j.classification) <= severity(CLASS_THRESHOLDS.bookWorst);
}

function isBrilliant(ctx: ClassifyContext): boolean {
  const { judgement: j, mover, fenBefore, fenAfter, uci } = ctx;
  if (j.classification !== 'best' && j.classification !== 'excellent') return false;
  if (j.missedMate !== null || j.allowedMate !== null) return false;
  if (j.winAfter < CLASS_THRESHOLDS.brilliantMinWinAfter) return false;
  const alt = bestAlternative(ctx.lines, uci);
  const without = alt ? lineWin(alt, fenBefore, mover) : j.winBefore;
  if (without >= CLASS_THRESHOLDS.brilliantMaxWinBefore) return false;
  if (uci.length > 4) return false; // promotions: never a "sacrifice"
  const before = safeChess(fenBefore);
  const after = safeChess(fenAfter);
  if (!before || !after || before.inCheck() || after.isCheckmate()) return false;
  return isSacrifice(fenBefore, fenAfter, uci, mover, ctx.replyPv, alt);
}

function isGreat(ctx: ClassifyContext): boolean {
  const { judgement: j, mover, fenBefore, uci } = ctx;
  if (j.classification !== 'best') return false;
  if (safeChess(ctx.fenAfter)?.isCheckmate()) return false; // delivering mate is simply Best
  const alt = bestAlternative(ctx.lines, uci);
  if (!alt) return false;
  const played = ctx.lines.find((l) => l.pv[0] && sameMove(l.pv[0], uci));
  const playedWin = played ? Math.min(j.winAfter, lineWin(played, fenBefore, mover)) : j.winAfter;
  const altWin = lineWin(alt, fenBefore, mover);
  const { greatGap, greatMaxAltWin, greatMinWinAfter } = CLASS_THRESHOLDS;
  return playedWin - altWin >= greatGap && altWin < greatMaxAltWin && playedWin >= greatMinWinAfter;
}

function isMiss(ctx: ClassifyContext): boolean {
  const { judgement: j } = ctx;
  if (j.classification !== 'mistake' && j.classification !== 'blunder') return false;
  if (j.allowedMate !== null) return false;
  const { missMinBestWin, missKeptShare, missMinWinAfter } = CLASS_THRESHOLDS;
  if (j.winBefore < missMinBestWin || j.winAfter < missMinWinAfter) return false;
  if (j.winAfter - 50 > (j.winBefore - 50) * missKeptShare) return false;
  const opponentErred = ctx.prevOpponentClass !== null && SERIOUS_CLASSES.includes(ctx.prevOpponentClass);
  return opponentErred || (j.missedMate !== null && j.missedMate > 0);
}

/** The less severe of two classes. */
function milder(a: MoveClass, b: MoveClass): MoveClass {
  return severity(a) <= severity(b) ? a : b;
}

/** Least class a move that loses material must get (null = no floor). See stage 3 above. */
function materialFloor(ctx: ClassifyContext): MoveClass | null {
  if (severity(ctx.judgement.classification) < severity('inaccuracy')) return null;
  const lost = materialLost(ctx.fenBefore, ctx.uci, ctx.replyPv, ctx.mover);
  if (lost >= CLASS_THRESHOLDS.floorMistake) return 'mistake';
  if (lost >= CLASS_THRESHOLDS.floorInaccuracy) return 'inaccuracy';
  return null;
}

/** Final (chess.com-style) class of a move, in the three stages above. */
export function classifyMove(ctx: ClassifyContext): MoveClass {
  const j = ctx.judgement;
  if (ctx.inBook && bookAllowed(j)) return 'book';
  if (legalMoveCount(ctx.fenBefore) === 1) return 'forced';
  if (isBrilliant(ctx)) return 'brilliant';
  if (isGreat(ctx)) return 'great';
  if (isMiss(ctx)) return 'miss';
  const cls = j.rated.classification;
  const floor = materialFloor(ctx);
  // The floor never goes past the objective class.
  return floor ? worse(cls, milder(floor, j.classification)) : cls;
}

/**
 * Class a move is explained as (`explainReasons`): the final one the user
 * sees, except the special classes, still explained by the objective judgement.
 */
export function explainClass(final: MoveClass, objective: MoveClass): MoveClass {
  if (final === 'book') return 'book';
  if (final === 'brilliant' || final === 'great' || final === 'miss' || final === 'forced') return objective;
  return final;
}

/** Can a move be labelled before any engine data exists? (Book or Forced, else null.) */
export function classifyWithoutEngine(fenBefore: string, inBook: boolean): MoveClass | null {
  if (inBook) return 'book';
  if (legalMoveCount(fenBefore) === 1) return 'forced';
  return null;
}

export interface PlyClassification {
  judgement: MoveJudgement;
  classification: MoveClass;
}

/**
 * Judge and classify a single move from the raw engine results of the
 * positions before and after it (the analysis board; the game review uses the
 * reconciled values of the whole game instead).
 */
export function classifyPly(args: {
  before: PositionEval;
  after: PositionEval;
  uci: string;
  mover: Color;
  inBook: boolean;
  /** Final class of the opponent's previous move (null on the first move). */
  prevOpponentClass: MoveClass | null;
  /** Slope of the mover's rating curve (default: the objective `K0`). */
  k?: number;
}): PlyClassification {
  const { before, after, uci, mover } = args;
  const afterPv = after.lines[0]?.pv ?? [];
  const eff = effectiveBefore(before, after, afterPv, uci, mover);
  const judgement = judgeMove(eff.pos, after, mover, uci, eff.bestMove, args.k);
  const classification = classifyMove({
    judgement,
    mover,
    fenBefore: before.fen,
    fenAfter: after.fen,
    uci,
    inBook: args.inBook,
    lines: before.lines,
    replyPv: afterPv,
    prevOpponentClass: args.prevOpponentClass,
  });
  return { judgement, classification };
}
