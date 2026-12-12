import { describe, expect, it } from 'vitest';
import { START_FEN } from '../../lib/chess.ts';
import { currentFen, goTo, linePgn, newLine, parseInput, playMove } from './line.ts';

describe('analysis move line', () => {
  it('plays, navigates, keeps and truncates the future', () => {
    let line = newLine();
    line = playMove(line, { from: 'e2', to: 'e4' })!;
    line = playMove(line, 'e7e5')!;
    line = playMove(line, 'Nf3')!;
    expect(line.plies.map((p) => p.san)).toEqual(['e4', 'e5', 'Nf3']);
    line = goTo(line, 1);
    expect(currentFen(line)).toBe(line.plies[0].fen);
    // Same move as the existing continuation keeps the future.
    const same = playMove(line, 'e7e5')!;
    expect(same.plies).toHaveLength(3);
    expect(same.index).toBe(2);
    // A different move replaces the future.
    const diff = playMove(line, 'c7c5')!;
    expect(diff.plies.map((p) => p.san)).toEqual(['e4', 'c5']);
    expect(playMove(line, 'e2e4')).toBeNull();
    expect(goTo(line, 99).index).toBe(3);
    expect(goTo(line, -5).index).toBe(0);
  });

  it('parses FEN and PGN input', () => {
    const fen = '8/8/8/8/8/8/4K3/7k w - - 0 1';
    expect(parseInput(fen)).toEqual({ startFen: fen, plies: [], index: 0 });
    const pgn = parseInput('[Event "x"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *')!;
    expect(pgn.startFen).toBe(START_FEN);
    expect(pgn.plies.map((p) => p.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(pgn.index).toBe(6);
    expect(parseInput('1. e4 e5')!.plies).toHaveLength(2);
    expect(parseInput('isso não é xadrez')).toBeNull();
    expect(parseInput('   ')).toBeNull();
  });

  it('exports PGN', () => {
    const line = parseInput('1. d4 d5 2. c4')!;
    expect(linePgn(line)).toContain('1. d4 d5 2. c4');
  });
});
