/**
 * Theme store: the user's `system | light | dark` choice, resolved to the `data-theme`
 * attribute on `<html>` and persisted under the storage key `settings:theme`.
 * `index.html` mirrors this resolution inline so the first paint is already themed.
 */
import { useSyncExternalStore } from 'react';
import { loadJSON, saveJSON, STORAGE_PREFIX } from './storage.ts';

export type ThemeSetting = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'settings:theme';
export const THEME_SETTINGS: readonly ThemeSetting[] = ['system', 'light', 'dark'] as const;
export const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)';
export const THEME_COLORS: Record<ResolvedTheme, string> = { dark: '#141517', light: '#f3efe8' };

export function isThemeSetting(v: unknown): v is ThemeSetting {
  return THEME_SETTINGS.includes(v as ThemeSetting);
}

/** Saved choice if valid; otherwise `system`. */
export function detectThemeSetting(): ThemeSetting {
  const saved = loadJSON<unknown>(THEME_STORAGE_KEY, null);
  return isThemeSetting(saved) ? saved : 'system';
}

function prefersDarkQuery(): MediaQueryList | null {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? null
    : window.matchMedia(PREFERS_DARK_QUERY);
}

/** The OS preference; `dark` when it cannot be queried. */
export function systemTheme(): ResolvedTheme {
  return (prefersDarkQuery()?.matches ?? true) ? 'dark' : 'light';
}

export function resolveTheme(setting: ThemeSetting, system: ResolvedTheme = systemTheme()): ResolvedTheme {
  return setting === 'system' ? system : setting;
}

export function applyTheme(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved]);
}

let current: ThemeSetting = detectThemeSetting();
/** The theme last applied, to tell whether subscribers need to know about an update. */
let applied: ResolvedTheme = resolveTheme(current);
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of [...listeners]) fn();
}

function update(next: ThemeSetting): void {
  const resolved = resolveTheme(next);
  const changed = next !== current || resolved !== applied;
  current = next;
  applied = resolved;
  applyTheme(resolved);
  if (changed) emit();
}

applyTheme(applied);

prefersDarkQuery()?.addEventListener('change', () => {
  if (current === 'system') update(current);
});

// Keep several open tabs in sync.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_PREFIX + THEME_STORAGE_KEY || e.newValue === null) return;
    try {
      const next: unknown = JSON.parse(e.newValue);
      if (isThemeSetting(next)) update(next);
    } catch {
      /* ignore malformed values */
    }
  });
}

export function getThemeSetting(): ThemeSetting {
  return current;
}

export function getResolvedTheme(): ResolvedTheme {
  return resolveTheme(current);
}

/** Persists the choice, applies it and notifies subscribers. */
export function setThemeSetting(s: ThemeSetting): void {
  if (!isThemeSetting(s)) return;
  saveJSON(THEME_STORAGE_KEY, s);
  update(s);
}

/** Subscribe to theme changes; returns an unsubscribe function. */
export function subscribeTheme(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** React hook: the user's choice; re-renders on change. */
export function useThemeSetting(): ThemeSetting {
  return useSyncExternalStore(subscribeTheme, getThemeSetting, getThemeSetting);
}

/** React hook: the theme in effect; re-renders on change. */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribeTheme, getResolvedTheme, getResolvedTheme);
}
