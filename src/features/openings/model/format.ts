import { addDays, isDue, type LineProgress } from './srs.ts';

export type LineStatus = 'nova' | 'aprendendo' | 'revisar' | 'em-dia';

export function lineStatus(progress: LineProgress | undefined, today: string): LineStatus {
  if (!progress) return 'nova';
  if (isDue(progress, today)) return progress.box === 0 ? 'aprendendo' : 'revisar';
  return 'em-dia';
}

export const STATUS_LABEL: Record<LineStatus, string> = {
  nova: 'Nova',
  aprendendo: 'Aprendendo',
  revisar: 'Revisar hoje',
  'em-dia': 'Em dia',
};

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** Human pt-BR description of a review date relative to today. */
export function formatDue(due: string, today: string): string {
  if (due <= today) return 'hoje';
  if (due === addDays(today, 1)) return 'amanhã';
  for (let days = 2; days <= 60; days++) {
    if (addDays(today, days) === due) return `em ${days} dias (${shortDate(due)})`;
  }
  return shortDate(due);
}

export function boxLabel(box: number): string {
  return box === 0 ? 'Aprendendo' : `Nível ${box}`;
}

export function sideLabel(side: 'white' | 'black'): string {
  return side === 'white' ? 'Brancas' : 'Pretas';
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
