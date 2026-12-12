import type { Phase } from './types';

/**
 * Game phase heuristic (simplified lichess "Divider"), computed from the FEN of
 * the position *before* each move:
 *
 * - **Final (endgame)**: at most 6 major/minor pieces (Q, R, B, N of both
 *   colors) remain on the board.
 * - **Meio-jogo (middlegame)**: starts at the first position where any of these
 *   holds: at most 10 major/minor pieces remain; a back rank is sparse (fewer
 *   than 4 of a side's own pieces still on its first rank — i.e. that side has
 *   developed/castled); or White's 13th move has been reached (ply ≥ 24).
 * - **Abertura (opening)**: everything before that.
 *
 * Phases are monotonic: once the middlegame (or endgame) starts, later positions
 * never go back to an earlier phase.
 */

export const OPENING_MAX_PLY = 24;

export interface PhaseFeatures {
  majorsAndMinors: number;
  whiteBackRank: number;
  blackBackRank: number;
}

export function phaseFeatures(fen: string): PhaseFeatures {
  const rows = fen.split(' ')[0].split('/');
  let majorsAndMinors = 0;
  for (const ch of rows.join('')) {
    if ('qrbnQRBN'.includes(ch)) majorsAndMinors++;
  }
  const countOwn = (row: string | undefined, upper: boolean) => {
    if (!row) return 0;
    let n = 0;
    for (const ch of row) {
      if (/[a-zA-Z]/.test(ch) && (ch === ch.toUpperCase()) === upper) n++;
    }
    return n;
  };
  return {
    majorsAndMinors,
    whiteBackRank: countOwn(rows[7], true),
    blackBackRank: countOwn(rows[0], false),
  };
}

export function isEndgamePosition(fen: string): boolean {
  return phaseFeatures(fen).majorsAndMinors <= 6;
}

export function isMiddlegamePosition(fen: string, ply: number): boolean {
  const f = phaseFeatures(fen);
  return f.majorsAndMinors <= 10 || f.whiteBackRank < 4 || f.blackBackRank < 4 || ply >= OPENING_MAX_PLY;
}

/**
 * Phase for each position in `fens` (fens[0] = start position, ply 0).
 * `startPly` lets games that begin from a custom FEN keep realistic plies.
 */
export function detectPhases(fens: string[], startPly = 0): Phase[] {
  const out: Phase[] = [];
  let current: Phase = 'opening';
  fens.forEach((fen, i) => {
    const ply = startPly + i;
    if (current !== 'endgame' && isEndgamePosition(fen)) current = 'endgame';
    else if (current === 'opening' && isMiddlegamePosition(fen, ply)) current = 'middlegame';
    out.push(current);
  });
  return out;
}
