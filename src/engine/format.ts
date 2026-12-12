import type { Score } from './types.ts';

/** Human readable score from White's POV: "+0.35", "-1.2", "M3", "-M2". */
export function formatScore(score: Score | null | undefined, digits = 2): string {
  if (!score) return '…';
  if (score.type === 'mate') return `${score.value < 0 ? '-' : ''}M${Math.abs(score.value)}`;
  const pawns = score.value / 100;
  if (pawns === 0) return '0.00'.slice(0, digits + 2);
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(digits)}`;
}
