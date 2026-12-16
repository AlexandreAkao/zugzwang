import { chesscomToLichess } from './ratingConversion.ts';
import { RATING_CURVE } from './ratingCurveData.ts';

/**
 * Per-game slope `k` of the win% curve, by rating.
 *
 * `win% = 50 + 50 * (2 / (1 + exp(-k * cp)) - 1)`: the objective curve uses
 * `K0` (lichess); a calibrated table gives a smaller `k` to lower ratings,
 * where a given eval is worth less. Each speed has `ln k = a + b*x + c*x^2`
 * with `x = (rating - 1500) / 1000`, valid between `rmin` and `rmax` (the
 * rating is clamped to that range).
 *
 * This file is imported directly by Node scripts (type stripping): value
 * imports must use explicit `.ts` extensions and never come from classify.ts
 * or types.ts.
 */

export const K0 = 0.00368208;

export type Speed = 'bullet' | 'blitz' | 'rapid';
export type RatingSite = 'chesscom' | 'lichess';

export interface SpeedCurve {
  a: number;
  b: number;
  c: number;
  rmin: number;
  rmax: number;
}

export interface RatingCurveData {
  source: string;
  blitz: SpeedCurve | null;
  rapid: SpeedCurve | null;
  /** 'blitz' = bullet uses the blitz curve. */
  bullet: SpeedCurve | 'blitz' | null;
}

export interface GameCurve {
  /** Slopes; `average` is k at the mean converted rating. */
  white: number;
  black: number;
  average: number;
  rated: boolean;
  site: RatingSite | null;
  /** PGN ratings, for the summary line. */
  ratings: { white: number; black: number } | null;
}

export const OBJECTIVE_CURVE: GameCurve = {
  white: K0,
  black: K0,
  average: K0,
  rated: false,
  site: null,
  ratings: null,
};

export const EMPTY_CURVE_DATA: RatingCurveData = { source: 'empty', blitz: null, rapid: null, bullet: null };

/** Estimated duration, base + 40 * increment, in seconds. Missing TimeControl counts as blitz. */
function estimatedSeconds(timeControl: string | undefined): number | 'correspondence' | null {
  if (timeControl === undefined) return null;
  const tc = timeControl.trim();
  if (tc === '-' || tc.startsWith('1/')) return 'correspondence';
  const match = /^(\d+)(?:\+(\d+))?/.exec(tc);
  if (!match) return null;
  return Number(match[1]) + 40 * Number(match[2] ?? 0);
}

/** lichess rule: under 179 s bullet, under 479 s blitz, otherwise rapid. */
export function lichessSpeed(timeControl: string | undefined): Speed | 'correspondence' {
  const seconds = estimatedSeconds(timeControl);
  if (seconds === null) return 'blitz';
  if (seconds === 'correspondence') return seconds;
  return seconds < 179 ? 'bullet' : seconds < 479 ? 'blitz' : 'rapid';
}

/**
 * chess.com rule: under 180 s bullet, under 600 s blitz, otherwise rapid, with
 * the same base + 40 * increment estimate.
 * Source: https://support.chess.com/en/articles/8705367-why-are-there-different-ratings-in-live-chess
 * (read 2026-12-16: bullet "under 3 minutes", blitz "over 3 minutes but under 10", rapid "10 minutes and longer").
 */
export function chesscomPool(timeControl: string | undefined): Speed | 'correspondence' {
  const seconds = estimatedSeconds(timeControl);
  if (seconds === null) return 'blitz';
  if (seconds === 'correspondence') return seconds;
  return seconds < 180 ? 'bullet' : seconds < 600 ? 'blitz' : 'rapid';
}

export function ratingSite(site: string | undefined): RatingSite | null {
  const value = site?.toLowerCase() ?? '';
  if (value.includes('chess.com')) return 'chesscom';
  if (value.includes('lichess.org')) return 'lichess';
  return null;
}

/** k for a lichess-scale rating, or null when the speed has no curve. */
export function kForRating(rating: number, speed: Speed, data: RatingCurveData = RATING_CURVE): number | null {
  const entry = speed === 'bullet' ? data.bullet : data[speed];
  const curve = entry === 'blitz' ? data.blitz : entry;
  if (!curve) return null;
  const x = (Math.min(Math.max(rating, curve.rmin), curve.rmax) - 1500) / 1000;
  return Math.exp(curve.a + curve.b * x + curve.c * x * x);
}

function readRating(value: string | undefined): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const rating = Number(value);
  return rating > 0 ? rating : null;
}

export function gameCurve(headers: Readonly<Record<string, string>>, data: RatingCurveData = RATING_CURVE): GameCurve {
  const site = ratingSite(headers.Site);
  const timeControl = headers.TimeControl;
  const speed = lichessSpeed(timeControl);
  const pool = chesscomPool(timeControl);
  const white = readRating(headers.WhiteElo);
  const black = readRating(headers.BlackElo);
  if (site === null || speed === 'correspondence' || pool === 'correspondence' || white === null || black === null) {
    return OBJECTIVE_CURVE;
  }
  const convert = (rating: number) => (site === 'lichess' ? rating : chesscomToLichess(rating, pool, speed));
  const whiteRating = convert(white);
  const blackRating = convert(black);
  const kWhite = kForRating(whiteRating, speed, data);
  const kBlack = kForRating(blackRating, speed, data);
  const kAverage = kForRating((whiteRating + blackRating) / 2, speed, data);
  if (kWhite === null || kBlack === null || kAverage === null) return OBJECTIVE_CURVE;
  return { white: kWhite, black: kBlack, average: kAverage, rated: true, site, ratings: { white, black } };
}
