import { listGames, saveGame, updateGame, type GameSource, type StoredGame } from '../../lib/games.ts';
import { detectPlayerColor, openingOfPgn } from './pgn.ts';
import type { Color } from './types.ts';

export interface Importable {
  pgn: string;
  white: string;
  black: string;
  result: string;
  playedAt: string | null;
  opening: string | null;
  playerColor?: Color | null;
}

export interface ImportOutcome {
  added: StoredGame[];
  duplicates: number;
}

/** Save games via the shared store, detecting the user's color by username. */
export function importGames(items: Importable[], source: GameSource, usernames: string[]): ImportOutcome {
  const known = new Set(listGames().map((g) => g.id));
  const added: StoredGame[] = [];
  let duplicates = 0;
  for (const it of items) {
    const playerColor = it.playerColor ?? detectPlayerColor(it.white, it.black, usernames);
    const g = saveGame({
      pgn: it.pgn,
      white: it.white,
      black: it.black,
      result: it.result,
      playerColor,
      source,
      playedAt: it.playedAt,
      opening: it.opening,
    });
    if (known.has(g.id)) {
      duplicates++;
      // Fill in a color we now know.
      if (!g.playerColor && playerColor) updateGame(g.id, { playerColor });
    } else {
      known.add(g.id);
      added.push(g);
    }
  }
  return { added, duplicates };
}

/** Set playerColor on games that have none, using the given usernames. Returns how many changed. */
export function detectColors(usernames: string[]): number {
  let changed = 0;
  for (const g of listGames()) {
    if (g.playerColor) continue;
    const c = detectPlayerColor(g.white, g.black, usernames);
    if (c) {
      updateGame(g.id, { playerColor: c });
      changed++;
    }
  }
  return changed;
}

/** Bare "O" words: castling left over in names from Chess.com URLs by older imports. */
const CASTLING_DEBRIS = /(^|\s)O(\s|$)/;

/**
 * Fill the `opening` field of games imported without one (e.g. games vs the bot), and
 * re-derive names that still carry castling debris ("Glek O O O").
 */
export function backfillOpenings(): number {
  let changed = 0;
  for (const g of listGames()) {
    if (g.opening && !CASTLING_DEBRIS.test(g.opening)) continue;
    const opening = openingOfPgn(g.pgn);
    if (opening && opening !== g.opening) {
      updateGame(g.id, { opening });
      changed++;
    }
  }
  return changed;
}
