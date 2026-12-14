import { listGames, saveGame, updateGame, type GameSource, type StoredGame } from '../../lib/games.ts';
import { detectPlayerColor, openingOfPgn, parseGame, parseHeaders } from './pgn.ts';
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
  failed: number;
}

function lichessGameId(pgn: string): string | undefined {
  const site = parseHeaders(pgn).Site ?? '';
  return /^https:\/\/lichess\.org\/([a-z0-9]{8})(?:\/(?:white|black))?\/?$/i.exec(site)?.[1];
}

function newClockReadings(saved: StoredGame, incomingPgn: string): StoredGame['moveClockSeconds'] {
  if (saved.moveClockSeconds || saved.pgn.includes('%clk') || !incomingPgn.includes('%clk')) return undefined;
  try {
    const incoming = parseGame(incomingPgn);
    const original = parseGame(saved.pgn);
    if (incoming.fens.length !== original.fens.length || !incoming.fens.every((fen, i) => fen === original.fens[i])) return undefined;
    const clocks = incoming.plies.map((ply) => ply.clockSeconds ?? null);
    return clocks.some((seconds) => seconds !== null) ? clocks : undefined;
  } catch {
    return undefined;
  }
}

/** Save games via the shared store, detecting the user's color by username. */
export function importGames(items: Importable[], source: GameSource, usernames: string[]): ImportOutcome {
  const saved = listGames();
  const known = new Set(saved.map((g) => g.id));
  const lichessGames = new Map<string, StoredGame>();
  if (source === 'lichess') {
    for (const game of saved) {
      const id = game.source === source ? lichessGameId(game.pgn) : undefined;
      if (id) lichessGames.set(id, game);
    }
  }
  const added: StoredGame[] = [];
  let duplicates = 0;
  let failed = 0;
  for (const it of items) {
    const playerColor = it.playerColor ?? detectPlayerColor(it.white, it.black, usernames);
    const lichessId = source === 'lichess' ? lichessGameId(it.pgn) : undefined;
    const previous = lichessId ? lichessGames.get(lichessId) : undefined;
    if (previous && lichessId) {
      // Keep the original PGN for cached analysis and attach the newly available clock readings.
      const moveClockSeconds = newClockReadings(previous, it.pgn);
      const color = previous.playerColor ?? playerColor;
      if (moveClockSeconds || color !== previous.playerColor) {
        const updated = updateGame(previous.id, { playerColor: color, moveClockSeconds: moveClockSeconds ?? previous.moveClockSeconds });
        if (!updated) {
          failed++;
          continue;
        }
        lichessGames.set(lichessId, updated);
      }
      duplicates++;
      continue;
    }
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
    if (!g) {
      failed++;
      continue;
    }
    if (lichessId) lichessGames.set(lichessId, g);
    if (known.has(g.id)) {
      // Fill in a color we now know.
      if (!g.playerColor && playerColor && !updateGame(g.id, { playerColor })) failed++;
      else duplicates++;
    } else {
      known.add(g.id);
      added.push(g);
    }
  }
  return { added, duplicates, failed };
}

/** Set playerColor on games that have none, using the given usernames. Returns how many changed. */
export function detectColors(usernames: string[]): number {
  let changed = 0;
  for (const g of listGames()) {
    if (g.playerColor) continue;
    const c = detectPlayerColor(g.white, g.black, usernames);
    if (c && updateGame(g.id, { playerColor: c })) changed++;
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
    if (opening && opening !== g.opening && updateGame(g.id, { opening })) changed++;
  }
  return changed;
}
