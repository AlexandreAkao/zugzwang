import { describe, expect, it } from 'vitest';
import type { Score } from '../../../engine/types';
import {
  asValueAt,
  displayLoss,
  effectiveBefore,
  reconcileGame,
  formatScore,
  gameAccuracy,
  judgeMove,
  moveAccuracy,
  positionWinFor,
  ratedWhiteWin,
  ratedWinFor,
  sameMove,
  winPercentFromCp,
} from '../classify';
import { parseGame } from '../pgn';
import { gameCurve, K0 } from '../ratingCurve.ts';

const W = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'; // white to move
const B = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'; // black to move
const cp = (value: number): Score => ({ type: 'cp', value });
const mate = (value: number): Score => ({ type: 'mate', value });
const pos = (score: Score, fen: string) => ({ score, fen });

/** cp value giving exactly `win` win% for White. */
function cpForWin(win: number): number {
  // inverse of 50 + 50*(2/(1+e^(-k cp)) - 1)
  const k = 0.00368208;
  const x = (win - 50) / 50; // in (-1, 1)
  return -Math.log(2 / (x + 1) - 1) / k;
}

describe('win%', () => {
  it('is 50 at 0 and symmetric', () => {
    expect(winPercentFromCp(0)).toBeCloseTo(50, 6);
    expect(winPercentFromCp(300) + winPercentFromCp(-300)).toBeCloseTo(100, 6);
    expect(winPercentFromCp(100)).toBeCloseTo(59.1, 1);
  });
  it('caps centipawns at ±1000 and maps mates to the cap', () => {
    expect(winPercentFromCp(5000)).toBeCloseTo(winPercentFromCp(1000), 6);
    expect(positionWinFor(pos(mate(3), W), 'white')).toBeCloseTo(winPercentFromCp(1000), 6);
    expect(positionWinFor(pos(mate(-3), W), 'white')).toBeCloseTo(winPercentFromCp(-1000), 6);
    expect(positionWinFor(pos(mate(-3), W), 'black')).toBeCloseTo(winPercentFromCp(1000), 6);
  });
});

describe('classification thresholds (win% loss for the mover)', () => {
  const judgeLoss = (loss: number) => {
    const before = cpForWin(60);
    const after = cpForWin(60 - loss);
    return judgeMove(pos(cp(before), W), pos(cp(after), B), 'white');
  };
  it.each([
    [0.5, 'excellent'],
    [1.99, 'excellent'],
    [2.5, 'good'],
    [4.9, 'good'],
    [5.0, 'inaccuracy'],
    [9.9, 'inaccuracy'],
    [10.0, 'mistake'],
    [14.9, 'mistake'],
    [15.0, 'blunder'],
    [40, 'blunder'],
  ])('loss %s → %s', (loss, expected) => {
    const j = judgeLoss(loss);
    expect(j.winLoss).toBeCloseTo(loss, 2);
    expect(j.classification).toBe(expected);
  });

  it('uses the mover point of view for Black', () => {
    // Black to move at -100 (Black better), after the move +200 (White better): big loss for Black.
    const j = judgeMove(pos(cp(-100), B), pos(cp(200), W), 'black');
    expect(j.winBefore).toBeGreaterThan(50);
    expect(j.winAfter).toBeLessThan(50);
    expect(j.classification).toBe('blunder');
  });

  it('marks the engine move as Melhor even with search noise', () => {
    const j = judgeMove(pos(cp(50), W), pos(cp(20), B), 'white', 'g1f3', 'g1f3');
    expect(j.classification).toBe('best');
  });

  it('never gives negative loss when the eval improves', () => {
    const j = judgeMove(pos(cp(0), W), pos(cp(150), B), 'white');
    expect(j.winLoss).toBe(0);
    expect(j.accuracy).toBe(100);
  });
});

