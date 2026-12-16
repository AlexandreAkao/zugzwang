import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Chess, type Move } from 'chess.js';
import {
  Chessboard,
  defaultPieces,
  type Arrow,
  type PieceDropHandlerArgs,
  type PieceHandlerArgs,
  type SquareHandlerArgs,
  type SquareRenderer,
} from 'react-chessboard';
import { useMessages } from '../i18n/index.ts';
import { cn } from '../lib/cn.ts';
import { playMoveSound } from '../lib/moveSound.ts';
import { REDUCED_MOTION_QUERY, useMediaQuery } from '../lib/useMediaQuery.ts';
import { BOARD_ARROW, boardOptionsTheme, SQUARE_STYLES } from './boardTheme.ts';
import { boardMessages } from './messages.ts';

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

/** Small round icon drawn at the top-right corner of a square (e.g. a move's class). */
export interface SquareBadge {
  square: string;
  icon: ReactNode;
  color: string;
  /** Accessible name / tooltip. */
  label?: string;
  /** Smaller, tighter glyph for two-character icons such as "!!". */
  compact?: boolean;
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
  /** Optional icon on one square, chess.com style (e.g. "!!" on the destination of the shown move). */
  squareBadge?: SquareBadge | null;
  className?: string;
}

// A constant string, so fast refresh is unaffected; the rule only recognises literal initialisers.
// eslint-disable-next-line react-refresh/only-export-components
export const DEFAULT_ARROW_COLOR = BOARD_ARROW.accent;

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
  squareBadge,
  className,
}: BoardProps) {
  const id = useId();
  const m = useMessages(boardMessages);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const canInteract = (interactive ?? Boolean(onMove)) && Boolean(onMove);
  const position = useMemo(() => parsePosition(fen), [fen]);
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null);
  const [promotion, setPromotion] = useState<(PendingPromotion & { fen: string }) | null>(null);
  const [wasInteractive, setWasInteractive] = useState(canInteract);

  // Locking the board drops any selection or pending promotion, even if the position stays the same.
  if (wasInteractive !== canInteract) {
    setWasInteractive(canInteract);
    if (!canInteract) {
      setSelection(null);
      setPromotion(null);
    }
  }

  // Selection/promotion are only valid for the position they were created in.
  const selected = selection && selection.fen === fen && canInteract ? selection.square : null;
  const pendingPromotion = promotion && promotion.fen === fen && canInteract ? promotion : null;

  const targets = useMemo(
    () => (selected ? position.moves.filter((m) => m.from === selected) : []),
    [position, selected],
  );

  function attemptMove(move: BoardMove): boolean {
    if (!canInteract) return false;
    const { from, to, promotion } = move;
    const candidate = position.moves.find((m) => m.from === from && m.to === to && (!promotion || m.promotion === promotion));
    if (candidate?.promotion && !promotion) {
      setPromotion({ from, to, color: position.turn, fen });
      return false;
    }
    const accepted = onMove?.(move) ?? false;
    if (accepted && candidate) playMoveSound(candidate.san);
    return accepted;
  }

  function choosePromotion(piece: PromotionPiece) {
    if (!pendingPromotion) return;
    setPromotion(null);
    attemptMove({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: piece });
  }

  function handleDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean {
    setSelection(null);
    if (!targetSquare || sourceSquare === targetSquare) return false;
    return attemptMove({ from: sourceSquare, to: targetSquare });
  }

  function handleSquareClick({ square, piece }: SquareHandlerArgs) {
    if (!canInteract) return;
    if (selected && targets.some((m) => m.to === square)) {
      setSelection(null);
      attemptMove({ from: selected, to: square });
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
      styles[lastMove.from] = { ...SQUARE_STYLES.lastMove };
      styles[lastMove.to] = { ...SQUARE_STYLES.lastMove };
    }
    if (position.checkSquare) styles[position.checkSquare] = { ...styles[position.checkSquare], ...SQUARE_STYLES.check };
    if (selected) {
      styles[selected] = { ...styles[selected], ...SQUARE_STYLES.selected };
      for (const m of targets) {
        styles[m.to] = { ...styles[m.to], ...(m.captured ? SQUARE_STYLES.targetCapture : SQUARE_STYLES.targetEmpty) };
      }
    }
    if (squareStyles) {
      for (const [sq, style] of Object.entries(squareStyles)) styles[sq] = { ...styles[sq], ...style };
    }
    return styles;
  }, [lastMove, position.checkSquare, selected, targets, squareStyles]);

  // A locked board renders the library's own square box, but inert: the pieces inside lose dnd-kit's
  // button role and tab stop, while the square itself keeps the mouse for right-click arrows.
  // Same element type as the library's box, so locking and unlocking never remounts a piece.
  const lockedSquare = useMemo<SquareRenderer | undefined>(
    () =>
      canInteract
        ? undefined
        : ({ square, children }) => (
            <div inert style={{ width: '100%', height: '100%', ...mergedStyles[square] }}>
              {children}
            </div>
          ),
    [canInteract, mergedStyles],
  );

  // A board that locks under the keyboard (the player's move went through) would drop focus to the
  // page once its squares turn inert. A layout effect runs before the browser does that, so focus
  // moves to the named host; tabIndex -1 keeps the read-only board out of the Tab order.
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = host.current;
    if (!canInteract && node && node.contains(document.activeElement) && document.activeElement !== node) {
      node.focus({ preventScroll: true });
    }
  }, [canInteract]);

  const boardArrows = useMemo<Arrow[]>(
    () => (arrows ?? []).map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color ?? DEFAULT_ARROW_COLOR })),
    [arrows],
  );

  return (
    <div className={cn('relative w-full select-none', className)}>
      {/* Only the library host is named and locked: the badge and the promotion picker stay outside. */}
      {/* Pieces tile the board edge to edge and the board clips its edges, so a focused piece's
          ring goes 2px inside its square (dnd-kit's draggable) instead of 2px out. Important: the
          global :focus-visible outline is unlayered and would beat a plain utility. */}
      <div
        ref={host}
        role={canInteract ? 'group' : 'img'}
        aria-label={m.label}
        tabIndex={-1}
        className="[&_[aria-roledescription=draggable]:focus-visible]:-outline-offset-2!"
      >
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
            squareRenderer: lockedSquare,
            ...boardOptionsTheme(reducedMotion),
          }}
        />
      </div>
      {squareBadge && <BadgeOverlay badge={squareBadge} orientation={orientation} />}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-20 grid place-items-center rounded-md bg-page/70"
          onClick={() => setPromotion(null)}
          role="dialog"
          aria-label={m.promotionDialog}
        >
          <div className="rounded-card border border-line bg-surface p-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="mb-2 text-center text-sm text-fg-muted">{m.promoteTo}</p>
            <div className="flex gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((p) => {
                const key = `${pendingPromotion.color}${p.toUpperCase()}`;
                const render = defaultPieces[key];
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => choosePromotion(p)}
                    className="h-16 w-16 rounded-control bg-surface-2 p-1 hover:bg-line-strong"
                    aria-label={m.pieces[p]}
                    title={m.pieces[p]}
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


