import { describe, expect, it } from 'vitest';
import {
  analyzePositions,
  buildGameReview,
  CLASSIFIER_VERSION,
  CLASSIFIER_VERSION_NO_BOOK,
  hashPgn,
  terminalOf,
  terminalsAlong,
  toIndexEntry,
} from '../analyze';
import { K0, OBJECTIVE_CURVE, type GameCurve } from '../ratingCurve';
import { explainMove } from '../explain';
import { parseGame } from '../pgn';
import { DEFAULT_SETTINGS, ERROR_CLASSES, type PositionEval } from '../types';
import { fakeEngine, fensOf, SCHOLAR_PGN, SCHOLAR_SANS, type FakeEval } from './testUtils';

const FENS = fensOf(SCHOLAR_SANS);
const UCI = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'];

/** Engine table for the scholar's mate: every move is the engine's choice except 3...Nf6?? */
function scholarTable(): Record<string, FakeEval> {
  return {
    [FENS[0]]: { score: { type: 'cp', value: 30 }, pv: ['e2e4', 'e7e5'] },
    [FENS[1]]: { score: { type: 'cp', value: 30 }, pv: ['e7e5'] },
    [FENS[2]]: { score: { type: 'cp', value: 30 }, pv: ['f1c4'] },
    [FENS[3]]: { score: { type: 'cp', value: 20 }, pv: ['b8c6'] },
    [FENS[4]]: { score: { type: 'cp', value: 20 }, pv: ['d1h5'] },
    // Black to move after 3.Qh5: 3...g6 holds; 3...Qe7 also fine (MultiPV 2)
    [FENS[5]]: {
      score: { type: 'cp', value: 10 },
      pv: ['g7g6', 'h5f3', 'g8f6'],
      alts: [{ score: { type: 'cp', value: 25 }, pv: ['d8e7'] }],
    },
    [FENS[6]]: { score: { type: 'mate', value: 1 }, pv: ['h5f7'] },
  };
}

