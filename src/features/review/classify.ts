import type { Score } from '../../engine/types';
import { K0 } from './ratingCurve.ts';
import type { Color, MoveClass, PositionEval } from './types';

/**
 * Lichess-style move judgement and accuracy.
 *
 * - Scores are stored from White's point of view; every helper here converts
 *   them to the point of view of the side that moved ("mover").
 * - Centipawns are capped at ±1000 and a forced mate counts as ±1000 (lichess
 *   `Cp.CEILING`), so win% is always finite and mate positions sit at ~97.5%.
 * - Classification thresholds on win% loss: ≥5 imprecisão, ≥10 erro, ≥15 blunder
 *   (lichess uses 0.1/0.2/0.3 on its -1..1 "winning chances" scale = 5/10/15 win%).
 *   The objective curve uses lichess's slope `K0`; the rating-aware classes use the
 *   same bands on the mover's own curve from `ratingCurve.ts` (spec §7.9).
 * - Mate transitions follow lichess `MateAdvice`: allowing a forced mate or losing
 *   one's own forced mate is judged by the centipawn eval on the other side.
 * - The rating curve was calibrated without mate scores (spec §7.2), so a move
 *   with a forced mate on either side (delivering checkmate included) is judged on
 *   the objective curve, rated numbers included, and a forced-mate position keeps
 *   its objective win% on any curve (`ratedWinFor`).
 */

export const CP_CEILING = 1000;

export const THRESHOLDS = { inaccuracy: 5, mistake: 10, blunder: 15, excellent: 2 } as const;

/** Side to move parsed from a FEN. */
export function fenTurn(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'black' : 'white';
}

export function opposite(color: Color): Color {
  return color === 'white' ? 'black' : 'white';
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** Win% (0..100) from a centipawn value, lichess formula; `k` is the curve slope. */
export function winPercentFromCp(cp: number, k: number = K0): number {
  const c = clamp(cp, -CP_CEILING, CP_CEILING);
  return 50 + 50 * (2 / (1 + Math.exp(-k * c)) - 1);
}

/** Centipawns from White's POV for a stored position (mate and checkmate capped). */
export function positionCp(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>): number {
  if (pos.terminal === 'checkmate') return fenTurn(pos.fen) === 'white' ? -CP_CEILING : CP_CEILING;
  if (pos.terminal === 'draw') return 0;
  return scoreCp(pos.score);
}

/** Centipawns (White POV) for a raw engine score, mates mapped to the ceiling. */
export function scoreCp(score: Score): number {
  if (score.type === 'mate') {
    if (score.value > 0) return CP_CEILING;
    if (score.value < 0) return -CP_CEILING;
    return 0;
  }
  return clamp(score.value, -CP_CEILING, CP_CEILING);
}

/** White's win% for a stored position. */
export function positionWhiteWin(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>): number {
  return winPercentFromCp(positionCp(pos));
}

/** Win% for `color` in a stored position. */
export function positionWinFor(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, color: Color): number {
  const w = positionWhiteWin(pos);
  return color === 'white' ? w : 100 - w;
}

/** Centipawns for `color` (uncapped for cp scores, ±ceiling for mates). */
function cpFor(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, color: Color): number {
  let cp: number;
  if (pos.terminal === 'checkmate') cp = fenTurn(pos.fen) === 'white' ? -CP_CEILING : CP_CEILING;
  else if (pos.terminal === 'draw') cp = 0;
  else if (pos.score.type === 'mate') cp = scoreCp(pos.score);
  else cp = pos.score.value;
  return color === 'white' ? cp : -cp;
}

/**
 * Forced mate from `color`'s POV: positive N = `color` mates in N (0 = already
 * delivered), negative N = `color` gets mated in N, null = no forced mate.
 */
export function mateFor(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, color: Color): number | null {
  if (pos.terminal === 'checkmate') {
    const mated = fenTurn(pos.fen);
    return mated === color ? -0.5 /* already mated: treat as "being mated" */ : 0;
  }
  if (pos.terminal === 'draw') return null;
  if (pos.score.type !== 'mate') return null;
  const v = color === 'white' ? pos.score.value : -pos.score.value;
  return v;
}

/**
 * Win% for `color` on a curve of slope `k`. At `K0` this is exactly the objective
 * number; otherwise checkmate is 0/100 and a terminal draw 50 (plan decision 5).
 * A forced mate keeps its objective value (~97.5/2.5): the rating curve was
 * calibrated without mate scores (spec §7.2), so it says nothing about them, and
 * ±1000 cp on a flat curve would read as a fair chance against a forced mate.
 */
export function ratedWinFor(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, color: Color, k: number): number {
  if (k === K0) return positionWinFor(pos, color);
  if (pos.terminal === 'checkmate') return fenTurn(pos.fen) === color ? 0 : 100;
  if (pos.terminal === 'draw') return 50;
  if (pos.score.type === 'mate') return positionWinFor(pos, color);
  return winPercentFromCp(cpFor(pos, color), k);
}

/** White's win% on a curve of slope `k`. */
export function ratedWhiteWin(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, k: number): number {
  return ratedWinFor(pos, 'white', k);
}

export interface RatedJudgement {
  winBefore: number;
  winAfter: number;
  winLoss: number;
  classification: MoveClass;
}

export interface MoveJudgement {
  winBefore: number;
  winAfter: number;
  winLoss: number;
  accuracy: number;
  classification: MoveClass;
  /** The same judgement on the mover's rating curve (equals the fields above at `K0`). */
  rated: RatedJudgement;
  missedMate: number | null;
  allowedMate: number | null;
}

/** Lichess move accuracy (0..100) from the mover's win% before/after. */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const diff = winBefore - winAfter;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * diff) - 3.166924740191411;
  return clamp(raw + 1 /* uncertainty bonus, as lichess */, 0, 100);
}