/** Absolutely positioned over the board; sizes follow the board width (container query units). */
function BadgeOverlay({ badge, orientation }: { badge: SquareBadge; orientation: 'white' | 'black' }) {
  const file = badge.square.charCodeAt(0) - 97;
  const rank = Number(badge.square[1]);
  if (!(file >= 0 && file < 8 && rank >= 1 && rank <= 8)) return null;
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 8 - rank : rank - 1;
  // Callers still passing text get the compact size only for two-character ASCII marks ("!!", "?!").
  const compact = badge.compact ?? (typeof badge.icon === 'string' && /^[\x21-\x7e]{2}$/.test(badge.icon));
  return (
    <div className="pointer-events-none absolute inset-0 z-10" style={{ containerType: 'size' }} aria-hidden={!badge.label}>
      <span
        data-testid="square-badge"
        data-square={badge.square}
        role={badge.label ? 'img' : undefined}
        aria-label={badge.label}
        title={badge.label}
        className="absolute flex items-center justify-center rounded-full font-extrabold leading-none ring-2 ring-surface"
        style={{
          backgroundColor: badge.color,
          color: 'var(--zz-class-fg)',
          width: '5.4cqw',
          height: '5.4cqw',
          fontSize: compact ? '2.5cqw' : '3cqw',
          // Overlap the square's top-right corner, but stay inside the board.
          left: `min(calc(100% - 5.4cqw), calc(${(col + 1) * 12.5}% - 3.6cqw))`,
          top: `max(0px, calc(${row * 12.5}% - 1.8cqw))`,
          letterSpacing: compact ? '-0.05em' : undefined,
        }}
      >
        {badge.icon}
      </span>
    </div>
  );
}