describe('review pipeline (fake engine)', () => {
  it('analyzes every position, scores terminal positions without the engine and reports progress', async () => {
    const engine = fakeEngine(scholarTable());
    const progress: number[] = [];
    const positions = await analyzePositions(FENS, engine, DEFAULT_SETTINGS, {
      onProgress: (p) => progress.push(p.done),
    });
    expect(positions).toHaveLength(8);
    expect(engine.calls).toHaveLength(7); // final checkmate not sent to the engine
    expect(positions[7].terminal).toBe('checkmate');
    expect(progress).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(positions[5].lines).toHaveLength(2);
  });

  it('classifies the blunder and the mate, with explanation and accuracy', async () => {
    const positions = await analyzePositions(FENS, fakeEngine(scholarTable()), DEFAULT_SETTINGS);
    const review = buildGameReview('g1', SCHOLAR_PGN, positions, DEFAULT_SETTINGS, '2024-01-01T00:00:00.000Z');
    expect(review.moves.map((m) => m.uci)).toEqual(UCI);
    expect(review.moves.map((m) => m.classification)).toEqual(['best', 'best', 'best', 'best', 'best', 'blunder', 'best']);

    const nf6 = review.moves[5];
    expect(nf6).toMatchObject({ san: 'Nf6', color: 'black', piece: 'n', allowedMate: 1, bestSan: 'g6', phase: 'opening' });
    expect(nf6.bestLineSan).toEqual(['g6', 'Qf3', 'Nf6']);
    expect(nf6.replyLineSan).toEqual(['Qxf7#']);
    expect(nf6.goodMoves).toEqual(['g7g6', 'd8e7']);
    expect(nf6.evalAfter).toEqual({ type: 'mate', value: 1 });
    expect(nf6.terminalAfter).toBeUndefined();
    expect(review.moves[6].terminalAfter).toBe('checkmate');
    expect(review.evals).toHaveLength(8);
    expect(review.whiteWins[7]).toBeGreaterThan(97);
    expect(nf6.motifs).toContain('allowed_mate');
    expect(nf6.explanation[0]).toBe('Permitiu mate em 1 lance.');
    expect(nf6.explanation.join(' ')).toContain('O melhor era g6.');

    expect(review.accuracy.white).toBeGreaterThan(95);
    expect(review.accuracy.black!).toBeLessThan(review.accuracy.white!);
    expect(review.counts.black.blunder).toBe(1);
    expect(review.counts.white.best).toBe(4);
    expect(review.phaseMoves.white.opening).toBe(4);

    const entry = toIndexEntry(review);
    expect(entry.mistakes).toHaveLength(1);
    expect(entry.mistakes[0]).toMatchObject({ ply: 6, classification: 'blunder', fenBefore: FENS[5], bestMove: 'g7g6' });
  });

  it('rejects with AbortError when cancelled', async () => {
    const ctrl = new AbortController();
    const engine = fakeEngine(scholarTable());
    const p = analyzePositions(FENS, engine, DEFAULT_SETTINGS, {
      signal: ctrl.signal,
      onProgress: (pr) => {
        if (pr.done === 2) ctrl.abort();
      },
    });
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(engine.calls.length).toBeLessThan(7);
  });

  it('passes depth or movetime to the engine', async () => {
    const seen: unknown[] = [];
    const engine = fakeEngine();
    const orig = engine.analyze;
    engine.analyze = (fen, o) => {
      seen.push({ depth: o?.depth, movetimeMs: o?.movetimeMs, multiPv: o?.multiPv });
      return orig(fen, o);
    };
    await analyzePositions([FENS[0]], engine, { depth: 12, movetimeMs: null, multiPv: 3 });
    await analyzePositions([FENS[0]], engine, { depth: 12, movetimeMs: 300, multiPv: 1 });
    expect(seen).toEqual([
      { depth: 12, movetimeMs: undefined, multiPv: 3 },
      { depth: undefined, movetimeMs: 300, multiPv: 1 },
    ]);
  });

  it('refuses analyses that do not match the game', () => {
    expect(() => buildGameReview('g', SCHOLAR_PGN, [], DEFAULT_SETTINGS, 'x')).toThrow(/incompatível/);
  });

  it('detects terminal positions and hashes PGNs', () => {
    expect(terminalOf(FENS[7])).toBe('checkmate');
    expect(terminalOf('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBe('draw'); // stalemate
    expect(terminalOf('8/8/4k3/8/8/4K3/8/8 w - - 0 1')).toBe('draw'); // insufficient material
    expect(terminalOf(FENS[0])).toBeUndefined();
    expect(hashPgn('a')).not.toBe(hashPgn('b'));
    expect(hashPgn(SCHOLAR_PGN)).toBe(hashPgn(SCHOLAR_PGN));
  });
});

/**
 * White is a rook up (+5) and repeats: the position after 5.Kg1 occurs for the
 * third time (start, after 3.Kg1, after 5.Kg1), so the game is drawn.
 */
const REPETITION_PGN = `[Event "Casual"]
[White "Ana"]
[Black "Bia"]
[Result "1/2-1/2"]
[SetUp "1"]
[FEN "6k1/5p1p/6p1/8/8/8/5PPP/3R2K1 b - - 0 1"]

1... Kg7 2. Kf1 Kg8 3. Kg1 Kg7 4. Kf1 Kg8 5. Kg1 1/2-1/2`;

/** Every position +5 for White; White's engine move is always 2.Rd7 (never the repetition). */
function repetitionGame() {
  const game = parseGame(REPETITION_PGN);
  const moves = game.plies.map((p) => p.uci);
  const table: Record<string, FakeEval> = {};
  game.fens.forEach((fen, i) => {
    const whiteToMove = fen.split(' ')[1] === 'w';
    table[fen] = { score: { type: 'cp', value: 500 }, pv: whiteToMove ? ['d1d7'] : [moves[i] ?? 'g8g7'] };
  });
  return { game, moves, table };
}

describe('threefold repetition', () => {
  it('turns the repetition that throws away a win into a blunder and the final position into a draw', async () => {
    const { game, moves, table } = repetitionGame();
    expect(moves).toEqual(['g8g7', 'g1f1', 'g7g8', 'f1g1', 'g8g7', 'g1f1', 'g7g8', 'f1g1']);
    const engine = fakeEngine(table);
    const positions = await analyzePositions(game.fens, engine, DEFAULT_SETTINGS, { moves });

    // The drawn position is scored without the engine; every search got the moves so far.
    expect(engine.calls).toHaveLength(8);
    expect(positions[8]).toMatchObject({ terminal: 'draw', score: { type: 'cp', value: 0 }, lines: [] });
    expect(engine.histories[0]).toBeUndefined();
    expect(engine.histories[3]).toEqual({ start: game.fens[0], moves: moves.slice(0, 3) });
    expect(engine.histories[7]).toEqual({ start: game.fens[0], moves: moves.slice(0, 7) });

    const review = buildGameReview('rep', REPETITION_PGN, positions, DEFAULT_SETTINGS, '2024-01-01T00:00:00.000Z', { book: null });
    const last = review.moves[7];
    expect(last).toMatchObject({ san: 'Kg1', color: 'white', terminalAfter: 'draw', evalAfter: { type: 'cp', value: 0 } });
    expect(['mistake', 'blunder']).toContain(last.classification);
    expect(last.winLoss).toBeGreaterThan(30);
    expect(last.bestSan).toBe('Rd7');
    expect(review.evals[8].terminal).toBe('draw');
    // The second occurrence (3.Kg1) is not a draw yet, so it is no error.
    expect(review.evals[4].terminal).toBeUndefined();
    expect(ERROR_CLASSES).not.toContain(review.moves[3].classification);
    expect(toIndexEntry(review).mistakes.map((m) => m.ply)).toEqual([8]);
  });

  it('fixes analyses cached before repetitions were detected, without re-analysis', async () => {
    const { game, table } = repetitionGame();
    // Old pipeline: FENs only, so the engine scored the final position as +5.
    const positions = await analyzePositions(game.fens, fakeEngine(table), DEFAULT_SETTINGS);
    expect(positions[8].terminal).toBeUndefined();
    expect(positions[8].score).toEqual({ type: 'cp', value: 500 });

    const review = buildGameReview('rep', REPETITION_PGN, positions, DEFAULT_SETTINGS, '2024-01-01T00:00:00.000Z', { book: null });
    expect(review.positions[8]).toMatchObject({ terminal: 'draw', lines: [], bestMove: null });
    expect(review.evals[8].terminal).toBe('draw');
    expect(review.moves[7].classification).toBe('blunder');
    expect(review.moves[7].replyLineSan).toEqual([]);
  });

  it('finds terminal positions along the moves (threefold, 50-move rule, illegal move)', () => {
    const { game, moves } = repetitionGame();
    expect(terminalsAlong(game.fens[0], moves)).toEqual([...new Array(8).fill(undefined), 'draw']);
    expect(terminalOf(game.fens[8])).toBeUndefined(); // the FEN alone cannot tell
    // 50-move rule: the halfmove clock reaches 100 with a quiet move.
    expect(terminalsAlong('8/8/4k3/8/8/4K3/4R3/8 w - - 99 80', ['e2a2'])).toEqual([undefined, 'draw']);
    // Stops at the first illegal move.
    expect(terminalsAlong(game.fens[0], ['g8g7', 'a1a8'])).toHaveLength(2);
  });
});

describe('explanation heuristics', () => {
  const base = {
    winBefore: 50,
    winAfter: 20,
    missedMate: null,
    allowedMate: null,
    isBest: false,
  } as const;

  it('detects a hanging piece', () => {
    // 1.d4 e5 2.Bg5?? Qxg5
    const fenBefore = 'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq e6 0 2';
    const fenAfter = 'rnbqkbnr/pppp1ppp/8/4p1B1/3P4/8/PPP1PPPP/RN1QKBNR b KQkq - 1 2';
    const e = explainMove({
      ...base,
      mover: 'white',
      classification: 'blunder',
      fenBefore,
      fenAfter,
      san: 'Bg5',
      to: 'g5',
      bestSan: 'dxe5',
      bestPv: ['d4e5'],
      replyPv: ['d8g5', 'g1f3', 'g5e7'],
    });
    expect(e.motifs).toContain('hanging_piece');
    expect(e.text[0]).toBe('Deixou o bispo pendurado em g5.');
    expect(e.text).toContain('O melhor era dxe5.');
  });

  it('detects a bad trade (capture that loses material)', () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Nxe5?? Nxe5
    const fenBefore = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const fenAfter = 'r1bqkbnr/pppp1ppp/2n5/4N3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 3';
    const e = explainMove({
      ...base,
      mover: 'white',
      classification: 'mistake',
      fenBefore,
      fenAfter,
      san: 'Nxe5',
      to: 'e5',
      captured: 'p',
      bestSan: 'Bb5',
      bestPv: ['f1b5'],
      replyPv: ['c6e5', 'd2d4', 'e5g6'],
    });
    expect(e.motifs).toEqual(expect.arrayContaining(['bad_trade']));
    expect(e.motifs).not.toContain('hanging_piece');
    expect(e.text[0]).toMatch(/^Troca ruim: Nxe5 acaba perdendo material \(2 peões de material\)/);
  });

  it('detects a missed tactic and lost advantage', () => {
    // White knight can take the undefended queen on d5 but plays Kf2
    const fenBefore = '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1';
    const fenAfter = '4k3/8/8/3q4/8/4N3/5K2/8 b - - 1 1';
    const e = explainMove({
      ...base,
      winBefore: 90,
      winAfter: 5,
      mover: 'white',
      classification: 'blunder',
      fenBefore,
      fenAfter,
      san: 'Kf2',
      to: 'f2',
      bestSan: 'Nxd5',
      bestPv: ['e3d5', 'e8d7'],
      replyPv: ['d5d4', 'f2f3'],
    });
    expect(e.motifs).toEqual(expect.arrayContaining(['missed_tactic', 'lost_advantage']));
    expect(e.text.join(' ')).toContain('Não viu a tática: Nxd5 ganhava material (9 peões de material).');
    expect(e.text.join(' ')).toContain('Jogou fora uma posição melhor e ficou pior.');
  });

  it('reports missed mates and stays silent for good moves', () => {
    const e = explainMove({
      ...base,
      mover: 'white',
      classification: 'inaccuracy',
      fenBefore: FENS[6],
      fenAfter: FENS[6],
      san: 'x',
      to: 'a1',
      missedMate: 1,
      bestSan: 'Qxf7#',
      bestPv: [],
      replyPv: [],
    });
    expect(e.motifs).toEqual(['missed_mate']);
    expect(e.text[0]).toBe('Não viu o mate em 1 (Qxf7#).');
    const quiet = explainMove({ ...base, mover: 'white', classification: 'good', fenBefore: FENS[0], fenAfter: FENS[1], san: 'e4', to: 'e4', bestSan: 'd4', bestPv: [], replyPv: [] });
    expect(quiet).toEqual({ motifs: [], text: [] });
  });
});

describe('rated review', () => {
  const HALF: GameCurve = {
    white: 0.5 * K0,
    black: 0.5 * K0,
    average: 0.5 * K0,
    rated: true,
    site: 'chesscom',
    ratings: { white: 676, black: 707 },
  };
  const fens = fensOf(['e4', 'e5']);
  const positions: PositionEval[] = [
    { fen: fens[0], score: { type: 'cp', value: 0 }, depth: 10, bestMove: 'd2d4', lines: [{ multipv: 1, depth: 10, score: { type: 'cp', value: 0 }, pv: ['d2d4'] }] },
    { fen: fens[1], score: { type: 'cp', value: -60 }, depth: 10, bestMove: 'e7e5', lines: [{ multipv: 1, depth: 10, score: { type: 'cp', value: -60 }, pv: ['e7e5'] }] },
    { fen: fens[2], score: { type: 'cp', value: -60 }, depth: 10, bestMove: null, lines: [] },
  ];
  const pgn = '[Event "x"]\n\n1. e4 e5 *';
  const build = (curve: GameCurve) =>
    buildGameReview('g', pgn, positions, DEFAULT_SETTINGS, '2026-12-16T00:00:00Z', { book: null, curve });

  it('explains a move by its final class', () => {
    const rated = build(HALF).moves[0];
    expect(rated.judged).toBe('inaccuracy');
    expect(rated.classification).toBe('good');
    expect(rated.reasons).toEqual([]);
    const objective = build(OBJECTIVE_CURVE).moves[0];
    expect(objective.judged).toBe('inaccuracy');
    expect(objective.reasons.map((r) => r.code)).toContain('best_was');
  });

  it('index entries carry the new fields and generation', () => {
    expect(toIndexEntry(build(OBJECTIVE_CURVE)).classifier).toBe(CLASSIFIER_VERSION_NO_BOOK);
    expect(CLASSIFIER_VERSION).toBe(6);
    expect(CLASSIFIER_VERSION_NO_BOOK).toBe(5);
    const withBook = buildGameReview('g', pgn, positions, DEFAULT_SETTINGS, 'x', { book: { has: () => false } as never, curve: OBJECTIVE_CURVE });
    expect(toIndexEntry(withBook).classifier).toBe(CLASSIFIER_VERSION);
    const entry = toIndexEntry(build(OBJECTIVE_CURVE));
    expect(entry.mistakes.length).toBeGreaterThan(0);
    for (const m of entry.mistakes) {
      expect(m.judged).toBeDefined();
      expect(m.materialLost).toBeDefined();
      expect(m.ratedWinLoss).toBeDefined();
    }
  });
});
