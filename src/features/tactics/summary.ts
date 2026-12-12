import { loadStats } from './trainer.ts';

export interface TacticsSummary {
  rating: number;
  played: number;
  solved: number;
  streak: number;
  bestStreak: number;
  /** 0..100, or null before the first puzzle. */
  accuracy: number | null;
}

export function getTacticsSummary(): TacticsSummary {
  const s = loadStats();
  return {
    rating: s.rating,
    played: s.played,
    solved: s.solved,
    streak: s.streak,
    bestStreak: s.bestStreak,
    accuracy: s.played > 0 ? Math.round((s.solved / s.played) * 100) : null,
  };
}
