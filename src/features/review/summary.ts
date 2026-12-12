// STUB created by @foundation — owned and replaced by @review.
export interface ReviewSummary {
  gamesReviewed: number;
  avgAccuracy: number | null;
  blundersPerGame: number | null;
  mistakesToDrill: number;
  topWeakness: string | null;
}

export function getReviewSummary(): ReviewSummary {
  return { gamesReviewed: 0, avgAccuracy: null, blundersPerGame: null, mistakesToDrill: 0, topWeakness: null };
}
