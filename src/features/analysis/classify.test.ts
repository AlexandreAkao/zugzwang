import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Score } from '../../engine/types';
import { loadBook } from '../review/book';
import { classifyPly } from '../review/moveClass';
import { parseGame } from '../review/pgn';
import type { MoveClass, PositionEval } from '../review/types';
import { K0, OBJECTIVE_CURVE, type GameCurve } from '../review/ratingCurve';
import { classesFromReview, classifyLine, evalKey, MIN_CLASSIFY_DEPTH, positionsToAnalyze, rememberEval, toPositionEval, type EvalCache } from './classify';
import { newLine, parseInput, playMove, reviewPgn, type MoveLine } from './line';

function play(sans: string[]): MoveLine {
  let line = newLine();
  for (const s of sans) line = playMove(line, s)!;
  return line;
}

function evalOf(fen: string, score: Score, pv: string[], depth = 14, alts: { score: Score; pv: string[] }[] = []): PositionEval {
  const lines = [{ multipv: 1, depth, score, pv }, ...alts.map((a, i) => ({ multipv: i + 2, depth, score: a.score, pv: a.pv }))];
  return { fen, depth, bestMove: pv[0] ?? null, lines, score };
}

describe('analysis board classification', () => {
  it('labels book moves without any engine data, as a prefix', async () => {
    const book = await loadBook();
    const line = play(['e4', 'e5', 'Nf3', 'Nc6', 'a3', 'h6']);
    const classes = classifyLine(line, {}, book).map((c) => c?.classification ?? null);
    // 1.e4 e5 2.♘f3 ♘c6 are book; 3.a3 is not (and has no engine data yet), so the prefix ends.
    expect(classes.slice(0, 4)).toEqual(['book', 'book', 'book', 'book']);
    expect(classes[4]).toBeNull();
    expect(classes[5]).toBeNull();
    expect(classifyLine(line, {}, null).every((c) => c === null)).toBe(true);
  });

  it('labels a blunder once both positions reach the minimum depth', async () => {
    const book = await loadBook();
    // 1.e4 e5 2.♘f3 ♘c6 3.♗c4 ♛h4?? (hangs the queen to ♘xh4).
    const line = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Qh4']);
    const before = line.plies[4].fen;
    const after = line.plies[5].fen;
    let cache: EvalCache = {};
    cache = rememberEval(cache, evalOf(before, { type: 'cp', value: 40 }, ['g8f6', 'd2d3']));
    // Too shallow: ignored.
    expect(rememberEval(cache, evalOf(after, { type: 'cp', value: 850 }, ['f3h4'], MIN_CLASSIFY_DEPTH - 1))).toBe(cache);
    expect(classifyLine(line, cache, book)[5]).toBeNull();
    cache = rememberEval(cache, evalOf(after, { type: 'cp', value: 850 }, ['f3h4', 'g8f6']));
    const classes = classifyLine(line, cache, book);
    expect(classes[5]?.classification).toBe('blunder');
    expect(classes[5]?.winLoss).toBeGreaterThan(30);
    expect(classes.slice(0, 5).map((c) => c?.classification)).toEqual(['book', 'book', 'book', 'book', 'book']);
  });

  it('keeps the deepest result per position', () => {
    const fen = play(['d4']).plies[0].fen;
    const shallow = evalOf(fen, { type: 'cp', value: 10 }, ['d7d5'], 13);
    const deep = evalOf(fen, { type: 'cp', value: 20 }, ['g8f6'], 18);
    let cache = rememberEval({}, shallow);
    cache = rememberEval(cache, deep);
    expect(cache[evalKey(fen)].depth).toBe(18);
    expect(rememberEval(cache, shallow)).toBe(cache);
    const res = toPositionEval({ fen, depth: 15, bestMove: 'g8f6', lines: [{ multipv: 2, depth: 15, score: { type: 'cp', value: 5 }, pv: ['d7d5'] }, { multipv: 1, depth: 15, score: { type: 'cp', value: 9 }, pv: ['g8f6'] }] });
    expect(res.lines.map((x) => x.multipv)).toEqual([1, 2]);
    expect(res.score).toEqual({ type: 'cp', value: 9 });
  });

  it('treats a threefold repetition in the line as a draw and gives the batch the line history', () => {
    // White is a rook up and repeats until the start position occurs for the third time.
    const line = parseInput('[SetUp "1"]\n[FEN "6k1/5p1p/6p1/8/8/8/5PPP/3R2K1 b - - 0 1"]\n\n1... Kg7 2. Kf1 Kg8 3. Kg1 Kg7 4. Kf1 Kg8 5. Kg1')!;
    expect(line.plies).toHaveLength(8);
    let cache: EvalCache = {};
    for (const fen of [line.startFen, ...line.plies.map((p) => p.fen)]) {
      cache = rememberEval(cache, evalOf(fen, { type: 'cp', value: 500 }, fen.split(' ')[1] === 'w' ? ['d1d7'] : ['g8g7']));
    }
    const classes = classifyLine(line, cache, null);
    expect(classes[7]?.classification).toBe('blunder');
    expect(classes[3]?.classification).not.toBe('blunder'); // second occurrence: not a draw yet

    const targets = positionsToAnalyze(line, {});
    expect(targets.map((t) => t.fen)).toEqual([line.startFen, ...line.plies.slice(0, 3).map((p) => p.fen)]);
    expect(targets[0].history).toBeUndefined();
    expect(targets[2].history).toEqual({ start: line.startFen, moves: ['g8g7', 'g1f1'] });
  });

  it('lists the positions the batch still needs (skipping deep, duplicate and terminal ones)', () => {
    const line = play(['f3', 'e5', 'g4', 'Qh4#']);
    const all = positionsToAnalyze(line, {});
    expect(all).toHaveLength(4); // start + 3 (the final checkmate needs no engine)
    const cache = rememberEval({}, evalOf(line.startFen, { type: 'cp', value: 20 }, ['e2e4'], 14, [{ score: { type: 'cp', value: 15 }, pv: ['d2d4'] }]));
    expect(positionsToAnalyze(line, cache)).toHaveLength(3);
  });
});

