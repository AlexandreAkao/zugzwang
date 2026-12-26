import { appKeys, type BackupStorage } from '../../lib/backup.ts';
import { loadJSON, saveJSON, STORAGE_PREFIX } from '../../lib/storage.ts';
import { KEYS } from './keys.ts';

/**
 * `map` without the entries of games that `keep` refuses, or null when none goes. Keys are
 * game ids (the review index) or `<gameId>:<ply>` (the drill states, see `puzzleId`).
 */
export function keepGames<T>(map: Record<string, T>, keep: (gameId: string) => boolean): Record<string, T> | null {
  const all = Object.entries(map);
  const kept = all.filter(([key]) => keep(key.replace(/:\d+$/, '')));
  return kept.length < all.length ? Object.fromEntries(kept) : null;
}

/**
 * Removes the drafts, analyses, index entries and drill states of games that are no longer
 * saved: older versions left some behind when a game was deleted. Does nothing when the game
 * list is missing or unreadable, since every review would then look like a leftover.
 */
export function removeLeftovers(storage: BackupStorage): void {
  const games = loadJSON<unknown>('games', null, storage);
  if (!Array.isArray(games)) return;
  const saved = new Set(games.map((g: { id?: unknown } | null) => g?.id));
  const keep = (gameId: string) => saved.has(gameId);

  for (const prefix of [KEYS.analysis(''), KEYS.draft('')].map((k) => STORAGE_PREFIX + k)) {
    for (const key of appKeys(storage)) {
      if (key.startsWith(prefix) && !keep(key.slice(prefix.length))) storage.removeItem(key);
    }
  }
  for (const key of [KEYS.index, KEYS.drills]) {
    const kept = keepGames(loadJSON<Record<string, unknown> | null>(key, null, storage) ?? {}, keep);
    if (kept) saveJSON(key, kept, storage);
  }
}
