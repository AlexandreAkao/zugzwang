import { displaySan, formatSanLine } from '../../lib/chess.ts';
import type { Color } from './types.ts';

/** "05/03/2024" (pt-BR), or '' when unknown/invalid. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, '$1-$2-$3'));
  if (Number.isNaN(t)) return '';
  return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export type Outcome = 'win' | 'draw' | 'loss' | 'unknown';

export function outcomeFor(result: string, color: Color | null): Outcome {
  if (result === '1/2-1/2') return 'draw';
  if (!color || (result !== '1-0' && result !== '0-1')) return 'unknown';
  return (result === '1-0') === (color === 'white') ? 'win' : 'loss';
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  win: 'Vitória',
  draw: 'Empate',
  loss: 'Derrota',
  unknown: '',
};

export function colorLabel(c: Color): string {
  return c === 'white' ? 'Brancas' : 'Pretas';
}

export function percent(v: number | null | undefined, digits = 1): string {
  return v === null || v === undefined ? '—' : `${v.toFixed(digits)}%`;
}

/** "1 erro" / "3 erros". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

const SAN_TOKEN = /\b([KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h](?:x[a-h])?[1-8]=[QRBN][+#]?)/g;

/** Figurine notation for display, also inside free text ("O melhor era Nf3." → "O melhor era ♘f3."). */
export function fig(text: string): string {
  return text.replace(SAN_TOKEN, (m) => displaySan(m));
}

/** Numbered SAN line in figurine notation. */
export function figLine(fen: string, sans: string[]): string {
  return formatSanLine(fen, sans.map((s) => displaySan(s)));
}