describe("classification on the players' rating curve", () => {
  const cp = (value: number): Score => ({ type: 'cp', value });
  const curveOf = (white: number, black: number): GameCurve => ({ white, black, average: (white + black) / 2, rated: true, site: 'chesscom', ratings: { white: 1200, black: 800 } });
  const headers = { Site: 'Chess.com', WhiteElo: '1200', BlackElo: '800' };

  // 1.Nf3 Nf6: each side loses 120 cp (scores are White's point of view).
  function quietLine(withHeaders: boolean): { line: MoveLine; cache: EvalCache } {
    const base = play(['Nf3', 'Nf6']);
    const line = withHeaders ? { ...base, headers } : base;
    const [p0, p1] = base.plies;
    let cache: EvalCache = {};
    cache = rememberEval(cache, evalOf(base.startFen, cp(0), ['e2e4'], 14, [{ score: cp(-10), pv: ['g1f3'] }]));
    cache = rememberEval(cache, evalOf(p0.fen, cp(-120), ['e7e5'], 14, [{ score: cp(-110), pv: ['g8f6'] }]));
    cache = rememberEval(cache, evalOf(p1.fen, cp(0), ['e2e4'], 14, [{ score: cp(-5), pv: ['d2d4'] }]));
    return { line, cache };
  }

  it("uses each side's slope from the curve", () => {
    const { line, cache } = quietLine(true);
    const classes = classifyLine(line, cache, null, curveOf(0.5 * K0, K0)).map((c) => c?.classification);
    expect(classes).toEqual(['inaccuracy', 'mistake']);
    const winLosses = classifyLine(line, cache, null, curveOf(0.5 * K0, K0)).map((c) => c?.winLoss ?? 0);
    expect(winLosses[0]).toBeLessThan(winLosses[1]);
  });

  it('a line without headers uses the objective curve', () => {
    const { line, cache } = quietLine(false);
    expect(classifyLine(line, cache, null).map((c) => c?.classification)).toEqual(['mistake', 'mistake']);
    expect(classifyLine(line, cache, null, OBJECTIVE_CURVE).map((c) => c?.classification)).toEqual(['mistake', 'mistake']);
  });

  // 1.Nf3 f6?! 2.e4: Black goes 0 -> +320 (White), then White drops +320 -> +40.
  function missLine(): { line: MoveLine; cache: EvalCache } {
    const line = play(['Nf3', 'f6', 'e4']);
    const [p0, p1, p2] = line.plies;
    let cache: EvalCache = {};
    cache = rememberEval(cache, evalOf(line.startFen, cp(0), ['g1f3'], 14, [{ score: cp(-10), pv: ['d2d4'] }]));
    cache = rememberEval(cache, evalOf(p0.fen, cp(0), ['e7e5'], 14, [{ score: cp(5), pv: ['d7d5'] }]));
    cache = rememberEval(cache, evalOf(p1.fen, cp(320), ['f3e5'], 14, [{ score: cp(300), pv: ['d2d4'] }]));
    cache = rememberEval(cache, evalOf(p2.fen, cp(40), ['e7e5'], 14, [{ score: cp(50), pv: ['d7d5'] }]));
    return { line, cache };
  }

  it('a line with game headers uses the calibrated curve by default', () => {
    const { line, cache } = quietLine(false);
    const rated = { ...line, headers: { Site: 'Chess.com', TimeControl: '180', WhiteElo: '676', BlackElo: '707' } };
    const withCurve = classifyLine(rated, cache, null)[0]?.winLoss ?? Infinity;
    const objective = classifyLine({ ...rated, headers: undefined }, cache, null)[0]?.winLoss ?? -Infinity;
    expect(withCurve).toBeLessThan(objective);
  });

  it('Miss follows the previous final class', () => {
    const { line, cache } = missLine();
    const soft = classifyLine(line, cache, null, curveOf(K0, 0.2 * K0)).map((c) => c?.classification);
    expect(soft[1]).toBe('inaccuracy');
    expect(soft[2]).not.toBe('miss');
    const full = classifyLine(line, cache, null, curveOf(K0, K0)).map((c) => c?.classification);
    expect(full[1]).toBe('blunder');
    expect(full[2]).toBe('miss');
  });
});

