import { appKeys, type BackupStorage } from '../../lib/backup.ts';
import { loadJSON, STORAGE_PREFIX, type KeyValueStore } from '../../lib/storage.ts';
import { KEYS } from './keys.ts';

function canListKeys(store: KeyValueStore): store is BackupStorage {
  return 'length' in store && 'key' in store;
}

/** Scan actual cache keys, since the review index can be incomplete or outlive the raw data. */
export function* reclaimAnalyses(key: string, store: KeyValueStore, onEviction?: () => void) {
  if (!canListKeys(store)) return;
  const prefix = STORAGE_PREFIX + KEYS.analysis('');
  const candidates: { key: string; time: number }[] = [];
  for (const rawKey of appKeys(store)) {
    if (!rawKey.startsWith(prefix)) continue;
    const id = rawKey.slice(prefix.length);
    if (key === KEYS.analysis(id) || key === KEYS.draft(id)) continue;
    const analysis = loadJSON<{ analyzedAt: string } | null>(KEYS.analysis(id), null, store);
    if (analysis) candidates.push({ key: rawKey, time: Date.parse(analysis.analyzedAt) || 0 });
  }
  candidates.sort((a, b) => a.time - b.time);
  for (const candidate of candidates) {
    store.removeItem(candidate.key);
    onEviction?.();
    yield;
  }
}
