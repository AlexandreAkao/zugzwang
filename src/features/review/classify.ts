import type { Score } from '../../engine/types';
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
 * - Mate transitions follow lichess `MateAdvice`: allowing a forced mate or losing
 *   one's own forced mate is judged by the centipawn eval on the other side.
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

/** Win% (0..100) from a centipawn value, lichess formula. */
export function winPercentFromCp(cp: number): number {
  const c = clamp(cp, -CP_CEILING, CP_CEILING);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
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

export interface MoveJudgement {
  winBefore: number;
  winAfter: number;
  winLoss: number;
  accuracy: number;
  classification: MoveClass;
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

function classFromLoss(rawLoss: number): MoveClass {
  const loss = rawLoss + 1e-9; // float noise must not push 5.0 below the threshold
  if (loss >= THRESHOLDS.blunder) return 'blunder';
  if (loss >= THRESHOLDS.mistake) return 'mistake';
  if (loss >= THRESHOLDS.inaccuracy) return 'inaccuracy';
  if (loss < THRESHOLDS.excellent) return 'excellent';
  return 'good';
}

const SEVERITY: Record<MoveClass, number> = {
  best: 0,
  excellent: 1,
  good: 2,
  inaccuracy: 3,
  mistake: 4,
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
): MoveJudgement {
  const winBefore = positionWinFor(before, mover);
  const winAfter = positionWinFor(after, mover);
  const winLoss = Math.max(0, winBefore - winAfter);
  const accuracy = moveAccuracy(winBefore, winAfter);

  const prevMate = mateFor(before, mover);
  const nextMate = mateFor(after, mover);
  const prevCp = cpFor(before, mover);
  const nextCp = cpFor(after, mover);

  let classification = classFromLoss(winLoss);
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
    if (missedMate === null && allowedMate === null) classification = 'best';
  }

  return { winBefore, winAfter, winLoss, accuracy, classification, missedMate, allowedMate };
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
 * position (initial position first), so `whiteWins.length = moves + 1`.
 */
export function gameAccuracy(whiteWins: number[], firstMover: Color = 'white'): { white: number | null; black: number | null } {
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
      color === 'white' ? moveAccuracy(prev, next) : moveAccuracy(100 - prev, 100 - next);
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
