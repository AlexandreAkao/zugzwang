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
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
