import { useSyncExternalStore } from 'react';

/** Thin localStorage wrapper. All keys are namespaced with `zugzwang:`. */
export const STORAGE_PREFIX = 'zugzwang:';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The parts of `Storage` the helpers use (injectable, e.g. for migrations and tests). */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadJSON<T>(key: string, fallback: T, s: KeyValueStore | null = storage()): T {
  if (!s) return fallback;
  try {
    const raw = s.getItem(STORAGE_PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let failed = false;
const listeners = new Set<() => void>();

function setFailure(value: boolean) {
  if (failed === value) return;
  failed = value;
  for (const listener of listeners) listener();
}

export function dismissStorageFailure() {
  setFailure(false);
}

export function subscribeStorageFailure(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useStorageFailure() {
  return useSyncExternalStore(subscribeStorageFailure, () => failed);
}

// Each step releases one cache entry. A single write only scans the cache once.
type StorageReclaimer = (key: string, store: KeyValueStore) => Iterator<void>;
let reclaim: StorageReclaimer | null = null;

export function setStorageReclaimer(reclaimer: StorageReclaimer | null) {
  reclaim = reclaimer;
}

function quotaExceeded(error: unknown): boolean {
  return (error instanceof DOMException || error instanceof Error) &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
}

export function saveJSON<T>(key: string, value: T, s: KeyValueStore | null = storage()): boolean {
  try {
    if (s) {
      const json = JSON.stringify(value);
      let attempts: Iterator<void> | undefined;
      for (;;) {
        try {
          s.setItem(STORAGE_PREFIX + key, json);
          return true;
        } catch (error) {
          if (!reclaim || !quotaExceeded(error)) break;
          attempts ??= reclaim(key, s);
          if (attempts.next().done) break;
        }
      }
    }
  } catch {
    // Serialization or storage access during recovery can also fail.
  }
  setFailure(true);
  return false;
}

export function removeKey(key: string): void {
  storage()?.removeItem(STORAGE_PREFIX + key);
}