/** Float noise must not push a loss of exactly 5.0 below its band. */
const LOSS_TOLERANCE = 1e-9;

/**
 * A win% loss as shown next to its class, truncated toward zero at `decimals`
 * (with the bands' tolerance), so rounding never carries it across a band:
 * a Mistake at 14.95 shows as 14.9, not 15.0.
 */
export function displayLoss(loss: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.floor((Math.max(0, loss) + LOSS_TOLERANCE) * scale) / scale;
}

function classFromLoss(rawLoss: number): MoveClass {
  const loss = rawLoss + LOSS_TOLERANCE;
  if (loss >= THRESHOLDS.blunder) return 'blunder';
  if (loss >= THRESHOLDS.mistake) return 'mistake';
  if (loss >= THRESHOLDS.inaccuracy) return 'inaccuracy';
  if (loss < THRESHOLDS.excellent) return 'excellent';
  return 'good';
}

/** How bad a class is (0 = top move). Refined classes sit next to their lichess bucket. */
const SEVERITY: Record<MoveClass, number> = {
  brilliant: 0,
  great: 0,
  best: 0,
  book: 0,
  forced: 0,
  excellent: 1,
  good: 2,
  inaccuracy: 3,
  mistake: 4,
  miss: 4.5,
  blunder: 5,
};

export function worse(a: MoveClass, b: MoveClass): MoveClass {
  return SEVERITY[a] >= SEVERITY[b] ? a : b;
}

export function severity(c: MoveClass): number {
  return SEVERITY[c];
}

/**
 * Judge one move given the evaluations of the position before and after it.
 * `playedUci` / `bestUci` let a move equal to the engine's choice be "Melhor".
 */
