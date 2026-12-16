import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { START_FEN } from '../lib/chess.ts';
import { Board } from './Board.tsx';
import { SQUARE_STYLES } from './boardTheme.ts';

// The real react-chessboard: Board.test.tsx mocks it, so the locking mechanism is proven here.
afterEach(cleanup);

/** Pieces tile the board edge to edge and the board clips its edges: the ring goes 2px inside. */
const INSET_PIECE_RING = '[&_[aria-roledescription=draggable]:focus-visible]:-outline-offset-2!';

function square(container: HTMLElement, id: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[data-square="${id}"]`);
  if (!el) throw new Error(`square ${id} not rendered`);
  return el;
}

/** The library paints `squareStyles` on the square's inner box, not on the square itself. */
function paintedBox(container: HTMLElement, id: string): HTMLElement {
  const box = square(container, id).querySelector<HTMLElement>(':scope > div');
  if (!box) throw new Error(`square ${id} has no inner box`);
  return box;
}

/** Pieces carry dnd-kit's `role="button"` and `tabindex="0"`. */
function focusableParts(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[tabindex="0"], [role="button"]')];
}

/** Identity, not structure: a remounted piece would be an equal but different node. */
function expectSameNodes(actual: HTMLElement[], expected: HTMLElement[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((node, i) => expect(node).toBe(expected[i]));
}

function arrowCount(container: HTMLElement): number {
  return container.querySelectorAll('svg path[marker-end]').length;
}

/** A browser only targets elements outside `[inert]`, so the squares must stay outside it. */
function rightDrag(container: HTMLElement, from: string, to: string) {
  const start = square(container, from);
  const end = square(container, to);
  expect(start.closest('[inert]')).toBeNull();
  expect(end.closest('[inert]')).toBeNull();
  fireEvent.mouseDown(start, { button: 2 });
  fireEvent.mouseOver(end, { buttons: 2 });
  fireEvent.mouseUp(end, { button: 2 });
}

describe('Board with the real library', () => {
  it('locks every piece of a read-only board but leaves the squares reachable by the mouse', () => {
    const { container } = render(<Board fen={START_FEN} />);
    const parts = focusableParts(container);
    expect(parts).toHaveLength(32);
    for (const part of parts) expect(part.parentElement?.closest('[inert]')).not.toBeNull();
    const squares = container.querySelectorAll('[data-square]');
    expect(squares).toHaveLength(64);
    for (const sq of squares) expect(sq.closest('[inert]')).toBeNull();
  });

  it('still paints the last move and custom square styles on a read-only board', () => {
    const { container } = render(
      <Board fen={START_FEN} lastMove={{ from: 'e2', to: 'e4' }} squareStyles={{ d4: { backgroundColor: 'rgb(1, 2, 3)' } }} />,
    );
    expect(paintedBox(container, 'e2')).toHaveStyle({ backgroundColor: SQUARE_STYLES.lastMove.backgroundColor });
    expect(paintedBox(container, 'e4')).toHaveStyle({ backgroundColor: SQUARE_STYLES.lastMove.backgroundColor });
    expect(paintedBox(container, 'd4')).toHaveStyle({ backgroundColor: 'rgb(1, 2, 3)' });
    expect(paintedBox(container, 'd4')).toHaveStyle({ width: '100%', height: '100%' });
  });

  it('draws an arrow with a right-button drag on a read-only board', () => {
    const { container } = render(<Board fen={START_FEN} arrows={[{ from: 'e2', to: 'e4' }]} />);
    expect(arrowCount(container)).toBe(1);
    rightDrag(container, 'a2', 'a4');
    expect(arrowCount(container)).toBe(2);
  });

  it('ignores clicks on a locked board', () => {
    const onMove = vi.fn(() => true);
    const { container } = render(<Board fen={START_FEN} onMove={onMove} interactive={false} />);
    fireEvent.click(square(container, 'e2'));
    expect(paintedBox(container, 'e2')).not.toHaveStyle({ backgroundColor: SQUARE_STYLES.selected.backgroundColor });
    fireEvent.click(square(container, 'e4'));
    expect(onMove).not.toHaveBeenCalled();
  });

  it('keeps the pieces of an interactive board out of any inert subtree', () => {
    const { container } = render(<Board fen={START_FEN} onMove={() => true} />);
    const parts = focusableParts(container);
    expect(parts).toHaveLength(32);
    for (const part of parts) expect(part.closest('[inert]')).toBeNull();
  });

  it('rings a focused piece inside its square, where the board edge cannot clip it', () => {
    const { container } = render(<Board fen={START_FEN} onMove={() => true} />);
    const host = container.querySelector<HTMLElement>('[role="group"]');
    // The ring rule sits on the host and reaches every piece: dnd-kit's draggables.
    expect(host).toHaveClass(INSET_PIECE_RING);
    for (const part of focusableParts(container)) {
      expect(part).toHaveAttribute('aria-roledescription', 'draggable');
      expect(host?.contains(part)).toBe(true);
    }
  });

  it('does not remount the pieces when the board is locked and unlocked', () => {
    const onMove = () => true;
    const { container, rerender } = render(<Board fen={START_FEN} onMove={onMove} />);
    const pieces = focusableParts(container);
    rerender(<Board fen={START_FEN} onMove={onMove} interactive={false} />);
    expectSameNodes(focusableParts(container), pieces);
    for (const piece of pieces) expect(piece.parentElement?.closest('[inert]')).not.toBeNull();
    rerender(<Board fen={START_FEN} onMove={onMove} />);
    expectSameNodes(focusableParts(container), pieces);
    for (const piece of pieces) expect(piece.closest('[inert]')).toBeNull();
  });
});
