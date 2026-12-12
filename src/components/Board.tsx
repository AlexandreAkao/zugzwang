import { useId, useMemo, useState, type CSSProperties } from 'react';
import { Chess, type Move } from 'chess.js';
import { Chessboard, defaultPieces, type Arrow, type PieceDropHandlerArgs, type PieceHandlerArgs, type SquareHandlerArgs } from 'react-chessboard';
import { cn } from '../lib/cn.ts';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface BoardMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
}

export interface BoardProps {
  fen: string;
  orientation?: 'white' | 'black';
  /** Parent validates with chess.js and updates `fen`; return true if the move was accepted. */
  onMove?: (move: BoardMove) => boolean;
  /** Defaults to true when `onMove` is provided. */
  interactive?: boolean;
  arrows?: BoardArrow[];
  squareStyles?: Record<string, CSSProperties>;
  lastMove?: { from: string; to: string } | null;
  className?: string;
}

export const DEFAULT_ARROW_COLOR = 'rgba(16, 185, 129, 0.8)';

const LIGHT_SQUARE = '#dee3e6';
const DARK_SQUARE = '#8ca2ad';
const LAST_MOVE_STYLE: CSSProperties = { backgroundColor: 'rgba(155, 199, 0, 0.41)' };
const SELECTED_STYLE: CSSProperties = { backgroundColor: 'rgba(20, 85, 30, 0.5)' };
// Gradients use backgroundImage (never the `background` shorthand) so they merge with backgroundColor styles.
const CHECK_STYLE: CSSProperties = {
  backgroundImage: 'radial-gradient(ellipse at center, rgba(255,0,0,1) 0%, rgba(231,0,0,1) 25%, rgba(169,0,0,0) 89%, rgba(158,0,0,0) 100%)',
};
const TARGET_EMPTY_STYLE: CSSProperties = {
  backgroundImage: 'radial-gradient(circle, rgba(20,85,30,0.5) 22%, transparent 23%)',
};
const TARGET_CAPTURE_STYLE: CSSProperties = {
  backgroundImage: 'radial-gradient(circle, transparent 58%, rgba(20,85,30,0.45) 59%)',
};

interface PendingPromotion {
  from: string;
  to: string;
  color: 'w' | 'b';
}

function parsePosition(fen: string): { moves: Move[]; turn: 'w' | 'b'; checkSquare: string | null } {
  try {
    const chess = new Chess(fen);
    let checkSquare: string | null = null;
    if (chess.inCheck()) {
      const turn = chess.turn();
      for (const row of chess.board()) {
        for (const sq of row) {
          if (sq && sq.type === 'k' && sq.color === turn) checkSquare = sq.square;
        }
      }
    }
    return { moves: chess.moves({ verbose: true }), turn: chess.turn(), checkSquare };
  } catch {
    return { moves: [], turn: 'w', checkSquare: null };
  }
}

/**
 * Responsive chessboard. The board never applies moves itself: it reports
 * them through `onMove` and renders whatever `fen` the parent passes back.
 * Supports drag & drop, click-to-move with legal-move hints, and a promotion picker.
 */
