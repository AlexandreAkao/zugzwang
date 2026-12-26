import { Chess } from 'chess.js';
import type { AnalysisResult, AnalyzeOptions, ChessEngine, PositionHistory, Score } from '../../../engine/types';
import { saveGame, type StoredGame } from '../../../lib/games.ts';
import { loadJSON, saveJSON } from '../../../lib/storage.ts';
import { KEYS } from '../store.ts';
import { emptyClassCounts, type ChanceKind, type MoveClass, type ReviewIndexEntry } from '../types.ts';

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

/**
 * Saves one game and a review index with `count` mistakes by the user (white). `varied` gives
 * the second to fourth mistakes other phases, motifs and classes, for the drill filters.
 */
export function seedMistakes(count: number, varied = false): StoredGame {
  const game = saveGame({ pgn: '1. d4 *', white: 'Eu', black: 'Ana', result: '*', playerColor: 'white', source: 'pgn', playedAt: null })!;
  const mistakes = Array.from({ length: count }, (_, i) => ({
    ply: i * 2 + 1, moveNumber: i + 1, color: 'white', san: 'd4', uci: 'd2d4', classification: 'mistake',
    phase: 'opening', motifs: ['hanging_piece'], piece: 'p', allowedMate: null, winLoss: 12, evalBefore: { type: 'cp', value: 0 },
    fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    bestMove: 'e2e4', bestSan: 'e4', bestLineSan: ['e4'], goodMoves: ['e2e4'], missedMate: null,
  }));
  if (varied) {
    mistakes[1].phase = 'endgame';
    mistakes[1].motifs.push('material_loss');
    mistakes[2].motifs = ['material_loss'];
    Object.assign(mistakes[3], { phase: 'middlegame', motifs: ['missed_tactic'], classification: 'inaccuracy' });
  }
  // The class counts match the seeded moves, as a real review's would.
  const counts = { white: emptyClassCounts(), black: emptyClassCounts() };
  for (const m of mistakes) counts.white[m.classification as MoveClass] += 1;
  saveJSON(KEYS.index, {
    [game.id]: { mistakes, counts, phaseMoves: { white: { opening: 2, middlegame: 1, endgame: 1 } }, accuracy: {} },
  });
  return game;
}

/**
 * `seedMistakes`, each mistake answering a chance of the given kind, plus `taken` chances the user
 * punished. The chances sit on the opponent's moves right before the seeded ones.
 */
export function seedChances(missed: ChanceKind[], taken = 0): StoredGame {
  const game = seedMistakes(missed.length + 1);
  const index = loadJSON<Record<string, ReviewIndexEntry>>(KEYS.index, {});
  const chance = (i: number, kind: ChanceKind, wasTaken: boolean) => ({ ply: 2 * i + 2, kind, taken: wasTaken });
  index[game.id].mistakesOf = 'white';
  index[game.id].chances = {
    white: [
      ...missed.map((kind, i) => chance(i, kind, false)),
      ...Array.from({ length: taken }, (_, i) => chance(missed.length + i, 'other', true)),
    ],
    black: [],
  };
  saveJSON(KEYS.index, index);
  return game;
}
