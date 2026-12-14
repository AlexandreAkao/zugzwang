import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import type { ChessboardOptions } from 'react-chessboard';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { START_FEN } from '../lib/chess.ts';
import { Board } from './Board.tsx';

// Drive the real Board handlers without emulating pointer coordinates in jsdom.
let board: ChessboardOptions;
vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: ChessboardOptions }) => {
    board = options;
    return null;
  },
  defaultPieces: {},
}));

const play = vi.fn().mockResolvedValue(undefined);
beforeEach(() => {
  play.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function drop(sourceSquare: string, targetSquare: string | null) {
  const piece = { pieceType: 'wP', position: sourceSquare, isSparePiece: false };
  let accepted = false;
  act(() => {
    accepted = board.onPieceDrop!({ sourceSquare, targetSquare, piece });
  });
  return accepted;
}

describe('Board move sound', () => {
  it('plays once on an accepted click move and stays silent on selection, renders and resets', () => {
    const onMove = vi.fn(() => true);
    const show = (fen: string) => <StrictMode><Board fen={fen} onMove={onMove} /></StrictMode>;
    const view = render(show(START_FEN));
    act(() => board.onSquareClick!({ square: 'e2', piece: { pieceType: 'wP' } }));
    expect(play).not.toHaveBeenCalled();
    act(() => board.onSquareClick!({ square: 'e4', piece: null }));
    expect(onMove).toHaveBeenCalledWith({ from: 'e2', to: 'e4' });
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', '/sounds/felt/move.wav');
    view.rerender(show('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'));
    view.rerender(show(START_FEN));
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['7k/8/8/3p4/4P3/8/8/7K w - - 0 1', 'e4', 'd5', '/sounds/felt/capture.wav'],
    ['7k/8/8/3pP3/8/8/8/7K w - d6 0 2', 'e5', 'd6', '/sounds/felt/capture.wav'],
    ['7k/8/8/8/8/8/R7/7K w - - 0 1', 'a2', 'a8', '/sounds/felt/check.wav'],
    ['r6k/8/8/8/8/8/R7/7K w - - 0 1', 'a2', 'a8', '/sounds/felt/capture-check.wav'],
  ])('plays one sound for %s %s-%s', (fen, from, to, file) => {
    render(<Board fen={fen} onMove={() => true} />);
    expect(drop(from, to)).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', file);
  });

  it.each([
    ['Dama', '/sounds/felt/capture-check.wav'],
    ['Cavalo', '/sounds/felt/capture.wav'],
  ])('uses the chosen promotion piece to detect check on capture (%s)', (piece, file) => {
    render(<Board fen="1r5k/P7/8/8/8/8/8/7K w - - 0 1" onMove={() => true} />);
    expect(drop('a7', 'b8')).toBe(false);
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: piece }));
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.contexts[0]).toHaveAttribute('src', file);
  });

  it('preserves the drop result and skips cancelled or rejected moves', () => {
    const onMove = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<Board fen={START_FEN} onMove={onMove} />);
    expect(drop('e2', null)).toBe(false);
    expect(drop('e2', 'e2')).toBe(false);
    expect(drop('e2', 'e3')).toBe(false);
    expect(play).not.toHaveBeenCalled();
    expect(drop('e2', 'e4')).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('waits for promotion choice and acceptance (accepted = %s)', (accepted) => {
    const onMove = vi.fn(() => accepted);
    render(<Board fen="7k/P7/8/8/8/8/8/7K w - - 0 1" onMove={onMove} />);
    expect(drop('a7', 'a8')).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cavalo' }));
    expect(onMove).toHaveBeenCalledWith({ from: 'a7', to: 'a8', promotion: 'n' });
    expect(play).toHaveBeenCalledTimes(accepted ? 1 : 0);
  });
});
