import type { Score } from './types.ts';

/** Win probability (0..100) for White, using the lichess formula. Mate scores map to 0/100. */
export function winPercent(score: Score): number {
  if (score.type === 'mate') {
    if (score.value === 0) return 50;
    return score.value > 0 ? 100 : 0;
  }
  const cp = Math.max(-1000, Math.min(1000, score.value));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
