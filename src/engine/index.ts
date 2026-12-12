// Checkpoint-1 stub: the Stockfish Web Worker implementation lands in checkpoint 2.
// The public API below is final; code against it.
import type { AnalysisResult, ChessEngine } from './types.ts';

export type * from './types.ts';
export { winPercent } from './winPercent.ts';

class StubEngine implements ChessEngine {
  async ready(): Promise<void> {}
  async analyze(fen: string): Promise<AnalysisResult> {
    return { fen, depth: 0, bestMove: null, lines: [] };
  }
  async bestMove(): Promise<string | null> {
    return null;
  }
  stop(): void {}
  dispose(): void {}
}

let shared: ChessEngine | null = null;

export function getEngine(): ChessEngine {
  shared ??= new StubEngine();
  return shared;
}

export function createEngine(): ChessEngine {
  return new StubEngine();
}