export function judgeMove(
  before: Pick<PositionEval, 'score' | 'terminal' | 'fen'>,
  after: Pick<PositionEval, 'score' | 'terminal' | 'fen'>,
  mover: Color,
  playedUci?: string,
  bestUci?: string | null,
  k: number = K0,
): MoveJudgement {
  const winBefore = positionWinFor(before, mover);
  const winAfter = positionWinFor(after, mover);
  const winLoss = Math.max(0, winBefore - winAfter);
  const accuracy = moveAccuracy(winBefore, winAfter);

  const prevMate = mateFor(before, mover);
  const nextMate = mateFor(after, mover);
  const prevCp = cpFor(before, mover);
  const nextCp = cpFor(after, mover);

  const ratedBefore = ratedWinFor(before, mover, k);
  const ratedAfter = ratedWinFor(after, mover, k);
  const ratedLoss = Math.max(0, ratedBefore - ratedAfter);

  let classification = classFromLoss(winLoss);
  let ratedClass = classFromLoss(ratedLoss);
  let missedMate: number | null = null;
  let allowedMate: number | null = null;

  // Allowed a forced mate (lichess "MateCreated").
  const prevWasBeingMated = prevMate !== null && prevMate < 0;
  if (!prevWasBeingMated && nextMate !== null && nextMate < 0) {
    allowedMate = Math.max(1, Math.round(Math.abs(nextMate)));
    const judged: MoveClass = prevCp < -999 ? 'inaccuracy' : prevCp < -700 ? 'mistake' : 'blunder';
    classification = worse(classification, judged);
  }

  // Lost one's own forced mate (lichess "MateLost").
  if (prevMate !== null && prevMate > 0 && (nextMate === null || nextMate < 0)) {
    missedMate = prevMate;
    const judged: MoveClass =
      nextMate !== null && nextMate < 0 ? 'blunder' : nextCp > 999 ? 'inaccuracy' : nextCp > 700 ? 'mistake' : 'blunder';
    classification = worse(classification, judged);
  }

  // Delivering mate, or matching the engine's first choice, is the best move.
  const deliveredMate = after.terminal === 'checkmate' && nextMate === 0;
  if (deliveredMate || (playedUci && bestUci && sameMove(playedUci, bestUci))) {
    if (missedMate === null && allowedMate === null) {
      classification = 'best';
      ratedClass = 'best';
    }
  }

  // A forced mate on either side of the move (delivering checkmate included) is
  // judged on the objective curve: the rating curve has no data about mates.
  const mateInvolved = prevMate !== null || nextMate !== null;
  const rated: RatedJudgement = mateInvolved
    ? { winBefore, winAfter, winLoss, classification }
    : { winBefore: ratedBefore, winAfter: ratedAfter, winLoss: ratedLoss, classification: ratedClass };
  return { winBefore, winAfter, winLoss, accuracy, classification, rated, missedMate, allowedMate };
}

/** UCI equality tolerant to castling written as king-takes-rook ("e1h1"). */
export function sameMove(a: string, b: string): boolean {
  if (a === b) return true;
  const norm = (m: string) =>
    m === 'e1h1' ? 'e1g1' : m === 'e1a1' ? 'e1c1' : m === 'e8h8' ? 'e8g8' : m === 'e8a8' ? 'e8c8' : m;
  return norm(a) === norm(b);
}

function stdDev(xs: number[]): number {
  if (xs.length === 0) return 0;
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  const v = xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length;
  return Math.sqrt(v);
}

/**
 * Lichess game accuracy: per side, average of the volatility-weighted mean and
 * the harmonic mean of move accuracies. `whiteWins` = White win% for every
 * position (initial position first), so `whiteWins.length = moves + 1`; the
 * volatility weights come from it. `moveAccuracies` (one per move) overrides
 * the per-move accuracies derived from consecutive positions.
 */
