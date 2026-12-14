import { Chess } from 'chess.js';
import type { AnalysisResult, AnalyzeOptions, ChessEngine, PositionHistory, Score } from '../../../engine/types';

export interface FakeEval {
  score: Score;
  pv: string[];
  /** Extra MultiPV lines (multipv 2..n). */
  alts?: { score: Score; pv: string[] }[];
}

/** First legal move in UCI, used as a default "best move". */
function firstLegal(fen: string): string | null {
  const m = new Chess(fen).moves({ verbose: true })[0];
  return m ? m.lan : null;
}

/**
 * Deterministic fake engine: looks up `table[fen]`, otherwise returns cp 0 and
 * the first legal move. Records every analyzed FEN in `calls`, the history sent
 * with it in `histories` and the number of `newGame()` calls in `newGames`.
 */
export function fakeEngine(table: Record<string, FakeEval> = {}, opts: { delayMs?: number } = {}) {
  const calls: string[] = [];
  const histories: (PositionHistory | undefined)[] = [];
  const engine: ChessEngine & { calls: string[]; histories: (PositionHistory | undefined)[]; newGames: number; disposed: boolean } = {
    calls,
    histories,
    newGames: 0,
    disposed: false,
    async ready() {},
    async analyze(fen: string, o: AnalyzeOptions = {}): Promise<AnalysisResult> {
      if (o.signal?.aborted) {
        const e = new Error('aborted');
        e.name = 'AbortError';
        throw e;
      }
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      if (o.signal?.aborted) {
        const e = new Error('aborted');
        e.name = 'AbortError';
        throw e;
      }
      calls.push(fen);
      histories.push(o.history);
      const hit = table[fen];
      const depth = o.depth ?? 10;
      if (hit) {
        const lines = [{ multipv: 1, depth, score: hit.score, pv: hit.pv }, ...(hit.alts ?? []).map((a, i) => ({ multipv: i + 2, depth, score: a.score, pv: a.pv }))];
        return { fen, depth, bestMove: hit.pv[0] ?? null, lines: lines.slice(0, o.multiPv ?? 1) };
      }
      const best = firstLegal(fen);
      return { fen, depth, bestMove: best, lines: [{ multipv: 1, depth, score: { type: 'cp', value: 0 }, pv: best ? [best] : [] }] };
    },
    async bestMove(fen: string) {
      return firstLegal(fen);
    },
    async newGame() {
      engine.newGames++;
    },
    stop() {},
    dispose() {
      engine.disposed = true;
    },
  };
  return engine;
}

/** In-memory replacement for src/lib/storage (use with vi.mock). */
export function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    loadJSON<T>(key: string, fallback: T): T {
      const raw = map.get(key);
      return raw === undefined ? fallback : (JSON.parse(raw) as T);
    },
    saveJSON<T>(key: string, value: T): boolean {
      map.set(key, JSON.stringify(value));
      return true;
    },
    removeKey(key: string): void {
      map.delete(key);
    },
  };
}

/** Positions (FENs) of a SAN move list from the start position. */
export function fensOf(sans: string[]): string[] {
  const chess = new Chess();
  const out = [chess.fen()];
  for (const s of sans) {
    chess.move(s);
    out.push(chess.fen());
  }
  return out;
}

export const SCHOLAR_PGN = `[Event "Casual"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[Date "2024.03.05"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

export const SCHOLAR_SANS = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'];
