import { describe, expect, it } from 'vitest';
import { normalizeScore, parseBestMove, parseInfoLine, positionCommand, sideToMove } from './uci.ts';
import { formatScore } from './format.ts';

describe('parseInfoLine', () => {
  it('parses a full info line', () => {
    const line = 'info depth 20 seldepth 28 multipv 2 score cp 35 nodes 1234 nps 5678 hashfull 12 tbhits 0 time 900 pv e2e4 e7e5 g1f3';
    expect(parseInfoLine(line, 'w')).toEqual({ multipv: 2, depth: 20, score: { type: 'cp', value: 35 }, pv: ['e2e4', 'e7e5', 'g1f3'] });
  });

  it('defaults multipv to 1 and flags bounds', () => {
    const parsed = parseInfoLine('info depth 5 score cp -12 lowerbound nodes 10 pv d2d4', 'w');
    expect(parsed?.multipv).toBe(1);
    expect(parsed?.bound).toBe('lower');
    expect(parsed?.score).toEqual({ type: 'cp', value: -12 });
  });

  it('ignores lines without a score', () => {
    expect(parseInfoLine('info depth 10 currmove e2e4 currmovenumber 1', 'w')).toBeNull();
    expect(parseInfoLine('info string NNUE evaluation using nn-xyz.nnue enabled', 'w')).toBeNull();
    expect(parseInfoLine('readyok', 'w')).toBeNull();
  });

  it('normalizes black-to-move scores to White POV', () => {
    expect(parseInfoLine('info depth 12 score cp 80 pv e7e5', 'b')?.score).toEqual({ type: 'cp', value: -80 });
    expect(parseInfoLine('info depth 12 score mate 2 pv d8h4', 'b')?.score).toEqual({ type: 'mate', value: -2 });
    expect(parseInfoLine('info depth 12 score mate -3 pv a7a6', 'b')?.score).toEqual({ type: 'mate', value: 3 });
  });

  it('handles checkmated positions (mate 0, empty pv)', () => {
    expect(parseInfoLine('info depth 0 score mate 0', 'w')).toEqual({ multipv: 1, depth: 0, score: { type: 'mate', value: -1 }, pv: [] });
    expect(parseInfoLine('info depth 0 score mate 0', 'b')?.score).toEqual({ type: 'mate', value: 1 });
  });
});

describe('normalizeScore / sideToMove / parseBestMove / formatScore', () => {
  it('keeps white-to-move scores and never yields -0', () => {
    expect(normalizeScore({ type: 'cp', value: 42 }, 'w')).toEqual({ type: 'cp', value: 42 });
    expect(Object.is(normalizeScore({ type: 'cp', value: 0 }, 'b').value, 0)).toBe(true);
  });

  it('reads side to move from FEN', () => {
    expect(sideToMove('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe('b');
    expect(sideToMove('8/8/8/8/8/8/8/K6k w - - 0 1')).toBe('w');
  });

  it('parses bestmove lines', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove e7e8q')).toBe('e7e8q');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info depth 1')).toBeUndefined();
  });

  it('formats scores', () => {
    expect(formatScore({ type: 'cp', value: 35 })).toBe('+0.35');
    expect(formatScore({ type: 'cp', value: -120 }, 1)).toBe('-1.2');
    expect(formatScore({ type: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ type: 'mate', value: -2 })).toBe('-M2');
    expect(formatScore(null)).toBe('…');
  });
});

describe('positionCommand', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

  it('sends only the FEN without history (or with no moves)', () => {
    expect(positionCommand(AFTER_E4_E5)).toBe(`position fen ${AFTER_E4_E5}`);
    expect(positionCommand(START, { start: 'startpos', moves: [] })).toBe(`position fen ${START}`);
  });

  it('sends startpos plus the moves from the standard start', () => {
    expect(positionCommand(AFTER_E4_E5, { start: 'startpos', moves: ['e2e4', 'e7e5'] })).toBe('position startpos moves e2e4 e7e5');
    expect(positionCommand(AFTER_E4_E5, { start: START, moves: ['e2e4', 'e7e5'] })).toBe('position startpos moves e2e4 e7e5');
  });

  it('sends the initial FEN plus the moves from a custom start', () => {
    const start = '6k1/5p1p/6p1/8/8/8/5PPP/3R2K1 b - - 0 1';
    expect(positionCommand('x', { start, moves: ['g8g7', 'g1f1', 'e7e8q'] })).toBe(`position fen ${start} moves g8g7 g1f1 e7e8q`);
  });

  it('falls back to the FEN when the history is malformed', () => {
    expect(positionCommand(AFTER_E4_E5, { start: 'startpos', moves: ['e2e4', 'quit'] })).toBe(`position fen ${AFTER_E4_E5}`);
    expect(positionCommand(AFTER_E4_E5, { start: 'garbage', moves: ['e2e4', 'e7e5'] })).toBe(`position fen ${AFTER_E4_E5}`);
  });
});