export function gameAccuracy(
  whiteWins: number[],
  firstMover: Color = 'white',
  moveAccuracies?: number[],
): { white: number | null; black: number | null } {
  const moves = whiteWins.length - 1;
  if (moves <= 0) return { white: null, black: null };
  const windowSize = clamp(Math.floor(moves / 10), 2, 8);
  const windows: number[][] = [];
  const firstWindow = whiteWins.slice(0, windowSize);
  for (let i = 0; i < Math.min(windowSize, whiteWins.length) - 2; i++) windows.push(firstWindow);
  for (let i = 0; i + windowSize <= whiteWins.length; i++) windows.push(whiteWins.slice(i, i + windowSize));
  const weights = windows.map((w) => clamp(stdDev(w), 0.5, 12));

  const per: Record<Color, { acc: number; weight: number }[]> = { white: [], black: [] };
  for (let i = 0; i < moves; i++) {
    const color: Color = (i % 2 === 0) === (firstMover === 'white') ? 'white' : 'black';
    const prev = whiteWins[i];
    const next = whiteWins[i + 1];
    const acc =
      moveAccuracies?.[i] ??
      (color === 'white' ? moveAccuracy(prev, next) : moveAccuracy(100 - prev, 100 - next));
    per[color].push({ acc, weight: weights[i] ?? 0.5 });
  }

  const agg = (xs: { acc: number; weight: number }[]): number | null => {
    if (xs.length === 0) return null;
    const wSum = xs.reduce((s, x) => s + x.weight, 0);
    const weighted = xs.reduce((s, x) => s + x.acc * x.weight, 0) / wSum;
    const harmonic = xs.length / xs.reduce((s, x) => s + 1 / Math.max(1, x.acc), 0);
    return (weighted + harmonic) / 2;
  };
  return { white: agg(per.white), black: agg(per.black) };
}

/** Format a White-POV score for display ("+1.2", "-0.4", "M3", "-M2"). */
export function formatScore(score: Score | null, terminal?: 'checkmate' | 'draw', fen?: string): string {
  if (terminal === 'checkmate') return fen && fenTurn(fen) === 'white' ? '0-1' : '1-0';
  if (terminal === 'draw') return '½-½';
  if (!score) return '…';
  if (score.type === 'mate') {
    if (score.value === 0) return '#';
    return score.value > 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  }
  const v = score.value / 100;
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
}

type EvalLike = Pick<PositionEval, 'score' | 'terminal' | 'fen'>;

/** Is `a` clearly better than `b` for `color` (mate-aware, ≥ 5 win%)? */
export function clearlyBetter(a: EvalLike, b: EvalLike, color: Color): boolean {
  const ma = mateFor(a, color);
  const mb = mateFor(b, color);
  const aMated = ma !== null && ma < 0;
  const bMated = mb !== null && mb < 0;
  if (bMated && !aMated) return true;
  if (ma !== null && ma > 0 && !(mb !== null && mb >= 0)) return true;
  return positionWinFor(a, color) - positionWinFor(b, color) >= THRESHOLDS.inaccuracy;
}

export interface EffectiveBefore {
  /** Evaluation used as "before" when judging the move. */
  pos: EvalLike;
  bestMove: string | null;
  bestPv: string[];
  /** UCI moves within GOOD_WINDOW win% of the best alternative. */
  goodMoves: string[];
}

export const GOOD_WINDOW = 2;

/**
 * Re-express the evaluation of the position after a move as the value of the
 * position before it (`fen`, `mover` to move): terminal flags become scores and
 * the mover's own forced mates get one move longer.
 */
export function asValueAt(after: EvalLike, fen: string, mover: Color): EvalLike {
  if (after.terminal === 'checkmate') {
    const winner = opposite(fenTurn(after.fen));
    return { score: { type: 'mate', value: winner === 'white' ? 1 : -1 }, fen };
  }
  if (after.terminal === 'draw') return { score: { type: 'cp', value: 0 }, fen };
  if (after.score.type === 'mate' && after.score.value !== 0) {
    const winner: Color = after.score.value > 0 ? 'white' : 'black';
    const n = Math.abs(after.score.value) + (winner === mover ? 1 : 0);
    return { score: { type: 'mate', value: winner === 'white' ? n : -n }, fen };
  }
  return { score: after.score, fen };
}

