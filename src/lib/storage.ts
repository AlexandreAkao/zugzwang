/** Thin localStorage wrapper. All keys are namespaced with `zugzwang:`. */
export const STORAGE_PREFIX = 'zugzwang:';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadJSON<T>(key: string, fallback: T): T {
  const s = storage();
  if (!s) return fallback;
  try {
    const raw = s.getItem(STORAGE_PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJSON<T>(key: string, value: T): void {
  const s = storage();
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
