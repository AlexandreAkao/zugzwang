import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { START_FEN, formatSanLine, gameOverReason, isValidFen, pvToSan, uciToMove } from './chess.ts';

describe('chess helpers', () => {
  it('parses UCI moves', () => {
    expect(uciToMove('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(uciToMove('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
  });

  it('converts PVs to SAN and formats move numbers', () => {
    const sans = pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3', 'zzzz', 'b8c6']);
    expect(sans).toEqual(['e4', 'e5', 'Nf3']);
    expect(formatSanLine(START_FEN, sans)).toBe('1. e4 e5 2. Nf3');
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    expect(formatSanLine(afterE4, pvToSan(afterE4, ['c7c5', 'g1f3']))).toBe('1... c5 2. Nf3');
  });

  it('validates FEN and detects game over', () => {
    expect(isValidFen(START_FEN)).toBe(true);
    expect(isValidFen('not a fen')).toBe(false);
    const mate = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    expect(gameOverReason(mate)).toBe('Xeque-mate');
    expect(gameOverReason(new Chess())).toBeNull();
  });
});
