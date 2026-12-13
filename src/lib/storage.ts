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

export function saveJSON<T>(key: string, value: T, s: KeyValueStore | null = storage()): void {
  if (!s) return;
  try {
    s.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[storage] failed to save "${key}"`, err);
  }
}

export function removeKey(key: string): void {
  storage()?.removeItem(STORAGE_PREFIX + key);
}
