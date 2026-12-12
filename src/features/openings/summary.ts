// STUB created by @foundation — owned and replaced by @openings.
export interface OpeningsSummary {
  linesLearned: number;
  linesTotal: number;
  dueForReview: number;
}

export function getOpeningsSummary(): OpeningsSummary {
  return { linesLearned: 0, linesTotal: 0, dueForReview: 0 };
}
