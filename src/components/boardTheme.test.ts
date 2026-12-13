import { describe, expect, it } from 'vitest';
import { BOARD_SQUARE, boardOptionsTheme, notationStyles } from './boardTheme.ts';

describe('boardTheme', () => {
  it('coordinates use the opposite square color, never the library browns', () => {
    const n = notationStyles();
    expect(n.lightSquareNotationStyle).toEqual({ color: BOARD_SQUARE.dark });
    expect(n.darkSquareNotationStyle).toEqual({ color: BOARD_SQUARE.light });
    expect(JSON.stringify(n)).not.toMatch(/#B58863|#F0D9B5/i);
  });
  it('reduced motion turns the piece animation off', () => {
    expect(boardOptionsTheme(true).animationDurationInMs).toBe(0);
    expect(boardOptionsTheme(false).animationDurationInMs).toBe(180);
    expect(boardOptionsTheme(false).lightSquareStyle).toEqual({ backgroundColor: BOARD_SQUARE.light });
  });
});