describe('mate edge cases', () => {
  it('allowing mate from an equal position is a blunder', () => {
    const j = judgeMove(pos(cp(0), B), pos(mate(1), W), 'black');
    expect(j.allowedMate).toBe(1);
    expect(j.classification).toBe('blunder');
  });
  it('allowing mate when already lost (-8) is only an Erro, (-12) an Imprecisão', () => {
    expect(judgeMove(pos(cp(800), B), pos(mate(5), W), 'black').classification).toBe('mistake');
    expect(judgeMove(pos(cp(1200), B), pos(mate(5), W), 'black').classification).toBe('inaccuracy');
  });
  it('being mated anyway (mate → faster mate) is not flagged', () => {
    const j = judgeMove(pos(mate(5), B), pos(mate(3), W), 'black');
    expect(j.allowedMate).toBeNull();
    expect(j.missedMate).toBeNull();
    expect(['excellent', 'good', 'best']).toContain(j.classification);
  });
  it('missing a mate: judged by what is left (Lance perdido: mate)', () => {
    const big = judgeMove(pos(mate(2), W), pos(cp(1500), B), 'white');
    expect(big.missedMate).toBe(2);
    expect(big.classification).toBe('inaccuracy');
    expect(judgeMove(pos(mate(2), W), pos(cp(800), B), 'white').classification).toBe('mistake');
    expect(judgeMove(pos(mate(2), W), pos(cp(300), B), 'white').classification).toBe('blunder');
  });
  it('mate for me → mate against me flags both', () => {
    const j = judgeMove(pos(mate(3), W), pos(mate(-2), B), 'white');
    expect(j.missedMate).toBe(3);
    expect(j.allowedMate).toBe(2);
    expect(j.classification).toBe('blunder');
  });
  it('a slower mate is fine (lichess does not flag MateDelayed)', () => {
    const ok = judgeMove(pos(mate(2), W), pos(mate(6), B), 'white');
    expect(ok.missedMate).toBeNull();
    expect(ok.classification).not.toBe('blunder');
  });
  it('delivering checkmate is Melhor', () => {
    const mated = 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';
    const j = judgeMove(pos(mate(1), W), { score: mate(0), fen: mated, terminal: 'checkmate' as const }, 'white', 'h5f7', 'h5f7');
    expect(j.classification).toBe('best');
    expect(j.missedMate).toBeNull();
    expect(j.winAfter).toBeGreaterThan(97);
  });
});

describe('accuracy', () => {
  it('move accuracy follows the lichess curve', () => {
    expect(moveAccuracy(50, 50)).toBe(100);
    expect(moveAccuracy(50, 60)).toBe(100);
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.6, 1);
    expect(moveAccuracy(90, 10)).toBeCloseTo(1, 1); // lichess: ~0 + 1 uncertainty bonus
    expect(moveAccuracy(100, 0)).toBe(0);
  });
  it('game accuracy is 100 for a flawless game and penalises only the side that erred', () => {
    expect(gameAccuracy([50, 50, 50, 50, 50])).toEqual({ white: 100, black: 100 });
    const wins = [50, 52, 51, 53, 52, 20, 21, 22, 21];
    // ply 5 (index 4→5) is White's move (even index) dropping 52 → 20
    const acc = gameAccuracy(wins);
    expect(acc.white).not.toBeNull();
    expect(acc.white!).toBeLessThan(70);
    expect(acc.black!).toBeGreaterThan(90);
  });
  it('handles empty games and black-to-move starts', () => {
    expect(gameAccuracy([50])).toEqual({ white: null, black: null });
    const acc = gameAccuracy([50, 80], 'black');
    expect(acc.white).toBeNull();
    expect(acc.black).toBeLessThan(40);
  });
});

describe('helpers', () => {
  it('displayLoss truncates at the shown precision so a loss never crosses its band', () => {
    expect(displayLoss(14.9527, 1)).toBe(14.9);
    expect(displayLoss(14.9527, 0)).toBe(14);
    expect(displayLoss(15, 0)).toBe(15);
    expect(displayLoss(4.9999999999, 0)).toBe(5); // same tolerance as the class bands
    expect(displayLoss(-0.3, 1)).toBe(0);
  });
  it('sameMove understands king-takes-rook castling', () => {
    expect(sameMove('e1h1', 'e1g1')).toBe(true);
    expect(sameMove('e8a8', 'e8c8')).toBe(true);
    expect(sameMove('e2e4', 'e2e3')).toBe(false);
  });
  it('formats scores', () => {
    expect(formatScore(cp(123))).toBe('+1.2');
    expect(formatScore(cp(-40))).toBe('-0.4');
    expect(formatScore(mate(3))).toBe('M3');
    expect(formatScore(mate(-2))).toBe('-M2');
    expect(formatScore(null)).toBe('…');
  });
});

