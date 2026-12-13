/** Test-only `window.matchMedia` fake (jsdom has none): one controllable entry per query. */
type Listener = (e: { matches: boolean; media: string }) => void;

type Entry = { matches: boolean; listeners: Set<Listener> };

const registry = new Map<string, Entry>();

function entry(query: string): Entry {
  let e = registry.get(query);
  if (!e) {
    e = { matches: false, listeners: new Set() };
    registry.set(query, e);
  }
  return e;
}

function mediaQueryList(query: string) {
  const e = entry(query);
  const add = (fn: Listener) => void e.listeners.add(fn);
  const remove = (fn: Listener) => void e.listeners.delete(fn);
  return {
    media: query,
    get matches() {
      return e.matches;
    },
    addEventListener: (_type: 'change', fn: Listener) => add(fn),
    removeEventListener: (_type: 'change', fn: Listener) => remove(fn),
    addListener: add,
    removeListener: remove,
  };
}

export function installMatchMedia(): void {
  window.matchMedia = mediaQueryList as unknown as typeof window.matchMedia;
}

/** Updates a query and notifies its listeners. */
export function setMediaQuery(query: string, matches: boolean): void {
  const e = entry(query);
  e.matches = matches;
  for (const fn of [...e.listeners]) fn({ matches, media: query });
}

/** Sets every query back to `false` without notifying. */
export function resetMediaQueries(): void {
  for (const e of registry.values()) e.matches = false;
}
