import type { BackupStorage } from '../../lib/backup.ts';
import { loadJSON, saveJSON } from '../../lib/storage.ts';
import { chancesOfEntry, isReadable, keepMistakesOf } from './chances.ts';
import { KEYS } from './keys.ts';
import type { Color, ReviewIndexEntry } from './types.ts';

/**
 * Gives every saved review the chances each side got, and drops the opponent's mistakes they
 * came from. A game whose player's color is unknown keeps both sides, so the color can still be
 * chosen without the engine; a damaged entry is left as it is. Throws when the index can't be written, so the step runs again.
 */
export function compactIndex(storage: BackupStorage): void {
  const index = loadJSON<Record<string, ReviewIndexEntry | null> | null>(KEYS.index, null, storage);
  if (!index) return;
  const games = loadJSON<unknown>('games', null, storage);
  const colors = new Map<unknown, Color | null>(
    (Array.isArray(games) ? games : []).map((g: { id?: unknown; playerColor?: Color | null } | null) => [g?.id, g?.playerColor ?? null]),
  );

  const next = Object.entries(index).map(([gameId, entry]) => {
    if (!isReadable(entry) || entry.mistakesOf) return [gameId, entry];
    const withChances = { ...entry, chances: entry.chances ?? chancesOfEntry(entry) };
    return [gameId, keepMistakesOf(withChances, colors.get(gameId) ?? null)];
  });
  if (!saveJSON(KEYS.index, Object.fromEntries(next), storage)) throw new Error('the review index could not be written');
}
