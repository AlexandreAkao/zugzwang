import { describe, expect, it } from 'vitest';
import { analyzePositions, buildGameReview, hashPgn, terminalOf, toIndexEntry } from '../analyze';
import { explainMove } from '../explain';
import { DEFAULT_SETTINGS } from '../types';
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
