import { migrateOpeningsStorage, type MigrationStorage } from './features/openings/legacy.ts';
import { compactIndex } from './features/review/compactIndex.ts';
import { removeLeftovers } from './features/review/leftovers.ts';
import { loadJSON, saveJSON } from './lib/storage.ts';

/**
 * One-time upgrades of the data saved in localStorage, run at startup before
 * anything reads it. `meta:dataVersion` records the last version applied, so
 * each step runs once; the steps themselves are idempotent too. A backup made
 * before a step (it has no or an older `meta:dataVersion`) is upgraded on the
 * reload that follows its import.
 *
 * 1. English URLs: course slugs renamed in the openings progress and selections.
 * 2. Review data left behind by deleted games is removed.
 * 3. The review index keeps only the player's mistakes, plus the chances the opponent's gave.
 */
export const DATA_VERSION_KEY = 'meta:dataVersion';
export const DATA_VERSION = 3;

const STEPS: { version: number; run: (storage: MigrationStorage) => void }[] = [
  { version: 1, run: (storage) => void migrateOpeningsStorage(storage) },
  { version: 2, run: removeLeftovers },
  { version: 3, run: compactIndex },
];

function defaultStorage(): MigrationStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Applies the pending steps; returns the versions applied. Never throws. */
export function runMigrations(storage: MigrationStorage | null = defaultStorage()): number[] {
  if (!storage) return [];
  const stored = loadJSON<unknown>(DATA_VERSION_KEY, 0, storage);
  const current = typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
  const applied: number[] = [];
  for (const step of STEPS) {
    if (step.version <= current) continue;
    try {
      step.run(storage);
    } catch (err) {
      console.warn(`[migrations] step ${step.version} failed`, err);
      return applied;
    }
    saveJSON(DATA_VERSION_KEY, step.version, storage);
    applied.push(step.version);
  }
  return applied;
}
