/**
 * Tiny in-house i18n: pt-BR (original) + en.
 *
 * - The current locale lives in a module-level store, readable from pure TS
 *   (`getLocale`, `msg`, `tx`) and from React (`useLocale`, `useMessages`).
 * - Each feature keeps its strings in its own `messages.ts`, built with
 *   `defineMessages`; the `en` object is type-checked against the `pt-BR` shape.
 * - The choice persists under the storage key `settings:locale`.
 */
import { useSyncExternalStore } from 'react';
import { loadJSON, saveJSON, STORAGE_PREFIX } from '../lib/storage.ts';

export type Locale = 'pt-BR' | 'en';
export const LOCALES: readonly Locale[] = ['pt-BR', 'en'] as const;

export type LocalizedText = { 'pt-BR': string; en: string };
export type Messages<T> = { 'pt-BR': T; en: T };

export const LOCALE_STORAGE_KEY = 'settings:locale';

/**
 * Per-feature dictionaries. Values are strings or functions for interpolation/plurals,
 * e.g. `games: (n: number) => string`. The shape is inferred from `pt-BR` only, so a
 * missing or extra key in `en` is a compile error.
 */
export function defineMessages<T>(m: { 'pt-BR': T; en: NoInfer<T> }): Messages<T> {
  return m;
}

export function isLocale(value: unknown): value is Locale {
  return value === 'pt-BR' || value === 'en';
}

/** Saved choice if any; otherwise the browser language (`pt*` → pt-BR, anything else → en). */
export function detectLocale(): Locale {
  const saved = loadJSON<unknown>(LOCALE_STORAGE_KEY, null);
  if (isLocale(saved)) return saved;
  if (typeof navigator === 'undefined') return 'en';
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  const first = langs.find((l) => typeof l === 'string' && l.length > 0);
  return first && first.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

let current: Locale = detectLocale();
const listeners = new Set<() => void>();

function applyDocumentLang(l: Locale): void {
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}
applyDocumentLang(current);

function emit(): void {
  for (const fn of [...listeners]) fn();
}

// Keep several open tabs in sync.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_PREFIX + LOCALE_STORAGE_KEY || e.newValue === null) return;
    try {
      const next: unknown = JSON.parse(e.newValue);
      if (isLocale(next) && next !== current) {
        current = next;
        applyDocumentLang(next);
        emit();
      }
    } catch {
      /* ignore malformed values */
    }
  });
}

export function getLocale(): Locale {
  return current;
}

/** Persists via storage key `settings:locale`, sets `<html lang>`, notifies subscribers. */
export function setLocale(l: Locale): void {
  if (!isLocale(l)) return;
  saveJSON(LOCALE_STORAGE_KEY, l);
  applyDocumentLang(l);
  if (l === current) return;
  current = l;
  emit();
}

/** Subscribe to locale changes; returns an unsubscribe function. */
export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** React hook: the current locale; re-renders on change. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}

/** React hook: the dictionary for the current locale; re-renders on change. */
export function useMessages<T>(m: Messages<T>): T {
  return m[useLocale()];
}

/** Non-React access to a dictionary (defaults to the current locale). */
export function msg<T>(m: Messages<T>, locale: Locale = current): T {
  return m[locale];
}

/** Pick a LocalizedText for the locale; plain strings pass through unchanged. */
export function tx(text: LocalizedText | string, locale: Locale = current): string {
  return typeof text === 'string' ? text : text[locale];
}

export function formatNumber(n: number, opts?: Intl.NumberFormatOptions, locale: Locale = current): string {
  return new Intl.NumberFormat(locale, opts).format(n);
}

export function formatDate(d: Date | string | number, opts?: Intl.DateTimeFormatOptions, locale: Locale = current): string {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, opts).format(date);
}
