import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { setLocale } from '../i18n/index.ts';
import { START_FEN, displaySan, formatSanLine, gameOverReason, isValidFen, pvToSan, uciToMove } from './chess.ts';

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

  it('only allows the side to move to be in check', () => {
    // The white rook on e2 attacks the black king on e8.
    const board = '4k3/8/8/8/8/8/4R3/4K3';
    expect(isValidFen(`${board} b - - 1 30`)).toBe(true);
    expect(isValidFen(`${board} w - - 1 30`)).toBe(false);
    expect(isValidFen('4k3/4r3/8/8/8/8/8/4K3 b - - 1 30')).toBe(false);
  });

  it('validates FEN and detects game over', () => {
    expect(isValidFen(START_FEN)).toBe(true);
    expect(isValidFen('not a fen')).toBe(false);
    const mate = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    expect(gameOverReason(mate)).toBe('Xeque-mate');
    expect(gameOverReason(new Chess())).toBeNull();
  });

  it('describes game over in English', () => {
    const mate = new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    const bare = new Chess('8/8/8/4k3/8/8/8/4K3 w - - 0 1');
    expect(gameOverReason(mate, 'en')).toBe('Checkmate');
    expect(gameOverReason(stalemate, 'en')).toBe('Stalemate');
    expect(gameOverReason(bare, 'en')).toBe('Insufficient material');
    expect(gameOverReason(stalemate)).toBe('Afogamento');
    setLocale('en');
    expect(gameOverReason(mate)).toBe('Checkmate');
    expect(gameOverReason(new Chess(), 'en')).toBeNull();
  });

  it('renders SAN with figurines for display', () => {
    expect(displaySan('Rd8#')).toBe('♖d8#');
    expect(displaySan('Nf3')).toBe('♘f3');
    expect(displaySan('Qxe7+')).toBe('♕xe7+');
    expect(displaySan('Kf7')).toBe('♔f7');
    expect(displaySan('Bb5')).toBe('♗b5');
    expect(displaySan('Nbd7')).toBe('♘bd7');
    expect(displaySan('exd5')).toBe('exd5');
    expect(displaySan('e4')).toBe('e4');
    expect(displaySan('bxc8=Q+')).toBe('bxc8=♕+');
    expect(displaySan('e8=N')).toBe('e8=♘');
    expect(displaySan('O-O')).toBe('O-O');
    expect(displaySan('O-O-O+')).toBe('O-O-O+');
    expect(displaySan('Rd8#', 'b')).toBe('♜d8#');
    expect(displaySan('e1=Q#', 'b')).toBe('e1=♛#');
  });
});
