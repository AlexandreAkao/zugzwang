/** Colours of the chessboard and the evaluation bar. */
import type { CSSProperties } from 'react';
import type { ChessboardOptions } from 'react-chessboard';

export const BOARD_SQUARE = { light: 'var(--zz-board-light)', dark: 'var(--zz-board-dark)' } as const;

// Literals: `var()` is unreliable in SVG attributes, and the squares barely change between themes,
// so one set serves both.
export const BOARD_ARROW = {
  accent: 'rgba(224, 138, 60, 0.85)',
  info: 'rgba(106, 166, 232, 0.85)',
  success: 'rgba(92, 196, 138, 0.85)',
  danger: 'rgba(229, 86, 79, 0.85)',
} as const;

// Gradients use backgroundImage (never the `background` shorthand) so they merge with backgroundColor styles.
export const SQUARE_STYLES: {
  lastMove: CSSProperties;
  selected: CSSProperties;
  check: CSSProperties;
  targetEmpty: CSSProperties;
  targetCapture: CSSProperties;
  hint: CSSProperties;
} = {
  lastMove: { backgroundColor: 'rgba(224, 138, 60, 0.42)' },
  selected: { backgroundColor: 'rgba(224, 138, 60, 0.30)' },
  check: {
    backgroundImage: 'radial-gradient(ellipse at center, rgba(255,0,0,1) 0%, rgba(231,0,0,1) 25%, rgba(169,0,0,0) 89%, rgba(158,0,0,0) 100%)',
  },
  targetEmpty: { backgroundImage: 'radial-gradient(circle, rgba(224, 138, 60, 0.55) 22%, transparent 23%)' },
  targetCapture: { backgroundImage: 'radial-gradient(circle, transparent 58%, rgba(224, 138, 60, 0.5) 59%)' },
  /** Tactics' hint: a ring around the piece to move. */
  hint: { boxShadow: 'inset 0 0 0 4px var(--zz-accent)' },
};

/** Literals: the bar stands for the piece colours, not for the theme. */
export const EVAL_BAR = { white: '#f1ede6', black: '#2b2e33' } as const;

/** Literals: the evaluation graph is drawn in the bar colours; the cursor and the guide keep 3:1 on both. */
export const EVAL_GRAPH = { cursor: '#c8702a', guide: '#8a857d' } as const;

/** Coordinates take the colour of the opposite square. */
export function notationStyles(): Pick<ChessboardOptions, 'lightSquareNotationStyle' | 'darkSquareNotationStyle'> {
  return {
    lightSquareNotationStyle: { color: BOARD_SQUARE.dark },
    darkSquareNotationStyle: { color: BOARD_SQUARE.light },
  };
}

export function boardOptionsTheme(
  reducedMotion: boolean,
): Pick<
  ChessboardOptions,
  | 'lightSquareStyle'
  | 'darkSquareStyle'
  | 'lightSquareNotationStyle'
  | 'darkSquareNotationStyle'
  | 'boardStyle'
  | 'animationDurationInMs'
> {
  return {
    lightSquareStyle: { backgroundColor: BOARD_SQUARE.light },
    darkSquareStyle: { backgroundColor: BOARD_SQUARE.dark },
    ...notationStyles(),
    boardStyle: { borderRadius: '6px', overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.35)' },
    animationDurationInMs: reducedMotion ? 0 : 180,
  };
}
