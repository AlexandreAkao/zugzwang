// No imports: a storage mock factory loads this file while lib/storage is being mocked, and any
// module it pulled in that reads storage would bind to the real one.

/** In-memory replacement for src/lib/storage (use with vi.mock). */
export function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    loadJSON<T>(key: string, fallback: T): T {
      const raw = map.get(key);
      return raw === undefined ? fallback : (JSON.parse(raw) as T);
    },
    saveJSON<T>(key: string, value: T): boolean {
      map.set(key, JSON.stringify(value));
      return true;
    },
    removeKey(key: string): void {
      map.delete(key);
    },
  };
}
