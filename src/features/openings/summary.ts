import { OPENINGS } from './data/index.ts';
import { allLines, statsForLines } from './model/stats.ts';
import { loadProgress, todayISO } from './progressStore.ts';

export interface OpeningsSummary {
  linesLearned: number;
  linesTotal: number;
  dueForReview: number;
}

export function getOpeningsSummary(): OpeningsSummary {
  const stats = statsForLines(allLines(OPENINGS), loadProgress(), todayISO());
  return { linesLearned: stats.learned, linesTotal: stats.total, dueForReview: stats.due };
}
