/**
 * Leitner-style spaced repetition per opening line.
 *
 * Box 0 = not learned yet (never completed without mistakes).
 * A perfect run promotes only new or due lines. Mistakes send a learned line
 * back to box 1 (an unlearned line stays in box 0, due again today).
 */
export interface LineProgress {
  box: number;
  /** Local date (YYYY-MM-DD) when the line should be reviewed again. */
  due: string;
  /** Local date of the last completed run. */
  lastReviewed: string;
  /** Completed runs. */
  reps: number;
  /** Runs completed with at least one mistake. */
  lapses: number;
}

export type ProgressMap = Record<string, LineProgress>;

export const MAX_BOX = 5;
/** Days until the next review for each box (index = box). */
export const BOX_INTERVAL_DAYS: readonly number[] = [0, 1, 3, 7, 14, 30];

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const result = new Date(Date.UTC(y, m - 1, d + days));
  return `${result.getUTCFullYear()}-${pad(result.getUTCMonth() + 1)}-${pad(result.getUTCDate())}`;
}

export function reviewLine(prev: LineProgress | undefined, mistakes: number, today: string): LineProgress {
  if (mistakes === 0 && prev && !isDue(prev, today)) {
    return { ...prev, lastReviewed: today, reps: prev.reps + 1 };
  }
  const prevBox = prev?.box ?? 0;
  const box = mistakes === 0 ? Math.min(prevBox + 1, MAX_BOX) : Math.min(prevBox, 1);
  return {
    box,
    due: addDays(today, BOX_INTERVAL_DAYS[box]),
    lastReviewed: today,
    reps: (prev?.reps ?? 0) + 1,
    lapses: (prev?.lapses ?? 0) + (mistakes > 0 ? 1 : 0),
  };
}

export function isLearned(progress: LineProgress | undefined): boolean {
  return (progress?.box ?? 0) >= 1;
}

/** A line is due once it has been trained at least once and its review date has arrived. */
export function isDue(progress: LineProgress | undefined, today: string): boolean {
  return progress !== undefined && progress.due <= today;
}

export function isNew(progress: LineProgress | undefined): boolean {
  return progress === undefined;
}
