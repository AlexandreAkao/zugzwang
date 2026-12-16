import type { RatingCurveData } from './ratingCurve.ts';

/**
 * Placeholder until `scripts/build-rating-curve.mjs` generates the calibrated
 * table: with every speed null, `gameCurve` falls back to the objective curve.
 */
export const RATING_CURVE: RatingCurveData = {
  source: 'placeholder: run scripts/build-rating-curve.mjs',
  blitz: null,
  rapid: null,
  bullet: null,
};