describe('classes taken from the review', () => {
  const cp = (value: number): Score => ({ type: 'cp', value });
  const review = (line: MoveLine, classes: MoveClass[], losses: number[] = classes.map(() => 0)) =>
    line.plies.map((p, i) => ({
      fenBefore: i === 0 ? line.startFen : line.plies[i - 1].fen,
      fenAfter: p.fen,
      classification: classes[i],
      ratedWinLoss: losses[i],
    }));

  // 1.Nf3 f6?! 2.e4: Black goes 0 -> +320 (White), then White drops +320 -> +40.
  function missLine(): { line: MoveLine; cache: EvalCache } {
    const line = play(['Nf3', 'f6', 'e4']);
    const [p0, p1, p2] = line.plies;
    let cache: EvalCache = {};
    cache = rememberEval(cache, evalOf(line.startFen, cp(0), ['g1f3'], 14, [{ score: cp(-10), pv: ['d2d4'] }]));
    cache = rememberEval(cache, evalOf(p0.fen, cp(0), ['e7e5'], 14, [{ score: cp(5), pv: ['d7d5'] }]));
    cache = rememberEval(cache, evalOf(p1.fen, cp(320), ['f3e5'], 14, [{ score: cp(300), pv: ['d2d4'] }]));
    cache = rememberEval(cache, evalOf(p2.fen, cp(40), ['e7e5'], 14, [{ score: cp(50), pv: ['d7d5'] }]));
    return { line, cache };
  }

  it('takes the matching prefix of the reviewed moves', () => {
    const game = play(['e4', 'e5', 'Nf3', 'Nc6']);
    const moves = review(game, ['book', 'book', 'best', 'inaccuracy'], [0, 0, 0, 6.5]);
    expect(classesFromReview(moves, game)).toEqual([
      { classification: 'book', winLoss: 0 },
      { classification: 'book', winLoss: 0 },
      { classification: 'best', winLoss: 0 },
      { classification: 'inaccuracy', winLoss: 6.5 },
    ]);
    // The board left the game at the third move: only the first two plies are the review's.
    expect(classesFromReview(moves, play(['e4', 'e5', 'd4']))).toHaveLength(2);
    // A shorter line keeps what it has; a line from another position has nothing.
    expect(classesFromReview(moves, play(['e4']))).toHaveLength(1);
    expect(classesFromReview(moves, play(['d4', 'd5']))).toEqual([]);
    const fromFen = parseInput('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')!;
    expect(classesFromReview(moves.slice(1), playMove(fromFen, 'e5')!)).toHaveLength(1);
    expect(classesFromReview(moves, playMove(fromFen, 'e5')!)).toEqual([]);
    expect(classesFromReview([], game)).toEqual([]);
  });

  it('matches moves by the position they reach, so a rook move is never a castle', () => {
    const start = parseInput('4k3/8/8/8/8/8/8/4K2R w K - 0 1')!;
    const castled = playMove(start, 'O-O')!;
    expect(classesFromReview(review(castled, ['best']), castled)).toHaveLength(1);
    // A rook on e1: the review's game played Re1-h1 (e1h1, castling's king-takes-rook spelling) and
    // the board plays Re1-g1 (e1g1, castling's usual spelling). Different moves, different classes.
    const rookOnE1 = parseInput('3k4/8/8/8/8/8/8/K3R3 w - - 0 1')!;
    const toH1 = playMove(rookOnE1, 'Rh1')!;
    const toG1 = playMove(rookOnE1, 'Rg1')!;
    expect(toH1.plies[0].uci).toBe('e1h1');
    expect(classesFromReview(review(toH1, ['blunder']), toG1)).toEqual([]);
    expect(classesFromReview(review(toG1, ['best']), toH1)).toEqual([]);
  });

  it('uses the fixed classes verbatim and carries the last one into the next move', () => {
    const { line, cache } = missLine();
    const full = classifyLine(line, cache, null, OBJECTIVE_CURVE).map((c) => c?.classification);
    expect(full).toEqual([expect.any(String), 'blunder', 'miss']);

    // The review says Black's 1...f6 was only Good: 2.e4 punishes nothing, so it is no Miss.
    const fixed = [{ classification: 'best' as MoveClass, winLoss: 0 }, { classification: 'good' as MoveClass, winLoss: 3 }];
    const classes = classifyLine(line, cache, null, OBJECTIVE_CURVE, fixed);
    expect(classes.slice(0, 2)).toEqual(fixed);
    expect(classes[2]?.classification).not.toBe('miss');

    // And the other way round: a review Blunder makes 2.e4 a Miss even on a soft curve.
    const soft = { white: K0, black: 0.2 * K0, average: 0.6 * K0, rated: true, site: 'chesscom' as const, ratings: { white: 1200, black: 800 } };
    expect(classifyLine(line, cache, null, soft)[2]?.classification).not.toBe('miss');
    const blunder = [fixed[0], { classification: 'blunder' as MoveClass, winLoss: 30 }];
    expect(classifyLine(line, cache, null, soft, blunder)[2]?.classification).toBe('miss');
  });

  it('continues the book chain from a fixed Book move', async () => {
    const book = await loadBook();
    const line = play(['e4', 'e5', 'Nf3']);
    const fixed = [{ classification: 'book' as MoveClass, winLoss: 0 }, { classification: 'book' as MoveClass, winLoss: 0 }];
    expect(classifyLine(line, {}, book, OBJECTIVE_CURVE, fixed)[2]?.classification).toBe('book');
    const notBook = [fixed[0], { classification: 'best' as MoveClass, winLoss: 0 }];
    expect(classifyLine(line, {}, book, OBJECTIVE_CURVE, notBook)[2]).toBeNull();
  });

  it('the batch skips the positions of the fixed moves', () => {
    const line = play(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(positionsToAnalyze(line, {}, undefined, 2).map((t) => t.fen)).toEqual(line.plies.slice(1).map((p) => p.fen));
    expect(positionsToAnalyze(line, {}, undefined, 3).map((t) => t.fen)).toEqual([line.plies[2].fen, line.plies[3].fen]);
    // Every move known: no position is needed, not even the last one.
    expect(positionsToAnalyze(line, {}, undefined, 4)).toEqual([]);
  });
});

describe('the per-move memo', () => {
  const fixture = (name: string) => readFileSync(join(process.cwd(), 'src/features/review/__tests__/fixtures', name), 'utf8');
  const cacheOf = (positions: PositionEval[]) => positions.reduce<EvalCache>((cache, p) => rememberEval(cache, p), {});

  it('classifies again when the engine line changes past its first move, at the same depth and score', () => {
    const line = parseInput(fixture('rated-game.pgn'))!;
    const positions = JSON.parse(fixture('rated-game-d18.json')) as PositionEval[];
    const RXA6 = 40; // 21.Rxa6, a sacrifice won back by 22.Bxb5+ in the engine line
    expect(line.plies[RXA6].san).toBe('Rxa6');
    const first = classifyLine(line, cacheOf(positions), null, OBJECTIVE_CURVE);
    expect(first[RXA6]?.classification).toBe('brilliant');

    // Same depth, score and first reply, but the bishop retreats instead of taking on b5: no tactic.
    const changed = positions.map((p, i) => (i === RXA6 + 1 ? { ...p, lines: [{ ...p.lines[0], pv: ['a8a6', 'a4b3'] }, ...p.lines.slice(1)] } : p));
    const fresh = classifyPly({
      before: changed[RXA6],
      after: changed[RXA6 + 1],
      uci: line.plies[RXA6].uci,
      mover: 'white',
      inBook: false,
      prevOpponentClass: first[RXA6 - 1]?.classification ?? null,
    });
    expect(fresh.classification).toBe('best');
    expect(classifyLine(line, cacheOf(changed), null, OBJECTIVE_CURVE)[RXA6]?.classification).toBe(fresh.classification);
  });
});

describe('full game review from the analysis board', () => {
  it('keeps the loaded PGN tags and sets the result from the final position', () => {
    const line = parseInput('[White "Morphy"]\n[Black "Duke Karl"]\n[Date "1858.11.02"]\n[Result "*"]\n\n1. f3 e5 2. g4 Qh4#')!;
    expect(line.headers).toMatchObject({ White: 'Morphy', Black: 'Duke Karl' });
    const pgn = reviewPgn(line);
    const g = parseGame(pgn);
    expect(g.headers.White).toBe('Morphy');
    expect(g.headers.Result).toBe('0-1');
    expect(g.plies.map((p) => p.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    // A line played on the board has no tags; the PGN still parses.
    expect(parseGame(reviewPgn(play(['e4', 'e5']))).plies).toHaveLength(2);
  });
});
