import { Chess } from 'chess.js';

export interface Square2 {
  from: string;
  to: string;
}

export interface Position {
  fen: string;
  /** Move that led to this position (null at the start). */
  lastMove: Square2 | null;
  san: string | null;
}

/** Positions after each move of `sans` (index 0 = start). Stops at the first illegal move. */
export function computePositions(startFen: string, sans: readonly string[]): Position[] {
  const chess = new Chess(startFen);
  const out: Position[] = [{ fen: chess.fen(), lastMove: null, san: null }];
  for (const san of sans) {
    try {
      const m = chess.move(san);
      out.push({ fen: m.after, lastMove: { from: m.from, to: m.to }, san: m.san });
    } catch {
      break;
    }
  }
  return out;
}

/** Squares of a SAN move in a position, for drawing arrows. */
export function sanSquares(fen: string, san: string): Square2 | null {
  try {
    const m = new Chess(fen).move(san);
    return { from: m.from, to: m.to };
  } catch {
    return null;
  }
}

/** Plays a board move; returns the SAN and resulting FEN, or null if illegal. */
export function playBoardMove(
  fen: string,
  move: { from: string; to: string; promotion?: string },
): { san: string; fen: string; from: string; to: string } | null {
  try {
    const m = new Chess(fen).move({ from: move.from, to: move.to, promotion: move.promotion });
    return { san: m.san, fen: m.after, from: m.from, to: m.to };
  } catch {
    return null;
  }
}