describe('reconciling pre-move and post-move searches', () => {
  // Morphy's Opera game, 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#, real depth-14 lite-engine output:
  // after 15.Bxd7+ the engine picks 15...Nxd7 (+2.85) but after it sees 16.Qb8+! mate in 2.
  const P29 = '4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 2 15';
  const P30 = '4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15';
  const P31 = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';
  const P32 = '1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16';
  const line = (multipv: number, score: Score, pv: string[]) => ({ multipv, depth: 14, score, pv });
  const pos29 = { fen: P29, score: cp(1214), depth: 14, bestMove: 'b5d7', lines: [line(1, cp(1214), ['b5d7', 'e6d7', 'b3b8']), line(2, cp(799), ['g5f6', 'g7f6'])] };
  const pos30 = { fen: P30, score: cp(285), depth: 14, bestMove: 'f6d7', lines: [line(1, cp(285), ['f6d7', 'b3b7']), line(2, cp(1136), ['e6d7', 'b3b8', 'e8e7'])] };
  const pos31 = { fen: P31, score: mate(2), depth: 14, bestMove: 'b3b8', lines: [line(1, mate(2), ['b3b8', 'd7b8', 'd1d8']), line(2, cp(285), ['b3b7'])] };
  const pos32 = { fen: P32, score: mate(1), depth: 14, bestMove: 'd7b8', lines: [line(1, mate(1), ['d7b8', 'd1d8'])] };

  it('re-judges the engine move when another line is clearly better (lichess MateCreated when already lost)', () => {
    const eff = effectiveBefore(pos30, pos31, ['b3b8'], 'f6d7', 'black');
    expect(eff.bestMove).toBe('e6d7');
    expect(eff.pos.score).toEqual(cp(1136));
    const j = judgeMove(eff.pos, pos31, 'black', 'f6d7', eff.bestMove);
    expect(j.allowedMate).toBe(2);
    expect(j.classification).toBe('inaccuracy'); // was already lost (-11.4), not a blunder
    expect(eff.goodMoves).toEqual(['e6d7']);
  });

  it('propagates the corrected value backwards so the previous move stays Melhor', () => {
    const r = reconcileGame([pos29, pos30, pos31, pos32], [
      { uci: 'b5d7', color: 'white' },
      { uci: 'f6d7', color: 'black' },
      { uci: 'b3b8', color: 'white' },
    ]);
    expect(r.values[1].score).toEqual(cp(1136)); // value after 15.Bxd7+ = best defence 15...Qxd7
    const j29 = judgeMove(r.moves[0].pos, r.values[1], 'white', 'b5d7', r.moves[0].bestMove);
    expect(j29.classification).toBe('best');
    expect(j29.winLoss).toBe(0);
    const j30 = judgeMove(r.moves[1].pos, r.values[2], 'black', 'f6d7', r.moves[1].bestMove);
    expect(j30.classification).toBe('inaccuracy');
    expect(r.moves[1].bestPv[0]).toBe('e6d7');
  });

  it('keeps the engine move as Melhor when the deeper eval only drifts', () => {
    const b = { ...pos30, score: cp(40), lines: [line(1, cp(40), ['f6d7']), line(2, cp(70), ['e6d7'])] };
    const a = { fen: P31, score: cp(90) };
    const eff = effectiveBefore(b, a, [], 'f6d7', 'black');
    expect(eff.bestMove).toBe('f6d7');
    const j = judgeMove(eff.pos, a, 'black', 'f6d7', eff.bestMove);
    expect(j.winLoss).toBe(0);
    expect(j.classification).toBe('best');
    expect(eff.goodMoves).toEqual(['f6d7', 'e6d7']);
  });

  it('uses the pre-move eval for any other move', () => {
    const eff = effectiveBefore(pos30, pos31, [], 'e6d7', 'black');
    expect(eff.bestMove).toBe('f6d7');
    expect(eff.pos.score).toEqual(cp(285));
  });
});

describe('asValueAt', () => {
  it('turns terminal/mate scores of the next position into values one ply earlier', () => {
    const mated = { fen: 'r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4', score: mate(1), terminal: 'checkmate' as const };
    expect(asValueAt(mated, W, 'white').score).toEqual(mate(1));
    expect(asValueAt(mated, W, 'white').terminal).toBeUndefined();
    expect(asValueAt({ fen: B, score: mate(2) }, W, 'white').score).toEqual(mate(3)); // my own mate: one move longer
    expect(asValueAt({ fen: W, score: mate(-2) }, B, 'white').score).toEqual(mate(-2)); // opponent mates: same count
    expect(asValueAt({ fen: B, score: cp(0), terminal: 'draw' as const }, W, 'white').score).toEqual(cp(0));
  });
});