export function Board({
  fen,
  orientation = 'white',
  onMove,
  interactive,
  arrows,
  squareStyles,
  lastMove,
  className,
}: BoardProps) {
  const id = useId();
  const canInteract = (interactive ?? Boolean(onMove)) && Boolean(onMove);
  const position = useMemo(() => parsePosition(fen), [fen]);
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null);
  const [promotion, setPromotion] = useState<(PendingPromotion & { fen: string }) | null>(null);

  // Selection/promotion are only valid for the position they were created in.
  const selected = selection && selection.fen === fen && canInteract ? selection.square : null;
  const pendingPromotion = promotion && promotion.fen === fen && canInteract ? promotion : null;

  const targets = useMemo(
    () => (selected ? position.moves.filter((m) => m.from === selected) : []),
    [position, selected],
  );

  function attemptMove(from: string, to: string): boolean {
    if (!onMove || !canInteract) return false;
    const candidates = position.moves.filter((m) => m.from === from && m.to === to);
    if (candidates.some((m) => m.promotion)) {
      setPromotion({ from, to, color: position.turn, fen });
      return false;
    }
    return onMove({ from, to });
  }

  function choosePromotion(piece: PromotionPiece) {
    if (!pendingPromotion || !onMove) return;
    setPromotion(null);
    onMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: piece });
  }

  function handleDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean {
    setSelection(null);
    if (!targetSquare || sourceSquare === targetSquare) return false;
    return attemptMove(sourceSquare, targetSquare);
  }

  function handleSquareClick({ square, piece }: SquareHandlerArgs) {
    if (!canInteract) return;
    if (selected && targets.some((m) => m.to === square)) {
      setSelection(null);
      attemptMove(selected, square);
      return;
    }
    const ownPiece = piece && piece.pieceType[0] === position.turn;
    if (ownPiece && square !== selected && position.moves.some((m) => m.from === square)) {
      setSelection({ fen, square });
    } else {
      setSelection(null);
    }
  }

  function canDragPiece({ piece }: PieceHandlerArgs): boolean {
    return canInteract && piece.pieceType[0] === position.turn;
  }

  const mergedStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};
    if (lastMove) {
      styles[lastMove.from] = { ...LAST_MOVE_STYLE };
      styles[lastMove.to] = { ...LAST_MOVE_STYLE };
    }
    if (position.checkSquare) styles[position.checkSquare] = { ...styles[position.checkSquare], ...CHECK_STYLE };
    if (selected) {
      styles[selected] = { ...styles[selected], ...SELECTED_STYLE };
      for (const m of targets) {
        styles[m.to] = { ...styles[m.to], ...(m.captured ? TARGET_CAPTURE_STYLE : TARGET_EMPTY_STYLE) };
      }
    }
    if (squareStyles) {
      for (const [sq, style] of Object.entries(squareStyles)) styles[sq] = { ...styles[sq], ...style };
    }
    return styles;
  }, [lastMove, position.checkSquare, selected, targets, squareStyles]);

  const boardArrows = useMemo<Arrow[]>(
    () => (arrows ?? []).map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color ?? DEFAULT_ARROW_COLOR })),
    [arrows],
  );

  return (
    <div className={cn('relative w-full select-none', className)}>
      <Chessboard
        options={{
          id: `board-${id.replace(/:/g, '')}`,
          position: fen,
          boardOrientation: orientation,
          allowDragging: canInteract,
          canDragPiece,
          onPieceDrop: handleDrop,
          onSquareClick: handleSquareClick,
          arrows: boardArrows,
          squareStyles: mergedStyles,
          lightSquareStyle: { backgroundColor: LIGHT_SQUARE },
          darkSquareStyle: { backgroundColor: DARK_SQUARE },
          boardStyle: { borderRadius: '6px', overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.45)' },
          animationDurationInMs: 180,
        }}
      />
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-20 grid place-items-center rounded-md bg-zinc-950/70"
          onClick={() => setPromotion(null)}
          role="dialog"
          aria-label="Escolha a peça de promoção"
        >
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="mb-2 text-center text-sm text-zinc-300">Promover para</p>
            <div className="flex gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((p) => {
                const key = `${pendingPromotion.color}${p.toUpperCase()}`;
                const render = defaultPieces[key];
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => choosePromotion(p)}
                    className="h-16 w-16 rounded-lg bg-zinc-800 p-1 hover:bg-zinc-700"
                    aria-label={PROMOTION_LABELS[p]}
                    title={PROMOTION_LABELS[p]}
                  >
                    {render ? render() : p.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const PROMOTION_LABELS: Record<PromotionPiece, string> = {
  q: 'Dama',
  r: 'Torre',
  b: 'Bispo',
  n: 'Cavalo',
};
