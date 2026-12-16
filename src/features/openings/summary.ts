import { OPENINGS } from './data/index.ts';
import { allLines, statsForLines } from './model/stats.ts';
import { loadProgress, todayISO } from './progressStore.ts';

export interface OpeningsSummary {
  linesLearned: number;
  linesTotal: number;
  dueForReview: number;
  /** Lines with any recorded run. */
  linesStarted: number;
}

export function getOpeningsSummary(): OpeningsSummary {
  const lines = allLines(OPENINGS);
  const progress = loadProgress();
  const stats = statsForLines(lines, progress, todayISO());
  return {
    linesLearned: stats.learned,
    linesTotal: stats.total,
    dueForReview: stats.due,
    linesStarted: lines.filter((l) => progress[l.id]).length,
  };
}