describe('judging on the mover rating curve', () => {
  const MATED_WHITE = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'; // white to move, mated
  const own = (j: ReturnType<typeof judgeMove>) => ({
    winBefore: j.winBefore,
    winAfter: j.winAfter,
    winLoss: j.winLoss,
    classification: j.classification,
  });

  it("the default slope keeps today's numbers", () => {
    const pairs: [Score, Score][] = [
      [cp(0), cp(-120)],
      [cp(300), cp(250)],
      [mate(3), cp(100)],
    ];
    for (const [a, b] of pairs) {
      const j = judgeMove(pos(a, W), pos(b, B), 'white');
      expect(j.rated).toEqual(own(j));
      expect(judgeMove(pos(a, W), pos(b, B), 'white', undefined, undefined, K0).rated).toEqual(own(j));
    }
  });

  it('a flatter slope lowers the rated class only', () => {
    const base = judgeMove(pos(cp(0), W), pos(cp(-120), B), 'white');
    const j = judgeMove(pos(cp(0), W), pos(cp(-120), B), 'white', undefined, undefined, 0.5 * K0);
    expect(j.classification).toBe('mistake');
    expect(j.rated.classification).toBe('inaccuracy');
    expect(j.rated.winLoss).toBeCloseTo(5.5, 1);
    expect(j.accuracy).toBe(base.accuracy);
  });

  it('the rated class keeps mate transitions', () => {
    const j = judgeMove(pos(cp(0), W), pos(mate(-2), B), 'white', undefined, undefined, 0.5 * K0);
    expect(j.rated.classification).toBe('blunder');
  });

  it('checkmate is 100/0 on the rated curve, and delivering it is judged objectively', () => {
    const k = 0.5 * K0;
    const mating = { score: cp(0), terminal: 'checkmate' as const, fen: MATED_WHITE.replace(' w ', ' b ') };
    const j = judgeMove(pos(cp(500), W), mating, 'white', undefined, undefined, k);
    expect(j.rated).toEqual(own(j));
    expect(j.rated.classification).toBe('best');
    expect(ratedWhiteWin({ score: cp(0), terminal: 'checkmate', fen: MATED_WHITE }, k)).toBe(0);
    expect(ratedWhiteWin({ score: cp(0), terminal: 'checkmate', fen: MATED_WHITE.replace(' w ', ' b ') }, k)).toBe(100);
    const same = judgeMove(pos(cp(500), W), mating, 'white', undefined, undefined, K0);
    expect(same.rated.winAfter).toBe(same.winAfter);
  });

  it('allowing a forced mate is judged on the objective curve (1.f3 e5 2.g4, lichess bullet 800)', () => {
    const game = parseGame('[Site "https://lichess.org/abcdefgh"]\n[WhiteElo "800"]\n[BlackElo "800"]\n[TimeControl "60+0"]\n\n1. f3 e5 2. g4 Qh4#');
    const k = gameCurve(game.headers).white;
    expect(k).toBeLessThan(0.5 * K0);
    const g4 = game.plies[2];
    expect(g4.san).toBe('g4');
    const j = judgeMove(pos(cp(-150), g4.fenBefore), pos(mate(-1), g4.fenAfter), 'white', g4.uci, 'g1f3', k);
    expect(j.allowedMate).toBe(1);
    expect(j.classification).toBe('blunder');
    expect(j.rated.classification).toBe('blunder');
    expect(j.rated.winLoss).toBe(j.winLoss);
    expect(j.rated.winLoss).toBeGreaterThanOrEqual(15);
    expect(j.rated).toEqual(own(j));
  });

  it("reaching one's own forced mate is judged on the objective curve", () => {
    const j = judgeMove(pos(cp(200), W), pos(mate(3), B), 'white', undefined, undefined, 0.5 * K0);
    expect(j.rated).toEqual(own(j));
    const lost = judgeMove(pos(mate(2), W), pos(cp(800), B), 'white', undefined, undefined, 0.5 * K0);
    expect(lost.missedMate).toBe(2);
    expect(lost.rated).toEqual(own(lost));
  });

  it('a forced mate keeps its objective win% on a rated curve', () => {
    const k = 0.5 * K0;
    for (const [s, fen] of [[mate(3), W], [mate(-2), B], [mate(-5), W], [mate(1), B]] as const) {
      for (const color of ['white', 'black'] as const) {
        expect(ratedWinFor(pos(s, fen), color, k)).toBe(positionWinFor(pos(s, fen), color));
      }
    }
    expect(ratedWinFor(pos(mate(3), W), 'white', k)).toBeGreaterThan(97);
  });

  it('a move without a mate still uses the rated curve', () => {
    const j = judgeMove(pos(cp(0), W), pos(cp(-120), B), 'white', undefined, undefined, 0.5 * K0);
    expect(j.rated).not.toEqual(own(j));
    expect(j.rated.winAfter).not.toBe(j.winAfter);
    expect(j.rated.winLoss).toBeLessThan(j.winLoss);
  });
});
