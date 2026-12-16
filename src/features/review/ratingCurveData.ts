import type { RatingCurveData } from './ratingCurve.ts';

/**
 * Gerado por scripts/build-rating-curve.mjs — não editar à mão. Regerar exige subir CLASSIFIER_VERSION e CLASSIFIER_VERSION_NO_BOOK em 2 (analyze.ts).
 *
 * Meses: 2026-08, 2026-09, 2026-10, 2026-11
 * Bytes lidos: 1200000000
 * bullet: 68784 partidas, 2641176 posições
 * blitz: 140104 partidas, 5967078 posições
 * rapid: 113363 partidas, 5254944 posições
 * Data: 2026-12-16
 */
export const RATING_CURVE: RatingCurveData = {
  source: "lichess 2026-08,2026-09,2026-10,2026-11, 1200000000 bytes",
  blitz: { a: -6.083245991845605, b: 0.5221856888653396, c: -0.16193673956178326, rmin: 700, rmax: 2599 },
  rapid: { a: -5.988085548140724, b: 0.5077160309807033, c: -0.09335308272124912, rmin: 700, rmax: 2299 },
  bullet: { a: -6.608619106844202, b: 0.8612398201972213, c: -0.29978668148293236, rmin: 800, rmax: 2499 },
};
