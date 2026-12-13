import { loadJSON, saveJSON, STORAGE_PREFIX } from '../../lib/storage.ts';
import type { ProgressMap } from './model/srs.ts';
import type { TrainingSelection } from './model/training.ts';
import { PROGRESS_KEY, SELECTION_KEY_PREFIX } from './progressStore.ts';

/**
 * Course ids before the URLs moved to English (old Portuguese slug → current id).
 * Used to redirect old links and to migrate saved progress, whose line ids
 * (`<courseId>:<moves>`) and selection keys contain the course id.
 */
export const LEGACY_OPENING_IDS: Readonly<Record<string, string>> = {
  italiana: 'italian',
  espanhola: 'ruy-lopez',
  'gambito-da-dama': 'queens-gambit',
  londres: 'london',
  'repertorio-e4': 'e4-repertoire',
  siciliana: 'sicilian',
  francesa: 'french',
  'jogo-aberto': 'open-games',
  'india-do-rei': 'kings-indian',
};

/** Current id of a course id that may be an old Portuguese slug. */
export function currentOpeningId(id: string): string {
  return Object.hasOwn(LEGACY_OPENING_IDS, id) ? LEGACY_OPENING_IDS[id] : id;
}

/** Current id of a line id (`<courseId>:<moves>`) that may start with an old course slug. */
export function currentLineId(lineId: string): string {
  const colon = lineId.indexOf(':');
  if (colon < 0) return lineId;
  return `${currentOpeningId(lineId.slice(0, colon))}${lineId.slice(colon)}`;
}

/** Progress map with old line ids renamed; an entry already under the new id wins. */
export function migrateProgress(progress: ProgressMap): { progress: ProgressMap; changed: boolean } {
  const out: ProgressMap = {};
  let changed = false;
  for (const [id, entry] of Object.entries(progress)) {
    const next = currentLineId(id);
    if (next === id) out[id] = entry;
  }
  for (const [id, entry] of Object.entries(progress)) {
    const next = currentLineId(id);
    if (next === id) continue;
    changed = true;
    if (!Object.hasOwn(out, next)) out[next] = entry;
  }
  return { progress: out, changed };
}

/** A training selection with old line ids renamed. */
export function migrateSelection(selection: TrainingSelection): TrainingSelection {
  if (selection && selection.mode === 'custom' && Array.isArray(selection.lineIds)) {
    return { ...selection, lineIds: [...new Set(selection.lineIds.map(currentLineId))] };
  }
  return selection;
}

/** The parts of `Storage` the migration uses. */
export type MigrationStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Renames old course slugs in the saved openings data: the line ids of the
 * spaced-repetition progress (boxes, due dates, reps…) and the per-course
 * training selections (`openings:selection:<courseId>`, with their line ids).
 * Idempotent: running it again changes nothing. Returns whether anything changed.
 */
export function migrateOpeningsStorage(storage: MigrationStorage): boolean {
  let changed = false;

  const progress = loadJSON<unknown>(PROGRESS_KEY, null, storage);
  if (progress && typeof progress === 'object' && !Array.isArray(progress)) {
    const migrated = migrateProgress(progress as ProgressMap);
    if (migrated.changed) {
      saveJSON(PROGRESS_KEY, migrated.progress, storage);
      changed = true;
    }
  }

  const prefix = STORAGE_PREFIX + SELECTION_KEY_PREFIX;
  const selectionKeys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(prefix)) selectionKeys.push(key);
  }
  for (const fullKey of selectionKeys) {
    const key = fullKey.slice(STORAGE_PREFIX.length);
    const openingId = key.slice(SELECTION_KEY_PREFIX.length);
    const nextId = currentOpeningId(openingId);
    const selection = loadJSON<TrainingSelection | null>(key, null, storage);
    if (selection === null) continue;
    const nextSelection = migrateSelection(selection);
    if (nextId !== openingId) {
      const nextKey = SELECTION_KEY_PREFIX + nextId;
      // A selection already saved under the new id is newer: keep it.
      if (storage.getItem(STORAGE_PREFIX + nextKey) === null) saveJSON(nextKey, nextSelection, storage);
      storage.removeItem(fullKey);
      changed = true;
    } else if (JSON.stringify(nextSelection) !== JSON.stringify(selection)) {
      saveJSON(key, nextSelection, storage);
      changed = true;
    }
  }
  return changed;
}
