import { formatDate, getLocale, msg, type Locale } from '../../../i18n/index.ts';
import { formatMessages } from '../messages.ts';
import { addDays, isDue, type LineProgress } from './srs.ts';

export type LineStatus = 'nova' | 'aprendendo' | 'revisar' | 'em-dia';

export function lineStatus(progress: LineProgress | undefined, today: string): LineStatus {
  if (!progress) return 'nova';
  if (isDue(progress, today)) return progress.box === 0 ? 'aprendendo' : 'revisar';
  return 'em-dia';
}

/** Localized label for a line status. */
export function statusLabel(status: LineStatus, locale: Locale = getLocale()): string {
  return msg(formatMessages, locale).status[status];
}

/** Short calendar date for an ISO day ("19/12" in pt-BR, "Dec 19" in English). */
export function shortDate(iso: string, locale: Locale = getLocale()): string {
  const [y, m, d] = iso.split('-').map(Number);
  // Built from local parts so the day never shifts with the time zone.
  const date = new Date(y, m - 1, d);
  return locale === 'pt-BR'
    ? formatDate(date, { day: '2-digit', month: '2-digit' }, locale)
    : formatDate(date, { month: 'short', day: 'numeric' }, locale);
}

/** Human description of a review date relative to today. */
export function formatDue(due: string, today: string, locale: Locale = getLocale()): string {
  const m = msg(formatMessages, locale);
  if (due <= today) return m.today;
  if (due === addDays(today, 1)) return m.tomorrow;
  for (let days = 2; days <= 60; days++) {
    if (addDays(today, days) === due) return m.inDays(days, shortDate(due, locale));
  }
  return shortDate(due, locale);
}

export function boxLabel(box: number, locale: Locale = getLocale()): string {
  const m = msg(formatMessages, locale);
  return box === 0 ? m.learning : m.level(box);
}

export function sideLabel(side: 'white' | 'black', locale: Locale = getLocale()): string {
  const m = msg(formatMessages, locale);
  return side === 'white' ? m.white : m.black;
}

/** Lowercase, accent-free text for searching. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function ecoValue(code: string): number | null {
  const m = /^([A-E])(\d\d)$/.exec(code.trim().toUpperCase());
  return m ? (m[1].charCodeAt(0) - 65) * 100 + Number(m[2]) : null;
}

/**
 * True when an ECO code query (e.g. "b12") falls inside a course's ECO field,
 * which may hold ranges and lists like "B10–B19" or "D02 / A46 / A48".
 */
export function ecoMatches(eco: string, query: string): boolean {
  const target = ecoValue(query);
  if (target === null) return false;
  return eco.split('/').some((part) => {
    const [from, to = from] = part.split(/[–-]/).map((s) => ecoValue(s));
    return from !== null && to !== null && target >= from && target <= to;
  });
}
