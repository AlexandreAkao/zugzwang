import { describe, expect, it } from 'vitest';
import type { Score } from '../../../engine/types';
import {
  formatScore,
  gameAccuracy,
  judgeMove,
  moveAccuracy,
  positionWinFor,
  sameMove,
  winPercentFromCp,
} from '../classify';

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
