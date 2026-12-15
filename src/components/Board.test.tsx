import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import type { ChessboardOptions } from 'react-chessboard';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LABELS } from '../features/review/labels.ts';
import { setLocale } from '../i18n/index.ts';
import { START_FEN } from '../lib/chess.ts';
import { Board, type BoardProps } from './Board.tsx';
import { boardMessages } from './messages.ts';

// Drive the real Board handlers without emulating pointer coordinates in jsdom.
// Like the library, one square box holds the piece, and `squareRenderer` replaces that box.
let board: ChessboardOptions;
vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: ChessboardOptions }) => {
    board = options;
    const piece = <button type="button">piece</button>;
    return options.squareRenderer?.({ piece: { pieceType: 'wP' }, square: 'e2', children: piece }) || <div>{piece}</div>;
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

describe('Board read-only state', () => {
  const readOnly = { 'without a callback': {}, 'with interactive={false}': { onMove: () => true, interactive: false } };
  it.each([
    { locale: 'pt-BR', mode: 'without a callback', orientation: 'white' },
    { locale: 'pt-BR', mode: 'with interactive={false}', orientation: 'white' },
    { locale: 'en', mode: 'without a callback', orientation: 'white' },
    { locale: 'en', mode: 'with interactive={false}', orientation: 'white' },
    { locale: 'pt-BR', mode: 'without a callback', orientation: 'black' },
    { locale: 'en', mode: 'with interactive={false}', orientation: 'black' },
  ] as const)('names the inert image without swallowing the badge ($locale, $mode, $orientation)', ({ locale, mode, orientation }) => {
    const props: Partial<BoardProps> = readOnly[mode];
    act(() => setLocale(locale));
    const label = boardMessages[locale].label;
    render(
      <Board
        fen={START_FEN}
        orientation={orientation}
        {...props}
        squareBadge={{ square: 'h8', icon: <svg aria-hidden="true" />, color: '#a88865', label: LABELS[locale].classLabel.book }}
      />,
    );
    const piece = screen.getByRole('button', { name: 'piece' });
    const badge = screen.getByTestId('square-badge');
    const image = screen.getByRole('img', { name: label });
    expect(image).toContainElement(piece.closest('[inert]') as HTMLElement | null);
    expect(image).not.toHaveAttribute('inert');
    expect(board.allowDragging).toBe(false);
    expect(badge.querySelector('svg')).not.toBeNull();
    expect(badge.closest('[inert]')).toBeNull();
    expect(badge).toHaveAccessibleName(LABELS[locale].classLabel.book);
    // h8 is the top-right square for White and the bottom-left one for Black. jsdom's CSS parser
    // mangles min() and max(), so only the square's own calc() terms are compared.
    const [left, top] = orientation === 'white' ? ['calc(100% - 3.6cqw)', 'calc(0% - 1.8cqw)'] : ['calc(12.5% - 3.6cqw)', 'calc(87.5% - 1.8cqw)'];
    expect(badge.style.left).toContain(left);
    expect(badge.style.top).toContain(top);
  });

  it('locks a pending promotion', () => {
    const fen = '7k/P7/8/8/8/8/8/7K w - - 0 1';
    const label = boardMessages['pt-BR'].label;
    const onMove = vi.fn(() => true);
    const view = render(<Board fen={fen} onMove={onMove} />);
    expect(drop('a7', 'a8')).toBe(false);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: label })).not.toHaveAttribute('inert');
    const piece = screen.getByRole('button', { name: 'piece' });
    expect(piece.closest('[inert]')).toBeNull();

    view.rerender(<Board fen={fen} onMove={onMove} interactive={false} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(piece.closest('[inert]')).not.toBeNull();

    view.rerender(<Board fen={fen} onMove={onMove} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe('Board focus', () => {
  it('keeps focus on the board when it locks', () => {
    act(() => setLocale('pt-BR'));
    const label = boardMessages['pt-BR'].label;
    const onMove = () => true;
    const view = render(<Board fen={START_FEN} onMove={onMove} />);
    const group = screen.getByRole('group', { name: label });
    // While the board takes moves, the host is no focus target of its own; the squares are.
    expect(group).not.toHaveAttribute('tabindex');
    const piece = within(group).getByRole('button');
    act(() => piece.focus());
    expect(document.activeElement).toBe(piece);

    view.rerender(<Board fen={START_FEN} onMove={onMove} interactive={false} />);
    const image = screen.getByRole('img', { name: label });
    expect(document.activeElement).toBe(image);
    // Focusable from script only: the read-only board is no Tab stop.
    expect(image).toHaveAttribute('tabindex', '-1');

    // Unlocked again, the host drops its tabindex.
    view.rerender(<Board fen={START_FEN} onMove={onMove} />);
    expect(screen.getByRole('group', { name: label })).not.toHaveAttribute('tabindex');
  });

  it('leaves focus where it was when the board locks unfocused', () => {
    act(() => setLocale('pt-BR'));
    const onMove = () => true;
    const show = (interactive: boolean) => (
      <>
        <button type="button">outside</button>
        <Board fen={START_FEN} onMove={onMove} interactive={interactive} />
      </>
    );
    const view = render(show(true));
    const outside = screen.getByRole('button', { name: 'outside' });
    act(() => outside.focus());

    view.rerender(show(false));
    expect(document.activeElement).toBe(outside);
  });
});