function betterFor(a: EvalLike, b: EvalLike, color: Color): boolean {
  return clearlyBetter(a, b, color) || (!clearlyBetter(b, a, color) && positionWinFor(a, color) > positionWinFor(b, color));
}

/**
 * Reconcile the pre-move search with the evaluation after the played move.
 *
 * At a fixed depth the engine sometimes rates its own first choice higher (or
 * lower) than the position after that move turns out to be (horizon effect).
 * When the played move *is* the engine's choice, the evaluation after it is the
 * better estimate of that move, so the engine's move is only penalised if
 * another MultiPV line is clearly better (≥ 5 win% or mate-wise) — otherwise it
 * is "Melhor" with no loss. For any other move the pre-move evaluation is used
 * (or the post-move one, if that is better for the mover).
 */
export function effectiveBefore(
  before: PositionEval,
  after: EvalLike,
  afterPv: string[],
  playedUci: string,
  mover: Color,
): EffectiveBefore {
  const lineCands = before.lines
    .filter((l) => l.pv[0])
    .map((l) => ({ pos: { score: l.score, fen: before.fen } as EvalLike, move: l.pv[0], pv: l.pv }));
  const enginePick = before.bestMove ?? lineCands[0]?.move ?? null;
  const playedIsEngine = !!enginePick && sameMove(playedUci, enginePick);
  const afterValue = asValueAt(after, before.fen, mover);
  const playedCand = { pos: afterValue, move: playedUci, pv: [playedUci, ...afterPv] };

  let best: { pos: EvalLike; move: string | null; pv: string[] };
  if (playedIsEngine) {
    let alt: (typeof lineCands)[number] | null = null;
    for (const c of lineCands) {
      if (sameMove(c.move, playedUci)) continue;
      if (!alt || betterFor(c.pos, alt.pos, mover)) alt = c;
    }
    best = alt && clearlyBetter(alt.pos, after, mover) ? alt : playedCand;
  } else {
    const raw: EvalLike = { score: before.score, terminal: before.terminal, fen: before.fen };
    const pv = lineCands[0]?.pv ?? (enginePick ? [enginePick] : []);
    best = { pos: betterFor(afterValue, raw, mover) ? afterValue : raw, move: enginePick, pv };
  }

  const bestWin = positionWinFor(best.pos, mover);
  const goodMoves: string[] = [];
  if (best.move) goodMoves.push(best.move);
  for (const c of lineCands) {
    const isPlayed = sameMove(c.move, playedUci);
    if (isPlayed && !(best.move && sameMove(best.move, playedUci))) continue;
    const pos = isPlayed ? after : c.pos;
    if (bestWin - positionWinFor(pos, mover) <= GOOD_WINDOW && !goodMoves.some((m) => sameMove(m, c.move))) goodMoves.push(c.move);
  }
  return { pos: best.pos, bestMove: best.move, bestPv: best.pv, goodMoves };
}

export interface ReconciledGame {
  /** Effective evaluation of every position (index = ply). */
  values: EvalLike[];
  /** Per move: the reconciled "before" evaluation and best line. */
  moves: EffectiveBefore[];
}

/**
 * Backward pass over the game: each position's value is reconciled against the
 * (already reconciled) value of the position after the move actually played,
 * so a collapsed engine line further down the game is corrected before it is
 * used to judge earlier moves.
 */
export function reconcileGame(positions: PositionEval[], played: { uci: string; color: Color }[]): ReconciledGame {
  const n = played.length;
  const values: EvalLike[] = new Array(n + 1);
  const moves: EffectiveBefore[] = new Array(n);
  values[n] = positions[n];
  let nextPv: string[] = positions[n].lines[0]?.pv ?? [];
  for (let i = n - 1; i >= 0; i--) {
    const eff = effectiveBefore(positions[i], values[i + 1], nextPv, played[i].uci, played[i].color);
    moves[i] = eff;
    values[i] = eff.pos;
    nextPv = eff.bestPv;
  }
  return { values, moves };
}
