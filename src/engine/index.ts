import { StockfishEngine } from './stockfish.ts';
import type { ChessEngine } from './types.ts';

export type * from './types.ts';
export { winPercent } from './winPercent.ts';
export { formatScore } from './format.ts';
export { normalizeScore, parseInfoLine, parseBestMove, positionCommand, sideToMove } from './uci.ts';

let shared: StockfishEngine | null = null;

/** Shared app-wide engine (analysis board, play, opening hints). Do not dispose it. */
export function getEngine(): ChessEngine {
  if (!shared || shared.isDisposed) shared = new StockfishEngine();
  return shared;
}

/** Dedicated engine instance (e.g. batch game review). The caller must dispose it. */
export function createEngine(): ChessEngine {
  return new StockfishEngine();
}
