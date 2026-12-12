import { getLines } from './lines.ts';
import { isDue, isLearned, type ProgressMap } from './srs.ts';
import type { Opening, OpeningLine } from './types.ts';

export interface ProgressStats {
  learned: number;
  total: number;
  due: number;
}

export function statsForLines(lines: readonly OpeningLine[], progress: ProgressMap, today: string): ProgressStats {
  let learned = 0;
  let due = 0;
  for (const l of lines) {
    const p = progress[l.id];
    if (isLearned(p)) learned++;
    if (isDue(p, today)) due++;
  }
  return { learned, total: lines.length, due };
}

export function statsForOpening(opening: Opening, progress: ProgressMap, today: string): ProgressStats {
  return statsForLines(getLines(opening), progress, today);
}

export function allLines(openings: readonly Opening[]): OpeningLine[] {
  return openings.flatMap(getLines);
}

/** Lines due today across all openings, most overdue first. */
export function dueLines(openings: readonly Opening[], progress: ProgressMap, today: string): OpeningLine[] {
  return allLines(openings)
    .filter((l) => isDue(progress[l.id], today))
    .sort((a, b) => progress[a.id].due.localeCompare(progress[b.id].due));
}
